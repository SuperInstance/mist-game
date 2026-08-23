// ═══════════════════════════════════════════════════════════════════════════
// MIST HEART — the save layer for everything that loves you back.
// ═══════════════════════════════════════════════════════════════════════════
//
// The campaign save (mist_save_data) holds progress. The HEART save holds
// the relationship layer: the companion Bramble, Mist's growth day, the
// delight moments already witnessed, the trained-flock memory adult Mist
// writes, and the experiment log the ending card quotes. Separate key
// (mist_heart_v1) so nothing here can break save migration — additive only.
//
// Determinism: the heart carries its own SEED, rolled once at creation and
// saved forever. Every downstream choice (which sheep steps forward, the
// temperament roll behind her) derives from it — the same save replays the
// same first morning, byte for byte.
//
// ── Heart API ──────────────────────────────────────────────────────────────
//  loadHeart() / saveHeart(h)        localStorage, guarded (SSR-safe)
//  heartSeed()                       stable seed for this save
//  campaignDayOf(levelResults)       distinct campaign levels won (growth day)
//  recordExperiment(h, rec)          append-only log (once per stamp)
//  firstRefutedHypothesis(h)         the ending card's framed result
//  markHeartSeen(h)                  absence timestamp for Bramble's greeting
// ═══════════════════════════════════════════════════════════════════════════

import type { CompanionState } from './companion';
import type { DelightSeen } from './delight';

const HEART_KEY = 'mist_heart_v1';
const HEART_VERSION = 1;

export interface HeartExperiment {
  /** "if I ___ then ___" — the player's own words. */
  hypothesis: string;
  verdict: 'CONFIRMED' | 'REFUTED' | 'INCONCLUSIVE' | 'CONFOUNDED';
  /** ISO date the meadow stamped it. */
  atIso: string;
}

export interface HeartSave {
  v: number;
  /** Stable seed — rolled once, saved forever. */
  seed: number;
  /** The companion, once chosen (null until First Morning's end). */
  companion: CompanionState | null;
  /** Distinct campaign levels ever won (max seen — growth never regresses). */
  campaignDay: number;
  /** Herd training written by adult Mist's barks, 0..1. Persists. */
  herdTraining: number;
  /** Delight moments already witnessed (once per save, by design). */
  delight: DelightSeen;
  /** The experiment log (append-only, capped). */
  experiments: HeartExperiment[];
  /** Real-world epoch ms of the last load that saw this heart. */
  lastSeenMs: number;
  /** The ending card has been seen (it plays once — then it lives in the Tale). */
  endingSeen: boolean;
}

// ─── Persistence (guarded — pure modules must not throw in SSR/tests) ──────

function rollSeed(): number {
  // Crypto if present, time otherwise. Rolled ONCE per save lifetime.
  try {
    const g = globalThis as { crypto?: { getRandomValues?: (a: Uint32Array) => void } };
    if (g.crypto?.getRandomValues) {
      const a = new Uint32Array(1);
      g.crypto.getRandomValues(a);
      return a[0]! >>> 0;
    }
  } catch { /* fall through */ }
  return (Date.now() ^ 0x5f3759df) >>> 0;
}

export function createHeart(nowMs = 0): HeartSave {
  return {
    v: HEART_VERSION,
    seed: rollSeed(),
    companion: null,
    campaignDay: 0,
    herdTraining: 0,
    delight: { firstSnow: false, fireflyBloom: false, doubleRainbow: false },
    experiments: [],
    lastSeenMs: nowMs,
    endingSeen: false,
  };
}

export function loadHeart(): HeartSave {
  if (typeof window === 'undefined') return createHeart(0);
  try {
    const raw = window.localStorage.getItem(HEART_KEY);
    if (!raw) {
      const fresh = createHeart(Date.now());
      saveHeart(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<HeartSave>;
    if (parsed.v !== HEART_VERSION) return createHeart(Date.now());
    // Merge-forward: unknown/missing fields fall back to fresh defaults.
    const base = createHeart(0);
    return {
      ...base,
      ...parsed,
      seed: typeof parsed.seed === 'number' && Number.isFinite(parsed.seed) ? parsed.seed : base.seed,
      delight: { ...base.delight, ...(parsed.delight ?? {}) },
      experiments: Array.isArray(parsed.experiments) ? parsed.experiments.slice(0, 64) : [],
      lastSeenMs: typeof parsed.lastSeenMs === 'number' ? parsed.lastSeenMs : Date.now(),
    } as HeartSave;
  } catch {
    return createHeart(Date.now());
  }
}

export function saveHeart(h: HeartSave): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HEART_KEY, JSON.stringify(h));
  } catch { /* storage full — the heart keeps beating in memory */ }
}

/** The stable seed for deterministic choices (companion, temperaments). */
export function heartSeed(h: HeartSave): number {
  return h.seed >>> 0;
}

// ─── Growth day ────────────────────────────────────────────────────────────

/**
 * Campaign day = count of DISTINCT campaign levels (non-daily) with ≥ 1
 * star. Monotonic in the heart: winning a new level advances the day;
 * replays never move it backward.
 */
export function campaignDayOf(levelResults: Record<string, { stars: number }>): number {
  let n = 0;
  for (const id of Object.keys(levelResults)) {
    if (id === 'daily') continue;
    if ((levelResults[id]?.stars ?? 0) >= 1) n += 1;
  }
  return n;
}

/** Fold a newly computed day into the heart (pure). */
export function withCampaignDay(h: HeartSave, levelResults: Record<string, { stars: number }>): HeartSave {
  const day = campaignDayOf(levelResults);
  return day > h.campaignDay ? { ...h, campaignDay: day } : h;
}

// ─── Herd training (adult Mist's barks; persists) ─────────────────────────

const HERD_TRAIN_STEP = 0.01;
const HERD_TRAIN_MAX = 1;

/** One adult bark's worth of training (pure, saturating). */
export function addHerdTraining(h: HeartSave, step = HERD_TRAIN_STEP): HeartSave {
  return { ...h, herdTraining: Math.min(HERD_TRAIN_MAX, Math.max(0, h.herdTraining + step)) };
}

// ─── Experiments (the ending card quotes the first refutation) ─────────────

const EXPERIMENT_CAP = 64;

/** Append an experiment (append-only, capped, deduped by hypothesis+date). */
export function recordExperiment(h: HeartSave, rec: HeartExperiment): HeartSave {
  if (h.experiments.some((e) => e.hypothesis === rec.hypothesis && e.atIso === rec.atIso)) return h;
  return { ...h, experiments: [...h.experiments, rec].slice(-EXPERIMENT_CAP) };
}

/**
 * The FIRST REFUTED hypothesis — the one the ending card frames on the wall,
 * dated. "The negative is the cartography": the first place the meadow said
 * no is the first line of the map.
 */
export function firstRefutedHypothesis(h: HeartSave): HeartExperiment | null {
  for (const e of h.experiments) {
    if (e.verdict === 'REFUTED') return e;
  }
  return null;
}

// ─── Absence memory ────────────────────────────────────────────────────────

/** Stamp the load time (pure; caller saves). */
export function markHeartSeen(h: HeartSave, nowMs: number): HeartSave {
  return { ...h, lastSeenMs: nowMs };
}
