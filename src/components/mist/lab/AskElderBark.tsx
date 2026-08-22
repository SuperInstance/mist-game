'use client';

// ============================================================
// AskElderBark — the QA-cache chat helper.
// Free-text question → curated local FAQ match (pincher-cache
// doctrine: canned answers keyed by keyword overlap, no LLM key
// in the game) → spoken via the mist-voice worker TTS. The
// fallback line is honest about being a cache.
// ============================================================

import { useEffect, useState } from 'react';
import { matchFaq, type LabFaqEntry } from '@/lib/game/lab';
import { speak, stopSpeak, onVoiceState, unlockAudio } from '@/lib/mist/audio';
import { STORY, paperPanel, paperButton, FONT_STORY } from '@/components/mist/tokens';

interface AskElderBarkProps {
  faq: LabFaqEntry[];
  onErrorHint?: (msg: string) => void;
}

const SUGGESTIONS = ['Why do sheep flock?', 'What does rain do?', 'Who is the leader?', 'What is cohesion?'];

interface Exchange { q: string; a: string; id: string }

export default function AskElderBark({ faq }: AskElderBarkProps) {
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<Exchange[]>([]);
  const [speaking, setSpeaking] = useState(false);

  // Track voice state for the little 🔊 indicator.
  useEffect(() => {
    return onVoiceState((s) => setSpeaking(s === 'speaking' || s === 'loading'));
  }, []);

  const ask = () => {
    const q = query.trim();
    if (!q) return;
    unlockAudio();
    const hit = matchFaq(q, faq);
    if (hit) {
      setHistory((h) => [...h.slice(-4), { q, a: hit.answer, id: hit.id }]);
      speak(hit.answer);
    } else {
      setHistory((h) => [...h.slice(-4), {
        q,
        a: 'Hmm. That one is not in my old bones yet — try asking about the flock, the weather, the wolves, or your experiment. Or better: change a knob and let the meadow answer you itself.',
        id: 'fallback',
      }]);
      speak('That one is not in my old bones yet. Try asking about the flock, the weather, or your experiment.');
    }
    setQuery('');
  };

  return (
    <section style={{ ...paperPanel, padding: 14, fontFamily: FONT_STORY }}>
      <header className="mb-2 flex items-baseline justify-between">
        <h3 className="text-sm font-bold uppercase tracking-wide" style={{ color: STORY.ink }}>🐕 Ask Elder Bark</h3>
        <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: STORY.inkSoft }}>
          {speaking ? '🔊 speaking' : 'cached answers'}
        </span>
      </header>

      {history.length > 0 && (
        <div className="mb-2 flex max-h-64 flex-col gap-2 overflow-y-auto pr-1">
          {history.map((ex, i) => (
            <div key={`${ex.id}-${i}`} className="flex flex-col gap-1">
              <div className="self-end rounded-2xl rounded-br-sm px-3 py-1.5 text-xs" style={{ background: STORY.honeySoft, color: '#4A3416', maxWidth: '85%' }}>
                {ex.q}
              </div>
              <div className="self-start rounded-2xl rounded-bl-sm px-3 py-1.5 text-sm leading-snug" style={{ background: STORY.paperDeep, color: STORY.ink, border: `1px solid ${STORY.paperEdge}`, maxWidth: '92%' }}>
                {ex.a}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-1.5">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') ask(); }}
          placeholder="Ask about the meadow…"
          className="min-w-0 flex-1 rounded-lg px-2.5 py-2 text-sm"
          style={{ background: STORY.paper, border: `1.5px solid ${STORY.paperEdge}`, color: STORY.ink }}
        />
        <button
          type="button"
          onClick={ask}
          className="shrink-0 rounded-lg px-3 py-2 text-sm font-bold"
          style={{ background: STORY.honeySoft, color: '#4A3416', border: `1.5px solid ${STORY.honeyDeep}` }}
          aria-label="Ask"
        >
          Ask
        </button>
        {speaking && (
          <button
            type="button"
            onClick={() => stopSpeak()}
            className="shrink-0 rounded-lg px-2.5 py-2 text-sm"
            style={paperButton}
            aria-label="Stop speaking"
          >
            ⏹
          </button>
        )}
      </div>

      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => { setQuery(s); }}
            className="rounded-full px-2.5 py-1 text-[11px]"
            style={{ background: 'rgba(241,231,208,0.7)', border: `1px solid ${STORY.paperEdge}`, color: STORY.inkSoft }}
          >
            {s}
          </button>
        ))}
      </div>
    </section>
  );
}
