'use client';

import { STORY, FONT_STORY } from './tokens';

interface SheepRingProps {
  penned: number;
  total: number;
  size?: number;
}

export default function SheepRing({ penned, total, size = 44 }: SheepRingProps) {
  const stroke = 4;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = total > 0 ? Math.max(0, Math.min(1, penned / total)) : 0;
  const offset = c * (1 - pct);

  return (
    <div
      role="img"
      aria-label={`${penned} of ${total} sheep penned`}
      style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={STORY.paperDeep}
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={STORY.pine}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset 0.5s ease' }}
        />
      </svg>
      <span
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: FONT_STORY,
          fontWeight: 700,
          fontSize: Math.max(10, Math.round(size * 0.24)),
          color: STORY.ink,
          lineHeight: 1,
        }}
      >
        {penned}/{total}
      </span>
    </div>
  );
}
