import { useEffect, useMemo, useRef } from 'react';
import { feelingLabel, type FeelingId } from '../lib/content';
import { daysIn, fromDay, fullDay, monthName, monthOf, shiftDay, shiftMonth } from '../lib/dates';
import { BUD, FLOWER_OF, SEPAL } from '../lib/garden';
import { FlowerIcon, Grass, groundLift } from './Garden';
import { useBox } from './Growing';
import { Icon } from './Icon';

interface Props {
  month: string;
  today: string;
  /** Finished days and their feelings. */
  feelings: Map<string, FeelingId | null>;
  /** The day whose card is open. */
  marked: string | undefined;
  onMonth: (month: string) => void;
  /** A finished day was tapped. */
  onPick: (day: string) => void;
  onOpen: (day: string) => void;
  /** Only when the trash holds something. */
  onTrash: (() => void) | undefined;
  /** Lets the garden of this month grow again. Only a month that is over has this. */
  onPlay: () => void;
}

const SUNDAY_FIRST = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07'].map((d) => fromDay(d).toLocaleDateString('en', { weekday: 'short' }));

/** One month of the journal. A finished day shows its flower and opens its card. A missed day looks the same as a day still to come. */
export function Month({ month, today, feelings, marked, onMonth, onPick, onOpen, onTrash, onPlay }: Props) {
  const heading = useRef<HTMLHeadingElement>(null), earlier = useRef<HTMLButtonElement>(null), later = useRef<HTMLButtonElement>(null);
  const last = monthOf(today);
  const first = useMemo(() => { let d = today; for (const key of feelings.keys()) if (key < d) d = key; return monthOf(d); }, [feelings, today]);
  const days = useMemo(() => daysIn(month), [month]);
  const years = Array.from({ length: Number(last.slice(0, 4)) - Number(first.slice(0, 4)) + 1 }, (_, i) => String(Number(last.slice(0, 4)) - i));
  const empty = !days.some((d) => feelings.has(d)), latest = feelings.get(days.findLast((d) => feelings.get(d)) ?? '');

  useEffect(() => { heading.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, []);
  // An arrow that has reached the end hands over to the other one, so the keyboard is never left nowhere.
  useEffect(() => {
    const at = document.activeElement;
    if (at === earlier.current && month <= first) (month < last ? later : heading).current?.focus();
    if (at === later.current && month >= last) (month > first ? earlier : heading).current?.focus();
  }, [month, first, last]);

  const go = (to: string) => onMonth(to < first ? first : to > last ? last : to);

  return (
    <main className="month">
      <Lawn />
      <header>
        <div>
          <h1 ref={heading} tabIndex={-1} aria-live="polite">{monthName(month)}<span className="visually-hidden"> {month.slice(0, 4)}</span></h1>
          {years.length > 1 ? (
            <label className="year">
              <span className="visually-hidden">Year</span>
              <select value={month.slice(0, 4)} onChange={(e) => go(`${e.target.value}${month.slice(4)}`)}>
                {years.map((y) => <option key={y}>{y}</option>)}
              </select>
              <svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1.5 1.5L6 6L10.5 1.5" /></svg>
            </label>
          ) : <p className="year" aria-hidden="true">{month.slice(0, 4)}</p>}
        </div>
        {first < last && <>
          <button ref={earlier} type="button" className="turn" disabled={month <= first} onClick={() => go(shiftMonth(month, -1))} aria-label="Earlier month">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12L14.5 18.5" /></svg>
          </button>
          <button ref={later} type="button" className="turn" disabled={month >= last} onClick={() => go(shiftMonth(month, 1))} aria-label="Later month">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5L16 12L9.5 18.5" /></svg>
          </button>
        </>}
      </header>
      <div className="bloomed">
        <div className="weekdays" aria-hidden="true">{SUNDAY_FIRST.map((d) => <span key={d}>{d}</span>)}</div>
        <ol key={month}>
          {days.map((d, i) => {
            const feeling = feelings.get(d), now = d === today;
            // Today and yesterday can still be written, so they hold a closed bud.
            const open = !feeling && (now || d === shiftDay(today, -1));
            const inside = <>{feeling ? <FlowerIcon kind={FLOWER_OF[feeling]} /> : open ? <Bud /> : <i />}<strong>{i + 1}</strong></>;
            return (
              <li key={d} style={i === 0 ? { gridColumnStart: fromDay(d).getDay() + 1 } : undefined}>
                {feeling || open
                  ? <button type="button" data-day={d} aria-current={now ? 'date' : undefined} {...(feeling && { 'aria-haspopup': 'dialog', 'aria-expanded': d === marked })}
                      aria-label={`${fullDay(d, today)}, ${feeling ? feelingLabel(feeling) : 'not written yet'}`} onClick={() => (feeling ? onPick(d) : onOpen(d))}>{inside}</button>
                  : <span>{inside}</span>}
              </li>
            );
          })}
        </ol>
        <p className="quiet" role="status">{empty ? (month === last ? `The first flower of ${monthName(month)} can grow today.` : `${monthName(month)} was a quiet month. Gardens rest too.`) : ''}</p>
        {latest && month < last && <button className="soft" type="button" onClick={onPlay}><FlowerIcon kind={FLOWER_OF[latest]} />Watch {monthName(month)} grow</button>}
      </div>
      <button className="button" type="button" onClick={() => onOpen(today)}>Open today's page</button>
      {onTrash && <button className="soft" type="button" onClick={onTrash}><Icon name="bin" />Trash</button>}
    </main>
  );
}

/** A closed bud, for a day that can still be written. */
export const Bud = () => (
  <svg className="flower-icon f-none" viewBox="-38 -40 76 76" aria-hidden="true"><g data-sway="0 0 0 0"><path d={BUD} className="a" /><path d={SEPAL} className="sepal" /></g></svg>
);

function Lawn() {
  const { ref, box } = useBox();
  return (
    <svg ref={ref} className="garden" aria-hidden="true" {...(box && { viewBox: `0 0 ${box.w} ${box.h}` })}>
      {box && <Grass seed="month" w={box.w} h={box.h} ground={box.h - groundLift(ref.current!)} />}
    </svg>
  );
}
