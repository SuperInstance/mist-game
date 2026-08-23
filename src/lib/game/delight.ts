// ═══════════════════════════════════════════════════════════════════════════
// MIST DELIGHT — moments with no teaching value, on purpose.
// ═══════════════════════════════════════════════════════════════════════════
//
// "Some things you just look at, little one." — Elder Bark
//
// Three one-time wonders, each firing ONCE per save:
//   FIRST SNOW     — every cell flips to snow over ~5s; the music holds its
//                    breath for one silence, then returns softer.
//   FIREFLY BLOOM  — the first warm night, the meadow fills with slow green
//                    lanterns that gather near Mist.
//   DOUBLE RAINBOW — the first storm clears into two bows over the pen.
//
// Each carries a tiny Elder Bark NON-lesson: no concept, no keyword, no
// follow-up question. Delight for its own sake is the design pillar — these
// lines are the only words in the game that teach nothing, proudly.
//
// ── Delight API ────────────────────────────────────────────────────────────
//  createDelightSeen()                  → { firstSnow, fireflyBloom, doubleRainbow }
//  stepDelight(seen, ctx)               → { seen, events[] }   pure, once-only
//  delightLine(kind)                    → Elder Bark's non-lesson
//  DELIGHT_SPEC                        → fx timing data for the overlay
//
//  Pure + JSON-safe (persists in the heart save). Tests: delight.test.ts.
// ═══════════════════════════════════════════════════════════════════════════

export type DelightKind = 'firstSnow' | 'fireflyBloom' | 'doubleRainbow';

export interface DelightSeen {
  firstSnow: boolean;
  fireflyBloom: boolean;
  doubleRainbow: boolean;
}

export function createDelightSeen(): DelightSeen {
  return { firstSnow: false, fireflyBloom: false, doubleRainbow: false };
}

/** Context each tick — the caller maps from sim/engine state. */
export interface DelightCtx {
  /** 0..1 light level (sim) or null when unknown. */
  lightLevel: number | null;
  /** Dominant weather, normalized (same vocabulary as score.ts). */
  weather: 'clear' | 'rain' | 'sun' | 'fog' | 'snow' | 'golden' | 'cloudy' | 'windy' | 'starry';
  /** True during spring/summer (a "warm" season). */
  warmSeason: boolean;
  /** Was the previous tick raining hard? (tracked by caller for clear-detect) */
  wasStorming: boolean;
}

export interface DelightEvent {
  kind: DelightKind;
  /** Elder Bark's non-lesson — always the same few words, always soft. */
  line: string;
}

/** The non-lessons. No keywords. No concepts. Just looking. */
export const DELIGHT_LINES: Record<DelightKind, string> = {
  firstSnow: 'Some things you just look at, little one.',
  fireflyBloom: 'Nothing to figure out here, little one. Only to watch.',
  doubleRainbow: 'Twice. Some days the sky is just showing off.',
};

export function delightLine(kind: DelightKind): string {
  return DELIGHT_LINES[kind];
}

/** FX spec the overlay component reads (seconds; music duck included). */
export const DELIGHT_SPEC: Record<DelightKind, {
  /** How long the visual transformation runs. */
  fxSeconds: number;
  /** Music silence before it returns (first snow only). */
  silenceSeconds: number;
}> = {
  firstSnow: { fxSeconds: 5, silenceSeconds: 2.2 },
  fireflyBloom: { fxSeconds: 6, silenceSeconds: 0 },
  doubleRainbow: { fxSeconds: 7, silenceSeconds: 0 },
};

/**
 * Advance delight detection one tick. PURE: returns updated seen + the
 * events that fired this tick. A delight only ever fires once per save —
 * after its flag is true it can never fire again (tested).
 */
export function stepDelight(seen: DelightSeen, ctx: DelightCtx): { seen: DelightSeen; events: DelightEvent[] } {
  const next: DelightSeen = { ...seen };
  const events: DelightEvent[] = [];
  const isNight = ctx.lightLevel !== null ? ctx.lightLevel < 0.35 : ctx.weather === 'starry';

  // FIRST SNOW — the first snowflake weather, ever.
  if (!next.firstSnow && ctx.weather === 'snow') {
    next.firstSnow = true;
    events.push({ kind: 'firstSnow', line: delightLine('firstSnow') });
  }

  // FIREFLY BLOOM — first night in a warm season, clear sky.
  if (!next.fireflyBloom && isNight && ctx.warmSeason && ctx.weather === 'clear') {
    next.fireflyBloom = true;
    events.push({ kind: 'fireflyBloom', line: delightLine('fireflyBloom') });
  }

  // DOUBLE RAINBOW — a hard rain just cleared into sun/golden.
  if (!next.doubleRainbow && ctx.wasStorming && (ctx.weather === 'sun' || ctx.weather === 'golden')) {
    next.doubleRainbow = true;
    events.push({ kind: 'doubleRainbow', line: delightLine('doubleRainbow') });
  }

  return { seen: next, events };
}

/** Storming predicate the caller uses to feed wasStorming next tick. */
export function isStorming(weather: DelightCtx['weather']): boolean {
  return weather === 'rain' || weather === 'snow';
}
