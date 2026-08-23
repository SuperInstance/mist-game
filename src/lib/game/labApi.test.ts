// Unit tests for the mist-lab Worker client (src/lib/game/labApi.ts).
// A mock worker (mocked global fetch) plays the Cloudflare side: cache
// MISS→HIT round-trips, the gallery, the daily exhibit, and offline
// fallbacks. Run: npm test (vitest)

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  MIST_LAB_URL,
  LabApiError,
  fetchAnalysis,
  fetchCoachNudge,
  fetchBreedAdvice,
  fetchGallery,
  fetchDailyExhibit,
  shareExperiment,
  fallbackAnalysis,
  fallbackCoachNudge,
  fallbackBreedAdvice,
  summarizeSamples,
  resultToDeltas,
  type AnalyzeRequest,
} from './labApi';
import type { ExperimentResult } from './lab';
import type { LabSample } from './lab';

// ─── Mock worker ─────────────────────────────────────────────────────────────

type RouteHandler = (url: URL, init?: RequestInit) => unknown;

function mockWorker(handler: RouteHandler): typeof fetch {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = await new Response(JSON.stringify(handler(url, init))).json();
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch;
}

function errorWorker(status: number, error: string): typeof fetch {
  return vi.fn(async () =>
    new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json' } })) as unknown as typeof fetch;
}

const analyzeReq: AnalyzeRequest = {
  hypothesis: 'if I turn cohesion up to 4 then flock cohesion will go up',
  verdict: 'CONFIRMED',
  paramKeysChanged: ['cohesion'],
  expectMetric: 'cohesion',
  expectDir: 'up',
  deltas: [
    { key: 'cohesion', label: 'flock cohesion', before: 0.42, after: 0.71, delta: 0.29, pct: 69 },
  ],
  params: { cohesion: 4, sheepCount: 10 },
  context: { sheepCount: 10, day: 1, hour: 9, runSeconds: 42 },
};

const sample = (over: Partial<LabSample>): LabSample => ({
  t: 0, cohesion: 0.5, herdRadius: 4, noise: 0, light: 1, fog: 0, flockCount: 1,
  penned: 0, avgLoyalty: 0.6, landHealth: 1, grass: 0.7, day: 1, hour: 8, ...over,
});

describe('labApi against a mock worker', () => {
  const originalFetch = globalThis.fetch;
  beforeEach(() => { vi.restoreAllMocks(); });
  afterEach(() => { globalThis.fetch = originalFetch; });

  it('POSTs /analyze to the worker and unwraps the answer envelope', async () => {
    const fetchMock = mockWorker((url) => {
      expect(url.origin + url.pathname).toBe(`${MIST_LAB_URL}/analyze`);
      return {
        answer: { read: 'Cohesion rose 69% — your knob did it.', causalKnobs: ['cohesion'], tryNext: 'Try separation next.' },
        cache: { hit: false, hash: 'abc', model: 'deepseek' },
      };
    });
    globalThis.fetch = fetchMock;
    const answer = await fetchAnalysis(analyzeReq);
    expect(answer.read).toContain('69%');
    expect(answer.causalKnobs).toEqual(['cohesion']);
    // The request body was real JSON with the hypothesis.
    const call = (fetchMock as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]!;
    const init = call[1] as RequestInit | undefined;
    const body = JSON.parse(String(init?.body)) as AnalyzeRequest;
    expect(body.hypothesis).toBe(analyzeReq.hypothesis);
    expect(body.verdict).toBe('CONFIRMED');
  });

  it('fetches the gallery wall and passes wall/limit through', async () => {
    const cards = [{ slug: 'x1', hypothesis: 'h', verdict: 'REFUTED', metricLabel: 'cohesion', expectDir: 'up', headlineBefore: 1, headlineAfter: 2, headlinePct: 100, createdAt: 1 }];
    const fetchMock = mockWorker((url) => {
      expect(url.pathname).toBe('/gallery');
      expect(url.searchParams.get('wall')).toBe('negatives');
      expect(url.searchParams.get('limit')).toBe('5');
      return { wall: 'negatives', total: 1, cards };
    });
    globalThis.fetch = fetchMock;
    const got = await fetchGallery({ wall: 'negatives', limit: 5 });
    expect(got).toEqual(cards);
  });

  it('unwraps the daily exhibit', async () => {
    globalThis.fetch = mockWorker(() => ({ daily: { card: null, curatorNote: 'fresh paint', dateKey: '2026-08-22' } }));
    const daily = await fetchDailyExhibit();
    expect(daily.curatorNote).toBe('fresh paint');
    expect(daily.card).toBeNull();
  });

  it('shares an experiment and returns the slug', async () => {
    const fetchMock = mockWorker((url, init) => {
      expect(url.pathname).toBe('/gallery/share');
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      expect(body.hypothesis).toBe('if I add sheep then land health will hold');
      return { ok: true, slug: 'hang1', card: {} };
    });
    globalThis.fetch = fetchMock;
    const res = await shareExperiment({
      hypothesis: 'if I add sheep then land health will hold', verdict: 'REFUTED',
      metricLabel: 'land health', expectDir: 'down', headlineBefore: 0.98, headlineAfter: 0.61,
      headlinePct: -38, deltas: [], researcherRead: null, shepherd: 'Eileen',
    });
    expect(res.slug).toBe('hang1');
  });

  it('coach + breed round-trip through the envelope too', async () => {
    globalThis.fetch = mockWorker((url) => {
      if (url.pathname === '/coach') {
        return { answer: { nudge: 'You changed two things — which one did it?' }, cache: { hit: true, hash: 'h', model: 'm' } };
      }
      return {
        answer: {
          goal: { axis: 'loyal', wantHigh: true, matched: true, plain: 'more loyal' },
          pairings: [{ a: 's1', b: 's4', expected: { skittish: 0.3, curious: 0.4, leader: 0.2, loyal: 0.8 }, score: 0.9, note: '' }],
          projection: { axis: 'loyal', now: 0.55, byGeneration: [{ afterDawn: 1, mean: 0.58, from: 's1 × s4' }] },
          explanation: 'Loyalty blends like paint.',
        },
        cache: { hit: false, hash: 'x', model: 'm' },
      };
    });
    expect((await fetchCoachNudge('loyal goes up', [])).nudge).toContain('two things');
    const advice = await fetchBreedAdvice('a loyal flock', [
      { id: 's1', temperament: { skittish: 0.2, curious: 0.3, leader: 0.1, loyal: 0.9 }, generation: 0 },
      { id: 's4', temperament: { skittish: 0.4, curious: 0.5, leader: 0.3, loyal: 0.7 }, generation: 0 },
    ], 0);
    expect(advice.pairings[0]!.expected.loyal).toBeCloseTo(0.8, 5);
  });

  it('surfaces worker errors as LabApiError (not offline) and network failure as offline', async () => {
    globalThis.fetch = errorWorker(400, 'verdict must be one of CONFIRMED|REFUTED|INCONCLUSIVE|CONFOUNDED');
    await expect(fetchAnalysis(analyzeReq)).rejects.toMatchObject({
      offline: false,
      message: expect.stringContaining('verdict must be one of'),
    });
    globalThis.fetch = vi.fn(() => Promise.reject(new Error('ECONNREFUSED'))) as unknown as typeof fetch;
    await expect(fetchGallery()).rejects.toMatchObject({ offline: true });
  });

  it('aborts slow calls (timeout) instead of hanging the meadow', async () => {
    vi.useFakeTimers();
    globalThis.fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('This operation was aborted')));
      })) as unknown as typeof fetch;
    const p = fetchGallery();
    vi.advanceTimersByTime(9000);
    await expect(p).rejects.toBeInstanceOf(LabApiError);
    vi.useRealTimers();
  });
});

describe('offline fallbacks', () => {
  it('fallbackAnalysis speaks for each verdict and names the single knob', () => {
    const confirmed = fallbackAnalysis(analyzeReq);
    expect(confirmed.read).toContain('69%');
    expect(confirmed.causalKnobs).toEqual(['cohesion']);
    const confounded = fallbackAnalysis({ ...analyzeReq, verdict: 'CONFOUNDED', paramKeysChanged: ['cohesion', 'windSpeed'] });
    expect(confounded.read).toContain('two questions');
    const refuted = fallbackAnalysis({ ...analyzeReq, verdict: 'REFUTED' });
    expect(refuted.read.toLowerCase()).toContain('refut');
    expect(refuted.tryNext).toContain('once more');
  });

  it('fallbackCoachNudge notices confounded history first', () => {
    const nudge = fallbackCoachNudge('loyal up', [
      { hypothesis: 'x', verdict: 'CONFIRMED', changed: ['a', 'b'], headlineLabel: 'cohesion', headlineBefore: 1, headlineAfter: 2 },
    ]);
    expect(nudge.nudge).toContain('two things');
    const refuted = fallbackCoachNudge('loyal up', [
      { hypothesis: 'x', verdict: 'REFUTED', changed: ['a'], headlineLabel: 'cohesion', headlineBefore: 1, headlineAfter: 2 },
    ]);
    expect(refuted.nudge).toContain('wrong');
    // deterministic
    expect(fallbackCoachNudge('loyal up', [])).toEqual(fallbackCoachNudge('loyal up', []));
  });

  it('fallbackBreedAdvice degrades to shepherd wisdom', () => {
    const advice = fallbackBreedAdvice('a loyal flock');
    expect(advice.pairings).toEqual([]);
    expect(advice.explanation).toContain('paint');
  });
});

describe('payload helpers', () => {
  it('summarizeSamples averages windows and rounds', () => {
    const sums = summarizeSamples([
      sample({ cohesion: 0.4, grass: 0.8 }),
      sample({ cohesion: 0.5, grass: 0.7 }),
      sample({ cohesion: 0.6, grass: 0.6, landHealth: 0.9 }),
    ]);
    expect(sums.cohesion).toBeCloseTo(0.5, 3);
    expect(sums.grass).toBeCloseTo(0.7, 3);
    expect(sums.landHealth).toBeCloseTo((1 + 1 + 0.9) / 3, 3);
    expect(summarizeSamples([])).toEqual({});
  });

  it('resultToDeltas maps an ExperimentResult to wire deltas', () => {
    const result: ExperimentResult = {
      verdict: 'REFUTED',
      headline: { key: 'cohesion', label: 'flock cohesion', before: 0.6, after: 0.4, delta: -0.2, pct: -33 },
      metrics: [
        { key: 'cohesion', label: 'flock cohesion', before: 0.6, after: 0.4, delta: -0.2, pct: -33 },
        { key: 'grass', label: 'grass height', before: 0.7, after: 0.3, delta: -0.4, pct: -57 },
      ],
      note: '',
    };
    const deltas = resultToDeltas(result);
    expect(deltas).toHaveLength(2);
    expect(deltas[0]).toMatchObject({ key: 'cohesion', pct: -33 });
    expect(deltas[1]).toMatchObject({ key: 'grass', delta: -0.4 });
  });
});
