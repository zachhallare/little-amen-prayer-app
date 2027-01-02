/**
 * Moves a garden that is wider than the screen: one glide to the newest flower when it opens, and then only the hand that drags it.
 * Each plant is a layer of its own, so nothing is drawn again while they move.
 */
import { calm, lean, part, shift } from './breeze';
import { seeded, type Bed } from './garden';

/** Seconds: how long the glide takes, and how far a flick carries, as the time it would take at full speed. */
export const GLIDE = 2.8, COAST = 0.42;
/** The most a flower leans, in degrees. */
export const LEAN = 10;

/** How far along the glide is, from 0 to 1. A soft start, and most of the time for slowing down. */
export function progress(t: number): number {
  const at = Math.max(0, Math.min(1, t));
  return 1 - (1 - at) ** 3 * (1 + 3 * at);
}
/** Sliding on after a flick. It works with the time that really passed, so a slow phone slides just as far. */
export function slowed(speed: number, seconds: number): { speed: number; moved: number } {
  const next = speed * Math.exp(-seconds / COAST);
  return { speed: next, moved: (speed - next) * COAST };
}
/** Flowers lean the way the garden goes. `speed` is in pixels a second, to the right. */
export const leanOf = (speed: number) => LEAN * Math.tanh(speed / 700);

/** Where a plant at `x` is on the screen once the garden has moved `offset` along. It crosses from one end to the other out of sight. */
export function placeOf(x: number, offset: number, length: number, w: number): number {
  const spare = (length - w) / 2;
  return ((((x - offset + spare) % length) + length) % length) - spare;
}

/** `give`: how far this plant leans, as a part of the whole. Under 0.87, because it swings a little past that before it settles, and never comes to the limit that all plants share. */
interface Layer { el: SVGSVGElement; x: number; seen: boolean; give: number; rate: number }
interface Hand { id: number; x: number; y: number; now: number; dragging: boolean; /** It stopped a garden that was moving, so it is no tap. */ caught: boolean; gliding: boolean; grab: number; from: number; trail: [at: number, x: number][] }
/** `wait`: the glide is still to come. `rest`: at the newest flower. `free`: wherever a hand left it. */
type State = 'wait' | 'glide' | 'rest' | 'drag' | 'coast' | 'free';
export interface Glide { lay: (bed: Bed, w: number, period: number) => void; end: () => void }

/** A hand has to move this far, in pixels, before it drags. Less than that is a tap. */
const SLOP = 5;
/** The gardens that have had their glide since the app was opened. */
const glided = new Set<string>();

/** Starts moving one garden. In a named `place` it glides, once a day until the app is opened again. Without one it is at rest from the start. */
export function startGlide(garden: HTMLElement, place?: string): Glide {
  const name = place && `${place} ${new Date().toDateString()}`;
  let bed: Bed | undefined, w = 0, period = 1, plants: Layer[] = [], turf: SVGSVGElement | null = null;
  let state: State = name && !glided.has(name) && !calm() ? 'wait' : 'rest';
  /** How far the garden has moved to the left, its speed to the right, and the same speed without the jitter of a hand. */
  let offset = 0, speed = 0, pace = 0;
  let spent = 0, begun = 0, last = 0, frame = 0, timer = 0, inSight = false, hand: Hand | undefined;

  const draw = () => {
    if (!bed) return;
    for (const p of plants) {
      const x = bed.wide ? placeOf(p.x, offset, bed.length, w) : p.x, seen = x > -bed.reach && x < w + bed.reach;
      if (seen !== p.seen) p.el.style.visibility = seen ? '' : 'hidden';
      if (seen) p.el.style.translate = `${x.toFixed(2)}px`;
      p.seen = seen;
      shift.set(p.el, x);
    }
    if (!turf) return;
    const by = bed.wide ? -(((offset % period) + period) % period) : 0;
    turf.style.translate = `${by.toFixed(2)}px`;
    shift.set(turf, by);
  };

  const sway = (by: number) => { if (!calm()) for (const p of plants) lean(p.el, p.seen ? leanOf(by) * p.give : 0, p.rate); };
  const go = (next: State) => {
    state = next;
    garden.dataset['moving'] = '';
    garden.dispatchEvent(new Event('stir')); // A butterfly on a flower leaves.
    last = 0;
    if (!frame) frame = requestAnimationFrame(tick);
  };
  const stop = (next: State) => {
    state = next;
    speed = pace = 0;
    cancelAnimationFrame(frame);
    frame = 0;
    delete garden.dataset['moving'];
    sway(0);
  };

  function tick(now: number) {
    const seconds = last ? Math.min(0.1, (now - last) / 1000) : 0, was = offset;
    last = now;
    frame = requestAnimationFrame(tick);
    if (state === 'glide') offset = begun + (bed!.rest - begun) * progress((spent += seconds) / GLIDE);
    if (state === 'drag') offset = hand!.from - (hand!.now - hand!.grab);
    if (state === 'coast') { const next = slowed(speed, seconds); offset -= next.moved; speed = next.speed; }
    draw();
    if (seconds) pace += ((was - offset) / seconds - pace) * (1 - Math.exp(-seconds / 0.05));
    sway(pace);
    if (state === 'glide' && spent >= GLIDE) stop('rest');
    if (state === 'coast' && Math.abs(speed) < 6) stop('free');
  }

  /** From here to the newest flower. */
  const glide = () => { begun = offset; spent = 0; go('glide'); };
  /** The glide begins once the garden is there to be seen, and no finger is on it. */
  const begin = () => {
    clearTimeout(timer);
    if (state !== 'wait' || !inSight || !bed?.wide) return;
    timer = window.setTimeout(() => { if (state !== 'wait' || hand) return; glided.add(name!); glide(); }, 350);
  };
  const watch = new IntersectionObserver((seen) => {
    const now = seen.at(-1)!;
    inSight = now.intersectionRatio >= 0.4 || now.intersectionRect.height > innerHeight * 0.5;
    begin();
  }, { threshold: [0, 0.2, 0.4, 0.6] });
  watch.observe(garden);

  const press = (e: PointerEvent) => {
    if (!bed?.wide || !e.isPrimary || e.button) return;
    const caught = garden.dataset['moving'] !== undefined;
    const gliding = state === 'glide';
    if (caught) stop('free'); // Held, it stops at once.
    hand = { id: e.pointerId, x: e.clientX, y: e.clientY, now: e.clientX, dragging: false, caught, gliding, grab: 0, from: 0, trail: [] };
  };
  const move = (e: PointerEvent) => {
    if (hand?.id !== e.pointerId) return;
    hand.now = e.clientX;
    if (!hand.dragging) {
      const across = Math.abs(e.clientX - hand.x);
      if (across < SLOP || across < Math.abs(e.clientY - hand.y)) return;
      // A finger has already moved a little by the time the browser is sure it does not scroll, so the garden starts from there.
      Object.assign(hand, { dragging: true, grab: e.pointerType === 'mouse' ? hand.x : e.clientX, from: offset });
      garden.setPointerCapture(e.pointerId);
      go('drag');
    }
    hand.trail = [...hand.trail.filter(([at]) => e.timeStamp - at < 100), [e.timeStamp, e.clientX]];
  };
  const release = (e: PointerEvent) => {
    if (hand?.id !== e.pointerId) return;
    const { dragging, caught, gliding, trail, from, grab } = hand;
    hand = undefined;
    if (!dragging) {
      if (e.type === 'pointerup' && !caught) part({ x: e.clientX, y: e.clientY });
      // The finger only scrolled the page, so the glide goes on.
      if (e.type === 'pointercancel' && gliding) glide(); else begin();
      return;
    }
    if (e.type === 'pointerup') offset = from - (e.clientX - grab);
    draw();
    // A hand that rested before it let go leaves the garden where it is.
    const first = trail[0], rested = e.timeStamp - (trail.at(-1)?.[0] ?? 0) > 100;
    const flick = first && !rested ? ((e.clientX - first[1]) / Math.max(1, e.timeStamp - first[0])) * 1000 : 0;
    if (e.type !== 'pointerup' || calm() || Math.abs(flick) < 60) return stop('free');
    speed = Math.max(-3500, Math.min(3500, flick));
    state = 'coast';
  };
  garden.addEventListener('pointerdown', press);
  for (const [type, work] of [['pointermove', move], ['pointerup', release], ['pointercancel', release]] as const) addEventListener(type, work, { passive: true });

  return {
    /** The flowers stand somewhere new: one more, another size of screen, or larger text. */
    lay(next, width, round) {
      const before = bed;
      [bed, w, period] = [next, width, round];
      turf = garden.querySelector('.turf');
      plants = [...garden.querySelectorAll<SVGSVGElement>('.day')].map((el) => {
        const rand = seeded(el.dataset['day']!);
        return { el, x: Number(el.dataset['x']), seen: el.style.visibility !== 'hidden', give: 0.62 + rand() * 0.24, rate: 6.6 + rand() * 2 };
      });
      if (!bed.wide) { hand = undefined; if (state !== 'wait') stop('rest'); offset = 0; }
      else if (state === 'rest') offset = bed.rest;
      else if (state !== 'wait' && state !== 'glide' && before?.wide && before.length !== bed.length) {
        offset *= bed.length / before.length;
        if (hand) Object.assign(hand, { from: offset, grab: hand.now });
      }
      draw();
      begin();
    },
    end() {
      watch.disconnect();
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      garden.removeEventListener('pointerdown', press);
      for (const [type, work] of [['pointermove', move], ['pointerup', release], ['pointercancel', release]] as const) removeEventListener(type, work);
    },
  };
}
