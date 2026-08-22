'use client';

import { useMemo } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { motion } from 'framer-motion';
import { LAB_PARAM_DEFAULTS, LAB_PARAM_SPEC } from '@/lib/game/lab';
import type { LabParams, LabParamKey, LabParamSpecEntry, LabTab } from '@/lib/game/lab';
import { getLabParam } from '@/lib/game/lab';
import { FONT_STORY, STORY, paperButton, paperPanel } from '@/components/mist/tokens';

export interface ParamConsoleProps {
  params: LabParams;
  onChange: (key: LabParamKey, value: number | boolean | string) => void;
  activeTab: LabTab;
  onTabChange: (tab: LabTab) => void;
}

const TAB_META: Array<{ id: LabTab; emoji: string; label: string; blurb: string }> = [
  { id: 'flock', emoji: '🐑', label: 'Flock', blurb: 'How sheep steer past and toward each other' },
  { id: 'weather', emoji: '🌦', label: 'Weather', blurb: 'Fronts, wind, and sky' },
  { id: 'world', emoji: '🌍', label: 'World', blurb: 'The meadow itself' },
  { id: 'behavior', emoji: '🧠', label: 'Behavior', blurb: 'Temper of the flock and your bark' },
];

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

const decimalsFor = (step: number): number => {
  const s = String(step);
  const dot = s.indexOf('.');
  return dot === -1 ? 0 : s.length - dot - 1;
};

function ResetDot({
  label,
  atDefault,
  onReset,
}: {
  label: string;
  atDefault: boolean;
  onReset: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onReset}
      disabled={atDefault}
      tabIndex={atDefault ? -1 : 0}
      aria-label={`Reset ${label} to default`}
      className={`lab-reset ml-1.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold leading-none transition-opacity duration-150 ${
        atDefault ? 'pointer-events-none opacity-0' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
      }`}
      style={{ color: STORY.inkSoft }}
    >
      ↺
    </button>
  );
}

function ValueChip({ text }: { text: string }) {
  return (
    <span
      className="inline-flex min-w-[2.75rem] items-center justify-center rounded-full border px-2 py-0.5 text-[11px] font-bold leading-4 tabular-nums"
      style={{ background: STORY.paperDeep, borderColor: STORY.paperEdge, color: STORY.ink }}
    >
      {text}
    </span>
  );
}

function StepButton({
  dir,
  label,
  disabled,
  onClick,
}: {
  dir: 1 | -1;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="lab-step inline-flex h-8 w-8 items-center justify-center rounded-full"
      style={{
        ...paperButton,
        width: 32,
        height: 32,
        padding: 0,
        fontSize: 15,
        lineHeight: 1,
        color: STORY.ink,
      }}
      disabled={disabled}
      onClick={onClick}
      aria-label={`${dir > 0 ? 'Increase' : 'Decrease'} ${label}`}
    >
      {dir > 0 ? '+' : '−'}
    </button>
  );
}

export default function ParamConsole({ params, onChange, activeTab, onTabChange }: ParamConsoleProps) {
  const entries = useMemo(() => LAB_PARAM_SPEC.filter((e) => e.tab === activeTab), [activeTab]);
  const meta = TAB_META.find((t) => t.id === activeTab) ?? TAB_META[0];

  const consoleStyle = {
    ...paperPanel,
    fontFamily: FONT_STORY,
    color: STORY.ink,
    padding: 12,
    '--lab-ink': STORY.ink,
    '--lab-ink-soft': STORY.inkSoft,
    '--lab-paper-edge': STORY.paperEdge,
    '--lab-paper-deep': STORY.paperDeep,
    '--lab-honey': STORY.honey,
    '--lab-honey-soft': STORY.honeySoft,
    '--lab-honey-deep': STORY.honeyDeep,
    '--lab-bark': STORY.bark,
  } as CSSProperties;

  const renderEntry = (spec: LabParamSpecEntry): ReactNode => {
    const key = String(spec.key);
    const inputId = `lab-param-${key}`;

    if (spec.kind === 'toggle') {
      const flag = getLabParam(params, spec.key) === true;
      const atDefault = getLabParam(params, spec.key) === getLabParam(LAB_PARAM_DEFAULTS, spec.key);
      return (
        <div
          key={key}
          className="lab-row group flex items-center justify-between gap-3 rounded-xl px-3 py-2.5"
          style={{ minHeight: 44 }}
        >
          <div className="min-w-0">
            <div className="flex items-center text-sm font-bold" style={{ color: STORY.ink }}>
              {spec.label}
              <ResetDot
                label={spec.label}
                atDefault={atDefault}
                onReset={() => onChange(spec.key, getLabParam(LAB_PARAM_DEFAULTS, spec.key))}
              />
            </div>
            <p className="text-xs leading-snug" style={{ color: STORY.inkSoft }}>
              {spec.hint}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={flag}
            aria-label={spec.label}
            className="lab-switch relative h-[26px] w-[44px] shrink-0 rounded-full transition-colors duration-200"
            style={{
              background: flag ? STORY.honey : STORY.paperEdge,
              boxShadow: 'inset 0 1px 3px rgba(74, 52, 22, 0.25)',
            }}
            onClick={() => onChange(spec.key, !flag)}
          >
            <span
              aria-hidden
              className="absolute left-[3px] top-[3px] h-5 w-5 rounded-full bg-white shadow-md transition-transform duration-200"
              style={{ transform: flag ? 'translateX(18px)' : 'none' }}
            />
          </button>
        </div>
      );
    }

    if (spec.kind === 'select') {
      const current = String(getLabParam(params, spec.key));
      const atDefault = getLabParam(params, spec.key) === getLabParam(LAB_PARAM_DEFAULTS, spec.key);
      return (
        <div key={key} className="lab-row group rounded-xl px-3 py-2.5" style={{ minHeight: 44 }}>
          <div className="flex items-center text-sm font-bold" style={{ color: STORY.ink }}>
            {spec.label}
            <ResetDot
              label={spec.label}
              atDefault={atDefault}
              onReset={() => onChange(spec.key, getLabParam(LAB_PARAM_DEFAULTS, spec.key))}
            />
          </div>
          <p className="mb-2 text-xs leading-snug" style={{ color: STORY.inkSoft }}>
            {spec.hint}
          </p>
          <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap" role="group" aria-label={spec.label}>
            {(spec.options ?? []).map((opt) => {
              const active = opt.value === current;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  className="lab-pill inline-flex min-h-[36px] items-center justify-center rounded-full border px-3 text-xs font-semibold transition-colors"
                  style={
                    active
                      ? {
                          ...paperButton,
                          background: STORY.honeySoft,
                          borderColor: STORY.honeyDeep,
                          color: '#4A3416',
                        }
                      : { ...paperButton, background: STORY.paper, color: STORY.ink }
                  }
                  onClick={() => onChange(spec.key, opt.value)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    const min = spec.min ?? 0;
    const max = spec.max ?? 100;
    const step = spec.step ?? 0.1;
    const value = Number(getLabParam(params, spec.key));
    const atDefault = getLabParam(params, spec.key) === getLabParam(LAB_PARAM_DEFAULTS, spec.key);
    const pct = clamp(((value - min) / (max - min)) * 100, 0, 100);
    const isStepper = step >= 1 && min >= 1;
    const display = `${value.toFixed(decimalsFor(step))}${spec.unit ?? ''}`;

    return (
      <div key={key} className="lab-row group flex flex-col gap-1.5 rounded-xl px-3 py-2.5" style={{ minHeight: 44 }}>
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={inputId} className="flex items-center text-sm font-bold" style={{ color: STORY.ink }}>
            {spec.label}
            <ResetDot
              label={spec.label}
              atDefault={atDefault}
              onReset={() => onChange(spec.key, getLabParam(LAB_PARAM_DEFAULTS, spec.key))}
            />
          </label>
          <div className="flex items-center gap-1.5">
            {isStepper && (
              <StepButton
                dir={-1}
                label={spec.label}
                disabled={value <= min}
                onClick={() => onChange(spec.key, Math.max(min, value - step))}
              />
            )}
            <ValueChip text={display} />
            {isStepper && (
              <StepButton
                dir={1}
                label={spec.label}
                disabled={value >= max}
                onClick={() => onChange(spec.key, Math.min(max, value + step))}
              />
            )}
          </div>
        </div>
        <input
          id={inputId}
          type="range"
          className="lab-slider"
          style={{ accentColor: STORY.honeyDeep, '--lab-fill': pct } as CSSProperties}
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={spec.label}
          onChange={(e) => onChange(spec.key, Number(e.target.value))}
        />
        <p className="text-xs leading-snug" style={{ color: STORY.inkSoft }}>
          {spec.hint}
        </p>
      </div>
    );
  };

  return (
    <section className="lab-console w-full" style={consoleStyle}>
      <nav className="lab-tabs flex gap-1.5 overflow-x-auto px-0.5" role="tablist" aria-label="Lab parameter tabs">
        {TAB_META.map((t) => {
          const active = t.id === activeTab;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onTabChange(t.id)}
              className="lab-tab inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-bold transition-colors sm:text-sm"
              style={{
                ...paperButton,
                minHeight: 44,
                background: active ? STORY.honeySoft : STORY.paper,
                color: active ? '#4A3416' : STORY.ink,
                ...(active ? { borderColor: STORY.honeyDeep } : {}),
              }}
            >
              <span aria-hidden>{t.emoji}</span>
              {t.label}
            </button>
          );
        })}
      </nav>

      <div aria-hidden style={{ height: 1, marginTop: 10, background: STORY.paperEdge, opacity: 0.6 }} />

      <header className="mt-2.5 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold uppercase tracking-wide" style={{ color: STORY.ink }}>
          <span aria-hidden>{meta.emoji}</span> {meta.label}
        </h3>
        <span
          className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.14em]"
          style={{ color: STORY.inkSoft }}
        >
          {entries.length} {entries.length === 1 ? 'knob' : 'knobs'}
        </span>
      </header>
      <p className="text-xs leading-snug" style={{ color: STORY.inkSoft }}>
        {meta.blurb}
      </p>

      <motion.div
        key={activeTab}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="mt-2 flex flex-col gap-0.5"
      >
        {entries.map(renderEntry)}
      </motion.div>

      <style jsx global>{`
        .lab-console .lab-tabs {
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .lab-console .lab-tabs::-webkit-scrollbar {
          display: none;
        }

        .lab-row {
          border-radius: 0.75rem;
          transition: background-color 150ms ease;
        }
        .lab-row:hover {
          background: rgba(217, 201, 168, 0.25);
          background: color-mix(in srgb, var(--lab-paper-deep, #d9c9a8) 40%, transparent);
        }

        .lab-slider {
          -webkit-appearance: none;
          appearance: none;
          width: 100%;
          height: 26px;
          margin: 0;
          background: transparent;
          cursor: pointer;
        }
        .lab-slider:focus-visible {
          outline: none;
        }
        .lab-slider::-webkit-slider-runnable-track {
          height: 8px;
          border-radius: 9999px;
          background: linear-gradient(
            90deg,
            var(--lab-honey-deep, #c07f1a) 0%,
            var(--lab-honey-deep, #c07f1a) calc(var(--lab-fill, 50) * 1%),
            var(--lab-paper-edge, #d9c9a8) calc(var(--lab-fill, 50) * 1%),
            var(--lab-paper-edge, #d9c9a8) 100%
          );
          box-shadow: inset 0 1px 2px rgba(74, 52, 22, 0.18);
        }
        .lab-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          box-sizing: border-box;
          width: 22px;
          height: 22px;
          margin-top: -7px;
          border-radius: 9999px;
          background: var(--lab-honey, #e8a33d);
          border: 2px solid var(--lab-bark, #5b4636);
          box-shadow:
            0 1px 2px rgba(74, 52, 22, 0.35),
            inset 0 1px 0 rgba(255, 255, 255, 0.45);
          transition: transform 120ms ease;
        }
        .lab-slider:active::-webkit-slider-thumb {
          transform: scale(1.12);
        }
        .lab-slider:focus-visible::-webkit-slider-thumb {
          box-shadow:
            0 0 0 3px color-mix(in srgb, var(--lab-honey-deep, #c07f1a) 35%, transparent),
            0 1px 2px rgba(74, 52, 22, 0.35),
            inset 0 1px 0 rgba(255, 255, 255, 0.45);
        }
        .lab-slider::-moz-range-track {
          height: 8px;
          border-radius: 9999px;
          background: var(--lab-paper-edge, #d9c9a8);
          box-shadow: inset 0 1px 2px rgba(74, 52, 22, 0.18);
        }
        .lab-slider::-moz-range-progress {
          height: 8px;
          border-radius: 9999px;
          background: var(--lab-honey-deep, #c07f1a);
        }
        .lab-slider::-moz-range-thumb {
          box-sizing: border-box;
          width: 22px;
          height: 22px;
          border-radius: 9999px;
          background: var(--lab-honey, #e8a33d);
          border: 2px solid var(--lab-bark, #5b4636);
          box-shadow:
            0 1px 2px rgba(74, 52, 22, 0.35),
            inset 0 1px 0 rgba(255, 255, 255, 0.45);
        }

        .lab-tab:active,
        .lab-pill:active,
        .lab-step:active:not(:disabled) {
          transform: translateY(1px);
        }
        .lab-step:disabled {
          opacity: 0.35;
          cursor: default;
        }
        .lab-reset {
          cursor: pointer;
        }
        .lab-reset:hover {
          color: var(--lab-ink, #3b2f1e);
          background: color-mix(in srgb, var(--lab-honey-soft, #f6dfb0) 70%, transparent);
        }
        .lab-tab:focus-visible,
        .lab-pill:focus-visible,
        .lab-step:focus-visible,
        .lab-reset:focus-visible,
        .lab-switch:focus-visible {
          outline: 2px solid var(--lab-honey-deep, #c07f1a);
          outline-offset: 2px;
        }
      `}</style>
    </section>
  );
}
