// Engine Room - music preview: renders a song the same way the engine's music player does
// (frame by frame, rows every `tempo` frames, volume envelope and pitch sweep per frame),
// with a simple model of the HuC6280 PSG (32-sample wavetables, 5-bit log volume, noise).
// Works in the browser and in Node (renderSong returns plain Float32Arrays).

export const PSG_CLOCK = 3579545;
export const NOTE_PERIODS = Array.from({ length: 96 }, (_, n) => Math.round(PSG_CLOCK / (32 * 32.70319566 * 2 ** (n / 12))));
const AMP = Array.from({ length: 32 }, (_, v) => (v === 0 ? 0 : Math.pow(10, (-(31 - v) * 1.5) / 20)));
const MIX = 0.2;

/**
 * Render a song.
 * @param song   { tempo, rows, loop, patterns: [{ch:[[cell...]x5]}], order:[patIndex] }
 * @param instruments  project.instruments
 * @param opts   { rate, maxSeconds, muted: Set<channel>, order: override order list, loop }
 * @returns { samples: Float32Array, rate, rows: [{t, ord, pat, row}], loopStart (seconds or null), duration }
 */
export function renderSong(song, instruments, opts = {}) {
  const rate = opts.rate || 44100;
  const perFrame = rate / 60;
  const maxFrames = Math.round((opts.maxSeconds || 300) * 60);
  const pats = song.patterns || [];
  const order = (opts.order || song.order || []).filter((k) => k >= 0 && k < pats.length);
  const loop = opts.loop !== undefined ? opts.loop : (song.loop ?? 0);
  const tempo = Math.max(1, song.tempo | 0 || 6), plen = Math.max(1, song.rows | 0 || 32);
  const muted = opts.muted || new Set();
  const out = [];
  const rows = [];
  let loopStart = null;
  if (!order.length) return { samples: new Float32Array(0), rate, rows, loopStart, duration: 0 };

  const ch = Array.from({ length: 5 }, () => ({ on: false, inst: 0, per: 0, envp: 0, phase: 0, noiseT: 0, noiseV: 1 }));
  let tick = 1, ord = 0, row = 0, frame = 0, wrapped = false, stopped = false;

  const rowStep = () => {
    if (row >= plen) {
      ord++;
      if (ord >= order.length) {
        if (loop === null || loop < 0 || loop >= order.length) { stopped = true; return; }
        ord = loop; wrapped = true;
      }
      row = 0;
    }
    if (wrapped) { stopped = true; return; }          // render the song once; playback loops the buffer
    if (row === 0 && ord === loop && loopStart === null) loopStart = frame / 60;
    rows.push({ t: frame / 60, ord, pat: order[ord], row });
    const pat = pats[order[ord]];
    for (let c = 0; c < 5; c++) {
      const cell = pat?.ch?.[c]?.[row];
      if (cell === 'off') ch[c].on = false;
      else if (Array.isArray(cell)) {
        const s = ch[c];
        s.inst = cell[1] | 0; s.per = NOTE_PERIODS[Math.max(0, Math.min(95, cell[0] | 0))]; s.envp = 0; s.on = true;
      }
    }
    row++;
  };

  for (; frame < maxFrames; frame++) {
    if (--tick === 0) { tick = tempo; rowStep(); if (stopped) break; }
    const n0 = Math.round(frame * perFrame), n1 = Math.round((frame + 1) * perFrame);
    const buf = new Float32Array(n1 - n0);
    for (let c = 0; c < 5; c++) {
      const s = ch[c];
      if (!s.on) continue;
      const ins = instruments[s.inst];
      if (!ins) continue;
      const env = ins.env && ins.env.length ? ins.env : [31];
      const vol = env[Math.min(s.envp, env.length - 1)] | 0;
      if (s.envp < env.length) s.envp++;
      if (ins.sweep) s.per = (s.per + (ins.sweep | 0)) & 0xFFFF;
      if (muted.has(c)) continue;
      const amp = AMP[vol & 31] * MIX;
      if (!amp) continue;
      if (ins.noise && c === 4) {
        const hz = PSG_CLOCK / 64 / Math.max(1, 32 - ((ins.noisePitch ?? 28) & 31)) / 2;
        for (let i = 0; i < buf.length; i++) {
          s.noiseT += hz / rate;
          if (s.noiseT >= 1) { s.noiseT -= Math.floor(s.noiseT); s.noiseV = Math.random() < 0.5 ? -1 : 1; }
          buf[i] += s.noiseV * amp;
        }
      } else {
        const p = (s.per & 0xFFF) || 4096;
        const hz = PSG_CLOCK / (32 * p);
        const wave = ins.wave || [];
        for (let i = 0; i < buf.length; i++) {
          s.phase = (s.phase + hz / rate) % 1;
          buf[i] += ((wave[(s.phase * 32) | 0] ?? 16) / 15.5 - 1) * amp;
        }
      }
    }
    out.push(buf);
  }
  const total = out.reduce((a, b) => a + b.length, 0);
  const samples = new Float32Array(total);
  let o = 0;
  for (const b of out) { samples.set(b, o); o += b.length; }
  return { samples, rate, rows, loopStart, duration: total / rate };
}

// ------------------------------------------------------------------ browser playback
let ctx = null, current = null;

function audio() { ctx ||= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); return ctx; }

/** Play a rendered song. Returns a handle with position() -> {ord, pat, row} | null. */
export function playSong(song, instruments, opts = {}) {
  stopSong();
  const a = audio();
  const r = renderSong(song, instruments, { ...opts, rate: a.sampleRate });
  if (!r.samples.length) return null;
  const buf = a.createBuffer(1, r.samples.length, r.rate);
  buf.copyToChannel(r.samples, 0);
  const src = a.createBufferSource();
  src.buffer = buf;
  if (r.loopStart !== null) { src.loop = true; src.loopStart = r.loopStart; src.loopEnd = r.duration; }
  src.connect(a.destination);
  const t0 = a.currentTime + 0.03;
  src.start(t0);
  const handle = {
    src,
    position() {
      let t = a.currentTime - t0;
      if (t < 0) return r.rows[0] || null;
      if (r.loopStart !== null && t >= r.duration) t = r.loopStart + ((t - r.loopStart) % (r.duration - r.loopStart));
      if (r.loopStart === null && t >= r.duration) return null;
      let lo = 0, hi = r.rows.length - 1;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (r.rows[m].t <= t) lo = m; else hi = m - 1; }
      return r.rows[lo];
    },
  };
  src.onended = () => { if (current === handle) current = null; };
  current = handle;
  return handle;
}

export function stopSong() {
  if (current) { try { current.src.stop(); } catch { /* already stopped */ } current = null; }
}
export const isPlaying = () => !!current;

/** Short preview of one note with an instrument (channel 5 if it is a noise instrument). */
export function playNote(instrument, note, frames = 24) {
  if (!instrument) return;
  const a = audio();
  const c = instrument.noise ? 4 : 0;
  const col = new Array(4).fill(null); col[0] = [note, 0];
  const pat = { ch: Array.from({ length: 5 }, (_, k) => (k === c ? col : [])) };
  const r = renderSong({ tempo: Math.ceil(frames / 4), rows: 4, loop: -1, patterns: [pat], order: [0] }, [instrument], { rate: a.sampleRate });
  if (!r.samples.length) return;
  const buf = a.createBuffer(1, r.samples.length, r.rate);
  buf.copyToChannel(r.samples, 0);
  const src = a.createBufferSource(); src.buffer = buf; src.connect(a.destination); src.start();
}
