// Heart + Ending tests — the save that loves you back; the map of noes.
import { describe, it, expect } from 'vitest';
import {
  createHeart,
  campaignDayOf,
  withCampaignDay,
  addHerdTraining,
  recordExperiment,
  firstRefutedHypothesis,
  markHeartSeen,
  heartSeed,
} from './heart';
import {
  isCampaignComplete,
  buildEndingPanels,
  friendlyDate,
  CAMPAIGN_LEVEL_IDS,
} from './ending';
import { createCompanionState, applyBond, retireCompanion } from './companion';

const won = (ids: string[]): Record<string, { stars: number }> =>
  Object.fromEntries(ids.map((id) => [id, { stars: 2 }]));

describe('heart save', () => {
  it('campaignDay counts distinct won campaign levels — daily never counts', () => {
    expect(campaignDayOf({})).toBe(0);
    expect(campaignDayOf(won(['app-1']))).toBe(1);
    expect(campaignDayOf(won(['app-1', 'app-2', 'daily']))).toBe(2);
    // replays of the same level count once
    expect(campaignDayOf({ 'app-1': { stars: 1 }, 'app-2': { stars: 3 }, 'app-3': { stars: 0 } })).toBe(2);
  });

  it('withCampaignDay is monotonic — replays never age Mist backward', () => {
    let h = createHeart(0);
    h = withCampaignDay(h, won(['app-1', 'app-2', 'app-3', 'jrn-1']));
    expect(h.campaignDay).toBe(4);
    h = withCampaignDay(h, won(['app-1']));
    expect(h.campaignDay).toBe(4);
  });

  it('herd training saturates at 1 and never goes negative', () => {
    let h = createHeart(0);
    for (let i = 0; i < 500; i++) h = addHerdTraining(h);
    expect(h.herdTraining).toBe(1);
  });

  it('experiments append once per (hypothesis, date) and cap at 64', () => {
    let h = createHeart(0);
    const rec = { hypothesis: 'if I bark more the flock tightens', verdict: 'REFUTED' as const, atIso: '2026-08-22' };
    h = recordExperiment(h, rec);
    h = recordExperiment(h, rec); // dup — no double entry
    expect(h.experiments).toHaveLength(1);
    for (let i = 0; i < 100; i++) {
      h = recordExperiment(h, { hypothesis: `h${i}`, verdict: 'INCONCLUSIVE', atIso: `2026-09-${(i % 28) + 1}` });
    }
    expect(h.experiments.length).toBeLessThanOrEqual(64);
  });

  it('firstRefutedHypothesis returns the EARLIEST refutation', () => {
    let h = createHeart(0);
    h = recordExperiment(h, { hypothesis: 'first wrong', verdict: 'REFUTED', atIso: '2026-08-01' });
    h = recordExperiment(h, { hypothesis: 'confirmed one', verdict: 'CONFIRMED', atIso: '2026-08-02' });
    h = recordExperiment(h, { hypothesis: 'second wrong', verdict: 'REFUTED', atIso: '2026-08-03' });
    expect(firstRefutedHypothesis(h)!.hypothesis).toBe('first wrong');
  });

  it('a heart with no refutations has an empty frame, not an error', () => {
    expect(firstRefutedHypothesis(createHeart(0))).toBeNull();
  });

  it('markHeartSeen + seed are pure and stable', () => {
    const h = createHeart(12345);
    expect(h.lastSeenMs).toBe(12345);
    const h2 = markHeartSeen(h, 999);
    expect(h2.lastSeenMs).toBe(999);
    expect(heartSeed(h2)).toBe(heartSeed(h));
  });
});

describe('campaign completion', () => {
  it('complete only when all 12 levels have ≥ 1 star', () => {
    expect(isCampaignComplete({})).toBe(false);
    const almost = won(CAMPAIGN_LEVEL_IDS.slice(0, 11));
    expect(isCampaignComplete(almost)).toBe(false);
    const all = won([...CAMPAIGN_LEVEL_IDS]);
    expect(isCampaignComplete(all)).toBe(true);
    // daily + extras never hurt
    expect(isCampaignComplete({ ...all, daily: { stars: 3 } })).toBe(true);
  });
});

describe('the ending card', () => {
  it('frames the player\'s first refuted hypothesis, dated', () => {
    let h = createHeart(0);
    h = { ...h, companion: createCompanionState(h.seed, 1, 1, 0) };
    h = recordExperiment(h, { hypothesis: 'if I scatter the flock they pen faster', verdict: 'REFUTED', atIso: '2026-03-04T10:00:00Z' });
    const card = buildEndingPanels(h);
    expect(card.framed!.hypothesis).toBe('if I scatter the flock they pen faster');
    expect(card.framed!.caption).toContain('said no');
    const framedPanel = card.panels[card.panels.length - 2]!;
    expect(framedPanel.text).toContain('March 4th, 2026');
    expect(card.panels[card.panels.length - 1]!.text).toContain('cartography');
  });

  it('an un-refuting player gets the waiting-frame ending (never a dead end)', () => {
    const card = buildEndingPanels(createHeart(0));
    expect(card.framed).toBeNull();
    expect(card.noRefutationNote).toBeTruthy();
    expect(card.panels.some((p) => p.text.includes('empty frame'))).toBe(true);
  });

  it('a retired companion dozes in her own panel; an active one still greets dusk', () => {
    let h = createHeart(0);
    h = { ...h, companion: retireCompanion(createCompanionState(h.seed, 1, 1, 0), 12) };
    expect(buildEndingPanels(h).panels.some((p) => p.text.includes('asleep in the farm meadow'))).toBe(true);

    let h2 = createHeart(0);
    h2 = { ...h2, companion: applyBond(createCompanionState(h2.seed, 1, 1, 0), 'pen', 10) };
    expect(buildEndingPanels(h2).panels.some((p) => p.text.includes('bleats once toward the hill'))).toBe(true);
  });

  it('friendlyDate renders a kid-readable date and never throws', () => {
    expect(friendlyDate('2026-03-04T10:00:00Z')).toBe('March 4th, 2026');
    expect(friendlyDate('not-a-date')).toBe('not-a-date');
  });
});
