// Draws favicon.svg and the PNG icons: a rose whose stem and leaves make a cross. Run after changing it: node --experimental-strip-types scripts/build-icons.mjs
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { flower } from '../src/lib/garden.ts';

const paint = { a: 'fill="#ea7f72"', b: 'fill="#cf5148"', c: 'fill="#cf5148"', l: 'fill="none" stroke="#8f2a28" stroke-width="2.4" stroke-linecap="round"' };
const rose = flower('rose').map((s) => `<path d="${s.d}" ${paint[s.c]}/>`).join('');
const icon = (corner, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${corner}" fill="#1d3b2e"/><g transform="translate(32 32) scale(${scale}) translate(-32 -32)"><path d="M32 22V58" stroke="#f7f1e3" stroke-width="4" stroke-linecap="round"/><path d="M32 42C26 34 18 35 13 40C19 45 27 46 32 42ZM32 42C38 34 46 35 51 40C45 45 37 46 32 42Z" fill="#f7f1e3"/><g transform="translate(32 20) scale(.31)">${rose}</g></g></svg>`;
writeFileSync('public/favicon.svg', icon(14, 1));
for (const [svg, name, size] of [[icon(14, 1), 'icon-192', 192], [icon(14, 1), 'icon-512', 512], [icon(0, 0.9), 'apple-touch-icon', 180], [icon(0, 0.78), 'icon-maskable', 512]])
  await sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png().toFile(`public/${name}.png`);
