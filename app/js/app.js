// Engine Room - application shell: state, navigation, persistence, undo, build & run.
import { h, clear, button, iconButton, modal, message, confirmDialog, promptDialog, toast, downloadBlob, pickFile, field, ICONS } from './ui.js';
import { buildRom } from './rombuilder.js';
import { newProject, normalizeProject } from './model.js';
import { sampleProject } from './sample.js';
import { SAMPLES, sampleById } from './samples.js';
import * as storyboard from './editors/storyboard.js';
import * as palettes from './editors/palettes.js';
import * as tiles from './editors/tiles.js';
import * as sprites from './editors/sprites.js';
import * as objects from './editors/objects.js';
import * as scene from './editors/scene.js';
import * as events from './editors/events.js';
import * as sounds from './editors/sounds.js';
import * as music from './editors/music.js';
import * as settings from './editors/settings.js';

const VIEWS = [
  { id: 'storyboard', label: 'Storyboard', icon: 'folder', mod: storyboard, hint: 'Scenes and project overview' },
  { id: 'scene', label: 'Scene Editor', icon: 'grid', mod: scene, hint: 'Paint backgrounds and place objects' },
  { id: 'events', label: 'Event Editor', icon: 'edit', mod: events, hint: 'Game logic: conditions and actions' },
  { id: 'objects', label: 'Objects', icon: 'move', mod: objects, hint: 'Object types and movement' },
  { id: 'sprites', label: 'Sprites', icon: 'image', mod: sprites, hint: 'Sprite images (16x16 / 32x32)' },
  { id: 'tiles', label: 'Tiles', icon: 'rect', mod: tiles, hint: 'Background tiles (8x8)' },
  { id: 'palettes', label: 'Palettes', icon: 'fill', mod: palettes, hint: '32 palettes of 16 colours' },
  { id: 'music', label: 'Music', icon: 'music', mod: music, hint: 'Songs and instruments (tracker)' },
  { id: 'sounds', label: 'Sounds', icon: 'speaker', mod: sounds, hint: 'PSG sound effects' },
  { id: 'settings', label: 'Settings', icon: 'gear', mod: settings, hint: 'Counters, HUD, emulator' },
];

const AUTOSAVE_KEY = 'pcem.autosave';
const LAST_KEY = 'pcem.lastProject';

export const app = {
  project: null,
  fileName: null,          // name of the project file on the server
  view: 'storyboard',
  sel: {},                 // per-editor selection state
  dirty: false,
  serverOnline: false,
  engine: null,
  undoStack: [],
  redoStack: [],
  cleanup: null,

  // call BEFORE mutating the project
  checkpoint() {
    this.undoStack.push(JSON.stringify(this.project));
    if (this.undoStack.length > 80) this.undoStack.shift();
    this.redoStack.length = 0;
  },
  // call AFTER mutating the project
  changed() {
    this.dirty = true;
    updateTitle();
    clearTimeout(this._autosave);
    this._autosave = setTimeout(() => this.autosave(), 800);
  },
  undo() {
    if (!this.undoStack.length) { toast('Nothing to undo'); return; }
    this.redoStack.push(JSON.stringify(this.project));
    this.project = JSON.parse(this.undoStack.pop());
    this.changed(); this.render();
  },
  redo() {
    if (!this.redoStack.length) { toast('Nothing to redo'); return; }
    this.undoStack.push(JSON.stringify(this.project));
    this.project = JSON.parse(this.redoStack.pop());
    this.changed(); this.render();
  },
  autosave() {
    try { localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ fileName: this.fileName, project: this.project })); } catch { /* quota */ }
    if (this.fileName && this.serverOnline) this.saveToServer(true);
  },
  async saveToServer(quiet = false) {
    if (!this.serverOnline) { if (!quiet) message('Server not running', 'Start the editor with "npm start" to save projects to disk. You can still export the project as a file.', 'warn'); return false; }
    if (!this.fileName) {
      const n = await promptDialog('Save project', 'Project file name', this.project.name || 'My Game');
      if (!n) return false;
      this.fileName = n;
      localStorage.setItem(LAST_KEY, n);
    }
    const r = await fetch('/api/projects/' + encodeURIComponent(this.fileName), { method: 'PUT', body: JSON.stringify(this.project) });
    if (!r.ok) { if (!quiet) message('Save failed', (await r.json()).error || r.statusText, 'error'); return false; }
    this.dirty = false; updateTitle();
    if (!quiet) toast('Saved "' + this.fileName + '"', 'ok');
    return true;
  },
  setProject(p, fileName = null) {
    this.project = normalizeProject(p);
    this.fileName = fileName;
    if (fileName) localStorage.setItem(LAST_KEY, fileName);
    this.undoStack = []; this.redoStack = []; this.sel = {};
    this.dirty = false;
    this.autosave();
    updateTitle();
    this.render();
  },
  show(view) { this.view = view; location.hash = view; this.render(); },
  render() { renderShell(); },
  pal(kind, i) { return this.project.palettes[kind][i & 15]; },
  async getEngine() {
    if (this.engine) return this.engine;
    const r = await fetch('engine.bin', { cache: 'no-store' }).catch(() => null);
    if (!r || !r.ok) throw new Error('Could not load engine.bin. Start the editor with "npm start".');
    this.engine = new Uint8Array(await r.arrayBuffer());
    return this.engine;
  },
};
window.pcem = app; // handy for debugging in the console

// ------------------------------------------------------------------ build / run
export async function build() {
  let engine;
  try { engine = await app.getEngine(); } catch (e) { message('Engine missing', e.message, 'error'); return null; }
  const res = buildRom(app.project, engine);
  if (!res.ok) { message('Build failed', res.error, 'error'); return null; }
  if (res.warnings.length) toast(res.warnings[0], 'warn', 4000);
  return res;
}
const romName = () => (app.project.name || 'game').replace(/[^a-zA-Z0-9_-]+/g, '_');

async function buildAndRun() {
  const res = await build();
  if (!res) return;
  if (!app.serverOnline) {
    downloadBlob(res.rom, romName() + '.pce');
    message('ROM downloaded', 'This editor is running in the browser without its local server, so it cannot start an emulator. The ROM was downloaded instead: open it in any PC Engine emulator.', 'warn');
    return;
  }
  const r = await fetch('/api/run?name=' + encodeURIComponent(romName()), { method: 'POST', body: res.rom });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    message('Could not start the emulator', [j.error || r.statusText, j.romPath ? 'The ROM was written to ' + j.romPath : ''].filter(Boolean), 'warn');
    return;
  }
  toast(`Running in ${j.emulator} (${res.report.romKB} KB ROM)`, 'ok');
}

async function buildAndDownload() {
  const res = await build();
  if (!res) return;
  downloadBlob(res.rom, romName() + '.pce');
  toast(`${romName()}.pce downloaded (${res.report.romKB} KB)`, 'ok');
}

// ------------------------------------------------------------------ project menu
async function openProjectDialog() {
  let list = [];
  if (app.serverOnline) list = await (await fetch('/api/projects')).json();
  const body = h('div', { class: 'open-list' });
  const choose = (close, v) => close(v);
  let closeFn;
  const rows = list.map((p) => h('div', { class: 'open-row', onclick: () => closeFn({ kind: 'server', name: p.name }) },
    h('span', { html: ICONS.file }), h('span', { class: 'grow' }, p.name), h('small', {}, new Date(p.modified).toLocaleString())));
  body.append(
    h('div', { class: 'open-actions' },
      button('New empty project', () => closeFn({ kind: 'new' }), 'primary'),
      button('Import .json file…', () => closeFn({ kind: 'import' }))),
    h('h4', { class: 'sub' }, 'Sample games'),
    h('div', {}, SAMPLES.map((s) => h('div', { class: 'open-row', onclick: () => closeFn({ kind: 'sample', id: s.id }) },
      h('span', { html: ICONS.play }), h('span', { class: 'grow' }, h('strong', {}, s.name), h('br'), h('small', { class: 'muted' }, s.desc))))),
    h('h4', { class: 'sub' }, app.serverOnline ? 'Saved projects' : 'Saved projects (start the server with "npm start" to use)'),
    rows.length ? h('div', {}, rows) : h('p', { class: 'muted' }, 'No saved projects yet.'));
  const choice = await modal({ title: 'Open project', body, width: 560, onOpen: (_, close) => { closeFn = close; } });
  if (!choice) return;
  if (app.dirty && !(await confirmDialog('Discard changes?', 'The current project has unsaved changes. Continue?', 'Continue', true))) return;
  if (choice.kind === 'new') {
    const name = await promptDialog('New project', 'Game name', 'My Game');
    if (!name) return;
    app.setProject(newProject(name)); app.fileName = null; app.show('storyboard');
  } else if (choice.kind === 'sample') {
    const smp = sampleById(choice.id);
    app.setProject(smp.make()); app.fileName = null; app.show('scene');
    toast(`Sample "${smp.name}" loaded. Press "Build & Run" to play it.`, 'ok', 4000);
  } else if (choice.kind === 'import') {
    const f = await pickFile('.json,application/json');
    if (!f) return;
    try { app.setProject(JSON.parse(await f.text())); toast('Project imported', 'ok'); } catch (e) { message('Import failed', 'That file is not a Engine Room project: ' + e.message, 'error'); }
  } else if (choice.kind === 'server') {
    const r = await fetch('/api/projects/' + encodeURIComponent(choice.name));
    if (!r.ok) { message('Open failed', 'Could not read the project.', 'error'); return; }
    app.setProject(await r.json(), choice.name);
    toast('Opened "' + choice.name + '"', 'ok');
  }
}

function exportProject() {
  downloadBlob(JSON.stringify(app.project, null, 1), romName() + '.pcem.json', 'application/json');
}

// ------------------------------------------------------------------ shell
const root = document.getElementById('app');
let titleEl;

function updateTitle() {
  if (!app.project) return;
  const t = `${app.project.name}${app.dirty ? ' •' : ''}`;
  document.title = t + ' — Engine Room';
  if (titleEl) titleEl.textContent = t;
}

function renderShell() {
  if (app.cleanup) { try { app.cleanup(); } catch { /* ignore */ } app.cleanup = null; }
  clear(root);
  titleEl = h('span', { class: 'proj-name', title: 'Project name (edit in Storyboard)' });
  const top = h('header', { class: 'topbar' },
    h('div', { class: 'brand' }, h('span', { class: 'logo' }, 'ER'), h('span', {}, 'Engine Room')),
    titleEl,
    h('div', { class: 'top-actions' },
      iconButton('folder', 'Open / new project', openProjectDialog),
      iconButton('save', 'Save (Ctrl+S)', () => app.saveToServer()),
      iconButton('download', 'Export project file (.json)', exportProject),
      h('span', { class: 'sep' }),
      iconButton('undo', 'Undo (Ctrl+Z)', () => app.undo()),
      iconButton('redo', 'Redo (Ctrl+Y)', () => app.redo()),
      h('span', { class: 'sep' }),
      button(h('span', { class: 'btn-inner' }, h('span', { html: ICONS.download }), 'Download .pce'), buildAndDownload, 'ghost'),
      button(h('span', { class: 'btn-inner' }, h('span', { html: ICONS.play }), 'Build & Run'), buildAndRun, 'primary')));
  const nav = h('nav', { class: 'sidenav' },
    VIEWS.map((v) => h('button', { class: 'nav-item' + (v.id === app.view ? ' active' : ''), title: v.hint, onclick: () => app.show(v.id), type: 'button' },
      h('span', { class: 'nav-icon', html: ICONS[v.icon] }), h('span', {}, v.label))),
    h('div', { class: 'nav-foot' }, h('span', { class: 'dot ' + (app.serverOnline ? 'on' : 'off') }), app.serverOnline ? 'Server connected' : 'Offline mode'));
  const main = h('main', { class: 'main' });
  root.append(top, h('div', { class: 'body' }, nav, main));
  updateTitle();
  const view = VIEWS.find((v) => v.id === app.view) || VIEWS[0];
  const cleanup = view.mod.render(main, app);
  if (typeof cleanup === 'function') app.cleanup = cleanup;
}

document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey)) return;
  if (e.target.closest?.('input,textarea')) return;
  const k = e.key.toLowerCase();
  if (k === 's') { e.preventDefault(); app.saveToServer(); }
  else if (k === 'z' && !e.shiftKey) { e.preventDefault(); app.undo(); }
  else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); app.redo(); }
  else if (k === 'b') { e.preventDefault(); buildAndRun(); }
});
window.addEventListener('beforeunload', (e) => { if (app.dirty && app.fileName) { e.preventDefault(); } });
window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (v && v !== app.view && VIEWS.some((x) => x.id === v)) { app.view = v; app.render(); } });

// ------------------------------------------------------------------ boot
(async function boot() {
  try { const r = await fetch('/api/config', { cache: 'no-store' }); app.serverOnline = r.ok; } catch { app.serverOnline = false; }
  const hv = location.hash.slice(1);
  if (VIEWS.some((v) => v.id === hv)) app.view = hv;
  let loaded = false;
  const askSample = new URLSearchParams(location.search).get('sample');   // e.g. ?sample=rotor
  if (askSample && SAMPLES.some((x) => x.id === askSample)) {
    app.setProject(sampleById(askSample).make()); loaded = true;
    if (!VIEWS.some((v) => v.id === hv)) app.view = 'scene';
    app.render();
  }
  if (!loaded) try {
    const saved = JSON.parse(localStorage.getItem(AUTOSAVE_KEY) || 'null');
    if (saved?.project) { app.setProject(saved.project, saved.fileName || null); loaded = true; }
  } catch { /* ignore */ }
  if (!loaded) {
    app.setProject(sampleProject());
    if (!VIEWS.some((v) => v.id === hv)) app.view = 'scene';
    app.render();
    toast('Welcome! The sample game "Coin Quest" is loaded. Press Build & Run to play it.', 'ok', 5000);
  }
})();
