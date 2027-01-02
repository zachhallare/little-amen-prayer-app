/**
 * Moves the card of one day: up from the bottom, sideways to the day before or after, and down again.
 * While a hand is on it, it is exactly where the hand is. Once the hand lets go, it goes on from there at the same speed.
 */
import { calm } from './breeze';

/** Seconds: about how long the card takes to get there, and how far ahead of a flick it looks. */
const RESPONSE = 0.36, AHEAD = 0.2;
/** The part of the way after which it goes on by itself. */
const ENOUGH = 0.4;
/** The space between two days, and how far below the edge its shadow is gone. In pixels. */
const GAP = 24, BELOW = 40;

/** A spring that comes to rest at 0 without swinging past. It is worked out from the time that passed, so a slow phone shows the same movement. */
export function spring(at: number, speed: number, seconds: number): { at: number; speed: number } {
  const w = (2 * Math.PI) / RESPONSE, c = speed + w * at, left = Math.exp(-w * seconds);
  return { at: (at + c * seconds) * left, speed: (speed - w * c * seconds) * left };
}
/** Past the end it still follows the hand, but less and less. */
export const rubber = (over: number, size: number) => (over * size * 0.55) / (size + 0.55 * Math.abs(over));
/** The day to show after letting go: -1 the one before, 1 the one after, 0 the same. */
export function turns(x: number, speed: number, w: number, before: boolean, after: boolean): -1 | 0 | 1 {
  const end = x + speed * AHEAD;
  if (after && x < 0 && end < -w * ENOUGH) return 1;
  return before && x > 0 && end > w * ENOUGH ? -1 : 0;
}
/** Whether the card goes away after letting go. */
export const falls = (y: number, speed: number, h: number) => y > 0 && y + speed * AHEAD > h * ENOUGH;

export interface Sheet {
  /** A day is in the card. `by`: 1 when it is the one after the last, -1 the one before, 0 any other. `quick`: it is there at once. */
  lay: (by: number, quick: boolean) => void;
  /** Scrolls until `el` can be seen above the card, unless it can be already. */
  reveal: (el: Element, quick: boolean) => void;
  close: () => void;
  end: () => void;
}
interface Hand { id: number; x: number; y: number; axis?: 'x' | 'y'; from: number; /** A long line, which a finger scrolls. */ text: Element | null; trail: [at: number, x: number, y: number][] }

/** Starts moving one card. Inside are a `.reel` and its `.pane`s, one for each day, with data-at -1, 0 or 1. */
export function startSheet(card: HTMLElement, { onTurn, onPulled, onClosed }: { onTurn: (by: -1 | 1) => void; /** A hand pulled it down far enough. */ onPulled: () => void; onClosed: () => void }): Sheet {
  const reel = card.querySelector<HTMLElement>('.reel')!, body = document.body;
  let x = 0, y = 0, w = 0, h = 0, across = 0, down = 0; // Where it is, its size, and its speeds.
  let laid = false, tall = 0, grow: Animation | undefined;
  /** Set while it goes away: how far down it was when that began. */
  let closing: number | undefined;
  let frame = 0, last = 0, hand: Hand | undefined, dragged = false;

  const panes = () => [...reel.querySelectorAll<HTMLElement>('.pane')];
  const has = (at: number) => Boolean(reel.querySelector(`.pane[data-at="${at}"]`));

  const draw = () => {
    card.style.transform = y ? `translateY(${y.toFixed(1)}px)` : '';
    for (const pane of panes()) {
      const to = Number(pane.dataset['at']) * (w + GAP) + x, seen = Math.abs(to) < w;
      pane.style.transform = to ? `translateX(${to.toFixed(1)}px)` : '';
      pane.style.visibility = seen ? 'visible' : 'hidden';
    }
    // The page below has room to scroll out from under the card, and gives it back while the card goes away.
    body.style.paddingBottom = `${Math.max(0, closing === undefined ? h : (h * (h - y)) / Math.max(1, h - closing)).toFixed(1)}px`;
  };
  const halt = () => { cancelAnimationFrame(frame); frame = 0; };
  const go = () => { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } };

  function tick(now: number) {
    const seconds = last ? Math.min(0.1, (now - last) / 1000) : 0, rest = closing === undefined ? 0 : h + BELOW * 2;
    last = now;
    frame = requestAnimationFrame(tick);
    ({ at: x, speed: across } = spring(x, across, seconds));
    const next = spring(y - rest, down, seconds);
    [y, down] = [next.at + rest, next.speed];
    if (closing !== undefined && y > h + BELOW) { halt(); return onClosed(); }
    if (Math.abs(x) < 0.3 && Math.abs(across) < 5) x = across = 0;
    if (closing === undefined && Math.abs(y) < 0.3 && Math.abs(down) < 5) y = down = 0;
    if (!x && !y && closing === undefined) halt();
    draw();
  }

  const close = () => {
    if (calm()) return onClosed();
    closing ??= Math.min(y, h - 1);
    go();
  };
  const open = () => {
    closing = undefined;
    if (calm()) { x = y = across = down = 0; halt(); draw(); } else go();
  };

  const press = (e: PointerEvent) => {
    if (!e.isPrimary || e.button || hand) return;
    const on = e.target as Element;
    dragged = false;
    hand = { id: e.pointerId, x: e.clientX, y: e.clientY, from: 0, text: e.pointerType === 'mouse' ? null : on.closest('.pane[data-scrolls]'), trail: [] };
    if (!on.closest('button')) { halt(); across = down = 0; } // Held, it stops at once.
  };
  const move = (e: PointerEvent) => {
    if (hand?.id !== e.pointerId) return;
    const dx = e.clientX - hand.x, dy = e.clientY - hand.y;
    if (!hand.axis) {
      if (Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 5 : 8)) return;
      const axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (axis === 'y' && hand.text && (dy < 0 || hand.text.scrollTop > 0)) return release(e); // The finger reads on.
      halt();
      Object.assign(hand, { axis, from: axis === 'x' ? x : y });
      // A finger has moved a little by now, so the card starts from there and does not jump.
      if (e.pointerType !== 'mouse') Object.assign(hand, { x: e.clientX, y: e.clientY });
      dragged = true;
      closing = undefined;
      card.setPointerCapture(e.pointerId);
      return move(e);
    }
    if (hand.axis === 'x') {
      const to = Math.max(-w, Math.min(w, hand.from + dx));
      x = has(to < 0 ? 1 : -1) ? to : rubber(to, w);
    } else {
      const to = hand.from + dy;
      y = to < 0 ? rubber(to, h) : to;
    }
    hand.trail = [...hand.trail.filter(([at]) => e.timeStamp - at < 100), [e.timeStamp, e.clientX, e.clientY]];
    draw();
  };
  const release = (e: PointerEvent) => {
    if (hand?.id !== e.pointerId) return;
    const { axis, trail } = hand, first = trail[0], rested = e.timeStamp - (trail.at(-1)?.[0] ?? 0) > 100;
    hand = undefined;
    const speed = (now: number, then: number | undefined) => (e.type !== 'pointerup' || rested || then === undefined ? 0 : ((now - then) / Math.max(1, e.timeStamp - first![0])) * 1000);
    if (axis === 'x') {
      across = Math.max(-3000, Math.min(3000, speed(e.clientX, first?.[1])));
      const by = turns(x, across, w, has(-1), has(1));
      if (by) return onTurn(by);
    }
    if (axis === 'y') down = Math.max(-3000, Math.min(4000, speed(e.clientY, first?.[2])));
    if (!falls(y, down, h)) return open();
    onPulled();
    close();
  };
  /** A finger that pulls a long line down from its first row moves the card, and does not scroll. */
  const pull = (e: TouchEvent) => {
    const at = e.touches[0];
    if (!hand?.text || !at || !e.cancelable) return;
    if (hand.axis || (hand.text.scrollTop <= 0 && at.clientY - hand.y > Math.abs(at.clientX - hand.x))) e.preventDefault();
  };
  /** The end of a drag is no press on the button under it. */
  const click = (e: MouseEvent) => { if (dragged && e.detail) { e.preventDefault(); e.stopPropagation(); } dragged = false; };

  const measure = () => {
    w = reel.clientWidth;
    h = card.offsetHeight;
    tall = reel.offsetHeight;
    for (const pane of panes()) {
      if (pane.dataset['at'] !== '0') { delete pane.dataset['scrolls']; pane.removeAttribute('tabindex'); continue; }
      const long = pane.scrollHeight > pane.clientHeight + 1;
      pane.toggleAttribute('data-scrolls', long);
      if (long) pane.tabIndex = 0; else pane.removeAttribute('tabindex'); // So the keyboard can scroll it.
    }
  };
  // Another size of screen, or larger text.
  const watch = new ResizeObserver(() => { if (laid && grow?.playState !== 'running' && closing === undefined) { measure(); draw(); } });
  watch.observe(reel);
  watch.observe(card);

  card.addEventListener('pointerdown', press);
  card.addEventListener('touchmove', pull, { passive: false });
  card.addEventListener('click', click, true);
  for (const [type, work] of [['pointermove', move], ['pointerup', release], ['pointercancel', release]] as const) addEventListener(type, work, { passive: true });

  return {
    lay(by, quick) {
      const was = grow?.playState === 'running' ? reel.offsetHeight : tall, at = quick || calm();
      grow?.cancel();
      measure();
      if (!laid && !at) y = h + BELOW;
      // The buttons at the bottom stay where they are, and the upper edge moves to fit the line.
      if (laid && !at && was !== tall) grow = reel.animate([{ height: `${was}px` }, { height: `${tall}px` }], { duration: 280, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
      if (at) x = y = across = down = 0;
      else if (by) x = Math.max(-w, Math.min(w, x + by * (w + GAP)));
      else x = across = 0;
      laid = true;
      open();
      draw();
    },
    reveal(el, quick) {
      const at = el.getBoundingClientRect(), mine = card.getBoundingClientRect(), edge = 12, limit = innerHeight - h - edge;
      if (!at.height || at.right < mine.left || at.left > mine.right) return;
      const top = at.top + scrollY, bottom = at.bottom + scrollY;
      const to = at.bottom > limit ? Math.min(bottom - limit, top - edge) : at.top < edge ? (bottom <= limit ? 0 : top - edge) : scrollY;
      if (Math.abs(to - scrollY) > 1) scrollTo({ top: to, behavior: quick || calm() ? 'instant' : 'smooth' });
    },
    close,
    end() {
      halt();
      grow?.cancel();
      watch.disconnect();
      body.style.paddingBottom = '';
      for (const [type, work] of [['pointermove', move], ['pointerup', release], ['pointercancel', release]] as const) removeEventListener(type, work);
    },
  };
}
