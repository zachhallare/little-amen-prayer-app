/**
 * One or two butterflies that visit a garden, rest on a flower, and fly off when it is touched or the mouse comes near.
 * Each is a small layer of its own, moved only by transforms, so the garden behind it is never redrawn. It sits behind
 * the words, never catches a tap, and picks a way in that does not cross any text. A flower can be landed on when its
 * group has data-perch, which holds the size of the flower.
 */
import { calm, nearness, reachOf, standOf, unitsOf } from './breeze';

export interface Step { x: number; y: number; turn: number }
export interface Area { left: number; top: number; right: number; bottom: number }

const REACH = 64; // How near the mouse or a finger can come, in pixels.
const EDGE = 34; // Far enough past the edge to be out of sight.
const STEPS = 30;
const FIRST = 4500, SECOND = 6000; // The first waits until the opening breeze has settled.
const AWAY = [9000, 15000] as const, AGAIN = 3000;
/** How many come, when, and in which colors. Without `wings`, the first is cream and the second pale blue. */
export interface Visits { most?: number; wings?: string; first?: number; second?: number; away?: readonly [number, number] }
/** For a garden scene that is about butterflies: three of one color, soon, and never gone for long. */
export const flock = (wings: string): Visits => ({ most: 3, wings, first: 700, second: 1500, away: [2500, 6000] });
const between = (a: number, b: number) => a + Math.random() * (b - a);

/** A fluttering line from one point to another. `rest` is how the butterfly is turned when it lands. */
export function flight(from: { x: number; y: number }, to: { x: number; y: number }, wave: number, rest?: number, start?: number): Step[] {
  const points = Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS, along = rest === undefined ? t : 1 - (1 - t) ** 1.8;
    return { x: from.x + (to.x - from.x) * along, y: from.y + (to.y - from.y) * along + Math.sin(t * Math.PI * 5) * wave * Math.sin(Math.PI * t) };
  });
  let last = start ?? NaN;
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)]!, b = points[Math.min(STEPS, i + 1)]!;
    // It leans into the wave without following every dip.
    let turn = (Math.atan2((b.y - a.y) * 0.5, b.x - a.x) * 180) / Math.PI + 90;
    if (rest !== undefined) { const t = Math.max(0, (i / STEPS - 0.7) / 0.3); turn += (rest - turn) * t; }
    if (!Number.isNaN(last)) { turn = last + (((turn - last + 540) % 360) - 180); if (start !== undefined) turn = last + (turn - last) * 0.45; }
    last = turn;
    return { ...p, turn };
  });
}

/** Whether a flight keeps clear of every area, with room for the wings. */
export const clear = (steps: Step[], areas: Area[], room = innerWidth < 960 ? 24 : 30): boolean =>
  steps.every((s) => areas.every((a) => s.x < a.left - room || s.x > a.right + room || s.y < a.top - room || s.y > a.bottom + room));

export const WING = '<path class="wing" d="M0 -2C2 -14 12 -21 18 -17C21 -13 16 -3 0 2Z"/><path class="tip" d="M10.5 -16.5C14 -19 17 -18 18.3 -16.6C19.6 -14.5 18.6 -10.8 16 -7.6C15.4 -11.5 13.6 -14.4 10.5 -16.5Z"/>'
  + '<path class="wing" d="M0 0C8 -1 15 3 14 9C13 15 5 15 0 5Z"/><path class="tip" d="M10 9a2 2 0 1 0 0.1 0Z"/><path class="vein" d="M2 -3Q7 -8 11 -13M2 2Q6 4 8 8"/>';
export const BODY = '<path d="M0 -8C2.4 -6 1.8 6 0 11C-1.8 6 -2.4 -6 0 -8Z"/><path class="feeler" d="M0 -7Q-1 -13 -5 -16M0 -7Q1 -13 5 -16"/>';
const DRAWING = `<svg class="right" viewBox="0 -22 22 40">${WING}</svg><svg class="left" viewBox="0 -22 22 40">${WING}</svg>`
  + `<svg class="torso" viewBox="-8 -22 16 40">${BODY}</svg>`;

const place = (s: Step) => `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) rotate(${s.turn.toFixed(1)}deg)`;

/** Starts the visits for one garden. Returns a function that ends them. */
export function startButterflies(garden: HTMLElement | SVGSVGElement, { most = 2, wings: color, first = FIRST, second = SECOND, away = AWAY }: Visits = {}): () => void {
  const home = garden.parentElement!;
  const taken = new Map<number, SVGGElement>();
  const all = Array.from({ length: most }, (_, i) => visitor(i));
  let mouse: { x: number; y: number } | undefined;

  function visitor(i: number) {
    const el = document.createElement('div');
    el.className = `butterfly ${color ?? `kind-${i}`}`;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = DRAWING;
    el.hidden = true;
    home.append(el);
    const wings = [...el.querySelectorAll<SVGSVGElement>('.right, .left')];
    let state: 'away' | 'in' | 'rest' | 'out' = 'away';
    let steps: Step[] = [], moving: Animation | undefined, timer = 0, last: SVGGElement | undefined, beats: Animation[] = [];
    let side = 1;

    const say = (next: typeof state) => { state = next; el.dataset['state'] = next; el.hidden = next === 'away'; };
    const later = (work: () => void, ms: number) => { clearTimeout(timer); timer = window.setTimeout(work, ms); };
    const beat = (open: number, ms: number, times: number) => {
      beats.forEach((b) => b.cancel());
      beats = wings.map((w) => { const s = w.classList.contains('left') ? -1 : 1; return w.animate([{ transform: `scaleX(${s})` }, { transform: `scaleX(${s * open})` }, { transform: `scaleX(${s})` }], { duration: ms, iterations: times, easing: 'ease-in-out' }); });
    };
    /** Where the butterfly is now, relative to the garden. */
    const now = (): Step => {
      if (!moving || (state !== 'in' && state !== 'out')) return steps[STEPS]!;
      const t = Number(moving.currentTime ?? 0) / Number(moving.effect!.getTiming().duration) * STEPS, k = Math.min(STEPS - 1, Math.floor(t)), a = steps[k]!, b = steps[k + 1]!, f = Math.min(1, t - k);
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, turn: a.turn + (b.turn - a.turn) * f };
    };
    const fly = (path: Step[], ms: number, done: () => void) => {
      moving?.cancel();
      steps = path;
      el.style.transform = place(path[STEPS]!);
      moving = el.animate(path.map((s) => ({ transform: place(s) })), { duration: ms, easing: 'linear' });
      moving.onfinish = done;
    };
    /** The upper side of a flower, relative to the garden. */
    const perch = (flower: SVGGElement): Step => {
      const m = unitsOf(garden)!, box = home.getBoundingClientRect(), [, , hx, hy] = standOf(flower);
      const p = new DOMPoint(hx, hy).matrixTransform(m), r = Number(flower.dataset['perch']) * m.a;
      return { x: p.x - box.left + side * r * 0.35, y: p.y - box.top - r * 0.45, turn: side * 28 };
    };
    const settle = () => {
      const flower = taken.get(i);
      if (!flower?.isConnected) { leave(); return; }
      steps = Array<Step>(STEPS + 1).fill(perch(flower));
      el.style.transform = place(steps[0]!);
      say('rest');
      if (calm()) { moving?.cancel(); beats.forEach((b) => b.cancel()); return; }
      const fold = () => { if (seen()) beat(0.3, 1100, 1); later(fold, between(4000, 8000)); };
      beat(0.45, 700, 1);
      later(fold, between(3000, 6000));
    };
    const visit = () => {
      const flowers = [...garden.querySelectorAll<SVGGElement>('[data-perch]')].filter((f) => ![...taken.values()].includes(f));
      const again = () => later(visit, AGAIN);
      // The second butterfly comes only to a garden with room for both.
      if (!seen() || flowers.length < (i ? 3 : 1)) return again();
      const box = home.getBoundingClientRect(), words = textIn(home, box);
      const choices = flowers.filter((f) => f !== last || flowers.length === 1).sort(() => Math.random() - 0.5);
      for (const flower of choices) {
        for (const from of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
          side = from;
          const to = perch(flower);
          if (to.x < 20 || to.x > box.width - 20 || to.y < 20 || (mouse && Math.hypot(mouse.x - box.left - to.x, mouse.y - box.top - to.y) < REACH * 1.6)) continue;
          for (const rise of [70, 30, 0, -40]) {
            const start = { x: from > 0 ? box.width + EDGE : -EDGE, y: to.y - rise }, path = flight(start, to, 13, to.turn);
            if (!clear(path, words)) continue;
            taken.set(i, flower);
            last = flower;
            if (calm()) return settle();
            say('in');
            beat(0.25, 210, Infinity);
            return fly(path, Math.max(1800, Math.min(4200, Math.abs(start.x - to.x) * 9)), settle);
          }
        }
      }
      again();
    };
    const leave = () => { taken.delete(i); moving?.cancel(); beats.forEach((b) => b.cancel()); say('away'); later(visit, between(...away)); };
    const flee = (x: number) => {
      const from = now(), box = home.getBoundingClientRect(), words = textIn(home, box), off = from.x >= x ? 1 : -1;
      const paths = [off, -off].flatMap((s) => [90, 40, 0, -40].map((rise) => flight(from, { x: s > 0 ? box.width + EDGE : -EDGE, y: from.y - rise }, 9, undefined, from.turn)));
      const path = paths.find((p) => clear(p, words)) ?? paths[0]!;
      say('out');
      beat(0.2, 150, Infinity);
      fly(path, Math.max(700, Math.min(1900, Math.abs(path[STEPS]!.x - from.x) * 4.5)), leave);
    };
    later(visit, calm() ? 400 : first + i * second);

    return {
      /** Something came near, in window coordinates. */
      near(x: number, y: number) {
        const flower = taken.get(i);
        if (calm() || !flower || (state !== 'in' && state !== 'rest')) return;
        const box = home.getBoundingClientRect(), at = now(), px = x - box.left, py = y - box.top;
        // The same reach as the breeze, so it leaves whenever its flower is about to sway.
        const p = new DOMPoint(x, y).matrixTransform(unitsOf(garden)!.inverse()), sways = nearness([p.x, p.y], standOf(flower), reachOf(garden)) > 0;
        if (Math.hypot(px - at.x, py - at.y) < REACH || (state === 'rest' && sways)) flee(px);
      },
      /** The garden itself starts to move, and its flowers with it. */
      stirred() {
        if (state !== 'in' && state !== 'rest') return;
        if (calm()) leave(); else flee(now().x - 1);
      },
      /** The garden changed size, so its flowers have moved. */
      moved() { if (state === 'rest') settle(); },
      end() { clearTimeout(timer); moving?.cancel(); beats.forEach((b) => b.cancel()); el.remove(); },
    };
  }

  function seen() {
    const box = garden.getBoundingClientRect();
    return !document.hidden && garden.dataset['moving'] === undefined && box.bottom > 80 && box.top < innerHeight - 80;
  }
  const watch = new ResizeObserver(() => requestAnimationFrame(() => all.forEach((b) => b.moved())));
  watch.observe(home);
  const move = (e: PointerEvent) => {
    mouse = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : undefined;
    all.forEach((b) => b.near(e.clientX, e.clientY));
  };
  const stirred = () => all.forEach((b) => b.stirred());
  addEventListener('pointermove', move, { passive: true });
  addEventListener('pointerdown', move, { passive: true });
  garden.addEventListener('stir', stirred);
  return () => { watch.disconnect(); garden.removeEventListener('stir', stirred); removeEventListener('pointermove', move); removeEventListener('pointerdown', move); all.forEach((b) => b.end()); };
}

/** Every line of text in the garden's part of the page. */
export function textIn(home: Element, box: DOMRect): Area[] {
  const range = document.createRange();
  return [...home.querySelectorAll('h1, p, label')].flatMap((el) => {
    range.selectNodeContents(el);
    return [...range.getClientRects()].map((r) => ({ left: r.left - box.left, top: r.top - box.top, right: r.right - box.left, bottom: r.bottom - box.top }));
  });
}
