// ═══════════════════════════════════════════════════════════════════════════
// MIST RANCH — Seasons · Predator Pressure · Ranch Economics · Genetics v2 · Herd Memory
// ═══════════════════════════════════════════════════════════════════════════
//
// "The meadow keeps books." A companion simulation to sim.ts (weather ·
// temperaments · day/night): the RANCH layers the slow systems under the
// weather — seasons, land health, predators, the flock ledger, breeding and
// what a flock remembers. Everything here is a pure system in sim.ts's
// style: same seed in → same world out, clone-and-step, JSON-safe snapshots.
//
// ── Systems ────────────────────────────────────────────────────────────────
//  1. SEASONS — a 28-day year (7 days each: spring, summer, autumn, winter)
//     modulates everything slow: grazing regrowth (spring bloom, summer dry,
//     winter dormancy), wool growth, and the flock's energy budget. Winter
//     needs hay; autumn fattens fleeces; the year has a shape you can FEEL.
//     Render hints: snow cells in winter, dry-grass tint in summer.
//  2. LAND HEALTH — every grazeable cell carries a quality 0..1. Grazing
//     sheep shave it down; un-grazed cells regrow (fallow). Overgrazed land
//     (< 0.35) produces less wool and less condition until fallow seasons
//     restore it — the player FEELS carrying capacity in the ledger, not in
//     a lecture.
//  3. PREDATOR PRESSURE — eagles stoop on lambs at dawn (spring/summer);
//     an autumn bear haunts the honey-tree. Every strike writes danger into
//     the flock's inherited heatmap — lambs are born already wary of where
//     the flock has bled. Culture as heredity: memory passed in blood.
//  4. RANCH ECONOMICS — fleece grows (season × land-quality modulated),
//     sheared at the barn into wool, spun into thread, traded for coins;
//     winter burns hay. Land-health-linked yields mean the ledger IS the
//     grass: overgraze and the books go thin.
//  5. GENETICS v2 — visible Mendelian-ish loci (coat colour, horns, spotting)
//     with rare mutation, procedural sheep names, and an inspectable
//     pedigree (clean documented structures — the Lab's /breed advisor and
//     lineage views read these directly).
//  6. HERD MEMORY — grazing-patch knowledge, the danger heatmap and
//     bark-training persist across dawns; lambs inherit a blend of the
//     flock's memory. Trained flocks herd differently — investment compounds.
//
// ── Ranch API (mirrors sim.ts) ─────────────────────────────────────────────
//  createRanchForWorld(world, seed?) → RanchState    pure, deterministic
//  stepRanch(ranch, ctx)             → RanchState    clone-and-step, 1 tick = 1 hour
//  getRanchSnapshot(ranch)           → RanchSnapshot cell-level deltas, JSON-safe
//  shearSheep / spinThread / tradeThread / buyHay / trainBark → RanchState
//      (pure commands — the store calls them on player actions)
//
//  The ranch ticks IN LOCKSTEP with sim.ts: feed it the sim's hour/day and
//  the sim's event list each cadence tick (see RANCH_STORE_SEAM below). Lamb
//  births are rolled by sim.ts; the ranch answers each 'lamb-born' event by
//  breeding genomes, naming the lamb, recording pedigree and transferring
//  herd memory. Two sims, one flock.
//
// ── RANCH_STORE_SEAM (wiring hook — 5 additive lines in store.ts) ─────────
//    // next to `sim = stepSim(...)`:
//    ranch = ranch
//      ? stepRanch(ranch, {
//          hour: sim.dayNight.hour, day: sim.dayNight.day,
//          playerPos: state.playerPos, sheep: state.sheepEntities,
//          simEvents: sim.events,
//        })
//      : ranch;
//  Kept additive here (zero store edits) so the concurrent Lab lane cannot
//  conflict; the seam above is the entire integration surface.
//
//  Determinism: createRanchForWorld(world, seed) + the same ctx-sequence →
//  byte-identical snapshots (unit-tested). All state crosses worker
//  boundaries as plain JSON — no Sets, no closures, no Date.now.
// ═══════════════════════════════════════════════════════════════════════════

import type { Position, WorldDef } from './types';
import { CellType } from './types';
import type { SimEvent } from './sim';

// ─── Deterministic RNG (mulberry32 — same family as sim.ts, own stream) ────

export interface RanchRng {
  state: number;
}

function rngNext(r: RanchRng): number {
  r.state = (r.state + 0x6d2b79f5) | 0;
  let t = r.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function rngRange(r: RanchRng, min: number, max: number): number {
  return min + rngNext(r) * (max - min);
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
const r2 = (v: number) => Math.round(v * 100) / 100;

function chebDist(a: Position, b: Position): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

// ─── Seasons (28-day year) ─────────────────────────────────────────────────

export type SeasonName = 'spring' | 'summer' | 'autumn' | 'winter';

/** Days per season — 4 × 7 = 28-day year. */
export const SEASON_LENGTH = 7;
export const YEAR_LENGTH = SEASON_LENGTH * 4;

/** How each season modulates the slow systems (all multipliers, ≥ 0). */
export interface SeasonMods {
  /** Grazing regrowth multiplier (spring bloom … winter dormancy). */
  regrowth: number;
  /** Fleece growth multiplier. */
  wool: number;
  /** Flock energy drain multiplier (winter is expensive). */
  energy: number;
  /** Dawn eagle stoop probability (0 = no eagles). */
  eagle: number;
  /** Is the autumn bear at the honey-tree this season? */
  bear: boolean;
}

const SEASON_TABLE: Record<SeasonName, SeasonMods> = {
  spring: { regrowth: 1.4, wool: 1.3, energy: 1.0, eagle: 0.3, bear: false },
  summer: { regrowth: 0.6, wool: 1.0, energy: 1.15, eagle: 0.3, bear: false },
  autumn: { regrowth: 0.9, wool: 1.15, energy: 1.1, eagle: 0.15, bear: true },
  winter: { regrowth: 0.05, wool: 0.5, energy: 1.6, eagle: 0, bear: false },
};

export const SEASONS: SeasonName[] = ['spring', 'summer', 'autumn', 'winter'];

/** 1-based day-of-year (1..28) for a 1-based world day. */
export function dayOfYear(day: number): number {
  return ((day - 1) % YEAR_LENGTH) + 1;
}

/** The season a world day falls in. */
export function seasonOfDay(day: number): SeasonName {
  const idx = Math.floor((dayOfYear(day) - 1) / SEASON_LENGTH) % 4;
  return SEASONS[idx]!;
}

/** Season multipliers for a world day. */
export function seasonMods(day: number): SeasonMods {
  return SEASON_TABLE[seasonOfDay(day)]!;
}

// ─── Land health ───────────────────────────────────────────────────────────

/** Static ranch facts captured once from the WorldDef (never re-derived). */
export interface RanchWorldModel {
  width: number;
  height: number;
  /** Cells sheep can graze (GRASS/FIELD). */
  grazeable: boolean[][];
  /** GRASS/FIELD cells (grazing land inventory). */
  pastureCells: Position[];
  /** Nearest-to-centre TREE — the honey-tree the autumn bear haunts. */
  honeyTree: Position | null;
  /** First BARN cell — shear/spin happen here (rendered marker). */
  barn: Position | null;
}

function buildRanchWorld(world: WorldDef): RanchWorldModel {
  const grazeable: boolean[][] = [];
  const pastureCells: Position[] = [];
  let honeyTree: Position | null = null;
  let bestTreeD = Infinity;
  let barn: Position | null = null;
  const cx = (world.width - 1) / 2;
  const cy = (world.height - 1) / 2;
  for (let y = 0; y < world.height; y++) {
    const row: boolean[] = [];
    for (let x = 0; x < world.width; x++) {
      const cell = world.grid[y]?.[x];
      const g = cell?.type === CellType.GRASS || cell?.type === CellType.FIELD;
      row.push(g);
      if (g) pastureCells.push({ x, y });
      if (cell?.type === CellType.TREE) {
        const d = Math.hypot(x - cx, y - cy);
        if (d < bestTreeD) {
          bestTreeD = d;
          honeyTree = { x, y };
        }
      }
      if (cell?.type === CellType.BARN && !barn) barn = { x, y };
    }
    grazeable.push(row);
  }
  return { width: world.width, height: world.height, grazeable, pastureCells, honeyTree, barn };
}

// ─── Land tuning constants ─────────────────────────────────────────────────

/** Quality shaved off a cell per sheep standing on it, per tick. */
const GRAZE_COST = 0.0035;
/** Base regrowth per tick on cells with no sheep standing on them. */
const REGROWTH_BASE = 0.0022;
/** Below this quality a cell is "degraded" (yields suffer, ledger shows it). */
const DEGRADED_BELOW = 0.35;

// ─── Predator + memory tuning ─────────────────────────────────────────

/** Lambs stay "lambs" (eagle-vulnerable) for this many days after birth. */
export const LAMB_AGE_DAYS = 6;
/** Danger written at an eagle strike (falloff by chebyshev distance). */
const EAGLE_DANGER = 0.55;
const EAGLE_RADIUS = 3;
/** Danger written around the bear's honey-tree haunt. */
const BEAR_DANGER = 0.4;
const BEAR_RADIUS = 4;
/** The bear stays this many days before moving on. */
const BEAR_VISIT_DAYS = 3;
/** Per-dawn decay of the danger heatmap — memory fades, slowly. */
const DANGER_DECAY = 0.985;
/** Per-dawn decay of grazing-patch memory. */
const PATCH_DECAY = 0.99;
/** A cell counts as "known danger" at this heatmap level. */
const DANGER_KNOWN = 0.35;
/** A trained flock (barkTraining > this) deters dawn eagles outright. */
const BARK_DETERS_EAGLE = 0.5;
/** Each successful bark command adds this much training (caps at 1). */
const BARK_TRAIN_STEP = 0.05;
/** Sheep within this chebyshev radius of a strike grow warier. */
const WARINESS_RADIUS = 4;

// ─── Herd memory ───────────────────────────────────────────────────────

/**
 * What the flock knows and hands down. Grazing-patch knowledge, the danger
 * heatmap and bark-training persist across dawns; lambs inherit a blend —
 * culture as heredity: a lamb born wary of a ridge it has never seen.
 */
export interface FlockMemory {
  /** Bark discipline 0..1 — raised by trainBark, never decays (investment compounds). */
  barkTraining: number;
  /** Per-cell grazing-patch esteem 0..1 (where the good grass was). */
  patches: number[][];
  /** Total lamb-memory transfers performed (the elders' tales counter). */
  transfers: number;
}

/** Predator actors. The eagle stoops at dawn; the bear haunts the honey-tree. */
export interface PredatorState {
  eagle: {
    /** True only on the dawn tick the stoop resolves (render the shadow). */
    active: boolean;
    pos: Position | null;
  };
  bear: {
    present: boolean;
    arrivedDay: number;
    pos: Position | null;
    /** Sheep already scared this visit (one scare each — it learns too). */
    scared: Record<string, boolean>;
  };
}

// ─── State ─────────────────────────────────────────────────────────────────

export type RanchEvent =
  | { type: 'season-turn'; season: SeasonName; day: number }
  | { type: 'eagle-strike'; lambId: string; pos: Position }
  | { type: 'eagle-deterred'; lambId: string }
  | { type: 'eagle-dodged'; lambId: string }
  | { type: 'bear-arrived'; pos: Position; day: number }
  | { type: 'bear-left'; day: number }
  | { type: 'bear-scare'; sheepId: string; pos: Position }
  | { type: 'lamb-genome'; id: string; name: string }
  | { type: 'memory-transferred'; lambId: string; wariness: number }
  | { type: 'shear'; sheepId: string; kg: number }
  | { type: 'spin'; kg: number; skeins: number }
  | { type: 'trade'; skeins: number; coins: number }
  | { type: 'buy-hay'; bales: number; coins: number }
  | { type: 'feed-day'; balesEaten: number; bought: number; shortfall: number };

export interface RanchState {
  seed: number;
  tick: number;
  rng: RanchRng;
  world: RanchWorldModel;
  /** hour/day mirror of sim.ts's clock (fed via ctx; ranch never owns time). */
  hour: number;
  day: number;
  /** Per-cell grazing quality 0..1 (grazeable cells only). */
  land: number[][];
  /** Per-cell all-time minimum quality (recovery reporting). */
  landMin: number[][];
  /** Inherited danger heatmap 0..1 — strikes write it, dawns fade it, lambs receive it. */
  danger: number[][];
  /** Per-sheep wariness 0..1 (individual memory of predation). */
  wariness: Record<string, number>;
  /** Day each sheep was born (founders: day 0; lambs: the sim's birth dawn). */
  birthDay: Record<string, number>;
  /** The flock's shared, handed-down knowledge. */
  memory: FlockMemory;
  /** Eagle + bear state. */
  predators: PredatorState;
  /** Events produced by the most recent stepRanch — read, react, move on. */
  events: RanchEvent[];
}

/** Context the store feeds stepRanch each cadence tick (lockstep with sim). */
export interface RanchCtxInput {
  /** sim.ts's dayNight.hour — the ranch ticks when the sim ticks. */
  hour: number;
  /** sim.ts's dayNight.day. */
  day: number;
  playerPos: Position;
  sheep: ReadonlyArray<{ id: string; pos: Position; collected: boolean }>;
  /** sim.ts's most recent events (lamb births roll THERE; the ranch answers). */
  simEvents?: ReadonlyArray<SimEvent>;
}

/** Founders were "born" before day 1 (never lambs to the eagle). */
function initBirthDays(world: WorldDef): Record<string, number> {
  const bd: Record<string, number> = {};
  world.sheepPositions.forEach((_, i) => {
    bd[`sheep-${i}`] = 0;
  });
  return bd;
}

// ─── Creation ──────────────────────────────────────────────────────────────

/** Create a ranch for a world. Same world id + seed → identical ranch. */
export function createRanchForWorld(world: WorldDef, seed?: number): RanchState {
  const base = (seed ?? hashString(world.id) ^ 0x85ebca6b) >>> 0;
  const rng: RanchRng = { state: base };
  const wm = buildRanchWorld(world);
  // Pasture starts healthy but uneven — some rich patches, some thin.
  const land: number[][] = [];
  const landMin: number[][] = [];
  const danger: number[][] = [];
  const patches: number[][] = [];
  for (let y = 0; y < wm.height; y++) {
    const row: number[] = [];
    const rowMin: number[] = [];
    const dRow: number[] = [];
    const pRow: number[] = [];
    for (let x = 0; x < wm.width; x++) {
      const q = wm.grazeable[y]?.[x] ? clamp01(rngRange(rng, 0.6, 0.95)) : 0;
      row.push(q);
      rowMin.push(q);
      dRow.push(0);
      pRow.push(0);
    }
    land.push(row);
    landMin.push(rowMin);
    danger.push(dRow);
    patches.push(pRow);
  }
  const wariness: Record<string, number> = {};
  world.sheepPositions.forEach((_, i) => {
    wariness[`sheep-${i}`] = clamp01(rngRange(rng, 0.05, 0.3));
  });
  return {
    seed: base,
    tick: 0,
    rng,
    world: wm,
    hour: 8,
    day: 1,
    land,
    landMin,
    danger,
    wariness,
    birthDay: initBirthDays(world),
    memory: { barkTraining: 0, patches, transfers: 0 },
    predators: {
      eagle: { active: false, pos: null },
      bear: { present: false, arrivedDay: 0, pos: null, scared: {} },
    },
    events: [],
  };
}

// ─── Cloning ───────────────────────────────────────────────────────────────

function cloneRanch(r: RanchState): RanchState {
  return {
    ...r,
    rng: { state: r.rng.state },
    land: r.land.map((row) => [...row]),
    landMin: r.landMin.map((row) => [...row]),
    danger: r.danger.map((row) => [...row]),
    wariness: { ...r.wariness },
    birthDay: { ...r.birthDay },
    memory: {
      ...r.memory,
      patches: r.memory.patches.map((row) => [...row]),
    },
    predators: {
      eagle: { ...r.predators.eagle, pos: r.predators.eagle.pos ? { ...r.predators.eagle.pos } : null },
      bear: {
        ...r.predators.bear,
        pos: r.predators.bear.pos ? { ...r.predators.bear.pos } : null,
        scared: { ...r.predators.bear.scared },
      },
    },
    events: [],
  };
}

// ─── Land dynamics ─────────────────────────────────────────────────────────

/** Advance land one tick: sheep graze where they stand, fallow cells regrow. */
function stepLand(ranch: RanchState, ctx: RanchCtxInput, mods: SeasonMods): void {
  const { world } = ranch;
  // Which cells carry a grazing (active, uncollected) sheep this tick?
  const grazed = new Set<number>();
  for (const s of ctx.sheep) {
    if (s.collected) continue;
    if (world.grazeable[s.pos.y]?.[s.pos.x]) grazed.add(s.pos.y * world.width + s.pos.x);
  }
  for (const { x, y } of world.pastureCells) {
    const q = ranch.land[y]![x]!;
    let next = q;
    if (grazed.has(y * world.width + x)) {
      next = q - GRAZE_COST; // grazing shaves quality down
    } else {
      next = q + REGROWTH_BASE * mods.regrowth; // fallow regrows, season-modulated
    }
    next = clamp01(next);
    ranch.land[y]![x]! = next;
    if (next < ranch.landMin[y]![x]!) ranch.landMin[y]![x]! = next;
  }
}

// ─── Danger heatmap + herd memory ─────────────────────────────────────────

/** Write danger around a position (falloff by chebyshev distance, capped 0..1). */
function writeDanger(ranch: RanchState, pos: Position, radius: number, amount: number): void {
  const { width, height } = ranch.world;
  for (let y = Math.max(0, pos.y - radius); y <= Math.min(height - 1, pos.y + radius); y++) {
    for (let x = Math.max(0, pos.x - radius); x <= Math.min(width - 1, pos.x + radius); x++) {
      const d = Math.max(Math.abs(x - pos.x), Math.abs(y - pos.y));
      const falloff = 1 - d / (radius + 1);
      ranch.danger[y]![x]! = clamp01(ranch.danger[y]![x]! + amount * falloff);
    }
  }
}

/** Danger at a cell (0 for out-of-bounds). */
export function dangerAt(ranch: RanchState, x: number, y: number): number {
  return ranch.danger[y]?.[x] ?? 0;
}

/** Flock-average wariness over known sheep. */
function flockWariness(ranch: RanchState): number {
  const vals = Object.values(ranch.wariness);
  if (vals.length === 0) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

/** Sheep within WARINESS_RADIUS of a strike grow warier (falloff-scaled). */
function raiseWariness(ranch: RanchState, pos: Position, ctx: RanchCtxInput): void {
  for (const s of ctx.sheep) {
    if (s.collected) continue;
    const d = chebDist(s.pos, pos);
    if (d <= WARINESS_RADIUS) {
      const bump = 0.25 * (1 - d / (WARINESS_RADIUS + 1));
      ranch.wariness[s.id] = clamp01((ranch.wariness[s.id] ?? 0.1) + bump);
    }
  }
}

/**
 * Memory transfer at a lamb's birth — culture as heredity. The lamb's
 * inherited wariness is a convex blend: half the flock's average (what the
 * flock KNOWS) and a quarter from each parent (what its line knows), so it
 * can never exceed the bounds of what the flock already carries.
 */
export function transferMemoryToLamb(
  ranch: RanchState,
  lambId: string,
  parents: [string, string] | null,
  events: RanchEvent[],
): void {
  const flock = flockWariness(ranch);
  const pa = parents ? (ranch.wariness[parents[0]] ?? flock) : flock;
  const pb = parents ? (ranch.wariness[parents[1]] ?? flock) : flock;
  const inherited = clamp01(0.5 * flock + 0.25 * pa + 0.25 * pb);
  ranch.wariness[lambId] = inherited;
  ranch.memory.transfers += 1;
  // The flock shows the lamb the good grass: top patches get a nudge.
  const top = topPatches(ranch.memory.patches, ranch.world.pastureCells, 3);
  for (const p of top) {
    ranch.memory.patches[p.y]![p.x]! = clamp01(ranch.memory.patches[p.y]![p.x]! + 0.05);
  }
  events.push({ type: 'memory-transferred', lambId, wariness: r2(inherited) });
}

/** Top N grazing patches by remembered esteem (snapshot + lamb-seeding). */
function topPatches(
  patches: number[][],
  cells: ReadonlyArray<Position>,
  n: number,
): Position[] {
  return [...cells]
    .map((p) => ({ p, v: patches[p.y]?.[p.x] ?? 0 }))
    .filter((c) => c.v > 0.05)
    .sort((a, b) => b.v - a.v || a.p.y * 1000 + a.p.x - (b.p.y * 1000 + b.p.x))
    .slice(0, n)
    .map((c) => c.p);
}

/** Grazing writes patch memory: sheep on good grass mark the cell. */
function stepPatchMemory(ranch: RanchState, ctx: RanchCtxInput): void {
  for (const s of ctx.sheep) {
    if (s.collected) continue;
    const q = ranch.land[s.pos.y]?.[s.pos.x] ?? 0;
    if (q > 0.5) {
      ranch.memory.patches[s.pos.y]![s.pos.x]! = clamp01(
        ranch.memory.patches[s.pos.y]![s.pos.x]! + 0.01,
      );
    }
  }
}

/** Dawn: memories fade a hair — they persist across dawns, they aren't eternal. */
function decayMemories(ranch: RanchState): void {
  for (const row of ranch.danger) {
    for (let x = 0; x < row.length; x++) row[x]! *= DANGER_DECAY;
  }
  for (const row of ranch.memory.patches) {
    for (let x = 0; x < row.length; x++) row[x]! *= PATCH_DECAY;
  }
}

/**
 * Bark-training command (pure): the store calls this when a player bark
 * influences ≥ 3 sheep. Training only ever rises and caps at 1 — a trained
 * flock herds differently: barkReach = 0.6 + 0.8 × barkTraining (documented
 * for the engine; eagles are deterred outright past BARK_DETERS_EAGLE).
 */
export function trainBark(ranch: RanchState, sheepInfluenced: number): RanchState {
  const next = cloneRanch(ranch);
  if (sheepInfluenced >= 3) {
    next.memory.barkTraining = clamp01(next.memory.barkTraining + BARK_TRAIN_STEP);
  }
  return next;
}

/** Bark effectiveness multiplier the engine should apply (0.6 .. 1.4). */
export function barkReachMultiplier(ranch: RanchState): number {
  return 0.6 + 0.8 * ranch.memory.barkTraining;
}

// ─── Predators ─────────────────────────────────────────────────────────────

/** Is this sheep an eagle-vulnerable lamb (born ≤ LAMB_AGE_DAYS ago)? Founders (born day 0) never count. */
export function isLamb(ranch: RanchState, id: string, day: number): boolean {
  const born = ranch.birthDay[id];
  return born !== undefined && born > 0 && day - born <= LAMB_AGE_DAYS;
}

/**
 * Dawn eagle stoop (hour 5, spring/summer peak, autumn rare, winter never).
 * Resolution order — each layer is a system the player has invested in:
 *   1. trained bark (barkTraining > 0.5) deters the eagle outright,
 *   2. else inherited danger memory (cell ≥ DANGER_KNOWN) or high wariness
 *      lets the lamb dodge,
 *   3. else the strike lands: condition/wool loss (economics), the heatmap
 *      is written, and every sheep in sight grows warier. Kid-safe: no kill.
 */
function stepEagle(ranch: RanchState, ctx: RanchCtxInput, mods: SeasonMods, events: RanchEvent[]): void {
  ranch.predators.eagle.active = false;
  ranch.predators.eagle.pos = null;
  if (ctx.hour !== 5 || mods.eagle <= 0) return;
  if (rngNext(ranch.rng) >= mods.eagle) return;

  // Pick the most exposed lamb (lowest inherited danger at its own cell).
  let target: { id: string; pos: Position } | null = null;
  let targetDanger = Infinity;
  for (const s of ctx.sheep) {
    if (s.collected || !isLamb(ranch, s.id, ctx.day)) continue;
    const d = dangerAt(ranch, s.pos.x, s.pos.y);
    if (d < targetDanger) {
      targetDanger = d;
      target = { id: s.id, pos: { ...s.pos } };
    }
  }
  if (!target) return;

  ranch.predators.eagle.active = true;
  ranch.predators.eagle.pos = target.pos;

  if (ranch.memory.barkTraining > BARK_DETERS_EAGLE) {
    events.push({ type: 'eagle-deterred', lambId: target.id });
    writeDanger(ranch, target.pos, EAGLE_RADIUS, 0.1); // the shadow still teaches
    return;
  }
  if (targetDanger >= DANGER_KNOWN || (ranch.wariness[target.id] ?? 0) >= 0.6) {
    events.push({ type: 'eagle-dodged', lambId: target.id });
    writeDanger(ranch, target.pos, EAGLE_RADIUS, 0.15); // near-miss reinforced
    raiseWariness(ranch, target.pos, ctx);
    return;
  }
  events.push({ type: 'eagle-strike', lambId: target.id, pos: target.pos });
  writeDanger(ranch, target.pos, EAGLE_RADIUS, EAGLE_DANGER);
  raiseWariness(ranch, target.pos, ctx);
}

/**
 * The autumn bear at the honey-tree: arrives on a slow roll, haunts for
 * BEAR_VISIT_DAYS, scares sheep that graze too close (once each), writes a
 * broad danger zone, then moves on with the season.
 */
function stepBear(ranch: RanchState, ctx: RanchCtxInput, mods: SeasonMods, events: RanchEvent[]): void {
  const bear = ranch.predators.bear;
  const honey = ranch.world.honeyTree;

  if (bear.present) {
    const seasonTurned = !mods.bear;
    const stayedTooLong = ctx.day - bear.arrivedDay >= BEAR_VISIT_DAYS;
    if (seasonTurned || stayedTooLong) {
      bear.present = false;
      bear.pos = null;
      bear.scared = {};
      events.push({ type: 'bear-left', day: ctx.day });
      return;
    }
    // Scare sheep grazing within 2 cells of the honey-tree (once per visit).
    if (honey && ctx.hour >= 6 && ctx.hour <= 20) {
      for (const s of ctx.sheep) {
        if (s.collected || bear.scared[s.id]) continue;
        if (chebDist(s.pos, honey) <= 2 && rngNext(ranch.rng) < 0.2) {
          bear.scared[s.id] = true;
          events.push({ type: 'bear-scare', sheepId: s.id, pos: { ...s.pos } });
          writeDanger(ranch, honey, BEAR_RADIUS, BEAR_DANGER);
          raiseWariness(ranch, honey, ctx);
        }
      }
    }
    return;
  }

  // Not present: autumn roll to arrive at the honey-tree (daylight hours).
  if (mods.bear && honey && ctx.hour >= 6 && ctx.hour <= 20 && rngNext(ranch.rng) < 0.02) {
    bear.present = true;
    bear.arrivedDay = ctx.day;
    bear.pos = { ...honey };
    bear.scared = {};
    writeDanger(ranch, honey, BEAR_RADIUS, BEAR_DANGER);
    events.push({ type: 'bear-arrived', pos: { ...honey }, day: ctx.day });
  }
}

// ─── The step ──────────────────────────────────────────────────────────────

/**
 * Advance the ranch one tick (one hour, in lockstep with sim.ts's stepSim).
 * Returns a NEW RanchState — the input is never mutated (clone-and-step).
 */
export function stepRanch(ranch: RanchState, ctx: RanchCtxInput): RanchState {
  const next = cloneRanch(ranch);
  const events: RanchEvent[] = [];
  next.tick = ranch.tick + 1;
  next.hour = ctx.hour;
  const prevDay = next.day;
  next.day = ctx.day;

  // Season turn (fires at dawn of each season's first day: 1, 8, 15, 22).
  if (ctx.day !== prevDay && ((dayOfYear(ctx.day) - 1) % SEASON_LENGTH) === 0) {
    events.push({ type: 'season-turn', season: seasonOfDay(ctx.day), day: ctx.day });
  }

  const mods = seasonMods(ctx.day);
  stepLand(next, ctx, mods);

  // ── Herd memory: patches grow as sheep graze; dawns fade all memory ──
  stepPatchMemory(next, ctx);
  const wasDawn = ctx.hour === 5;
  if (wasDawn) decayMemories(next);

  // ── Predators: dawn eagle stoops lambs; the autumn bear haunts the honey-tree ──
  stepEagle(next, ctx, mods, events);
  stepBear(next, ctx, mods, events);

  // ── Lamb births (rolled by sim.ts) → memory transfer: culture as heredity ──
  // Note: sim.ts's lamb-born events carry parents at runtime; the declared
  // union doesn't expose it, so read it defensively (no sim.ts edits allowed).
  for (const ev of ctx.simEvents ?? []) {
    if (ev.type === 'lamb-born') {
      next.birthDay[ev.id] = ctx.day;
      next.wariness[ev.id] = next.wariness[ev.id] ?? 0.1;
      const parents = (ev as { parents?: [string, string] }).parents ?? null;
      transferMemoryToLamb(next, ev.id, parents, events);
    }
  }

  next.events = events;
  return next;
}

// ─── Snapshot API (mirrors getSimSnapshot) ─────────────────────────────────

export interface RanchSnapshot {
  tick: number;
  hour: number;
  day: number;
  season: {
    name: SeasonName;
    dayOfYear: number;
    dayOfSeason: number;
    daysUntilNext: number;
    mods: SeasonMods;
  };
  land: {
    cells: Array<{ x: number; y: number; q: number }>;
    averageHealth: number;
    degraded: number;
    /** Cells at least 0.15 above their all-time low (actively recovering). */
    recovering: number;
  };
  predators: {
    eagle: { active: boolean; pos: Position | null };
    bear: { present: boolean; pos: Position | null; daysLeft: number };
    /** Inherited danger heatmap, cells ≥ 0.05 (ghost-red lanes for renderers). */
    dangerHeatmap: Array<{ x: number; y: number; v: number }>;
  };
  memory: {
    barkTraining: number;
    /** Bark effectiveness multiplier the engine applies (0.6 .. 1.4). */
    barkReach: number;
    /** Best-remembered grazing patches (top 6). */
    topPatches: Array<{ x: number; y: number; v: number }>;
    /** Flock-average wariness 0..1. */
    wariness: number;
    /** Lambs born already knowing the flock's dangers (memory transfers). */
    transfers: number;
  };
  renderHints: {
    /** Winter overlay: every grazeable cell, intensity by winter depth. */
    snowCells: Array<{ x: number; y: number; v: number }>;
    /** Summer overlay: dry-grass tint on grazing land. */
    dryGrassCells: Array<{ x: number; y: number; v: number }>;
    honeyTree: Position | null;
    barn: Position | null;
  };
}

/**
 * Cell-level deltas for the quilt sheet / any renderer. Pure, JSON-safe,
 * cheap enough to call every render tick — mirrors sim.ts's getSimSnapshot.
 */
export function getRanchSnapshot(ranch: RanchState): RanchSnapshot {
  const season = seasonOfDay(ranch.day);
  const doy = dayOfYear(ranch.day);
  let sum = 0;
  let degraded = 0;
  let recovering = 0;
  const cells: Array<{ x: number; y: number; q: number }> = [];
  for (const { x, y } of ranch.world.pastureCells) {
    const q = ranch.land[y]![x]!;
    sum += q;
    if (q < DEGRADED_BELOW) degraded += 1;
    if (q - ranch.landMin[y]![x]! >= 0.15) recovering += 1;
    cells.push({ x, y, q: r2(q) });
  }
  const n = Math.max(1, ranch.world.pastureCells.length);

  // Render overlays are season-pure (no RNG): winter snows the pasture with
  // depth by day-of-season; summer tints the grass dry.
  const snowCells: Array<{ x: number; y: number; v: number }> = [];
  const dryGrassCells: Array<{ x: number; y: number; v: number }> = [];
  const dayOfSeason = ((doy - 1) % SEASON_LENGTH) + 1;
  for (const { x, y } of ranch.world.pastureCells) {
    if (season === 'winter') snowCells.push({ x, y, v: r2(0.35 + 0.05 * dayOfSeason) });
    if (season === 'summer') dryGrassCells.push({ x, y, v: r2(0.3 + 0.05 * dayOfSeason) });
  }

  return {
    tick: ranch.tick,
    hour: ranch.hour,
    day: ranch.day,
    season: {
      name: season,
      dayOfYear: doy,
      dayOfSeason,
      daysUntilNext: YEAR_LENGTH - doy,
      mods: SEASON_TABLE[season]!,
    },
    land: {
      cells,
      averageHealth: r2(sum / n),
      degraded,
      recovering,
    },
    predators: {
      eagle: {
        active: ranch.predators.eagle.active,
        pos: ranch.predators.eagle.pos ? { ...ranch.predators.eagle.pos } : null,
      },
      bear: {
        present: ranch.predators.bear.present,
        pos: ranch.predators.bear.pos ? { ...ranch.predators.bear.pos } : null,
        daysLeft: ranch.predators.bear.present
          ? Math.max(0, BEAR_VISIT_DAYS - (ranch.day - ranch.predators.bear.arrivedDay))
          : 0,
      },
      dangerHeatmap: (() => {
        const out: Array<{ x: number; y: number; v: number }> = [];
        for (let y = 0; y < ranch.world.height; y++) {
          for (let x = 0; x < ranch.world.width; x++) {
            const v = ranch.danger[y]?.[x] ?? 0;
            if (v >= 0.05) out.push({ x, y, v: r2(v) });
          }
        }
        return out;
      })(),
    },
    memory: {
      barkTraining: r2(ranch.memory.barkTraining),
      barkReach: r2(barkReachMultiplier(ranch)),
      topPatches: ranch.world.pastureCells
        .map((p) => ({ x: p.x, y: p.y, v: r2(ranch.memory.patches[p.y]?.[p.x] ?? 0) }))
        .filter((c) => c.v >= 0.05)
        .sort((a, b) => b.v - a.v || a.y * 1000 + a.x - (b.y * 1000 + b.x))
        .slice(0, 6),
      wariness: r2(flockWariness(ranch)),
      transfers: ranch.memory.transfers,
    },
    renderHints: {
      snowCells,
      dryGrassCells,
      honeyTree: ranch.world.honeyTree ? { ...ranch.world.honeyTree } : null,
      barn: ranch.world.barn ? { ...ranch.world.barn } : null,
    },
  };
}
