// Tile editor: 8x8 background tiles with collision flags.
import { h, button, iconButton, field, textInput, checkbox, select, thumb, confirmDialog, toast } from '../ui.js';
import { pixelEditor } from '../pixeleditor.js';
import { newTile, uid } from '../model.js';
import { TILE_FLAGS, LIMITS } from '../rombuilder.js';

const FLAG_INFO = {
  solid: 'Blocks movement from every side',
  platform: 'Jump-through: only blocks objects falling onto it',
  hazard: 'For "touches a tile" events, e.g. spikes or lava',
  goal: 'For "touches a tile" events, e.g. exits or checkpoints',
  user1: 'Free flag for your own events', user2: 'Free flag for your own events', user3: 'Free flag for your own events', user4: 'Free flag for your own events',
};

export function render(main, app) {
  const p = app.project;
  const st = app.sel.tiles || (app.sel.tiles = { index: Math.min(1, p.tiles.length - 1), pal: 0 });
  if (st.index >= p.tiles.length) st.index = p.tiles.length - 1;
  const tile = p.tiles[st.index];
  const pal = p.palettes.bg[st.pal];

  // tile sheet
  const sheet = h('div', { class: 'tile-sheet' });
  p.tiles.forEach((t, i) => {
    const c = thumb(t.pixels, 8, 8, pal, 32, '#1b2431');
    sheet.append(h('button', { type: 'button', class: 'tile-btn' + (i === st.index ? ' active' : ''), title: `${i}: ${t.name}`, onclick: () => { st.index = i; app.render(); } }, c,
      t.flags ? h('span', { class: 'tile-flag', title: 'has flags' }) : null));
  });
  const listPanel = h('div', { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h4', {}, `Tiles (${p.tiles.length}/${LIMITS.tiles})`),
      h('div', { class: 'list-tools' },
        iconButton('plus', 'New tile', add),
        iconButton('copy', 'Duplicate tile', dup),
        iconButton('trash', 'Delete tile', del, 'danger-ghost'))),
    h('div', { class: 'panel-body' },
      field('Preview palette', select(p.palettes.bg.map((_, i) => [i, 'BG palette ' + i]), st.pal, (v) => { st.pal = +v; app.render(); })),
      sheet));

  const ed = pixelEditor({
    pixels: tile.pixels, w: 8, h: 8, palette: pal, zoom: 40, gridEvery: 8, color: st.color ?? 1,
    onColor: (c) => { st.color = c; },
    onBefore: () => app.checkpoint(),
    onChange: () => { app.changed(); refreshSide(); },
  });

  const side = h('div', { class: 'panel' });
  function refreshSide() {
    side.innerHTML = '';
    // 4x4 repeat preview
    const prev = document.createElement('canvas'); prev.width = 32 * 4; prev.height = 32 * 4; prev.className = 'tile-preview';
    const ctx = prev.getContext('2d'); ctx.fillStyle = '#' + 'fff'; ctx.imageSmoothingEnabled = false;
    const one = thumb(tile.pixels, 8, 8, pal, 8);
    ctx.fillStyle = '#1b2431'; ctx.fillRect(0, 0, prev.width, prev.height);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) ctx.drawImage(one, x * 32, y * 32, 32, 32);
    side.append(
      h('div', { class: 'panel-head' }, h('h4', {}, `Tile ${st.index}`)),
      h('div', { class: 'panel-body' },
        field('Name', textInput(tile.name, (v) => { app.checkpoint(); tile.name = v; app.changed(); })),
        h('h5', {}, 'Collision & flags'),
        ...Object.entries(TILE_FLAGS).map(([k, bit]) => checkbox(k[0].toUpperCase() + k.slice(1), tile.flags & bit, (on) => {
          app.checkpoint(); tile.flags = on ? tile.flags | bit : tile.flags & ~bit; app.changed();
        }, FLAG_INFO[k])),
        h('h5', {}, 'Repeat preview'), prev,
        st.index === 0 ? h('div', { class: 'msg msg-info small' }, 'Tile 0 fills empty map cells. Keep it transparent so the backdrop colour shows through.') : null));
  }
  refreshSide();

  main.append(h('div', { class: 'page' },
    h('div', { class: 'page-head' }, h('div', {}, h('h2', {}, 'Tiles'), h('p', { class: 'muted' }, '8×8 background tiles with 16 colours. In the scene editor each map cell picks a tile and a background palette.'))),
    h('div', { class: 'three-col' }, listPanel, h('div', { class: 'panel' }, h('div', { class: 'panel-body' }, ed)), side)));

  function add() {
    if (p.tiles.length >= LIMITS.tiles) return toast(`At most ${LIMITS.tiles} tiles`, 'warn');
    app.checkpoint(); p.tiles.push(newTile('Tile ' + p.tiles.length)); st.index = p.tiles.length - 1; app.changed(); app.render();
  }
  function dup() {
    if (p.tiles.length >= LIMITS.tiles) return toast(`At most ${LIMITS.tiles} tiles`, 'warn');
    app.checkpoint(); const c = JSON.parse(JSON.stringify(tile)); c.id = uid('t'); c.name += ' copy';
    p.tiles.splice(st.index + 1, 0, c);
    shiftMapRefs(p, st.index + 1, +1);
    st.index++; app.changed(); app.render();
  }
  async function del() {
    if (p.tiles.length <= 1) return toast('Keep at least one tile', 'warn');
    const uses = p.scenes.reduce((n, s) => n + s.map.filter((c, i) => (c & 0xFF) === st.index && (i % 64) < s.width && Math.floor(i / 64) < s.height).length, 0);
    if (!(await confirmDialog('Delete tile', uses ? `Tile ${st.index} is used in ${uses} map cells; those cells will become tile 0. Delete it?` : `Delete tile ${st.index}?`, 'Delete', true))) return;
    app.checkpoint();
    for (const s of p.scenes) s.map = s.map.map((c) => ((c & 0xFF) === st.index ? c & 0xF00 : c));
    p.tiles.splice(st.index, 1);
    shiftMapRefs(p, st.index + 1, -1);
    st.index = Math.max(0, st.index - 1); app.changed(); app.render();
  }
  return () => ed.destroy();
}

// map cells referencing tiles >= from are shifted by delta
function shiftMapRefs(p, from, delta) {
  for (const s of p.scenes) s.map = s.map.map((c) => { const t = c & 0xFF; return t >= from ? (c & 0xF00) | ((t + delta) & 0xFF) : c; });
}
