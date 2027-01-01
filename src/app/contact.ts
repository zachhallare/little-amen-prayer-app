/**
 * The feedback form. The bot check comes from Cloudflare, so it is only fetched once someone starts writing.
 * Whatever goes wrong, the message stays in the form.
 */
import { LIMITS, isEmail, type Problem } from '../lib/feedback';
import { TURNSTILE_SITE_KEY } from '../lib/site';
import { report } from './errors';

interface Turnstile {
  render(place: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
}
const CHECK = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const PROBLEMS: Record<Problem | 'blocked' | 'offline', string> = {
  limit: `That is ${LIMITS.attempts} tries in a short time. Wait ${LIMITS.minutes} minutes and press Send again.`,
  check: 'The check that you are a person did not pass. Press Send to try once more.',
  blocked: 'The check that you are a person did not finish. An ad blocker or a weak connection can stop it. Turn the blocker off for this page, or try another browser.',
  fields: 'Something in the form could not be read. Check your message and your email address.',
  send: 'Something went wrong on my side and your message was not sent. Try again in an hour, or tomorrow.',
  offline: 'You seem to be offline, so your message was not sent. Try again when you are connected.',
};

const form = document.querySelector<HTMLFormElement>('.write');
if (form) {
  const find = <T extends HTMLElement>(what: string) => form.querySelector<T>(what)!;
  const message = find<HTMLTextAreaElement>('[name=message]'), email = find<HTMLInputElement>('[name=email]'), trap = find<HTMLInputElement>('[name=website]');
  const button = find<HTMLButtonElement>('button'), place = find('.person'), status = find('[role=status]'), failed = find('.failed'), room = find('#room');
  const label = button.textContent!;

  let loading: Promise<Turnstile> | undefined, widget = '', token = '', needsTap = false;
  let give: ((token: string) => void) | undefined;

  /** Fetches the bot check and shows it if it needs a tap. Most people never see it. */
  function start() {
    loading ??= new Promise<Turnstile>((done, fail) => {
      const script = Object.assign(document.createElement('script'), { src: CHECK, async: true });
      script.onload = () => done((window as unknown as { turnstile: Turnstile }).turnstile);
      script.onerror = () => { script.remove(); fail(new Error('blocked')); };
      document.head.append(script);
    }).then((turnstile) => {
      const theme = document.documentElement.dataset['theme'] ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      widget = turnstile.render(place, {
        sitekey: TURNSTILE_SITE_KEY, action: 'feedback', appearance: 'interaction-only', theme, language: 'en',
        size: form!.clientWidth < 300 ? 'compact' : 'flexible',
        callback: (t: string) => { token = t; needsTap = false; give?.(t); },
        'expired-callback': () => { token = ''; },
        'error-callback': () => { token = ''; }, // It tries again by itself.
        'before-interactive-callback': () => { needsTap = true; if (give) status.textContent = 'Tick the box to send your message.'; },
      });
      return turnstile;
    });
    loading.catch(() => { loading = undefined; }); // The next try fetches it again.
    return loading;
  }

  /** The proof that a person is writing. Waits for it, without a limit once there is a box to tick. */
  async function proof() {
    await start();
    if (token) return token;
    status.textContent = needsTap ? 'Tick the box to send your message.' : 'Checking that you are a person.';
    return new Promise<string>((done, fail) => {
      give = done;
      setTimeout(() => { if (!needsTap) fail(new Error('blocked')); }, 15_000);
    }).finally(() => { give = undefined; });
  }

  /** Says what is wrong next to a field, or clears it. */
  function mark(field: HTMLInputElement | HTMLTextAreaElement, wrong: string) {
    form!.querySelector(`#${field.name}-wrong`)!.textContent = wrong;
    if (wrong) field.setAttribute('aria-invalid', 'true'); else field.removeAttribute('aria-invalid');
    return !wrong;
  }
  const left = () => LIMITS.message - message.value.trim().length;
  const checkMessage = () => mark(message, !message.value.trim() ? 'Write your message first.' : left() < 0 ? 'Your message is too long. Shorten it a little.' : '');
  const checkEmail = () => mark(email, email.value.trim() && !isEmail(email.value.trim()) ? 'This address looks incomplete. Check it, or leave it empty.' : '');

  function busy(yes: boolean) {
    message.readOnly = email.readOnly = yes;
    button.setAttribute('aria-disabled', String(yes));
    button.textContent = yes ? 'Sending' : label;
    if (!yes) status.textContent = '';
  }
  function fail(why: keyof typeof PROBLEMS) {
    failed.hidden = false;
    find('.failed [role=alert]').textContent = PROBLEMS[why];
  }

  form.addEventListener('focusin', () => { start().catch(() => undefined); });
  message.addEventListener('input', () => {
    const n = left(), many = Math.abs(n), letters = many === 1 ? 'character' : 'characters';
    room.textContent = n > 200 ? '' : n < 0 ? `${many} ${letters} too many` : `${many} ${letters} left`;
    if (message.hasAttribute('aria-invalid')) checkMessage();
  });
  email.addEventListener('input', () => { if (email.hasAttribute('aria-invalid')) checkEmail(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (button.getAttribute('aria-disabled') === 'true') return;
    const fine = [checkMessage(), checkEmail()];
    if (fine.includes(false)) return (fine[0] ? email : message).focus();
    failed.hidden = true;
    busy(true);
    let sent = false;
    try {
      const proven = await proof();
      status.textContent = '';
      token = ''; // Each proof works once.
      const res = await fetch('/api/feedback', {
        method: 'POST', signal: AbortSignal.timeout(20_000),
        headers: { 'Content-Type': 'application/json', 'X-Little-Amen': '1' },
        body: JSON.stringify({ message: message.value.trim(), email: email.value.trim(), token: proven, trap: trap.value }),
      }).catch(() => undefined);
      sent = res?.ok ?? false;
      if (!sent) {
        const why = ((await res?.json().catch(() => undefined)) as { error?: string } | undefined)?.error ?? '';
        if (why === 'send') report(new Error()); // The only way to write to us is broken.
        fail(!navigator.onLine ? 'offline' : why === 'limit' || why === 'check' || why === 'fields' ? why : 'send');
        (await start()).reset(widget);
      }
    } catch { fail(navigator.onLine ? 'blocked' : 'offline'); }
    if (!sent) return busy(false);
    form.reset();
    location.assign('/thank-you/');
  });
  // Back from the thank you page, to a form that was kept as it was.
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
}
