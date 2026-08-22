// MIST Quilt View — config. ONE place for the worker URL.
// Deployed worker: mist-quilt (Cloudflare). See /home/eileen/projects/mist-quilt.
export const QUILT_URL = 'https://mist-quilt.casey-digennaro.workers.dev';
export const QUILT_TICK_MS = 500; // ≤2 ticks/sec, per spec
export const QUILT_WS_URL = QUILT_URL.replace(/^http/, 'ws') + '/ws';
