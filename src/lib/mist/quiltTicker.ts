// MIST Quilt View — the ticker.
// While a level runs, snapshots the game state at 2 Hz and POSTs it to the
// mist-quilt worker (POST /tick). The authoritative response (input cells +
// computed formula cells, with `ch` change flags) is echoed on quiltBus so
// the overlay lights up the instant data flows — even before the WebSocket
// broadcast arrives.

import { QUILT_URL, QUILT_TICK_MS } from './quiltConfig';
import { buildQuiltSnapshot, quiltBus, type QuiltTickEvent } from './quiltSheet';
import { useMistStore } from './engine';
import { drainQuiltAudioEvents, getVoiceState } from '@/lib/mist/audio';

let timer: ReturnType<typeof setInterval> | null = null;
let lastPost = 0;

export function snapshotFromStore(): ReturnType<typeof buildQuiltSnapshot> {
  const s = useMistStore.getState();
  const save = s.saveData;
  return buildQuiltSnapshot({
    dog: s.dog,
    barksUsed: s.barksUsed,
    sheep: s.sheep,
    sheepInPen: s.sheepInPen,
    sheepLost: s.sheepLost,
    weather: s.weather,
    timer: s.timer,
    levelName: s.currentLevel?.name ?? '—',
    discoveries: s.discoveriesThisLevel.length,
    teachings: save?.unlockedSkills?.length ?? 0,
    dialog: s.currentDialog ? { speaker: s.currentDialog.speaker ?? 'elder_bark', text: s.currentDialog.text ?? '' } : null,
    voiceState: getVoiceState(),
    audioEvents: drainQuiltAudioEvents(),
  });
}

export function startQuiltTicker(): void {
  if (timer) return;
  timer = setInterval(async () => {
    const now = Date.now();
    if (now - lastPost < QUILT_TICK_MS - 20) return;
    lastPost = now;
    try {
      const cells = snapshotFromStore();
      const res = await fetch(`${QUILT_URL}/tick`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cells }),
      });
      if (!res.ok) return;
      const data = await res.json() as { t: number; cells: QuiltTickEvent['cells'] };
      quiltBus.emit({ t: data.t, cells: data.cells, wallMs: now });
    } catch {
      // offline / worker asleep — the game itself must never stall on this
    }
  }, QUILT_TICK_MS);
}

export function stopQuiltTicker(): void {
  if (timer) { clearInterval(timer); timer = null; }
}
