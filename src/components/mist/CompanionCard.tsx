'use client';

// CompanionCard — Bramble's HUD presence ("the bond is the game").
// A compact portrait chip with a bond ring; tap for her full storybook card.
// Pure props-driven (the heart lane feeds it via useHeart in HudTop).

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { CompanionSnapshot } from '@/lib/game/companion';
import { STORY, paperPanel, paperButton, FONT_STORY } from './tokens';

export interface CompanionCardProps {
  snapshot: CompanionSnapshot | null;
  greetingLine?: string | null;
}

const BOND_TIER_TICKS = ['Wary', 'Watching', 'Trusting', 'Devoted', 'Heartbound'] as const;

export default function CompanionCard({ snapshot, greetingLine }: CompanionCardProps) {
  const [open, setOpen] = useState(false);
  const [greeting, setGreeting] = useState<string | null>(null);

  // The load greeting fades after a moment — she said hello; the meadow moves on.
  useEffect(() => {
    if (!greetingLine) return;
    setGreeting(greetingLine);
    const t = setTimeout(() => setGreeting(null), 4500);
    return () => clearTimeout(t);
  }, [greetingLine]);

  if (!snapshot) return null;

  const ring = snapshot.bondPct;
  const retired = snapshot.retired;

  return (
    <>
      {/* Greeting whisper above the chip */}
      <AnimatePresence>
        {greeting && (
          <motion.div
            key={greeting}
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
            className="deckle-top"
            style={{
              ...paperPanel,
              position: 'absolute',
              top: -34,
              right: 0,
              padding: '4px 10px',
              whiteSpace: 'nowrap',
              zIndex: 30,
            }}
          >
            <span className="font-story italic" style={{ fontSize: 12, color: STORY.inkSoft }}>
              🐑 {greeting}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact chip: portrait + bond ring + name */}
      <button
        type="button"
        aria-label={`${snapshot.name}'s card`}
        onClick={() => setOpen(true)}
        style={{
          position: 'relative',
          width: 44,
          height: 44,
          flexShrink: 0,
          borderRadius: '50%',
          border: 'none',
          padding: 0,
          cursor: 'pointer',
          background: `conic-gradient(${STORY.honey} ${ring * 3.6}deg, ${STORY.paperEdge} 0deg)`,
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <span
          style={{
            position: 'absolute',
            inset: 3,
            borderRadius: '50%',
            background: STORY.paperDeep,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 19,
          }}
        >
          {retired ? '🌾' : '🐑'}
        </span>
      </button>
      <div
        className="font-story hidden min-[420px]:block"
        style={{ fontSize: 10.5, fontWeight: 700, color: STORY.inkSoft, textAlign: 'center', lineHeight: 1.1, marginTop: 2 }}
      >
        {snapshot.name}
      </div>

      {/* Her full card */}
      <AnimatePresence>
        {open && (
          <motion.div
            role="presentation"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 60,
              background: 'rgba(31,58,36,0.35)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
            }}
          >
            <motion.div
              initial={{ y: 48, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 26 }}
              className="deckle-top"
              onClick={(e) => e.stopPropagation()}
              style={{
                ...paperPanel,
                width: '100%',
                maxWidth: '20rem',
                maxHeight: '70vh',
                overflowY: 'auto',
                padding: '16px 18px',
                position: 'relative',
              }}
            >
              {/* Close */}
              <button
                type="button"
                aria-label="Close"
                onClick={() => setOpen(false)}
                style={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  border: 'none',
                  background: 'transparent',
                  color: STORY.inkSoft,
                  fontSize: 15,
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>

              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                <div
                  style={{
                    width: 58,
                    height: 58,
                    flexShrink: 0,
                    borderRadius: '50%',
                    border: `3px solid ${STORY.bark}`,
                    background: `conic-gradient(${STORY.honey} ${ring * 3.6}deg, ${STORY.paperDeep} 0deg)`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 24,
                  }}
                >
                  <span style={{ background: STORY.paperDeep, borderRadius: '50%', width: 46, height: 46, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {retired ? '🌾' : '🐑'}
                  </span>
                </div>
                <div>
                  <p className="font-story" style={{ margin: 0, fontSize: 19, fontWeight: 700, color: STORY.ink, fontVariant: 'small-caps', letterSpacing: '0.04em' }}>
                    {snapshot.name}
                  </p>
                  <p className="font-story italic" style={{ margin: '2px 0 0', fontSize: 11.5, color: STORY.inkSoft }}>
                    {retired ? 'retired to the farm meadow' : `${snapshot.bondTier} · chosen on morning ${snapshot.chosenDay}`}
                  </p>
                </div>
              </div>

              {/* Bond meter (or her retirement) */}
              {retired ? (
                <div
                  style={{
                    background: STORY.sage,
                    borderRadius: 12,
                    padding: '10px 12px',
                    marginBottom: 10,
                  }}
                >
                  <p className="font-story italic" style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: STORY.pineDeep }}>
                    {snapshot.retirementLine}
                  </p>
                </div>
              ) : (
                <div style={{ marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 3 }}>
                    <span className="font-story" style={{ fontSize: 11.5, fontWeight: 700, color: STORY.inkSoft }}>Bond</span>
                    <span className="font-story" style={{ fontSize: 11.5, color: STORY.honeyDeep, fontWeight: 700 }}>
                      {snapshot.bondTier} · {snapshot.bondPct}%
                    </span>
                  </div>
                  <div
                    style={{
                      height: 10,
                      borderRadius: 999,
                      background: STORY.paperDeep,
                      border: `1px solid ${STORY.paperEdge}`,
                      overflow: 'hidden',
                    }}
                  >
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${snapshot.bondPct}%` }}
                      transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                      style={{ height: '100%', background: `linear-gradient(90deg, ${STORY.honeySoft}, ${STORY.honey})` }}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2 }}>
                    {BOND_TIER_TICKS.map((t) => (
                      <span
                        key={t}
                        className="font-story"
                        style={{
                          fontSize: 8,
                          color: t === snapshot.bondTier ? STORY.honeyDeep : STORY.inkFaint,
                          fontWeight: t === snapshot.bondTier ? 700 : 400,
                        }}
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Kid words */}
              <p className="font-story italic" style={{ margin: '0 0 8px', fontSize: 13.5, lineHeight: 1.55, color: STORY.ink }}>
                {snapshot.kidWords ?? 'She is watching you still.'}
              </p>

              {/* Her line */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  background: STORY.paperDeep,
                  border: `1px solid ${STORY.paperEdge}`,
                  borderRadius: 10,
                  padding: '6px 10px',
                }}
              >
                <span style={{ fontSize: 14, letterSpacing: 1, color: STORY.bark }}>
                  {snapshot.lineageMark}
                </span>
                <span className="font-story" style={{ fontSize: 11, color: STORY.inkSoft }}>
                  {snapshot.lineageCount > 0
                    ? `Her line: ${snapshot.lineageCount} lamb${snapshot.lineageCount > 1 ? 's' : ''} carry the mark`
                    : 'Her line has not begun yet'}
                </span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
