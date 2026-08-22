#!/usr/bin/env node
/**
 * gen-bank-sfx.mjs — doctrine-cache SFX bank for MIST (render-once, keep-forever).
 * Generates Mist's barks/yips, sheep baas, and 4 seamless ambient loops into
 * public/audio/bank/ as WAVs. Deterministic (seeded RNG), zero dependencies.
 * Companion to gen-sfx.mjs (which owns public/audio/*); this one owns the bank.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 44100;
const TAU = Math.PI * 2;
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'audio', 'bank');
mkdirSync(OUT_DIR, { recursive: true });

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function writeWav(path, chans) {
  const n = chans[0].length, nCh = chans.length, dataSize = n * nCh * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + dataSize, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(nCh, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * nCh * 2, 28);
  buf.writeUInt16LE(nCh * 2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < nCh; c++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, chans[c][i])) * 32767), o); o += 2;
  }
  writeFileSync(path, buf);
  console.log('wrote', path, buf.length, 'bytes');
}

// simple one-pole lowpass / and a 2-pole resonant bandpass run inline
const env = (t, a, d, s, r, dur) => { // crude ADSR
  if (t < a) return t / a;
  if (t < a + d) return 1 + (s - 1) * ((t - a) / d);
  if (t < dur) return s;
  const rt = t - dur; return rt < r ? s * (1 - rt / r) : 0;
};

// bark: pitch-swept pulse train + noise, two resonant formants, sharp attack
function bark({ f0 = 480, sweep = 0.55, dur = 0.22, yip = 0, seed = 1 }) {
  const n = Math.floor(SR * dur), out = new Float32Array(n), rnd = mulberry32(seed);
  // state for two bandpasses
  let bp = [[0, 0], [0, 0]];
  const bw = [0.14, 0.10], fr = [[1100, 2400], [2200, 3600]];
  for (let i = 0; i < n; i++) {
    const t = i / SR, p = t / dur;
    const f = f0 * (1 - sweep * p) * (1 + yip * 0.9 * p); // sweep down, yips sweep up
    // glottal-ish pulse: sinc-ish saw with jitter
    const jitter = 1 + 0.06 * Math.sin(TAU * 7.3 * t) + 0.05 * (rnd() - 0.5);
    const phase = (t * f * jitter) % 1;
    let src = 2 * phase - 1;
    src += (rnd() - 0.5) * 0.5 * Math.exp(-p * 2); // bark noise
    src *= env(t, 0.004, dur * 0.5, 0.25, dur * 0.35, dur);
    let s = 0;
    for (let k = 0; k < 2; k++) { // 2-pole resonators
      const fc = fr[k][0] + (fr[k][1] - fr[k][0]) * p;
      const r = 1 - Math.PI * bw[k], theta = TAU * fc / SR;
      const xn = src * (1 - r * r) * 3;
      const yn = xn + 2 * r * Math.cos(theta) * bp[k][0] - r * r * bp[k][1];
      bp[k][1] = bp[k][0]; bp[k][0] = yn; s += yn * 0.7;
    }
    out[i] = s;
  }
  return out;
}

// baa: buzzy source with 5-7 Hz "bleat" AM + formants, longer, warbling
function baa({ f0 = 220, dur = 0.9, depth = 0.85, seed = 2, ram = 0 }) {
  const n = Math.floor(SR * dur), out = new Float32Array(n), rnd = mulberry32(seed);
  let bp = [[0, 0], [0, 0]];
  const fms = [5.5, 8.2], bw = [0.16, 0.12], fr = [[600, 1300], [1800, 2600]];
  for (let i = 0; i < n; i++) {
    const t = i / SR, p = t / dur;
    const wobble = Math.sin(TAU * fms[0] * t) * 0.6 + Math.sin(TAU * fms[1] * t) * 0.4;
    const f = f0 * (1 + wobble * depth * 0.12) * (1 - 0.15 * p);
    const phase = (t * f) % 1;
    let src = (phase < 0.4 ? -1 : 1.2);                 // square-ish glottal buzz
    src += (rnd() - 0.5) * 0.12;
    // bleat AM — the signature "aa-aa-aa" of a sheep
    src *= 0.55 + 0.45 * Math.sin(TAU * (fms[0] + ram) * t) ** 2;
    src *= env(t, 0.05, dur * 0.3, 0.7, dur * 0.3, dur * 0.95);
    let s = 0;
    for (let k = 0; k < 2; k++) {
      const fc = fr[k][0] + (fr[k][1] - fr[k][0]) * p * (1 - ram * 0.5);
      const r = 1 - Math.PI * bw[k], theta = TAU * fc / SR;
      const xn = src * (1 - r * r) * 3;
      const yn = xn + 2 * r * Math.cos(theta) * bp[k][0] - r * r * bp[k][1];
      bp[k][1] = bp[k][0]; bp[k][0] = yn; s += yn * 0.55;
    }
    out[i] = s;
  }
  return out;
}

// ---------------------------------------------------------------- ambients
function noiseBand(len, rnd, lp) { // 1-pole lowpassed white noise
  const out = new Float32Array(len); let y = 0;
  for (let i = 0; i < len; i++) { y += lp * ((rnd() * 2 - 1) - y); out[i] = y * 3; }
  return out;
}
function chirpBird(out, at, f1, f2, dur, gain, rnd) { // little pitch-sweep whistle
  const i0 = Math.floor(at * SR), n = Math.floor(dur * SR);
  let bp = [0, 0];
  for (let i = 0; i < n; i++) {
    const p = i / n, t = i / SR;
    const f = f1 + (f2 - f1) * p * (1 + 0.05 * Math.sin(TAU * 30 * t));
    const r = 1 - Math.PI * 0.05, theta = TAU * f / SR;
    const xn = Math.sin(TAU * (f1 + (f2 - f1) * p) * t * 2) * Math.sin(Math.PI * p) ** 1.5 * gain;
    const yn = xn * (1 - r * r) * 4 + 2 * r * Math.cos(theta) * bp[0] - r * r * bp[1];
    bp[1] = bp[0]; bp[0] = yn;
    if (i0 + i < out.length) out[i0 + i] += yn;
  }
}
function owlHoot(out, at, gain, rnd) {
  const i0 = Math.floor(at * SR);
  for (const [dt, g, f] of [[0, 1, 340], [0.28, 0.85, 310], [0.55, 1.1, 280]]) {
    const n = Math.floor(0.22 * SR); let bp = [0, 0];
    for (let i = 0; i < n; i++) {
      const p = i / n, t = i / SR;
      const r = 1 - Math.PI * 0.03, theta = TAU * f / SR;
      const xn = Math.sin(TAU * f * t) * Math.sin(Math.PI * p) ** 2 * gain * g * 0.25;
      const yn = xn * (1 - r * r) * 4 + 2 * r * Math.cos(theta) * bp[0] - r * r * bp[1];
      bp[1] = bp[0]; bp[0] = yn;
      const idx = i0 + Math.floor(dt * SR) + i;
      if (idx < out.length) out[idx] += yn;
    }
  }
}
function cricketPulses(out, at, dur, gain, seed) {
  const rnd = mulberry32(seed), i0 = Math.floor(at * SR), n = Math.floor(dur * SR);
  for (let i = 0; i < n; i += Math.floor(SR * (0.35 + rnd() * 0.2))) {
    const pulse = Math.floor(0.05 * SR);
    for (let j = 0; j < pulse && i + j < n; j++) {
      const p = j / pulse, idx = i0 + i + j;
      if (idx < out.length)
        out[idx] += Math.sin(TAU * 4200 * (j / SR)) * Math.sin(Math.PI * p) ** 2 * gain * (0.7 + 0.3 * rnd());
    }
  }
}

function makeLoop(seconds, build, seed) { // seamless loop: crossfade tail into head
  const n = Math.floor(SR * seconds);
  const chans = build(n, mulberry32(seed));
  const xf = Math.floor(SR * 2);
  for (const c of chans) {
    for (let i = 0; i < xf; i++) {
      const w = i / xf;
      const tail = c[n - xf + i], head = c[i];
      c[i] = head * w + tail * (1 - w);
    }
    const trimmed = c.subarray(0, n - xf);
    // normalize to -3 dBFS
    let peak = 0; for (let i = 0; i < trimmed.length; i++) peak = Math.max(peak, Math.abs(trimmed[i]));
    const g = peak > 0 ? 0.7079 / peak : 1;
    for (let i = 0; i < trimmed.length; i++) trimmed[i] *= g;
  }
  // materialize trimmed views into standalone arrays
  return chans.map(c => Float32Array.from(c));
}

// ---------------------------------------------------------------- renders
const norm = (x, dB = -3) => { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v));
  const g = Math.pow(10, dB / 20) / (p || 1); for (let i = 0; i < x.length; i++) x[i] *= g; return x; };

// SFX (mono)
const sfx = {
  mist_bark_1: bark({ f0: 520, sweep: 0.55, dur: 0.20, seed: 11 }),
  mist_bark_2: bark({ f0: 460, sweep: 0.5, dur: 0.24, seed: 12 }),
  mist_bark_3: bark({ f0: 560, sweep: 0.6, dur: 0.18, seed: 13 }),
  mist_yip_1:  bark({ f0: 700, sweep: -0.35, dur: 0.14, yip: 1, seed: 14 }), // rising yip
  mist_yip_2:  bark({ f0: 820, sweep: -0.45, dur: 0.12, yip: 1, seed: 15 }),
  sheep_baa_1: baa({ f0: 235, dur: 0.85, seed: 21 }),
  sheep_baa_2: baa({ f0: 265, dur: 0.7, seed: 22 }),
  ram_baa:     baa({ f0: 165, dur: 1.1, depth: 0.7, ram: 1, seed: 23 }),
};
for (const [name, buf] of Object.entries(sfx)) writeWav(join(OUT_DIR, name + '.wav'), [norm(buf)]);

// Ambients (24 s source, 22 s seamless loop, stereo decorrelated)
const AMB = 24;
const ambients = {
  ambient_meadow: (n, rnd) => {
    const L = noiseBand(n, rnd, 0.02), R = noiseBand(n, rnd, 0.02); // wind bed
    for (let i = 0; i < n; i++) { const sw = 0.5 + 0.5 * Math.sin(TAU * i / SR / 7.5); L[i] *= 0.4 * sw + 0.2; R[i] *= 0.4 * (1 - sw) + 0.2; }
    for (let b = 0; b < 26; b++) { const at = rnd() * 20; const f = 2200 + rnd() * 1800;
      chirpBird(L, at, f, f * (0.7 + rnd() * 0.6), 0.10 + rnd() * 0.12, 0.22, rnd);
      chirpBird(R, at + rnd() * 0.03, f * 1.02, f * (0.75 + rnd() * 0.55), 0.09 + rnd() * 0.1, 0.12, rnd); }
    return [L, R];
  },
  ambient_forest: (n, rnd) => {
    const L = noiseBand(n, rnd, 0.035), R = noiseBand(n, rnd, 0.035); // leaf rustle
    for (let i = 0; i < n; i++) { const sw = 0.5 + 0.5 * Math.sin(TAU * i / SR / 11 + 1); L[i] *= 0.5 * sw + 0.1; R[i] *= 0.5 * (1 - sw) + 0.1; }
    for (let b = 0; b < 9; b++) { const at = rnd() * 21, f = 1400 + rnd() * 900;
      chirpBird(L, at, f, f * 0.8, 0.16, 0.10, rnd); chirpBird(R, at + 0.05, f * 1.05, f * 0.85, 0.14, 0.07, rnd); }
    return [L, R];
  },
  ambient_mountain: (n, rnd) => {
    const L = noiseBand(n, rnd, 0.008), R = noiseBand(n, rnd, 0.008); // low wind drone
    for (let i = 0; i < n; i++) { const sw = 0.5 + 0.5 * Math.sin(TAU * i / SR / 15); L[i] *= 0.8 * sw + 0.3; R[i] *= 0.8 * (1 - sw) + 0.3; }
    for (let b = 0; b < 4; b++) { const at = rnd() * 20, f = 900 + rnd() * 500;
      chirpBird(L, at, f, f * 1.4, 0.35, 0.06, rnd); chirpBird(R, at + rnd() * 0.1, f, f * 1.3, 0.3, 0.04, rnd); }
    return [L, R];
  },
  ambient_night: (n, rnd) => {
    const L = noiseBand(n, rnd, 0.012), R = noiseBand(n, rnd, 0.012);
    for (let i = 0; i < n; i++) { const sw = 0.5 + 0.5 * Math.sin(TAU * i / SR / 9); L[i] *= 0.25 * sw + 0.08; R[i] *= 0.25 * (1 - sw) + 0.08; }
    for (let c = 0; c < 40; c++) { cricketPulses(L, rnd() * 20, 1.5, 0.10, 100 + c); cricketPulses(R, rnd() * 20, 1.5, 0.08, 200 + c); }
    for (let o = 0; o < 3; o++) { owlHoot(L, 2 + rnd() * 16, 0.5, rnd); owlHoot(R, 4 + rnd() * 15, 0.35, rnd); }
    return [L, R];
  },
};
let ambSeed = 9000;
for (const [name, build] of Object.entries(ambients)) {
  const chans = makeLoop(AMB, build, ++ambSeed);
  writeWav(join(OUT_DIR, name + '.wav'), chans);
}
console.log('bank SFX done.');
