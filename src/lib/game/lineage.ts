// ═══════════════════════════════════════════════════════════════════════════
// MIST LAB — LINEAGE (the Generations view's math)
// ═══════════════════════════════════════════════════════════════════════════
//
// The Lab's heredity-lite, made visible: every dawn can birth a lamb whose
// temperament is a blend of two parents (+ small mutation). This module turns
// a run's event log into a lineage tree with a deterministic layout the
// Generations view draws directly:
//
//   • founders (spawn-time sheep) fill lane 0 in spawn order
//   • lambs land in lane = 1 + max(parent lanes); slots order by birth time
//   • orphans (unknown parents) land in a fresh lane below everything known
//   • drift = per-axis mean temperament by generation (the selective-breeding
//     signal: is the flock drifting toward your goal?)
//
// Pure + deterministic: same founders + events → identical tree. No DOM, no
// React, no Date.now — vitest pins it down.
// ═══════════════════════════════════════════════════════════════════════════

export interface Temperament {
  skittish: number;
  curious: number;
  leader: number;
  loyal: number;
}

/** One logged moment in the flock's history (produced by the lab engine). */
export interface LineageEvent {
  t: number;        // seconds since run start
  day: number;      // 1-based
  hour: number;     // 0..23
  kind: 'dawn' | 'lamb';
  id?: string;                       // lamb sheep id (kind === 'lamb')
  parents?: [string, string] | null; // parent sheep ids (null/unknown → orphan)
  temperament?: Temperament;         // the lamb's rolled temperament
}

export interface LineageNode {
  id: string;
  parents: [string, string] | null;
  temperament: Temperament;
  birth: { day: number; hour: number; t: number } | null; // null for founders
  generation: number; // founders = 0; lamb = 1 + max(parent generations)
  lane: number;       // vertical lane = generation index
  slot: number;       // horizontal slot within its lane, ordered by birth time
  x: number; y: number; // layout coords for rendering (x = slot, y = generation)
}

export interface LineageAxisDrift {
  axis: keyof Temperament;
  founderMean: number;
  byGeneration: Array<{ generation: number; mean: number; count: number }>;
}

export interface LineageTree {
  nodes: LineageNode[];
  links: Array<{ from: string; to: string }>; // parent → child edges (known parents only)
  dawns: number;
  lambs: number;
  generations: number; // max lane + 1 (min 1)
  drift: LineageAxisDrift[];
  aliveIds: string[];  // every id seen, in order added
}

const AXES: Array<keyof Temperament> = ['skittish', 'curious', 'leader', 'loyal'];

/** Mean per axis; empty list → all zeros. */
export function temperamentMean(list: Temperament[]): Temperament {
  if (list.length === 0) return { skittish: 0, curious: 0, leader: 0, loyal: 0 };
  const sum = (axis: keyof Temperament) =>
    list.reduce((acc, t) => acc + t[axis], 0) / list.length;
  return {
    skittish: sum('skittish'),
    curious: sum('curious'),
    leader: sum('leader'),
    loyal: sum('loyal'),
  };
}

function normalizeTemperament(t: Temperament | undefined): Temperament {
  const c = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5);
  return {
    skittish: c(t?.skittish ?? 0.5),
    curious: c(t?.curious ?? 0.5),
    leader: c(t?.leader ?? 0.5),
    loyal: c(t?.loyal ?? 0.5),
  };
}

/**
 * Build the lineage tree. Founders first (spawn order), then lambs in birth
 * order. Deterministic; tolerant of missing parents / unknown ids.
 */
export function buildLineage(
  founders: Array<{ id: string; temperament: Temperament }>,
  events: LineageEvent[],
): LineageTree {
  const nodes: LineageNode[] = [];
  const byId = new Map<string, LineageNode>();
  const laneCounts = new Map<number, number>(); // lane → occupied slots
  const aliveIds: string[] = [];
  const links: Array<{ from: string; to: string }> = [];
  let dawns = 0;
  let lambs = 0;

  const place = (
    id: string,
    temperament: Temperament,
    parents: [string, string] | null,
    generation: number,
    birth: LineageNode['birth'],
  ): LineageNode => {
    const slot = laneCounts.get(generation) ?? 0;
    laneCounts.set(generation, slot + 1);
    const node: LineageNode = {
      id,
      parents,
      temperament: normalizeTemperament(temperament),
      birth,
      generation,
      lane: generation,
      slot,
      x: slot,
      y: generation,
    };
    nodes.push(node);
    byId.set(id, node);
    aliveIds.push(id);
    if (parents) {
      for (const pid of parents) {
        if (byId.has(pid)) links.push({ from: pid, to: id });
      }
    }
    return node;
  };

  // Founders — lane 0, spawn order.
  for (const f of founders) {
    if (byId.has(f.id)) continue; // duplicate founder ids: first wins
    place(f.id, f.temperament, null, 0, null);
  }

  let maxLaneSoFar = 0;
  for (const ev of events) {
    if (ev.kind === 'dawn') {
      dawns += 1;
      continue;
    }
    if (ev.kind !== 'lamb' || !ev.id) continue;
    if (byId.has(ev.id)) continue; // already placed (replayed log) — first wins
    const knownParents = ev.parents && byId.has(ev.parents[0]) && byId.has(ev.parents[1])
      ? ev.parents
      : null;
    const generation = knownParents
      ? 1 + Math.max(byId.get(knownParents[0])!.lane, byId.get(knownParents[1])!.lane)
      : maxLaneSoFar + 1; // orphan → fresh lane below everything known
    maxLaneSoFar = Math.max(maxLaneSoFar, generation);
    place(ev.id, ev.temperament ?? { skittish: 0.5, curious: 0.5, leader: 0.3, loyal: 0.6 }, knownParents, generation, {
      day: ev.day,
      hour: ev.hour,
      t: ev.t,
    });
    lambs += 1;
  }

  const generations = (Math.max(-1, ...nodes.map((n) => n.lane)) + 1) || 1;

  // Drift: per-axis founder mean + per-generation means (every lane with ≥1 node).
  const founderTemps = nodes.filter((n) => n.lane === 0).map((n) => n.temperament);
  const founderMeanT = temperamentMean(founderTemps);
  const drift: LineageAxisDrift[] = AXES.map((axis) => ({
    axis,
    founderMean: founderMeanT[axis],
    byGeneration: Array.from({ length: generations }, (_, gen) => {
      const laneNodes = nodes.filter((n) => n.lane === gen);
      return {
        generation: gen,
        mean: laneNodes.length
          ? laneNodes.reduce((acc, n) => acc + n.temperament[axis], 0) / laneNodes.length
          : 0,
        count: laneNodes.length,
      };
    }).filter((g) => g.count > 0),
  }));

  return { nodes, links, dawns, lambs, generations, drift, aliveIds };
}
