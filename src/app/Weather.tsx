import { memo, useMemo } from 'react';
import type { Area } from '../lib/butterfly';
import { BOW, bankOf, bowOf, dropsOf, stormOf } from '../lib/weather';
import type { Rain as Kind } from '../lib/streak';
import type { paintSky } from '../lib/backgrounds';

/** The weather over a background. Left out, the sky is clear. */
export interface Weather {
  rain?: Kind | undefined;
  /** Whether the rain has stopped. Left out, it goes on, and nothing waits behind it. */
  over?: boolean;
  /** Whether the rainbow is out. Left out, there is none. */
  bow?: boolean | undefined;
}
interface Place { w: number; h: number; ground: number }
type Sky = ReturnType<typeof paintSky>;

export const Bands = ({ sky }: { sky: Sky }) => <>{sky.bands.map((d, i) => <path key={i} className={`s${i + 2}`} d={d} />)}</>;
export const Hills = ({ sky }: { sky: Sky }) => <>{sky.hills.map((d, i) => <path key={d} className={i ? 'near-hill' : 'far-hill'} d={d} />)}</>;

/**
 * The whole sky while it rains: the background under a grey veil, clouds over its top, and the drops. It is a picture of its own in front
 * of the clear sky, so when the rain stops it only has to fade. The drops, the glow and the bolt are layers that are moved or faded.
 */
export const Rain = memo(function Rain({ rain, sky, w, h, ground, words, over = false }: Place & { rain: Kind; sky: Sky; words: Area[]; over?: boolean }) {
  const { bank, drops, storm } = useMemo(() => ({ bank: bankOf(w, ground, rain), drops: dropsOf(w, ground, rain), storm: rain === 'storm' ? stormOf(w, ground, words) : undefined }), [rain, w, ground, words]);
  const view = `0 0 ${w} ${h}`, veil = `M0 0H${w}V${h}H0Z`;
  return (
    <div className="sky rain" data-rain={rain} data-over={over || undefined} aria-hidden="true">
      <svg viewBox={view}>
        <path className="air" d={veil} /><Bands sky={sky} />
        {!storm && <Hills sky={sky} />}
        <path className="veil" d={veil} />
        {bank.map((row, i) => <path key={i} className={i ? 'near-bank' : 'far-bank'} d={row.d} />)}
      </svg>
      {storm && (
        <>
          <svg className="glow" viewBox={view}>{storm.glow.map((d) => <path key={d} d={d} />)}</svg>
          <svg className="bolt" viewBox={view}><path d={storm.bolt} /></svg>
          {/* The far cloud and the hills stand in front of the glow. */}
          <svg viewBox={view}><path className="far-bank" d={storm.cloud} /><Hills sky={sky} /><g className="veil">{sky.hills.map((d) => <path key={d} d={d} />)}</g></svg>
        </>
      )}
      {drops.map((layer, i) => (
        <svg key={i} className={`drops drops-${i}`} viewBox={`0 0 ${layer.width} ${layer.height}`}
          style={{ top: ground - layer.height, width: layer.width, height: layer.height, ['--lean' as string]: `${-layer.lean}px` }}><path d={layer.d} strokeWidth={layer.size} /></svg>
      ))}
    </div>
  );
});

/** A rainbow in flat colors, between the sky and the hills. */
export const Rainbow = memo(function Rainbow({ w, h, ground, words, out }: Place & { words: Area[]; out: boolean }) {
  const bow = useMemo(() => bowOf(w, ground, words), [w, ground, words]);
  return (
    <svg className="sky bow" data-out={out} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {BOW.map((color, i) => { const r = bow.r - i * bow.band; return <path key={color} stroke={color} strokeWidth={bow.band + 0.4} d={`M${bow.x - r} ${bow.y}A${r} ${r} 0 0 1 ${bow.x + r} ${bow.y}`} />; })}
    </svg>
  );
});
