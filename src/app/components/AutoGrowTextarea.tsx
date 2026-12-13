'use client';

import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';

/** Smallest height, in lines, before anything is typed. */
const MIN_ROWS_DEFAULT = 3;

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  /** Lines shown when empty (default 3). */
  minRows?: number;
  /**
   * Tallest the box grows, as a CSS length (default 60vh). Past it the box
   * scrolls, so a long prayer never pushes the Save button off the screen.
   */
  maxHeight?: string;
};

/**
 * A text box that grows with what is typed, so the whole prayer stays in view
 * while writing (owner report 2026-12-13: the old fixed boxes hid the earlier
 * lines). Same props as a normal `<textarea>`.
 */
export default function AutoGrowTextarea({ minRows = MIN_ROWS_DEFAULT, maxHeight = '60vh', style, value, ...rest }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      style={{ ...style, maxHeight, overflowY: 'auto', resize: 'none' }}
      {...rest}
    />
  );
}
