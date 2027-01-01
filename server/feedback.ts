/**
 * The feedback form. It checks a message and emails it to the fixed contact address. Nothing is stored except a
 * short-lived count of attempts, and nothing about the message or its writer is logged.
 */
import { LIMITS, isEmail, type Problem } from '../src/lib/feedback.ts';

/** Where messages go. No page shows it: the form is how people write. Resend only delivers to the owner of its account. */
export const CONTACT = 'zachhallare@gmail.com';

/** The two parts of Cloudflare KV that are used. */
export interface Counter {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options: { expiration: number }): Promise<void>;
}
export interface Env {
  TURNSTILE_SECRET_KEY?: string;
  RESEND_API_KEY?: string;
  FEEDBACK_ATTEMPTS?: Counter;
}
export const SERVICES = {
  verify: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
  send: 'https://api.resend.com/emails',
};
/** All the browser gets is one of these, or that it went well. */
const STATUS: Record<Problem, number> = { limit: 429, check: 403, fields: 400, send: 503 };
/** Room for the longest message in any script, with its token and address. */
const MOST_BYTES = 16_384;

const text = new TextEncoder();
async function code(value: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, text.encode(value))), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A code for the visitor that cannot be turned back into an address. One home often has a whole range of IPv6 addresses, so only its first half counts. */
export function visitorOf(ip: string, secret: string) {
  let who = ip;
  if (ip.includes(':')) {
    const [start, end] = ip.toLowerCase().split('::').map((half) => (half ? half.split(':') : []));
    const all = end ? [...start!, ...Array<string>(Math.max(0, 8 - start!.length - end.length)).fill('0'), ...end] : start!;
    who = all.slice(0, 4).map((part) => parseInt(part, 16).toString(16)).join(':');
  }
  return code(`visitor ${who}`, secret);
}

/** False once the visitor has used every attempt. The count ends 15 minutes after the first one. */
async function mayTry(counter: Counter, visitor: string) {
  const now = Math.floor(Date.now() / 1000);
  let { count, until } = JSON.parse((await counter.get(visitor)) ?? '{"count":0,"until":0}') as { count: number; until: number };
  if (until <= now) { count = 0; until = now + LIMITS.minutes * 60; }
  if (count >= LIMITS.attempts) return false;
  // The store cannot forget anything in less than a minute.
  await counter.put(visitor, JSON.stringify({ count: count + 1, until }), { expiration: Math.max(until, now + 60) });
  return true;
}

/** The fields as they came, or undefined if they are too big or not a set of fields. It stops reading as soon as it is too much. */
async function read(request: Request): Promise<Record<string, unknown> | undefined> {
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
    size += part.value.length;
    if (size > MOST_BYTES) { await reader?.cancel(); return undefined; }
    parts.push(part.value);
  }
  try {
    const fields: unknown = JSON.parse(await new Blob(parts as BlobPart[]).text());
    return fields && typeof fields === 'object' && !Array.isArray(fields) ? (fields as Record<string, unknown>) : undefined;
  } catch { return undefined; }
}

/** Reads the message and address, or returns undefined if anything is missing, extra or wrong. */
function check({ message, email, token: _, trap, ...extra }: Record<string, unknown>) {
  if (Object.keys(extra).length || trap !== '' || typeof message !== 'string' || typeof email !== 'string') return undefined;
  const said = message.trim(), from = email.trim();
  if (!said || said.length > LIMITS.message || (from && !isEmail(from))) return undefined;
  return { said, from };
}

export async function feedback(request: Request, env: Env, to = SERVICES): Promise<Response> {
  const reply = (status: number, body: object) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  if (request.method !== 'POST') return reply(405, { error: 'method' });
  // Another site cannot add this header without permission, and none is ever given.
  if (request.headers.get('X-Little-Amen') !== '1') return reply(403, { error: 'origin' });

  const problem = await handle(request, env, to).catch((): Problem => 'send');
  console.log('feedback', problem ?? 'ok', new Date().toISOString());
  return problem ? reply(STATUS[problem], { error: problem }) : reply(200, { ok: true });
}

/** Attempts, then the bot check, then the fields. It stops at the first problem. */
async function handle(request: Request, env: Env, to: typeof SERVICES): Promise<Problem | undefined> {
  const { TURNSTILE_SECRET_KEY: secret, RESEND_API_KEY: key, FEEDBACK_ATTEMPTS: counter } = env;
  if (!secret || !key || !counter) return 'send';
  const ip = request.headers.get('CF-Connecting-IP') ?? '';
  const visitor = await visitorOf(ip, secret);
  if (!(await mayTry(counter, visitor))) return 'limit';

  const fields = await read(request);
  if (!fields) return 'fields';
  const { token } = fields;
  if (typeof token !== 'string' || !token || token.length > 2048) return 'check';
  const post = (where: string, body: object, headers: Record<string, string> = {}) =>
    fetch(where, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  const person = await (await post(to.verify, { secret, response: token, ...(ip && { remoteip: ip }) })).json() as { success?: boolean; hostname?: string; action?: string };
  if (person.success !== true || person.hostname !== new URL(request.url).hostname || person.action !== 'feedback') return 'check';

  const good = check(fields);
  if (!good) return 'fields';
  const { said, from } = good;
  // The same message from the same visitor gets the same key, so a retry after a lost answer is not emailed twice.
  const once = await code(`message ${visitor} ${from} ${said}`, secret);
  const sent = await post(to.send, {
    from: 'Little Amen <onboarding@resend.dev>',
    to: [CONTACT],
    // A few letters of the key keep mail apps from joining different people's messages into one conversation.
    subject: `Little Amen feedback ${once.slice(0, 6)}`,
    text: `${said}\n\n--\n${from ? `Reply to: ${from}` : 'No email address was left, so there is no one to reply to.'}`,
    ...(from && { reply_to: from }),
  }, { Authorization: `Bearer ${key}`, 'Idempotency-Key': once });
  return sent.ok ? undefined : 'send';
}
