import { feelingLabel } from '../lib/content';
import { fromDay, shiftDay, toDay } from '../lib/dates';
import type { Entry } from '../lib/db';
import { FLOWER_OF } from '../lib/garden';
import { FlowerIcon } from './Garden';

/** The last seven days. A finished day shows its flower and opens. An empty one opens only if it can still be filled in. */
export function Week({ entries, day, onOpen }: { entries: Entry[]; day: string; onOpen: (day: string) => void }) {
  const today = toDay(new Date());
  return (
    <nav className="week" aria-label="This week">
      {[6, 5, 4, 3, 2, 1, 0].map((back) => {
        const d = shiftDay(today, -back);
        const entry = entries.find((e) => e.entry_date === d && e.status === 'saved');
        return (
          <button key={d} type="button" aria-current={d === day ? 'date' : undefined} disabled={!entry && back > 1} onClick={() => d !== day && onOpen(d)}>
            <span>{fromDay(d).toLocaleDateString('en', { weekday: 'short' })}</span>{' '}
            <strong>{fromDay(d).getDate()}</strong>
            <span className="visually-hidden">, {entry?.feeling_id ? feelingLabel(entry.feeling_id) : 'nothing kept yet'}</span>
            {entry?.feeling_id ? <FlowerIcon kind={FLOWER_OF[entry.feeling_id]} edged /> : <i aria-hidden="true" />}
          </button>
        );
      })}
    </nav>
  );
}
