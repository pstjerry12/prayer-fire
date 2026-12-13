'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Longest we show "getting ready" before giving up on the signal (old app builds never send it). */
export const STARTING_TIMEOUT_MS = 10000;

/**
 * Tracks the quiet moment between tapping Listen and the first word being
 * spoken, so the screen can show that the voice is starting (owner request
 * 2026-12-13: the silence made people think the audio Bible was broken).
 * `begin()` when Listen is tapped; `done()` when the first verse starts, when
 * reading ends, or when it is stopped.
 */
export function useStartingVoice() {
  const [starting, setStarting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const done = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setStarting(false);
  }, []);

  const begin = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setStarting(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setStarting(false);
    }, STARTING_TIMEOUT_MS);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return { starting, begin, done };
}
