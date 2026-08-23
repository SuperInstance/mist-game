// Companion tests — the bond is bounded; the choosing is fate.
import { describe, it, expect } from 'vitest';
import {
  chooseCompanion,
  createCompanionState,
  applyBond,
  bondLevelOf,
  bondTierName,
  companionGreeting,
  markSeen,
  kidWordsFor,
  retireCompanion,
  isRetired,
  retirementLine,
  lineageMarkOf,
  addLineage,
  companionSnapshot,
  COMPANION_NAME,
  COMPANION_RETIRE_DAY,
  BOND_TIERS,
  type BondEventKind,
  type CompanionState,
} from './companion';
import type { Temperament } from './sim';

const t = (over: Partial<Temperament> = {}): Temperament => ({
  skittish: 0.5, curious: 0.5, leader: 0.2, loyal: 0.5, ...over,
});

const FLOCK: Temperament[] = [
  t({ curious: 0.2 }),
  t({ curious: 0.9 }),   // ← the curious one
  t({ curious: 0.5 }),
  t({ curious: 0.9, loyal: 0.1 }), // tie on curious — earlier index wins
];

describe('chooseCompanion', () => {
  it('picks the most curious sheep, deterministically, for any seed', () => {
    for (const seed of [1, 42, 99991, 0xdeadbeef]) {
      expect(chooseCompanion(seed, FLOCK).index).toBe(1);
    }
  });

  it('breaks curiosity ties by flock order (never RNG)', () => {
    const c = chooseCompanion(7, FLOCK);
    expect(c.index).toBe(1); // index 1 ties index 3 on curiosity; 1 < 3
  });

  it('is stable across repeated calls (same save, same morning)', () => {
    const a = chooseCompanion(1234, FLOCK);
    const b = chooseCompanion(1234, FLOCK);
    expect(a).toEqual(b);
  });

  it('skips undefined temperaments gracefully', () => {
    const c = chooseCompanion(5, [undefined, t({ curious: 0.7 }), undefined]);
    expect(c.index).toBe(1);
  });
});

describe('the bond meter (bounds)', () => {
  const base = (): CompanionState => createCompanionState(1, 1, 1, 0);

  it('starts warm (she chose you), not at zero', () => {
    expect(base().bond).toBeGreaterThan(0);
    expect(base().bond).toBeLessThanOrEqual(1);
  });

  it('every event kind raises the bond', () => {
    for (const kind of ['proximity', 'rescue', 'pen', 'visit'] as BondEventKind[]) {
      const after = applyBond(base(), kind);
      expect(after.bond).toBeGreaterThan(base().bond);
    }
  });

  it('can NEVER leave [0, 1] — adversarial sequences', () => {
    let s = base();
    for (let i = 0; i < 5000; i++) {
      s = applyBond(s, 'rescue', 100); // absurd overdose, every tick
      expect(s.bond).toBeLessThanOrEqual(1);
      expect(s.bond).toBeGreaterThanOrEqual(0);
    }
    expect(s.bond).toBe(1); // saturated exactly at Heartbound
  });

  it('reaches exactly 1.0 (Heartbound is reachable, not asymptotic)', () => {
    let s = base();
    s = applyBond(s, 'rescue', 20);
    expect(s.bond).toBe(1);
  });

  it('is pure — the input state is never mutated', () => {
    const before = base();
    applyBond(before, 'pen', 50);
    expect(before.bond).toBe(base().bond);
  });
});

describe('bond tiers', () => {
  it('maps thresholds to 0..4', () => {
    expect(bondLevelOf(0)).toBe(0);
    expect(bondLevelOf(BOND_TIERS[1]!)).toBe(1);
    expect(bondLevelOf(BOND_TIERS[4]!)).toBe(4);
    expect(bondLevelOf(1)).toBe(4);
    expect(bondLevelOf(-3)).toBe(0);
  });

  it('names every tier, clamped', () => {
    expect(bondTierName(0)).toBe('Wary');
    expect(bondTierName(4)).toBe('Heartbound');
    expect(bondTierName(99)).toBe('Heartbound');
    expect(bondTierName(-1)).toBe('Wary');
  });
});

describe('the greeting', () => {
  const MS_DAY = 86_400_000;

  it('a happy bleat when she was seen today', () => {
    const s = markSeen(createCompanionState(1, 1, 1, 1000), 1000 + 1000);
    const g = companionGreeting(s, 1000 + 2000);
    expect(g.afterAbsence).toBe(false);
    expect(g.line).toContain(COMPANION_NAME);
  });

  it('"Bramble remembers you." after a real absence (≥ 2 days)', () => {
    const s = markSeen(createCompanionState(1, 1, 1, 1000), 1000);
    const g = companionGreeting(s, 1000 + 3 * MS_DAY);
    expect(g.afterAbsence).toBe(true);
    expect(g.line).toBe('Bramble remembers you.');
  });

  it('one day away is still a hello, not an absence', () => {
    const s = markSeen(createCompanionState(1, 1, 1, 1000), 1000);
    expect(companionGreeting(s, 1000 + 1.5 * MS_DAY).afterAbsence).toBe(false);
  });
});

describe('kid words', () => {
  it('"shy but brave when it counts" for the shy-brave profile', () => {
    expect(kidWordsFor(t({ skittish: 0.3, curious: 0.3 }))).toContain('shy but brave when it counts');
  });

  it('bold+curious reads as bold; curious-but-skittish reads as startles-easy', () => {
    expect(kidWordsFor(t({ curious: 0.8, skittish: 0.2 }))).toContain('bold and curious');
    expect(kidWordsFor(t({ curious: 0.8, skittish: 0.9 }))).toContain('curiosity always wins');
  });
});

describe('retirement (there is no other ending for her)', () => {
  it('retires on the appointed day, idempotently', () => {
    let s = createCompanionState(1, 1, 1, 0);
    s = retireCompanion(s, COMPANION_RETIRE_DAY);
    expect(isRetired(s)).toBe(true);
    const again = retireCompanion(s, COMPANION_RETIRE_DAY + 5);
    expect(again.retiredDay).toBe(s.retiredDay); // never moves once set
  });

  it('does NOT retire before the day', () => {
    const s = retireCompanion(createCompanionState(1, 1, 1, 0), COMPANION_RETIRE_DAY - 1);
    expect(isRetired(s)).toBe(false);
  });

  it('the retirement line is a visit, not a goodbye', () => {
    const s = retireCompanion(createCompanionState(1, 1, 1, 0), COMPANION_RETIRE_DAY);
    expect(retirementLine(s)).toContain('leans against your leg');
  });
});

describe('the line (her lambs)', () => {
  it('marks generations with visible strokes', () => {
    expect(lineageMarkOf(0)).toBe('●');
    expect(lineageMarkOf(1)).toBe('●|');
    expect(lineageMarkOf(3)).toBe('●|||');
    expect(lineageMarkOf(-2)).toBe('●'); // negative input is herself
  });

  it('counts lineage, pure', () => {
    let s = createCompanionState(1, 1, 1, 0);
    s = addLineage(s);
    s = addLineage(s);
    expect(s.lineageCount).toBe(2);
  });
});

describe('snapshot', () => {
  it('is JSON-safe and complete', () => {
    const snap = companionSnapshot(createCompanionState(1, 1, 1, 0), t({ skittish: 0.3, curious: 0.3 }));
    expect(() => JSON.stringify(snap)).not.toThrow();
    expect(snap.name).toBe('Bramble');
    expect(snap.bondPct).toBeGreaterThanOrEqual(0);
    expect(snap.bondPct).toBeLessThanOrEqual(100);
    expect(snap.kidWords).toContain('Bramble');
  });
});
