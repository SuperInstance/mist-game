// ═══════════════════════════════════════════════════════════════════════════
// HEART RUNTIME — one beating heart per tab (client-side singleton).
// ═══════════════════════════════════════════════════════════════════════════
//
// The engine (bark fumbles, adult training), the hooks (HUD cards, title
// age line) and the Lab (experiment log) all touch the same heart save.
// This tiny runtime owns the in-memory copy: lazy-load once, update through
// pure functions, persist on every change, notify subscribers (React via
// useSyncExternalStore). Import-safe on the server (nothing loads until a
// getter actually runs in a browser).
//
//   rt()                      → HeartRuntime (get the singleton)
//   rt.get()                  → HeartSave (current)
//   rt.update(fn)             → HeartSave (apply pure fn, save, notify)
//   rt.subscribe(cb)          → unsubscribe
// ═══════════════════════════════════════════════════════════════════════════

import {
  createHeart,
  loadHeart,
  saveHeart,
  type HeartSave,
} from './heart';

export interface HeartRuntime {
  get(): HeartSave;
  update(fn: (h: HeartSave) => HeartSave): HeartSave;
  subscribe(cb: () => void): () => void;
}

let instance: HeartRuntime | null = null;

export function rt(): HeartRuntime {
  if (instance) return instance;

  let current: HeartSave = loadHeart();
  const listeners = new Set<() => void>();

  instance = {
    get: () => current,
    update(fn) {
      const next = fn(current);
      if (next === current) return current;
      current = next;
      saveHeart(current);
      for (const cb of listeners) cb();
      return current;
    },
    subscribe(cb) {
      listeners.add(cb);
      return () => { listeners.delete(cb); };
    },
  };
  return instance;
}

/** Test/SSR escape hatch — re-derive from storage (used by tests). */
export function resetHeartRuntime(): void {
  instance = null;
}

/** Fresh heart for contexts that must not read storage (tests). */
export { createHeart };
