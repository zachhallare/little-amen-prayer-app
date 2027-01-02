import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flock, startButterflies, textIn } from '../lib/butterfly';
import type { FeelingId } from '../lib/content';
import { FLOWER_OF, plantMonth, swayOf, type DayPlant, type Plot } from '../lib/garden';
import type { SceneId } from '../lib/scenes';
import { Grass, Head, Stem, groundLift } from './Garden';
import { Backdrop } from './Scene';

interface Props {
  /** The finished days that stand here, from one month or one week. */
  days: string[];
  feelings: Map<string, FeelingId | null>;
  /** The plant for the page being written, still growing. */
  sprout?: { day: string; feeling: FeelingId | null; grown: number; open?: boolean };
  className?: string;
  /** Where the ground sits, as a part of the height. Left out, the page's own --ground decides, and a lawn fills what is below. */
  ground?: number;
  /** Where the tallest flowers reach, as parts of the height. The left side is lower when a heading sits there. */
  top?: [left: number, right: number];
  butterflies?: boolean;
  /** Only the garden card has one. A scene about butterflies brings them along. */
  scene?: SceneId;
}
interface Size { w: number; h: number; lift: number; words: Plot['words'] }

const NO_DAYS: string[] = [];

/** The garden of days: one plant for each finished day. */
export function Meadow({ days, feelings, sprout, className = '', ground, top = [0.56, 0.4], butterflies = false, scene }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<Size>();
  const count = days.length;
  useLayoutEffect(() => {
    const svg = ref.current!, home = svg.parentElement!;
    const measure = () => {
      const b = svg.getBoundingClientRect();
      if (!b.width) return;
      // As the words really came out, so no flower covers one, in any size of text.
      const lines = textIn(home, b), words = lines.length ? { right: Math.max(...lines.map((l) => l.right)), bottom: Math.max(...lines.map((l) => l.bottom)) } : undefined;
      const now: Size = { w: b.width, h: b.height, lift: groundLift(svg), words };
      setSize((was) => (JSON.stringify(was) === JSON.stringify(now) ? was : now));
    };
    measure();
    void document.fonts.ready.then(() => svg.isConnected && measure());
    const watch = new ResizeObserver(measure);
    for (const el of [svg, ...home.querySelectorAll('h1, p')]) watch.observe(el);
    return () => watch.disconnect();
  }, [count]);

  const wings = scene === 'blue' || scene === 'white' ? scene : undefined;
  const visited = (butterflies || Boolean(wings)) && days.some((d) => d !== sprout?.day);
  useEffect(() => (visited ? startButterflies(ref.current!, wings && flock(wings)) : undefined), [visited, wings]);

  const [left, right] = top, fresh = sprout?.day;
  const plot = useMemo<Plot | undefined>(() => size && { w: size.w, ground: ground ? size.h * ground : size.h - size.lift, topLeft: size.h * left, topRight: size.h * right, words: size.words }, [size, ground, left, right]);
  // The tallest stand at the back, so no stem crosses a flower's face.
  const plants = useMemo(() => {
    const all = fresh && !days.includes(fresh) ? [...days, fresh] : days;
    return plot ? plantMonth(all, plot).map((plant, i) => ({ day: all[i]!, plant })).sort((a, b) => a.plant.y - b.plant.y) : [];
  }, [days, fresh, plot]);

  return (
    <>
    {scene && size && plot && <Backdrop scene={scene} w={size.w} h={size.h} ground={plot.ground} />}
    <svg ref={ref} className={`garden meadow ${className}`} aria-hidden="true" {...(size && { viewBox: `0 0 ${size.w} ${size.h}` })}>
      {plot && plants.map(({ day, plant }) => (day === sprout?.day
        ? <Day key={day} plant={plant} feeling={sprout.feeling} grown={sprout.grown} open={sprout.open ?? false} fresh />
        : <Day key={day} plant={plant} feeling={feelings.get(day) ?? null} grown={1} open />))}
      {size && plot && <Grass seed="meadow" w={size.w} h={size.h} ground={plot.ground} lawn={!ground} />}
    </svg>
    </>
  );
}
/** The line about the garden. A sentence that does not fit beside the one before it starts on its own line. */
export const GardenLine = ({ children }: { children: string }) => <>{children.split(/(?<=\.) /).map((s, i) => <Fragment key={i}>{i > 0 && ' '}<span className="whole">{s}</span></Fragment>)}</>;

/** A garden with nothing in it yet but grass. */
export const Lawn = () => <Meadow days={NO_DAYS} feelings={NO_FEELINGS} />;
const NO_FEELINGS = new Map<string, FeelingId | null>();

interface DayProps { plant: DayPlant; feeling: FeelingId | null; grown: number; open: boolean; fresh?: boolean }
const Day = memo(function Day({ plant, feeling, grown, open, fresh = false }: DayProps) {
  const [ready, setReady] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(id); }, []);
  // Older plants are already there when the page opens. Only the new one is seen growing.
  const up = fresh && !ready ? 0 : grown;
  return (
    <g className={fresh ? 'day fresh' : 'day'} data-sway={swayOf(plant)} data-perch={open && feeling ? plant.r : undefined}>
      <Stem plant={plant} up={up} />
      <Head plant={plant} kind={feeling && FLOWER_OF[feeling]} bud={up >= 0.98 && !open} open={open && (ready || !fresh)} />
    </g>
  );
});
