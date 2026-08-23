// Delight tests — each wonder fires once per save, on purpose.
import { describe, it, expect } from 'vitest';
import {
  createDelightSeen,
  stepDelight,
  delightLine,
  isStorming,
  DELIGHT_LINES,
  DELIGHT_SPEC,
  type DelightCtx,
} from './delight';

const ctx = (over: Partial<DelightCtx> = {}): DelightCtx => ({
  lightLevel: 0.9,
  weather: 'clear',
  warmSeason: true,
  wasStorming: false,
  ...over,
});

describe('first snow', () => {
  it('fires on the first snow, exactly once', () => {
    const first = stepDelight(createDelightSeen(), ctx({ weather: 'snow' }));
    expect(first.events.map((e) => e.kind)).toEqual(['firstSnow']);
    expect(first.seen.firstSnow).toBe(true);

    const again = stepDelight(first.seen, ctx({ weather: 'snow' }));
    expect(again.events).toHaveLength(0);
    // ...even seasons later
    const muchLater = stepDelight(again.seen, ctx({ weather: 'snow', wasStorming: true }));
    expect(muchLater.events).toHaveLength(0);
  });
});

describe('firefly bloom', () => {
  it('fires on the first warm clear night', () => {
    const r = stepDelight(createDelightSeen(), ctx({ lightLevel: 0.2, weather: 'clear', warmSeason: true }));
    expect(r.events.map((e) => e.kind)).toEqual(['fireflyBloom']);
    expect(r.seen.fireflyBloom).toBe(true);
  });

  it('does NOT fire on cold-season nights', () => {
    const r = stepDelight(createDelightSeen(), ctx({ lightLevel: 0.2, warmSeason: false }));
    expect(r.events).toHaveLength(0);
  });

  it('does NOT fire on warm nights with weather in the way', () => {
    const r = stepDelight(createDelightSeen(), ctx({ lightLevel: 0.2, weather: 'rain' }));
    expect(r.events).toHaveLength(0);
  });
});

describe('double rainbow', () => {
  it('fires when a storm clears into sun, once', () => {
    const r = stepDelight(createDelightSeen(), ctx({ wasStorming: true, weather: 'sun' }));
    expect(r.events.map((e) => e.kind)).toEqual(['doubleRainbow']);

    const again = stepDelight(r.seen, ctx({ wasStorming: true, weather: 'golden' }));
    expect(again.events).toHaveLength(0);
  });

  it('golden light counts as cleared too', () => {
    const r = stepDelight(createDelightSeen(), ctx({ wasStorming: true, weather: 'golden' }));
    expect(r.events.map((e) => e.kind)).toEqual(['doubleRainbow']);
  });

  it('no rainbow without a storm before', () => {
    const r = stepDelight(createDelightSeen(), ctx({ wasStorming: false, weather: 'sun' }));
    expect(r.events).toHaveLength(0);
  });
});

describe('the non-lessons', () => {
  it('Elder Bark teaches NOTHING here — no AI keywords, on purpose', () => {
    const banned = /data|model|pattern|neural|learn|train|signal|noise|gradient|reward/i;
    for (const line of Object.values(DELIGHT_LINES)) {
      expect(banned.test(line)).toBe(false);
    }
  });

  it('the first-snow line is the canonical one', () => {
    expect(delightLine('firstSnow')).toBe('Some things you just look at, little one.');
  });

  it('fx spec: snow flips over ~5s with a held breath; others need no silence', () => {
    expect(DELIGHT_SPEC.firstSnow.fxSeconds).toBe(5);
    expect(DELIGHT_SPEC.firstSnow.silenceSeconds).toBeGreaterThan(1);
    expect(DELIGHT_SPEC.fireflyBloom.silenceSeconds).toBe(0);
    expect(DELIGHT_SPEC.doubleRainbow.silenceSeconds).toBe(0);
  });
});

describe('purity + once-only invariants', () => {
  it('input seen is never mutated', () => {
    const seen = createDelightSeen();
    stepDelight(seen, ctx({ weather: 'snow' }));
    expect(seen.firstSnow).toBe(false);
  });

  it('all three can fire in one tick, each still exactly once ever', () => {
    const seen = { firstSnow: true, fireflyBloom: true, doubleRainbow: true };
    const r = stepDelight(seen, ctx({ weather: 'snow', lightLevel: 0.1, wasStorming: true }));
    expect(r.events).toHaveLength(0);
  });
});

describe('isStorming helper', () => {
  it('rain and snow storm; the rest do not', () => {
    expect(isStorming('rain')).toBe(true);
    expect(isStorming('snow')).toBe(true);
    expect(isStorming('clear')).toBe(false);
    expect(isStorming('fog')).toBe(false);
  });
});
