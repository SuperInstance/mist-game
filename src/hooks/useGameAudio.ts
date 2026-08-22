'use client';

// ============================================================
// useGameAudio — the Sensory Director.
// Subscribes to the MIST store and turns state transitions into
// sound: barks, steps, pen--ins, discoveries, fanfares, Elder
// Bark's spoken dialogs & tutorials, and ambient loops per world.
// Engine logic stays untouched — this is pure observation.
// ============================================================

import { useEffect } from 'react';
import { useMistStore } from '@/lib/mist/engine';
import { Weather, Rank, TileType } from '@/lib/mist/types';
import {
  playSfx, setAmbient, speak, stopSpeak, unlockAudio, preloadSfx,
  loadAudioPrefs, type AmbientName,
} from '@/lib/mist/audio';

export function useGameAudio(): void {
  useEffect(() => {
    loadAudioPrefs();

    // Autoplay policies: unlock WebAudio on first gesture.
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });

    let prev = useMistStore.getState();
    let barkCount = 0;
    let lastDogTile = '';
    let stepCooldown = 0;

    const ambientFor = (s: typeof prev): AmbientName | null => {
      if (s.screen === 'title' || s.screen === 'settings' || s.screen === 'farm') return 'ambient_farm';
      if (s.screen === 'game' || s.screen === 'level_complete') {
        if (s.weather.current === Weather.Starry || s.weather.current === Weather.Snowy) return 'ambient_night';
        if (s.currentLevel?.rank === Rank.Apprentice) return 'ambient_farm';
        if (s.currentLevel?.rank === Rank.Journeyman) return 'ambient_forest';
        if (s.currentLevel?.rank === Rank.Master) return 'ambient_forest';
        return 'ambient_night'; // Elder — night sky teachings
      }
      return null;
    };

    const unsub = useMistStore.subscribe((s) => {
      // --- screen & ambient ---
      if (s.screen !== prev.screen) {
        if (s.screen === 'game') preloadSfx(['bark', 'collect', 'discover', 'pen_success', 'step_grass', 'step_stone']);
        if (s.screen !== 'game' && s.screen !== 'level_complete') stopSpeak();
      }
      if (s.screen === 'game' || s.screen !== prev.screen) {
        setAmbient(ambientFor(s));
      }

      // --- dog bark ---
      if (s.dog?.isBarking && !prev.dog?.isBarking) {
        barkCount++;
        playSfx(barkCount % 4 === 0 ? 'bark_deep' : 'bark');
      }

      // --- dog steps (tile change + throttle) ---
      if (s.dog && s.screen === 'game') {
        const tile = `${Math.round(s.dog.pos.x)},${Math.round(s.dog.pos.y)}`;
        if (tile !== lastDogTile && !s.currentDialog) {
          lastDogTile = tile;
          const now = performance.now();
          if (now - stepCooldown > 200) {
            stepCooldown = now;
            const under = s.grid[Math.round(s.dog.pos.y)]?.[Math.round(s.dog.pos.x)];
            if (under) {
              if (under.type === TileType.Water) playSfx('splash');
              else if (under.type === TileType.Stone || under.type === TileType.Path || under.type === TileType.Rock) playSfx('step_stone');
              else playSfx('step_grass');
            }
          }
        }
      } else if (s.screen !== 'game') {
        lastDogTile = '';
      }

      // --- sheep penned ---
      if (s.sheepInPen > prev.sheepInPen) playSfx('pen_success');

      // --- discovery collected ---
      if (s.discoveriesThisLevel.length > prev.discoveriesThisLevel.length) playSfx('discover');

      // --- sheep lost ---
      if (s.sheepLost > prev.sheepLost) playSfx('error');

      // --- level completion ---
      if (s.isComplete && !prev.isComplete && s.screen === 'level_complete') {
        const passed = s.sheepInPen >= s.totalSheep;
        playSfx(passed ? 'complete' : 'error');
      }

      // --- Elder Bark speaks (dialogs) ---
      if (s.currentDialog?.id !== prev.currentDialog?.id) {
        if (s.currentDialog) {
          const speaker = s.currentDialog.speaker === 'elder_bark' ? 'elder_bark' as const : 'narrator' as const;
          speak(s.currentDialog.text, speaker, s.currentDialog.emotion ?? 'neutral');
        } else {
          stopSpeak();
        }
      }

      // --- tutorial narrator ---
      if (s.activeTutorial?.id !== prev.activeTutorial?.id && s.activeTutorial && !s.currentDialog) {
        speak(s.activeTutorial.text, 'narrator', 'encouraging');
      }

      prev = s;
    });

    return () => {
      unsub();
      stopSpeak();
      setAmbient(null);
    };
  }, []);
}
