'use client';

import type { ReactNode } from 'react';
import { useMistStore } from '@/lib/mist/engine';
import { STORY, FONT_STORY } from './tokens';

interface QuestCardProps {
  hintAfterFails?: number;
}

interface QuestItem {
  key: string;
  label: ReactNode;
  checked: boolean;
}

function readFailCount(levelId: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    return parseInt(localStorage.getItem(`mist_fails_${levelId}`) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function CheckRow({ item }: { item: QuestItem }) {
  return (
    <li
      className="font-story"
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 7,
        fontSize: 12.5,
        lineHeight: 1.35,
        color: STORY.ink,
        textDecoration: item.checked ? 'line-through' : 'none',
        opacity: item.checked ? 0.7 : 1,
      }}
    >
      <span
        aria-hidden
        style={{
          width: 15,
          height: 15,
          flexShrink: 0,
          marginTop: 1,
          borderRadius: '50%',
          border: `1.5px solid ${STORY.pine}`,
          background: item.checked ? STORY.pine : 'transparent',
          color: STORY.paper,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 10,
          lineHeight: 1,
        }}
      >
        {item.checked ? '✓' : ''}
      </span>
      <span>{item.label}</span>
    </li>
  );
}

export default function QuestCard({ hintAfterFails = 3 }: QuestCardProps) {
  const {
    currentLevel,
    sheepInPen,
    totalSheep,
    discoveriesThisLevel,
    sheepLost,
    barksUsed,
    timer,
  } = useMistStore();

  if (!currentLevel) return null;

  const { objective, constraints } = currentLevel;
  const items: QuestItem[] = [];

  // Herd lines
  if (objective.type === 'herd_count') {
    const target = objective.targetCount ?? totalSheep;
    items.push({
      key: 'herd',
      label: `Sheep penned ${sheepInPen}/${target}`,
      checked: sheepInPen >= target,
    });
  } else if (objective.type !== 'find_concept') {
    items.push({
      key: 'herd',
      label: `Sheep penned ${sheepInPen}/${totalSheep}`,
      checked: totalSheep > 0 && sheepInPen >= totalSheep,
    });
  }

  // Timed levels
  if (objective.type === 'timed_herd' && objective.timeLimit) {
    const left = Math.max(0, Math.ceil(objective.timeLimit - timer));
    items.push({
      key: 'clock',
      label: `Beat the clock: ${left}s left`,
      checked: false,
    });
  }

  // Protect levels
  if (objective.type === 'protect_sheep' && objective.maxLostSheep !== undefined) {
    items.push({
      key: 'protect',
      label: `Don't lose more than ${objective.maxLostSheep} (${sheepLost} lost)`,
      checked: false,
    });
  }

  // Bark limit
  if (constraints.maxBarks !== undefined && constraints.maxBarks > 0) {
    items.push({
      key: 'barks',
      label: `Barks used ${barksUsed}/${constraints.maxBarks}`,
      checked: false,
    });
  }

  // Discoveries
  const discoveriesTotal = currentLevel.discoveries.length;
  if (discoveriesTotal > 0) {
    items.push({
      key: 'discoveries',
      label: `Discoveries ${discoveriesThisLevel.length}/${discoveriesTotal}`,
      checked: discoveriesThisLevel.length >= discoveriesTotal,
    });
  }

  const fails = readFailCount(currentLevel.id);

  return (
    <div
      style={{
        background: STORY.paperDeep,
        border: `1.5px solid ${STORY.paperEdge}`,
        borderRadius: 'var(--radius-lg)',
        boxShadow: 'var(--shadow-md)',
        padding: '0 12px 12px',
        overflow: 'hidden',
      }}
    >
      {/* Clay ribbon header */}
      <div
        className="font-story"
        style={{
          margin: '0 -12px 10px',
          padding: '6px 0',
          textAlign: 'center',
          background: STORY.clay,
          color: STORY.paper,
          fontVariant: 'small-caps',
          fontWeight: 700,
          fontSize: 14,
          letterSpacing: '0.08em',
          clipPath: 'polygon(8% 0, 92% 0, 100% 100%, 0% 100%)',
        }}
      >
        Quest
      </div>

      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map((item) => (
          <CheckRow key={item.key} item={item} />
        ))}
      </ul>

      {fails >= hintAfterFails && (
        <div
          className="font-story"
          style={{
            marginTop: 10,
            padding: '8px 10px',
            borderRadius: 12,
            background: 'rgba(168,185,138,0.25)',
            border: `1px dashed ${STORY.sage}`,
            fontStyle: 'italic',
            fontSize: 12,
            lineHeight: 1.4,
            color: STORY.inkSoft,
          }}
        >
          <span style={{ fontWeight: 700, color: STORY.pine }}>Elder Bark whispers:</span>{' '}
          “Get behind a sheep and bark — she always moves away from you!”
        </div>
      )}
    </div>
  );
}
