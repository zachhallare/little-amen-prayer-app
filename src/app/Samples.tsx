/** Development only: switches between made-up journals, kept apart from the real one. Open /app/?data=worst, and add &on=sunday to see Your week. */
import { toDay } from '../lib/dates';
import { db } from '../lib/db';
import { SAMPLES, sample, type Sample } from '../../tests/samples';

export async function showSamples(): Promise<void> {
  if (db.name !== 'little-amen-samples') throw new Error('Samples never go into the real journal');
  const query = new URLSearchParams(location.search), asked = query.get('data') as Sample, onSunday = query.get('on') === 'sunday';
  if (onSunday) {
    const Real = Date, ahead = ((7 - new Real().getDay()) % 7) * 86_400_000;
    globalThis.Date = class extends Real { constructor(...when: []) { if (when.length) super(...when); else super(Real.now() + ahead); } } as DateConstructor;
  }
  const kind = SAMPLES.includes(asked) ? asked : 'demo';
  await db.entries.clear();
  await db.entries.bulkPut(sample(kind, toDay(new Date())));
  const bar = document.createElement('nav');
  bar.setAttribute('aria-label', 'Sample data');
  bar.style.cssText = 'position:fixed;z-index:99;top:4px;left:50%;transform:translateX(-50%);display:flex;padding:2px;border-radius:8px;background:#ddd;font:12px system-ui;white-space:nowrap';
  for (const s of SAMPLES) {
    const a = document.createElement('a');
    a.href = `?data=${s}${onSunday ? '&on=sunday' : ''}`;
    a.textContent = { demo: 'Demo data', worst: 'Worst case', empty: 'Empty', one: 'One', 'ten-years': '3,650 days', trash: 'Trash' }[s];
    a.style.cssText = `padding:4px 8px;border-radius:6px;color:#222;text-decoration:none;${s === kind ? 'background:#fff' : ''}`;
    bar.append(a);
  }
  const sunday = document.createElement('a');
  sunday.href = `?data=${kind}${onSunday ? '' : '&on=sunday'}`;
  sunday.textContent = onSunday ? 'Back to today' : 'On a Sunday';
  sunday.style.cssText = 'padding:4px 8px;color:#222';
  bar.append(sunday);
  document.body.append(bar);
}
