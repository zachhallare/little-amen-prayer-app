/** In the order of the 3 by 3 grid. Ids are kept in saved pages, so never change one. */
export const FEELINGS = [
  { id: 'joyful', label: 'Joyful' },
  { id: 'grateful', label: 'Grateful' },
  { id: 'peaceful', label: 'Peaceful' },
  { id: 'tired', label: 'Tired' },
  { id: 'anxious', label: 'Anxious' },
  { id: 'lonely', label: 'Lonely' },
  { id: 'sad', label: 'Sad' },
  { id: 'angry', label: 'Angry' },
  { id: 'sorry', label: 'Guilty' },
] as const;

export type FeelingId = (typeof FEELINGS)[number]['id'];
/** On the prayer page of these, a quiet link leads to a person to talk to. Guilty is `sorry`. */
export const HEAVY: readonly FeelingId[] = ['anxious', 'lonely', 'sad', 'angry', 'sorry'];

export interface Prayer {
  id: string;
  feeling_id: FeelingId;
  title: string;
  body: string[];
  source: string;
  rights_basis: string;
  /** Nobody is given a retired prayer any more. It stays here, so old entries can still show it. */
  retired: boolean;
}

let prayers: Prayer[] = [];
/** The prayers are a file of their own, so the journal opens just as fast however many there are. The offline copy includes it. */
export async function loadPrayers(): Promise<Prayer[]> {
  if (!prayers.length) prayers = (await import('../content/prayers.json')).default as Prayer[];
  return prayers;
}
/** Only finds a prayer after `loadPrayers`. */
export const prayerById = (id: string) => prayers.find((p) => p.id === id);
export const feelingLabel = (id: FeelingId) => FEELINGS.find((f) => f.id === id)!.label;

/** Prayed every day since January 2027. Before that it was one of the prayers for Angry, so it is retired there, and its words stay in the list. */
export const OUR_FATHER = 'our-father';
export const HAIL_MARY = [
  'Hail Mary, full of grace, the Lord is with thee.',
  'Blessed art thou among women, and blessed is the fruit of thy womb, Jesus.',
  'Holy Mary, Mother of God, pray for us sinners, now and at the hour of our death.',
];
export const GLORY_BE = [
  'Glory be to the Father, and to the Son, and to the Holy Spirit.',
  'As it was in the beginning, is now, and ever shall be, world without end.',
];
