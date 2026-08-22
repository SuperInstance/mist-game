'use client';

// DAW — the side view. The game as a music app: channels are rows, time flows
// left→right, the playhead rides the live game clock, and 🔮 ghost states from
// /predict continue the tracks beyond NOW. Drag the timeline to scrub back
// through the tape (pauses the game while you look).

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { fetchHistory, postPredict, type QuiltFeedState } from './quiltClient';
import { QUILT_GROUPS } from '@/lib/mist/quiltSheet';

export interface DawTabProps {
  feed: QuiltFeedState;
  onPauseGame: (paused: boolean) => void;
}

const HIST_CELLS = 'dog.x,dog.y,dog.heading,dog.speed,flock.spread,flock.centroidX,flock.centroidY,weather.intensity,audio.events,tts.state,teach.unlocked,score.total';
const WINDOW = 120;          // ticks shown across the track
const PLAYHEAD = 0.72;       // x-fraction of the playhead
const GHOST_TICKS = 16;      // predicted ticks (~8s ahead)
const PREDICT_MS = 5000;

type Vals = Record<string, (number | string | boolean | null)[]>;

interface Channel {
  id: string;
  label: string;
  color: string;
  draw: (vals: Vals, x: (i: number) => number, H: number, n: number, ghost: boolean) => React.ReactNode;
  primary: string[]; // cells used by ghost continuation
  step?: boolean;
}

const nums = (vals: Vals, id: string, n: number): number[] => {
  const s = vals[id] ?? [];
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(typeof s[i] === 'number' ? (s[i] as number) : NaN);
  return out;
};
const norm = (xs: number[]): { min: number; max: number } => {
  const ok = xs.filter(x => !Number.isNaN(x));
  if (!ok.length) return { min: 0, max: 1 };
  let min = Math.min(...ok), max = Math.max(...ok);
  if (max - min < 1e-6) { min -= 1; max += 1; }
  const pad = (max - min) * 0.12;
  return { min: min - pad, max: max + pad };
};
const linePath = (xs: number[], x: (i: number) => number, y: (v: number) => number): string =>
  xs.map((v, i) => (!Number.isNaN(v) ? `${Number.isNaN(xs[i - 1] ?? NaN) ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}` : '')).filter(Boolean).join(' ');

export default function DawTab({ feed, onPauseGame }: DawTabProps) {
  const [histT, setHistT] = useState<number[]>([]);
  const [vals, setVals] = useState<Vals>({});
  const [ghosts, setGhosts] = useState<Array<Record<string, number | string | boolean | number[]>> | null>(null);
  const [scrub, setScrub] = useState<number | null>(null); // index into window
  const [dragging, setDragging] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);

  // load the tape once, then live-append ticks
  const bufT = useRef<number[]>([]);
  const bufV = useRef<Vals>({});
  useEffect(() => {
    (async () => {
      try {
        const d = await fetchHistory(HIST_CELLS.split(','), WINDOW);
        bufT.current = [...(d.t ?? [])];
        const v: Vals = {};
        for (const [id, s] of Object.entries(d.series ?? {})) v[id] = [...(s ?? [])];
        bufV.current = v;
        setHistT([...bufT.current]);
        setVals({ ...bufV.current });
      } catch { /* fresh sheet — the ticks will fill the tape */ }
    })();
  }, []);

  const lastTick = useRef(0);
  useEffect(() => {
    if (!feed.t || feed.t <= lastTick.current) return;
    lastTick.current = feed.t;
    bufT.current.push(feed.t);
    if (bufT.current.length > WINDOW) bufT.current.splice(0, bufT.current.length - WINDOW);
    for (const id of HIST_CELLS.split(',')) {
      const arr = (bufV.current[id] ??= []);
      arr.push((feed.cells[id]?.v ?? null) as number | string | boolean | null);
      if (arr.length > WINDOW) arr.splice(0, arr.length - WINDOW);
    }
    setHistT([...bufT.current]);
    setVals({ ...bufV.current });
  }, [feed]);

  // ghost predictions every 5s
  const [ghostAt, setGhostAt] = useState(0);
  useEffect(() => {
    let alive = true;
    const run = async () => {
      try {
        const d = await postPredict(GHOST_TICKS);
        if (!alive) return;
        setGhosts((d.ghosts ?? []).map(g => g.cells));
        setGhostAt(d.base_t ?? 0);
      } catch { /* keep last ghosts */ }
    };
    run();
    const iv = setInterval(run, PREDICT_MS);
    return () => { alive = false; clearInterval(iv); };
  }, []);

  // scrub interactions
  const scrubFromX = useCallback((clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    const n = bufT.current.length;
    if (!n) return;
    setScrub(Math.round(frac * (n - 1)));
  }, []);
  const onDown = (e: React.PointerEvent) => {
    setDragging(true);
    onPauseGame(true);
    scrubFromX(e.clientX);
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => { if (dragging) scrubFromX(e.clientX); };
  const onUp = () => setDragging(false);
  const backToNow = () => { setScrub(null); onPauseGame(false); };
  useEffect(() => { if (dragging) { window.addEventListener('pointerup', onUp); return () => window.removeEventListener('pointerup', onUp); } }, [dragging]);

  // ---- window geometry ----
  const n = histT.length;
  const W = 1000; // viewBox width (scales responsively)
  const nowIdx = n - 1;
  const xAll = (i: number) => (i / Math.max(WINDOW - 1, 1)) * (W / PLAYHEAD);
  const xNow = xAll(Math.max(nowIdx, 0));
  const xGhost = (k: number) => xNow + ((k + 1) / GHOST_TICKS) * (W - xNow);
  const playheadX = n > 1 ? xNow : 0;
  const scrubX = scrub !== null && scrub < n ? xAll(scrub) : null;
  const ghostVals = (id: string): number[] => (ghosts ?? []).map(g => (typeof g[id] === 'number' ? (g[id] as number) : NaN));
  const ghostFresh = ghosts && ghostAt >= lastTick.current - 6;

  // channel renderers
  const yFor = (min: number, max: number, H: number) => (v: number) => H - ((v - min) / (max - min)) * H;

  const channels: Channel[] = [
    {
      id: 'dog', label: '🐕 Puppy', color: QUILT_GROUPS.dog.color, primary: ['dog.x', 'dog.y'],
      draw: (v, x, H, count, ghost) => {
        const xs = nums(v, 'dog.x', count), ys = nums(v, 'dog.y', count);
        const dx = norm(xs), dy = norm(ys);
        return (<>
          <path d={linePath(xs, x, yFor(dx.min, dx.max, H))} fill="none" stroke={QUILT_GROUPS.dog.color} strokeWidth="2" opacity={ghost ? 0.45 : 1} strokeDasharray={ghost ? '5 4' : undefined} />
          <path d={linePath(ys, x, yFor(dy.min, dy.max, H))} fill="none" stroke="#fcd34d" strokeWidth="1.6" opacity={ghost ? 0.4 : 0.85} strokeDasharray={ghost ? '5 4' : '4 3'} />
        </>);
      },
    },
    {
      id: 'flock', label: '🐑 Flock', color: QUILT_GROUPS.flock.color, primary: ['flock.spread', 'flock.centroidX'],
      draw: (v, x, H, count, ghost) => {
        const sp = nums(v, 'flock.spread', count);
        const r = norm(sp); const y = yFor(r.min, r.max, H);
        const pts = sp.map((s, i) => `${x(i).toFixed(1)},${y(s).toFixed(1)}`).filter((_, i) => !Number.isNaN(sp[i]));
        if (!pts.length) return null;
        return (<>
          {!ghost && <polygon points={`${x(0)},${H} ${pts.join(' ')} ${x(count - 1)},${H}`} fill="#38bdf8" opacity="0.12" />}
          <polyline points={pts.join(' ')} fill="none" stroke={QUILT_GROUPS.flock.color} strokeWidth="2" opacity={ghost ? 0.45 : 1} strokeDasharray={ghost ? '5 4' : undefined} />
        </>);
      },
    },
    {
      id: 'weather', label: '🌦 Weather', color: QUILT_GROUPS.weather.color, primary: ['weather.intensity'],
      draw: (v, x, H, count, ghost) => {
        const wi = nums(v, 'weather.intensity', count);
        const bars = wi.map((w, i) => {
          if (Number.isNaN(w)) return null;
          const h = Math.max(2, w * (H - 4));
          return <rect key={i} x={x(i) - 2.4} y={H - h} width={W / WINDOW / PLAYHEAD / 3} height={h} fill={QUILT_GROUPS.weather.color} opacity={ghost ? 0.35 : 0.5 + w * 0.4} rx="1" />;
        });
        return <>{bars}</>;
      },
    },
    {
      id: 'audio', label: '🔊 Sound', color: QUILT_GROUPS.audio.color, primary: [],
      draw: (v, x, H, count) => {
        const ev = nums(v, 'audio.events', count);
        return <>{ev.map((e, i) => (!Number.isNaN(e) && e > 0 ? <circle key={i} cx={x(i)} cy={H - 8 - Math.min(e, 6) * 5} r={Math.min(2 + e * 0.6, 5)} fill={QUILT_GROUPS.audio.color} opacity="0.85" /> : null))}</>;
      },
    },
    {
      id: 'voice', label: '🗣 Voice', color: QUILT_GROUPS.tts.color, primary: [],
      draw: (v, x, H, count) => {
        const st = (v['tts.state'] ?? []);
        const blocks: React.ReactNode[] = [];
        let start = -1;
        for (let i = 0; i <= count; i++) {
          const speaking = i < count && st[i] === 'speaking';
          if (speaking && start < 0) start = i;
          if (!speaking && start >= 0) {
            blocks.push(<rect key={start} x={x(start)} y={H * 0.25} width={Math.max(x(i) - x(start), 3)} height={H * 0.5} rx="3" fill={QUILT_GROUPS.tts.color} opacity="0.55" />);
            start = -1;
          }
        }
        return <>{blocks}</>;
      },
    },
    {
      id: 'teach', label: '🎓 Teachings', color: QUILT_GROUPS.teach.color, primary: ['teach.unlocked'], step: true,
      draw: (v, x, H, count, ghost) => {
        const t = nums(v, 'teach.unlocked', count);
        const r = norm(t);
        return <path d={linePath(t, x, yFor(r.min, r.max, H))} fill="none" stroke={QUILT_GROUPS.teach.color} strokeWidth="2" opacity={ghost ? 0.45 : 1} strokeDasharray={ghost ? '5 4' : undefined} />;
      },
    },
    {
      id: 'score', label: '🏆 Score', color: QUILT_GROUPS.score.color, primary: ['score.total'],
      draw: (v, x, H, count, ghost) => {
        const s = nums(v, 'score.total', count);
        const r = norm(s);
        return <path d={linePath(s, x, yFor(r.min, r.max, H))} fill="none" stroke={QUILT_GROUPS.score.color} strokeWidth="2.4" opacity={ghost ? 0.45 : 1} strokeDasharray={ghost ? '5 4' : undefined} />;
      },
    },
  ];

  const scrubValues = scrub !== null && scrub < n
    ? Object.fromEntries(HIST_CELLS.split(',').map(id => [id, vals[id]?.[scrub] ?? null]))
    : null;

  return (
    <div className="h-full overflow-auto p-4 select-none" >
      {/* header row: legend + transport state */}
      <div className="flex items-center gap-3 mb-3 flex-wrap">
        <span className="text-sm font-semibold text-slate-200">🎹 The game, through time</span>
        <span className="text-[11px] text-slate-400">each column = one tick (½ second) · right of the line = 🔮 predicted</span>
        <div className="flex-1" />
        {scrub !== null && (
          <motion.button
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
            onClick={backToNow}
            className="px-3 py-1.5 rounded-full bg-amber-500 text-amber-950 text-xs font-bold hover:bg-amber-400 transition-colors shadow-lg shadow-amber-500/20"
          >
            ⏭ Back to NOW {dragging ? '(scrubbing…)' : ''}
          </motion.button>
        )}
      </div>

      {/* scrub readout */}
      {scrubValues && (
        <motion.div
          initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
          className="mb-3 p-3 rounded-xl bg-slate-800/70 border border-slate-600/60 text-xs font-mono text-slate-300 flex flex-wrap gap-x-5 gap-y-1"
        >
          <span className="text-amber-300">t = {histT[scrub!]}</span>
          {Object.entries(scrubValues).filter(([, v]) => v !== null && v !== undefined).slice(0, 10).map(([id, v]) => (
            <span key={id}>{id} = <span className="text-amber-200">{String(v).slice(0, 24)}</span></span>
          ))}
          <span className="text-slate-500">— time shifted; the game is paused behind you</span>
        </motion.div>
      )}

      {/* the timeline */}
      <div
        ref={trackRef}
        className="relative rounded-2xl bg-slate-900/80 border border-slate-700/60 overflow-hidden cursor-ew-resize"
        onPointerDown={onDown}
        onPointerMove={onMove}
      >
        {/* time ruler */}
        <div className="relative h-7 border-b border-slate-700/60 bg-slate-900/60">
          <svg viewBox={`0 0 ${W} 28`} className="absolute inset-0 w-full h-full" preserveAspectRatio="none">
            {Array.from({ length: Math.floor(W / 100) }).map((_, i) => {
              const gx = i * 100;
              const tickIdx = Math.round((gx / W) * (WINDOW - 1));
              return (
                <g key={i}>
                  <line x1={gx} y1="0" x2={gx} y2="28" stroke="#334155" strokeWidth="0.6" />
                  <text x={gx + 4} y="18" fill="#64748b" fontSize="10" fontFamily="ui-monospace, monospace">t{tickIdx}</text>
                </g>
              );
            })}
            <text x={playheadX + 6} y="18" fill="#f59e0b" fontSize="10" fontWeight="bold" fontFamily="ui-monospace, monospace">NOW</text>
            {ghostFresh && <text x={Math.min(playheadX + 46, W - 90)} y="18" fill="#a78bfa" fontSize="10" fontFamily="ui-monospace, monospace">🔮 predicted</text>}
          </svg>
        </div>

        {/* channels */}
        {channels.map(ch => {
          const H = 64;
          return (
            <div key={ch.id} className="flex items-stretch border-b border-slate-800/80 last:border-b-0">
              <div className="w-32 sm:w-36 shrink-0 px-3 flex flex-col justify-center bg-slate-900/70 border-r border-slate-800">
                <span className="text-[13px] font-medium" style={{ color: ch.color }}>{ch.label}</span>
                <span className="text-[9px] text-slate-500 font-mono">{ch.primary.join(' ') || 'tts.state'}</span>
              </div>
              <div className="relative flex-1 min-w-0">
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }} preserveAspectRatio="none">
                  {/* ghost zone shading */}
                  {ghostFresh && <rect x={playheadX} y="0" width={W - playheadX} height={H} fill="#a78bfa" opacity="0.05" />}
                  {/* history part */}
                  {ch.draw(vals, xAll, H, n, false)}
                  {/* ghost continuation */}
                  {ghostFresh && ch.primary.map((pid, gi) => {
                    const g = ghostVals(pid);
                    const lastVal = nums(vals, pid, n).filter(x => !Number.isNaN(x)).slice(-1)[0];
                    if (g.every(Number.isNaN) || Number.isNaN(lastVal)) return null;
                    const combined = [lastVal, ...g];
                    const r = norm([...nums(vals, pid, n).filter(x => !Number.isNaN(x)), ...g]);
                    const y = yFor(r.min, r.max, H);
                    const gx = (k: number) => k === 0 ? playheadX : xGhost(k - 1);
                    return <path key={pid} d={combined.map((v, k) => `${k === 0 ? 'M' : 'L'}${gx(k).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} fill="none" stroke={ch.color} strokeWidth="2" strokeDasharray="5 4" opacity="0.5" />;
                  })}
                  {/* playhead */}
                  <line x1={playheadX} y1="0" x2={playheadX} y2={H} stroke="#f59e0b" strokeWidth="1.6" opacity="0.9" />
                  <circle cx={playheadX} cy={H / 2} r="3.2" fill="#f59e0b" />
                  {/* scrub cursor */}
                  {scrubX !== null && <line x1={scrubX} y1="0" x2={scrubX} y2={H} stroke="#38bdf8" strokeWidth="1.4" strokeDasharray="3 3" />}
                </svg>
              </div>
            </div>
          );
        })}
        <div className="px-3 py-2 text-[10px] text-slate-500 bg-slate-900/70 border-t border-slate-800">
          drag anywhere to scrub the tape (pauses the game) · the sheet keeps its memory so you can see WHY things happened
        </div>
      </div>
    </div>
  );
}
