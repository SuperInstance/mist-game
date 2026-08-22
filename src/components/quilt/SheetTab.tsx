'use client';

import React, { useMemo, useRef, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { QUILT_CELLS, QUILT_GROUPS, QUILT_CELL_IDS } from '@/lib/mist/quiltSheet';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import Sparkline from './Sparkline';
import { QuiltFeedState } from './quiltClient';

export interface SheetTabProps {
  feed: QuiltFeedState;
}

interface ParsedCell {
  meta: typeof QUILT_CELLS[0];
  value: unknown;
  changed: boolean;
  changedAt: number;
}

interface InputDeps {
  [cellId: string]: string[];
}

export default function SheetTab({ feed }: SheetTabProps) {
  const [lastChangeMap, setLastChangeMap] = useState<Record<string, number>>({});
  const [inputDeps, setInputDeps] = useState<InputDeps>({});
  const [arrows, setArrows] = useState<Array<{ from: string; to: string; startTime: number }>>([]);
  const rowRefsRef = useRef<Record<string, HTMLDivElement | null>>({});

  // Parse cells from feed
  const cellsByGroup = useMemo(() => {
    const grouped: Record<string, ParsedCell[]> = {};
    for (const group of Object.keys(QUILT_GROUPS)) {
      grouped[group] = [];
    }

    for (const meta of QUILT_CELLS) {
      const cell = feed.cells[meta.id];
      grouped[meta.group].push({
        meta,
        value: cell?.v ?? null,
        changed: cell?.ch ?? false,
        changedAt: cell ? Date.now() : 0,
      });
    }

    return grouped;
  }, [feed.cells]);

  // Track changes for flash effect (functional update + bail-out: never
  // re-trigger the effect from its own setState — that's an infinite loop)
  useEffect(() => {
    setLastChangeMap(prev => {
      let anyChanged = false;
      const next = { ...prev };
      for (const [id, cell] of Object.entries(feed.cells)) {
        if (cell.ch && Date.now() - (prev[id] ?? 0) > 250) {
          next[id] = Date.now();
          anyChanged = true;
        }
      }
      return anyChanged ? next : prev;
    });
  }, [feed.cells]);

  // Compute input dependencies (formula cells that reference inputs)
  useEffect(() => {
    const deps: InputDeps = {};
    for (const cell of QUILT_CELLS) {
      if (cell.kind === 'formula' && cell.expr) {
        const inputs: string[] = [];
        const exprUnderscore = cell.expr.replace(/\./g, '_');
        for (const id of QUILT_CELL_IDS) {
          const idUnderscore = id.replace(/\./g, '_');
          if (exprUnderscore.includes(idUnderscore)) {
            inputs.push(id);
          }
        }
        // Handle flock aliases
        if (cell.id === 'flock.spread') {
          if (!inputs.includes('flock.px')) inputs.push('flock.px');
          if (!inputs.includes('flock.py')) inputs.push('flock.py');
        }
        deps[cell.id] = inputs;
      }
    }
    setInputDeps(deps);
  }, []);

  // Draw dependency arrows when formulas recalculate
  useEffect(() => {
    const newArrows: Array<{ from: string; to: string; startTime: number }> = [];

    for (const [id, cell] of Object.entries(feed.cells)) {
      if (cell.ch && inputDeps[id]?.length) {
        for (const inputId of inputDeps[id]) {
          newArrows.push({ from: inputId, to: id, startTime: Date.now() });
        }
      }
    }

    if (newArrows.length > 0) {
      setArrows(prev => [...prev, ...newArrows]);
      const timer = setTimeout(() => {
        setArrows(prev =>
          prev.filter(a => Date.now() - a.startTime < 900)
        );
      }, 900);
      return () => clearTimeout(timer);
    }
  }, [feed.cells, inputDeps]);

  const formatValue = (value: unknown, fmt?: string): string => {
    if (value === null || value === undefined) return '—';
    if (fmt === 'int') return Math.round(Number(value)).toString();
    if (fmt === 'deg') return `${Math.round(Number(value))}°`;
    if (fmt === 'pct') return `${Math.round(Number(value) * 100)}%`;
    if (fmt === 'bool') return value === true ? '✓ TRUE' : '· false';
    if (fmt === 'list') {
      const arr = Array.isArray(value) ? value : [];
      if (arr.length === 0) return '[]';
      if (arr.length <= 3) return arr.map(v => `${Number(v).toFixed(1)}`).join(', ');
      const shown = arr.slice(0, 3).map(v => `${Number(v).toFixed(1)}`).join(', ');
      return `${shown}, +${arr.length - 3} more`;
    }
    if (fmt === 'str') {
      const s = String(value);
      return s.length > 40 ? s.slice(0, 37) + '…' : s;
    }
    if (fmt === 'num' || fmt === 'deg') {
      const n = Number(value);
      return n.toFixed(2);
    }
    return String(value).slice(0, 40);
  };

  const isFlashing = (id: string): boolean => {
    const changed = lastChangeMap[id];
    return changed ? Date.now() - changed < 700 : false;
  };

  const getSvgArrows = (): React.ReactNode[] => {
    const svgArrows: React.ReactNode[] = [];
    const now = Date.now();

    for (const arrow of arrows) {
      if (now - arrow.startTime > 900) continue;

      const fromEl = rowRefsRef.current[arrow.from];
      const toEl = rowRefsRef.current[arrow.to];
      if (!fromEl || !toEl) continue;

      const fromRect = fromEl.getBoundingClientRect();
      const toRect = toEl.getBoundingClientRect();
      const color = QUILT_GROUPS[QUILT_CELLS.find(c => c.id === arrow.to)?.group || 'dog']?.color || '#f59e0b';

      const progress = (now - arrow.startTime) / 500;
      const opacity = Math.max(0, 1 - (now - arrow.startTime) / 900);

      svgArrows.push(
        <motion.line
          key={`arrow-${arrow.from}-${arrow.to}-${arrow.startTime}`}
          x1={fromRect.right}
          y1={fromRect.top + fromRect.height / 2}
          x2={toRect.right}
          y2={toRect.top + toRect.height / 2}
          stroke={color}
          strokeWidth="2"
          opacity={opacity}
          markerEnd="url(#arrowhead)"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: progress }}
          transition={{ duration: 0.01 }}
        />
      );
    }
    return svgArrows;
  };

  return (
    <div className="relative h-full overflow-auto">
      <svg
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      >
        <defs>
          <marker
            id="arrowhead"
            markerWidth="10"
            markerHeight="10"
            refX="9"
            refY="3"
            orient="auto"
          >
            <polygon points="0 0, 10 3, 0 6" fill="currentColor" opacity="0.7" />
          </marker>
        </defs>
        {getSvgArrows()}
      </svg>

      <div className="space-y-6 p-4 pb-24">
        {Object.entries(QUILT_GROUPS).map(([groupId, group]) => {
          const cells = cellsByGroup[groupId] || [];
          return (
            <div key={groupId}>
              <div className="mb-2 flex items-center gap-2">
                <span className="text-lg">{group.emoji}</span>
                <h3 className="text-sm font-semibold text-slate-300">{group.label}</h3>
              </div>
              <div
                className="space-y-1 rounded-lg p-2"
                style={{ backgroundColor: `${group.color}15` }}
              >
                {cells.map(({ meta, value, changed }) => (
                  <motion.div
                    key={meta.id}
                    ref={el => {
                      if (el) rowRefsRef.current[meta.id] = el;
                    }}
                    className="relative flex items-center justify-between rounded px-3 py-2 text-xs text-slate-200 transition-colors"
                    animate={{
                      backgroundColor: isFlashing(meta.id)
                        ? `${group.color}40`
                        : 'transparent',
                    }}
                    transition={{ duration: 0.1 }}
                  >
                    <div className="flex items-center gap-2 flex-1">
                      <span className="text-sm">{meta.emoji}</span>
                      <code className="font-mono text-xs text-slate-400">
                        {meta.id}
                      </code>
                      <span className="text-slate-300">{meta.label}</span>
                      {meta.kind === 'formula' && (
                        <Badge
                          variant="outline"
                          className="ml-auto mr-2 text-xs"
                          title={meta.expr}
                        >
                          ƒx
                        </Badge>
                      )}
                    </div>
                    <div className="ml-2 text-right font-mono font-semibold text-amber-300">
                      {formatValue(value, meta.fmt)}
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* TTS pulse indicator */}
      {feed.cells['tts.state']?.v === 'speaking' && (
        <motion.div
          className="pointer-events-none fixed bottom-4 left-4 w-4 h-4 rounded-full ring-2 ring-rose-500"
          animate={{ opacity: [1, 0.5, 1] }}
          transition={{ duration: 1.5, repeat: Infinity }}
        />
      )}

      {/* Status strip */}
      <div className="fixed bottom-0 left-0 right-0 border-t border-slate-700 bg-slate-900/90 px-4 py-2 text-xs text-slate-400 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span>t: {feed.t}</span>
          <Badge variant="secondary" className="text-xs">
            {feed.transport === 'ws' ? '🔌 WS' : '📡 Poll'}
          </Badge>
        </div>
        <span className="italic">the game keeps running behind this sheet</span>
      </div>
    </div>
  );
}
