'use client';

import { useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';
import { STORY, paperButton, honeyButton, FONT_STORY } from './tokens';

type Dir = 'up' | 'down' | 'left' | 'right' | 'none';

interface TouchControlsProps {
  onDir: (d: Dir) => void;
  onBark: () => void;
  onAbility?: () => void;
  abilityLabel?: string | null;
}

const CELL = 52;

/** CSS-triangle arrow (no emoji), pointing in the given direction. */
function arrowStyle(d: Exclude<Dir, 'none'>): CSSProperties {
  const side = `9px solid transparent`;
  const tip = `12px solid ${STORY.ink}`;
  const base: CSSProperties = { width: 0, height: 0 };
  switch (d) {
    case 'up':
      return { ...base, borderLeft: side, borderRight: side, borderBottom: tip };
    case 'down':
      return { ...base, borderLeft: side, borderRight: side, borderTop: tip };
    case 'left':
      return { ...base, borderTop: side, borderBottom: side, borderRight: tip };
    case 'right':
      return { ...base, borderTop: side, borderBottom: side, borderLeft: tip };
  }
}

export default function TouchControls({
  onDir,
  onBark,
  onAbility,
  abilityLabel,
}: TouchControlsProps) {
  const [active, setActive] = useState<Dir>('none');

  const press = (d: Exclude<Dir, 'none'>) => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setActive(d);
    onDir(d);
  };

  const release = (d: Exclude<Dir, 'none'>) => () => {
    setActive((cur) => {
      if (cur === d) {
        onDir('none');
        return 'none';
      }
      return cur;
    });
  };

  const padButton = (
    d: Exclude<Dir, 'none'>,
    gridColumn: string,
    gridRow: string,
  ) => (
    <button
      key={d}
      type="button"
      aria-label={`Move ${d}`}
      onPointerDown={press(d)}
      onPointerUp={release(d)}
      onPointerLeave={release(d)}
      onPointerCancel={release(d)}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        ...paperButton,
        gridColumn,
        gridRow,
        width: CELL,
        height: CELL,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 0,
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        cursor: 'pointer',
        background:
          active === d
            ? `linear-gradient(180deg, ${STORY.paperDeep} 0%, ${STORY.paperEdge} 100%)`
            : paperButton.background,
        transform: active === d ? 'translateY(1px)' : 'none',
      }}
    >
      <span style={arrowStyle(d)} />
    </button>
  );

  return (
    <div
      className="md:hidden"
      style={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 40,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        padding: '0 16px 16px',
        pointerEvents: 'none',
      }}
    >
      {/* D-pad */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(3, ${CELL}px)`,
          gridTemplateRows: `repeat(3, ${CELL}px)`,
          gap: 4,
          pointerEvents: 'auto',
        }}
      >
        {padButton('up', '2', '1')}
        {padButton('left', '1', '2')}
        <div
          style={{
            gridColumn: '2',
            gridRow: '2',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: STORY.inkFaint,
            }}
          />
        </div>
        {padButton('right', '3', '2')}
        {padButton('down', '2', '3')}
      </div>

      {/* Bark + ability cluster */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
          pointerEvents: 'auto',
        }}
      >
        {abilityLabel ? (
          <button
            type="button"
            aria-label={abilityLabel}
            onPointerDown={(e) => {
              e.preventDefault();
              onAbility?.();
            }}
            onContextMenu={(e) => e.preventDefault()}
            style={{
              ...paperButton,
              width: 52,
              height: 52,
              borderRadius: '50%',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: FONT_STORY,
              fontSize: 11,
              fontWeight: 700,
              color: STORY.pine,
              touchAction: 'none',
              userSelect: 'none',
              WebkitUserSelect: 'none',
              cursor: 'pointer',
              textAlign: 'center',
              lineHeight: 1.1,
            }}
          >
            {abilityLabel}
          </button>
        ) : null}
        <button
          type="button"
          aria-label="Bark"
          onPointerDown={(e) => {
            e.preventDefault();
            onBark();
          }}
          onContextMenu={(e) => e.preventDefault()}
          style={{
            ...honeyButton,
            width: 72,
            height: 72,
            borderRadius: '50%',
            border: `2.5px solid ${STORY.bark}`,
            padding: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: FONT_STORY,
            fontSize: 15,
            letterSpacing: '0.06em',
            touchAction: 'none',
            userSelect: 'none',
            WebkitUserSelect: 'none',
            cursor: 'pointer',
          }}
        >
          BARK
        </button>
      </div>
    </div>
  );
}
