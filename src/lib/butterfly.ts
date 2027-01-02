/**
 * The butterflies and bees that visit a garden, rest on a flower, and fly off when it is touched or the mouse comes near.
 * A butterfly stays on its flower, and a bee goes on to another one after a while. Each is a small layer of its own, moved only by transforms, so the garden behind it is never redrawn. It sits behind
 * the words, never catches a tap, and picks a way in that does not cross any text. A flower can be landed on when its
 * group has data-perch, which holds the size of the flower.
 */
import { calm, nearness, reachOf, standOf, unitsOf } from './breeze';

export interface Step { x: number; y: number; turn: number }
/** One line of words, or any other box. */
export interface Area { left: number; top: number; right: number; bottom: number; /** The size of its letters, in pixels, where that is known. */ letters?: number }

const REACH = 64; // How near the mouse or a finger can come, in pixels.
const EDGE = 34; // Far enough past the edge to be out of sight.
const STEPS = 30;
const FIRST = 4500, NEXT = 2600; // The first waits until the opening breeze has settled.
const AWAY = [9000, 15000] as const, AGAIN = 3000, HOP = [7000, 13000] as const;
const between = (a: number, b: number) => a + Math.random() * (b - a);

/** Who comes when a garden has this many visitors: a butterfly and a bee in turn. Every butterfly has colors of its own. */
export const castOf = (count: number): string[] => Array.from({ length: Math.min(6, count) }, (_, i) => (i % 2 ? 'bee' : `butterfly kind-${i / 2}`));
/** How many can sit in a garden at once. One flower stays free, unless there is only one. */
export const roomFor = (flowers: number): number => Math.min(flowers, Math.max(1, flowers - 1));

/** A fluttering line from one point to another. `rest` is how it is turned when it lands, and `start` how it was turned before. */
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
    if (!Number.isNaN(last)) { turn = last + (((turn - last + 540) % 360) - 180); if (start !== undefined) turn = last + (turn - last) * (rest === undefined ? 0.45 : 0.45 + 0.55 * (i / STEPS)); }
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
const BEE_WING = '<path class="wing" d="M1.5 -5C6 -14 17 -17 19.5 -11.5C21 -7 11 -2 2.5 -2Z"/><path class="wing" d="M1.5 -2.5C7 -4.5 14 -2 13.5 2C12.5 6 5 4 1.5 0Z"/><path class="vein" d="M4 -5.5Q10 -9.5 16 -11.5M4 -1.5Q8 -1.5 11 1"/>';
const BEE_BODY = '<path class="feeler" d="M-1 -12Q-2 -16.5 -5.5 -17.5M1 -12Q2 -16.5 5.5 -17.5"/><path d="M0 -14C3 -14 4 -11.5 3.4 -9C2 -7.5 -2 -7.5 -3.4 -9C-4 -11.5 -3 -14 0 -14Z"/>'
  + '<path class="gold" d="M0 -2C5.4 -2 7 2.5 6.2 7C5.3 11.5 2.2 15 0 16.5C-2.2 15 -5.3 11.5 -6.2 7C-7 2.5 -5.4 -2 0 -2Z"/><path d="M-6.5 3.2Q0 5.6 6.5 3.2L6.2 7Q0 9.4 -6.2 7Z"/><path d="M-5.2 10.2Q0 12.4 5.2 10.2L3.2 13.5Q0 15 -3.2 13.5Z"/>'
  + '<path class="fur" d="M0 -9.5C4.2 -9.5 5.6 -6.5 5.2 -3.5C4.6 -0.2 2.6 0.8 0 0.8C-2.6 0.8 -4.6 -0.2 -5.2 -3.5C-5.6 -6.5 -4.2 -9.5 0 -9.5Z"/>';
const drawing = (wing: string, body: string) => `<svg class="right" viewBox="0 -22 22 40">${wing}</svg><svg class="left" viewBox="0 -22 22 40">${wing}</svg><svg class="torso" viewBox="-8 -22 16 40">${body}</svg>`;
const BUTTERFLY = drawing(WING, BODY), BEE = drawing(BEE_WING, BEE_BODY);

const place = (s: Step) => `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) rotate(${s.turn.toFixed(1)}deg)`;

/** Starts the visits for one garden, with this many visitors. Returns a function that ends them. */
export function startVisitors(garden: HTMLElement | SVGSVGElement, count: number): () => void {
  const home = garden.parentElement!;
  const taken = new Map<number, SVGGElement>();
  const all = castOf(count).map(visitor);
  let mouse: { x: number; y: number } | undefined;

  function visitor(look: string, i: number) {
    const el = document.createElement('div'), bee = look === 'bee';
    el.className = `visitor ${look}`;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = bee ? BEE : BUTTERFLY;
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
    const flutter = () => (bee ? beat(0.4, 110, Infinity) : beat(0.25, 210, Infinity));
    /** Where it is now, relative to the garden. */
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
      if (bee) { beat(0.6, 130, 4); later(visit, between(...HOP)); return; }
      const fold = () => { if (seen()) beat(0.3, 1100, 1); later(fold, between(4000, 8000)); };
      beat(0.45, 700, 1);
      later(fold, between(3000, 6000));
    };
    /** Flies to a flower in sight, from the side of the garden, or from the flower that a bee sits on. */
    const visit = () => {
      const again = () => later(visit, AGAIN);
      if (!seen()) return again();
      const box = home.getBoundingClientRect(), words = textIn(home, box), here = state === 'rest' ? now() : undefined;
      const flowers = [...garden.querySelectorAll<SVGGElement>('[data-perch]')].filter((f) => inSight(f, box)), others = [...taken].flatMap(([k, f]) => (k === i ? [] : f));
      if (others.length >= roomFor(flowers.length)) return again();
      const choices = flowers.filter((f) => !others.includes(f) && (f !== last || (!here && flowers.length === 1))).sort(() => Math.random() - 0.5);
      for (const flower of choices) {
        for (const from of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
          side = from;
          const to = perch(flower);
          if (mouse && Math.hypot(mouse.x - box.left - to.x, mouse.y - box.top - to.y) < REACH * 1.6) continue;
          for (const start of here ? [here] : [70, 30, 0, -40].map((rise) => ({ x: from > 0 ? box.width + EDGE : -EDGE, y: to.y - rise }))) {
            const path = flight(start, to, bee ? 8 : 13, to.turn, here?.turn);
            if (!clear(path, words)) continue;
            taken.set(i, flower);
            last = flower;
            if (calm()) return settle();
            say('in');
            flutter();
            const far = Math.hypot(start.x - to.x, start.y - to.y);
            return fly(path, bee ? Math.max(1100, Math.min(3600, far * 8)) : Math.max(1800, Math.min(4200, far * 9)), settle);
          }
        }
      }
      again();
    };
    const leave = () => { taken.delete(i); moving?.cancel(); beats.forEach((b) => b.cancel()); say('away'); later(visit, calm() ? 600 : between(...AWAY)); };
    const flee = (x: number) => {
      const from = now(), box = home.getBoundingClientRect(), words = textIn(home, box), off = from.x >= x ? 1 : -1;
      const paths = [off, -off].flatMap((s) => [90, 40, 0, -40].map((rise) => flight(from, { x: s > 0 ? box.width + EDGE : -EDGE, y: from.y - rise }, 9, undefined, from.turn)));
      const path = paths.find((p) => clear(p, words)) ?? paths[0]!;
      say('out');
      if (bee) flutter(); else beat(0.2, 150, Infinity);
      fly(path, Math.max(700, Math.min(1900, Math.abs(path[STEPS]!.x - from.x) * 4.5)), leave);
    };
    later(visit, calm() ? 400 : FIRST + i * NEXT);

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

  /** Whether a flower is on the screen, with room for a visitor beside it. A wide garden has most of its flowers past the edge. */
  function inSight(flower: SVGGElement, box: DOMRect) {
    const m = unitsOf(garden)!, [, , hx, hy] = standOf(flower), p = new DOMPoint(hx, hy).matrixTransform(m), r = Number(flower.dataset['perch']) * m.a, room = 20 + r * 0.35;
    return p.x > box.left + room && p.x < box.right - room && p.y - r * 0.45 > Math.max(box.top + 20, 0) && p.y < innerHeight;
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
    const letters = parseFloat(getComputedStyle(el).fontSize);
    return [...range.getClientRects()].map((r) => ({ left: r.left - box.left, top: r.top - box.top, right: r.right - box.left, bottom: r.bottom - box.top, letters }));
  });
}
