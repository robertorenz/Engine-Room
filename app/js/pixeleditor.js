// Engine Room - reusable indexed-colour pixel editor (tiles and sprites).
import { h, iconButton, paletteRgb, pickFile, toast } from './ui.js';
import { vceToHex } from './rombuilder.js';

let clipboard = null;

// opts: { pixels, w, h, palette (16 VCE colours), zoom, gridEvery, onBefore, onChange, color, onColor }
export function pixelEditor(opts) {
  const st = { tool: 'pencil', color: opts.color ?? 1, zoom: opts.zoom ?? 16, grid: true, drawing: false, start: null, preview: null };
  const { w, h: hgt } = opts;
  const px = opts.pixels;
  const canvas = h('canvas', { class: 'pix-canvas' });
  const wrap = h('div', { class: 'pix-wrap' }, canvas);
  const info = h('span', { class: 'pix-info' }, '');

  const swatches = h('div', { class: 'swatches' });
  function renderSwatches() {
    swatches.innerHTML = '';
    opts.palette.forEach((c, i) => {
      const sw = h('button', {
        class: 'swatch' + (i === st.color ? ' active' : '') + (i === 0 ? ' transparent' : ''),
        title: i === 0 ? 'Colour 0 (transparent)' : `Colour ${i}`,
        style: i === 0 ? {} : { background: vceToHex(c) },
        onclick: () => setColor(i),
      }, String(i));
      swatches.append(sw);
    });
  }
  function setColor(i) { st.color = i; renderSwatches(); opts.onColor?.(i); }

  const toolBtns = {};
  const tools = [['pencil', 'Pencil (P)'], ['eraser', 'Eraser (E)'], ['fill', 'Fill (F)'], ['line', 'Line (L)'], ['rect', 'Rectangle (R)'], ['picker', 'Pick colour (K)']];
  const toolbar = h('div', { class: 'toolbar' },
    tools.map(([t, title]) => (toolBtns[t] = iconButton(t, title, () => setTool(t)))),
    h('span', { class: 'sep' }),
    iconButton('flipH', 'Flip horizontally', () => op(flipH)),
    iconButton('flipV', 'Flip vertically', () => op(flipV)),
    w === hgt ? iconButton('rotate', 'Rotate 90°', () => op(rotate)) : null,
    iconButton('shift', 'Shift right (wraps)', () => op((a) => shift(a, 1, 0))),
    h('span', { class: 'sep' }),
    iconButton('copy', 'Copy pixels', () => { clipboard = { w, h: hgt, px: [...px] }; toast('Pixels copied'); }),
    h('button', { class: 'btn icon', title: 'Paste pixels', type: 'button', onclick: paste }, 'Paste'),
    iconButton('image', 'Import PNG (matched to this palette)', importImage),
    h('button', { class: 'btn icon', title: 'Clear', type: 'button', onclick: () => op((a) => a.fill(0)) }, 'Clear'),
    h('span', { class: 'sep' }),
    iconButton('zoomOut', 'Zoom out', () => { st.zoom = Math.max(4, st.zoom - 4); draw(); }),
    iconButton('zoomIn', 'Zoom in', () => { st.zoom = Math.min(48, st.zoom + 4); draw(); }),
    iconButton('grid', 'Toggle grid', () => { st.grid = !st.grid; draw(); }));

  function setTool(t) { st.tool = t; for (const [k, b] of Object.entries(toolBtns)) b.classList.toggle('active', k === t); }
  setTool('pencil');

  function draw() {
    const z = st.zoom;
    canvas.width = w * z; canvas.height = hgt * z;
    const ctx = canvas.getContext('2d');
    const rgb = paletteRgb(opts.palette);
    const show = st.preview || px;
    for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) {
      const c = show[y * w + x] & 15;
      if (c === 0) {
        ctx.fillStyle = ((x + y) & 1) ? '#2a3441' : '#323d4b';
      } else { const [r, g, b] = rgb[c]; ctx.fillStyle = `rgb(${r},${g},${b})`; }
      ctx.fillRect(x * z, y * z, z, z);
    }
    if (st.grid && z >= 6) {
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = 1; x < w; x++) { ctx.moveTo(x * z + 0.5, 0); ctx.lineTo(x * z + 0.5, hgt * z); }
      for (let y = 1; y < hgt; y++) { ctx.moveTo(0, y * z + 0.5); ctx.lineTo(w * z, y * z + 0.5); }
      ctx.stroke();
      const every = opts.gridEvery || 8;
      ctx.strokeStyle = 'rgba(45,212,191,0.35)'; ctx.beginPath();
      for (let x = every; x < w; x += every) { ctx.moveTo(x * z + 0.5, 0); ctx.lineTo(x * z + 0.5, hgt * z); }
      for (let y = every; y < hgt; y += every) { ctx.moveTo(0, y * z + 0.5); ctx.lineTo(w * z, y * z + 0.5); }
      ctx.stroke();
    }
  }

  const cell = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * w), y = Math.floor(((e.clientY - r.top) / r.height) * hgt);
    return [Math.max(0, Math.min(w - 1, x)), Math.max(0, Math.min(hgt - 1, y))];
  };
  const set = (a, x, y, c) => { if (x >= 0 && y >= 0 && x < w && y < hgt) a[y * w + x] = c; };
  const lineTo = (a, x0, y0, x1, y1, c) => {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) { set(a, x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
  };
  const rectTo = (a, x0, y0, x1, y1, c) => { lineTo(a, x0, y0, x1, y0, c); lineTo(a, x1, y0, x1, y1, c); lineTo(a, x1, y1, x0, y1, c); lineTo(a, x0, y1, x0, y0, c); };
  const flood = (a, x, y, c) => {
    const target = a[y * w + x]; if (target === c) return;
    const stack = [[x, y]];
    while (stack.length) {
      const [cx, cy] = stack.pop();
      if (cx < 0 || cy < 0 || cx >= w || cy >= hgt || a[cy * w + cx] !== target) continue;
      a[cy * w + cx] = c; stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
  };

  let last = null, button = 0;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    button = e.button;
    const [x, y] = cell(e);
    const color = button === 2 || st.tool === 'eraser' ? 0 : st.color;
    if (st.tool === 'picker' || e.altKey) { setColor(px[y * w + x]); return; }
    opts.onBefore?.();
    st.drawing = true; st.start = [x, y]; last = [x, y];
    if (st.tool === 'fill') { flood(px, x, y, color); st.drawing = false; draw(); opts.onChange?.(); return; }
    if (st.tool === 'pencil' || st.tool === 'eraser') { set(px, x, y, color); draw(); }
  });
  canvas.addEventListener('pointermove', (e) => {
    const [x, y] = cell(e);
    info.textContent = `x ${x}, y ${y}  colour ${px[y * w + x]}`;
    if (!st.drawing) return;
    const color = button === 2 || st.tool === 'eraser' ? 0 : st.color;
    if (st.tool === 'pencil' || st.tool === 'eraser') { lineTo(px, last[0], last[1], x, y, color); last = [x, y]; draw(); }
    else if (st.tool === 'line' || st.tool === 'rect') {
      st.preview = [...px];
      (st.tool === 'line' ? lineTo : rectTo)(st.preview, st.start[0], st.start[1], x, y, color);
      draw();
    }
  });
  const end = () => {
    if (!st.drawing) return;
    st.drawing = false;
    if (st.preview) { px.splice(0, px.length, ...st.preview); st.preview = null; }
    draw(); opts.onChange?.();
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  function op(fn) { opts.onBefore?.(); const r = fn([...px]); px.splice(0, px.length, ...r); draw(); opts.onChange?.(); }
  function flipH(a) { const o = []; for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) o[y * w + x] = a[y * w + (w - 1 - x)]; return o; }
  function flipV(a) { const o = []; for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) o[y * w + x] = a[(hgt - 1 - y) * w + x]; return o; }
  function rotate(a) { const o = []; for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) o[y * w + x] = a[(w - 1 - x) * w + y]; return o; }
  function shift(a, dx, dy) { const o = []; for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) o[y * w + x] = a[((y - dy + hgt) % hgt) * w + ((x - dx + w) % w)]; return o; }
  function paste() {
    if (!clipboard) { toast('Nothing copied yet', 'warn'); return; }
    op((a) => { for (let y = 0; y < Math.min(hgt, clipboard.h); y++) for (let x = 0; x < Math.min(w, clipboard.w); x++) a[y * w + x] = clipboard.px[y * clipboard.w + x]; return a; });
  }
  async function importImage() {
    const file = await pickFile('image/*');
    if (!file) return;
    const img = new Image();
    img.src = URL.createObjectURL(file);
    await img.decode();
    const c = document.createElement('canvas'); c.width = w; c.height = hgt;
    const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
    const s = Math.min(w / img.width, hgt / img.height, 1);
    ctx.drawImage(img, 0, 0, Math.round(img.width * s), Math.round(img.height * s));
    const data = ctx.getImageData(0, 0, w, hgt).data;
    const rgb = paletteRgb(opts.palette);
    op((a) => {
      for (let i = 0; i < w * hgt; i++) {
        if (data[i * 4 + 3] < 128) { a[i] = 0; continue; }
        let best = 1, bd = Infinity;
        for (let k = 1; k < 16; k++) { const d = (rgb[k][0] - data[i * 4]) ** 2 + (rgb[k][1] - data[i * 4 + 1]) ** 2 + (rgb[k][2] - data[i * 4 + 2]) ** 2; if (d < bd) { bd = d; best = k; } }
        a[i] = best;
      }
      return a;
    });
    URL.revokeObjectURL(img.src);
    toast('Image imported and matched to the palette');
  }

  const onKey = (e) => {
    if (e.target.closest('input,select,textarea') || e.ctrlKey || e.metaKey) return;
    const map = { p: 'pencil', e: 'eraser', f: 'fill', l: 'line', r: 'rect', k: 'picker' };
    if (map[e.key.toLowerCase()]) setTool(map[e.key.toLowerCase()]);
    else if (/^[0-9]$/.test(e.key)) setColor(+e.key);
  };
  document.addEventListener('keydown', onKey);

  renderSwatches(); draw();
  const root = h('div', { class: 'pixel-editor' }, toolbar, h('div', { class: 'pix-stage' }, wrap), h('div', { class: 'pix-foot' }, swatches, info));
  root.redraw = () => { renderSwatches(); draw(); };
  root.destroy = () => document.removeEventListener('keydown', onKey);
  return root;
}
