/** Garden scenes: what the finished garden can look like, when each one opens, and how it is drawn. Their colours are in global.css. */
import { db, type JournalDB } from './db';
import { seeded } from './garden';

/** `painted` scenes have a sky of their own. The others keep the green garden and bring their own butterflies. */
export const SCENES = [
  { id: 'green', name: 'Green garden', days: 0, painted: false, next: '' },
  { id: 'dawn', name: 'Dawn', days: 3, painted: true, next: 'Dawn comes' },
  { id: 'blue', name: 'Blue butterflies', days: 7, painted: false, next: 'Blue butterflies come' },
  { id: 'dusk', name: 'Dusk', days: 14, painted: true, next: 'Dusk comes' },
  { id: 'rain', name: 'Rain', days: 21, painted: true, next: 'Rain comes' },
  { id: 'white', name: 'White butterflies', days: 30, painted: false, next: 'White butterflies come' },
  { id: 'night', name: 'Starry night', days: 40, painted: true, next: 'A starry night comes' },
] as const;
export type Scene = (typeof SCENES)[number];
export type SceneId = Scene['id'];
export const sceneOf = (id: SceneId): Scene => SCENES.find((s) => s.id === id)!;
/** The next one to open, or nothing once all are open. */
export const nextScene = (open: readonly SceneId[]): Scene | undefined => SCENES.find((s) => !open.includes(s.id));

const OPEN = 'scenes', CHOSEN = 'scene';
export interface Scenes { open: SceneId[]; chosen: SceneId }

/**
 * The scenes that `days` of prayer have opened, together with every one that was open before. They are remembered here and
 * never taken away. They stay out of the pages and of the copy in Google Drive: another device works out its own.
 */
export function keepScenes(days: number, d: JournalDB = db): Promise<Scenes> {
  return d.transaction('rw', d.settings, async () => {
    const [kept, chosen] = await d.settings.bulkGet([OPEN, CHOSEN]);
    const before: unknown[] = Array.isArray(kept?.value) ? kept.value : [];
    const open = SCENES.filter((s) => s.days <= days || before.includes(s.id)).map((s) => s.id);
    if (open.some((id) => id !== 'green' && !before.includes(id))) await d.settings.put({ key: OPEN, value: open });
    return { open, chosen: open.find((id) => id === chosen?.value) ?? 'green' };
  });
}
export const chooseScene = async (id: SceneId, d: JournalDB = db): Promise<void> => { await d.settings.put({ key: CHOSEN, value: id }); };

const n = (v: number) => Math.round(v * 10) / 10;

/** Where each colour of the sky starts, from the top (0) to the ground (1). The first one fills everything behind them. */
const BANDS = [0.26, 0.5, 0.7, 0.865, 0.915];
/** A sky in flat, painted colours with a slow wave between them, and two rows of hills in front. */
export function paintSky(w: number, ground: number): { bands: string[]; hills: string[] } {
  const wave = (y: number, tall: number, turn: number) =>
    `M0 ${n(y + tall * turn)}C${n(w * 0.28)} ${n(y - tall)} ${n(w * 0.62)} ${n(y + tall * 1.1)} ${n(w)} ${n(y - tall * turn)}V${n(ground + 6)}H0Z`;
  return {
    bands: BANDS.map((at, i) => wave(ground * at, ground * (i < 3 ? 0.035 : 0.012), i % 2 ? -0.7 : 0.7)),
    hills: [wave(ground * 0.945, ground * 0.03, -0.8), wave(ground * 0.975, ground * 0.018, 0.9)],
  };
}

/** `group` is which of the three sets it glimmers with. */
export interface Star { x: number; y: number; r: number; group: 0 | 1 | 2 }
/** Stars, closer together along one slanting path across the sky. None stand behind the words in the top left corner, `words` high. */
export function starsOf(w: number, ground: number, words = 0): Star[] {
  const rand = seeded('stars'), size = Math.min(1, Math.max(0.45, ground / 320)), stars: Star[] = [];
  const count = Math.max(14, Math.min(150, Math.round((w * ground) / 2300)));
  for (let i = 0; i < count; i++) {
    const x = rand() * w, loose = rand() < 0.55, path = 0.62 - (x / w) * 0.5;
    const y = ground * (loose ? 0.03 + rand() * 0.82 : Math.min(0.85, Math.max(0.03, path + (rand() + rand() - 1) * 0.17)));
    const r = (i % 11 === 0 ? 1.9 : 0.6 + rand() * 0.8) * size;
    if (y > words || x > w * 0.85) stars.push({ x: n(x), y: n(y), r: n(r), group: (i % 3) as 0 | 1 | 2 });
  }
  return stars;
}

/** The rain repeats after this many pixels, so it can fall forever by moving one drawing. */
export const RAIN_STEP = 320;
/** Falling lines for two layers, each `h` high and one step more. */
export function rainOf(w: number, h: number): { far: string; near: string } {
  const layer = (name: string, gap: number, long: number) => {
    const rand = seeded(name), drops = Math.max(3, Math.round((w * RAIN_STEP) / gap));
    const places = Array.from({ length: drops }, (_, i) => ({ x: n(((i + rand()) / drops) * w), y: rand() * RAIN_STEP, l: long * (0.7 + rand() * 0.6) }));
    const rows = Math.ceil(h / RAIN_STEP) + 1;
    return Array.from({ length: rows }, (_, row) => places.map((p) => `M${p.x} ${n(p.y + row * RAIN_STEP)}v${n(p.l)}`).join('')).join('');
  };
  return { far: layer('far rain', 3800, 13), near: layer('near rain', 7000, 22) };
}
