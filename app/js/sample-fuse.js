// Engine Room - built-in sample project 2: "Fuse Runner", a maze game with bombs.
// Drop bombs (button I), blast brick blocks, defeat every critter to clear the maze.
// Shows: grid alignment, breakable background tiles, per-object timers (values),
// chain reactions, random wandering enemies, title / victory scenes and music.
import { newProject, newTile, newImage, newObject, newScene, newSound, newInstrument, newSong, ENV_PRESETS } from './model.js';
import { hexToVce } from './rombuilder.js';

const hexes = (list) => list.map(hexToVce);
const art = (rows, size) => {
  const px = new Array(size * size).fill(0);
  rows.forEach((r, y) => { for (let x = 0; x < size; x++) px[y * size + x] = parseInt((r[x] || '.').replace('.', '0'), 16) || 0; });
  return px;
};
const image = (name, rows, palette) => Object.assign(newImage(name, 16), { pixels: art(rows, 16), palette });
const image16 = (name, fn, palette) => Object.assign(newImage(name, 16), { pixels: Array.from({ length: 256 }, (_, i) => fn(i % 16, i >> 4)), palette });

// split a 16x16 pixel function into four 8x8 tiles (TL, TR, BL, BR)
const quad = (name, fn, flags = 0) => [[0, 0], [8, 0], [0, 8], [8, 8]].map(([ox, oy], k) =>
  Object.assign(newTile(`${name} ${['TL', 'TR', 'BL', 'BR'][k]}`), { pixels: Array.from({ length: 64 }, (_, i) => fn(ox + (i % 8), oy + (i >> 3))), flags }));

// 5x7 font
const FONT = {
  F: ['11111', '10000', '11110', '10000', '10000', '10000', '10000'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  E: ['11111', '10000', '11110', '10000', '10000', '10000', '11111'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
};
const glyph = (ch, x, y) => FONT[ch]?.[y]?.[x] === '1';

// tiny deterministic random generator so the mazes are the same every build
const rng = (seed) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

export function fuseRunnerProject() {
  const p = newProject('Fuse Runner');

  // ---------------------------------------------------------------- palettes
  const bg = hexes(['#123a22', '#2f7d3a', '#3c9447', '#256b31', '#5c6470', '#8a94a3', '#c3cad4', '#2b2f38',
    '#a4502a', '#d07a3c', '#5e2a16', '#0f1a2e', '#1d2c4a', '#f2c14e', '#ffffff', '#e86a3a']);
  p.palettes.bg = Array.from({ length: 16 }, () => [...bg]);
  const sprHero = hexes(['#000000', '#1a1a24', '#f5c9a0', '#f2c14e', '#c98f1e', '#2f6fd6', '#1f4a96', '#6b3b1e',
    '#ffffff', '#fff3a0', '#d64545', '#000000', '#000000', '#000000', '#000000', '#000000']);
  const sprFire = hexes(['#000000', '#111118', '#2c2f3a', '#5a6072', '#b08a5a', '#ffe066', '#ff9a2e', '#e8442e',
    '#ffffff', '#a32020', '#a4502a', '#d07a3c', '#5e2a16', '#000000', '#000000', '#000000']);
  const sprBeetle = hexes(['#000000', '#2a0f0a', '#c0392b', '#e8664f', '#3a1a12', '#ffffff', '#111111', '#000000',
    '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000']);
  const sprWisp = hexes(['#000000', '#0d2a4a', '#4aa3f0', '#a8dcff', '#ffffff', '#0b1630', '#000000', '#000000',
    '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000', '#000000']);
  p.palettes.spr[0] = sprHero; p.palettes.spr[1] = sprFire; p.palettes.spr[2] = sprBeetle; p.palettes.spr[3] = sprWisp;

  // ---------------------------------------------------------------- tiles (BG palette 0)
  const floorRows = ['11111111', '11211111', '11111131', '11111111', '13111111', '11111211', '11111111', '11131111'];
  const floor = Object.assign(newTile('Floor'), { pixels: art(floorRows, 8), flags: 0 });
  const wallFn = (x, y) => {
    if (x === 0 || y === 0) return 6;
    if (x === 15 || y === 15) return 7;
    if (x === 14 || y === 14) return 4;
    if ((x === 3 || x === 12) && (y === 3 || y === 12)) return 6;
    return x === 1 || y === 1 ? 6 : 5;
  };
  const brickFn = (x, y) => {
    const row = y >> 2, off = row & 1 ? 4 : 0;
    if (y % 4 === 3 || (x + off) % 8 === 7) return 10;
    return y % 4 === 0 ? 9 : 8;
  };
  const wall = quad('Wall', wallFn, 1);
  const brick = quad('Brick', brickFn, 1 | 0x10);               // solid + user 1 (= breakable)
  const panel = Object.assign(newTile('Panel'), { pixels: new Array(64).fill(11), flags: 1 });
  const panelEdge = Object.assign(newTile('Panel edge'), { pixels: Array.from({ length: 64 }, (_, i) => ((i >> 3) === 7 ? 12 : 11)), flags: 1 });
  // big title letters: 5x7 glyph scaled x2, gold with a dark shadow
  const bigLetter = (ch) => quad('Big ' + ch, (x, y) => {
    const on = (px, py) => px >= 3 && py >= 1 && glyph(ch, (px - 3) >> 1, (py - 1) >> 1);
    if (on(x, y)) return 13;
    if (on(x - 1, y - 1)) return 15;
    return 11;
  });
  const BIG = {};
  for (const ch of 'FUSERN') BIG[ch] = bigLetter(ch);
  const SMALL = {};
  for (const ch of 'PRESUNYOWI') SMALL[ch] = Object.assign(newTile('Letter ' + ch), { pixels: Array.from({ length: 64 }, (_, i) => (glyph(ch, (i % 8) - 1, i >> 3) ? 14 : 11)) });
  p.tiles = [floor, ...wall, ...brick, panel, panelEdge, ...Object.values(BIG).flat(), ...Object.values(SMALL)];
  const ti = (t) => p.tiles.indexOf(t);

  // ---------------------------------------------------------------- sprites
  const heroTop = [
    '.....111111.....', '....13399331....', '...1333993331...', '...1333333331...', '..144444444441..',
    '...1222222221...', '...1281228121...', '...1222222221...', '....11222211....', '...1aa5555aa1...',
    '..12a555555a21..', '..121555555121..', '...1566556651...',
  ];
  const hero1 = image('Miner 1', [...heroTop, '...1555115551...', '...1771..1771...', '...1111..1111...'], 0);
  const hero2 = image('Miner 2', [...heroTop, '....15511551....', '....1771.1771...', '....1111.1111...'], 0);
  const bombBody = ['......114.......', '.....111111.....', '...1122222211...', '..123322222221..', '..123222222221..',
    '.12322222222221.', '.12222222222221.', '.12222222222221.', '.12222222222221.', '..122222222221..', '...1122222211...', '.....111111.....'];
  const bomb1 = image('Bomb 1', ['..........5.....', '.........565....', '........4.5.....', '.......4........', ...bombBody], 1);
  const bomb2 = image('Bomb 2', ['.........7.5....', '..........6.....', '........4.7.....', '.......4........', ...bombBody], 1);
  const burst = (spikes, phase, radius) => (x, y) => {
    const dx = x - 7.5, dy = y - 7.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const r = radius * (0.72 + 0.28 * Math.cos(a * spikes + phase));
    if (d > r) return 0;
    const k = d / r;
    return k < 0.3 ? 8 : k < 0.55 ? 5 : k < 0.8 ? 6 : k < 0.93 ? 7 : 9;
  };
  const fire1 = image16('Blast 1', burst(8, 0, 8.4), 1);
  const fire2 = image16('Blast 2', burst(8, Math.PI / 8 * 4, 8.4), 1);
  const flame1 = image16('Flame 1', burst(5, 0, 6.2), 1);
  const flame2 = image16('Flame 2', burst(5, Math.PI, 6.2), 1);
  const debrisFn = (seed, keep) => { const r = rng(seed); return (x, y) => { const v = r(); const c = brickFn(x, y); return v < keep ? c + 2 : 0; }; };
  const debris1 = image16('Rubble 1', debrisFn(7, 0.7), 1);
  const debris2 = image16('Rubble 2', debrisFn(11, 0.35), 1);
  const beetleTop = ['................', '................', '....1......1....', '.....1....1.....', '.....111111.....', '....13333331....',
    '...1355335531...', '...1356336531...', '..133333333331..', '..122232232221..', '..122223322221..', '..122232232221..', '...1222222221...'];
  const beetle1 = image('Beetle 1', [...beetleTop, '..4.11111111.4..', '.4..4......4..4.', '................'], 2);
  const beetle2 = image('Beetle 2', [...beetleTop, '...411111111 4..'.replace(' ', '.'), '..4.4......4.4..', '................'], 2);
  const wispTop = ['................', '.....111111.....', '....13333331....', '...1332222331...', '..132222222231..', '..122442244221..',
    '..122452245221..', '..122222222221..', '..122222222221..', '..122222222221..', '..122222222221..', '..122222222221..', '..122222222221..'];
  const wisp1 = image('Wisp 1', [...wispTop, '..122122221221..', '..1.1.1..1.1.1..', '................'], 3);
  const wisp2 = image('Wisp 2', [...wispTop, '..122212212221..', '...1.1.11.1.1...', '................'], 3);
  p.images = [hero1, hero2, bomb1, bomb2, fire1, fire2, flame1, flame2, debris1, debris2, beetle1, beetle2, wisp1, wisp2];

  // ---------------------------------------------------------------- objects
  const obj = (name, props, flags) => { const o = Object.assign(newObject(name), props); Object.assign(o.flags, { flip: false, front: true }, flags); return o; };
  const hero = obj('Miner', { frames: [hero1.id, hero2.id], animSpeed: 7, palette: 0, movement: 'eight', speed: 1.25, hitbox: { x: 3, y: 4, w: 10, h: 10 } },
    { solid: true, player: true, stayIn: true });
  const bomb = obj('Bomb', { frames: [bomb1.id, bomb2.id], animSpeed: 6, palette: 1, movement: 'static', hitbox: { x: 2, y: 3, w: 12, h: 12 } }, { animAlways: true });
  const blast = obj('Blast', { frames: [fire1.id, fire2.id], animSpeed: 3, palette: 1, movement: 'static', hitbox: { x: 2, y: 2, w: 12, h: 12 } }, { animAlways: true });
  const flame = obj('Flame', { frames: [flame1.id, flame2.id], animSpeed: 3, palette: 1, movement: 'linear', speed: 2, hitbox: { x: 4, y: 4, w: 8, h: 8 } }, { animAlways: true, killOut: true });
  const rubble = obj('Rubble', { frames: [debris1.id, debris2.id], animSpeed: 8, palette: 1, movement: 'static', hitbox: { x: 0, y: 0, w: 16, h: 16 } }, { animAlways: true });
  const beetle = obj('Beetle', { frames: [beetle1.id, beetle2.id], animSpeed: 10, palette: 2, movement: 'bounce', speed: 0.5, hitbox: { x: 0, y: 0, w: 16, h: 16 } }, { solid: true, animAlways: true });
  const wisp = obj('Wisp', { frames: [wisp1.id, wisp2.id], animSpeed: 8, palette: 3, movement: 'bounce', speed: 1, hitbox: { x: 0, y: 0, w: 16, h: 16 } }, { solid: true, animAlways: true });
  p.objects = [hero, bomb, blast, flame, rubble, beetle, wisp];

  // ---------------------------------------------------------------- sounds
  const snd = (name, v) => Object.assign(newSound(name), v);
  const sPlace = snd('Place bomb', { wave: 'square', volume: 22, period: 340, delta: -6, length: 5, decay: 0 });
  const sBoom = snd('Explosion', { wave: 'noise', volume: 31, period: 6, delta: 0, length: 40, decay: 1 });
  const sZap = snd('Critter defeated', { wave: 'saw', volume: 26, period: 120, delta: 9, length: 18, decay: 1 });
  const sHurt = snd('Miner hit', { wave: 'saw', volume: 30, period: 380, delta: 28, length: 32, decay: 1 });
  const sClear = snd('Maze clear', { wave: 'triangle', volume: 30, period: 420, delta: -9, length: 44, decay: 0 });
  const sStart = snd('Start', { wave: 'square', volume: 24, period: 200, delta: -5, length: 16, decay: 0 });
  p.sounds = [sPlace, sBoom, sZap, sHurt, sClear, sStart];

  // ---------------------------------------------------------------- music
  const inst = (name, kind, env, extra = {}) => Object.assign(newInstrument(name, kind), { env: [...env] }, extra);
  p.instruments = [
    inst('Lead', 'pulse12', [31, 30, 28, 26, 25, 24, 23, 22, 21, 20]),
    inst('Arp', 'pulse25', [18, 16, 14, 12, 10, 9, 8]),
    inst('Bass', 'triangle', [31, 31, 30, 28, 26, 24]),
    inst('Kick', 'sine', ENV_PRESETS.drum, { sweep: 26 }),
    inst('Snare', 'square', [30, 24, 18, 12, 7, 2, 0], { noise: true, noisePitch: 23 }),
    inst('Hat', 'square', ENV_PRESETS.hat, { noise: true, noisePitch: 30 }),
  ];
  const NOTES = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
  const seq = (text, ins) => text.trim().split(/\s+/).map((t) => {
    if (t === '.') return null;
    if (t === '-') return 'off';
    const m = /^([A-G]#?)(\d)$/.exec(t);
    return [NOTES[m[1]] + (Number(m[2]) - 1) * 12, ins];
  });
  const bars = (...b) => b.join(' ');
  const arp = (a, b, c) => `${a} . ${c} . ${b} . ${c} . ${a} . ${c} . ${b} . ${c} .`;
  const pump = (n) => `${n}2 . ${n}3 . ${n}2 . ${n}3 . ${n}2 . ${n}3 . ${n}2 . ${n}3 .`;
  const kick = 'C3 . . . C3 . . . C3 . . . C3 . . .';
  const perc = '. . G4 . C4 . G4 . . . G4 . C4 . G4 G4';
  const percIns = (cells) => cells.map((c) => (Array.isArray(c) ? [c[0], c[0] === 43 ? 5 : 4] : c));
  const pattern = (name, lead, ch2, ch3) => ({
    id: 'pat_fr_' + name, name,
    ch: [seq(lead, 0), seq(ch2, 1), seq(ch3, 2), seq(bars(kick, kick), 3), percIns(seq(bars(perc, perc), 4))],
  });
  const theme = newSong('Fuse Runner Theme');
  theme.tempo = 6;
  theme.patterns = [
    pattern('A1', bars('A4 . C5 . E5 . A5 . G5 . E5 . C5 . D5 .', 'E5 . . . C5 . A4 . F4 . A4 . C5 . - .'),
      bars(arp('A3', 'C4', 'E4'), arp('F3', 'A3', 'C4')), bars(pump('A'), pump('F'))),
    pattern('A2', bars('D5 . . . B4 . G4 . B4 . D5 . G5 . F5 .', 'E5 . . . . . G#4 . B4 . E5 . G#5 . - .'),
      bars(arp('G3', 'B3', 'D4'), arp('E3', 'G#3', 'B3')), bars(pump('G'), pump('E'))),
    pattern('B1', bars('A5 . G5 . E5 . A5 . . . C6 . B5 . A5 .', 'C6 . . . A5 . F5 . A5 . C6 . F6 . E6 .'),
      bars(arp('A3', 'C4', 'E4'), arp('F3', 'A3', 'C4')), bars(pump('A'), pump('F'))),
    pattern('B2', bars('D6 . B5 . G5 . D6 . . . B5 . G5 . D5 .', 'E5 . G#5 . B5 . E6 . . . . . - . . .'),
      bars(arp('G3', 'B3', 'D4'), arp('E3', 'G#3', 'B3')), bars(pump('G'), pump('E'))),
  ];
  theme.order = [0, 1, 0, 1, 2, 3, 2, 3];
  theme.loop = 0;
  p.songs = [theme];

  // ---------------------------------------------------------------- scenes
  // The screen is a 16 x 15 grid of 16x16 cells. Row 0 = HUD bar, column 15 and row 14 = frame,
  // rows 1 and 13 / columns 0 and 14 = outer walls, pillars on even columns of odd rows.
  const cellSet = (s, cx, cy, tiles4) => tiles4.forEach((t, k) => { s.map[(cy * 2 + (k >> 1)) * 64 + cx * 2 + (k & 1)] = ti(t); });
  const fillPanel = (s) => { for (let y = 0; y < 30; y++) for (let x = 0; x < 32; x++) s.map[y * 64 + x] = ti(panel); };
  const levelScene = (name, seed, density, enemies) => {
    const s = newScene(name);
    s.width = 32; s.height = 30;
    fillPanel(s);
    for (let x = 0; x < 32; x++) s.map[1 * 64 + x] = ti(panelEdge);
    const clear = new Set(['1,2', '2,2', '1,3', '1,4']);
    for (const [, cx, cy] of enemies) for (let d = -2; d <= 2; d++) clear.add(`${cx + d},${cy}`);
    const r = rng(seed);
    for (let cy = 1; cy <= 13; cy++) for (let cx = 0; cx <= 14; cx++) {
      const border = cy === 1 || cy === 13 || cx === 0 || cx === 14;
      const pillar = cx % 2 === 0 && cy % 2 === 1;
      if (border || pillar) cellSet(s, cx, cy, wall);
      else if (!clear.has(`${cx},${cy}`) && r() < density) cellSet(s, cx, cy, brick);
      else cellSet(s, cx, cy, [floor, floor, floor, floor]);
    }
    s.instances.push({ obj: hero.id, x: 16, y: 32 });
    for (const [o, cx, cy] of enemies) s.instances.push({ obj: o.id, x: cx * 16, y: cy * 16 });
    s.events = [
      { comment: 'Every critter defeated: maze cleared', conditions: [{ type: 'count', obj: beetle.id, op: '==', value: 0 }, { type: 'count', obj: wisp.id, op: '==', value: 0 }],
        actions: [{ type: 'playSound', sound: sClear.id }, { type: 'addCounter', counter: 0, value: 500 }, { type: 'nextScene' }] },
    ];
    return s;
  };
  const textRow = (s, y, x0, word, set) => [...word].forEach((ch, i) => { if (set[ch]) s.map[y * 64 + x0 + i] = ti(set[ch]); });
  const bigRow = (s, cy, x0, word) => [...word].forEach((ch, i) => { const q = BIG[ch]; if (q) q.forEach((t, k) => { s.map[(cy + (k >> 1)) * 64 + x0 + i * 2 + (k & 1)] = ti(t); }); });
  const frameScene = (name) => {
    const s = newScene(name);
    s.width = 32; s.height = 30; s.hideHud = true;
    fillPanel(s);
    for (let cx = 0; cx < 16; cx++) { cellSet(s, cx, 0, wall); cellSet(s, cx, 14, wall); }
    for (let cy = 1; cy < 14; cy++) { cellSet(s, 0, cy, wall); cellSet(s, 15, cy, wall); }
    return s;
  };

  const title = frameScene('Title');
  bigRow(title, 6, 12, 'FUSE');
  bigRow(title, 10, 10, 'RUNNER');
  for (let cx = 4; cx <= 11; cx++) cellSet(title, cx, 9, cx % 2 ? brick : wall);
  textRow(title, 20, 11, 'PRESS RUN', SMALL);
  const startGame = [{ type: 'setCounter', counter: 0, value: 0 }, { type: 'setCounter', counter: 1, value: 3 }, { type: 'playSound', sound: sStart.id }, { type: 'nextScene' }];
  title.events = [
    { comment: 'Start the game', conditions: [{ type: 'pressed', button: 'RUN' }], actions: startGame },
    { comment: 'Button I also starts', conditions: [{ type: 'pressed', button: 'I' }], actions: startGame },
  ];
  title.music = theme.id;

  const l1 = levelScene('Maze 1', 1234, 0.42, [[beetle, 13, 12], [beetle, 9, 6], [beetle, 5, 10]]);
  const l2 = levelScene('Maze 2', 777, 0.48, [[beetle, 13, 2], [beetle, 11, 10], [wisp, 7, 6], [wisp, 3, 12]]);
  const l3 = levelScene('Maze 3', 4242, 0.52, [[beetle, 13, 2], [beetle, 13, 12], [wisp, 7, 8], [wisp, 3, 10], [wisp, 9, 4]]);

  const win = frameScene('You Win');
  textRow(win, 12, 12, 'YOU WIN', SMALL);
  textRow(win, 18, 11, 'PRESS RUN', SMALL);
  win.hideHud = false;
  win.music = 'stop';
  win.events = [{ comment: 'Back to the title', conditions: [{ type: 'pressed', button: 'RUN' }], actions: [{ type: 'gotoScene', scene: title.id }] }];

  p.scenes = [title, l1, l2, l3, win];
  p.startScene = title.id;

  // ---------------------------------------------------------------- global events
  const lose = [{ type: 'subCounter', counter: 1, value: 1 }, { type: 'playSound', sound: sHurt.id }, { type: 'restartScene' }];
  const kill = (killer, critter, points) => ({
    comment: `${killer.name} defeats a ${critter.name.toLowerCase()}`, conditions: [{ type: 'collide', a: killer.id, b: critter.id }],
    actions: [{ type: 'destroy', obj: critter.id }, { type: 'addCounter', counter: 0, value: points }, { type: 'playSound', sound: sZap.id }],
  });
  const wander = (critter, speed) => [[0, speed], [0, -speed], [speed, 0], [-speed, 0]].map(([vx, vy]) => ({
    comment: `${critter.name} hits a wall: maybe turn ${vx > 0 ? 'right' : vx < 0 ? 'left' : vy > 0 ? 'down' : 'up'}`,
    conditions: [{ type: 'each', obj: critter.id }, { type: 'hitWall', obj: critter.id }, { type: 'random', percent: 30 }],
    actions: [{ type: 'setVX', obj: critter.id, value: vx }, { type: 'setVY', obj: critter.id, value: vy }],
  }));
  p.globalEvents = [
    { comment: 'Drop a bomb (at most 2 at a time), lined up with the maze', conditions: [{ type: 'pressed', button: 'I' }, { type: 'count', obj: bomb.id, op: '<', value: 2 }],
      actions: [{ type: 'create', obj: bomb.id, at: hero.id, dx: 0, dy: 0, dir: 'default' }, { type: 'snapGrid', obj: bomb.id, size: 16 }, { type: 'playSound', sound: sPlace.id }] },
    { comment: 'Burn the fuse (value counts frames)', conditions: [{ type: 'each', obj: bomb.id }], actions: [{ type: 'addValue', obj: bomb.id, value: 1 }] },
    { comment: 'Explode: a blast plus four flames', conditions: [{ type: 'each', obj: bomb.id }, { type: 'value', obj: bomb.id, op: '>=', value: 150 }],
      actions: [
        { type: 'create', obj: blast.id, at: bomb.id, dx: 0, dy: 0, dir: 'default' },
        ...[0, 1, 2, 3].map((d) => ({ type: 'create', obj: flame.id, at: bomb.id, dx: 0, dy: 0, dir: d })),
        { type: 'playSound', sound: sBoom.id }, { type: 'destroy', obj: bomb.id }] },
    { comment: 'Flames burn out after two cells', conditions: [{ type: 'each', obj: flame.id }], actions: [{ type: 'addValue', obj: flame.id, value: 1 }] },
    { conditions: [{ type: 'each', obj: flame.id }, { type: 'value', obj: flame.id, op: '>=', value: 17 }], actions: [{ type: 'destroy', obj: flame.id }] },
    { comment: 'Flames smash brick blocks (tile flag User 1)', conditions: [{ type: 'touchTile', obj: flame.id, flag: 'user1' }],
      actions: [{ type: 'create', obj: rubble.id, at: flame.id, dx: 0, dy: 0, dir: 'default' }, { type: 'snapGrid', obj: rubble.id, size: 16 },
        { type: 'breakTiles', obj: rubble.id, flag: 'user1' }, { type: 'destroy', obj: flame.id }, { type: 'addCounter', counter: 0, value: 10 }] },
    { comment: 'Stone walls stop flames', conditions: [{ type: 'touchTile', obj: flame.id, flag: 'solid' }], actions: [{ type: 'destroy', obj: flame.id }] },
    { comment: 'Blasts and rubble fade', conditions: [{ type: 'each', obj: blast.id }], actions: [{ type: 'addValue', obj: blast.id, value: 1 }] },
    { conditions: [{ type: 'each', obj: blast.id }, { type: 'value', obj: blast.id, op: '>=', value: 24 }], actions: [{ type: 'destroy', obj: blast.id }] },
    { conditions: [{ type: 'each', obj: rubble.id }], actions: [{ type: 'addValue', obj: rubble.id, value: 1 }] },
    { conditions: [{ type: 'each', obj: rubble.id }, { type: 'value', obj: rubble.id, op: '>=', value: 16 }], actions: [{ type: 'destroy', obj: rubble.id }] },
    { comment: 'Chain reaction: flames light other bombs', conditions: [{ type: 'collide', a: flame.id, b: bomb.id }], actions: [{ type: 'setValue', obj: bomb.id, value: 150 }] },
    kill(flame, beetle, 100), kill(blast, beetle, 100), kill(flame, wisp, 200), kill(blast, wisp, 200),
    { comment: 'Caught in a flame', conditions: [{ type: 'collide', a: hero.id, b: flame.id }], actions: lose },
    { comment: 'Caught in a blast', conditions: [{ type: 'collide', a: hero.id, b: blast.id }], actions: lose },
    { comment: 'Touched by a beetle', conditions: [{ type: 'collide', a: hero.id, b: beetle.id }], actions: lose },
    { comment: 'Touched by a wisp', conditions: [{ type: 'collide', a: hero.id, b: wisp.id }], actions: lose },
    { comment: 'Game over: back to the title', conditions: [{ type: 'counter', counter: 1, op: '==', value: 0 }], actions: [{ type: 'setCounter', counter: 1, value: 3 }, { type: 'gotoScene', scene: title.id }] },
    { comment: 'Critters walk along the corridors (no diagonal start)', conditions: [{ type: 'start' }],
      actions: [{ type: 'setVY', obj: beetle.id, value: 0 }, { type: 'snapGrid', obj: beetle.id, size: 16 }, { type: 'setVY', obj: wisp.id, value: 0 }, { type: 'snapGrid', obj: wisp.id, size: 16 }] },
    ...wander(beetle, 0.5), ...wander(wisp, 1),
  ];
  p.hud = [
    { counter: 0, x: 16, y: 4, digits: 5, enabled: true },
    { counter: 1, x: 228, y: 4, digits: 1, enabled: true },
  ];
  return p;
}
