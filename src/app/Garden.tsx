import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { BUD, FLOWER_OF, LEAF, LEAF_VEIN, SEPAL, flower, plantGarden, type FlowerKind, swayOf, type Plant, type Role } from '../lib/garden';
import type { FeelingId } from '../lib/content';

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
export function FlowerIcon({ kind }: { kind: FlowerKind }) {
  return <svg className="flower-icon" viewBox="-54 -54 108 108" aria-hidden="true"><g data-sway="0 0 0 0"><Flower kind={kind} /></g></svg>;
}

interface Props {
  seed: string;
  feeling: FeelingId | null;
  /** 0 to 1: how far the stems have grown. */
  grown: number;
  open: (role: Role) => boolean;
  /** Announced to screen readers. Left out when the garden is only decoration. */
  label?: string;
  /** When given, the stems grow out of the first line of this text. */
  words?: RefObject<HTMLElement | null>;
}

interface Size { w: number; h: number; top: number; roots: [number, number][] }

export function Garden({ seed, feeling, grown, open, label, words }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<Size>();

  useLayoutEffect(() => {
    const svg = ref.current!, hero = svg.parentElement!;
    const measure = () => {
      const box = svg.getBoundingClientRect();
      if (!box.width) return;
      const heading = hero.querySelector('h1')?.getBoundingClientRect();
      const text = words?.current;
      const roots = text ? lettersOf(text, box) : [];
      if (!roots.length) for (let i = 0; i < 7; i++) roots.push([box.width * (0.36 + i * 0.1), box.height + 6]);
      setSize({ w: box.width, h: box.height, top: text && heading ? heading.bottom - box.top : 0, roots });
    };
    measure();
    void document.fonts.ready.then(() => svg.isConnected && measure());
    const watch = new ResizeObserver(measure);
    watch.observe(hero);
    return () => watch.disconnect();
  }, [words]);

  const plants = useMemo(() => {
    if (!size) return [];
    const { w, h, top, roots } = size;
    const low = Math.min(...roots.map((r) => r[1]));
    const box = words
      ? { x: w * 0.09, y: top + 34, w: w * 0.82, h: Math.max(120, low - top - 60) }
      : { x: w * 0.42, y: h * 0.17, w: w * 0.54, h: h * 0.66 };
    return plantGarden(seed, box, roots);
  }, [size, seed, words]);

  // Flowers that are already open on arrival should still be seen opening.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!plants.length) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setReady(true)));
    return () => cancelAnimationFrame(id);
  }, [plants.length]);
  const up = ready ? grown : 0;

  return (
    <svg ref={ref} className="garden" {...(size && { viewBox: `0 0 ${size.w} ${size.h}` })} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {plants.map((p, i) => <g key={i} className={`wait-${i}`} data-sway={swayOf(p)}><Stem plant={p} up={up} /></g>)}
      {/* Flowers go last, so no leaf crosses a flower's face. */}
      {plants.map((p, i) => (
        <g key={`f${i}`} className={`wait-${i}`} data-sway={swayOf(p)}>
          <Head plant={p} kind={p.role === 'line' || p.role === 'glory' ? feeling && FLOWER_OF[feeling] : 'rose'} bud={up >= 0.98 && !open(p.role)} open={ready && open(p.role)} />
        </g>
      ))}
    </svg>
  );
}

/** Points inside the letters of the first line of text, for stems to grow from. */
function lettersOf(el: HTMLElement, box: DOMRect): [number, number][] {
  const node = el.firstChild;
  if (!node?.textContent) return [];
  const range = document.createRange(), found: [number, number][] = [];
  let first: number | undefined;
  for (let i = 0; i < node.textContent.length; i++) {
    range.setStart(node, i); range.setEnd(node, i + 1);
    const r = range.getBoundingClientRect();
    if (!r.width || node.textContent[i] === ' ') continue;
    first ??= r.top;
    if (r.top > first + r.height / 2) break;
    found.push([r.left - box.left + r.width / 2, r.top - box.top + r.height * 0.55]);
  }
  const step = Math.max(1, Math.floor(found.length / 7));
  return found.filter((_, i) => i % step === 0);
}
