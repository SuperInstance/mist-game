'use client';

// ============================================================
// ExperimentMode — the systems-thinking payload.
// Hypothesis in → controlled change → measured windows →
// stamped verdict card (CONFIRMED / REFUTED / INCONCLUSIVE /
// CONFOUNDED), exportable as a PNG picture-quote.
// ============================================================

import { useEffect, useRef, useState } from 'react';
import {
  LAB_PARAM_SPEC, LAB_METRIC_LABELS, stampExperiment,
  type LabParams, type LabMetricKey, type LabSample,
  type ExperimentRecord, type ExperimentResult, type LabParamKey,
} from '@/lib/game/lab';
import { renderResultCard } from './draw';
import type { LabRun } from '@/lib/game/labEngine';
import { rt } from '@/lib/game/heartRuntime';
import { recordExperiment } from '@/lib/game/heart';
import { STORY, paperPanel, honeyButton, paperButton, FONT_STORY } from '@/components/mist/tokens';

type Phase = 'idle' | 'baseline' | 'tweak' | 'measure' | 'result';
const WINDOW_SECONDS = 10;

interface ExperimentModeProps {
  runRef: React.RefObject<LabRun | null>;
  params: LabParams;
  onVerdict: (result: ExperimentResult, hypothesis: string) => void; // TTS + confound teaching hook
}

function diffParams(a: LabParams, b: LabParams): LabParamKey[] {
  const changed: LabParamKey[] = [];
  for (const spec of LAB_PARAM_SPEC) {
    const read = (p: LabParams) => {
      if (String(spec.key).startsWith('mix.')) {
        const axis = String(spec.key).slice(4) as keyof LabParams['mix'];
        return p.mix[axis];
      }
      return p[spec.key] as number | boolean | string;
    };
    if (read(a) !== read(b)) changed.push(spec.key);
  }
  return changed;
}

export default function ExperimentMode({ runRef, params, onVerdict }: ExperimentModeProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [countdown, setCountdown] = useState(WINDOW_SECONDS);
  const [hypothesis, setHypothesis] = useState('');
  const [expectMetric, setExpectMetric] = useState<LabMetricKey>('cohesion');
  const [expectDir, setExpectDir] = useState<'up' | 'down'>('up');
  const [result, setResult] = useState<ExperimentResult | null>(null);

  const baselineParamsRef = useRef<LabParams | null>(null);
  const baselineStartRef = useRef(0);
  const measureStartRef = useRef(0);
  const cardCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const start = () => {
    if (hypothesis.trim().length < 4) return;
    setCountdown(WINDOW_SECONDS);
    setPhase('baseline');
  };

  const finish = () => {
    const run = runRef.current;
    if (!run || !baselineParamsRef.current) return;
    const before: LabSample[] = run.samples.filter((s) => s.t >= baselineStartRef.current && s.t < baselineStartRef.current + WINDOW_SECONDS + 0.5);
    // measure window: from when "Run it" was pressed (tweak end) for WINDOW_SECONDS.
    const after: LabSample[] = run.samples.filter((s) => s.t >= measureStartRef.current && s.t <= measureStartRef.current + WINDOW_SECONDS + 0.5);
    const changed = diffParams(baselineParamsRef.current, params);
    const rec: ExperimentRecord = {
      hypothesis: hypothesis.trim(),
      expectMetric,
      expectDir,
      paramKeysChanged: changed,
      before,
      after,
      createdAt: Date.now(),
    };
    const res = stampExperiment(rec);
    setResult(res);
    onVerdict(res, rec.hypothesis);
    // Heart lane: the experiment log — the ending card frames the first
    // refuted hypothesis from this history.
    rt().update((h) => recordExperiment(h, {
      hypothesis: rec.hypothesis,
      verdict: res.verdict,
      atIso: new Date(rec.createdAt).toISOString(),
    }));
    // Render the shareable card.
    window.setTimeout(() => {
      const canvas = cardCanvasRef.current;
      if (canvas) {
        renderResultCard(canvas, {
          verdict: res.verdict,
          hypothesis: rec.hypothesis,
          expectMetric: LAB_METRIC_LABELS[expectMetric],
          expectDir,
          metrics: res.metrics.map((m) => ({ label: m.label, delta: m.pct, unit: '%' })),
          note: res.note,
          date: new Date(rec.createdAt).toLocaleDateString(),
        });
      }
    }, 30);
  };

  const download = () => {
    const canvas = cardCanvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mist-lab-${result?.verdict.toLowerCase() ?? 'result'}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, 'image/png');
  };

  // Countdown driver for baseline/measure windows. setState only fires from
  // the async interval tick, never synchronously in the effect body.
  useEffect(() => {
    if (phase !== 'baseline' && phase !== 'measure') return;
    const startedAt = Date.now();
    const iv = window.setInterval(() => {
      const left = WINDOW_SECONDS - Math.floor((Date.now() - startedAt) / 1000);
      setCountdown(Math.max(0, left));
      if (left <= 0) {
        window.clearInterval(iv);
        if (phase === 'baseline') {
          baselineParamsRef.current = { ...params, mix: { ...params.mix } };
          baselineStartRef.current = runRef.current?.runSeconds ?? 0;
          setPhase('tweak');
        } else {
          measureStartRef.current = runRef.current?.runSeconds ?? 0;
          finish();
          setPhase('result');
        }
      }
    }, 250);
    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const reset = () => {
    setPhase('idle');
    setResult(null);
    setHypothesis('');
    baselineParamsRef.current = null;
  };

  const phaseLabel: Record<Phase, string> = {
    idle: 'Write a guess',
    baseline: 'Watching the baseline…',
    tweak: 'Now change ONE thing',
    measure: 'Measuring the after…',
    result: 'The meadow answers',
  };

  return (
    <section style={{ ...paperPanel, padding: 14, fontFamily: FONT_STORY }}>
      <header className="mb-2 flex items-baseline justify-between">
        <h3 className="text-sm font-bold uppercase tracking-wide" style={{ color: STORY.ink }}>🧪 Experiment</h3>
        <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: STORY.inkSoft }}>
          {phaseLabel[phase]}
        </span>
      </header>

      {phase === 'idle' && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: STORY.pine }}>
            <span>If I</span>
            <input
              value={hypothesis}
              onChange={(e) => setHypothesis(e.target.value)}
              placeholder="turn cohesion up to 4…"
              className="min-w-0 flex-1 rounded-lg px-2.5 py-2 text-sm italic"
              style={{ background: STORY.paper, border: `1.5px dashed ${STORY.paperEdge}`, color: STORY.ink }}
            />
            <span>then</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: STORY.ink }}>
            <select
              value={expectMetric}
              onChange={(e) => setExpectMetric(e.target.value as LabMetricKey)}
              className="rounded-lg px-2 py-1.5 text-xs font-semibold"
              style={{ background: STORY.paper, border: `1.5px solid ${STORY.paperEdge}`, color: STORY.ink }}
            >
              {(Object.keys(LAB_METRIC_LABELS) as LabMetricKey[]).map((k) => (
                <option key={k} value={k}>{LAB_METRIC_LABELS[k]}</option>
              ))}
            </select>
            <span>will go</span>
            <div className="inline-flex overflow-hidden rounded-lg" style={{ border: `1.5px solid ${STORY.paperEdge}` }}>
              {(['up', 'down'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setExpectDir(d)}
                  className="px-3 py-1.5 text-xs font-bold"
                  style={{
                    background: expectDir === d ? STORY.honeySoft : STORY.paper,
                    color: expectDir === d ? '#4A3416' : STORY.inkSoft,
                  }}
                >
                  {d === 'up' ? '▲ up' : '▼ down'}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={start}
            disabled={hypothesis.trim().length < 4}
            className="mt-1 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-40"
            style={honeyButton}
          >
            🔬 Lock the guess & watch the baseline ({WINDOW_SECONDS}s)
          </button>
          <p className="text-xs italic" style={{ color: STORY.inkSoft }}>
            A good guess is one the meadow can prove wrong.
          </p>
        </div>
      )}

      {(phase === 'baseline' || phase === 'measure') && (
        <div className="flex flex-col items-center gap-2 py-3">
          <div className="text-4xl font-bold tabular-nums" style={{ color: STORY.pine }}>{countdown}</div>
          <p className="text-xs" style={{ color: STORY.inkSoft }}>
            {phase === 'baseline' ? 'Hold still — this is your “before” picture.' : 'Watch the dials — this is your “after”.'}
          </p>
        </div>
      )}

      {phase === 'tweak' && (
        <div className="flex flex-col gap-2">
          <p className="text-sm" style={{ color: STORY.ink }}>
            Baseline locked. Now change <b>one knob</b> in the console — just one. (Elder Bark is watching for two.)
          </p>
          <button
            type="button"
            onClick={() => {
              measureStartRef.current = runRef.current?.runSeconds ?? 0;
              setCountdown(WINDOW_SECONDS);
              setPhase('measure');
            }}
            className="rounded-xl px-4 py-2.5 text-sm font-bold"
            style={honeyButton}
          >
            ▶ I changed it — measure the after ({WINDOW_SECONDS}s)
          </button>
        </div>
      )}

      {phase === 'result' && result && (
        <div className="flex flex-col gap-2.5">
          <div
            className="flex items-center justify-between rounded-xl px-3 py-2"
            style={{
              background: result.verdict === 'CONFIRMED' ? STORY.honeySoft
                : result.verdict === 'REFUTED' ? '#F2D9CE'
                  : result.verdict === 'CONFOUNDED' ? '#E3D3B4' : '#E8ECD9',
              border: `2px solid ${result.verdict === 'CONFIRMED' ? STORY.honeyDeep : result.verdict === 'REFUTED' ? STORY.danger : STORY.paperEdge}`,
            }}
          >
            <span className="text-lg font-black tracking-wide" style={{ color: STORY.ink, transform: 'rotate(-2deg)' }}>
              {result.verdict === 'CONFIRMED' ? '✅ CONFIRMED' : result.verdict === 'REFUTED' ? '🪶 REFUTED' : result.verdict === 'CONFOUNDED' ? '⚖️ CONFOUNDED' : '🌤 INCONCLUSIVE'}
            </span>
            <span className="text-xs font-semibold tabular-nums" style={{ color: STORY.inkSoft }}>
              {result.headline.label}: {result.headline.before.toFixed(2)} → {result.headline.after.toFixed(2)}
            </span>
          </div>
          <p className="text-sm italic" style={{ color: STORY.ink }}>“{result.note}”</p>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
            {result.metrics.slice(0, 8).map((m) => (
              <div key={m.key} className="rounded-lg px-2 py-1 text-center" style={{ background: 'rgba(241,231,208,0.6)' }}>
                <div className="text-[10px] font-bold uppercase" style={{ color: STORY.inkSoft }}>{m.label}</div>
                <div className="text-xs font-bold tabular-nums" style={{ color: m.delta > 0.0001 ? STORY.pine : m.delta < -0.0001 ? STORY.clay : STORY.inkSoft }}>
                  {m.delta > 0.0001 ? '▲' : m.delta < -0.0001 ? '▼' : '—'} {Math.abs(m.pct).toFixed(0)}%
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={download} className="rounded-xl px-3 py-2 text-xs font-bold" style={paperButton}>
              🖼 Save result card (PNG)
            </button>
            <button type="button" onClick={reset} className="rounded-xl px-3 py-2 text-xs font-bold" style={honeyButton}>
              ↺ New experiment
            </button>
          </div>
          <canvas ref={cardCanvasRef} style={{ display: 'none' }} aria-hidden />
        </div>
      )}
    </section>
  );
}
