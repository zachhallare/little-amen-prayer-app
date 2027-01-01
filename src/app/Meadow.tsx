import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flock, startButterflies } from '../lib/butterfly';
import type { FeelingId } from '../lib/content';
import { FLOWER_OF, MEADOW_SIZE, plantDay, swayOf, type Plot } from '../lib/garden';
import type { SceneId } from '../lib/scenes';
import type { GardenState } from '../lib/streak';
import { Grass, Head, Stem, groundLift } from './Garden';
import { Backdrop } from './Scene';

interface Props {
  garden: GardenState;
  feelings: Map<string, FeelingId | null>;
  /** The plant for the page being written, still growing. */
  sprout?: { day: string; feeling: FeelingId | null; grown: number; open?: boolean };
  /** Shown dry even though the days are kept, until the water arrives. */
  dry?: boolean;
  className?: string;
  /** Where the ground sits, as a part of the height. Left out, the page's own --ground decides, and a lawn fills what is below. */
  ground?: number;
  /** Where the tallest flowers reach, as parts of the height. The left side is lower when a heading sits there. */
  top?: [left: number, right: number];
  grass?: boolean;
  butterflies?: boolean;
  /** Only the garden card has one. A scene about butterflies brings them along. */
  scene?: SceneId;
}

/** The garden of days: one plant for each day in a row. */
export function Meadow({ garden, feelings, sprout, dry = garden.health === 'dry', className = '', ground, top = [0.56, 0.4], grass = true, butterflies = false, scene }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; lift: number }>();
  useLayoutEffect(() => {
    const svg = ref.current!;
    const measure = () => { const b = svg.getBoundingClientRect(); if (b.width) setSize({ w: b.width, h: b.height, lift: groundLift(svg) }); };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(svg);
    return () => watch.disconnect();
  }, []);

  const wings = scene === 'blue' || scene === 'white' ? scene : undefined;
  const visited = (butterflies || Boolean(wings)) && !dry && garden.days.some((d) => d !== sprout?.day);
  useEffect(() => (visited ? startButterflies(ref.current!, wings && flock(wings)) : undefined), [visited, wings]);

  const [left, right] = top;
  const plot = useMemo<Plot | undefined>(() => size && { w: size.w, ground: ground ? size.h * ground : size.h - size.lift, topLeft: size.h * left, topRight: size.h * right }, [size, ground, left, right]);
  // A dry garden is not carried on, unless the page being written is the missing day.
  const joins = garden.health !== 'dry' || garden.days.includes(sprout?.day ?? '');
  const place = garden.days.indexOf(sprout?.day ?? '');
  const sproutAt = place >= 0 ? place : joins ? garden.days.length : 0;
  const total = garden.days.length + (sprout && joins && place < 0 ? 1 : 0);
  const first = Math.max(0, total - MEADOW_SIZE);

  return (
    <>
    {scene && size && plot && <Backdrop scene={scene} w={size.w} h={size.h} ground={plot.ground} />}
    <svg ref={ref} className={`garden meadow ${className}`} data-dry={dry} aria-hidden="true" {...(size && { viewBox: `0 0 ${size.w} ${size.h}` })}>
      {plot && garden.days.slice(first).map((d, k) => {
        const i = first + k;
        return d !== sprout?.day && <Day key={d} day={d} index={i} total={total} plot={plot} feeling={feelings.get(d) ?? null} grown={1} open dry={dry} />;
      })}
      {plot && sprout && <Day key={sprout.day} day={sprout.day} index={sproutAt} total={joins ? total : 1} plot={plot} feeling={sprout.feeling} grown={sprout.grown} open={sprout.open ?? false} fresh />}
      {grass && size && plot && <Grass seed="meadow" w={size.w} h={size.h} ground={plot.ground} lawn={!ground} />}
    </svg>
    </>
  );
}

interface DayProps { day: string; index: number; total: number; plot: Plot; feeling: FeelingId | null; grown: number; open: boolean; fresh?: boolean; dry?: boolean }
const Day = memo(function Day({ day, index, total, plot, feeling, grown, open, fresh = false, dry = false }: DayProps) {
  const plant = useMemo(() => plantDay(day, index, total, plot), [day, index, total, plot]);
  const [ready, setReady] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(id); }, []);
  // Plants near an edge wilt inwards, so none falls off the screen.
  const side = plant.root / plot.w;
  const leansLeft = side > 0.7 || (side > 0.3 && index % 2 === 1);
  // Older plants are already there when the page opens. Only the new one is seen growing.
  const up = fresh && !ready ? 0 : grown;
  return (
    <g className={fresh ? 'day fresh' : `day ${leansLeft ? 'left' : 'right'}`} style={{ transformOrigin: `${plant.root}px ${plot.ground}px` }}>
      <g data-sway={swayOf(plant)} data-perch={open && feeling && !dry ? plant.r : undefined}>
      <Stem plant={plant} up={up} />
      <Head plant={plant} kind={feeling && FLOWER_OF[feeling]} bud={up >= 0.98 && !open} open={open && (ready || !fresh)} />
      </g>
    </g>
  );
});
