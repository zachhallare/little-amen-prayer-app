import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { BACKGROUNDS } from '../../src/lib/backgrounds';
import { BOW, RAIN_STEP, bankOf, bowOf, dropsOf, mixed, stormOf } from '../../src/lib/weather';

const css = readFileSync('src/styles/global.css', 'utf8');
const sizes = [[320, 380], [390, 340], [1000, 820], [342, 192]] as const;
const RAINS = ['light', 'heavy', 'storm'] as const;
const numbers = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number);

describe('rain', () => {
  const drops = (d: string) => [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+)l(-?[\d.]+) ([\d.]+)/g)].map((m) => m.slice(1).map(Number) as [number, number, number, number]);

  test('covers the whole sky from the first moment to the last', () => {
    for (const rain of RAINS) for (const [w, ground] of sizes) for (const layer of dropsOf(w, ground, rain)) {
      // It falls by one step, and drifts to the left by `lean` meanwhile.
      expect(layer.height).toBeGreaterThanOrEqual(ground + RAIN_STEP);
      expect(layer.width).toBeGreaterThanOrEqual(w + layer.lean);
      const all = drops(layer.d);
      for (let y = 0; y < layer.height - 160; y += 160) for (const [from, to] of [[0, layer.width / 2], [layer.width / 2, layer.width]] as const) {
        expect(all.some(([x, top]) => x >= from && x <= to && top >= y && top <= y + 160), `${rain} ${w} at ${from} ${y}`).toBe(true);
      }
    }
  });
  test('is the same again after one step, so it has no seam', () => {
    for (const rain of RAINS) for (const [w, ground] of sizes) for (const layer of dropsOf(w, ground, rain)) {
      const all = drops(layer.d), first = all.filter(([x, y]) => y < RAIN_STEP && x - layer.lean >= 0);
      expect(first.length).toBeGreaterThan(5);
      for (const [x, y] of first) expect(all.some(([x2, y2]) => Math.abs(x2 - x + layer.lean) < 0.11 && Math.abs(y2 - y - RAIN_STEP) < 0.11), `${x} ${y}`).toBe(true);
      expect(dropsOf(w, ground, rain)).toContainEqual(layer);
    }
  });
  test('gets heavier, and never needs more than two moving layers', () => {
    for (const [w, ground] of sizes) {
      const all = RAINS.map((rain) => dropsOf(w, ground, rain));
      expect(all.every((layers) => layers.length === 2)).toBe(true);
      const count = all.map((layers) => layers.reduce((sum, l) => sum + drops(l.d).length, 0)), long = all.map((layers) => Math.max(...layers.flatMap((l) => drops(l.d).map(([, , , tall]) => tall))));
      for (const list of [count, long]) { expect(list[1]!).toBeGreaterThan(list[0]!); expect(list[2]!).toBeGreaterThan(list[1]!); }
    }
  });
});

describe('rain clouds', () => {
  test('hang lower the longer someone was away, and leave the lower half of the sky open', () => {
    for (const [w, ground] of sizes) {
      const low = RAINS.map((rain) => Math.max(...bankOf(w, ground, rain).map((row) => row.base)));
      expect(low[1]!).toBeGreaterThan(low[0]!);
      expect(low[2]!).toBeGreaterThan(low[1]!);
      expect(low[2]!).toBeLessThan(ground * 0.5);
      for (const rain of RAINS) for (const row of bankOf(w, ground, rain)) expect(numbers(row.d).every(Number.isFinite)).toBe(true);
    }
  });
});

describe('the far-off storm', () => {
  test('stands on the hills, under its own cloud, inside the sky', () => {
    for (const [w, ground] of sizes) {
      const { glow, cloud, bolt } = stormOf(w, ground);
      const points = numbers(bolt), xs = points.filter((_, i) => i % 2 === 0), ys = points.filter((_, i) => i % 2);
      expect(Math.min(...xs)).toBeGreaterThan(0);
      expect(Math.max(...xs)).toBeLessThan(w);
      expect(Math.max(...ys)).toBeGreaterThan(ground * 0.9);
      expect(Math.max(...ys)).toBeLessThanOrEqual(ground);
      expect(Math.min(...ys)).toBeGreaterThan(ground * 0.4); // Small, because it is far away.
      expect(glow.length).toBeGreaterThan(1);
      for (const d of [...glow, cloud]) expect(numbers(d).every(Number.isFinite)).toBe(true);
    }
  });
  test('glows slowly: no quick flash, and a long quiet time in between', () => {
    for (const name of ['glow', 'bolt']) {
      const seconds = Number(css.match(new RegExp(`animation: ${name} ([\\d.]+)s`))![1]);
      const frames = [...css.match(new RegExp(`@keyframes ${name} \\{((?: [^{}]*\\{[^}]*\\})+) \\}`))![1]!.matchAll(/([\d.%, ]+)\{ opacity: ([\d.]+)/g)]
        .flatMap(([, at, opacity]) => at!.split(',').map((p) => [parseFloat(p) / 100, Number(opacity)] as const)).sort((a, b) => a[0] - b[0]);
      expect(seconds).toBeGreaterThanOrEqual(10);
      expect(frames.length).toBeGreaterThan(3);
      let rises = 0;
      for (let i = 1; i < frames.length; i++) {
        const [was, before] = frames[i - 1]!, [now, after] = frames[i]!;
        if (after !== before) expect((now - was) * seconds, `${name} from ${before} to ${after}`).toBeGreaterThanOrEqual(0.7);
        if (after > before) rises++;
      }
      expect(rises).toBe(1); // One glow in each round.
    }
  });
});

test('the far cloud keeps clear of words beside it, and does not mind words at the other side', () => {
  const words = (right: number) => [{ left: 24, top: 150, right, bottom: 215 }], highest = (d: string) => Math.min(...[...d.matchAll(/M-?[\d.]+ (-?[\d.]+)A[\d.]+ ([\d.]+) 0 0 1 -?[\d.]+ -?[\d.]+Z/g)].map((m) => Number(m[1]) - Number(m[2])));
  expect(highest(stormOf(390, 345, words(330)).cloud)).toBeGreaterThanOrEqual(215);
  expect(stormOf(390, 345, words(180))).toEqual(stormOf(390, 345));
});

describe('the rainbow', () => {
  const heading = [{ left: 24, top: 31, right: 220, bottom: 59 }];
  test('rises from the ground, and stays below the words', () => {
    for (const [w, ground] of sizes) for (const words of [[], heading]) {
      const bow = bowOf(w, ground, words), outside = bow.r + bow.band / 2;
      expect(bow.y).toBeCloseTo(ground, 0);
      expect(bow.y - outside).toBeGreaterThanOrEqual(words.length ? 59 : 0);
      // One foot stands in sight, and the top of the bow is in sight too.
      expect(bow.x - outside).toBeGreaterThan(0);
      expect(bow.x).toBeLessThan(w);
      expect(bow.r - bow.band * BOW.length, 'room under the bow').toBeGreaterThan(ground * 0.3);
    }
  });
  test('is not moved by words on the grass, and is still there when the words leave little room', () => {
    expect(bowOf(390, 340, [...heading, { left: 24, top: 360, right: 300, bottom: 400 }])).toEqual(bowOf(390, 340, heading));
    expect(bowOf(320, 380, [{ left: 0, top: 20, right: 320, bottom: 330 }]).r).toBeGreaterThan(20);
  });
});

describe('flowers and words stay easy to see in the rain', () => {
  const linear = (hex: string) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }) as [number, number, number];
  const light = (hex: string) => { const [r, g, b] = linear(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
  /** How different two colours look, as a distance in OKLab. */
  const apart = (one: string, two: string) => {
    const lab = (hex: string) => {
      const [r, g, b] = linear(hex), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459949 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
    };
    const b = lab(two);
    return Math.hypot(...lab(one).map((v, i) => v - b[i]!));
  };
  const rule = (head: string) => css.match(new RegExp(`${head.replace(/[[\]]/g, '\\$&')} \\{([^}]*)\\}`))![1]!;
  const colors = (head: string) => Object.fromEntries([...rule(head).matchAll(/--([\w-]+): (#[0-9a-f]{6}|\d+%)/g)].map((m) => [m[1]!, m[2]!]));
  const petals = [...css.matchAll(/^\.f-(?!none)(\w+) \{ --a: (#[0-9a-f]{6}); --b: (#[0-9a-f]{6})/gm)].map((m) => [m[1]!, m[2]!, m[3]!] as const);
  const visitors = ['butterfly', 'kind-1', 'kind-2', 'bee'].map((kind) => [kind, css.match(new RegExp(`\\.${kind} \\.wing \\{ fill: (#[0-9a-f]{6})`))![1]!] as const);

  test.each(BACKGROUNDS.flatMap(({ id }) => RAINS.map((rain) => [id, rain] as const)))('%s, %s', (id, rain) => {
    const sky = colors(`[data-sky='${id}']`), wet = colors(`[data-rain='${rain}']`);
    const words = id === 'sunny' ? ['#fffdf6'] : ['#f7f1e3', '#c4d1bf'];
    // Everything behind the words and the flowers: the sky, and the clouds over its top.
    const behind = [...['green', 'sky-2', 'sky-3', 'sky-4'].map((s) => mixed(sky[s]!, wet['rain']!, parseInt(wet['cover']!) / 100)), ...['far-bank', 'near-bank'].map((s) => mixed(sky['green']!, wet[s]!, 0.7))];
    for (const color of [...behind, mixed(sky['grass']!, wet['rain']!, 0.25)]) for (const w of words) expect(contrast(w, color), `words on ${color}`).toBeGreaterThan(4.5);
    for (const color of behind) for (const [name, petal] of petals) expect(Math.max(contrast(petal, color) / 3, apart(petal, color) / 0.22), `${name} on ${color}`).toBeGreaterThanOrEqual(1);
  });

  test.each(BACKGROUNDS.map((b) => b.id))('every butterfly and bee on %s', (id) => {
    const sky = colors(`[data-sky='${id}']`);
    for (const [name, wing] of visitors) for (const s of ['green', 'sky-2', 'sky-3', 'sky-4', ...(id === 'sunny' ? ['cloud', 'cloud-low'] : [])]) expect(apart(wing, sky[s]!), `${name} on ${s}`).toBeGreaterThan(0.18);
  });
  test('every butterfly and bee on the roses, which every finished page has', () => {
    const [, ...rose] = petals.find(([name]) => name === 'rose')!;
    for (const [name, wing] of visitors) for (const petal of rose) expect(apart(wing, petal), `${name} on ${petal}`).toBeGreaterThan(0.18);
  });
  test('no two butterflies look the same', () => {
    const wings = visitors.slice(0, 3);
    for (const [i, [name, one]] of wings.entries()) for (const [other, two] of wings.slice(i + 1)) expect(apart(one, two), `${name} and ${other}`).toBeGreaterThan(0.06);
  });

  test.each(BACKGROUNDS.map((b) => b.id))('every petal in front of the rainbow on %s', (id) => {
    const sky = colors(`[data-sky='${id}']`), strong = Number(rule('.bow').match(/opacity: ([\d.]+)/)![1]);
    for (const band of BOW) for (const s of ['green', 'sky-2', 'sky-3', 'sky-4']) for (const [name, petal] of petals) expect(apart(petal, mixed(sky[s]!, band, strong)), `${name} on ${band} over ${s}`).toBeGreaterThan(0.1);
  });
});
