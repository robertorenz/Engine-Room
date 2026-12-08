// Engine Room - project model: defaults and factory helpers.
import { rgbToVce } from './rombuilder.js';

export const uid = (p = 'id') => p + '_' + Math.random().toString(36).slice(2, 9);

const hexes = (list) => list.map((h) => { const n = parseInt(h.replace('#', ''), 16); return rgbToVce((n >> 16) & 255, (n >> 8) & 255, n & 255); });

// Default palettes.  Index 0 of every palette is transparent (BG palette 0, colour 0 = backdrop).
export function defaultPalettes() {
  const bg0 = hexes(['#6db6ff', '#492400', '#924900', '#dba06d', '#244900', '#499224', '#92db49', '#6d6d6d', '#ffffff', '#ffdb00', '#24246d', '#b6b6b6', '#db4900', '#000000', '#246db6', '#dbdbdb']);
  const spr0 = hexes(['#000000', '#000000', '#ffdbb6', '#db2424', '#2449b6', '#ffffff', '#6d4900', '#ffb66d', '#24246d', '#ffdb00', '#924900', '#b6b6b6', '#49db49', '#246d24', '#db6d00', '#ffffff']);
  const coin = hexes(['#000000', '#6d4900', '#dbb600', '#ffdb00', '#ffff92', '#ffffff', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000']);
  const enemy = hexes(['#000000', '#240000', '#922424', '#db4949', '#ff9292', '#ffffff', '#000000', '#ffdb00', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000']);
  const hud = hexes(['#000000', '#ffffff', '#b6b6b6', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000']);
  const bg = Array.from({ length: 16 }, () => [...bg0]);
  const spr = Array.from({ length: 16 }, () => [...spr0]);
  spr[1] = coin; spr[2] = enemy; spr[15] = hud;
  return { bg, spr };
}

export function newTile(name = 'Tile') {
  return { id: uid('t'), name, pixels: new Array(64).fill(0), flags: 0 };
}

export function newImage(name = 'Image', size = 16) {
  return { id: uid('img'), name, w: size, h: size, pixels: new Array(size * size).fill(0), palette: 0 };
}

export function newObject(name = 'Object') {
  return {
    id: uid('obj'), name, frames: [], animSpeed: 8, palette: 0,
    movement: 'static', speed: 1, gravity: 0.25, jump: 4.5, maxFall: 4, dir: 0,
    hitbox: null,
    flags: { solid: false, camera: false, killOut: false, flip: true, front: true, player: false, animAlways: false, stayIn: false },
  };
}

export function newScene(name = 'Scene') {
  return { id: uid('scn'), name, width: 32, height: 30, map: new Array(64 * 64).fill(0), instances: [], events: [], hideHud: false, music: 'keep' };
}

export function newSound(name = 'Sound') {
  return { id: uid('snd'), name, wave: 'square', volume: 28, period: 200, delta: 0, length: 10, decay: 0 };
}

// ---- music
export const WAVE_PRESETS = {
  square: Array.from({ length: 32 }, (_, i) => (i < 16 ? 31 : 0)),
  pulse25: Array.from({ length: 32 }, (_, i) => (i < 8 ? 31 : 0)),
  pulse12: Array.from({ length: 32 }, (_, i) => (i < 4 ? 31 : 0)),
  triangle: Array.from({ length: 32 }, (_, i) => (i < 16 ? i * 2 : (31 - i) * 2)).map((v) => Math.min(31, v)),
  saw: Array.from({ length: 32 }, (_, i) => i),
  sine: Array.from({ length: 32 }, (_, i) => Math.round(15.5 + 15.5 * Math.sin((i / 32) * Math.PI * 2))),
  organ: Array.from({ length: 32 }, (_, i) => Math.round(15.5 + 10 * Math.sin((i / 32) * Math.PI * 2) + 5.5 * Math.sin((i / 16) * Math.PI * 2))),
};
export const ENV_PRESETS = {
  sustain: [31],
  pluck: [31, 29, 27, 25, 23, 22, 21, 20, 19, 18, 18, 17, 17, 16],
  decay: [31, 28, 25, 22, 19, 16, 13, 10, 7, 4, 0],
  soft: [16, 20, 24, 26, 27, 27, 26, 25],
  drum: [31, 26, 20, 14, 8, 3, 0],
  hat: [24, 14, 6, 0],
};

export function newInstrument(name = 'Instrument', kind = 'square') {
  return { id: uid('ins'), name, noise: false, noisePitch: 28, wave: [...(WAVE_PRESETS[kind] || WAVE_PRESETS.square)], env: [...ENV_PRESETS.pluck], sweep: 0 };
}

export function newPattern(name = 'Pattern', rows = 32) {
  return { id: uid('pat'), name, ch: Array.from({ length: 5 }, () => new Array(rows).fill(null)) };
}

export function newSong(name = 'Song') {
  return { id: uid('song'), name, tempo: 6, rows: 32, loop: 0, patterns: [newPattern('Pattern 1')], order: [0] };
}

export const NOTE_NAMES = ['C-', 'C#', 'D-', 'D#', 'E-', 'F-', 'F#', 'G-', 'G#', 'A-', 'A#', 'B-'];
export const noteName = (n) => NOTE_NAMES[n % 12] + (Math.floor(n / 12) + 1);

export function defaultCounters() {
  const names = ['Score', 'Lives', 'Counter 2', 'Counter 3', 'Counter 4', 'Counter 5', 'Counter 6', 'Counter 7'];
  return names.map((name, i) => ({ name, initial: i === 1 ? 3 : 0 }));
}

export function newProject(name = 'New Game') {
  const tile0 = newTile('Empty');
  const scene = newScene('Level 1');
  return {
    format: 'pcem', version: 1, name,
    palettes: defaultPalettes(),
    tiles: [tile0],
    images: [], objects: [], scenes: [scene], globalEvents: [],
    counters: defaultCounters(),
    hud: [{ counter: 0, x: 8, y: 8, digits: 5, enabled: true }],
    sounds: [],
    instruments: [],
    songs: [],
    startScene: scene.id,
  };
}

// Bring a loaded project up to the current shape (missing fields get defaults).
export function normalizeProject(p) {
  const d = newProject(p.name || 'Game');
  for (const k of Object.keys(d)) if (p[k] === undefined) p[k] = d[k];
  p.palettes.bg = p.palettes.bg || d.palettes.bg;
  p.palettes.spr = p.palettes.spr || d.palettes.spr;
  for (const o of p.objects) { const n = newObject(); for (const k of Object.keys(n)) if (o[k] === undefined) o[k] = n[k]; o.flags = { ...n.flags, ...o.flags }; }
  for (const s of p.scenes) { const n = newScene(); for (const k of Object.keys(n)) if (s[k] === undefined) s[k] = n[k]; }
  while (p.counters.length < 8) p.counters.push({ name: 'Counter ' + p.counters.length, initial: 0 });
  if (!p.scenes.find((s) => s.id === p.startScene)) p.startScene = p.scenes[0]?.id;
  return p;
}
