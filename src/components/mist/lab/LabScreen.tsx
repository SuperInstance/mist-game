'use client';

// ============================================================
// LabScreen — the Sandbox, grown into the Lab.
// A full experiment workbench: parameter console (Flock /
// Weather / World / Behavior), scenario seeds, live instruments,
// hypothesis mode, challenges, and Ask Elder Bark — all running
// the deep sim (weather fronts · temperaments · day/night).
//
// Owns the engine loop (rAF): the LabRun lives in a ref; React
// only re-renders at 4 Hz for readouts, while the canvas layer
// draws at 60 fps straight off the ref.
// ============================================================

/* eslint-disable react-hooks/refs -- the LabRun is an external engine system
   (rAF-mutated); low-frequency render reads are the intended bridge. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import {
  LAB_PARAM_DEFAULTS, labParamsFromHash, labParamsToHash, normalizeLabParams,
  LAB_CHALLENGES, evaluateChallenge, loadMedals, persistMedals,
  type LabParams, type LabTab, type LabParamKey, type LabMedals,
  type ChallengeState, type LabChallenge, type LabAnnotation, type ExperimentResult,
} from '@/lib/game/lab';
import {
  createLabRun, stepLabRun, applyLabParam, summonFront,
  type LabRun,
} from '@/lib/game/labEngine';
import { speak, unlockAudio, playSfx } from '@/lib/mist/audio';
import MeadowCanvas from './MeadowCanvas';
import ParamConsole from './ParamConsole';
import InstrumentPanel from './InstrumentPanel';
import ScenarioBar from './ScenarioBar';
import ExperimentMode from './ExperimentMode';
import ChallengeBoard from './ChallengeBoard';
import AskElderBark from './AskElderBark';
import ExhibitWall from './ExhibitWall';
import GenerationsView from './GenerationsView';
import RanchPanel from './RanchPanel';
import { STORY, paperPanel, FONT_STORY } from '@/components/mist/tokens';
import { LAB_TAB_LINES, LAB_TEACHINGS, LAB_VERDICT_LINES, LAB_FAQ, LAB_CHALLENGE_HINTS } from '@/lib/game/labVoice';

type Panel = 'console' | 'charts' | 'experiment' | 'challenges' | 'ask' | 'wall' | 'generations' | 'ranch';

const PANELS: Array<{ id: Panel; emoji: string; label: string }> = [
  { id: 'console', emoji: '🎚', label: 'Console' },
  { id: 'charts', emoji: '📈', label: 'Charts' },
  { id: 'experiment', emoji: '🧪', label: 'Experiment' },
  { id: 'challenges', emoji: '🏆', label: 'Challenges' },
  { id: 'ask', emoji: '🐕', label: 'Ask Bark' },
  { id: 'wall', emoji: '🏛', label: 'Wall' },
  { id: 'generations', emoji: '🧬', label: 'Genes' },
  { id: 'ranch', emoji: '🌾', label: 'Ranch' },
];

export default function LabScreen() {
  // Client-only mount (the page gates screens behind isClient), so reading
  // the share hash in the lazy initializer is safe — no hydration mismatch.
  const [params, setParams] = useState<LabParams>(() =>
    typeof window !== 'undefined' ? (labParamsFromHash(window.location.hash) ?? LAB_PARAM_DEFAULTS) : LAB_PARAM_DEFAULTS);
  const [activeTab, setActiveTab] = useState<LabTab>('flock');
  const [panel, setPanel] = useState<Panel>('console');
  const [running, setRunning] = useState(true);
  const [uiTick, setUiTick] = useState(0); // 4 Hz rerender for readouts
  const [medals, setMedals] = useState<LabMedals>(() => loadMedals());
  const [progress, setProgress] = useState<Record<string, ChallengeState>>({});
  const [elderCard, setElderCard] = useState<{ title: string; text: string } | null>(() => ({
    title: 'The Mellon Sandbox of Livestock',
    text: LAB_TEACHINGS[0]?.text ?? '',
  }));

  const runRef = useRef<LabRun | null>(null);
  const paramsRef = useRef<LabParams>(LAB_PARAM_DEFAULTS);
  const runningRef = useRef(true);
  const spokenTabsRef = useRef<Set<LabTab>>(new Set());
  const [annotations, setAnnotations] = useState<LabAnnotation[]>([]);

  // ── Boot: hash params → run; medals ──────────────────────────────────
  useEffect(() => {
    unlockAudio();
    paramsRef.current = params;
    runRef.current = createLabRun(params);
  }, []);

  // ── The engine loop ───────────────────────────────────────────────────
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (time: number) => {
      const dt = Math.min((time - last) / 1000, 0.05);
      last = time;
      const run = runRef.current;
      if (run && runningRef.current) {
        const w = window as unknown as Record<string, { current: unknown } | undefined>;
        const pointer = (w.__labPointer as { current: { x: number; y: number } | null } | undefined)?.current ?? null;
        const bark = (w.__labBark as { current: boolean } | undefined)?.current === true;
        if (bark && w.__labBark) (w.__labBark as { current: boolean }).current = false;
        stepLabRun(run, dt, { pointer, bark });
        if (bark) playSfx('bark');
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ── 4 Hz UI mirror (readouts, annotations) ───────────────────────────
  useEffect(() => {
    const iv = window.setInterval(() => setUiTick((n) => n + 1), 250);
    return () => window.clearInterval(iv);
  }, []);

  // ── 1 Hz challenge evaluation + medal persistence ────────────────────
  useEffect(() => {
    const iv = window.setInterval(() => {
      const run = runRef.current;
      if (!run || !runningRef.current) return;
      const next: Record<string, ChallengeState> = {};
      let newMedal: LabChallenge | null = null;
      for (const c of LAB_CHALLENGES) {
        const state = evaluateChallenge(c, run.samples, {
          wolfPanics: run.wolfPanics.map((p) => p.hour),
          freeSheep: run.freeSheep,
        });
        next[c.id] = state;
        if (state.achieved && !medals[c.id]) newMedal = c;
      }
      setProgress(next);
      if (newMedal) {
        const won = newMedal as LabChallenge;
        const updated = { ...medals, [won.id]: true };
        setMedals(updated);
        persistMedals(updated);
        playSfx('quest_complete');
        speak(`A medal for the lab wall. ${won.title} — well run, little researcher.`);
        setElderCard({ title: `🏆 ${won.title} won!`, text: LAB_CHALLENGE_HINTS[won.id] ?? 'The instruments saw it before your eyes did. That is what they are for.' });
      }
      setAnnotations(run.annotations.slice(-8));
    }, 1000);
    return () => window.clearInterval(iv);
  }, [medals]);

  // ── Param changes: engine edit + hash update ─────────────────────────
  const onParamChange = (key: LabParamKey, value: number | boolean | string) => {
    const run = runRef.current;
    const next = { ...paramsRef.current };
    paramsRef.current = next;
    // setLabParam via applyLabParam handles nested keys on the run itself.
    if (run) {
      runRef.current = applyLabParam(run, key, value);
      if (runRef.current !== run) {
        // Meadow was rebuilt (seed/pen/obstacles) — nothing else to do.
      }
    }
    // Mirror into React state for the console.
    const updated = applyParamsToState(paramsRef.current, key, value);
    paramsRef.current = updated;
    setParams(updated);
    // Keep the shareable URL fresh (quietly).
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', labParamsToHash(updated));
    }
  };

  const applyParamsToState = (base: LabParams, key: LabParamKey, value: number | boolean | string): LabParams => {
    if (String(key).startsWith('mix.')) {
      const axis = String(key).slice(4) as keyof LabParams['mix'];
      return { ...base, mix: { ...base.mix, [axis]: Number(value) } };
    }
    return { ...base, [key]: value } as LabParams;
  };

  // ── Tab voice lines (once per tab per session) ────────────────────────
  const onTabChange = (tab: LabTab) => {
    setActiveTab(tab);
    setPanel('console');
    if (!spokenTabsRef.current.has(tab)) {
      spokenTabsRef.current.add(tab);
      speak(LAB_TAB_LINES[tab]);
      const teaching = tab === 'flock' ? LAB_TEACHINGS[2] : tab === 'weather' ? LAB_TEACHINGS[0] : tab === 'behavior' ? LAB_TEACHINGS[4] : LAB_TEACHINGS[3];
      setElderCard({ title: teaching.insight, text: teaching.text });
    }
  };

  const onScenarioLoad = (loaded: LabParams) => {
    const clean = normalizeLabParams(loaded);
    paramsRef.current = clean;
    setParams(clean);
    runRef.current = createLabRun(clean);
    setAnnotations([]);
    speak('A seed from another shepherd. Let us see how it grows here.');
  };

  const onVerdict = (result: ExperimentResult, hypothesis: string) => {
    speak(LAB_VERDICT_LINES[result.verdict]);
    const teaching = result.verdict === 'CONFOUNDED' ? LAB_TEACHINGS[1] : result.verdict === 'CONFIRMED' ? LAB_TEACHINGS[3] : LAB_TEACHINGS[4];
    setElderCard({ title: teaching.insight, text: `About “${hypothesis}” — ${teaching.text}` });
    playSfx(result.verdict === 'CONFIRMED' ? 'quest_complete' : 'discover');
  };

  const sendFront = (kind: 'rain' | 'sun' | 'fog') => {
    const run = runRef.current;
    if (!run) return;
    unlockAudio();
    summonFront(run, kind);
    playSfx('bark_deep');
  };

  const onChallengeHint = (c: LabChallenge) => {
    speak(LAB_CHALLENGE_HINTS[c.id] ?? c.brief);
    setElderCard({ title: c.title, text: LAB_CHALLENGE_HINTS[c.id] ?? c.brief });
  };

  const run = runRef.current;
  void uiTick; // rerender driver

  const snapshotHour = run?.sim.dayNight.hour ?? 8;
  const snapshotDay = run?.sim.dayNight.day ?? 1;
  const snapshotPhase = run?.snapshot.dayNight.phase ?? 'morning';

  const panels = useMemo(() => ({
    console: (
      <ParamConsole params={params} onChange={onParamChange} activeTab={activeTab} onTabChange={onTabChange} />
    ),
    charts: <InstrumentPanel runRef={runRef} annotations={annotations} />,
    experiment: <ExperimentMode runRef={runRef} params={params} onVerdict={onVerdict} />,
    challenges: <ChallengeBoard medals={medals} progress={progress} onHint={onChallengeHint} />,
    ask: <AskElderBark faq={LAB_FAQ} />,
    wall: <ExhibitWall />,
    generations: <GenerationsView runRef={runRef} onSpeak={speak} />,
    ranch: <RanchPanel runRef={runRef} />,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [params, activeTab, annotations, medals, progress, uiTick]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex min-h-screen flex-col"
      style={{ background: `linear-gradient(180deg, ${STORY.pineDeep} 0%, ${STORY.pine} 45%, ${STORY.meadow} 100%)` }}
    >
      {/* Header */}
      <header className="flex items-center gap-2 px-3 py-2.5 sm:px-5" style={{ fontFamily: FONT_STORY }}>
        <Button variant="ghost" size="sm" className="text-white/90 hover:bg-white/10" onClick={() => { setRunning(false); window.location.hash = ''; window.location.reload(); }}>
          ← Back
        </Button>
        <h1 className="flex-1 text-lg font-bold sm:text-2xl" style={{ color: STORY.paper }}>🔬 The Lab</h1>
        <button
          type="button"
          onClick={() => { setRunning((r) => { runningRef.current = !r; return !r; }); }}
          className="rounded-full px-3 py-1.5 text-xs font-bold"
          style={{ background: running ? STORY.paper : STORY.honeySoft, color: running ? STORY.pine : '#4A3416' }}
        >
          {running ? '⏸ Pause' : '▶ Run'}
        </button>
        <button
          type="button"
          onClick={() => {
            const fresh = createLabRun(paramsRef.current);
            runRef.current = fresh;
            setAnnotations([]);
            setElderCard({ title: 'Fresh meadow', text: 'Same seed, same start. Now change one thing and watch what the meadow says.' });
          }}
          className="rounded-full px-3 py-1.5 text-xs font-bold"
          style={{ background: STORY.paper, color: STORY.pine }}
        >
          ↺ Reset run
        </button>
      </header>

      <div className="grid flex-1 grid-cols-1 gap-3 px-3 pb-3 sm:px-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* Meadow + scenario column */}
        <div className="flex min-w-0 flex-col gap-3">
          <MeadowCanvas
            runRef={runRef}
            running={running}
            hour={snapshotHour}
            day={snapshotDay}
            phase={snapshotPhase}
          />
          <ScenarioBar params={params} onLoad={onScenarioLoad} />
          {/* Send a front now — the Weather tab's magic buttons */}
          <div className="flex items-center gap-1.5" style={{ fontFamily: FONT_STORY }}>
            <span className="text-[11px] font-bold uppercase tracking-widest" style={{ color: 'rgba(251,246,234,0.75)' }}>Send a front</span>
            {([['rain', '🌧'], ['sun', '☀️'], ['fog', '🌫']] as const).map(([kind, emoji]) => (
              <button
                key={kind}
                type="button"
                onClick={() => sendFront(kind)}
                className="rounded-full px-2.5 py-1 text-sm"
                style={{ background: 'rgba(251,246,234,0.92)', border: `1.5px solid ${STORY.paperEdge}` }}
                aria-label={`Send a ${kind} front`}
              >
                {emoji}
              </button>
            ))}
          </div>
          {elderCard && (
            <motion.div
              key={elderCard.title}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              style={{ ...paperPanel, padding: 12, fontFamily: FONT_STORY }}
              className="cursor-pointer"
              onClick={() => setElderCard(null)}
            >
              <div className="mb-1 flex items-center gap-2">
                <span className="text-lg">🧭</span>
                <span className="text-xs font-bold uppercase tracking-widest" style={{ color: STORY.bark }}>Elder Bark</span>
                <span className="ml-auto text-[10px]" style={{ color: STORY.inkSoft }}>tap to close</span>
              </div>
              <p className="text-sm italic leading-relaxed" style={{ color: STORY.ink }}>“{elderCard.text}”</p>
            </motion.div>
          )}
        </div>

        {/* Workbench column */}
        <div className="flex min-w-0 flex-col gap-3">
          {/* Panel switcher */}
          <nav className="flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Lab panels" style={{ fontFamily: FONT_STORY }}>
            {PANELS.map((p) => {
              const active = panel === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPanel(p.id)}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-bold"
                  style={{
                    background: active ? STORY.honeySoft : 'rgba(251,246,234,0.92)',
                    color: active ? '#4A3416' : STORY.ink,
                    border: `1.5px solid ${active ? STORY.honeyDeep : STORY.paperEdge}`,
                    boxShadow: STORY.shadowSoft,
                  }}
                >
                  <span aria-hidden>{p.emoji}</span>
                  {p.label}
                </button>
              );
            })}
          </nav>

          <motion.div key={panel} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }}>
            {panels[panel]}
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
