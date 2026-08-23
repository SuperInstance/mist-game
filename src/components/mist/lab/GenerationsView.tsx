'use client';

// ============================================================
// GenerationsView — the Mellon wing's heredity exhibit.
// The sim's heredity-lite made visible: a lineage tree of the
// flock (dawns, lambs, temperament drift) with the AI breeding
// advisor (mist-lab worker /breed) wired in. Offline → the old
// shepherd's rule from local canned lines.
// ============================================================

/* eslint-disable react-hooks/refs -- the LabRun is an external engine system;
   low-frequency render reads are the intended bridge. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildLineage, type LineageTree } from '@/lib/game/lineage';
import {
  fetchBreedAdvice, fallbackBreedAdvice, type BreedAdvice, type BreedCensusEntry,
} from '@/lib/game/labApi';
import type { LabRun } from '@/lib/game/labEngine';
import { STORY, paperPanel, honeyButton, paperButton, FONT_STORY } from '@/components/mist/tokens';
import { MELLON_VIEW_LINES } from '@/lib/game/labVoice';

interface GenerationsViewProps {
  runRef: React.RefObject<LabRun | null>;
  onSpeak: (line: string) => void;
}

const GOALS: Array<{ id: string; label: string; goal: string }> = [
  { id: 'loyal', label: '🐑 A loyal flock', goal: 'a loyal flock' },
  { id: 'calm', label: '🕊 A calm flock', goal: 'a calm flock' },
  { id: 'curious', label: '🧭 A curious flock', goal: 'a curious flock' },
  { id: 'bold', label: '🦁 Bold leaders', goal: 'bold leaders' },
];

/** Axis → color for the tree dots and drift chips. */
const AXIS_COLOR: Record<string, string> = {
  skittish: STORY.clay,
  curious: STORY.honey,
  leader: STORY.pine,
  loyal: STORY.meadow,
};

function axisColorValue(v: number): string {
  return v > 0.66 ? AXIS_COLOR.loyal : v > 0.33 ? AXIS_COLOR.curious : AXIS_COLOR.barkSoft;
}

export default function GenerationsView({ runRef, onSpeak }: GenerationsViewProps) {
  const [uiTick, setUiTick] = useState(0);
  const [goal, setGoal] = useState(GOALS[0]!.id);
  const [advice, setAdvice] = useState<BreedAdvice | null>(null);
  const [adviceState, setAdviceState] = useState<'idle' | 'loading' | 'error'>('idle');
  const spokenRef = useRef(false);

  useEffect(() => {
    const iv = window.setInterval(() => setUiTick((n) => n + 1), 1000);
    return () => window.clearInterval(iv);
  }, []);

  useEffect(() => {
    if (!spokenRef.current) {
      spokenRef.current = true;
      onSpeak(MELLON_VIEW_LINES.generations);
    }
  }, [onSpeak]);

  const run = runRef.current;
  void uiTick;

  const tree: LineageTree = useMemo(() => {
    if (!run) return buildLineage([], []);
    const founders = run.world.sheepPositions.map((_p, i) => ({
      id: `sheep-${i}`,
      temperament: run.sim.flock.temperaments[`sheep-${i}`] ?? { skittish: 0.5, curious: 0.5, leader: 0.3, loyal: 0.6 },
    }));
    return buildLineage(founders, run.history);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.history.length, run?.sheep.length, uiTick]);

  const askAdvisor = async () => {
    if (!run) return;
    setAdviceState('loading');
    const census: BreedCensusEntry[] = run.sheep
      .filter((s) => !s.penned || true) // the whole flock breeds — penned or not
      .slice(0, 40)
      .map((s) => ({
        id: s.id,
        temperament: run.sim.flock.temperaments[s.id] ?? { skittish: 0.5, curious: 0.5, leader: 0.3, loyal: 0.6 },
        generation: tree.nodes.find((n) => n.id === s.id)?.lane ?? 0,
      }));
    try {
      const result = await fetchBreedAdvice(GOALS.find((g) => g.id === goal)!.goal, census, tree.generations - 1);
      setAdvice(result);
      setAdviceState('idle');
      onSpeak(`The breeding desk says: ${result.pairings[0]?.a ?? 'watch them'} and ${result.pairings[0]?.b ?? 'the calm ones'}. Temperament blends like paint, little one.`);
    } catch {
      setAdvice(fallbackBreedAdvice(GOALS.find((g) => g.id === goal)!.goal));
      setAdviceState('error');
    }
  };

  // ── Tree layout (SVG coordinates) ──
  const laneSize = Math.max(1, ...tree.nodes.map((n) => n.slot + 1));
  const CELL_W = 34;
  const CELL_H = 58;
  const svgW = Math.max(320, (laneSize + 1) * CELL_W + 40);
  const svgH = tree.generations * CELL_H + 30;
  const nodeX = (slot: number) => 24 + slot * CELL_W + CELL_W / 2;
  const nodeY = (lane: number) => 14 + lane * CELL_H + 12;

  const latestMeans = tree.drift.map((d) => d.byGeneration[d.byGeneration.length - 1]?.mean ?? d.founderMean);

  return (
    <section style={{ ...paperPanel, padding: 14, fontFamily: FONT_STORY }} className="flex flex-col gap-3">
      <header className="flex items-baseline justify-between">
        <h3 className="text-sm font-bold uppercase tracking-wide" style={{ color: STORY.ink }}>🧬 Generations</h3>
        <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: STORY.inkSoft }}>
          {tree.dawns} dawns · {tree.lambs} lambs · gen {Math.max(1, tree.generations)}
        </span>
      </header>

      {/* The lineage tree */}
      <div className="overflow-x-auto rounded-xl" style={{ background: 'rgba(46,36,26,0.05)' }}>
        <svg width={svgW} height={svgH} role="img" aria-label="Flock lineage tree — founders on top, lambs below">
          {tree.links.map((l, i) => {
            const from = tree.nodes.find((n) => n.id === l.from);
            const to = tree.nodes.find((n) => n.id === l.to);
            if (!from || !to) return null;
            return (
              <line
                key={`link-${i}`}
                x1={nodeX(from.slot)} y1={nodeY(from.lane) + 7}
                x2={nodeX(to.slot)} y2={nodeY(to.lane) - 7}
                stroke={STORY.paperEdge} strokeWidth={1.6}
              />
            );
          })}
          {Array.from({ length: tree.generations }, (_, lane) => (
            <text
              key={`lane-${lane}`}
              x={6} y={nodeY(lane) + 3}
              fontSize={9} fill={STORY.inkSoft}
              className="font-bold"
            >
              {lane === 0 ? 'FOUNDERS' : `GEN ${lane}`}
            </text>
          ))}
          {tree.nodes.map((n) => {
            const isLamb = n.birth !== null;
            const key = advice?.goal.axis ?? 'loyal';
            const v = n.temperament[key as keyof typeof n.temperament];
            return (
              <g key={n.id}>
                <circle
                  cx={nodeX(n.slot)} cy={nodeY(n.lane)} r={isLamb ? 6 : 7}
                  fill={axisColorValue(v)}
                  stroke={STORY.paper} strokeWidth={1.5}
                />
                {isLamb && n.parents === null && (
                  <circle cx={nodeX(n.slot)} cy={nodeY(n.lane)} r={9.5} fill="none" stroke={STORY.inkFaint} strokeWidth={1} strokeDasharray="2 2" />
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="text-[11px] italic" style={{ color: STORY.inkSoft }}>
        Dot color = {advice?.goal.axis ?? 'loyal'} temperament (green = high). Dashed ring = a newcomer with unknown parents.
      </p>

      {/* Temperament drift */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {tree.drift.map((d, i) => (
          <div key={d.axis} className="rounded-lg px-2 py-1.5 text-center" style={{ background: 'rgba(241,231,208,0.6)' }}>
            <div className="text-[10px] font-bold uppercase" style={{ color: STORY.inkSoft }}>{d.axis}</div>
            <div className="text-xs font-bold tabular-nums" style={{ color: AXIS_COLOR[d.axis] }}>
              {d.founderMean.toFixed(2)} → {(latestMeans[i] ?? d.founderMean).toFixed(2)}
            </div>
            <div className="text-[9px]" style={{ color: STORY.inkSoft }}>founders → now</div>
          </div>
        ))}
      </div>

      {/* The breeding advisor */}
      <div className="flex flex-col gap-2 rounded-xl p-3" style={{ background: 'rgba(47,82,51,0.08)' }}>
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-widest" style={{ color: STORY.pine }}>Breeding advisor</span>
          <select
            value={goal}
            onChange={(e) => { setGoal(e.target.value); setAdvice(null); setAdviceState('idle'); }}
            className="rounded-lg px-2 py-1 text-xs font-semibold"
            style={{ background: STORY.paper, border: `1.5px solid ${STORY.paperEdge}`, color: STORY.ink }}
          >
            {GOALS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
          <button
            type="button"
            onClick={askAdvisor}
            disabled={adviceState === 'loading'}
            className="ml-auto rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-40"
            style={honeyButton}
          >
            {adviceState === 'loading' ? 'Consulting…' : '🧬 Suggest pairings'}
          </button>
        </div>

        {advice && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-1">
              {advice.pairings.length === 0 && (
                <p className="text-xs italic" style={{ color: STORY.inkSoft }}>No pairings computed — see the note below.</p>
              )}
              {advice.pairings.map((p) => (
                <div key={`${p.a}-${p.b}`} className="flex items-center justify-between rounded-lg px-2.5 py-1.5" style={{ background: STORY.paper }}>
                  <span className="text-xs font-bold" style={{ color: STORY.ink }}>
                    {p.a} <span style={{ color: STORY.inkSoft }}>×</span> {p.b}
                  </span>
                  <span className="text-[10px] font-semibold" style={{ color: STORY.inkSoft }}>{p.note}</span>
                </div>
              ))}
            </div>
            {advice.projection.byGeneration.length > 0 && (
              <p className="text-[11px]" style={{ color: STORY.inkSoft }}>
                Projection over 3 dawns: mean {advice.projection.axis} {advice.projection.now.toFixed(2)} →{' '}
                {advice.projection.byGeneration.map((g) => g.mean.toFixed(2)).join(' → ')}
              </p>
            )}
            <p className="text-xs italic leading-relaxed" style={{ color: STORY.ink }}>“{advice.explanation}”</p>
            {adviceState === 'error' && (
              <p className="text-[10px]" style={{ color: STORY.inkSoft }}>(offline — local wisdom from the old shepherd)</p>
            )}
          </div>
        )}
        {adviceState === 'idle' && !advice && (
          <p className="text-xs italic" style={{ color: STORY.inkSoft }}>
            Pick the flock you want, then ask. The advisor reads every sheep&apos;s temperament and names the pairs most likely to get you there.
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={() => onSpeak(MELLON_VIEW_LINES.generations)}
        className="self-start rounded-xl px-3 py-1.5 text-[11px] font-bold"
        style={paperButton}
      >
        🐕 Elder Bark explains this view
      </button>
    </section>
  );
}
