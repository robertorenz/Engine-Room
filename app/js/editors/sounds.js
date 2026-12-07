// Sound editor: PSG sound effects with an in-browser preview that imitates the HuC6280 PSG.
import { h, iconButton, field, textInput, numberInput, select, button, confirmDialog, toast, ICONS } from '../ui.js';
import { newSound, uid } from '../model.js';
import { LIMITS } from '../rombuilder.js';

const WAVE_OPTS = [['square', 'Square'], ['saw', 'Saw'], ['triangle', 'Triangle'], ['noise', 'Noise']];
const PSG_CLOCK = 3579545;
const WAVES = {
  square: Array.from({ length: 32 }, (_, i) => (i < 16 ? 31 : 0)),
  saw: Array.from({ length: 32 }, (_, i) => i),
  triangle: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 31, 29, 27, 25, 23, 21, 19, 17, 15, 13, 11, 9, 7, 5, 3, 1],
};
const PRESETS = {
  'Coin': { wave: 'square', volume: 26, period: 120, delta: -4, length: 8, decay: 0 },
  'Jump': { wave: 'square', volume: 24, period: 400, delta: -18, length: 14, decay: 1 },
  'Laser': { wave: 'saw', volume: 26, period: 90, delta: 14, length: 12, decay: 1 },
  'Explosion': { wave: 'noise', volume: 31, period: 10, delta: 0, length: 30, decay: 1 },
  'Hurt': { wave: 'saw', volume: 30, period: 400, delta: 30, length: 24, decay: 1 },
  'Power-up': { wave: 'triangle', volume: 30, period: 300, delta: -8, length: 34, decay: 0 },
  'Blip': { wave: 'square', volume: 20, period: 180, delta: 0, length: 4, decay: 0 },
};

let audioCtx;
export function playPreview(s) {
  audioCtx ||= new AudioContext();
  const rate = audioCtx.sampleRate, frames = Math.max(1, s.length | 0), perFrame = Math.round(rate / 60);
  const buf = audioCtx.createBuffer(1, frames * perFrame, rate);
  const out = buf.getChannelData(0);
  let period = s.period | 0, vol = s.volume | 0, dct = s.decay | 0, phase = 0, noiseVal = 0, noiseTick = 0;
  const wave = WAVES[s.wave] || WAVES.square;
  for (let f = 0; f < frames; f++) {
    const amp = vol <= 0 ? 0 : Math.pow(10, (-(31 - vol) * 1.5) / 20) * 0.35;
    const p = Math.max(1, period & 0xFFF);
    const hz = s.wave === 'noise' ? 0 : PSG_CLOCK / (32 * p);
    const noiseHz = 3579545 / 64 / Math.max(1, 32 - (period & 31)) / 2;
    for (let i = 0; i < perFrame; i++) {
      let v;
      if (s.wave === 'noise') {
        noiseTick += noiseHz / rate;
        if (noiseTick >= 1) { noiseTick -= 1; noiseVal = Math.random() < 0.5 ? -1 : 1; }
        v = noiseVal;
      } else {
        phase = (phase + hz / rate) % 1;
        v = wave[Math.floor(phase * 32)] / 15.5 - 1;
      }
      out[f * perFrame + i] = v * amp;
    }
    period = (period + (s.delta | 0)) & 0xFFFF;
    if (s.decay > 0 && --dct <= 0) { dct = s.decay; vol = Math.max(0, vol - 1); }
  }
  const src = audioCtx.createBufferSource(); src.buffer = buf; src.connect(audioCtx.destination); src.start();
}

export function render(main, app) {
  const p = app.project;
  const st = app.sel.sounds || (app.sel.sounds = { id: p.sounds[0]?.id });
  const s = p.sounds.find((x) => x.id === st.id) || p.sounds[0];
  if (s) st.id = s.id;

  const list = h('div', { class: 'snd-list' });
  for (const it of p.sounds) list.append(h('div', { class: 'snd-item' + (it.id === st.id ? ' active' : ''), onclick: () => { st.id = it.id; app.render(); } },
    h('button', { class: 'btn icon', type: 'button', title: 'Play', html: ICONS.play, onclick: (e) => { e.stopPropagation(); playPreview(it); } }),
    h('span', { class: 'grow' }, it.name), h('small', { class: 'muted' }, it.wave)));
  if (!p.sounds.length) list.append(h('div', { class: 'empty' }, 'No sounds yet.'));

  const listPanel = h('div', { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h4', {}, `Sounds (${p.sounds.length}/${LIMITS.sounds})`),
      h('div', { class: 'list-tools' }, iconButton('plus', 'New sound', () => add()), iconButton('copy', 'Duplicate', dup), iconButton('trash', 'Delete', del, 'danger-ghost'))),
    h('div', { class: 'panel-body' }, list));

  let editor;
  if (s) {
    const set = (k) => (v) => { app.checkpoint(); s[k] = v; app.changed(); drawGraph(); };
    const graph = h('canvas', { class: 'snd-graph', width: 480, height: 120 });
    const drawGraph = () => {
      const ctx = graph.getContext('2d'); ctx.fillStyle = '#111827'; ctx.fillRect(0, 0, 480, 120);
      const n = Math.max(1, s.length); let per = s.period, vol = s.volume, dct = s.decay;
      ctx.lineWidth = 2;
      for (let f = 0; f < n; f++) {
        const x = (f / n) * 480, w = Math.max(1, 480 / n);
        ctx.fillStyle = 'rgba(45,212,191,0.35)'; const vh = (vol / 31) * 110; ctx.fillRect(x, 115 - vh, w, vh);
        ctx.fillStyle = '#f59e0b'; const ph = s.wave === 'noise' ? ((per & 31) / 31) * 110 : (1 - Math.min(4095, Math.max(0, per)) / 1024) * 110; ctx.fillRect(x, 115 - Math.max(0, Math.min(110, ph)), w, 3);
        per += s.delta; if (s.decay > 0 && --dct <= 0) { dct = s.decay; vol = Math.max(0, vol - 1); }
      }
    };
    const hz = () => (s.wave === 'noise' ? 'noise' : `${Math.round(PSG_CLOCK / (32 * Math.max(1, s.period)))} Hz`);
    editor = h('div', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h4', {}, s.name), button(h('span', { class: 'btn-inner' }, h('span', { html: ICONS.play }), 'Play'), () => playPreview(s), 'primary small')),
      h('div', { class: 'panel-body' },
        h('div', { class: 'form-grid' },
          field('Name', textInput(s.name, (v) => { app.checkpoint(); s.name = v || 'Sound'; app.changed(); app.render(); })),
          field('Waveform', select(WAVE_OPTS, s.wave, (v) => { app.checkpoint(); s.wave = v; app.changed(); app.render(); })),
          field('Volume (0–31)', numberInput(s.volume, set('volume'), { min: 0, max: 31 })),
          field('Length (frames)', numberInput(s.length, set('length'), { min: 1, max: 255 }), `${(s.length / 60).toFixed(2)} s`),
          field(s.wave === 'noise' ? 'Noise pitch (0–31)' : 'Start period (pitch)', numberInput(s.period, set('period'), { min: 0, max: 4095 }), s.wave === 'noise' ? 'Higher = brighter' : `Lower = higher pitch · ${hz()}`),
          field('Pitch slide per frame', numberInput(s.delta, set('delta'), { min: -512, max: 512 }), 'Added to the period every frame (negative = rising pitch)'),
          field('Fade (frames per volume step)', numberInput(s.decay, set('decay'), { min: 0, max: 255 }), '0 = no fade')),
        h('h5', {}, 'Envelope'), graph,
        h('p', { class: 'muted small' }, 'Teal = volume, orange = pitch. The preview imitates the PC Engine sound chip; the real hardware sounds slightly different.'),
        h('h5', {}, 'Presets'),
        h('div', { class: 'row wrap gap' }, Object.entries(PRESETS).map(([n, v]) => button(n, () => { app.checkpoint(); Object.assign(s, v); app.changed(); app.render(); playPreview(s); }, 'small')))));
    requestAnimationFrame(drawGraph);
  } else {
    editor = h('div', { class: 'panel' }, h('div', { class: 'panel-body empty-big' }, h('p', {}, 'Create sound effects, then play them with the "Play a sound" action.'), button('+ New sound', () => add(), 'primary')));
  }

  main.append(h('div', { class: 'page' },
    h('div', { class: 'page-head' }, h('div', {}, h('h2', {}, 'Sounds'), h('p', { class: 'muted' }, 'Sound effects for the six-channel PSG. One effect plays at a time; a new one interrupts the current one.'))),
    h('div', { class: 'two-col wide-right' }, listPanel, editor)));

  function add() {
    if (p.sounds.length >= LIMITS.sounds) return toast(`At most ${LIMITS.sounds} sounds`, 'warn');
    app.checkpoint(); const n = newSound('Sound ' + (p.sounds.length + 1)); p.sounds.push(n); st.id = n.id; app.changed(); app.render();
  }
  function dup() {
    if (!s) return;
    app.checkpoint(); const c = { ...s, id: uid('snd'), name: s.name + ' copy' }; p.sounds.splice(p.sounds.indexOf(s) + 1, 0, c); st.id = c.id; app.changed(); app.render();
  }
  async function del() {
    if (!s) return;
    if (!(await confirmDialog('Delete sound', `Delete "${s.name}"? Events that play it will stop building until you fix them.`, 'Delete', true))) return;
    app.checkpoint(); p.sounds.splice(p.sounds.indexOf(s), 1); st.id = p.sounds[0]?.id; app.changed(); app.render();
  }
}
