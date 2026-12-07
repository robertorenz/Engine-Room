// Scene editor: paint the background map and place object instances (Fusion "frame editor").
import { h, iconButton, field, textInput, numberInput, select, checkbox, thumb, button, toast, ICONS } from '../ui.js';
import { tileCache, objectCanvas, backdrop } from '../render.js';
import { LIMITS } from '../rombuilder.js';

const TOOLS = [
  ['paint', 'pencil', 'Paint tiles (B) · right-click erases'],
  ['rect', 'rect', 'Fill a rectangle with the tile (R)'],
  ['fill', 'fill', 'Flood fill (F)'],
  ['pick', 'picker', 'Pick a tile from the map (K)'],
  ['place', 'plus', 'Place objects (O)'],
  ['select', 'select', 'Select / move objects (V) · Del removes'],
];

export function render(main, app) {
  const p = app.project;
  const st = app.sel.sceneEd || (app.sel.sceneEd = { tool: 'paint', tile: 1, pal: 0, obj: p.objects[0]?.id, zoom: 2, grid: true, screens: true, snap: true, selInst: -1 });
  let s = p.scenes.find((x) => x.id === app.sel.scene) || p.scenes.find((x) => x.id === p.startScene) || p.scenes[0];
  app.sel.scene = s.id;
  if (st.tile >= p.tiles.length) st.tile = 0;
  if (!p.objects.find((o) => o.id === st.obj)) st.obj = p.objects[0]?.id;

  const tc = tileCache(p);
  const canvas = h('canvas', { class: 'scene-canvas' });
  const stage = h('div', { class: 'scene-stage' }, canvas);
  const status = h('div', { class: 'statusbar' });
  let hover = null, drag = null, rectStart = null;

  // ---------------------------------------------------------------- left: tools and brushes
  const toolBar = h('div', { class: 'toolbar wrap' }, TOOLS.map(([id, icon, title]) =>
    h('button', { type: 'button', class: 'btn icon' + (st.tool === id ? ' active' : ''), title, html: ICONS[icon], onclick: () => { st.tool = id; app.render(); } })));

  const tileSheet = h('div', { class: 'tile-sheet small' });
  p.tiles.forEach((t, i) => tileSheet.append(h('button', {
    type: 'button', class: 'tile-btn' + (i === st.tile ? ' active' : ''), title: `${i}: ${t.name}`,
    onclick: () => { st.tile = i; if (!['paint', 'rect', 'fill'].includes(st.tool)) st.tool = 'paint'; app.render(); },
  }, thumb(t.pixels, 8, 8, p.palettes.bg[st.pal], 24, backdrop(p)))));

  const objList = h('div', { class: 'obj-pick' });
  for (const o of p.objects) {
    const c = objectCanvas(p, o); c.className = 'obj-pick-img';
    objList.append(h('button', { type: 'button', class: 'obj-pick-item' + (o.id === st.obj ? ' active' : ''), title: o.name, onclick: () => { st.obj = o.id; st.tool = 'place'; app.render(); } }, c, h('small', {}, o.name)));
  }
  if (!p.objects.length) objList.append(h('p', { class: 'muted small' }, 'No objects yet. Create them in the Objects page.'));

  const left = h('div', { class: 'panel scene-left' },
    h('div', { class: 'panel-head' }, h('h4', {}, 'Tools')), h('div', { class: 'panel-body' }, toolBar),
    h('div', { class: 'panel-head' }, h('h4', {}, 'Tiles')),
    h('div', { class: 'panel-body' },
      field('Background palette', select(p.palettes.bg.map((_, i) => [i, 'BG palette ' + i]), st.pal, (v) => { st.pal = +v; app.render(); })),
      tileSheet),
    h('div', { class: 'panel-head' }, h('h4', {}, 'Objects')),
    h('div', { class: 'panel-body' }, objList));

  // ---------------------------------------------------------------- right: scene + selection
  const right = h('div', { class: 'panel scene-right' });
  function renderRight() {
    right.innerHTML = '';
    const sceneSel = select(p.scenes.map((x) => [x.id, x.name]), s.id, (v) => { app.sel.scene = v; st.selInst = -1; app.render(); });
    const inst = s.instances[st.selInst];
    const instObj = inst && p.objects.find((o) => o.id === inst.obj);
    right.append(...[
      h('div', { class: 'panel-head' }, h('h4', {}, 'Scene')),
      h('div', { class: 'panel-body' },
        field('Scene', sceneSel),
        field('Name', textInput(s.name, (v) => { app.checkpoint(); s.name = v || 'Scene'; app.changed(); app.render(); })),
        h('div', { class: 'form-grid' },
          field('Width (tiles)', numberInput(s.width, (v) => { app.checkpoint(); s.width = v; app.changed(); redraw(); }, { min: 32, max: LIMITS.mapW }), `${s.width * 8} px`),
          field('Height (tiles)', numberInput(s.height, (v) => { app.checkpoint(); s.height = v; app.changed(); redraw(); }, { min: 30, max: LIMITS.mapH }), `${s.height * 8} px`)),
        field('Music when the scene starts', select([['keep', 'Keep playing the current music'], ['stop', 'Silence'], ...(p.songs || []).map((x) => [x.id, '♪ ' + x.name])], s.music ?? 'keep', (v) => { app.checkpoint(); s.music = v; app.changed(); })),
        checkbox('Hide the HUD in this scene', s.hideHud, (on) => { app.checkpoint(); s.hideHud = on; app.changed(); }),
        button('Edit this scene\'s events', () => { app.sel.eventScope = s.id; app.show('events'); }, 'small')),
      h('div', { class: 'panel-head' }, h('h4', {}, 'View')),
      h('div', { class: 'panel-body' },
        checkbox('Tile grid', st.grid, (on) => { st.grid = on; redraw(); }),
        checkbox('Screen borders (256×240)', st.screens, (on) => { st.screens = on; redraw(); }),
        checkbox('Snap objects to 8 px', st.snap, (on) => { st.snap = on; }),
        h('div', { class: 'row gap' }, iconButton('zoomOut', 'Zoom out', () => { st.zoom = Math.max(1, st.zoom - 1); redraw(); }), h('span', { class: 'mono' }, `${st.zoom}×`), iconButton('zoomIn', 'Zoom in', () => { st.zoom = Math.min(4, st.zoom + 1); redraw(); }))),
      h('div', { class: 'panel-head' }, h('h4', {}, `Instances (${s.instances.length}/${LIMITS.objects})`)),
      inst && instObj ? h('div', { class: 'panel-body' },
        h('strong', {}, instObj.name),
        h('div', { class: 'form-grid' },
          field('X', numberInput(inst.x, (v) => { app.checkpoint(); inst.x = v; app.changed(); redraw(); })),
          field('Y', numberInput(inst.y, (v) => { app.checkpoint(); inst.y = v; app.changed(); redraw(); }))),
        field('Start direction', select([['default', 'Object default'], [0, 'Right'], [1, 'Left'], [2, 'Up'], [3, 'Down']], inst.dir ?? 'default', (v) => { app.checkpoint(); inst.dir = v === 'default' ? undefined : +v; app.changed(); redraw(); })),
        button('Remove instance', () => removeInst(), 'small danger'))
        : h('div', { class: 'panel-body' }, h('p', { class: 'muted small' }, 'Use the select tool to pick an instance. Drag to move it.')),
      s.instances.length > LIMITS.objects ? h('div', { class: 'msg msg-warn small' }, `The engine runs at most ${LIMITS.objects} objects at once.`) : null].filter(Boolean));
  }

  // ---------------------------------------------------------------- drawing
  function instSize(inst) {
    const o = p.objects.find((x) => x.id === inst.obj);
    const im = o && p.images.find((x) => x.id === o.frames[0]);
    return im ? im.w : 16;
  }
  function redraw() {
    const z = st.zoom, W = s.width * 8, H = s.height * 8;
    canvas.width = W * z; canvas.height = H * z;
    const ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = backdrop(p); ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) {
      const cell = s.map[y * 64 + x] | 0;
      ctx.drawImage(tc(cell & 0xFF, (cell >> 8) & 15), x * 8 * z, y * 8 * z, 8 * z, 8 * z);
    }
    const oc = new Map();
    s.instances.forEach((inst, i) => {
      const o = p.objects.find((x) => x.id === inst.obj); if (!o) return;
      const flip = inst.dir === 1 && o.flags?.flip;
      const key = o.id + flip;
      if (!oc.has(key)) oc.set(key, objectCanvas(p, o, flip));
      const c = oc.get(key);
      ctx.drawImage(c, inst.x * z, inst.y * z, c.width * z, c.height * z);
      if (i === st.selInst) { ctx.strokeStyle = '#2dd4bf'; ctx.lineWidth = 2; ctx.strokeRect(inst.x * z - 1, inst.y * z - 1, c.width * z + 2, c.height * z + 2); }
    });
    if (st.grid && z >= 2) {
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = 1; x < s.width; x++) { ctx.moveTo(x * 8 * z + 0.5, 0); ctx.lineTo(x * 8 * z + 0.5, H * z); }
      for (let y = 1; y < s.height; y++) { ctx.moveTo(0, y * 8 * z + 0.5); ctx.lineTo(W * z, y * 8 * z + 0.5); }
      ctx.stroke();
    }
    if (st.screens) {
      ctx.strokeStyle = 'rgba(245,158,11,0.8)'; ctx.setLineDash([6, 4]); ctx.lineWidth = 1; ctx.beginPath();
      for (let x = 256; x < W; x += 256) { ctx.moveTo(x * z + 0.5, 0); ctx.lineTo(x * z + 0.5, H * z); }
      for (let y = 240; y < H; y += 240) { ctx.moveTo(0, y * z + 0.5); ctx.lineTo(W * z, y * z + 0.5); }
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (hover && ['paint', 'rect', 'fill', 'pick'].includes(st.tool)) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
      if (rectStart) {
        const [x0, y0] = rectStart, x1 = hover.tx, y1 = hover.ty;
        ctx.strokeRect(Math.min(x0, x1) * 8 * z + 0.5, Math.min(y0, y1) * 8 * z + 0.5, (Math.abs(x1 - x0) + 1) * 8 * z, (Math.abs(y1 - y0) + 1) * 8 * z);
      } else ctx.strokeRect(hover.tx * 8 * z + 0.5, hover.ty * 8 * z + 0.5, 8 * z, 8 * z);
    }
    if (hover && st.tool === 'place' && st.obj) {
      const o = p.objects.find((x) => x.id === st.obj);
      if (o) { const c = objectCanvas(p, o); ctx.globalAlpha = 0.55; const [x, y] = placePos(hover); ctx.drawImage(c, x * z, y * z, c.width * z, c.height * z); ctx.globalAlpha = 1; }
    }
  }

  // ---------------------------------------------------------------- input
  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    const px = Math.floor(((e.clientX - r.left) / r.width) * s.width * 8), py = Math.floor(((e.clientY - r.top) / r.height) * s.height * 8);
    return { px, py, tx: Math.max(0, Math.min(s.width - 1, px >> 3)), ty: Math.max(0, Math.min(s.height - 1, py >> 3)) };
  };
  const placePos = (q) => {
    const o = p.objects.find((x) => x.id === st.obj); const im = o && p.images.find((x) => x.id === o.frames[0]); const sz = im ? im.w : 16;
    let x = q.px - sz / 2, y = q.py - sz / 2;
    if (st.snap) { x = Math.round(x / 8) * 8; y = Math.round(y / 8) * 8; }
    return [x, y];
  };
  const cellValue = () => (st.tile & 0xFF) | (st.pal << 8);
  const setCell = (tx, ty, v) => { s.map[ty * 64 + tx] = v; };
  const instAt = (q) => {
    for (let i = s.instances.length - 1; i >= 0; i--) {
      const n = s.instances[i], sz = instSize(n);
      if (q.px >= n.x && q.py >= n.y && q.px < n.x + sz && q.py < n.y + sz) return i;
    }
    return -1;
  };
  function flood(tx, ty, v) {
    const target = s.map[ty * 64 + tx]; if (target === v) return;
    const stack = [[tx, ty]];
    while (stack.length) {
      const [x, y] = stack.pop();
      if (x < 0 || y < 0 || x >= s.width || y >= s.height || s.map[y * 64 + x] !== target) continue;
      s.map[y * 64 + x] = v; stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const q = pos(e);
    const erase = e.button === 2;
    if (st.tool === 'pick' || e.altKey) { const c = s.map[q.ty * 64 + q.tx]; st.tile = c & 0xFF; st.pal = (c >> 8) & 15; st.tool = 'paint'; app.render(); return; }
    if (st.tool === 'paint') { app.checkpoint(); drag = { erase }; setCell(q.tx, q.ty, erase ? 0 : cellValue()); redraw(); return; }
    if (st.tool === 'rect') { rectStart = [q.tx, q.ty]; drag = { erase }; return; }
    if (st.tool === 'fill') { app.checkpoint(); flood(q.tx, q.ty, erase ? 0 : cellValue()); app.changed(); redraw(); return; }
    if (st.tool === 'place') {
      if (erase) { const i = instAt(q); if (i >= 0) { st.selInst = i; removeInst(); } return; }
      if (!st.obj) { toast('Create an object first', 'warn'); return; }
      app.checkpoint();
      const [x, y] = placePos(q);
      s.instances.push({ obj: st.obj, x, y });
      st.selInst = s.instances.length - 1;
      app.changed(); redraw(); renderRight();
      if (s.instances.length > LIMITS.objects) toast(`More than ${LIMITS.objects} instances: the engine will refuse to build this scene`, 'warn');
      return;
    }
    if (st.tool === 'select') {
      const i = instAt(q);
      st.selInst = i;
      if (i >= 0) { app.checkpoint(); const n = s.instances[i]; drag = { inst: n, ox: q.px - n.x, oy: q.py - n.y, moved: false }; }
      redraw(); renderRight();
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const q = pos(e);
    hover = q;
    const c = s.map[q.ty * 64 + q.tx] | 0;
    status.textContent = `x ${q.px}, y ${q.py} · tile (${q.tx}, ${q.ty}) = #${c & 0xFF} palette ${(c >> 8) & 15}`;
    if (drag && st.tool === 'paint') setCell(q.tx, q.ty, drag.erase ? 0 : cellValue());
    if (drag && drag.inst) {
      let x = q.px - drag.ox, y = q.py - drag.oy;
      if (st.snap) { x = Math.round(x / 8) * 8; y = Math.round(y / 8) * 8; }
      drag.inst.x = x; drag.inst.y = y; drag.moved = true;
    }
    redraw();
  });
  const up = (e) => {
    if (rectStart && hover) {
      app.checkpoint();
      const [x0, y0] = rectStart, v = drag?.erase ? 0 : cellValue();
      for (let y = Math.min(y0, hover.ty); y <= Math.max(y0, hover.ty); y++) for (let x = Math.min(x0, hover.tx); x <= Math.max(x0, hover.tx); x++) setCell(x, y, v);
      rectStart = null; app.changed(); redraw();
    }
    if (drag) { if (st.tool === 'paint' || drag.moved) app.changed(); if (drag.inst) renderRight(); }
    drag = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { hover = null; if (!drag) redraw(); });

  function removeInst() {
    if (st.selInst < 0 || !s.instances[st.selInst]) return;
    app.checkpoint(); s.instances.splice(st.selInst, 1); st.selInst = -1; app.changed(); redraw(); renderRight();
  }
  const onKey = (e) => {
    if (e.target.closest('input,select,textarea') || e.ctrlKey || e.metaKey) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && st.selInst >= 0) { e.preventDefault(); removeInst(); return; }
    const map = { b: 'paint', r: 'rect', f: 'fill', k: 'pick', o: 'place', v: 'select' };
    const t = map[e.key.toLowerCase()];
    if (t) { st.tool = t; app.render(); }
  };
  document.addEventListener('keydown', onKey);

  renderRight(); redraw();
  main.append(h('div', { class: 'page scene-page' },
    h('div', { class: 'page-head compact' }, h('div', {}, h('h2', {}, 'Scene Editor'), h('p', { class: 'muted' }, `${s.name} · ${s.width}×${s.height} tiles (${s.width * 8}×${s.height * 8} px)`))),
    h('div', { class: 'scene-layout' }, left, h('div', { class: 'scene-center' }, stage, status), right)));
  return () => document.removeEventListener('keydown', onKey);
}
