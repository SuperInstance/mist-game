'use client';

// ============================================================
// ChallengeBoard — 8 built-in experiments with live medal
// detection from the instrument log. Bests persist in
// localStorage so medals survive reloads.
// ============================================================

import { STORY, paperPanel, FONT_STORY } from '@/components/mist/tokens';
import { LAB_CHALLENGES, type LabMedals, type ChallengeState, type LabChallenge } from '@/lib/game/lab';

interface ChallengeBoardProps {
  medals: LabMedals;
  progress: Record<string, ChallengeState>;
  onHint: (challenge: LabChallenge) => void;
}

const MEDAL_EMOJI: Record<LabChallenge['medal'], string> = { gold: '🥇', silver: '🥈' };

export default function ChallengeBoard({ medals, progress, onHint }: ChallengeBoardProps) {
  const earned = LAB_CHALLENGES.filter((c) => medals[c.id]).length;
  return (
    <section style={{ ...paperPanel, padding: 14, fontFamily: FONT_STORY }}>
      <header className="mb-2 flex items-baseline justify-between">
        <h3 className="text-sm font-bold uppercase tracking-wide" style={{ color: STORY.ink }}>🏆 Challenges</h3>
        <span className="text-xs font-bold tabular-nums" style={{ color: STORY.inkSoft }}>{earned}/{LAB_CHALLENGES.length} won</span>
      </header>
      <ul className="flex flex-col gap-1.5">
        {LAB_CHALLENGES.map((c) => {
          const state = progress[c.id] ?? { achieved: false, progress: 0 };
          const won = Boolean(medals[c.id]) || state.achieved;
          return (
            <li
              key={c.id}
              className="rounded-xl px-3 py-2"
              style={{
                background: won ? 'linear-gradient(90deg, rgba(242,193,78,0.35), rgba(251,246,234,0.6))' : 'rgba(241,231,208,0.5)',
                border: `1.5px solid ${won ? STORY.honeyDeep : STORY.paperEdge}`,
              }}
            >
              <div className="flex items-center gap-2">
                <span className="text-lg" aria-hidden>{won ? MEDAL_EMOJI[c.medal] : '⭐'}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-bold" style={{ color: STORY.ink }}>{c.title}</span>
                    <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider" style={{ color: STORY.inkSoft }}>
                      {c.medal} · {c.tab}
                    </span>
                  </div>
                  <p className="text-xs leading-snug" style={{ color: STORY.inkSoft }}>{c.brief}</p>
                  {/* progress rail */}
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full" style={{ background: STORY.paperEdge }}>
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${Math.round(Math.min(1, state.progress) * 100)}%`, background: won ? STORY.honeyDeep : STORY.meadow }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onHint(c)}
                  className="shrink-0 rounded-full px-2 py-1 text-xs"
                  style={{ background: STORY.paper, border: `1px solid ${STORY.paperEdge}`, color: STORY.inkSoft }}
                  aria-label={`Hint for ${c.title}`}
                >
                  💬
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs italic" style={{ color: STORY.inkSoft }}>
        Medals are judged by the instruments, not by eyes — the same trick every fair test uses.
      </p>
    </section>
  );
}
