'use client';

// useMeadowScore — drives the generative soundtrack from React.
// One player per session; the arrangement follows the meadow's mood.

import { useEffect, useRef } from 'react';
import { arrangeMeadow, meadowMoodOf, type MeadowWeatherKind, type MeadowSeasonVariant } from '@/lib/game/score';
import { startMeadowScore, type ScorePlayerHandle } from '@/lib/game/scorePlayer';

export interface MeadowScoreInput {
  weather: MeadowWeatherKind;
  season: MeadowSeasonVariant;
  dusk: boolean;
  site: 'meadow' | 'farm';
  volume: number;
  active: boolean;
  /** increment (or flip) to request one "held breath" silence (first snow) */
  duckRequest: number;
}

export function useMeadowScore(input: MeadowScoreInput): void {
  const playerRef = useRef<ScorePlayerHandle | null>(null);
  const duckRef = useRef(input.duckRequest);

  // Start/stop with `active` (one player per session, restarted if revived).
  useEffect(() => {
    if (!input.active) {
      playerRef.current?.stop();
      playerRef.current = null;
      return;
    }
    if (playerRef.current) return;
    const arrangement = arrangeMeadow(
      meadowMoodOf({ weather: input.weather }),
      input.season,
      { dusk: input.dusk, site: input.site },
    );
    playerRef.current = startMeadowScore(arrangement, input.volume);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input.active]);

  // Re-arrange when the meadow's mood/season/place shifts (crossfades).
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !input.active) return;
    p.setArrangement(arrangeMeadow(
      meadowMoodOf({ weather: input.weather }),
      input.season,
      { dusk: input.dusk, site: input.site },
    ));
  }, [input.weather, input.season, input.dusk, input.site, input.active]);

  // Volume follows the music preference live.
  useEffect(() => {
    playerRef.current?.setVolume(input.volume);
  }, [input.volume]);

  // The held breath — first snow silences the score for one moment.
  useEffect(() => {
    if (input.duckRequest === duckRef.current) return;
    duckRef.current = input.duckRequest;
    if (input.duckRequest > 0) playerRef.current?.duck(2.2);
  }, [input.duckRequest]);

  // Fade out for good on unmount.
  useEffect(() => () => {
    playerRef.current?.stop();
    playerRef.current = null;
  }, []);
}
