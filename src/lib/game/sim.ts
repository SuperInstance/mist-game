// ═══════════════════════════════════════════════════════════════════════════
// MIST SIM — Weather Fronts · Sheep Temperaments · Day/Night · Snapshot API
// ═══════════════════════════════════════════════════════════════════════════
//
// "A system worth thinking about." Three interlocking simulations live here as
// pure-ish systems: same seed in → same world out. The store advances them via
// stepSim() on a fixed cadence and engine.ts consumes them through a SimCtx
// (see buildSimCtx) so flocking reacts to rain, sun, night and leaders without
// knowing any sim internals.
//
// ── Systems ────────────────────────────────────────────────────────────────
//  1. WEATHER FRONTS — fronts (rain/sun/fog) spawn just off the grid's
//     upwind edge, drift across with a slowly-turning wind vector, and fade.
//     Gameplay: rain adds NOISE to herding (barks carry less far — the game's
//     own noise lesson, extended); fog shrinks the fog-of-war reveal radius;
//     sun makes sheep graze and scatter. forecastWeather() projects the next
//     N ticks deterministically (the RNG state is cloned, so the forecast IS
//     the future until a new front spawns from a different roll).
//  2. SHEEP TEMPERAMENTS — every sheep carries a vector
//     { skittish, curious, leader, loyal } in [0,1]. Lambs born at dawn
//     inherit a blend of two parents plus a small mutation ("heritability
//     lite"), and the flock culture drifts a hair toward its leader each day,
//     so flock composition evolves. The sheep with the top leader score is
//     THE leader: loyal sheep trail it, so herding the leader moves the flock
//     (key nodes / gradient-descent-follows-the-steepest-leader lesson).
//  3. DAY/NIGHT — a 24-tick day (1 tick = 1 hour, stepped every
//     SIM_STEP_INTERVAL engine ticks). Light level follows a smooth sinusoid.
//     At night: wolves prowl in from the edges toward the nearest sheep but
//     refuse to step within 2 cells of a CAMPFIRE (existing cell type);
//     fireflies drift over walkable cells (visible in the snapshot); Elder
//     Bark gets his exploration-vs-exploitation night lesson. CRYSTAL cells
//     glow at night and pin the temperament heatmap anchors.
//
// ── Sim API (for quilt-view and any future renderer) ──────────────────────
//  getSimSnapshot(sim) → SimSnapshot: cell-level deltas the quilt sheet can
//  render as extra channels WITHOUT touching sim internals:
//    • weather.cells[]        — per-cell rain/sun/fog intensities (non-clear only)
//    • weather.forecast[]     — next FORECAST_TICKS ticks, dominant kind+intensity
//    • temperaments.bySheep   — id → {skittish,curious,leader,loyal}
//    • temperaments.leaderId  — current flock leader
//    • temperaments.heatmap[] — per-cell leader-influence 0..1 (ghost lanes)
//    • dayNight.lightLevel    — 0..1 global light
//    • dayNight.wolves[] / fireflies[] / safeCells[] — night actors + firelight
//    • renderHints            — global darken + per-cell storm darken/fog for tiles
//  Everything is plain JSON-serializable data (no Sets, no closures) so it can
//  cross a worker boundary or be JSON.diffed in tests.
//
//  Determinism: createSimForWorld(world, seed) with the same seed and the same
//  stepSim ctx-sequence produces byte-identical snapshots (unit-tested).
// ═══════════════════════════════════════════════════════════════════════════

import type { Position, WorldDef, Teaching } from './types';
import { CellType } from './types';

// ─── Deterministic RNG (mulberry32 — state is a single number) ─────────────

export interface SimRng {
  state: number;
}

function rngNext(r: SimRng): number {
  r.state = (r.state + 0x6d2b79f5) | 0;
  let t = r.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function rngRange(r: SimRng, min: number, max: number): number {
  return min + rngNext(r) * (max - min);
}

function rngPick<T>(r: SimRng, arr: readonly T[]): T {
  return arr[Math.floor(rngNext(r) * arr.length) % arr.length]!;
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function chebDist(a: Position, b: Position): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

// ─── Types ─────────────────────────────────────────────────────────────────

export type WeatherKind = 'rain' | 'sun' | 'fog';
export type CellWeather = { kind: WeatherKind | 'clear'; intensity: number };

/** A rolling weather front drifting across the grid. */
export interface WeatherFront {
  id: number;
  kind: WeatherKind;
  /** Center in grid units — may be off-grid (fronts spawn outside). */
  cx: number;
  cy: number;
  radius: number;
  intensity: number;
  age: number;
  ttl: number;
}

export interface WeatherSim {
  fronts: WeatherFront[];
  /** Radians; the direction fronts drift. Slowly wobbles, deterministically. */
  windAngle: number;
  windSpeed: number;
  nextFrontId: number;
  spawnCooldown: number;
}

/** Per-sheep temperament vector, each axis in [0,1]. */
export interface Temperament {
  /** Flees earlier and farther from the dog. */
  skittish: number;
  /** Investigates the player from mid distance. */
  curious: number;
  /** Willingness to be THE flock leader (top score wins). */
  leader: number;
  /** Trails the current flock leader instead of the flock center. */
  loyal: number;
}

export interface FlockSim {
  temperaments: Record<string, Temperament>;
  leaderId: string | null;
  /** Lambs born this world (heritability-lite counter). */
  generations: number;
  lambsBorn: number;
  /** Culture drift: each dawn the flock blends slightly toward its leader. */
  driftAccumulator: number;
}

export interface Wolf {
  id: number;
  pos: Position;
  age: number;
}

export interface Firefly {
  x: number;
  y: number;
  /** 0..1 blink phase for rendering. */
  twinkle: number;
}

export interface DayNightSim {
  /** 0..23 — one sim tick is one hour; 24 ticks = a full day. */
  hour: number;
  day: number;
  wolves: Wolf[];
  fireflies: Firefly[];
  nextWolfId: number;
}

/** Static world facts the sim needs (captured once at sim creation). */
export interface WorldModel {
  width: number;
  height: number;
  walkable: boolean[][];
  campfires: Position[];
  crystals: Position[];
}

export type SimEvent =
  | { type: 'teaching'; id: string }
  | { type: 'lamb-born'; id: string; pos: Position; temperament: Temperament; parents?: [string, string] }
  | { type: 'wolf-panic'; sheepId: string; wolfPos: Position }
  | { type: 'nightfall'; day: number }
  | { type: 'dawn'; day: number };

export interface SimState {
  seed: number;
  tick: number;
  rng: SimRng;
  weather: WeatherSim;
  flock: FlockSim;
  dayNight: DayNightSim;
  world: WorldModel;
  /** Events produced by the most recent stepSim — read, react, move on. */
  events: SimEvent[];
  /** Teachings already fired this sim (never re-fire). */
  teachingsFired: string[];
  /** Sheep ids known to the sim (lamb ids get appended). */
  sheepIds: string[];
  initialSheepCount: number;
}

/** Context the store feeds stepSim each cadence tick. */
export interface SimCtxInput {
  playerPos: Position;
  sheep: ReadonlyArray<{ id: string; pos: Position; collected: boolean }>;
}

// ─── Constants ─────────────────────────────────────────────────────────────

/** Engine ticks between sim steps (~0.5s at 60fps → a full day ≈ 12 min). */
export const SIM_STEP_INTERVAL = 30;
/** Length of the deterministic weather projection. */
export const FORECAST_TICKS = 20;
const MAX_FRONTS = 3;
const MAX_WOLVES = 2;
const MAX_LAMBS = 3;
const FRONT_MARGIN = 6; // how far off-grid fronts live/despawn
const WOLF_NIGHT_LIGHT = 0.25; // wolves prowl below this light level
const FIREFLY_LIGHT = 0.4; // fireflies visible below this light level
const CAMPFIRE_WOLF_RADIUS = 2; // wolves refuse to come this close to fire

// ─── Light curve ───────────────────────────────────────────────────────────

/** Smooth 24h light curve: bright at 13:00, dark at 01:00. Clamped 0..1. */
export function lightLevelAtHour(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  return clamp(0.5 + 0.5 * Math.cos(((h - 13) * Math.PI) / 12), 0.05, 1);
}

/** Human-friendly phase label for an hour. */
export function dayPhaseAtHour(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5 && h < 7) return 'dawn';
  if (h >= 7 && h < 11) return 'morning';
  if (h >= 11 && h < 15) return 'noon';
  if (h >= 15 && h < 18) return 'afternoon';
  if (h >= 18 && h < 21) return 'dusk';
  return 'night';
}

// ─── Sim creation ──────────────────────────────────────────────────────────

function buildWorldModel(world: WorldDef): WorldModel {
  const walkable: boolean[][] = [];
  const campfires: Position[] = [];
  const crystals: Position[] = [];
  for (let y = 0; y < world.height; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < world.width; x++) {
      const cell = world.grid[y]?.[x];
      row.push(Boolean(cell?.walkable));
      if (cell?.type === CellType.CAMPFIRE) campfires.push({ x, y });
      if (cell?.type === CellType.CRYSTAL) crystals.push({ x, y });
    }
    walkable.push(row);
  }
  return { width: world.width, height: world.height, walkable, campfires, crystals };
}

/**
 * Temperament for a fresh sheep — seeded, weighted so most sheep are followers
 * (low leader) and every flock reliably has a few leader candidates.
 */
export function rollTemperament(rng: SimRng, variant = 0): Temperament {
  // Leader scores skew low (power-law-ish): few natural leaders.
  const leader = clamp01(rngNext(rng) ** 2.2);
  return {
    skittish: clamp01(rngRange(rng, 0.15, 0.95)),
    curious: clamp01(rngRange(rng, 0.05, 0.85)),
    leader: clamp01(leader + (variant % 2) * 0.08),
    loyal: clamp01(rngRange(rng, 0.2, 0.95)),
  };
}

/** Heritability lite: child = parent blend + small mutation. Stays in [0,1]. */
export function breedTemperament(
  a: Temperament,
  b: Temperament,
  rng: SimRng,
  mutation = 0.15,
): Temperament {
  // 0.35..0.65 blend window — neither parent dominates fully.
  const mix = rngRange(rng, 0.35, 0.65);
  const mut = () => rngRange(rng, -mutation, mutation);
  return {
    skittish: clamp01(a.skittish * mix + b.skittish * (1 - mix) + mut()),
    curious: clamp01(a.curious * mix + b.curious * (1 - mix) + mut()),
    leader: clamp01(a.leader * mix + b.leader * (1 - mix) + mut()),
    loyal: clamp01(a.loyal * mix + b.loyal * (1 - mix) + mut()),
  };
}

function pickLeader(sheep: ReadonlyArray<{ id: string; collected: boolean }>, flock: FlockSim): string | null {
  let bestId: string | null = null;
  let bestScore = -1;
  for (const s of sheep) {
    if (s.collected) continue;
    const t = flock.temperaments[s.id];
    if (!t) continue;
    // Leaders are born, slightly sharpened by loyalty (a leader that strays
    // is worthless to the flock — loyal leaders score best).
    const score = t.leader * 0.75 + t.loyal * 0.25;
    if (score > bestScore) {
      bestScore = score;
      bestId = s.id;
    }
  }
  return bestId;
}

/** Create a sim for a world. Same world id + seed → identical sim. */
export function createSimForWorld(world: WorldDef, seed?: number): SimState {
  const base = seed ?? hashString(world.id) ^ 0x9e3779b9;
  const rng: SimRng = { state: base >>> 0 };
  const temperaments: Record<string, Temperament> = {};
  world.sheepPositions.forEach((_, i) => {
    temperaments[`sheep-${i}`] = rollTemperament(rng, i);
  });
  const sheepIds = world.sheepPositions.map((_, i) => `sheep-${i}`);
  return {
    seed: base,
    tick: 0,
    rng,
    weather: {
      fronts: [],
      windAngle: rngRange(rng, 0, Math.PI * 2),
      windSpeed: rngRange(rng, 0.35, 0.7),
      nextFrontId: 1,
      spawnCooldown: Math.floor(rngRange(rng, 4, 12)),
    },
    flock: {
      temperaments,
      leaderId: null,
      generations: 0,
      lambsBorn: 0,
      driftAccumulator: 0,
    },
    dayNight: { hour: 8, day: 1, wolves: [], fireflies: [], nextWolfId: 1 },
    world: buildWorldModel(world),
    events: [],
    teachingsFired: [],
    sheepIds,
    initialSheepCount: sheepIds.length,
  };
}

// ─── Weather ───────────────────────────────────────────────────────────────

/** Weather at a grid cell: dominant front contribution, or clear. */
export function weatherAt(sim: SimState, x: number, y: number): CellWeather {
  const acc: Record<WeatherKind, number> = { rain: 0, sun: 0, fog: 0 };
  for (const f of sim.weather.fronts) {
    const d = Math.hypot(f.cx - x, f.cy - y);
    const falloff = 1 - clamp01(d / f.radius);
    if (falloff > 0) acc[f.kind] += falloff * f.intensity;
  }
  let kind: WeatherKind | 'clear' = 'clear';
  let intensity = 0;
  for (const k of ['rain', 'sun', 'fog'] as WeatherKind[]) {
    if (acc[k] > intensity) {
      intensity = acc[k];
      kind = k;
    }
  }
  if (intensity < 0.25) return { kind: 'clear', intensity: 0 };
  return { kind, intensity: clamp01(intensity) };
}

export function rainAt(sim: SimState, x: number, y: number): number {
  const w = weatherAt(sim, x, y);
  return w.kind === 'rain' ? w.intensity : 0;
}

export function fogIntensityAt(sim: SimState, x: number, y: number): number {
  const w = weatherAt(sim, x, y);
  return w.kind === 'fog' ? w.intensity : 0;
}

export function sunAt(sim: SimState, x: number, y: number): number {
  const w = weatherAt(sim, x, y);
  return w.kind === 'sun' ? w.intensity : 0;
}

function stepWeather(sim: SimState, rng: SimRng): void {
  const w = sim.weather;
  const wm = sim.world;

  // Wind wobbles deterministically with tick — no RNG needed.
  w.windAngle += 0.05 * Math.sin(sim.tick * 0.13);
  const vx = Math.cos(w.windAngle) * w.windSpeed;
  const vy = Math.sin(w.windAngle) * w.windSpeed;

  // Drift fronts; despawn spent ones or ones fully past the far side.
  w.fronts = w.fronts.filter((f) => {
    f.cx += vx;
    f.cy += vy;
    f.age += 1;
    f.ttl -= 1;
    f.intensity *= 0.995; // slow fade
    const pastFar =
      f.cx < -FRONT_MARGIN || f.cx > wm.width + FRONT_MARGIN ||
      f.cy < -FRONT_MARGIN || f.cy > wm.height + FRONT_MARGIN;
    return f.ttl > 0 && !pastFar && f.intensity > 0.1;
  });

  // Spawn new fronts off the upwind edge so they drift INTO the grid.
  w.spawnCooldown -= 1;
  if (w.spawnCooldown <= 0 && w.fronts.length < MAX_FRONTS) {
    // Which edge is upwind? Wind blows toward (vx,vy); front enters from the
    // opposite side.
    const roll = rngNext(rng);
    const kind: WeatherKind = roll < 0.4 ? 'rain' : roll < 0.75 ? 'sun' : 'fog';
    let cx = 0;
    let cy = 0;
    if (Math.abs(vx) >= Math.abs(vy)) {
      cy = rngRange(rng, 0, wm.height);
      cx = vx > 0 ? -3 : wm.width + 3;
    } else {
      cx = rngRange(rng, 0, wm.width);
      cy = vy > 0 ? -3 : wm.height + 3;
    }
    w.fronts.push({
      id: w.nextFrontId++,
      kind,
      cx,
      cy,
      radius: rngRange(rng, 3, 7),
      intensity: rngRange(rng, 0.6, 1),
      age: 0,
      ttl: Math.floor(rngRange(rng, 40, 70)),
    });
    w.spawnCooldown = Math.floor(rngRange(rng, 18, 40));
  } else if (w.spawnCooldown <= 0) {
    w.spawnCooldown = 6; // grid full — look again soon
  }
}

/** Dominant weather across the grid (for forecast rows + quilt ticker). */
export function dominantWeather(sim: SimState): CellWeather {
  const counts: Record<WeatherKind, number> = { rain: 0, sun: 0, fog: 0 };
  for (let y = 0; y < sim.world.height; y++) {
    for (let x = 0; x < sim.world.width; x++) {
      const w = weatherAt(sim, x, y);
      if (w.kind !== 'clear') counts[w.kind] += w.intensity;
    }
  }
  let kind: WeatherKind | 'clear' = 'clear';
  let best = 0;
  for (const k of ['rain', 'sun', 'fog'] as WeatherKind[]) {
    if (counts[k] > best) {
      best = counts[k];
      kind = k;
    }
  }
  return { kind, intensity: best > 0 ? clamp01(best / (sim.world.width * sim.world.height * 0.15)) : 0 };
}

// ─── Cloning (for forecast + tests) ────────────────────────────────────────

function cloneSim(sim: SimState): SimState {
  return {
    ...sim,
    rng: { state: sim.rng.state },
    weather: {
      ...sim.weather,
      fronts: sim.weather.fronts.map((f) => ({ ...f })),
    },
    flock: {
      ...sim.flock,
      temperaments: Object.fromEntries(
        Object.entries(sim.flock.temperaments).map(([k, v]) => [k, { ...v }]),
      ),
    },
    dayNight: {
      ...sim.dayNight,
      wolves: sim.dayNight.wolves.map((w) => ({ ...w, pos: { ...w.pos } })),
      fireflies: sim.dayNight.fireflies.map((f) => ({ ...f })),
    },
    world: sim.world, // static, shared
    events: [],
    teachingsFired: [...sim.teachingsFired],
    sheepIds: [...sim.sheepIds],
  };
}

/**
 * Deterministic weather projection: clone the sim (RNG included) and run the
 * weather subsystem forward. Because front physics + spawn rolls come from the
 * cloned RNG stream, this IS what will happen (weather never reads player ctx).
 */
export function forecastWeather(sim: SimState, ticks = FORECAST_TICKS): Array<{ tick: number; kind: WeatherKind | 'clear'; intensity: number }> {
  const ghost = cloneSim(sim);
  const out: Array<{ tick: number; kind: WeatherKind | 'clear'; intensity: number }> = [];
  for (let i = 0; i < ticks; i++) {
    ghost.tick += 1;
    stepWeather(ghost, ghost.rng);
    const d = dominantWeather(ghost);
    out.push({ tick: sim.tick + i + 1, kind: d.kind, intensity: d.intensity });
  }
  return out;
}

// ─── Wolves ────────────────────────────────────────────────────────────────

function nearCampfire(sim: SimState, pos: Position): boolean {
  return sim.world.campfires.some((c) => chebDist(c, pos) <= CAMPFIRE_WOLF_RADIUS);
}

function stepWolves(sim: SimState, ctx: SimCtxInput, events: SimEvent[]): void {
  const dn = sim.dayNight;
  const light = lightLevelAtHour(dn.hour);

  // Spawn at nightfall, prowl in from the edges.
  if (light < WOLF_NIGHT_LIGHT && dn.wolves.length < MAX_WOLVES && rngNext(sim.rng) < 0.5) {
    const edge = Math.floor(rngNext(sim.rng) * 4);
    let pos: Position | null = null;
    for (let attempt = 0; attempt < 8 && !pos; attempt++) {
      const x = edge === 0 ? 0 : edge === 1 ? sim.world.width - 1 : Math.floor(rngNext(sim.rng) * sim.world.width);
      const y = edge === 2 ? 0 : edge === 3 ? sim.world.height - 1 : Math.floor(rngNext(sim.rng) * sim.world.height);
      const p = { x, y };
      if (sim.world.walkable[y]?.[x] && !nearCampfire(sim, p)) pos = p;
    }
    if (pos) dn.wolves.push({ id: dn.nextWolfId++, pos, age: 0 });
  }

  // Move toward nearest uncollected sheep, avoiding firelight.
  const prey = ctx.sheep.filter((s) => !s.collected);
  dn.wolves = dn.wolves.filter((wolf) => {
    wolf.age += 1;
    if (light >= WOLF_NIGHT_LIGHT || wolf.age > 40) return false; // dawn dispersal
    let target: Position | null = null;
    let bestD = Infinity;
    for (const s of prey) {
      const d = chebDist(wolf.pos, s.pos);
      if (d < bestD) {
        bestD = d;
        target = s.pos;
      }
    }
    if (!target) return true;
    if (bestD <= 1) {
      // Panic! Sheep bolt — surfaced as an event; engine makes them flee.
      const victim = prey.find((s) => chebDist(wolf.pos, s.pos) <= 1)!;
      events.push({ type: 'wolf-panic', sheepId: victim.id, wolfPos: { ...wolf.pos } });
      return true;
    }
    // Greedy step toward target, respecting firelight and walkability.
    const dx = Math.sign(target.x - wolf.pos.x);
    const dy = Math.sign(target.y - wolf.pos.y);
    const candidates = [
      { x: wolf.pos.x + dx, y: wolf.pos.y + dy },
      { x: wolf.pos.x + dx, y: wolf.pos.y },
      { x: wolf.pos.x, y: wolf.pos.y + dy },
    ];
    for (const c of candidates) {
      if (
        sim.world.walkable[c.y]?.[c.x] &&
        !nearCampfire(sim, c) &&
        chebDist(c, target) < chebDist(wolf.pos, target)
      ) {
        wolf.pos = { ...c };
        break;
      }
    }
    return true;
  });
}

// ─── Fireflies ─────────────────────────────────────────────────────────────

function stepFireflies(sim: SimState): void {
  const dn = sim.dayNight;
  const light = lightLevelAtHour(dn.hour);
  if (light >= FIREFLY_LIGHT) {
    if (dn.fireflies.length > 0) dn.fireflies = [];
    return;
  }
  // Keep a small drifting swarm over walkable cells.
  while (dn.fireflies.length < 10) {
    const x = Math.floor(rngRange(sim.rng, 0, sim.world.width));
    const y = Math.floor(rngRange(sim.rng, 0, sim.world.height));
    if (sim.world.walkable[y]?.[x]) dn.fireflies.push({ x, y, twinkle: rngNext(sim.rng) });
  }
  for (const f of dn.fireflies) {
    f.twinkle = (f.twinkle + 0.15) % 1;
    if (rngNext(sim.rng) < 0.3) {
      const nx = clamp(f.x + (rngNext(sim.rng) < 0.5 ? -1 : 1), 0, sim.world.width - 1);
      const ny = clamp(f.y + (rngNext(sim.rng) < 0.5 ? -1 : 1), 0, sim.world.height - 1);
      if (sim.world.walkable[ny]?.[nx]) {
        f.x = nx;
        f.y = ny;
      }
    }
  }
}

// ─── Teaching moments ──────────────────────────────────────────────────────

/** Written in Elder Bark's voice — see teachings.ts for the family style. */
export const SIM_TEACHING_WEATHER: Teaching = {
  id: 'sim-weather-noise',
  text: 'Hear that rain? When the sky pours, your bark gets lost in the noise — the sheep cannot tell your voice from the drumming water. Machines know this trouble too: when their data arrives noisy, the important signal hides under the racket. Half of learning to see is learning what to ignore.',
  insight: 'noisy signals',
  aiConcept: 'Noise & Signal',
  aiExplanation:
    'Real-world data contains noise that obscures the signal. Filtering and robust models improve the signal-to-noise ratio — like a shepherd barking louder, or waiting out the rain.',
  subConcept: 'weather-noise',
};

export const SIM_TEACHING_LEADER: Teaching = {
  id: 'sim-leader-gradient',
  text: 'Do you see her — the ewe all the others watch? Move her, and the whole flock moves. Do not chase every sheep, little one. Find the one the others follow. Machines learn the same trick: they do not check every direction — they follow the steepest leader, one sure step at a time.',
  insight: 'follow the leader',
  aiConcept: 'Gradient Descent',
  aiExplanation:
    'Gradient descent follows the direction of steepest improvement instead of searching everywhere. In flocks and networks alike, influence concentrates in key nodes — move the leader, move the system.',
  subConcept: 'key-nodes',
};

export const SIM_TEACHING_DAY_NIGHT: Teaching = {
  id: 'sim-day-night-explore',
  text: 'Daylight is for gathering what we know — the warm pen, the familiar trail. Night is for wondering what else is out there — fireflies, stars, wolves at the edge of the dark. A wise machine chooses both, a little at a time: use what you know, and wander to learn what you do not.',
  insight: 'explore or exploit',
  aiConcept: 'Exploration vs Exploitation',
  aiExplanation:
    'Reinforcement learning agents balance exploiting known rewards against exploring uncertain options. The day/night cycle gives the meadow that same rhythm — exploit by daylight, explore after dark.',
  subConcept: 'day-night-balance',
};

/** All sim teachings, for spreading into the global list + world defs. */
export const simTeachings: Teaching[] = [SIM_TEACHING_WEATHER, SIM_TEACHING_LEADER, SIM_TEACHING_DAY_NIGHT];

function fireTeachingOnce(sim: SimState, id: string, events: SimEvent[]): void {
  if (sim.teachingsFired.includes(id)) return;
  sim.teachingsFired.push(id);
  events.push({ type: 'teaching', id });
}

// ─── The step ──────────────────────────────────────────────────────────────

/**
 * Advance the whole sim one tick (one hour). Returns a NEW SimState — the
 * input sim is never mutated (clone-and-step), so React sees fresh references
 * and tests can replay identical histories.
 */
export function stepSim(sim: SimState, ctx: SimCtxInput): SimState {
  const next = cloneSim(sim);
  const events: SimEvent[] = [];
  next.tick = sim.tick + 1;

  // ── Day/night ──
  const dn = next.dayNight;
  const prevHour = dn.hour;
  dn.hour = (prevHour + 1) % 24; // 24-tick day: one step = one hour
  if (prevHour === 23 && dn.hour === 0) dn.day += 1;
  const light = lightLevelAtHour(dn.hour);
  const prevLight = lightLevelAtHour(prevHour);
  if (prevLight >= WOLF_NIGHT_LIGHT && light < WOLF_NIGHT_LIGHT) {
    events.push({ type: 'nightfall', day: dn.day });
    fireTeachingOnce(next, SIM_TEACHING_DAY_NIGHT.id, events);
  }

  stepWolves(next, ctx, events);
  stepFireflies(next);

  // ── Weather ──
  stepWeather(next, next.rng);

  // ── Flock: leader, dawn rhythm, heritability-lite ──
  const active = ctx.sheep.filter((s) => !s.collected);
  next.flock.leaderId = pickLeader(ctx.sheep, next.flock);

  if (dn.hour === 5 && prevHour === 4) {
    events.push({ type: 'dawn', day: dn.day });
    // Lamb chance at dawn: two parents blend into a new temperament.
    const cap = next.initialSheepCount + MAX_LAMBS;
    if (active.length >= 2 && ctx.sheep.length < cap && next.flock.lambsBorn < MAX_LAMBS && rngNext(next.rng) < 0.3) {
      const a = rngPick(next.rng, active);
      const b = rngPick(next.rng, active);
      const ta = next.flock.temperaments[a.id];
      const tb = next.flock.temperaments[b.id];
      if (ta && tb) {
        const lambId = `sheep-lamb-${next.flock.generations + 1}`;
        const temperament = breedTemperament(ta, tb, next.rng);
        next.flock.temperaments[lambId] = temperament;
        next.flock.generations += 1;
        next.flock.lambsBorn += 1;
        next.sheepIds.push(lambId);
        const pos = {
          x: clamp(Math.round((a.pos.x + b.pos.x) / 2), 0, next.world.width - 1),
          y: clamp(Math.round((a.pos.y + b.pos.y) / 2), 0, next.world.height - 1),
        };
        events.push({ type: 'lamb-born', id: lambId, pos, temperament, parents: [a.id, b.id] });
      }
    }
    // Culture drift: the flock's temperament blends 3% toward its leader.
    const leaderT = next.flock.leaderId ? next.flock.temperaments[next.flock.leaderId] : null;
    if (leaderT) {
      for (const id of Object.keys(next.flock.temperaments)) {
        if (id === next.flock.leaderId) continue;
        const t = next.flock.temperaments[id]!;
        t.skittish = clamp01(t.skittish + (leaderT.skittish - t.skittish) * 0.03);
        t.curious = clamp01(t.curious + (leaderT.curious - t.curious) * 0.03);
        t.leader = clamp01(t.leader + (leaderT.leader - t.leader) * 0.03);
        t.loyal = clamp01(t.loyal + (leaderT.loyal - t.loyal) * 0.03);
      }
      next.flock.driftAccumulator += 0.03;
    }
  }

  // ── Teaching triggers ──
  if (rainAt(next, ctx.playerPos.x, ctx.playerPos.y) >= 0.5) {
    fireTeachingOnce(next, SIM_TEACHING_WEATHER.id, events);
  }
  const leaderId = next.flock.leaderId;
  if (leaderId) {
    const leader = ctx.sheep.find((s) => s.id === leaderId);
    if (leader && !leader.collected && chebDist(leader.pos, ctx.playerPos) <= 3) {
      fireTeachingOnce(next, SIM_TEACHING_LEADER.id, events);
    }
  }

  next.events = events;
  return next;
}

// ─── Snapshot API (quilt-view + renderers) ─────────────────────────────────

export interface SimSnapshot {
  tick: number;
  weather: {
    windAngle: number;
    windSpeed: number;
    current: CellWeather;
    cells: Array<{ x: number; y: number; kind: WeatherKind; intensity: number }>;
    forecast: Array<{ tick: number; kind: WeatherKind | 'clear'; intensity: number }>;
  };
  temperaments: {
    bySheep: Record<string, Temperament>;
    leaderId: string | null;
    heatmap: Array<{ x: number; y: number; v: number }>;
    generations: number;
    drift: number;
  };
  dayNight: {
    hour: number;
    day: number;
    phase: string;
    lightLevel: number;
    isNight: boolean;
    wolves: Array<{ id: number; x: number; y: number }>;
    fireflies: Array<{ x: number; y: number; twinkle: number }>;
    safeCells: Array<{ x: number; y: number }>;
    crystalGlow: Array<{ x: number; y: number }>;
  };
  renderHints: {
    /** Global 0..0.45 darkening from night. */
    darken: number;
    /** Extra per-cell darken under storms (adds to global). */
    cellDarken: Array<{ x: number; y: number; v: number }>;
    fogCells: Array<{ x: number; y: number; intensity: number }>;
  };
}

/**
 * Cell-level deltas for the quilt sheet / any renderer. Pure, JSON-safe,
 * cheap enough to call every render tick. Forecast included — ghost lanes
 * for the quilt view come straight off weather.forecast.
 */
export function getSimSnapshot(sim: SimState): SimSnapshot {
  const cells: Array<{ x: number; y: number; kind: WeatherKind; intensity: number }> = [];
  const cellDarken: Array<{ x: number; y: number; v: number }> = [];
  const fogCells: Array<{ x: number; y: number; intensity: number }> = [];
  for (let y = 0; y < sim.world.height; y++) {
    for (let x = 0; x < sim.world.width; x++) {
      const w = weatherAt(sim, x, y);
      if (w.kind === 'clear') continue;
      cells.push({ x, y, kind: w.kind, intensity: w.intensity });
      if (w.kind === 'rain') cellDarken.push({ x, y, v: 0.2 * w.intensity });
      if (w.kind === 'fog') fogCells.push({ x, y, intensity: w.intensity });
    }
  }

  const light = lightLevelAtHour(sim.dayNight.hour);
  const heatmap: Array<{ x: number; y: number; v: number }> = [];
  const leaderT = sim.flock.leaderId ? sim.flock.temperaments[sim.flock.leaderId] : null;
  if (leaderT) {
    // Leader influence field: strong near the leader's flock, fading outward —
    // anchored to crystal cells (they glow with the flock's pull at night).
    const anchors = sim.world.crystals;
    for (let y = 0; y < sim.world.height; y++) {
      for (let x = 0; x < sim.world.width; x++) {
        let v = 0;
        for (const a of anchors) {
          const d = Math.hypot(a.x - x, a.y - y);
          v = Math.max(v, clamp01(1 - d / 8) * leaderT.leader);
        }
        if (v > 0.05) heatmap.push({ x, y, v: Math.round(v * 100) / 100 });
      }
    }
  }

  // Firelight sanctuaries: the campfire cells wolves refuse to approach.
  const safeCells = sim.world.campfires.map((c) => ({ x: c.x, y: c.y }));

  return {
    tick: sim.tick,
    weather: {
      windAngle: sim.weather.windAngle,
      windSpeed: sim.weather.windSpeed,
      current: dominantWeather(sim),
      cells,
      forecast: forecastWeather(sim, FORECAST_TICKS),
    },
    temperaments: {
      bySheep: Object.fromEntries(
        Object.entries(sim.flock.temperaments).map(([k, v]) => [k, { ...v }]),
      ),
      leaderId: sim.flock.leaderId,
      heatmap,
      generations: sim.flock.generations,
      drift: Math.round(sim.flock.driftAccumulator * 1000) / 1000,
    },
    dayNight: {
      hour: sim.dayNight.hour,
      day: sim.dayNight.day,
      phase: dayPhaseAtHour(sim.dayNight.hour),
      lightLevel: light,
      isNight: light < WOLF_NIGHT_LIGHT,
      wolves: sim.dayNight.wolves.map((w) => ({ id: w.id, x: w.pos.x, y: w.pos.y })),
      fireflies: sim.dayNight.fireflies.map((f) => ({ ...f })),
      safeCells,
      crystalGlow: light < FIREFLY_LIGHT ? sim.world.crystals : [],
    },
    renderHints: {
      darken: Math.round((1 - light) * 0.45 * 100) / 100,
      cellDarken,
      fogCells,
    },
  };
}

// ─── Engine bridge ─────────────────────────────────────────────────────────

/**
 * The context engine.ts's flocking consumes. Closures over the current sim
 * state — engine never touches sim internals, only these read-only queries.
 */
export interface SimCtx {
  weather: {
    rainAt(x: number, y: number): number;
    sunAt(x: number, y: number): number;
    fogAt(x: number, y: number): number;
  };
  temperamentOf(id: string): Temperament | undefined;
  /** Position of the current flock leader, if known. */
  leaderPos: Position | null;
  leaderId: string | null;
  lightLevel: number;
  /** Night threats — sheep near these flee (wolves). */
  threats: Position[];
}

/**
 * Build the engine-facing context from a sim + current sheep positions.
 * Cheap (closures, no per-cell work until queried).
 */
export function buildSimCtx(sim: SimState, sheep: ReadonlyArray<{ id: string; pos: Position; collected: boolean }>): SimCtx {
  const light = lightLevelAtHour(sim.dayNight.hour);
  const leaderId = sim.flock.leaderId;
  const leader = leaderId ? sheep.find((s) => s.id === leaderId && !s.collected) : undefined;
  return {
    weather: {
      rainAt: (x, y) => rainAt(sim, x, y),
      sunAt: (x, y) => sunAt(sim, x, y),
      fogAt: (x, y) => fogIntensityAt(sim, x, y),
    },
    temperamentOf: (id) => sim.flock.temperaments[id],
    leaderPos: leader ? { ...leader.pos } : null,
    leaderId,
    lightLevel: light,
    threats: sim.dayNight.wolves.map((w) => ({ ...w.pos })),
  };
}
