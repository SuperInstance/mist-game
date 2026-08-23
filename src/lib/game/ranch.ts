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
//  predictCross(mother, father)      → exact Punnett probabilities per locus
//      (the Lab's /breed advisor reads genomes + pedigree + this)
//
//  getRanchSnapshot(ranch) → RanchSnapshot sections (all plain JSON data):
//    • season    — name, dayOfYear/dayOfSeason, daysUntilNext, mod table
//    • land      — per-cell quality, averageHealth, degraded/recovering counts
//    • predators — eagle (dawn stoop), bear (autumn haunt, daysLeft), and the
//                  inherited dangerHeatmap (cells ≥ 0.05 — ghost-red lanes)
//    • memory    — barkTraining, barkReach (0.6..1.4), top grazing patches,
//                  flock wariness, lamb memory-transfer count
//    • genetics  — bySheep visible traits (name/coat/horns/spotting/fleece/
//                  condition), generations, mutations, full pedigree records
//    • economy   — coins/wool/thread/hay, seasonal prices, feedCostPerDay,
//                  average condition/fleece, hungry count, ledger rows
//    • renderHints — winter snowCells, summer dryGrassCells, honeyTree, barn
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
  /** Genetics v2: genomes, pedigree, mutation counter. */
  genetics: {
    genomes: Record<string, SheepGenome>;
    pedigree: Record<string, PedigreeRecord>;
    mutations: number;
  };
  /** The ranch ledger + per-sheep fleece/condition. */
  economy: RanchEconomy;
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

  // Founders: rolled genomes + generation-0 pedigree + economy books.
  const genomes: Record<string, SheepGenome> = {};
  const pedigree: Record<string, PedigreeRecord> = {};
  const fleece: Record<string, number> = {};
  const condition: Record<string, number> = {};
  const rollCoat = (): CoatAllele => {
    const r = rngNext(rng);
    return r < 0.5 ? 'W' : r < 0.8 ? 'b' : 'r';
  };
  world.sheepPositions.forEach((_, i) => {
    const id = `sheep-${i}`;
    const coat: [CoatAllele, CoatAllele] = [rollCoat(), rollCoat()];
    const horns: [HornAllele, HornAllele] = [rngNext(rng) < 0.7 ? 'P' : 'h', rngNext(rng) < 0.7 ? 'P' : 'h'];
    const spotting: [SpotAllele, SpotAllele] = [rngNext(rng) < 0.85 ? 'S' : 's', rngNext(rng) < 0.85 ? 'S' : 's'];
    const name = sheepName(id, 0);
    genomes[id] = {
      id,
      name,
      coat: { alleles: coat, phenotype: coatPhenotype(coat[0]!, coat[1]!) },
      horns: { alleles: horns, phenotype: hornPhenotype(horns[0]!, horns[1]!) },
      spotting: { alleles: spotting, phenotype: spotPhenotype(spotting[0]!, spotting[1]!) },
    };
    pedigree[id] = {
      id, name, parents: null, generation: 0, birthDay: 0,
      coat: genomes[id]!.coat.phenotype,
      horns: genomes[id]!.horns.phenotype,
      spotting: genomes[id]!.spotting.phenotype,
    };
    fleece[id] = rngRange(rng, 0.5, 1.5);
    condition[id] = 0.85;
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
    genetics: { genomes, pedigree, mutations: 0 },
    economy: {
      coins: STARTING_COINS,
      woolStock: 0,
      thread: 0,
      hay: STARTING_HAY,
      fleece,
      condition,
      ledger: [],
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
    genetics: {
      genomes: Object.fromEntries(
        Object.entries(r.genetics.genomes).map(([k, g]) => [k, { ...g }]),
      ),
      pedigree: Object.fromEntries(
        Object.entries(r.genetics.pedigree).map(([k, p]) => [k, { ...p }]),
      ),
      mutations: r.genetics.mutations,
    },
    economy: {
      ...r.economy,
      fleece: { ...r.economy.fleece },
      condition: { ...r.economy.condition },
      ledger: r.economy.ledger.map((row) => ({ ...row })),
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
  // The cost lands in the flock's body: condition and fleece (kid-safe).
  ranch.economy.condition[target.id] = clamp01((ranch.economy.condition[target.id] ?? 0.6) - 0.2);
  ranch.economy.fleece[target.id] = Math.max(0, (ranch.economy.fleece[target.id] ?? 0) - 0.3);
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
          ranch.economy.condition[s.id] = clamp01((ranch.economy.condition[s.id] ?? 0.6) - 0.1);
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

// ─── Genetics v2 (visible loci, Mendelian-ish + rare mutation) ──────────

/** Coat alleles with dominance W > b > r (white, black, brown). */
export type CoatAllele = 'W' | 'b' | 'r';
/** Horn alleles: P (polled) dominant; hh grows horns. */
export type HornAllele = 'P' | 'h';
/** Spotting alleles: S (solid) dominant; ss breaks the coat into patches. */
export type SpotAllele = 'S' | 's';

export type CoatPhenotype = 'white' | 'black' | 'brown';
export type HornPhenotype = 'polled' | 'horned';
export type SpotPhenotype = 'solid' | 'spotted';

export interface SheepGenome {
  id: string;
  /** Procedural name, deterministic from id + alleles (never re-rolled). */
  name: string;
  coat: { alleles: [CoatAllele, CoatAllele]; phenotype: CoatPhenotype };
  horns: { alleles: [HornAllele, HornAllele]; phenotype: HornPhenotype };
  spotting: { alleles: [SpotAllele, SpotAllele]; phenotype: SpotPhenotype };
}

/** An inspectable pedigree node — the Lab's /breed advisor + lineage views read these. */
export interface PedigreeRecord {
  id: string;
  name: string;
  parents: [string, string] | null;
  /** Founders are generation 0; lambs are 1 + max(parent generations). */
  generation: number;
  birthDay: number;
  coat: CoatPhenotype;
  horns: HornPhenotype;
  spotting: SpotPhenotype;
}

/** Rare per-locus mutation rate (each gamete allele flips with this chance). */
export const MUTATION_RATE = 0.04;

const COAT_ORDER: CoatAllele[] = ['W', 'b', 'r'];

export function coatPhenotype(a: CoatAllele, b: CoatAllele): CoatPhenotype {
  // Dominance W > b > r: the highest-ranking allele present wins.
  const rank = (x: CoatAllele) => COAT_ORDER.indexOf(x);
  const top = rank(a) <= rank(b) ? a : b;
  return top === 'W' ? 'white' : top === 'b' ? 'black' : 'brown';
}

export function hornPhenotype(a: HornAllele, b: HornAllele): HornPhenotype {
  return a === 'h' && b === 'h' ? 'horned' : 'polled';
}

export function spotPhenotype(a: SpotAllele, b: SpotAllele): SpotPhenotype {
  return a === 's' && b === 's' ? 'spotted' : 'solid';
}

/** Meiosis: one allele per locus from each parent, with rare mutation. */
function meiosis<T extends string>(
  alleles: [T, T],
  pool: readonly T[],
  rng: RanchRng,
): { gene: T; mutated: boolean } {
  let gene = alleles[rngNext(rng) < 0.5 ? 0 : 1]!;
  let mutated = false;
  if (rngNext(rng) < MUTATION_RATE) {
    const others = pool.filter((p) => p !== gene);
    gene = others[Math.floor(rngNext(rng) * others.length)]!;
    mutated = true;
  }
  return { gene, mutated };
}

/** Breed two genomes — Mendelian segregation + rare mutation, all loci. */
export function breedGenome(mother: SheepGenome, father: SheepGenome, rng: RanchRng): {
  coat: [CoatAllele, CoatAllele];
  horns: [HornAllele, HornAllele];
  spotting: [SpotAllele, SpotAllele];
  mutations: number;
} {
  let mutations = 0;
  const draw = <T extends string>(m: [T, T], f: [T, T], pool: readonly T[]): [T, T] => {
    const a = meiosis(m, pool, rng);
    const b = meiosis(f, pool, rng);
    mutations += (a.mutated ? 1 : 0) + (b.mutated ? 1 : 0);
    return [a.gene, b.gene];
  };
  return {
    coat: draw(mother.coat.alleles, father.coat.alleles, COAT_ORDER),
    horns: draw(mother.horns.alleles, father.horns.alleles, ['P', 'h']),
    spotting: draw(mother.spotting.alleles, father.spotting.alleles, ['S', 's']),
    mutations,
  };
}

/** Punnett probabilities for one locus (empirical-free, exact). */
export function predictCross(
  mother: SheepGenome,
  father: SheepGenome,
): {
  coat: Record<CoatPhenotype, number>;
  horns: Record<HornPhenotype, number>;
  spotting: Record<SpotPhenotype, number>;
  /** Per-locus mutation rate applied on top (compounds slightly outward). */
  mutationRate: number;
} {
  const locus = <T extends string>(m: [T, T], f: [T, T]) => {
    const table: Record<string, number> = {};
    for (const a of m) {
      for (const b of f) {
        table[`${a}${b}`] = (table[`${a}${b}`] ?? 0) + 0.25;
      }
    }
    return table;
  };
  const coatTable = locus(mother.coat.alleles, father.coat.alleles);
  const coat: Record<CoatPhenotype, number> = { white: 0, black: 0, brown: 0 };
  for (const [key, p] of Object.entries(coatTable)) {
    coat[coatPhenotype(key[0] as CoatAllele, key[1] as CoatAllele)] += p;
  }
  const hornTable = locus(mother.horns.alleles, father.horns.alleles);
  const horns: Record<HornPhenotype, number> = { polled: 0, horned: 0 };
  for (const [key, p] of Object.entries(hornTable)) {
    horns[hornPhenotype(key[0] as HornAllele, key[1] as HornAllele)] += p;
  }
  const spotTable = locus(mother.spotting.alleles, father.spotting.alleles);
  const spotting: Record<SpotPhenotype, number> = { solid: 0, spotted: 0 };
  for (const [key, p] of Object.entries(spotTable)) {
    spotting[spotPhenotype(key[0] as SpotAllele, key[1] as SpotAllele)] += p;
  }
  return { coat, horns, spotting, mutationRate: MUTATION_RATE };
}

// ─── Procedural names ──────────────────────────────────────────────────

const NAME_TABLE = [
  'Bram', 'Willa', 'Tansy', 'Moss', 'Juniper', 'Clover', 'Birch', 'Hazel',
  'Fern', 'Rowan', 'Poppy', 'Sorrel', 'Heather', 'Basil', 'Maple', 'Reed',
  'Ivy', 'Alder', 'Pip', 'Sage', 'Thistle', 'Briar', 'Dune', 'Wren',
  'Fable', 'Gorse', 'Lark', 'Meadow', 'Nettle', 'Oat', 'Petal', 'Quill',
  'Rook', 'Sundew', 'Tuppence', 'Vetch', 'Whistle', 'Yarrow', 'Zinnia',
  'Bracken', 'Cress', 'Dill', 'Elm', 'Flax', 'Goose', 'Holly', 'Kestrel', 'Linden',
] as const;

const DAWN_EPITHETS = [
  'of the First Dawn',
  'of the Second Dawn',
  'of the Third Dawn',
  'of the Deep Flock',
] as const;

/** Deterministic pastoral name: given name from the id, lambs wear their generation. */
export function sheepName(id: string, generation: number): string {
  const h = hashString(id);
  const given = NAME_TABLE[h % NAME_TABLE.length]!;
  if (generation <= 0) return given;
  return `${given} ${DAWN_EPITHETS[Math.min(generation - 1, DAWN_EPITHETS.length - 1)]!}`;
}

// ─── Ranch economics ───────────────────────────────────────────────────

export interface LedgerRow {
  day: number;
  kind: 'shear' | 'spin' | 'trade' | 'buy-hay' | 'feed-day' | 'auto-buy';
  /** Coin delta (negative = spent). */
  delta: number;
  note: string;
}

export interface RanchEconomy {
  coins: number;
  /** Shorn wool in the barn, kg (2dp). */
  woolStock: number;
  /** Spun thread, skeins. */
  thread: number;
  /** Hay bales (fractional as consumed). */
  hay: number;
  /** Fleece on hoof per sheep, kg (grows until sheared). */
  fleece: Record<string, number>;
  /** Body condition per sheep 0..1 (grazing/season/feed driven). */
  condition: Record<string, number>;
  /** Recent book entries (ring buffer, newest last, ≤ 12). */
  ledger: LedgerRow[];
}

/** Max fleece a sheep carries before shearing stops paying. */
export const FLEECE_MAX = 3.5;
const WOOL_PER_TICK = 0.006;
const SPIN_YIELD = 2; // skeins per kg of wool
const HAY_PER_SHEEP_PER_DAY = 0.2; // one bale feeds five sheep for a day
const STARTING_COINS = 12;
const STARTING_HAY = 6;

/** Market prices by season: winter thread dear, winter hay dearer. */
export function marketPrices(day: number): { thread: number; hay: number } {
  return seasonOfDay(day) === 'winter' ? { thread: 5, hay: 3 } : { thread: 4, hay: 2 };
}

function ledgerPush(econ: RanchEconomy, row: LedgerRow): void {
  econ.ledger.push(row);
  if (econ.ledger.length > 12) econ.ledger.splice(0, econ.ledger.length - 12);
}

/**
 * Per-tick economy: fleece grows with season × LAND QUALITY × condition —
 * overgrazed pasture literally grows less wool. Condition tracks the energy
 * budget: grazing gains, winter drains; hour-23 feed-day covers winter from
 * hay, auto-buys with coins, or lets condition slip (the ledger shows all).
 */
function stepEconomy(
  ranch: RanchState,
  ctx: RanchCtxInput,
  mods: SeasonMods,
  events: RanchEvent[],
): void {
  const econ = ranch.economy;
  const active = ctx.sheep.filter((s) => !s.collected);

  for (const s of active) {
    // Ensure books exist for sheep the ranch hasn't met (late-arriving lambs).
    if (econ.fleece[s.id] === undefined) econ.fleece[s.id] = 0;
    if (econ.condition[s.id] === undefined) econ.condition[s.id] = 0.85;
    const q = ranch.world.grazeable[s.pos.y]?.[s.pos.x] ? ranch.land[s.pos.y]![s.pos.x]! : 0;
    const cond = econ.condition[s.id]!;

    // Fleece: season × land-health-linked yield × condition — the ledger IS the grass.
    const growth =
      WOOL_PER_TICK * mods.wool * (0.35 + 0.65 * q) * (0.5 + 0.5 * cond);
    econ.fleece[s.id] = Math.min(FLEECE_MAX, econ.fleece[s.id]! + growth);

    // Condition: graze gains vs season drain.
    const gain = ranch.world.grazeable[s.pos.y]?.[s.pos.x] ? 0.0025 * (0.3 + 0.7 * q) : 0;
    const drain = 0.0012 * mods.energy;
    econ.condition[s.id] = clamp01(cond + gain - drain);
  }

  // Feed-day at the day's last hour: winter hay, or emergency for the starving.
  if (ctx.hour === 23 && active.length > 0) {
    const winter = seasonOfDay(ctx.day) === 'winter';
    const starving = active.filter((s) => (econ.condition[s.id] ?? 1) < 0.25).length;
    if (winter || starving > 0) {
      const need = active.length * HAY_PER_SHEEP_PER_DAY;
      const prices = marketPrices(ctx.day);
      let fromStock = Math.min(econ.hay, need);
      let bought = 0;
      let shortfall = 0;
      econ.hay = Math.round((econ.hay - fromStock) * 100) / 100;
      let stillNeeded = Math.round((need - fromStock) * 100) / 100;
      if (stillNeeded > 0) {
        const cost = stillNeeded * prices.hay;
        if (econ.coins >= cost) {
          econ.coins -= Math.round(cost * 100) / 100;
          bought = stillNeeded;
          stillNeeded = 0;
          ledgerPush(econ, {
            day: ctx.day, kind: 'auto-buy', delta: -Math.round(cost * 100) / 100,
            note: `winter feed auto-bought ${bought.toFixed(1)} bales`,
          });
        } else {
          shortfall = stillNeeded;
        }
      }
      if (shortfall > 0) {
        // Unfed sheep slip — every fifth sheep unfed loses condition.
        const unfed = active.filter((s) => (econ.condition[s.id] ?? 1) < 0.999);
        for (const s of unfed) {
          econ.condition[s.id] = clamp01((econ.condition[s.id] ?? 0.5) - 0.1 * (shortfall / need));
        }
      }
      events.push({
        type: 'feed-day',
        balesEaten: Math.round(fromStock * 100) / 100,
        bought: Math.round(bought * 100) / 100,
        shortfall: Math.round(shortfall * 100) / 100,
      });
      if (fromStock > 0) {
        ledgerPush(econ, {
          day: ctx.day, kind: 'feed-day', delta: 0,
          note: `flock ate ${fromStock.toFixed(1)} bales of hay`,
        });
      }
    }
  }
}

// ─── Pure economy commands (store calls these on player actions) ───────

/** Shear a sheep's fleece into the wool stock (needs ≥ 0.5 kg on hoof). */
export function shearSheep(ranch: RanchState, sheepId: string): RanchState {
  const next = cloneRanch(ranch);
  const kg = next.economy.fleece[sheepId] ?? 0;
  if (kg < 0.5) return ranch; // too thin to shear — no-op
  next.economy.fleece[sheepId] = 0;
  next.economy.woolStock = Math.round((next.economy.woolStock + kg) * 100) / 100;
  ledgerPush(next.economy, { day: next.day, kind: 'shear', delta: 0, note: `sheared ${kg.toFixed(2)} kg` });
  next.events = [{ type: 'shear', sheepId, kg: Math.round(kg * 100) / 100 }];
  return next;
}

/** Spin the whole wool stock into thread (1 kg → 2 skeins). */
export function spinThread(ranch: RanchState): RanchState {
  const next = cloneRanch(ranch);
  const kg = next.economy.woolStock;
  if (kg < 0.25) return ranch;
  const skeins = Math.floor(kg * SPIN_YIELD);
  next.economy.woolStock = Math.round((kg - skeins / SPIN_YIELD) * 100) / 100;
  next.economy.thread += skeins;
  ledgerPush(next.economy, { day: next.day, kind: 'spin', delta: 0, note: `spun ${skeins} skeins` });
  next.events = [{ type: 'spin', kg, skeins }];
  return next;
}

/** Trade skeins for coins at the day's thread price. */
export function tradeThread(ranch: RanchState, skeins: number): RanchState {
  const next = cloneRanch(ranch);
  const sell = Math.min(Math.floor(skeins), next.economy.thread);
  if (sell <= 0) return ranch;
  const coins = sell * marketPrices(next.day).thread;
  next.economy.thread -= sell;
  next.economy.coins += coins;
  ledgerPush(next.economy, { day: next.day, kind: 'trade', delta: coins, note: `sold ${sell} skeins` });
  next.events = [{ type: 'trade', skeins: sell, coins }];
  return next;
}

/** Buy hay bales at the day's hay price (no-op if coins run short). */
export function buyHay(ranch: RanchState, bales: number): RanchState {
  const next = cloneRanch(ranch);
  const n = Math.floor(bales);
  if (n <= 0) return ranch;
  const cost = n * marketPrices(next.day).hay;
  if (next.economy.coins < cost) return ranch;
  next.economy.coins -= cost;
  next.economy.hay += n;
  ledgerPush(next.economy, { day: next.day, kind: 'buy-hay', delta: -cost, note: `bought ${n} bales` });
  next.events = [{ type: 'buy-hay', bales: n, coins: cost }];
  return next;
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

  // ── Economy: fleece grows, condition tracks the energy budget ──
  stepEconomy(next, ctx, mods, events);

  // ── Herd memory: patches grow as sheep graze; dawns fade all memory ──
  stepPatchMemory(next, ctx);
  const wasDawn = ctx.hour === 5;
  if (wasDawn) decayMemories(next);

  // ── Predators: dawn eagle stoops lambs; the autumn bear haunts the honey-tree ──
  stepEagle(next, ctx, mods, events);
  stepBear(next, ctx, mods, events);

  // ── Lamb births (rolled by sim.ts) → genetics v2 + memory transfer ──
  // Note: sim.ts's lamb-born events carry parents at runtime; the declared
  // union doesn't expose it, so read it defensively (no sim.ts edits allowed).
  for (const ev of ctx.simEvents ?? []) {
    if (ev.type === 'lamb-born') {
      next.birthDay[ev.id] = ctx.day;
      next.wariness[ev.id] = next.wariness[ev.id] ?? 0.1;
      const parents = (ev as { parents?: [string, string] }).parents ?? null;
      transferMemoryToLamb(next, ev.id, parents, events);
      birthGenome(next, ev.id, parents, ctx.day, events);
    }
  }

  next.events = events;
  return next;
}

/**
 * Genetics v2 birth: breed visible loci from the parents (fallback to a
 * founder-style roll for unknown parents), name the lamb, record pedigree.
 */
function birthGenome(
  ranch: RanchState,
  lambId: string,
  parents: [string, string] | null,
  day: number,
  events: RanchEvent[],
): void {
  const g = ranch.genetics;
  const ma = parents ? g.genomes[parents[0]] : undefined;
  const pa = parents ? g.genomes[parents[1]] : undefined;
  let coat: [CoatAllele, CoatAllele];
  let horns: [HornAllele, HornAllele];
  let spotting: [SpotAllele, SpotAllele];
  if (ma && pa) {
    const bred = breedGenome(ma, pa, ranch.rng);
    coat = bred.coat;
    horns = bred.horns;
    spotting = bred.spotting;
    g.mutations += bred.mutations;
  } else {
    // Unknown parents: roll a founder-style genome (the flock absorbs strays).
    const roll = (p: number) => rngNext(ranch.rng) < p;
    coat = [roll(0.5) ? 'W' : roll(0.6) ? 'b' : 'r', roll(0.5) ? 'W' : roll(0.6) ? 'b' : 'r'];
    horns = [roll(0.7) ? 'P' : 'h', roll(0.7) ? 'P' : 'h'];
    spotting = [roll(0.85) ? 'S' : 's', roll(0.85) ? 'S' : 's'];
  }
  const gen0 = parents ? Math.max(g.pedigree[parents[0]]?.generation ?? 0, g.pedigree[parents[1]]?.generation ?? 0) : 0;
  const generation = gen0 + 1;
  const name = sheepName(lambId, generation);
  g.genomes[lambId] = {
    id: lambId,
    name,
    coat: { alleles: coat, phenotype: coatPhenotype(coat[0]!, coat[1]!) },
    horns: { alleles: horns, phenotype: hornPhenotype(horns[0]!, horns[1]!) },
    spotting: { alleles: spotting, phenotype: spotPhenotype(spotting[0]!, spotting[1]!) },
  };
  g.pedigree[lambId] = {
    id: lambId,
    name,
    parents,
    generation,
    birthDay: day,
    coat: g.genomes[lambId]!.coat.phenotype,
    horns: g.genomes[lambId]!.horns.phenotype,
    spotting: g.genomes[lambId]!.spotting.phenotype,
  };
  events.push({ type: 'lamb-genome', id: lambId, name });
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
  genetics: {
    /** id → visible traits + name (what a renderer or /breed advisor shows). */
    bySheep: Record<string, {
      name: string;
      coat: CoatPhenotype;
      horns: HornPhenotype;
      spotting: SpotPhenotype;
      fleece: number;
      condition: number;
    }>;
    generations: number;
    lambsInBooks: number;
    mutations: number;
    /** Inspectable pedigree — founders gen 0, lambs 1 + max(parents). */
    pedigree: PedigreeRecord[];
  };
  economy: {
    coins: number;
    woolStock: number;
    thread: number;
    hay: number;
    prices: { thread: number; hay: number };
    /** Winter feed cost per day if hay must be bought (the carrying-capacity line). */
    feedCostPerDay: number;
    averageCondition: number;
    averageFleece: number;
    hungry: number;
    ledger: LedgerRow[];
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
    genetics: {
      bySheep: Object.fromEntries(
        Object.entries(ranch.genetics.genomes).map(([id, g]) => [
          id,
          {
            name: g.name,
            coat: g.coat.phenotype,
            horns: g.horns.phenotype,
            spotting: g.spotting.phenotype,
            fleece: r2(ranch.economy.fleece[id] ?? 0),
            condition: r2(ranch.economy.condition[id] ?? 0),
          },
        ]),
      ),
      generations: Math.max(0, ...Object.values(ranch.genetics.pedigree).map((p) => p.generation)),
      lambsInBooks: Object.values(ranch.genetics.pedigree).filter((p) => p.generation > 0).length,
      mutations: ranch.genetics.mutations,
      pedigree: Object.values(ranch.genetics.pedigree)
        .sort((a, b) => a.generation - b.generation || a.birthDay - b.birthDay || (a.id < b.id ? -1 : 1))
        .map((p) => ({ ...p, parents: p.parents ? [p.parents[0], p.parents[1]] : null })),
    },
    economy: (() => {
      const econ = ranch.economy;
      const fleeces = Object.values(econ.fleece);
      const conds = Object.values(econ.condition);
      const n = Math.max(1, fleeces.length);
      const avgFleece = fleeces.reduce((a, b) => a + b, 0) / n;
      const avgCond = conds.length > 0 ? conds.reduce((a, b) => a + b, 0) / Math.max(1, conds.length) : 0;
      const sheepCount = fleeces.length;
      return {
        coins: econ.coins,
        woolStock: r2(econ.woolStock),
        thread: econ.thread,
        hay: r2(econ.hay),
        prices: marketPrices(ranch.day),
        feedCostPerDay: r2(sheepCount * HAY_PER_SHEEP_PER_DAY * marketPrices(ranch.day).hay),
        averageCondition: r2(avgCond),
        averageFleece: r2(avgFleece),
        hungry: conds.filter((c) => c < 0.3).length,
        ledger: econ.ledger.map((row) => ({ ...row })),
      };
    })(),
    renderHints: {
      snowCells,
      dryGrassCells,
      honeyTree: ranch.world.honeyTree ? { ...ranch.world.honeyTree } : null,
      barn: ranch.world.barn ? { ...ranch.world.barn } : null,
    },
  };
}
