// Engine Room - ROM builder
// Turns a project (see model.js) + the prebuilt engine (engine/engine.bin, banks 0-1)
// into a HuCard image (.pce).  Works in the browser and in Node.
//
// ROM layout
//   bank 0      engine core ($E000)
//   bank 1      engine events/sound ($4000)
//   banks 2-4   data image ($6000-$BFFF) - header, palettes, types, scenes, events...
//   banks 5..   graphics and map banks, paged in at $C000

export const MOVES = ['static', 'eight', 'platform', 'bounce', 'patrolH', 'patrolV', 'chase', 'linear', 'heli'];
export const WAVES = ['square', 'saw', 'triangle', 'noise'];
export const BUTTONS = { I: 0x01, II: 0x02, SELECT: 0x04, RUN: 0x08, UP: 0x10, RIGHT: 0x20, DOWN: 0x40, LEFT: 0x80 };
export const TILE_FLAGS = { solid: 0x01, platform: 0x02, hazard: 0x04, goal: 0x08, user1: 0x10, user2: 0x20, user3: 0x40, user4: 0x80 };
export const OPS = { '==': 0, '!=': 1, '<': 2, '>=': 3, '>': 4, '<=': 5 };
export const OBJ_FLAGS = { solid: 0x01, camera: 0x02, killOut: 0x04, flip: 0x08, front: 0x10, player: 0x20, animAlways: 0x40, stayIn: 0x80 };

export const COND = {
  collide: 1, each: 2, outside: 3, touchTile: 4, pressed: 5, held: 6, notHeld: 7, every: 8,
  counter: 9, count: 10, start: 11, random: 12, onGround: 13, hitWall: 14, value: 15,
};
export const ACT = {
  destroy: 1, create: 2, setVX: 3, setVY: 4, reverseX: 5, reverseY: 6, stop: 7, jump: 8,
  setPos: 9, moveBy: 10, setValue: 11, addValue: 12, setDir: 13, addCounter: 14, subCounter: 15,
  setCounter: 16, gotoScene: 17, nextScene: 18, restartScene: 19, playSound: 20, playMusic: 21, stopMusic: 22, breakTiles: 23, snapGrid: 24,
};
const ITERATORS = new Set(['collide', 'each', 'outside', 'touchTile']);

export const LIMITS = { types: 64, scenes: 32, tiles: 256, sounds: 32, spriteCells: 242, mapW: 64, mapH: 64, objects: 32, songs: 32, instruments: 16, musicChannels: 5, noiseChannel: 4 };
const DATA_BASE = 0x6000, DATA_SIZE = 0x6000, WIN = 0xC000, FIRST_BLOB_BANK = 5;
const TGT_A = 0xFE, TGT_B = 0xFD, TGT_NONE = 0xFF;

// 3x5-ish 8x8 digit font for the HUD (bit 7 = left pixel)
const DIGITS = [
  [0x3C, 0x66, 0x6E, 0x76, 0x66, 0x66, 0x3C, 0x00], [0x18, 0x38, 0x18, 0x18, 0x18, 0x18, 0x7E, 0x00],
  [0x3C, 0x66, 0x06, 0x1C, 0x30, 0x60, 0x7E, 0x00], [0x3C, 0x66, 0x06, 0x1C, 0x06, 0x66, 0x3C, 0x00],
  [0x0C, 0x1C, 0x3C, 0x6C, 0x7E, 0x0C, 0x0C, 0x00], [0x7E, 0x60, 0x7C, 0x06, 0x06, 0x66, 0x3C, 0x00],
  [0x1C, 0x30, 0x60, 0x7C, 0x66, 0x66, 0x3C, 0x00], [0x7E, 0x06, 0x0C, 0x18, 0x30, 0x30, 0x30, 0x00],
  [0x3C, 0x66, 0x66, 0x3C, 0x66, 0x66, 0x3C, 0x00], [0x3C, 0x66, 0x66, 0x3E, 0x06, 0x0C, 0x38, 0x00],
];

class BuildError extends Error {}
const fail = (msg) => { throw new BuildError(msg); };

const fx88 = (v) => { const n = Math.round((Number(v) || 0) * 256); return Math.max(-32768, Math.min(32767, n)) & 0xFFFF; };
const s16 = (v) => (Math.round(Number(v) || 0) & 0xFFFF);
const u8 = (v) => (Math.round(Number(v) || 0) & 0xFF);

// ------------------------------------------------------------------ graphics encoders
export function encodeTile(pixels) {
  const out = new Uint8Array(32);
  for (let y = 0; y < 8; y++) {
    let p0 = 0, p1 = 0, p2 = 0, p3 = 0;
    for (let x = 0; x < 8; x++) {
      const c = pixels[y * 8 + x] & 15, bit = 0x80 >> x;
      if (c & 1) p0 |= bit; if (c & 2) p1 |= bit; if (c & 4) p2 |= bit; if (c & 8) p3 |= bit;
    }
    out[y * 2] = p0; out[y * 2 + 1] = p1; out[16 + y * 2] = p2; out[17 + y * 2] = p3;
  }
  return out;
}

// one 16x16 sprite cell taken from an image at (ox, oy)
export function encodeSpriteCell(pixels, w, ox, oy) {
  const out = new Uint8Array(128);
  for (let y = 0; y < 16; y++) {
    const planes = [0, 0, 0, 0];
    for (let x = 0; x < 16; x++) {
      const c = pixels[(oy + y) * w + ox + x] & 15, bit = 0x8000 >> x;
      for (let p = 0; p < 4; p++) if (c & (1 << p)) planes[p] |= bit;
    }
    for (let p = 0; p < 4; p++) {
      const o = (p * 16 + y) * 2;
      out[o] = planes[p] & 0xFF; out[o + 1] = planes[p] >> 8;
    }
  }
  return out;
}

function digitCell(d) {
  const px = new Array(256).fill(0);
  DIGITS[d].forEach((row, y) => { for (let x = 0; x < 8; x++) if (row & (0x80 >> x)) px[y * 16 + x] = 1; });
  return encodeSpriteCell(px, 16, 0, 0);
}

// ------------------------------------------------------------------ data image writer
class Writer {
  constructor(base, size) { this.base = base; this.buf = new Uint8Array(size); this.pos = 0; this.fix = []; }
  get addr() { return this.base + this.pos; }
  ensure(n) { if (this.pos + n > this.buf.length) fail(`Game data is larger than ${this.buf.length / 1024} KB. Remove some events, objects or instances.`); }
  u8(v) { this.ensure(1); this.buf[this.pos++] = v & 0xFF; }
  u16(v) { this.u8(v); this.u8(v >> 8); }
  bytes(a) { this.ensure(a.length); this.buf.set(a, this.pos); this.pos += a.length; }
  ptr(label) { this.fix.push([this.pos, label]); this.u16(0); }
  patch(labels) { for (const [pos, l] of this.fix) { const a = labels[l]; if (a === undefined) fail('internal: missing label ' + l); this.buf[pos] = a & 0xFF; this.buf[pos + 1] = a >> 8; } }
}

// ------------------------------------------------------------------ build
export function buildRom(project, engine) {
  const warnings = [];
  try {
    const rom = build(project, engine instanceof Uint8Array ? engine : new Uint8Array(engine), warnings);
    return { ok: true, rom: rom.rom, report: rom.report, warnings };
  } catch (e) {
    if (e instanceof BuildError) return { ok: false, error: e.message, warnings };
    throw e;
  }
}

function build(p, engine, warnings) {
  if (!engine || engine.length !== 16384) fail('engine.bin missing or wrong size (expected 16384 bytes)');
  const objects = p.objects || [], scenes = p.scenes || [], images = p.images || [], tiles = p.tiles || [];
  if (!scenes.length) fail('The project needs at least one scene.');
  if (objects.length > LIMITS.types) fail(`Too many object types (${objects.length}/${LIMITS.types}).`);
  if (scenes.length > LIMITS.scenes) fail(`Too many scenes (${scenes.length}/${LIMITS.scenes}).`);
  if (tiles.length > LIMITS.tiles) fail(`Too many tiles (${tiles.length}/${LIMITS.tiles}).`);
  if ((p.sounds || []).length > LIMITS.sounds) fail(`Too many sounds (max ${LIMITS.sounds}).`);

  const typeIndex = new Map(objects.map((o, i) => [o.id, i]));
  const sceneIndex = new Map(scenes.map((s, i) => [s.id, i]));
  const soundIndex = new Map((p.sounds || []).map((s, i) => [s.id, i]));
  const songs = p.songs || [], instruments = p.instruments || [];
  if (songs.length > LIMITS.songs) fail(`Too many songs (${songs.length}/${LIMITS.songs}).`);
  if (instruments.length > LIMITS.instruments) fail(`Too many instruments (${instruments.length}/${LIMITS.instruments}).`);
  const songIndex = new Map(songs.map((s, i) => [s.id, i]));
  const imageById = new Map(images.map((im) => [im.id, im]));

  // ---- sprite VRAM allocation: images used by objects; 32x32 first (aligned to 4 cells)
  const used = [];
  for (const o of objects) for (const id of o.frames || []) if (imageById.has(id) && !used.includes(id)) used.push(id);
  const big = used.filter((id) => imageById.get(id).w === 32), small = used.filter((id) => imageById.get(id).w !== 32);
  const cellOf = new Map();
  const cells = [];
  for (const id of big) {
    const im = imageById.get(id);
    cellOf.set(id, cells.length);
    cells.push(encodeSpriteCell(im.pixels, 32, 0, 0), encodeSpriteCell(im.pixels, 32, 16, 0), encodeSpriteCell(im.pixels, 32, 0, 16), encodeSpriteCell(im.pixels, 32, 16, 16));
  }
  for (const id of small) { const im = imageById.get(id); cellOf.set(id, cells.length); cells.push(encodeSpriteCell(im.pixels, 16, 0, 0)); }
  const digitCell0 = cells.length;
  for (let d = 0; d < 10; d++) cells.push(digitCell(d));
  if (cells.length > 252) fail(`Sprite graphics use ${cells.length} of 252 cells of 16x16. Remove some frames.`);
  const codeOf = (id) => 0x200 + cellOf.get(id) * 2;

  // ---- blob banks
  const banks = []; // each: Uint8Array(8192)
  const vlist = [];
  function addBlob(bytes, vramWordAddr) {
    for (let off = 0; off < bytes.length; off += 8192) {
      const chunk = bytes.subarray(off, Math.min(bytes.length, off + 8192));
      const bank = new Uint8Array(8192).fill(0xFF);
      bank.set(chunk);
      banks.push(bank);
      const bankNo = FIRST_BLOB_BANK + banks.length - 1;
      vlist.push({ bank: bankNo, src: WIN, vram: vramWordAddr + off / 2, len: chunk.length });
    }
  }
  if (tiles.length) {
    const tb = new Uint8Array(tiles.length * 32);
    tiles.forEach((t, i) => tb.set(encodeTile(t.pixels), i * 32));
    addBlob(tb, 0x1000);
  }
  const sb = new Uint8Array(cells.length * 128);
  cells.forEach((c, i) => sb.set(c, i * 128));
  addBlob(sb, 0x4000);

  const sceneBank = [];
  for (const s of scenes) {
    const w = clamp(s.width | 0, 32, 64), h = clamp(s.height | 0, 30, 64);
    const map = new Uint8Array(8192);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const cell = (x < w && y < h && s.map) ? (s.map[y * 64 + x] | 0) : 0;
      const tile = cell & 0xFF, pal = (cell >> 8) & 0x0F;
      const word = (pal << 12) | (0x100 + (tile < tiles.length ? tile : 0));
      map[(y * 64 + x) * 2] = word & 0xFF; map[(y * 64 + x) * 2 + 1] = word >> 8;
    }
    banks.push(map);
    sceneBank.push(FIRST_BLOB_BANK + banks.length - 1);
  }

  // ---- music: songs packed into blob banks (each song must fit in one 8 KB bank)
  const songLoc = [];
  let mBank = null, mOff = 8192;
  songs.forEach((song, i) => {
    let bytes;
    try { bytes = encodeSong(song, WIN, instruments.length); } catch (e) { if (e instanceof BuildError) fail(`Song "${song.name}": ${e.message}`); throw e; }
    if (bytes.length > 8192) fail(`Song "${song.name}" needs ${bytes.length} bytes; a song can use at most 8192.`);
    if (mOff + bytes.length > 8192) { mBank = new Uint8Array(8192).fill(0xFF); banks.push(mBank); mOff = 0; mBank.no = FIRST_BLOB_BANK + banks.length - 1; }
    bytes = encodeSong(song, WIN + mOff, instruments.length);
    mBank.set(bytes, mOff);
    songLoc.push({ bank: mBank.no, addr: WIN + mOff });
    mOff += bytes.length;
    for (const pat of song.patterns || []) (pat.ch || []).forEach((col, c) => {
      if (c === LIMITS.noiseChannel) return;
      if ((col || []).some((cell) => Array.isArray(cell) && instruments[cell[1]]?.noise)) warnings.push(`Song "${song.name}": noise instruments only sound on channel 5; channel ${c + 1} plays them as tones.`);
    });
  });

  // ---- timers (one slot per distinct "every N frames")
  const timerSlots = [];
  const timerSlot = (n) => {
    n = clamp(Math.round(n) || 1, 1, 255);
    let i = timerSlots.indexOf(n);
    if (i < 0) { if (timerSlots.length >= 16) fail('Too many different "Every N frames" timers (max 16).'); timerSlots.push(n); i = timerSlots.length - 1; }
    return i;
  };

  // ---- data image
  const W = new Writer(DATA_BASE, DATA_SIZE);
  const L = {};
  // header
  W.bytes([0x50, 0x43, 0x45, 0x4D]);
  W.u8(scenes.length);
  W.u8(Math.max(0, sceneIndex.get(p.startScene) ?? 0));
  const ntimersPos = W.pos; W.u8(0);
  W.u8(0);
  W.ptr('pal'); W.ptr('vlist'); W.ptr('types'); W.ptr('scenes'); W.ptr('tflags');
  W.ptr('gev'); W.ptr('sfx'); W.ptr('timers'); W.ptr('hud'); W.ptr('ctrinit');
  W.u16(0x200 + digitCell0 * 2);
  W.ptr('music');
  while (W.pos < 32) W.u8(0);

  // palettes: 16 BG + 16 sprite, 16 colours each
  L.pal = W.addr;
  for (const group of ['bg', 'spr']) for (let i = 0; i < 16; i++) for (let c = 0; c < 16; c++) W.u16(((p.palettes?.[group]?.[i]?.[c]) ?? 0) & 0x1FF);

  L.tflags = W.addr;
  for (let i = 0; i < 256; i++) W.u8(tiles[i]?.flags ?? 0);

  // frame lists
  const frameLabel = [];
  const meta = [];
  objects.forEach((o, i) => {
    let frames = (o.frames || []).filter((id) => imageById.has(id));
    if (!frames.length) { warnings.push(`Object "${o.name}" has no frames; it will be invisible.`); frames = []; }
    L['fr' + i] = W.addr;
    frameLabel.push('fr' + i);
    if (frames.length) for (const id of frames) W.u16(codeOf(id));
    else W.u16(0x200 + digitCell0 * 2); // placeholder
    meta[i] = { nframes: Math.max(1, frames.length), size: frames.length ? imageById.get(frames[0]).w : 16 };
    const mixed = frames.some((id) => imageById.get(id).w !== meta[i].size);
    if (mixed) fail(`Object "${o.name}" mixes 16x16 and 32x32 frames.`);
  });

  // object types (32 bytes)
  L.types = W.addr;
  objects.forEach((o, i) => {
    const start = W.pos;
    const sz = meta[i].size;
    const hb = o.hitbox && o.hitbox.w > 0 && o.hitbox.h > 0 ? o.hitbox : { x: 0, y: 0, w: sz, h: sz };
    let flags = 0;
    for (const [k, bit] of Object.entries(OBJ_FLAGS)) if (o.flags?.[k]) flags |= bit;
    const mv = MOVES.indexOf(o.movement || 'static');
    W.u8(mv < 0 ? 0 : mv);
    W.u16(fx88(o.speed ?? 1));
    W.u16(fx88(o.gravity ?? 0));
    W.u16(fx88(o.jump ?? 0));
    W.u16(fx88(o.maxFall ?? 4));
    W.ptr(frameLabel[i]);
    W.u8(meta[i].nframes);
    W.u8(clamp(o.animSpeed ?? 8, 0, 255));
    W.u8((o.palette | 0) & 15);
    W.u8(flags);
    W.u8(clamp(hb.x, 0, 255)); W.u8(clamp(hb.y, 0, 255)); W.u8(clamp(hb.w, 1, 255)); W.u8(clamp(hb.h, 1, 255));
    W.u8(sz === 32 ? 0x11 : 0x00);
    W.u8((o.dir | 0) & 3);
    W.u8(sz); W.u8(sz);
    while (W.pos - start < 32) W.u8(0);
  });

  // events
  const ctx = { typeIndex, sceneIndex, soundIndex, songIndex, timerSlot, warnings };
  L.gev = W.addr;
  writeEvents(W, p.globalEvents || [], ctx, 'Global events');
  const sceneEvLabels = [];
  scenes.forEach((s, i) => { L['sev' + i] = W.addr; sceneEvLabels.push('sev' + i); writeEvents(W, s.events || [], ctx, `Scene "${s.name}"`); });

  // instances
  scenes.forEach((s, i) => {
    L['inst' + i] = W.addr;
    const list = (s.instances || []).filter((n) => typeIndex.has(n.obj));
    if (list.length > LIMITS.objects) fail(`Scene "${s.name}" has ${list.length} instances; the engine runs at most ${LIMITS.objects} at once.`);
    W.u8(list.length);
    for (const n of list) {
      W.u8(typeIndex.get(n.obj)); W.u16(s16(n.x)); W.u16(s16(n.y));
      W.u8(n.dir === undefined || n.dir === null || n.dir === 'default' ? 0xFF : n.dir & 3);
    }
  });

  // scene table (8 bytes)
  L.scenes = W.addr;
  scenes.forEach((s, i) => {
    W.u8(sceneBank[i]);
    W.u8(clamp(s.width | 0, 32, 64)); W.u8(clamp(s.height | 0, 30, 64));
    W.ptr('inst' + i); W.ptr(sceneEvLabels[i]);
    W.u8(s.hideHud ? 1 : 0);
  });

  // sounds (8 bytes)
  L.sfx = W.addr;
  for (const s of p.sounds || []) {
    const wave = Math.max(0, WAVES.indexOf(s.wave || 'square'));
    W.u8(wave); W.u8(clamp(s.volume ?? 28, 0, 31));
    W.u16(clamp(s.period ?? 200, 0, 4095)); W.u16(s16(s.delta ?? 0));
    W.u8(clamp(s.length ?? 10, 1, 255)); W.u8(clamp(s.decay ?? 0, 0, 255));
  }
  if (!(p.sounds || []).length) W.bytes(new Uint8Array(8));

  L.timers = W.addr;
  for (const t of timerSlots) W.u8(t);
  W.buf[ntimersPos] = timerSlots.length;
  W.u8(0);

  L.hud = W.addr;
  const hud = (p.hud || []).filter((h) => h && h.enabled !== false).slice(0, 4);
  W.u8(hud.length);
  for (const h of hud) { W.u8(clamp(h.counter, 0, 7)); W.u8(clamp(h.x, 0, 255)); W.u8(clamp(h.y, 0, 230)); W.u8(clamp(h.digits ?? 5, 1, 5)); }

  L.ctrinit = W.addr;
  for (let i = 0; i < 8; i++) W.u16(s16(p.counters?.[i]?.initial ?? 0));

  // music: instruments (16 bytes), their waves and envelopes, scene music table, song table
  instruments.forEach((ins, i) => {
    L['iw' + i] = W.addr;
    const wave = ins.wave || [];
    for (let k = 0; k < 32; k++) W.u8(clamp(wave[k] ?? 16, 0, 31));
    L['ie' + i] = W.addr;
    const env = (ins.env && ins.env.length ? ins.env : [31]).slice(0, 64);
    for (const v of env) W.u8(clamp(v, 0, 31));
  });
  L.instr = W.addr;
  instruments.forEach((ins, i) => {
    const sw = s16(ins.sweep ?? 0);
    W.u8(ins.noise ? 1 : 0); W.u8(clamp(ins.noisePitch ?? 28, 0, 31));
    W.u16(sw); W.u8(Math.min(64, (ins.env || [31]).length || 1));
    W.ptr('ie' + i); W.ptr('iw' + i);
    W.bytes(new Uint8Array(7));
  });
  L.scmus = W.addr;
  for (const s of scenes) {
    const m = s.music ?? 'keep';
    W.u8(m === 'keep' ? 0xFF : m === 'stop' ? 0xFE : (songIndex.has(m) ? songIndex.get(m) : 0xFF));
  }
  L.music = W.addr;
  W.ptr('instr'); W.ptr('scmus'); W.u8(songs.length);
  for (const loc of songLoc) { W.u8(loc.bank); W.u16(loc.addr); }

  L.vlist = W.addr;
  for (const v of vlist) { W.u8(v.bank); W.u16(v.src); W.u16(v.vram); W.u16(v.len); }
  W.u8(0);

  W.patch(L);

  // ---- assemble ROM
  const totalBanks = FIRST_BLOB_BANK + banks.length;
  if (totalBanks > 128) fail(`ROM would need ${totalBanks * 8} KB; the HuCard limit is 1024 KB.`);
  let romBanks = 8;
  while (romBanks < totalBanks) romBanks *= 2;
  const rom = new Uint8Array(romBanks * 8192).fill(0xFF);
  rom.set(engine, 0);
  rom.set(W.buf, 2 * 8192);
  banks.forEach((b, i) => rom.set(b, (FIRST_BLOB_BANK + i) * 8192));

  return {
    rom,
    report: {
      romKB: rom.length / 1024, dataBytes: W.pos, dataLimit: DATA_SIZE, spriteCells: cells.length - 10,
      tiles: tiles.length, songs: songs.length, banks: totalBanks, scenes: scenes.length, types: objects.length, timers: timerSlots.length,
    },
  };
}

function clamp(v, lo, hi) { v = Number(v); if (!Number.isFinite(v)) v = lo; return Math.max(lo, Math.min(hi, Math.round(v))); }

// ------------------------------------------------------------------ events
function writeEvents(W, events, ctx, where) {
  events.forEach((ev, n) => {
    if (ev.disabled) return;
    const bytes = encodeEvent(ev, ctx, `${where}, event ${n + 1}`);
    if (!bytes) return;
    if (bytes.length + 1 > 255) fail(`${where}, event ${n + 1} is too long. Split it into two events.`);
    W.u8(bytes.length + 1);
    W.bytes(bytes);
  });
  W.u8(0);
}

export function encodeEvent(ev, ctx, where = 'event') {
  const conds = [...(ev.conditions || [])];
  const acts = ev.actions || [];
  if (!acts.length) return null;
  const iters = conds.filter((c) => ITERATORS.has(c.type));
  if (iters.length > 1) fail(`${where}: only one of "collision / for each / leaves the world / touches tile" is allowed per event.`);
  if (iters.length) { conds.splice(conds.indexOf(iters[0]), 1); conds.unshift(iters[0]); }

  const T = (id, label) => {
    if (!ctx.typeIndex.has(id)) fail(`${where}: ${label} refers to a missing object.`);
    return ctx.typeIndex.get(id);
  };
  // which object types map to the selected instances A / B
  // Without an iterator, the first on-ground / hit-wall / value condition selects the matching
  // instance (the engine stores it as A); it must be encoded with its type, later references as A.
  let selA = null, selB = null, firstTargeted = null;
  const it = iters[0];
  if (it) {
    if (it.type === 'collide') { selA = it.a; selB = it.b; } else selA = it.obj;
  } else {
    firstTargeted = conds.find((c) => ['onGround', 'hitWall', 'value'].includes(c.type)) || null;
    if (firstTargeted) selA = firstTargeted.obj;
  }
  const condRef = (c, label) => (c !== firstTargeted && c.obj === selA ? TGT_A : c !== firstTargeted && c.obj === selB ? TGT_B : T(c.obj, label));
  const target = (id) => {
    if (id === selA) return TGT_A;
    if (id === selB) return TGT_B;
    return T(id, 'an action');
  };

  const out = [];
  for (const c of conds) {
    const op = COND[c.type];
    if (!op) fail(`${where}: unknown condition "${c.type}".`);
    const neg = c.not && !ITERATORS.has(c.type) ? 0x80 : 0;
    out.push(op | neg);
    switch (c.type) {
      case 'collide': out.push(T(c.a, 'collision'), T(c.b, 'collision')); break;
      case 'each': case 'outside': out.push(T(c.obj, c.type)); break;
      case 'touchTile': out.push(T(c.obj, 'touches tile'), u8(typeof c.flag === 'string' ? TILE_FLAGS[c.flag] : c.flag)); break;
      case 'pressed': case 'held': case 'notHeld': out.push(BUTTONS[c.button] ?? 0x01); break;
      case 'every': out.push(ctx.timerSlot(c.frames)); break;
      case 'counter': { const v = s16(c.value); out.push(clamp(c.counter, 0, 7), OPS[c.op] ?? 0, v & 0xFF, v >> 8); break; }
      case 'count': out.push(T(c.obj, 'count'), OPS[c.op] ?? 0, clamp(c.value, 0, 255)); break;
      case 'start': break;
      case 'random': out.push(clamp((c.percent ?? 50) * 2.56, 0, 255)); break;
      case 'onGround': case 'hitWall': out.push(condRef(c, c.type)); break;
      case 'value': out.push(condRef(c, 'value'), OPS[c.op] ?? 0, u8(c.value)); break;
    }
  }
  out.push(0);
  for (const a of acts) {
    const op = ACT[a.type];
    if (!op) fail(`${where}: unknown action "${a.type}".`);
    out.push(op);
    switch (a.type) {
      case 'destroy': case 'reverseX': case 'reverseY': case 'stop': case 'jump': out.push(target(a.obj)); break;
      case 'setVX': case 'setVY': { const v = fx88(a.value); out.push(target(a.obj), v & 0xFF, v >> 8); break; }
      case 'setPos': case 'moveBy': { const x = s16(a.x), y = s16(a.y); out.push(target(a.obj), x & 0xFF, x >> 8, y & 0xFF, y >> 8); break; }
      case 'setValue': case 'addValue': out.push(target(a.obj), u8(a.value)); break;
      case 'setDir': out.push(target(a.obj), (a.dir | 0) & 3); break;
      case 'create': {
        const at = a.at ? target(a.at) : TGT_NONE;
        const dx = s16(a.dx), dy = s16(a.dy);
        const dm = a.dir === 'same' ? 1 : (a.dir === undefined || a.dir === 'default' || a.dir === null) ? 0 : 2 + (a.dir & 3);
        out.push(at, T(a.obj, 'create'), dx & 0xFF, dx >> 8, dy & 0xFF, dy >> 8, dm);
        break;
      }
      case 'addCounter': case 'subCounter': case 'setCounter': { const v = s16(a.value); out.push(clamp(a.counter, 0, 7), v & 0xFF, v >> 8); break; }
      case 'gotoScene': {
        if (!ctx.sceneIndex.has(a.scene)) fail(`${where}: "go to scene" refers to a missing scene.`);
        out.push(ctx.sceneIndex.get(a.scene)); break;
      }
      case 'nextScene': case 'restartScene': break;
      case 'playSound': {
        if (!ctx.soundIndex.has(a.sound)) fail(`${where}: "play sound" refers to a missing sound.`);
        out.push(ctx.soundIndex.get(a.sound)); break;
      }
      case 'playMusic': {
        if (!ctx.songIndex?.has(a.song)) fail(`${where}: "play music" refers to a missing song.`);
        out.push(ctx.songIndex.get(a.song)); break;
      }
      case 'stopMusic': break;
      case 'breakTiles': out.push(target(a.obj), u8(typeof a.flag === 'string' ? TILE_FLAGS[a.flag] : a.flag)); break;
      case 'snapGrid': out.push(target(a.obj), [8, 16, 32].includes(+a.size) ? +a.size : 16); break;
    }
  }
  out.push(0);
  return Uint8Array.from(out);
}

// ------------------------------------------------------------------ music encoding
// cell: null (empty) | 'off' | [note 0-95, instrument]
// song: tempo, nOrders, loop ($FF none), orderPtr*n ; pattern: rows, chanPtr*5 ;
// stream: $01-$60 note+1,len | $61 off,len | $62 rest,len | $70+i instrument | $FF end
export function encodeChannel(col, rows) {
  const out = [];
  let inst = -1, r = 0;
  const evAt = (k) => { const c = col?.[k]; return c === 'off' || Array.isArray(c); };
  if (!evAt(0)) { let len = 1; while (len < rows && !evAt(len)) len++; out.push(0x62, len); r = len; }
  while (r < rows) {
    const c = col[r];
    let len = 1; while (r + len < rows && !evAt(r + len)) len++;
    if (c === 'off') out.push(0x61, len);
    else {
      const n = clamp(c[0], 0, 95), i = clamp(c[1] ?? 0, 0, 15);
      if (i !== inst) { out.push(0x70 + i); inst = i; }
      out.push(n + 1, len);
    }
    r += len;
  }
  out.push(0xFF);
  return out;
}

export function encodeSong(song, base, nInstr = 16) {
  const pats = song.patterns || [];
  const order = (song.order || []).filter((k) => k >= 0 && k < pats.length);
  if (!order.length) fail('the order list is empty.');
  if (order.length > 120) fail('the order list is longer than 120 entries.');
  const rows = clamp(song.rows ?? 32, 1, 255);
  for (const pat of pats) for (const col of pat.ch || []) for (const c of col || []) {
    if (Array.isArray(c) && (c[1] | 0) >= nInstr) fail(`a note uses instrument ${(c[1] | 0) + 1}, which does not exist.`);
  }
  const out = [clamp(song.tempo ?? 6, 1, 255), order.length, song.loop === undefined || song.loop === null || song.loop < 0 || song.loop >= order.length ? 0xFF : song.loop];
  const orderPos = out.length;
  for (let k = 0; k < order.length; k++) out.push(0, 0);
  const patAddr = [];
  pats.forEach((pat, pi) => {
    patAddr[pi] = base + out.length;
    out.push(rows);
    const head = out.length;
    for (let c = 0; c < 5; c++) out.push(0, 0);
    for (let c = 0; c < 5; c++) {
      const a = base + out.length;
      out[head + c * 2] = a & 0xFF; out[head + c * 2 + 1] = a >> 8;
      out.push(...encodeChannel(pat.ch?.[c] || [], rows));
    }
  });
  order.forEach((k, j) => { out[orderPos + j * 2] = patAddr[k] & 0xFF; out[orderPos + j * 2 + 1] = patAddr[k] >> 8; });
  return Uint8Array.from(out);
}

// ------------------------------------------------------------------ colour helpers (VCE = GGGRRRBBB)
export const vceToRgb = (v) => {
  const b = v & 7, r = (v >> 3) & 7, g = (v >> 6) & 7;
  const s = (c) => Math.round((c * 255) / 7);
  return [s(r), s(g), s(b)];
};
export const rgbToVce = (r, g, b) => {
  const q = (c) => Math.max(0, Math.min(7, Math.round((c * 7) / 255)));
  return (q(g) << 6) | (q(r) << 3) | q(b);
};
export const vceToHex = (v) => '#' + vceToRgb(v).map((c) => c.toString(16).padStart(2, '0')).join('');
export const hexToVce = (hex) => { const n = parseInt(hex.slice(1), 16); return rgbToVce((n >> 16) & 255, (n >> 8) & 255, n & 255); };
