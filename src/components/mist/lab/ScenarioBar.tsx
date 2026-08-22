'use client';

// ============================================================
// ScenarioBar — save / load / share experiments like seeds.
// Named scenarios live in localStorage; the share button copies
// a URL with the params encoded in the hash.
// ============================================================

import { useState } from 'react';
import {
  loadScenarios, upsertScenario, deleteScenario,
  type LabScenario, type LabParams, labParamsToHash,
} from '@/lib/game/lab';
import { STORY, paperButton, FONT_STORY } from '@/components/mist/tokens';

interface ScenarioBarProps {
  params: LabParams;
  onLoad: (params: LabParams) => void;
}

export default function ScenarioBar({ params, onLoad }: ScenarioBarProps) {
  const [scenarios, setScenarios] = useState<LabScenario[]>([]);
  const [name, setName] = useState('');
  const [flash, setFlash] = useState<string | null>(null);

  const refresh = () => setScenarios(loadScenarios());

  // Load once on mount (client-only by design — this bar lives under a
  // client component tree).
  if (scenarios.length === 0 && typeof window !== 'undefined' && loadScenarios().length > 0 && !flash) {
    setScenarios(loadScenarios());
    setFlash('');
  }

  const doFlash = (msg: string) => {
    setFlash(msg);
    window.setTimeout(() => setFlash(null), 2200);
  };

  const save = () => {
    const trimmed = name.trim() || `Experiment ${new Date().toLocaleDateString()}`;
    setScenarios(upsertScenario(trimmed, params));
    setName('');
    doFlash(`Saved “${trimmed}”`);
  };

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}${labParamsToHash(params)}`;
    try {
      await navigator.clipboard.writeText(url);
      doFlash('Share link copied! 🌱');
    } catch {
      window.history.replaceState(null, '', labParamsToHash(params));
      doFlash('Link is in the address bar — copy it from there.');
    }
    window.history.replaceState(null, '', labParamsToHash(params));
  };

  return (
    <section className="flex flex-col gap-2" style={{ ...paperButton, padding: 10, fontFamily: FONT_STORY }}>
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') save(); }}
          placeholder="Name this experiment…"
          className="min-w-0 flex-1 rounded-lg px-2.5 py-2 text-sm"
          style={{ background: STORY.paper, border: `1.5px solid ${STORY.paperEdge}`, color: STORY.ink }}
        />
        <button
          type="button"
          onClick={save}
          className="rounded-lg px-3 py-2 text-xs font-bold"
          style={{ background: STORY.honeySoft, color: '#4A3416', border: `1.5px solid ${STORY.honeyDeep}` }}
        >
          💾 Save
        </button>
        <button
          type="button"
          onClick={share}
          className="rounded-lg px-3 py-2 text-xs font-bold"
          style={{ background: STORY.paper, color: STORY.ink, border: `1.5px solid ${STORY.paperEdge}` }}
        >
          🔗 Share
        </button>
      </div>

      {flash && (
        <p className="text-xs font-semibold" style={{ color: STORY.pine }}>{flash}</p>
      )}

      {scenarios.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {scenarios.slice().reverse().map((s) => (
            <span
              key={s.name}
              className="inline-flex items-center gap-1 rounded-full pl-2.5 pr-1 py-1 text-xs"
              style={{ background: STORY.paper, border: `1px solid ${STORY.paperEdge}`, color: STORY.ink }}
            >
              <button
                type="button"
                className="font-semibold hover:underline"
                onClick={() => { onLoad(s.params); doFlash(`Loaded “${s.name}”`); }}
              >
                {s.name}
              </button>
              <button
                type="button"
                aria-label={`Delete ${s.name}`}
                className="rounded-full px-1.5 font-bold"
                style={{ color: STORY.danger }}
                onClick={() => { setScenarios(deleteScenario(s.name)); refresh(); }}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
