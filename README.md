# MIST — Tale of a Sheepdog Puppy 🐕🐑

A cozy browser game that teaches kids **how machines learn**. You play a young
sheepdog puppy herding a flock through misty meadows — and every mechanic *is*
an AI concept made playable. Sheep are data points, barking is an algorithm's
influence function, and flocking is emergence you can watch happen.

Built with **Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui ·
Zustand · Prisma (SQLite)**. No canvas engine — the whole world is rendered with
DOM tiles, emoji sprites, and Framer Motion.

## Quick Start

```bash
npm install        # or: bun install
cp .env.example .env   # DATABASE_URL for Prisma (SQLite file)
npx prisma db push     # create the local SQLite database (legacy save API)
npm run dev            # http://localhost:3000
```

Other useful scripts:

| Script | What it does |
|---|---|
| `npm run build` | Production build (standalone output) |
| `npm start` | Serve the standalone production build (uses `bun`) |
| `npm run lint` | ESLint (Next core-web-vitals + typescript rules) |
| `npm run db:push` | Push Prisma schema to SQLite (`--accept-data-loss`) |
| `npm run db:generate` | Regenerate the Prisma client |

Player progress for the live game is stored in `localStorage`; the Prisma/SQLite
layer backs a legacy server-side save API (`/api/save`, `/api/load`).

## Play It in the Browser — No Install

**`web/` is a standalone, zero-dependency build of the whole game.** Open
`web/index.html` directly (double-click — it works over `file://`), or serve the
folder with any static server. No Node, no database, no network: the real
engine from `src/lib/mist/` is bundled as-is, progress persists in
`localStorage`, and the legacy teachings live on in a **Teachings Codex**
screen. Sources are in `web-src/` (vanilla TypeScript, esbuild-bundled — see
`web-src/README.md`).

> Live: [mist-game.pages.dev](https://mist-game.pages.dev/)

## What You Do

- **Herd levels** — 12 story levels across 4 ranks (*Apprentice Pup → Elder
  Guardian*), following a spiral curriculum: Input→Output, Patterns in Data,
  Noise, Simple Rules→Complex Behavior, Local Information, Diversity, Training,
  Knowledge Distillation, Model Adaptation, Neural Networks, The AI Frontier,
  and finally Ensemble Methods (the Grand Gathering with all 12 sheep breeds).
- **Bark with intent** — sheep flee from barks; Guide/Scatter/Calm barks and
  abilities (Dash, Howl, Tunnel, Super Sense, Rally) unlock via the skill tree.
- **Daily challenges** — deterministic, seeded by the date, with special rules
  (fast sheep, fog, mirrored controls…) and streak rewards.
- **Collect** — stickers, concept pages, a breed catalog where every sheep breed
  maps to an AI idea (Valais → CNNs, Jacob → multi-class classification…).
- **Sandbox Lab** — tweak boids parameters (separation/alignment/cohesion) live
  and watch emergent flocking behavior change. The AI lesson in miniature.
- **Parent Layer** — every level ships an explanation for grown-ups: what the
  child just did, the real AI connection, and a "try at home" prompt.

## Two Game Systems in `src/lib/`

The repo contains two generations of the game engine:

| | `src/lib/mist/` (live) | `src/lib/game/` (legacy) |
|---|---|---|
| Status | Powers the UI (`src/app/page.tsx`) | Original prototype; not wired into the UI, kept as reference |
| Gameplay | Level-based herding: boids flocking, stamina, abilities, stars, ranks | Free-roam grid exploration of 8 hand-built worlds (farm, forest, village, mountain, meadow, lake, ruins, sky) |
| Teaching | Spiral curriculum of 12 AI concepts + Parent Layer | Teachings & discoveries triggered by walking on tiles |
| Progression | Skill tree, daily challenges, collections, farm upgrades — saved to `localStorage` | XP, stickers, quests — saved via Prisma `GameSave` model and the `/api/save`·`/api/load` routes |
| Simulation | `flocking.ts` (boids with personalities), `procedural.ts` (seeded terrain) | `engine.ts` (fog-of-war, day/night, pathfinding), `worlds.ts` (ASCII-map worlds) |

### `src/lib/mist/` — the live engine

- `engine.ts` — Zustand store: game loop, input, level flow, win/lose logic
- `types.ts` — all game types/enums (tiles, entities, skills, saves…)
- `levels.ts` — the 12-level curriculum with dialogs and parent content
- `procedural.ts` — seeded terrain, sheep/collectible/obstacle spawning
- `flocking.ts` — the boids simulation (the AI concept, made playable)
- `skills.ts`, `collections.ts`, `daily.ts`, `save.ts` — progression systems

### `src/lib/game/` — the legacy prototype

An earlier top-down farm-exploration engine (`engine.ts`, `worlds.ts`,
`teachings.ts`, `discoveries.ts`, `quests.ts`, `stickers.ts`, `audio.ts`,
`store.ts`). It still typechecks and compiles, and the Prisma schema +
save/load API routes belong to it. Feel free to study it — or reuse its
world-building and audio ideas in the live game.

## Project Layout

```
src/
├── app/            # Next.js App Router: the single-page game + API routes
├── components/ui/  # shadcn/ui components (vendored)
├── hooks/          # use-mobile, use-toast
└── lib/
    ├── mist/       # LIVE game engine (see above)
    ├── game/       # legacy prototype engine
    ├── db.ts       # Prisma client singleton
    └── utils.ts    # cn() helper
prisma/schema.prisma # GameSave model (legacy save API)
web/                # STANDALONE static build — open web/index.html, play
web-src/            # vanilla TS sources for the web build (esbuild)
```

## Notes

- Runs fully client-side; the Prisma-backed API routes are only used by the
  legacy save system and need `prisma db push` before first use.
- Kid-first design: no external accounts, no network calls, no analytics.

## Provenance & License

Built by the captain's other agents — multiple AI crews working in parallel on
the engine, content, and this standalone web port. MIT licensed (see
`LICENSE`).
