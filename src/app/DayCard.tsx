import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type Ref } from 'react';
import { feelingLabel, loadPrayers, prayerById, type Prayer } from '../lib/content';
import { besides, fullDay } from '../lib/dates';
import type { Entry } from '../lib/db';
import { FLOWER_OF } from '../lib/garden';
import { startSheet, type Sheet } from '../lib/sheet';
import { FlowerIcon } from './Garden';
import { Icon } from './Icon';

/** `still`: it is there at once, because someone came back to it. */
export interface Card { day: string; still?: boolean }
interface Props {
  card: Card;
  today: string;
  /** Finished pages. */
  pages: Map<string, Entry>;
  /** In the month view, the days above the card still open it, and the buttons there still work. Anywhere else a tap beside it only closes it. */
  month: boolean;
  onTurn: (day: string) => void;
  onOpen: (day: string) => void;
  onClosed: () => void;
}

/** The prayer of a page, once the prayers have been read. Nothing for a page without one. */
export function usePrayer(id: string | null): Prayer | undefined {
  const [, setRead] = useState(false);
  const found = id ? prayerById(id) : undefined;
  useEffect(() => { if (id && !prayerById(id)) void loadPrayers().then(() => setRead(true), () => undefined); }, [id]);
  return found;
}

/** One day, at the bottom of the screen. Arrows and swiping lead to the day before or after that has a flower. */
export function DayCard({ card, today, pages, month, onTurn, onOpen, onClosed }: Props) {
  const { day, still = false } = card;
  const ref = useRef<HTMLElement>(null), sheet = useRef<Sheet>(null), title = useRef<HTMLHeadingElement>(null);
  const earlier = useRef<HTMLButtonElement>(null), later = useRef<HTMLButtonElement>(null);
  const [before, after] = useMemo(() => besides(pages.keys(), day), [pages, day]);
  /** What a screen reader says after an arrow or a swipe. A card that has just opened is read from its heading. */
  const [said, setSaid] = useState('');
  /** How the next day comes in: from which side, and whether at once, as with the keyboard. */
  const coming = useRef<{ by: -1 | 1; quick: boolean }>(undefined);

  const turn = (by: -1 | 1, quick = false) => {
    const to = by < 0 ? before : after;
    if (!to) return;
    const page = pages.get(to)!;
    coming.current = { by, quick };
    setSaid(`${fullDay(to, today)}, ${feelingLabel(page.feeling_id!)}. ${page.line_text}`);
    onTurn(to);
  };
  const leave = useCallback(() => {
    // The keyboard goes back to where it came from, unless it has already moved on.
    const at = document.activeElement;
    if (!at || at === document.body || ref.current?.contains(at)) (document.querySelector<HTMLElement>(`.month button[data-day="${day}"]`) ?? document.querySelector<HTMLElement>('h1'))?.focus({ preventScroll: true });
  }, [day]);
  const latest = useRef({ turn, leave, onClosed });
  useLayoutEffect(() => { latest.current = { turn, leave, onClosed }; });
  useLayoutEffect(() => {
    const moving = startSheet(ref.current!, { onTurn: (by) => latest.current.turn(by), onPulled: () => latest.current.leave(), onClosed: () => latest.current.onClosed() });
    sheet.current = moving;
    return () => moving.end();
  }, []);

  useLayoutEffect(() => {
    const from = coming.current;
    coming.current = undefined;
    sheet.current!.lay(from?.by ?? 0, from ? from.quick : still);
    // The month follows to the marked day. A garden moves only by hand, so there only the page makes room, once.
    const marked = month ? document.querySelector(`.month [data-day="${day}"]`) : from ? null : [...document.querySelectorAll(`.meadow[data-pick] [data-day="${day}"]`)].find((el) => (el as SVGElement).style.visibility !== 'hidden');
    if (marked) sheet.current!.reveal(marked, still);
    if (!from) { setSaid(''); title.current!.focus({ preventScroll: true }); }
  }, [card, day, still, month]);

  // An arrow that has reached the end hands over to the other one, so the keyboard is never left nowhere.
  useEffect(() => {
    const at = document.activeElement;
    if (at === earlier.current && !before) (after ? later : title).current?.focus();
    if (at === later.current && !after) (before ? earlier : title).current?.focus();
  }, [before, after]);

  const close = useCallback(() => { leave(); sheet.current?.close(); }, [leave]);

  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); close(); } };
    const click = (e: globalThis.MouseEvent) => {
      const at = e.target as Element;
      // Another day changes the card, and a garden says by itself whether a flower was touched.
      if (ref.current?.contains(at) || at.closest('.month [aria-haspopup], .meadow[data-pick]')) return;
      if (!month) { e.preventDefault(); e.stopPropagation(); }
      close();
    };
    document.addEventListener('keydown', key);
    document.addEventListener('click', click, true);
    document.addEventListener('beside', close);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('click', click, true); document.removeEventListener('beside', close); };
  }, [close, month]);

  const keys = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    turn(e.key === 'ArrowLeft' ? -1 : 1, true);
  };
  const press = (by: -1 | 1) => (e: MouseEvent) => turn(by, !e.detail);
  const panes = ([[-1, before], [0, day], [1, after]] as const).flatMap(([at, d]) => { const page = d && pages.get(d); return page ? [{ at, page }] : []; });

  return (
    <section ref={ref} className="daycard" role="dialog" aria-labelledby="card-day" data-beside={!month || undefined} onKeyDown={keys}>
      <i className="grip" aria-hidden="true" />
      <div className="reel">{panes.map(({ at, page }) => <Pane key={page.entry_date} at={at} page={page} today={today} title={at ? undefined : title} />)}</div>
      <button className="round shut" type="button" aria-label="Close" onClick={close}><Icon name="close" /></button>
      <div className="foot">
        {(before || after) && <button ref={earlier} className="round" type="button" aria-label="Earlier day" disabled={!before} onClick={press(-1)}><Icon name="back" /></button>}
        <button className="button" type="button" onClick={() => onOpen(day)}>Open this page</button>
        {(before || after) && <button ref={later} className="round" type="button" aria-label="Later day" disabled={!after} onClick={press(1)}><Icon name="next" /></button>}
      </div>
      <p className="visually-hidden" role="status">{said}</p>
    </section>
  );
}

function Pane({ at, page, today, title }: { at: -1 | 0 | 1; page: Entry; today: string; title: Ref<HTMLHeadingElement> | undefined }) {
  const prayer = usePrayer(page.prayer_id);
  return (
    <div className="pane" data-at={at} aria-hidden={at !== 0 || undefined}>
      <FlowerIcon kind={FLOWER_OF[page.feeling_id!]} edged />
      <h2 ref={title} id={at ? undefined : 'card-day'} tabIndex={at ? undefined : -1}>{fullDay(page.entry_date, today)}</h2>
      <p className="small">{feelingLabel(page.feeling_id!)}</p>
      <p dir="auto" className="wrote" data-long={page.line_text.length > 90}>{page.line_text}</p>
      {prayer && <p className="small which">Prayer: <em>{prayer.title}</em></p>}
    </div>
  );
}
