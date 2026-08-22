// Unit tests for the MIST deep sim (src/lib/game/sim.ts).
// Run: npm test (vitest)

import { describe, it, expect } from 'vitest';
import {
  createSimForWorld,
  stepSim,
  getSimSnapshot,
  forecastWeather,
  weatherAt,
  rainAt,
  lightLevelAtHour,
  buildSimCtx,
  breedTemperament,
  rollTemperament,
  type SimState,
  type SimCtxInput,
  type Temperament,
} from './sim';
import { updateFlocking, initSheepEntities } from './engine';
import { getWorldById } from './worlds';
import { allTeachings } from './teachings';

// ─── Harness ────────────────────────────────────────────────────────────────

const farm = getWorldById('farm')!;

function fixedCtx(sim: SimState, _tick: number): SimCtxInput {
  return {
    playerPos: { x: 7, y: 14 },
    sheep: sim.sheepIds.map((id, i) => ({
      id,
      pos: farm.sheepPositions[i % farm.sheepPositions.length]!,
      collected: false,
    })),
  };
}

function runSim(sim: SimState, steps: number): SimState {
  let cur = sim;
  for (let i = 0; i < steps; i++) cur = stepSim(cur, fixedCtx(cur, i));
  return cur;
}

// ─── Determinism ────────────────────────────────────────────────────────────

describe('weather determinism', () => {
  it('same seed + same ctx sequence → byte-identical snapshots', () => {
    const a = getSimSnapshot(runSim(createSimForWorld(farm, 1234), 120));
    const b = getSimSnapshot(runSim(createSimForWorld(farm, 1234), 120));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('different seeds → different weather lives', () => {
    const a = runSim(createSimForWorld(farm, 1), 120);
    const b = runSim(createSimForWorld(farm, 2), 120);
    expect(JSON.stringify(a.weather.fronts)).not.toBe(JSON.stringify(b.weather.fronts));
  });

  it('stepSim never mutates the input sim', () => {
    const sim = createSimForWorld(farm, 99);
    const before = JSON.stringify({ ...sim, world: null });
    stepSim(sim, fixedCtx(sim, 0));
    const after = JSON.stringify({ ...sim, world: null });
    expect(after).toBe(before);
  });

  it('fronts spawn off-grid and drift with the wind', () => {
    let sim = createSimForWorld(farm, 7);
    // Fast-forward until at least one front exists.
    let tries = 0;
    while (sim.weather.fronts.length === 0 && tries++ < 200) sim = stepSim(sim, fixedCtx(sim, tries));
    expect(sim.weather.fronts.length).toBeGreaterThan(0);
    const f = sim.weather.fronts[0]!;
    // Either still off-grid (fresh) or already moving through it — and the
    // drift must match the wind vector's sign over a step.
    const w = sim.weather;
    const vx = Math.cos(w.windAngle) * w.windSpeed;
    const prevX = f.cx;
    sim = stepSim(sim, fixedCtx(sim, 1));
    const after = sim.weather.fronts.find((x) => x.id === f.id);
    if (after && Math.abs(vx) > 0.05) {
      expect(Math.sign(after.cx - prevX)).toBe(Math.sign(vx));
    }
  });

  it('the 20-tick forecast IS the deterministic future', () => {
    let sim = createSimForWorld(farm, 42);
    sim = runSim(sim, 50); // let fronts roll
    const forecast = forecastWeather(sim, 20);
    for (const row of forecast) {
      sim = stepSim(sim, fixedCtx(sim, row.tick));
      const snap = getSimSnapshot(sim);
      // Weather does not read ctx, so forecast row must match the real tick.
      const actual = snap.weather.current;
      expect(actual.kind).toBe(row.kind);
      expect(Math.abs(actual.intensity - row.intensity)).toBeLessThan(1e-9);
    }
  });

  it('rain over a cell registers with intensity', () => {
    let sim = createSimForWorld(farm, 5);
    let tries = 0;
    // Find a moment where some cell is raining.
    while (tries++ < 400) {
      sim = stepSim(sim, fixedCtx(sim, tries));
      const snap = getSimSnapshot(sim);
      const rainCell = snap.weather.cells.find((c) => c.kind === 'rain');
      if (rainCell) {
        expect(rainAt(sim, rainCell.x, rainCell.y)).toBeGreaterThan(0);
        expect(rainCell.intensity).toBeGreaterThan(0);
        return;
      }
    }
    // Not guaranteed every seed produces rain in 400 ticks — but seed 5 does.
    throw new Error('expected rain within 400 ticks for seed 5');
  });
});

// ─── Temperaments ───────────────────────────────────────────────────────────

describe('sheep temperaments', () => {
  it('rolls stay in [0,1] and most sheep are followers', () => {
    const sim = createSimForWorld(farm, 11);
    const temps = Object.values(sim.flock.temperaments);
    expect(temps.length).toBe(farm.sheepPositions.length);
    for (const t of temps) {
      for (const v of [t.skittish, t.curious, t.leader, t.loyal]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
    // Leader axis is skewed low → followers dominate.
    const followers = temps.filter((t) => t.leader < 0.5).length;
    expect(followers).toBeGreaterThan(temps.length / 2);
  });

  it('inheritance: child blends parents + bounded mutation', () => {
    const a: Temperament = { skittish: 0.9, curious: 0.1, leader: 0.8, loyal: 0.3 };
    const b: Temperament = { skittish: 0.1, curious: 0.9, leader: 0.2, loyal: 0.7 };
    for (let i = 0; i < 200; i++) {
      const child = breedTemperament(a, b, { state: i + 1 });
      for (const axis of ['skittish', 'curious', 'leader', 'loyal'] as const) {
        const lo = Math.min(a[axis], b[axis]);
        const hi = Math.max(a[axis], b[axis]);
        // Within parents' range, allowing ±mutation.
        expect(child[axis]).toBeGreaterThanOrEqual(lo - 0.15 - 1e-9);
        expect(child[axis]).toBeLessThanOrEqual(hi + 0.15 + 1e-9);
        expect(child[axis]).toBeGreaterThanOrEqual(0);
        expect(child[axis]).toBeLessThanOrEqual(1);
      }
    }
  });

  it('inheritance is deterministic under a fixed RNG state', () => {
    const a = rollTemperament({ state: 77 }, 1);
    const b = rollTemperament({ state: 78 }, 2);
    const c1 = breedTemperament(a, b, { state: 500 });
    const c2 = breedTemperament(a, b, { state: 500 });
    expect(c1).toEqual(c2);
  });

  it('a leader emerges and loyal sheep trail it in the engine', () => {
    let sim = createSimForWorld(farm, 11);
    sim = stepSim(sim, fixedCtx(sim, 0));
    expect(sim.flock.leaderId).toBeTruthy();
    expect(sim.sheepIds).toContain(sim.flock.leaderId!);

    // Engine-level: with the sim ctx, a wandering loyal sheep drifts TOWARD
    // the leader's position over many ticks. Force 'wandering' so the initial
    // idle timer doesn't mask the force mixing.
    const base = initSheepEntities(farm).map((s) => ({ ...s }));
    const leader = base.find((s) => s.id === sim.flock.leaderId)!;
    const loyalId = Object.entries(sim.flock.temperaments)
      .filter(([id]) => id !== sim.flock.leaderId)
      .sort((x, y) => y[1].loyal - x[1].loyal)[0]![0];
    const loyalIdx = base.findIndex((s) => s.id === loyalId);
    base[loyalIdx] = { ...base[loyalIdx]!, state: 'wandering', stateTimer: 9999, moveCooldown: 0 };
    const leaderStart = { ...leader.pos };
    const distBefore = Math.hypot(base[loyalIdx]!.pos.x - leaderStart.x, base[loyalIdx]!.pos.y - leaderStart.y);
    const ctx = buildSimCtx(sim, base.map((s) => ({ id: s.id, pos: s.pos, collected: s.collected })));
    let moved = base;
    let best = distBefore;
    for (let i = 0; i < 400; i++) {
      moved = updateFlocking(moved, farm, { x: 0, y: 15 }, null, -999, i * 3, ctx);
      const l = moved.find((s) => s.id === loyalId)!;
      if (l.state === 'wandering' || l.state === 'idle') {
        best = Math.min(best, Math.hypot(l.pos.x - leaderStart.x, l.pos.y - leaderStart.y));
      }
    }
    expect(best).toBeLessThan(distBefore);
  });

  it('lambs inherit at dawn (heritability lite)', () => {
    // Long run over many days; lambs cap at 3 per world.
    let sim = createSimForWorld(farm, 21);
    for (let i = 0; i < 24 * 8; i++) {
      sim = stepSim(sim, fixedCtx(sim, i));
    }
    expect(sim.flock.lambsBorn).toBeLessThanOrEqual(3);
    expect(sim.flock.generations).toBe(sim.flock.lambsBorn);
    const lambIds = sim.sheepIds.filter((id) => id.startsWith('sheep-lamb-'));
    for (const id of lambIds) {
      const t = sim.flock.temperaments[id]!;
      expect(t.skittish).toBeGreaterThanOrEqual(0);
      expect(t.leader).toBeLessThanOrEqual(1);
    }
  });
});

// ─── Day/night ──────────────────────────────────────────────────────────────

describe('day/night cycle', () => {
  it('24 ticks = one full day (period)', () => {
    const sim = createSimForWorld(farm, 3);
    const h0 = sim.dayNight.hour;
    let cur = sim;
    for (let i = 0; i < 24; i++) cur = stepSim(cur, fixedCtx(cur, i));
    expect(cur.dayNight.hour).toBe(h0);
    expect(cur.dayNight.day).toBe(sim.dayNight.day + 1);
  });

  it('light curve: bright at 13:00, dark at 01:00', () => {
    expect(lightLevelAtHour(13)).toBeGreaterThan(0.9);
    expect(lightLevelAtHour(1)).toBeLessThan(0.2);
    expect(lightLevelAtHour(12)).toBeGreaterThan(lightLevelAtHour(20));
  });

  it('wolves only exist at night and never step next to a campfire', () => {
    // Use the village world — it has campfires.
    const village = getWorldById('village')!;
    let sim = createSimForWorld(village, 4);
    let sawNight = false;
    for (let i = 0; i < 24 * 5; i++) {
      sim = stepSim(sim, {
        playerPos: village.playerStart,
        sheep: sim.sheepIds.map((id, j) => ({
          id,
          pos: village.sheepPositions[j % village.sheepPositions.length]!,
          collected: false,
        })),
      });
      const light = lightLevelAtHour(sim.dayNight.hour);
      if (light < 0.25) sawNight = true;
      for (const wolf of sim.dayNight.wolves) {
        // Invariant: wolves are never within 2 Chebyshev of any campfire.
        for (const fire of sim.world.campfires) {
          const d = Math.max(Math.abs(wolf.pos.x - fire.x), Math.abs(wolf.pos.y - fire.y));
          expect(d).toBeGreaterThan(2);
        }
        // And wolf hour is always night-ish when they exist.
        expect(light).toBeLessThan(0.3);
      }
    }
    expect(sawNight).toBe(true); // the run actually crossed night
  });

  it('nightfall emits the day/night teaching exactly once', () => {
    let sim = createSimForWorld(farm, 6);
    const fired: string[] = [];
    for (let i = 0; i < 24 * 3; i++) {
      sim = stepSim(sim, fixedCtx(sim, i));
      for (const e of sim.events) if (e.type === 'teaching') fired.push(e.id);
    }
    const nightLessons = fired.filter((id) => id === 'sim-day-night-explore');
    expect(nightLessons.length).toBe(1);
  });

  it('fireflies appear at night, vanish by day', () => {
    let sim = createSimForWorld(farm, 8);
    for (let i = 0; i < 24 * 2; i++) sim = stepSim(sim, fixedCtx(sim, i));
    const snap = getSimSnapshot(sim);
    if ([0, 1, 2, 3, 22, 23].includes(sim.dayNight.hour)) {
      expect(snap.dayNight.fireflies.length).toBeGreaterThan(0);
    } else if (sim.dayNight.hour >= 9 && sim.dayNight.hour <= 15) {
      expect(snap.dayNight.fireflies.length).toBe(0);
    }
  });
});

// ─── Snapshot API + engine bridge ───────────────────────────────────────────

describe('getSimSnapshot (quilt-view API)', () => {
  it('exposes weather cells, temperament heatmap, and light level', () => {
    const sim = runSim(createSimForWorld(farm, 77), 48);
    const snap = getSimSnapshot(sim);
    expect(snap.tick).toBe(48);
    expect(Array.isArray(snap.weather.cells)).toBe(true);
    expect(snap.weather.forecast).toHaveLength(20);
    for (const row of snap.weather.forecast) {
      expect(['rain', 'sun', 'fog', 'clear']).toContain(row.kind);
    }
    expect(snap.temperaments.bySheep).toBeTruthy();
    expect(snap.temperaments.leaderId === null || typeof snap.temperaments.leaderId === 'string').toBe(true);
    expect(typeof snap.dayNight.lightLevel).toBe('number');
    expect(snap.dayNight.lightLevel).toBeGreaterThan(0);
    expect(snap.dayNight.lightLevel).toBeLessThanOrEqual(1);
    // JSON-safe: crosses a worker boundary without Set/closure artifacts.
    expect(() => JSON.parse(JSON.stringify(snap))).not.toThrow();
  });

  it('render hints darken under rain cells', () => {
    let sim = createSimForWorld(farm, 5);
    let tries = 0;
    let rainy: SimState | null = null;
    while (tries++ < 600) {
      sim = stepSim(sim, fixedCtx(sim, tries));
      const snap = getSimSnapshot(sim);
      if (snap.weather.cells.some((c) => c.kind === 'rain')) { rainy = sim; break; }
    }
    if (rainy) {
      const snap = getSimSnapshot(rainy);
      expect(snap.renderHints.cellDarken.length).toBeGreaterThan(0);
      expect(snap.renderHints.cellDarken.every((c) => c.v > 0 && c.v <= 0.2)).toBe(true);
    }
  });
});

describe('teachings wiring', () => {
  it('all three sim teachings are in the global teaching list', () => {
    for (const id of ['sim-weather-noise', 'sim-leader-gradient', 'sim-day-night-explore']) {
      expect(allTeachings.some((t) => t.id === id)).toBe(true);
    }
  });

  it('sim teachings carry the Elder Bark voice (text + AI concept)', () => {
    for (const id of ['sim-weather-noise', 'sim-leader-gradient', 'sim-day-night-explore']) {
      const t = allTeachings.find((x) => x.id === id)!;
      expect(t.text.length).toBeGreaterThan(80);
      expect(t.aiConcept).toBeTruthy();
      expect(t.aiExplanation).toBeTruthy();
    }
  });
});

// ─── Engine backward compatibility ──────────────────────────────────────────

describe('engine integration', () => {
  it('updateFlocking without simCtx still behaves (classic mode)', () => {
    const sheep = initSheepEntities(farm);
    const out = updateFlocking(sheep, farm, farm.playerStart, null, -999, 0);
    expect(out.length).toBe(sheep.length);
    for (const s of out) {
      expect(Number.isInteger(s.pos.x)).toBe(true);
      expect(s.pos.x).toBeGreaterThanOrEqual(0);
      expect(s.pos.x).toBeLessThan(farm.width);
    }
  });

  it('updateFlocking with simCtx keeps sheep on the grid', () => {
    const sim = runSim(createSimForWorld(farm, 77), 30);
    const sheep = initSheepEntities(farm);
    const ctx = buildSimCtx(sim, sheep.map((s) => ({ id: s.id, pos: s.pos, collected: s.collected })));
    let moved = sheep;
    for (let i = 0; i < 30; i++) {
      moved = updateFlocking(moved, farm, { x: 3, y: 9 }, 'right', i * 10, i * 3, ctx);
    }
    for (const s of moved) {
      expect(s.pos.x).toBeGreaterThanOrEqual(0);
      expect(s.pos.x).toBeLessThan(farm.width);
      expect(s.pos.y).toBeGreaterThanOrEqual(0);
      expect(s.pos.y).toBeLessThan(farm.height);
    }
  });

  it('weatherAt returns clear or a valid kind with sane intensity', () => {
    const sim = runSim(createSimForWorld(farm, 77), 60);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const w = weatherAt(sim, x, y);
        expect(['rain', 'sun', 'fog', 'clear']).toContain(w.kind);
        expect(w.intensity).toBeGreaterThanOrEqual(0);
        expect(w.intensity).toBeLessThanOrEqual(1);
        if (w.kind === 'clear') expect(w.intensity).toBe(0);
      }
    }
  });
});
