// ═══════════════════════════════════════════════════════════════════════════
// MIST LAB — the experiment workbench core
// ═══════════════════════════════════════════════════════════════════════════
//
// The Sandbox grew up into the Lab: a place where kids play researcher.
// Everything here is PURE data + logic — no React, no canvas, no DOM — so the
// vitest suite can pin it down and the URL seed codec can round-trip it.
//
//   • LabParams / LAB_PARAM_SPEC — every knob the deep sim now supports,
//     grouped into Flock / Weather / World / Behavior tabs (drives the UI).
//   • Scenario codec — encode/decode params to a shareable URL hash; named
//     scenarios in localStorage. Kids trade experiments like seeds.
//   • LabSample / metrics — one row per instrument tick (cohesion, herd
//     radius, noise, light, flock count…) feeding the sparkline charts.
//   • Challenges — 8 built-in experiments with medal detection over the
//     sample log (pure functions, unit-tested).
//   • Experiment stamping — hypothesis in, CONFIRMED / REFUTED /
//     INCONCLUSIVE / CONFOUNDED verdict out, from measured deltas. The
//     systems-thinking payload: change one thing, predict, measure, learn.
//   • FAQ matcher — "Ask Elder Bark": cached canned answers keyed by
//     keyword overlap (pincher-cache doctrine — no LLM key in the game).
// ═══════════════════════════════════════════════════════════════════════════

// ─── Tabs & knobs ──────────────────────────────────────────────────────────

export type LabTab = 'flock' | 'weather' | 'world' | 'behavior' | 'mellon';
export const LAB_TABS: LabTab[] = ['flock', 'weather', 'world', 'behavior', 'mellon'];

export type LabParamKind = 'slider' | 'toggle' | 'select';

/** Population-level temperament mix targets, each axis in [0,1]. */
export interface LabTemperamentMix {
  skittish: number;
  curious: number;
  leader: number;
  loyal: number;
}

/** Forced weather-front kind for the Weather tab. */
export type LabFrontKind = 'auto' | 'rain' | 'sun' | 'fog';

/** Every knob the Lab exposes. Serializable, versioned by LAB_CODEC_VERSION. */
export interface LabParams {
  // ── Flock ──
  separation: number;   // boids separation weight
  alignment: number;    // boids alignment weight
  cohesion: number;     // boids cohesion weight
  sheepCount: number;   // population size at (re)spawn
  showVectors: boolean; // velocity arrows overlay
  showFlocks: boolean;  // cluster halo overlay
  // ── Weather ──
  frontKind: LabFrontKind; // force the kind of fronts the sky spawns
  windSpeed: number;       // wind speed multiplier
  frontRate: number;       // front spawn-rate multiplier
  forecast: boolean;       // forecast strip under the meadow
  // ── World ──
  placeObstacles: boolean; // rocks/trees/ponds in the meadow
  grassRegrowth: number;   // 0..1 grass regrowth rate
  fireflyDensity: number;  // firefly count at dusk
  wolfSpawn: boolean;      // wolves prowl at night
  penMode: boolean;        // pen corner active (penned fraction metric)
  seed: number;            // world seed — same seed, same meadow
  landFeedback: boolean;   // land pushes back: overgraze → soil tires → flock scatters
  // ── Behavior ──
  mix: LabTemperamentMix;  // population temperament targets
  barkRadius: number;      // cells
  barkNoise: number;       // manual noise floor 0..1 (adds to rain)
  dayLength: number;       // seconds per in-world hour
  timeOfDayStart: number;  // 0..23 starting hour
}

export const LAB_PARAM_DEFAULTS: LabParams = {
  separation: 1.5,
  alignment: 1.0,
  cohesion: 1.0,
  sheepCount: 10,
  showVectors: false,
  showFlocks: true,
  frontKind: 'auto',
  windSpeed: 1.0,
  frontRate: 1.0,
  forecast: true,
  placeObstacles: false,
  grassRegrowth: 0.5,
  fireflyDensity: 10,
  wolfSpawn: true,
  penMode: true,
  seed: 42,
  landFeedback: true,
  mix: { skittish: 0.5, curious: 0.5, leader: 0.3, loyal: 0.6 },
  barkRadius: 3,
  barkNoise: 0,
  dayLength: 3,
  timeOfDayStart: 8,
};

/** All addressable knob keys, including flattened temperament mix axes. */
export type LabParamKey = keyof LabParams | `mix.${keyof LabTemperamentMix}`;

export interface LabParamSpecEntry {
  key: LabParamKey;
  tab: LabTab;
  label: string;
  hint: string;
  kind: LabParamKind;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: Array<{ value: string; label: string }>;
}

/** Declarative spec — the console UI renders straight off this list. */
export const LAB_PARAM_SPEC: LabParamSpecEntry[] = [
  // Flock
  { key: 'separation', tab: 'flock', label: 'Separation', hint: 'How hard sheep steer away from neighbors', kind: 'slider', min: 0, max: 5, step: 0.1 },
  { key: 'alignment', tab: 'flock', label: 'Alignment', hint: 'How much sheep match their neighbors\u2019 heading', kind: 'slider', min: 0, max: 5, step: 0.1 },
  { key: 'cohesion', tab: 'flock', label: 'Cohesion', hint: 'Pull toward the group center', kind: 'slider', min: 0, max: 5, step: 0.1 },
  { key: 'sheepCount', tab: 'flock', label: 'Sheep Count', hint: 'More sheep = richer emergence', kind: 'slider', min: 3, max: 30, step: 1 },
  { key: 'showVectors', tab: 'flock', label: 'Show Vectors', hint: 'Arrow for every sheep\u2019s velocity', kind: 'toggle' },
  { key: 'showFlocks', tab: 'flock', label: 'Show Flocks', hint: 'Halo each detected cluster', kind: 'toggle' },
  // Weather
  { key: 'frontKind', tab: 'weather', label: 'Front Type', hint: 'What kind of front the sky sends next', kind: 'select', options: [
    { value: 'auto', label: '🌤 Auto' }, { value: 'rain', label: '🌧 Rain' }, { value: 'sun', label: '☀️ Sun' }, { value: 'fog', label: '🌫 Fog' },
  ] },
  { key: 'windSpeed', tab: 'weather', label: 'Wind Speed', hint: 'How fast fronts drift across', kind: 'slider', min: 0.2, max: 2, step: 0.1, unit: '×' },
  { key: 'frontRate', tab: 'weather', label: 'Front Rate', hint: 'How often new fronts spawn', kind: 'slider', min: 0.25, max: 3, step: 0.25, unit: '×' },
  { key: 'forecast', tab: 'weather', label: 'Forecast', hint: 'Strip of the sky\u2019s next 20 hours', kind: 'toggle' },
  // World
  { key: 'placeObstacles', tab: 'world', label: 'Obstacles', hint: 'Rocks, trees and a pond in the meadow', kind: 'toggle' },
  { key: 'grassRegrowth', tab: 'world', label: 'Grass Regrowth', hint: 'How fast grazed grass grows back', kind: 'slider', min: 0, max: 1, step: 0.05, unit: '' },
  { key: 'fireflyDensity', tab: 'world', label: 'Fireflies', hint: 'Firefly count at dusk', kind: 'slider', min: 0, max: 24, step: 1 },
  { key: 'wolfSpawn', tab: 'world', label: 'Night Wolves', hint: 'Wolves prowl in from the edges at dark', kind: 'toggle' },
  { key: 'penMode', tab: 'world', label: 'Pen Corner', hint: 'A pen to herd into (penned % metric)', kind: 'toggle' },
  { key: 'seed', tab: 'world', label: 'Seed', hint: 'Same seed → same meadow, same weather', kind: 'slider', min: 1, max: 999, step: 1 },
  { key: 'landFeedback', tab: 'world', label: 'Land Pushback', hint: 'Overgrazed land tires and the flock scatters — turn off to see the difference', kind: 'toggle' },
  // Behavior (mix sub-knobs are flattened as nested keys handled by the console)
  { key: 'mix.skittish', tab: 'behavior', label: 'Skittish Mix', hint: 'How flighty the flock\u2019s temper runs', kind: 'slider', min: 0, max: 1, step: 0.05 },
  { key: 'mix.curious', tab: 'behavior', label: 'Curious Mix', hint: 'How much they wander to investigate', kind: 'slider', min: 0, max: 1, step: 0.05 },
  { key: 'mix.leader', tab: 'behavior', label: 'Leader Mix', hint: 'How many want to lead the flock', kind: 'slider', min: 0, max: 1, step: 0.05 },
  { key: 'mix.loyal', tab: 'behavior', label: 'Loyal Mix', hint: 'How tightly they trail the leader', kind: 'slider', min: 0, max: 1, step: 0.05 },
  { key: 'barkRadius', tab: 'behavior', label: 'Bark Radius', hint: 'How far your voice carries', kind: 'slider', min: 1, max: 6, step: 0.5, unit: 'c' },
  { key: 'barkNoise', tab: 'behavior', label: 'Bark Noise', hint: 'Extra noise floor muffling your bark', kind: 'slider', min: 0, max: 1, step: 0.05 },
  { key: 'dayLength', tab: 'behavior', label: 'Day Length', hint: 'Seconds per in-world hour', kind: 'slider', min: 0.5, max: 10, step: 0.5, unit: 's' },
  { key: 'timeOfDayStart', tab: 'behavior', label: 'Start Hour', hint: 'Hour the experiment begins', kind: 'slider', min: 0, max: 23, step: 1, unit: 'h' },
];

// ─── Params helpers ────────────────────────────────────────────────────────

const clampN = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Read a (possibly nested) param key like 'mix.loyal'. */
export function getLabParam(params: LabParams, key: LabParamKey): number | boolean | string {
  if (key.startsWith('mix.')) {
    return (params.mix as unknown as Record<string, number>)[key.slice(4)] ?? 0;
  }
  return params[key] as number | boolean | string;
}

/** Write a (possibly nested) param key immutably. */
export function setLabParam(params: LabParams, key: LabParamKey, value: number | boolean | string): LabParams {
  if (key.startsWith('mix.')) {
    const axis = key.slice(4) as keyof LabTemperamentMix;
    return { ...params, mix: { ...params.mix, [axis]: clampN(Number(value), 0, 1) } };
  }
  const spec = LAB_PARAM_SPEC.find((s) => s.key === key);
  if (spec?.kind === 'slider') {
    const num = Number(value);
    if (Number.isFinite(num)) {
      const lo = spec.min ?? 0;
      const hi = spec.max ?? 1;
      return { ...params, [key]: clampN(num, lo, hi) };
    }
  }
  return { ...params, [key]: value } as LabParams;
}

/** Deep-merge unknown/partial input onto defaults (used by decode + hash). */
export function normalizeLabParams(raw: unknown): LabParams {
  const d = LAB_PARAM_DEFAULTS;
  if (typeof raw !== 'object' || raw === null) return { ...d, mix: { ...d.mix } };
  const r = raw as Record<string, unknown>;
  const mixRaw = (typeof r.mix === 'object' && r.mix !== null ? r.mix : {}) as Record<string, unknown>;
  const num = (v: unknown, fb: number, lo: number, hi: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? clampN(n, lo, hi) : fb;
  };
  const bool = (v: unknown, fb: boolean) => (typeof v === 'boolean' ? v : fb);
  const frontKind = ['auto', 'rain', 'sun', 'fog'].includes(String(r.frontKind)) ? (r.frontKind as LabFrontKind) : d.frontKind;
  return {
    separation: num(r.separation, d.separation, 0, 5),
    alignment: num(r.alignment, d.alignment, 0, 5),
    cohesion: num(r.cohesion, d.cohesion, 0, 5),
    sheepCount: Math.round(num(r.sheepCount, d.sheepCount, 3, 30)),
    showVectors: bool(r.showVectors, d.showVectors),
    showFlocks: bool(r.showFlocks, d.showFlocks),
    frontKind,
    windSpeed: num(r.windSpeed, d.windSpeed, 0.2, 2),
    frontRate: num(r.frontRate, d.frontRate, 0.25, 3),
    forecast: bool(r.forecast, d.forecast),
    placeObstacles: bool(r.placeObstacles, d.placeObstacles),
    grassRegrowth: num(r.grassRegrowth, d.grassRegrowth, 0, 1),
    fireflyDensity: Math.round(num(r.fireflyDensity, d.fireflyDensity, 0, 24)),
    wolfSpawn: bool(r.wolfSpawn, d.wolfSpawn),
    penMode: bool(r.penMode, d.penMode),
    seed: Math.round(num(r.seed, d.seed, 1, 999)),
    landFeedback: bool(r.landFeedback, d.landFeedback),
    mix: {
      skittish: num(mixRaw.skittish, d.mix.skittish, 0, 1),
      curious: num(mixRaw.curious, d.mix.curious, 0, 1),
      leader: num(mixRaw.leader, d.mix.leader, 0, 1),
      loyal: num(mixRaw.loyal, d.mix.loyal, 0, 1),
    },
    barkRadius: num(r.barkRadius, d.barkRadius, 1, 6),
    barkNoise: num(r.barkNoise, d.barkNoise, 0, 1),
    dayLength: num(r.dayLength, d.dayLength, 0.5, 10),
    timeOfDayStart: Math.round(num(r.timeOfDayStart, d.timeOfDayStart, 0, 23)),
  };
}

// ─── Scenario codec (share experiments like seeds) ─────────────────────────

export const LAB_CODEC_VERSION = 1;

/** Base64url that survives URLs and clipboard mangling. */
function b64urlEncode(s: string): string {
  const b64 = typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'utf-8').toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(s: string): string {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const full = b64 + pad;
  if (typeof atob === 'function') return atob(full);
  return Buffer.from(full, 'base64').toString('utf-8');
}

/** Compact positional encoding: spec order → array of primitives → v1|base64url. */
export function encodeLabParams(params: LabParams): string {
  const vals: Array<number | boolean | string> = [
    LAB_CODEC_VERSION,
    params.separation, params.alignment, params.cohesion, params.sheepCount,
    params.showVectors ? 1 : 0, params.showFlocks ? 1 : 0,
    params.frontKind,
    params.windSpeed, params.frontRate, params.forecast ? 1 : 0,
    params.placeObstacles ? 1 : 0, params.grassRegrowth, params.fireflyDensity,
    params.wolfSpawn ? 1 : 0, params.penMode ? 1 : 0, params.seed,
    params.mix.skittish, params.mix.curious, params.mix.leader, params.mix.loyal,
    params.barkRadius, params.barkNoise, params.dayLength, params.timeOfDayStart,
    params.landFeedback ? 1 : 0,
  ];
  return b64urlEncode(JSON.stringify(vals));
}

export function decodeLabParams(encoded: string): LabParams | null {
  try {
    const parsed: unknown = JSON.parse(b64urlDecode(encoded));
    if (!Array.isArray(parsed) || parsed.length < 5) return null;
    const v = parsed[0];
    if (v !== LAB_CODEC_VERSION) return null;
    const n = (i: number) => parsed[i];
    return normalizeLabParams({
      separation: n(1), alignment: n(2), cohesion: n(3), sheepCount: n(4),
      showVectors: n(5) === 1, showFlocks: n(6) === 1,
      frontKind: n(7), windSpeed: n(8), frontRate: n(9), forecast: n(10) === 1,
      placeObstacles: n(11) === 1, grassRegrowth: n(12), fireflyDensity: n(13),
      wolfSpawn: n(14) === 1, penMode: n(15) === 1, seed: n(16),
      mix: { skittish: n(17), curious: n(18), leader: n(19), loyal: n(20) },
      barkRadius: n(21), barkNoise: n(22), dayLength: n(23), timeOfDayStart: n(24),
      landFeedback: n(25) === 1,
    });
  } catch {
    return null;
  }
}

export function labParamsToHash(params: LabParams): string {
  return `#lab=${encodeLabParams(params)}`;
}

export function labParamsFromHash(hash: string): LabParams | null {
  const m = /(?:^|[#&])lab=([A-Za-z0-9\-_]+)/.exec(hash);
  if (!m) return null;
  return decodeLabParams(m[1]!);
}

// ─── Named scenarios (localStorage, guarded for SSR) ───────────────────────

export interface LabScenario {
  name: string;
  params: LabParams;
  savedAt: number; // epoch ms
}

const SCENARIO_KEY = 'mist_lab_scenarios';

export function loadScenarios(): LabScenario[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SCENARIO_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((s) => {
        if (typeof s !== 'object' || s === null) return null;
        const o = s as Record<string, unknown>;
        if (typeof o.name !== 'string') return null;
        return { name: o.name, params: normalizeLabParams(o.params), savedAt: Number(o.savedAt) || 0 };
      })
      .filter((s): s is LabScenario => s !== null);
  } catch {
    return [];
  }
}

export function persistScenarios(list: LabScenario[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SCENARIO_KEY, JSON.stringify(list.slice(-40))); // keep the 40 newest
  } catch {
    // storage full / private mode — scenarios are a nicety, never crash the lab
  }
}

export function upsertScenario(name: string, params: LabParams): LabScenario[] {
  const list = loadScenarios().filter((s) => s.name !== name);
  const next = [...list, { name, params, savedAt: Date.now() }];
  persistScenarios(next);
  return next;
}

export function deleteScenario(name: string): LabScenario[] {
  const next = loadScenarios().filter((s) => s.name !== name);
  persistScenarios(next);
  return next;
}

// ─── Instrument samples ────────────────────────────────────────────────────

/** One row of the instrument log — what the charts drink. */
export interface LabSample {
  t: number;          // seconds since run start
  cohesion: number;   // 0..1 — fraction of sheep near the centroid
  herdRadius: number; // cells — 90th-percentile distance from centroid
  noise: number;      // 0..1 — rain at the flock + barkNoise floor
  light: number;      // 0..1 — global light level
  fog: number;        // 0..1 — fog intensity over the flock
  flockCount: number; // detected clusters (≥2 sheep within 2.5 cells)
  penned: number;     // 0..1 — fraction penned
  avgLoyalty: number; // 0..1 — mean loyalty temperament
  landHealth: number; // 0..1 — soil condition (1 = thriving meadow)
  grass: number;      // 0..1 — mean grass height over grazable cells
  day: number;
  hour: number;
}

export type LabMetricKey = 'cohesion' | 'herdRadius' | 'noise' | 'light' | 'fog' | 'flockCount' | 'penned' | 'avgLoyalty' | 'landHealth' | 'grass';

export const LAB_METRIC_LABELS: Record<LabMetricKey, string> = {
  cohesion: 'flock cohesion',
  herdRadius: 'herd radius',
  noise: 'noise level',
  light: 'light level',
  fog: 'fog intensity',
  flockCount: 'flock count',
  penned: 'penned fraction',
  avgLoyalty: 'average loyalty',
  landHealth: 'land health',
  grass: 'grass height',
};

/** Ring-buffer cap for the sample log (~10 min at 1 Hz). */
export const LAB_SAMPLE_CAP = 600;

export function pushSample(samples: LabSample[], s: LabSample): LabSample[] {
  const next = samples.length >= LAB_SAMPLE_CAP ? samples.slice(samples.length - LAB_SAMPLE_CAP + 1) : samples.slice();
  next.push(s);
  return next;
}

// ─── "What changed" annotations ────────────────────────────────────────────

export interface LabAnnotation {
  t: number;    // seconds
  label: string; // e.g. "cohesion 1.0 → 2.5"
}

// ─── Experiment mode ───────────────────────────────────────────────────────

export type LabVerdict = 'CONFIRMED' | 'REFUTED' | 'INCONCLUSIVE' | 'CONFOUNDED';

export interface ExperimentRecord {
  hypothesis: string;     // "if I ___ then ___"
  expectMetric: LabMetricKey;
  expectDir: 'up' | 'down';
  paramKeysChanged: string[];
  before: LabSample[];    // baseline window
  after: LabSample[];     // measured window
  createdAt: number;
}

export interface ExperimentMetricDelta {
  key: LabMetricKey;
  label: string;
  before: number;
  after: number;
  delta: number;  // absolute
  pct: number;    // percent change (0 when before ≈ 0 → uses absolute scale)
}

export interface ExperimentResult {
  verdict: LabVerdict;
  metrics: ExperimentMetricDelta[];
  headline: ExperimentMetricDelta; // the expectMetric row
  note: string;
}

/** Mean of a numeric field over a sample window (trimmed to non-empty). */
function windowMean(samples: LabSample[], key: LabMetricKey): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const s of samples) sum += s[key];
  return sum / samples.length;
}

/** Relative-change thresholds for verdicts (normalized 0..1 scales). */
const CONFIRM_MARGIN = 0.12; // ≥12% swing (of range) in expected direction
const REFUTE_MARGIN = 0.12;  // ≥12% swing opposite
const METRIC_RANGE: Record<LabMetricKey, number> = {
  cohesion: 1, herdRadius: 10, noise: 1, light: 1, fog: 1,
  flockCount: 5, penned: 1, avgLoyalty: 1, landHealth: 1, grass: 1,
};

export function stampExperiment(rec: ExperimentRecord): ExperimentResult {
  const keys: LabMetricKey[] = ['cohesion', 'herdRadius', 'noise', 'light', 'fog', 'flockCount', 'penned', 'avgLoyalty', 'landHealth', 'grass'];
  const metrics: ExperimentMetricDelta[] = keys.map((key) => {
    const before = windowMean(rec.before, key);
    const after = windowMean(rec.after, key);
    const delta = after - before;
    const pct = Math.abs(before) < 1e-9 ? 0 : (delta / Math.abs(before)) * 100;
    return { key, label: LAB_METRIC_LABELS[key], before, after, delta, pct };
  });
  const headline = metrics.find((m) => m.key === rec.expectMetric) ?? metrics[0]!;

  // Confound guard: more than one knob turned → the honest answer is CONFOUNDED.
  if (rec.paramKeysChanged.length > 1) {
    const countWord: Record<number, string> = { 2: 'two', 3: 'three', 4: 'four' };
    const n = countWord[rec.paramKeysChanged.length] ?? String(rec.paramKeysChanged.length);
    return {
      verdict: 'CONFOUNDED',
      metrics,
      headline,
      note: `You changed ${n} things at once (${rec.paramKeysChanged.join(', ')}) — which one did it? Run it again changing only one.`,
    };
  }

  const swing = headline.delta / METRIC_RANGE[headline.key]; // normalized -1..1
  let verdict: LabVerdict;
  if (rec.expectDir === 'up') {
    verdict = swing >= CONFIRM_MARGIN ? 'CONFIRMED' : swing <= -REFUTE_MARGIN ? 'REFUTED' : 'INCONCLUSIVE';
  } else {
    verdict = swing <= -CONFIRM_MARGIN ? 'CONFIRMED' : swing >= REFUTE_MARGIN ? 'REFUTED' : 'INCONCLUSIVE';
  }
  const dir = headline.delta > 0.0001 ? 'rose' : headline.delta < -0.0001 ? 'fell' : 'held steady';
  const note =
    verdict === 'CONFIRMED'
      ? `You said ${headline.label} would go ${rec.expectDir} — and it did (${dir} by ${Math.abs(headline.pct).toFixed(0)}%). The meadow agrees with you.`
      : verdict === 'REFUTED'
        ? `You said ${headline.label} would go ${rec.expectDir}, but it ${dir} instead. Wonderful — a wrong guess the meadow corrected is knowledge earned, not lost.`
        : `${headline.label} barely moved (${dir} ${Math.abs(headline.pct).toFixed(0)}%). Too small to call. Try a bolder change, or watch longer.`;
  return { verdict, metrics, headline, note };
}

// ─── Challenges ────────────────────────────────────────────────────────────

export interface LabChallenge {
  id: string;
  title: string;
  brief: string;
  tab: LabTab;
  medal: 'gold' | 'silver';
}

export const LAB_CHALLENGES: LabChallenge[] = [
  {
    id: 'twin-flocks',
    title: 'Twin Flocks',
    brief: 'Make the flock split into two stable groups for 10 seconds straight.',
    tab: 'flock',
    medal: 'silver',
  },
  {
    id: 'fog-pen',
    title: 'Fog Pen',
    brief: 'Pen 80% of the sheep in under 20 seconds while fog sits over the flock.',
    tab: 'weather',
    medal: 'gold',
  },
  {
    id: 'loyal-line',
    title: 'Loyal Line',
    brief: 'Breed a flock whose average loyalty reaches 0.70 within 3 dawns.',
    tab: 'behavior',
    medal: 'gold',
  },
  {
    id: 'rain-run',
    title: 'Rain Whisperer',
    brief: 'Pen 60% of the flock while rain noise stays above 0.5 — whisper through the racket.',
    tab: 'weather',
    medal: 'silver',
  },
  {
    id: 'night-watch',
    title: 'Night Watch',
    brief: 'Wolves on, fire lit: get through one whole night without a single wolf-panic.',
    tab: 'world',
    medal: 'gold',
  },
  {
    id: 'tight-band',
    title: 'Tight Band',
    brief: 'Hold the herd radius at 2.2 cells or less for 15 seconds with 10+ loose sheep.',
    tab: 'flock',
    medal: 'silver',
  },
  {
    id: 'golden-hour',
    title: 'Golden Hour',
    brief: 'Pen every last sheep during dawn light (hour 5–7) — the shepherd\u2019s favorite trick.',
    tab: 'world',
    medal: 'silver',
  },
  {
    id: 'one-mind',
    title: 'One Mind',
    brief: '15+ sheep, cohesion above 0.8, exactly one flock — for 30 seconds.',
    tab: 'behavior',
    medal: 'gold',
  },
];

export interface ChallengeFlags {
  /** wolf-panic events seen this run, with the hour they happened. */
  wolfPanics: number[];
  /** free sheep count at each sample (parallel to samples). */
  freeSheep: number[];
}

export interface ChallengeState {
  achieved: boolean;
  progress: number; // 0..1 — best-so-far toward the goal
}

function longestRunWhere(samples: LabSample[], free: number[], predicate: (s: LabSample, i: number) => boolean): { bestStreak: number; total: number } {
  let bestStreak = 0;
  let streak = 0;
  let total = 0;
  for (let i = 0; i < samples.length; i++) {
    if (predicate(samples[i]!, i)) {
      streak++;
      total++;
      if (streak > bestStreak) bestStreak = streak;
    } else {
      streak = 0;
    }
  }
  void free;
  return { bestStreak, total };
}

/**
 * Pure medal detection over the instrument log. Each challenge states its own
 * window + predicate; progress = best observed fraction of the requirement.
 */
export function evaluateChallenge(
  challenge: LabChallenge,
  samples: LabSample[],
  flags: ChallengeFlags,
): ChallengeState {
  if (samples.length === 0) return { achieved: false, progress: 0 };

  switch (challenge.id) {
    case 'twin-flocks': {
      // ≥2 flocks held 10 consecutive samples (1 Hz → 10 s).
      const { bestStreak } = longestRunWhere(samples, flags.freeSheep, (s) => s.flockCount >= 2);
      return { achieved: bestStreak >= 10, progress: Math.min(1, bestStreak / 10) };
    }
    case 'fog-pen': {
      // 80% penned within the first 20 s while fog ≥ 0.4 over the flock.
      const window = samples.filter((s) => s.t <= 20);
      const peak = window.reduce((m, s) => (s.fog >= 0.4 && s.penned > m ? s.penned : m), 0);
      return { achieved: peak >= 0.8, progress: Math.min(1, peak / 0.8) };
    }
    case 'loyal-line': {
      // avg loyalty ≥ 0.70 before the end of day 4 (3 dawns after day 1).
      const eligible = samples.filter((s) => s.day <= 4);
      const peak = eligible.reduce((m, s) => Math.max(m, s.avgLoyalty), 0);
      return { achieved: peak >= 0.7, progress: Math.min(1, peak / 0.7) };
    }
    case 'rain-run': {
      // 60% penned while noise ≥ 0.5.
      const peak = samples.reduce((m, s) => (s.noise >= 0.5 && s.penned > m ? s.penned : m), 0);
      return { achieved: peak >= 0.6, progress: Math.min(1, peak / 0.6) };
    }
    case 'night-watch': {
      // One full night (samples while light < 0.25) with zero wolf-panics,
      // wolves enabled, at least 15 night samples (~one night at 1 Hz).
      const night = samples.filter((s) => s.light < 0.25);
      const nightPanics = flags.wolfPanics.length;
      const coverage = Math.min(1, night.length / 15);
      return { achieved: night.length >= 15 && nightPanics === 0, progress: coverage * (nightPanics === 0 ? 1 : 0.4) };
    }
    case 'tight-band': {
      // radius ≤ 2.2 for 15 consecutive samples with 10+ free sheep.
      const { bestStreak } = longestRunWhere(samples, flags.freeSheep, (s, i) =>
        s.herdRadius <= 2.2 && (flags.freeSheep[i] ?? 0) >= 10);
      return { achieved: bestStreak >= 15, progress: Math.min(1, bestStreak / 15) };
    }
    case 'golden-hour': {
      // 100% penned while the clock reads dawn (hour 5 or 6).
      const peak = samples.reduce((m, s) => ((s.hour === 5 || s.hour === 6) && s.penned > m ? s.penned : m), 0);
      return { achieved: peak >= 0.999, progress: Math.min(1, peak) };
    }
    case 'one-mind': {
      // 30 consecutive samples: ≥15 free sheep (tracked via freeSheep),
      // cohesion ≥ 0.8, exactly one flock.
      const { bestStreak } = longestRunWhere(samples, flags.freeSheep, (s, i) =>
        s.cohesion >= 0.8 && s.flockCount === 1 && (flags.freeSheep[i] ?? 0) >= 15);
      return { achieved: bestStreak >= 30, progress: Math.min(1, bestStreak / 30) };
    }
    default:
      return { achieved: false, progress: 0 };
  }
}

// ─── Challenge medals (localStorage bests) ─────────────────────────────────

const MEDAL_KEY = 'mist_lab_medals';

export type LabMedals = Record<string, boolean>;

export function loadMedals(): LabMedals {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(MEDAL_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return {};
    const out: LabMedals = {};
    for (const c of LAB_CHALLENGES) {
      if ((parsed as Record<string, unknown>)[c.id] === true) out[c.id] = true;
    }
    return out;
  } catch {
    return {};
  }
}

export function persistMedals(medals: LabMedals): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(MEDAL_KEY, JSON.stringify(medals));
  } catch {
    // never crash the lab over a medal
  }
}

// ─── Ask Elder Bark — the QA-cache FAQ matcher ─────────────────────────────

export interface LabFaqEntry {
  id: string;
  patterns: string[];
  answer: string;
}

/** Light stemming so 'flocking' matches 'flock', 'wolves' matches 'wolf'. */
function stemToken(tok: string): string {
  if (/ves$/.test(tok) && tok.length >= 5) return tok.replace(/ves$/, 'f'); // wolves → wolf
  return tok
    .replace(/'(s|re|ve|ll|d)$/, '')
    .replace(/(ing|ed|es|s)$/, (m, _g, off: number, whole: string) => (whole.length - m.length >= 3 ? '' : m));
}

/**
 * Cached-answer matcher (pincher-cache doctrine): score = pattern hits by
 * token overlap; multi-word patterns must appear as substrings. Returns the
 * best entry above threshold, or null so the caller can fall back to voice.
 */
export function matchFaq(query: string, faq: LabFaqEntry[], minScore = 2): LabFaqEntry | null {
  const q = ` ${query.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  if (q.trim() === '') return null;
  const qTokens = new Set(q.trim().split(' ').flatMap((tok) => [tok, stemToken(tok)]));
  let best: LabFaqEntry | null = null;
  let bestScore = 0;
  for (const entry of faq) {
    let score = 0;
    for (const p of entry.patterns) {
      const pl = p.toLowerCase();
      if (pl.includes(' ')) {
        if (q.includes(` ${pl} `) || q.includes(` ${pl}`) || q.includes(`${pl} `)) {
          score += 3;
        } else {
          // Partial credit: ≥2 pattern words present in the question.
          const hits = pl.split(' ').filter((w) => qTokens.has(w) || qTokens.has(stemToken(w)) || q.includes(w)).length;
          if (hits >= 2) score += 2;
        }
      } else {
        if (qTokens.has(pl) || qTokens.has(stemToken(pl)) || q.includes(pl)) score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }
  return bestScore >= minScore ? best : null;
}
