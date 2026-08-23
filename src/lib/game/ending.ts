// ═══════════════════════════════════════════════════════════════════════════
// MIST ENDING — "The negative is the cartography."
// ═══════════════════════════════════════════════════════════════════════════
//
// When the Tale is complete (every campaign level won at least once), the
// ending card plays as a StorybookDialog sequence: Mist grown old and gray
// at the muzzle, a young pup herding the flock she trained — and on the
// wall of the kennel, one small framed page: the player's FIRST REFUTED
// hypothesis from their own experiment log, dated the day the meadow said
// no. The wrong guess, honored. Because the first no is the first line of
// the map.
//
// The card is built here as pure data; EndingCard.tsx renders it through
// the existing StorybookDialog panel language.
//
// ── Ending API ─────────────────────────────────────────────────────────────
//  isCampaignComplete(levelResults)  → all 12 levels ≥ 1 star
//  buildEndingPanels(heart)          → EndingPanel[] + framed hypothesis
// ═══════════════════════════════════════════════════════════════════════════

import type { HeartSave } from './heart';
import { firstRefutedHypothesis } from './heart';

/** The 12 campaign level ids (eld-3 is the last gate). */
export const CAMPAIGN_LEVEL_IDS = [
  'app-1', 'app-2', 'app-3',
  'jrn-1', 'jrn-2', 'jrn-3',
  'mst-1', 'mst-2', 'mst-3',
  'eld-1', 'eld-2', 'eld-3',
] as const;

export function isCampaignComplete(levelResults: Record<string, { stars: number }>): boolean {
  return CAMPAIGN_LEVEL_IDS.every((id) => (levelResults[id]?.stars ?? 0) >= 1);
}

export interface EndingPanel {
  speaker: 'narrator' | 'elder_bark';
  emotion: string;
  text: string;
}

export interface EndingCardData {
  panels: EndingPanel[];
  /** The framed page on the kennel wall — the first refuted hypothesis. */
  framed: { hypothesis: string; dateIso: string; caption: string } | null;
  /** Fallback caption when the player never logged a refutation. */
  noRefutationNote: string | null;
}

/**
 * Build the ending sequence. PURE from the heart save. The framed panel is
 * always LAST so the card closes on it.
 */
export function buildEndingPanels(heart: HeartSave): EndingCardData {
  const companion = heart.companion;
  const companionName = companion?.name ?? 'Bramble';
  const companionLine = companion
    ? companion.retiredDay !== null
      ? `${companionName} is asleep in the farm meadow, white as the mist, dreaming of a puppy she once chose.`
      : `${companionName} grazes at the fence line, old and sure, and every dusk she still bleats once toward the hill — the old hello.`
    : 'The flock walks the trail without a bark now. Some of them were lambs here once.';

  const panels: EndingPanel[] = [
    {
      speaker: 'narrator',
      emotion: 'golden',
      text: 'Years pass the way weather does — gently, and all at once. The mist rolls in over the valley, and an old dog stands at the top of the hill, gray at the muzzle, ears still quick.',
    },
    {
      speaker: 'narrator',
      emotion: 'warm',
      text: 'Below her, a young pup — all paws and wonder — moves the flock along the trail. The sheep drift at her smallest bark. They were trained to listen by a dog who learned to speak here, one morning at a time.',
    },
    {
      speaker: 'narrator',
      emotion: 'soft',
      text: companionLine,
    },
    {
      speaker: 'elder_bark',
      emotion: 'wise',
      text: 'Look at the wall of your kennel, little one — look what you kept.',
    },
  ];

  const refuted = firstRefutedHypothesis(heart);
  const framed = refuted
    ? {
        hypothesis: refuted.hypothesis,
        dateIso: refuted.atIso,
        caption: 'The first time the meadow said no.',
      }
    : null;

  panels.push(
    refuted
      ? {
          speaker: 'narrator',
          emotion: 'quiet',
          text: `On the wall, one small page in a wooden frame, dated ${friendlyDate(refuted.atIso)}: "${refuted.hypothesis}" — and beneath it, in Elder Bark's careful paw: REFUTED. The wrong guess, kept. Every map begins with a no.`,
        }
      : {
          speaker: 'narrator',
          emotion: 'quiet',
          text: 'The wall of the kennel waits, one empty frame. It holds a place for the first time the meadow tells you no — because every map begins with one.',
        },
  );

  panels.push({
    speaker: 'elder_bark',
    emotion: 'proud',
    text: 'A wrong guess you kept is a lantern, not a scar. The negative is the cartography, little one — you did not just learn the meadow. You mapped it.',
  });

  return {
    panels,
    framed,
    noRefutationNote: refuted ? null : 'Sandbox a hypothesis until the meadow refutes one — the frame on the wall is waiting for it.',
  };
}

/** ISO → "March 4th, 2027" (kid-readable; falls back to the raw string). */
export function friendlyDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const day = d.getDate();
  const suffix = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th';
  return `${months[d.getMonth()]} ${day}${suffix}, ${d.getFullYear()}`;
}
