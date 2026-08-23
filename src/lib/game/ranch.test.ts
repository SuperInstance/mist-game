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
