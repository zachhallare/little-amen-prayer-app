import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { BUD, FLOWER_OF, LEAF, LEAF_VEIN, SEPAL, flower, grassHeight, growGrass, plantGarden, type FlowerKind, swayOf, type Plant, type Role } from '../lib/garden';
import { flock, startButterflies } from '../lib/butterfly';
import type { FeelingId } from '../lib/content';
import type { SceneId } from '../lib/scenes';
import { Backdrop } from './Scene';

export const Flower = memo(function Flower({ kind }: { kind: FlowerKind }) {
  return <g className={`flower f-${kind}`}>{flower(kind).map((s, i) => <path key={i} d={s.d} className={s.c} />)}</g>;
});

/** A stem with its leaves, drawn as far as `up` (0 to 1). */
export function Stem({ plant, up }: { plant: Plant; up: number }) {
  return (
    <>
      <path className="stem" d={plant.stem} pathLength={1} style={{ strokeDashoffset: 1 - up }} />
      {plant.leaves.map((l, k) => (
        <g key={k} transform={`translate(${l.x} ${l.y}) rotate(${l.angle}) scale(${l.size})`}>
          <g className="leaf" data-on={up >= l.at}><path d={LEAF} /><path d={LEAF_VEIN} className="vein" /></g>
        </g>
      ))}
    </>
  );
}

/** The bud and the flower that opens from it. */
export function Head({ plant, kind, bud, open }: { plant: Plant; kind: FlowerKind | null; bud: boolean; open: boolean }) {
  return (
    <g transform={`translate(${plant.x} ${plant.y}) rotate(${plant.turn}) scale(${plant.r / 50})`}>
      <g className={`bud f-${kind ?? 'none'}`} data-on={bud}><path d={BUD} className="a" /><path d={SEPAL} className="sepal" /></g>
      <g className="bloom" data-on={open}>{kind && <Flower kind={kind} />}</g>
    </g>
  );
}
/** `edged` draws a dark line around the whole flower, so a pale one still shows on white. */
export function FlowerIcon({ kind, edged = false }: { kind: FlowerKind; edged?: boolean }) {
  return (
    <svg className="flower-icon" viewBox="-54 -54 108 108" aria-hidden="true">
      <g data-sway="0 0 0 0">
        {edged && <g className="edge">{flower(kind).map((s, i) => s.c !== 'l' && <path key={i} d={s.d} />)}</g>}
        <Flower kind={kind} />
      </g>
    </svg>
  );
}

/** Short grass along the ground. Without a lawn, the blades stand in whatever is drawn behind them. */
export const Grass = memo(function Grass({ seed, w, h, ground, lawn = true }: { seed: string; w: number; h: number; ground: number; lawn?: boolean }) {
  const tufts = useMemo(() => growGrass(seed, 0, w, ground, grassHeight(h)), [seed, w, h, ground]);
  return (
    <g className="grass">
      {tufts.map((t, i) => <path key={i} className={t.row} d={t.d} data-sway={t.sway} />)}
      {lawn && <path className="front" d={`M0 ${ground}H${w}V${h}H0Z`} />}
    </g>
  );
});

/** How far the ground sits above the bottom edge. Each page sets it in rem with --ground. */
export function groundLift(garden: Element): number {
  return (parseFloat(getComputedStyle(garden).getPropertyValue('--ground')) || 1) * parseFloat(getComputedStyle(document.documentElement).fontSize);
}

interface Props {
  seed: string;
  feeling: FeelingId | null;
  /** 0 to 1: how far the stems have grown. */
  grown: number;
  open: (role: Role) => boolean;
  /** Announced to screen readers. Left out when the garden is only decoration. */
  label?: string;
  /** When given, the garden stands above this text, so no stem reaches the words. */
  words?: RefObject<HTMLElement | null>;
  /** Only a finished page has one. */
  scene?: SceneId;
}

interface Size { w: number; h: number; top: number; ground: number }

export function Garden({ seed, feeling, grown, open, label, words, scene }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<Size>();

  useLayoutEffect(() => {
    const svg = ref.current!, hero = svg.parentElement!;
    let watched: Element | undefined;
    const measure = () => {
      const box = svg.getBoundingClientRect();
      if (!box.width) return;
      // The words can grow while the page keeps its height. They are placed after the garden, so they are not there at the very first look.
      if (words?.current && !watched) watch.observe(watched = words.current);
      const heading = hero.querySelector('h1')?.getBoundingClientRect();
      const text = words?.current;
      const ground = text ? text.getBoundingClientRect().top - box.top + parseFloat(getComputedStyle(text).paddingTop) - 14 : box.height - groundLift(svg);
      setSize({ w: box.width, h: box.height, top: text && heading ? heading.bottom - box.top : 0, ground });
    };
    const watch = new ResizeObserver(measure);
    measure();
    void document.fonts.ready.then(() => svg.isConnected && measure());
    watch.observe(hero);
    return () => watch.disconnect();
  }, [words]);

  const plants = useMemo(() => {
    if (!size) return [];
    const { w, h, top, ground } = size;
    // The top flower leaves room for the date above it.
    const tall = Math.max(120, ground - top - 40), first = top + 16 + Math.min(w * 0.82, tall * 1.15) * 0.09 - tall * 0.02;
    const box = words
      ? { x: w * 0.09, y: first, w: w * 0.82, h: Math.max(120, ground - 6 - first) }
      : { x: w * 0.42, y: h * 0.17, w: w * 0.54, h: h * 0.66 };
    const roots = Array.from({ length: 7 }, (_, i): [number, number] => [w * (words ? 0.14 + i * 0.12 : 0.36 + i * 0.1), ground + 4]);
    return plantGarden(seed, box, roots);
  }, [size, seed, words]);

  // Flowers that are already open on arrival should still be seen opening.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!plants.length) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setReady(true)));
    return () => cancelAnimationFrame(id);
  }, [plants.length]);
  // Butterflies come only to a finished page, never while someone prays.
  const finished = Boolean(words) && plants.length > 0;
  const wings = scene === 'blue' || scene === 'white' ? scene : undefined;
  useEffect(() => (finished ? startButterflies(ref.current!, wings && flock(wings)) : undefined), [finished, wings]);
  const up = ready ? grown : 0;

  return (
    <>
    {scene && size && <Backdrop scene={scene} w={size.w} h={size.h} ground={size.ground} words={size.top} />}
    <svg ref={ref} className="garden" {...(size && { viewBox: `0 0 ${size.w} ${size.h}` })} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {plants.map((p, i) => <g key={i} className={`wait-${i}`} data-sway={swayOf(p)}><Stem plant={p} up={up} /></g>)}
      {size && <Grass seed={seed} w={size.w} h={size.h} ground={size.ground} />}
      {/* Flowers go last, so no leaf crosses a flower's face. */}
      {plants.map((p, i) => (
        <g key={`f${i}`} className={`wait-${i}`} data-sway={swayOf(p)} data-perch={open(p.role) ? p.r : undefined}>
          <Head plant={p} kind={p.role === 'line' || p.role === 'glory' ? feeling && FLOWER_OF[feeling] : 'rose'} bud={up >= 0.98 && !open(p.role)} open={ready && open(p.role)} />
        </g>
      ))}
    </svg>
    </>
  );
}
