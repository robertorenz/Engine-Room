// Palette editor: 16 background + 16 sprite palettes of 16 colours (9-bit VCE colours).
import { h, button, toast } from '../ui.js';
import { vceToHex, vceToRgb } from '../rombuilder.js';

let palClipboard = null;

export function render(main, app) {
  const p = app.project;
  const sel = app.sel.pal || (app.sel.pal = { kind: 'bg', row: 0, col: 1 });

  const colorOf = () => p.palettes[sel.kind][sel.row][sel.col];
  const setColor = (v) => { app.checkpoint(); p.palettes[sel.kind][sel.row][sel.col] = v & 0x1FF; app.changed(); refresh(); };

  const tables = h('div', { class: 'pal-tables' });
  const picker = h('div', { class: 'panel pal-picker' });

  function table(kind, title, note) {
    const t = h('div', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h4', {}, title), h('span', { class: 'muted small' }, note)));
    const body = h('div', { class: 'panel-body pal-grid' });
    for (let r = 0; r < 16; r++) {
      const row = h('div', { class: 'pal-row' + (sel.kind === kind && sel.row === r ? ' current' : '') },
        h('span', { class: 'pal-idx' }, String(r)));
      for (let c = 0; c < 16; c++) {
        const v = p.palettes[kind][r][c];
        const active = sel.kind === kind && sel.row === r && sel.col === c;
        row.append(h('button', {
          type: 'button',
          class: 'pal-cell' + (active ? ' active' : '') + (c === 0 ? ' zero' : ''),
          style: { background: vceToHex(v) },
          title: `${kind === 'bg' ? 'BG' : 'Sprite'} palette ${r}, colour ${c}${c === 0 ? (kind === 'bg' && r === 0 ? ' (backdrop)' : ' (transparent)') : ''}`,
          onclick: () => { Object.assign(sel, { kind, row: r, col: c }); refresh(); },
        }));
      }
      row.append(
        h('button', { class: 'btn tiny', type: 'button', title: 'Copy this palette', onclick: () => { palClipboard = [...p.palettes[kind][r]]; toast('Palette copied'); } }, 'Copy'),
        h('button', { class: 'btn tiny', type: 'button', title: 'Paste palette here', onclick: () => { if (!palClipboard) return toast('Copy a palette first', 'warn'); app.checkpoint(); p.palettes[kind][r] = [...palClipboard]; app.changed(); refresh(); } }, 'Paste'));
      body.append(row);
    }
    t.append(body);
    return t;
  }

  function renderPicker() {
    picker.innerHTML = '';
    const v = colorOf();
    const [R, G, B] = [(v >> 3) & 7, (v >> 6) & 7, v & 7];
    const slider = (label, val, shiftBits, cls) => {
      const i = h('input', { type: 'range', min: 0, max: 7, value: val, class: 'range ' + cls });
      i.onchange = () => { const n = +i.value; const cur = colorOf(); setColor((cur & ~(7 << shiftBits)) | (n << shiftBits)); };
      return h('div', { class: 'slider-row' }, h('span', {}, label), i, h('span', { class: 'mono' }, String(val)));
    };
    const all = h('div', { class: 'vce-all', title: 'All 512 PC Engine colours' });
    for (let g = 0; g < 8; g++) {
      const block = h('div', { class: 'vce-block' });
      for (let r = 0; r < 8; r++) for (let b = 0; b < 8; b++) {
        const c = (g << 6) | (r << 3) | b;
        block.append(h('button', { type: 'button', class: 'vce-cell' + (c === v ? ' active' : ''), style: { background: vceToHex(c) }, onclick: () => setColor(c), title: vceToHex(c) }));
      }
      all.append(block);
    }
    const hex = h('input', { class: 'input mono', value: vceToHex(v), style: { width: '100px' } });
    hex.onchange = () => {
      const m = /^#?([0-9a-f]{6})$/i.exec(hex.value.trim());
      if (!m) return toast('Use #rrggbb', 'warn');
      const n = parseInt(m[1], 16); const q = (c) => Math.round(((c & 255) * 7) / 255);
      setColor((q(n >> 8) << 6) | (q(n >> 16) << 3) | q(n));
    };
    picker.append(
      h('div', { class: 'panel-head' }, h('h4', {}, `${sel.kind === 'bg' ? 'Background' : 'Sprite'} palette ${sel.row} · colour ${sel.col}`)),
      h('div', { class: 'panel-body' },
        h('div', { class: 'color-big', style: { background: vceToHex(v) } }),
        h('div', { class: 'row gap' }, h('span', { class: 'mono muted' }, `VCE $${v.toString(16).padStart(3, '0').toUpperCase()}`), hex),
        slider('Red', R, 3, 'r'), slider('Green', G, 6, 'g'), slider('Blue', B, 0, 'b'),
        h('h5', {}, 'All 512 colours (one block per green level)'), all,
        h('div', { class: 'msg msg-info small' },
          'Colour 0 of every palette is transparent. Colour 0 of background palette 0 is the backdrop colour shown behind everything. ',
          'Sprite palette 15 is used by the HUD digits (colour 1).')));
  }

  function refresh() {
    tables.innerHTML = '';
    tables.append(table('bg', 'Background palettes', 'used by tiles'), table('spr', 'Sprite palettes', 'used by objects'));
    renderPicker();
  }
  refresh();
  main.append(h('div', { class: 'page' },
    h('div', { class: 'page-head' }, h('div', {}, h('h2', {}, 'Palettes'), h('p', { class: 'muted' }, 'The PC Engine shows 512 colours, in 16 background and 16 sprite palettes of 16 colours.'))),
    h('div', { class: 'two-col wide-left' }, tables, picker)));
}
