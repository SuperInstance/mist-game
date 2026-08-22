'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useMistStore } from '@/lib/mist/engine';
import { LEVELS, isLevelUnlocked, getLevelsForRank } from '@/lib/mist/levels';
import { canUnlockSkill, getSkillsForRank } from '@/lib/mist/skills';
import { ALL_STICKERS, ALL_DISCOVERIES, BREED_INFO, ALL_FARM_UPGRADES, getCollectionProgress } from '@/lib/mist/collections';
import { generateDailyChallenge } from '@/lib/mist/daily';
import { RANK_ORDER, RANK_COLORS, RANK_LABELS, TileType, TileVariant, Weather, TILE_SIZE, StickerRarity, SeededRNG, SheepBreed, SheepEntity, FarmUpgrade, Direction } from '@/lib/mist/types';
import { spawnSheep, generateTerrain } from '@/lib/mist/procedural';
import { DEFAULT_FLOCKING, updateFlocking } from '@/lib/mist/flocking';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useGameAudio } from '@/hooks/useGameAudio';
import { getVoiceState, onVoiceState } from '@/lib/mist/audio';
import { startQuiltTicker, stopQuiltTicker } from '@/lib/mist/quiltTicker';
import QuiltOverlay from '@/components/quilt/QuiltOverlay';
// Storybook GUI (Aug 2026 overhaul)
import CameraStage from '@/components/mist/CameraStage';
import TouchControls from '@/components/mist/TouchControls';
import { ConfettiBurst, QuestBanner } from '@/components/mist/Celebration';
import StorybookDialog from '@/components/mist/StorybookDialog';
import HudTop from '@/components/mist/HudTop';
import QuestCard from '@/components/mist/QuestCard';
import MistStatus from '@/components/mist/MistStatus';
import MistTitleScreen from '@/components/mist/TitleScreen';
import { STORY, paperPanel, paperButton, honeyButton, FONT_STORY } from '@/components/mist/tokens';

// ============================================================
// TILE COLORS — Rich voxel-style palette
// ============================================================
const TILE_COLORS: Record<string, Record<string, string>> = {
  grass:       { a: '#7CB342', b: '#8BC34A', c: '#6DA832', d: '#9CCC65' },
  tall_grass:  { a: '#558B2F', b: '#689F38', c: '#4A7D28', d: '#7CB342' },
  dirt:        { a: '#A1887F', b: '#BCAAA4', c: '#8D6E63', d: '#D7CCC8' },
  stone:       { a: '#9E9E9E', b: '#BDBDBD', c: '#757575', d: '#E0E0E0' },
  water:       { a: '#42A5F5', b: '#64B5F6', c: '#1E88E5', d: '#90CAF9' },
  flowers:     { a: '#7CB342', b: '#8BC34A', c: '#F06292', d: '#FFD54F' },
  mud:         { a: '#795548', b: '#8D6E63', c: '#6D4C41', d: '#A1887F' },
  fence:       { a: '#8D6E63', b: '#A1887F', c: '#6D4C41', d: '#795548' },
  gate:        { a: '#A1887F', b: '#BCAAA4', c: '#8D6E63', d: '#D7CCC8' },
  pen_floor:   { a: '#D7CCC8', b: '#BCAAA4', c: '#A1887F', d: '#EFEBE9' },
  bush:        { a: '#388E3C', b: '#4CAF50', c: '#2E7D32', d: '#66BB6A' },
  tree:        { a: '#2E7D32', b: '#388E3C', c: '#1B5E20', d: '#4CAF50' },
  rock:        { a: '#616161', b: '#757575', c: '#424242', d: '#9E9E9E' },
  fog:         { a: '#CFD8DC', b: '#B0BEC5', c: '#ECEFF1', d: '#90A4AE' },
  ice:         { a: '#B3E5FC', b: '#E1F5FE', c: '#81D4FA', d: '#E0F7FA' },
  sand:        { a: '#FFE0B2', b: '#FFCC80', c: '#FFB74D', d: '#FFF3E0' },
  clover:      { a: '#66BB6A', b: '#81C784', c: '#4CAF50', d: '#A5D6A7' },
  path:        { a: '#BCAAA4', b: '#D7CCC8', c: '#A1887F', d: '#EFEBE9' },
};

// Weather overlays — storybook skies (soft sages & dusks, no default blues)
const WEATHER_BG: Record<string, string> = {
  clear: 'linear-gradient(180deg, #CFE3D8 0%, #E9F0E2 60%, #F4EEDD 100%)',
  cloudy: 'linear-gradient(180deg, #C2CCC2 0%, #DDE2D5 60%, #EFEAD8 100%)',
  rainy: 'linear-gradient(180deg, #9FADA8 0%, #C3CCC2 60%, #DFDCCE 100%)',
  foggy: 'linear-gradient(180deg, #D8DCD4 0%, #E8E9E0 60%, #F2EFE3 100%)',
  snowy: 'linear-gradient(180deg, #DCE6E6 0%, #EDF1EC 60%, #F7F3E8 100%)',
  windy: 'linear-gradient(180deg, #CFE0D8 0%, #E6EEDF 60%, #F3EEDC 100%)',
  golden: 'linear-gradient(180deg, #F2D9A8 0%, #F6E5BE 55%, #F4ECD2 100%)',
  starry: 'linear-gradient(180deg, #22303C 0%, #2E4148 55%, #3E534D 100%)',
};

// ============================================================
// MAIN GAME COMPONENT
// ============================================================
export default function MistGame() {
  const store = useMistStore();
  const animRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const [isClient, setIsClient] = useState(false);
  const [mobileDir, setMobileDir] = useState<string>('none');
  const lastMobileDirRef = useRef<Direction>('none');

  // Init on mount
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- canonical hydration guard for client-only game
    setIsClient(true);
    store.init();
  }, []);

  // Sensory director — plays barks, steps, ambients & Elder Bark's voice
  useGameAudio();

  // Game loop
  useEffect(() => {
    if (store.screen !== 'game' || store.isPaused || store.isComplete) {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      return;
    }

    const loop = (time: number) => {
      if (lastTimeRef.current === 0) lastTimeRef.current = time;
      const dt = Math.min((time - lastTimeRef.current) / 1000, 0.05); // Cap at 50ms
      lastTimeRef.current = time;

      // Combine keyboard + mobile input. Touch release must CLEAR the last
      // touch direction (otherwise the dog keeps walking forever) — but never
      // override a keyboard direction that is still being held.
      const state = useMistStore.getState();
      if (mobileDir !== 'none') {
        if (state.input.direction !== mobileDir) {
          useMistStore.setState({ input: { ...state.input, direction: mobileDir as Direction } });
        }
        lastMobileDirRef.current = mobileDir as Direction;
      } else if (lastMobileDirRef.current !== 'none') {
        if (state.input.direction === lastMobileDirRef.current) {
          useMistStore.setState({ input: { ...state.input, direction: 'none' } });
        }
        lastMobileDirRef.current = 'none';
      }

      state.updateGame(dt);
      // Publish Mist's position for the smooth camera (CameraStage reads this
      // each frame — keeps camera motion off the React render path).
      const after = useMistStore.getState();
      if (after.dog) {
        (window as unknown as { __mistDogPos?: { x: number; y: number } }).__mistDogPos = { x: after.dog.pos.x, y: after.dog.pos.y };
      }
      animRef.current = requestAnimationFrame(loop);
    };

    lastTimeRef.current = 0;
    animRef.current = requestAnimationFrame(loop);
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [store.screen, store.isPaused, store.isComplete, mobileDir]);

  // Quilt View ticker — feed the live sheet while a level runs (the game
  // keeps running while the quilt overlay is open; that's the whole point).
  useEffect(() => {
    if (store.screen === 'game' && !store.isComplete) startQuiltTicker();
    else stopQuiltTicker();
    return () => stopQuiltTicker();
  }, [store.screen, store.isComplete]);

  // Keyboard handlers
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'W', 'A', 'S', 'D', ' ', 'Escape', 'e', 'E', 'q', 'Q'].includes(e.key)) {
        e.preventDefault();
      }
      store.handleKeyDown(e.key);
    };
    const up = (e: KeyboardEvent) => store.handleKeyUp(e.key);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [store.screen]);

  if (!isClient) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: `linear-gradient(180deg, ${STORY.pineDeep} 0%, ${STORY.pine} 60%, ${STORY.meadow} 100%)` }}>
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center"
        >
          <div className="text-6xl mb-4 gentle-bob inline-block">🐕</div>
          <h1 className="text-4xl font-bold logotype-woodblock">MIST</h1>
          <p style={{ color: STORY.paperDeep }} className="mt-2 italic text-lg font-story">Loading the meadow…</p>
        </motion.div>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <div className="min-h-screen flex flex-col bg-background select-none overflow-hidden">
        <AnimatePresence mode="wait">
          {store.screen === 'title' && <MistTitleScreen key="title" />}
          {store.screen === 'level_select' && <LevelSelectScreen key="levels" />}
          {store.screen === 'game' && <GameScreen key="game" setMobileDir={setMobileDir} />}
          {store.screen === 'level_complete' && <LevelCompleteScreen key="complete" />}
          {store.screen === 'skill_tree' && <SkillTreeScreen key="skills" />}
          {store.screen === 'collection_book' && <CollectionScreen key="collection" />}
          {store.screen === 'daily_challenge' && <DailyChallengeScreen key="daily" />}
          {store.screen === 'sandbox' && <SandboxScreen key="sandbox" />}
          {store.screen === 'settings' && <SettingsScreen key="settings" />}
          {store.screen === 'farm' && <FarmScreen key="farm" />}
        </AnimatePresence>
        <QuiltOverlay
          open={store.quiltView}
          onClose={() => store.setQuiltView(false)}
          onPauseGame={(paused) => useMistStore.setState({ isPaused: paused })}
        />
      </div>
    </TooltipProvider>
  );
}

// ============================================================
// LEVEL SELECT SCREEN
// ============================================================
function LevelSelectScreen() {
  const { setScreen, saveData } = useMistStore();

  return (
    <motion.div
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="flex-1 p-4 sm:p-6 overflow-y-auto"
      style={{ background: 'linear-gradient(180deg, #FBF6EA 0%, #F1E7D0 100%)' }}
    >
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" onClick={() => setScreen('title')} className="hover:bg-black/5" style={{ color: STORY.ink }}>
            ← Back
          </Button>
          <h2 className="text-2xl font-story font-semibold flex-1" style={{ color: STORY.ink }}>Select Level</h2>
          <Badge style={{ backgroundColor: RANK_COLORS[saveData.currentRank] }} className="text-white">
            {RANK_LABELS[saveData.currentRank]}
          </Badge>
        </div>

        {/* Rank sections */}
        {RANK_ORDER.map(rank => {
          const levels = getLevelsForRank(rank);
          return (
            <div key={rank} className="mb-6">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: RANK_COLORS[rank] }} />
                <h3 className="text-lg font-story font-semibold capitalize" style={{ color: STORY.ink }}>{rank}</h3>
                <span className="text-sm" style={{ color: STORY.inkSoft }}>
                  {levels.filter(l => (saveData.levelResults[l.id]?.stars ?? 0) >= 1).length}/{levels.length} completed
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {levels.map(level => {
                  const result = saveData.levelResults[level.id];
                  const stars = result?.stars ?? 0;
                  const unlocked = isLevelUnlocked(level.id, saveData.levelResults);
                  const bestTime = result?.time;

                  return (
                    <motion.div key={level.id} whileHover={{ scale: unlocked ? 1.03 : 1 }} whileTap={{ scale: unlocked ? 0.97 : 1 }}>
                      <Card
                        className={`${unlocked ? 'cursor-pointer hover:shadow-lg' : 'opacity-50'} transition-all`}
                        style={{ backgroundColor: unlocked ? STORY.paper : 'rgba(46,36,26,0.08)', border: `1px solid ${STORY.paperEdge}` }}
                        onClick={() => unlocked && useMistStore.getState().startLevel(level.id)}
                      >
                        <CardContent className="p-3">
                          <div className="flex justify-between items-start">
                            <div>
                              <p className="font-story font-semibold text-sm" style={{ color: STORY.ink }}>{level.name}</p>
                              <p className="text-xs mt-0.5" style={{ color: STORY.inkSoft }}>{level.subtitle}</p>
                            </div>
                            {!unlocked && <span className="text-2xl">🔒</span>}
                          </div>
                          <div className="mt-2 flex items-center gap-2">
                            <div className="flex gap-0.5">
                              {[1, 2, 3].map(s => (
                                <span key={s} className={`text-sm ${s <= stars ? '' : 'opacity-30'}`} style={{ color: s <= stars ? STORY.honeyDeep : STORY.inkSoft }}>★</span>
                              ))}
                            </div>
                            {bestTime != null && (
                              <span className="text-xs ml-auto" style={{ color: STORY.inkSoft }}>{bestTime.toFixed(1)}s</span>
                            )}
                          </div>
                          {result?.discoveriesFound > 0 && (
                            <p className="text-xs mt-1" style={{ color: STORY.inkFaint }}>{result.discoveriesFound} discoveries</p>
                          )}
                        </CardContent>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}

// GAME SCREEN — The actual gameplay
// ============================================================
function GameScreen({ setMobileDir }: { setMobileDir: (d: string) => void }) {
  const store = useMistStore();
  const { grid, gridWidth, gridHeight, dog, sheep, collectibles, particles,
    sheepInPen, totalSheep, isPaused,
    currentLevel, currentDialog, weather, activeTutorial, discoveriesThisLevel, isComplete } = store;

  // Pen-in celebration staging — banner + confetti whenever a sheep lands
  const prevPennedRef = useRef(0);
  const [celebration, setCelebration] = useState<{ title: string; subtitle?: string; id: number } | null>(null);
  useEffect(() => {
    if (sheepInPen > prevPennedRef.current && !isComplete) {
      const allIn = sheepInPen >= totalSheep;
      setCelebration({
        id: Date.now(),
        title: allIn ? 'Every sheep is home!' : 'Sheep penned!',
        subtitle: allIn ? undefined : `${sheepInPen} of ${totalSheep} in the pen`,
      });
    }
    prevPennedRef.current = sheepInPen;
  }, [sheepInPen, totalSheep, isComplete]);
  useEffect(() => {
    if (!celebration) return;
    const t = setTimeout(() => setCelebration(null), 1800);
    return () => clearTimeout(t);
  }, [celebration]);

  if (!grid.length || !dog || !currentLevel) {
    return (
      <div className="flex-1 flex items-center justify-center" style={{ color: STORY.inkSoft }}>
        <span className="font-story italic text-lg">Unrolling the meadow map…</span>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex-1 flex flex-col relative overflow-hidden"
      style={{ background: WEATHER_BG[weather.current] ?? WEATHER_BG.clear }}
    >
      {/* Storybook HUD */}
      <div className="absolute top-0 left-0 right-0 z-20">
        <HudTop />
      </div>

      {/* Quest card — objective checklist (right side, below HUD) */}
      <div className="absolute top-16 sm:top-20 right-2 z-20 w-[188px] hidden sm:block">
        <QuestCard />
      </div>
      {/* Compact quest toggle for phones */}
      <div className="sm:hidden absolute top-16 right-2 z-20">
        <details className="group">
          <summary
            className="list-none cursor-pointer select-none flex items-center justify-center"
            style={{ ...paperButton, width: 44, height: 44, borderRadius: 14, fontSize: 18 }}
            aria-label="Toggle quest card"
          >
            📜
          </summary>
          <div className="mt-1 w-[188px]"><QuestCard /></div>
        </details>
      </div>

      {/* Game board — smooth camera centers on Mist */}
      <CameraStage gridWidth={gridWidth} gridHeight={gridHeight}>
        <div className="relative" style={{ width: gridWidth * TILE_SIZE, height: gridHeight * TILE_SIZE }}>
          {/* Terrain tiles */}
          {grid.map((row, y) => row.map((tile, x) => {
            const colors = TILE_COLORS[tile.type] ?? TILE_COLORS.grass;
            const color = colors[tile.variant] ?? colors.a;
            const isWater = tile.type === TileType.Water;
            const isPenFloor = tile.type === TileType.PenFloor;
            return (
              <div
                key={`${x}-${y}`}
                className="absolute border border-black/5"
                style={{
                  left: x * TILE_SIZE,
                  top: y * TILE_SIZE,
                  width: TILE_SIZE,
                  height: TILE_SIZE,
                  backgroundColor: color,
                  backgroundImage: isWater ? 'linear-gradient(90deg, rgba(255,255,255,0.3) 0%, transparent 50%, rgba(255,255,255,0.3) 100%)' : undefined,
                  backgroundSize: isWater ? '20px 100%' : undefined,
                  backgroundPosition: isWater ? '0 0' : undefined,
                  animation: isWater ? 'mist-water-shimmer 4s linear infinite' : undefined,
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.15), inset 0 -2px 4px rgba(0,0,0,0.15)',
                  transform: `translateY(${-tile.elevation * 2}px)`,
                  zIndex: tile.elevation,
                  border: isPenFloor ? '1px dashed rgba(255,255,255,0.3)' : undefined,
                }}
              >
                {/* Tile decorations */}
                {tile.type === TileType.Tree && (
                  <div className="absolute inset-0 flex items-center justify-center text-lg" style={{ zIndex: tile.elevation + 1 }}>🌲</div>
                )}
                {tile.type === TileType.Bush && (
                  <div className="absolute inset-0 flex items-center justify-center text-sm" style={{ zIndex: tile.elevation + 1 }}>🌿</div>
                )}
                {tile.type === TileType.Rock && (
                  <div className="absolute inset-0 flex items-center justify-center text-sm" style={{ zIndex: tile.elevation + 1 }}>🪨</div>
                )}
                {tile.type === TileType.Water && (
                  <div className="absolute inset-0 flex items-center justify-center animate-pulse text-xs" style={{ zIndex: tile.elevation + 1 }}>〰</div>
                )}
                {tile.type === TileType.Flowers && tile.variant === 'c' && (
                  <div className="absolute inset-0 flex items-center justify-center text-xs" style={{ zIndex: tile.elevation + 1 }}>🌸</div>
                )}
                {tile.type === TileType.Fence && (
                  <div className="absolute inset-0" style={{ zIndex: tile.elevation + 1 }}>
                    {/* Top wood rail */}
                    <div className="absolute top-2 left-0 right-0 h-1.5" style={{
                      background: 'linear-gradient(180deg, #8B7355 0%, #654321 100%)',
                      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2), inset 0 -1px 2px rgba(0,0,0,0.3)',
                    }} />
                    {/* Bottom wood rail */}
                    <div className="absolute bottom-2 left-0 right-0 h-1.5" style={{
                      background: 'linear-gradient(180deg, #8B7355 0%, #654321 100%)',
                      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2), inset 0 -1px 2px rgba(0,0,0,0.3)',
                    }} />
                  </div>
                )}
                {tile.type === TileType.Gate && (
                  <div className="absolute inset-0 border-2 border-amber-600 rounded-sm flex items-center justify-center text-[8px] text-amber-800">GATE</div>
                )}
                {tile.type === TileType.Fog && (
                  <div className="absolute inset-0 bg-white/30 animate-pulse rounded" />
                )}
                {tile.type === TileType.Ice && (
                  <div className="absolute inset-0 bg-blue-200/40 rounded" />
                )}
              </div>
            );
          }))}

          {/* Collectibles */}
          {collectibles.filter(c => !c.discovered).map(c => (
            <motion.div
              key={c.id}
              className="absolute z-10"
              style={{ left: c.pos.x * TILE_SIZE, top: c.pos.y * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE }}
              animate={{ y: [0, -4, 0], scale: [1, 1.1, 1] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              <div className="w-full h-full flex items-center justify-center text-lg" style={{ filter: 'drop-shadow(0 0 6px rgba(255,220,100,0.8))' }}>
                {c.collectibleType === 'concept_page' ? '📜' : c.collectibleType === 'sticker' ? '⭐' : c.collectibleType === 'sheep_catalog' ? '📋' : c.collectibleType === 'lore_page' ? '📖' : c.collectibleType === 'farm_upgrade' ? '🏠' : '🔮'}
              </div>
              {/* Sparkle effect */}
              <div className="absolute inset-0 flex items-center justify-center">
                <motion.div animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.2, 0.8] }} transition={{ duration: 1.5, repeat: Infinity }}>
                  <span className="text-yellow-300 text-xs">✦</span>
                </motion.div>
              </div>
            </motion.div>
          ))}

          {/* Sheep */}
          {sheep.filter(s => !s.isInPen && !s.isLost).map(s => (
            <div
              key={s.id}
              className="absolute z-20 transition-all duration-100 ease-out"
              style={{
                left: s.pos.x * TILE_SIZE + 4,
                top: s.pos.y * TILE_SIZE + 4,
                width: TILE_SIZE - 8,
                height: TILE_SIZE - 8,
              }}
            >
              {/* Shadow beneath */}
              <div className="absolute left-1/2 -translate-x-1/2 -bottom-2 w-8 h-1.5 rounded-full" style={{
                backgroundColor: 'rgba(0,0,0,0.2)',
                filter: 'blur(2px)',
              }} />

              {/* Wool body - fluffy cloud effect */}
              <div className="w-full h-full relative flex items-center justify-center" style={{
                backgroundColor: s.color,
                borderRadius: '50%',
                boxShadow: `
                  -4px -4px 0 ${s.color}66,
                  4px -4px 0 ${s.color}66,
                  -6px 0 0 ${s.color}66,
                  6px 0 0 ${s.color}66,
                  0 4px 0 rgba(0,0,0,0.15),
                  inset -2px -2px 4px rgba(0,0,0,0.2)
                `,
              }}>
                {/* Face dot */}
                <div className="absolute w-1.5 h-1.5 rounded-full" style={{
                  backgroundColor: '#666',
                  [s.facing === 'down' ? 'bottom' : s.facing === 'up' ? 'top' : s.facing === 'left' ? 'left' : 'right']: '3px',
                  [s.facing === 'down' || s.facing === 'up' ? 'left' : 'top']: '50%',
                  transform: s.facing === 'down' || s.facing === 'up' ? 'translateX(-50%)' : 'translateY(-50%)',
                }} />
              </div>

              {/* Happiness indicator */}
              {s.happiness < 30 && (
                <motion.div animate={{ y: [0, -3, 0] }} transition={{ duration: 1, repeat: Infinity }}
                  className="absolute -top-2 right-0 text-xs z-10">😟</motion.div>
              )}
              {s.personality === 'stubborn' && (
                <div className="absolute -top-1 left-0 text-[8px] z-10">😤</div>
              )}
            </div>
          ))}

          {/* Dog (player) */}
          <div
            className="absolute z-30 transition-all duration-100 ease-out"
            style={{
              left: dog.pos.x * TILE_SIZE,
              top: dog.pos.y * TILE_SIZE,
              width: TILE_SIZE,
              height: TILE_SIZE,
            }}
          >
            <motion.div
              animate={dog.isBarking ? { scale: [1, 1.2, 1] } : dog.isMoving ? { y: [0, -2.5, 0] } : { y: 0 }}
              transition={dog.isBarking ? { duration: 0.15 } : { duration: 0.32, repeat: dog.isMoving ? Infinity : 0, ease: 'easeInOut' }}
              className="w-full h-full relative flex items-center justify-center"
            >
              {/* Shadow beneath dog */}
              <div className="absolute left-1/2 -translate-x-1/2 bottom-1 w-9 h-1.5 rounded-full" style={{
                backgroundColor: 'rgba(0,0,0,0.2)',
                filter: 'blur(2px)',
                zIndex: -1,
              }} />

              {/* Dog body container */}
              <div className="relative" style={{ width: 40, height: 40 }}>
                {/* Left ear */}
                <div className="absolute -top-1" style={{
                  left: dog.facing === 'left' ? '2px' : '6px',
                  width: '6px',
                  height: '8px',
                  backgroundColor: '#8B4513',
                  borderRadius: '50% 50% 40% 40%',
                  transform: dog.facing === 'left' ? 'rotate(-25deg)' : 'rotate(-45deg)',
                  zIndex: 5,
                }} />

                {/* Right ear */}
                <div className="absolute -top-1" style={{
                  right: dog.facing === 'left' ? '6px' : '2px',
                  width: '6px',
                  height: '8px',
                  backgroundColor: '#8B4513',
                  borderRadius: '50% 50% 40% 40%',
                  transform: dog.facing === 'left' ? 'rotate(45deg)' : 'rotate(25deg)',
                  zIndex: 5,
                }} />

                {/* Main body */}
                <div className="w-full h-full rounded-full flex items-center justify-center relative" style={{
                  background: 'linear-gradient(135deg, #D4A574 0%, #A0826D 100%)',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.3), inset -2px -2px 4px rgba(0,0,0,0.2)',
                  zIndex: 10,
                }}>
                  {/* White chest patch */}
                  <div className="absolute rounded-full" style={{
                    width: '14px',
                    height: '16px',
                    backgroundColor: 'white',
                    opacity: 0.7,
                    bottom: '4px',
                    boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.1)',
                  }} />

                  {/* Nose dot */}
                  <div className="absolute rounded-full" style={{
                    width: '3px',
                    height: '3px',
                    backgroundColor: '#333',
                    top: '10px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    zIndex: 12,
                  }} />
                </div>

                {/* Wagging tail */}
                <div className="absolute -bottom-2 right-0 mist-dog-wag" style={{
                  width: '5px',
                  height: '10px',
                  backgroundColor: '#8B6F47',
                  borderRadius: '50%',
                  transformOrigin: 'top center',
                  zIndex: 3,
                }} />
              </div>

              {/* Bark radius indicator when barking */}
              {dog.isBarking && (
                <>
                  <motion.div
                    initial={{ scale: 0.3, opacity: 0.8 }}
                    animate={{ scale: 1.5, opacity: 0 }}
                    transition={{ duration: 0.4 }}
                    className="absolute inset-0 rounded-full border-2 border-white/50"
                    style={{ width: dog.barkRadius * TILE_SIZE * 2, height: dog.barkRadius * TILE_SIZE * 2, left: '50%', top: '50%', transform: 'translate(-50%, -50%)', zIndex: -1 }}
                  />
                  {/* Bark flash */}
                  <div className="mist-bark-flash absolute" style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '50%',
                    background: 'radial-gradient(circle, rgba(255,255,255,0.6) 0%, rgba(255,255,255,0.2) 70%, transparent 100%)',
                    left: '50%',
                    top: '50%',
                    transform: 'translate(-50%, -50%)',
                    zIndex: 2,
                  }} />
                </>
              )}
            </motion.div>
          </div>

          {/* Particles */}
          {particles.map(p => (
            <div
              key={p.id}
              className="absolute rounded-full pointer-events-none z-40"
              style={{
                left: p.pos.x * TILE_SIZE,
                top: p.pos.y * TILE_SIZE,
                width: p.size,
                height: p.size,
                backgroundColor: p.color,
                opacity: p.life / p.maxLife,
                boxShadow: `0 0 ${p.size / 2}px ${p.color}`,
              }}
            />
          ))}

          {/* Weather overlay */}
          {weather.current === Weather.Foggy && (
            <div className="mist-fog-drift absolute inset-0 pointer-events-none z-50" style={{
              background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.3) 50%, transparent 100%)',
              width: '200%',
            }} />
          )}
          {weather.current === Weather.Golden && (
            <div className="absolute inset-0 pointer-events-none z-50" style={{
              background: 'radial-gradient(circle at center, rgba(255,180,80,0) 0%, rgba(255,180,80,0.25) 100%)',
            }} />
          )}
          {weather.current === Weather.Starry && (
            <div className="absolute inset-0 pointer-events-none z-50 overflow-hidden">
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className="mist-star-twinkle absolute w-1 h-1 rounded-full bg-white"
                  style={{
                    left: `${(i * 13 + 7) % 100}%`,
                    top: `${(i * 17 + 11) % 60}%`,
                    animationDelay: `${i * 0.2}s`,
                  }}
                />
              ))}
            </div>
          )}
          {weather.current === Weather.Rainy && (
            <div className="absolute inset-0 pointer-events-none z-50 overflow-hidden">
              {Array.from({ length: 30 }).map((_, i) => (
                <motion.div key={i} className="absolute w-0.5 h-3 bg-blue-300/40"
                  style={{ left: `${(i * 7 + 3) % 100}%` }}
                  animate={{ y: [-20, gridHeight * TILE_SIZE] }}
                  transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.1 }}
                />
              ))}
            </div>
          )}
          {weather.current === Weather.Snowy && (
            <div className="absolute inset-0 pointer-events-none z-50 overflow-hidden">
              {Array.from({ length: 20 }).map((_, i) => (
                <motion.div key={i} className="absolute w-2 h-2 bg-white/60 rounded-full"
                  style={{ left: `${(i * 11 + 5) % 100}%` }}
                  animate={{ y: [-10, gridHeight * TILE_SIZE], x: [-10, 10] }}
                  transition={{ duration: 3, repeat: Infinity, delay: i * 0.3 }}
                />
              ))}
            </div>
          )}
        </div>
      </CameraStage>

      {/* Mist's status — energy, mood, ability, contextual hint */}
      <div className="absolute bottom-24 sm:bottom-3 left-2 sm:left-3 z-20">
        <MistStatus />
      </div>

      {/* Tutorial whisper (paper bubble, above controls) */}
      {activeTutorial && !currentDialog && (
        <div className="absolute bottom-44 sm:bottom-24 left-1/2 -translate-x-1/2 z-30 max-w-sm px-2">
          <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="deckle-top" style={paperPanel}>
            <p className="p-3 text-center font-story italic text-sm" style={{ color: STORY.inkSoft }}>
              {activeTutorial.text}
            </p>
          </motion.div>
        </div>
      )}

      {/* Storybook dialog panel */}
      {currentDialog && <StorybookDialog />}

      {/* Pause overlay — storybook style */}
      {isPaused && (
        <div className="absolute inset-0 z-40 flex items-center justify-center" style={{ background: 'rgba(31,58,36,0.45)', backdropFilter: 'blur(3px)' }}>
          <div className="deckle-top w-72 p-6 text-center" style={paperPanel}>
            <h3 className="text-2xl font-story font-semibold mb-1" style={{ color: STORY.ink }}>Paused</h3>
            <p className="font-story italic text-sm mb-5" style={{ color: STORY.inkSoft }}>The meadow waits for you.</p>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => useMistStore.setState({ isPaused: false })}
                style={honeyButton}
                className="h-12 text-base"
              >Resume</button>
              <button
                onClick={() => store.setScreen('level_select')}
                style={paperButton}
                className="h-11"
              >Quit Level</button>
            </div>
          </div>
        </div>
      )}

      {/* Touch controls — D-pad + BARK (≥44px targets) */}
      <TouchControls
        onDir={(d) => setMobileDir(d)}
        onBark={() => store.bark()}
        onAbility={() => store.useAbility()}
        abilityLabel={dog.abilities.length > 0 ? (dog.activeAbility?.replace(/_/g, ' ') ?? 'Ability') : null}
      />

      {/* Celebration staging */}
      {celebration && (
        <QuestBanner key={celebration.id} title={celebration.title} subtitle={celebration.subtitle} />
      )}
      {celebration && <ConfettiBurst key={`conf-${celebration.id}`} count={22} />}

      {/* Discovery notification */}
      {discoveriesThisLevel.length > 0 && !currentDialog && (
        <motion.div
          key={`disc-${discoveriesThisLevel.length}`}
          initial={{ y: 50, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -20, opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="absolute top-16 left-1/2 -translate-x-1/2 z-30"
        >
          <div className="banner-pop px-3 py-1.5 text-xs font-semibold rounded-full" style={{ background: STORY.honeySoft, color: '#4A3416', boxShadow: STORY.shadowSoft }}>
            ✨ {discoveriesThisLevel.length} discovery{discoveriesThisLevel.length > 1 ? 'ies' : 'y'} found!
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}

// ============================================================
// LEVEL COMPLETE SCREEN — storybook celebration
// ============================================================
function LevelCompleteScreen() {
  const store = useMistStore();
  const { currentLevel, timer, sheepInPen, totalSheep, discoveriesThisLevel, currentDialog, saveData } = store;

  const isDaily = currentLevel?.id === 'daily';
  const result = currentLevel ? (isDaily ? saveData.dailyChallenges[generateDailyChallenge().date] : saveData.levelResults[currentLevel.id]) : null;
  const stars = result?.stars ?? 0;
  const passed = stars > 0;

  // Count failed attempts (for the gentle-hint system in QuestCard)
  useEffect(() => {
    if (!currentLevel || passed || isDaily) return;
    try {
      const key = `mist_fails_${currentLevel.id}`;
      const n = parseInt(localStorage.getItem(key) ?? '0', 10) + 1;
      localStorage.setItem(key, String(n));
    } catch { /* private mode */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!currentLevel) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex-1 flex items-center justify-center p-4 relative overflow-y-auto"
      style={{ background: passed
        ? 'linear-gradient(180deg, #2F5233 0%, #5B8C5A 50%, #7FAF7E 100%)'
        : 'linear-gradient(180deg, #4A4238 0%, #6E615B 100%)' }}
    >
      {/* Celebration staging — fanfare plays via useGameAudio */}
      {passed && <ConfettiBurst count={34} />}
      {passed && <QuestBanner title={stars >= 3 ? 'A Perfect Herd!' : 'Quest Complete!'} subtitle={currentLevel.name} />}

      <div className="max-w-md w-full z-10">
        {currentDialog ? (
          <StorybookDialog />
        ) : (
          <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', delay: 0.15 }}>
            <div className="deckle-top p-6 text-center" style={paperPanel}>
              <motion.div animate={{ rotate: [0, -10, 10, 0] }} transition={{ delay: 0.3, duration: 0.5 }} className="inline-block">
                <span className="text-5xl">{passed ? '🐺' : '🐕'}</span>
              </motion.div>

              <h2 className="font-story text-3xl font-semibold mt-3" style={{ color: STORY.ink }}>
                {passed ? 'Level Complete!' : 'Almost there!'}
              </h2>
              <p className="font-story italic text-sm mt-1" style={{ color: STORY.inkSoft }}>{currentLevel.name}</p>

              {/* Stars */}
              <div className="flex justify-center gap-2 mt-4">
                {[1, 2, 3].map(s => (
                  <motion.span
                    key={s}
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ delay: 0.5 + s * 0.3, type: 'spring' }}
                    className="text-3xl"
                    style={{ color: s <= stars ? STORY.honeyDeep : STORY.paperEdge, textShadow: s <= stars ? `0 0 10px ${STORY.honeySoft}` : 'none' }}
                  >
                    ★
                  </motion.span>
                ))}
              </div>

              {/* Stats — parchment chips */}
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[
                  { v: `${sheepInPen}/${totalSheep}`, l: 'Sheep Herded' },
                  { v: `${timer.toFixed(1)}s`, l: 'Time' },
                  { v: String(discoveriesThisLevel.length), l: 'Discoveries' },
                ].map(s => (
                  <div key={s.l} className="rounded-xl py-2" style={{ background: STORY.paperDeep, border: `1px solid ${STORY.paperEdge}` }}>
                    <p className="font-story font-bold" style={{ color: STORY.ink }}>{s.v}</p>
                    <p className="text-xs" style={{ color: STORY.inkSoft }}>{s.l}</p>
                  </div>
                ))}
              </div>

              {/* AI Concept — sage leaf card */}
              {passed && currentLevel.aiConcept && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.4 }} className="mt-4 text-left rounded-xl p-3"
                  style={{ background: 'rgba(168, 185, 138, 0.28)', border: '1px solid rgba(95, 122, 74, 0.35)' }}>
                  <p className="font-story font-semibold text-sm" style={{ color: STORY.pineDeep }}>AI Concept: {currentLevel.aiConcept.name}</p>
                  <p className="text-xs mt-1" style={{ color: STORY.inkSoft }}>{currentLevel.aiConcept.metaphor}</p>
                </motion.div>
              )}

              {/* Parent Layer hint */}
              {passed && currentLevel.parentLayerContent && saveData.parentLayerEnabled && (
                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.9 }} className="text-xs text-left mt-3 italic font-story" style={{ color: STORY.inkSoft }}>
                  👨‍👩‍👧 Parent note: {currentLevel.parentLayerContent.aiConnection.slice(0, 80)}…
                </motion.p>
              )}

              {/* Actions */}
              <div className="flex gap-2 mt-5">
                <button onClick={() => store.setScreen('level_select')} style={paperButton} className="flex-1 h-12">
                  Levels
                </button>
                {!isDaily && (
                  <button onClick={() => store.startLevel(currentLevel.id)} style={honeyButton} className="flex-1 h-12">
                    {stars >= 3 ? 'Perfect!' : stars > 0 ? 'Replay' : 'Try Again'}
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}

// ============================================================
// SKILL TREE SCREEN
// ============================================================
function SkillTreeScreen() {
  const { setScreen, saveData, unlockSkillAction } = useMistStore();

  return (
    <motion.div
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="flex-1 p-4 sm:p-6 overflow-y-auto"
      style={{ background: 'linear-gradient(180deg, #E9F0E2 0%, #F1E7D0 100%)' }}
    >
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-4">
          <Button variant="ghost" onClick={() => setScreen('title')} className="hover:bg-black/5" style={{ color: STORY.ink }}>← Back</Button>
          <h2 className="text-2xl font-story font-semibold flex-1" style={{ color: STORY.ink }}>Skill Tree</h2>
          <Badge style={{ backgroundColor: STORY.honeyDeep, color: '#FFF8E8' }}>{saveData.skillPoints} Skill Points</Badge>
        </div>

        {RANK_ORDER.map(rank => {
          const skills = getSkillsForRank(rank);
          if (skills.length === 0) return null;

          return (
            <div key={rank} className="mb-6">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: RANK_COLORS[rank] }} />
                <h3 className="text-lg font-story font-semibold capitalize" style={{ color: STORY.ink }}>{rank}</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {skills.map(skill => {
                  const isUnlocked = saveData.unlockedSkills.includes(skill.id);
                  const canUnlock = canUnlockSkill(skill.id, saveData.unlockedSkills, saveData.skillPoints);

                  return (
                    <motion.div key={skill.id} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                      <Card
                        className={`${canUnlock ? 'cursor-pointer hover:shadow-lg' : ''} transition-all`}
                        style={{
                          border: `1px solid ${STORY.paperEdge}`,
                          backgroundColor: isUnlocked ? 'rgba(95,138,90,0.22)' : canUnlock ? 'rgba(232,163,61,0.16)' : 'rgba(46,36,26,0.06)',
                        }}
                        onClick={() => canUnlock && unlockSkillAction(skill.id)}
                      >
                        <CardContent className="p-3 flex gap-3 items-start">
                          <span className="text-2xl">{skill.icon}</span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className={`font-story font-semibold text-sm`} style={{ color: isUnlocked ? STORY.pine : canUnlock ? STORY.honeyDeep : STORY.inkFaint }}>
                                {skill.name}
                              </p>
                              {isUnlocked && <span className="text-xs" style={{ color: STORY.pine }}>✓</span>}
                            </div>
                            <p className="text-xs mt-0.5" style={{ color: STORY.inkSoft }}>{skill.description}</p>
                            {!isUnlocked && (
                              <p className={`text-xs mt-1`} style={{ color: canUnlock ? STORY.honeyDeep : STORY.inkFaint }}>
                                Cost: {skill.cost} pts{skill.requires?.length ? ` (requires ${skill.requires.length} skills)` : ''}
                              </p>
                            )}
                            {isUnlocked && (
                              <p className="text-xs mt-1" style={{ color: STORY.pine }}>{skill.effect.description}</p>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}

// ============================================================
// COLLECTION SCREEN
// ============================================================
function CollectionScreen() {
  const { setScreen, saveData } = useMistStore();
  const progress = getCollectionProgress(saveData.stickers, saveData.discoveries, saveData.sheepCatalog);
  const [tab, setTab] = useState<'stickers' | 'discoveries' | 'breeds'>('stickers');

  return (
    <motion.div
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="flex-1 p-4 sm:p-6 overflow-y-auto"
      style={{ background: 'linear-gradient(180deg, #FBF6EA 0%, #F1E7D0 100%)' }}
    >
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-4">
          <Button variant="ghost" onClick={() => setScreen('title')} className="hover:bg-black/5" style={{ color: STORY.ink }}>← Back</Button>
          <h2 className="text-2xl font-story font-semibold flex-1" style={{ color: STORY.ink }}>Collection Book</h2>
        </div>

        {/* Progress overview */}
        <div className="grid grid-cols-3 gap-3 mb-4">
          {[
            { label: 'Stickers', found: progress.stickers.found, total: progress.stickers.total },
            { label: 'Discoveries', found: progress.discoveries.found, total: progress.discoveries.total },
            { label: 'Breeds', found: progress.breeds.found, total: progress.breeds.total },
          ].map(item => (
            <Card key={item.label}>
              <CardContent className="p-3 text-center">
                <p className="font-story font-bold" style={{ color: STORY.ink }}>{item.found}/{item.total}</p>
                <p className="text-xs" style={{ color: STORY.inkSoft }}>{item.label}</p>
                <Progress value={(item.found / item.total) * 100} className="mt-1 h-1" />
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-4">
          {(['stickers', 'discoveries', 'breeds'] as const).map(t => (
            <Button key={t} size="sm" variant={tab === t ? 'default' : 'outline'}
              className={tab === t ? 'text-white' : ''} style={tab === t ? { background: STORY.pine, borderColor: STORY.pine } : { borderColor: STORY.paperEdge, color: STORY.inkSoft }}
              onClick={() => setTab(t)}>
              {t === 'stickers' ? `Stickers (${progress.stickers.found})` : t === 'discoveries' ? `Discoveries (${progress.discoveries.found})` : `Breeds (${progress.breeds.found})`}
            </Button>
          ))}
        </div>

        {/* Content */}
        {tab === 'stickers' && (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {ALL_STICKERS.map(sticker => {
              const found = saveData.stickers[sticker.id];
              return (
                <Card key={sticker.id} className={found ? '' : 'opacity-60'}>
                  <CardContent className="p-2 text-center">
                    <span className={`text-2xl ${found ? '' : 'grayscale opacity-30'}`}>{sticker.icon}</span>
                    <p className={`text-xs mt-1 font-story`}>{sticker.name}</p>
                    <Badge variant="outline" className={`text-[9px] mt-0.5 ${
                      sticker.rarity === StickerRarity.Legendary ? 'border-yellow-600 text-yellow-700' :
                      sticker.rarity === StickerRarity.Rare ? 'border-purple-700 text-purple-700' :
                      sticker.rarity === StickerRarity.Uncommon ? 'border-teal-700 text-teal-700' :
                      'border-stone-300 text-stone-500'
                    }`}>
                      {sticker.rarity}
                    </Badge>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {tab === 'discoveries' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {Object.entries(ALL_DISCOVERIES).map(([key, disc]) => {
              const found = saveData.discoveries[key];
              return (
                <Card key={key} className={found ? '' : 'opacity-60'}>
                  <CardContent className="p-3 flex gap-2">
                    <span className={`text-xl ${found ? '' : 'grayscale opacity-30'}`}>{disc.icon}</span>
                    <div>
                      <p className="text-sm font-story font-semibold" style={{ color: found ? STORY.ink : STORY.inkFaint }}>{disc.name}</p>
                      <p className="text-xs mt-0.5" style={{ color: found ? STORY.inkSoft : STORY.inkFaint }}>{found ? disc.description : '???'}</p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {tab === 'breeds' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {Object.entries(BREED_INFO).map(([breed, info]) => {
              const found = saveData.sheepCatalog[breed];
              return (
                <Card key={breed} className={found ? '' : 'opacity-60'}>
                  <CardContent className="p-3 flex gap-3">
                    <div className={`w-10 h-10 rounded-full ${found ? '' : 'grayscale opacity-30'}`} style={{ backgroundColor: found ? info.color : '#333' }} />
                    <div>
                      <p className="text-sm font-story font-semibold" style={{ color: found ? STORY.ink : STORY.inkFaint }}>{info.name}</p>
                      <p className="text-xs mt-0.5" style={{ color: found ? STORY.inkSoft : STORY.inkFaint }}>{found ? info.description : '???'}</p>
                      {found && <p className="text-[10px] mt-1" style={{ color: STORY.clay }}>AI Concept: {info.aiConcept}</p>}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ============================================================
// DAILY CHALLENGE SCREEN
// ============================================================
function DailyChallengeScreen() {
  const { setScreen, saveData } = useMistStore();
  const daily = generateDailyChallenge();
  const completed = saveData.dailyChallenges[daily.date]?.completed;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex-1 flex items-center justify-center p-4"
      style={{ background: 'linear-gradient(180deg, #F6E5BE 0%, #F2C14E66 100%)' }}
    >
      <Card className="w-full max-w-md bg-gradient-to-br from-amber-50 to-yellow-50 border-amber-300 shadow-2xl">
        <CardContent className="p-6 text-center">
          <span className="text-4xl">🌅</span>
          <h2 className="text-2xl font-bold text-amber-900 mt-2">Daily Challenge</h2>
          <p className="text-amber-700 text-sm mt-1">{daily.levelName}</p>

          <p className="text-amber-800 text-sm mt-4">{daily.description}</p>

          {daily.specialRules.length > 0 && (
            <div className="mt-3 space-y-1">
              {daily.specialRules.map((rule, i) => (
                <Badge key={i} variant="outline" className="border-amber-400 text-amber-800 text-xs">
                  {rule.description}
                </Badge>
              ))}
            </div>
          )}

          <div className="mt-4 bg-amber-100 rounded-lg p-3">
            <p className="text-amber-900 font-semibold text-sm">Rewards</p>
            <p className="text-amber-700 text-xs">{daily.reward.stickers} sticker(s) + {daily.reward.skillPoints} skill points</p>
          </div>

          {completed ? (
            <div className="mt-4">
              <p className="text-green-600 font-semibold">Completed! ✓</p>
              <p className="text-amber-600 text-xs">Come back tomorrow for a new challenge!</p>
            </div>
          ) : (
            <Button onClick={() => useMistStore.getState().startDailyChallenge()} className="mt-4 w-full bg-amber-500 hover:bg-amber-400">
              Start Challenge
            </Button>
          )}

          <div className="mt-3 flex items-center justify-center gap-2">
            <span className="text-amber-600 text-xs">Streak:</span>
            <span className="text-amber-900 font-bold">{saveData.dailyStreak} days</span>
            {saveData.dailyStreak >= 7 && <span className="text-yellow-500">🔥</span>}
          </div>

          <Button variant="ghost" onClick={() => setScreen('title')} className="mt-3 text-amber-600">← Back</Button>
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ============================================================
// SANDBOX SCREEN
// ============================================================
function SandboxScreen() {
  const { setScreen, sandboxParams, setSandboxParam } = useMistStore();
  const [sheepEntities, setSheepEntities] = useState<SheepEntity[]>([]);
  const [running, setRunning] = useState(false);
  const animRef = useRef<number>(0);

  const startSandbox = () => {
    const rng = new SeededRNG(999);
    const grid = generateTerrain(16, 12, 999, sandboxParams.weather);
    const s = spawnSheep({
      ...LEVELS[1],
      sheepCount: sandboxParams.sheepCount,
      sheepBreeds: Object.values(SheepBreed),
      terrainSeed: 999,
      weather: sandboxParams.weather,
      gridSize: { x: 16, y: 12 },
      obstacles: [],
      discoveries: [],
      objective: { type: 'herd_all', description: '' },
      dialogIntro: { id: 's', speaker: 'narrator', text: '' },
      dialogOutro: { id: 's', speaker: 'narrator', text: '' },
      parentLayerContent: { title: '', conceptName: '', whatHappened: '', aiConnection: '', tryAtHome: '', ageAppropriate: '' },
    }, grid, rng);

    setSheepEntities(s);
    setRunning(true);
  };

  useEffect(() => {
    if (!running || sheepEntities.length === 0) return;

    let lastT = performance.now();
    const loop = (time: number) => {
      const dt = Math.min((time - lastT) / 1000, 0.05);
      lastT = time;

      // Simple flocking update for sandbox using real boids
      setSheepEntities(prev => {
        const updated = [...prev];
        // Read params live so slider changes apply without restarting the loop
        const { separation, alignment, cohesion } = useMistStore.getState().sandboxParams;
        const flockParams = {
          ...DEFAULT_FLOCKING,
          separation,
          alignment,
          cohesion,
        };
        // Build a fake grid (all walkable)
        const fakeGrid = Array.from({ length: 12 }, () =>
          Array.from({ length: 16 }, () => ({ type: TileType.Grass, variant: TileVariant.A, walkable: true, swimable: false, elevation: 0 }))
        );
        updateFlocking(updated, null, fakeGrid, 16, 12, flockParams, dt);
        // Clamp positions
        for (const s of updated) {
          s.pos.x = Math.max(0.5, Math.min(15.5, s.pos.x + s.vel.x * dt));
          s.pos.y = Math.max(0.5, Math.min(11.5, s.pos.y + s.vel.y * dt));
          s.facing = Math.abs(s.vel.x) > Math.abs(s.vel.y) ? (s.vel.x > 0 ? 'right' : 'left') : (s.vel.y > 0 ? 'down' : 'up');
        }
        return updated;
      });

      animRef.current = requestAnimationFrame(loop);
    };
    animRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animRef.current);
  }, [running, sheepEntities.length]);

  return (
    <motion.div
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="flex-1 p-4 overflow-y-auto"
      style={{ background: 'linear-gradient(180deg, #FBF6EA 0%, #F1E7D0 100%)' }}
    >
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center gap-3 mb-4">
          <Button variant="ghost" onClick={() => { setRunning(false); setScreen('title'); }} className="hover:bg-black/5" style={{ color: STORY.ink }}>← Back</Button>
          <h2 className="text-2xl font-story font-semibold flex-1" style={{ color: STORY.ink }}>Sandbox Lab</h2>
        </div>

        <p className="text-sm mb-4" style={{ color: STORY.inkSoft }}>Experiment with flocking parameters! Adjust the sliders and watch how the sheep behavior changes. This is how AI researchers explore emergent behavior.</p>

        {/* Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <Card style={{ border: `1px solid ${STORY.paperEdge}` }}>
            <CardContent className="p-4">
              <label className="text-sm font-story font-semibold" style={{ color: STORY.ink }}>Separation: {sandboxParams.separation.toFixed(1)}</label>
              <input type="range" min="0" max="5" step="0.1" value={sandboxParams.separation}
                onChange={e => setSandboxParam('separation', parseFloat(e.target.value))}
                className="w-full mt-1" />
              <p className="text-xs" style={{ color: STORY.inkFaint }}>How much sheep avoid each other</p>
            </CardContent>
          </Card>
          <Card style={{ border: `1px solid ${STORY.paperEdge}` }}>
            <CardContent className="p-4">
              <label className="text-sm font-story font-semibold" style={{ color: STORY.ink }}>Alignment: {sandboxParams.alignment.toFixed(1)}</label>
              <input type="range" min="0" max="5" step="0.1" value={sandboxParams.alignment}
                onChange={e => setSandboxParam('alignment', parseFloat(e.target.value))}
                className="w-full mt-1" />
              <p className="text-xs" style={{ color: STORY.inkFaint }}>How much sheep match their neighbors&apos; direction</p>
            </CardContent>
          </Card>
          <Card style={{ border: `1px solid ${STORY.paperEdge}` }}>
            <CardContent className="p-4">
              <label className="text-sm font-story font-semibold" style={{ color: STORY.ink }}>Cohesion: {sandboxParams.cohesion.toFixed(1)}</label>
              <input type="range" min="0" max="5" step="0.1" value={sandboxParams.cohesion}
                onChange={e => setSandboxParam('cohesion', parseFloat(e.target.value))}
                className="w-full mt-1" />
              <p className="text-xs" style={{ color: STORY.inkFaint }}>How much sheep move toward the group center</p>
            </CardContent>
          </Card>
          <Card style={{ border: `1px solid ${STORY.paperEdge}` }}>
            <CardContent className="p-4">
              <label className="text-sm font-story font-semibold" style={{ color: STORY.ink }}>Sheep Count: {sandboxParams.sheepCount}</label>
              <input type="range" min="2" max="30" step="1" value={sandboxParams.sheepCount}
                onChange={e => setSandboxParam('sheepCount', parseInt(e.target.value))}
                className="w-full mt-1" />
              <p className="text-xs" style={{ color: STORY.inkFaint }}>More sheep = more complex emergence</p>
            </CardContent>
          </Card>
        </div>

        <Button onClick={startSandbox} className="w-full mb-4" style={{ background: STORY.pine, color: STORY.paper }}>
          {running ? 'Restart Simulation' : 'Start Simulation'}
        </Button>

        {/* Sandbox canvas */}
        {sheepEntities.length > 0 && (
          <div className="relative w-full overflow-hidden rounded-xl" style={{ aspectRatio: '16/12', background: '#8BC34A', border: `2px solid ${STORY.paperEdge}` }}>
            {sheepEntities.map((s: SheepEntity, i: number) => (
              <motion.div
                key={i}
                className="absolute rounded-full"
                style={{
                  width: 20,
                  height: 20,
                  backgroundColor: s.color,
                  left: `${(s.pos.x / 16) * 100}%`,
                  top: `${(s.pos.y / 12) * 100}%`,
                  boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
                }}
                animate={{ left: `${(s.pos.x / 16) * 100}%`, top: `${(s.pos.y / 12) * 100}%` }}
                transition={{ type: 'tween', duration: 0.05 }}
              />
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ============================================================
// SETTINGS SCREEN
// ============================================================
function SettingsScreen() {
  const { setScreen, saveData } = useMistStore();
  const store = useMistStore();

  const updateSetting = (key: string, value: boolean | number) => {
    const newSave = { ...store.saveData, [key]: value };
    if (typeof window !== 'undefined') localStorage.setItem('mist_save_data', JSON.stringify(newSave));
    useMistStore.setState({ saveData: newSave });
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="flex-1 p-4 sm:p-6 overflow-y-auto"
      style={{ background: 'linear-gradient(180deg, #FBF6EA 0%, #F1E7D0 100%)' }}
    >
      <div className="max-w-md mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" onClick={() => setScreen('title')} className="hover:bg-black/5" style={{ color: STORY.ink }}>← Back</Button>
          <h2 className="text-2xl font-story font-semibold flex-1" style={{ color: STORY.ink }}>Settings</h2>
        </div>

        <div className="space-y-4">
          <Card style={{ border: `1px solid ${STORY.paperEdge}` }}>
            <CardContent className="p-4">
              <h3 className="font-story font-semibold mb-3" style={{ color: STORY.ink }}>Audio</h3>
              <div className="space-y-3">
                <div>
                  <label className="text-sm" style={{ color: STORY.inkSoft }}>Music Volume: {Math.round(saveData.musicVolume * 100)}%</label>
                  <input type="range" min="0" max="1" step="0.1" value={saveData.musicVolume}
                    onChange={e => updateSetting('musicVolume', parseFloat(e.target.value))}
                    className="w-full mt-1" />
                </div>
                <div>
                  <label className="text-sm" style={{ color: STORY.inkSoft }}>SFX Volume: {Math.round(saveData.sfxVolume * 100)}%</label>
                  <input type="range" min="0" max="1" step="0.1" value={saveData.sfxVolume}
                    onChange={e => updateSetting('sfxVolume', parseFloat(e.target.value))}
                    className="w-full mt-1" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card style={{ border: `1px solid ${STORY.paperEdge}` }}>
            <CardContent className="p-4">
              <h3 className="font-story font-semibold mb-3" style={{ color: STORY.ink }}>Gameplay</h3>
              <div className="space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-sm" style={{ color: STORY.inkSoft }}>Parent Layer (AI Explanations)</span>
                  <input type="checkbox" checked={saveData.parentLayerEnabled}
                    onChange={e => updateSetting('parentLayerEnabled', e.target.checked)}
                    className="w-5 h-5 rounded" />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-sm" style={{ color: STORY.inkSoft }}>Show Tutorials</span>
                  <input type="checkbox" checked={saveData.showTutorials}
                    onChange={e => updateSetting('showTutorials', e.target.checked)}
                    className="w-5 h-5 rounded" />
                </label>
              </div>
            </CardContent>
          </Card>

          <Card style={{ border: `1px solid ${STORY.paperEdge}` }}>
            <CardContent className="p-4">
              <h3 className="font-story font-semibold mb-3" style={{ color: STORY.ink }}>Your Stats</h3>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div style={{ color: STORY.inkSoft }}>Sheep Herded</div><div className="font-story font-bold text-right" style={{ color: STORY.ink }}>{saveData.totalSheepHerded}</div>
                <div style={{ color: STORY.inkSoft }}>Total Barks</div><div className="font-story font-bold text-right" style={{ color: STORY.ink }}>{saveData.totalBarks}</div>
                <div style={{ color: STORY.inkSoft }}>Levels Done</div><div className="font-story font-bold text-right" style={{ color: STORY.ink }}>{saveData.totalLevelsCompleted}</div>
                <div style={{ color: STORY.inkSoft }}>Perfect Herds</div><div className="font-story font-bold text-right" style={{ color: STORY.ink }}>{saveData.perfectHerds}</div>
                <div style={{ color: STORY.inkSoft }}>Discoveries</div><div className="font-story font-bold text-right" style={{ color: STORY.ink }}>{saveData.discoveryCount}</div>
                <div style={{ color: STORY.inkSoft }}>Daily Streak</div><div className="font-story font-bold text-right" style={{ color: STORY.ink }}>{saveData.dailyStreak} days</div>
              </div>
            </CardContent>
          </Card>

          <Button variant="outline" onClick={() => {
            if (confirm('Reset all progress? This cannot be undone!')) store.resetSave();
          }} className="w-full border-red-500/50 text-red-400 hover:bg-red-500/10">
            Reset All Progress
          </Button>
        </div>
      </div>
    </motion.div>
  );
}

// ============================================================
// FARM SCREEN
// ============================================================
function FarmScreen() {
  const { setScreen, saveData } = useMistStore();

  return (
    <motion.div
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -50 }}
      className="flex-1 p-4 sm:p-6 overflow-y-auto"
      style={{ background: 'linear-gradient(180deg, #F6E5BE 0%, #F1E7D0 100%)' }}
    >
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" onClick={() => setScreen('title')} className="hover:bg-black/5" style={{ color: STORY.ink }}>← Back</Button>
          <h2 className="text-2xl font-story font-semibold flex-1" style={{ color: STORY.ink }}>Your Farm</h2>
          <Badge style={{ backgroundColor: STORY.bark, color: STORY.paper }}>{saveData.farmUpgrades.length} Upgrades</Badge>
        </div>

        <p className="text-sm mb-4" style={{ color: STORY.inkSoft }}>As you complete levels and find discoveries, you unlock farm upgrades. Each one ties back to an AI concept you learned!</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ALL_FARM_UPGRADES.map((upgrade: FarmUpgrade) => {
            const owned = saveData.farmUpgrades.includes(upgrade.id);
            return (
              <Card key={upgrade.id} className={owned ? '' : 'opacity-60'}>
                <CardContent className="p-3 flex gap-3 items-start">
                  <span className={`text-2xl ${owned ? '' : 'grayscale opacity-30'}`}>{upgrade.icon}</span>
                  <div className="flex-1">
                    <p className="text-sm font-story font-semibold" style={{ color: owned ? STORY.ink : STORY.inkFaint }}>{upgrade.name}</p>
                    <p className="text-xs mt-0.5" style={{ color: owned ? STORY.inkSoft : STORY.inkFaint }}>{owned ? upgrade.description : '???'}</p>
                    {owned && upgrade.aiConcept && (
                      <p className="text-[10px] mt-1" style={{ color: STORY.clay }}>AI: {upgrade.aiConcept}</p>
                    )}
                  </div>
                  {owned && <span className="text-xs" style={{ color: STORY.pine }}>✓</span>}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}