'use client';

import { useLayoutEffect, useRef, useState, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';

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
  /**
   * When set, tapping the box opens a full-screen writing page with this
   * title, so the whole prayer is in view while typing (owner request
   * 2026-12-13). "Done" goes back; the text is kept exactly as typed.
   */
  fullScreenTitle?: string;
};

/**
 * A text box that grows with what is typed, so the whole prayer stays in view
 * while writing (owner report 2026-12-13: the old fixed boxes hid the earlier
 * lines). Same props as a normal `<textarea>`.
 */
export default function AutoGrowTextarea({
  minRows = MIN_ROWS_DEFAULT,
  maxHeight = '60vh',
  fullScreenTitle,
  style,
  value,
  onFocus,
  ...rest
}: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);

  const close = () => {
    setOpen(false);
    ref.current?.blur();
  };

  return (
    <>
      <textarea
        ref={ref}
        rows={minRows}
        value={value}
        style={{ ...style, maxHeight, overflowY: 'auto', resize: 'none' }}
        onFocus={(e) => {
          onFocus?.(e);
          if (fullScreenTitle) {
            e.currentTarget.blur();
            setOpen(true);
          }
        }}
        {...rest}
      />
      {open && fullScreenTitle && typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={fullScreenTitle}
            className="fixed inset-0 z-[200] bg-page flex flex-col"
            style={{ height: '100dvh' }}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-bar text-on-bar border-b border-bar-edge">
              <h2 className="text-base font-bold">{fullScreenTitle}</h2>
              <button
                type="button"
                onClick={close}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-acc text-on-acc text-sm font-bold"
              >
                <Check className="w-4 h-4" /> Done
              </button>
            </div>
            <textarea
              autoFocus
              value={value}
              placeholder={rest.placeholder}
              onChange={rest.onChange}
              maxLength={rest.maxLength}
              aria-label={fullScreenTitle}
              className="flex-1 w-full resize-none bg-card text-ink text-lg leading-relaxed px-5 py-4 placeholder-ink-faint focus:outline-none"
            />
            <p className="px-5 py-2 text-xs text-ink-muted bg-page">
              Tip: press Enter to start each prayer point on a new line. It stays that way when you save and when you pray.
            </p>
          </div>,
          document.body,
        )}
    </>
  );
}
