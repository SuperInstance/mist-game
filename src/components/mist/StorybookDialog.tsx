'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useMistStore } from '@/lib/mist/engine';
import { getVoiceState, onVoiceState } from '@/lib/mist/audio';
import type { DialogNode } from '@/lib/mist/types';
import { STORY, paperPanel, paperButton, honeyButton, FONT_STORY } from './tokens';

type VoiceState = ReturnType<typeof getVoiceState>;

const SPEAKER_PORTRAIT: Record<DialogNode['speaker'], string> = {
  elder_bark: 'art/char_bark_teach.png',
  narrator: 'art/char_mist_sit.png',
  dog: 'art/char_mist_sit.png',
  sheep: 'art/char_mist_sit.png',
};

const SPEAKER_NAME: Record<DialogNode['speaker'], string> = {
  elder_bark: 'Elder Bark',
  narrator: 'Narrator',
  dog: 'Mist',
  sheep: 'A Sheep',
};

export default function StorybookDialog() {
  const store = useMistStore();
  const { currentDialog, advanceDialog } = store;
  const [voice, setVoice] = useState<VoiceState>('idle');

  useEffect(() => onVoiceState(setVoice), []);

  if (!currentDialog) return null;

  const choices = (currentDialog.choices ?? []).filter(
    (c) => !c.condition || c.condition(store),
  );
  const hasChoices = choices.length > 0;
  const isFinal = !hasChoices && !currentDialog.nextId;
  const finalLabel = /try|guide|bark|move/i.test(currentDialog.text) ? 'Try it!' : 'Continue';

  return (
    <div
      role="presentation"
      onClick={() => {
        if (!hasChoices) advanceDialog();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        background: 'rgba(31,58,36,0.35)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
    >
      <motion.div
        initial={{ y: 64, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
        className="deckle-top"
        onClick={(e) => e.stopPropagation()}
        style={{
          ...paperPanel,
          width: '100%',
          maxWidth: '36rem', // max-w-xl
          margin: '0 auto 12px',
          padding: '16px 18px 14px',
          marginLeft: 8,
          marginRight: 8,
        }}
      >
        {/* Speaker row: medallion + name plate + emotion chip + voice state */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              overflow: 'hidden',
              flexShrink: 0,
              border: `3px solid ${STORY.bark}`,
              background: STORY.paperDeep,
              boxShadow: STORY.shadowSoft,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={SPEAKER_PORTRAIT[currentDialog.speaker]}
              alt={SPEAKER_NAME[currentDialog.speaker]}
              width={64}
              height={64}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                className="font-story"
                style={{
                  fontVariant: 'small-caps',
                  fontWeight: 700,
                  fontSize: 17,
                  letterSpacing: '0.04em',
                  color: STORY.ink,
                  lineHeight: 1.1,
                }}
              >
                {SPEAKER_NAME[currentDialog.speaker]}
              </span>
              {voice === 'speaking' && (
                <span className="paw-pulse" aria-label="Speaking" style={{ fontSize: 14, lineHeight: 1 }}>
                  🐾
                </span>
              )}
              {voice === 'loading' && (
                <span aria-label="Loading voice" style={{ color: STORY.inkSoft, fontSize: 14, lineHeight: 1 }}>
                  …
                </span>
              )}
            </div>
            {currentDialog.emotion && (
              <span
                className="font-story"
                style={{
                  alignSelf: 'flex-start',
                  fontSize: 11,
                  fontStyle: 'italic',
                  color: STORY.pine,
                  background: STORY.sage,
                  borderRadius: 999,
                  padding: '2px 10px',
                  lineHeight: 1.4,
                }}
              >
                {currentDialog.emotion}
              </span>
            )}
          </div>
        </div>

        {/* Body text */}
        <p
          className="font-story sm:text-[17px]"
          style={{
            fontSize: 16,
            lineHeight: 1.625,
            color: STORY.ink,
            margin: 0,
            marginBottom: 12,
          }}
        >
          {currentDialog.text}
        </p>

        {/* Choices as parchment tabs, or a single accent button on final nodes */}
        {hasChoices ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {choices.map((c) => (
              <button
                key={c.nextId + c.text}
                type="button"
                onClick={() => advanceDialog(c.nextId)}
                className="font-story"
                style={{
                  ...paperButton,
                  borderRadius: '14px 14px 6px 6px',
                  width: '100%',
                  minHeight: 48,
                  padding: '10px 14px',
                  textAlign: 'left',
                  fontSize: 15,
                  cursor: 'pointer',
                }}
              >
                {c.text}
              </button>
            ))}
          </div>
        ) : isFinal ? (
          <button
            type="button"
            onClick={() => advanceDialog()}
            className="font-story"
            style={{
              ...honeyButton,
              borderRadius: 999,
              width: '100%',
              minHeight: 48,
              padding: '10px 18px',
              fontSize: 16,
              cursor: 'pointer',
            }}
          >
            {finalLabel}
          </button>
        ) : (
          <div
            className="font-story"
            style={{ fontSize: 12, fontStyle: 'italic', color: STORY.inkSoft, textAlign: 'right' }}
          >
            tap anywhere to continue
          </div>
        )}
      </motion.div>
    </div>
  );
}
