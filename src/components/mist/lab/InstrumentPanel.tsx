'use client';

// ============================================================
// InstrumentPanel — the Lab's live readouts.
// Four sparkline charts (cohesion, herd radius, noise, light)
// fed at 1 Hz from the run's sample log, with "what changed"
// annotation ticks pinned to the moment a knob was turned.
// ============================================================

/* eslint-disable react-hooks/refs -- the LabRun is an external engine system;
   reading it at 4 Hz render passes is the intended bridge (canvas reads at 60). */
import { useEffect, useRef } from 'react';
import { drawSparkline } from './draw';
import type { LabRun } from '@/lib/game/labEngine';
import type { LabAnnotation } from '@/lib/game/lab';
import { STORY, paperPanel, FONT_STORY } from '@/components/mist/tokens';

interface InstrumentPanelProps {
  runRef: React.RefObject<LabRun | null>;
  annotations: LabAnnotation[];
}

interface ChartSpec {
  key: 'cohesion' | 'herdRadius' | 'noise' | 'light' | 'landHealth' | 'grass';
  label: string;
  color: string;
  min?: number;
  max?: number;
  fmt: (v: number) => string;
}

const CHARTS: ChartSpec[] = [
  { key: 'cohesion', label: 'Flock Cohesion', color: '#5B8C5A', min: 0, max: 1, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'herdRadius', label: 'Herd Radius', color: '#C1633B', min: 0, fmt: (v) => `${v.toFixed(1)} c` },
  { key: 'noise', label: 'Noise Level', color: '#2F5233', min: 0, max: 1, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'light', label: 'Light Level', color: '#E8A33D', min: 0, max: 1, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'landHealth', label: 'Land Health', color: '#8B6F47', min: 0, max: 1, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'grass', label: 'Grass Height', color: '#7FAF7E', min: 0, max: 1, fmt: (v) => `${Math.round(v * 100)}%` },
];

function Spark({ runRef, spec }: { runRef: React.RefObject<LabRun | null>; spec: ChartSpec }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastRef = useRef<number>(-1);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const canvas = canvasRef.current;
      const run = runRef.current;
      if (canvas && run && run.samples.length !== lastRef.current) {
        lastRef.current = run.samples.length;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(1, rect.width);
        const h = Math.max(1, rect.height);
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, w, h);
          const series = run.samples.map((s) => s[spec.key]);
          // Annotation indices: samples since each annotation's timestamp (1 Hz).
          const notes = run.annotations
            .map((a) => Math.round(a.t))
            .map((t) => series.length - Math.max(0, Math.round(run.runSeconds) - t))
            .filter((i) => i >= 0 && i < series.length);
          drawSparkline(ctx, w, h, series, { color: spec.color, min: spec.min, max: spec.max, annotations: notes });
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [runRef, spec]);

  const run = runRef.current;
  const latest = run && run.samples.length ? run.samples[run.samples.length - 1]![spec.key] : 0;

  return (
    <div className="rounded-xl p-2" style={{ background: 'rgba(241,231,208,0.55)', border: `1px solid ${STORY.paperEdge}` }}>
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-[11px] font-bold tracking-wide" style={{ color: STORY.ink, fontFamily: FONT_STORY }}>
          {spec.label}
        </span>
        <span className="text-[11px] font-bold tabular-nums" style={{ color: spec.color }}>
          {spec.fmt(latest)}
        </span>
      </div>
      <canvas ref={canvasRef} className="w-full" style={{ height: 54, display: 'block' }} aria-label={`${spec.label} sparkline`} />
    </div>
  );
}

export default function InstrumentPanel({ runRef, annotations }: InstrumentPanelProps) {
  const recent = annotations.slice(-6).reverse();
  return (
    <section style={{ ...paperPanel, padding: 12, fontFamily: FONT_STORY }}>
      <header className="mb-2 flex items-baseline justify-between">
        <h3 className="text-sm font-bold uppercase tracking-wide" style={{ color: STORY.ink }}>🔬 Instruments</h3>
        <span className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: STORY.inkSoft }}>live · 1 hz</span>
      </header>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {CHARTS.map((spec) => (
          <Spark key={spec.key} runRef={runRef} spec={spec} />
        ))}
      </div>
      <div className="mt-2">
        <h4 className="mb-1 text-[11px] font-bold uppercase tracking-wide" style={{ color: STORY.inkSoft }}>What changed</h4>
        {recent.length === 0 ? (
          <p className="text-xs italic" style={{ color: STORY.inkSoft }}>
            Turn a knob and the moment is pinned here — and on the charts above.
          </p>
        ) : (
          <ul className="space-y-0.5">
            {recent.map((a, i) => (
              <li key={`${a.t}-${i}`} className="flex items-baseline gap-2 text-xs" style={{ color: STORY.ink }}>
                <span className="shrink-0 rounded px-1.5 py-px text-[10px] font-bold tabular-nums" style={{ background: STORY.honeySoft, color: '#4A3416' }}>
                  {Math.floor(a.t / 60)}:{String(Math.floor(a.t % 60)).padStart(2, '0')}
                </span>
                <span>{a.label}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
