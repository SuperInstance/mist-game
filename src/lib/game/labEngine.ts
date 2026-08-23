// ═══════════════════════════════════════════════════════════════════════════
// MIST LAB ENGINE — the workbench runtime
// ═══════════════════════════════════════════════════════════════════════════
//
// Owns one experiment run end-to-end:
//   buildLabWorld()  — a 16×12 meadow from the seed: pen, campfire, crystal,
//                      optional obstacles, flowers. Same seed → same meadow.
//   createLabRun()   — world + deep sim (sim.ts) + temperament-aware boids.
//   stepLabRun()     — advances dog, flock, grass, day/night + weather sim,
//                      pens sheep, logs instrument samples at 1 Hz.
//   applyLabParam()  — knob turns become live sim edits (wind, fronts, wolf
//                      gate, temperament drift…) + "what changed" annotations.
//   getLabViewmodel()— everything the canvas layer draws, in one plain object.
//
// The deep sim (weather fronts · temperaments · day/night · wolves) comes
// from sim.ts unchanged; this file only feeds it ctx and post-processes its
// fresh states (the sim is clone-and-step, so post-editing the returned state
// is safe — nobody else holds that reference).
// ═══════════════════════════════════════════════════════════════════════════

import type { Position, WorldDef, WorldCell, Direction, SheepEntity } from './types';
import type { LineageEvent } from './lineage';
import { CellType } from './types';
import {
  createSimForWorld,
  stepSim,
  buildSimCtx,
  getSimSnapshot,
  rollTemperament,
  type SimState,
  type SimCtxInput,
  type Temperament,
  type SimSnapshot,
} from './sim';
import {
  type LabParams,
  type LabParamKey,
  type LabSample,
  type LabAnnotation,
  setLabParam,
  getLabParam,
  pushSample,
} from './lab';

// ─── Deterministic RNG (matches sim.ts's mulberry32) ───────────────────────

interface LabRng { state: number }
function rngNext(r: LabRng): number {
  r.state = (r.state + 0x6d2b79f5) | 0;
  let t = r.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function rngRange(r: LabRng, min: number, max: number): number {
  return min + rngNext(r) * (max - min);
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v: number) => clamp(v, 0, 1);

// ─── Lab world ─────────────────────────────────────────────────────────────

export const LAB_WORLD_W = 16;
export const LAB_WORLD_H = 12;

function cell(type: CellType, walkable: boolean): WorldCell {
  return { type, walkable, interactable: false };
}

/** 16×12 meadow: grass sea, pen corner, campfire + crystal anchors, flowers. */
export function buildLabWorld(params: LabParams): WorldDef {
  const rng: LabRng = { state: (params.seed * 2654435761) >>> 0 };
  const grid: WorldCell[][] = [];
  for (let y = 0; y < LAB_WORLD_H; y++) {
    const row: WorldCell[] = [];
    for (let x = 0; x < LAB_WORLD_W; x++) row.push(cell(CellType.GRASS, true));
    grid.push(row);
  }

  const setCell = (x: number, y: number, c: WorldCell) => {
    if (x >= 0 && x < LAB_WORLD_W && y >= 0 && y < LAB_WORLD_H) grid[y]![x] = c;
  };

  // Pen corner (top-right): 2×2 pen floor ringed by fence with a gap.
  if (params.penMode) {
    for (let y = 0; y <= 3; y++) {
      for (let x = 11; x <= 14; x++) {
        const isFloor = x >= 12 && x <= 13 && y >= 1 && y <= 2;
        const isGap = (x === 12 || x === 13) && y === 3; // open side facing the meadow
        setCell(x, y, isFloor
          ? cell(CellType.PEN, true)
          : isGap
            ? cell(CellType.GATE, true)
            : cell(CellType.FENCE, false));
      }
    }
  }

  // Anchors: campfire mid-meadow, crystal west (leader-influence heatmap pins to it).
  setCell(8, 6, cell(CellType.CAMPFIRE, true));
  setCell(3, 8, cell(CellType.CRYSTAL, true));

  // Flowers drift with the seed.
  for (let i = 0; i < 6; i++) {
    const x = 1 + Math.floor(rngRange(rng, 0, LAB_WORLD_W - 2));
    const y = 1 + Math.floor(rngRange(rng, 0, LAB_WORLD_H - 2));
    if (grid[y]![x]!.type === CellType.GRASS) setCell(x, y, cell(CellType.FLOWER, true));
  }

  // Obstacles: pond bottom-left, rocks, edge trees.
  if (params.placeObstacles) {
    for (const [x, y] of [[1, 9], [2, 9], [1, 10], [2, 10], [3, 10]] as Array<[number, number]>) {
      setCell(x, y, cell(CellType.WATER, false));
    }
    for (let i = 0; i < 4; i++) {
      const x = 4 + Math.floor(rngRange(rng, 0, 10));
      const y = 1 + Math.floor(rngRange(rng, 0, 10));
      if (grid[y]![x]!.type === CellType.GRASS) setCell(x, y, cell(CellType.ROCK, false));
    }
    for (const [x, y] of [[5, 0], [6, 0], [9, 11]] as Array<[number, number]>) {
      if (grid[y]![x]!.type === CellType.GRASS) setCell(x, y, cell(CellType.TREE, false));
    }
  }

  // Sheep spawn in the central meadow, spread out.
  const sheepPositions: Position[] = [];
  let guard = 0;
  while (sheepPositions.length < params.sheepCount && guard < 500) {
    guard++;
    const x = rngRange(rng, 4, 12);
    const y = rngRange(rng, 2, 10);
    if (!grid[Math.floor(y)]?.[Math.floor(x)]?.walkable) continue;
    if (sheepPositions.some((p) => Math.hypot(p.x - x, p.y - y) < 1.6)) continue;
    sheepPositions.push({ x, y });
  }
  while (sheepPositions.length < params.sheepCount) {
    sheepPositions.push({ x: rngRange(rng, 4, 12), y: rngRange(rng, 2, 10) });
  }

  return {
    id: `lab-${params.seed}`,
    name: 'The Lab',
    subtitle: 'The Experiment Meadow',
    description: 'A fenced meadow where every knob is a question.',
    grid,
    playerStart: { x: 2, y: 2 },
    sheepPositions,
    penPositions: params.penMode
      ? [{ x: 12, y: 1 }, { x: 13, y: 1 }, { x: 12, y: 2 }, { x: 13, y: 2 }]
      : [],
    teachings: [],
    discoveries: [],
    quests: [],
    width: LAB_WORLD_W,
    height: LAB_WORLD_H,
    season: 'summer',
    ambientSound: 'farm',
    enableFlocking: true,
    enableBark: true,
    aiTheme: { concept: 'Emergence & Experimentation', explanation: 'The Lab lets children run controlled experiments on a flocking system — the same loop scientists and ML engineers use every day.' },
    difficulty: 1,
  };
}

// ─── Lab sheep (boids with temperament) ────────────────────────────────────

export interface LabSheep {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fleeing: number;    // seconds of flee remaining
  fleeingFrom: 'dog' | 'bark' | 'wolf' | null;
  penned: boolean;
  variant: number;
  barkPush: { x: number; y: number } | null; // last bark direction push
}

export interface LabDog {
  x: number;
  y: number;
  facing: Direction;
  barkFlash: number;   // 0..1 decaying
  lastBarkTime: number;
  lastBarkDir: Direction | null;
}

export interface LabRun {
  params: LabParams;
  world: WorldDef;
  sim: SimState;
  snapshot: SimSnapshot;        // refreshed after each sim step
  rng: LabRng;                  // lab-local determinism (extras, summons)
  baseWind: number;             // sim wind at creation (windSpeed multiplies it)
  sheep: LabSheep[];
  dog: LabDog;
  grass: number[][];            // 0..1 height per cell
  landHealth: number;           // 0..1 — soil condition (the land's memory)
  grazableCells: number;        // cells that grow grass (K estimate input)
  lastLandBand: number;         // last announced land band (2=ok, 1=tiring, 0=bare)
  history: LineageEvent[];      // dawns + lambs (the lineage log)
  samples: LabSample[];
  freeSheep: number[];          // parallel to samples — free (unpenned) count
  wolfPanics: Array<{ t: number; hour: number }>;
  annotations: LabAnnotation[];
  events: string[];             // human-readable event feed (recent first)
  runSeconds: number;
  simAccum: number;             // seconds until next sim hour-step
  sampleAccum: number;          // seconds until next instrument sample
  nextExtraId: number;
  penCells: Position[];
}

// ─── Creation ──────────────────────────────────────────────────────────────

function blendToward(t: Temperament, mix: LabParams['mix'], k: number): Temperament {
  return {
    skittish: clamp01(t.skittish + (mix.skittish - t.skittish) * k),
    curious: clamp01(t.curious + (mix.curious - t.curious) * k),
    leader: clamp01(t.leader + (mix.leader - t.leader) * k),
    loyal: clamp01(t.loyal + (mix.loyal - t.loyal) * k),
  };
}

export function createLabRun(params: LabParams): LabRun {
  const world = buildLabWorld(params);
  const sim = createSimForWorld(world, (params.seed * 2246822519) >>> 0);
  sim.dayNight.hour = Math.round(params.timeOfDayStart);
  // Temperaments reflect the population mix at spawn (50% blend).
  for (const id of Object.keys(sim.flock.temperaments)) {
    sim.flock.temperaments[id] = blendToward(sim.flock.temperaments[id]!, params.mix, 0.5);
  }
  const baseWind = sim.weather.windSpeed;

  const sheep: LabSheep[] = world.sheepPositions.map((p, i) => ({
    id: `sheep-${i}`,
    x: p.x,
    y: p.y,
    vx: 0,
    vy: 0,
    fleeing: 0,
    fleeingFrom: null,
    penned: false,
    variant: i % 4,
    barkPush: null,
  }));

  const grass: number[][] = [];
  for (let y = 0; y < LAB_WORLD_H; y++) {
    const row: number[] = [];
    for (let x = 0; x < LAB_WORLD_W; x++) {
      const t = world.grid[y]![x]!.type;
      row.push(t === CellType.GRASS || t === CellType.FLOWER ? 0.7 + 0.3 * rngNext(sim.rng) : 0);
    }
    grass.push(row);
  }

  const penCells: Position[] = [];
  if (params.penMode) {
    for (let y = 0; y < LAB_WORLD_H; y++) {
      for (let x = 0; x < LAB_WORLD_W; x++) {
        if (world.grid[y]![x]!.type === CellType.PEN) penCells.push({ x, y });
      }
    }
  }

  let grazableCells = 0;
  for (const row of grass) for (const h of row) if (h > 0) grazableCells++;

  const run: LabRun = {
    params: { ...params, mix: { ...params.mix } },
    world,
    sim,
    snapshot: getSimSnapshot(sim),
    rng: { state: (params.seed * 1013904223) >>> 0 },
    baseWind,
    sheep,
    dog: { x: 2, y: 2, facing: 'down', barkFlash: 0, lastBarkTime: -99, lastBarkDir: null },
    grass,
    landHealth: 1,
    grazableCells,
    lastLandBand: 2,
    history: [],
    samples: [],
    freeSheep: [],
    wolfPanics: [],
    annotations: [],
    events: [],
    runSeconds: 0,
    simAccum: 0,
    sampleAccum: 0,
    nextExtraId: 1,
    penCells,
  };
  run.snapshot = getSimSnapshot(postProcessSim(run, sim));
  sampleNow(run); // first datapoint so charts start alive
  return run;
}

// ─── Sim post-processing (the knob → sim bridge) ───────────────────────────

/** Weather front summoned now (Weather tab "Send one now" button). */
export function summonFront(run: LabRun, kind: 'rain' | 'sun' | 'fog'): void {
  const w = run.sim.weather;
  const vx = Math.cos(w.windAngle) * w.windSpeed;
  const vy = Math.sin(w.windAngle) * w.windSpeed;
  let cx = 0;
  let cy = 0;
  if (Math.abs(vx) >= Math.abs(vy)) {
    cy = rngRange(run.rng, 0, LAB_WORLD_H);
    cx = vx > 0 ? -3 : LAB_WORLD_W + 3;
  } else {
    cx = rngRange(run.rng, 0, LAB_WORLD_W);
    cy = vy > 0 ? -3 : LAB_WORLD_H + 3;
  }
  w.fronts.push({
    id: w.nextFrontId++,
    kind,
    cx,
    cy,
    radius: rngRange(run.rng, 4, 7),
    intensity: 0.95,
    age: 0,
    ttl: 55,
  });
  run.events.unshift(`🌬 Summoned a ${kind} front`);
}

/**
 * Apply knob-driven edits to a FRESH sim state returned by stepSim (safe —
 * clone-and-step means we hold the only reference). Mutates + returns it.
 */
function postProcessSim(run: LabRun, sim: SimState): SimState {
  const p = run.params;
  // Wind: multiplier over the run's base wind.
  sim.weather.windSpeed = run.baseWind * p.windSpeed;
  // Front rate: scale the spawn cooldown (smaller = more fronts).
  if (p.frontRate !== 1) {
    sim.weather.spawnCooldown = Math.max(2, Math.round(sim.weather.spawnCooldown / p.frontRate));
  }
  // Forced front kind: rewrite any just-spawned front (age 0).
  if (p.frontKind !== 'auto') {
    for (const f of sim.weather.fronts) {
      if (f.age === 0) f.kind = p.frontKind;
    }
  }
  // Wolf gate.
  if (!p.wolfSpawn && sim.dayNight.wolves.length > 0) sim.dayNight.wolves = [];
  // Firefly density.
  const want = Math.round(p.fireflyDensity);
  if (sim.dayNight.fireflies.length > want) {
    sim.dayNight.fireflies = sim.dayNight.fireflies.slice(0, want);
  }
  return sim;
}

// ─── Metrics ───────────────────────────────────────────────────────────────

export interface LabMetrics {
  cohesion: number;
  herdRadius: number;
  noise: number;
  light: number;
  fog: number;
  flockCount: number;
  penned: number;
  avgLoyalty: number;
  centroid: Position;
}

/** Cluster sheep by proximity (union-find, threshold 2.5 cells). */
export function clusterSheep(sheep: LabSheep[]): number[][] {
  const free = sheep.filter((s) => !s.penned);
  const parent = free.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  for (let i = 0; i < free.length; i++) {
    for (let j = i + 1; j < free.length; j++) {
      if (Math.hypot(free[i]!.x - free[j]!.x, free[i]!.y - free[j]!.y) <= 2.5) union(i, j);
    }
  }
  const groups = new Map<number, number[]>();
  free.forEach((s, i) => {
    const r = find(i);
    const g = groups.get(r) ?? [];
    g.push(i);
    groups.set(r, g);
  });
  return [...groups.values()];
}

export function computeMetrics(run: LabRun): LabMetrics {
  const free = run.sheep.filter((s) => !s.penned);
  const centroid: Position = free.length
    ? { x: free.reduce((a, s) => a + s.x, 0) / free.length, y: free.reduce((a, s) => a + s.y, 0) / free.length }
    : { x: LAB_WORLD_W / 2, y: LAB_WORLD_H / 2 };
  const dists = free.map((s) => Math.hypot(s.x - centroid.x, s.y - centroid.y)).sort((a, b) => a - b);
  const radius = free.length ? dists[Math.min(dists.length - 1, Math.floor(dists.length * 0.9))]! : 0;
  const nearCount = free.filter((s) => Math.hypot(s.x - centroid.x, s.y - centroid.y) <= 3).length;
  const rainAtFlock = run.snapshot.weather.cells
    .filter((c) => c.kind === 'rain' && Math.hypot(c.x - centroid.x, c.y - centroid.y) < 6)
    .reduce((m, c) => Math.max(m, c.intensity), 0);
  const fogAtFlock = run.snapshot.weather.cells
    .filter((c) => c.kind === 'fog' && Math.hypot(c.x - centroid.x, c.y - centroid.y) < 6)
    .reduce((m, c) => Math.max(m, c.intensity), 0);
  const loyalties = Object.values(run.sim.flock.temperaments);
  const clusters = clusterSheep(run.sheep);
  return {
    cohesion: free.length ? nearCount / free.length : 0,
    herdRadius: radius,
    noise: clamp01(Math.max(rainAtFlock, run.params.barkNoise * 0.8)),
    light: run.snapshot.dayNight.lightLevel,
    fog: fogAtFlock,
    flockCount: clusters.length,
    penned: run.sheep.length ? run.sheep.filter((s) => s.penned).length / run.sheep.length : 0,
    avgLoyalty: loyalties.length ? loyalties.reduce((a, t) => a + t.loyal, 0) / loyalties.length : 0,
    centroid,
  };
}

// ─── Stepping ──────────────────────────────────────────────────────────────

// ─── Grazing & land (the Mellon wing) ─────────────────────────────────────

/** Grass a free sheep eats per second (matches the graze term below). */
export const GRAZE_RATE = 0.35;

/** Land-health threshold: recovery wants a rested, green meadow. */
const RECOVER_MEAN = 0.5;

/**
 * Carrying capacity, K — the teaching number. How many sheep this meadow can
 * feed sustainably at the current regrowth rate and soil condition:
 *   K = (cells × regrowth per cell per second × soil factor) / graze per sheep.
 * Emergence made countable: the flock starves or thrives depending on which
 * side of K it stands. An estimate — sun-blessed cells regrow faster, so the
 * real meadow is a shade kinder than the number.
 */
export function estimateCarryingCapacity(
  grazableCells: number,
  grassRegrowth: number,
  landHealth: number,
): number {
  const supply = grazableCells * grassRegrowth * 0.03 * (0.15 + 0.85 * landHealth);
  return GRAZE_RATE > 0 ? supply / GRAZE_RATE : 0;
}

/** Mean grass height; over ALL grazable cells when told how many there are
 *  (bare-but-alive cells included — desertification must stay visible), else
 *  over the cells currently growing. */
export function meanGrass(grass: number[][], grazableCells?: number): number {
  let sum = 0;
  let n = 0;
  for (const row of grass) {
    for (const h of row) {
      if (h > 0) { sum += h; n++; }
    }
  }
  const denom = grazableCells && grazableCells > 0 ? grazableCells : n;
  return denom > 0 ? sum / denom : 0;
}

export interface LabInput {
  /** Pointer target in grid units (dog walks there); null = stay. */
  pointer: Position | null;
  /** Bark requested this frame (edge-triggered by caller). */
  bark: boolean;
}

const DOG_SPEED = 5.5;      // cells/sec
const SHEEP_MAX_SPEED = 2.6; // cells/sec
const NEIGHBOR_RADIUS = 2.6;
const FLEE_SPEED = 3.4;

function isWalkableAt(run: LabRun, x: number, y: number): boolean {
  if (x < 0.35 || x > LAB_WORLD_W - 0.35 || y < 0.35 || y > LAB_WORLD_H - 0.35) return false;
  return run.world.grid[Math.floor(y)]?.[Math.floor(x)]?.walkable ?? false;
}

/** Temperament-aware boids step for one sheep. simCtx is built once per frame. */
function stepSheep(run: LabRun, s: LabSheep, leaderId: string | null, dt: number, simCtx: ReturnType<typeof buildSimCtx>): void {
  const p = run.params;

  const temperament = run.sim.flock.temperaments[s.id];
  const skittish = temperament?.skittish ?? 0.5;
  const curious = temperament?.curious ?? 0.5;
  const loyal = temperament?.loyal ?? 0.5;
  const isLeader = s.id === leaderId;

  const light = run.snapshot.dayNight.lightLevel;
  const isNight = light < 0.3;
  const rainAtSheep = simCtx.weather.rainAt(s.x, s.y);
  const sunAtSheep = simCtx.weather.sunAt(s.x, s.y);

  // ── Neighbor forces (classic boids) ──
  // The land pushes back: a tired meadow scatters the flock — cohesion
  // weakens and hungry sheep range wider for grass (the Mellon lesson:
  // carrying capacity shows up in the flock's shape, not just the grass).
  const landFactor = p.landFeedback ? (0.4 + 0.6 * run.landHealth) : 1;
  const hunger = p.landFeedback ? (1 - run.landHealth) : 0;
  let sepX = 0, sepY = 0, aliX = 0, aliY = 0, cohX = 0, cohY = 0, n = 0;
  for (const o of run.sheep) {
    if (o === s || o.penned) continue;
    const dx = o.x - s.x;
    const dy = o.y - s.y;
    const d = Math.hypot(dx, dy);
    if (d > NEIGHBOR_RADIUS || d < 1e-6) continue;
    n++;
    sepX -= dx / (d * d);
    sepY -= dy / (d * d);
    aliX += o.vx;
    aliY += o.vy;
    cohX += dx;
    cohY += dy;
  }
  let ax = 0;
  let ay = 0;
  if (n > 0) {
    ax += p.separation * sepX * 2.2;
    ay += p.separation * sepY * 2.2;
    ax += p.alignment * (aliX / n) * 0.8;
    ay += p.alignment * (aliY / n) * 0.8;
    ax += p.cohesion * (cohX / n) * 0.55 * landFactor;
    ay += p.cohesion * (cohY / n) * 0.55 * landFactor;
  }

  // ── Night huddle / sun scatter ──
  if (isNight) { ax += p.cohesion * (cohX / Math.max(1, n)) * 0.4; ay += p.cohesion * (cohY / Math.max(1, n)) * 0.4; }
  if (sunAtSheep > 0.3) {
    ax += (Math.random() - 0.5) * 2.2 * sunAtSheep;
    ay += (Math.random() - 0.5) * 2.2 * sunAtSheep;
  }

  // ── Loyal sheep trail the leader; leaders forge ahead ──
  if (leaderId && !isLeader) {
    const leader = run.sheep.find((sh) => sh.id === leaderId);
    if (leader && !leader.penned) {
      const dxL = leader.x - s.x;
      const dyL = leader.y - s.y;
      const dL = Math.max(0.4, Math.hypot(dxL, dyL));
      if (dL > 1.2) {
        ax += (dxL / dL) * loyal * 1.6;
        ay += (dyL / dL) * loyal * 1.6;
      }
    }
  } else {
    // The leader wanders with purpose — the flock follows that drift.
    ax += (Math.random() - 0.5) * 0.9;
    ay += (Math.random() - 0.5) * 0.9;
  }

  // ── Curious sheep drift to the dog at mid distance ──
  const dog = run.dog;
  const dDog = Math.hypot(dog.x - s.x, dog.y - s.y);
  if (s.fleeing <= 0 && dDog > 2.5 && dDog < 7) {
    ax += ((dog.x - s.x) / dDog) * curious * 0.55;
    ay += ((dog.y - s.y) / dDog) * curious * 0.55;
  }

  // ── Graze: curious sheep seek tall grass nearby; everyone forages when
  //    the land is tired (hunger overrides curiosity) ──
  if (s.fleeing <= 0 && (curious > 0.35 || hunger > 0.5)) {
    const gx = Math.floor(s.x);
    const gy = Math.floor(s.y);
    let bestH = run.grass[gy]?.[gx] ?? 0;
    let bx = 0;
    let by = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
      const h = run.grass[gy + dy]?.[gx + dx] ?? 0;
      if (h > bestH + 0.15) { bestH = h; bx = dx; by = dy; }
    }
    if (bx !== 0 || by !== 0) {
      ax += bx * (curious + hunger * 0.4) * 0.35;
      ay += by * (curious + hunger * 0.4) * 0.35;
    }
  }

  // ── Flee logic: dog proximity / bark / wolves ──
  const fleeRadius = 1.6 + skittish * 1.4;
  let threatX = 0;
  let threatY = 0;
  let threatMag = 0;
  for (const w of run.snapshot.dayNight.wolves) {
    const dW = Math.hypot(w.x - s.x, w.y - s.y);
    if (dW < 4) {
      threatX += (s.x - w.x) / Math.max(0.3, dW);
      threatY += (s.y - w.y) / Math.max(0.3, dW);
      threatMag = Math.max(threatMag, 1 - dW / 4);
      s.fleeing = Math.max(s.fleeing, 1.0);
      s.fleeingFrom = 'wolf';
    }
  }
  const barking = run.runSeconds - dog.lastBarkTime < 1.1;
  if (barking && dDog <= run.params.barkRadius * (1 - 0.35 * rainAtSheep) * (1 - 0.3 * run.params.barkNoise)) {
    s.fleeing = Math.max(s.fleeing, 1.0 + skittish * 0.6);
    s.fleeingFrom = 'bark';
  } else if (dDog < fleeRadius) {
    s.fleeing = Math.max(s.fleeing, 0.55);
    s.fleeingFrom = 'dog';
  }

  if (s.fleeing > 0) {
    s.fleeing -= dt;
    let fx = s.x - dog.x;
    let fy = s.y - dog.y;
    const dF = Math.max(0.4, Math.hypot(fx, fy));
    fx /= dF;
    fy /= dF;
    // Rain noise: panicked sheep mishear and wobble off-axis.
    const jitter = rainAtSheep * 0.9 + run.params.barkNoise * 0.5;
    fx += (Math.random() - 0.5) * jitter;
    fy += (Math.random() - 0.5) * jitter;
    if (threatMag > 0) {
      fx += threatX * 1.5;
      fy += threatY * 1.5;
    }
    if (s.barkPush) {
      fx += s.barkPush.x * 1.2;
      fy += s.barkPush.y * 1.2;
    }
    ax = fx * 6;
    ay = fy * 6;
  } else {
    s.fleeingFrom = null;
    // Idle wander — hungry sheep on tired land wander further afield.
    ax += (Math.random() - 0.5) * (1.1 + hunger * 1.8) * (isNight ? 0.4 : 1);
    ay += (Math.random() - 0.5) * (1.1 + hunger * 1.8) * (isNight ? 0.4 : 1);
  }

  // ── Integrate velocity (steering = relaxed approach to target vel) ──
  const maxSpeed = s.fleeing > 0 ? FLEE_SPEED : SHEEP_MAX_SPEED * (isNight ? 0.7 : 1);
  s.vx += (ax - s.vx * 1.4) * dt * 3.2;
  s.vy += (ay - s.vy * 1.4) * dt * 3.2;
  const speed = Math.hypot(s.vx, s.vy);
  if (speed > maxSpeed) {
    s.vx = (s.vx / speed) * maxSpeed;
    s.vy = (s.vy / speed) * maxSpeed;
  }

  // ── Move with obstacle avoidance ──
  let nx = s.x + s.vx * dt;
  let ny = s.y + s.vy * dt;
  if (!isWalkableAt(run, nx, s.y)) { nx = s.x; s.vx *= -0.4; }
  if (!isWalkableAt(run, nx, ny)) { ny = s.y; s.vy *= -0.4; }
  s.x = clamp(nx, 0.4, LAB_WORLD_W - 0.4);
  s.y = clamp(ny, 0.4, LAB_WORLD_H - 0.4);

  // ── Pen collection: calm sheep standing on pen floor are penned ──
  if (run.params.penMode && s.fleeing <= 0) {
    const c = run.world.grid[Math.floor(s.y)]?.[Math.floor(s.x)];
    if (c?.type === CellType.PEN) {
      s.penned = true;
      s.vx = 0;
      s.vy = 0;
    }
  }
}

/** Advance the whole lab one frame. Returns the same run (mutated in place —
 *  the React layer keeps it in a ref and reads via getLabViewmodel). */
export function stepLabRun(run: LabRun, dtRaw: number, input: LabInput): LabRun {
  const dt = Math.min(dtRaw, 0.05);
  run.runSeconds += dt;
  const p = run.params;

  // ── Dog ──
  const dog = run.dog;
  if (input.pointer) {
    const dx = input.pointer.x - dog.x;
    const dy = input.pointer.y - dog.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.35) {
      dog.x += (dx / d) * DOG_SPEED * dt;
      dog.y += (dy / d) * DOG_SPEED * dt;
      dog.facing = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    }
  }
  if (input.bark) {
    dog.lastBarkTime = run.runSeconds;
    dog.lastBarkDir = dog.facing;
    dog.barkFlash = 1;
    const dirDelta: Record<Direction, Position> = {
      up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
    };
    const dd = dirDelta[dog.facing];
    for (const s of run.sheep) s.barkPush = { x: dd.x, y: dd.y };
  } else {
    for (const s of run.sheep) if (run.runSeconds - dog.lastBarkTime > 1.1) s.barkPush = null;
  }
  dog.barkFlash = Math.max(0, dog.barkFlash - dt * 1.8);

  // ── Flock ──
  const leaderId = run.snapshot.temperaments.leaderId;
  const ctxInput: SimCtxInput = {
    playerPos: { x: dog.x, y: dog.y },
    sheep: run.sheep.map((s) => ({ id: s.id, pos: { x: s.x, y: s.y }, collected: s.penned })),
  };
  const simCtx = buildSimCtx(run.sim, ctxInput.sheep);
  for (const s of run.sheep) {
    if (s.penned) continue;
    stepSheep(run, s, leaderId, dt, simCtx);
  }

  // ── Grass: regrow (sun helps), sheep graze; the land keeps score ──
  const meanGrassNow = meanGrass(run.grass, run.grazableCells);
  const soil = p.landFeedback ? (0.15 + 0.85 * run.landHealth) : 1;
  // Land health, from grazing PRESSURE (demand vs supply — the carrying
  // capacity lesson, felt): demand past supply tires the soil at a rate that
  // grows with the overshoot; well under capacity, it heals slowly.
  if (p.landFeedback) {
    const supply = run.grazableCells * p.grassRegrowth * 0.03 * soil;
    const demand = run.sheep.filter((s) => !s.penned).length * GRAZE_RATE;
    const pressure = supply > 1e-9 ? demand / supply : 10;
    if (pressure > 1) {
      run.landHealth = clamp01(run.landHealth - 0.01 * Math.min(1, pressure - 1) * dt);
    } else if (pressure < 0.6 && meanGrassNow > RECOVER_MEAN) {
      run.landHealth = clamp01(run.landHealth + 0.006 * dt);
    }
    const band = run.landHealth > 0.6 ? 2 : run.landHealth > 0.3 ? 1 : 0;
    if (band !== run.lastLandBand) {
      run.lastLandBand = band;
      run.events.unshift(
        band === 1 ? '🟫 The land is tiring — grass comes back slower now'
          : band === 0 ? '🏜 Bare earth spreads — the flock hunts for every blade'
            : '🌱 The meadow breathes again');
    }
  }
  const regrow = p.grassRegrowth * 0.03 * soil * dt;
  const sunCells = new Set(run.snapshot.weather.cells.filter((c) => c.kind === 'sun').map((c) => `${c.x},${c.y}`));
  for (let y = 0; y < LAB_WORLD_H; y++) {
    for (let x = 0; x < LAB_WORLD_W; x++) {
      if (run.grass[y]![x]! > 0) {
        run.grass[y]![x] = clamp01(run.grass[y]![x]! + regrow * (sunCells.has(`${x},${y}`) ? 2 : 1));
      } else if (run.grass[y]![x]! === 0 && p.grassRegrowth > 0) {
        // Bare soil revegetates at a tenth speed — desertification heals slow.
        run.grass[y]![x] = Math.min(0.02, regrow * 0.1);
      }
    }
  }
  for (const s of run.sheep) {
    if (s.penned) continue;
    const gx = Math.floor(s.x);
    const gy = Math.floor(s.y);
    if (run.grass[gy]?.[gx]) run.grass[gy]![gx]! = clamp01(run.grass[gy]![gx]! - GRAZE_RATE * dt);
  }

  // ── Deep sim cadence: one step per dayLength seconds = one hour ──
  run.simAccum += dt;
  while (run.simAccum >= p.dayLength) {
    run.simAccum -= p.dayLength;
    const next = postProcessSim(run, stepSim(run.sim, ctxInput));
    run.sim = next;
    run.snapshot = getSimSnapshot(next);

    for (const ev of next.events) {
      if (ev.type === 'wolf-panic') {
        run.wolfPanics.push({ t: run.runSeconds, hour: next.dayNight.hour });
        run.events.unshift(`🐺 Wolf panic at ${String(next.dayNight.hour).padStart(2, '0')}:00`);
      } else if (ev.type === 'lamb-born') {
        run.sheep.push({
          id: ev.id,
          x: clamp(ev.pos.x, 1, LAB_WORLD_W - 1),
          y: clamp(ev.pos.y, 1, LAB_WORLD_H - 1),
          vx: 0, vy: 0, fleeing: 0, fleeingFrom: null, penned: false,
          variant: run.sheep.length % 4, barkPush: null,
        });
        run.events.unshift(`🐑 A lamb was born (gen ${next.flock.generations})`);
        // Lineage log: parents + rolled temperament feed the Generations view.
        run.history.push({
          t: Math.round(run.runSeconds * 10) / 10,
          day: next.dayNight.day,
          hour: next.dayNight.hour,
          kind: 'lamb',
          id: ev.id,
          parents: ev.parents ?? null,
          temperament: { ...ev.temperament },
        });
      } else if (ev.type === 'nightfall') {
        run.events.unshift(`🌙 Nightfall — day ${ev.day}`);
      } else if (ev.type === 'dawn') {
        run.events.unshift(`🌅 Dawn of day ${ev.day}`);
        run.history.push({
          t: Math.round(run.runSeconds * 10) / 10,
          day: ev.day,
          hour: 5,
          kind: 'dawn',
        });
      }
    }
  }

  // ── Instrument sampling at 1 Hz ──
  run.sampleAccum += dt;
  if (run.sampleAccum >= 1) {
    run.sampleAccum -= 1;
    sampleNow(run);
  }

  return run;
}

function sampleNow(run: LabRun): void {
  const m = computeMetrics(run);
  run.samples = pushSample(run.samples, {
    t: Math.round(run.runSeconds * 10) / 10,
    cohesion: Math.round(m.cohesion * 1000) / 1000,
    herdRadius: Math.round(m.herdRadius * 100) / 100,
    noise: Math.round(m.noise * 1000) / 1000,
    light: Math.round(m.light * 1000) / 1000,
    fog: Math.round(m.fog * 1000) / 1000,
    flockCount: m.flockCount,
    penned: Math.round(m.penned * 1000) / 1000,
    avgLoyalty: Math.round(m.avgLoyalty * 1000) / 1000,
    landHealth: Math.round(run.landHealth * 1000) / 1000,
    grass: Math.round(meanGrass(run.grass, run.grazableCells) * 1000) / 1000,
    day: run.sim.dayNight.day,
    hour: run.sim.dayNight.hour,
  });
  run.freeSheep.push(run.sheep.filter((s) => !s.penned).length);
  if (run.events.length > 30) run.events.length = 30;
}

// ─── Knob application (live edits + annotations) ───────────────────────────

const REBUILD_KEYS = new Set<string>(['seed', 'penMode', 'placeObstacles']);

/**
 * Apply a knob change to a live run. Structural keys (seed/pen/obstacles)
 * rebuild the meadow; everything else edits in place so the experiment
 * continues. Returns the (possibly new) run and records a "what changed"
 * annotation for the instrument panel.
 */
export function applyLabParam(run: LabRun, key: LabParamKey, value: number | boolean | string): LabRun {
  const before = getLabParam(run.params, key);
  const nextParams = setLabParam(run.params, key, value);
  const fmt = (v: number | boolean | string) => (typeof v === 'number' ? Math.round(v * 100) / 100 : String(v));

  // Annotation first — the instrument panel pins the change in time.
  const label = `${String(key).replace('mix.', '')} ${fmt(before)} → ${fmt(value)}`;
  run.annotations.push({ t: Math.round(run.runSeconds * 10) / 10, label });

  if (REBUILD_KEYS.has(String(key))) {
    const fresh = createLabRun(nextParams);
    fresh.annotations = run.annotations;
    fresh.events = [...run.events];
    fresh.events.unshift(`🌱 Meadow rebuilt (seed ${nextParams.seed})`);
    return fresh;
  }

  run.params = nextParams;

  if (String(key).startsWith('mix.')) {
    // Population temperament drifts 30% toward the new mix target.
    for (const id of Object.keys(run.sim.flock.temperaments)) {
      run.sim.flock.temperaments[id] = blendToward(run.sim.flock.temperaments[id]!, nextParams.mix, 0.3);
    }
  } else if (key === 'windSpeed') {
    run.sim.weather.windSpeed = run.baseWind * nextParams.windSpeed;
    run.snapshot = getSimSnapshot(run.sim);
  } else if (key === 'sheepCount') {
    resizeFlock(run, nextParams.sheepCount);
  } else if (key === 'frontKind' && nextParams.frontKind !== 'auto') {
    summonFront(run, nextParams.frontKind);
  } else if (key === 'fireflyDensity') {
    const want = Math.round(nextParams.fireflyDensity);
    if (run.sim.dayNight.fireflies.length > want) {
      run.sim.dayNight.fireflies = run.sim.dayNight.fireflies.slice(0, want);
    }
    run.snapshot = getSimSnapshot(run.sim);
  } else if (key === 'wolfSpawn' && !nextParams.wolfSpawn) {
    run.sim.dayNight.wolves = [];
    run.snapshot = getSimSnapshot(run.sim);
  }
  return run;
}

function resizeFlock(run: LabRun, target: number): void {
  const cur = run.sheep;
  if (target < cur.length) {
    // Retire non-leader sheep from the tail.
    const leaderId = run.snapshot.temperaments.leaderId;
    let toRemove = cur.length - target;
    for (let i = cur.length - 1; i >= 0 && toRemove > 0; i--) {
      if (cur[i]!.id !== leaderId && !cur[i]!.penned) { cur.splice(i, 1); toRemove--; }
    }
    // Still too many (all penned/leader)? remove from the tail regardless.
    while (cur.length > target) cur.pop();
    return;
  }
  while (cur.length < target) {
    const id = `sheep-extra-${run.nextExtraId++}`;
    const t = blendToward(rollTemperament(run.rng, run.nextExtraId), run.params.mix, 0.5);
    run.sim.flock.temperaments[id] = t;
    // A newcomer joins mid-run — logged for the lineage view (unknown parents).
    run.history.push({
      t: Math.round(run.runSeconds * 10) / 10, day: run.sim.dayNight.day,
      hour: run.sim.dayNight.hour, kind: 'lamb', id, parents: null,
      temperament: { ...t },
    });
    // Spawn near the flock centroid.
    const m = computeMetrics(run);
    cur.push({
      id,
      x: clamp(m.centroid.x + (rngNext(run.rng) - 0.5) * 4, 1, LAB_WORLD_W - 1),
      y: clamp(m.centroid.y + (rngNext(run.rng) - 0.5) * 4, 1, LAB_WORLD_H - 1),
      vx: 0, vy: 0, fleeing: 0, fleeingFrom: null, penned: false,
      variant: cur.length % 4, barkPush: null,
    });
  }
}

// ─── Viewmodel (feeds the canvas draw layer) ───────────────────────────────

export interface LabViewmodel {
  world: { width: number; height: number };
  cells: Array<{ x: number; y: number; type: string; grass: number }>;
  sheep: Array<{ id: string; x: number; y: number; vx: number; vy: number; fleeing: boolean; leader: boolean; penned: boolean; loyalty: number; variant: number }>;
  dog: { x: number; y: number; facing: string; barkFlash: number; barkRadius: number } | null;
  weather: Array<{ x: number; y: number; kind: string; intensity: number }>;
  wolves: Array<{ x: number; y: number }>;
  fireflies: Array<{ x: number; y: number; twinkle: number }>;
  night: { darken: number; phase: string };
  windAngle: number;
  flocks: Array<{ color: string; members: number[] }>;
  showVectors: boolean;
  showFlocks: boolean;
  penCells: Array<{ x: number; y: number }>;
  forecast: Array<{ tick: number; kind: string; intensity: number }>;
  land: { health: number; grassMean: number; carryingCapacity: number; sheep: number; feedback: boolean };
}

const FLOCK_COLORS = ['#E8A33D', '#C1633B', '#7FAF7E', '#D98E73', '#A8B98A', '#8B6F47', '#F2C14E', '#5B8C5A'];

function cellTypeToString(t: CellType): string {
  switch (t) {
    case CellType.WATER: return 'water';
    case CellType.ROCK: return 'rock';
    case CellType.TREE: return 'tree';
    case CellType.PEN: return 'pen';
    case CellType.CAMPFIRE: return 'campfire';
    case CellType.CRYSTAL: return 'crystal';
    case CellType.FLOWER: return 'flower';
    default: return 'grass';
  }
}

export function getLabViewmodel(run: LabRun): LabViewmodel {
  const cells: LabViewmodel['cells'] = [];
  for (let y = 0; y < LAB_WORLD_H; y++) {
    for (let x = 0; x < LAB_WORLD_W; x++) {
      cells.push({ x, y, type: cellTypeToString(run.world.grid[y]![x]!.type), grass: Math.round((run.grass[y]![x] ?? 0) * 100) / 100 });
    }
  }
  const clusters = clusterSheep(run.sheep);
  const free = run.sheep.filter((s) => !s.penned);
  const flocks = clusters.map((members, i) => ({
    color: FLOCK_COLORS[i % FLOCK_COLORS.length]!,
    members: members.map((mi) => run.sheep.indexOf(free[mi]!)).filter((idx) => idx >= 0),
  }));
  const leaderId = run.snapshot.temperaments.leaderId;
  return {
    world: { width: LAB_WORLD_W, height: LAB_WORLD_H },
    cells,
    sheep: run.sheep.map((s) => ({
      id: s.id, x: s.x, y: s.y, vx: s.vx, vy: s.vy,
      fleeing: s.fleeing > 0, leader: s.id === leaderId, penned: s.penned,
      loyalty: run.sim.flock.temperaments[s.id]?.loyal ?? 0.5, variant: s.variant,
    })),
    dog: { x: run.dog.x, y: run.dog.y, facing: run.dog.facing, barkFlash: run.dog.barkFlash, barkRadius: run.params.barkRadius },
    weather: run.snapshot.weather.cells,
    wolves: run.snapshot.dayNight.wolves,
    fireflies: run.snapshot.dayNight.fireflies,
    night: { darken: run.snapshot.renderHints.darken, phase: run.snapshot.dayNight.phase },
    windAngle: run.snapshot.weather.windAngle,
    flocks,
    showVectors: run.params.showVectors,
    showFlocks: run.params.showFlocks,
    penCells: run.penCells,
    forecast: run.params.forecast ? run.snapshot.weather.forecast : [],
    land: {
      health: Math.round(run.landHealth * 1000) / 1000,
      grassMean: Math.round(meanGrass(run.grass, run.grazableCells) * 1000) / 1000,
      carryingCapacity: Math.round(estimateCarryingCapacity(run.grazableCells, run.params.grassRegrowth, run.landHealth) * 10) / 10,
      sheep: run.sheep.filter((s) => !s.penned).length,
      feedback: run.params.landFeedback,
    },
  };
}

// ── legacy SheepEntity mapping (kept for parity with the game engine types) ─
export type { SheepEntity };
