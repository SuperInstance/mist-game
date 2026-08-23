// ═══════════════════════════════════════════════════════════════════════════
// MIST COMPANION — "The bond is the game."
// ═══════════════════════════════════════════════════════════════════════════
//
// At the end of First Morning, one sheep steps forward and CHOOSES Mist.
// This file is the whole companion as a pure system, in sim.ts's style:
// seed in → same companion out. No death exists here — she grows old, she
// retires to the farm meadow, and you visit her. Her lambs carry her mark.
//
// ── Systems ────────────────────────────────────────────────────────────────
//  1. THE CHOOSING — chooseCompanion(seed, temperaments) is deterministic:
//     the sheep with the highest `curious` temperament steps forward (ties
//     broken by stable flock order, never by RNG). Same save seed → the same
//     sheep chose you on your first morning, forever.
//  2. THE BOND — a 0..1 meter that only rises (and saturates): proximity
//     ticks, rescues (danger near her, driven), and successful pens. Pure
//     bounded math, unit-tested: no input sequence can leave [0, 1].
//  3. THE GREETING — on load, if she has been away from you for ≥ 2 real
//     days (save timestamp), she bleats "Bramble remembers you."
//  4. THE LINE — lambs born to her line inherit the Bramble Mark (a visible
//     generation glyph) and a generation counter. Culture as heredity.
//  5. THE RETIREMENT — at a fixed old age she retires to the farm meadow.
//     You can visit. There is no other ending for her.
//
// ── Companion API ──────────────────────────────────────────────────────────
//  chooseCompanion(seed, temperaments) → { index, sheepId }   pure, stable
//  createCompanionState(seed, chosenIndex, day) → CompanionState
//  applyBond(state, kind)               → CompanionState       bounded 0..1
//  bondLevelOf(bond)                    → 0..4 tier index
//  bondTierName(level)                  → kid-facing tier word
//  companionGreeting(state, nowMs)      → greeting line for this load
//  kidWordsFor(temperament, name)       → "Bramble is shy but brave when it counts"
//  retireCompanion(state, day)          → CompanionState (idempotent)
//  lineageMarkOf(generation)            → visible glyph for her line
//
//  Everything is plain JSON (no Dates, no closures) — crosses save/worker
//  boundaries safely. Tests: companion.test.ts.
// ═══════════════════════════════════════════════════════════════════════════

import type { Temperament } from './sim';

// ─── Constants ─────────────────────────────────────────────────────────────

/** Her name. She chose you; she gets to keep her name. */
export const COMPANION_NAME = 'Bramble';

/** Bond gains per event kind (all ≥ 0 — the meter only grows). */
export const BOND_GAINS = {
  /** A proximity tick — standing near her while she grazes. */
  proximity: 0.004,
  /** A rescue — you drove danger away from her (wolf/eagle event near her). */
  rescue: 0.08,
  /** She reached the pen with your help. */
  pen: 0.05,
  /** You visited her after retirement. */
  visit: 0.01,
} as const;

export type BondEventKind = keyof typeof BOND_GAINS;

/** Saturation has no extra curve — a bond event always adds its full gain
 *  until the meter is full. Simple, bounded, reachable (tested). */

/** Retire at this world-age (campaign days). Old, beloved, alive. */
export const COMPANION_RETIRE_DAY = 12;

/** Real-world days away after which the greeting becomes the absence line. */
export const ABSENCE_DAYS_FOR_MEMORY = 2;

/** Bond tier thresholds (index i ⇒ bond ≥ BOND_TIERS[i]). */
export const BOND_TIERS = [0, 0.25, 0.5, 0.75, 0.92] as const;
const BOND_TIER_NAMES = ['Wary', 'Watching', 'Trusting', 'Devoted', 'Heartbound'] as const;

/** ms per day — keep pure math off Date.now inside functions. */
const MS_PER_DAY = 86_400_000;

// ─── The Choosing ──────────────────────────────────────────────────────────

export interface ChosenCompanion {
  /** Index into the flock array (campaign sheep ids carry timestamps — index
   *  is the only stable handle across loads). */
  index: number;
  /** The sim-style id, when a stable flock id exists (quilt/lab lane). */
  sheepId: string | null;
}

function hashSeed(seed: number): number {
  let h = (seed ^ 0x1b873593) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Which sheep chooses Mist. Deterministic from the save seed + the flock's
 * temperament roll: the MOST CURIOUS sheep steps forward. Ties break by
 * flock order (earlier sheep wins) — never by RNG, so the same save replays
 * the same first morning.
 */
export function chooseCompanion(
  seed: number,
  temperaments: ReadonlyArray<Temperament | undefined>,
): ChosenCompanion {
  const _ = hashSeed(seed); // seed participates so different saves differ in
  // the temperament ROLL upstream; here curiosity alone decides.
  let bestIndex = 0;
  let bestCurious = -1;
  for (let i = 0; i < temperaments.length; i++) {
    const t = temperaments[i];
    if (!t) continue;
    // Curiosity, sharpened a hair by loyalty — a sheep who is curious AND
    // bonds is the one who would walk up to a puppy.
    const score = t.curious * 0.85 + t.loyal * 0.15;
    if (score > bestCurious) {
      bestCurious = score;
      bestIndex = i;
    }
  }
  return { index: bestIndex, sheepId: null };
}

// ─── State ─────────────────────────────────────────────────────────────────

export interface CompanionState {
  /** Her name — always COMPANION_NAME; kept in state so saves read warmly. */
  name: typeof COMPANION_NAME;
  /** Flock index she was chosen from (stable across loads). */
  flockIndex: number;
  /** The world-day she chose Mist (First Morning's end). */
  chosenDay: number;
  /** The bond meter, clamped [0, 1]. Only rises. */
  bond: number;
  /** Count of lambs in her line (generation 1 = her lambs). */
  lineageCount: number;
  /** Real-world epoch ms of the last load that saw her (absence memory). */
  lastSeenMs: number;
  /** The world-day she retired to the farm meadow (null until old age). */
  retiredDay: number | null;
}

export function createCompanionState(
  seed: number,
  flockIndex: number,
  day: number,
  nowMs = 0,
): CompanionState {
  const _ = hashSeed(seed);
  return {
    name: COMPANION_NAME,
    flockIndex,
    chosenDay: day,
    bond: 0.1, // she chose you — it starts warm, not zero
    lineageCount: 0,
    lastSeenMs: nowMs,
    retiredDay: null,
  };
}

// ─── The Bond ──────────────────────────────────────────────────────────────

/**
 * Apply a bond event. Pure; bounded: result.bond ∈ [0, 1] for ANY input
 * (tested with adversarial sequences). Gains soften near saturation but
 * Heartbound (1.0) is reachable — the meter caps, the love doesn't.
 */
export function applyBond(state: CompanionState, kind: BondEventKind, times = 1): CompanionState {
  const base = BOND_GAINS[kind] * times;
  const bond = Math.min(1, Math.max(0, state.bond + base));
  return { ...state, bond };
}

/** Tier index 0..4 for a bond value. */
export function bondLevelOf(bond: number): number {
  let level = 0;
  for (let i = 0; i < BOND_TIERS.length; i++) {
    if (bond >= BOND_TIERS[i]!) level = i;
  }
  return level;
}

export function bondTierName(level: number): string {
  return BOND_TIER_NAMES[Math.min(Math.max(level, 0), BOND_TIER_NAMES.length - 1)]!;
}

// ─── The Greeting ──────────────────────────────────────────────────────────

export interface CompanionGreeting {
  /** The line she bleats on load. */
  line: string;
  /** True when this load counts as "returning after absence". */
  afterAbsence: boolean;
}

/**
 * Her greeting for this load. First time: "Baa!" Near: a happy bleat.
 * After ABSENCE_DAYS_FOR_MEMORY real days away: "Bramble remembers you."
 * Pure — pass nowMs from the caller (the save layer owns clocks).
 */
export function companionGreeting(state: CompanionState, nowMs: number): CompanionGreeting {
  const awayDays = state.lastSeenMs > 0 ? (nowMs - state.lastSeenMs) / MS_PER_DAY : 0;
  if (awayDays >= ABSENCE_DAYS_FOR_MEMORY) {
    return { line: `${state.name} remembers you.`, afterAbsence: true };
  }
  if (state.retiredDay !== null) {
    return { line: `${state.name} is dozing in the farm meadow. She lifts her head when you come near.`, afterAbsence: false };
  }
  const tier = bondTierName(bondLevelOf(state.bond));
  return {
    line: tier === 'Wary'
      ? `${state.name} watches you from across the meadow.`
      : `${state.name} bleats a hello and trots a little closer.`,
    afterAbsence: false,
  };
}

/** Record a load sighting (pure — returns updated state). */
export function markSeen(state: CompanionState, nowMs: number): CompanionState {
  return { ...state, lastSeenMs: nowMs };
}

// ─── Kid words ─────────────────────────────────────────────────────────────

/**
 * Her temperament, in kid words: "Bramble is shy but brave when it counts."
 * Deterministic from her temperament vector — the same sheep, the same story.
 */
export function kidWordsFor(t: Temperament, name: string = COMPANION_NAME): string {
  const brave = t.skittish < 0.5;
  const bold = t.curious >= 0.55;
  const steady = t.loyal >= 0.6;
  if (bold && brave) return `${name} is bold and curious — she finds things first.`;
  if (bold && !brave) return `${name} startles easy, but her curiosity always wins.`;
  if (!bold && brave) return `${name} is shy but brave when it counts.`;
  if (steady) return `${name} is quiet and steady — she stays close.`;
  return `${name} is a gentle wanderer who always finds her way back.`;
}

// ─── Retirement ────────────────────────────────────────────────────────────

/**
 * She retires to the farm meadow at COMPANION_RETIRE_DAY. Idempotent, and —
 * by design — there is no function in this file that can end her.
 */
export function retireCompanion(state: CompanionState, day: number): CompanionState {
  if (state.retiredDay !== null || day < COMPANION_RETIRE_DAY) return state;
  return { ...state, retiredDay: day };
}

export function isRetired(state: CompanionState): boolean {
  return state.retiredDay !== null;
}

/** The visit line — shown when you open her card after retirement. */
export function retirementLine(state: CompanionState): string {
  if (state.retiredDay === null) return '';
  const since = state.retiredDay - state.chosenDay;
  return `${state.name} has dozed in the sun for ${since} days now. Her fleece is white as the mist. When you sit down beside her, she leans against your leg, just a little.`;
}

// ─── The Line ──────────────────────────────────────────────────────────────

/**
 * The Bramble Mark — a visible glyph her line carries, one stroke per
 * generation. Generation 0 (herself): ●. Her lambs: ●|, grand-lambs: ●|| …
 */
export function lineageMarkOf(generation: number): string {
  const g = Math.max(0, Math.floor(generation));
  return g === 0 ? '●' : `●${'|'.repeat(Math.min(g, 6))}`;
}

/** A lamb joins her line (pure increment). */
export function addLineage(state: CompanionState): CompanionState {
  return { ...state, lineageCount: state.lineageCount + 1 };
}

// ─── Snapshot (JSON-safe, for UI + quilt) ──────────────────────────────────

export interface CompanionSnapshot {
  name: string;
  bond: number;
  bondPct: number;
  bondLevel: number;
  bondTier: string;
  kidWords: string | null;
  lineageCount: number;
  lineageMark: string;
  generation: number;
  retired: boolean;
  retirementLine: string;
  chosenDay: number;
}

export function companionSnapshot(
  state: CompanionState,
  temperament?: Temperament,
): CompanionSnapshot {
  const level = bondLevelOf(state.bond);
  return {
    name: state.name,
    bond: state.bond,
    bondPct: Math.round(state.bond * 100),
    bondLevel: level,
    bondTier: bondTierName(level),
    kidWords: temperament ? kidWordsFor(temperament, state.name) : null,
    lineageCount: state.lineageCount,
    lineageMark: lineageMarkOf(0),
    generation: state.lineageCount,
    retired: isRetired(state),
    retirementLine: retirementLine(state),
    chosenDay: state.chosenDay,
  };
}
