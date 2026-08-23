// Unit tests for the MIST Lab core (src/lib/game/lab.ts + labEngine.ts).
// Run: npm test (vitest)

import { describe, it, expect } from 'vitest';
import {
  LAB_PARAM_DEFAULTS, LAB_PARAM_SPEC, LAB_CHALLENGES,
  encodeLabParams, decodeLabParams, labParamsToHash, labParamsFromHash,
  normalizeLabParams, getLabParam, setLabParam,
  evaluateChallenge, stampExperiment, matchFaq,
  type LabParams, type LabSample, type ExperimentRecord,
} from './lab';
import {
  createLabRun, stepLabRun, applyLabParam, summonFront,
  clusterSheep, computeMetrics, getLabViewmodel,
} from './labEngine';
import { LAB_FAQ } from './labVoice';

// ─── Helpers ────────────────────────────────────────────────────────────────

function sample(partial: Partial<LabSample>): LabSample {
  return {
    t: 0, cohesion: 0.5, herdRadius: 4, noise: 0, light: 1, fog: 0,
    flockCount: 1, penned: 0, avgLoyalty: 0.6, landHealth: 1, grass: 0.7, day: 1, hour: 8,
    ...partial,
  };
}

function samples(n: number, partial: Partial<LabSample>): LabSample[] {
  return Array.from({ length: n }, (_, i) => sample({ ...partial, t: i }));
}

function challengeById(id: string) {
  const c = LAB_CHALLENGES.find((ch) => ch.id === id);
  if (!c) throw new Error(`no challenge ${id}`);
  return c;
}

const noFlags = { wolfPanics: [] as number[], freeSheep: [] as number[] };

// ─── Scenario codec ─────────────────────────────────────────────────────────

describe('scenario codec', () => {
  it('encode → decode round-trips the defaults exactly', () => {
    const decoded = decodeLabParams(encodeLabParams(LAB_PARAM_DEFAULTS));
    expect(decoded).toEqual(LAB_PARAM_DEFAULTS);
  });

  it('round-trips modified params (incl. temperament mix + front kind)', () => {
    const p: LabParams = {
      ...LAB_PARAM_DEFAULTS,
      separation: 4.9, sheepCount: 27, frontKind: 'fog', windSpeed: 1.8,
      wolfSpawn: false, seed: 909, barkRadius: 5.5, dayLength: 7.5,
      mix: { skittish: 0.9, curious: 0.1, leader: 0.8, loyal: 0.05 },
    };
    expect(decodeLabParams(encodeLabParams(p))).toEqual(p);
  });

  it('rejects garbage and wrong versions', () => {
    expect(decodeLabParams('not-base64!!')).toBeNull();
    expect(decodeLabParams('')).toBeNull();
    expect(decodeLabParams(encodeLabParams(LAB_PARAM_DEFAULTS).replace(/^./, 'x'))).toBeNull();
  });

  it('URL hash round-trip', () => {
    const p = setLabParam(LAB_PARAM_DEFAULTS, 'cohesion', 3.3);
    const hash = labParamsToHash(p);
    expect(hash.startsWith('#lab=')).toBe(true);
    expect(labParamsFromHash(hash)).toEqual(p);
    expect(labParamsFromHash('#unrelated=1')).toBeNull();
    expect(labParamsFromHash('')).toBeNull();
  });

  it('normalizeLabParams clamps out-of-range garbage', () => {
    const n = normalizeLabParams({
      separation: 99, sheepCount: -4, frontKind: 'lava', seed: 1e9,
      mix: { loyal: 7, skittish: 'nope' },
      wolfSpawn: 'yes',
    });
    expect(n.separation).toBe(5);
    expect(n.sheepCount).toBe(3);
    expect(n.frontKind).toBe('auto');
    expect(n.seed).toBe(999);
    expect(n.mix.loyal).toBe(1);
    expect(n.mix.skittish).toBe(LAB_PARAM_DEFAULTS.mix.skittish);
    expect(n.wolfSpawn).toBe(true); // non-boolean falls back to default
  });

  it('nested mix keys read and write through get/setLabParam', () => {
    let p = LAB_PARAM_DEFAULTS;
    expect(getLabParam(p, 'mix.loyal')).toBe(p.mix.loyal);
    p = setLabParam(p, 'mix.loyal', 42); // clamps to 1
    expect(p.mix.loyal).toBe(1);
    p = setLabParam(p, 'mix.leader', 0.25);
    expect(p.mix.leader).toBe(0.25);
    expect(p.mix.loyal).toBe(1);
  });

  it('every spec entry has a valid key the params object answers to', () => {
    for (const spec of LAB_PARAM_SPEC) {
      expect(() => getLabParam(LAB_PARAM_DEFAULTS, spec.key)).not.toThrow();
    }
    // All four tabs are populated.
    const tabs = new Set(LAB_PARAM_SPEC.map((s) => s.tab));
    expect(tabs).toEqual(new Set(['flock', 'weather', 'world', 'behavior']));
  });
});

// ─── Challenge medal detection ──────────────────────────────────────────────

describe('challenge detection', () => {
  it('twin-flocks: 10 consecutive split samples win; 9 do not', () => {
    const win = samples(12, { flockCount: 2 });
    const lose = samples(12, { flockCount: 2 }).map((s, i) => (i === 5 ? { ...s, flockCount: 1 } : s));
    expect(evaluateChallenge(challengeById('twin-flocks'), win, noFlags).achieved).toBe(true);
    expect(evaluateChallenge(challengeById('twin-flocks'), lose, noFlags).achieved).toBe(false);
    expect(evaluateChallenge(challengeById('twin-flocks'), lose, noFlags).progress).toBeCloseTo(0.6, 1); // best streak 6/10
  });

  it('fog-pen: 80% penned in fog under 20s wins; late pens do not', () => {
    const win = [...samples(5, { fog: 0.7, penned: 0.85 }), ...samples(10, { fog: 0.7, penned: 0.2 })];
    const late = [...samples(25, { fog: 0.7, penned: 0.1 })]; // pens happen after t=20
    late.push(sample({ t: 26, fog: 0.7, penned: 0.9 }));
    expect(evaluateChallenge(challengeById('fog-pen'), win, noFlags).achieved).toBe(true);
    expect(evaluateChallenge(challengeById('fog-pen'), late, noFlags).achieved).toBe(false);
  });

  it('loyal-line: loyalty 0.7 by day 4 wins; day 5 does not', () => {
    const early = samples(10, { avgLoyalty: 0.72, day: 3 });
    const late = samples(10, { avgLoyalty: 0.95, day: 6 });
    expect(evaluateChallenge(challengeById('loyal-line'), early, noFlags).achieved).toBe(true);
    expect(evaluateChallenge(challengeById('loyal-line'), late, noFlags).achieved).toBe(false);
  });

  it('rain-run needs pens while noise is high', () => {
    const win = samples(10, { noise: 0.6, penned: 0.7 });
    const quiet = samples(10, { noise: 0.1, penned: 1.0 });
    expect(evaluateChallenge(challengeById('rain-run'), win, noFlags).achieved).toBe(true);
    expect(evaluateChallenge(challengeById('rain-run'), quiet, noFlags).achieved).toBe(false);
  });

  it('night-watch: a full calm night wins; one wolf-panic spoils it', () => {
    const night = samples(20, { light: 0.1 });
    const calm = evaluateChallenge(challengeById('night-watch'), night, { wolfPanics: [], freeSheep: [] });
    const panic = evaluateChallenge(challengeById('night-watch'), night, { wolfPanics: [23], freeSheep: [] });
    expect(calm.achieved).toBe(true);
    expect(panic.achieved).toBe(false);
  });

  it('tight-band: radius streak with 10+ free sheep', () => {
    const flags = { wolfPanics: [] as number[], freeSheep: Array(20).fill(12) };
    const win = samples(16, { herdRadius: 2.0 });
    const few = { wolfPanics: [] as number[], freeSheep: Array(16).fill(4) };
    expect(evaluateChallenge(challengeById('tight-band'), win, flags).achieved).toBe(true);
    expect(evaluateChallenge(challengeById('tight-band'), win, few).achieved).toBe(false);
  });

  it('golden-hour: perfect pen at dawn hour only', () => {
    const win = [sample({ hour: 5, penned: 1 })];
    const noon = [sample({ hour: 12, penned: 1 })];
    expect(evaluateChallenge(challengeById('golden-hour'), win, noFlags).achieved).toBe(true);
    expect(evaluateChallenge(challengeById('golden-hour'), noon, noFlags).achieved).toBe(false);
  });

  it('one-mind: 30 streaks of one big tight flock', () => {
    const flags = { wolfPanics: [] as number[], freeSheep: Array(32).fill(16) };
    const win = samples(32, { cohesion: 0.85, flockCount: 1 });
    const split = samples(32, { cohesion: 0.85, flockCount: 2 });
    expect(evaluateChallenge(challengeById('one-mind'), win, flags).achieved).toBe(true);
    expect(evaluateChallenge(challengeById('one-mind'), split, flags).achieved).toBe(false);
  });
});

// ─── Experiment stamping ────────────────────────────────────────────────────

describe('experiment stamping', () => {
  const base = { hypothesis: 'if I turn cohesion up then cohesion rises', expectMetric: 'cohesion' as const, expectDir: 'up' as const };

  it('CONFIRMED when the expected metric moves the expected way', () => {
    const rec: ExperimentRecord = {
      ...base, paramKeysChanged: ['cohesion'],
      before: samples(10, { cohesion: 0.2 }),
      after: samples(10, { cohesion: 0.6 }),
      createdAt: 0,
    };
    const res = stampExperiment(rec);
    expect(res.verdict).toBe('CONFIRMED');
    expect(res.headline.delta).toBeCloseTo(0.4, 2);
  });

  it('REFUTED when it moves the other way', () => {
    const rec: ExperimentRecord = {
      ...base, paramKeysChanged: ['cohesion'],
      before: samples(10, { cohesion: 0.6 }),
      after: samples(10, { cohesion: 0.1 }),
      createdAt: 0,
    };
    expect(stampExperiment(rec).verdict).toBe('REFUTED');
  });

  it('INCONCLUSIVE when the swing is too small', () => {
    const rec: ExperimentRecord = {
      ...base, paramKeysChanged: ['cohesion'],
      before: samples(10, { cohesion: 0.50 }),
      after: samples(10, { cohesion: 0.52 }),
      createdAt: 0,
    };
    expect(stampExperiment(rec).verdict).toBe('INCONCLUSIVE');
  });

  it('CONFOUNDED when two knobs changed — the honesty guard', () => {
    const rec: ExperimentRecord = {
      ...base, paramKeysChanged: ['cohesion', 'sheepCount'],
      before: samples(10, { cohesion: 0.2 }),
      after: samples(10, { cohesion: 0.9 }),
      createdAt: 0,
    };
    const res = stampExperiment(rec);
    expect(res.verdict).toBe('CONFOUNDED');
    expect(res.note).toContain('two');
  });

  it('herdRadius expectations flip direction correctly', () => {
    const rec: ExperimentRecord = {
      hypothesis: 'tighter flock', expectMetric: 'herdRadius', expectDir: 'down',
      paramKeysChanged: ['cohesion'],
      before: samples(10, { herdRadius: 8 }),
      after: samples(10, { herdRadius: 2 }),
      createdAt: 0,
    };
    expect(stampExperiment(rec).verdict).toBe('CONFIRMED');
  });
});

// ─── FAQ matcher (QA cache) ─────────────────────────────────────────────────

describe('faq matcher', () => {
  it('finds the rain answer for rain-y questions', () => {
    const hit = matchFaq('why does the rain make my bark not work?', LAB_FAQ);
    expect(hit?.id).toBe('rain-noise');
  });

  it('matches wolf, leader, and cohesion questions', () => {
    expect(matchFaq('are the wolves dangerous at night?', LAB_FAQ)?.id).toBe('wolves-night');
    expect(matchFaq('which sheep is the leader?', LAB_FAQ)?.id).toBe('leader-sheep');
    expect(matchFaq('what is cohesion', LAB_FAQ)?.id).toBe('what-is-cohesion');
  });

  it('returns null for unrelated chatter', () => {
    expect(matchFaq('pokemon go charizard', LAB_FAQ)).toBeNull();
    expect(matchFaq('', LAB_FAQ)).toBeNull();
  });

  it('the cache covers 30 entries with patterns to match', () => {
    expect(LAB_FAQ.length).toBe(30);
    for (const e of LAB_FAQ) expect(e.patterns.length).toBeGreaterThanOrEqual(3);
  });
});

// ─── Lab engine ─────────────────────────────────────────────────────────────

describe('lab engine', () => {
  it('same seed → same meadow, same temperaments, same weather life', () => {
    const a = createLabRun(LAB_PARAM_DEFAULTS);
    const b = createLabRun(LAB_PARAM_DEFAULTS);
    expect(a.world.grid).toEqual(b.world.grid);
    expect(a.sim.flock.temperaments).toEqual(b.sim.flock.temperaments);
    for (let i = 0; i < 120; i++) {
      stepLabRun(a, 1 / 60, { pointer: null, bark: false });
      stepLabRun(b, 1 / 60, { pointer: null, bark: false });
    }
    expect(JSON.stringify(a.sim.weather.fronts)).toBe(JSON.stringify(b.sim.weather.fronts));
    expect(a.sim.dayNight.hour).toBe(b.sim.dayNight.hour);
  });

  it('deep sim surfaces in the snapshot (day/night advances, light falls)', () => {
    const run = createLabRun({ ...LAB_PARAM_DEFAULTS, dayLength: 0.5, timeOfDayStart: 18 });
    for (let i = 0; i < 90; i++) stepLabRun(run, 1 / 30, { pointer: null, bark: false });
    expect(run.sim.dayNight.hour).not.toBe(18);
    expect(run.snapshot.dayNight.lightLevel).toBeLessThan(1);
  });

  it('windSpeed knob scales the live sim wind', () => {
    const run = createLabRun(LAB_PARAM_DEFAULTS);
    const base = run.sim.weather.windSpeed;
    applyLabParam(run, 'windSpeed', 2);
    expect(run.sim.weather.windSpeed).toBeCloseTo(base * 2, 3);
  });

  it('turning wolves off clears them and blocks the night', () => {
    const run = createLabRun({ ...LAB_PARAM_DEFAULTS, timeOfDayStart: 23 });
    run.sim.dayNight.wolves.push({ id: 99, pos: { x: 2, y: 2 }, age: 1 });
    applyLabParam(run, 'wolfSpawn', false);
    expect(run.sim.dayNight.wolves.length).toBe(0);
  });

  it('summonFront adds a front of the asked kind', () => {
    const run = createLabRun(LAB_PARAM_DEFAULTS);
    const before = run.sim.weather.fronts.length;
    summonFront(run, 'fog');
    expect(run.sim.weather.fronts.length).toBe(before + 1);
    expect(run.sim.weather.fronts[run.sim.weather.fronts.length - 1]!.kind).toBe('fog');
  });

  it('calm sheep standing on the pen floor get penned', () => {
    const run = createLabRun({ ...LAB_PARAM_DEFAULTS, penMode: true });
    const s = run.sheep[0]!;
    s.x = 12.5; s.y = 1.5; s.fleeing = 0;
    stepLabRun(run, 1 / 60, { pointer: null, bark: false });
    expect(s.penned).toBe(true);
  });

  it('sheepCount resize adds sheep with temperaments, then removes them', () => {
    const run = createLabRun({ ...LAB_PARAM_DEFAULTS, sheepCount: 8 });
    applyLabParam(run, 'sheepCount', 14);
    expect(run.sheep.length).toBe(14);
    for (const s of run.sheep) expect(run.sim.flock.temperaments[s.id]).toBeTruthy();
    applyLabParam(run, 'sheepCount', 6);
    expect(run.sheep.length).toBe(6);
  });

  it('clusters: two far groups count as 2, one tight group as 1', () => {
    const run = createLabRun(LAB_PARAM_DEFAULTS);
    run.sheep.forEach((s, i) => {
      s.penned = false;
      s.x = i < 3 ? 3 : 12;
      s.y = i < 3 ? 3 : 9;
    });
    expect(clusterSheep(run.sheep).length).toBe(2);
    run.sheep.forEach((s) => { s.x = 7.5; s.y = 6; });
    expect(clusterSheep(run.sheep).length).toBe(1);
  });

  it('metrics compute from a live run (all bounded)', () => {
    const run = createLabRun(LAB_PARAM_DEFAULTS);
    for (let i = 0; i < 60; i++) stepLabRun(run, 1 / 30, { pointer: null, bark: false });
    const m = computeMetrics(run);
    expect(m.cohesion).toBeGreaterThanOrEqual(0);
    expect(m.cohesion).toBeLessThanOrEqual(1);
    expect(m.light).toBeGreaterThanOrEqual(0);
    expect(m.light).toBeLessThanOrEqual(1);
    expect(run.samples.length).toBeGreaterThan(0);
  });

  it('rebuild keys regenerate the meadow (new run object)', () => {
    const run = createLabRun(LAB_PARAM_DEFAULTS);
    const next = applyLabParam(run, 'seed', 77);
    expect(next).not.toBe(run);
    expect(next.params.seed).toBe(77);
  });

  it('the viewmodel feeds the canvas layer (weather + night + pen cells)', () => {
    const run = createLabRun({ ...LAB_PARAM_DEFAULTS, penMode: true });
    const vm = getLabViewmodel(run);
    expect(vm.world).toEqual({ width: 16, height: 12 });
    expect(vm.cells.length).toBe(16 * 12);
    expect(vm.penCells.length).toBe(4);
    expect(vm.sheep.length).toBe(run.sheep.length);
    expect(vm.dog).not.toBeNull();
    expect(typeof vm.night.darken).toBe('number');
  });
});
