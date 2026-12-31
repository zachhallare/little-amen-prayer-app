import { useEffect, useState, type MouseEvent } from 'react';
import { shiftDay, toDay } from '../lib/dates';
import { db } from '../lib/db';
import { isIos } from '../lib/device';
import { calendarFile, googleLink, isTime } from '../lib/reminder';
import { Icon } from './Icon';

const KEY = 'reminder', EVENING = '21:00', FILE = 'little-amen.ics';
const NOTES = {
  time: 'Pick a time.',
  google: 'It starts tomorrow. Before you save, check that it repeats daily and alerts you on time.',
  file: 'It starts tomorrow. Open the file to add it to your calendar.',
  offline: 'If your calendar did not open, try again when you are online.',
};

/** The time that was added before, or null. Undefined until it has been looked up. */
export function useReminder(): string | null | undefined {
  const [known, setKnown] = useState<string | null>();
  useEffect(() => {
    db.settings.get(KEY).then((s) => {
      setKnown(typeof s?.value === 'string' && isTime(s.value) ? s.value : null);
    }, () => setKnown(null));
  }, []);
  return known;
}

/** On the finished page, until a reminder has been added. After that it is in settings. */
export function Reminder() {
  if (useReminder() !== null) return null;
  return (
    <details>
      <summary className="soft"><Icon name="bell" />Get a daily reminder<Icon name="down" /></summary>
      <ReminderForm known={null} />
    </details>
  );
}

/** A daily reminder in the person's own calendar. The time is remembered, but only their calendar knows if it was really added. */
export function ReminderForm({ known }: { known: string | null }) {
  const [was, setWas] = useState(known);
  const [time, setTime] = useState(known ?? EVENING);
  const [note, setNote] = useState<keyof typeof NOTES>();

  const first = shiftDay(toDay(new Date()), 1), ios = isIos();
  // On an iPhone a link opens Safari, which cannot see the pages kept by the home screen app.
  const link = ios ? undefined : new URL('/app/', location.href).href;

  /** False when there is no time to use yet. */
  function ready(): boolean {
    setNote(isTime(time) ? undefined : 'time');
    if (!isTime(time)) return false;
    setWas(time);
    db.settings.put({ key: KEY, value: time }).catch(() => undefined); // The reminder works without it.
    return true;
  }

  async function give() {
    if (!ready()) return;
    if (ios) {
      // Looked up first, so a missing file never replaces the journal with an error page.
      const from = `/api/reminder/${FILE}?${new URLSearchParams({ time, first })}`;
      const there = await fetch(from, { signal: AbortSignal.timeout(5000) }).then((r) => r.ok && r.headers.get('Content-Type')?.startsWith('text/calendar'), () => false);
      if (there) { location.assign(from); return setNote('file'); }
    }
    const made = URL.createObjectURL(new Blob([calendarFile(time, first, link)], { type: 'text/calendar' }));
    Object.assign(document.createElement('a'), { href: made, download: FILE }).click();
    setTimeout(() => URL.revokeObjectURL(made), 60_000);
    setNote(ios ? 'offline' : 'file');
  }

  function open(e: MouseEvent) {
    if (ready()) setNote('google'); else e.preventDefault();
  }

  return (
    <div className="reminder">
      <label className="when">Every day at<input type="time" required value={time} onChange={(e) => { setTime(e.target.value); setNote(undefined); }} /></label>
      {was && time !== was && <p className="small">Delete the old one in your calendar first, or both will ring.</p>}
      <fieldset className="calendars">
        <legend className="small">Add it to your calendar</legend>
        <div>
          <a className="choice" href={googleLink(isTime(time) ? time : EVENING, first, link)} target="_blank" rel="noopener" onClick={open}>Google</a>
          <button className="choice" type="button" onClick={() => void give()}>Apple</button>
          <button className="choice" type="button" onClick={() => void give()}>Outlook</button>
        </div>
      </fieldset>
      <p className="rubric" role="status">{note && NOTES[note]}</p>
    </div>
  );
}
