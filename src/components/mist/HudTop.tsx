'use client';

import type { CSSProperties, ReactNode } from 'react';
import { useMistStore } from '@/lib/mist/engine';
import { STORY, FONT_STORY } from './tokens';
import SheepRing from './SheepRing';
import CompanionCard from './CompanionCard';
import { useHeart } from '@/hooks/useHeart';

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}:${String(r).padStart(2, '0')}` : `${r}s`;
}

function Chip({
  children,
  color,
  pulse,
  className,
  title,
}: {
  children: ReactNode;
  color?: string;
  pulse?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <div
      title={title}
      className={`${pulse ? 'animate-pulse ' : ''}${className ?? ''}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        background: STORY.paperDeep,
        border: `1px solid ${STORY.paperEdge}`,
        borderRadius: 999,
        padding: '3px 10px',
        fontSize: 12.5,
        fontFamily: FONT_STORY,
        fontWeight: 600,
        color: color ?? STORY.ink,
        whiteSpace: 'nowrap',
        lineHeight: 1.3,
      }}
    >
      {children}
    </div>
  );
}

const iconButton: CSSProperties = {
  width: 44,
  height: 44,
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'transparent',
  border: 'none',
  borderRadius: 12,
  color: STORY.inkSoft,
  fontSize: 17,
  cursor: 'pointer',
  padding: 0,
};

export default function HudTop() {
  const {
    currentLevel,
    sheepInPen,
    totalSheep,
    timer,
    barksUsed,
    sheepLost,
    discoveriesThisLevel,
    setScreen,
    setQuiltView,
    saveData,
  } = useMistStore();

  // Heart lane: Mist's age chip + Bramble's card.
  const { growth, companion, greeting } = useHeart(saveData.levelResults);

  if (!currentLevel) return null;

  const timeLimit = currentLevel.objective.timeLimit;
  const timeLeft = timeLimit ? Math.max(0, timeLimit - timer) : null;
  const timeUrgent = timeLeft !== null && timeLimit !== undefined && timeLeft < timeLimit * 0.2;

  const maxBarks = currentLevel.constraints.maxBarks;
  const barksHot = maxBarks !== undefined && maxBarks > 0 && barksUsed > maxBarks * 0.8;

  const discoveriesTotal = currentLevel.discoveries.length;

  return (
    <div
      className="mx-2 mt-2 px-3 h-12 sm:h-14 backdrop-blur"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        background: 'rgba(251,246,234,0.92)',
        borderRadius: 'var(--radius-lg)',
        border: `1px solid ${STORY.paperEdge}`,
        boxShadow: 'var(--shadow-md)',
      }}
    >
      {/* Left: quit / pause / quilt */}
      <button
        type="button"
        aria-label="Quit to level select"
        title="Quit level"
        onClick={() => setScreen('level_select')}
        style={iconButton}
      >
        ✕
      </button>
      <button
        type="button"
        aria-label="Pause"
        title="Pause"
        onClick={() => useMistStore.setState({ isPaused: true })}
        style={iconButton}
      >
        ⏸
      </button>
      <button
        type="button"
        aria-label="Quilt View"
        title="Quilt View — see the game as a live spreadsheet"
        onClick={() => setQuiltView(true)}
        style={iconButton}
      >
        🔮
      </button>

      {/* Level name + subtitle */}
      <div style={{ minWidth: 0, flexShrink: 1, marginLeft: 4, marginRight: 'auto' }}>
        <div
          className="font-story"
          style={{
            fontVariant: 'small-caps',
            fontSize: 15,
            fontWeight: 700,
            letterSpacing: '0.03em',
            color: STORY.ink,
            lineHeight: 1.15,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {currentLevel.name}
        </div>
        <div
          className="font-story hidden min-[400px]:block"
          style={{
            fontSize: 11,
            fontStyle: 'italic',
            color: STORY.inkSoft,
            lineHeight: 1.2,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {currentLevel.subtitle}
        </div>
      </div>

      {/* Right: companion + sheep ring + stat chips */}
      <CompanionCard snapshot={companion} greetingLine={greeting} />
      <SheepRing penned={sheepInPen} total={totalSheep} size={40} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 4 }}>
        <Chip title={`Mist — ${growth.chipLabel}`}>
          {growth.chip} {growth.chipLabel}
        </Chip>
        <Chip
          title={timeLimit ? 'Time left' : 'Time elapsed'}
          color={timeUrgent ? 'var(--danger)' : undefined}
          pulse={timeUrgent}
        >
          ⏱ {timeLeft !== null ? formatTime(timeLeft) : formatTime(timer)}
        </Chip>
        <Chip title="Barks used" color={barksHot ? STORY.honeyDeep : undefined}>
          📢 {maxBarks !== undefined && maxBarks > 0 ? `${barksUsed}/${maxBarks}` : barksUsed}
        </Chip>
        {discoveriesTotal > 0 && (
          <Chip title="Discoveries" className="hidden min-[420px]:flex">
            ✨ {discoveriesThisLevel.length}/{discoveriesTotal}
          </Chip>
        )}
        {sheepLost > 0 && (
          <Chip title="Sheep lost" color={STORY.clay}>
            💔 {sheepLost}
          </Chip>
        )}
      </div>
    </div>
  );
}
