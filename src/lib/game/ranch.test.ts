// Unit tests for the MIST ranch systems (src/lib/game/ranch.ts).
// Run: npm test (vitest)

import { describe, it, expect } from 'vitest';
import {
  createRanchForWorld,
  stepRanch,
  getRanchSnapshot,
  seasonOfDay,
  seasonMods,
  dayOfYear,
  SEASON_LENGTH,
  YEAR_LENGTH,
  trainBark,
  barkReachMultiplier,
  transferMemoryToLamb,
  dangerAt,
  isLamb,
  LAMB_AGE_DAYS,
  type RanchState,
  type RanchCtxInput,
} from './ranch';
import { getWorldById } from './worlds';
import type { Position } from './types';

// ─── Harness ────────────────────────────────────────────────────────────────

const farm = getWorldById('farm')!;

function sheepAt(pos: Position) {
  return { id: 'sheep-0', pos, collected: false };
}

function ctxAt(hour: number, day: number, sheep = [sheepAt(farm.sheepPositions[0]!)]): RanchCtxInput {
  return { hour, day, playerPos: { x: 1, y: 1 }, sheep };
}

function idleFlock(ranch: RanchState): Array<{ id: string; pos: Position; collected: boolean }> {
  // Stationary flock parked on the world's sheep positions (grazing pressure).
  return ranch.world.pastureCells.slice(0, 6).map((p, i) => ({ id: `sheep-${i}`, pos: p, collected: false }));
}

function runRanch(ranch: RanchState, ctxs: RanchCtxInput[]): RanchState {
  let cur = ranch;
  for (const c of ctxs) cur = stepRanch(cur, c);
  return cur;
}

/** Full days of context (24 hours each) — flock parked on the pasture. */
function daysOfCtx(startDay: number, days: number, sheep: boolean): RanchCtxInput[] {
  const out: RanchCtxInput[] = [];
  for (let d = 0; d < days; d++) {
    const day = startDay + d;
    for (let h = 0; h < 24; h++) {
      out.push({
        hour: h,
        day,
        playerPos: { x: 1, y: 1 },
        sheep: sheep ? idleFlock({ ...ranchStub }) : [],
      });
    }
  }
  return out;
}

const ranchStub = createRanchForWorld(farm, 99);

// ─── Seasons ────────────────────────────────────────────────────────────────

describe('seasons (28-day year)', () => {
  it('four 7-day seasons in order, wrapping at day 29', () => {
    expect(seasonOfDay(1)).toBe('spring');
    expect(seasonOfDay(7)).toBe('spring');
    expect(seasonOfDay(8)).toBe('summer');
    expect(seasonOfDay(15)).toBe('autumn');
    expect(seasonOfDay(22)).toBe('winter');
    expect(seasonOfDay(28)).toBe('winter');
    expect(seasonOfDay(29)).toBe('spring');
    expect(dayOfYear(29)).toBe(1);
    expect(YEAR_LENGTH).toBe(28);
    expect(SEASON_LENGTH).toBe(7);
  });

  it('season mods shape the year: winter frozen, spring blooming', () => {
    const spring = seasonMods(1);
    const winter = seasonMods(22);
    expect(winter.regrowth).toBeLessThan(spring.regrowth);
    expect(winter.wool).toBeLessThan(spring.wool);
    expect(winter.energy).toBeGreaterThan(spring.energy);
    expect(winter.eagle).toBe(0);
    expect(spring.eagle).toBeGreaterThan(0);
    expect(seasonMods(15).bear).toBe(true);
    expect(seasonMods(1).bear).toBe(false);
  });

  it('season-turn events fire at each boundary (days 8, 15, 22, 29…), never mid-season', () => {
    const ctxs: RanchCtxInput[] = [];
    for (let d = 6; d <= 30; d++) {
      for (let h = 0; h < 24; h++) ctxs.push(ctxAt(h, d, []));
    }
    let cur = createRanchForWorld(farm, 42);
    const fired: Array<{ day: number; season: string }> = [];
    for (const c of ctxs) {
      cur = stepRanch(cur, c);
      for (const ev of cur.events) {
        if (ev.type === 'season-turn') fired.push({ day: ev.day, season: ev.season });
      }
    }
    expect(fired).toEqual([
      { day: 8, season: 'summer' },
      { day: 15, season: 'autumn' },
      { day: 22, season: 'winter' },
      { day: 29, season: 'spring' }, // the year wraps
    ]);
  });
});

// ─── Land health ────────────────────────────────────────────────────────────

describe('land health (carrying capacity, felt)', () => {
  it('grazing degrades cells vs a no-sheep control; fallow restores them', () => {
    const ranch = createRanchForWorld(farm, 7);
    // 10 spring days: same world, two histories — parked flock vs empty pasture.
    const grazed = runRanch(ranch, daysOfCtx(1, 10, true));
    const control = runRanch(ranch, daysOfCtx(1, 10, false));
    const snapGrazed = getRanchSnapshot(grazed);
    const snapControl = getRanchSnapshot(control);
    expect(snapGrazed.land.averageHealth).toBeLessThan(snapControl.land.averageHealth);
    expect(snapGrazed.land.degraded).toBeGreaterThan(0);
    // The parked cells themselves are chewed to the bone.
    const parked = idleFlock(ranchStub);
    for (const s of parked) {
      const q = grazed.land[s.pos.y]?.[s.pos.x] ?? 1;
      expect(q).toBeLessThan(0.2);
    }

    // Then a full fallow stretch through the NEXT spring (days 29–38) →
    // fallow seasons restore the chewed-down cells past the degraded line.
    const fallow = runRanch(grazed, daysOfCtx(29, 10, false));
    const snapFallow = getRanchSnapshot(fallow);
    expect(snapFallow.land.averageHealth).toBeGreaterThan(snapGrazed.land.averageHealth);
    expect(snapFallow.land.recovering).toBeGreaterThan(0);
    for (const s of parked) {
      const q = fallow.land[s.pos.y]?.[s.pos.x] ?? 1;
      expect(q).toBeGreaterThan(0.5); // restored past the degraded line
    }
  });

  it('winter freezes regrowth but never pushes quality out of [0,1]', () => {
    const ranch = createRanchForWorld(farm, 11);
    const out = runRanch(ranch, daysOfCtx(22, 8, true)); // a hard winter week+
    for (const { q } of getRanchSnapshot(out).land.cells) {
      expect(q).toBeGreaterThanOrEqual(0);
      expect(q).toBeLessThanOrEqual(1);
    }
  });

  it('quality floors at 0 under relentless grazing (no negatives, ever)', () => {
    const ranch = createRanchForWorld(farm, 3);
    const out = runRanch(ranch, daysOfCtx(1, 28, true));
    for (const { q } of getRanchSnapshot(out).land.cells) expect(q).toBeGreaterThanOrEqual(0);
    // Cells parked under sheep all month should be at or near the floor.
    const parked = out.land[farm.sheepPositions[0]!.y]?.[farm.sheepPositions[0]!.x];
    expect(parked ?? 0).toBeLessThan(DEGRADED_BELOW_TOLERANCE);
  });
});

const DEGRADED_BELOW_TOLERANCE = 0.35;

// ─── Determinism + snapshot hygiene ─────────────────────────────────────────

describe('ranch determinism (sim.ts contract)', () => {
  it('same seed + same ctx sequence → byte-identical snapshots', () => {
    const ctxs = daysOfCtx(1, 6, true);
    const a = getRanchSnapshot(runRanch(createRanchForWorld(farm, 1234), ctxs));
    const b = getRanchSnapshot(runRanch(createRanchForWorld(farm, 1234), ctxs));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('different seeds → different pasture character', () => {
    const a = getRanchSnapshot(createRanchForWorld(farm, 1));
    const b = getRanchSnapshot(createRanchForWorld(farm, 2));
    expect(JSON.stringify(a.land.cells)).not.toBe(JSON.stringify(b.land.cells));
  });

  it('stepRanch never mutates the input ranch', () => {
    const ranch = createRanchForWorld(farm, 5);
    const before = JSON.stringify(ranch);
    stepRanch(ranch, ctxAt(9, 1));
    expect(JSON.stringify(ranch)).toBe(before);
  });

  it('snapshots are JSON-safe (no closures, no NaN)', () => {
    const snap = getRanchSnapshot(runRanch(createRanchForWorld(farm, 77), daysOfCtx(3, 5, true)));
    const s = JSON.stringify(snap);
    expect(s).not.toContain('NaN');
    expect(s).not.toContain('undefined');
    expect(JSON.parse(s)).toBeTruthy();
  });

  it('render hints: snow only in winter, dry grass only in summer', () => {
    const ranch = createRanchForWorld(farm, 21);
    const spring = getRanchSnapshot(runRanch(ranch, daysOfCtx(1, 1, false)));
    const winter = getRanchSnapshot(runRanch(ranch, daysOfCtx(22, 1, false)));
    const summer = getRanchSnapshot(runRanch(ranch, daysOfCtx(8, 1, false)));
    expect(spring.renderHints.snowCells).toHaveLength(0);
    expect(spring.renderHints.dryGrassCells).toHaveLength(0);
    expect(winter.renderHints.snowCells.length).toBeGreaterThan(0);
    expect(summer.renderHints.dryGrassCells.length).toBeGreaterThan(0);
  });
});

// ─── Predators ────────────────────────────────────────────────────────────

/** A lamb ctx: one lamb-age sheep parked mid-pasture, plus the sim's birth event on the dawn tick. */
function lambCtx(hour: number, day: number, lambId = 'sheep-lamb-1', pos?: Position): RanchCtxInput {
  const p = pos ?? farm.sheepPositions[0]!;
  return {
    hour,
    day,
    playerPos: { x: 1, y: 1 },
    sheep: [{ id: lambId, pos: p, collected: false }],
    simEvents: hour === 5 ? [{ type: 'lamb-born', id: lambId, pos: p, temperament: {
      skittish: 0.5, curious: 0.5, leader: 0.2, loyal: 0.7,
    } }] : [],
  };
}

function dawnDays(ranch: RanchState, startDay: number, days: number): { ranch: RanchState; strikes: number; deterred: number; dodged: number } {
  let cur = ranch;
  let strikes = 0;
  let deterred = 0;
  let dodged = 0;
  for (let d = 0; d < days; d++) {
    for (let h = 0; h < 24; h++) {
      cur = stepRanch(cur, lambCtx(h, startDay + d));
      for (const ev of cur.events) {
        if (ev.type === 'eagle-strike') strikes++;
        if (ev.type === 'eagle-deterred') deterred++;
        if (ev.type === 'eagle-dodged') dodged++;
      }
    }
  }
  return { ranch: cur, strikes, deterred, dodged };
}

describe('predator pressure', () => {
  it('eagles only stoop at dawn (hour 5), never in winter, and only at lambs', () => {
    // Spring week with a lamb → strikes happen (p=0.3/dawn → ~2 in 7).
    const spring = dawnDays(createRanchForWorld(farm, 31), 1, 7);
    expect(spring.strikes + spring.deterred + spring.dodged).toBeGreaterThanOrEqual(1);

    // Same week but the sheep is a FOUNDER (no lamb-born ever fired) → ignored.
    let founderRanch = createRanchForWorld(farm, 31);
    let attempts = 0;
    for (let d = 1; d <= 7; d++) {
      for (let h = 0; h < 24; h++) {
        founderRanch = stepRanch(founderRanch, {
          hour: h, day: d, playerPos: { x: 1, y: 1 },
          sheep: [{ id: 'sheep-0', pos: farm.sheepPositions[0]!, collected: false }],
          simEvents: [],
        });
        for (const ev of founderRanch.events) {
          if (ev.type === 'eagle-strike') attempts++;
        }
      }
    }
    expect(attempts).toBe(0);

    // Winter: eagle prob is 0 — a whole lamb-week passes untouched.
    const winter = dawnDays(createRanchForWorld(farm, 31), 22, 7);
    expect(winter.strikes).toBe(0);
  });

  it('eagle strikes write the inherited danger heatmap; it persists across dawns but fades', () => {
    const before = createRanchForWorld(farm, 8);
    const after = dawnDays(before, 1, 7);
    expect(after.strikes).toBeGreaterThanOrEqual(1);
    const snap = getRanchSnapshot(after.ranch);
    expect(snap.predators.dangerHeatmap.length).toBeGreaterThan(0);

    // Persistence: 10 quiet SPRING days later (days 29–38 — no autumn bear to
    // write fresh danger), the memory is still on the map.
    let quiet = after.ranch;
    for (let d = 0; d < 10; d++) {
      for (let h = 0; h < 24; h++) {
        quiet = stepRanch(quiet, { hour: h, day: 29 + d, playerPos: { x: 1, y: 1 }, sheep: [], simEvents: [] });
      }
    }
    const snap2 = getRanchSnapshot(quiet);
    expect(snap2.predators.dangerHeatmap.length).toBeGreaterThan(0);
    // And it faded: total heatmap mass strictly below its post-strike peak.
    const mass = (s: typeof snap) => s.predators.dangerHeatmap.reduce((a, c) => a + c.v, 0);
    expect(mass(snap2)).toBeLessThan(mass(snap));
  });

  it('a trained flock deters dawn eagles outright', () => {
    let trained = createRanchForWorld(farm, 55);
    for (let i = 0; i < 20; i++) trained = trainBark(trained, 4); // 20 × 0.05 → 1.0
    expect(trained.memory.barkTraining).toBe(1);
    const out = dawnDays(trained, 1, 7);
    expect(out.strikes).toBe(0);
    // With 7 dawns at p≈0.3 the eagle tries at least once — and is deterred.
    expect(out.deterred).toBeGreaterThanOrEqual(1);
  });

  it('inherited danger lets a lamb dodge where the flock has bled', () => {
    // Pre-load the heatmap at the lamb's cell (a past strike's memory).
    const ranch = createRanchForWorld(farm, 13);
    const p = farm.sheepPositions[0]!;
    ranch.danger[p.y]![p.x]! = 0.8;
    const out = dawnDays(ranch, 1, 7);
    expect(out.dodged).toBeGreaterThanOrEqual(1);
    expect(out.strikes).toBe(0);
  });

  it('the bear comes only in autumn, only to the honey-tree, and leaves after 3 days', () => {
    const ranch = createRanchForWorld(farm, 19);
    const honey = ranch.world.honeyTree;
    expect(honey).toBeTruthy();

    // Run a full autumn with a sheep parked next to the honey-tree.
    let cur = ranch;
    const arrivals: number[] = [];
    const departures: number[] = [];
    const scares: string[] = [];
    for (let d = 15; d <= 28; d++) {
      for (let h = 0; h < 24; h++) {
        const honeyPos = ranch.world.honeyTree!;
        cur = stepRanch(cur, {
          hour: h, day: d, playerPos: { x: 1, y: 1 },
          sheep: [{ id: 'sheep-0', pos: honeyPos, collected: false }],
          simEvents: [],
        });
        for (const ev of cur.events) {
          if (ev.type === 'bear-arrived') arrivals.push(ev.day);
          if (ev.type === 'bear-left') departures.push(ev.day);
          if (ev.type === 'bear-scare') scares.push(ev.sheepId);
        }
      }
    }
    expect(arrivals.length).toBeGreaterThanOrEqual(1);
    expect(departures.length).toBeGreaterThanOrEqual(1);
    // Gone once autumn ends (day 22 turns winter — or the 3-day stay ended it).
    expect(getRanchSnapshot(cur).predators.bear.present).toBe(false);
    // A sheep camped at the honey-tree got scared at most once per visit.
    expect(scares.length).toBeLessThanOrEqual(arrivals.length);

    // Spring: no bear ever arrives.
    let spring = createRanchForWorld(farm, 19);
    let springScares = 0;
    for (let d = 1; d <= 7; d++) {
      for (let h = 0; h < 24; h++) {
        spring = stepRanch(spring, {
          hour: h, day: d, playerPos: { x: 1, y: 1 },
          sheep: [{ id: 'sheep-0', pos: ranch.world.honeyTree!, collected: false }],
          simEvents: [],
        });
        for (const ev of spring.events) if (ev.type === 'bear-arrived') springScares++;
      }
    }
    expect(springScares).toBe(0);
  });
});

// ─── Herd memory ──────────────────────────────────────────────────────────

describe('herd memory (culture as heredity)', () => {
  it('lambs inherit a bounded blend of flock + parental wariness', () => {
    const ranch = createRanchForWorld(farm, 23);
    // Pin the flock's memory: founders at known wariness.
    ranch.wariness['sheep-0'] = 0.9;
    ranch.wariness['sheep-1'] = 0.1;
    const events: Parameters<typeof transferMemoryToLamb>[3] = [];
    transferMemoryToLamb(ranch, 'sheep-lamb-1', ['sheep-0', 'sheep-1'], events);
    const w = ranch.wariness['sheep-lamb-1']!;
    // Convex blend of {0.9, 0.1, flockAvg} — can never exceed the max present.
    const flockAvg = Object.values(ranch.wariness).reduce((a, b) => a + b, 0) / 3; // 3 sheep now
    expect(w).toBeGreaterThanOrEqual(0);
    expect(w).toBeLessThanOrEqual(Math.max(0.9, 0.1, flockAvg) + 1e-9);
    expect(ranch.memory.transfers).toBe(1);
    expect(events[0]?.type).toBe('memory-transferred');
  });

  it('memory transfer fires on sim lamb-born events (dawn births)', () => {
    const ranch = createRanchForWorld(farm, 29);
    const out = stepRanch(ranch, lambCtx(5, 2));
    const ev = out.events.find((e) => e.type === 'memory-transferred');
    expect(ev).toBeTruthy();
    expect(out.memory.transfers).toBe(1);
    expect(isLamb(out, 'sheep-lamb-1', 2)).toBe(true);
    expect(isLamb(out, 'sheep-lamb-1', 2 + LAMB_AGE_DAYS + 1)).toBe(false);
  });

  it('bark training only rises, caps at 1, and compounds into bark reach', () => {
    let ranch = createRanchForWorld(farm, 3);
    expect(barkReachMultiplier(ranch)).toBeCloseTo(0.6, 5); // untrained
    ranch = trainBark(ranch, 2); // too few sheep influenced — no gain
    expect(ranch.memory.barkTraining).toBe(0);
    for (let i = 0; i < 20; i++) ranch = trainBark(ranch, 5);
    expect(ranch.memory.barkTraining).toBe(1); // capped
    expect(barkReachMultiplier(ranch)).toBeCloseTo(1.4, 5); // trained flocks herd differently
  });

  it('grazing good cells builds patch memory; dawns fade it slowly', () => {
    const ranch = createRanchForWorld(farm, 17);
    const out = runRanch(ranch, daysOfCtx(1, 3, true));
    const snap = getRanchSnapshot(out);
    expect(snap.memory.topPatches.length).toBeGreaterThan(0);
    expect(snap.memory.topPatches[0]!.v).toBeLessThanOrEqual(1);
    expect(snap.memory.wariness).toBeGreaterThanOrEqual(0);
  });

  it('predator + memory determinism holds with simEvents in the ctx', () => {
    const mk = () => {
      let cur = createRanchForWorld(farm, 4242);
      for (let d = 1; d <= 10; d++) {
        for (let h = 0; h < 24; h++) cur = stepRanch(cur, lambCtx(h, d));
      }
      return getRanchSnapshot(cur);
    };
    expect(JSON.stringify(mk())).toBe(JSON.stringify(mk()));
  });
});
