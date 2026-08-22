# MIST web port — sources

Vanilla TypeScript sources for the standalone static build in `../web/`.

## Build

```bash
cd /home/eileen/projects/mist-game
npx --yes esbuild web-src/main.ts --bundle --format=iife --target=es2020 --charset=utf8 \
  --alias:zustand="$PWD/web-src/shims/zustand.ts" --outfile=web/app.js
```

(`--charset=utf8` keeps content strings as literal UTF-8 — e.g. "Input →
Output" — instead of `\uXXXX` escapes, so the bundle stays greppable.
`index.html` declares `<meta charset="UTF-8">`, so this is safe.
`--alias:zustand=…` points the engine's `import { create } from 'zustand'`
at `web-src/shims/zustand.ts`, which re-exports zustand's **vanilla**
`createStore` — otherwise the React-bound entry point (and all of React)
gets bundled in, even though the engine only ever uses the vanilla API.)

The output `web/app.js` is committed; `web/index.html` + `web/style.css` are
hand-written. Everything works over `file://` (classic `<script>`, no modules).

## Where the game logic lives

There is **one copy of game logic**: these sources import the real engine
directly from `../src/lib/mist/` (`engine.ts`, `levels.ts`, `skills.ts`,
`collections.ts`, `daily.ts`, `procedural.ts`, `flocking.ts`, `save.ts`,
`types.ts`). All of those modules turned out to be pure TS + zustand (vanilla
`create`, no React, no `@/` alias, no `fetch`), so **no patched copies were
needed**. One shim was required: `web-src/shims/zustand.ts` (mapped via
esbuild `--alias`) swaps the React-bound `zustand` entry for the vanilla
`createStore`, since the engine only uses `getState`/`setState`/`subscribe`.

Legacy content also imported directly:

- `../src/lib/game/teachings.ts` — the AI-concept teachings shown in the
  Teachings Codex screen (grouped by world: farm/forest/village/mountain/
  meadow/lake/ruins/sky).
- `../src/lib/game/discoveries.ts` — legacy discovery names shown per world.
- `../src/lib/game/audio.ts` — tiny WebAudio bleeps (bark / discover /
  complete / level-up). No assets, created lazily on first user gesture.

## Files

- `main.ts` — entry: store boot, screen router, rAF game loop
  (`updateGame(dt)` → DOM update), keyboard (WASD/arrows/Space/E/Q/Esc),
  mobile D-pad merge logic (mirrors `page.tsx`), action dispatch via
  `data-action` attributes, save-writing settings, audio hooks.
- `screens.ts` — HTML-string renderers for title, level select, level
  complete, skill tree, collection book, daily challenge, settings, farm,
  plus the shared dialog markup.
- `gameview.ts` — the live game screen: tile grid (built once per level),
  dog/sheep/collectible elements updated per frame, particles, weather
  overlays, HUD, tutorial toast, discovery toast, pause overlay.
- `sandbox.ts` — Sandbox Lab with its own rAF loop driving the real
  `updateFlocking` boids; sliders write through `setSandboxParam`.
- `teachings.ts` — the Teachings Codex screen.
- `util.ts` — escaping/formatting helpers.

## Notes / simplifications

- Persistence is unchanged: `src/lib/mist/save.ts` uses localStorage key
  `mist_save_data`; the web build adds no network anything.
- The Teachings Codex is a UI-only screen (not part of the store's
  `GameScreen` union); the router overlays it and returns to the previous
  screen.
- Camera: `page.tsx` scales the whole world to fit the viewport; the port
  does the same (no scrolling camera existed to port).
- `page.tsx` renders fog only as fog *tiles*; the unused `fogRadius`
  constraint behaves the same here (i.e. not rendered as radius fog).
