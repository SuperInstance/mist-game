'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { useMistStore } from '@/lib/mist/engine';
import { generateDailyChallenge } from '@/lib/mist/daily';
import { RANK_COLORS, RANK_LABELS } from '@/lib/mist/types';
import { getAudioPrefs, setAudioPrefs } from '@/lib/mist/audio';
import { STORY, paperButton, honeyButton, FONT_STORY } from './tokens';
import CharacterIntroCard from './CharacterIntroCard';
import { useHeart } from '@/hooks/useHeart';

/** Paper-colored drifting mist blob; animation class provides the drift. */
function MistBlob({
  className,
  width,
  height,
  left,
  top,
  opacity,
}: {
  className: string;
  width: string;
  height: string;
  left: string;
  top: string;
  opacity: number;
}) {
  return (
    <div
      aria-hidden
      className={className}
      style={{
        position: 'absolute',
        width,
        height,
        left,
        top,
        borderRadius: '50%',
        background: `radial-gradient(closest-side, rgba(251,246,234,${opacity}) 0%, rgba(251,246,234,0) 100%)`,
        mixBlendMode: 'soft-light',
        filter: 'blur(2px)',
      }}
    />
  );
}

export default function TitleScreen() {
  const { setScreen, saveData, startDailyChallenge } = useMistStore();
  const [audio, setAudio] = useState(getAudioPrefs);
  const { growth } = useHeart(saveData.levelResults);

  const daily = generateDailyChallenge();
  const dailyDone = Boolean(saveData.dailyChallenges[daily.date]?.completed);
  const hasProgress =
    saveData.totalLevelsCompleted > 0 || Object.keys(saveData.levelResults).length > 0;

  const toggleAudio = (key: 'musicVolume' | 'sfxVolume' | 'voiceEnabled') => () => {
    if (key === 'voiceEnabled') {
      setAudioPrefs({ voiceEnabled: !audio.voiceEnabled });
    } else if (key === 'musicVolume') {
      setAudioPrefs({ musicVolume: audio.musicVolume > 0 ? 0 : 0.5 });
    } else {
      setAudioPrefs({ sfxVolume: audio.sfxVolume > 0 ? 0 : 0.8 });
    }
    setAudio({ ...getAudioPrefs() });
  };

  const audioChip = (
    label: string,
    icon: string,
    active: boolean,
    onClick: () => void,
  ) => (
    <button
      key={label}
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
      style={{
        width: 44,
        height: 44,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 18,
        cursor: 'pointer',
        background: active ? STORY.sage : STORY.paper,
        border: `1.5px solid ${STORY.paperEdge}`,
        boxShadow: 'var(--shadow-sm)',
        filter: active ? 'none' : 'grayscale(1)',
        opacity: active ? 1 : 0.7,
      }}
    >
      {icon}
    </button>
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: -20 }}
      className="flex-1 relative overflow-hidden"
      style={{ background: STORY.pineDeep }}
    >
      {/* Full-bleed painted backdrop */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: 'url(art/title.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center 40%',
        }}
      />

      {/* Drifting mist layers */}
      <div aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
        <MistBlob className="mist-layer-1" width="70vmax" height="34vmax" left="-12%" top="8%" opacity={0.1} />
        <MistBlob className="mist-layer-2" width="55vmax" height="28vmax" left="38%" top="34%" opacity={0.14} />
        <MistBlob className="mist-layer-3" width="80vmax" height="38vmax" left="-20%" top="58%" opacity={0.08} />
      </div>

      {/* Bottom scrim so the menu column stays readable */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: '40%',
          background: 'linear-gradient(180deg, transparent 0%, rgba(251,246,234,0.85) 100%)',
        }}
      />

      {/* Ink vignette */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(ellipse at center, transparent 45%, rgba(46,36,26,0.25) 100%)`,
        }}
      />

      {/* Scrollable menu column */}
      <div
        className="relative z-10 overflow-y-auto"
        style={{ position: 'absolute', inset: 0 }}
      >
        <div
          className="max-w-sm mx-auto py-8"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 16,
            paddingLeft: 16,
            paddingRight: 16,
            minHeight: '100%',
            justifyContent: 'center',
          }}
        >
          {/* Title lockup */}
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.15, duration: 0.5 }}
            style={{ textAlign: 'center' }}
          >
            <h1
              className="logotype-woodblock"
              style={{ fontSize: 'clamp(56px, 16vw, 88px)', fontWeight: 700, lineHeight: 1, margin: 0 }}
            >
              MIST
            </h1>
            <p
              className="font-story"
              style={{
                fontStyle: 'italic',
                fontSize: 18,
                color: STORY.paper,
                textShadow: '1px 1px 3px rgba(46,36,26,0.6)',
                margin: '8px 0 0',
              }}
            >
              A Tale of a Sheepdog Puppy
            </p>
          </motion.div>

          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.5 }}
          >
            <CharacterIntroCard />
          </motion.div>

          {/* Rank badge + Mist's age line (she grows with the Tale) */}
          <motion.div
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.45, type: 'spring', stiffness: 260, damping: 18 }}
            className="font-story"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: STORY.paper,
              border: `1.5px solid ${STORY.paperEdge}`,
              borderRadius: 999,
              boxShadow: 'var(--shadow-sm)',
              padding: '6px 16px',
              fontSize: 14,
              fontWeight: 700,
              color: STORY.ink,
            }}
          >
            <span
              aria-hidden
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: RANK_COLORS[saveData.currentRank],
                boxShadow: 'var(--shadow-inset)',
              }}
            />
            {RANK_LABELS[saveData.currentRank]}
            <span
              aria-hidden
              className="font-story"
              style={{
                fontSize: 12.5,
                fontWeight: 600,
                color: STORY.inkSoft,
                borderLeft: `1.5px solid ${STORY.paperEdge}`,
                paddingLeft: 8,
              }}
            >
              {growth.chip} {growth.ageLine}
            </span>
          </motion.div>

          {/* Menu buttons */}
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.6, duration: 0.5 }}
            style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}
          >
            <button
              type="button"
              onClick={() => setScreen('level_select')}
              className="font-story h-14 text-lg"
              style={{ ...honeyButton, borderRadius: 'var(--radius-pill)', cursor: 'pointer' }}
            >
              {hasProgress ? 'Continue Adventure' : 'Begin the Tale'}
            </button>
            <button
              type="button"
              onClick={() => startDailyChallenge()}
              className="font-story h-11"
              style={{
                ...(dailyDone ? paperButton : honeyButton),
                borderRadius: 'var(--radius-pill)',
                fontSize: 15,
                cursor: 'pointer',
              }}
            >
              {dailyDone ? 'Daily Challenge · Done ✓' : `Daily: ${daily.levelName}`}
            </button>
            <button
              type="button"
              onClick={() => setScreen('skill_tree')}
              className="font-story h-11"
              style={{ ...paperButton, borderRadius: 'var(--radius-pill)', fontSize: 15, cursor: 'pointer' }}
            >
              Skill Tree ({saveData.skillPoints} pts)
            </button>
            <button
              type="button"
              onClick={() => setScreen('collection_book')}
              className="font-story h-11"
              style={{ ...paperButton, borderRadius: 'var(--radius-pill)', fontSize: 15, cursor: 'pointer' }}
            >
              Collection Book
            </button>
            <button
              type="button"
              onClick={() => setScreen('sandbox')}
              className="font-story h-11"
              style={{ ...paperButton, borderRadius: 'var(--radius-pill)', fontSize: 15, cursor: 'pointer' }}
            >
              Sandbox Lab
            </button>
            <button
              type="button"
              onClick={() => setScreen('farm')}
              className="font-story h-11"
              style={{ ...paperButton, borderRadius: 'var(--radius-pill)', fontSize: 15, cursor: 'pointer' }}
            >
              Your Farm
            </button>
          </motion.div>

          {/* Audio quick settings */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8 }}
            style={{ display: 'flex', gap: 10 }}
          >
            {audioChip('Music', '🎵', audio.musicVolume > 0, toggleAudio('musicVolume'))}
            {audioChip('Sound effects', '🔊', audio.sfxVolume > 0, toggleAudio('sfxVolume'))}
            {audioChip('Voice', '🗣️', audio.voiceEnabled, toggleAudio('voiceEnabled'))}
            {audioChip(
              audio.muted ? 'Unmute all' : 'Mute all',
              audio.muted ? '🔇' : '🔈',
              !audio.muted,
              () => {
                setAudioPrefs({ muted: !audio.muted });
                setAudio({ ...getAudioPrefs() });
              },
            )}
          </motion.div>

          {/* Stats footer */}
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1 }}
            className="font-story"
            style={{ fontSize: 11, color: STORY.inkSoft, textAlign: 'center', margin: 0 }}
          >
            {saveData.totalSheepHerded} sheep herded · {saveData.discoveryCount} discoveries ·{' '}
            {saveData.dailyStreak} day streak
          </motion.p>
        </div>
      </div>
    </motion.div>
  );
}
