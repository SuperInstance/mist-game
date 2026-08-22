'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { quiltBus, QuiltTickEvent, QuiltCellValues } from '@/lib/mist/quiltSheet';
import { QUILT_URL, QUILT_WS_URL } from '@/lib/mist/quiltConfig';

export interface QuiltCell {
  v: QuiltCellValues[string];
  t: number;
  ch: boolean;
}

export interface QuiltFeedState {
  cells: Record<string, QuiltCell>;
  t: number;
  connected: boolean;
  transport: 'ws' | 'poll';
}

export function useQuiltFeed(): QuiltFeedState {
  const [state, setState] = useState<QuiltFeedState>({
    cells: {},
    t: 0,
    connected: false,
    transport: 'poll',
  });

  const wsRef = useRef<WebSocket | null>(null);
  const pollIntervalRef = useRef<number>(0);
  const reconnectAttemptsRef = useRef(0);
  const maxBackoffRef = useRef(1000);

  // Merge new tick: dedupe by lamport t, newest-wins
  const mergeTick = useCallback((tick: QuiltTickEvent) => {
    setState(prev => {
      const newCells = { ...prev.cells };
      for (const [id, cell] of Object.entries(tick.cells)) {
        const existing = newCells[id];
        if (!existing || cell.t >= existing.t) {
          newCells[id] = { v: cell.v, t: cell.t, ch: cell.ch };
        }
      }
      return {
        ...prev,
        cells: newCells,
        t: Math.max(prev.t, tick.t),
      };
    });
  }, []);

  // WebSocket connection with backoff
  const connectWebSocket = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    try {
      const ws = new WebSocket(QUILT_WS_URL);
      ws.onopen = () => {
        reconnectAttemptsRef.current = 0;
        maxBackoffRef.current = 1000;
        setState(prev => ({ ...prev, connected: true, transport: 'ws' }));
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      };

      ws.onmessage = (e: MessageEvent) => {
        try {
          const msg = JSON.parse(e.data);
          if (msg.type === 'snapshot' || msg.type === 'tick') {
            const tick: QuiltTickEvent = {
              t: msg.t,
              cells: msg.cells,
              wallMs: Date.now(),
            };
            mergeTick(tick);
          }
        } catch { /* parse error */ }
      };

      ws.onclose = () => {
        setState(prev => ({ ...prev, connected: false }));
        wsRef.current = null;
        // Backoff reconnect + keep the polling fallback alive while down
        startPolling();
        const delay = Math.min(1000 * Math.pow(1.5, reconnectAttemptsRef.current), maxBackoffRef.current);
        reconnectAttemptsRef.current++;
        setTimeout(connectWebSocket, delay);
      };

      ws.onerror = () => {
        ws.close();
      };

      wsRef.current = ws;
    } catch { /* connection failed */ }
  }, [mergeTick]);

  // Fallback poll /state every 700ms (starts while WS is down; cleared on WS open)
  const startPolling = useCallback(() => {
    if (pollIntervalRef.current) return;
    pollIntervalRef.current = window.setInterval(async () => {
      if (wsRef.current?.readyState === WebSocket.OPEN) return;
      try {
        const res = await fetch(`${QUILT_URL}/state`);
        if (!res.ok) throw new Error('poll failed');
        const data = await res.json();
        const tick: QuiltTickEvent = {
          t: data.t,
          cells: data.cells,
          wallMs: Date.now(),
        };
        mergeTick(tick);
        setState(prev => (prev.connected ? prev : { ...prev, connected: true, transport: 'poll' as const }));
      } catch { /* poll failed */ }
    }, 700);
  }, [mergeTick]);

  // quiltBus subscription (local echo)
  useEffect(() => {
    const unsub = quiltBus.subscribe((tick: QuiltTickEvent) => {
      mergeTick(tick);
    });
    return unsub;
  }, [mergeTick]);

  // WebSocket + fallback poll on mount
  useEffect(() => {
    connectWebSocket();
    startPolling();
    return () => {
      if (wsRef.current) wsRef.current.close();
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [connectWebSocket, startPolling]);

  return state;
}

export async function fetchHistory(
  cells: string[],
  limit = 120
): Promise<{ t: number[]; series: Record<string, (number | string | boolean)[]> }> {
  const res = await fetch(`${QUILT_URL}/history?cells=${cells.join(',')}&limit=${limit}`);
  if (!res.ok) throw new Error('fetchHistory failed');
  return res.json();
}

export async function fetchDashboard(
  cells: string[],
  limit = 60
): Promise<Record<string, Array<{ t: number; v: QuiltCellValues[string] }>>> {
  const res = await fetch(`${QUILT_URL}/dashboard?cells=${cells.join(',')}&limit=${limit}`);
  if (!res.ok) throw new Error('fetchDashboard failed');
  const data = await res.json();
  return data.series;
}

export async function postChat(question: string): Promise<{
  answer: string;
  cached: boolean;
  model: string;
  took_ms: number;
}> {
  const res = await fetch(`${QUILT_URL}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  });
  if (!res.ok) throw new Error('postChat failed');
  return res.json();
}

export async function postPredict(ticks: number): Promise<{
  base_t: number;
  dt_ms: number;
  ghosts: Array<{ t: number; cells: Record<string, QuiltCellValues[string]> }>;
}> {
  const res = await fetch(`${QUILT_URL}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticks }),
  });
  if (!res.ok) throw new Error('postPredict failed');
  return res.json();
}
