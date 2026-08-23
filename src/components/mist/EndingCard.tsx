'use client';

// EndingCard — the Tale's last page. Storybook sequence; the penultimate
// panel frames the player's first refuted hypothesis on the kennel wall.
// "The negative is the cartography."

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { EndingCardData } from '@/lib/game/ending';
import { STORY, paperPanel, honeyButton, paperButton, FONT_STORY } from './tokens';

export interface EndingCardProps {
  data: EndingCardData;
  onClose: () => void;
}

/** "March 4th, 2026" — kid-readable; raw string if unparseable. */
function friendlyDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const day = d.getDate();
  const suffix = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th';
  return `${months[d.getMonth()]} ${day}${suffix}, ${d.getFullYear()}`;
}

export default function EndingCard({ data, onClose }: EndingCardProps) {
  const [index, setIndex] = useState(0);
  const total = data.panels.length;
  const isLast = index >= total - 1;
  const isFramedPanel = index === total - 2;
  const panel = data.panels[Math.min(index, total - 1)]!;

  const advance = () => {
    if (isLast) return;
    setIndex((i) => i + 1);
  };

  return (
    <motion.div
      role="presentation"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={advance}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 70,
        background: 'linear-gradient(180deg, rgba(31,58,36,0.82) 0%, rgba(46,36,26,0.9) 100%)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      {/* Panel counter */}
      <span
        className="font-story"
        style={{
          position: 'absolute',
          top: 14,
          right: 18,
          fontSize: 12,
          color: STORY.paper,
          opacity: 0.75,
          letterSpacing: '0.08em',
        }}
      >
        {Math.min(index + 1, total)} / {total}
      </span>

      <div className="deckle-top" onClick={(e) => e.stopPropagation()} style={{ ...paperPanel, width: '100%', maxWidth: '26rem', padding: '18px 20px 16px' }}>
        <AnimatePresence mode="wait">
          <motion.div
            key={index}
            initial={{ y: 26, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -14, opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* Speaker row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: '50%',
                  overflow: 'hidden',
                  flexShrink: 0,
                  border: `3px solid ${STORY.bark}`,
                  background: STORY.paperDeep,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 22,
                }}
              >
                {panel.speaker === 'elder_bark' ? '🌳' : '🌄'}
              </div>
              <div>
                <span
                  className="font-story"
                  style={{ fontVariant: 'small-caps', fontWeight: 700, fontSize: 16, letterSpacing: '0.04em', color: STORY.ink }}
                >
                  {panel.speaker === 'elder_bark' ? 'Elder Bark' : 'The Tale'}
                </span>
                {panel.emotion && (
                  <span
                    className="font-story italic"
                    style={{ display: 'block', fontSize: 11, color: STORY.pine, background: STORY.sage, borderRadius: 999, padding: '1px 9px', alignSelf: 'flex-start', marginTop: 2, width: 'fit-content' }}
                  >
                    {panel.emotion}
                  </span>
                )}
              </div>
            </div>

            {/* Narration — or the framed page */}
            {isFramedPanel ? (
              <div>
                <p className="font-story italic" style={{ margin: '0 0 12px', fontSize: 14.5, lineHeight: 1.6, color: STORY.inkSoft }}>
                  {panel.text}
                </p>
                {data.framed ? (
                  <motion.div
                    initial={{ rotate: -1.5, scale: 0.94, opacity: 0 }}
                    animate={{ rotate: -1.5, scale: 1, opacity: 1 }}
                    transition={{ delay: 0.25, type: 'spring', stiffness: 220, damping: 20 }}
                    style={{
                      background: `linear-gradient(180deg, ${STORY.paper} 0%, ${STORY.paperDeep} 100%)`,
                      border: `6px solid ${STORY.bark}`,
                      outline: `2px solid ${STORY.barkSoft}`,
                      borderRadius: 6,
                      padding: '14px 16px',
                      boxShadow: STORY.shadowLift,
                      textAlign: 'center',
                    }}
                  >
                    <p className="font-story italic" style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: STORY.ink }}>
                      &ldquo;{data.framed.hypothesis}&rdquo;
                    </p>
                    <p
                      className="font-story"
                      style={{ margin: '10px 0 0', fontSize: 10, letterSpacing: '0.14em', fontWeight: 700, color: STORY.clay }}
                    >
                      REFUTED
                    </p>
                    <p className="font-story italic" style={{ margin: '2px 0 0', fontSize: 11, color: STORY.inkSoft }}>
                      {friendlyDate(data.framed.dateIso)} — {data.framed.caption}
                    </p>
                  </motion.div>
                ) : (
                  <div
                    style={{
                      border: `2px dashed ${STORY.paperEdge}`,
                      borderRadius: 8,
                      padding: '18px 16px',
                      textAlign: 'center',
                    }}
                  >
                    <p className="font-story italic" style={{ margin: 0, fontSize: 13, color: STORY.inkFaint }}>
                      an empty frame, waiting
                    </p>
                    {data.noRefutationNote && (
                      <p className="font-story" style={{ margin: '8px 0 0', fontSize: 11, color: STORY.inkSoft, lineHeight: 1.5 }}>
                        {data.noRefutationNote}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p className="font-story" style={{ margin: 0, fontSize: 15.5, lineHeight: 1.65, color: STORY.ink }}>
                {panel.text}
              </p>
            )}

            {/* Advance / close */}
            <div style={{ marginTop: 14 }}>
              {isLast ? (
                <button type="button" onClick={onClose} className="font-story" style={{ ...honeyButton, borderRadius: 999, width: '100%', minHeight: 48, fontSize: 16, cursor: 'pointer' }}>
                  Close the Tale
                </button>
              ) : (
                <button type="button" onClick={advance} className="font-story" style={{ ...paperButton, borderRadius: 999, width: '100%', minHeight: 44, fontSize: 14.5, cursor: 'pointer' }}>
                  Continue
                </button>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
