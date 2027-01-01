import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { WING, BODY } from '../lib/butterfly';
import { swayOf, type FlowerKind, type Plant } from '../lib/garden';
import { RAIN_STEP, SCENES, chooseScene, keepScenes, nextScene, paintSky, rainOf, sceneOf, starsOf, type SceneId, type Scenes } from '../lib/scenes';
import { Flower, Stem } from './Garden';
import { Bud } from './Month';
import { report } from './errors';

const GREEN: Scenes = { open: ['green'], chosen: 'green' };
/** Trouble with a scene must never stand between someone and their page, so the garden is simply green then. */
export const lookUpScenes = (days: number): Promise<Scenes> => keepScenes(days).catch((error) => { report(error); return GREEN; });

export function useScenes(days: number, ready: boolean) {
  const [scenes, setScenes] = useState(GREEN);
  useEffect(() => {
    if (!ready) return;
    let here = true;
    void lookUpScenes(days).then((found) => { if (here) setScenes(found); });
    return () => { here = false; };
  }, [days, ready]);
  const choose = useCallback((id: SceneId) => { setScenes((s) => ({ ...s, chosen: id })); chooseScene(id).catch(report); }, []);
  return { scenes, setScenes, choose };
}

interface Place { w: number; h: number; ground: number }

/** Everything behind the flowers. Rain and stars are layers of their own, so the garden in front is not redrawn while they move. */
export const Backdrop = memo(function Backdrop({ scene, w, h, ground, words = 0 }: Place & { scene: SceneId; words?: number }) {
  const sky = useMemo(() => paintSky(w, ground), [w, ground]);
  const stars = useMemo(() => (scene === 'night' ? starsOf(w, ground, words) : []), [scene, w, ground, words]);
  const rain = useMemo(() => (scene === 'rain' ? rainOf(w, h) : undefined), [scene, w, h]);
  if (!sceneOf(scene).painted) return null;
  const box = `0 0 ${w} ${h}`;
  return (
    <>
      <svg key={scene} className="sky" viewBox={box} aria-hidden="true"><Land sky={sky} /></svg>
      {stars.length > 0 && [0, 1, 2].map((g) => (
        <svg key={g} className={`sky stars glimmer-${g}`} viewBox={box} aria-hidden="true">{stars.filter((s) => s.group === g).map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} />)}</svg>
      ))}
      {rain && (['far', 'near'] as const).map((row) => (
        <svg key={row} className={`sky rain ${row}`} viewBox={`0 0 ${w} ${h + RAIN_STEP}`} width={w} height={h + RAIN_STEP} aria-hidden="true"><path d={rain[row]} /></svg>
      ))}
    </>
  );
});
const Land = ({ sky }: { sky: ReturnType<typeof paintSky> }) => <>{sky.bands.map((d, i) => <path key={i} className={`s${i + 2}`} d={d} />)}{sky.hills.map((d, i) => <path key={d} className={i ? 'near-hill' : 'far-hill'} d={d} />)}</>;

/** A scene in small, with the person's latest flower in it. */
const W = 84, H = 60, GROUND = 50;
const PLANT: Plant = { role: 'line', stem: `M58 ${GROUND + 2}C58 42 56 34 57 25`, x: 57, y: 23, r: 11, turn: 8, leaves: [{ x: 57.5, y: 41, at: 0, size: 0.11, angle: -28 }, { x: 57, y: 36, at: 0, size: 0.1, angle: 208 }] };
const SKY = paintSky(W, GROUND), STARS = starsOf(W, GROUND);
const DROPS = 'M9 8v6M20 23v7M31 5v6M35 33v6M46 14v6M72 9v7M77 30v6M14 38v6M68 41v5M43 2v4';
function View({ id, flower }: { id: SceneId; flower: FlowerKind }) {
  return (
    <svg className="view" data-scene={id} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {sceneOf(id).painted && <Land sky={SKY} />}
      {id === 'night' && <g className="stars">{STARS.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r * 1.3} />)}</g>}
      {id === 'rain' && <g className="rain near"><path d={DROPS} /></g>}
      <g data-sway={swayOf(PLANT)}>
        <Stem plant={PLANT} up={1} />
        <g transform={`translate(${PLANT.x} ${PLANT.y}) rotate(${PLANT.turn}) scale(${PLANT.r / 50})`}><Flower kind={flower} /></g>
      </g>
      <path className="lawn" d={`M0 ${GROUND + 1}Q${W / 2} ${GROUND - 2} ${W} ${GROUND + 1}V${H}H0Z`} />
      {(id === 'blue' || id === 'white') && [[24, 20, -24, 0.62], [36, 38, 32, 0.46]].map(([x, y, turn, size]) => (
        <g key={x} className={`butterfly ${id}`} transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>
          <g dangerouslySetInnerHTML={{ __html: `${WING}<g transform="scale(-1 1)">${WING}</g><g class="torso">${BODY}</g>` }} />
        </g>
      ))}
    </svg>
  );
}

/** The scenes that are open, and a quiet word about the next one. */
export function ScenePicker({ scenes, days, flower, onChoose }: { scenes: Scenes; days: number; flower: FlowerKind; onChoose: (id: SceneId) => void }) {
  const coming = nextScene(scenes.open);
  return (
    <>
      {scenes.open.length > 1 && (
        <fieldset className="views">
          <legend>Garden scene</legend>
          <div>
            {SCENES.filter((s) => scenes.open.includes(s.id)).map((s) => (
              <label key={s.id}>
                <input type="radio" name="scene" checked={scenes.chosen === s.id} onChange={() => onChoose(s.id)} />
                <View id={s.id} flower={flower} />
                <span>{s.name}{s.days > 0 && s.days === days && <em>New</em>}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {coming && <p className="coming"><Bud />{/* In one piece, so it can wrap beside the bud. */}<span>{coming.next} after {coming.days} days of prayer, in a row or not. {days} {days === 1 ? 'day' : 'days'} so far.</span></p>}
    </>
  );
}
