// Unit tests for the MIST Lab lineage module (src/lib/game/lineage.ts).
// Run: npm test (vitest)

import { describe, it, expect } from 'vitest';
import {
  buildLineage, temperamentMean,
  type LineageEvent, type Temperament,
} from './lineage';

const t = (skittish: number, curious: number, leader: number, loyal: number): Temperament =>
  ({ skittish, curious, leader, loyal });

const founders = [
  { id: 'sheep-0', temperament: t(0.2, 0.4, 0.1, 0.6) },
  { id: 'sheep-1', temperament: t(0.4, 0.2, 0.3, 0.8) },
  { id: 'sheep-2', temperament: t(0.6, 0.6, 0.2, 0.4) },
];

const dawn = (day: number): LineageEvent => ({ t: day * 30, day, hour: 5, kind: 'dawn' });
const lamb = (
  id: string, parents: [string, string] | null, temperament: Temperament,
  day: number, tSec: number,
): LineageEvent => ({ t: tSec, day, hour: 5, kind: 'lamb', id, parents, temperament });

describe('buildLineage', () => {
  it('founders only: one generation, no lambs, drift gen-0 means correct', () => {
    const tree = buildLineage(founders, []);
    expect(tree.nodes).toHaveLength(3);
    expect(tree.generations).toBe(1);
    expect(tree.lambs).toBe(0);
    expect(tree.dawns).toBe(0);
    expect(tree.links).toHaveLength(0);
    const lane0 = tree.nodes.filter((n) => n.lane === 0);
    expect(lane0.map((n) => n.id)).toEqual(['sheep-0', 'sheep-1', 'sheep-2']);
    expect(lane0.map((n) => n.slot)).toEqual([0, 1, 2]);
    const loyalDrift = tree.drift.find((d) => d.axis === 'loyal')!;
    expect(loyalDrift.founderMean).toBeCloseTo((0.6 + 0.8 + 0.4) / 3, 10);
    expect(loyalDrift.byGeneration).toEqual([
      { generation: 0, mean: (0.6 + 0.8 + 0.4) / 3, count: 3 },
    ]);
  });

  it('two lambs with parents: generations, lanes, slots, links', () => {
    const events = [
      dawn(1),
      lamb('sheep-lamb-1', ['sheep-0', 'sheep-1'], t(0.3, 0.3, 0.2, 0.7), 1, 30),
      dawn(2),
      lamb('sheep-lamb-2', ['sheep-lamb-1', 'sheep-2'], t(0.5, 0.5, 0.2, 0.5), 2, 60),
    ];
    const tree = buildLineage(founders, events);
    expect(tree.lambs).toBe(2);
    expect(tree.dawns).toBe(2);
    expect(tree.generations).toBe(3);
    const l1 = tree.nodes.find((n) => n.id === 'sheep-lamb-1')!;
    const l2 = tree.nodes.find((n) => n.id === 'sheep-lamb-2')!;
    expect(l1.lane).toBe(1); // child of two founders
    expect(l2.lane).toBe(2); // child of a lane-1 lamb + a founder
    expect(l1.slot).toBe(0);
    expect(l2.slot).toBe(0);
    expect(tree.links).toEqual([
      { from: 'sheep-0', to: 'sheep-lamb-1' },
      { from: 'sheep-1', to: 'sheep-lamb-1' },
      { from: 'sheep-lamb-1', to: 'sheep-lamb-2' },
      { from: 'sheep-2', to: 'sheep-lamb-2' },
    ]);
    expect(tree.aliveIds).toEqual([
      'sheep-0', 'sheep-1', 'sheep-2', 'sheep-lamb-1', 'sheep-lamb-2',
    ]);
  });

  it('orphan lamb (null parents) lands in a fresh lane below everything known, no links', () => {
    const events = [
      dawn(1),
      lamb('sheep-lamb-1', ['sheep-0', 'sheep-1'], t(0.3, 0.3, 0.2, 0.7), 1, 30),
      dawn(2),
      lamb('sheep-lamb-orphan', null, t(0.5, 0.5, 0.5, 0.5), 2, 60),
    ];
    const tree = buildLineage(founders, events);
    const orphan = tree.nodes.find((n) => n.id === 'sheep-lamb-orphan')!;
    expect(orphan.lane).toBe(2); // below the known lane-1 lamb
    expect(orphan.parents).toBeNull();
    expect(tree.links.filter((l) => l.to === 'sheep-lamb-orphan')).toHaveLength(0);
    // unknown parent ids also treated as orphan
    const events2 = [dawn(1), lamb('sheep-lamb-x', ['ghost-a', 'ghost-b'], t(0.5, 0.5, 0.5, 0.5), 1, 30)];
    const tree2 = buildLineage(founders, events2);
    const x = tree2.nodes.find((n) => n.id === 'sheep-lamb-x')!;
    expect(x.parents).toBeNull();
    expect(tree2.links).toHaveLength(0);
  });

  it('drift math on a hand-computed example', () => {
    // loyal: founders [0.2, 0.4]; one lamb loyal 0.6.
    const twoFounders = [
      { id: 'a', temperament: t(0, 0, 0, 0.2) },
      { id: 'b', temperament: t(0, 0, 0, 0.4) },
    ];
    const tree = buildLineage(twoFounders, [
      dawn(1),
      lamb('c', ['a', 'b'], t(0, 0, 0, 0.6), 1, 30),
    ]);
    const loyal = tree.drift.find((d) => d.axis === 'loyal')!;
    expect(loyal.founderMean).toBeCloseTo(0.3, 10);
    expect(loyal.byGeneration[0]!.mean).toBeCloseTo(0.3, 10);
    expect(loyal.byGeneration[1]!.mean).toBeCloseTo(0.6, 10);
    expect(loyal.byGeneration[1]!.count).toBe(1);
  });

  it('deterministic: same inputs → deep-equal trees', () => {
    const events = [
      dawn(1),
      lamb('sheep-lamb-1', ['sheep-0', 'sheep-1'], t(0.3, 0.3, 0.2, 0.7), 1, 30),
      dawn(2),
      lamb('sheep-lamb-2', ['sheep-1', 'sheep-2'], t(0.5, 0.5, 0.2, 0.5), 2, 60),
    ];
    expect(buildLineage(founders, events)).toEqual(buildLineage(founders, events));
  });

  it('empty events and empty founders degrade gracefully', () => {
    const tree = buildLineage([], []);
    expect(tree.nodes).toHaveLength(0);
    expect(tree.generations).toBe(1);
    expect(tree.drift.every((d) => d.byGeneration.length === 0)).toBe(true);
  });

  it('temperamentMean: per-axis mean; empty → zeros', () => {
    const mean = temperamentMean([t(0.2, 0.4, 0.6, 0.8), t(0.4, 0.6, 0.8, 1.0)]);
    expect(mean.skittish).toBeCloseTo(0.3, 10);
    expect(mean.curious).toBeCloseTo(0.5, 10);
    expect(mean.leader).toBeCloseTo(0.7, 10);
    expect(mean.loyal).toBeCloseTo(0.9, 10);
    expect(temperamentMean([])).toEqual({ skittish: 0, curious: 0, leader: 0, loyal: 0 });
  });
});
