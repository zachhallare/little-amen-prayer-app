import { memo, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Area } from '../lib/butterfly';
import { swayOf, type FlowerKind, type Plant } from '../lib/garden';
import { CHOICES, SNOW_STEP, auroraOf, chooseBackground, chosenBackground, cloudsOf, flakesOf, paintSky, shown, starsOf, type Background, type Choice } from '../lib/backgrounds';
import { Flower, Stem } from './Garden';
import { report } from './errors';

/** Trouble with a background must never stand between someone and their page, so it simply follows the clock then. */
export const lookUpChoice = (): Promise<Choice> => chosenBackground().catch((error) => { report(error); return 'time'; });

/** Draws the page again when the hour changes, and when someone comes back to it, because the time of day may have moved on. */
function useHour() {
  const [, again] = useState(0);
  useEffect(() => {
    let timer = 0;
    const wait = () => { const now = new Date(); timer = window.setTimeout(look, 3_600_000 - (now.getMinutes() * 60 + now.getSeconds()) * 1000); };
    const look = () => { clearTimeout(timer); again((n) => n + 1); wait(); };
    const back = () => { if (document.visibilityState === 'visible') look(); };
    wait();
    document.addEventListener('visibilitychange', back);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', back); };
  }, []);
}

export function useBackground() {
  const [choice, setChoice] = useState<Choice>('time');
  useHour();
  const choose = useCallback((id: Choice) => { setChoice(id); chooseBackground(id).catch(report); }, []);
  return { choice, background: shown(choice, new Date()), setChoice, choose };
}

/** The bar above an installed app takes the color of the sky while one is shown, and gets its own color back afterwards. */
export function useBar(background: Background | undefined) {
  useEffect(() => {
    const hero = background && document.querySelector('.hero');
    if (!hero) return;
    const sky = getComputedStyle(hero).getPropertyValue('--green').trim();
    const bars = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((bar) => [bar, bar.content] as const);
    for (const [bar] of bars) bar.content = sky;
    return () => { for (const [bar, was] of bars) bar.content = was; };
  }, [background]);
}

interface Place { w: number; h: number; ground: number }
const NO_WORDS: Area[] = [];

/**
 * Everything behind the flowers. It stands still while the garden is dragged. Clouds, snow, stars and northern lights are layers
 * of their own that are only moved or faded, so nothing is drawn again while they do.
 */
export const Backdrop = memo(function Backdrop({ background, w, h, ground, words = NO_WORDS }: Place & { background: Background; /** Every line of text in front of the sky. */ words?: Area[] | undefined }) {
  const sky = useMemo(() => paintSky(w, ground), [w, ground]);
  const stars = useMemo(() => (background === 'night' || background === 'lights' ? starsOf(w, ground, words) : []), [background, w, ground, words]);
  return (
    <>
      <svg key={background} className="sky" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <Land sky={sky} />
        {/* Under the northern lights the stars stand still, so only the lights move. */}
        {background === 'lights' && <Stars stars={stars} />}
      </svg>
      {background === 'night' && [0, 1, 2].map((g) => (
        <svg key={g} className={`sky glimmer-${g}`} viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><Stars stars={stars.filter((s) => s.group === g)} /></svg>
      ))}
      {background === 'sunny' && <Clouds w={w} ground={ground} words={words} />}
      {background === 'snow' && <Snowfall w={w} ground={ground} />}
      {background === 'lights' && <Aurora w={w} ground={ground} />}
    </>
  );
});
type Sky = Omit<Place, 'h'>;
const Land = ({ sky }: { sky: ReturnType<typeof paintSky> }) => <>{sky.bands.map((d, i) => <path key={i} className={`s${i + 2}`} d={d} />)}{sky.hills.map((d, i) => <path key={d} className={i ? 'near-hill' : 'far-hill'} d={d} />)}</>;
const Stars = ({ stars, size = 1 }: { stars: ReturnType<typeof starsOf>; size?: number }) => <g className="stars">{stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r * size} />)}</g>;

/** Pixels a second. The high row is further away, so it is slower. */
const DRIFT = { high: 3.5, low: 6 };
function Clouds({ w, ground, words }: Sky & { words: Area[] }) {
  const rows = useMemo(() => cloudsOf(w, ground, words), [w, ground, words]);
  return rows.map((row) => (
    <svg key={row.kind} className={`sky clouds ${row.kind}`} viewBox={`0 0 ${row.width} ${row.height}`} aria-hidden="true"
      style={{ top: row.top, width: row.width, height: row.height, animationDuration: `${Math.round(row.period / DRIFT[row.kind])}s`, ['--by' as string]: `${-row.period}px` }}><path d={row.d} /></svg>
  ));
}

function Snowfall({ w, ground }: Sky) {
  const layers = useMemo(() => flakesOf(w, ground), [w, ground]);
  return layers.map((layer, i) => (
    <div key={i} className={`sky wind-${i}`} style={{ height: ground }} aria-hidden="true">
      <svg className="snow" viewBox={`0 0 ${w} ${layer.height}`} style={{ top: -SNOW_STEP, width: w, height: layer.height }}><path d={layer.d} strokeWidth={layer.size} /></svg>
    </div>
  ));
}

function Aurora({ w, ground }: Sky) {
  const veils = useMemo(() => auroraOf(w, ground), [w, ground]), high = ground * 0.8;
  return veils.map((veil, i) => (
    <svg key={i} className={`sky veil-${i}`} viewBox={`${-w * 0.08} 0 ${w * 1.16} ${high}`} style={{ left: -w * 0.08, width: w * 1.16, height: high }} aria-hidden="true"><Curtain veil={veil} /></svg>
  ));
}
const Curtain = ({ veil }: { veil: ReturnType<typeof auroraOf>[number] }) => <>{veil.folds.map((d, i) => <path key={i} className="fold" d={d} />)}<path className="rim" d={veil.rim} /></>;

/** A background in small, with the person's latest flower in it. */
const W = 84, H = 60, GROUND = 50;
const PLANT: Plant = { role: 'line', stem: `M58 ${GROUND + 2}C58 42 56 34 57 25`, x: 57, y: 23, r: 11, turn: 8, leaves: [{ x: 57.5, y: 41, at: 0, size: 0.11, angle: -28 }, { x: 57, y: 36, at: 0, size: 0.1, angle: 208 }] };
const SKY = paintSky(W, GROUND), STARS = starsOf(W, GROUND), CLOUDS = cloudsOf(W, GROUND), VEILS = auroraOf(W, GROUND);
const FLAKES = 'M9 9h0M20 24h0M31 6h0M35 33h0M45 15h0M72 9h0M78 29h0M13 38h0M70 39h0M43 3h0M26 15h0M5 26h0M64 4h0';
function Scene({ id }: { id: Background }) {
  return (
    <>
      <path className="air" d={`M0 0H${W}V${H}H0Z`} />
      <Land sky={SKY} />
      {(id === 'night' || id === 'lights') && <Stars stars={STARS} size={1.3} />}
      {id === 'lights' && VEILS.map((veil, i) => <Curtain key={i} veil={veil} />)}
      {id === 'sunny' && CLOUDS.map((row) => <path key={row.kind} className={`cloud ${row.kind}`} transform={`translate(0 ${row.top})`} d={row.d} />)}
      {id === 'snow' && <path className="flakes" strokeWidth="1.8" d={FLAKES} />}
    </>
  );
}
const TURF = `M0 ${GROUND + 1}Q${W / 2} ${GROUND - 2} ${W} ${GROUND + 1}V${H}H0Z`;
/** The four times of day side by side, from morning to night. */
const DAY = ['dawn', 'sunny', 'dusk', 'night'] as const, PART = W / DAY.length;
function View({ id, flower }: { id: Choice; flower: FlowerKind }) {
  const each = (draw: (part: Background) => ReactNode) => (id === 'time' ? DAY.map((part, i) => (
    <svg key={part} data-sky={part} x={i * PART} width={PART + 0.3} height={H} viewBox={`${i * PART} 0 ${PART + 0.3} ${H}`}>{draw(part)}</svg>
  )) : draw(id));
  return (
    <svg className="view" data-sky={id} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {each((part) => <Scene id={part} />)}
      <g data-sway={swayOf(PLANT)}>
        <Stem plant={PLANT} up={1} />
        <g transform={`translate(${PLANT.x} ${PLANT.y}) rotate(${PLANT.turn}) scale(${PLANT.r / 50})`}><Flower kind={flower} /></g>
      </g>
      {each(() => <path className="lawn" d={TURF} />)}
    </svg>
  );
}

export function BackgroundPicker({ choice, flower, onChoose }: { choice: Choice; flower: FlowerKind; onChoose: (id: Choice) => void }) {
  return (
    <fieldset className="views">
      <legend>Background</legend>
      <div>
        {CHOICES.map((c) => (
          <label key={c.id}>
            <input type="radio" name="background" checked={choice === c.id} onChange={() => onChoose(c.id)} />
            <View id={c.id} flower={flower} />
            <span>{c.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
