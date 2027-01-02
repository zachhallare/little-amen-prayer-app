import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Background } from '../lib/backgrounds';
import { textIn, type Area } from '../lib/butterfly';
import type { FeelingId } from '../lib/content';
import { monthName, monthOf } from '../lib/dates';
import { FLOWER_OF, LEAF, LEAF_VEIN, grassHeight, growGrass, plantMonth, type Bed, type DayPlant, type FlowerKind } from '../lib/garden';
import { FLIES, LEAVES, OPENS, bunchWords, bunchesOf, paceOf, posyOf, type Posy } from '../lib/recap';
import { Backdrop } from './Background';
import { Flower, Stem, groundLift } from './Garden';
import { Heading } from './Journal';
import { Turf } from './Meadow';

interface Props {
  month: string;
  /** Finished days and their feelings. */
  feelings: ReadonlyMap<string, FeelingId | null>;
  background: Background;
  /** Where the button leads once everything has come to rest. Until then it says Skip, and leads there too. */
  next: string;
  onNext: () => void;
}
/** Where one bunch has room, in the units of the scene. */
interface Room { x: number; y: number; w: number; h: number }
interface Size { w: number; h: number; lift: number; words: number; rooms: Room[]; /** How many rows of bunches there are, and how high all their words are together. */ rows: number; under: number; /** Where the last words end. */ end: number; lines: Area[] }
/** One bunch where it really stands: `r` is the size of its flowers, and `x` and `y` are its middle. */
interface Stood extends Posy { r: number; x: number; y: number }

/** No flower is larger than this, in pixels, however much room there is. */
const LARGEST = 40;
/** The garden of a still picture, as a part of the room under the heading. */
const LOW = 0.2;
const ms = (time: number) => `${Math.round(time)}ms`;

/** The bunches in their rooms, standing on one line in each row. Their flowers are about the same size, so a feeling with few days is not a small one. */
function stand(posies: Posy[], rooms: Room[]): Stood[] {
  const fits = posies.map((p, i) => Math.min(LARGEST, (rooms[i]!.w * 0.94) / (p.wide * 2), rooms[i]!.h / (p.high + p.foot)));
  const least = Math.min(...fits);
  return posies.map((p, i) => { const room = rooms[i]!, r = Math.min(fits[i]!, least * 1.5); return { ...p, r, x: room.x + room.w / 2, y: room.y + room.h - p.foot * r }; });
}

/**
 * Last month once more: its garden grows again flower by flower, and then the flowers gather into one bunch for each feeling. Only the time
 * is kept here. Everything that moves is a transition in the styles, so a slow phone has nothing to work out while it plays.
 * With reduced motion on, or where it does not fit on the screen, it is a still picture of the whole garden and its bunches. The words are there for screen readers from the start.
 */
export function Recap({ month, feelings: known, background, next, onNext }: Props) {
  const [tall, setTall] = useState(false), calm = matchMedia('(prefers-reduced-motion: reduce)').matches || tall;
  const [feelings] = useState(known); // Pages that arrive from Google Drive meanwhile would move every flower.
  const days = useMemo(() => [...feelings].flatMap(([day, feeling]) => (feeling && monthOf(day) === month ? day : [])).sort(), [feelings, month]);
  const bunches = useMemo(() => bunchesOf(days, feelings), [days, feelings]), posies = useMemo(() => bunches.map((b) => posyOf(b.days.length)), [bunches]);
  const pace = paceOf(days.length, bunches.length);
  /** 0: only grass, 1: the garden grows, 2: the flowers gather, 3: everything rests. */
  const [played, setPart] = useState(0), part = calm ? 3 : played;
  useEffect(() => {
    if (calm) return;
    const timers = [pace.grow, pace.gather, pace.end].map((at, i) => setTimeout(() => setPart(i + 1), at));
    return () => timers.forEach(clearTimeout);
  }, [calm, pace.grow, pace.gather, pace.end]);

  const scene = useRef<HTMLElement>(null), [size, setSize] = useState<Size>();
  useLayoutEffect(() => {
    const main = scene.current!, list = main.querySelector('ul')!, posy = [...main.querySelectorAll('.posy')], title = main.querySelector('h1')!;
    const measure = () => {
      const box = main.getBoundingClientRect();
      const rooms = posy.map((el) => { const b = el.getBoundingClientRect(); return { x: b.left - box.left, y: b.top - box.top, w: b.width, h: b.height }; });
      const rows = new Set(rooms.map((room) => Math.round(room.y))).size;
      const now: Size = { w: box.width, h: box.height, lift: groundLift(main), words: title.getBoundingClientRect().bottom - box.top, rooms, rows, under: Math.round(list.offsetHeight - rows * rooms[0]!.h), end: Math.round(list.getBoundingClientRect().bottom - box.top), lines: textIn(main, box) };
      setSize((was) => (JSON.stringify(was) === JSON.stringify(now) ? was : now));
    };
    measure();
    // With very large letters or on a very small screen the bunches need more than one screen, and nobody can follow flowers out of sight.
    if (main.offsetHeight > innerHeight + 1) setTall(true);
    void document.fonts.ready.then(() => main.isConnected && measure());
    const watch = new ResizeObserver(measure);
    for (const el of [main, title, ...posy]) watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const ground = size ? size.h - size.lift : 0;
  const bed = useMemo<Bed | undefined>(() => size && plantMonth(days, { w: size.w, ground, whole: calm, top: calm ? ground - Math.min((ground - size.words) * LOW, innerHeight * 0.3) : Math.max(size.words + 24, ground * 0.42) }), [size, ground, days, calm]);
  const stood = useMemo(() => size && stand(posies, size.rooms), [size, posies]);
  /** The bunches take no more height than the highest one needs when nothing holds it back, so a few of them stand in the middle of the sky. */
  const most = useMemo(() => size && size.under + size.rows * Math.max(...stand(posies, size.rooms.map((room) => ({ ...room, h: Infinity }))).map((b) => b.r * (b.high + b.foot))), [size, posies]);
  const long = size && bed ? size.w + bed.rest : 0;
  const grass = useMemo(() => (size ? growGrass('recap', 0, long, ground, grassHeight(size.h)) : []), [size, long, ground]);

  /** The garden walks past at the speed at which it grows, once the newest flower has come close to the edge. */
  const wait = bed && size ? pace.step * days.filter((_, i) => bed.plants[i]!.x < size.w * 0.62).length : 0;
  const walk: CSSProperties = { translate: part && bed ? `${-bed.rest}px` : '0px', transitionDuration: ms(pace.step * (days.length - 1) - wait + OPENS * 0.6), transitionDelay: ms(wait) };
  /** Which bunch a day belongs to, and its place in it. */
  const home = useMemo(() => new Map(bunches.flatMap((b, at) => b.days.map((day, i) => [day, { at, i, of: b.days.length }] as const))), [bunches]);
  const leaves = (day: string) => { const { at, i, of } = home.get(day)!; return pace.beat * at + (of > 1 ? (LEAVES * i) / (of - 1) : 0); };
  const up = part === 1 || calm ? 1 : 0;

  return (
    <main ref={scene} className="scene recap" data-sky={background} data-part={part} data-still={calm || undefined} data-tall={tall || undefined}>
      {size && bed && (
        <>
          <Backdrop background={background} w={size.w} h={size.h} ground={ground} words={size.lines} />
          <div className="garden walk" aria-hidden="true" style={walk}>
            <svg width={long} height={size.h} viewBox={`0 0 ${long} ${size.h}`}>
              {bed.plants.map((plant, i) => <g key={days[i]} style={{ ['--at' as string]: ms(i * pace.step), ['--go' as string]: ms(leaves(days[i]!)) }}><Stem plant={plant} up={up} /></g>)}
            </svg>
            <Turf tufts={grass} from={0} to={long} ground={ground} high={grassHeight(size.h) * 1.5} h={size.h} lawn />
          </div>
        </>
      )}
      <Heading>{`Your ${monthName(month)}`}</Heading>
      <ul style={{ ['--few' as string]: columns(bunches.length, 3) * 2, ['--many' as string]: columns(bunches.length, 5) * 2, maxHeight: most, /* A page that scrolls has a sky higher than the screen, and no word may stand on its bright part. */ marginBottom: tall && size ? size.end * 0.25 : undefined }}>
        {bunches.map((b, at) => {
          const [flowers, kind] = bunchWords(b);
          return (
            <li key={b.feeling} style={{ ['--done' as string]: ms(pace.beat * at + LEAVES + FLIES * 0.7), ['--few-at' as string]: starts(at, bunches.length, 3), ['--many-at' as string]: starts(at, bunches.length, 5) }}>
              <div className="posy" aria-hidden="true">{stood && size && <Tied stood={stood[at]!} room={size.rooms[at]!} drawn={part > 1} kind={calm ? FLOWER_OF[b.feeling] : undefined} />}</div>
              <p><strong>{flowers}</strong> {kind}</p>
            </li>
          );
        })}
      </ul>
      {bed && stood && (
        <div className="garden walk heads" aria-hidden="true" style={walk}>
          {bed.plants.map((plant, i) => {
            const day = days[i]!, { at, i: of } = home.get(day)!, bunch = stood[at]!, head = bunch.heads[of]!, gone = part > 1 && !calm;
            return <Bloom key={day} plant={plant} kind={FLOWER_OF[bunches[at]!.feeling]} open={part > 0} at={i * pace.step} go={leaves(day)} depth={gone ? Math.round(head.y * 10) + 20 : Math.round(plant.y)}
              to={gone ? { x: bunch.x + head.x * bunch.r + bed.rest, y: bunch.y + head.y * bunch.r, r: bunch.r } : undefined} />;
          })}
        </div>
      )}
      <button className="button" type="button" onClick={onNext}>{part === 3 ? next : 'Skip'}</button>
    </main>
  );
}
/** How many bunches stand side by side. Those that need a second row are shared out evenly, so four on a phone are two and two. */
const columns = (count: number, most: number) => (count <= most ? count : Math.min(most, Math.ceil(count / 2)));
/** The half column where a bunch begins. Only the first one of a last row that is not full needs to say so. */
const starts = (at: number, count: number, most: number) => { const across = columns(count, most), left = count % across; return left && at === count - left ? across - left + 1 : 'auto'; };

/** One flower, a drawing of its own. Across and up have their own timing, so it flies in a bow. */
const Bloom = memo(function Bloom({ plant, kind, open, at, go, to, depth }: { plant: DayPlant; kind: FlowerKind; open: boolean; at: number; go: number; to: { x: number; y: number; r: number } | undefined; depth: number }) {
  const half = plant.r * 1.08, { x, y, r } = to ?? plant;
  return (
    <svg className="head" viewBox="-54 -54 108 108" width={half * 2} height={half * 2}
      style={{ left: -half, top: -half, zIndex: depth, translate: `${x.toFixed(1)}px`, transform: `translateY(${y.toFixed(1)}px) rotate(${to ? plant.turn * 0.6 : plant.turn}deg) scale(${(r / plant.r).toFixed(3)})`, ['--at' as string]: ms(at), ['--go' as string]: ms(go) }}>
      <g className="bloom" data-on={open}><Flower kind={kind} /></g>
    </svg>
  );
});

/** The stems of a bunch, tied together. The flowers arrive by themselves, and only a still picture has them drawn in. */
function Tied({ stood: { heads, r, tie, foot, wide, x, y }, room, drawn, kind }: { stood: Stood; room: Room; drawn: boolean; kind: FlowerKind | undefined }) {
  const n = (v: number) => (v * r).toFixed(1), band = Math.max(3, r * 0.34);
  return (
    <svg viewBox={`${room.x - x} ${room.y - y} ${room.w} ${room.h}`}>
      {heads.map((h, i) => <path key={i} className="stem" pathLength={1} style={{ strokeDashoffset: drawn ? 0 : 1 }} d={`M${n(h.x * -0.3)} ${n(foot)}L${n(h.x * 0.09)} ${n(tie)}Q${n(h.x * 0.42)} ${n(tie - (tie - h.y) * 0.5)} ${n(h.x)} ${n(h.y)}`} />)}
      {([[-1, 212], [1, -32]] as const).map(([side, angle]) => (
        <g key={side} transform={`translate(${n(side * 0.1)} ${n(tie - 0.12)}) rotate(${angle}) scale(${((0.9 + wide * 0.22) * r) / 100})`}><g className="leaf" data-on={drawn}><path d={LEAF} /><path className="vein" d={LEAF_VEIN} /></g></g>
      ))}
      <path className="twine" data-on={drawn} strokeWidth={band * 0.5} d={`M${-band} ${n(tie)}q${band} ${band * 0.5} ${band * 2} 0M${-band} ${(tie * r + band * 0.62).toFixed(1)}q${band} ${band * 0.5} ${band * 2} 0`} />
      {kind && heads.map((h, i) => <g key={i} transform={`translate(${n(h.x)} ${n(h.y)}) scale(${r / 50})`}><Flower kind={kind} /></g>)}
    </svg>
  );
}
