import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FEELINGS, GLORY_BE, HAIL_MARY, feelingLabel, prayerById, type FeelingId } from '../lib/content';
import { longDay, shiftDay, toDay } from '../lib/dates';
import { FLOWER_OF } from '../lib/garden';
import { LINE_MAX, db, getDays, getEntry, pickPrayer, putDraft, putEntry, type Entry } from '../lib/db';
import { gardenOn, inARow, type GardenState } from '../lib/streak';
import { askToKeepStorage, isIos, isStandalone } from '../lib/device';
import { FlowerIcon, Garden } from './Garden';
import { DriveCard, DriveReturn } from './DriveCard';
import { Growing } from './Growing';
import { Meadow } from './Meadow';
import { Week } from './Week';
import { startOffline } from './offline';
import { useDrive, type Drive } from './useDrive';

type Step = 'loading' | 'blocked' | 'install' | 'write' | 'pray' | 'grow' | 'done';

// Read once at the start, because the address is tidied straight after signing in.
const backFromGoogle = new URLSearchParams(location.search).has('google');

export function Journal() {
  const [step, setStep] = useState<Step>('loading');
  const [day, setDay] = useState(() => toDay(new Date()));
  const [entry, setEntry] = useState<Entry>();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [before, setBefore] = useState<GardenState>();
  const [update, setUpdate] = useState<() => void>();

  const openDay = useCallback(async (next: string) => {
    const today = toDay(new Date());
    const [found, days] = await Promise.all([getEntry(next), getDays('', today)]);
    setDay(next);
    setEntry(found);
    setEntries(days);
    setStep(found?.status === 'saved' ? 'done' : 'write');
  }, []);

  useEffect(() => {
    void startOffline((apply) => setUpdate(() => apply));
    (async () => {
      const empty = (await db.entries.count()) === 0;
      // On iPhone, the home screen app has its own storage, so installing has to come before writing.
      const signedIn = backFromGoogle || Boolean(await db.settings.get('google'));
      if (empty && !signedIn && isIos() && !isStandalone()) setStep('install');
      else await openDay(toDay(new Date()));
    })().catch(() => setStep('blocked'));
  }, [openDay]);

  // Pages from Google Drive join in quietly. Only a page that turns out to be finished already is reopened.
  const drive = useDrive(() => void (async () => {
    const now = toDay(new Date());
    const [found, days] = await Promise.all([getEntry(day), getDays('', now)]);
    if (step === 'install' || step === 'loading' || (step === 'write' && found?.status === 'saved')) await openDay(step === 'write' ? day : now);
    else setEntries(days);
  })().catch(() => setStep('blocked')));

  // A page left open overnight moves on to the new day once it is finished.
  useEffect(() => {
    const check = () => {
      const now = toDay(new Date());
      const finishedOn = entry && toDay(new Date(entry.updated_at));
      if (document.visibilityState === 'visible' && (step === 'done' || step === 'grow') && finishedOn !== now) void openDay(now);
    };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [step, entry, openDay]);

  const strip = <Week entries={entries} day={day} onOpen={(d) => void openDay(d).catch(() => setStep('blocked'))} />;
  const today = toDay(new Date());
  const garden = gardenOn(today, entries.filter((e) => e.status === 'saved').map((e) => e.entry_date));
  const feelings = useMemo(() => new Map(entries.map((e) => [e.entry_date, e.feeling_id])), [entries]);

  function amen(e: Entry) {
    setBefore(garden);
    setEntry(e);
    setEntries((all) => [...all.filter((x) => x.id !== e.id), e]);
    setStep('grow');
    drive.save();
  }

  return (
    <div className="book">
      {step === 'loading' && <main className="sheet plain" aria-busy="true"><p className="small">Opening your journal</p></main>}
      {step === 'blocked' && <Blocked />}
      {step === 'install' && <Install onSkip={() => void openDay(day).catch(() => setStep('blocked'))} />}
      {step === 'write' && <Write key={day} drive={entries.some((e) => e.status === 'saved') ? undefined : drive} week={strip} garden={garden} feelings={feelings} onOpen={(d) => void openDay(d)} day={day} entry={entry} onPray={(e) => { setEntry(e); setStep('pray'); }} />}
      {step === 'pray' && entry && <Pray entry={entry} onBack={() => setStep('write')} onAmen={amen} />}
      {step === 'grow' && entry && before && <Growing entry={entry} before={before} garden={garden} feelings={feelings} onNext={() => setStep('done')} />}
      {step === 'done' && entry && (
        <Done key={entry.id} drive={drive} week={strip} entry={entry} garden={garden} feelings={feelings}
          missedYesterday={!entries.some((e) => e.entry_date === shiftDay(today, -1) && e.status === 'saved')} onOpen={(d) => void openDay(d)} onUpdate={update} />
      )}
    </div>
  );
}

/** Moves focus to the new page's heading, so screen readers announce it. */
export function Heading({ children }: { children: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, [children]);
  return <h1 ref={ref} tabIndex={-1}>{children}</h1>;
}

function Blocked() {
  return (
    <main className="sheet plain">
      <Heading>This browser is not letting the app save</Heading>
      <p>Private windows often block saving, so anything you wrote here would be lost. Open Little Amen in a normal window and try again.</p>
      <button className="button push" type="button" onClick={() => location.reload()}>Try again</button>
    </main>
  );
}

function Install({ onSkip }: { onSkip: () => void }) {
  return (
    <main className="sheet plain">
      <Heading>First, add Little Amen to your home screen</Heading>
      <p>On iPhone and iPad, the home screen app keeps its own journal. Lines you write in the browser will not move over, and Safari may clear them if you stay away for a week.</p>
      <ol className="steps">
        <li>Tap the Share button in Safari.</li>
        <li>Choose "Add to Home Screen".</li>
        <li>Open Little Amen from your home screen.</li>
      </ol>
      <button className="text-button push" type="button" onClick={onSkip}>Write in the browser anyway</button>
    </main>
  );
}

type Feelings = Map<string, FeelingId | null>;

function Write({ drive, day, week, garden, feelings, entry, onPray, onOpen }: { drive: Drive | undefined; day: string; week: ReactNode; garden: GardenState; feelings: Feelings; onOpen: (day: string) => void; entry: Entry | undefined; onPray: (e: Entry) => void }) {
  const [feeling, setFeeling] = useState<FeelingId | null>(entry?.feeling_id ?? null);
  const [line, setLine] = useState(entry?.line_text ?? '');
  const [asked, setAsked] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const latest = useRef({ feeling, line });
  const dirty = useRef(false);

  const saveDraft = useCallback(async () => {
    if (!dirty.current) return;
    dirty.current = false;
    try {
      await putDraft(day, { feeling_id: latest.current.feeling, line_text: latest.current.line });
      setFailed(false);
    } catch { dirty.current = true; setFailed(true); }
  }, [day]);

  useEffect(() => {
    latest.current = { feeling, line };
    const timer = setTimeout(() => void saveDraft(), 400);
    return () => clearTimeout(timer);
  }, [feeling, line, saveDraft]);

  useEffect(() => {
    const leave = () => { if (document.visibilityState === 'hidden') void saveDraft(); };
    document.addEventListener('visibilitychange', leave);
    return () => document.removeEventListener('visibilitychange', leave);
  }, [saveDraft]);

  // Opening another day must not lose the last few letters.
  useEffect(() => () => void saveDraft(), [saveDraft]);

  const grown = line ? Math.min(1, 0.25 + line.length / 60) : 0.18;
  const text = line.trim();
  const missing = !feeling && !text ? 'Pick a feeling and write a line first.' : !feeling ? 'Pick a feeling first.' : !text ? 'Write a line first.' : '';

  async function pray() {
    setAsked(true);
    if (!feeling || !text) return;
    setBusy(true);
    try {
      const same = entry?.prayer_id && entry.feeling_id === feeling ? entry.prayer_id : (await pickPrayer(feeling, day)).id;
      dirty.current = false;
      onPray(await putEntry(day, { feeling_id: feeling, line_text: text, prayer_id: same }));
      void askToKeepStorage();
    } catch { setFailed(true); setBusy(false); }
  }

  return (
    <main className="sheet writing">
      <header className="hero">
        <Heading>{longDay(day).replace(/ (\d+)$/, '\u00a0$1')}</Heading>
        {garden.health === 'alive' && <p className="rubric">{inARow(garden.days.length)}.</p>}
        <Meadow garden={garden} feelings={feelings} sprout={{ day, feeling, grown }} />
      </header>
      <div className="body">
      {week}
      {garden.health === 'dry' && (
        <div className="dry">
          <p>{garden.canRevive ? 'Your garden missed a day and dried out. Fill in yesterday to bring it back, or pray today and start a new one.' : 'Your garden dried out while you were away. Pray today and a new one starts.'} Every line you wrote is still kept.</p>
          {garden.canRevive && day === toDay(new Date()) && <button className="text-button" type="button" onClick={() => onOpen(shiftDay(day, -1))}>Fill in yesterday</button>}
        </div>
      )}
      <fieldset className="feelings">
        <legend>How are you?</legend>
        <div>
          {FEELINGS.map((f) => (
            <label key={f.id}>
              <input type="radio" name="feeling" value={f.id} checked={feeling === f.id} onChange={() => { dirty.current = true; setFeeling(f.id); }} />
              <FlowerIcon kind={FLOWER_OF[f.id]} />
              <span>{f.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="line">
        <div className="bed">
          <label className="label" htmlFor="line">One line about your day</label>
          <Garden seed={day} feeling={feeling} grown={grown} open={() => false} />
        </div>
        <textarea id="line" className="ruled" maxLength={LINE_MAX} value={line} aria-describedby="count" enterKeyHint="done"
          onChange={(e) => { dirty.current = true; setLine(e.target.value.replace(/\n+/g, ' ')); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur(); } }} />
        <p id="count" className="small count">{line.length} of {LINE_MAX}</p>
      </div>
      {drive && <DriveReturn drive={drive} />}
      {failed && (
        <div className="notice stack" role="alert">
          <p>Your line could not be saved on this device. It is still here, so copy it before you leave.</p>
          <button className="text-button" type="button" onClick={() => void navigator.clipboard.writeText(line).then(() => setCopied(true), () => setCopied(false))}>{copied ? 'Copied' : 'Copy my line'}</button>
        </div>
      )}
      <div className="stack actions">
        <p className="rubric" role="status">{asked ? missing : ''}</p>
        <button className="button" type="button" disabled={busy} onClick={() => void pray()}>Pray</button>
      </div>
      </div>
    </main>
  );
}

function Pray({ entry, onBack, onAmen }: { entry: Entry; onBack: () => void; onAmen: (e: Entry) => void }) {
  const [said, setSaid] = useState(-1); // -1 is the chosen prayer, 0 to 2 the Hail Marys, 3 the Glory Be
  const [turning, setTurning] = useState(false);
  const [failed, setFailed] = useState(false);
  const prayer = prayerById(entry.prayer_id!)!;
  const title = said < 0 ? prayer.title : said < 3 ? 'Hail Mary' : 'Glory Be';
  const body = said < 0 ? prayer.body : said < 3 ? HAIL_MARY : GLORY_BE;
  const heavy = entry.feeling_id === 'sad' || entry.feeling_id === 'anxious';

  async function amen() {
    setTurning(true);
    try {
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const [saved] = await Promise.all([
        putEntry(entry.entry_date, { feeling_id: entry.feeling_id, line_text: entry.line_text, prayer_id: entry.prayer_id, status: 'saved', prayed: true }),
        new Promise((done) => setTimeout(done, calm ? 0 : 800)),
      ]);
      onAmen(saved);
    } catch { setTurning(false); setFailed(true); }
  }

  return (
    <main className="sheet praying">
      <header className="hero">
        <Heading>{title}</Heading>
        <p className="rubric">{said < 0 ? `For when you feel ${feelingLabel(entry.feeling_id!).toLowerCase()}. Read it slowly.` : said < 3 ? `${['First', 'Second', 'Third'][said]} of three.` : 'To finish.'}</p>
        <Garden seed={entry.entry_date} feeling={entry.feeling_id} grown={1} label={`${turning ? 4 : Math.max(said, 0)} of 4 prayers said`}
          open={(role) => role === 'line' || (role === 'glory' ? turning : said > role)} />
      </header>
      <div className="body">
      <div className="prayer" key={title}>{body.map((p) => <p key={p}>{p}</p>)}</div>
      {said < 0 && <p className="small">{prayer.source}</p>}
      {said < 0 && heavy && <p className="small"><a href="/talk/">Need to talk to someone?</a></p>}
      <div className="stack actions">
        {failed && <p className="notice" role="alert">Your page could not be saved yet. Press Amen to try again.</p>}
        <button className="button" type="button" disabled={turning} onClick={() => (said === 3 ? void amen() : setSaid(said + 1))}>
          {said < 0 ? 'Go to the Hail Marys' : said === 3 ? 'Amen' : 'I have prayed it'}
        </button>
        <button className="text-button" type="button" disabled={turning} onClick={() => (said < 0 ? onBack() : setSaid(said - 1))}>{said < 0 ? 'Back to my line' : 'Back'}</button>
      </div>
      </div>
    </main>
  );
}

function Done({ drive, entry, week, garden, feelings, missedYesterday, onOpen, onUpdate }: { drive: Drive; entry: Entry; week: ReactNode; garden: GardenState; feelings: Feelings; missedYesterday: boolean; onOpen: (day: string) => void; onUpdate: (() => void) | undefined }) {
  const today = toDay(new Date());
  const yesterday = shiftDay(today, -1);
  const prayer = prayerById(entry.prayer_id ?? '');
  const words = useRef<HTMLParagraphElement>(null);
  return (
    <main className="sheet finished">
      <header className="hero">
        <Heading>{longDay(entry.entry_date)}</Heading>
        <Garden seed={entry.entry_date} feeling={entry.feeling_id} grown={1} open={() => true} words={words} />
        <p ref={words} className="kept" data-long={entry.line_text.length > 90}>{entry.line_text}</p>
      </header>
      <div className="body">
      {week}
      <p className="rubric">{entry.feeling_id && feelingLabel(entry.feeling_id)}. You prayed {prayer?.title}, three Hail Marys and a Glory Be.</p>
      {entry.entry_date === today && (
        <figure className="plot">
          <div><Meadow garden={garden} feelings={feelings} top={[0.24, 0.24]} /></div>
          <figcaption>{inARow(garden.days.length)}</figcaption>
        </figure>
      )}
      <div className="stack push">
        <p>This page is kept on your device.{entry.entry_date === today ? ' Come back tomorrow for a new one.' : ''}</p>
        {entry.entry_date !== today && <button className="button" type="button" onClick={() => onOpen(today)}>Open today's page</button>}
        {entry.entry_date === today && missedYesterday && <button className="text-button" type="button" onClick={() => onOpen(yesterday)}>Fill in yesterday</button>}
        {onUpdate && <button className="text-button" type="button" onClick={onUpdate}>Update Little Amen to the new version</button>}
      </div>
      <DriveCard drive={drive} />
      </div>
    </main>
  );
}
