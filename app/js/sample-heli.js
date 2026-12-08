// Engine Room - built-in sample project 3: "Rotor Rescue", a side-scrolling helicopter rescue game.
// Fly out from the base, land near the prisoner camps so the prisoners run aboard (8 seats),
// bring them back to the helipad, and dodge the tanks' flak and the homing drones.
// Shows: the Helicopter movement, ground-chasing objects, an invisible "beacon" object with a
// big collision box, unloading with a timer, tank turn markers made of tile flags.
import { newProject, newObject, newScene, newSound, newInstrument, newSong, newImage, ENV_PRESETS } from './model.js';
import { hexes, pad16, tileArt, tileFn, imageArt, imageFn, outline, bigLetter, smallLetter, rng, seq, bars } from './samplekit.js';

export function rotorRescueProject() {
  const p = newProject('Rotor Rescue');

  // ---------------------------------------------------------------- palettes
  const bg = hexes(['#7ec8f0', '#2f7d3a', '#57b45a', '#8a5a2b', '#5e3a18', '#b07a40', '#8a94a3', '#5c6470',
    '#c3cad4', '#6b7a3a', '#3b4420', '#ffffff', '#f2c14e', '#d9b36a', '#8c6a2e', '#5aa88a']);
  p.palettes.bg = Array.from({ length: 16 }, () => [...bg]);
  const sp = p.palettes.spr;
  sp[0] = hexes(pad16(['#000000', '#14202b', '#d64545', '#f07a6a', '#8c2b2b', '#9fd8ff', '#e6f6ff', '#c3cad4', '#6b7480', '#2b2f38', '#ffffff', '#f2c14e']));
  sp[1] = hexes(pad16(['#000000', '#14202b', '#000000', '#000000', '#000000', '#ffe066', '#ff9a2e', '#e8442e', '#ffffff', '#c3cad4', '#5a6072', '#a32020']));
  sp[2] = hexes(pad16(['#000000', '#16190c', '#6b7a3a', '#93a352', '#3b4420', '#2b2f38', '#6b7480']));
  sp[3] = hexes(pad16(['#000000', '#1a1a24', '#f5c9a0', '#f4f4f4', '#3b5ea8', '#4a2e1a']));
  sp[4] = hexes(pad16(['#000000', '#111827', '#8a94a3', '#c3cad4', '#ff3b3b', '#e6f6ff', '#4b5563']));

  // ---------------------------------------------------------------- tiles (BG palette 0)
  const sky = tileFn('Sky', () => 0);
  const grass = tileArt('Grass', ['22222222', '21222122', '11211121', '11111111', '33343333', '33333433', '43333333', '33333343'], 1);
  const dirt = tileArt('Dirt', ['33343333', '33333433', '43333353', '33333343', '35333333', '33343333', '33333334', '34333533'], 1);
  const padBase = (x, y) => (y === 0 ? 8 : y === 7 ? 7 : 6);
  const padL = tileFn('Helipad left', (x, y) => (x === 0 ? 7 : padBase(x, y)), 1 | 8);
  const padH1 = tileFn('Helipad H left', (x, y) => ((y >= 2 && y <= 6 && x === 3) || (y === 4 && x >= 3) ? 12 : padBase(x, y)), 1 | 8);
  const padH2 = tileFn('Helipad H right', (x, y) => ((y >= 2 && y <= 6 && x === 4) || (y === 4 && x <= 4) ? 12 : padBase(x, y)), 1 | 8);
  const padR = tileFn('Helipad right', (x, y) => (x === 7 ? 7 : padBase(x, y)), 1 | 8);
  const padLight = tileArt('Helipad lights', ['', '', '', '', '', '', '.c....c.', '77777777'], 8);   // goal flag, not solid
  const roof = tileArt('Hangar roof', ['aaaaaaaa', '99999999', '9a9a9a9a', '99999999', '99999999', '99999999', '99999999', 'aaaaaaaa'], 1);
  const wallT = tileFn('Hangar wall', (x) => (x % 3 === 1 ? 10 : 9), 1);
  const door = tileFn('Hangar door', (x, y) => (x === 0 || x === 7 ? 7 : y % 2 ? 10 : 7), 1);
  const win = tileFn('Hangar window', (x, y) => (x === 0 || x === 7 || y === 0 || y === 7 ? 9 : x === 1 || y === 1 ? 8 : 12), 1);
  const roofL = tileFn('Hut roof left', (x, y) => (y === 7 ? 14 : x >= 7 - y ? 13 : 0));
  const roofR = tileFn('Hut roof right', (x, y) => (y === 7 ? 14 : x <= y ? 13 : 0));
  const hutL = tileFn('Hut wall left', (x, y) => (x === 0 ? 14 : y % 3 === 2 ? 14 : 13));
  const hutR = tileFn('Hut wall right', (x, y) => (x === 7 ? 14 : x >= 2 && x <= 5 && y >= 2 ? 4 : y % 3 === 2 ? 14 : 13));
  const cloudL = tileArt('Cloud left', ['', '....bbbb', '..bbbbbb', '.bbbbbbb', 'bbbbbbbb', 'bbbbbbbb', '.8888888', '']);
  const cloudR = tileArt('Cloud right', ['', 'bbb.....', 'bbbbbb..', 'bbbbbbbb', 'bbbbbbbb', 'bbbbbbbb', '8888888.', '']);
  const hill = tileFn('Hill', () => 15);
  const hillL = tileFn('Hill slope left', (x, y) => (x >= 7 - y ? 15 : 0));
  const hillR = tileFn('Hill slope right', (x, y) => (x <= y ? 15 : 0));
  const rocks = ['', '', '', '', '..7.....', '.787..7.', '78887787', '77777777'];
  const rockR = tileArt('Rocks (tanks turn right)', rocks, 0x20);   // user 2
  const rockL = tileArt('Rocks (tanks turn left)', rocks, 0x40);    // user 3
  const BIG = {}, SMALL = {};
  for (const ch of 'ROTESCU') BIG[ch] = bigLetter(ch, 12, 4, 0);
  for (const ch of 'PRESUNMIOCLT') SMALL[ch] = smallLetter(ch, 11, 0);
  p.tiles = [sky, grass, dirt, padL, padH1, padH2, padR, padLight, roof, wallT, door, win, roofL, roofR, hutL, hutR,
    cloudL, cloudR, hill, hillL, hillR, rockR, rockL, ...Object.values(BIG).flat(), ...Object.values(SMALL)];
  const ti = (t) => p.tiles.indexOf(t);

  // ---------------------------------------------------------------- sprites
  const heli = (f) => {
    const S = 32, cx = 19, cy = 16, px = new Array(S * S).fill(0);
    const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < S && y < S) px[y * S + x] = c; };
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const e = ((x - cx) / 9.5) ** 2 + ((y - cy) / 6) ** 2;
      if (e <= 1) put(x, y, x >= cx + 3 && y <= cy ? 5 : y < cy - 3 ? 3 : y > cy + 3 ? 4 : 2);
    }
    put(cx + 5, cy - 3, 6); put(cx + 6, cy - 3, 6); put(cx + 6, cy - 2, 6);
    for (const [x, y] of [[cx - 4, cy - 2], [cx - 4, cy - 1], [cx - 4, cy], [cx - 5, cy - 1], [cx - 3, cy - 1]]) put(x, y, 10);   // white cross
    for (let x = 2; x <= 11; x++) for (let y = 13; y <= 15; y++) put(x, y, y === 15 ? 4 : 2);                        // tail boom
    for (let y = 8; y <= 13; y++) for (let x = 1; x <= 4 - Math.floor((13 - y) / 2); x++) put(x, y, 2);                // fin
    let out = outline(px, S, [2, 3, 4, 5, 6, 10]);
    const put2 = (x, y, c) => { if (x >= 0 && y >= 0 && x < S && y < S) out[y * S + x] = c; };
    for (let y = 7; y <= 10; y++) { put2(18, y, 9); put2(19, y, 9); }                                                // mast
    if (f === 0) { for (let x = 3; x <= 31; x++) put2(x, 6, x < 6 || x > 28 ? 8 : 7); for (let y = 7; y <= 13; y++) put2(3, y, 7); }
    else { for (let x = 9; x <= 28; x++) put2(x, 6, 8); put2(18, 6, 7); put2(19, 6, 7); for (let x = 0; x <= 6; x++) put2(x, 10, 8); }
    for (let x = 11; x <= 27; x++) put2(x, 25, 9);                                                                    // skids
    put2(28, 24, 9); put2(14, 23, 9); put2(14, 24, 9); put2(24, 23, 9); put2(24, 24, 9);
    return Object.assign(newImage('Helicopter ' + (f + 1), 32), { pixels: out, palette: 0 });
  };
  const heli1 = heli(0), heli2 = heli(1);
  const tank = (f) => {
    const px = new Array(256).fill(0), put = (x, y, c) => { px[y * 16 + x] = c; };
    for (let x = 1; x <= 14; x++) for (let y = 12; y <= 15; y++) if (!((x === 1 || x === 14) && (y === 12 || y === 15))) put(x, y, (y === 13 || y === 14) && (x + f * 2) % 4 === 1 ? 6 : 5);
    for (let x = 2; x <= 13; x++) for (let y = 9; y <= 11; y++) put(x, y, y === 9 ? 3 : 2);
    for (let x = 5; x <= 10; x++) for (let y = 6; y <= 8; y++) put(x, y, y === 6 ? 3 : 2);
    for (let y = 1; y <= 5; y++) { put(7, y, 4); put(8, y, 4); }
    return Object.assign(newImage('Tank ' + (f + 1), 16), { pixels: outline(px, 16, [2, 3, 4, 5, 6]), palette: 2 });
  };
  const tank1 = tank(0), tank2 = tank(1);
  const blank3 = ['', '', ''];
  const wave1 = imageArt('Prisoner 1', [...blank3, '......555.......', '.2...55555...2..', '.2...52225...2..', '..2..22222..2...', '...2.22222.2....', '....23333332....',
    '.....333333.....', '.....333333.....', '.....444444.....', '.....44..44.....', '.....44..44.....', '.....44..44.....', '....555..555....'], 3);
  const wave2 = imageArt('Prisoner 2', [...blank3, '......555.......', '.....55555......', '.....52225......', '.....22222......', '......222.......', '.2223333333222..',
    '.....333333.....', '.....333333.....', '.....444444.....', '.....44..44.....', '.....44..44.....', '.....44..44.....', '....555..555....'], 3);
  const runTop = [...blank3, '......555.......', '.....55555......', '.....52225......', '.....22222......', '......222.......', '....33333333....', '...2.333333.2...', '.....333333.....', '.....444444.....'];
  const run1 = imageArt('Running 1', [...runTop, '....44....44....', '...44......44...', '...4........4...', '..55........55..'], 3);
  const run2 = imageArt('Running 2', [...runTop, '.....44..44.....', '.....44..44.....', '.....4...4......', '....55..55......'], 3);
  const shell = imageArt('Flak', ['', '', '', '', '', '.......55.......', '......5885......', '......5665......', '......6776......', '.......77.......'], 1);
  const missile1 = imageArt('Missile 1', ['', '', '', '', '', '', '..1.............', '561aaaaaaaa77...', '651999999999771.', '..1.............'], 1);
  const missile2 = imageArt('Missile 2', ['', '', '', '', '', '', '..1.............', '651aaaaaaaa77...', '561999999999771.', '..1.............'], 1);
  const hbomb = imageArt('Bomb', ['', '', '', '', '......1aa1......', '.......aa.......', '......1991......', '.....199991.....', '.....199991.....', '.....199991.....', '......1991......', '.......77.......'], 1);
  const burst = (phase) => (x, y) => {
    const dx = x - 7.5, dy = y - 7.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const r = 8.2 * (0.72 + 0.28 * Math.cos(a * 7 + phase));
    if (d > r) return 0;
    const k = d / r;
    return k < 0.3 ? 8 : k < 0.55 ? 5 : k < 0.8 ? 6 : k < 0.93 ? 7 : 11;
  };
  const boom1 = imageFn('Explosion 1', burst(0), 1), boom2 = imageFn('Explosion 2', burst(Math.PI / 7), 1);
  const drone = (f) => {
    const px = new Array(256).fill(0), put = (x, y, c) => { px[y * 16 + x] = c; };
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (((x - 7.5) / 5) ** 2 + ((y - 9.5) / 3) ** 2 <= 1) put(x, y, y < 9 ? 3 : 2);
    put(7, 10, 4); put(8, 10, 4);
    for (let x = 2; x <= 13; x++) put(x, 6, 6);
    let out = outline(px, 16, [2, 3, 4, 6]);
    const rot = f === 0 ? [0, 1, 2, 3, 4, 11, 12, 13, 14, 15] : [1, 2, 3, 12, 13, 14];
    for (const x of rot) out[4 * 16 + x] = 5;
    out[5 * 16 + 2] = 6; out[5 * 16 + 13] = 6;
    return Object.assign(newImage('Drone ' + (f + 1), 16), { pixels: out, palette: 4 });
  };
  const drone1 = drone(0), drone2 = drone(1);
  const blank = Object.assign(newImage('Beacon (invisible)', 16), { palette: 0 });
  p.images = [heli1, heli2, tank1, tank2, wave1, wave2, run1, run2, shell, missile1, missile2, hbomb, boom1, boom2, drone1, drone2, blank];

  // ---------------------------------------------------------------- objects
  const obj = (name, props, flags = {}) => { const o = Object.assign(newObject(name), props); Object.assign(o.flags, { flip: false, front: true }, flags); return o; };
  const chopper = obj('Helicopter', { frames: [heli1.id, heli2.id], animSpeed: 3, palette: 0, movement: 'heli', speed: 1.5, gravity: 0.5, hitbox: { x: 5, y: 10, w: 24, h: 16 } },
    { solid: true, player: true, camera: true, stayIn: true, flip: true, animAlways: true });
  const prisoner = obj('Prisoner', { frames: [wave1.id, wave2.id], animSpeed: 14, palette: 3, movement: 'static', hitbox: { x: 4, y: 3, w: 8, h: 13 } }, { animAlways: true });
  const runner = obj('Runner', { frames: [run1.id, run2.id], animSpeed: 6, palette: 3, movement: 'chase', speed: 0.75, gravity: 0.25, maxFall: 3, hitbox: { x: 4, y: 3, w: 8, h: 13 } },
    { solid: true, flip: true });
  const walker = obj('Rescued', { frames: [run1.id, run2.id], animSpeed: 6, palette: 3, movement: 'linear', speed: 0.75, dir: 1, hitbox: { x: 4, y: 3, w: 8, h: 13 } }, { flip: true, killOut: true });
  const beacon = obj('Landing beacon', { frames: [blank.id], palette: 0, movement: 'static', hitbox: { x: 0, y: 0, w: 208, h: 48 } }, { front: false });
  const tankO = obj('Tank', { frames: [tank1.id, tank2.id], animSpeed: 8, palette: 2, movement: 'patrolH', speed: 0.4, gravity: 0.25, maxFall: 3, hitbox: { x: 1, y: 6, w: 14, h: 10 } },
    { solid: true, flip: true });
  const flak = obj('Flak', { frames: [shell.id], palette: 1, movement: 'linear', speed: 1.5, dir: 2, hitbox: { x: 6, y: 5, w: 4, h: 5 } }, { killOut: true });
  const missile = obj('Missile', { frames: [missile1.id, missile2.id], animSpeed: 3, palette: 1, movement: 'linear', speed: 4, hitbox: { x: 2, y: 6, w: 13, h: 4 } },
    { solid: true, killOut: true, flip: true, animAlways: true });
  const bombO = obj('Bomb', { frames: [hbomb.id], palette: 1, movement: 'linear', speed: 2.5, dir: 3, hitbox: { x: 5, y: 4, w: 6, h: 8 } }, { solid: true, killOut: true });
  const boom = obj('Explosion', { frames: [boom1.id, boom2.id], animSpeed: 4, palette: 1, movement: 'static', hitbox: { x: 4, y: 4, w: 8, h: 8 } }, { animAlways: true });
  const droneO = obj('Drone', { frames: [drone1.id, drone2.id], animSpeed: 3, palette: 4, movement: 'chase', speed: 0.5, gravity: 0, hitbox: { x: 2, y: 4, w: 12, h: 9 } }, { animAlways: true });
  const showHeli = obj('Title helicopter', { frames: [heli1.id, heli2.id], animSpeed: 3, palette: 0, movement: 'static' }, { animAlways: true, flip: false });
  p.objects = [chopper, prisoner, runner, walker, beacon, tankO, flak, missile, bombO, boom, droneO, showHeli];

  // ---------------------------------------------------------------- counters, sounds
  p.counters[2] = { name: 'On board', initial: 0 };
  p.counters[3] = { name: 'Rescued', initial: 0 };
  const snd = (name, v) => Object.assign(newSound(name), v);
  const sMissile = snd('Missile', { wave: 'saw', volume: 24, period: 90, delta: 6, length: 10, decay: 1 });
  const sDrop = snd('Bomb drop', { wave: 'square', volume: 20, period: 150, delta: 14, length: 18, decay: 1 });
  const sBoom = snd('Explosion', { wave: 'noise', volume: 31, period: 4, delta: 0, length: 36, decay: 1 });
  const sBoard = snd('Climb aboard', { wave: 'triangle', volume: 28, period: 300, delta: -14, length: 8, decay: 0 });
  const sUnload = snd('Safe at base', { wave: 'square', volume: 22, period: 200, delta: -8, length: 8, decay: 0 });
  const sCrash = snd('Helicopter hit', { wave: 'noise', volume: 31, period: 2, delta: 0, length: 60, decay: 2 });
  const sOops = snd('Prisoner hurt', { wave: 'saw', volume: 26, period: 500, delta: 20, length: 20, decay: 1 });
  const sFlak = snd('Flak', { wave: 'square', volume: 16, period: 70, delta: 4, length: 6, decay: 0 });
  const sClear = snd('Mission complete', { wave: 'triangle', volume: 30, period: 420, delta: -9, length: 44, decay: 0 });
  const sStart = snd('Start', { wave: 'square', volume: 24, period: 200, delta: -5, length: 16, decay: 0 });
  p.sounds = [sMissile, sDrop, sBoom, sBoard, sUnload, sCrash, sOops, sFlak, sClear, sStart];

  // ---------------------------------------------------------------- music: a march
  const inst = (name, kind, env, extra = {}) => Object.assign(newInstrument(name, kind), { env: [...env] }, extra);
  p.instruments = [
    inst('Brass', 'pulse25', [28, 30, 31, 30, 29, 28, 27, 26, 25, 24]),
    inst('Arp', 'square', [16, 15, 13, 11, 9, 8]),
    inst('Bass', 'triangle', [31, 31, 30, 29, 28, 27, 26, 25]),
    inst('Kick', 'sine', ENV_PRESETS.drum, { sweep: 24 }),
    inst('Snare', 'square', [30, 26, 22, 17, 12, 7, 3, 0], { noise: true, noisePitch: 22 }),
    inst('Hat', 'square', ENV_PRESETS.hat, { noise: true, noisePitch: 30 }),
  ];
  const arp = (a, b, c) => `${a} . ${b} . ${c} . ${b} . ${a} . ${b} . ${c} . ${b} .`;
  const march = (r, f) => `${r} . . . ${f} . . . ${r} . . . ${f} . ${r} .`;
  const kick = 'C3 . . . . . . . C3 . . . . . . .';
  const perc = '. . G4 . C4 . G4 . . . G4 . C4 . C4 C4';
  const percIns = (cells) => cells.map((c) => (Array.isArray(c) ? [c[0], c[0] === 43 ? 5 : 4] : c));
  const pattern = (name, lead, ch2, ch3) => ({ id: 'pat_rr_' + name, name, ch: [seq(lead, 0), seq(ch2, 1), seq(ch3, 2), seq(bars(kick, kick), 3), percIns(seq(bars(perc, perc), 4))] });
  const song = newSong('Rotor Rescue March');
  song.tempo = 7;
  song.patterns = [
    pattern('A1', bars('D5 . . . F#5 . A5 . . . F#5 . D5 . E5 .', 'F#5 . . . D5 . B4 . . . D5 . F#5 . . .'),
      bars(arp('D4', 'F#4', 'A4'), arp('B3', 'D4', 'F#4')), bars(march('D2', 'A2'), march('B1', 'F#2'))),
    pattern('A2', bars('G5 . . . B5 . G5 . D5 . . . G5 . A5 .', 'A5 . . . . . E5 . C#5 . E5 . A5 . - .'),
      bars(arp('G3', 'B3', 'D4'), arp('A3', 'C#4', 'E4')), bars(march('G1', 'D2'), march('A1', 'E2'))),
    pattern('B1', bars('A5 . B5 . A5 . F#5 . D5 . . . F#5 . A5 .', 'B5 . . . A5 . F#5 . D5 . . . B4 . D5 .'),
      bars(arp('D4', 'F#4', 'A4'), arp('B3', 'D4', 'F#4')), bars(march('D2', 'A2'), march('B1', 'F#2'))),
    pattern('B2', bars('G5 . A5 . B5 . D6 . . . B5 . G5 . B5 .', 'A5 . . . . . . . E5 . A5 . C#6 . - .'),
      bars(arp('G3', 'B3', 'D4'), arp('A3', 'C#4', 'E4')), bars(march('G1', 'D2'), march('A1', 'E2'))),
  ];
  song.order = [0, 1, 0, 1, 2, 3, 2, 3];
  song.loop = 0;
  p.songs = [song];

  // ---------------------------------------------------------------- scenes
  const GROUND = 25;                  // tile row of the ground surface
  const FEET = GROUND * 8 - 16;       // y of a 16x16 object standing on the ground
  const PAD = 8;                      // first tile column of the helipad (the hangar ends at column 5)
  const HOME = { x: PAD * 8 + 16 - 17, y: GROUND * 8 - 26 };   // helicopter parked in the middle of the pad
  const put = (s, x, y, t) => { if (x >= 0 && x < 64 && y >= 0 && y < 64) s.map[y * 64 + x] = ti(t); };
  const baseLand = (s, w) => {
    for (let x = 0; x < w; x++) { put(s, x, GROUND, grass); for (let y = GROUND + 1; y < 30; y++) put(s, x, y, dirt); }
    [padL, padH1, padH2, padR].forEach((t, i) => { put(s, PAD + i, GROUND, t); put(s, PAD + i, GROUND - 1, padLight); });
    for (let x = 0; x <= 5; x++) { put(s, x, 19, roof); for (let y = 20; y <= 24; y++) put(s, x, y, wallT); }
    put(s, 1, 21, win); put(s, 4, 21, win);
    for (let y = 22; y <= 24; y++) { put(s, 2, y, door); put(s, 3, y, door); }
  };
  const decorate = (s, w, seed, keepClear) => {
    const r = rng(seed);
    for (let k = 0; k < w / 10; k++) { const x = 2 + Math.floor(r() * (w - 4)), y = 2 + Math.floor(r() * 9); put(s, x, y, cloudL); put(s, x + 1, y, cloudR); }
    for (let x = 12; x < w - 4; x += 6 + Math.floor(r() * 8)) {
      const hw = 2 + Math.floor(r() * 3);
      if ([...Array(hw + 2).keys()].some((d) => keepClear.has(x + d))) continue;
      put(s, x, 24, hillL); for (let d = 1; d <= hw; d++) { put(s, x + d, 24, hill); if (d > 1 && d < hw) put(s, x + d, 23, hill); }
      put(s, x + hw + 1, 24, hillR);
      if (hw > 2) { put(s, x + 1, 23, hillL); put(s, x + hw, 23, hillR); }
    }
  };
  const mission = (name, seed, camps, tanks, drones) => {
    const s = newScene(name);
    s.width = 64; s.height = 30;
    baseLand(s, 64);
    const keep = new Set();
    for (const [col] of camps) for (let d = -3; d <= 6; d++) keep.add(col + d);
    for (const [a, b] of tanks) { keep.add(a); keep.add(b); }
    decorate(s, 64, seed, keep);
    s.instances.push({ obj: chopper.id, x: HOME.x, y: HOME.y });
    const r = rng(seed + 1);
    for (const [col, n] of camps) {
      put(s, col, 22, roofL); put(s, col + 1, 22, roofR); put(s, col, 23, hutL); put(s, col + 1, 23, hutR); put(s, col, 24, hutL); put(s, col + 1, 24, hutR);
      for (let i = 0; i < n; i++) s.instances.push({ obj: prisoner.id, x: (col - 2) * 8 + i * 12 + Math.floor(r() * 4), y: FEET });
    }
    for (const [a, b] of tanks) {
      put(s, a, 24, rockR); put(s, b, 24, rockL);
      s.instances.push({ obj: tankO.id, x: Math.floor((a + b) / 2) * 8, y: FEET, dir: r() < 0.5 ? 0 : 1 });
    }
    s.events = [
      { comment: 'Every prisoner is safe (or lost): mission complete',
        conditions: [{ type: 'count', obj: prisoner.id, op: '==', value: 0 }, { type: 'count', obj: runner.id, op: '==', value: 0 }, { type: 'counter', counter: 2, op: '==', value: 0 }],
        actions: [{ type: 'playSound', sound: sClear.id }, { type: 'addCounter', counter: 0, value: 1000 }, { type: 'nextScene' }] },
    ];
    if (drones) s.events.push({ comment: 'Enemy drones arrive from the east', conditions: [{ type: 'every', frames: drones.every }, { type: 'count', obj: droneO.id, op: '<', value: drones.max }],
      actions: [{ type: 'create', obj: droneO.id, at: null, dx: 488, dy: 32, dir: 'default' }] });
    return s;
  };
  const textRow = (s, y, x0, word) => [...word].forEach((ch, i) => { if (SMALL[ch]) put(s, x0 + i, y, SMALL[ch]); });
  const bigRow = (s, y, x0, word) => [...word].forEach((ch, i) => BIG[ch]?.forEach((t, k) => put(s, x0 + i * 2 + (k & 1), y + (k >> 1), t)));
  const screen = (name) => { const s = newScene(name); s.width = 32; s.height = 30; s.hideHud = true; baseLand(s, 32); for (const [x, y] of [[2, 2], [26, 3], [4, 15], [25, 16]]) { put(s, x, y, cloudL); put(s, x + 1, y, cloudR); } put(s, 13, 24, hillL); put(s, 14, 24, hill); put(s, 15, 24, hillR); return s; };

  const title = screen('Title');
  bigRow(title, 4, 11, 'ROTOR');
  bigRow(title, 7, 10, 'RESCUE');
  textRow(title, 12, 11, 'PRESS RUN');
  title.instances.push({ obj: showHeli.id, x: 150, y: 130 });
  put(title, 20, 22, roofL); put(title, 21, 22, roofR); put(title, 20, 23, hutL); put(title, 21, 23, hutR); put(title, 20, 24, hutL); put(title, 21, 24, hutR);
  title.instances.push({ obj: prisoner.id, x: 184, y: FEET }, { obj: prisoner.id, x: 200, y: FEET });
  title.music = song.id;
  const startGame = [{ type: 'setCounter', counter: 0, value: 0 }, { type: 'setCounter', counter: 1, value: 3 }, { type: 'setCounter', counter: 2, value: 0 },
    { type: 'setCounter', counter: 3, value: 0 }, { type: 'playSound', sound: sStart.id }, { type: 'nextScene' }];
  title.events = [
    { comment: 'Start the game', conditions: [{ type: 'pressed', button: 'RUN' }], actions: startGame },
    { comment: 'Button I also starts', conditions: [{ type: 'pressed', button: 'I' }], actions: startGame },
  ];

  const m1 = mission('Mission 1', 11, [[34, 4]], [[20, 30]], null);
  const m2 = mission('Mission 2', 22, [[28, 4], [54, 4]], [[16, 26], [38, 50]], { every: 240, max: 1 });
  const m3 = mission('Mission 3', 33, [[24, 3], [42, 4], [58, 4]], [[14, 22], [32, 40], [47, 55]], { every: 180, max: 2 });

  const done = screen('Mission Complete');
  textRow(done, 9, 12, 'MISSION');
  textRow(done, 11, 12, 'COMPLETE');
  textRow(done, 15, 11, 'PRESS RUN');
  done.hideHud = false;
  done.music = 'stop';
  done.events = [{ comment: 'Back to the title', conditions: [{ type: 'pressed', button: 'RUN' }], actions: [{ type: 'gotoScene', scene: title.id }] }];

  p.scenes = [title, m1, m2, m3, done];
  p.startScene = title.id;

  // ---------------------------------------------------------------- global events
  const crash = [
    { type: 'create', obj: boom.id, at: chopper.id, dx: 8, dy: 8, dir: 'default' },
    { type: 'subCounter', counter: 1, value: 1 }, { type: 'setCounter', counter: 2, value: 0 }, { type: 'playSound', sound: sCrash.id },
    { type: 'setPos', obj: chopper.id, x: HOME.x, y: HOME.y }, { type: 'stop', obj: chopper.id },
  ];
  const kill = (shot, target, points, destroyShot = true) => ({
    comment: `${shot.name} destroys a ${target.name.toLowerCase()}`, conditions: [{ type: 'collide', a: shot.id, b: target.id }],
    actions: [{ type: 'create', obj: boom.id, at: target.id, dx: 0, dy: 0, dir: 'default' }, { type: 'destroy', obj: target.id },
      ...(destroyShot ? [{ type: 'destroy', obj: shot.id }] : []), { type: 'addCounter', counter: 0, value: points }, { type: 'playSound', sound: sBoom.id }],
  });
  const hurt = (shot, who) => ({
    comment: `Careful! ${shot.name} hits a prisoner`, conditions: [{ type: 'collide', a: shot.id, b: who.id }],
    actions: [{ type: 'destroy', obj: who.id }, { type: 'destroy', obj: shot.id }, { type: 'subCounter', counter: 0, value: 200 }, { type: 'playSound', sound: sOops.id }],
  });
  p.globalEvents = [
    { comment: 'Fire a missile forward (max 2)', conditions: [{ type: 'pressed', button: 'I' }, { type: 'count', obj: missile.id, op: '<', value: 2 }],
      actions: [{ type: 'create', obj: missile.id, at: chopper.id, dx: 22, dy: 12, dir: 'same' }, { type: 'playSound', sound: sMissile.id }] },
    { comment: 'Missiles burn out after about 180 pixels', conditions: [{ type: 'each', obj: missile.id }], actions: [{ type: 'addValue', obj: missile.id, value: 1 }] },
    { conditions: [{ type: 'each', obj: missile.id }, { type: 'value', obj: missile.id, op: '>=', value: 45 }], actions: [{ type: 'destroy', obj: missile.id }] },
    { comment: 'Drop a bomb on tanks (max 1)', conditions: [{ type: 'pressed', button: 'II' }, { type: 'count', obj: bombO.id, op: '<', value: 1 }],
      actions: [{ type: 'create', obj: bombO.id, at: chopper.id, dx: 9, dy: 18, dir: 3 }, { type: 'playSound', sound: sDrop.id }] },
    { comment: 'The landing beacon only exists while the helicopter is on the ground', conditions: [{ type: 'every', frames: 1 }], actions: [{ type: 'destroy', obj: beacon.id }] },
    { conditions: [{ type: 'onGround', obj: chopper.id }], actions: [{ type: 'create', obj: beacon.id, at: chopper.id, dx: -88, dy: -16, dir: 'default' }] },
    { comment: 'Prisoners near the landed helicopter run to it', conditions: [{ type: 'collide', a: beacon.id, b: prisoner.id }],
      actions: [{ type: 'create', obj: runner.id, at: prisoner.id, dx: 0, dy: 0, dir: 'default' }, { type: 'destroy', obj: prisoner.id }] },
    { comment: 'Runners give up after a while and wait again', conditions: [{ type: 'each', obj: runner.id }], actions: [{ type: 'addValue', obj: runner.id, value: 1 }] },
    { conditions: [{ type: 'each', obj: runner.id }, { type: 'value', obj: runner.id, op: '>=', value: 200 }],
      actions: [{ type: 'create', obj: prisoner.id, at: runner.id, dx: 0, dy: 0, dir: 'default' }, { type: 'destroy', obj: runner.id }] },
    { comment: 'Climb aboard (8 seats)', conditions: [{ type: 'collide', a: chopper.id, b: runner.id }, { type: 'onGround', obj: chopper.id }, { type: 'counter', counter: 2, op: '<', value: 8 }],
      actions: [{ type: 'destroy', obj: runner.id }, { type: 'addCounter', counter: 2, value: 1 }, { type: 'playSound', sound: sBoard.id }] },
    { comment: 'Landed on the helipad: unload one passenger every 12 frames',
      conditions: [{ type: 'touchTile', obj: chopper.id, flag: 'goal' }, { type: 'onGround', obj: chopper.id }, { type: 'counter', counter: 2, op: '>', value: 0 }, { type: 'every', frames: 12 }],
      actions: [{ type: 'subCounter', counter: 2, value: 1 }, { type: 'addCounter', counter: 3, value: 1 }, { type: 'addCounter', counter: 0, value: 100 },
        { type: 'create', obj: walker.id, at: chopper.id, dx: 6, dy: 10, dir: 1 }, { type: 'playSound', sound: sUnload.id }] },
    { comment: 'Rescued prisoners walk into the hangar', conditions: [{ type: 'each', obj: walker.id }], actions: [{ type: 'addValue', obj: walker.id, value: 1 }] },
    { conditions: [{ type: 'each', obj: walker.id }, { type: 'value', obj: walker.id, op: '>=', value: 64 }], actions: [{ type: 'destroy', obj: walker.id }] },
    { comment: 'Tanks fire flak upwards', conditions: [{ type: 'each', obj: tankO.id }, { type: 'every', frames: 90 }, { type: 'random', percent: 60 }],
      actions: [{ type: 'create', obj: flak.id, at: tankO.id, dx: 0, dy: -6, dir: 2 }, { type: 'playSound', sound: sFlak.id }] },
    { comment: 'Tanks turn at the rocks (tile flags User 2 / User 3)', conditions: [{ type: 'touchTile', obj: tankO.id, flag: 'user2' }], actions: [{ type: 'setVX', obj: tankO.id, value: 0.4 }] },
    { conditions: [{ type: 'touchTile', obj: tankO.id, flag: 'user3' }], actions: [{ type: 'setVX', obj: tankO.id, value: -0.4 }] },
    kill(missile, tankO, 200), kill(bombO, tankO, 200), kill(missile, droneO, 300),
    hurt(missile, prisoner), hurt(missile, runner), hurt(bombO, prisoner), hurt(bombO, runner),
    { comment: 'Flak hits a running prisoner', conditions: [{ type: 'collide', a: flak.id, b: runner.id }], actions: [{ type: 'destroy', obj: runner.id }, { type: 'destroy', obj: flak.id }, { type: 'playSound', sound: sOops.id }] },
    { comment: 'Explosions fade', conditions: [{ type: 'each', obj: boom.id }], actions: [{ type: 'addValue', obj: boom.id, value: 1 }] },
    { conditions: [{ type: 'each', obj: boom.id }, { type: 'value', obj: boom.id, op: '>=', value: 20 }], actions: [{ type: 'destroy', obj: boom.id }] },
    { comment: 'Hit by flak: passengers are lost, back to base', conditions: [{ type: 'collide', a: chopper.id, b: flak.id }], actions: [{ type: 'destroy', obj: flak.id }, ...crash] },
    { comment: 'Rammed by a drone', conditions: [{ type: 'collide', a: chopper.id, b: droneO.id }],
      actions: [{ type: 'create', obj: boom.id, at: droneO.id, dx: 0, dy: 0, dir: 'default' }, { type: 'destroy', obj: droneO.id }, ...crash] },
    { comment: 'Game over: back to the title', conditions: [{ type: 'counter', counter: 1, op: '==', value: 0 }], actions: [{ type: 'setCounter', counter: 1, value: 3 }, { type: 'gotoScene', scene: title.id }] },
  ];
  p.hud = [
    { counter: 0, x: 8, y: 6, digits: 5, enabled: true },
    { counter: 2, x: 120, y: 6, digits: 1, enabled: true },
    { counter: 3, x: 144, y: 6, digits: 2, enabled: true },
    { counter: 1, x: 236, y: 6, digits: 1, enabled: true },
  ];
  return p;
}
