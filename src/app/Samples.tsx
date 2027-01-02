/** Development only: shows made-up journals, kept apart from the real one. Open /app/?data=demo and use the lists at the top. */
import { byClock, type Background } from '../lib/backgrounds';
import { loadPrayers } from '../lib/content';
import { toDay } from '../lib/dates';
import { db } from '../lib/db';
import { SAMPLES, sample, type Sample } from '../../tests/samples';

const PAGES: Record<Sample, string> = {
  demo: 'Most days', full: 'Every day', 'missed-1': 'Missed 1 day: light rain', 'missed-3': 'Missed 3 days: heavy rain', 'missed-7': 'Missed 7 days: storm',
  'row-2': '2 in a row: 1 visitor', 'row-4': '4 in a row: 2 visitors', 'row-7': '7 in a row: 3 visitors', 'row-14': '14 in a row: 4 visitors', 'row-21': '21 in a row: 5 visitors', 'row-30': '30 in a row: 6 visitors',
  worst: 'Hard lines', empty: 'No pages', one: 'One page', 'ten-years': 'Ten years', trash: 'Full trash',
};
const WHEN: Record<string, [name: string, fits: (date: Date) => boolean]> = {
  today: ['On today', () => true],
  sunday: ['On a Sunday', (d) => d.getDay() === 0],
  first: ['On the 1st', (d) => d.getDate() === 1],
  // With every day written and today finished, these show a garden of 6, 11 and 18 flowers, and the last one 31.
  sixth: ['On the 6th', (d) => d.getDate() === 6],
  eleventh: ['On the 11th', (d) => d.getDate() === 11],
  middle: ['On the 15th', (d) => d.getDate() === 15],
  eighteenth: ['On the 18th', (d) => d.getDate() === 18],
  last: ['On the 31st', (d) => d.getDate() === 31],
};
/** The hour, and the background that "Time of day" must then bring. Snow and northern lights wait for a day that has them. */
const HOUR: Record<string, [name: string, hour?: number, brings?: Background]> = {
  now: ['Now'],
  dawn: ['Morning', 7, 'dawn'],
  sunny: ['Day', 12, 'sunny'],
  dusk: ['Evening', 18, 'dusk'],
  night: ['Night', 21, 'night'],
  lights: ['Night with northern lights', 21, 'lights'],
  snow: ['Day at Christmas', 12, 'snow'],
};

export async function showSamples(): Promise<void> {
  if (db.name !== 'little-amen-samples') throw new Error('Samples never go into the real journal');
  const query = new URLSearchParams(location.search);
  const pick = <T extends string>(name: string, from: readonly T[]) => from.find((v) => v === query.get(name)) ?? from[0]!;
  const data = pick('data', SAMPLES), on = pick('on', Object.keys(WHEN)), page = pick('page', ['open', 'finished']), at = pick('at', Object.keys(HOUR)), look = pick('look', ['no', 'play']);

  // The clock moves ahead to the next day that fits both lists. A day without snow or northern lights for years shows what it has.
  const Real = Date, [, hour, brings] = HOUR[at]!;
  const find = (fits: (date: Date) => boolean) => {
    const date = new Real();
    if (hour !== undefined) date.setHours(hour, 0, 0, 0);
    for (let n = 0; n < 4000; n++, date.setDate(date.getDate() + 1)) if (WHEN[on]![1](date) && fits(date)) return date;
    return undefined;
  };
  const then = find((date) => !brings || byClock(date) === brings) ?? find(() => true)!;
  const ahead = then.getTime() - Real.now();
  globalThis.Date = class extends Real {
    constructor(...when: []) { if (when.length) super(...when); else super(Real.now() + ahead); }
    static override now() { return Real.now() + ahead; }
  } as DateConstructor;

  // Last month plays only when it is asked for, or it would stand in front of everything else each time.
  await db.settings.put({ key: 'summary', value: look === 'play' ? '' : '9999-12' });
  await db.entries.clear();
  // Each page gets a prayer for its feeling. Every seventh has none, like a page from before prayers were kept.
  const prayers = await loadPrayers();
  await db.entries.bulkPut(sample(data, toDay(new Date()), page === 'finished').map((e, n) => {
    const fits = prayers.filter((p) => p.feeling_id === e.feeling_id);
    return { ...e, prayer_id: n % 7 === 6 ? null : fits[(n * 7) % fits.length]!.id };
  }));

  const bar = document.createElement('nav');
  bar.setAttribute('aria-label', 'Sample data');
  bar.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;gap:4px;padding:4px;background:#ddd';
  const list = (name: string, now: string, all: [value: string, text: string][]) => {
    const el = document.createElement('select');
    el.setAttribute('aria-label', name);
    el.style.cssText = 'padding:4px;border:0;border-radius:6px;background:#fff;color:#222;font:12px system-ui';
    el.append(...all.map(([value, text]) => new Option(text, value, false, value === now)));
    el.onchange = () => { query.set(name, el.value); location.search = query.toString(); };
    bar.append(el);
  };
  list('data', data, SAMPLES.map((s) => [s, PAGES[s]]));
  list('on', on, Object.entries(WHEN).map(([id, [text]]) => [id, text]));
  list('page', page, [['open', 'Today is open'], ['finished', 'Today is finished']]);
  list('at', at, Object.entries(HOUR).map(([id, [text]]) => [id, text]));
  list('look', look, [['no', 'Last month has played'], ['play', 'Last month plays first']]);
  document.body.prepend(bar);
}
