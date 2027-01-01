/**
 * Makes the flowers move when a mouse or finger brushes past them. Each plant is a weak spring fixed at its root:
 * the pointer's speed pushes it, and it swings back by itself. Nothing runs while the garden is still.
 * A plant is any SVG group with data-sway="rootX rootY headX headY", in the units of its own drawing.
 */
interface Sway { angle: number; speed: number; rate: number }
interface Point { x: number; y: number }

const MOST = 11; // degrees
const FADE = 0.2; // How quickly the swing dies down. 1 would stop it without any swing back.
const moving = new Map<SVGGElement, Sway>();
let last = 0;

const rootOf = (el: SVGGElement) => el.dataset['sway']!.split(' ').map(Number) as [number, number, number, number];

/** One step of the spring. */
export function step(s: Sway, seconds: number): Sway {
  const speed = s.speed + (-s.rate * s.rate * s.angle - 2 * FADE * s.rate * s.speed) * seconds;
  return { rate: s.rate, speed, angle: Math.max(-MOST, Math.min(MOST, s.angle + speed * seconds)) };
}
/** Moves the spring on by the time that really passed, in small steps, so a slow phone shows the same swing and not slow motion. */
export function advance(s: Sway, seconds: number): Sway {
  const steps = Math.max(1, Math.ceil(seconds / 0.008));
  for (let i = 0; i < steps; i++) s = step(s, seconds / steps);
  return s;
}
export const still = (s: Sway) => Math.abs(s.angle) < 0.12 && Math.abs(s.speed) < 0.8;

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
    if (still(s) || !el.isConnected) { el.removeAttribute('transform'); moving.delete(el); continue; }
    const [x, y] = rootOf(el);
    el.setAttribute('transform', `rotate(${s.angle.toFixed(2)} ${x} ${y})`);
    moving.set(el, s);
  }
  if (moving.size) requestAnimationFrame(frame);
}

function push(el: SVGGElement, speed: number) {
  const [rx, ry, hx, hy] = rootOf(el), icon = hx === rx && hy === ry;
  // Tall plants swing slower than short ones. Both halves of a plant share these numbers, so they move as one.
  const now = moving.get(el) ?? { angle: 0, speed: 0, rate: icon ? 9 : 4.6 + (Math.abs(hx) % 7) * 0.2 };
  const wasStill = !moving.size;
  moving.set(el, { ...now, speed: Math.max(-70, Math.min(70, now.speed + speed)) });
  if (wasStill) { last = performance.now(); requestAnimationFrame(frame); }
}

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const plants = (svg: Element) => svg.querySelectorAll<SVGGElement>('[data-sway]');

/** A soft gust from left to right across every garden on the page. */
export function gust() {
  if (calm()) return;
  for (const svg of document.querySelectorAll<SVGSVGElement>('svg.garden')) {
    const width = svg.viewBox.baseVal?.width || 1, m = svg.getScreenCTM(), box = svg.parentElement!.getBoundingClientRect();
    for (const el of plants(svg)) {
      const x = rootOf(el)[2], shown = m ? x * m.a + m.e : box.left;
      if (shown < box.left - 20 || shown > box.right + 20) continue; // Grass past the edge stays still, to spare the phone.
      setTimeout(() => el.isConnected && push(el, 19), (x / width) * 700);
    }
  }
}

/** Pushes the plants near a point. `speed` depends on the plant's own flower, so a tap can part them. */
function brush(at: Point, speed: (headX: number, x: number) => number) {
  for (const svg of document.querySelectorAll<SVGSVGElement>('svg.garden')) {
    const box = svg.getBoundingClientRect();
    if (at.x < box.left - 20 || at.x > box.right + 20 || at.y < box.top - 20 || at.y > box.bottom + 20) continue;
    const m = svg.getScreenCTM()?.inverse();
    if (!m) continue;
    const p = new DOMPoint(at.x, at.y).matrixTransform(m), reach = Math.max(48, (svg.viewBox.baseVal?.width || 390) * 0.13);
    for (const el of plants(svg)) {
      const root = rootOf(el), near = nearness([p.x, p.y], root, reach);
      if (near) push(el, near * speed(root[2], p.x));
    }
  }
}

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
    const onControl = (e.target as Element | null)?.closest?.('button, a, input, textarea, label');
    if (!onControl && !calm()) brush(from, (head, x) => (head < x ? -46 : 46));
  }, { passive: true });
  addEventListener('pointerover', (e) => { if (!calm()) touchIcon(e); }, { passive: true });
}
