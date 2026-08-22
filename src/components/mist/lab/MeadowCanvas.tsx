'use client';

// ============================================================
// MeadowCanvas — the Lab's live meadow.
// Owns ONLY rendering + input (pointer steering, bark); the
// engine loop lives in LabScreen and mutates the run in a ref.
// ============================================================

import { useEffect, useRef } from 'react';
import { drawMeadow, type LabViewmodel } from './draw';
import type { LabRun } from '@/lib/game/labEngine';
import { getLabViewmodel } from '@/lib/game/labEngine';
import { STORY, FONT_STORY } from '@/components/mist/tokens';

interface MeadowCanvasProps {
  runRef: React.RefObject<LabRun | null>;
  running: boolean;
  hour?: number;
  day?: number;
  phase?: string;
}

export default function MeadowCanvas({ runRef, running, hour, day, phase }: MeadowCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const draggingRef = useRef(false);
  const barkRef = useRef(false);

  // Expose pointer + bark to the engine loop (LabScreen reads these refs).
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__labPointer = pointerRef;
    (window as unknown as Record<string, unknown>).__labBark = barkRef;
    (window as unknown as Record<string, unknown>).__labDragging = draggingRef;
  }, []);

  // Draw loop (60fps, reads the run ref — no React state).
  useEffect(() => {
    let raf = 0;
    const loop = (time: number) => {
      const canvas = canvasRef.current;
      const run = runRef.current;
      if (canvas && run) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(1, rect.width);
        const h = Math.max(1, rect.height);
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const vm: LabViewmodel = getLabViewmodel(run);
          drawMeadow(ctx, w, h, vm, time / 1000);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [runRef]);

  const toGrid = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 16,
      y: ((e.clientY - rect.top) / rect.height) * 12,
    };
  };

  return (
    <div className="relative w-full select-none" style={{ touchAction: 'none' }}>
      <canvas
        ref={canvasRef}
        className="w-full rounded-2xl"
        style={{
          aspectRatio: '16 / 12',
          display: 'block',
          border: `2px solid ${STORY.paperEdge}`,
          boxShadow: STORY.shadowSoft,
          background: STORY.paperDeep,
          cursor: 'crosshair',
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          draggingRef.current = true;
          pointerRef.current = toGrid(e);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) pointerRef.current = toGrid(e);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        onDoubleClick={() => {
          barkRef.current = true;
        }}
      />
      {/* HUD chips */}
      <div
        className="pointer-events-none absolute left-2 top-2 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
        style={{ background: 'rgba(251,246,234,0.85)', color: STORY.ink, fontFamily: FONT_STORY }}
      >
        <span>📅 Day {day ?? 1}</span>
        <span aria-hidden>·</span>
        <span>🕐 {String(hour ?? 8).padStart(2, '0')}:00</span>
        <span aria-hidden>·</span>
        <span className="capitalize">{phase ?? 'morning'}</span>
      </div>
      {!running && (
        <div
          className="absolute inset-0 flex items-center justify-center rounded-2xl"
          style={{ background: 'rgba(31,58,36,0.45)' }}
        >
          <span className="rounded-full px-4 py-2 text-sm font-bold" style={{ background: STORY.paper, color: STORY.ink }}>
            🌙 The meadow is paused
          </span>
        </div>
      )}
      {/* Bark — big thumb target, bottom-right */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          barkRef.current = true;
        }}
        className="absolute bottom-3 right-3 flex h-16 w-16 items-center justify-center rounded-full text-2xl active:scale-95"
        style={{
          background: `linear-gradient(180deg, ${STORY.honeySoft} 0%, ${STORY.honey} 100%)`,
          border: '2.5px solid rgba(111,78,55,0.4)',
          boxShadow: STORY.shadowLift,
        }}
        aria-label="Bark"
      >
        🐕
      </button>
    </div>
  );
}
