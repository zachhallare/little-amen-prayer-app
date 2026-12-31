import { useState } from 'react';
import { feelingLabel } from '../lib/content';
import { fullDay, monthName } from '../lib/dates';
import { daysLeft, type Entry } from '../lib/db';
import { FLOWER_OF, type FlowerKind } from '../lib/garden';
import { FlowerIcon } from './Garden';
import { Icon } from './Icon';
import { Heading } from './Journal';
import { Meadow } from './Meadow';

interface Props {
  today: string;
  /** Deleted pages, the last one first. */
  pages: Entry[];
  /** Days that hold a half-written line, which a restored page would replace. */
  writing: Set<string>;
  /** The month to go back to, if it can show anything. */
  month: string | undefined;
  /** Worn by the button that leads there. */
  flower: FlowerKind;
  onRestore: (day: string) => Promise<void>;
  onMonth: () => void;
  onOpen: (day: string) => void;
}

/** Deleted pages, each with the time it has left. */
export function Trash({ today, pages, writing, month, flower, onRestore, onMonth, onOpen }: Props) {
  const [failed, setFailed] = useState('');
  return (
    <main className="sheet lookback low trash">
      <header className="hero">
        <Heading>Trash</Heading>
        <p className="rubric">{pages.length ? 'Deleted pages stay here for 30 days.' : 'There is nothing here.'}</p>
        <Meadow garden={{ health: 'new', days: [], canRevive: false }} feelings={new Map()} top={[0.5, 0.5]} />
      </header>
      <div className="body">
        <ul className="lines">
          {pages.map((e) => (
            <li key={e.id} className="thrown">
              <FlowerIcon kind={FLOWER_OF[e.feeling_id!]} edged />
              <span className="name">{fullDay(e.entry_date, today)}<span className="visually-hidden">, {feelingLabel(e.feeling_id!)}</span></span>
              <strong dir="auto" data-long={e.line_text.length > 90}>{e.line_text}</strong>
              {writing.has(e.entry_date) && <em>This replaces the line you are writing.</em>}
              {failed === e.id && <p className="notice" role="alert">This page could not be restored. Please try again.</p>}
              <span className="foot">
                <button className="soft" type="button" aria-label={`Restore ${fullDay(e.entry_date, today)}`} onClick={() => { setFailed(''); onRestore(e.entry_date).catch(() => setFailed(e.id)); }}><Icon name="restore" />Restore</button>
                <span className="small">{daysLeft(e) === 1 ? '1 day left' : `${daysLeft(e)} days left`}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="stack actions">
          <button className="button" type="button" onClick={() => onOpen(today)}>Open today's page</button>
          {month && <button className="soft" type="button" onClick={onMonth}><FlowerIcon kind={flower} edged />See all of {monthName(month)}</button>}
        </div>
      </div>
    </main>
  );
}
