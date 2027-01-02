import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { FEELINGS, HEAVY, feelingLabel, loadPrayers, prayerById, type FeelingId } from '../lib/content';
import { fullDay, longDay, monthName, monthOf, shiftDay, toDay } from '../lib/dates';
import { FLOWER_OF } from '../lib/garden';
import { LINE_MAX, changeLine, clearOldTrash, db, getEntry, getJournal, prayerFor, putDraft, putEntry, restoreEntry, trashEntry, type Entry } from '../lib/db';
import { gust } from '../lib/breeze';
import { pastDay } from '../lib/past';
import type { Background, Choice } from '../lib/backgrounds';
import { RAIN_WORDS, canFillIn, gardenLine, gardenOn, rainOn, rainedOn, visitorsOn, type GardenState, type Rain } from '../lib/streak';
import { opened, prayersOf } from '../lib/order';
import { lookBack } from '../lib/recap';
import { hasWeek } from '../lib/week';
import { askToKeepStorage, isIos, isStandalone } from '../lib/device';
import { setTheme } from '../lib/theme';
import { BackgroundPicker, lookUpChoice, useBackground, useBar } from './Background';
import { FlowerIcon, Garden } from './Garden';
import { DayCard, usePrayer, type Card } from './DayCard';
import { DriveCard, DriveReturn } from './DriveCard';
import { Growing } from './Growing';
import { Icon } from './Icon';
import { GardenLine, Meadow } from './Meadow';
import { Month } from './Month';
import { Recap } from './Recap';
import { Reminder } from './Reminder';
import { Erased, Settings, type Leftover } from './Settings';
import { Trash } from './Trash';
import { Week } from './Week';
import { YourWeek } from './YourWeek';
import { report } from './errors';
import { startOffline } from './offline';
import { useDrive, type Drive } from './useDrive';

/** What the browser remembers about a page, so its Back button and the phone's lead to the card that the page was opened from. */
interface Spot { card?: { day: string; on: string; month: string | undefined }; page?: string; month?: boolean }

type Step = 'loading' | 'blocked' | 'install' | 'write' | 'pray' | 'grow' | 'done' | 'recap' | 'month' | 'week' | 'trash' | 'settings' | 'erased';

// Read once at the start, because the address is tidied straight after signing in.
const backFromGoogle = new URLSearchParams(location.search).has('google');

export function Journal() {
  const [step, setStep] = useState<Step>('loading');
  const [day, setDay] = useState(() => toDay(new Date()));
  const [entry, setEntry] = useState<Entry>();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [trash, setTrash] = useState<Entry[]>([]);
  const [month, setMonth] = useState(() => monthOf(day));
  const [card, setCard] = useState<Card>();
  /** The month that plays again, and whether it was asked for in the month view. */
  const [recap, setRecap] = useState<{ month: string; asked: boolean }>();
  /** Whether someone is changing the line of the open page. */
  const [editing, setEditing] = useState(false);
  /** The date when this page was opened. */
  const openedOn = useRef(day);
  /** The same date for the rain, so none begins at midnight while someone is writing. */
  const [since, setSince] = useState(day);
  const [left, setLeft] = useState<Leftover>({ reminder: false, signOut: false });
  const tabs = useRef<BroadcastChannel>(undefined);
  /** Whether the page could start over without anyone noticing: today's page is finished, and nothing on it is open. */
  const calm = useRef<() => boolean>(() => false);
  useEffect(() => { calm.current = () => step === 'done' && !editing && !card && day === toDay(new Date()) && !document.querySelector('details[open]'); }, [step, editing, card, day]);

  const kept = useMemo(() => new Map(entries.filter((e) => e.status === 'saved').map((e) => [e.entry_date, e.feeling_id])), [entries]);
  const pages = useMemo(() => new Map(entries.filter((e) => e.status === 'saved').map((e) => [e.entry_date, e])), [entries]);
  const { choice, background, setChoice, choose } = useBackground();
  const today = toDay(new Date());
  // All of the weather and the visitors come from the finished pages. The open page is left out, so the scene after Amen still knows the rain it ends.
  const rain = useMemo(() => rainOn(since, [...kept.keys()].filter((d) => d !== day)), [since, kept, day]);
  const rained = useMemo(() => rainedOn(today, pages.values()), [today, pages]);
  const visitors = useMemo(() => (rainOn(since, kept.keys()) ? 0 : visitorsOn(today, kept.keys())), [since, today, kept]);
  useBar(step === 'write' || step === 'done' || step === 'recap' || (step === 'grow' && rained) ? background : undefined, step === 'write' ? rain : undefined);

  /** With `first`, the app was only just opened, so last month may play before the page. */
  const openDay = useCallback(async (next: string, first = false) => {
    const today = toDay(new Date());
    // The background is known before the page shows, so it never opens with one and then changes.
    const [found, journal, chosen] = await Promise.all([getEntry(next), getJournal(today), lookUpChoice()]);
    // Trouble with looking back must never stand between someone and their page.
    const back = first ? await lookBack(today, journal.entries.flatMap((e) => (e.status === 'saved' && e.feeling_id ? e.entry_date : []))).catch(report) : undefined;
    openedOn.current = today;
    setSince(today);
    setChoice(chosen);
    setDay(next);
    setEntry(found);
    setEntries(journal.entries);
    setTrash(journal.trash);
    setCard(undefined);
    if (back) setRecap({ month: back, asked: false });
    setStep(back ? 'recap' : found?.status === 'saved' ? 'done' : 'write');
  }, [setChoice]);

  useEffect(() => {
    void startOffline(() => calm.current());
    (async () => {
      const empty = (await db.entries.count()) === 0;
      // On iPhone, the home screen app has its own storage, so installing has to come before writing.
      const signedIn = backFromGoogle || Boolean(await db.settings.get('google'));
      if (empty && !signedIn && isIos() && !isStandalone()) setStep('install');
      else await openDay(toDay(new Date()), !backFromGoogle);
      void loadPrayers().catch(() => undefined); // Ready before anyone presses Pray, which tries again if this fails.
      await clearOldTrash().catch(() => undefined); // Old pages are already hidden, and the next start tries again.
    })().catch((error) => { report(error); setStep('blocked'); });
  }, [openDay]);

  // Once everything is deleted in one tab, no other tab goes on showing it, or saves the line it was in the middle of.
  useEffect(() => {
    if (!('BroadcastChannel' in window)) return;
    const channel = tabs.current = new BroadcastChannel('little-amen');
    channel.onmessage = () => { db.close(); location.reload(); };
    return () => channel.close();
  }, []);

  // Pages from Google Drive join in quietly. Only a page that turns out to be finished already is reopened.
  const drive = useDrive(() => void (async () => {
    const now = toDay(new Date());
    const [found, journal] = await Promise.all([getEntry(day), getJournal(now)]);
    if (step === 'install' || step === 'loading' || (step === 'write' && found?.status === 'saved')) await openDay(step === 'write' ? day : now);
    else { setEntries(journal.entries); setTrash(journal.trash); }
  })().catch(() => setStep('blocked')));

  // A line written a moment ago is saved as its page closes, so the trash looks again once it is open.
  useEffect(() => {
    if (step === 'trash') void getJournal(toDay(new Date())).then((journal) => { setEntries(journal.entries); setTrash(journal.trash); }).catch(() => setStep('blocked'));
  }, [step]);

  // A page left open overnight moves on to the new day, but never while a line is being written or changed.
  useEffect(() => {
    const check = () => {
      const now = toDay(new Date());
      if (document.visibilityState === 'visible' && ['done', 'grow', 'recap', 'month', 'week', 'trash'].includes(step) && openedOn.current !== now && !editing) void openDay(now, true);
    };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [step, editing, openDay]);

  // One soft gust once the page has settled, to show that the flowers move.
  useEffect(() => {
    if (!['write', 'done', 'month', 'week', 'trash', 'settings'].includes(step)) return;
    const timer = setTimeout(gust, 1500);
    return () => clearTimeout(timer);
  }, [step, day]);

  // Yesterday grows in the garden of its own month, even on the 1st.
  const garden = useMemo(() => gardenOn(today, kept.keys(), monthOf(day)), [today, kept, day]);
  const feelings = useMemo(() => new Map(entries.map((e) => [e.entry_date, e.feeling_id])), [entries]);
  const open = useCallback((d: string) => void openDay(d).catch(() => setStep('blocked')), [openDay]);
  const pick = useCallback((d: string) => setCard({ day: d }), []);
  /** Opens the page of the card, and remembers the way back to it. */
  function openFromCard(d: string) {
    if (step === 'done' && d === day) { setCard(undefined); window.scrollTo(0, 0); document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true }); return; }
    history.replaceState({ card: { day: d, on: day, month: step === 'month' ? monthOf(d) : undefined } } satisfies Spot, '');
    history.pushState({ page: d, month: step === 'month' } satisfies Spot, '');
    open(d);
  }
  useEffect(() => {
    const moved = (e: PopStateEvent) => {
      if (['loading', 'blocked', 'install', 'erased'].includes(step)) return;
      const { card: spot, page } = (e.state ?? {}) as Spot;
      // A line that is being changed stays on the screen.
      if (editing) { if (spot) history.forward(); return; }
      if (page) return open(page);
      if (!spot) return;
      if (spot.month) { openedOn.current = toDay(new Date()); setMonth(spot.month); setStep('month'); setCard({ day: spot.day, still: true }); }
      else void openDay(spot.on).then(() => setCard({ day: spot.day, still: true })).catch(() => setStep('blocked'));
    };
    addEventListener('popstate', moved);
    return () => removeEventListener('popstate', moved);
  }, [step, editing, open, openDay]);
  /** From a page that was opened in the month view, this leads back to where it was. */
  const seeMonth = () => {
    const spot = (history.state ?? {}) as Spot;
    if (spot.month && spot.page === day) return history.back();
    openedOn.current = today;
    setCard(undefined);
    setMonth(monthOf(day));
    setStep('month');
  };
  const past = useMemo(() => { const found = pastDay(today, kept); return found && { when: found.when, entry: entries.find((e) => e.entry_date === found.day)! }; }, [today, kept, entries]);

  // The open page was deleted on another phone.
  const gone = step === 'done' && !editing && entry !== undefined && !kept.has(entry.entry_date);
  useEffect(() => { if (gone) open(today); }, [gone, open, today]);

  const sunday = hasWeek(today, kept), thisWeek = day > shiftDay(today, -7);
  const openTrash = () => { openedOn.current = today; setStep('trash'); };
  /** The flower a button wears: -1 is the latest page up to the open day, -2 the one before it. */
  const written = [...kept.keys()].filter((d) => d <= day).sort();
  const worn = (at: -1 | -2) => FLOWER_OF[kept.get(written.at(at) ?? written[0] ?? '') ?? 'grateful'];
  const strip = (
    <div className="days">
      {thisWeek && <Week entries={entries} day={day} onOpen={open} />}
      <div className="ways">
        {sunday && thisWeek && <button className="soft" type="button" onClick={() => { openedOn.current = today; setStep('week'); }}><FlowerIcon kind={worn(-2)} edged />See your week</button>}
        {kept.size > 0 && <button className="soft" type="button" onClick={seeMonth}><FlowerIcon kind={worn(-1)} edged />See all of {monthName(monthOf(day))}</button>}
        <button className="soft" type="button" onClick={() => setStep('settings')}><Icon name="settings" />Settings</button>
      </div>
    </div>
  );
  // On a Sunday, the week is shown straight after that day's Amen.
  const showsWeek = sunday && day === today;

  function amen(e: Entry) {
    openedOn.current = today;
    setEntry(e);
    setEntries((all) => [...all.filter((x) => x.entry_date !== e.entry_date), e]);
    setTrash((all) => all.filter((x) => x.entry_date !== e.entry_date));
    setStep('grow');
    drive.save();
  }

  function changed(e: Entry) {
    setEntry(e);
    setEntries((all) => [...all.filter((x) => x.entry_date !== e.entry_date), e]);
    setTrash((all) => all.filter((x) => x.entry_date !== e.entry_date));
    drive.save();
  }

  /** The trash opens straight after, so it is clear where the page went and how to bring it back. */
  async function remove(d: string) {
    const page = await trashEntry(d);
    setEntries((all) => all.filter((x) => x.entry_date !== d));
    setTrash((all) => [page, ...all.filter((x) => x.entry_date !== d)]);
    setMonth(monthOf(d));
    openTrash();
    drive.save();
  }

  async function restore(d: string) {
    await restoreEntry(d);
    await openDay(d);
    drive.save();
  }

  async function erase(copyToo: boolean) {
    const reminder = Boolean(await db.settings.get('reminder'));
    setLeft({ reminder, signOut: false });
    await drive.erase(copyToo, () => setLeft((l) => ({ ...l, signOut: true })));
    setTheme(undefined);
    tabs.current?.postMessage('erased');
    setEntry(undefined);
    setEntries([]);
    setTrash([]);
    setStep('erased');
  }

  return (
    <div className="book">
      {step === 'loading' && <main className="sheet plain" aria-busy="true"><p className="small">Opening your journal</p></main>}
      {step === 'blocked' && <Blocked />}
      {step === 'install' && <Install onSkip={() => void openDay(day).catch(() => setStep('blocked'))} />}
      {step === 'write' && <Write key={day} background={background} rain={rain} visitors={visitors} drive={kept.size ? undefined : drive} week={strip} garden={garden} about={kept.size ? `${gardenLine(garden, today)}${rain ? ` ${RAIN_WORDS}` : ''}` : undefined} missed={day === today && canFillIn(today, kept.keys())} feelings={feelings} onOpen={open} onPick={pick} day={day} entry={entry} deleted={trash.some((e) => e.entry_date === day)} onRestore={() => restore(day)} onPray={(e) => { setEntry(e); setStep('pray'); }} />}
      {step === 'pray' && entry && <Pray entry={entry} onBack={() => setStep('write')} onAmen={amen} />}
      {step === 'grow' && entry && <Growing entry={entry} today={today} garden={garden} first={kept.size === 1} feelings={feelings} rain={rain} rained={rained} background={background} next={showsWeek ? 'See your week' : "See today's page"} onNext={() => setStep(showsWeek ? 'week' : 'done')} />}
      {step === 'done' && entry && (
        <Done key={entry.id} background={background} rainbow={rained} visitors={visitors} choice={choice} onChoose={choose} drive={drive} week={strip} entry={entry} past={entry.entry_date === today ? past : undefined} garden={garden} feelings={feelings}
          missedYesterday={!kept.has(shiftDay(today, -1))} onOpen={open} onPick={pick} onChanged={changed} onEditing={setEditing} onDelete={() => remove(entry.entry_date)} />
      )}
      {step === 'month' && <Month month={month} today={today} feelings={kept} marked={card?.day} onMonth={setMonth} onPick={pick} onOpen={open} onTrash={trash.length ? openTrash : undefined} onPlay={() => { setCard(undefined); setRecap({ month, asked: true }); setStep('recap'); }} />}
      {step === 'recap' && recap && <Recap key={recap.month} month={recap.month} feelings={kept} background={background} next={recap.asked ? `Back to ${monthName(recap.month)}` : entry?.status === 'saved' ? "See today's page" : "Open today's page"}
        onNext={() => (recap.asked ? setStep('month') : open(toDay(new Date())))} />}
      {step === 'week' && <YourWeek today={today} entries={entries} feelings={kept} visitors={visitors} onOpen={open} />}
      {step === 'trash' && <Trash today={today} pages={trash} writing={new Set(entries.filter((e) => e.status === 'draft' && e.line_text.trim()).map((e) => e.entry_date))}
        month={kept.size ? month : undefined} flower={worn(-1)} onRestore={restore} onMonth={() => setStep('month')} onOpen={open} />}
      {step === 'settings' && <Settings choice={choice} onChoose={choose} flower={worn(-1)} pages={kept.size} deleted={trash.length} drive={drive} onTrash={openTrash} onErase={erase} onToday={() => open(toDay(new Date()))} />}
      {card && pages.has(card.day) && (step === 'month' || step === 'write' || step === 'done') && (
        <DayCard key={step} card={card} today={today} pages={pages} month={step === 'month'} onTurn={(d) => { setCard({ day: d }); if (step === 'month') setMonth(monthOf(d)); }} onOpen={openFromCard} onClosed={() => setCard(undefined)} />
      )}
      {step === 'erased' && <Erased left={left} onStart={() => open(toDay(new Date()))} />}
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
      <Heading>This browser cannot save your pages</Heading>
      <p>You may be in a private window. Open Little Amen in a normal one.</p>
      <button className="button push" type="button" onClick={() => location.reload()}>Try again</button>
    </main>
  );
}

function Install({ onSkip }: { onSkip: () => void }) {
  return (
    <main className="sheet plain">
      <Heading>First, add Little Amen to your home screen</Heading>
      <p>Pages you write in Safari will not move over, and Safari may clear them.</p>
      <ol className="steps">
        <li>Tap Share.</li>
        <li>Choose "Add to Home Screen".</li>
        <li>Open it from there.</li>
      </ol>
      <button className="soft push" type="button" onClick={onSkip}>Write in the browser anyway</button>
    </main>
  );
}

type Feelings = Map<string, FeelingId | null>;

function Write({ background, rain, visitors, drive, day, week, garden, about, missed, feelings, entry, deleted, onPray, onOpen, onPick, onRestore }: { background: Background; rain: Rain | undefined; visitors: number; drive: Drive | undefined; day: string; week: ReactNode; garden: GardenState; about: string | undefined; missed: boolean; feelings: Feelings; onOpen: (day: string) => void; onPick: (day: string) => void; entry: Entry | undefined; deleted: boolean; onPray: (e: Entry) => void; onRestore: () => Promise<void> }) {
  const [feeling, setFeeling] = useState<FeelingId | null>(entry?.feeling_id ?? null);
  const [line, setLine] = useState(entry?.line_text ?? '');
  const [asked, setAsked] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const latest = useRef({ feeling, line });
  const dirty = useRef(false);

  const saveDraft = useCallback(async () => {
    if (!dirty.current) return;
    dirty.current = false;
    try {
      await putDraft(day, { feeling_id: latest.current.feeling, line_text: latest.current.line });
      setFailed(false);
    } catch (error) { report(error); dirty.current = true; setFailed(true); }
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

  const weather = useMemo(() => ({ rain }), [rain]);
  const grown = Math.min(1, (feeling ? 0.75 : 0.4) + line.length / 80);
  const text = line.trim();
  const missing = !feeling && !text ? 'Pick a feeling and write a line.' : !feeling ? 'Pick a feeling.' : !text ? 'Write a line.' : '';

  async function pray() {
    setAsked(true);
    if (!feeling || !text) return;
    setBusy(true);
    try {
      const prayer = await prayerFor(entry, feeling, day);
      dirty.current = false;
      onPray(await putEntry(day, { feeling_id: feeling, line_text: text, prayer_id: prayer.id }));
      void askToKeepStorage();
    } catch (error) { report(error); setFailed(true); setBusy(false); }
  }

  return (
    <main className="sheet writing" data-new={!garden.days.length}>
      <header className="hero" data-sky={background} data-rain={rain}>
        <Heading>{longDay(day).replace(/ (\d+)$/, '\u00a0$1')}</Heading>
        {about && <p className="rubric"><GardenLine>{about}</GardenLine></p>}
        <Meadow days={garden.days} feelings={feelings} sprout={{ day, feeling, grown }} glide="page" visitors={visitors} onPick={onPick} background={background} weather={weather} />
      </header>
      <div className="body">
      {week}
      {deleted && <Deleted writing={Boolean(text)} onRestore={onRestore} />}
      {missed && <button className="soft" type="button" onClick={() => onOpen(shiftDay(day, -1))}><Icon name="edit" />Fill in yesterday</button>}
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
        <LineBox line={line} onLine={(next) => { dirty.current = true; setLine(next); }} />
      </div>
      {drive && <DriveReturn drive={drive} />}
      {failed && <NotSaved line={line} />}
      <div className="stack actions">
        <p className="rubric" role="status">{asked ? missing : ''}</p>
        <button className="button" type="button" disabled={busy} onClick={() => void pray()}>Pray</button>
      </div>
      </div>
    </main>
  );
}

/** On a day whose page is in the trash: the way back to it, until a new page takes its place. */
function Deleted({ writing, onRestore }: { writing: boolean; onRestore: () => Promise<void> }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="aside">
      <p>You deleted a page from this day. A new one will replace it.</p>
      {failed && <p className="notice" role="alert">This page could not be restored. Please try again.</p>}
      <button className="soft" type="button" onClick={() => { setFailed(false); onRestore().catch(() => setFailed(true)); }}><Icon name="restore" />{writing ? 'Restore it instead of this line' : 'Restore it'}</button>
    </div>
  );
}

/** The ruled box for one line. It keeps to a single line of text, and Enter only closes the keyboard. */
function LineBox({ line, onLine, focused = false }: { line: string; onLine: (line: string) => void; focused?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (focused) { ref.current!.focus(); ref.current!.setSelectionRange(LINE_MAX, LINE_MAX); } }, [focused]);
  return (
    <>
      <textarea ref={ref} id="line" dir="auto" className="ruled" maxLength={LINE_MAX} value={line} aria-describedby="count" enterKeyHint="done"
        onChange={(e) => onLine(e.target.value.replace(/\n+/g, ' '))}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur(); } }} />
      <p id="count" className={line.length > LINE_MAX - 50 ? 'small count' : 'visually-hidden'}>{line.length} of {LINE_MAX}</p>
    </>
  );
}

function NotSaved({ line }: { line: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="notice stack" role="alert">
      <p>Your line could not be saved. Copy it before you leave.</p>
      <button className="soft" type="button" onClick={() => void navigator.clipboard.writeText(line).then(() => setCopied(true), () => setCopied(false))}><Icon name={copied ? 'done' : 'copy'} />{copied ? 'Copied' : 'Copy my line'}</button>
    </div>
  );
}

/** Changes the words of a finished page. Its flower, its prayer and its place in the garden stay as they were. */
function EditLine({ entry, onSaved, onClose }: { entry: Entry; onSaved: (e: Entry) => void; onClose: () => void }) {
  const [line, setLine] = useState(entry.line_text);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(false);
  const text = line.trim();
  async function save() {
    setAsked(true);
    if (!text) return;
    if (text === entry.line_text) return onClose();
    try { onSaved(await changeLine(entry, text)); } catch (error) { report(error); setFailed(true); }
  }
  return (
    <form className="edit" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="line">
        <label className="label" htmlFor="line">Change your line</label>
        <LineBox line={line} onLine={setLine} focused />
      </div>
      {failed && <NotSaved line={line} />}
      <p className="rubric" role="status">{asked && !text ? 'Write a line.' : ''}</p>
      <div className="pair">
        <button className="button" type="submit">Save</button>
        <button className="soft" type="button" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}

function Pray({ entry, onBack, onAmen }: { entry: Entry; onBack: () => void; onAmen: (e: Entry) => void }) {
  const [said, setSaid] = useState(0); // How many prayers have been said
  const [turning, setTurning] = useState(false);
  const [failed, setFailed] = useState(false);
  const prayers = useMemo(() => prayersOf(prayerById(entry.prayer_id!)!), [entry.prayer_id]);
  const prayer = prayers[said]!, last = said === prayers.length - 1, done = turning ? prayers.length : said;
  const open = opened(prayers, done);
  const heavy = entry.feeling_id !== null && HEAVY.includes(entry.feeling_id);

  async function amen() {
    setTurning(true);
    try {
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const [saved] = await Promise.all([
        putEntry(entry.entry_date, { feeling_id: entry.feeling_id, line_text: entry.line_text, prayer_id: entry.prayer_id, status: 'saved', prayed: true }),
        new Promise((done) => setTimeout(done, calm ? 0 : 800)),
      ]);
      onAmen(saved);
    } catch (error) { report(error); setTurning(false); setFailed(true); }
  }

  return (
    <main className="sheet praying">
      <header className="hero">
        <Heading>{prayer.title}</Heading>
        <p className="rubric">{prayer.note}</p>
        <Garden seed={entry.entry_date} feeling={entry.feeling_id} grown={1} label={`${done} of ${prayers.length} prayers said`} open={(role) => open.includes(role)} />
      </header>
      <div className="body">
      <div className="prayer" key={said}>{prayer.body.map((p) => <p key={p}>{p}</p>)}</div>
      {prayer.source && <p className="small">{prayer.source}</p>}
      {said === 0 && heavy && <a className="soft" href="/talk/"><Icon name="talk" />Need to talk to someone?</a>}
      <div className="stack actions">
        {failed && <p className="notice" role="alert">Your page could not be saved. Press Amen again.</p>}
        <button className="button" type="button" disabled={turning} onClick={() => (last ? void amen() : setSaid(said + 1))}>
          {last ? 'Amen' : 'Next'}
        </button>
        <button className="soft" type="button" disabled={turning} onClick={() => (said ? setSaid(said - 1) : onBack())}><Icon name="back" />Back</button>
      </div>
      </div>
    </main>
  );
}

function Done({ background, rainbow, visitors, choice, onChoose, drive, entry, past, week, garden, feelings, missedYesterday, onOpen, onPick, onChanged, onEditing, onDelete }: { background: Background; rainbow: boolean; visitors: number; choice: Choice; onChoose: (id: Choice) => void; drive: Drive; entry: Entry; past: { when: string; entry: Entry } | undefined; week: ReactNode; garden: GardenState; feelings: Feelings; missedYesterday: boolean; onOpen: (day: string) => void; onPick: (day: string) => void; onChanged: (e: Entry) => void; onEditing: (on: boolean) => void; onDelete: () => Promise<void> }) {
  const today = toDay(new Date());
  const yesterday = shiftDay(today, -1);
  const weather = useMemo(() => (rainbow ? { bow: true } : undefined), [rainbow]);
  const words = useRef<HTMLDivElement>(null), edit = useRef<HTMLButtonElement>(null);
  const [mode, setMode] = useState<'read' | 'edit' | 'saved'>('read');
  const [failed, setFailed] = useState(false);
  useEffect(() => { onEditing(mode === 'edit'); return () => onEditing(false); }, [mode, onEditing]);
  const close = (next: 'read' | 'saved') => { flushSync(() => setMode(next)); edit.current?.focus(); };
  return (
    <main className="sheet finished" data-old={entry.entry_date <= shiftDay(today, -7)}>
      <header className="hero" data-sky={background}>
        <Heading>{fullDay(entry.entry_date, today)}</Heading>
        <Garden seed={entry.entry_date} feeling={entry.feeling_id} grown={1} open={() => true} words={words} background={background} weather={weather} visitors={visitors} />
        <div ref={words} className="words">
          {mode === 'edit' ? <EditLine entry={entry} onSaved={(e) => { onChanged(e); close('saved'); }} onClose={() => close('read')} /> : (
            <>
              <p dir="auto" className="kept" data-long={entry.line_text.length > 90}>{entry.line_text}</p>
              <p className="after"><button ref={edit} className="soft" type="button" onClick={() => { setFailed(false); setMode('edit'); }}><Icon name="edit" />Edit</button><button className="soft" type="button" onClick={() => { setFailed(false); onDelete().catch(() => setFailed(true)); }}><Icon name="bin" />Delete</button><span role="status">{mode === 'saved' ? 'Saved' : ''}</span></p>
              {failed && <p className="notice" role="alert">This page could not be deleted. Please try again.</p>}
            </>
          )}
        </div>
      </header>
      <div className="body" inert={mode === 'edit'}>
      {week}
      {past && <Past when={past.when} entry={past.entry} onOpen={onOpen} />}
      {entry.entry_date === today && (
        <section className="yours" aria-label="Your garden">
          <figure className="plot" data-sky={background}>
            <div><Meadow days={garden.days} feelings={feelings} top={0.12} glide="card" background={background} weather={weather} onPick={onPick} /></div>
            <figcaption><GardenLine>{gardenLine(garden, today)}</GardenLine></figcaption>
          </figure>
          <BackgroundPicker choice={choice} flower={FLOWER_OF[entry.feeling_id!]} onChoose={onChoose} />
        </section>
      )}
      <Prayed id={entry.prayer_id} />
      <div className="stack push next">
        {entry.entry_date !== today && <button className="button" type="button" onClick={() => onOpen(today)}>Open today's page</button>}
        {entry.entry_date === today && missedYesterday && <button className="soft" type="button" onClick={() => onOpen(yesterday)}><Icon name="edit" />Fill in yesterday</button>}
        {entry.entry_date === today && <Reminder />}
      </div>
      <DriveCard drive={drive} />
      </div>
    </main>
  );
}

/** The prayer of that day. A page without one leaves it out. */
function Prayed({ id }: { id: string | null }) {
  const prayer = usePrayer(id);
  return prayer && (
    <section className="prayed" aria-labelledby="prayed">
      <h2 id="prayed">{prayer.title}</h2>
      <div className="prayer">{prayer.body.map((p) => <p key={p}>{p}</p>)}</div>
      <p className="small">{prayer.source}</p>
    </section>
  );
}

/** One line to look back on, on the page of today. */
function Past({ when, entry, onOpen }: { when: string; entry: Entry; onOpen: (day: string) => void }) {
  return (
    <div className="lines past">
      <button type="button" onClick={() => onOpen(entry.entry_date)}>
        <FlowerIcon kind={FLOWER_OF[entry.feeling_id!]} edged />
        <span className="name">{when}<span className="visually-hidden">, {feelingLabel(entry.feeling_id!)}</span></span>
        <strong dir="auto" data-long={entry.line_text.length > 90}>{entry.line_text}</strong>
      </button>
    </div>
  );
}
