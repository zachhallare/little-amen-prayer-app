import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { startVisitors, textIn, type Area } from '../lib/butterfly';
import type { FeelingId } from '../lib/content';
import { FLOWER_OF, grassHeight, growGrass, loopGrass, plantMonth, type Bed, type DayPlant, type Plot, type Tuft } from '../lib/garden';
import { startGlide, type Glide } from '../lib/glide';
import type { Background } from '../lib/backgrounds';
import { Head, Stem, groundLift } from './Garden';
import { Backdrop } from './Background';
import type { Weather } from './Weather';

interface Props {
  /** The finished days that stand here, from one month or one week. */
  days: string[];
  feelings: Map<string, FeelingId | null>;
  /** The plant for the page being written, still growing. */
  sprout?: { day: string; feeling: FeelingId | null; grown: number; open?: boolean };
  className?: string;
  /** Where the ground sits, as a part of the height. Left out, the page's own --ground decides, and a lawn fills what is below. */
  ground?: number;
  /** Where the tallest flowers may reach, as a part of the height. */
  top?: number;
  /** The name of the place, for a garden that glides to the newest flower when it is first seen. Without it, it is there at once. */
  glide?: string;
  /** How many butterflies and bees come. */
  visitors?: number;
  /** Someone tapped the flower of this finished day. */
  onPick?: (day: string) => void;
  /** What stands still behind the garden while it moves. Left out, the page is plain green. */
  background?: Background | undefined;
  /** The rain or the rainbow over that background. */
  weather?: Weather | undefined;
  /** Something drawn in front of the flowers, where they really stand. */
  children?: (bed: Bed, plot: Plot, h: number) => ReactNode;
}
interface Size { w: number; h: number; lift: number; words: number | undefined; lines: Area[] }

const NO_DAYS: string[] = [];

/**
 * The garden of days: one plant for each finished day, by date. Each plant is a drawing of its own, so the garden can move
 * without being drawn again. A month that does not fit is wider than the screen, and then it can be dragged.
 */
export function Meadow({ days, feelings, sprout, className = '', ground, top = 0.4, glide, visitors = 0, onPick, background, weather, children }: Props) {
  const ref = useRef<HTMLDivElement>(null), motion = useRef<Glide>(null), picked = useRef(onPick);
  useEffect(() => { picked.current = onPick; });
  const [size, setSize] = useState<Size>();
  const count = days.length;
  useLayoutEffect(() => {
    const garden = ref.current!, home = garden.parentElement!;
    const measure = () => {
      const b = garden.getBoundingClientRect();
      if (!b.width) return;
      // As the words really came out, so no flower covers one, in any size of text.
      const lines = textIn(home, b);
      const now: Size = { w: b.width, h: b.height, lift: groundLift(garden), words: lines.length ? Math.max(...lines.map((l) => l.bottom)) : undefined, lines };
      setSize((was) => (JSON.stringify(was) === JSON.stringify(now) ? was : now));
    };
    measure();
    void document.fonts.ready.then(() => garden.isConnected && measure());
    const watch = new ResizeObserver(measure);
    for (const el of [garden, ...home.querySelectorAll('h1, p')]) watch.observe(el);
    return () => watch.disconnect();
  }, [count]);

  const coming = days.some((d) => d !== sprout?.day) ? visitors : 0;
  useEffect(() => (coming ? startVisitors(ref.current!, coming) : undefined), [coming]);

  const fresh = sprout?.day;
  const plot = useMemo<Plot | undefined>(() => size && { w: size.w, ground: ground ? size.h * ground : size.h - size.lift, top: size.h * top, words: size.words }, [size, ground, top]);
  const { bed, plants } = useMemo(() => {
    if (!plot) return { bed: undefined, plants: [] };
    const all = [...new Set(fresh ? [...days, fresh] : days)].sort(), bed = plantMonth(all, plot);
    // The tallest stand at the back, so no stem crosses a flower's face.
    return { bed, plants: bed.plants.map((plant, i) => ({ day: all[i]!, plant })).sort((a, b) => a.plant.y - b.plant.y) };
  }, [days, fresh, plot]);
  const tall = size ? grassHeight(size.h) : 0, wide = bed?.wide ?? false;
  const grass = useMemo(() => plot && (wide ? loopGrass('meadow', plot.w, plot.ground, tall) : { tufts: growGrass('meadow', 0, plot.w, plot.ground, tall), period: 0 }), [plot, tall, wide]);

  useLayoutEffect(() => {
    motion.current = startGlide(ref.current!, glide, (day) => picked.current?.(day));
    return () => motion.current?.end();
  }, [glide]);
  useLayoutEffect(() => { if (bed && plot) motion.current?.lay(bed, plot.w, grass?.period || 1); }, [bed, plot, grass, glide]);

  return (
    <>
    {background && size && plot && <Backdrop background={background} w={size.w} h={size.h} ground={plot.ground} words={size.lines} weather={weather} />}
    <div ref={ref} className={`garden meadow ${className}`} aria-hidden="true" data-wide={wide || undefined} data-pick={Boolean(onPick) || undefined}>
      {bed && plot && plants.map(({ day, plant }) => (day === fresh
        ? <Day key={day} day={day} plant={plant} reach={bed.reach} ground={plot.ground} feeling={sprout!.feeling} grown={sprout!.grown} open={sprout!.open ?? false} fresh />
        : <Day key={day} day={day} plant={plant} reach={bed.reach} ground={plot.ground} feeling={feelings.get(day) ?? null} grown={1} open />))}
      {size && plot && grass && <Turf tufts={grass.tufts} from={wide ? -tall * 2 : 0} to={plot.w + (wide ? grass.period + tall * 2 : 0)} ground={plot.ground} high={tall * 1.5} h={size.h} lawn={!ground || Boolean(background)} />}
    </div>
    {bed && plot && size && children?.(bed, plot, size.h)}
    </>
  );
}

/** The grass in front. It stands in whatever is drawn behind it, or on a lawn of its own. */
export const Turf = memo(function Turf({ tufts, from, to, ground, high, h, lawn }: { tufts: Tuft[]; from: number; to: number; ground: number; high: number; h: number; lawn: boolean }) {
  const top = ground - high, size = { width: to - from, height: h - top };
  return (
    <svg className="turf" {...size} style={{ left: from, top }} viewBox={`${from} ${top} ${size.width} ${size.height}`}>
      <g className="grass">
        {tufts.map((t, i) => <path key={i} className={t.row} d={t.d} data-sway={t.sway} />)}
        {lawn && <path className="front" d={`M${from} ${ground}H${to}V${h}H${from}Z`} />}
      </g>
    </svg>
  );
});

/** The line about the garden. A sentence that does not fit beside the one before it starts on its own line. */
export const GardenLine = ({ children }: { children: string }) => <>{children.split(/(?<=\.) /).map((s, i) => <Fragment key={i}>{i > 0 && ' '}<span className="whole">{s}</span></Fragment>)}</>;

/** A garden with nothing in it yet but grass. */
export const Lawn = () => <Meadow days={NO_DAYS} feelings={NO_FEELINGS} />;
const NO_FEELINGS = new Map<string, FeelingId | null>();

interface DayProps { day: string; plant: DayPlant; /** How far the plant can lean to each side. */ reach: number; ground: number; feeling: FeelingId | null; grown: number; open: boolean; fresh?: boolean }
const Day = memo(function Day({ day, plant, reach, ground, feeling, grown, open, fresh = false }: DayProps) {
  const [ready, setReady] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(id); }, []);
  // Older plants are already there when the page opens. Only the new one is seen growing.
  const up = fresh && !ready ? 0 : grown;
  const { x, y, r, root } = plant, top = y - r * 1.2, size = { width: reach * 2, height: ground + 6 - top };
  return (
    <svg className={fresh ? 'day fresh' : 'day'} data-day={day} data-x={x} data-sway={`${root - x} ${ground} 0 ${y}`} data-perch={open && feeling ? r : undefined}
      {...size} style={{ left: -reach, top, transformOrigin: `${root - x + reach}px ${ground - top}px` }} viewBox={`${x - reach} ${top} ${size.width} ${size.height}`}>
      <Stem plant={plant} up={up} />
      <Head plant={plant} kind={feeling && FLOWER_OF[feeling]} bud={up >= 0.98 && !open} open={open && (ready || !fresh)} />
    </svg>
  );
});
