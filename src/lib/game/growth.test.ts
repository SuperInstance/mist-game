// Growth tests — Mist grows up on story beats, deterministically.
import { describe, it, expect } from 'vitest';
import {
  growthStageOf,
  growthProfile,
  mistAgeOf,
  rollBarkFumble,
  fumbleLine,
  barkTrainingGain,
  growthSnapshot,
  type GrowthRng,
  type GrowthStage,
} from './growth';

describe('stage transitions', () => {
  // Semantics: campaignLevelsWon = levels ALREADY beaten. Mist plays level N
  // at won = N−1 — so "puppy (levels 1–3)" means won 0..2 is puppy, and the
  // morning she starts level 4 (won = 3) she is a teenager.
  it('playing levels 1–3 (won 0–2) is puppy', () => {
    expect(growthStageOf(0)).toBe('puppy');
    expect(growthStageOf(1)).toBe('puppy');
    expect(growthStageOf(2)).toBe('puppy');
  });

  it('playing levels 4–6 (won 3–5) is adolescent', () => {
    expect(growthStageOf(3)).toBe('adolescent');
    expect(growthStageOf(4)).toBe('adolescent');
    expect(growthStageOf(5)).toBe('adolescent');
  });

  it('playing levels 7+ (won ≥ 6) is adult — and stays adult', () => {
    expect(growthStageOf(6)).toBe('adult');
    expect(growthStageOf(7)).toBe('adult');
    expect(growthStageOf(12)).toBe('adult');
    expect(growthStageOf(999)).toBe('adult');
  });

  it('a fresh save (0 won) is a puppy', () => {
    expect(growthStageOf(0)).toBe('puppy');
  });

  it('stage is a pure step function — no fractional drift', () => {
    expect(growthStageOf(3.7)).toBe(growthStageOf(3));
    expect(growthStageOf(-5)).toBe('puppy');
  });
});

describe('profiles', () => {
  it('puppy: 10% fumble, slower legs, no training', () => {
    const p = growthProfile('puppy');
    expect(p.fumbleChance).toBeCloseTo(0.1);
    expect(p.speedMult).toBeLessThan(1);
    expect(p.trainsFlock).toBe(false);
  });

  it('adolescent: full abilities, zero fumble', () => {
    const p = growthProfile('adolescent');
    expect(p.fumbleChance).toBe(0);
    expect(p.speedMult).toBe(1);
    expect(p.trainsFlock).toBe(false);
  });

  it('adult: bark TRAINS the flock', () => {
    const p = growthProfile('adult');
    expect(p.trainsFlock).toBe(true);
    expect(p.fumbleChance).toBe(0);
    expect(p.speedMult).toBe(1);
  });
});

describe('bark fumble', () => {
  const stream = (seed: number): GrowthRng => ({ state: seed >>> 0 });

  it('is deterministic — same stream, same verdicts', () => {
    const a: boolean[] = [];
    const b: boolean[] = [];
    const ra = stream(42);
    const rb = stream(42);
    for (let i = 0; i < 100; i++) a.push(rollBarkFumble(ra, 'puppy'));
    for (let i = 0; i < 100; i++) b.push(rollBarkFumble(rb, 'puppy'));
    expect(a).toEqual(b);
  });

  it('fires ~10% of the time for a puppy (statistical bound)', () => {
    const r = stream(7);
    let fumbles = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) if (rollBarkFumble(r, 'puppy')) fumbles++;
    expect(fumbles / N).toBeGreaterThan(0.06);
    expect(fumbles / N).toBeLessThan(0.14);
  });

  it('NEVER fumbles past puppy — regardless of stream', () => {
    const r = stream(1);
    for (let i = 0; i < 500; i++) {
      expect(rollBarkFumble(r, 'adolescent')).toBe(false);
      expect(rollBarkFumble(r, 'adult')).toBe(false);
    }
  });

  it('fumble lines are encouraging, never punishing', () => {
    for (let i = 0; i < 30; i++) {
      const line = fumbleLine(i);
      expect(line.length).toBeGreaterThan(10);
      expect(/lose|fail|bad|wrong|no!/i.test(line)).toBe(false);
    }
    // cycles deterministically by bark count
    expect(fumbleLine(0)).toBe(fumbleLine(5));
    expect(fumbleLine(1)).not.toBe(fumbleLine(0));
  });
});

describe('bark training gain', () => {
  it('adult doubles the herd-memory gain', () => {
    expect(barkTrainingGain('adult', 0.05)).toBeCloseTo(0.1);
  });

  it('younger stages bank half (experience accumulates slowly)', () => {
    expect(barkTrainingGain('puppy', 0.05)).toBeCloseTo(0.025);
    expect(barkTrainingGain('adolescent', 0.05)).toBeCloseTo(0.025);
  });

  it('never invents gain from nothing', () => {
    expect(barkTrainingGain('adult', 0)).toBe(0);
  });
});

describe('age + snapshot', () => {
  it('age rises with the Tale: 1 → 2 → 3+ → caps at 4', () => {
    expect(mistAgeOf(0)).toBe(1);
    expect(mistAgeOf(4)).toBe(2);
    expect(mistAgeOf(7)).toBe(3);
    expect(mistAgeOf(12)).toBeLessThanOrEqual(4);
  });

  it('snapshot carries the HUD chip + title line, JSON-safe', () => {
    const snap = growthSnapshot(7);
    expect(snap.ageLine).toBe('Mist, age 3');
    expect(snap.chipLabel).toBe('adult');
    expect(snap.stage).toBe< GrowthStage >('adult');
    expect(() => JSON.stringify(snap)).not.toThrow();
  });

  it('snapshot is pure', () => {
    expect(growthSnapshot(2)).toEqual(growthSnapshot(2));
    expect(growthSnapshot(2).chipLabel).toBe('puppy');
  });
});
