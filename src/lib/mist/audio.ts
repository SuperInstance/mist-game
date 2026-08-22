// ============================================================
// MIST — Sensory Audio Director (v3.0 full sensory upgrade)
// Real sound design: file-backed SFX + ambient loops under
// /audio/*, WebAudio synth fallback, and Elder Bark's voice via
// the mist-voice Cloudflare Worker (R2-cached TTS) with
// speechSynthesis fallback when offline.
// ============================================================

const BASE = (process.env.NEXT_PUBLIC_BASE_URL ?? '/mist').replace(/\/$/, '');
const MIST_VOICE_URL = 'https://mist-voice.casey-digennaro.workers.dev';

export type SfxName =
  | 'bark' | 'bark_deep' | 'collect' | 'discover' | 'teach' | 'levelup'
  | 'complete' | 'quest' | 'quest_complete' | 'error' | 'splash'
  | 'step_grass' | 'step_stone' | 'pen_success';

export type AmbientName = 'ambient_farm' | 'ambient_forest' | 'ambient_night';

export interface AudioPrefs {
  musicVolume: number;
  sfxVolume: number;
  voiceVolume: number;
  voiceEnabled: boolean;
  muted: boolean;
}

const PREFS_KEY = 'mist_audio_prefs_v3';
const prefs: AudioPrefs = { musicVolume: 0.5, sfxVolume: 0.8, voiceVolume: 1, voiceEnabled: true, muted: false };

export function loadAudioPrefs(): AudioPrefs {
  if (typeof window === 'undefined') return prefs;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) Object.assign(prefs, JSON.parse(raw));
  } catch { /* fresh start */ }
  return prefs;
}
function persist(): void {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
}
export function setAudioPrefs(patch: Partial<AudioPrefs>): void {
  Object.assign(prefs, patch);
  persist();
  applyVolumes();
}
export function getAudioPrefs(): AudioPrefs { return prefs; }

// ---------------- WebAudio core ----------------
let ctx: AudioContext | null = null;
const bufferCache = new Map<string, AudioBuffer>();
const failedFiles = new Set<string>();

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/** Unlock audio on first user gesture (mobile autoplay policy). */
export function unlockAudio(): void { getCtx(); }

let sfxGain: GainNode | null = null;
function getSfxGain(c: AudioContext): GainNode {
  if (!sfxGain) { sfxGain = c.createGain(); sfxGain.connect(c.destination); }
  return sfxGain;
}
function applyVolumes(): void {
  if (sfxGain) sfxGain.gain.value = prefs.muted ? 0 : prefs.sfxVolume;
  for (const [name, el] of ambientEls) {
    el.volume = prefs.muted ? 0 : prefs.musicVolume * AMBIENT_LEVEL;
  }
  if (voiceAudio) voiceAudio.volume = prefs.muted || !prefs.voiceEnabled ? 0 : prefs.voiceVolume;
}

async function loadBuffer(file: string): Promise<AudioBuffer | null> {
  if (bufferCache.has(file)) return bufferCache.get(file)!;
  if (failedFiles.has(file)) return null;
  try {
    const res = await fetch(`${BASE}/audio/${file}.wav`);
    if (!res.ok) throw new Error(String(res.status));
    const buf = await res.arrayBuffer();
    const c = getCtx();
    if (!c) throw new Error('no ctx');
    const audio = await c.decodeAudioData(buf);
    bufferCache.set(file, audio);
    return audio;
  } catch {
    failedFiles.add(file); // fall back to synth; don't re-fetch
    return null;
  }
}

/** Preload the hottest SFX so first plays are instant. */
export function preloadSfx(names: SfxName[]): void {
  getCtx();
  for (const n of names) void loadBuffer(n);
}

// ---------------- Synth fallback (offline / file missing) ----------------
function synthTone(c: AudioContext, freq: number, startAt: number, duration: number, wave: OscillatorType = 'sine', volume = 0.15): void {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, startAt);
  gain.gain.setValueAtTime(volume, startAt);
  gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);
  osc.connect(gain); gain.connect(getSfxGain(c));
  osc.start(startAt); osc.stop(startAt + duration + 0.05);
}

function synthFallback(name: SfxName, c: AudioContext): void {
  const now = c.currentTime;
  switch (name) {
    case 'bark':
      synthTone(c, 400, now, 0.08, 'sawtooth', 0.12);
      synthTone(c, 300, now + 0.09, 0.1, 'sawtooth', 0.1);
      break;
    case 'bark_deep':
      synthTone(c, 280, now, 0.14, 'sawtooth', 0.14);
      break;
    case 'collect':
      synthTone(c, 1046, now, 0.1, 'sine', 0.12);
      synthTone(c, 1318, now + 0.08, 0.14, 'sine', 0.12);
      break;
    case 'discover':
      [523, 659, 784, 1046].forEach((f, i) => synthTone(c, f, now + i * 0.09, 0.18, 'sine', 0.1));
      break;
    case 'teach':
      synthTone(c, 587, now, 0.35, 'triangle', 0.12);
      break;
    case 'levelup':
      [262, 330, 392, 523].forEach((f, i) => synthTone(c, f, now + i * 0.12, 0.22, 'sine', 0.12));
      break;
    case 'complete':
      [262, 330, 392, 523, 659, 784].forEach((f, i) => synthTone(c, f, now + i * 0.13, 0.28, 'sine', 0.11));
      break;
    case 'quest':
      synthTone(c, 440, now, 0.1, 'triangle', 0.1);
      synthTone(c, 587, now + 0.11, 0.16, 'triangle', 0.1);
      break;
    case 'quest_complete':
      [392, 494, 587, 659, 784].forEach((f, i) => synthTone(c, f, now + i * 0.1, 0.22, 'sine', 0.1));
      break;
    case 'error':
      synthTone(c, 220, now, 0.15, 'sine', 0.08);
      break;
    case 'splash': {
      const noise = c.createBufferSource();
      const buf = c.createBuffer(1, c.sampleRate * 0.25, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      noise.buffer = buf;
      const g = c.createGain();
      g.gain.setValueAtTime(0.1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
      noise.connect(f); f.connect(g); g.connect(getSfxGain(c));
      noise.start(now);
      break;
    }
    case 'step_grass':
      synthTone(c, 700 + Math.random() * 300, now, 0.03, 'sine', 0.03);
      break;
    case 'step_stone':
      synthTone(c, 180 + Math.random() * 80, now, 0.04, 'triangle', 0.05);
      break;
    case 'pen_success':
      synthTone(c, 784, now, 0.2, 'sine', 0.12);
      synthTone(c, 988, now + 0.12, 0.25, 'sine', 0.12);
      break;
  }
}

let lastPlay = new Map<SfxName, number>();
const THROTTLE_MS: Partial<Record<SfxName, number>> = {
  step_grass: 180, step_stone: 180, bark: 60, bark_deep: 60,
};

export function playSfx(name: SfxName): void {
  quiltAudioEvents.push(name);
  if (prefs.muted || prefs.sfxVolume <= 0) return;
  const now = performance.now();
  const throttle = THROTTLE_MS[name];
  if (throttle) {
    const t = lastPlay.get(name) ?? 0;
    if (now - t < throttle) return;
    lastPlay.set(name, now);
  }
  const c = getCtx();
  if (!c) return;
  void loadBuffer(name).then(buf => {
    if (prefs.muted) return;
    if (!buf) { synthFallback(name, c); return; }
    try {
      const src = c.createBufferSource();
      src.buffer = buf;
      src.connect(getSfxGain(c));
      src.start();
    } catch { synthFallback(name, c); }
  });
}

// ---------------- Ambient loops ----------------
const AMBIENT_LEVEL = 0.5;
const ambientEls = new Map<AmbientName, HTMLAudioElement>();
let currentAmbient: AmbientName | null = null;

function ensureAmbientEl(name: AmbientName): HTMLAudioElement {
  let el = ambientEls.get(name);
  if (!el) {
    el = new Audio(`${BASE}/audio/${name}.wav`);
    el.loop = true;
    el.preload = 'none';
    ambientEls.set(name, el);
  }
  return el;
}

/** Crossfade to an ambient loop (or silence with null). Fire-and-forget. */
export function setAmbient(name: AmbientName | null): void {
  if (currentAmbient === name) return;
  const FADE = 1400;
  const prev = currentAmbient ? ambientEls.get(currentAmbient) : null;
  currentAmbient = name;
  if (prev && !prev.paused) {
    const from = prev.volume;
    const started = performance.now();
    const fade = () => {
      const k = Math.min(1, (performance.now() - started) / FADE);
      prev.volume = Math.max(0, from * (1 - k));
      if (k < 1) requestAnimationFrame(fade); else prev.pause();
    };
    fade();
  }
  if (name) {
    const el = ensureAmbientEl(name);
    el.volume = 0;
    void el.play().then(() => {
      const target = prefs.muted ? 0 : prefs.musicVolume * AMBIENT_LEVEL;
      const started = performance.now();
      const fade = () => {
        const k = Math.min(1, (performance.now() - started) / FADE);
        el.volume = target * k;
        if (k < 1 && currentAmbient === name) requestAnimationFrame(fade);
      };
      fade();
    }).catch(() => { /* autoplay blocked — will start on next gesture */ });
  }
}

// ---------------- Voice (TTS via mist-voice worker) ----------------
export interface SpeakHandle { cancel: () => void; }

let voiceAudio: HTMLAudioElement | null = null;
let voiceAbort: AbortController | null = null;
let speakSeq = 0;

type VoiceState = 'idle' | 'loading' | 'speaking';
let voiceState: VoiceState = 'idle';
const voiceListeners = new Set<(s: VoiceState) => void>();

export function onVoiceState(fn: (s: VoiceState) => void): () => void {
  voiceListeners.add(fn);
  return () => voiceListeners.delete(fn);
}
function setVoiceState(s: VoiceState): void {
  voiceState = s;
  for (const fn of voiceListeners) fn(s);
}
export function getVoiceState(): VoiceState { return voiceState; }

// ---------------- Quilt View tap ----------------
// Every sfx event is recorded so the live sheet can show the game's audio
// heartbeat (audio.lastEvent / audio.events cells).
const quiltAudioEvents: string[] = [];
export function drainQuiltAudioEvents(): string[] {
  return quiltAudioEvents.splice(0, quiltAudioEvents.length);
}

export function stopSpeak(): void {
  speakSeq++;
  if (voiceAbort) { voiceAbort.abort(); voiceAbort = null; }
  if (voiceAudio) { voiceAudio.pause(); voiceAudio.src = ''; voiceAudio = null; }
  if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
  setVoiceState('idle');
}

/**
 * Speak with Elder Bark's voice. Tries the mist-voice Worker (cached TTS in
 * R2 — repeated lines are free and instant); falls back to browser
 * speechSynthesis when the worker is unreachable or slow.
 */
export function speak(text: string, voice: 'elder_bark' | 'narrator' = 'elder_bark', emotion = 'neutral'): void {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return;
  stopSpeak();
  if (prefs.muted || !prefs.voiceEnabled || prefs.voiceVolume <= 0) return;

  const seq = ++speakSeq;
  const timedOut = { current: false };
  setVoiceState('loading');

  // Browser fallback renderer
  const fallback = () => {
    if (seq !== speakSeq || timedOut.current) return;
    timedOut.current = true;
    if (voiceAbort) { voiceAbort.abort(); voiceAbort = null; }
    if (typeof window === 'undefined' || !window.speechSynthesis) { setVoiceState('idle'); return; }
    try {
      const u = new SpeechSynthesisUtterance(clean);
      u.rate = voice === 'elder_bark' ? 0.92 : 1;
      u.pitch = voice === 'elder_bark' ? 0.65 : 1; // elder = warm & low
      u.volume = Math.min(1, prefs.voiceVolume);
      u.onstart = () => { if (seq === speakSeq) setVoiceState('speaking'); };
      u.onend = u.onerror = () => { if (seq === speakSeq) setVoiceState('idle'); };
      window.speechSynthesis.speak(u);
    } catch { setVoiceState('idle'); }
  };
  const fallbackTimer = setTimeout(fallback, 2600); // worker slow/offline → browser voice

  voiceAbort = new AbortController();
  fetch(`${MIST_VOICE_URL}/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: clean, voice, emotion }),
    signal: voiceAbort.signal,
  })
    .then(res => {
      if (!res.ok) throw new Error(`tts ${res.status}`);
      return res.blob();
    })
    .then(blob => {
      if (seq !== speakSeq) return;
      clearTimeout(fallbackTimer);
      if (timedOut.current) return; // browser voice already took over
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      voiceAudio = audio;
      audio.volume = prefs.muted ? 0 : prefs.voiceVolume;
      audio.onended = audio.onerror = () => {
        if (seq === speakSeq) setVoiceState('idle');
        URL.revokeObjectURL(url);
      };
      audio.play().then(() => {
        if (seq === speakSeq) setVoiceState('speaking');
      }).catch(() => fallback());
    })
    .catch(() => {
      clearTimeout(fallbackTimer);
      fallback();
    });
}
