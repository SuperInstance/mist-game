// ============================================================
// MIST — Storybook Design Tokens
// Single source of truth for the GUI palette & motion language.
// Values mirror the CSS custom properties in globals.css.
// ============================================================

export const STORY = {
  // Paper (parchment creams)
  paper: '#FBF6EA',
  paperDeep: '#F1E7D0',
  paperEdge: '#E3D3B4',
  // Ink (warm text — never pure black)
  ink: '#2E241A',
  inkSoft: '#6E615B',
  inkFaint: 'rgba(46, 36, 26, 0.55)',
  // Meadow greens
  meadow: '#5B8C5A',
  meadowSoft: '#7FAF7E',
  pine: '#2F5233',
  pineDeep: '#1F3A24',
  // Bark browns
  bark: '#6F4E37',
  barkSoft: '#8B6F47',
  // Accents
  honey: '#E8A33D',
  honeySoft: '#F2C14E',
  honeyDeep: '#C9861F',
  clay: '#C1633B', // large text/icons/UI only — never small body copy
  sage: '#A8B98A', // chip fills/backgrounds, not text
  rose: '#D98E73',
  danger: '#A8452C',
  // Effects (ink-tinted)
  shadowSoft: '0 4px 10px rgba(46,36,26,.16), 0 2px 4px rgba(46,36,26,.10)',
  shadowLift: '0 10px 24px rgba(46,36,26,.20), 0 4px 8px rgba(46,36,26,.12)',
  shadowInset: 'inset 0 1px 3px rgba(46,36,26,.15)',
} as const;

/** Serif display stack — storybook headings (no external fonts). */
export const FONT_STORY = `"Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, "Times New Roman", serif`;

/** Shared panel recipe: parchment card with soft double edge. */
export const paperPanel: React.CSSProperties = {
  background: `linear-gradient(180deg, ${STORY.paper} 0%, ${STORY.paperDeep} 100%)`,
  border: `1.5px solid ${STORY.paperEdge}`,
  borderRadius: 18,
  boxShadow: `${STORY.shadowSoft}, ${STORY.shadowInset}`,
};

/** Parchment button base for inline styles. */
export const paperButton: React.CSSProperties = {
  background: `linear-gradient(180deg, ${STORY.paper} 0%, ${STORY.paperDeep} 100%)`,
  border: `1.5px solid ${STORY.paperEdge}`,
  borderRadius: 14,
  color: STORY.ink,
  boxShadow: STORY.shadowSoft,
};

/** Honey primary button. */
export const honeyButton: React.CSSProperties = {
  background: `linear-gradient(180deg, ${STORY.honeySoft} 0%, ${STORY.honey} 100%)`,
  border: `1.5px solid rgba(111, 78, 55, 0.35)`,
  borderRadius: 16,
  color: '#4A3416',
  boxShadow: `${STORY.shadowLift}, ${STORY.shadowInset}`,
  fontWeight: 700,
};
