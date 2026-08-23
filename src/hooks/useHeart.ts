'use client';

// useHeart — React binding for the heart runtime.
// Everything the HUD/title/game needs from the relationship layer, derived:
// growth snapshot, companion snapshot + load greeting, delight watcher state.

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { rt } from '@/lib/game/heartRuntime';
import { markHeartSeen, withCampaignDay, heartSeed } from '@/lib/game/heart';
import {
  growthSnapshot,
  type GrowthSnapshot,
} from '@/lib/game/growth';
import {
  chooseCompanion,
  createCompanionState,
  companionSnapshot,
  companionGreeting,
  markSeen,
  retireCompanion,
  COMPANION_RETIRE_DAY,
  type CompanionSnapshot,
} from '@/lib/game/companion';
import { rollTemperament, type SimRng, type Temperament } from '@/lib/game/sim';
import type { HeartSave } from '@/lib/game/heart';

export interface HeartView {
  heart: HeartSave;
  growth: GrowthSnapshot;
  companion: CompanionSnapshot | null;
  /** Her load greeting — computed once per mount when a companion exists. */
  greeting: string | null;
  /** Her temperament-derived kid words (null before she exists). */
  companionTemperamentKidWords: string | null;
}

function subscribe(cb: () => void): () => void {
  return rt().subscribe(cb);
}

function getSnapshot() {
  return rt().get();
}

/**
 * The heart, derived for UI. `levelResults` feeds the growth day fold on
 * every render-when-changed (the engine also folds on completeLevel; both
 * are idempotent + monotonic).
 */
export function useHeart(levelResults?: Record<string, { stars: number }>): HeartView {
  const heart = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  // Fold campaign progress (pure, monotonic — cheap no-op most renders).
  useEffect(() => {
    if (!levelResults) return;
    rt().update((h) => withCampaignDay(h, levelResults));
  }, [levelResults]);

  const growth = useMemo(() => growthSnapshot(heart.campaignDay), [heart.campaignDay]);

  // Bramble's temperament — rolled from the SAME heart seed that chose her,
  // so her kid words are stable for the life of the save.
  const companionTemperament = useMemo(() => {
    if (!heart.companion) return null;
    const rng: SimRng = { state: heartSeed(heart) };
    // Roll the whole founding flock in roll order; index = her flock slot.
    const count = Math.max(heart.companion.flockIndex + 1, 4);
    const rolled: Temperament[] = [];
    for (let i = 0; i < count; i++) rolled.push(rollTemperament(rng, i));
    return rolled[heart.companion.flockIndex] ?? null;
  }, [heart.companion]);

  const companion = useMemo(
    () => (heart.companion ? companionSnapshot(heart.companion, companionTemperament ?? undefined) : null),
    [heart.companion, companionTemperament],
  );

  // The load greeting: computed in an effect (clocks live outside render)
  // once per companion lifetime, then the sighting is stamped so the NEXT
  // load measures absence from now.
  const [greeting, setGreeting] = useState<string | null>(null);
  const hasCompanion = heart.companion !== null;
  useEffect(() => {
    if (!hasCompanion) return;
    const now = Date.now();
    const h0 = rt().get();
    if (!h0.companion) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one greeting per load, by design
    setGreeting(companionGreeting(h0.companion, now).line);
    rt().update((h) => (h.companion ? { ...h, companion: markSeen(h.companion, now) } : h));
  }, [hasCompanion]);

  return { heart, growth, companion, greeting, companionTemperamentKidWords: companion?.kidWords ?? null };
}

/**
 * First Morning's end: one sheep steps forward and chooses Mist.
 * Deterministic from the heart seed — the most curious of the founding flock.
 */
export function chooseCompanionNow(foundingFlockSize = 4): void {
  rt().update((h) => {
    if (h.companion) return h; // she only chooses you once
    const rng: SimRng = { state: heartSeed(h) };
    const temperaments: Temperament[] = [];
    for (let i = 0; i < foundingFlockSize; i++) temperaments.push(rollTemperament(rng, i));
    const chosen = chooseCompanion(heartSeed(h), temperaments);
    const state = createCompanionState(heartSeed(h), chosen.index, 1, Date.now());
    return { ...h, companion: state };
  });
}

/** Old age arrives gently — she retires to the farm meadow. */
export function maybeRetireCompanion(): void {
  rt().update((h) => {
    if (!h.companion) return h;
    return { ...h, companion: retireCompanion(h.companion, Math.max(COMPANION_RETIRE_DAY, h.campaignDay)) };
  });
}

/** Convenience for one-shot UI flags stored on the heart. */
export function useHeartFlag(key: 'endingSeen'): boolean {
  const heart = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return Boolean((heart as unknown as Record<string, unknown>)[key]);
}

export function setHeartFlag(key: 'endingSeen', value: boolean): void {
  rt().update((h) => ({ ...h, [key]: value }) as typeof h);
}

/** Stamp the load time without React (engine-side). */
export { markHeartSeen };
