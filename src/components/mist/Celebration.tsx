'use client';

import { useEffect, useMemo, useState } from 'react';
import { STORY, paperPanel, FONT_STORY } from './tokens';

const CONFETTI_COLORS = [STORY.honey, STORY.clay, STORY.meadow, STORY.sage, '#ffffff'];

const KEYFRAMES = `
@keyframes confetti-fall {
  0%   { transform: translateY(-12vh) rotate(0deg); opacity: 1; }
  85%  { opacity: 1; }
  100% { transform: translateY(110vh) rotate(680deg); opacity: 0; }
}
@keyframes banner-pop {
  0%   { transform: scale(0.6); opacity: 0; }
  60%  { transform: scale(1.06); opacity: 1; }
  100% { transform: scale(1); opacity: 1; }
}
`;

interface Particle {
  left: number;
  delay: number;
  duration: number;
  size: number;
  rotation: number;
  color: string;
  round: boolean;
}

export function ConfettiBurst({ count = 32 }: { count?: number }) {
  const [gone, setGone] = useState(false);

  const n = Math.max(24, Math.min(40, Math.round(count)));

  const particles = useMemo<Particle[]>(
    () =>
      Array.from({ length: n }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.4,
        duration: 1.6 + Math.random() * 0.8,
        size: 6 + Math.random() * 6,
        rotation: Math.random() * 360,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        round: Math.random() > 0.5,
      })),
    [n],
  );

  useEffect(() => {
    const t = setTimeout(() => setGone(true), 2400);
    return () => clearTimeout(t);
  }, []);

  if (gone) return null;

  return (
    <div
      aria-hidden
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 70,
        overflow: 'hidden',
      }}
    >
      <style>{KEYFRAMES}</style>
      {particles.map((p, i) => (
        <span
          key={i}
          style={{
            position: 'absolute',
            top: 0,
            left: `${p.left}%`,
            width: p.size,
            height: p.round ? p.size : p.size * 0.6,
            borderRadius: p.round ? '50%' : 2,
            background: p.color,
            boxShadow: STORY.shadowSoft,
            transform: `rotate(${p.rotation}deg)`,
            animation: `confetti-fall ${p.duration}s ease-in ${p.delay}s both`,
          }}
        />
      ))}
    </div>
  );
}

export function QuestBanner({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div
      role="status"
      style={{
        position: 'fixed',
        top: '18%',
        left: 0,
        right: 0,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 70,
      }}
    >
      <style>{KEYFRAMES}</style>
      <div
        style={{
          ...paperPanel,
          borderRadius: 12,
          padding: '12px 32px',
          textAlign: 'center',
          borderTop: `3px solid ${STORY.honey}`,
          borderBottom: `3px solid ${STORY.honey}`,
          animation: 'banner-pop 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) both',
          maxWidth: '85vw',
        }}
      >
        <div
          style={{
            fontFamily: FONT_STORY,
            fontSize: 22,
            fontWeight: 700,
            color: STORY.pine,
            letterSpacing: '0.04em',
          }}
        >
          {title}
        </div>
        {subtitle ? (
          <div
            style={{
              fontFamily: FONT_STORY,
              fontStyle: 'italic',
              fontSize: 14,
              color: STORY.inkSoft,
              marginTop: 2,
            }}
          >
            {subtitle}
          </div>
        ) : null}
      </div>
    </div>
  );
}
