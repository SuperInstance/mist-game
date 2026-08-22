// ============================================================
// MIST — Asset manifest (art + voice bank): "render once, keep forever"
//
// Owned assets, generated 2026-08-22 in one SDXL-Turbo batch
// (fixed style prefix, seed family base 4242 — see public/art/manifest-art.json;
// renderer: ~/mist-art/render_art.py). Voices: local Piper (en_GB-alan-low)
// + WebAudio synthesis (scripts/gen-bank-sfx.mjs); the same masters live in
// the mist-voice Worker R2 bank (…/bank/<name>.mp3) per the doctrine-cache.
//
// NEXT-PASS TODO (kept additive on purpose — GameScreen render code in
// src/app/page.tsx was mid-flight with the quilt-view lane at wire time):
//   1. Swap emoji tile decorations in GameScreen for TILE_SPRITES images.
//   2. Swap the emoji dog/sheep actors for CHAR sprites (char_mist_*).
//   3. Point elder_bark TTS playback at bankUrl(name) before the Workers AI
//      /tts call (voice becomes free + offline).
// ============================================================

/** mist-voice worker — serves pre-rendered bank assets (R2, immutable). */
export const VOICE_BANK_BASE = 'https://mist-voice.casey-digennaro.workers.dev';

export function bankUrl(name: string): string {
  return `${VOICE_BANK_BASE}/bank/${name}.mp3`;
}

/** Relative art path — works under basePath /mist and the standalone web build. */
export function artUrl(file: string): string {
  return `art/${file}`;
}

/** Character sprites (768², plain mint background, storybook style). */
export const CHAR_ART = {
  mistSit: 'char_mist_sit.png',
  mistRun: 'char_mist_run.png',
  mistBark: 'char_mist_bark.png',
  elderSit: 'char_bark_sit.png',
  elderTeach: 'char_bark_teach.png',
  sheepWooly: 'char_sheep_wooly.png',
  sheepMerino: 'char_sheep_merino.png',
  sheepSuffolk: 'char_sheep_suffolk.png',
  ram: 'char_ram.png',
} as const;

/** World tiles (512², top-down), keyed to CellType in ./types. */
export const TILE_ART = {
  GRASS: 'tile_grass.png', FIELD: 'tile_field.png', WATER: 'tile_water.png',
  TREE: 'tile_tree.png', ROCK: 'tile_rock.png', FENCE: 'tile_fence.png',
  GATE: 'tile_gate.png', BARN: 'tile_barn.png', KENNEL: 'tile_kennel.png',
  FLOWER: 'tile_flower.png', MUSHROOM: 'tile_mushroom.png', CAVE: 'tile_cave.png',
  CRYSTAL: 'tile_crystal.png', CAMPFIRE: 'tile_campfire.png', PATH: 'tile_path.png',
  MOUNTAIN: 'tile_mountain.png', PEN: 'tile_pen.png',
} as const;

/** Hero + world cards + lesson-scene backdrops (896² JPEG). */
export const SCENE_ART = {
  title: 'art/title.jpg', // already wired by the title screen
  hero: 'scene_hero.jpg',
  cardMeadow: 'scene_card_meadow.jpg',
  cardForest: 'scene_card_forest.jpg',
  cardMountain: 'scene_card_mountain.jpg',
  lessonMeadow: 'scene_lesson_meadow.jpg',
  lessonForest: 'scene_lesson_forest.jpg',
  lessonFireside: 'scene_lesson_fireside.jpg',
  lessonSky: 'scene_lesson_sky.jpg',
} as const;

/** Elder Bark voice bank — 20 core teaching lines (Piper en_GB-alan-low). */
export const ELDER_VOICE_LINES = [
  'ebark_welcome', 'ebark_input_output', 'ebark_flocking', 'ebark_noise',
  'ebark_three_rules', 'ebark_emergence', 'ebark_neurons_local', 'ebark_ensembles',
  'ebark_training_intro', 'ebark_training_loop', 'ebark_distillation_elder',
  'ebark_adaptation', 'ebark_neural_meadow', 'ebark_neural_network',
  'ebark_frontier', 'ebark_grand_gathering', 'ebark_patterns',
  'ebark_kennel_lineage', 'ebark_cave_uncertainty', 'ebark_fountain_layers',
] as const;

/** Mist SFX + sheep calls (WebAudio-synth masters; local copy in audio/bank/). */
export const SFX_BANK = {
  mistBark: ['mist_bark_1', 'mist_bark_2', 'mist_bark_3'],
  mistYip: ['mist_yip_1', 'mist_yip_2'],
  sheepBaa: ['sheep_baa_1', 'sheep_baa_2'],
  ramBaa: ['ram_baa'],
  ambient: ['ambient_meadow', 'ambient_forest', 'ambient_mountain', 'ambient_night'],
} as const;

/** Preload the art set so first navigation into game screens is instant. */
export function preloadArt(): void {
  if (typeof window === 'undefined') return;
  for (const f of [...Object.values(CHAR_ART), ...Object.values(TILE_ART)]) {
    const img = new Image();
    img.src = artUrl(f);
  }
}

/** Preload the hero/world cards (heavier JPEGs) after first paint. */
export function preloadScenes(): void {
  if (typeof window === 'undefined') return;
  for (const s of Object.values(SCENE_ART)) {
    const img = new Image();
    img.src = s;
  }
}
