// ═══════════════════════════════════════════════════════════════════════════
// MIST SCORE PLAYER — the meadow sings (client-only WebAudio)
// ═══════════════════════════════════════════════════════════════════════════
//
// Turns a MeadowArrangement (pure data, see score.ts) into sound. Generative:
// a lookahead scheduler walks each layer's notes on the AudioContext clock,
// so the tune never drift-clicks. Lullaby-grade by design — quiet master,
// soft lowpass, gentle envelopes, and a distant flock at dusk.
//
// Pure TS module: NO React, NO browser globals at import time. Every entry
// point guards for window/AudioContext and returns null on the server.
// ═══════════════════════════════════════════════════════════════════════════

import type { MeadowArrangement, ScoreLayer, ThemeNote } from './score';

export interface ScorePlayerHandle {
  stop(): void;                               // fade out (~0.8s) and disconnect
  setArrangement(a: MeadowArrangement): void; // crossfade (~1.2s) into new arrangement
  duck(seconds: number): void;                // silence for `seconds`, then fade back
  setVolume(v: number): void;                 // 0..1 master (respect music pref)
}

const LOOKAHEAD_MS = 250;   // scheduler tick
const HORIZON_S = 1.2;      // schedule notes this far ahead
const CROSSFADE_S = 1.2;    // arrangement crossfade
const STOP_FADE_S = 0.8;    // stop() fade-out
const MASTER_SCALE = 0.5;   // quiet ambient bed

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/** One sounding layer: its own gain node (for crossfades) + loop cursor. */
interface LayerVoice {
  layer: ScoreLayer;
  gain: GainNode;
  rootMidi: number;
  secPerBeat: number;
  loopSeconds: number;
  loopStart: number;
  nextTime: number;
  noteIndex: number;
  live: boolean;
}

export function startMeadowScore(arr: MeadowArrangement, volume: number): ScorePlayerHandle | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  const ctx = new Ctor();
  // The game's UI guarantees a tap before the music starts, but resume()
  // anyway — a suspended context simply schedules into silence otherwise.
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);

  // Master chain: masterGain → soft lowpass (2600Hz) → destination.
  const master = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 2600;
  master.connect(filter);
  filter.connect(ctx.destination);

  let currentVolume = clamp01(volume);
  master.gain.value = currentVolume * MASTER_SCALE;

  let voices: LayerVoice[] = [];
  let bleatsOn = false;
  let stopped = false;
  const timeouts: ReturnType<typeof setTimeout>[] = [];

  // ─── Voices ──────────────────────────────────────────────────────────────

  function playNote(v: LayerVoice, note: ThemeNote, time: number, dur: number): void {
    const { layer } = v;
    const hz = midiToHz(v.rootMidi + layer.octave * 12 + note.semi);
    const peak = layer.gain;

    const env = ctx.createGain();
    env.connect(v.gain);
    const g = env.gain;
    g.value = 0;

    let wave: OscillatorType = layer.wave;
    let stopAt = time + dur + 1.2;
    let subOsc = false;

    switch (layer.role) {
      case 'melody':
        // Triangle with a gentle attack + release, sine suboctave at 30%.
        g.setValueAtTime(0, time);
        g.linearRampToValueAtTime(peak, time + 0.04);
        g.setValueAtTime(peak, time + Math.max(0.04, dur));
        g.setTargetAtTime(0, time + dur, 0.35 / 3);
        subOsc = true;
        break;
      case 'pad':
        // Long attack, slow breath out.
        g.setValueAtTime(0, time);
        g.linearRampToValueAtTime(peak, time + Math.min(1.2, dur * 0.5));
        g.setValueAtTime(peak, time + Math.max(Math.min(1.2, dur * 0.5), dur));
        g.setTargetAtTime(0, time + dur, 0.4);
        stopAt = time + dur + 1.6;
        break;
      case 'bass':
        // Sine, short and round.
        wave = 'sine';
        g.setValueAtTime(0, time);
        g.linearRampToValueAtTime(peak, time + 0.02);
        g.setTargetAtTime(0, time + 0.02, Math.max(0.08, dur * 0.4));
        stopAt = time + dur + 0.8;
        break;
      case 'chimes':
        // Sine sparkle, exponential decay, very sparse (density is low).
        wave = 'sine';
        g.setValueAtTime(0, time);
        g.linearRampToValueAtTime(peak, time + 0.01);
        g.exponentialRampToValueAtTime(0.0001, time + 1.8);
        stopAt = time + 1.9;
        break;
      default:
        env.disconnect();
        return; // 'bleats' layers are sung by the chorus below
    }

    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.value = hz;
    osc.connect(env);
    osc.start(time);
    osc.stop(stopAt);

    let sub: OscillatorNode | null = null;
    let subGain: GainNode | null = null;
    if (subOsc) {
      sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.value = hz / 2;
      subGain = ctx.createGain();
      subGain.gain.value = 0.3;
      sub.connect(subGain);
      subGain.connect(env);
      sub.start(time);
      sub.stop(stopAt);
    }

    osc.onended = () => {
      osc.disconnect();
      if (sub) sub.disconnect();
      if (subGain) subGain.disconnect();
      env.disconnect();
    };
  }

  // ─── The flock at dusk ─────────────────────────────────────────────────────

  function bleat(time: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const f = 380 + Math.random() * 140;
    osc.frequency.setValueAtTime(f, time);
    osc.frequency.linearRampToValueAtTime(f * 0.85, time + 0.45); // soft downward glide

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(0.05, time + 0.08);
    g.gain.setTargetAtTime(0, time + 0.3, 0.06);

    osc.connect(lp);
    lp.connect(g);
    g.connect(master);
    osc.start(time);
    osc.stop(time + 0.6);
    osc.onended = () => {
      osc.disconnect();
      lp.disconnect();
      g.disconnect();
    };
  }

  function scheduleBleatChorus(): void {
    if (stopped) return;
    const delay = 7000 + (Math.random() * 6000 - 3000); // every 7±3s
    timeouts.push(
      setTimeout(() => {
        if (stopped) return;
        if (bleatsOn) {
          const count = 2 + Math.floor(Math.random() * 3); // 2-4 soft "baa"s
          const now = ctx.currentTime;
          for (let i = 0; i < count; i++) bleat(now + 0.05 + i * 0.6 + Math.random() * 0.15);
        }
        scheduleBleatChorus();
      }, delay),
    );
  }

  // ─── Layer lifecycle ───────────────────────────────────────────────────────

  function makeVoices(a: MeadowArrangement): LayerVoice[] {
    const now = ctx.currentTime;
    return a.layers
      .filter((l) => l.role !== 'bleats' && l.notes.length > 0)
      .map((layer) => {
        const gain = ctx.createGain();
        gain.gain.value = 0;
        gain.gain.setTargetAtTime(1, now, CROSSFADE_S / 3); // gentle fade-in
        gain.connect(master);
        const secPerBeat = 60 / a.tempoBpm;
        const materialSeconds = layer.notes.reduce((s, n) => s + n.beats, 0) * secPerBeat;
        const start = now + 0.1;
        return {
          layer,
          gain,
          rootMidi: a.rootMidi,
          secPerBeat,
          loopSeconds: Math.max(materialSeconds, layer.loopSeconds),
          loopStart: start,
          nextTime: start,
          noteIndex: 0,
          live: true,
        };
      });
  }

  // ─── The lookahead scheduler ───────────────────────────────────────────────

  const timer = setInterval(() => {
    if (stopped) return;
    const horizon = ctx.currentTime + HORIZON_S;
    for (const v of voices) {
      if (!v.live) continue;
      while (v.nextTime < horizon) {
        const note = v.layer.notes[v.noteIndex]!;
        const dur = note.beats * v.secPerBeat;
        if (v.nextTime >= ctx.currentTime - 0.05 && Math.random() < v.layer.density) {
          playNote(v, note, Math.max(v.nextTime, ctx.currentTime + 0.01), dur);
        }
        v.nextTime += dur;
        v.noteIndex++;
        if (v.noteIndex >= v.layer.notes.length) {
          v.noteIndex = 0;
          v.loopStart += v.loopSeconds;
          if (v.nextTime < v.loopStart) v.nextTime = v.loopStart; // rest until the loop restarts
        }
      }
    }
  }, LOOKAHEAD_MS);

  // ─── Go ────────────────────────────────────────────────────────────────────

  voices = makeVoices(arr);
  bleatsOn = arr.bleatChorus;
  scheduleBleatChorus();

  return {
    stop(): void {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      for (const t of timeouts) clearTimeout(t);
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.setTargetAtTime(0, now, STOP_FADE_S / 3);
      setTimeout(() => {
        void ctx.close().catch(() => undefined);
      }, STOP_FADE_S * 1000 + 100);
    },

    setArrangement(a: MeadowArrangement): void {
      if (stopped) return;
      const now = ctx.currentTime;
      for (const v of voices) {
        v.live = false; // scheduler stops feeding it; sounding notes fade out
        v.gain.gain.setTargetAtTime(0, now, CROSSFADE_S / 3);
        const gain = v.gain;
        timeouts.push(
          setTimeout(() => gain.disconnect(), CROSSFADE_S * 1000 + 800),
        );
      }
      voices = makeVoices(a);
      bleatsOn = a.bleatChorus;
    },

    duck(seconds: number): void {
      if (stopped) return;
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0, now + 0.15);
      master.gain.setValueAtTime(0, now + Math.max(0.15, seconds));
      master.gain.linearRampToValueAtTime(currentVolume * MASTER_SCALE, now + seconds + 0.6);
    },

    setVolume(v: number): void {
      if (stopped) return;
      currentVolume = clamp01(v);
      master.gain.setTargetAtTime(currentVolume * MASTER_SCALE, ctx.currentTime, 0.1);
    },
  };
}
