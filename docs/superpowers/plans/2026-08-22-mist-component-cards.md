# MIST Component Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build two React components (`CompanionCard.tsx` and `EndingCard.tsx`) following the storybook visual language — framer-motion animations, parchment panel design, and pure props-driven rendering.

**Architecture:** 
- CompanionCard: Compact sheep portrait chip that expands to a full card on tap. Shows bond meter, tier labels, lineage, and retirement state.
- EndingCard: Full-screen sequence of narrative panels that culminates in a wooden-framed refuted hypothesis display. Uses the same StorybookDialog speaker row pattern.

**Tech Stack:** React 18, TypeScript strict, framer-motion, CSS-in-JS with tokens.ts palette, no external dependencies, no state management.

**Spec:** Props interfaces and behavior detailed inline below. Reference: `companion.ts`, `ending.ts`, `StorybookDialog.tsx`, `SheepRing.tsx`, `tokens.ts`.

## Global Constraints

- TypeScript strict-clean: no `any`, no unused imports
- 'use client' directive at the top of both files
- Default export, function component
- No localStorage, store access, or network calls — pure props-driven
- Framer-motion for entrance/exit animations
- Visual language: parchment/paper, warm ink, rounded, soft shadows; emojis as art; no pure black, no default blues
- Mobile-safe: responsive max-widths, scroll-y when needed
- Verify with `npx tsc --noEmit 2>&1 | grep -E "CompanionCard|EndingCard"` → must print nothing

---

## Task 1: CompanionCard.tsx — Bramble's Bond Card

**Files:**
- Create: `src/components/mist/CompanionCard.tsx`

**Interfaces:**
- Consumes: `CompanionSnapshot` from `@/lib/game/companion`
- Produces: Default export function `CompanionCard(props)` rendering nothing when snapshot is null, chip when closed, modal card when expanded

**Props (exact):**
```typescript
import type { CompanionSnapshot } from '@/lib/game/companion';

export interface CompanionCardProps {
  snapshot: CompanionSnapshot | null;
  greetingLine?: string | null;
}

export default function CompanionCard({ snapshot, greetingLine }: CompanionCardProps) { … }
```

### Step 1: Write the component scaffold with state and render guards

```typescript
'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import type { CompanionSnapshot } from '@/lib/game/companion';
import { STORY, FONT_STORY, paperPanel, honeyButton } from './tokens';

export interface CompanionCardProps {
  snapshot: CompanionSnapshot | null;
  greetingLine?: string | null;
}

export default function CompanionCard({ snapshot, greetingLine }: CompanionCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showGreeting, setShowGreeting] = useState(!!greetingLine);

  // TODO: Implement greeting fade-out logic (4.5s auto-fade)
  // Hint: useEffect with setTimeout; guard against null greetingLine
  useEffect(() => {
    if (!greetingLine || !showGreeting) return;
    const timer = setTimeout(() => setShowGreeting(false), 4500);
    return () => clearTimeout(timer);
  }, [greetingLine, showGreeting]);

  if (!snapshot) return null;

  return (
    <div style={{ position: 'relative' }}>
      {/* TODO: Render greeting chip above the main chip when showGreeting is true */}
      {/* Greeting: speech bubble with fade-out animation; paper background, ink text, small font-story */}

      {/* TODO: Render compact chip (closed state) that toggles expanded on tap */}
      {/* Chip: circular 🐑 portrait on paperDeep with bark-colored ring, name in small-caps, tier beneath */}

      {/* TODO: Render expanded card (modal overlay + full card) when isExpanded is true */}
      {/* Card: motion overlay, storybook paper panel, max-width 20rem, max-height 70vh scroll-y */}
      {/* Overlay click or ✕ button closes the card */}
    </div>
  );
}
```

- [ ] Write the component scaffold with state (isExpanded, showGreeting) and render guards above

### Step 2: Implement the compact chip (closed state)

The closed state is a small tap-to-expand element:
- Circular portrait (40–48px) showing 🐑 emoji on `STORY.paperDeep` background
- Bark-colored ring (border) that acts as a bond progress indicator using `conic-gradient`
- Name below in small-caps (font-story, 11px, letter-spacing 0.04em)
- Tier word beneath in italic (9px, STORY.inkSoft)

```typescript
// Inside CompanionCard, within the JSX:

<motion.button
  type="button"
  onClick={() => setIsExpanded(true)}
  style={{
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 6,
    background: 'transparent',
    border: 'none',
    padding: 0,
    cursor: 'pointer',
    fontSize: 0,
  }}
  whileHover={{ scale: 1.05 }}
  transition={{ duration: 0.2 }}
>
  <div
    style={{
      position: 'relative',
      width: 48,
      height: 48,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: '50%',
      background: `conic-gradient(${STORY.bark} 0deg, ${STORY.bark} ${snapshot.bondPct * 3.6}deg, ${STORY.paperEdge} ${snapshot.bondPct * 3.6}deg, ${STORY.paperEdge} 360deg)`,
      padding: 3,
      flexShrink: 0,
    }}
  >
    <div
      style={{
        width: '100%',
        height: '100%',
        borderRadius: '50%',
        background: STORY.paperDeep,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 24,
      }}
    >
      🐑
    </div>
  </div>

  <div
    style={{
      fontFamily: FONT_STORY,
      fontVariant: 'small-caps',
      fontWeight: 700,
      fontSize: 11,
      letterSpacing: '0.04em',
      color: STORY.ink,
      lineHeight: 1,
      textTransform: 'uppercase',
    }}
  >
    {snapshot.name}
  </div>

  <div
    style={{
      fontFamily: FONT_STORY,
      fontSize: 9,
      fontStyle: 'italic',
      color: STORY.inkSoft,
      lineHeight: 1,
    }}
  >
    {snapshot.bondTier}
  </div>
</motion.button>
```

- [ ] Implement the compact chip with conic-gradient bond indicator and name/tier labels

### Step 3: Implement the greeting speech bubble

When `showGreeting` is true, render a small paper speech bubble above the chip:
- Paper background (STORY.paper), soft shadow, rounded border (14px)
- Text in font-story (14px, ink color)
- Small tail pointing down toward the chip
- Fade-out animation using framer-motion (opacity 1 → 0)

```typescript
// Inside the return JSX, before the chip:

{showGreeting && (
  <motion.div
    initial={{ opacity: 1 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    transition={{ delay: 3.5, duration: 1 }}
    style={{
      position: 'absolute',
      top: -60,
      left: '50%',
      transform: 'translateX(-50%)',
      background: STORY.paper,
      border: `1.5px solid ${STORY.paperEdge}`,
      borderRadius: 14,
      padding: '10px 14px',
      boxShadow: STORY.shadowSoft,
      whiteSpace: 'nowrap',
      fontFamily: FONT_STORY,
      fontSize: 14,
      color: STORY.ink,
      lineHeight: 1.3,
      zIndex: 10,
    }}
  >
    {greetingLine}
  </motion.div>
)}
```

- [ ] Implement the greeting speech bubble with fade-out animation

### Step 4: Implement the expanded modal card

When `isExpanded` is true, render a full-screen overlay and the expanded card:

**Overlay:**
- Fixed position, full screen, dark pine scrim (rgba(31,58,36,0.35)), backdrop blur
- Click outside → close card
- Framer-motion entrance (y: 64 → 0, 0.38s, ease [0.16, 1, 0.3, 1])

**Card body:**
- Storybook paper panel (paperPanel styles)
- Max-width 20rem, max-height 70vh with scroll-y
- Padding 16px
- Centered in the viewport

**Structure:**
1. Header: portrait (circular 🐑, 64px), name in small-caps, tier, generation line
2. Bond meter: horizontal parchment bar with honey fill, tier labels at tick marks
3. Kid words (if present): italic font-story; if null, "She is watching you still."
4. If retired: show retirementLine in sage inset, no bond meter
5. Close button: ✕ in top-right corner

```typescript
{isExpanded && (
  <div
    role="presentation"
    onClick={() => setIsExpanded(false)}
    style={{
      position: 'fixed',
      inset: 0,
      zIndex: 50,
      background: 'rgba(31,58,36,0.35)',
      backdropFilter: 'blur(4px)',
      WebkitBackdropFilter: 'blur(4px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 12,
    }}
  >
    <motion.div
      initial={{ y: 64, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 64, opacity: 0 }}
      transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
      onClick={(e) => e.stopPropagation()}
      style={{
        ...paperPanel,
        position: 'relative',
        width: '100%',
        maxWidth: '20rem',
        maxHeight: '70vh',
        overflowY: 'auto',
        padding: 16,
      }}
    >
      {/* TODO: Implement close button in top-right corner */}
      {/* Small ✕ button; onClick={() => setIsExpanded(false)} */}

      {/* Header row: portrait + name + tier + generation */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: '50%',
            background: STORY.paperDeep,
            border: `3px solid ${STORY.bark}`,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 32,
          }}
        >
          🐑
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ fontFamily: FONT_STORY, fontVariant: 'small-caps', fontWeight: 700, fontSize: 16, color: STORY.ink }}>
            {snapshot.name}
          </div>
          <div style={{ fontFamily: FONT_STORY, fontSize: 12, fontStyle: 'italic', color: STORY.inkSoft }}>
            {snapshot.bondTier}
          </div>
          <div style={{ fontFamily: FONT_STORY, fontSize: 11, color: STORY.inkSoft }}>
            Chosen on morning {snapshot.chosenDay}
          </div>
          {snapshot.lineageCount > 0 && (
            <div style={{ fontFamily: FONT_STORY, fontSize: 11, color: STORY.inkSoft }} title={`Her line: ${snapshot.lineageCount} lambs`}>
              Her line: {snapshot.lineageMark.split('').map(g => g).join('')} {snapshot.lineageCount} {snapshot.lineageCount === 1 ? 'lamb' : 'lambs'}
            </div>
          )}
        </div>
      </div>

      {!snapshot.retired ? (
        <>
          {/* TODO: Implement bond meter row */}
          {/* Horizontal parchment bar with honey fill (width = bondPct %), tier labels beneath */}

          {/* Kid words */}
          {snapshot.kidWords && (
            <p
              style={{
                fontFamily: FONT_STORY,
                fontSize: 13,
                fontStyle: 'italic',
                lineHeight: 1.5,
                color: STORY.ink,
                margin: '12px 0 0',
              }}
            >
              {snapshot.kidWords}
            </p>
          )}
          {!snapshot.kidWords && (
            <p
              style={{
                fontFamily: FONT_STORY,
                fontSize: 13,
                fontStyle: 'italic',
                lineHeight: 1.5,
                color: STORY.inkSoft,
                margin: '12px 0 0',
              }}
            >
              She is watching you still.
            </p>
          )}
        </>
      ) : (
        <>
          {/* Retired state: show retirementLine in sage inset */}
          <div
            style={{
              background: STORY.sage,
              borderRadius: 12,
              padding: '12px 14px',
              marginTop: 12,
              fontFamily: FONT_STORY,
              fontSize: 13,
              lineHeight: 1.5,
              color: STORY.ink,
            }}
          >
            🌾 {snapshot.retirementLine}
          </div>
        </>
      )}
    </motion.div>
  </div>
)}
```

- [ ] Implement the expanded card header, kid words section, and retired state display

### Step 5: Implement the bond meter row

The bond meter is a horizontal bar (or meter) showing the bond percentage:
- Parchment background bar (paper color, paperEdge border)
- Honey-colored fill to the right (width = bondPct %)
- 5 small tier labels below the bar (Wary/Watching/Trusting/Devoted/Heartbound at 0/25/50/75/92)

```typescript
// Inside the expanded card, after header:

<div style={{ marginTop: 14 }}>
  <div
    style={{
      position: 'relative',
      width: '100%',
      height: 20,
      background: STORY.paperDeep,
      border: `1px solid ${STORY.paperEdge}`,
      borderRadius: 10,
      overflow: 'hidden',
      marginBottom: 8,
    }}
  >
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        height: '100%',
        width: `${snapshot.bondPct}%`,
        background: `linear-gradient(90deg, ${STORY.honeySoft} 0%, ${STORY.honey} 100%)`,
        transition: 'width 0.5s ease',
      }}
    />
  </div>

  {/* Tier labels */}
  <div
    style={{
      display: 'flex',
      justifyContent: 'space-between',
      fontSize: 10,
      fontFamily: FONT_STORY,
      color: STORY.inkSoft,
    }}
  >
    <span>Wary</span>
    <span>Watching</span>
    <span>Trusting</span>
    <span>Devoted</span>
    <span>Heartbound</span>
  </div>
</div>
```

- [ ] Implement the bond meter bar with tier labels

### Step 6: Implement the close button

Add a small ✕ button in the top-right corner of the expanded card that calls `setIsExpanded(false)`:

```typescript
<button
  type="button"
  onClick={() => setIsExpanded(false)}
  style={{
    position: 'absolute',
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    border: `1px solid ${STORY.paperEdge}`,
    borderRadius: 999,
    background: STORY.paper,
    color: STORY.ink,
    fontSize: 16,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    lineHeight: 1,
  }}
>
  ✕
</button>
```

- [ ] Implement the close button in the expanded card header

### Step 7: Test and verify TypeScript

Run `npx tsc --noEmit` to verify no type errors, then test the component:
- Render with `snapshot: null` → should display nothing
- Render with greeting → speech bubble appears and fades after 4.5s
- Tap chip → expands to full card
- Tap outside card → closes
- Verify bond meter fills correctly based on bondPct
- Verify retired state shows retirementLine instead of bond meter

- [ ] Verify TypeScript with `npx tsc --noEmit 2>&1 | grep CompanionCard`
- [ ] Test component rendering with and without greeting, expansion, and retired state

---

## Task 2: EndingCard.tsx — Campaign Ending Sequence

**Files:**
- Create: `src/components/mist/EndingCard.tsx`

**Interfaces:**
- Consumes: `EndingCardData` from `@/lib/game/ending`
- Produces: Default export function `EndingCard({ data, onClose })` rendering full-screen panel sequence

**Props (exact):**
```typescript
import type { EndingCardData } from '@/lib/game/ending';

export interface EndingCardProps {
  data: EndingCardData;
  onClose: () => void;
}

export default function EndingCard({ data, onClose }: EndingCardProps) { … }
```

### Step 1: Write the component scaffold with panel sequencing

```typescript
'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import type { EndingCardData } from '@/lib/game/ending';
import { friendlyDate } from '@/lib/game/ending';
import { STORY, FONT_STORY, paperPanel, honeyButton } from './tokens';

export interface EndingCardProps {
  data: EndingCardData;
  onClose: () => void;
}

export default function EndingCard({ data, onClose }: EndingCardProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const currentPanel = data.panels[currentIndex];
  const isLastPanel = currentIndex === data.panels.length - 1;
  const isFramedPanel = currentIndex === data.panels.length - 2 && data.framed;

  // TODO: Implement advance logic (tap anywhere or button to go to next panel, onClose on final)

  return (
    <div
      role="presentation"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        background: 'rgba(31,58,36,0.35)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
    >
      {/* TODO: Render current panel with motion animation */}
      {/* If isFramedPanel: render framed hypothesis display instead of regular panel */}
      {/* Panel counter in corner */}
    </div>
  );
}
```

- [ ] Write the component scaffold with state (currentIndex) and panel detection logic

### Step 2: Implement regular panel rendering

A regular panel shows:
- Speaker medallion (🌄 for narrator, 🌳 for elder_bark) + speaker name
- Emotion chip
- Panel text in italic font-story
- Panel counter ("3 / 6") in small text, bottom-right

```typescript
const SPEAKER_ICON: Record<string, string> = {
  narrator: '🌄',
  elder_bark: '🌳',
};

const SPEAKER_NAME: Record<string, string> = {
  narrator: 'The Tale',
  elder_bark: 'Elder Bark',
};

// Inside the overlay div:

{!isFramedPanel && currentPanel && (
  <motion.div
    key={currentIndex}
    initial={{ y: 64, opacity: 0 }}
    animate={{ y: 0, opacity: 1 }}
    exit={{ y: 64, opacity: 0 }}
    transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
    className="deckle-top"
    onClick={() => {
      if (isLastPanel) {
        onClose();
      } else {
        setCurrentIndex(currentIndex + 1);
      }}
    }
    style={{
      ...paperPanel,
      width: '100%',
      maxWidth: '36rem',
      margin: '0 auto 12px',
      padding: '16px 18px 14px',
      marginLeft: 8,
      marginRight: 8,
      position: 'relative',
      cursor: 'pointer',
    }}
  >
    {/* Speaker row: icon + name + emotion */}
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
      <div
        style={{
          fontSize: 28,
          width: 48,
          height: 48,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {SPEAKER_ICON[currentPanel.speaker]}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div
          style={{
            fontFamily: FONT_STORY,
            fontVariant: 'small-caps',
            fontWeight: 700,
            fontSize: 17,
            letterSpacing: '0.04em',
            color: STORY.ink,
            lineHeight: 1.1,
          }}
        >
          {SPEAKER_NAME[currentPanel.speaker]}
        </div>
        {currentPanel.emotion && (
          <span
            style={{
              alignSelf: 'flex-start',
              fontSize: 11,
              fontStyle: 'italic',
              color: STORY.pine,
              background: STORY.sage,
              borderRadius: 999,
              padding: '2px 10px',
              lineHeight: 1.4,
              fontFamily: FONT_STORY,
            }}
          >
            {currentPanel.emotion}
          </span>
        )}
      </div>
    </div>

    {/* Panel text */}
    <p
      style={{
        fontFamily: FONT_STORY,
        fontSize: 16,
        lineHeight: 1.625,
        color: STORY.ink,
        margin: 0,
        marginBottom: 12,
        fontStyle: 'italic',
      }}
    >
      {currentPanel.text}
    </p>

    {/* Panel counter */}
    <div
      style={{
        fontSize: 11,
        color: STORY.inkSoft,
        textAlign: 'right',
        marginTop: 8,
        fontFamily: FONT_STORY,
      }}
    >
      {currentIndex + 1} / {data.panels.length}
    </div>

    {/* Tap hint or continue button on last panel */}
    {isLastPanel ? (
      <button
        type="button"
        onClick={onClose}
        style={{
          ...honeyButton,
          borderRadius: 999,
          width: '100%',
          minHeight: 48,
          padding: '10px 18px',
          fontSize: 16,
          marginTop: 12,
          cursor: 'pointer',
        }}
      >
        Close the Tale
      </button>
    ) : (
      <div
        style={{
          fontSize: 12,
          fontStyle: 'italic',
          color: STORY.inkSoft,
          textAlign: 'right',
          marginTop: 8,
          fontFamily: FONT_STORY,
        }}
      >
        tap to continue
      </div>
    )}
  </motion.div>
)}
```

- [ ] Implement regular panel rendering with speaker row, emotion chip, and panel counter

### Step 3: Implement the framed hypothesis display

When `isFramedPanel` is true (second-to-last panel with framed data), render a special wooden-framed parchment:

**Framed display:**
- Wooden-framed parchment box (double border: outer bark, inner paperEdge)
- Background: STORY.paper
- Slight rotation: `transform: rotate(-1.5deg)`
- Drop shadow
- Content: hypothesis in quotes, caption beneath in small italic
- If no framed data: dashed border frame with noRefutationNote

```typescript
{isFramedPanel && data.framed && (
  <motion.div
    key={currentIndex}
    initial={{ y: 64, opacity: 0 }}
    animate={{ y: 0, opacity: 1 }}
    exit={{ y: 64, opacity: 0 }}
    transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
    onClick={() => setCurrentIndex(currentIndex + 1)}
    style={{
      ...paperPanel,
      width: '100%',
      maxWidth: '36rem',
      margin: '0 auto 12px',
      padding: '16px 18px 14px',
      marginLeft: 8,
      marginRight: 8,
      position: 'relative',
      cursor: 'pointer',
    }}
  >
    <div
      style={{
        background: STORY.paper,
        border: `3px solid ${STORY.bark}`,
        borderRadius: 8,
        padding: 16,
        position: 'relative',
        transform: 'rotate(-1.5deg)',
        boxShadow: `0 6px 16px rgba(46,36,26,.25)`,
        marginBottom: 12,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 3,
          border: `1px solid ${STORY.paperEdge}`,
          borderRadius: 6,
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          textAlign: 'center',
          fontFamily: FONT_STORY,
        }}
      >
        <p
          style={{
            fontSize: 14,
            lineHeight: 1.6,
            color: STORY.ink,
            margin: '0 0 8px',
            fontStyle: 'italic',
          }}
        >
          "{data.framed.hypothesis}"
        </p>
        <p
          style={{
            fontSize: 12,
            lineHeight: 1.4,
            color: STORY.inkSoft,
            margin: 0,
            fontStyle: 'italic',
          }}
        >
          {data.framed.caption}
        </p>
        <p
          style={{
            fontSize: 11,
            lineHeight: 1.3,
            color: STORY.bark,
            margin: '6px 0 0',
          }}
        >
          {friendlyDate(data.framed.dateIso)}
        </p>
      </div>
    </div>

    {/* Framed panel counter */}
    <div
      style={{
        fontSize: 11,
        color: STORY.inkSoft,
        textAlign: 'right',
        marginTop: 8,
        fontFamily: FONT_STORY,
      }}
    >
      {currentIndex + 1} / {data.panels.length}
    </div>

    {/* Tap hint */}
    <div
      style={{
        fontSize: 12,
        fontStyle: 'italic',
        color: STORY.inkSoft,
        textAlign: 'right',
        marginTop: 8,
        fontFamily: FONT_STORY,
      }}
    >
      tap to continue
    </div>
  </motion.div>
)}

{/* Fallback: no framed data (empty frame with dashed border) */}
{isFramedPanel && !data.framed && data.noRefutationNote && (
  <motion.div
    key={currentIndex}
    initial={{ y: 64, opacity: 0 }}
    animate={{ y: 0, opacity: 1 }}
    exit={{ y: 64, opacity: 0 }}
    transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
    onClick={() => setCurrentIndex(currentIndex + 1)}
    style={{
      ...paperPanel,
      width: '100%',
      maxWidth: '36rem',
      margin: '0 auto 12px',
      padding: '16px 18px 14px',
      marginLeft: 8,
      marginRight: 8,
      position: 'relative',
      cursor: 'pointer',
    }}
  >
    <div
      style={{
        background: STORY.paper,
        border: `2px dashed ${STORY.paperEdge}`,
        borderRadius: 8,
        padding: 24,
        textAlign: 'center',
        minHeight: 80,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: FONT_STORY,
        fontSize: 13,
        color: STORY.inkSoft,
        fontStyle: 'italic',
        marginBottom: 12,
      }}
    >
      {data.noRefutationNote}
    </div>

    {/* Counter and tap hint */}
    <div
      style={{
        fontSize: 11,
        color: STORY.inkSoft,
        textAlign: 'right',
        fontFamily: FONT_STORY,
      }}
    >
      {currentIndex + 1} / {data.panels.length}
    </div>
  </motion.div>
)}
```

- [ ] Implement the framed hypothesis display with wooden border and fallback empty frame

### Step 4: Test and verify TypeScript

Run `npx tsc --noEmit` to verify no type errors, then test the component:
- Render with a multi-panel sequence → panels advance on tap
- On second-to-last panel: framed hypothesis should display (wooden frame with hypothesis, caption, date)
- On last panel: "Close the Tale" button calls onClose
- Panel counter increments correctly ("1 / 6" → "2 / 6" etc.)
- Verify friendlyDate formatting (e.g., "March 4th, 2026")
- Verify no-refutation fallback (dashed frame with note)

- [ ] Verify TypeScript with `npx tsc --noEmit 2>&1 | grep EndingCard`
- [ ] Test component with full panel sequence, framed display, and onClose callback

---

## Spec Coverage Checklist

- [x] CompanionCard: compact chip with conic-gradient bond ring, name, tier
- [x] CompanionCard: greeting line that fades after 4.5s
- [x] CompanionCard: expand on tap to full card (motion overlay)
- [x] CompanionCard: bond meter with horizontal bar + tier labels
- [x] CompanionCard: kid words (or fallback "She is watching you still.")
- [x] CompanionCard: retired state (retirementLine in sage inset, no bond meter)
- [x] CompanionCard: header with portrait, name, tier, generation line
- [x] CompanionCard: lineage mark and count
- [x] EndingCard: full-screen sequence of narrative panels
- [x] EndingCard: panel advance on tap (or button on final panel)
- [x] EndingCard: framed hypothesis display (wooden frame, hypothesis in quotes, caption, date)
- [x] EndingCard: fallback empty frame with dashed border (no refutation)
- [x] EndingCard: panel counter in each panel
- [x] EndingCard: speaker row with icon, name, emotion chip
- [x] EndingCard: onClose callback on final panel button
- [x] TypeScript strict, no unused imports, no `any`
- [x] framer-motion animations (y-slide entrance, opacity)
- [x] Storybook visual language (parchment, warm ink, soft shadows, emoji art)
- [x] Mobile-safe responsive design

---

## Execution Plan

Plan complete and saved to `docs/superpowers/plans/2026-08-22-mist-component-cards.md`.

**Two execution options:**

**1. Subagent-Driven (recommended)** — I dispatch a fresh subagent per task, review between tasks, fast iteration

**2. Inline Execution** — Execute tasks in this session using executing-plans, batch execution with checkpoints

Which approach?
