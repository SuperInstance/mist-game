// Small DOM/string helpers shared by the web port screens.

/** Escape a string for safe interpolation into innerHTML. */
export function esc(s: unknown): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatTime(seconds: number): string {
  return `${seconds.toFixed(1)}s`;
}

export function starsHtml(stars: number, size = ''): string {
  let out = '';
  for (let i = 1; i <= 3; i++) {
    out += `<span class="star ${size} ${i <= stars ? 'lit' : ''}">★</span>`;
  }
  return out;
}
