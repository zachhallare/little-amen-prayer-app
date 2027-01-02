import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FeelingId } from '../lib/content';
import type { Entry } from '../lib/db';
import { FLOWER_NAME, type Bed } from '../lib/garden';
import { placeOf } from '../lib/glide';
import { gust } from '../lib/breeze';
import type { Background } from '../lib/backgrounds';
import { gardenLine, type GardenState, type Rain } from '../lib/streak';
import { Heading } from './Journal';
import { GardenLine, Meadow } from './Meadow';

const GROUND = 0.8;
/** When each part starts, in milliseconds: water, then light, then growth, then the words. */
const STARTS = [300, 3700, 4200, 5700];
/** The same on a day when it rained: the rain stops, then the rainbow, growth and the words. And once it has stopped already. */
const AFTER_RAIN = [900, 1800, 2600, 4100], DRY = [0, 0, 500, 2000];

/**
 * After Amen: the garden is watered, the sky brightens, and the new flower grows. The page is already saved by now.
 * On a day when it rained, the rain did the watering. It stops, and the background comes back with a rainbow.
 */
export function Growing({ entry, today, garden, first, feelings, rain, rained, background, next, onNext }: { entry: Entry; today: string; garden: GardenState; first: boolean; feelings: Map<string, FeelingId | null>; /** What fell until now. */ rain: Rain | undefined; /** Whether rain stopped today, with this page or an earlier one. */ rained: boolean; background: Background; next: string; onNext: () => void }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [part, setPart] = useState(calm ? 4 : 0);
  useEffect(() => {
    if (calm) return;
    const timers = (rain ? AFTER_RAIN : rained ? DRY : STARTS).map((ms, i) => setTimeout(() => setPart(i + 1), ms));
    return () => timers.forEach(clearTimeout);
  }, [calm, rain, rained]);

  useEffect(() => { if (part === 4) gust(); }, [part]);
  const falling = part === 0 ? rain : undefined, bow = part >= 2;
  const weather = useMemo(() => (rained ? { rain: part < 4 ? rain : undefined, over: !falling, bow } : undefined), [rained, rain, part, falling, bow]);

  const day = entry.entry_date;
  const words = first ? 'Your garden has begun.' : <>{FLOWER_NAME[entry.feeling_id!]} joined your garden. <span className="tally"><GardenLine>{gardenLine(garden, today)}</GardenLine></span></>;

  return (
    <main className="scene" data-part={part} {...(rained && { 'data-sky': background, 'data-rain': falling })}>
      {!rained && <Sky />}
      <Meadow days={garden.days} feelings={feelings} ground={GROUND} top={0.42} background={rained ? background : undefined} weather={weather} sprout={{ day, feeling: entry.feeling_id, grown: part >= 3 ? 1 : 0, open: part >= 3 }}>
        {(bed, { w }, h) => !rained && <Can bed={bed} w={w} h={h} />}
      </Meadow>
      <div className="scene-words">
        <Heading>Amen.</Heading>
        {/* The same words hold their place from the start, so the flowers keep clear of them. */}
        <div><p className="room" aria-hidden="true">{words}</p><p role="status">{part >= 4 && words}</p></div>
      </div>
      <button className="button" type="button" onClick={onNext}>{part >= 4 ? next : 'Skip'}</button>
    </main>
  );
}

export function useBox() {
  const ref = useRef<SVGSVGElement>(null);
  const [box, setBox] = useState<{ w: number; h: number }>();
  useLayoutEffect(() => {
    const measure = () => { const b = ref.current!.getBoundingClientRect(); setBox({ w: b.width, h: b.height }); };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }, []);
  return { ref, box };
}

function Sky() {
  const { ref, box } = useBox();
  return (
    <svg ref={ref} className="garden" aria-hidden="true" {...(box && { viewBox: `0 0 ${box.w} ${box.h}` })}>
      {box && (() => {
        const { w, h } = box, y = h * GROUND;
        return (
          <>
            <path className="hill" d={`M0 ${y - h * 0.07}C${w * 0.3} ${y - h * 0.15} ${w * 0.55} ${y - h * 0.01} ${w} ${y - h * 0.1}V${h}H0Z`} />
            <path className="soil" d={`M0 ${y + 4}C${w * 0.3} ${y - 14} ${w * 0.7} ${y - 12} ${w} ${y + 2}V${h}H0Z`} />
          </>
        );
      })()}
    </svg>
  );
}

/** The can crosses the garden in this time, after a moment to arrive and tip. It matches `sweep` in the styles. */
const TIP = 750, CROSS = 2400, DROPS = 96;
/** Where the can is along its path (0 to 1), so each drop falls from the spout and not from where the can started. */
const along = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;

/** It waters the plants in sight, from the first to the last, the new one included. */
const Can = memo(function Can({ bed, w, h }: { bed: Bed; w: number; h: number }) {
  const y = h * 0.36, size = Math.min(1.5, Math.max(1, w / 480));
  const stands = bed.plants.map((p) => (bed.wide ? placeOf(p.x, bed.rest, bed.length, w) : p.x)).filter((x) => x > 0 && x < w);
  const from = Math.max(20, Math.min(...stands) - 110), to = Math.min(w - 24, Math.max(...stands) + 110);
  return (
    <svg className="garden" aria-hidden="true" viewBox={`0 0 ${w} ${h}`}>
      {Array.from({ length: DROPS }, (_, i) => {
        const t = i / (DROPS - 1), x = from + (to - from) * along(t) + (5 + (((i * 7) % 18) - 9) * 0.9) * size;
        return (
          <g key={i} transform={`translate(${x.toFixed(1)} ${(y + 8 * size).toFixed(1)}) scale(${size})`}>
            <path className="drop" style={{ animationDelay: `${Math.round(TIP + t * CROSS)}ms`, ['--fall' as string]: `${((h * GROUND - y) / size - 22).toFixed(1)}px` }} d="M0 0q-3.4 7 0 9q3.4 -2 0 -9Z" />
          </g>
        );
      })}
      <g className="sweep" style={{ ['--from' as string]: `${from.toFixed(1)}px`, ['--to' as string]: `${to.toFixed(1)}px` }}>
        <g transform={`translate(0 ${y}) scale(${size})`}>
          <g className="can">
            <g className="tilt">
              <path className="can-line" d="M-88 -22C-128 -30 -126 34 -90 26" />
              <path className="can-line" d="M-84 -28C-82 -62 -46 -62 -44 -28" />
              <path className="can-dark" d="M-42 26L-4 -22L-13 -32L-42 -4Z" />
              <path className="can-body" d="M-90 -28H-38L-33 34Q-64 41 -95 34Z" />
              <path className="can-dark" d="M-92.5 6L-35.5 6L-34.7 15L-93.4 15Z" />
              <path className="can-body" d="M-14 -36L6 -20Q8 -34 -1 -42Q-9 -44 -14 -36Z" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
});
