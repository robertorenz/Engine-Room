// Engine Room - helpers for building the sample projects in code: pixel art, tiles,
// a 5x7 font, a seeded random generator and note sequences for the tracker.
import { newTile, newImage } from './model.js';
import { hexToVce } from './rombuilder.js';

export const hexes = (list) => list.map(hexToVce);
export const pad16 = (list) => [...list, ...new Array(16).fill('#000000')].slice(0, 16);

/** rows of hex digits ('.' = 0) -> pixel array */
export const art = (rows, w, h = w) => {
  const px = new Array(w * h).fill(0);
  rows.forEach((r, y) => { if (y < h) for (let x = 0; x < w; x++) px[y * w + x] = parseInt((r[x] || '.').replace('.', '0'), 16) || 0; });
  return px;
};
export const tileArt = (name, rows, flags = 0) => Object.assign(newTile(name), { pixels: art(rows, 8), flags });
export const tileFn = (name, fn, flags = 0) => Object.assign(newTile(name), { pixels: Array.from({ length: 64 }, (_, i) => fn(i % 8, i >> 3)), flags });
export const imageArt = (name, rows, palette, size = 16) => Object.assign(newImage(name, size), { pixels: art(rows, size), palette });
export const imageFn = (name, fn, palette, size = 16) => Object.assign(newImage(name, size), { pixels: Array.from({ length: size * size }, (_, i) => fn(i % size, Math.floor(i / size))), palette });

/** add a 1-pixel outline (colour c) around every pixel whose colour is in `body` */
export function outline(px, size, body, c = 1) {
  const out = [...px];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (px[y * size + x]) continue;
    const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const X = x + dx, Y = y + dy; return X >= 0 && Y >= 0 && X < size && Y < size && body.includes(px[Y * size + X]); });
    if (n) out[y * size + x] = c;
  }
  return out;
}

/** split a 16x16 pixel function into four 8x8 tiles (TL, TR, BL, BR) */
export const quad = (name, fn, flags = 0) => [[0, 0], [8, 0], [0, 8], [8, 8]].map(([ox, oy], k) =>
  tileFn(`${name} ${['TL', 'TR', 'BL', 'BR'][k]}`, (x, y) => fn(ox + x, oy + y), flags));

export const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  E: ['11111', '10000', '11110', '10000', '10000', '10000', '11111'],
  F: ['11111', '10000', '11110', '10000', '10000', '10000', '10000'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
};
export const glyph = (ch, x, y) => FONT[ch]?.[y]?.[x] === '1';
/** big letter: glyph x2 in colour `fg` with a 1px shadow `sh` on background `bg` (four tiles) */
export const bigLetter = (ch, fg, sh, bg) => quad('Big ' + ch, (x, y) => {
  const on = (px, py) => px >= 3 && py >= 1 && glyph(ch, (px - 3) >> 1, (py - 1) >> 1);
  return on(x, y) ? fg : on(x - 1, y - 1) ? sh : bg;
});
export const smallLetter = (ch, fg, bg) => tileFn('Letter ' + ch, (x, y) => (glyph(ch, x - 1, y) ? fg : bg));

export const rng = (seed) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

// ---- music: "A4 . C5 - ." token strings -> pattern cells
const NOTES = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
export const seq = (text, ins) => text.trim().split(/\s+/).map((t) => {
  if (t === '.') return null;
  if (t === '-') return 'off';
  const m = /^([A-G]#?)(\d)$/.exec(t);
  if (!m) throw new Error('bad note ' + t);
  return [NOTES[m[1]] + (Number(m[2]) - 1) * 12, ins];
});
export const bars = (...b) => b.join(' ');
