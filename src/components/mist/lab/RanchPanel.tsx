'use client';

// ============================================================
// RanchPanel — the Mellon wing's ranch dashboard.
// ranch.ts's slow systems made visible: the season wheel, the
// land's health (the ground keeps books), the trade ledger,
// and the inherited danger heatmap. Reads the SAME ranch the
// Generations view reads (labRanch singleton, stepped in
// lockstep with the lab's sim — "two sims, one flock").
// ============================================================

/* eslint-disable react-hooks/refs -- the LabRun is an external engine system;
   low-frequency render reads are the intended bridge. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { getRanchSnapshot, SEASONS, type RanchSnapshot, type SeasonName } from '@/lib/game/ranch';
import { syncLabRanch } from '@/lib/game/labRanch';
import type { LabRun } from '@/lib/game/labEngine';
import { MELLON_VIEW_LINES, RANCH_CHANNEL_LINES } from '@/lib/game/labVoice';
import { speak } from '@/lib/mist/audio';
import { STORY, paperPanel, FONT_STORY } from '@/components/mist/tokens';

interface RanchPanelProps {
  runRef: React.RefObject<LabRun | null>;
}

const SEASON_ICON: Record<SeasonName, string> = { spring: '🌸', summer: '☀️', autumn: '🍂', winter: '❄️' };
const LEDGER_ICON: Record<RanchSnapshot['economy']['ledger'][number]['kind'], string> = {
  shear: '✂️', spin: '🧵', trade: '🪙', 'buy-hay': '🌾', 'feed-day': '🐑', 'auto-buy': '🛒',
};

/** Tiny heat grid — land quality or danger, cells colored 0..1. */
function HeatGrid({
  cells, width, height, tone,
}: { cells: Array<{ x: number; y: number; v: number }>; width: number; height: number; tone: 'land' | 'danger' }): React.ReactElement {
  const byPos = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of cells) m.set(`${c.x},${c.y}`, c.v);
    return m;
  }, [cells]);
  return (
    <div
      className="grid gap-[1px] rounded-md p-1"
      style={{ gridTemplateColumns: `repeat(${width}, 1fr)`, background: 'rgba(46,36,26,0.12)', width: '100%' }}
      role="img"
      aria-label={tone === 'land' ? 'Land health map, green is healthy' : 'Danger map, red is where the flock has bled'}
    >
      {Array.from({ length: width * height }, (_, i) => {
        const x = i % width;
        const y = Math.floor(i / width);
        const v = byPos.get(`${x},${y}`);
        if (v === undefined) return <div key={i} style={{ background: 'rgba(46,36,26,0.05)', aspectRatio: '1' }} />;
        const color = tone === 'land'
          ? `rgba(91, 140, 90, ${0.15 + 0.85 * v})`     // meadow green
          : `rgba(193, 60, 40, ${0.15 + 0.85 * Math.min(1, v)})`; // danger red
        return <div key={i} style={{ background: color, aspectRatio: '1', borderRadius: 1 }} />;
      })}
    </div>
  );
}

function Channel({
  title, icon, line, children, color,
}: { title: string; icon: string; line: string; children: React.ReactNode; color: string }): React.ReactElement {
  return (
    <div className="flex flex-col gap-1.5 rounded-xl p-3" style={{ background: 'rgba(241,231,208,0.55)', border: `1.5px solid ${STORY.paperEdge}` }}>
      <button
        type="button"
        onClick={() => speak(line)}
        className="flex items-center gap-1.5 self-start rounded-full px-2 py-0.5"
        style={{ background: 'rgba(255,255,255,0.35)' }}
        aria-label={`Elder Bark explains ${title}`}
      >
        <span aria-hidden className="text-sm">{icon}</span>
        <span className="text-[11px] font-extrabold uppercase tracking-widest" style={{ color }}>{title}</span>
        <span aria-hidden className="text-[10px]">🐕</span>
      </button>
      {children}
    </div>
  );
}

export default function RanchPanel({ runRef }: RanchPanelProps): React.ReactElement {
  const [uiTick, setUiTick] = useState(0);
  const spokenRef = useRef(false);

  useEffect(() => {
    const iv = window.setInterval(() => setUiTick((n) => n + 1), 1000);
    return () => window.clearInterval(iv);
  }, []);

  useEffect(() => {
    if (!spokenRef.current) {
      spokenRef.current = true;
      speak(MELLON_VIEW_LINES.ranch);
    }
  }, []);

  const run = runRef.current;
  const snap = useMemo<RanchSnapshot | null>(() => {
    if (!run) return null;
    return getRanchSnapshot(syncLabRanch(run));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.sim.dayNight.day, run?.sim.dayNight.hour, uiTick]);

  if (!snap) {
    return (
      <section style={{ ...paperPanel, padding: 14, fontFamily: FONT_STORY }}>
        <p className="text-sm italic" style={{ color: STORY.inkSoft }}>The ranch books open when the meadow runs.</p>
      </section>
    );
  }

  const seasonIdx = SEASONS.indexOf(snap.season.name);
  const winterWarn = snap.season.name === 'winter' && snap.economy.hay < 4;

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col gap-3"
      style={{ ...paperPanel, padding: 14, fontFamily: FONT_STORY }}
    >
      <header className="flex items-baseline justify-between">
        <h3 className="text-sm font-bold uppercase tracking-wide" style={{ color: STORY.ink }}>🏡 The Ranch Ledger</h3>
        <span className="text-[10px] font-bold uppercase tracking-widest tabular-nums" style={{ color: STORY.inkSoft }}>
          day {snap.day} · hour {snap.hour} · {snap.tick} ticks
        </span>
      </header>

      {/* Season wheel */}
      <Channel title="Season" icon={SEASON_ICON[snap.season.name]} line={RANCH_CHANNEL_LINES.season} color={STORY.pine}>
        <div className="flex items-center gap-2">
          <div className="flex gap-1">
            {SEASONS.map((s, i) => (
              <div
                key={s}
                title={s}
                className="flex h-7 w-7 items-center justify-center rounded-full text-sm"
                style={{
                  background: i === seasonIdx ? STORY.honeySoft : 'rgba(255,255,255,0.4)',
                  border: i === seasonIdx ? `2px solid ${STORY.honeyDeep}` : '1.5px solid rgba(46,36,26,0.15)',
                  opacity: i <= seasonIdx ? 1 : 0.55,
                }}
              >
                {SEASON_ICON[s]}
              </div>
            ))}
          </div>
          <div className="text-xs" style={{ color: STORY.ink }}>
            <b className="capitalize">{snap.season.name}</b> · day {snap.season.dayOfSeason}/7 · next in {7 - snap.season.dayOfSeason + 1}d
          </div>
        </div>
        <p className="text-[10px]" style={{ color: STORY.inkSoft }}>
          grass regrowth ×{snap.season.mods.regrowth} · fleece ×{snap.season.mods.wool} · energy drain ×{snap.season.mods.energy}
        </p>
      </Channel>

      {/* Land health */}
      <Channel title="Land Health" icon="🌍" line={RANCH_CHANNEL_LINES.land} color={STORY.meadow}>
        <HeatGrid cells={(snap.land.cells ?? []).map((c: {x:number;y:number;q:number}) => ({ x: c.x, y: c.y, v: c.q }))} width={run?.world.width ?? 16} height={run?.world.height ?? 12} tone="land" />
        <div className="flex flex-wrap gap-x-3 text-[11px] font-semibold tabular-nums" style={{ color: STORY.ink }}>
          <span>avg {(snap.land.averageHealth * 100).toFixed(0)}%</span>
          <span style={{ color: snap.land.degraded > 0 ? STORY.clay : STORY.inkSoft }}>🟫 {snap.land.degraded} tired</span>
          <span style={{ color: STORY.meadow }}>🌱 {snap.land.recovering} healing</span>
        </div>
      </Channel>

      {/* Economy ledger */}
      <Channel title="Trade Ledger" icon="📒" line={RANCH_CHANNEL_LINES.economy} color={STORY.honeyDeep}>
        <div className="grid grid-cols-4 gap-1.5 text-center">
          {([
            ['🪙', Math.floor(snap.economy.coins), 'coins'],
            ['🧶', Math.floor(snap.economy.woolStock), 'wool'],
            ['🧵', Math.floor(snap.economy.thread), 'thread'],
            ['🌾', Math.floor(snap.economy.hay), 'hay'],
          ] as const).map(([emoji, n, label]) => (
            <div key={label} className="rounded-lg py-1.5" style={{ background: STORY.paper }}>
              <div className="text-sm font-bold tabular-nums" style={{ color: STORY.ink }}>{emoji} {n}</div>
              <div className="text-[9px] font-bold uppercase" style={{ color: STORY.inkSoft }}>{label}</div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-x-3 text-[10px] tabular-nums" style={{ color: STORY.inkSoft }}>
          <span>thread {snap.economy.prices.thread}🪙</span>
          <span>hay {snap.economy.prices.hay}🪙</span>
          <span>winter feed {snap.economy.feedCostPerDay}🪙/day</span>
          <span>condition {(snap.economy.averageCondition * 100).toFixed(0)}%</span>
          {snap.economy.hungry > 0 && <span style={{ color: STORY.clay, fontWeight: 700 }}>😠 {snap.economy.hungry} hungry</span>}
        </div>
        {winterWarn && (
          <p className="text-[11px] font-bold" style={{ color: STORY.clay }}>
            ⚠️ Winter and the hay loft is thin — the flock will need the market.
          </p>
        )}
        <div className="flex max-h-24 flex-col gap-0.5 overflow-y-auto">
          {snap.economy.ledger.slice(-6).reverse().map((row, i) => (
            <div key={`${row.day}-${row.kind}-${i}`} className="flex items-baseline justify-between text-[10px]" style={{ color: STORY.ink }}>
              <span className="truncate">{LEDGER_ICON[row.kind]} {row.note}</span>
              <span className="shrink-0 tabular-nums font-bold" style={{ color: row.delta >= 0 ? STORY.meadow : STORY.clay }}>
                {row.delta >= 0 ? '+' : ''}{row.delta}🪙
              </span>
            </div>
          ))}
        </div>
      </Channel>

      {/* Danger + memory */}
      <Channel title="Danger Map" icon="🦅" line={RANCH_CHANNEL_LINES.danger} color={STORY.clay}>
        <HeatGrid cells={snap.predators.dangerHeatmap} width={run?.world.width ?? 16} height={run?.world.height ?? 12} tone="danger" />
        <div className="flex flex-wrap gap-x-3 text-[11px]" style={{ color: STORY.ink }}>
          <span>{snap.predators.eagle.active ? '🦅 eagle stooping NOW' : '🦅 eagles at dawn (in season)'}</span>
          <span>{snap.predators.bear.present ? `🐻 bear at the honey tree (${snap.predators.bear.daysLeft}d left)` : '🐻 no bear'}</span>
        </div>
        <div className="flex flex-wrap gap-x-3 text-[10px]" style={{ color: STORY.inkSoft }}>
          <span>🐕 bark training {Math.round(snap.memory.barkTraining * 100)}%</span>
          <span>reach ×{snap.memory.barkReach.toFixed(2)}</span>
          <span>wariness {(snap.memory.wariness * 100).toFixed(0)}%</span>
          <span>🧠 {snap.memory.transfers} lambs born knowing</span>
        </div>
      </Channel>
    </motion.section>
  );
}
