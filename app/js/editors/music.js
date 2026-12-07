// Music editor: a small tracker for the engine's 5-channel music player.
// Songs = an order list of patterns; a pattern has 5 channels x N rows; each cell is
// null (empty), 'off' (note off) or [note 0-95, instrument]. Instruments are a 32-step
// wavetable (or noise), a volume envelope and a pitch sweep.
import { h, iconButton, field, textInput, numberInput, select, checkbox, button, confirmDialog, toast, ICONS } from '../ui.js';
import { uid, newSong, newPattern, newInstrument, noteName, WAVE_PRESETS, ENV_PRESETS } from '../model.js';
import { LIMITS, encodeSong } from '../rombuilder.js';
import { playSong, stopSong, playNote, isPlaying } from '../psg.js';

// keyboard -> semitone offset from the current octave (tracker layout)
const KEYS = {
  KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11, Comma: 12,
  KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18, KeyT: 19, Digit6: 20, KeyY: 21, Digit7: 22, KeyU: 23, KeyI: 24,
};
const CH_NAMES = ['Channel 1', 'Channel 2', 'Channel 3', 'Channel 4', 'Channel 5 · noise'];
const pad2 = (n) => String(n).padStart(2, '0');

export function render(main, app) {
  const p = app.project;
  p.songs ||= []; p.instruments ||= [];
  const st = app.sel.music || (app.sel.music = { song: p.songs[0]?.id, inst: 0, pat: 0, row: 0, ch: 0, octave: 4, step: 1, muted: [], follow: true });
  let song = p.songs.find((s) => s.id === st.song) || p.songs[0];
  if (song) st.song = song.id;
  st.inst = Math.min(st.inst, Math.max(0, p.instruments.length - 1));
  const ins = p.instruments[st.inst];
  let player = null, raf = 0;
  let play = () => {};

  // ---------------------------------------------------------------- left: songs + instruments
  const songList = h('div', { class: 'snd-list' });
  for (const s of p.songs) songList.append(h('div', { class: 'snd-item' + (s === song ? ' active' : ''), onclick: () => { stop(); st.song = s.id; st.pat = 0; st.row = 0; app.render(); } },
    h('span', { class: 'mus-note', html: '&#9835;' }), h('span', { class: 'grow' }, s.name), h('small', { class: 'muted' }, `${s.order.length} × ${s.rows}`)));
  if (!p.songs.length) songList.append(h('div', { class: 'empty' }, 'No songs yet.'));

  const instList = h('div', { class: 'snd-list' });
  p.instruments.forEach((it, i) => instList.append(h('div', { class: 'snd-item' + (i === st.inst ? ' active' : ''), onclick: () => { st.inst = i; app.render(); } },
    h('button', { class: 'btn icon', type: 'button', title: 'Play', html: ICONS.play, onclick: (e) => { e.stopPropagation(); playNote(it, st.octave * 12); } }),
    h('span', { class: 'mono muted' }, pad2(i + 1)), h('span', { class: 'grow' }, it.name), h('small', { class: 'muted' }, it.noise ? 'noise' : 'tone'))));
  if (!p.instruments.length) instList.append(h('div', { class: 'empty' }, 'No instruments yet.'));

  const left = h('div', { class: 'mus-left' },
    h('div', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h4', {}, `Songs (${p.songs.length}/${LIMITS.songs})`),
        h('div', { class: 'list-tools' }, iconButton('plus', 'New song', addSong), iconButton('copy', 'Duplicate song', dupSong), iconButton('trash', 'Delete song', delSong, 'danger-ghost'))),
      h('div', { class: 'panel-body' }, songList)),
    h('div', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h4', {}, `Instruments (${p.instruments.length}/${LIMITS.instruments})`),
        h('div', { class: 'list-tools' }, iconButton('plus', 'New instrument', addInst), iconButton('copy', 'Duplicate instrument', dupInst), iconButton('trash', 'Delete instrument', delInst, 'danger-ghost'))),
      h('div', { class: 'panel-body' }, instList)));

  // ---------------------------------------------------------------- right: instrument editor
  const right = h('div', { class: 'panel mus-right' });
  if (ins) {
    const setI = (k, rerender = false) => (v) => { app.checkpoint(); ins[k] = v; app.changed(); if (rerender) app.render(); };
    const waveCv = h('canvas', { class: 'mus-wave', width: 256, height: 128, title: 'Drag to draw the waveform' });
    const envCv = h('canvas', { class: 'mus-env', width: 256, height: 96, title: 'Drag to draw the volume envelope' });
    const drawWave = () => {
      const g = waveCv.getContext('2d'); g.fillStyle = '#0b1220'; g.fillRect(0, 0, 256, 128);
      g.strokeStyle = '#1e2b44'; g.beginPath(); g.moveTo(0, 64); g.lineTo(256, 64); g.stroke();
      g.fillStyle = ins.noise ? '#475569' : '#2dd4bf';
      ins.wave.forEach((v, i) => { const y = 124 - v * 4; g.fillRect(i * 8 + 1, Math.min(y, 64), 6, Math.max(2, Math.abs(64 - y))); });
    };
    const drawEnv = () => {
      const g = envCv.getContext('2d'); g.fillStyle = '#0b1220'; g.fillRect(0, 0, 256, 96);
      const n = ins.env.length, w = 256 / Math.max(16, n);
      ins.env.forEach((v, i) => { g.fillStyle = i === n - 1 ? '#f59e0b' : '#14b8a6'; const bh = (v / 31) * 92; g.fillRect(i * w + 1, 94 - bh, Math.max(1, w - 2), bh); });
    };
    const drawOn = (cv, fn) => {
      let down = false;
      const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
      cv.addEventListener('pointerdown', (e) => { down = true; cv.setPointerCapture(e.pointerId); app.checkpoint(); fn(...at(e)); });
      cv.addEventListener('pointermove', (e) => { if (down) fn(...at(e)); });
      cv.addEventListener('pointerup', () => { if (down) { down = false; app.changed(); } });
    };
    const clamp31 = (v) => Math.max(0, Math.min(31, Math.round(v)));
    drawOn(waveCv, (x, y) => { const i = Math.max(0, Math.min(31, Math.floor(x * 32))); ins.wave[i] = clamp31((1 - y) * 32 - 0.5); drawWave(); });
    drawOn(envCv, (x, y) => { const n = ins.env.length; const i = Math.max(0, Math.min(n - 1, Math.floor(x * Math.max(16, n)))); if (x * Math.max(16, n) < n) { ins.env[i] = clamp31((1 - y) * 31); drawEnv(); } });
    const envLen = numberInput(ins.env.length, (v) => { app.checkpoint(); const n = v | 0; const last = ins.env[ins.env.length - 1] ?? 31; while (ins.env.length < n) ins.env.push(last); ins.env.length = n; app.changed(); drawEnv(); }, { min: 1, max: 64 });
    const keyboard = h('div', { class: 'mus-keys' });
    for (let k = 0; k < 13; k++) {
      const n = st.octave * 12 + k, black = [1, 3, 6, 8, 10].includes(k % 12);
      keyboard.append(h('button', { type: 'button', class: 'mus-key' + (black ? ' black' : ''), title: noteName(n), onpointerdown: () => playNote(ins, n) }));
    }
    right.append(
      h('div', { class: 'panel-head' }, h('h4', {}, `Instrument ${pad2(st.inst + 1)}`), button(h('span', { class: 'btn-inner' }, h('span', { html: ICONS.play }), 'Test'), () => playNote(ins, st.octave * 12), 'primary small')),
      h('div', { class: 'panel-body' },
        field('Name', textInput(ins.name, (v) => { app.checkpoint(); ins.name = v || 'Instrument'; app.changed(); app.render(); })),
        field('Sound source', select([['tone', 'Waveform (tone)'], ['noise', 'Noise (drums) - channel 5 only']], ins.noise ? 'noise' : 'tone', (v) => setI('noise', true)(v === 'noise'))),
        ins.noise
          ? field('Noise pitch (0–31)', numberInput(ins.noisePitch ?? 28, setI('noisePitch'), { min: 0, max: 31 }), 'Higher = brighter (hi-hat); lower = snare / explosion')
          : h('div', {},
            h('h5', {}, 'Waveform (32 steps)'), waveCv,
            h('div', { class: 'row wrap gap mus-presets' }, Object.keys(WAVE_PRESETS).map((k) => button(k, () => { app.checkpoint(); ins.wave = [...WAVE_PRESETS[k]]; app.changed(); drawWave(); playNote(ins, st.octave * 12); }, 'small')))),
        h('h5', {}, 'Volume envelope (one bar per frame, last bar holds)'), envCv,
        h('div', { class: 'form-grid' }, field('Length (frames)', envLen), field('Pitch sweep / frame', numberInput(ins.sweep ?? 0, setI('sweep'), { min: -256, max: 256 }), '+ falls, − rises (kicks, lasers)')),
        h('div', { class: 'row wrap gap mus-presets' }, Object.keys(ENV_PRESETS).map((k) => button(k, () => { app.checkpoint(); ins.env = [...ENV_PRESETS[k]]; app.changed(); app.render(); }, 'small'))),
        h('h5', {}, `Try it · octave ${st.octave}`), keyboard));
    requestAnimationFrame(() => { if (!ins.noise) drawWave(); drawEnv(); });
  } else {
    right.append(h('div', { class: 'panel-body empty-big' }, h('p', {}, 'Instruments define how notes sound: waveform, volume envelope and pitch sweep.'), button('+ New instrument', addInst, 'primary')));
  }

  // ---------------------------------------------------------------- centre: song, order list, pattern grid
  const centre = h('div', { class: 'mus-centre' });
  if (!song) {
    centre.append(h('div', { class: 'panel' }, h('div', { class: 'panel-body empty-big' },
      h('p', {}, 'Write music in patterns of notes on 5 channels, then chain the patterns in an order list. Play a song when a scene starts (Scene Editor) or with the "Play music" action.'),
      button('+ New song', addSong, 'primary'))));
  } else {
    song.patterns.forEach((pt) => { for (let c = 0; c < 5; c++) { pt.ch[c] ||= []; while (pt.ch[c].length < song.rows) pt.ch[c].push(null); } });
    st.pat = Math.max(0, Math.min(st.pat, song.patterns.length - 1));
    st.row = Math.min(st.row, song.rows - 1);
    let bytes = 0, err = null;
    try { bytes = encodeSong(song, 0xC000, p.instruments.length).length; } catch (e) { err = e.message; }
    const bpm = Math.round(900 / song.tempo);
    const setS = (k, rerender = true) => (v) => { app.checkpoint(); song[k] = v; app.changed(); if (rerender) app.render(); };

    const songPanel = h('div', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h4', {}, 'Song'),
        h('div', { class: 'row gap' },
          button(h('span', { class: 'btn-inner' }, h('span', { html: ICONS.play }), 'Play song'), () => play(false), 'primary small'),
          button(h('span', { class: 'btn-inner' }, h('span', { html: ICONS.play }), 'Play pattern'), () => play(true), 'small'),
          button(h('span', { class: 'btn-inner' }, h('span', { class: 'stop-sq' }), 'Stop'), stop, 'small'))),
      h('div', { class: 'panel-body' },
        h('div', { class: 'mus-songgrid' },
          field('Name', textInput(song.name, (v) => setS('name')(v || 'Song'))),
          field('Speed (frames per row)', numberInput(song.tempo, setS('tempo'), { min: 1, max: 30 }), `≈ ${bpm} BPM with 4 rows per beat`),
          field('Rows per pattern', numberInput(song.rows, setS('rows'), { min: 4, max: 128 })),
          field('When the song ends', select([['-1', 'Stop'], ...song.order.map((_, i) => [String(i), `Loop to order ${pad2(i)}`])], String(song.loop ?? -1), (v) => setS('loop')(Number(v))))),
        h('div', { class: 'mus-meter' },
          h('div', { class: 'meter-track' }, h('div', { class: 'meter-fill' + (bytes > 6144 ? ' hot' : ''), style: { width: Math.min(100, (bytes / 8192) * 100) + '%' } })),
          h('small', { class: err ? 'warn-text' : 'muted' }, err ? '⚠ ' + err : `${bytes} of 8192 bytes`))));

    // order list
    const orderRow = h('div', { class: 'mus-order' });
    const ordSel = Math.max(0, Math.min(st.ordSel ?? 0, song.order.length - 1));
    song.order.forEach((k, i) => orderRow.append(h('button', {
      type: 'button', class: 'mus-ord' + (k === st.pat ? ' active' : '') + (i === ordSel ? ' sel' : '') + (i === song.loop ? ' loop' : ''), 'data-ord': i,
      title: `Order ${pad2(i)}: ${song.patterns[k]?.name}${i === song.loop ? ' (loop point)' : ''}`,
      onclick: () => { st.pat = k; st.ordSel = i; app.render(); },
    }, h('small', {}, pad2(i)), h('span', {}, song.patterns[k]?.name ?? '?'))));
    const orderPanel = h('div', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h4', {}, 'Order list'),
        h('div', { class: 'list-tools' },
          button('+ Add this pattern', () => { app.checkpoint(); song.order.splice(ordSel + 1, 0, st.pat); st.ordSel = ordSel + 1; app.changed(); app.render(); }, 'small'),
          iconButton('up', 'Move left', () => moveOrd(-1)), iconButton('down', 'Move right', () => moveOrd(1)),
          iconButton('trash', 'Remove from order', () => { if (song.order.length <= 1) return toast('A song needs at least one order entry', 'warn'); app.checkpoint(); song.order.splice(ordSel, 1); if (song.loop >= song.order.length) song.loop = 0; st.ordSel = Math.max(0, ordSel - 1); app.changed(); app.render(); }, 'danger-ghost'))),
      h('div', { class: 'panel-body' }, orderRow, h('small', { class: 'muted' }, 'Click an entry to edit its pattern. The selected entry is outlined; the loop point is marked in amber.')));

    // pattern toolbar
    const pat = song.patterns[st.pat];
    const patTools = h('div', { class: 'mus-pattools' },
      field('Pattern', select(song.patterns.map((x, i) => [String(i), `${pad2(i)} · ${x.name}`]), String(st.pat), (v) => { st.pat = Number(v); app.render(); })),
      field('Name', textInput(pat.name, (v) => { app.checkpoint(); pat.name = v || 'Pattern'; app.changed(); app.render(); })),
      h('div', { class: 'row gap mus-tb' },
        iconButton('plus', 'New empty pattern', () => { app.checkpoint(); song.patterns.push(newPattern('Pattern ' + (song.patterns.length + 1), song.rows)); st.pat = song.patterns.length - 1; app.changed(); app.render(); }),
        iconButton('copy', 'Duplicate pattern', () => { app.checkpoint(); const c = JSON.parse(JSON.stringify(pat)); c.id = uid('pat'); c.name = pat.name + ' copy'; song.patterns.push(c); st.pat = song.patterns.length - 1; app.changed(); app.render(); }),
        iconButton('trash', 'Delete pattern', delPattern, 'danger-ghost')),
      field('Instrument', p.instruments.length ? select(p.instruments.map((x, i) => [String(i), `${pad2(i + 1)} · ${x.name}`]), String(st.inst), (v) => { st.inst = Number(v); app.render(); }) : h('span', { class: 'warn-text small' }, 'Add one first')),
      field('Octave', numberInput(st.octave, (v) => { st.octave = v; app.render(); }, { min: 1, max: 7, width: '64px' })),
      field('Step', numberInput(st.step, (v) => { st.step = v; }, { min: 0, max: 16, width: '64px' })));

    // grid
    const grid = h('div', { class: 'mus-grid', tabindex: 0 });
    const head = h('div', { class: 'mus-row mus-head' }, h('span', { class: 'mus-rn' }, ''));
    for (let c = 0; c < 5; c++) {
      const m = st.muted.includes(c);
      head.append(h('span', { class: 'mus-ch-h' + (m ? ' muted-ch' : '') },
        h('span', {}, CH_NAMES[c]),
        h('button', { type: 'button', class: 'btn tiny' + (m ? ' on' : ''), title: m ? 'Unmute in preview' : 'Mute in preview', onclick: () => { st.muted = m ? st.muted.filter((x) => x !== c) : [...st.muted, c]; app.render(); } }, m ? 'Muted' : 'Mute'),
        h('span', { class: 'mus-chtools' },
          h('button', { type: 'button', class: 'btn tiny', title: 'Transpose channel down a semitone', onclick: () => transpose(c, -1) }, '−1'),
          h('button', { type: 'button', class: 'btn tiny', title: 'Transpose channel up a semitone', onclick: () => transpose(c, 1) }, '+1'),
          h('button', { type: 'button', class: 'btn tiny', title: 'Transpose channel up an octave', onclick: () => transpose(c, 12) }, '+12'))));
    }
    const cells = [];
    const rowEls = [];
    const fmt = (cell) => {
      if (cell === 'off') return ['OFF', '', 'off'];
      if (Array.isArray(cell)) return [noteName(cell[0]), pad2((cell[1] | 0) + 1), 'note'];
      return ['···', '··', 'empty'];
    };
    const paint = (r, c) => {
      const [n, i, cls] = fmt(pat.ch[c][r]);
      const el = cells[r][c];
      el.className = `mus-cell ${cls}` + (r === st.row && c === st.ch ? ' cur' : '');
      el.firstChild.textContent = n; el.lastChild.textContent = i;
    };
    const body = h('div', { class: 'mus-body' });
    for (let r = 0; r < song.rows; r++) {
      const rowEl = h('div', { class: 'mus-row' + (r % 16 === 0 ? ' bar' : r % 4 === 0 ? ' beat' : '') }, h('span', { class: 'mus-rn' }, pad2(r)));
      cells[r] = [];
      for (let c = 0; c < 5; c++) {
        const el = h('span', { class: 'mus-cell', onpointerdown: (e) => { e.preventDefault(); grid.focus(); moveTo(r, c); }, oncontextmenu: (e) => { e.preventDefault(); moveTo(r, c); setCell(null, false); } }, h('b', {}), h('i', {}));
        cells[r][c] = el; rowEl.append(el);
      }
      rowEls.push(rowEl); body.append(rowEl);
    }
    for (let r = 0; r < song.rows; r++) for (let c = 0; c < 5; c++) paint(r, c);
    grid.append(head, body);
    const moveTo = (r, c) => {
      const pr = st.row, pc = st.ch;
      st.row = (r + song.rows) % song.rows; st.ch = Math.max(0, Math.min(4, c));
      paint(pr, pc); paint(st.row, st.ch);
      const el = rowEls[st.row], b = body.getBoundingClientRect(), e = el.getBoundingClientRect();
      if (e.top < b.top + 4) body.scrollTop -= b.top + 4 - e.top; else if (e.bottom > b.bottom - 4) body.scrollTop += e.bottom - b.bottom + 4;
    };
    const setCell = (v, advance = true) => {
      app.checkpoint(); pat.ch[st.ch][st.row] = v; app.changed(); paint(st.row, st.ch);
      if (advance && st.step) moveTo(st.row + st.step, st.ch);
    };
    grid.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.code;
      let handled = true;
      if (k === 'ArrowUp') moveTo(st.row - 1, st.ch);
      else if (k === 'ArrowDown') moveTo(st.row + 1, st.ch);
      else if (k === 'ArrowLeft') moveTo(st.row, st.ch - 1);
      else if (k === 'ArrowRight' || k === 'Tab') moveTo(st.row, e.shiftKey ? st.ch - 1 : st.ch + 1);
      else if (k === 'PageUp') moveTo(Math.max(0, st.row - 16), st.ch);
      else if (k === 'PageDown') moveTo(Math.min(song.rows - 1, st.row + 16), st.ch);
      else if (k === 'Home') moveTo(0, st.ch);
      else if (k === 'End') moveTo(song.rows - 1, st.ch);
      else if (k === 'Delete' || k === 'Backspace' || k === 'Period') setCell(null);
      else if (k === 'Digit1' || k === 'Backquote') setCell('off');
      else if (k === 'Space') { if (isPlaying()) stop(); else play(true); }
      else if (k === 'BracketLeft' || k === 'NumpadSubtract') { st.octave = Math.max(1, st.octave - 1); toast(`Octave ${st.octave}`); }
      else if (k === 'BracketRight' || k === 'NumpadAdd') { st.octave = Math.min(7, st.octave + 1); toast(`Octave ${st.octave}`); }
      else if (k in KEYS && !e.repeat) {
        if (!p.instruments.length) { toast('Create an instrument first', 'warn'); return; }
        const n = Math.max(0, Math.min(95, (st.octave - 1) * 12 + KEYS[k]));
        const useIns = p.instruments[st.inst];
        if (useIns?.noise && st.ch !== 4) toast('Noise instruments only sound on channel 5', 'warn');
        setCell([n, st.inst]);
        playNote(useIns, n);
      } else handled = false;
      if (handled) e.preventDefault();
    });

    const help = h('div', { class: 'mus-help muted small' },
      h('span', {}, h('kbd', {}, 'Z S X D C V…'), ' notes (lower octave)'), h('span', {}, h('kbd', {}, 'Q 2 W 3 E R…'), ' upper octave'),
      h('span', {}, h('kbd', {}, '1'), ' note off'), h('span', {}, h('kbd', {}, 'Del'), ' clear'), h('span', {}, h('kbd', {}, '[ ]'), ' octave'),
      h('span', {}, h('kbd', {}, 'Space'), ' play / stop pattern'), h('span', {}, 'Right-click clears a cell'));

    centre.append(songPanel, orderPanel,
      h('div', { class: 'panel' }, h('div', { class: 'panel-body' }, patTools, grid, help)));

    // playback cursor
    const tickPos = () => {
      if (!player) return;
      const pos = player.position();
      if (!pos) { stop(); return; }
      for (const el of orderRow.children) el.classList.toggle('playing', Number(el.dataset.ord) === pos.ord && !player.patternOnly);
      rowEls.forEach((el, r) => el.classList.toggle('playing', pos.pat === st.pat && r === pos.row));
      if (st.follow && pos.pat === st.pat) {
        const el = rowEls[pos.row], b = body.getBoundingClientRect(), e = el.getBoundingClientRect();
        if (e.bottom > b.bottom || e.top < b.top) body.scrollTop += e.top - b.top - b.height / 3;
      }
      raf = requestAnimationFrame(tickPos);
    };
    play = (patternOnly) => {
      if (!p.instruments.length) return toast('Create an instrument first', 'warn');
      stop();
      const opts = { muted: new Set(st.muted) };
      if (patternOnly) { opts.order = [st.pat]; opts.loop = 0; }
      player = playSong({ ...song, patterns: song.patterns }, p.instruments, opts);
      if (!player) return;
      player.patternOnly = patternOnly;
      raf = requestAnimationFrame(tickPos);
      grid.focus();
    };
    requestAnimationFrame(() => { moveTo(st.row, st.ch); });
    function transpose(c, d) {
      app.checkpoint();
      pat.ch[c] = pat.ch[c].map((x) => (Array.isArray(x) ? [Math.max(0, Math.min(95, x[0] + d)), x[1]] : x));
      app.changed(); for (let r = 0; r < song.rows; r++) paint(r, c);
    }
    function moveOrd(d) {
      const j = ordSel + d;
      if (j < 0 || j >= song.order.length) return;
      app.checkpoint(); [song.order[ordSel], song.order[j]] = [song.order[j], song.order[ordSel]]; st.ordSel = j; app.changed(); app.render();
    }
    async function delPattern() {
      if (song.patterns.length <= 1) return toast('A song needs at least one pattern', 'warn');
      const uses = song.order.filter((k) => k === st.pat).length;
      if (!(await confirmDialog('Delete pattern', `Delete pattern "${pat.name}"?${uses ? ` It is used ${uses}× in the order list; those entries are removed.` : ''}`, 'Delete', true))) return;
      app.checkpoint();
      const k = st.pat;
      song.patterns.splice(k, 1);
      song.order = song.order.filter((x) => x !== k).map((x) => (x > k ? x - 1 : x));
      if (!song.order.length) song.order = [0];
      if (song.loop >= song.order.length) song.loop = 0;
      st.pat = Math.max(0, k - 1);
      app.changed(); app.render();
    }
  }

  function stop() { stopSong(); cancelAnimationFrame(raf); player = null; main.querySelectorAll('.playing').forEach((el) => el.classList.remove('playing')); }

  main.append(h('div', { class: 'page page-wide' },
    h('div', { class: 'page-head' }, h('div', {}, h('h2', {}, 'Music'),
      h('p', { class: 'muted' }, 'A tracker for the PC Engine sound chip: 5 music channels (channel 5 can also play noise drums); sound effects use the sixth channel, so they never cut the music.'))),
    h('div', { class: 'mus-layout' }, left, centre, right)));

  // ---------------------------------------------------------------- list actions
  function addSong() {
    if (p.songs.length >= LIMITS.songs) return toast(`At most ${LIMITS.songs} songs`, 'warn');
    app.checkpoint();
    if (!p.instruments.length) p.instruments.push(newInstrument('Lead', 'pulse25'));
    const s = newSong('Song ' + (p.songs.length + 1)); p.songs.push(s); st.song = s.id; st.pat = 0; st.row = 0; app.changed(); app.render();
  }
  function dupSong() {
    if (!song) return;
    app.checkpoint(); const c = JSON.parse(JSON.stringify(song)); c.id = uid('song'); c.name = song.name + ' copy';
    p.songs.splice(p.songs.indexOf(song) + 1, 0, c); st.song = c.id; app.changed(); app.render();
  }
  async function delSong() {
    if (!song) return;
    if (!(await confirmDialog('Delete song', `Delete "${song.name}"? Scenes that start it will keep the current music instead, and "Play music" actions that use it stop building until you fix them.`, 'Delete', true))) return;
    stop(); app.checkpoint();
    for (const s of p.scenes) if (s.music === song.id) s.music = 'keep';
    p.songs.splice(p.songs.indexOf(song), 1); st.song = p.songs[0]?.id; app.changed(); app.render();
  }
  function addInst() {
    if (p.instruments.length >= LIMITS.instruments) return toast(`At most ${LIMITS.instruments} instruments`, 'warn');
    app.checkpoint(); p.instruments.push(newInstrument('Instrument ' + (p.instruments.length + 1))); st.inst = p.instruments.length - 1; app.changed(); app.render();
  }
  function dupInst() {
    if (!ins) return;
    if (p.instruments.length >= LIMITS.instruments) return toast(`At most ${LIMITS.instruments} instruments`, 'warn');
    app.checkpoint(); const c = JSON.parse(JSON.stringify(ins)); c.id = uid('ins'); c.name = ins.name + ' copy';
    p.instruments.push(c); st.inst = p.instruments.length - 1; app.changed(); app.render();
  }
  async function delInst() {
    if (!ins) return;
    const k = st.inst;
    let uses = 0;
    for (const s of p.songs) for (const pt of s.patterns) for (const col of pt.ch) for (const cell of col) if (Array.isArray(cell) && cell[1] === k) uses++;
    if (!(await confirmDialog('Delete instrument', `Delete "${ins.name}"?${uses ? ` ${uses} note(s) use it; they will be removed.` : ''}`, 'Delete', true))) return;
    app.checkpoint();
    for (const s of p.songs) for (const pt of s.patterns) pt.ch = pt.ch.map((col) => col.map((cell) => (Array.isArray(cell) ? (cell[1] === k ? null : cell[1] > k ? [cell[0], cell[1] - 1] : cell) : cell)));
    p.instruments.splice(k, 1); st.inst = Math.max(0, k - 1); app.changed(); app.render();
  }

  return () => { stop(); };
}
