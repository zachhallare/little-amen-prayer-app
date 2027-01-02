/** Made-up journals for trying the app at its limits, in development and in tests. Never part of the live app. */
import type { FeelingId } from '../src/lib/content';
import { shiftDay } from '../src/lib/dates';
import type { Entry } from '../src/lib/db';

export const SAMPLES = ['demo', 'full', 'missed-1', 'missed-3', 'missed-7', 'row-2', 'row-4', 'row-7', 'row-14', 'row-21', 'row-30', 'worst', 'empty', 'one', 'ten-years', 'trash'] as const;
export type Sample = (typeof SAMPLES)[number];

// Written out, because the test runner cannot open the prayers file that comes with the real list.
const FEELINGS: FeelingId[] = ['joyful', 'grateful', 'peaceful', 'tired', 'anxious', 'lonely', 'sad', 'angry', 'sorry'];

const page = (day: string, n: number, line: string): Entry => ({
  id: `sample-${day}`, entry_date: day, feeling_id: FEELINGS[n % FEELINGS.length]!, prayer_id: null, line_text: line,
  status: 'saved', prayed: true, created_at: 1, updated_at: 1,
});

const KIND = ['Lunch with Ana, and the rain stopped.', 'I passed the exam.', 'Slept badly. Prayed anyway.', 'Called Mum.', 'Missed the bus and walked home by the river.'];

/** Things people really type, each at the edge of what fits. A line holds 200 characters. */
export const HARD_LINES = [
  `https://example.com/photos/2026/december/${'christmas-novena-with-the-whole-family-'.repeat(5)}`.slice(0, 200),
  'We moved the last boxes into the new room and sat on the floor eating cold noodles, tired and laughing, and I thought that this is what I had been asking for all year, and that I nearly missed seeing it.'.slice(0, 200),
  'Hm.',
  'صليت اليوم من أجل أمي، والحمد لله على كل شيء.',
  '今天很累，但是和朋友一起祷告以后心里平静了很多。感谢天主。',
  'Đặng Thị Ngọc Hân đã gọi điện. Tạ ơn Chúa!',
  '👩🏽‍💻🙏🏽 Aleksandra Wiśniewska-Kowalczyk got the job!!! 🎉🎉🎉',
  '<b>Not bold</b> &amp; <script>alert(1)</script>',
  'Benachrichtigungseinstellungen und Krankenhausseelsorgerinnen, den ganzen Tag.',
  '.',
];

/** With `finished`, today's page is there too. */
export function sample(kind: Sample, today: string, finished = false): Entry[] {
  const pages = made(kind, today);
  return finished && !pages.some((e) => e.entry_date === today) ? [page(today, 1, KIND[1]!), ...pages] : pages;
}
function made(kind: Sample, today: string): Entry[] {
  const back = (n: number) => shiftDay(today, -n);
  switch (kind) {
    case 'empty': return [];
    case 'one': return [page(today, 1, 'I passed the exam.')];
    case 'demo': return Array.from({ length: 75 }, (_, n) => n).filter((n) => n && n % 6 && n % 11 && n !== 3 && n !== 4).map((n) => page(back(n), n * 5, KIND[n % 5]!));
    // Every day for two months, up to yesterday.
    case 'full': return Array.from({ length: 62 }, (_, n) => page(back(n + 1), n * 5, KIND[n % 5]!));
    // This many days in a row, up to yesterday. Each has one butterfly or bee more than the one before it.
    case 'row-2': case 'row-4': case 'row-7': case 'row-14': case 'row-21': case 'row-30': return Array.from({ length: Number(kind.slice(4)) }, (_, n) => page(back(n + 1), n * 5, KIND[n % 5]!));
    // Every day for a month, and then this many days without a page.
    case 'missed-1': case 'missed-3': case 'missed-7': return Array.from({ length: 31 }, (_, n) => page(back(n + 1 + Number(kind.at(-1))), n * 5, KIND[n % 5]!));
    // Every hard line this week, then a long gap with whole months empty, then one page from years ago.
    case 'worst': return [...HARD_LINES.map((line, n) => page(back(n + 1), n, line)), page(back(130), 3, HARD_LINES[1]!), page(back(2400), 6, HARD_LINES[0]!)];
    // Today is finished, last year's line is long, and every hard line is in the trash with fewer and fewer days left.
    case 'trash': return [
      page(today, 1, 'I passed the exam.'), page(`${Number(today.slice(0, 4)) - 1}${today.slice(4)}`, 4, HARD_LINES[1]!),
      ...HARD_LINES.map((line, n) => ({ ...page(back(n + 1), n, line), deleted_at: new Date(`${today}T00:00:00`).getTime() - n * 3 * 86_400_000 })),
    ];
    case 'ten-years': return Array.from({ length: 3650 }, (_, n) => page(back(n + 1), n, HARD_LINES[n % HARD_LINES.length]!));
  }
}
