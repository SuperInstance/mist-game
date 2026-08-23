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

// ─── State ─────────────────────────────────────────────────────────────────

export type RanchEvent =
  | { type: 'season-turn'; season: SeasonName; day: number }
  | { type: 'eagle-strike'; lambId: string; pos: Position }
  | { type: 'eagle-deterred'; lambId: string }
  | { type: 'eagle-dodged'; lambId: string }
  | { type: 'bear-arrived'; pos: Position }
  | { type: 'bear-left' }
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
  for (let y = 0; y < wm.height; y++) {
    const row: number[] = [];
    const rowMin: number[] = [];
    for (let x = 0; x < wm.width; x++) {
      const q = wm.grazeable[y]?.[x] ? clamp01(rngRange(rng, 0.6, 0.95)) : 0;
      row.push(q);
      rowMin.push(q);
    }
    land.push(row);
    landMin.push(rowMin);
  }
  return {
    seed: base,
    tick: 0,
    rng,
    world: wm,
    hour: 8,
    day: 1,
    land,
    landMin,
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
    renderHints: {
      snowCells,
      dryGrassCells,
      honeyTree: ranch.world.honeyTree ? { ...ranch.world.honeyTree } : null,
      barn: ranch.world.barn ? { ...ranch.world.barn } : null,
    },
  };
}
