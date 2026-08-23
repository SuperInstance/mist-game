// Carrying-capacity + land-feedback tests for the Mellon Sandbox wing
// (src/lib/game/labEngine.ts). These run the REAL engine — boids, weather,
// grass, land health — and pin the teachable claims:
//   • overstocking a slow meadow degrades land health (feedback on)
//   • with feedback off the soil never tires (the A/B knob)
//   • the carrying-capacity estimate matches the regrowth/consumption balance
// Run: npm test (vitest)

import { describe, it, expect } from 'vitest';
import {
  LAB_PARAM_DEFAULTS, normalizeLabParams, encodeLabParams, decodeLabParams,
  type LabParams,
} from './lab';
import {
  createLabRun, stepLabRun, getLabViewmodel,
  estimateCarryingCapacity, meanGrass, GRAZE_RATE,
} from './labEngine';

/** Advance a run deterministically enough for land assertions (Math.random
 *  only perturbs individual sheep; the grass ledger is exact). */
function advance(run: ReturnType<typeof createLabRun>, seconds: number): void {
  const dt = 0.05;
  for (let t = 0; t < seconds; t += dt) {
    stepLabRun(run, dt, { pointer: null, bark: false });
  }
}

const overgraze: LabParams = normalizeLabParams({
  ...LAB_PARAM_DEFAULTS,
  sheepCount: 30,       // way over capacity
  grassRegrowth: 0.1,   // slow meadow
  wolfSpawn: false,     // keep the wolves out of the pasture math
  penMode: false,       // everyone grazes; no penned sheep
  dayLength: 10,        // slow dawns — lambs are not the story here
});

describe('estimateCarryingCapacity (the K formula)', () => {
  it('K = cells × regrowth × 0.03 × soil / graze-rate', () => {
    // 192 grazable cells, regrowth 0.5, full health:
    expect(estimateCarryingCapacity(192, 0.5, 1)).toBeCloseTo((192 * 0.5 * 0.03 * 1.0) / GRAZE_RATE, 5);
    // Tired soil chokes supply to the 0.15 floor + 85% of health:
    expect(estimateCarryingCapacity(192, 0.5, 0)).toBeCloseTo((192 * 0.5 * 0.03 * 0.15) / GRAZE_RATE, 5);
    expect(estimateCarryingCapacity(192, 0.5, 0.5)).toBeCloseTo((192 * 0.5 * 0.03 * 0.575) / GRAZE_RATE, 5);
    // defaults: 10 sheep sit above K ≈ 8.2 → the default meadow CAN overgraze
    expect(estimateCarryingCapacity(192, LAB_PARAM_DEFAULTS.grassRegrowth, 1)).toBeGreaterThan(6);
    expect(estimateCarryingCapacity(192, LAB_PARAM_DEFAULTS.grassRegrowth, 1)).toBeLessThan(10);
  });

  it('richer meadows carry more sheep, proportionally', () => {
    expect(estimateCarryingCapacity(192, 1.0, 1)).toBeCloseTo(2 * estimateCarryingCapacity(96, 1.0, 1), 5);
    expect(estimateCarryingCapacity(384, 1.0, 1)).toBeCloseTo(2 * estimateCarryingCapacity(192, 1.0, 1), 5);
  });
});

describe('overgrazing with land feedback ON', () => {
  it('30 sheep on a slow meadow drive grass down and tire the land', () => {
    const run = createLabRun(overgraze);
    const grassStart = meanGrass(run.grass);
    expect(run.landHealth).toBe(1);
    advance(run, 240); // 4 sim-minutes of hard grazing
    const grassEnd = meanGrass(run.grass);
    expect(grassEnd).toBeLessThan(grassStart - 0.25);       // the grass ledger drains
    expect(run.landHealth).toBeLessThan(0.95);              // the soil noticed
    // K shrinks as the land tires — the overgraze spiral, made countable.
    const k = estimateCarryingCapacity(run.grazableCells, run.params.grassRegrowth, run.landHealth);
    const kStart = estimateCarryingCapacity(run.grazableCells, run.params.grassRegrowth, 1);
    expect(k).toBeLessThan(kStart);
  });

  it('the land bands surface in the event feed once crossed', () => {
    const run = createLabRun(overgraze);
    advance(run, 600); // long enough for bare earth
    expect(run.landHealth).toBeLessThan(0.75);
    const landEvents = run.events.filter((e) => e.includes('land is tiring') || e.includes('Bare earth') || e.includes('meadow breathes'));
    expect(landEvents.length).toBeGreaterThan(0);
  });

  it('samples carry the new land channels', () => {
    const run = createLabRun(overgraze);
    advance(run, 3);
    const s = run.samples[run.samples.length - 1]!;
    expect(s.landHealth).toBeLessThanOrEqual(1);
    expect(s.grass).toBeGreaterThan(0);
    expect(s.grass).toBeLessThanOrEqual(1);
  });

  it('the viewmodel exposes land health, K, and flock size for the HUD', () => {
    const run = createLabRun(overgraze);
    advance(run, 5);
    const vm = getLabViewmodel(run);
    expect(vm.land.feedback).toBe(true);
    expect(vm.land.health).toBeGreaterThan(0);
    expect(vm.land.carryingCapacity).toBeGreaterThan(0);
    expect(vm.land.sheep).toBe(run.sheep.filter((s) => !s.penned).length);
    // 30 sheep vs K ≈ 1.6 on this meadow — the HUD should say "over capacity"
    expect(vm.land.sheep).toBeGreaterThan(vm.land.carryingCapacity);
  });
});

describe('land feedback OFF — the A/B control knob', () => {
  it('soil never tires and regrowth stays unscaled', () => {
    const control = normalizeLabParams({ ...overgraze, landFeedback: false });
    const run = createLabRun(control);
    advance(run, 300);
    expect(run.landHealth).toBe(1); // untouched — the control arm
    // no land events announced
    expect(run.events.some((e) => e.includes('land is tiring') || e.includes('Bare earth'))).toBe(false);
  });

  it('survives the scenario codec round-trip (shareable A/B setups)', () => {
    const a = normalizeLabParams({ ...overgraze });
    const b = normalizeLabParams({ ...overgraze, landFeedback: false });
    const decA = decodeLabParams(encodeLabParams(a))!;
    const decB = decodeLabParams(encodeLabParams(b))!;
    expect(decA.landFeedback).toBe(true);
    expect(decB.landFeedback).toBe(false);
    expect(decA.sheepCount).toBe(30);
  });
});

describe('meanGrass', () => {
  it('averages only over growing cells', () => {
    const grid = [
      [0, 0.5, 1.0],
      [0, 0.25, 0.75],
    ];
    expect(meanGrass(grid)).toBeCloseTo((0.5 + 1.0 + 0.25 + 0.75) / 4, 10);
    expect(meanGrass([])).toBe(0);
    expect(meanGrass([[0, 0]])).toBe(0);
  });
});
