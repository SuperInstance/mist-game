'use client';

// ============================================================
// CameraStage — smooth storybook camera.
// Wraps the game board inside a viewport. Each frame it eases
// (exponential smoothing) a translate that keeps Mist centered,
// and scales the board to fit. When the board fits entirely,
// it simply stays centered (no drift). Direct DOM writes —
// zero React re-renders per frame.
// ============================================================

import { useEffect, useRef } from 'react';
import { TILE_SIZE } from '@/lib/mist/types';

const EASE = 4.5; // higher = snappier; per-second exponential factor

export default function CameraStage({
  gridWidth,
  gridHeight,
  children,
}: {
  gridWidth: number;
  gridHeight: number;
  children: React.ReactNode;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const camRef = useRef({ x: 0, y: 0, scale: 1, inited: false });

  useEffect(() => {
    let raf = 0;
    let last = 0;

    const tick = (t: number) => {
      const dt = last ? Math.min((t - last) / 1000, 0.05) : 0.016;
      last = t;

      const vp = viewportRef.current;
      const board = boardRef.current;
      const cam = camRef.current;
      if (vp && board) {
        const vw = vp.clientWidth;
        const vh = vp.clientHeight;
        const bw = gridWidth * TILE_SIZE;
        const bh = gridHeight * TILE_SIZE;

        // Fit scale with a little breathing room for HUD chrome.
        const fit = Math.min(1, (vw - 24) / bw, (vh - 24) / bh);
        cam.scale = fit;

        // Where Mist is, in board pixels.
        const dog = (window as unknown as { __mistDogPos?: { x: number; y: number } }).__mistDogPos;
        const targetX = dog ? dog.x * TILE_SIZE : bw / 2;
        const targetY = dog ? dog.y * TILE_SIZE : bh / 2;

        // Camera center in board space that puts Mist mid-viewport,
        // clamped so we never reveal past the board edges.
        const halfW = vw / 2 / fit;
        const halfH = vh / 2 / fit;
        let cx = targetX;
        let cy = targetY;
        if (bw <= vw / fit) cx = bw / 2; else cx = Math.max(halfW, Math.min(bw - halfW, cx));
        if (bh <= vh / fit) cy = bh / 2; else cy = Math.max(halfH, Math.min(bh - halfH, cy));

        if (!cam.inited) {
          cam.x = cx;
          cam.y = cy;
          cam.inited = true;
        } else {
          // Exponential ease, frame-rate independent.
          const k = 1 - Math.exp(-EASE * dt);
          cam.x += (cx - cam.x) * k;
          cam.y += (cy - cam.y) * k;
        }

        const ox = vw / 2 - cam.x * fit;
        const oy = vh / 2 - cam.y * fit;
        board.style.transform = `translate(${ox}px, ${oy}px) scale(${fit})`;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [gridWidth, gridHeight]);

  return (
    <div ref={viewportRef} className="flex-1 relative overflow-hidden touch-none">
      <div
        ref={boardRef}
        className="absolute top-0 left-0 will-change-transform"
        style={{
          width: gridWidth * TILE_SIZE,
          height: gridHeight * TILE_SIZE,
          transformOrigin: '0 0',
        }}
      >
        {children}
      </div>
    </div>
  );
}
