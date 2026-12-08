// Engine Room - built-in sample project: a small two-level platformer.
import { newProject, newTile, newImage, newObject, newScene, newSound, newInstrument, newSong, WAVE_PRESETS, ENV_PRESETS } from './model.js';

const art = (rows, size) => {
  const px = new Array(size * size).fill(0);
  rows.forEach((r, y) => { for (let x = 0; x < size; x++) px[y * size + x] = parseInt((r[x] || '.').replace('.', '0'), 16) || 0; });
  return px;
};
const tile = (name, rows, flags = 0) => Object.assign(newTile(name), { pixels: art(rows, 8), flags });
const image = (name, rows, palette = 0) => Object.assign(newImage(name, 16), { pixels: art(rows, 16), palette });

export function sampleProject() {
  const p = newProject('Coin Quest');

  // ---------------------------------------------------------------- tiles (BG palette 0)
  p.tiles = [
    tile('Empty', []),
    tile('Dirt', ['22222122', '21222222', '22223222', '22222221', '12222222', '22232222', '22222122', '22122222'], 1),
    tile('Grass', ['65666656', '55655565', '45545454', '24242424', '22222122', '21222222', '22223222', '22222221'], 1),
    tile('Brick', ['33333331', '33333331', '33333331', '11111111', '33313333', '33313333', '33313333', '11111111'], 1),
    tile('Plank', ['33333333', '22222222', '11111111', '01000010', '01000010', '00000000', '00000000', '00000000'], 2),
    tile('Cloud', ['00888800', '08888880', '88888888', '888f8888', '8f8ff8f8', '0ffffff0', '00000000', '00000000']),
    tile('Spikes', ['00000000', '00000000', '0b000b00', '0b700b70', 'bb70bb70', 'b777b777', '77777777', '77777777'], 4),
    tile('Bush', ['00000000', '00000000', '00055000', '00566500', '05566550', '55556655', '45555554', '44444444']),
  ];
  const T = { empty: 0, dirt: 1, grass: 2, brick: 3, plank: 4, cloud: 5, spikes: 6, bush: 7 };

  // ---------------------------------------------------------------- sprite images
  const body = [
    '......3333......', '.....33333333...', '.....3333333333.', '.....666228.....',
    '....6622222.....', '.....2222222....', '......2222......', '.....334433.....',
    '....33344333....', '...2334444332...', '...2244444422...', '....44444444....',
  ];
  const run1 = image('Hero 1', [...body, '....444..444....', '...666....666...', '..6666....6666..', '................']);
  const run2 = image('Hero 2', [...body, '.....444444.....', '......6666......', '.....66666......', '................']);
  const coin1 = image('Coin 1', ['................', '......1111......', '....11333311....', '...1334444331...', '...1344333231...', '..134433332231..', '..134333332231..', '..133333332231..', '..133333322231..', '..133333222231..', '...1333222231...', '...1332222231...', '....11222211....', '......1111......'], 1);
  const coin2 = image('Coin 2', ['................', '.......11.......', '......1341......', '......1341......', '......1331......', '.....13332......', '.....13332......', '.....13322......', '.....13322......', '.....13222......', '......1321......', '......1221......', '......1221......', '.......11.......'], 1);
  const slime1 = image('Slime 1', ['', '', '', '', '......1111......', '....11333311....', '...1334433331...', '..133443333331..', '..135513355131..', '..135113351131..', '..133333333331..', '..133311113331..', '.13333333333331.', '.12222222222221.', '..111111111111..', ''], 2);
  const slime2 = image('Slime 2', ['', '', '', '', '', '.....111111.....', '...1133443311...', '..133443333331..', '.13551333551331.', '.13511333511331.', '.13333333333331.', '.13331111113331.', '1333333333333331', '1222222222222221', '.11111111111111.', ''], 2);
  const shot = image('Shot', ['', '', '', '', '', '......99........', '.....9559.......', '....955559......', '....955559......', '.....9559.......', '......99........'], 0);
  p.images = [run1, run2, coin1, coin2, slime1, slime2, shot];

  // ---------------------------------------------------------------- objects
  const hero = Object.assign(newObject('Hero'), {
    frames: [run1.id, run2.id], animSpeed: 6, palette: 0, movement: 'platform',
    speed: 1.5, gravity: 0.25, jump: 5, maxFall: 5, hitbox: { x: 3, y: 1, w: 10, h: 15 },
  });
  Object.assign(hero.flags, { solid: true, camera: true, player: true, flip: true, front: true });

  const coin = Object.assign(newObject('Coin'), { frames: [coin1.id, coin2.id], animSpeed: 10, palette: 1, movement: 'static', hitbox: { x: 2, y: 1, w: 12, h: 13 } });
  Object.assign(coin.flags, { animAlways: true, flip: false });

  const slime = Object.assign(newObject('Slime'), {
    frames: [slime1.id, slime2.id], animSpeed: 12, palette: 2, movement: 'patrolH',
    speed: 0.5, gravity: 0.25, maxFall: 4, dir: 1, hitbox: { x: 2, y: 6, w: 12, h: 9 },
  });
  Object.assign(slime.flags, { solid: true, killOut: true, flip: false });

  const bullet = Object.assign(newObject('Shot'), { frames: [shot.id], palette: 0, movement: 'linear', speed: 4, hitbox: { x: 4, y: 5, w: 6, h: 6 } });
  Object.assign(bullet.flags, { solid: true, killOut: true, flip: false });
  p.objects = [hero, coin, slime, bullet];

  // ---------------------------------------------------------------- sounds
  const sCoin = Object.assign(newSound('Coin'), { wave: 'square', volume: 26, period: 120, delta: -4, length: 8 });
  const sShoot = Object.assign(newSound('Shoot'), { wave: 'square', volume: 24, period: 260, delta: 24, length: 8, decay: 1 });
  const sHit = Object.assign(newSound('Hit'), { wave: 'noise', volume: 30, period: 24, delta: 0, length: 12, decay: 1 });
  const sHurt = Object.assign(newSound('Hurt'), { wave: 'saw', volume: 30, period: 400, delta: 30, length: 24, decay: 1 });
  const sWin = Object.assign(newSound('Level clear'), { wave: 'triangle', volume: 30, period: 260, delta: -5, length: 40 });
  p.sounds = [sCoin, sShoot, sHit, sHurt, sWin];


  // ---------------------------------------------------------------- music
  const inst = (name, kind, env, extra = {}) => Object.assign(newInstrument(name, kind), { env: [...env] }, extra);
  p.instruments = [
    inst('Lead', 'pulse25', ENV_PRESETS.pluck),
    inst('Arp', 'square', [20, 18, 16, 14, 12, 11, 10]),
    inst('Bass', 'triangle', [31, 31, 30, 29, 28, 27, 26]),
    inst('Kick', 'sine', ENV_PRESETS.drum, { sweep: 24 }),
    inst('Snare', 'square', [30, 24, 18, 12, 7, 2, 0], { noise: true, noisePitch: 24 }),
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
  const bass = (r, f) => `${r} . . . ${f} . . . ${r} . . . ${f} . ${r} .`;
  const drums = 'C3 . . . . . . . C3 . . . . . C3 .';
  const perc = '. . G4 . C4 . G4 . . . G4 . C4 . G4 G4';
  const percIns = (cells) => cells.map((c) => (Array.isArray(c) ? [c[0], c[0] === 43 ? 5 : 4] : c));
  const pattern = (name, lead, ch2, ch3) => ({
    id: 'pat_' + name.replace(/\s/g, ''), name,
    ch: [seq(lead, 0), seq(ch2, 1), seq(ch3, 2), seq(bars(drums, drums), 3), percIns(seq(bars(perc, perc), 4))],
  });
  const theme = newSong('Coin Quest Theme');
  theme.tempo = 7;
  theme.patterns = [
    pattern('A1',
      bars('E5 . G5 . C6 . . . G5 . E5 . G5 . A5 .', 'A5 . . . G5 . E5 . C5 . D5 . E5 . - .'),
      bars(arp('C4', 'E4', 'G4'), arp('A3', 'C4', 'E4')), bars(bass('C3', 'G2'), bass('A2', 'E2'))),
    pattern('A2',
      bars('F5 . A5 . C6 . A5 . F5 . . . G5 . A5 .', 'B5 . . . A5 . G5 . D5 . . . G5 . - .'),
      bars(arp('F3', 'A3', 'C4'), arp('G3', 'B3', 'D4')), bars(bass('F2', 'C3'), bass('G2', 'D3'))),
    pattern('B1',
      bars('E5 . G5 . C6 . D6 . E6 . . . D6 . C6 .', 'A5 . . . B5 . C6 . E5 . . . A5 . - .'),
      bars(arp('C4', 'E4', 'G4'), arp('A3', 'C4', 'E4')), bars(bass('C3', 'G2'), bass('A2', 'E2'))),
    pattern('B2',
      bars('F5 . A5 . C6 . F6 . E6 . D6 . C6 . A5 .', 'B5 . D6 . G5 . B5 . C6 . . . . . - .'),
      bars(arp('F3', 'A3', 'C4'), arp('G3', 'B3', 'D4')), bars(bass('F2', 'C3'), bass('G2', 'G2'))),
  ];
  theme.order = [0, 1, 2, 3];
  theme.loop = 0;
  p.songs = [theme];

  // ---------------------------------------------------------------- scenes
  const level = (name, layout) => {
    const s = newScene(name);
    s.width = 64; s.height = 30;
    const set = (x, y, t, pal = 0) => { if (x >= 0 && x < 64 && y >= 0 && y < 64) s.map[y * 64 + x] = t | (pal << 8); };
    const gaps = new Set(layout.pits.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)));
    for (let x = 0; x < 64; x++) {
      if (gaps.has(x)) continue;
      set(x, 26, T.grass);
      for (let y = 27; y < 30; y++) set(x, y, T.dirt);
    }
    for (const [x0, x1, y] of layout.planks) for (let x = x0; x <= x1; x++) set(x, y, T.plank);
    for (const [x0, x1, y] of layout.bricks) for (let x = x0; x <= x1; x++) set(x, y, T.brick);
    for (const [x, y] of layout.clouds) { set(x, y, T.cloud); set(x + 1, y, T.cloud); }
    for (const [x0, x1] of layout.spikes) for (let x = x0; x <= x1; x++) set(x, 25, T.spikes);
    for (const x of layout.bushes) set(x, 25, T.bush);
    s.instances.push({ obj: hero.id, x: 24, y: 26 * 8 - 16 });
    for (const [x, y] of layout.coins) s.instances.push({ obj: coin.id, x: x * 8, y: y * 8 });
    for (const x of layout.slimes) s.instances.push({ obj: slime.id, x: x * 8, y: 26 * 8 - 16 });
    s.events = [
      { comment: 'All coins collected: next level', conditions: [{ type: 'count', obj: coin.id, op: '==', value: 0 }], actions: [{ type: 'playSound', sound: sWin.id }, { type: 'nextScene' }] },
    ];
    return s;
  };

  const l1 = level('Level 1', {
    pits: [[20, 22], [41, 43]],
    planks: [[10, 14, 21], [16, 20, 17], [28, 33, 21], [47, 52, 20]],
    bricks: [[36, 38, 22], [54, 56, 18]],
    clouds: [[4, 4], [15, 6], [27, 3], [40, 5], [55, 4]],
    spikes: [[58, 59]],
    bushes: [6, 25, 34, 50],
    coins: [[11, 19], [13, 19], [17, 15], [19, 15], [30, 19], [32, 19], [37, 20], [49, 18], [51, 18], [55, 16], [62, 24]],
    slimes: [30, 50],
  });
  const l2 = level('Level 2', {
    pits: [[12, 14], [26, 29], [44, 46]],
    planks: [[6, 10, 22], [12, 15, 19], [18, 22, 16], [26, 30, 20], [33, 37, 17], [40, 44, 21], [48, 52, 18]],
    bricks: [[24, 25, 23], [56, 60, 21]],
    clouds: [[3, 5], [20, 3], [35, 6], [50, 4]],
    spikes: [[38, 39], [53, 54]],
    bushes: [4, 32, 62],
    coins: [[8, 20], [13, 17], [20, 14], [28, 18], [35, 15], [42, 19], [50, 16], [58, 19], [61, 24]],
    slimes: [20, 35, 50, 58],
  });
  p.scenes = [l1, l2];
  l1.music = theme.id;
  p.startScene = l1.id;

  // ---------------------------------------------------------------- global events
  const lose = [{ type: 'subCounter', counter: 1, value: 1 }, { type: 'playSound', sound: sHurt.id }, { type: 'restartScene' }];
  p.globalEvents = [
    { comment: 'Pick up coins', conditions: [{ type: 'collide', a: hero.id, b: coin.id }], actions: [{ type: 'destroy', obj: coin.id }, { type: 'addCounter', counter: 0, value: 10 }, { type: 'playSound', sound: sCoin.id }] },
    { comment: 'Shoot (max 2 shots on screen)', conditions: [{ type: 'pressed', button: 'II' }, { type: 'count', obj: bullet.id, op: '<', value: 2 }], actions: [{ type: 'create', obj: bullet.id, at: hero.id, dx: 10, dy: 2, dir: 'same' }, { type: 'playSound', sound: sShoot.id }] },
    { comment: 'Shots defeat slimes', conditions: [{ type: 'collide', a: bullet.id, b: slime.id }], actions: [{ type: 'destroy', obj: slime.id }, { type: 'destroy', obj: bullet.id }, { type: 'addCounter', counter: 0, value: 50 }, { type: 'playSound', sound: sHit.id }] },
    { comment: 'Touching a slime costs a life', conditions: [{ type: 'collide', a: hero.id, b: slime.id }], actions: lose },
    { comment: 'Falling into a pit costs a life', conditions: [{ type: 'outside', obj: hero.id }], actions: lose },
    { comment: 'Spikes hurt', conditions: [{ type: 'touchTile', obj: hero.id, flag: 'hazard' }], actions: lose },
    { comment: 'Game over: back to level 1', conditions: [{ type: 'counter', counter: 1, op: '==', value: 0 }], actions: [{ type: 'setCounter', counter: 1, value: 3 }, { type: 'setCounter', counter: 0, value: 0 }, { type: 'gotoScene', scene: l1.id }] },
  ];
  p.hud = [
    { counter: 0, x: 8, y: 8, digits: 5, enabled: true },
    { counter: 1, x: 240, y: 8, digits: 1, enabled: true },
  ];
  return p;
}
