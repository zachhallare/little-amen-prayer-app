import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '../lib/db';
import { SignedOut, deleteCopy, eraseAll, signInReady, signOut, sync } from '../lib/drive';

export type DriveState = 'hidden' | 'off' | 'saving' | 'saved' | 'waiting' | 'again';
export interface Drive { state: DriveState; note: string; signIn: () => void; leave: (erase: boolean) => Promise<void>; save: () => void; erase: (copyToo: boolean, onStillIn: () => void) => Promise<void> }

const NOTES: Record<string, string> = {
  cancelled: 'You did not finish signing in.',
  nodrive: 'Sign in again and tick the box that lets Little Amen save its own data.',
  failed: 'Signing in did not work. Please try again.',
};
const KEY = 'google', LEAVING = 'leaving';

/** Everything was deleted, but signing out needs a connection, so it is tried until it works. */
async function finishLeaving() {
  if (!(await db.settings.get(LEAVING))) return;
  await signOut();
  await db.settings.delete(LEAVING);
}

/** `onBrought` runs when pages arrive from Google Drive. */
export function useDrive(onBrought: () => void): Drive {
  const [state, setState] = useState<DriveState>('hidden');
  const [note, setNote] = useState('');
  const on = useRef(false), last = useRef(0), told = useRef(onBrought);
  useEffect(() => { told.current = onBrought; });

  const save = useCallback(() => {
    if (!on.current) return;
    last.current = Date.now();
    setState('saving');
    setNote('');
    sync().then((brought) => {
      if (!on.current) return;
      setState('saved');
      if (brought) told.current();
    }, (error: unknown) => {
      if (!on.current) return;
      setState(error instanceof SignedOut ? 'again' : 'waiting');
    });
  }, []);

  useEffect(() => {
    const query = new URLSearchParams(location.search), result = query.get('google');
    if (result) history.replaceState(null, '', location.pathname);
    (async () => {
      if (result === 'ok') { await db.settings.put({ key: KEY, value: true }); await db.settings.delete(LEAVING); }
      else if (result) setNote(NOTES[result] ?? NOTES['failed']!);
      on.current = (await db.settings.get(KEY))?.value === true;
      finishLeaving().catch(() => undefined);
      if (on.current) save();
      else if (await signInReady()) setState('off');
    })().catch(() => undefined); // The journal itself reports blocked storage.

    const back = () => { if (document.visibilityState === 'visible' && Date.now() - last.current > 600_000) save(); };
    const online = () => { save(); finishLeaving().catch(() => undefined); };
    window.addEventListener('online', online);
    document.addEventListener('visibilitychange', back);
    return () => { window.removeEventListener('online', online); document.removeEventListener('visibilitychange', back); };
  }, [save]);

  const leave = useCallback(async (erase: boolean) => {
    try {
      if (erase) await deleteCopy();
      on.current = false;
      await signOut();
      await db.settings.delete(KEY);
      setNote(erase ? 'The copy in Google Drive is deleted and you are signed out.' : 'You are signed out.');
      setState('off');
    } catch {
      on.current = true;
      setState('waiting');
      setNote(erase ? 'The copy could not be deleted. Check your connection and try again.' : 'You are still signed in. Check your connection and try again.');
    }
  }, []);

  /** Empties this device, then signs out. `onStillIn` runs when signing out has to wait for a connection. */
  const erase = useCallback(async (copyToo: boolean, onStillIn: () => void) => {
    const was = on.current;
    on.current = false;
    const stillIn = was || Boolean(await db.settings.get(LEAVING).catch(() => undefined));
    try { await eraseAll(copyToo); } catch (error) { on.current = was; save(); throw error; }
    setNote('');
    if (was) setState('off');
    if (!stillIn) return;
    // From here on everything is gone, so nothing below may look like a failure.
    await db.settings.put({ key: LEAVING, value: true }).catch(() => undefined);
    finishLeaving().catch(onStillIn);
  }, [save]);

  return { state, note, save, leave, erase, signIn: () => location.assign('/api/google/start') };
}
