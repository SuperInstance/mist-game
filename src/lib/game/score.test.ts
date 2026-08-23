// Score tests — the same tune, arranged eight ways; pure mapping.
import { describe, it, expect } from 'vitest';
import {
  meadowMoodOf,
  seasonVariantOf,
  arrangeMeadow,
  themeFingerprint,
  MIST_THEME_FINGERPRINT,
  allArrangements,
  arrangementCacheKey,
  THE_MIST_THEME,
  THEME_BEATS,
  MEADOW_MOODS,
} from './score';

describe('mood mapping', () => {
  it('night wins — light level, late hour, or starry sky', () => {
    expect(meadowMoodOf({ weather: 'clear', lightLevel: 0.2 })).toBe('night');
    expect(meadowMoodOf({ weather: 'clear', hour: 23 })).toBe('night');
    expect(meadowMoodOf({ weather: 'clear', hour: 3 })).toBe('night');
    expect(meadowMoodOf({ weather: 'starry' })).toBe('night');
  });

  it('hard weather is storm', () => {
    expect(meadowMoodOf({ weather: 'rain', lightLevel: 0.9 })).toBe('storm');
    expect(meadowMoodOf({ weather: 'snow', lightLevel: 0.9 })).toBe('storm');
  });

  it('sun and golden are bright', () => {
    expect(meadowMoodOf({ weather: 'sun' })).toBe('bright');
    expect(meadowMoodOf({ weather: 'golden' })).toBe('bright');
  });

  it('everything else rests in calm', () => {
    for (const w of ['clear', 'fog', 'cloudy', 'windy'] as const) {
      expect(meadowMoodOf({ weather: w, lightLevel: 0.8, hour: 12 })).toBe('calm');
    }
  });

  it('daylight overrides the night-hour fallback', () => {
    expect(meadowMoodOf({ weather: 'clear', hour: 23, lightLevel: 0.9 })).not.toBe('night');
  });
});

describe('season variants', () => {
  it('green for spring/summer, gold for autumn/winter', () => {
    expect(seasonVariantOf('spring')).toBe('green');
    expect(seasonVariantOf('summer')).toBe('green');
    expect(seasonVariantOf('autumn')).toBe('gold');
    expect(seasonVariantOf('winter')).toBe('gold');
  });
});

describe('the arrangements', () => {
  it('all 8 exist (4 moods × 2 seasons)', () => {
    const all = allArrangements();
    expect(all).toHaveLength(8);
    const keys = new Set(all.map((a) => `${a.mood}:${a.season}`));
    expect(keys.size).toBe(8);
    for (const mood of MEADOW_MOODS) {
      expect(keys.has(`${mood}:green`)).toBe(true);
      expect(keys.has(`${mood}:gold`)).toBe(true);
    }
  });

  it('PURE: same inputs → byte-identical JSON (cacheable)', () => {
    for (const mood of MEADOW_MOODS) {
      const a = JSON.stringify(arrangeMeadow(mood, 'green', { dusk: true }));
      const b = JSON.stringify(arrangeMeadow(mood, 'green', { dusk: true }));
      expect(a).toBe(b);
    }
  });

  it('the SAME TUNE sings in every arrangement (theme fingerprint)', () => {
    for (const arr of allArrangements()) {
      const melody = arr.layers.find((l) => l.role === 'melody')!;
      // every melody is a contiguous slice of the theme, so its interval
      // fingerprint is a substring of the theme's own — the tune returns.
      expect(MIST_THEME_FINGERPRINT).toContain(themeFingerprint(melody.notes));
    }
  });

  it('every layer derives from the theme — only pentatonic semitones appear', () => {
    const legal = new Set(THE_MIST_THEME.map((n) => n.semi % 12));
    for (const arr of allArrangements()) {
      for (const layer of arr.layers) {
        for (const n of layer.notes) {
          expect(legal.has(((n.semi % 12) + 12) % 12)).toBe(true);
        }
      }
    }
  });

  it('gold lowers the key and eases the tempo (the year has two voices)', () => {
    for (const mood of MEADOW_MOODS) {
      const g = arrangeMeadow(mood, 'green');
      const gold = arrangeMeadow(mood, 'gold');
      expect(gold.rootMidi).toBeLessThan(g.rootMidi);
      expect(gold.tempoBpm).toBeLessThanOrEqual(g.tempoBpm);
    }
  });

  it('night is the slowest arrangement; bright the fastest', () => {
    const night = arrangeMeadow('night', 'green');
    const bright = arrangeMeadow('bright', 'green');
    const calm = arrangeMeadow('calm', 'green');
    const storm = arrangeMeadow('storm', 'green');
    expect(night.tempoBpm).toBeLessThan(calm.tempoBpm);
    expect(calm.tempoBpm).toBeLessThan(bright.tempoBpm);
    expect(storm.tempoBpm).toBeGreaterThan(night.tempoBpm);
  });

  it('bleat chorus rides only when dusk says so', () => {
    expect(arrangeMeadow('calm', 'green', { dusk: true }).bleatChorus).toBe(true);
    expect(arrangeMeadow('calm', 'green').bleatChorus).toBe(false);
  });

  it('wind chimes belong to the farm (and calm carries a whisper of them)', () => {
    expect(arrangeMeadow('storm', 'green', { site: 'farm' }).chimes).toBe(true);
    expect(arrangeMeadow('storm', 'green').chimes).toBe(false);
    expect(arrangeMeadow('calm', 'green').layers.some((l) => l.role === 'chimes')).toBe(true);
    expect(arrangeMeadow('storm', 'green').layers.some((l) => l.role === 'chimes')).toBe(false);
  });

  it('cache keys separate every shape (the /theme pincher cache)', () => {
    const keys = new Set<string>();
    for (const mood of MEADOW_MOODS) {
      keys.add(arrangementCacheKey(mood, 'green'));
      keys.add(arrangementCacheKey(mood, 'gold', { site: 'farm', dusk: true }));
    }
    expect(keys.size).toBe(8);
    expect(arrangementCacheKey('calm', 'green')).not.toBe(arrangementCacheKey('calm', 'gold'));
  });
});

describe('the theme itself', () => {
  it('is 32 beats, hummable, and starts on the root', () => {
    expect(THEME_BEATS).toBe(32);
    expect(THE_MIST_THEME[0]!.semi).toBe(0);
    expect(THE_MIST_THEME.length).toBe(32);
  });
});
