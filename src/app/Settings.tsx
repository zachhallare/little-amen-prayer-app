import { useState } from 'react';
import type { Choice } from '../lib/backgrounds';
import type { FlowerKind } from '../lib/garden';
import { getTheme, setTheme, type Theme } from '../lib/theme';
import { Ask } from './Ask';
import { BackgroundPicker } from './Background';
import { DriveControls } from './DriveCard';
import { Icon } from './Icon';
import { Heading } from './Journal';
import { Lawn } from './Meadow';
import { ReminderForm, useReminder } from './Reminder';
import type { Drive } from './useDrive';

interface Props {
  choice: Choice;
  onChoose: (id: Choice) => void;
  /** The one in the small pictures of the backgrounds. */
  flower: FlowerKind;
  /** How many finished pages there are, and how many deleted ones. */
  pages: number;
  deleted: number;
  drive: Drive;
  onTrash: () => void;
  onErase: (copyToo: boolean) => Promise<void>;
  onToday: () => void;
}

export function Settings({ choice, onChoose, flower, pages, deleted, drive, onTrash, onErase, onToday }: Props) {
  const reminder = useReminder();
  return (
    <main className="sheet lookback low settings">
      <header className="hero">
        <Heading>Settings</Heading>
        <Lawn />
      </header>
      <div className="body">
        <DarkMode />
        <div className="keep"><BackgroundPicker choice={choice} flower={flower} onChoose={onChoose} /></div>
        <section className="keep stack" aria-label="Daily reminder">
          <h2>Daily reminder</h2>
          {/* Its place is kept until the time is known, so nothing below jumps. */}
          <div key={String(reminder !== undefined)} inert={reminder === undefined}><ReminderForm known={reminder ?? null} /></div>
        </section>
        <DriveControls drive={drive} />
        <section className="keep stack" aria-label="Trash">
          <h2>Trash</h2>
          <p>{deleted ? `${deleted} deleted ${deleted === 1 ? 'page' : 'pages'}` : 'The trash is empty.'}</p>
          {deleted > 0 && <button className="soft" type="button" onClick={onTrash}><Icon name="bin" />Open the trash</button>}
        </section>
        <section className="keep stack" aria-label="Your data">
          <Erase pages={pages} drive={drive} onErase={onErase} />
          {/* On its own page, so the bot check never loads next to the journal. */}
          <a className="soft" href="/contact/"><Icon name="talk" />Send feedback</a>
          <a className="soft" href="/privacy/"><Icon name="lock" />Privacy</a>
        </section>
        <div className="stack actions"><button className="button" type="button" onClick={onToday}>Open today's page</button></div>
      </div>
    </main>
  );
}

const MODES: [Theme, string][] = [[undefined, 'Same as device'], ['dark', 'On'], ['light', 'Off']];

function DarkMode() {
  const [theme, choose] = useState(getTheme);
  return (
    <fieldset className="modes">
      <legend>Dark mode</legend>
      <div>
        {MODES.map(([mode, label]) => (
          <label key={label}>
            <input type="radio" name="theme" checked={theme === mode} onChange={() => { setTheme(mode); choose(mode); }} />
            <span className="choice">{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Erase({ pages, drive, onErase }: { pages: number; drive: Drive; onErase: (copyToo: boolean) => Promise<void> }) {
  const [copyToo, setCopyToo] = useState(false), [failed, setFailed] = useState(false);
  const what = pages === 0 ? 'Everything written here' : pages === 1 ? 'Your page, the trash' : `Your ${pages.toLocaleString('en')} pages, the trash`;
  const signedIn = drive.state === 'saving' || drive.state === 'saved' || drive.state === 'waiting';
  return (
    <Ask label="Delete everything" question="Delete everything on this device?" yes="Yes, delete everything" no="Keep everything"
      onYes={async () => { setFailed(false); try { await onErase(signedIn && copyToo); } catch { setFailed(true); } }}>
      <p>{what} and your settings will be gone. This cannot be undone.</p>
      {signedIn && <label className="check"><input type="checkbox" checked={copyToo} onChange={(e) => setCopyToo(e.target.checked)} />Delete the copy in Google Drive too</label>}
      {signedIn && <p>{copyToo ? 'Another device that is signed in keeps its pages and will save them there again.' : 'The copy in Google Drive stays, and you will be signed out.'}</p>}
      {drive.state === 'again' && <p>The copy in Google Drive stays.</p>}
      {failed && <p role="alert"><strong>Nothing on this device was deleted. {signedIn && copyToo ? 'Check your connection and try again.' : 'Please try again.'}</strong></p>}
    </Ask>
  );
}

/** What deleting everything cannot reach by itself. */
export interface Leftover { reminder: boolean; signOut: boolean }

export function Erased({ left, onStart }: { left: Leftover; onStart: () => void }) {
  return (
    <main className="sheet plain">
      <Heading>Everything is deleted</Heading>
      {left.reminder && <p>Your reminder is still in your calendar. Delete it there.</p>}
      <p role="status">{left.signOut && 'You will be signed out of Google the next time you are online.'}</p>
      <button className="button push" type="button" onClick={onStart}>Start again</button>
    </main>
  );
}
