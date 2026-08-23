// ═══════════════════════════════════════════════════════════════════════════
// MIST SCORE — The Meadow Sings (generative soundtrack, pure data)
// ═══════════════════════════════════════════════════════════════════════════
//
// "The meadow sings." One tune — THE MIST THEME — arranged eight ways:
// 4 emotional states (calm · bright · storm · night) × 2 season variants
// (green = spring/summer, gold = autumn/winter). The same melody returns in
// every arrangement, transposed, slowed, fragmented by storm — so a child
// FEELS the theme come home even when they can't name it.
//
// This file is PURE ARRANGEMENT DATA (JSON-safe, deterministic, no WebAudio):
// the same mood+season always yields the same arrangement object, so it can
// be cached ("cached-music doctrine": full state → arrangement JSON), served
// from a worker /theme endpoint, or diffed in tests. The player that turns
// an arrangement into sound lives client-side (scorePlayer.ts) — this module
// never touches the browser.
//
// ── Score API ──────────────────────────────────────────────────────────────
//  meadowMoodOf({ weather, lightLevel })  → 'calm'|'bright'|'storm'|'night'
//  seasonVariantOf(season)                → 'green' | 'gold'
//  arrangeMeadow(mood, season, opts?)     → MeadowArrangement (pure JSON)
//  themeFingerprint(arr)                  → interval string (theme identity)
//  THE_MIST_THEME                         → the tune itself [{semi,beats}]
//
//  Extras carried by the arrangement (the player honors them):
//    • bleatChorus — soft pitch-varied flock "baa"s at dusk
//    • chimes      — wind chimes when the site is the farm
// ═══════════════════════════════════════════════════════════════════════════

import type { SeasonName } from './ranch';

// ─── Moods ─────────────────────────────────────────────────────────────────

export type MeadowMood = 'calm' | 'bright' | 'storm' | 'night';
export const MEADOW_MOODS: MeadowMood[] = ['calm', 'bright', 'storm', 'night'];

/** Normalized weather the mapper understands (campaign enum maps to these
 *  in the hook; the sim passes weather.current.kind directly). */
export type MeadowWeatherKind =
  | 'clear' | 'rain' | 'sun' | 'fog' | 'snow' | 'golden' | 'cloudy' | 'windy' | 'starry';

export interface MeadowMoodInput {
  weather: MeadowWeatherKind;
  /** 0..1 sim light level — when provided it wins for night detection. */
  lightLevel?: number;
  /** Sim hour 0..23 (fallback night window when no lightLevel). */
  hour?: number;
}

/**
 * The meadow's emotional state — pure mapping, priority:
 *   night (dark) > storm (hard rain/snow) > bright (sun/golden) > calm.
 */
export function meadowMoodOf(input: MeadowMoodInput): MeadowMood {
  // An explicit light level is the precise signal — it wins alone. The hour
  // window is only the fallback when no light measurement exists.
  const isNight = input.lightLevel !== undefined
    ? input.lightLevel < 0.3
    : input.hour !== undefined
      ? input.hour >= 21 || input.hour < 5
      : input.weather === 'starry';
  if (isNight) return 'night';
  if (input.weather === 'rain' || input.weather === 'snow') return 'storm';
  if (input.weather === 'sun' || input.weather === 'golden') return 'bright';
  return 'calm';
}

// ─── Seasons ───────────────────────────────────────────────────────────────

/** Two season variants — the meadow has two voices in the year. */
export type MeadowSeasonVariant = 'green' | 'gold';

export function seasonVariantOf(season: SeasonName): MeadowSeasonVariant {
  return season === 'spring' || season === 'summer' ? 'green' : 'gold';
}

// ─── The Mist Theme ────────────────────────────────────────────────────────

/** A single theme note: semitones above the arrangement root, and length in
 *  beats. The theme is diatonic-pentatonic so every arrangement stays sweet. */
export interface ThemeNote {
  semi: number;
  beats: number;
}

/**
 * THE MIST THEME — the whole soundtrack is this one tune.
 * D-pentatonic, 32 beats, AABA shape a child can hum by level three.
 *   A  : D  E  F# A  B  A  F# E      (rise like morning over the hill)
 *   A' : D  E  F# A  D' B  A  F#     (the same question, higher)
 *   B  : B  A  B  D' B  A  F# E      (the meadow answers, brighter)
 *   A  : D  E  F# A  B  A  F# E — D  (home, and a long breath out)
 */
export const THE_MIST_THEME: ThemeNote[] = [
  { semi: 0, beats: 1 }, { semi: 2, beats: 1 }, { semi: 4, beats: 1 }, { semi: 7, beats: 1 },
  { semi: 9, beats: 1 }, { semi: 7, beats: 1 }, { semi: 4, beats: 1 }, { semi: 2, beats: 1 },
  { semi: 0, beats: 1 }, { semi: 2, beats: 1 }, { semi: 4, beats: 1 }, { semi: 7, beats: 1 },
  { semi: 12, beats: 1 }, { semi: 9, beats: 1 }, { semi: 7, beats: 1 }, { semi: 4, beats: 1 },
  { semi: 9, beats: 1 }, { semi: 7, beats: 1 }, { semi: 9, beats: 1 }, { semi: 12, beats: 1 },
  { semi: 9, beats: 1 }, { semi: 7, beats: 1 }, { semi: 4, beats: 1 }, { semi: 2, beats: 1 },
  { semi: 0, beats: 1 }, { semi: 2, beats: 1 }, { semi: 4, beats: 1 }, { semi: 7, beats: 1 },
  { semi: 9, beats: 1 }, { semi: 7, beats: 1 }, { semi: 4, beats: 1 }, { semi: 2, beats: 1 },
];

/** Total length of the theme in beats. */
export const THEME_BEATS = THE_MIST_THEME.reduce((s, n) => s + n.beats, 0);

/** Contiguous slice of the theme, wrapped, starting at note index `from`. */
function themeSlice(from: number, count: number, octaveShift = 0): ThemeNote[] {
  const out: ThemeNote[] = [];
  for (let i = 0; i < count; i++) {
    const n = THE_MIST_THEME[(from + i) % THE_MIST_THEME.length]!;
    out.push({ semi: n.semi + octaveShift * 12, beats: n.beats });
  }
  return out;
}

// ─── Arrangements ──────────────────────────────────────────────────────────

export type LayerRole = 'melody' | 'pad' | 'bass' | 'chimes' | 'bleats';
export type WaveKind = 'sine' | 'triangle' | 'square' | 'sawtooth';

export interface ScoreLayer {
  role: LayerRole;
  wave: WaveKind;
  /** Linear gain 0..1 (the player scales by music volume). */
  gain: number;
  /** Octave shift applied to the layer's material. */
  octave: number;
  /** 0..1 — how much of the material the layer actually plays (1 = all). */
  density: number;
  /** The layer's notes — always derived from THE MIST THEME. */
  notes: ThemeNote[];
  /** Seconds between layer loop restarts (0 = follow the melody's loop). */
  loopSeconds: number;
}

export interface MeadowArrangement {
  version: 1;
  mood: MeadowMood;
  season: MeadowSeasonVariant;
  /** Beats per minute — the SAME tune at different tempi. */
  tempoBpm: number;
  /** MIDI root note the theme's semitones sit on. */
  rootMidi: number;
  layers: ScoreLayer[];
  /** Soft pitch-varied flock bleat chorus (dusk). */
  bleatChorus: boolean;
  /** Wind chimes layer present (the farm). */
  chimes: boolean;
}

export interface ArrangeOptions {
  /** Dusk bleat chorus (flock "baa"s, soft, pitch-varied). */
  dusk?: boolean;
  /** The wind chimes play on the farm. */
  site?: 'meadow' | 'farm';
}

interface MoodRecipe {
  tempoBpm: number;
  rootMidi: number;
  melodyFrom: number;
  melodyLen: number;
  padFrom: number;
  padLen: number;
  padWave: WaveKind;
  bassFrom: number;
  bassOctave: number;
}

/** How each mood arranges the theme. Green vs gold shift root + tempo. */
const MOOD_RECIPES: Record<MeadowMood, MoodRecipe> = {
  calm:   { tempoBpm: 66,  rootMidi: 62, melodyFrom: 0,  melodyLen: 32, padFrom: 0,  padLen: 8, padWave: 'sine',     bassFrom: 0, bassOctave: -2 },
  bright: { tempoBpm: 108, rootMidi: 66, melodyFrom: 8,  melodyLen: 24, padFrom: 0,  padLen: 8, padWave: 'triangle', bassFrom: 4, bassOctave: -2 },
  storm:  { tempoBpm: 84,  rootMidi: 59, melodyFrom: 16, melodyLen: 16, padFrom: 20, padLen: 6, padWave: 'triangle', bassFrom: 4, bassOctave: -2 },
  night:  { tempoBpm: 52,  rootMidi: 57, melodyFrom: 0,  melodyLen: 32, padFrom: 12, padLen: 8, padWave: 'sine',     bassFrom: 0, bassOctave: -1 },
};

/** Season shaping: gold drops the root a minor third and eases the tempo. */
function seasonShape(variant: MeadowSeasonVariant, recipe: MoodRecipe): { rootMidi: number; tempoBpm: number } {
  if (variant === 'gold') return { rootMidi: recipe.rootMidi - 3, tempoBpm: Math.round(recipe.tempoBpm * 0.92) };
  return { rootMidi: recipe.rootMidi, tempoBpm: recipe.tempoBpm };
}

/**
 * Arrange the theme for a mood × season. PURE: same inputs → byte-equal JSON
 * (tested), so arrangements are cacheable and worker-serveable.
 */
export function arrangeMeadow(mood: MeadowMood, season: MeadowSeasonVariant, opts: ArrangeOptions = {}): MeadowArrangement {
  const recipe = MOOD_RECIPES[mood]!;
  const { rootMidi, tempoBpm } = seasonShape(season, recipe);
  const isFarm = opts.site === 'farm';

  const layers: ScoreLayer[] = [
    {
      role: 'melody',
      wave: 'triangle',
      gain: mood === 'night' ? 0.16 : mood === 'storm' ? 0.2 : 0.22,
      octave: 0,
      density: 1,
      notes: themeSlice(recipe.melodyFrom, recipe.melodyLen),
      loopSeconds: 0,
    },
    {
      role: 'pad',
      wave: recipe.padWave,
      gain: mood === 'storm' ? 0.12 : 0.08,
      octave: -1,
      density: 0.5,
      notes: themeSlice(recipe.padFrom, recipe.padLen, -1),
      loopSeconds: 12,
    },
    {
      role: 'bass',
      wave: 'sine',
      gain: 0.1,
      octave: recipe.bassOctave,
      density: mood === 'bright' ? 0.75 : 0.4,
      notes: themeSlice(recipe.bassFrom, 8),
      loopSeconds: 0,
    },
  ];

  if (isFarm || mood === 'calm') {
    layers.push({
      role: 'chimes',
      wave: 'sine',
      gain: isFarm ? 0.1 : 0.05,
      octave: 2,
      density: 0.18,
      notes: themeSlice(12, 8, 2),
      loopSeconds: 9,
    });
  }

  return {
    version: 1,
    mood,
    season,
    tempoBpm,
    rootMidi,
    layers,
    bleatChorus: Boolean(opts.dusk),
    chimes: isFarm,
  };
}

// ─── Theme identity (for tests + the /theme cache key) ─────────────────────

/**
 * The arrangement's melodic fingerprint: the melody's interval sequence as a
 * string. Every arrangement's melody is a contiguous slice of THE MIST_THEME,
 * so its fingerprint is a substring of the theme's own — the proof that the
 * same tune sings in every corner of the game.
 */
export function themeFingerprint(notes: ThemeNote[]): string {
  const semis = notes.map((n) => n.semi);
  const parts: string[] = [];
  for (let i = 1; i < semis.length; i++) parts.push(String(semis[i]! - semis[i - 1]!));
  return parts.join(',');
}

/** The full theme's fingerprint — the parent string every melody matches. */
export const MIST_THEME_FINGERPRINT = themeFingerprint(THE_MIST_THEME);

/** Cache key for the (optional) worker /theme endpoint. */
export function arrangementCacheKey(mood: MeadowMood, season: MeadowSeasonVariant, opts: ArrangeOptions = {}): string {
  return `mist-theme:v1:${mood}:${season}:${opts.site === 'farm' ? 'farm' : 'meadow'}:${opts.dusk ? 'dusk' : 'plain'}`;
}

// ─── Full map (all 8 core arrangements, for pre-warm + tests) ──────────────

export function allArrangements(): MeadowArrangement[] {
  const out: MeadowArrangement[] = [];
  for (const mood of MEADOW_MOODS) {
    out.push(arrangeMeadow(mood, 'green'));
    out.push(arrangeMeadow(mood, 'gold'));
  }
  return out;
}
