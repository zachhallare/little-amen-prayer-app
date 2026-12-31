import { describe, expect, it } from 'vitest';
import { calendarFile, googleLink, isTime } from '../../src/lib/reminder';
import { reminder } from '../../server/reminder';

/** Reads the event the way a calendar does: long lines are joined again. The alarm inside it has its own test. */
const read = (file: string) => Object.fromEntries(file.replace(/\r\n /g, '').split('BEGIN:VALARM')[0]!.split('\r\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1)]));
const LINK = 'https://little-amen.pages.dev/app/';

describe('a time of day', () => {
  it('is hours and minutes on a 24-hour clock', () => {
    for (const good of ['00:00', '09:05', '21:00', '23:59']) expect(isTime(good), good).toBe(true);
    for (const bad of ['', '24:00', '9:00', '21:60', '21:00:00', ' 21:00', '21:00\r\nATTENDEE:x']) expect(isTime(bad), JSON.stringify(bad)).toBe(false);
  });
});

describe('the calendar file', () => {
  it('repeats every day from the first day, at the chosen time wherever the person is', () => {
    const file = read(calendarFile('21:00', '2027-01-01'));
    expect(file).toMatchObject({ DTSTART: '20270101T210000', DTEND: '20270101T210500', RRULE: 'FREQ=DAILY' });
  });
  it('rings at that time, not before', () => {
    const file = calendarFile('21:00', '2027-01-01');
    expect(file).toMatch(/BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Little Amen\r\nTRIGGER:PT0M\r\nEND:VALARM/);
  });
  it('ends on the next day when it begins just before midnight, even at new year', () => {
    expect(read(calendarFile('23:58', '2026-12-31'))).toMatchObject({ DTSTART: '20261231T235800', DTEND: '20270101T000300' });
  });
  it('stays private and never marks the person as busy', () => {
    expect(read(calendarFile('06:30', '2027-01-01'))).toMatchObject({ CLASS: 'PRIVATE', TRANSP: 'TRANSPARENT' });
  });
  it('is new each time, because some calendars refuse a reminder that was deleted before', () => {
    expect(read(calendarFile('21:00', '2027-01-01')).UID).not.toBe(read(calendarFile('21:00', '2027-01-01')).UID);
  });
  it('carries the link when there is one', () => {
    expect(read(calendarFile('21:00', '2027-01-01', LINK)).DESCRIPTION).toBe(`Write one line about your day. Then pray.\\n${LINK}`);
    expect(calendarFile('21:00', '2027-01-01')).not.toContain('http');
  });
  it('keeps to the format: every line ends the same way and holds at most 75 characters', () => {
    const file = calendarFile('21:00', '2027-01-01', LINK);
    expect(file.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:')).toBe(true);
    expect(file.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n')).toBe(true);
    expect(file.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    for (const line of file.split('\r\n')) expect(line.length, line).toBeLessThanOrEqual(75);
  });
});

describe('the Google Calendar link', () => {
  const asked = (time: string, first: string, link?: string) => { const url = new URL(googleLink(time, first, link)); return { at: url.origin + url.pathname, ...Object.fromEntries(url.searchParams) }; };
  it('opens a filled-in event that repeats every day', () => {
    expect(asked('21:00', '2027-01-01', LINK)).toEqual({
      at: 'https://calendar.google.com/calendar/render', action: 'TEMPLATE', text: 'Little Amen', dates: '20270101T210000/20270101T210500',
      recur: 'RRULE:FREQ=DAILY', details: `Write one line about your day. Then pray.\n${LINK}`, crm: 'AVAILABLE',
    });
  });
});

describe('the calendar file for iPhones', () => {
  const ask = (query: string, method = 'GET') => reminder(new Request(`https://little-amen.pages.dev/api/reminder/little-amen.ics${query}`, { method }));
  it('comes from a real address, as a calendar and never kept', async () => {
    const answer = ask('?time=21:00&first=2027-01-01');
    expect(answer.status).toBe(200);
    expect(answer.headers.get('Content-Type')).toBe('text/calendar; charset=utf-8');
    expect(answer.headers.get('Cache-Control')).toBe('no-store');
    expect(answer.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(read(await answer.text())).toMatchObject({ DTSTART: '20270101T210000', RRULE: 'FREQ=DAILY', SUMMARY: 'Little Amen', DESCRIPTION: 'Write one line about your day. Then pray.' });
  });
  it('refuses anything that is not a time and a day', async () => {
    for (const bad of ['', '?time=21:00', '?first=2027-01-01', '?time=25:00&first=2027-01-01', '?time=21:00&first=2027-02-30', '?time=21:00&first=tomorrow', '?time=21:00%0D%0AATTENDEE:x&first=2027-01-01', '?time=21:00&first=2027-01-01%0D%0AX:1']) {
      const answer = ask(bad);
      expect(answer.status, bad).toBe(400);
      expect(await answer.text(), bad).toBe('');
    }
  });
  it('only answers GET', () => expect(ask('?time=21:00&first=2027-01-01', 'POST').status).toBe(405));
});
