// ============================================================
// MIST web port — Teachings Codex.
// Surfaces the legacy AI-concept teachings from
// src/lib/game/teachings.ts (no longer wired into the live app)
// plus the legacy discovery catalog, grouped by world.
// ============================================================

import {
  farmTeachings, forestTeachings, villageTeachings, mountainTeachings,
  meadowTeachings, lakeTeachings, ruinsTeachings, skyTeachings,
} from '../src/lib/game/teachings';
import { allDiscoveries } from '../src/lib/game/discoveries';
import type { Teaching } from '../src/lib/game/types';
import { esc } from './util';

const WORLD_GROUPS: { key: string; label: string; icon: string; teachings: Teaching[] }[] = [
  { key: 'farm', label: 'Farm — Pattern Recognition & Classification', icon: '🌾', teachings: farmTeachings },
  { key: 'forest', label: 'Forest — Search & Optimization', icon: '🌲', teachings: forestTeachings },
  { key: 'village', label: 'Village — Data & Society', icon: '🏘️', teachings: villageTeachings },
  { key: 'mountain', label: 'Mountain — Training & Improvement', icon: '⛰️', teachings: mountainTeachings },
  { key: 'meadow', label: 'Meadow — Emergence & Systems', icon: '🌼', teachings: meadowTeachings },
  { key: 'lake', label: 'Lake — Evaluation & Reflection', icon: '🏞️', teachings: lakeTeachings },
  { key: 'ruins', label: 'Ruins — History of AI', icon: '🏛️', teachings: ruinsTeachings },
  { key: 'sky', label: 'Sky — Frontiers & Futures', icon: '☁️', teachings: skyTeachings },
];

export function renderTeachings(app: HTMLElement): void {
  const groups = WORLD_GROUPS.map(group => {
    const entries = group.teachings.map(t => `
      <details class="card teaching-card">
        <summary>
          <span class="teaching-insight">${esc(t.insight)}</span>
          <span class="teaching-concept">${esc(t.aiConcept)}</span>
          ${t.major ? '<span class="teaching-major">★ major</span>' : ''}
        </summary>
        <div class="teaching-body">
          <p class="teaching-text">${esc(t.text)}</p>
          <p class="teaching-ai"><b>AI Concept — ${esc(t.aiConcept)}:</b> ${esc(t.aiExplanation)}</p>
          ${t.dialogSteps?.length ? `<div class="teaching-steps">
            ${t.dialogSteps.map(s => `<p class="teaching-step"><b>${esc(s.speaker)}:</b> ${esc(s.text)}</p>`).join('')}
          </div>` : ''}
        </div>
      </details>`).join('');

    const discoveries = allDiscoveries.filter(d => d.world === group.key);
    const discHtml = discoveries.length ? `
      <div class="teaching-discoveries">
        ${discoveries.map(d => `<span class="teaching-discovery" title="${esc(d.hint ?? '')}">${d.emoji} ${esc(d.name)} <i>(${esc(d.aiConcept)})</i></span>`).join('')}
      </div>` : '';

    return `
      <div class="rank-section">
        <div class="rank-header"><h3>${group.icon} ${esc(group.label)}</h3></div>
        ${entries}
        ${discHtml}
      </div>`;
  }).join('');

  app.innerHTML = `
  <div class="screen screen-menu screen-teachings">
    <div class="panel">
      <div class="panel-header">
        <button class="btn btn-ghost" data-action="teachings-back">← Back</button>
        <h2>Teachings Codex 📚</h2>
      </div>
      <p class="panel-blurb">Elder Bark's collected wisdom — every lesson connects the puppy's world to a real idea from machine learning. Tap a teaching to read it.</p>
      ${groups}
    </div>
  </div>`;
}
