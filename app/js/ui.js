// Engine Room - small UI toolkit: DOM builder, modal dialogs, toasts, drawing helpers.
import { vceToHex, vceToRgb } from './rombuilder.js';

// ------------------------------------------------------------------ DOM
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };

// labelled form field
export function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input, hint ? h('small', { class: 'field-hint' }, hint) : null);
}
export function numberInput(value, onChange, { min, max, step = 1, width } = {}) {
  const i = h('input', { type: 'number', value, min, max, step, class: 'input', style: width ? { width } : undefined });
  i.addEventListener('change', () => { let v = parseFloat(i.value); if (Number.isNaN(v)) v = 0; if (min !== undefined) v = Math.max(min, v); if (max !== undefined) v = Math.min(max, v); i.value = v; onChange(v); });
  return i;
}
export function textInput(value, onChange, attrs = {}) {
  const i = h('input', { type: 'text', value: value ?? '', class: 'input', ...attrs });
  i.addEventListener('change', () => onChange(i.value));
  return i;
}
export function select(options, value, onChange, attrs = {}) {
  const s = h('select', { class: 'input', ...attrs });
  for (const o of options) {
    const [val, label] = Array.isArray(o) ? o : [o.value, o.label];
    const opt = h('option', { value: String(val) }, label);
    if (String(val) === String(value)) opt.selected = true;
    s.append(opt);
  }
  s.addEventListener('change', () => onChange(s.value));
  return s;
}
export function checkbox(label, checked, onChange, hint) {
  const i = h('input', { type: 'checkbox' });
  i.checked = !!checked;
  i.addEventListener('change', () => onChange(i.checked));
  return h('label', { class: 'check', title: hint || '' }, i, h('span', {}, label));
}
export function button(label, onClick, cls = '', attrs = {}) {
  return h('button', { class: 'btn ' + cls, onclick: onClick, type: 'button', ...attrs }, label);
}
export function iconButton(icon, title, onClick, cls = '') {
  return h('button', { class: 'btn icon ' + cls, title, 'aria-label': title, onclick: onClick, type: 'button', html: ICONS[icon] || icon });
}

// ------------------------------------------------------------------ icons (inline SVG, stroke = currentColor)
const svg = (d) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICONS = {
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'),
  copy: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
  up: svg('<path d="M12 19V5M5 12l7-7 7 7"/>'),
  down: svg('<path d="M12 5v14M19 12l-7 7-7-7"/>'),
  edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
  play: svg('<path d="M6 4l14 8-14 8z"/>'),
  download: svg('<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>'),
  upload: svg('<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>'),
  save: svg('<path d="M5 3h11l5 5v13H5z"/><path d="M8 3v6h8M8 21v-7h8v7"/>'),
  folder: svg('<path d="M3 6h6l2 2h10v12H3z"/>'),
  file: svg('<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6"/>'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
  redo: svg('<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>'),
  pencil: svg('<path d="M3 21l3-1 12-12-2-2L4 18z"/><path d="M14 6l2 2"/>'),
  eraser: svg('<path d="M20 20H9L3 14l10-10 8 8-7 7"/>'),
  fill: svg('<path d="M4 13l7-7 7 7-7 7z"/><path d="M20 15s2 2.5 2 4a2 2 0 0 1-4 0c0-1.5 2-4 2-4z"/>'),
  picker: svg('<path d="M14 4l6 6-9 9H5v-6z"/><path d="M12 6l6 6"/>'),
  line: svg('<path d="M4 20L20 4"/>'),
  rect: svg('<rect x="4" y="5" width="16" height="14" rx="1"/>'),
  select: svg('<path d="M4 3l7 17 2-7 7-2z"/>'),
  move: svg('<path d="M12 2v20M2 12h20M5 9l-3 3 3 3M19 9l3 3-3 3M9 5l3-3 3 3M9 19l3 3 3-3"/>'),
  flipH: svg('<path d="M12 3v18M8 7l-5 5 5 5V7zM16 7l5 5-5 5V7z"/>'),
  flipV: svg('<path d="M3 12h18M7 8l5-5 5 5H7zM7 16l5 5 5-5H7z"/>'),
  rotate: svg('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
  grid: svg('<path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18"/>'),
  zoomIn: svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M11 8v6M8 11h6"/>'),
  zoomOut: svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M8 11h6"/>'),
  image: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>'),
  hammer: svg('<path d="M14 6l4 4M3 21l9-9M12 4l6 6-3 3-6-6z"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  shift: svg('<path d="M5 12h14M15 8l4 4-4 4"/>'),
  music: svg('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
  speaker: svg('<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>'),
};

// ------------------------------------------------------------------ modal dialogs
let modalRoot;
function ensureRoot() {
  if (!modalRoot) { modalRoot = h('div', { class: 'modal-root' }); document.body.append(modalRoot); }
  return modalRoot;
}

// generic modal. returns a promise resolved with the value passed to close()
export function modal({ title, body, actions = [], width = 480, onOpen, dismissable = true }) {
  return new Promise((resolve) => {
    const root = ensureRoot();
    const backdrop = h('div', { class: 'modal-backdrop' });
    const close = (v) => { document.removeEventListener('keydown', onKey, true); backdrop.remove(); resolve(v); };
    const footer = h('div', { class: 'modal-footer' },
      actions.map((a) => button(a.label, () => (a.onClick ? a.onClick(close) : close(a.value)), a.cls || '')));
    const dialog = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', style: { width: width + 'px' } },
      h('div', { class: 'modal-header' }, h('h3', {}, title), dismissable ? h('button', { class: 'modal-x', 'aria-label': 'Close', onclick: () => close(undefined) }, '×') : null),
      h('div', { class: 'modal-body' }, body),
      actions.length ? footer : null);
    backdrop.append(dialog);
    if (dismissable) backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) close(undefined); });
    function onKey(e) {
      if (e.key === 'Escape' && dismissable) { e.stopPropagation(); close(undefined); }
      if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
        const primary = actions.find((a) => (a.cls || '').includes('primary'));
        if (primary && !(e.target.tagName === 'SELECT')) { e.preventDefault(); primary.onClick ? primary.onClick(close) : close(primary.value); }
      }
    }
    document.addEventListener('keydown', onKey, true);
    root.append(backdrop);
    requestAnimationFrame(() => { backdrop.classList.add('open'); (dialog.querySelector('input,select,textarea') || dialog.querySelector('.btn.primary'))?.focus(); });
    onOpen?.(dialog, close);
  });
}

export const message = (title, text, kind = 'info') => modal({
  title, body: h('div', { class: 'msg msg-' + kind }, ...(Array.isArray(text) ? text : [text]).map((t) => (t instanceof Node ? t : h('p', {}, t)))),
  actions: [{ label: 'OK', value: true, cls: 'primary' }],
});

export const confirmDialog = (title, text, okLabel = 'OK', danger = false) => modal({
  title, body: h('p', {}, text),
  actions: [{ label: 'Cancel', value: false }, { label: okLabel, value: true, cls: danger ? 'danger' : 'primary' }],
}).then((v) => !!v);

export function promptDialog(title, label, value = '', { placeholder = '' } = {}) {
  const input = h('input', { class: 'input', value, placeholder });
  return modal({
    title, body: field(label, input),
    actions: [{ label: 'Cancel', value: null }, { label: 'OK', cls: 'primary', onClick: (close) => close(input.value.trim()) }],
    onOpen: () => setTimeout(() => input.select(), 30),
  }).then((v) => (v === undefined ? null : v));
}

// ------------------------------------------------------------------ toasts
let toastRoot;
export function toast(text, kind = 'info', ms = 2600) {
  if (!toastRoot) { toastRoot = h('div', { class: 'toast-root', 'aria-live': 'polite' }); document.body.append(toastRoot); }
  const t = h('div', { class: 'toast toast-' + kind }, text);
  toastRoot.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, ms);
}

// ------------------------------------------------------------------ drawing
export const paletteHex = (pal) => pal.map(vceToHex);
export const paletteRgb = (pal) => pal.map(vceToRgb);

// draw an indexed image into a canvas context at (dx,dy) with integer scale.
// colour 0 is transparent unless opaque0 is given.
export function drawIndexed(ctx, pixels, w, h, pal, dx = 0, dy = 0, scale = 1, opaque0 = null) {
  const rgb = paletteRgb(pal);
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const c = pixels[i] & 15;
    if (c === 0 && opaque0 === null) { img.data[i * 4 + 3] = 0; continue; }
    const [r, g, b] = c === 0 ? opaque0 : rgb[c];
    img.data[i * 4] = r; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
  }
  if (scale === 1) { ctx.putImageData(img, dx, dy); return; }
  const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h;
  tmp.getContext('2d').putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tmp, dx, dy, w * scale, h * scale);
}

// a small canvas thumbnail of an indexed image
export function thumb(pixels, w, h, pal, size = 32, bg = null) {
  const c = h_canvas(size, size);
  const ctx = c.getContext('2d');
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, size, size); }
  const scale = Math.max(1, Math.floor(size / Math.max(w, h)));
  drawIndexed(ctx, pixels, w, h, pal, Math.floor((size - w * scale) / 2), Math.floor((size - h * scale) / 2), scale);
  return c;
}
export function h_canvas(w, hgt, cls = '') {
  const c = document.createElement('canvas');
  c.width = w; c.height = hgt; if (cls) c.className = cls;
  return c;
}

export function downloadBlob(data, filename, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = h('a', { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function pickFile(accept) {
  return new Promise((resolve) => {
    const i = h('input', { type: 'file', accept, style: { display: 'none' } });
    i.addEventListener('change', () => { resolve(i.files[0] || null); i.remove(); });
    document.body.append(i); i.click();
  });
}

// list panel with selectable items (used by tiles/sprites/objects/sounds/scenes)
export function listPanel({ title, items, selectedId, render, onSelect, onAdd, onDelete, onDuplicate, onMove, addLabel = 'Add', extra }) {
  const list = h('div', { class: 'list' });
  for (const it of items) {
    const row = h('div', { class: 'list-item' + (it.id === selectedId ? ' selected' : ''), tabindex: 0, onclick: () => onSelect(it), onkeydown: (e) => { if (e.key === 'Enter') onSelect(it); } }, render(it));
    list.append(row);
  }
  if (!items.length) list.append(h('div', { class: 'empty' }, 'Nothing here yet.'));
  const tools = h('div', { class: 'list-tools' },
    onAdd ? iconButton('plus', addLabel, onAdd) : null,
    onDuplicate ? iconButton('copy', 'Duplicate', onDuplicate) : null,
    onMove ? iconButton('up', 'Move up', () => onMove(-1)) : null,
    onMove ? iconButton('down', 'Move down', () => onMove(1)) : null,
    onDelete ? iconButton('trash', 'Delete', onDelete, 'danger-ghost') : null,
    extra || null);
  return h('div', { class: 'panel list-panel' }, h('div', { class: 'panel-head' }, h('h4', {}, title), tools), list);
}
