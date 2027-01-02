/**
 * Makes the flowers move when a mouse or finger brushes past them. Each plant is a weak spring fixed at its root:
 * the pointer's speed pushes it, and it swings back by itself. Nothing runs while the garden is still.
 * A plant is any SVG group with data-sway="rootX rootY headX headY", in the units of its own drawing. In a garden of days
 * each plant is a drawing of its own, which can be moved and turned without being drawn again.
 */
export interface Sway { angle: number; speed: number; rate: number; /** How quickly it dies down, and the angle it is held at. Both only while the garden moves. */ fade?: number; to?: number }
interface Point { x: number; y: number }

const MOST = 11; // degrees
const FADE = 0.2; // How quickly the swing dies down. 1 would stop it without any swing back.
/** A plant that leaned with a moving garden swings back once, and is still in about a second. */
export const SETTLE = 0.42;
const moving = new Map<SVGGraphicsElement, Sway>();
let last = 0;

type Stand = [rootX: number, rootY: number, headX: number, headY: number];
const rootOf = (el: SVGGraphicsElement) => el.dataset['sway']!.split(' ').map(Number) as Stand;
/** How far a layer of a garden of days stands from the left, in pixels. */
export const shift = new WeakMap<Element, number>();
/** Where a plant stands in its garden. */
export function standOf(el: SVGGraphicsElement): Stand {
  const [rx, ry, hx, hy] = rootOf(el), by = shift.get(el) ?? shift.get(el.ownerSVGElement ?? el) ?? 0;
  return [rx + by, ry, hx + by, hy];
}
/** From the units of a garden to the window. A garden of days measures in pixels. */
export function unitsOf(garden: Element): DOMMatrix | null {
  if (garden instanceof SVGSVGElement) return garden.getScreenCTM();
  const box = garden.getBoundingClientRect();
  return new DOMMatrix([1, 0, 0, 1, box.left, box.top]);
}
const widthOf = (garden: Element) => (garden instanceof SVGSVGElement ? garden.viewBox.baseVal?.width : garden.clientWidth) || 390;
/** How near something has to come to move a plant, in the units of the garden. */
export const reachOf = (garden: Element) => Math.max(48, widthOf(garden) * 0.13);
const gardens = () => [...document.querySelectorAll<HTMLElement | SVGSVGElement>('.garden')].filter((g) => g.dataset['moving'] === undefined);

function turn(el: SVGGraphicsElement, angle: number) {
  const by = angle.toFixed(2);
  if (!el.ownerSVGElement) el.style.rotate = angle ? `${by}deg` : '';
  else if (angle) { const [x, y] = rootOf(el); el.setAttribute('transform', `rotate(${by} ${x} ${y})`); }
  else el.removeAttribute('transform');
}

/** One step of the spring. */
export function step(s: Sway, seconds: number): Sway {
  const speed = s.speed + (-s.rate * s.rate * (s.angle - (s.to ?? 0)) - 2 * (s.fade ?? FADE) * s.rate * s.speed) * seconds;
  return { ...s, speed, angle: Math.max(-MOST, Math.min(MOST, s.angle + speed * seconds)) };
}
/** Moves the spring on by the time that really passed, in small steps, so a slow phone shows the same swing and not slow motion. */
export function advance(s: Sway, seconds: number): Sway {
  const steps = Math.max(1, Math.ceil(seconds / 0.008));
  for (let i = 0; i < steps; i++) s = step(s, seconds / steps);
  return s;
}
export const still = (s: Sway) => !s.to && Math.abs(s.angle) < 0.12 && Math.abs(s.speed) < 0.8;

/** How close a point is to a stem: 1 touching it, 0 out of reach. */
export function nearness([x, y]: [number, number], [rx, ry, hx, hy]: readonly [number, number, number, number], reach: number): number {
  const dx = hx - rx, dy = hy - ry, along = Math.max(0, Math.min(1, ((x - rx) * dx + (y - ry) * dy) / (dx * dx + dy * dy || 1)));
  return Math.max(0, 1 - Math.hypot(x - rx - dx * along, y - ry - dy * along) / reach);
}

function frame(now: number) {
  const seconds = Math.min(0.25, (now - last) / 1000 || 0.016); // After a long pause it goes on from where it was.
  last = now;
  for (const [el, before] of moving) {
    const s = advance(before, seconds);
    if (still(s) || !el.isConnected) { turn(el, 0); moving.delete(el); continue; }
    turn(el, s.angle);
    moving.set(el, s);
  }
  if (moving.size) requestAnimationFrame(frame);
}

function wake(el: SVGGraphicsElement, next: Sway) {
  const wasStill = !moving.size;
  moving.set(el, next);
  if (wasStill) { last = performance.now(); requestAnimationFrame(frame); }
}

function push(el: SVGGraphicsElement, speed: number) {
  const [rx, ry, hx, hy] = rootOf(el), icon = hx === rx && hy === ry;
  // Tall plants swing slower than short ones. Both halves of a plant share these numbers, so they move as one.
  const now = moving.get(el) ?? { angle: 0, speed: 0, rate: icon ? 9 : 4.6 + (Math.abs(hx + hy) % 7) * 0.2 };
  wake(el, { ...now, speed: Math.max(-70, Math.min(70, now.speed + speed)) });
}
/** Holds a plant at an angle while its garden moves. At 0 it swings back by itself. */
export function lean(el: SVGGraphicsElement, to: number, rate: number) {
  const now = moving.get(el);
  if (now || to) wake(el, { angle: 0, speed: 0, ...now, rate, fade: SETTLE, to });
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const plants = (garden: Element) => garden.querySelectorAll<SVGGraphicsElement>('[data-sway]');

/** A soft gust from left to right across every garden on the page. */
export function gust() {
  if (calm()) return;
  for (const garden of gardens()) {
    const width = widthOf(garden), m = unitsOf(garden), box = garden.parentElement!.getBoundingClientRect();
    for (const el of plants(garden)) {
      const x = standOf(el)[2], shown = m ? x * m.a + m.e : box.left;
      if (shown < box.left - 20 || shown > box.right + 20) continue; // Grass past the edge stays still, to spare the phone.
      setTimeout(() => el.isConnected && push(el, 19), (x / width) * 700);
    }
  }
}

/** Pushes the plants near a point. `speed` depends on the plant's own flower, so a tap can part them. */
function brush(at: Point, speed: (headX: number, x: number) => number) {
  for (const garden of gardens()) {
    const box = garden.getBoundingClientRect();
    if (at.x < box.left - 20 || at.x > box.right + 20 || at.y < box.top - 20 || at.y > box.bottom + 20) continue;
    const m = unitsOf(garden)?.inverse();
    if (!m) continue;
    const p = new DOMPoint(at.x, at.y).matrixTransform(m), reach = reachOf(garden);
    for (const el of plants(garden)) {
      const root = standOf(el), near = nearness([p.x, p.y], root, reach);
      if (near) push(el, near * speed(root[2], p.x));
    }
  }
}
/** A tap parts the flowers around it. */
export const part = (at: Point) => { if (!calm()) brush(at, (head, x) => (head < x ? -46 : 46)); };

/** The small round flowers turn as the pointer arrives. */
function touchIcon(e: PointerEvent) {
  const holder = (e.target as Element | null)?.closest?.('.feelings label, .row svg, .month li button, .lines button');
  if (!holder || holder.contains(e.relatedTarget as Node | null)) return;
  const flower = holder.querySelector<SVGGElement>('[data-sway]');
  if (flower) push(flower, 62);
}

export function startBreeze() {
  let from: Point | undefined;
  addEventListener('pointermove', (e) => {
    if (from && !calm()) { const dx = Math.max(-40, Math.min(40, e.clientX - from.x)); if (dx) brush({ x: e.clientX, y: e.clientY }, () => dx * 1.1); }
    from = { x: e.clientX, y: e.clientY };
  }, { passive: true });
  addEventListener('pointerdown', (e) => {
    from = { x: e.clientX, y: e.clientY };
    // A garden that can be dragged waits until it knows whether this is a tap.
    if (!(e.target as Element | null)?.closest?.('button, a, input, textarea, label, [data-wide]')) part(from);
  }, { passive: true });
  addEventListener('pointerover', (e) => { if (!calm()) touchIcon(e); }, { passive: true });
}
