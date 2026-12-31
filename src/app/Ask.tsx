import { useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Icon } from './Icon';

interface Props { label: string; question: string; children: ReactNode; yes: string; no: string; onYes: () => Promise<void> }

/** Asks before something that cannot be undone. Focus moves to the question, and back to the button when the answer is no. */
export function Ask({ label, question, children, yes, no, onYes }: Props) {
  const [asking, setAsking] = useState(false), [busy, setBusy] = useState(false);
  const title = useRef<HTMLHeadingElement>(null), button = useRef<HTMLButtonElement>(null);
  const turn = (on: boolean) => { flushSync(() => setAsking(on)); (on ? title : button).current?.focus(); };
  if (!asking) return <button ref={button} className="soft lasting" type="button" onClick={() => turn(true)}><Icon name="bin" />{label}</button>;
  return (
    <div className="notice stack ask">
      <h2 ref={title} tabIndex={-1}>{question}</h2>
      {children}
      <button className="button danger" type="button" aria-disabled={busy} onClick={() => { if (!busy) { setBusy(true); void onYes().finally(() => setBusy(false)); } }}>{busy ? 'Deleting' : yes}</button>
      <button className="soft" type="button" aria-disabled={busy} onClick={() => { if (!busy) turn(false); }}>{no}</button>
    </div>
  );
}
