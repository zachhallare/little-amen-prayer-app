import { Ask } from './Ask';
import { Icon } from './Icon';
import type { Drive } from './useDrive';

function SignIn({ onClick }: { onClick: () => void }) {
  return (
    <button className="google" type="button" onClick={onClick}>
      <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
      Sign in with Google
    </button>
  );
}

const signedIn = (state: Drive['state']) => state === 'saving' || state === 'saved' || state === 'waiting';

/** Where the copy stands, and what can be done about it now. */
function Copy({ drive }: { drive: Drive }) {
  const { state, note } = drive;
  return (
    <>
      <p role="status" className="small">
        {note || (state === 'saving' ? 'Saving to your Google Drive' : state === 'saved' ? 'Saved to your Google Drive.' : state === 'waiting' ? 'Not in your Google Drive yet. It will try again.' : state === 'again' ? 'Google signed you out.' : '')}
      </p>
      {(state === 'off' || state === 'again') && <SignIn onClick={drive.signIn} />}
      {state === 'waiting' && <button className="soft" type="button" onClick={drive.save}><Icon name="again" />Try now</button>}
    </>
  );
}

/** On a finished page: whether this journal is also in Google Drive. */
export function DriveCard({ drive }: { drive: Drive }) {
  if (drive.state === 'hidden') return null;
  return (
    <section className="keep stack" aria-label="Google Drive">
      {drive.state === 'off' && (
        <>
          <h2>Keep your garden safe</h2>
          <p>Save a copy to your own Google Drive.</p>
        </>
      )}
      <Copy drive={drive} />
      {drive.state === 'off' && <a className="soft" href="/privacy/"><Icon name="lock" />Privacy</a>}
    </section>
  );
}

/** In settings: the same, with the ways out. */
export function DriveControls({ drive }: { drive: Drive }) {
  if (drive.state === 'hidden') return null;
  return (
    <section className="keep stack" aria-label="Google Drive">
      <h2>Google Drive</h2>
      {drive.state === 'off' && !drive.note && <p>Save a copy to your own Google Drive.</p>}
      <Copy drive={drive} />
      {signedIn(drive.state) && (
        <>
          <button className="soft" type="button" onClick={() => void drive.leave(false)}><Icon name="leave" />Sign out of Google</button>
          <Ask label="Delete the Google Drive copy" question="Delete the copy in Google Drive?" yes="Yes, delete the copy" no="Keep it" onYes={() => drive.leave(true)}>
            <p>You will be signed out, and your pages stay on this device. This cannot be undone.</p>
          </Ask>
        </>
      )}
    </section>
  );
}

/** On an empty journal: the way back in on a new phone. */
export function DriveReturn({ drive }: { drive: Drive }) {
  const { state, note } = drive;
  if (state === 'hidden') return null;
  return (
    <section className="keep stack" aria-label="Google Drive">
      {signedIn(state) ? (
        <p role="status">{state === 'saving' ? 'Looking for your garden' : state === 'saved' ? 'You are signed in. No saved garden here yet.' : 'Google Drive could not be reached. You can still write.'}</p>
      ) : (
        <>
          <p>Been here before? Bring your garden back.</p>
          {note && <p role="status" className="small">{note}</p>}
          <SignIn onClick={drive.signIn} />
        </>
      )}
    </section>
  );
}
