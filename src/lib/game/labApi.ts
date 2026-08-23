// ═══════════════════════════════════════════════════════════════════════════
// MIST LAB — the mist-lab Worker client (the Mellon wing's nervous system)
// ═══════════════════════════════════════════════════════════════════════════
//
// Talks to the AI-backed Cloudflare Worker (analyze / coach / breed / the
// Exhibit Gallery). Every AI answer is pincher-cached server-side, so repeat
// questions are instant and free. When the meadow has no signal, every call
// degrades gracefully to local canned lines — the Lab never breaks.
//
// Fetches are abortable (8s) and this module is pure logic + fetch — no
// React — so the vitest suite pins it down against a mock worker.
// ═══════════════════════════════════════════════════════════════════════════

import type { ExperimentResult, LabMetricKey, LabParams, LabSample, LabVerdict } from './lab';
import type { Temperament } from './sim';

/** The deployed worker. Override with NEXT_PUBLIC_MIST_LAB_URL at build time. */
export const MIST_LAB_URL =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_MIST_LAB_URL) ||
  'https://mist-lab.casey-digennaro.workers.dev';

const TIMEOUT_MS = 8000;

export class LabApiError extends Error {
  constructor(message: string, readonly offline: boolean) {
    super(message);
  }
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  return requestJson<T>(path, { method: 'POST', body: JSON.stringify(body) });
}

async function getJson<T>(path: string): Promise<T> {
  return requestJson<T>(path);
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), TIMEOUT_MS) : null;
  try {
    const res = await fetch(`${MIST_LAB_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
      signal: controller?.signal,
    });
    if (!res.ok) {
      let detail = `${res.status}`;
      try {
        const errBody = (await res.json()) as { error?: string };
        if (errBody?.error) detail = errBody.error;
      } catch { /* not JSON */ }
      throw new LabApiError(`worker ${path}: ${detail}`, false);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof LabApiError) throw err;
    throw new LabApiError(`no signal to the Lab backend (${(err as Error).message})`, true);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ─── Wire types ────────────────────────────────────────────────────────────

export interface MetricDeltaDto {
  key: LabMetricKey | string;
  label: string;
  before: number;
  after: number;
  delta: number;
  pct: number;
}

export interface AnalyzeRequest {
  hypothesis: string;
  verdict: LabVerdict;
  paramKeysChanged: string[];
  expectMetric: LabMetricKey;
  expectDir: 'up' | 'down';
  deltas: MetricDeltaDto[];
  params: Partial<LabParams>;
  context: { sheepCount?: number; day?: number; hour?: number; runSeconds?: number };
}

export interface AnalyzeAnswer {
  read: string;
  causalKnobs: string[];
  tryNext: string;
}

export interface CoachRunDto {
  hypothesis: string;
  verdict: LabVerdict;
  changed: string[];
  headlineLabel: string;
  headlineBefore: number;
  headlineAfter: number;
}

export interface BreedAdvice {
  goal: { axis: keyof Temperament; wantHigh: boolean; matched: boolean; plain: string };
  pairings: Array<{
    a: string;
    b: string;
    expected: Temperament;
    score: number;
    note: string;
  }>;
  projection: { axis: keyof Temperament; now: number; byGeneration: Array<{ afterDawn: number; mean: number; from: string }> };
  explanation: string;
}

export interface GalleryCard {
  slug: string;
  hypothesis: string;
  verdict: LabVerdict;
  metricLabel: string;
  expectDir: 'up' | 'down';
  headlineBefore: number;
  headlineAfter: number;
  headlinePct: number;
  deltas?: MetricDeltaDto[];
  researcherRead?: string | null;
  shepherd?: string | null;
  interestingness?: number;
  createdAt: number;
}

export interface DailyExhibit {
  card: GalleryCard | null;
  curatorNote: string;
  dateKey: string;
}

interface Envelope<T> { answer: T; cache: { hit: boolean; hash: string; model: string } }

// ─── Endpoints ─────────────────────────────────────────────────────────────

/** Window means over a sample log (what we ship instead of raw arrays). */
export function summarizeSamples(samples: LabSample[]): Record<string, number> {
  if (samples.length === 0) return {};
  const keys: Array<keyof LabSample> = [
    'cohesion', 'herdRadius', 'noise', 'light', 'fog', 'flockCount',
    'penned', 'avgLoyalty', 'landHealth', 'grass',
  ];
  const out: Record<string, number> = {};
  for (const k of keys) {
    let sum = 0;
    let n = 0;
    for (const s of samples) {
      const v = s[k];
      if (typeof v === 'number' && Number.isFinite(v)) { sum += v; n++; }
    }
    if (n > 0) out[k] = Math.round((sum / n) * 1000) / 1000;
  }
  return out;
}

export function resultToDeltas(result: ExperimentResult): MetricDeltaDto[] {
  return result.metrics.map((m) => ({
    key: m.key, label: m.label, before: m.before, after: m.after, delta: m.delta, pct: m.pct,
  }));
}

/** POST /analyze — a researcher's read of the run. Throws LabApiError offline. */
export async function fetchAnalysis(req: AnalyzeRequest): Promise<AnalyzeAnswer> {
  const env = await postJson<Envelope<AnalyzeAnswer>>('/analyze', req);
  return env.answer;
}

/** POST /coach — Socratic nudge for the hypothesis being written. */
export async function fetchCoachNudge(
  hypothesis: string,
  runs: CoachRunDto[],
): Promise<{ nudge: string }> {
  const env = await postJson<Envelope<{ nudge: string }>>('/coach', { hypothesis, runs });
  return env.answer;
}

export interface BreedCensusEntry {
  id: string;
  temperament: Temperament;
  generation: number;
}

/** POST /breed — deterministic pairing predictions + an AI explanation. */
export async function fetchBreedAdvice(
  goal: string,
  flock: BreedCensusEntry[],
  generations: number,
): Promise<BreedAdvice> {
  const env = await postJson<Envelope<BreedAdvice>>('/breed', { goal, flock, generations });
  return env.answer;
}

/** GET /gallery — the tapestry wall. */
export async function fetchGallery(
  opts: { wall?: 'all' | 'negatives'; limit?: number } = {},
): Promise<GalleryCard[]> {
  const params = new URLSearchParams();
  if (opts.wall) params.set('wall', opts.wall);
  if (opts.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const res = await getJson<{ cards: GalleryCard[] }>(`/gallery${qs ? `?${qs}` : ''}`);
  return res.cards;
}

/** GET /gallery/daily — today's front-door exhibit. */
export async function fetchDailyExhibit(): Promise<DailyExhibit> {
  const res = await getJson<{ daily: DailyExhibit }>('/gallery/daily');
  return res.daily;
}

/** POST /gallery/share — hang a card on the wall (kept forever). */
export async function shareExperiment(
  card: Omit<GalleryCard, 'slug' | 'createdAt' | 'interestingness'>,
): Promise<{ slug: string }> {
  const res = await postJson<{ ok: boolean; slug: string }>('/gallery/share', card);
  return { slug: res.slug };
}

// ─── Offline fallbacks — the Lab never breaks ───────────────────────────────
// Local canned lines in Elder Bark's register. Deterministic pick by a tiny
// string hash so the same guess always gets the same canned answer.

function tinyHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function fallbackAnalysis(req: AnalyzeRequest): AnalyzeAnswer {
  const h = req.hypothesis;
  const knob = req.paramKeysChanged.length === 1 ? req.paramKeysChanged[0]! : null;
  const headline = req.deltas.find((d) => d.key === req.expectMetric) ?? req.deltas[0];
  const pct = headline ? Math.abs(headline.pct).toFixed(0) : '?';
  const reads: Record<LabVerdict, string> = {
    CONFIRMED: `The instruments agree with you: ${req.expectMetric} moved ${pct}% the way you said it would${knob ? ` after you turned ${knob}` : ''}. That is a guess that earned its keep.`,
    REFUTED: `You said ${req.expectMetric} would go ${req.expectDir} — it went the other way (${pct}% swing). Wonderful. A refutation you can point at is worth ten untested guesses.`,
    INCONCLUSIVE: `${req.expectMetric} barely moved (${pct}%). The meadow shrugged — try a bolder change, or watch a longer window before you call it.`,
    CONFOUNDED: `You changed ${req.paramKeysChanged.length} things at once (${req.paramKeysChanged.join(' and ')}) — the meadow answered two questions with one shrug. Which knob did it?`,
  };
  const tryNexts: Record<LabVerdict, string> = {
    CONFIRMED: `Now push it further — or flip one other knob and predict that too.`,
    REFUTED: `Run it back the same way once more. If the meadow refutes you twice, you have found something true.`,
    INCONCLUSIVE: `Double the size of your change, or watch twice as long — make the meadow answer loudly.`,
    CONFOUNDED: `Undo one of the two changes and run it again. Now you are asking one question at a time.`,
  };
  return {
    read: reads[req.verdict],
    causalKnobs: knob ? [knob] : req.paramKeysChanged.slice(0, 2),
    tryNext: tryNexts[req.verdict] + (tinyHash(h) % 2 === 0 ? ' (offline note — local wisdom today)' : ''),
  };
}

export function fallbackCoachNudge(hypothesis: string, runs: CoachRunDto[]): { nudge: string } {
  const confounded = runs.filter((r) => r.changed.length > 1).length;
  const refuted = runs.filter((r) => r.verdict === 'REFUTED').length;
  if (confounded > 0) {
    return { nudge: `I noticed one of your runs changed two things at once. Which one do you think did it — and how could the meadow tell you?` };
  }
  if (refuted >= 1) {
    return { nudge: `You have been wrong before on this wall, and the meadow showed you where. What would it take for this new guess to be wrong too?` };
  }
  const pick = tinyHash(hypothesis) % 3;
  return {
    nudge: pick === 0
      ? `Before you run it: what number would PROVE you wrong? Name it, then watch for it.`
      : pick === 1
        ? `Which single knob are you blaming if this works? Say it now, before the run makes you modest.`
        : `How big a change are you making? A shy change gives a shy answer — be brave enough for the meadow to notice.`,
  };
}

export function fallbackBreedAdvice(goal: string): BreedAdvice {
  return {
    goal: { axis: 'loyal', wantHigh: true, matched: false, plain: `more loyal` },
    pairings: [],
    projection: { axis: 'loyal', now: 0, byGeneration: [] },
    explanation:
      `No signal to the breeding desk today, so here is the old shepherd's rule: watch which two sheep graze side by side at dusk, pen them gently apart from the restless ones, and give it three dawns. Temperament blends like paint — pair the calm with the calm, and the lambs come out calmer still. (offline note)`,
  };
}
