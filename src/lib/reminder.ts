/** The daily reminder. It lives in the person's own calendar, so Little Amen never has to send one. */
import { shiftDay } from './dates.ts';

const NAME = 'Little Amen', WORDS = 'Write one line about your day. Then pray.';
const MINUTES = 5;

/** 21:00, as a time box gives it. */
export const isTime = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

/** Start and end without a time zone, so nine in the evening stays nine in the evening on a trip. */
function span(time: string, first: string): [string, string] {
  const from = Number(time.slice(0, 2)) * 60 + Number(time.slice(3)), p = (n: number) => String(n).padStart(2, '0');
  const at = (m: number) => `${(m < 1440 ? first : shiftDay(first, 1)).replace(/-/g, '')}T${p(Math.floor(m / 60) % 24)}${p(m % 60)}00`;
  return [at(from), at(from + MINUTES)];
}

/** A calendar file for Apple Calendar and Outlook. */
export function calendarFile(time: string, first: string, link?: string): string {
  const [start, end] = span(time, first);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Little Amen//Daily reminder//EN',
    'BEGIN:VEVENT',
    // New every time, because some calendars refuse one that was deleted before.
    `UID:${crypto.randomUUID()}@little-amen`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART:${start}`, `DTEND:${end}`, 'RRULE:FREQ=DAILY',
    `SUMMARY:${NAME}`, `DESCRIPTION:${WORDS}${link ? `\\n${link}` : ''}`,
    'CLASS:PRIVATE', 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${NAME}`, 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  // The format allows 75 characters in a line. A longer one goes on after a space.
  ].map((l) => l.replace(/.{74}(?=.)/g, '$&\r\n ')).join('\r\n');
}

/** Opens a new event in Google Calendar, filled in. Google's link cannot set the alert, so the person checks that. */
export function googleLink(time: string, first: string, link?: string): string {
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: 'TEMPLATE', text: NAME, dates: span(time, first).join('/'), recur: 'RRULE:FREQ=DAILY', details: link ? `${WORDS}\n${link}` : WORDS, crm: 'AVAILABLE',
  })}`;
}
