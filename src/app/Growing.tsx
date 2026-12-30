import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FeelingId } from '../lib/content';
import type { Entry } from '../lib/db';
import { FLOWER_NAME, plantDay } from '../lib/garden';
import { gust } from '../lib/breeze';
import { inARow, type GardenState } from '../lib/streak';
import { Heading } from './Journal';
import { Meadow } from './Meadow';

const GROUND = 0.8, TOP: [number, number] = [0.42, 0.42];
/** When each part starts, in milliseconds: water, then sun, then growth, then the words. */
const STARTS = [300, 2700, 3700, 5200];

/** After Amen: the garden is watered, the sun comes out, and the new flower grows. The page is already saved by now. */
export function Growing({ entry, before, garden, feelings, onNext }: { entry: Entry; before: GardenState; garden: GardenState; feelings: Map<string, FeelingId | null>; onNext: () => void }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [part, setPart] = useState(calm ? 4 : 0);
  useEffect(() => {
    if (calm) return;
    const timers = STARTS.map((ms, i) => setTimeout(() => setPart(i + 1), ms));
    return () => timers.forEach(clearTimeout);
  }, [calm]);

  useEffect(() => { if (part === 4) gust(); }, [part]);

  const day = entry.entry_date, count = garden.days.length;
  const revived = before.health === 'dry' && garden.days.includes(before.days.at(-1)!);
  const replaced = before.health === 'dry' && !revived;
  const words = revived ? `Your garden came back. ${inARow(count)}.`
    : count === 1 ? 'Your garden has begun.'
    : `${inARow(count)}. ${FLOWER_NAME[entry.feeling_id!]} joined your garden.`;

  return (
    <main className="scene" data-part={part}>
      <Sky day={day} garden={garden} />
      {replaced && <Meadow garden={before} feelings={feelings} className="old" ground={GROUND} top={TOP} />}
      <Meadow garden={garden} feelings={feelings} dry={revived && part < 2} ground={GROUND} top={TOP}
        sprout={{ day, feeling: entry.feeling_id, grown: part >= 3 ? 1 : 0, open: part >= 3 }} />
      <Can day={day} garden={garden} />
      <div className="scene-words">
        <Heading>Amen.</Heading>
        <p role="status">{part >= 4 ? words : ''}</p>
      </div>
      <button className="button" type="button" onClick={onNext}>{part >= 4 ? "See today's page" : 'Skip'}</button>
    </main>
  );
}

function useBox() {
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

/** Where the new plant stands, so the water falls on it. */
function spot(day: string, garden: GardenState, { w, h }: { w: number; h: number }) {
  return plantDay(day, garden.days.indexOf(day), garden.days.length, { w, ground: h * GROUND, topLeft: h * TOP[0], topRight: h * TOP[1] });
}

function Sky({ day, garden }: { day: string; garden: GardenState }) {
  const { ref, box } = useBox();
  const sunLeft = box && spot(day, garden, box).x > box.w / 2;
  return (
    <svg ref={ref} className="garden" aria-hidden="true" {...(box && { viewBox: `0 0 ${box.w} ${box.h}` })}>
      {box && (() => {
        const { w, h } = box, y = h * GROUND, r = Math.min(w, h) * 0.09;
        return (
          <>
            <g transform={`translate(${w * (sunLeft ? 0.24 : 0.76)} ${h * 0.31})`}>
              <g className="sun">
                <g className="rays">
                  {Array.from({ length: 14 }, (_, i) => <path key={i} transform={`rotate(${(i * 360) / 14})`} d={`M${-r * 0.09} ${-r * 1.3}L0 ${-r * (i % 2 ? 1.85 : 2.25)}L${r * 0.09} ${-r * 1.3}Z`} />)}
                </g>
                <circle r={r} />
              </g>
            </g>
            <path className="hill" d={`M0 ${y - h * 0.07}C${w * 0.3} ${y - h * 0.15} ${w * 0.55} ${y - h * 0.01} ${w} ${y - h * 0.1}V${h}H0Z`} />
            <path className="soil" d={`M0 ${y + 4}C${w * 0.3} ${y - 14} ${w * 0.7} ${y - 12} ${w} ${y + 2}V${h}H0Z`} />
          </>
        );
      })()}
    </svg>
  );
}

const DROPS = Array.from({ length: 18 }, (_, i) => ({ x: ((i * 7) % 18) - 9, wait: i }));

function Can({ day, garden }: { day: string; garden: GardenState }) {
  const { ref, box } = useBox();
  return (
    <svg ref={ref} className="garden" aria-hidden="true" {...(box && { viewBox: `0 0 ${box.w} ${box.h}` })}>
      {box && (() => {
        const { w, h } = box, plant = spot(day, garden, box);
        // The can is held on whichever side has room for it.
        const side = plant.root < w / 2 ? -1 : 1, y = h * 0.36, size = Math.min(1.5, Math.max(1, w / 480));
        return (
          <g transform={`translate(${plant.root} ${y}) scale(${side * size} ${size})`}>
            <g className="drops" style={{ ['--fall' as string]: `${(h * GROUND - y) / size - 14}px` }}>
              {DROPS.map((d) => <path key={d.wait} className={`drop drop-${d.wait}`} d={`M${5 + d.x * 0.7} 8q-3.4 7 0 9q3.4 -2 0 -9Z`} />)}
            </g>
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
        );
      })()}
    </svg>
  );
}
