'use client';

import { motion } from 'framer-motion';
import { useMistStore } from '@/lib/mist/engine';
import { STORY, FONT_STORY } from './tokens';

function abilityName(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export default function MistStatus() {
  const { dog, activeTutorial, currentDialog } = useMistStore();

  if (!dog) return null;

  const pct = dog.staminaMax > 0 ? Math.max(0, Math.min(1, dog.stamina / dog.staminaMax)) : 0;
  const low = pct < 0.3;

  const mood =
    dog.stamina > 66
      ? { label: 'Bright-eyed', emoji: '☀️' }
      : dog.stamina > 33
        ? { label: 'Steady', emoji: '🌤️' }
        : { label: 'Tired', emoji: '🌙' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }}>
      {/* Contextual tutorial hint — only while no dialog is open */}
      {activeTutorial && !currentDialog && (
        <motion.div
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="font-story"
          style={{
            maxWidth: 260,
            background: STORY.paperDeep,
            border: `1px solid ${STORY.paperEdge}`,
            borderRadius: 14,
            boxShadow: 'var(--shadow-sm)',
            padding: '7px 12px',
            fontSize: 12,
            fontStyle: 'italic',
            lineHeight: 1.4,
            color: STORY.inkSoft,
          }}
        >
          {activeTutorial.text}
        </motion.div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        {/* Energy pill */}
        <div
          className="font-story"
          title="Energy"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: STORY.paper,
            border: `1.5px solid ${STORY.paperEdge}`,
            borderRadius: 999,
            boxShadow: 'var(--shadow-sm)',
            padding: '6px 12px',
          }}
        >
          <span aria-hidden style={{ fontSize: 13, lineHeight: 1 }}>⚡</span>
          <span
            style={{
              width: 90,
              height: 8,
              borderRadius: 999,
              background: STORY.paperDeep,
              boxShadow: 'var(--shadow-inset)',
              overflow: 'hidden',
              flexShrink: 0,
            }}
          >
            <span
              style={{
                display: 'block',
                height: '100%',
                width: `${pct * 100}%`,
                borderRadius: 999,
                background: low
                  ? STORY.clay
                  : `linear-gradient(90deg, ${STORY.meadow} 0%, var(--honey) 100%)`,
                transition: 'width 0.3s ease',
              }}
            />
          </span>
          <span style={{ fontSize: 10, letterSpacing: '0.05em', color: STORY.inkSoft }}>
            Energy
          </span>
        </div>

        {/* Mood chip */}
        <div
          className="font-story"
          title={`Mood: ${mood.label}`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            background: STORY.paper,
            border: `1.5px solid ${STORY.paperEdge}`,
            borderRadius: 999,
            boxShadow: 'var(--shadow-sm)',
            padding: '6px 10px',
            fontSize: 11,
            color: STORY.ink,
          }}
        >
          <span aria-hidden style={{ fontSize: 12, lineHeight: 1 }}>{mood.emoji}</span>
          {mood.label}
        </div>

        {/* Active ability chip */}
        {dog.activeAbility && (
          <div
            className="font-story"
            title="Active ability — press Q to cycle"
            style={{
              background: STORY.paper,
              border: `2px solid var(--honey)`,
              borderRadius: 999,
              boxShadow: 'var(--shadow-sm)',
              padding: '5px 12px',
              fontSize: 11.5,
              fontWeight: 700,
              color: STORY.ink,
            }}
          >
            Q · {abilityName(dog.activeAbility)}
          </div>
        )}
      </div>
    </div>
  );
}
