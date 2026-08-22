import React from 'react';

export interface SparklineProps {
  series: number[];
  width?: number;
  height?: number;
  color?: string;
  ghost?: number[];
}

export default function Sparkline({
  series,
  width = 60,
  height = 24,
  color = '#f59e0b',
  ghost,
}: SparklineProps) {
  if (!series.length) {
    return <svg width={width} height={height} className="opacity-30" />;
  }

  const min = Math.min(...series, ...(ghost || []));
  const max = Math.max(...series, ...(ghost || []));
  const range = max - min || 1;
  const padding = 2;
  const graphWidth = width - padding * 2;
  const graphHeight = height - padding * 2;

  const toY = (v: number) => height - padding - ((v - min) / range) * graphHeight;
  const toX = (i: number, len: number) => padding + (i / Math.max(len - 1, 1)) * graphWidth;

  const points = series
    .map((v, i) => `${toX(i, series.length)},${toY(v)}`)
    .join(' ');

  const ghostPoints = ghost
    ? ghost.map((v, i) => `${toX(i, ghost.length)},${toY(v)}`).join(' ')
    : '';

  return (
    <svg width={width} height={height} className="inline-block">
      {ghostPoints && (
        <polyline
          points={ghostPoints}
          fill="none"
          stroke={color}
          strokeWidth="1.5"
          opacity="0.4"
          strokeDasharray="2,2"
        />
      )}
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        opacity="1"
      />
    </svg>
  );
}
