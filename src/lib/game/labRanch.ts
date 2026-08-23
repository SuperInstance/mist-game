// ═══════════════════════════════════════════════════════════════════════════
// MIST LAB — the ranch under the Lab (the Mellon wing's slow systems)
// ═══════════════════════════════════════════════════════════════════════════
//
// The Lab's deep sim runs fast; the ranch (seasons · land · predators ·
// economy · genetics v2 · herd memory) ticks in lockstep beneath it — one
// ranch step per sim hour, "two sims, one flock" per ranch.ts's doctrine.
// This module owns the LAB's ranch instance at module scope so every Mellon
// view (Ranch tab, Generations) reads the SAME books.
//
//   syncLabRanch(run) → RanchState   create / catch-up / step, deterministic
//
// On first call (or after a run reset — the clock ran backwards) the ranch
// is created from the lab world and FAST-FORWARDED to the sim's current
// hour, replaying the lineage log's lamb events along the way. Same run
// history → byte-identical ranch (clone-and-step purity, no Date.now).
// ═══════════════════════════════════════════════════════════════════════════

import {
  createRanchForWorld, stepRanch,
  type RanchState,
} from './ranch';
import type { SimEvent } from './sim';
import type { LabRun } from './labEngine';

/** The lab's ranch. Module-scoped so panel mounts/unmounts keep the books. */
let ranch: RanchState | null = null;
/** The world it was created for (seed changes → fresh books). */
let ranchWorldId: string | null = null;
/** Safety cap on catch-up: a very long session (5 in-ranch years). */
const MAX_CATCHUP_STEPS = 24 * 7 * 4 * 5;

function totalHours(day: number, hour: number): number {
  return (day - 1) * 24 + hour;
}

/** Lamb events from the lineage log, bucketed by `${day}:${hour}`. */
function bucketLambEvents(run: LabRun): Map<string, SimEvent[]> {
  const buckets = new Map<string, SimEvent[]>();
  for (const ev of run.history) {
    if (ev.kind !== 'lamb' || !ev.id) continue;
    const key = `${ev.day}:${ev.hour}`;
    const synthetic: SimEvent = {
      type: 'lamb-born',
      id: ev.id,
      pos: { x: 0, y: 0 },
      temperament: ev.temperament ?? { skittish: 0.5, curious: 0.5, leader: 0.3, loyal: 0.6 },
      parents: ev.parents ?? undefined,
    };
    const list = buckets.get(key);
    if (list) list.push(synthetic);
    else buckets.set(key, [synthetic]);
  }
  return buckets;
}

function freshRanch(run: LabRun): RanchState {
  ranch = createRanchForWorld(run.world, run.params.seed);
  ranchWorldId = run.world.id;
  return ranch;
}

/**
 * Bring the lab ranch up to the run's current day/hour. Pure-ish: mutates
 * only this module's singleton; deterministic for a given run history.
 */
export function syncLabRanch(run: LabRun): RanchState {
  if (!ranch || ranchWorldId !== run.world.id) freshRanch(run);
  const r = ranch!;

  const target = totalHours(run.sim.dayNight.day, run.sim.dayNight.hour);
  let now = totalHours(r.day, r.hour);
  // Clock ran backwards (run reset) → burn the books and start over.
  if (target < now) {
    freshRanch(run);
    now = totalHours(ranch!.day, ranch!.hour);
  }

  if (target === now) return ranch!;

  const lambs = bucketLambEvents(run);
  const sheep = run.sheep.map((s) => ({
    id: s.id,
    pos: { x: s.x, y: s.y },
    collected: false,
  }));
  const playerPos = { x: run.dog.x, y: run.dog.y };

  let steps = 0;
  let current = ranch!;
  while (totalHours(current.day, current.hour) < target && steps < MAX_CATCHUP_STEPS) {
    const nextTotal = totalHours(current.day, current.hour) + 1;
    const day = Math.floor(nextTotal / 24) + 1;
    const hour = nextTotal % 24;
    const key = `${day}:${hour}`;
    current = stepRanch(current, {
      hour,
      day,
      playerPos,
      sheep,
      simEvents: lambs.get(key),
    });
    steps++;
  }
  ranch = current;
  return current;
}

/** Test hook: drop the singleton so the next sync recreates from scratch. */
export function resetLabRanch(): void {
  ranch = null;
  ranchWorldId = null;
}
