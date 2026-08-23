'use client';

// DelightMoment — the one-shot wonders. No lesson, no takeaway, on purpose.
// First snow (a held breath, then white), firefly bloom (warm night
// lanterns), double rainbow (the sky showing off). Elder Bark whispers one
// non-lesson line; the moment passes; the meadow continues.

import { useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { DELIGHT_SPEC, type DelightKind } from '@/lib/game/delight';
import { STORY, paperPanel } from './tokens';

export interface DelightMomentProps {
  event: { kind: DelightKind; line: string } | null;
  onDone: () => void;
}

/** Deterministic-enough decorative randomness (stable per event). */
function seeded(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export default function DelightMoment({ event, onDone }: DelightMomentProps) {
  useEffect(() => {
    if (!event) return;
    const spec = DELIGHT_SPEC[event.kind];
    // Total lifetime: the fx + a beat for the line, then it's gone —
    // regardless of anything, the meadow moves on.
    const t = setTimeout(() => onDone(), spec.fxSeconds * 1000 + 4000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event?.kind]);

  const snowBands = useMemo(() => Array.from({ length: 14 }, (_, i) => i), []);
  const fireflies = useMemo(() => Array.from({ length: 26 }, (_, i) => i), []);

  if (!event) return null;
  const spec = DELIGHT_SPEC[event.kind];

  return (
    <AnimatePresence>
      {(
        <motion.div
          key={event.kind}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.9 }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 80,
            pointerEvents: 'none',
            overflow: 'hidden',
          }}
          aria-hidden
        >
          {/* ── FIRST SNOW — the world flips to white over ~5s ─────────── */}
          {event.kind === 'firstSnow' &&
            snowBands.map((i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 0, 0.92] }}
                transition={{
                  duration: spec.fxSeconds,
                  delay: (i / snowBands.length) * (spec.fxSeconds - 1.2),
                  times: [0, 0.55, 1],
                  ease: 'easeInOut',
                }}
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: `${(i / snowBands.length) * 100}%`,
                  height: `${100 / snowBands.length + 0.5}%`,
                  background: '#F7F3E8',
                }}
              />
            ))}
          {event.kind === 'firstSnow' &&
            snowBands.slice(0, 12).map((i) => (
              <motion.span
                key={`flake-${i}`}
                initial={{ y: -30, opacity: 0 }}
                animate={{ y: '105vh', opacity: [0, 0.9, 0.7, 0] }}
                transition={{ duration: 6, delay: seeded(i, 1) * 2, ease: 'easeIn' }}
                style={{
                  position: 'absolute',
                  left: `${seeded(i, 2) * 100}%`,
                  fontSize: 12 + seeded(i, 3) * 8,
                }}
              >
                ❄
              </motion.span>
            ))}

          {/* ── FIREFLY BLOOM — slow green lanterns on a warm night ────── */}
          {event.kind === 'fireflyBloom' &&
            fireflies.map((i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{
                  opacity: [0.15, 1, 0.25, 0.9, 0.15],
                  scale: [0.7, 1.15, 0.85, 1.05, 0.7],
                  x: [0, (seeded(i, 4) - 0.5) * 60, (seeded(i, 5) - 0.5) * 60, 0],
                  y: [0, (seeded(i, 6) - 0.5) * 44, (seeded(i, 7) - 0.5) * 44, 0],
                }}
                transition={{
                  duration: 1.8 + seeded(i, 8) * 1.6,
                  delay: 0.6 + seeded(i, 9) * 2.4,
                  repeat: Infinity,
                  repeatType: 'mirror',
                }}
                style={{
                  position: 'absolute',
                  left: `${8 + seeded(i, 10) * 84}%`,
                  top: `${14 + seeded(i, 11) * 70}%`,
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: 'radial-gradient(circle, #EAF2C8 0%, #D9E8A0 45%, rgba(217,232,160,0) 75%)',
                  boxShadow: '0 0 12px 4px rgba(217,232,160,0.55)',
                }}
              />
            ))}

          {/* ── DOUBLE RAINBOW — the sky showing off ───────────────────── */}
          {event.kind === 'doubleRainbow' && (
            <>
              {[0, 1].map((bow) => (
                <motion.div
                  key={bow}
                  initial={{ scaleY: 0, opacity: 0 }}
                  animate={{ scaleY: 1, opacity: 1 }}
                  transition={{ duration: 2.2, delay: 0.4 + bow * 0.9, ease: [0.16, 1, 0.3, 1] }}
                  style={{
                    position: 'absolute',
                    left: '50%',
                    bottom: '-4%',
                    width: `${150 + bow * 46}vmax`,
                    height: `${70 + bow * 18}vmax`,
                    marginLeft: `-${(150 + bow * 46) / 2}vmax`,
                    borderRadius: '50% 50% 0 0 / 100% 100% 0 0',
                    borderTop: `${10 + bow * 4}px solid transparent`,
                    backgroundImage:
                      'linear-gradient(90deg, rgba(232,163,61,0.4), rgba(217,142,115,0.36), rgba(168,185,138,0.34), rgba(127,175,126,0.32), rgba(100,181,246,0.3), rgba(232,163,61,0.4))',
                    WebkitMaskImage: 'linear-gradient(180deg, transparent 0%, #000 14%, #000 86%, transparent 100%)',
                    maskImage: 'linear-gradient(180deg, transparent 0%, #000 14%, #000 86%, transparent 100%)',
                    transformOrigin: 'bottom center',
                    filter: 'blur(0.4px)',
                  }}
                />
              ))}
            </>
          )}

          {/* ── Elder Bark's non-lesson whisper ─────────────────────────── */}
          <motion.div
            initial={{ y: 18, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: Math.min(spec.fxSeconds * 0.6, 3), duration: 0.6 }}
            style={{
              position: 'absolute',
              bottom: '12%',
              left: '50%',
              transform: 'translateX(-50%)',
              maxWidth: '22rem',
              width: 'max-content',
            }}
          >
            <div className="deckle-top" style={{ ...paperPanel, padding: '8px 14px', pointerEvents: 'auto' }}>
              <p className="font-story italic" style={{ margin: 0, fontSize: 14, color: STORY.inkSoft, textAlign: 'center' }}>
                🌳 {event.line}
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
