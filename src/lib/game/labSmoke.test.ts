// Smoke tests — the Lab runtime end-to-end + the canvas draw layer
// exercised against REAL viewmodels with a no-op 2D context (a Proxy that
// records nothing, throws on nothing). If a draw function has a bad math
// path, a typo, or an undefined access, these tests catch it without a
// browser. Run: npm test (vitest).

import { describe, it, expect } from 'vitest';
import { createLabRun, stepLabRun, applyLabParam, getLabViewmodel, summonFront } from './labEngine';
import { LAB_PARAM_DEFAULTS } from './lab';
import { drawMeadow, drawSparkline, renderResultCard } from '../../components/mist/lab/draw';

// ─── No-op canvas context ───────────────────────────────────────────────────

type NoopCtx = CanvasRenderingContext2D;

function noopCtx(): NoopCtx {
  const gradient = { addColorStop: () => {} };
  const handler: ProxyHandler<Record<string, unknown>> = {
    get(target, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
      if (prop === 'measureText') return () => ({ width: 42 });
      if (prop === 'getTransform') return () => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 });
      if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (typeof prop === 'symbol') return undefined;
      if (!(prop in target)) target[prop] = (...args: unknown[]) => undefined;
      return target[prop];
    },
    set() {
      return true;
    },
  };
  return new Proxy({}, handler) as unknown as NoopCtx;
}

function noopCanvas(): HTMLCanvasElement {
  return { width: 0, height: 0, getContext: () => noopCtx(), toBlob: (cb: (b: Blob | null) => void) => cb(new Blob()) } as unknown as HTMLCanvasElement;
}

// ─── Long-run engine smoke ──────────────────────────────────────────────────

describe('lab long-run smoke', () => {
  it('3 sim-hours of play: samples flow, metrics stay sane, viewmodel draws', () => {
    const run = createLabRun({ ...LAB_PARAM_DEFAULTS, dayLength: 2 }); // fast days
    const pointer = { x: 8, y: 6 };
    for (let f = 0; f < 3600; f++) { // 60s at 60fps
      if (f % 240 === 0) {
        pointer.x = 2 + Math.random() * 12;
        pointer.y = 2 + Math.random() * 8;
      }
      stepLabRun(run, 1 / 60, { pointer, bark: f % 480 === 0 });
    }
    expect(run.samples.length).toBeGreaterThanOrEqual(55);
    for (const s of run.samples) {
      expect(s.cohesion).toBeGreaterThanOrEqual(0);
      expect(s.cohesion).toBeLessThanOrEqual(1);
      expect(s.noise).toBeGreaterThanOrEqual(0);
      expect(s.noise).toBeLessThanOrEqual(1);
      expect(s.herdRadius).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(s.herdRadius)).toBe(true);
    }
    // Dog actually moved toward the pointers.
    expect(run.dog.x).not.toBe(2);
    // The draw layer must survive a real, weathered viewmodel.
    const vm = getLabViewmodel(run);
    expect(() => drawMeadow(noopCtx(), 800, 600, vm, 12.34)).not.toThrow();
  });

  it('night falls, light drops, wolves may prowl (and the viewmodel still draws)', () => {
    // Start 20:00, run 5 sim hours (dayLength 1s/hour → 300 frames) → 01:00.
    const run = createLabRun({ ...LAB_PARAM_DEFAULTS, dayLength: 1, timeOfDayStart: 20 });
    for (let f = 0; f < 310; f++) stepLabRun(run, 1 / 60, { pointer: null, bark: false });
    expect(run.snapshot.dayNight.lightLevel).toBeLessThan(0.3);
    const vm = getLabViewmodel(run);
    expect(vm.night.darken).toBeGreaterThan(0);
    expect(() => drawMeadow(noopCtx(), 320, 240, vm, 99)).not.toThrow();
  });

  it('knob turns mid-run annotate and keep the engine alive', () => {
    const run = createLabRun(LAB_PARAM_DEFAULTS);
    stepLabRun(run, 1 / 60, { pointer: null, bark: false });
    applyLabParam(run, 'cohesion', 4);
    applyLabParam(run, 'mix.loyal', 0.9);
    applyLabParam(run, 'windSpeed', 1.5);
    summonFront(run, 'rain');
    for (let f = 0; f < 600; f++) stepLabRun(run, 1 / 60, { pointer: null, bark: false });
    expect(run.annotations.length).toBeGreaterThanOrEqual(3);
    expect(run.sim.weather.fronts.length).toBeGreaterThanOrEqual(1);
    expect(() => drawMeadow(noopCtx(), 640, 480, getLabViewmodel(run), 5)).not.toThrow();
  });

  it('sparkline + result card render without throwing', () => {
    expect(() =>
      drawSparkline(noopCtx(), 200, 54, [0.1, 0.4, 0.2, 0.9, 0.5], {
        color: '#5B8C5A', min: 0, max: 1, annotations: [1, 3],
      }),
    ).not.toThrow();
    expect(() =>
      renderResultCard(noopCanvas(), {
        verdict: 'CONFOUNDED',
        hypothesis: 'if I bark louder then cohesion rises',
        expectMetric: 'flock cohesion',
        expectDir: 'up',
        metrics: [{ label: 'flock cohesion', delta: 12, unit: '%' }],
        note: 'You changed two things at once.',
        date: '8/22/2026',
      }),
    ).not.toThrow();
  });
});
