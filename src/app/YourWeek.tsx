import { useMemo } from 'react';
import { feelingLabel, type FeelingId } from '../lib/content';
import { shiftDay } from '../lib/dates';
import type { Entry } from '../lib/db';
import { FLOWER_OF } from '../lib/garden';
import type { GardenState } from '../lib/streak';
import { quietWords, weekRows, weekSpan, weekday } from '../lib/week';
import { FlowerIcon } from './Garden';
import { Heading } from './Journal';
import { Meadow } from './Meadow';
import { Bud } from './Month';

interface Props {
  today: string;
  entries: Entry[];
  /** Finished days and their feelings. */
  feelings: Map<string, FeelingId | null>;
  onOpen: (day: string) => void;
}

/** Sunday's look back: the flowers of the last seven days, and the line written on each. */
export function YourWeek({ today, entries, feelings, onOpen }: Props) {
  const rows = useMemo(() => weekRows(today, new Set(feelings.keys())), [today, feelings]);
  const lines = useMemo(() => new Map(entries.filter((e) => e.entry_date > shiftDay(today, -7) && e.status === 'saved').map((e) => [e.entry_date, e.line_text])), [entries, today]);
  // Only this week's flowers stand here, so the garden is never dry.
  const garden = useMemo<GardenState>(() => ({ health: 'alive', canRevive: false, days: rows.flatMap((r) => (r.kind === 'page' ? r.day : [])) }), [rows]);

  return (
    <main className="sheet lookback">
      <header className="hero">
        <Heading>Your week</Heading>
        <p className="rubric">{weekSpan(today)}</p>
        <Meadow garden={garden} feelings={feelings} top={[0.5, 0.43]} butterflies />
      </header>
      <div className="body">
        <ol className="lines">
          {rows.map((r) => {
            if (r.kind === 'quiet') return <li key={r.days[0]}><p>{quietWords(r.days)}</p></li>;
            const feeling = r.kind === 'page' ? feelings.get(r.day) : null;
            return (
              <li key={r.day}>
                <button type="button" onClick={() => onOpen(r.day)}>
                  {feeling ? <FlowerIcon kind={FLOWER_OF[feeling]} edged /> : <Bud />}
                  <span className="name">{weekday(r.day)}{feeling && <span className="visually-hidden">, {feelingLabel(feeling)}</span>}</span>
                  {r.kind === 'page' ? <strong dir="auto" data-long={lines.get(r.day)!.length > 90}>{lines.get(r.day)}</strong> : <em>{r.day === today ? 'There is still room for today.' : 'You can still fill this in.'}</em>}
                </button>
              </li>
            );
          })}
        </ol>
        <div className="stack actions"><button className="button" type="button" onClick={() => onOpen(today)}>Open today's page</button></div>
      </div>
    </main>
  );
}
