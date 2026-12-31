/**
 * The reminder's calendar file at a real address, because an iPhone home screen app may not open one made by the page.
 * It gets a time and a first day, answers with the file, and keeps nothing. Every other device makes the file itself.
 */
import { shiftDay } from '../src/lib/dates.ts';
import { calendarFile, isTime } from '../src/lib/reminder.ts';

export function reminder(request: Request): Response {
  const reply = (status: number, body: string | null = null, extra: Record<string, string> = {}) =>
    new Response(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra } });
  if (request.method !== 'GET') return reply(405, null, { Allow: 'GET' });
  const query = new URL(request.url).searchParams, time = query.get('time') ?? '', first = query.get('first') ?? '';
  if (!isTime(time) || shiftDay(first, 0) !== first) return reply(400);
  return reply(200, calendarFile(time, first), { 'Content-Type': 'text/calendar; charset=utf-8' });
}
