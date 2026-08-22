import { STORY } from '../tokens';

// ---------------------------------------------------------------------------
// MIST Lab — pure canvas drawing layer.
// Receives a CanvasRenderingContext2D already scaled for DPR; all sizes are
// CSS pixels. Every function is defensive: empty arrays and missing fields
// must never throw.
// ---------------------------------------------------------------------------

export interface LabViewmodel {
  world: { width: number; height: number };
  cells: Array<{ x: number; y: number; type: string; grass: number }>;
  sheep: Array<{
    id: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    fleeing: boolean;
    leader: boolean;
    penned: boolean;
    loyalty: number;
    variant: number;
  }>;
  dog: { x: number; y: number; facing: string; barkFlash: number; barkRadius: number } | null;
  weather: Array<{ x: number; y: number; kind: string; intensity: number }>;
  wolves: Array<{ x: number; y: number }>;
  fireflies: Array<{ x: number; y: number; twinkle: number }>;
  night: { darken: number; phase: string };
  windAngle: number;
  flocks: Array<{ color: string; members: number[] }>;
  showVectors: boolean;
  showFlocks: boolean;
  penCells: Array<{ x: number; y: number }>;
  forecast: Array<{ tick: number; kind: string; intensity: number }>;
}

export interface SparkOptions {
  color: string;
  fill?: boolean;
  min?: number;
  max?: number;
  annotations?: number[];
  width?: number;
}

export interface ResultCardData {
  verdict: 'CONFIRMED' | 'REFUTED' | 'INCONCLUSIVE' | 'CONFOUNDED';
  hypothesis: string;
  expectMetric: string;
  expectDir: 'up' | 'down';
  metrics: Array<{ label: string; delta: number; unit: string }>;
  note: string;
  date: string;
}

// --- small numeric / color helpers ----------------------------------------

const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : 0));

type RGB = [number, number, number];
const rgbCache = new Map<string, RGB>();

function hexToRgb(hex: string): RGB {
  let c = rgbCache.get(hex);
  if (!c) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    const n = m ? parseInt(m[1], 16) : 0;
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache.set(hex, c);
  }
  return c;
}

function rgba(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${clamp(a, 0, 1)})`;
}

/** Linear mix of two hex colors, f in 0..1. */
function mix(a: string, b: string, f: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const t = clamp(f, 0, 1);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * t);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * t);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

// --- palette derived from STORY (module scope, computed once) --------------

const WATER = '#5E8F8B'; // muted blue-teal
const WATER_DEEP = '#47716E';
const SLATE = '#3B4046'; // wolf grey-slate
const PARCHED = mix(STORY.paper, STORY.sage, 0.65);
const PEN_SAND = mix(STORY.honey, STORY.paper, 0.55);
const ROCK = mix(STORY.barkSoft, STORY.paperEdge, 0.45);
const WOOL: string[] = ['#F7F1E3', '#F1E9D5', '#EFE4CC', '#F9F4E8'];

function grassColor(g: number): string {
  const t = clamp(g, 0, 1);
  return t < 0.5
    ? mix(PARCHED, STORY.meadow, t * 2)
    : mix(STORY.meadow, STORY.pine, (t - 0.5) * 2);
}

// --- shared path helpers ----------------------------------------------------

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, points: number): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function arrowHead(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  angle: number,
  size: number,
): void {
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - Math.cos(angle - 0.45) * size, tipY - Math.sin(angle - 0.45) * size);
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - Math.cos(angle + 0.45) * size, tipY - Math.sin(angle + 0.45) * size);
}

// Glows are recorded during the terrain pass and re-drawn after night darken.
interface Glow {
  x: number;
  y: number;
  color: string;
  size: number;
}

// ===========================================================================
// drawMeadow
// ===========================================================================

export function drawMeadow(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  vm: LabViewmodel,
  t: number,
): void {
  if (!ctx || w <= 0 || h <= 0 || !vm) return;
  const time = Number.isFinite(t) ? t : 0;
  const worldW = Math.max(1, Math.floor(vm.world?.width || 1));
  const worldH = Math.max(1, Math.floor(vm.world?.height || 1));

  // Full-canvas paper, then letterbox the world to preserve grid aspect.
  ctx.fillStyle = STORY.paperDeep;
  ctx.fillRect(0, 0, w, h);

  const s = Math.max(0.5, Math.min(w / worldW, h / worldH));
  const ox = (w - worldW * s) / 2;
  const oy = (h - worldH * s) / 2;
  const darken = clamp(vm.night?.darken ?? 0, 0, 0.45);

  const glows: Glow[] = [];

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.rect(0, 0, worldW, worldH);
  ctx.clip();

  drawTerrain(ctx, vm, worldW, worldH, time, glows);
  drawWeatherBase(ctx, vm, time);
  if (vm.showFlocks) drawFlockHalos(ctx, vm);
  if (vm.showVectors) drawVectors(ctx, vm);
  drawSheepLayer(ctx, vm, time);
  drawDog(ctx, vm);
  drawWolves(ctx, vm, darken);
  drawWeatherFront(ctx, vm, time, worldW, worldH);
  if (darken > 0.005) drawNight(ctx, worldW, worldH, darken);
  drawGlows(ctx, glows, time, darken);
  drawFireflies(ctx, vm, time, darken);

  ctx.restore();

  // Frame the lab "instrument".
  ctx.strokeStyle = rgba(STORY.paperEdge, 0.9);
  ctx.lineWidth = 1;
  ctx.strokeRect(ox + 0.5, oy + 0.5, worldW * s - 1, worldH * s - 1);

  drawWindArrow(ctx, w, vm.windAngle);
  drawForecast(ctx, w, h, vm.forecast);
}

// --- terrain ----------------------------------------------------------------

function drawTerrain(
  ctx: CanvasRenderingContext2D,
  vm: LabViewmodel,
  worldW: number,
  worldH: number,
  t: number,
  glows: Glow[],
): void {
  ctx.fillStyle = STORY.meadowSoft;
  ctx.fillRect(0, 0, worldW, worldH);

  const cells = vm.cells || [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (!c) continue;
    const x = Math.floor(c.x);
    const y = Math.floor(c.y);
    if (x < 0 || y < 0 || x >= worldW || y >= worldH) continue;
    drawCell(ctx, x, y, c, t, glows);
  }

  // Subtle 1px grid — this is a lab instrument.
  ctx.strokeStyle = rgba(STORY.paperEdge, 0.4);
  ctx.lineWidth = 1 / Math.max(1, ctx.getTransform().a || 1);
  ctx.beginPath();
  for (let x = 1; x < worldW; x++) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, worldH);
  }
  for (let y = 1; y < worldH; y++) {
    ctx.moveTo(0, y);
    ctx.lineTo(worldW, y);
  }
  ctx.stroke();
}

function drawCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cell: { type: string; grass: number },
  t: number,
  glows: Glow[],
): void {
  const type = cell.type || 'grass';
  switch (type) {
    case 'water': {
      ctx.fillStyle = WATER;
      ctx.fillRect(x, y, 1, 1);
      // shimmer: two drifting highlight lines
      const ph = t * 1.6 + x * 1.3 + y * 2.1;
      ctx.strokeStyle = rgba('#FFFFFF', 0.18 + 0.12 * Math.sin(ph));
      ctx.lineWidth = 0.05;
      ctx.beginPath();
      const off = (ph * 0.1) % 0.6;
      ctx.moveTo(x + 0.15 + off, y + 0.35);
      ctx.lineTo(x + 0.45 + off, y + 0.35);
      ctx.moveTo(x + 0.3 - off * 0.5, y + 0.68);
      ctx.lineTo(x + 0.6 - off * 0.5, y + 0.68);
      ctx.stroke();
      return;
    }
    case 'rock': {
      ctx.fillStyle = ROCK;
      ctx.fillRect(x, y, 1, 1);
      ctx.fillStyle = rgba(STORY.bark, 0.35);
      ctx.beginPath();
      ctx.arc(x + 0.5, y + 0.52, 0.26, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case 'tree': {
      ctx.fillStyle = grassColor(cell.grass);
      ctx.fillRect(x, y, 1, 1);
      ctx.fillStyle = STORY.pineDeep;
      ctx.beginPath();
      ctx.arc(x + 0.5, y + 0.5, 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(STORY.pine, 0.8);
      ctx.beginPath();
      ctx.arc(x + 0.42, y + 0.42, 0.2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case 'pen': {
      ctx.fillStyle = PEN_SAND;
      ctx.fillRect(x, y, 1, 1);
      // corner posts
      ctx.fillStyle = STORY.bark;
      const r = 0.07;
      ctx.beginPath();
      ctx.arc(x + 0.12, y + 0.12, r, 0, Math.PI * 2);
      ctx.arc(x + 0.88, y + 0.12, r, 0, Math.PI * 2);
      ctx.arc(x + 0.12, y + 0.88, r, 0, Math.PI * 2);
      ctx.arc(x + 0.88, y + 0.88, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(STORY.bark, 0.5);
      ctx.lineWidth = 0.05;
      ctx.strokeRect(x + 0.12, y + 0.12, 0.76, 0.76);
      return;
    }
    case 'campfire': {
      ctx.fillStyle = mix(STORY.barkSoft, STORY.paper, 0.4);
      ctx.fillRect(x, y, 1, 1);
      // logs
      ctx.strokeStyle = STORY.bark;
      ctx.lineWidth = 0.09;
      ctx.beginPath();
      ctx.moveTo(x + 0.28, y + 0.66);
      ctx.lineTo(x + 0.72, y + 0.58);
      ctx.moveTo(x + 0.3, y + 0.56);
      ctx.lineTo(x + 0.7, y + 0.68);
      ctx.stroke();
      // ember pulse
      const p = 0.12 + 0.03 * Math.sin(t * 5 + x);
      ctx.fillStyle = STORY.honey;
      ctx.beginPath();
      ctx.arc(x + 0.5, y + 0.55, p, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = STORY.clay;
      ctx.beginPath();
      ctx.arc(x + 0.5, y + 0.55, p * 0.5, 0, Math.PI * 2);
      ctx.fill();
      glows.push({ x: x + 0.5, y: y + 0.5, color: STORY.honey, size: 1.4 });
      return;
    }
    case 'crystal': {
      ctx.fillStyle = mix(STORY.sage, STORY.meadow, 0.45);
      ctx.fillRect(x, y, 1, 1);
      ctx.fillStyle = mix(STORY.sage, '#FFFFFF', 0.35);
      ctx.beginPath();
      ctx.moveTo(x + 0.5, y + 0.18);
      ctx.lineTo(x + 0.68, y + 0.5);
      ctx.lineTo(x + 0.5, y + 0.82);
      ctx.lineTo(x + 0.32, y + 0.5);
      ctx.closePath();
      ctx.fill();
      glows.push({ x: x + 0.5, y: y + 0.5, color: STORY.sage, size: 1.0 });
      return;
    }
    case 'flower': {
      ctx.fillStyle = grassColor(cell.grass);
      ctx.fillRect(x, y, 1, 1);
      ctx.fillStyle = STORY.rose;
      ctx.beginPath();
      ctx.arc(x + 0.3, y + 0.35, 0.08, 0, Math.PI * 2);
      ctx.arc(x + 0.62, y + 0.58, 0.08, 0, Math.PI * 2);
      ctx.arc(x + 0.42, y + 0.74, 0.07, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    default: {
      // grass (and unknown types)
      ctx.fillStyle = grassColor(cell.grass);
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

// --- weather ----------------------------------------------------------------

/** Cell tints / overlays drawn under the actors. */
function drawWeatherBase(ctx: CanvasRenderingContext2D, vm: LabViewmodel, t: number): void {
  const weather = vm.weather || [];
  let anySun = false;
  for (let i = 0; i < weather.length; i++) {
    const wc = weather[i];
    if (!wc) continue;
    const inten = clamp(wc.intensity ?? 0, 0, 1);
    if (inten <= 0.01) continue;
    if (wc.kind === 'rain') {
      ctx.fillStyle = rgba(STORY.ink, 0.1 * inten);
      ctx.fillRect(wc.x, wc.y, 1, 1);
    } else if (wc.kind === 'sun') {
      ctx.fillStyle = rgba(STORY.honey, 0.14 * inten);
      ctx.fillRect(wc.x, wc.y, 1, 1);
      anySun = true;
    }
  }
  // drifting light shafts across sunlit patches
  if (anySun) {
    ctx.save();
    ctx.strokeStyle = rgba(STORY.honeySoft, 0.12);
    ctx.lineWidth = 0.5;
    const drift = (t * 0.15) % 4;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const bx = i * 3.5 + drift;
      ctx.moveTo(bx, -1);
      ctx.lineTo(bx - 2.5, 8);
    }
    ctx.stroke();
    ctx.restore();
  }
}

/** Animated streaks / blobs drawn over the actors. */
function drawWeatherFront(
  ctx: CanvasRenderingContext2D,
  vm: LabViewmodel,
  t: number,
  worldW: number,
  worldH: number,
): void {
  const weather = vm.weather || [];
  // Batch rain streaks into a single stroke pass.
  ctx.lineWidth = 0.04;
  let rainOpen = false;
  for (let i = 0; i < weather.length; i++) {
    const wc = weather[i];
    if (!wc) continue;
    const inten = clamp(wc.intensity ?? 0, 0, 1);
    if (inten <= 0.01) continue;
    if (wc.kind === 'rain') {
      if (!rainOpen) {
        ctx.beginPath();
        rainOpen = true;
      }
      for (let k = 0; k < 3; k++) {
        const ph = (t * 2.2 + wc.x * 0.37 + wc.y * 0.11 + k * 0.33) % 1;
        const sx = wc.x + 0.2 + k * 0.3 + ph * 0.15;
        const sy = wc.y + ph * 0.9;
        ctx.moveTo(sx, sy - 0.28);
        ctx.lineTo(sx + 0.1, sy);
      }
    } else if (wc.kind === 'fog') {
      // soft horizontal blobs drifting sideways
      ctx.fillStyle = rgba('#FDFBF4', 0.2 * inten);
      for (let k = 0; k < 2; k++) {
        const cx = wc.x + 0.5 + Math.sin(t * 0.6 + wc.y * 1.7 + k * 2.1) * 0.35;
        const cy = wc.y + 0.35 + k * 0.3;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 0.65, 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  if (rainOpen) {
    ctx.strokeStyle = rgba(WATER_DEEP, 0.4);
    ctx.stroke();
  }
  void worldW;
  void worldH;
}

// --- flocks & vectors ---------------------------------------------------------

function drawFlockHalos(ctx: CanvasRenderingContext2D, vm: LabViewmodel): void {
  const flocks = vm.flocks || [];
  const sheep = vm.sheep || [];
  for (let i = 0; i < flocks.length; i++) {
    const f = flocks[i];
    if (!f || !f.color || !f.members) continue;
    ctx.fillStyle = rgba(f.color, 0.15);
    ctx.beginPath();
    for (let m = 0; m < f.members.length; m++) {
      const sh = sheep[f.members[m]];
      if (!sh) continue;
      ctx.moveTo(sh.x + 0.55, sh.y);
      ctx.arc(sh.x, sh.y, 0.55, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

function drawVectors(ctx: CanvasRenderingContext2D, vm: LabViewmodel): void {
  const sheep = vm.sheep || [];
  ctx.strokeStyle = rgba(STORY.ink, 0.65);
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  for (let i = 0; i < sheep.length; i++) {
    const sh = sheep[i];
    if (!sh) continue;
    const vx = sh.vx || 0;
    const vy = sh.vy || 0;
    const sp = Math.hypot(vx, vy);
    if (sp < 0.01) continue;
    const ex = sh.x + vx * 0.6;
    const ey = sh.y + vy * 0.6;
    ctx.moveTo(sh.x, sh.y);
    ctx.lineTo(ex, ey);
    arrowHead(ctx, ex, ey, Math.atan2(vy, vx), 0.14);
  }
  ctx.stroke();
}

// --- sheep --------------------------------------------------------------------

function drawSheepLayer(ctx: CanvasRenderingContext2D, vm: LabViewmodel, t: number): void {
  const sheep = vm.sheep || [];
  for (let i = 0; i < sheep.length; i++) {
    const sh = sheep[i];
    if (!sh) continue;
    const vx = sh.vx || 0;
    const vy = sh.vy || 0;
    const sp = Math.hypot(vx, vy);
    const angle = sp > 0.01 ? Math.atan2(vy, vx) : 0;
    const wool = mix(WOOL[(sh.variant | 0) & 3], STORY.honey, clamp(sh.loyalty ?? 0, 0, 1) * 0.25);

    ctx.save();
    ctx.translate(sh.x, sh.y);
    if (sh.penned) ctx.globalAlpha = 0.6;

    // soft shadow
    ctx.fillStyle = rgba(STORY.ink, 0.16);
    ctx.beginPath();
    ctx.ellipse(0.03, 0.3, 0.3, 0.12, 0, 0, Math.PI * 2);
    ctx.fill();

    // fluffy body; fleeing sheep stretch along their motion
    ctx.save();
    if (sh.fleeing) {
      ctx.rotate(angle);
      ctx.scale(1.18, 0.88);
      ctx.rotate(-angle);
    }
    ctx.fillStyle = wool;
    ctx.beginPath();
    ctx.arc(0, 0, 0.32, 0, Math.PI * 2);
    ctx.fill();
    // fluff bumps
    ctx.beginPath();
    ctx.arc(-0.18, -0.16, 0.14, 0, Math.PI * 2);
    ctx.arc(0.16, -0.18, 0.13, 0, Math.PI * 2);
    ctx.arc(0.05, 0.2, 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // face dot toward velocity
    if (sp > 0.01) {
      ctx.fillStyle = STORY.ink;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * 0.24, Math.sin(angle) * 0.24, 0.06, 0, Math.PI * 2);
      ctx.fill();
    }

    // fleeing dust puff behind
    if (sh.fleeing) {
      const ph = 0.5 + 0.5 * Math.sin(t * 9 + sh.x * 7 + sh.y * 13);
      ctx.fillStyle = rgba(STORY.paperEdge, 0.45 * (0.4 + 0.6 * ph));
      ctx.beginPath();
      ctx.arc(-Math.cos(angle) * 0.42, -Math.sin(angle) * 0.42 + 0.1, 0.13 + 0.05 * ph, 0, Math.PI * 2);
      ctx.fill();
    }

    // leader crown star
    if (sh.leader) {
      ctx.fillStyle = STORY.honey;
      star(ctx, 0, -0.52, 0.13, 5);
      ctx.fill();
    }

    // penned tick: tiny fence bracket under the sheep
    if (sh.penned) {
      ctx.strokeStyle = rgba(STORY.bark, 0.8);
      ctx.lineWidth = 0.05;
      ctx.beginPath();
      ctx.moveTo(-0.18, 0.46);
      ctx.lineTo(-0.18, 0.36);
      ctx.moveTo(0.18, 0.46);
      ctx.lineTo(0.18, 0.36);
      ctx.moveTo(-0.18, 0.42);
      ctx.lineTo(0.18, 0.42);
      ctx.stroke();
    }

    ctx.restore();
  }
}

// --- dog ----------------------------------------------------------------------

const FACING: Record<string, number> = {
  right: 0,
  down: Math.PI / 2,
  left: Math.PI,
  up: -Math.PI / 2,
};

function drawDog(ctx: CanvasRenderingContext2D, vm: LabViewmodel): void {
  const dog = vm.dog;
  if (!dog) return;
  const angle = FACING[dog.facing] ?? 0;

  ctx.save();
  ctx.translate(dog.x || 0, dog.y || 0);

  ctx.fillStyle = rgba(STORY.ink, 0.16);
  ctx.beginPath();
  ctx.ellipse(0.02, 0.26, 0.26, 0.1, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(angle);
  ctx.fillStyle = STORY.bark;
  ctx.beginPath();
  ctx.arc(0, 0, 0.28, 0, Math.PI * 2);
  ctx.fill();
  // snout + ear
  ctx.fillStyle = STORY.barkSoft;
  ctx.beginPath();
  ctx.arc(0.22, 0, 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = STORY.bark;
  ctx.beginPath();
  ctx.moveTo(-0.1, -0.2);
  ctx.lineTo(0.02, -0.42);
  ctx.lineTo(0.12, -0.18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // bark flash: expanding honey ring, radius = flash * barkRadius cells
  const flash = clamp(dog.barkFlash ?? 0, 0, 1);
  if (flash > 0.01 && (dog.barkRadius || 0) > 0) {
    ctx.strokeStyle = rgba(STORY.honey, (1 - flash) * 0.8);
    ctx.lineWidth = 0.08;
    ctx.beginPath();
    ctx.arc(dog.x || 0, dog.y || 0, flash * (dog.barkRadius || 0), 0, Math.PI * 2);
    ctx.stroke();
  }
}

// --- wolves -------------------------------------------------------------------

function drawWolves(ctx: CanvasRenderingContext2D, vm: LabViewmodel, darken: number): void {
  const wolves = vm.wolves || [];
  if (!wolves.length) return;
  const alpha = 0.55 + darken; // more visible at night
  for (let i = 0; i < wolves.length; i++) {
    const wf = wolves[i];
    if (!wf) continue;
    ctx.save();
    ctx.translate(wf.x || 0, wf.y || 0);
    ctx.fillStyle = rgba(SLATE, alpha);
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.32, 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    // ears
    ctx.beginPath();
    ctx.moveTo(-0.14, -0.16);
    ctx.lineTo(-0.08, -0.34);
    ctx.lineTo(0, -0.16);
    ctx.moveTo(0.06, -0.16);
    ctx.lineTo(0.12, -0.34);
    ctx.lineTo(0.2, -0.14);
    ctx.fill();
    // ember eyes
    ctx.fillStyle = rgba(STORY.clay, 0.6 + darken);
    ctx.beginPath();
    ctx.arc(-0.08, -0.04, 0.045, 0, Math.PI * 2);
    ctx.arc(0.1, -0.04, 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// --- night, glows, fireflies ----------------------------------------------------

function drawNight(
  ctx: CanvasRenderingContext2D,
  worldW: number,
  worldH: number,
  darken: number,
): void {
  // multiply-darken the whole scene
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  const shade = Math.round(255 * (1 - darken));
  ctx.fillStyle = `rgb(${shade},${Math.round(shade * 0.96)},${Math.round(shade * 0.9)})`;
  ctx.fillRect(0, 0, worldW, worldH);
  ctx.restore();

  // soft radial vignette
  const g = ctx.createRadialGradient(
    worldW / 2,
    worldH / 2,
    Math.min(worldW, worldH) * 0.35,
    worldW / 2,
    worldH / 2,
    Math.max(worldW, worldH) * 0.75,
  );
  g.addColorStop(0, rgba(STORY.ink, 0));
  g.addColorStop(1, rgba(STORY.ink, darken * 0.7));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, worldW, worldH);
}

/** Campfire / crystal glows punch through the night layer. */
function drawGlows(
  ctx: CanvasRenderingContext2D,
  glows: Glow[],
  t: number,
  darken: number,
): void {
  for (let i = 0; i < glows.length; i++) {
    const gl = glows[i];
    const pulse = 0.85 + 0.15 * Math.sin(t * 4 + gl.x * 3 + gl.y);
    const radius = gl.size * pulse;
    const a = 0.22 + darken * 0.9; // stronger at night
    const g = ctx.createRadialGradient(gl.x, gl.y, 0, gl.x, gl.y, radius);
    g.addColorStop(0, rgba(gl.color, a));
    g.addColorStop(1, rgba(gl.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(gl.x, gl.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFireflies(
  ctx: CanvasRenderingContext2D,
  vm: LabViewmodel,
  t: number,
  darken: number,
): void {
  const flies = vm.fireflies || [];
  for (let i = 0; i < flies.length; i++) {
    const f = flies[i];
    if (!f) continue;
    const a = 0.4 + 0.6 * Math.abs(Math.sin(t * 3 + (f.twinkle || 0) * 6.28));
    const boost = 1 + darken; // read through the night
    ctx.fillStyle = rgba(STORY.honey, clamp(a * boost * 0.35, 0, 1));
    ctx.beginPath();
    ctx.arc(f.x || 0, f.y || 0, 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(STORY.honeySoft, clamp(a * boost, 0, 1));
    ctx.beginPath();
    ctx.arc(f.x || 0, f.y || 0, 0.055, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- screen-space overlays: wind arrow, forecast strip -------------------------

function drawWindArrow(ctx: CanvasRenderingContext2D, w: number, windAngle: number): void {
  const cx = w - 34;
  const cy = 34;
  if (cx < 20) return;
  ctx.save();
  ctx.strokeStyle = rgba(STORY.sage, 0.7);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, Math.PI * 2);
  ctx.stroke();
  const a = Number.isFinite(windAngle) ? windAngle : 0;
  ctx.strokeStyle = STORY.inkSoft;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(a) * 9, cy - Math.sin(a) * 9);
  ctx.lineTo(cx + Math.cos(a) * 9, cy + Math.sin(a) * 9);
  arrowHead(ctx, cx + Math.cos(a) * 9, cy + Math.sin(a) * 9, a, 5);
  ctx.stroke();
  ctx.restore();
}

function drawForecast(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  forecast: LabViewmodel['forecast'],
): void {
  const list = forecast || [];
  const sq = 10;
  const gap = 3;
  const y = h - 18; // 14px-tall strip along the bottom edge
  if (y < 4) return;
  for (let i = 0; i < 20; i++) {
    const x = 8 + i * (sq + gap);
    if (x + sq > w - 8) break;
    const entry = list[i];
    const kind = entry?.kind || 'clear';
    const inten = clamp(entry?.intensity ?? 0, 0, 1);
    if (kind === 'rain') {
      ctx.fillStyle = rgba(WATER, 0.35 + 0.55 * inten);
      ctx.fillRect(x, y + 2, sq, sq);
    } else if (kind === 'sun') {
      ctx.fillStyle = rgba(STORY.honey, 0.35 + 0.55 * inten);
      ctx.fillRect(x, y + 2, sq, sq);
    } else if (kind === 'fog') {
      ctx.fillStyle = rgba(STORY.paperEdge, 0.9);
      ctx.fillRect(x, y + 2, sq, sq);
    } else {
      // clear / missing: transparent outline
      ctx.strokeStyle = rgba(STORY.inkSoft, entry ? 0.45 : 0.2);
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 2.5, sq - 1, sq - 1);
    }
  }
}

// ===========================================================================
// drawSparkline
// ===========================================================================

export function drawSparkline(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  series: number[],
  opts: SparkOptions,
): void {
  if (!ctx || w <= 0 || h <= 0 || !opts) return;
  const data = (series || []).filter((v) => Number.isFinite(v));
  if (!data.length) return;

  let lo = opts.min ?? Infinity;
  let hi = opts.max ?? -Infinity;
  if (lo === Infinity || hi === -Infinity) {
    lo = Infinity;
    hi = -Infinity;
    for (let i = 0; i < data.length; i++) {
      if (data[i] < lo) lo = data[i];
      if (data[i] > hi) hi = data[i];
    }
  }
  if (hi < lo) {
    const tmp = lo;
    lo = hi;
    hi = tmp;
  }
  // 10% padding around the observed range
  const range = hi - lo || Math.abs(hi) || 1;
  lo -= range * 0.1;
  hi += range * 0.1;

  const n = data.length;
  const px = (i: number): number => (n > 1 ? (i / (n - 1)) * w : w / 2);
  const py = (v: number): number => h - ((v - lo) / (hi - lo)) * h;

  // soft gradient fill under the line
  if (opts.fill !== false) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, rgba(opts.color, 0.28));
    g.addColorStop(1, rgba(opts.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(px(0), h);
    for (let i = 0; i < n; i++) ctx.lineTo(px(i), py(data[i]));
    ctx.lineTo(px(n - 1), h);
    ctx.closePath();
    ctx.fill();
  }

  // annotation markers: vertical honey ticks at given indices
  const notes = opts.annotations || [];
  if (notes.length) {
    ctx.strokeStyle = rgba(STORY.honey, 0.75);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < notes.length; i++) {
      const idx = notes[i];
      if (!Number.isFinite(idx) || idx < 0 || idx > n - 1) continue;
      const x = px(Math.round(idx));
      ctx.moveTo(x, 2);
      ctx.lineTo(x, h - 2);
    }
    ctx.stroke();
  }

  // the line itself
  ctx.strokeStyle = opts.color;
  ctx.lineWidth = opts.width ?? 2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    if (i === 0) ctx.moveTo(px(i), py(data[i]));
    else ctx.lineTo(px(i), py(data[i]));
  }
  ctx.stroke();

  // last-point dot
  ctx.fillStyle = opts.color;
  ctx.beginPath();
  ctx.arc(px(n - 1), py(data[n - 1]), 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = STORY.paper;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// ===========================================================================
// renderResultCard — 1080x720 downloadable parchment card
// ===========================================================================

const VERDICT_COLORS: Record<ResultCardData['verdict'], string> = {
  CONFIRMED: STORY.honey,
  REFUTED: STORY.danger,
  INCONCLUSIVE: STORY.sage,
  CONFOUNDED: STORY.ink,
};

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = (text || '').split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = words[i];
      if (lines.length >= maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

export function renderResultCard(canvas: HTMLCanvasElement, card: ResultCardData): void {
  if (!canvas || !card) return;
  const W = 1080;
  const H = 720;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const verdict = VERDICT_COLORS[card.verdict] ? card.verdict : 'INCONCLUSIVE';
  const stampColor = VERDICT_COLORS[verdict];

  // parchment background
  ctx.fillStyle = STORY.paper;
  ctx.fillRect(0, 0, W, H);

  // soft edge border: wide wash + thin keyline
  ctx.strokeStyle = rgba(STORY.paperEdge, 0.8);
  ctx.lineWidth = 18;
  roundedRect(ctx, 18, 18, W - 36, H - 36, 22);
  ctx.stroke();
  ctx.strokeStyle = rgba(STORY.bark, 0.35);
  ctx.lineWidth = 2;
  roundedRect(ctx, 34, 34, W - 68, H - 68, 14);
  ctx.stroke();

  ctx.textBaseline = 'alphabetic';

  // header
  ctx.fillStyle = STORY.inkSoft;
  ctx.font = '600 22px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('M I S T   L A B  ·  F I E L D   R E S U L T', 64, 92);

  // honey divider
  ctx.strokeStyle = rgba(STORY.honey, 0.8);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 112);
  ctx.lineTo(W - 64, 112);
  ctx.stroke();

  // rubber-stamp verdict badge, rotated, top-right
  ctx.save();
  ctx.translate(W - 250, 205);
  ctx.rotate((-8 * Math.PI) / 180);
  ctx.font = 'bold 52px Georgia, serif';
  const tw = ctx.measureText(verdict).width;
  const bw = tw + 56;
  const bh = 86;
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = stampColor;
  ctx.lineWidth = 5;
  roundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 10);
  ctx.stroke();
  ctx.lineWidth = 2;
  roundedRect(ctx, -bw / 2 + 8, -bh / 2 + 8, bw - 16, bh - 16, 6);
  ctx.stroke();
  ctx.fillStyle = stampColor;
  ctx.textAlign = 'center';
  ctx.fillText(verdict, 0, 18);
  ctx.restore();

  // hypothesis in italic quotes
  ctx.fillStyle = STORY.ink;
  ctx.font = 'italic 34px Georgia, serif';
  ctx.textAlign = 'left';
  const hypLines = wrapText(ctx, `“${card.hypothesis || ''}”`, W - 420, 3);
  for (let i = 0; i < hypLines.length; i++) {
    ctx.fillText(hypLines[i], 64, 180 + i * 44);
  }

  // expectation line
  const dirArrow = card.expectDir === 'down' ? '▼' : '▲';
  const dirWord = card.expectDir === 'down' ? 'down' : 'up';
  let y = 180 + hypLines.length * 44 + 34;
  ctx.font = '24px Georgia, serif';
  ctx.fillStyle = STORY.inkSoft;
  ctx.fillText(`Expected ${card.expectMetric || 'the metric'} to go ${dirWord} ${dirArrow}`, 64, y);

  // metric rows
  y += 52;
  const metrics = card.metrics || [];
  for (let i = 0; i < metrics.length && y < H - 170; i++) {
    const m = metrics[i];
    if (!m) continue;
    const delta = Number.isFinite(m.delta) ? m.delta : 0;
    const up = delta >= 0;
    ctx.font = '26px Georgia, serif';
    ctx.fillStyle = STORY.ink;
    ctx.textAlign = 'left';
    ctx.fillText(m.label || '', 64, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = up ? STORY.pine : STORY.clay;
    ctx.fillText(`${up ? '▲' : '▼'} ${Math.abs(delta)}${m.unit || ''}`, W - 64, y);
    // faint row rule
    ctx.strokeStyle = rgba(STORY.paperEdge, 0.7);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(64, y + 12);
    ctx.lineTo(W - 64, y + 12);
    ctx.stroke();
    y += 44;
  }

  // note
  if (card.note) {
    ctx.textAlign = 'left';
    ctx.font = 'italic 22px Georgia, serif';
    ctx.fillStyle = STORY.inkSoft;
    const noteLines = wrapText(ctx, card.note, W - 128, 2);
    for (let i = 0; i < noteLines.length; i++) {
      ctx.fillText(noteLines[i], 64, H - 132 + i * 28);
    }
  }

  // footer
  ctx.strokeStyle = rgba(STORY.honey, 0.8);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, H - 76);
  ctx.lineTo(W - 64, H - 76);
  ctx.stroke();
  ctx.font = '22px Georgia, serif';
  ctx.fillStyle = STORY.inkSoft;
  ctx.textAlign = 'left';
  ctx.fillText('— Elder Bark, MIST Lab', 64, H - 44);
  ctx.textAlign = 'right';
  ctx.fillText(card.date || '', W - 64, H - 44);
}
