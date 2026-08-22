// MIST Quilt View — the game-as-sheet.
// Canonical cell definitions (labels + kid-plain descriptions are the teaching layer),
// snapshot builder (game state → cells), and the quiltBus pub/sub that carries
// authoritative ticks to the overlay the instant /tick returns.
// The worker (mist-quilt) holds a mirrored copy of these defs — keep in sync.

export type QuiltCellKind = 'value' | 'formula';

export interface QuiltCellMeta {
  id: string;
  group: 'dog' | 'flock' | 'weather' | 'level' | 'tts' | 'audio' | 'teach' | 'score';
  label: string;
  emoji: string;
  description: string; // plain English, for kids — "what I do"
  kind: QuiltCellKind;
  expr?: string; // for formula cells (worker evaluates; dots → underscores)
  fmt?: 'int' | 'deg' | 'pct' | 'str' | 'bool' | 'num' | 'list';
}

export const QUILT_GROUPS: Record<string, { label: string; emoji: string; color: string }> = {
  dog: { label: 'Puppy', emoji: '🐕', color: '#f59e0b' },
  flock: { label: 'Flock', emoji: '🐑', color: '#38bdf8' },
  weather: { label: 'Weather', emoji: '🌦', color: '#a78bfa' },
  level: { label: 'Quest', emoji: '🎯', color: '#34d399' },
  tts: { label: 'Voice', emoji: '🗣', color: '#fb7185' },
  audio: { label: 'Sound', emoji: '🔊', color: '#fbbf24' },
  teach: { label: 'Teachings', emoji: '🎓', color: '#c084fc' },
  score: { label: 'Score', emoji: '🏆', color: '#facc15' },
};

// Canonical layout — order is the sheet's row order within each group.
export const QUILT_CELLS: QuiltCellMeta[] = [
  // ---- puppy ----
  { id: 'dog.x', group: 'dog', label: 'Puppy X', emoji: '🐕', kind: 'value', fmt: 'num', description: 'Where the puppy is, left→right on the meadow. This number grows when she runs right.' },
  { id: 'dog.y', group: 'dog', label: 'Puppy Y', emoji: '🐕', kind: 'value', fmt: 'num', description: 'Where the puppy is, top→bottom. Grows when she runs down.' },
  { id: 'dog.heading', group: 'dog', label: 'Heading', emoji: '🧭', kind: 'value', fmt: 'deg', description: 'The way the puppy faces, like a compass needle. 0° = up, 90° = right.' },
  { id: 'dog.vx', group: 'dog', label: 'Speed X', emoji: '↔️', kind: 'value', fmt: 'num', description: 'Left/right part of the puppy\'s step. Negative = moving left.' },
  { id: 'dog.vy', group: 'dog', label: 'Speed Y', emoji: '↕️', kind: 'value', fmt: 'num', description: 'Up/down part of the puppy\'s step. Negative = moving up.' },
  { id: 'dog.speed', group: 'dog', label: 'Speed', emoji: '⚡', kind: 'formula', fmt: 'num', expr: 'Math.sqrt(dog_vx*dog_vx + dog_vy*dog_vy)', description: 'How fast the puppy runs right now = the length of her step arrow.' },
  { id: 'dog.stamina', group: 'dog', label: 'Stamina', emoji: '🔋', kind: 'value', fmt: 'pct', description: 'The puppy\'s energy battery. Running spends it; standing still recharges it.' },
  { id: 'dog.isBarking', group: 'dog', label: 'Barking?', emoji: '📢', kind: 'value', fmt: 'bool', description: 'TRUE while a bark ring is spreading. Sheep inside the ring get pushed away from the puppy.' },
  { id: 'dog.barksUsed', group: 'dog', label: 'Barks Used', emoji: '📢', kind: 'value', fmt: 'int', description: 'How many barks the puppy spent this level. Some levels only allow a few!' },
  // ---- flock ----
  { id: 'flock.count', group: 'flock', label: 'Flock Size', emoji: '🐑', kind: 'value', fmt: 'int', description: 'How many sheep are in the meadow right now.' },
  { id: 'flock.inPen', group: 'flock', label: 'In Pen', emoji: '🏠', kind: 'value', fmt: 'int', description: 'Sheep safely home in the pen. This is the main goal of every level!' },
  { id: 'flock.lost', group: 'flock', label: 'Lost', emoji: '💔', kind: 'value', fmt: 'int', description: 'Sheep that wandered off the meadow. They are gone for this level.' },
  { id: 'flock.px', group: 'flock', label: 'All X', emoji: '📎', kind: 'value', fmt: 'list', description: 'Every sheep\'s left→right position packed into one list. Together with All Y, this is the flock\'s memory.' },
  { id: 'flock.py', group: 'flock', label: 'All Y', emoji: '📎', kind: 'value', fmt: 'list', description: 'Every sheep\'s top→bottom position. Feed both lists to the formula cells to find the flock\'s middle.' },
  { id: 'flock.centroidX', group: 'flock', label: 'Centroid X', emoji: '🎯', kind: 'formula', fmt: 'num', expr: 'flock_px.reduce((a,b)=>a+b,0)/Math.max(flock_px.length,1)', description: 'The middle of the flock — the average of every sheep\'s X. The whole group acts like ONE sheep standing here.' },
  { id: 'flock.centroidY', group: 'flock', label: 'Centroid Y', emoji: '🎯', kind: 'formula', fmt: 'num', expr: 'flock_py.reduce((a,b)=>a+b,0)/Math.max(flock_py.length,1)', description: 'The middle of the flock, top→bottom. When you herd, you really move THIS point.' },
  { id: 'flock.spread', group: 'flock', label: 'Spread', emoji: '📐', kind: 'formula', fmt: 'num', expr: 'Math.sqrt(flock_px.reduce((a,b,i)=>a+Math.pow(b-flock_cx,2)+Math.pow(flock_py[i]-flock_cy,2),0)/Math.max(flock_px.length,1))', description: 'How stretched-out the flock is. Small = a tight ball (great herding). Big = sheep scattering!' },
  // ---- weather ----
  { id: 'weather.current', group: 'weather', label: 'Sky', emoji: '🌦', kind: 'value', fmt: 'str', description: 'Today\'s sky: clear, rain, fog… It changes how sheep behave and how far they can see the puppy.' },
  { id: 'weather.intensity', group: 'weather', label: 'Intensity', emoji: '💨', kind: 'value', fmt: 'pct', description: 'How strong the weather is, 0 to 1. Strong wind pushes sheep around on its own.' },
  { id: 'weather.windX', group: 'weather', label: 'Wind X', emoji: '🌬', kind: 'value', fmt: 'num', description: 'Which way the wind blows, left→right. Sheep drift with the wind.' },
  { id: 'weather.windY', group: 'weather', label: 'Wind Y', emoji: '🌬', kind: 'value', fmt: 'num', description: 'Which way the wind blows, top→bottom.' },
  { id: 'weather.mood', group: 'weather', label: 'Mood', emoji: '🌤', kind: 'formula', fmt: 'str', expr: 'weather_intensity < 0.3 ? "calm" : (weather_intensity < 0.6 ? "breezy" : "wild")', description: 'The whole sky in one word: calm, breezy, or wild. A formula that reads the intensity cell.' },
  // ---- level / quest ----
  { id: 'level.name', group: 'level', label: 'Level', emoji: '🗺', kind: 'value', fmt: 'str', description: 'The meadow you are playing right now.' },
  { id: 'level.timer', group: 'level', label: 'Clock', emoji: '⏱', kind: 'value', fmt: 'num', description: 'Seconds since the level started. The clock cell — every tick, time flows through the sheet.' },
  { id: 'quest.discoveries', group: 'level', label: 'Discoveries', emoji: '✨', kind: 'value', fmt: 'int', description: 'Sparkly secrets found this level. Each one teaches a tiny AI idea.' },
  // ---- voice ----
  { id: 'tts.state', group: 'tts', label: 'Voice Box', emoji: '🗣', kind: 'value', fmt: 'str', description: 'Is the voice box talking? SPEAKING lights up while Elder Bark is speaking to you. Watch this row glow!' },
  { id: 'tts.speaker', group: 'tts', label: 'Speaker', emoji: '👤', kind: 'value', fmt: 'str', description: 'Who is talking right now — usually Elder Bark, the wise old sheepdog.' },
  { id: 'tts.text', group: 'tts', label: 'Line', emoji: '💬', kind: 'value', fmt: 'str', description: 'The exact words being spoken. When this cell changes, sound comes out.' },
  // ---- audio ----
  { id: 'audio.lastEvent', group: 'audio', label: 'Last Sound', emoji: '🔊', kind: 'value', fmt: 'str', description: 'The newest sound the game played: a bark, a collect chime, a grassy footstep…' },
  { id: 'audio.events', group: 'audio', label: 'Sound Rate', emoji: '🎵', kind: 'value', fmt: 'int', description: 'How many sounds played this half-second. The game\'s heartbeat — you can literally hear this cell.' },
  // ---- teachings / score ----
  { id: 'teach.unlocked', group: 'teach', label: 'Teachings', emoji: '🎓', kind: 'value', fmt: 'int', description: 'Lessons unlocked in the skill tree. Each teaches the puppy a new trick — and YOU a new idea about AI.' },
  { id: 'score.total', group: 'score', label: 'Score', emoji: '🏆', kind: 'formula', fmt: 'int', expr: 'flock_inPen*100 + quest_discoveries*50 + teach_unlocked*75', description: 'The big scoreboard, computed from other cells: penned sheep ×100, discoveries ×50, teachings ×75.' },
];

export const QUILT_CELL_IDS = QUILT_CELLS.map(c => c.id);

// ---------------------------------------------------------------------------
// Snapshot builder — game store state → flat cells record
// ---------------------------------------------------------------------------
export type QuiltCellValues = Record<string, number | string | boolean | number[]>;

function headingFrom(facing: string, vx: number, vy: number): number {
  if (Math.abs(vx) < 0.01 && Math.abs(vy) < 0.01) {
    // stationary: derive from facing
    switch (facing) {
      case 'up': return 0;
      case 'right': return 90;
      case 'down': return 180;
      case 'left': return 270;
    }
  }
  let deg = (Math.atan2(vx, -vy) * 180) / Math.PI; // 0=up, 90=right, screen coords
  return Math.round(((deg % 360) + 360) % 360);
}

export function buildQuiltSnapshot(input: {
  dog: { pos: { x: number; y: number }; vel: { x: number; y: number }; facing: string; stamina: number; isBarking: boolean } | null;
  barksUsed: number;
  sheep: Array<{ pos: { x: number; y: number } }>;
  sheepInPen: number;
  sheepLost: number;
  weather: { current: string; intensity: number; windDir: { x: number; y: number } };
  timer: number;
  levelName: string;
  discoveries: number;
  teachings: number;
  dialog: { speaker: string; text: string } | null;
  voiceState?: 'idle' | 'loading' | 'speaking';
  audioEvents: string[];
}): QuiltCellValues {
  const px: number[] = [];
  const py: number[] = [];
  for (const s of input.sheep ?? []) { px.push(s.pos.x); py.push(s.pos.y); }
  return {
    'dog.x': input.dog ? +(input.dog.pos.x).toFixed(2) : 0,
    'dog.y': input.dog ? +(input.dog.pos.y).toFixed(2) : 0,
    'dog.heading': input.dog ? headingFrom(input.dog.facing, input.dog.vel?.x ?? 0, input.dog.vel?.y ?? 0) : 0,
    'dog.vx': +(input.dog?.vel?.x ?? 0).toFixed(2),
    'dog.vy': +(input.dog?.vel?.y ?? 0).toFixed(2),
    'dog.stamina': Math.round(input.dog?.stamina ?? 0),
    'dog.isBarking': !!(input.dog?.isBarking),
    'dog.barksUsed': input.barksUsed,
    'flock.count': px.length,
    'flock.inPen': input.sheepInPen,
    'flock.lost': input.sheepLost,
    'flock.px': px.map(v => +v.toFixed(1)),
    'flock.py': py.map(v => +v.toFixed(1)),
    'weather.current': input.weather?.current ?? 'clear',
    'weather.intensity': +(input.weather?.intensity ?? 0).toFixed(2),
    'weather.windX': +(input.weather?.windDir?.x ?? 0).toFixed(2),
    'weather.windY': +(input.weather?.windDir?.y ?? 0).toFixed(2),
    'level.name': input.levelName,
    'level.timer': +(input.timer ?? 0).toFixed(1),
    'quest.discoveries': input.discoveries ?? 0,
    'tts.state': input.voiceState === 'speaking' ? 'speaking' : input.voiceState === 'loading' ? 'loading' : (input.dialog ? 'speaking' : 'idle'),
    'tts.speaker': input.dialog?.speaker ?? '—',
    'tts.text': input.dialog?.text ?? '',
    'audio.lastEvent': input.audioEvents.length ? input.audioEvents[input.audioEvents.length - 1] : '—',
    'audio.events': input.audioEvents.length,
    'teach.unlocked': input.teachings ?? 0,
  };
}

// ---------------------------------------------------------------------------
// quiltBus — pub/sub for authoritative ticks (local echo the instant /tick
// returns, before/without WebSocket delivery). Dedupe by lamport t upstream.
// ---------------------------------------------------------------------------
export interface QuiltTickEvent {
  t: number;             // lamport tick from worker
  cells: Record<string, { v: QuiltCellValues[string]; t: number; ch: boolean }>;
  wallMs: number;        // client wall clock when applied
}
type Listener = (e: QuiltTickEvent) => void;
const listeners = new Set<Listener>();

export const quiltBus = {
  emit(e: QuiltTickEvent) { for (const l of listeners) { try { l(e); } catch { /* listener died */ } } },
  subscribe(l: Listener): () => void { listeners.add(l); return () => { listeners.delete(l); }; },
};

// ---------------------------------------------------------------------------
// Formula evaluation — mirrors the worker exactly (used for optimistic local
// values so the sheet never blanks out; worker remains the authority).
// ---------------------------------------------------------------------------
export function evalQuiltFormulas(values: QuiltCellValues): QuiltCellValues {
  const env: Record<string, unknown> = {};
  // alias centroids for the spread expr
  const px = (values['flock.px'] as number[]) ?? [];
  const py = (values['flock.py'] as number[]) ?? [];
  const n = Math.max(px.length, 1);
  const cx = px.reduce((a, b) => a + b, 0) / n;
  const cy = py.reduce((a, b) => a + b, 0) / n;
  env['flock_cx'] = cx; env['flock_cy'] = cy; env['flock_px'] = px; env['flock_py'] = py;
  const out: QuiltCellValues = { ...values };
  for (const cell of QUILT_CELLS) {
    if (cell.kind !== 'formula' || !cell.expr) continue;
    try {
      const scope: Record<string, unknown> = { ...env };
      for (const id of Object.keys(values)) scope[id.replace(/\./g, '_')] = values[id];
      if (cell.id === 'flock.centroidX') out[cell.id] = +cx.toFixed(2);
      else if (cell.id === 'flock.centroidY') out[cell.id] = +cy.toFixed(2);
      else if (cell.id === 'flock.spread') {
        const s = Math.sqrt(px.reduce((a, b, i) => a + Math.pow(b - cx, 2) + Math.pow(py[i] - cy, 2), 0) / n);
        out[cell.id] = +s.toFixed(2);
      } else if (cell.id === 'dog.speed') {
        out[cell.id] = +Math.hypot(values['dog.vx'] as number ?? 0, values['dog.vy'] as number ?? 0).toFixed(2);
      } else if (cell.id === 'weather.mood') {
        out[cell.id] = (values['weather.intensity'] as number ?? 0) < 0.3 ? 'calm' : (values['weather.intensity'] as number ?? 0) < 0.6 ? 'breezy' : 'wild';
      } else if (cell.id === 'score.total') {
        out[cell.id] = (values['flock.inPen'] as number ?? 0) * 100 + (values['quest.discoveries'] as number ?? 0) * 50 + (values['teach.unlocked'] as number ?? 0) * 75;
      }
      void scope;
    } catch { /* formula cells fall back to last known */ }
  }
  return out;
}

export function quiltLayout(): QuiltCellMeta[] { return QUILT_CELLS; }
