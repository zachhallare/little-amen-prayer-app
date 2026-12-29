import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '../lib/db';
import { SignedOut, deleteCopy, signInReady, signOut, sync } from '../lib/drive';

export type DriveState = 'hidden' | 'off' | 'saving' | 'saved' | 'waiting' | 'again';
export interface Drive { state: DriveState; note: string; signIn: () => void; leave: (erase: boolean) => Promise<void>; save: () => void }

const NOTES: Record<string, string> = {
  cancelled: 'You did not finish signing in. Your pages are still on this phone.',
  nodrive: 'Google did not get your OK to save here. Sign in again and allow Little Amen to save its own data.',
  failed: 'Signing in did not work. Please try again.',
};
const KEY = 'google';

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
      if (result === 'ok') await db.settings.put({ key: KEY, value: true });
      else if (result) setNote(NOTES[result] ?? NOTES['failed']!);
      on.current = (await db.settings.get(KEY))?.value === true;
      if (on.current) save();
      else if (await signInReady()) setState('off');
    })().catch(() => undefined); // The journal itself reports blocked storage.

    const back = () => { if (document.visibilityState === 'visible' && Date.now() - last.current > 600_000) save(); };
    window.addEventListener('online', save);
    document.addEventListener('visibilitychange', back);
    return () => { window.removeEventListener('online', save); document.removeEventListener('visibilitychange', back); };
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
      setNote(erase ? 'The copy could not be deleted. Check your connection and try again.' : 'You are still signed in. Check your connection and try again.');
    }
  }, []);

  return { state, note, save, leave, signIn: () => location.assign('/api/google/start') };
}
