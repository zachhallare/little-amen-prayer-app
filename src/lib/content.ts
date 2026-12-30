import raw from '../content/prayers.json';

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

export interface Prayer {
  id: string;
  feeling_id: FeelingId;
  title: string;
  body: string[];
  source: string;
  rights_basis: string;
  reviewed_by: string | null;
  reviewed_on: string | null;
  /** Retired prayers stay here so old entries can still show them. */
  retired: boolean;
}

export const PRAYERS = raw as Prayer[];
export const prayerById = (id: string) => PRAYERS.find((p) => p.id === id);
export const feelingLabel = (id: FeelingId) => FEELINGS.find((f) => f.id === id)!.label;

export const HAIL_MARY = [
  'Hail Mary, full of grace, the Lord is with thee.',
  'Blessed art thou among women, and blessed is the fruit of thy womb, Jesus.',
  'Holy Mary, Mother of God, pray for us sinners, now and at the hour of our death.',
];
export const GLORY_BE = [
  'Glory be to the Father, and to the Son, and to the Holy Spirit.',
  'As it was in the beginning, is now, and ever shall be, world without end.',
];
