// ═══════════════════════════════════════════════════════════════════════════
// MIST GROWTH — Puppy · Adolescent · Adult ("Mist grows up.")
// ═══════════════════════════════════════════════════════════════════════════
//
// Mist ages with the Tale, not with a clock: her life stage is a pure
// function of campaign progress (how many distinct levels have been won).
// Nothing to grind, nothing to miss — every player's Mist grows at the same
// story beats, and every stage is save-backed and deterministic.
//
//   levels 1–3   PUPPY       10% of barks come out as a tiny yip-fumble —
//                           cute, never punishing (the fumble costs nothing:
//                           it does not consume the bark budget, and Elder
//                           Bark always has an encouraging line). Slower
//                           legs: 85% speed.
//   levels 4–6   ADOLESCENT  Full abilities. The meadow opens up.
//   levels 7+    ADULT       Her bark now TRAINS the flock — herd memory
//                           gains are doubled and persist in the heart save.
//                           A dog who teaches is a dog who stays.
//
// ── Growth API ─────────────────────────────────────────────────────────────
//  growthStageOf(campaignLevelsWon) → 'puppy' | 'adolescent' | 'adult'
//  growthProfile(stage)             → { fumbleChance, speedMult, trainsFlock, chip, label }
//  mistAgeOf(campaignLevelsWon)     → age number for the title screen
//  rollBarkFumble(rng, stage)       → deterministic true/false per bark
//  fumbleLine(seedTick)             → Elder Bark's encouraging line (cycled)
//  barkTrainingGain(stage, base)    → adult doubles herd-memory gain
//  growthSnapshot(won)              → JSON-safe chip data for HUD/title
//
//  Pure, deterministic, JSON-safe. Tests: growth.test.ts.
// ═══════════════════════════════════════════════════════════════════════════

// ─── Stages ────────────────────────────────────────────────────────────────

export type GrowthStage = 'puppy' | 'adolescent' | 'adult';

/** Level-count thresholds (1-based count of distinct campaign levels won). */
export const PUPPY_MAX_LEVELS = 3;
export const ADOLESCENT_MAX_LEVELS = 6;

/** Puppy bark fumble chance — cute, never punishing. */
export const PUPPY_FUMBLE_CHANCE = 0.1;
/** Puppy legs are shorter. */
export const PUPPY_SPEED_MULT = 0.85;
/** Adult bark trains the flock: herd-memory gains × this. */
export const ADULT_TRAIN_MULT = 2;

export function growthStageOf(campaignLevelsWon: number): GrowthStage {
  const n = Math.max(0, Math.floor(campaignLevelsWon));
  if (n < PUPPY_MAX_LEVELS) return 'puppy';
  if (n < ADOLESCENT_MAX_LEVELS) return 'adolescent';
  return 'adult';
}

export interface GrowthProfile {
  stage: GrowthStage;
  /** Chance a bark yip-fumbles (puppy only). */
  fumbleChance: number;
  /** Movement speed multiplier. */
  speedMult: number;
  /** Adult bark writes training into herd memory. */
  trainsFlock: boolean;
  /** HUD portrait chip. */
  chip: '🐕' | '🐩' | '🐕‍🦺';
  chipLabel: string;
  /** Kid-facing stage word. */
  label: string;
}

export function growthProfile(stage: GrowthStage): GrowthProfile {
  switch (stage) {
    case 'puppy':
      return { stage, fumbleChance: PUPPY_FUMBLE_CHANCE, speedMult: PUPPY_SPEED_MULT, trainsFlock: false, chip: '🐕', chipLabel: 'puppy', label: 'a puppy still' };
    case 'adolescent':
      return { stage, fumbleChance: 0, speedMult: 1, trainsFlock: false, chip: '🐩', chipLabel: 'teen', label: 'all legs and courage' };
    case 'adult':
      return { stage, fumbleChance: 0, speedMult: 1, trainsFlock: true, chip: '🐕‍🦺', chipLabel: 'adult', label: 'a shepherd grown' };
  }
}

/**
 * Mist's age for the title screen — "Mist, age N". One Tale-year per rank
 * band feels right: she starts age 1 and is 4 by the ending (a full working
 * life for a dog of the mist).
 */
export function mistAgeOf(campaignLevelsWon: number): number {
  const stage = growthStageOf(campaignLevelsWon);
  if (stage === 'puppy') return 1;
  if (stage === 'adolescent') return 2;
  return Math.min(4, 3 + Math.max(0, Math.floor((campaignLevelsWon - ADOLESCENT_MAX_LEVELS) / 4)));
}

// ─── The fumble ────────────────────────────────────────────────────────────

/** Tiny deterministic RNG — same family as sim.ts (mulberry32). */
export interface GrowthRng { state: number }

function growthNext(r: GrowthRng): number {
  r.state = (r.state + 0x6d2b79f5) | 0;
  let t = r.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Does this bark yip-fumble? Deterministic per RNG stream; false for any
 * non-puppy stage regardless of the stream (tested).
 */
export function rollBarkFumble(rng: GrowthRng, stage: GrowthStage): boolean {
  if (growthProfile(stage).fumbleChance <= 0) return false;
  return growthNext(rng) < PUPPY_FUMBLE_CHANCE;
}

/** Elder Bark's fumble lines — encouraging, never a lesson, never a scold. */
export const FUMBLE_LINES = [
  'Even the wind misses a turn sometimes, little one.',
  'A tiny yip! The meadow heard your heart in it.',
  'That one came out as a butterfly. Try again, pup.',
  'Small bark, big spirit. Again!',
  'The sheep pretend not to notice. They are kind, like that.',
] as const;

/** Pick the fumble line by bark counter — stable, cycling, deterministic. */
export function fumbleLine(barkCount: number): string {
  return FUMBLE_LINES[Math.abs(Math.floor(barkCount)) % FUMBLE_LINES.length]!;
}

// ─── The trained flock ─────────────────────────────────────────────────────

/**
 * Herd-memory gain from one adult bark (or any teaching moment). Puppy and
 * adolescent barks teach nothing yet; adult barks teach ×2 — investment
 * the flock keeps (persisted by the heart save layer).
 */
export function barkTrainingGain(stage: GrowthStage, baseGain: number): number {
  if (baseGain <= 0) return 0;
  return growthProfile(stage).trainsFlock ? baseGain * ADULT_TRAIN_MULT : baseGain * 0.5;
}

// ─── Snapshot (HUD + title screen, JSON-safe) ──────────────────────────────

export interface GrowthSnapshot {
  stage: GrowthStage;
  chip: string;
  chipLabel: string;
  label: string;
  age: number;
  ageLine: string;       // "Mist, age 1"
  speedMult: number;
  trainsFlock: boolean;
}

export function growthSnapshot(campaignLevelsWon: number): GrowthSnapshot {
  const stage = growthStageOf(campaignLevelsWon);
  const p = growthProfile(stage);
  const age = mistAgeOf(campaignLevelsWon);
  return {
    stage,
    chip: p.chip,
    chipLabel: p.chipLabel,
    label: p.label,
    age,
    ageLine: `Mist, age ${age}`,
    speedMult: p.speedMult,
    trainsFlock: p.trainsFlock,
  };
}
