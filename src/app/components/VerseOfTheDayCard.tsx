'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, ChevronDown, Play, Sparkles, Square, Loader2 } from 'lucide-react';
import { cn } from '../utils/cn';
import { KJV_BIBLE_VERSES } from '@/app/data/bibleVerses';
import { loadChapter } from '@/lib/bible/loadTranslation';
import { announceNavigation } from '@/lib/navFeedback';
import { parseReferenceInput } from '@/lib/bible/reference';
import { getSelectedTranslation, getTranslationMeta, DEFAULT_TRANSLATION, TRANSLATION_EVENT, type TranslationId } from '@/lib/bible/translations';
import { useReadAloud } from '@/lib/useReadAloud';
import ReadAloudBar from './ReadAloudBar';
import { useI18n } from '@/app/i18n';

function dayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date.getTime() - start.getTime()) / 86400000);
}

// Same keys the Bible reader uses to remember where it was (see BibleReader / bible page).
const POSITION_KEY = 'pfm_bible_position';

/**
 * Today's verse (the same one as the daily pop-up) in the chosen translation, with a
 * "Read" button (opens its chapter in the Bible) and a "Listen" button (reads it aloud).
 * `showRead={false}` is for the Bible page itself, where the reader is already on screen.
 * `compact` is the home screen's version: the verse on two lines (tap to read it all) and a full-width Listen button;
 * the play/stop control stays on the card (no floating player).
 */
export default function VerseOfTheDayCard({ showRead = true, compact = false }: { showRead?: boolean; compact?: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const reader = useReadAloud();
  const verse = useMemo(() => KJV_BIBLE_VERSES[dayOfYear(new Date()) % KJV_BIBLE_VERSES.length], []);
  const parsed = useMemo(() => parseReferenceInput(verse.reference), [verse.reference]);

  const [translationId, setTranslationId] = useState<TranslationId>(DEFAULT_TRANSLATION);
  const [loaded, setLoaded] = useState<{ id: TranslationId; text: string } | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    // The saved translation is only readable on the client, after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTranslationId(getSelectedTranslation());
    const onChange = () => setTranslationId(getSelectedTranslation());
    window.addEventListener(TRANSLATION_EVENT, onChange);
    return () => window.removeEventListener(TRANSLATION_EVENT, onChange);
  }, []);

  useEffect(() => {
    if (!parsed || parsed.chapter === null || parsed.verse === null) return;
    const { chapter, verse: start } = parsed;
    const end = parsed.verseEnd ?? start;
    let cancelled = false;
    loadChapter(translationId, parsed.book.osis, chapter)
      .then((ch) => {
        if (cancelled) return;
        const text = ch?.verses.filter((v) => v.number >= start && v.number <= end).map((v) => v.text).join(' ');
        if (text) setLoaded({ id: translationId, text });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [parsed, translationId]);

  const text = loaded && loaded.id === translationId ? loaded.text : verse.text;
  const shown = loaded && loaded.id === translationId ? getTranslationMeta(translationId).shortName : 'KJV';

  function open() {
    if (parsed?.chapter && parsed.verse) {
      announceNavigation();
      router.push(`/bible/verse/${parsed.book.osis}/${parsed.chapter}/${parsed.verse}`);
    }
  }

  // Opens the Bible reader on this verse's chapter, with the verse selected.
  function readInBible() {
    if (!parsed?.chapter) return;
    try {
      sessionStorage.setItem(POSITION_KEY, JSON.stringify({ step: 3, book: parsed.book.name, chapter: parsed.chapter, verse: parsed.verse ?? undefined }));
    } catch {
      // ignore: the Bible then simply opens at its last place
    }
    announceNavigation();
    router.push('/bible');
  }

  const toggleListen = () => (reader.reading ? reader.stop() : reader.start([{ id: 'votd', text: `${verse.reference}. ${text}` }]));

  if (compact) {
    return (
      <section className="rounded-2xl bg-card border border-edge p-3.5" aria-label={t('dailyVerseModal.verseOfTheDay')}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <p className="flex items-center gap-1.5 text-[0.6875rem] font-bold uppercase tracking-wider text-acc-strong">
            <Sparkles className="w-3.5 h-3.5" /> Verse of the Day
          </p>
          <p className="text-xs font-bold text-heading">
            {verse.reference} <span className="text-ink-muted font-medium">· {shown}</span>
          </p>
        </div>
        {/* Two lines to keep the first screen calm; tap the verse to read all of it. */}
        <button
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          aria-label={expanded ? t('ui.showLessOfTheVerse') : t('ui.showTheWholeVerse')}
          className="mt-1.5 flex w-full items-start gap-2 text-left"
        >
          <p className={cn('flex-1 font-serif-heading text-sm leading-relaxed text-ink italic', !expanded && 'line-clamp-2')}>&ldquo;{text}&rdquo;</p>
          <ChevronDown className={cn('mt-1 h-4 w-4 shrink-0 text-ink-faint transition-transform', expanded && 'rotate-180')} />
        </button>
        {expanded && (
          <button onClick={open} className="mt-1 text-xs font-bold text-acc-strong">{t('verseOfTheDayCard.openThisVerse')}</button>
        )}
        <button
          onClick={toggleListen}
          aria-label={reader.reading ? t('ui.stopListeningToTheVerse') : t('ui.listenToTheVerseOf')}
          className={cn(
            'mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold active:scale-[0.98]',
            reader.reading ? 'bg-ink text-page' : 'bg-acc hover:bg-acc-hover text-on-acc'
          )}
        >
          {reader.starting ? <Loader2 className="w-4 h-4 animate-spin" /> : reader.reading ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
          {reader.starting ? 'Starting…' : reader.reading ? 'Stop' : 'Listen'}
        </button>
      </section>
    );
  }

  return (
    <section className="mb-5 rounded-2xl border border-acc-edge bg-gradient-to-br from-acc-soft to-acc-soft p-4 shadow-sm">
      <p className="flex items-center gap-1.5 text-[0.6875rem] font-bold uppercase tracking-wider text-acc-strong mb-2">
        <Sparkles className="w-3.5 h-3.5" /> Verse of the Day
      </p>
      <button onClick={open} className="block w-full text-left">
        <p className="font-serif-heading text-base leading-relaxed text-ink italic">&ldquo;{text}&rdquo;</p>
        <p className="mt-1.5 text-xs font-bold text-acc-strong">
          {verse.reference} <span className="text-ink-muted font-medium">· {shown}</span>
        </p>
      </button>
      <div className="mt-3 flex gap-2">
        {showRead && (
          <button
            onClick={readInBible}
            className="flex-1 flex items-center justify-center gap-1.5 h-11 rounded-xl border border-acc-edge bg-card text-acc-strong text-sm font-bold active:scale-95"
          >
            <BookOpen className="w-4 h-4" /> Read
          </button>
        )}
        <button
          onClick={toggleListen}
          aria-label={reader.reading ? 'Stop listening' : t('ui.listenToTheVerseOf')}
          className={cn(
            'flex-1 flex items-center justify-center gap-1.5 h-11 rounded-xl text-sm font-bold active:scale-95',
            reader.reading ? 'bg-ink text-page' : 'bg-acc hover:bg-acc-hover text-on-acc'
          )}
        >
          {reader.starting ? <Loader2 className="w-4 h-4 animate-spin" /> : reader.reading ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
          {reader.starting ? 'Starting…' : reader.reading ? 'Stop' : 'Listen'}
        </button>
      </div>
      <ReadAloudBar state={reader.state} label={t('verseOfTheDayCard.readingTheVerseOfThe')} onPause={reader.pause} onResume={reader.resume} onStop={reader.stop} starting={reader.starting} />
    </section>
  );
}
