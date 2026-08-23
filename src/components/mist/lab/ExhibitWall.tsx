'use client';

import { useEffect, useMemo, useState, type JSX } from 'react';
import { motion } from 'framer-motion';
import { STORY, paperPanel, FONT_STORY } from '@/components/mist/tokens';
import { fetchGallery, fetchDailyExhibit, type GalleryCard, type DailyExhibit } from '@/lib/game/labApi';
import { Button } from '@/components/ui/button';

const OFFLINE_WALL: GalleryCard[] = [
  {
    slug: 'offline-bells-and-spread',
    hypothesis: 'Tying bells on the lead sheep makes the flock huddle closer',
    verdict: 'REFUTED',
    metricLabel: 'flock spread (m)',
    expectDir: 'down',
    headlineBefore: 12.4,
    headlineAfter: 15.1,
    headlinePct: 22,
    researcherRead:
      'The bells made the flock braver, not calmer — sheep wandered farther to follow the jingle. A wrong guess with a clean test is still a prize.',
    shepherd: 'Shepherd Wren',
    createdAt: Date.UTC(2026, 7, 19),
  },
  {
    slug: 'offline-rain-huddle',
    hypothesis: 'Rain makes sheep huddle into a tighter circle',
    verdict: 'CONFOUNDED',
    metricLabel: 'huddle tightness',
    expectDir: 'up',
    headlineBefore: 41,
    headlineAfter: 58,
    headlinePct: 41,
    researcherRead:
      'Rain and wolves arrived in the same hour, so we cannot tell which one packed the flock. Next time: watch a rainy day with no wolves.',
    shepherd: 'Shepherd Moss',
    createdAt: Date.UTC(2026, 7, 21),
  },
];

const VERDICT_STAMP: Record<GalleryCard['verdict'], { border: string; text: string; bg: string }> = {
  CONFIRMED: { border: '#E8A33D', text: '#E8A33D', bg: 'rgba(232, 163, 61, 0.12)' },
  REFUTED: { border: '#C1633B', text: '#C1633B', bg: 'rgba(193, 99, 59, 0.10)' },
  CONFOUNDED: { border: '#6F4E37', text: '#6F4E37', bg: 'rgba(111, 78, 55, 0.10)' },
  INCONCLUSIVE: { border: '#A8B98A', text: STORY.ink, bg: 'rgba(168, 185, 138, 0.16)' },
};

function formatDate(epochMs: number): string {
  return new Date(epochMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function summarize(card: GalleryCard): string {
  const move = card.headlinePct >= 0 ? 'up' : 'down';
  const pct = `${card.headlinePct > 0 ? '+' : ''}${card.headlinePct}%`;
  return `"${card.hypothesis}" was ${card.verdict.toLowerCase()}: ${card.metricLabel} moved ${move} from ${card.headlineBefore} to ${card.headlineAfter}, ${pct}.`;
}

function VerdictStamp({ verdict }: { verdict: GalleryCard['verdict'] }): JSX.Element {
  const v = VERDICT_STAMP[verdict];
  return (
    <span
      aria-label={`verdict: ${verdict.toLowerCase()}`}
      className="absolute right-3 top-3 rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-widest"
      style={{
        transform: 'rotate(-3deg)',
        color: v.text,
        border: `2px solid ${v.border}`,
        boxShadow: `inset 0 0 0 1.5px rgba(251, 246, 234, 0.6), 0 0 0 1.5px ${v.bg}`,
        background: v.bg,
        letterSpacing: '0.14em',
      }}
    >
      {verdict}
    </span>
  );
}

interface PlacardProps {
  card: GalleryCard;
  index: number;
  featured?: boolean;
  onSpeak?: (line: string) => void;
}

function Placard({ card, index, featured = false, onSpeak }: PlacardProps): JSX.Element {
  const pct = `${card.headlinePct > 0 ? '+' : ''}${card.headlinePct}%`;
  const wentUp = card.headlineAfter >= card.headlineBefore;
  return (
    <motion.button
      type="button"
      onClick={() => onSpeak?.(summarize(card))}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.06, 0.5), duration: 0.35, ease: 'easeOut' }}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.985 }}
      className={`relative w-full rounded-2xl text-left ${featured ? 'p-4 sm:p-5' : 'p-3'}`}
      style={{ ...paperPanel, fontFamily: FONT_STORY }}
      aria-label={summarize(card)}
    >
      <VerdictStamp verdict={card.verdict} />
      <p
        className={`italic leading-snug ${featured ? 'pr-24 text-base font-semibold sm:text-lg' : 'pr-24 text-sm font-semibold'}`}
        style={{ color: STORY.ink }}
      >
        “{card.hypothesis}”
      </p>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span
          className={`font-bold tabular-nums ${featured ? 'text-base' : 'text-sm'}`}
          style={{ color: STORY.ink }}
        >
          {card.metricLabel}: {card.headlineBefore} → {card.headlineAfter}
        </span>
        <span
          className={`rounded-full px-2 py-0.5 font-bold tabular-nums ${featured ? 'text-xs' : 'text-[11px]'}`}
          style={{ background: STORY.paperDeep, border: `1px solid ${STORY.paperEdge}`, color: STORY.inkSoft }}
        >
          {wentUp ? '▲' : '▼'} {pct}
        </span>
        <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: STORY.inkFaint }}>
          expected {card.expectDir === 'up' ? '↑' : '↓'}
        </span>
      </div>
      {card.researcherRead != null && card.researcherRead.length > 0 && (
        <p className={`mt-2 leading-snug ${featured ? 'text-sm' : 'text-xs'}`} style={{ color: STORY.inkSoft }}>
          <span className="font-bold" style={{ color: STORY.pine }}>Elder Bark’s read: </span>
          {card.researcherRead}
        </p>
      )}
      <footer
        className={`mt-2 flex items-baseline justify-between gap-2 ${featured ? 'text-xs' : 'text-[11px]'}`}
        style={{ color: STORY.inkSoft }}
      >
        <span className="truncate">🧑‍🌾 {card.shepherd ?? 'an unknown shepherd'}</span>
        <span className="shrink-0 tabular-nums">{formatDate(card.createdAt)}</span>
      </footer>
    </motion.button>
  );
}

export default function ExhibitWall({ onSpeak }: { onSpeak?: (line: string) => void }): JSX.Element {
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [wall, setWall] = useState<GalleryCard[]>([]);
  const [daily, setDaily] = useState<DailyExhibit | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = async (): Promise<void> => {
      const [dailyRes, wallRes] = await Promise.allSettled([fetchDailyExhibit(), fetchGallery()]);
      if (!alive) return;
      if (dailyRes.status === 'fulfilled') setDaily(dailyRes.value);
      if (wallRes.status === 'fulfilled') {
        setWall(wallRes.value);
        setOffline(false);
      } else {
        setWall(OFFLINE_WALL);
        setOffline(true);
      }
      setLoading(false);
    };
    void load();
    return () => {
      alive = false;
    };
  }, [attempt]);

  const bestRefutation = useMemo<GalleryCard | null>(() => {
    const refuted = wall.filter((c) => c.verdict === 'REFUTED');
    if (refuted.length === 0) return null;
    return refuted.reduce((best, c) => (Math.abs(c.headlinePct) > Math.abs(best.headlinePct) ? c : best));
  }, [wall]);

  const retry = (): void => {
    setLoading(true);
    setAttempt((a) => a + 1);
  };

  return (
    <section className="flex flex-col gap-3" style={{ ...paperPanel, padding: 16, fontFamily: FONT_STORY }}>
      <header className="flex flex-col gap-0.5">
        <h3 className="text-xs font-extrabold uppercase tracking-widest" style={{ color: STORY.ink }}>
          🖼 The Exhibit Wall — every guess, kept forever
        </h3>
        {loading ? (
          <p className="animate-pulse text-xs italic" style={{ color: STORY.inkSoft }}>
            hanging the frames…
          </p>
        ) : offline ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs italic" style={{ color: STORY.clay }}>
              📴 offline — the wall will load when the meadow has signal
            </p>
            <Button variant="outline" size="sm" onClick={retry}>
              🌬 try again
            </Button>
          </div>
        ) : (
          <p className="text-xs font-bold tabular-nums" style={{ color: STORY.inkSoft }}>
            {wall.length} {wall.length === 1 ? 'experiment' : 'experiments'} on the wall
          </p>
        )}
      </header>

      {!loading && daily != null && daily.card != null && (
        <div className="relative pt-2">
          <span
            className="absolute left-3 top-0 z-10 rounded-md px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-widest"
            style={{ background: STORY.pine, color: STORY.paper, boxShadow: STORY.shadowSoft }}
          >
            Today’s Exhibit
          </span>
          <Placard card={daily.card} index={0} featured onSpeak={onSpeak} />
          {daily.curatorNote.length > 0 && (
            <p className="mt-1.5 px-2 text-xs italic" style={{ color: STORY.inkSoft }}>
              “{daily.curatorNote}” — the curator
            </p>
          )}
        </div>
      )}

      {!loading && (
        <div className="flex max-h-[26rem] flex-col gap-4 overflow-y-auto pr-1">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {wall.map((card, i) => (
              <Placard key={card.slug} card={card} index={i} onSpeak={onSpeak} />
            ))}
          </div>
          {bestRefutation != null && (
            <div
              className="flex flex-col gap-2 rounded-2xl p-3"
              style={{ background: 'rgba(193, 99, 59, 0.08)', border: `1.5px dashed ${STORY.clay}` }}
            >
              <h4 className="text-xs font-extrabold uppercase tracking-widest" style={{ color: STORY.clay }}>
                🌟 Most Interesting Refutation of the Week
              </h4>
              <Placard card={bestRefutation} index={0} onSpeak={onSpeak} />
              <p className="px-1 text-xs italic" style={{ color: STORY.inkSoft }}>
                Wrong guesses done carefully are the meadow’s favorite teachers.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
