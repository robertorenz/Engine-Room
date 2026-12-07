// Storyboard: project overview and the list of scenes (like Fusion's storyboard editor).
import { h, button, iconButton, field, textInput, confirmDialog, promptDialog, toast } from '../ui.js';
import { sceneThumb } from '../render.js';
import { newScene, uid } from '../model.js';
import { buildRom, LIMITS } from '../rombuilder.js';

export function render(main, app) {
  const p = app.project;
  const header = h('div', { class: 'page-head' },
    h('div', {}, h('h2', {}, 'Storyboard'), h('p', { class: 'muted' }, 'Your game is a sequence of scenes. Each scene has its own background map, object instances and events.')),
    button(h('span', {}, '+ New scene'), addScene, 'primary'));

  const info = h('div', { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h4', {}, 'Project')),
    h('div', { class: 'panel-body form-grid' },
      field('Game name', textInput(p.name, (v) => { app.checkpoint(); p.name = v || 'Game'; app.changed(); app.render(); })),
      field('Start scene', (() => {
        const s = h('select', { class: 'input' }, p.scenes.map((sc) => h('option', { value: sc.id, selected: sc.id === p.startScene }, sc.name)));
        s.onchange = () => { app.checkpoint(); p.startScene = s.value; app.changed(); };
        return s;
      })())),
    usage(app));

  const grid = h('div', { class: 'scene-grid' });
  p.scenes.forEach((s, i) => {
    const thumb = sceneThumb(p, s, 300);
    thumb.className = 'scene-thumb';
    const isStart = s.id === p.startScene;
    grid.append(h('div', { class: 'scene-card' },
      h('div', { class: 'scene-thumb-wrap', onclick: () => { app.sel.scene = s.id; app.show('scene'); }, title: 'Open in the scene editor' }, thumb),
      h('div', { class: 'scene-card-body' },
        h('div', { class: 'scene-title' }, h('span', { class: 'badge' }, String(i + 1)), h('strong', {}, s.name), isStart ? h('span', { class: 'tag ok' }, 'start') : null),
        h('div', { class: 'muted small' }, `${s.width}×${s.height} tiles · ${s.instances.length} instances · ${s.events.length} events`),
        h('div', { class: 'card-actions' },
          button('Edit', () => { app.sel.scene = s.id; app.show('scene'); }, 'small primary'),
          button('Events', () => { app.sel.eventScope = s.id; app.show('events'); }, 'small'),
          iconButton('edit', 'Rename', async () => { const n = await promptDialog('Rename scene', 'Name', s.name); if (n) { app.checkpoint(); s.name = n; app.changed(); app.render(); } }),
          iconButton('copy', 'Duplicate', () => duplicate(s, i)),
          iconButton('up', 'Move earlier', () => move(i, -1)),
          iconButton('down', 'Move later', () => move(i, 1)),
          iconButton('trash', 'Delete', () => remove(s, i), 'danger-ghost')))));
  });

  main.append(h('div', { class: 'page' }, header, h('div', { class: 'two-col wide-right' }, info, h('div', {}, grid))));

  function addScene() {
    if (p.scenes.length >= LIMITS.scenes) { toast(`A game can have at most ${LIMITS.scenes} scenes`, 'warn'); return; }
    app.checkpoint();
    const s = newScene('Scene ' + (p.scenes.length + 1));
    p.scenes.push(s); app.sel.scene = s.id; app.changed(); app.show('scene');
  }
  function duplicate(s, i) {
    app.checkpoint();
    const c = JSON.parse(JSON.stringify(s)); c.id = uid('scn'); c.name = s.name + ' copy';
    p.scenes.splice(i + 1, 0, c); app.changed(); app.render();
  }
  function move(i, d) {
    const j = i + d; if (j < 0 || j >= p.scenes.length) return;
    app.checkpoint(); [p.scenes[i], p.scenes[j]] = [p.scenes[j], p.scenes[i]]; app.changed(); app.render();
  }
  async function remove(s, i) {
    if (p.scenes.length <= 1) { toast('A game needs at least one scene', 'warn'); return; }
    if (!(await confirmDialog('Delete scene', `Delete "${s.name}" with its map, instances and events?`, 'Delete', true))) return;
    app.checkpoint(); p.scenes.splice(i, 1);
    if (p.startScene === s.id) p.startScene = p.scenes[0].id;
    app.changed(); app.render();
  }
}

function usage(app) {
  const box = h('div', { class: 'panel-body usage' }, h('p', { class: 'muted small' }, 'Checking ROM usage…'));
  app.getEngine().then((engine) => {
    const r = buildRom(app.project, engine);
    box.innerHTML = '';
    if (!r.ok) { box.append(h('div', { class: 'msg msg-error' }, r.error)); return; }
    const rep = r.report;
    const bar = (label, used, max, unit = '') => h('div', { class: 'meter' },
      h('div', { class: 'meter-label' }, h('span', {}, label), h('span', {}, `${used}${unit} / ${max}${unit}`)),
      h('div', { class: 'meter-track' }, h('div', { class: 'meter-fill' + (used / max > 0.85 ? ' hot' : ''), style: { width: Math.min(100, (used / max) * 100) + '%' } })));
    box.append(
      h('h5', {}, 'ROM usage'),
      bar('Game data', Math.round(rep.dataBytes / 102.4) / 10, 24, ' KB'),
      bar('Background tiles', rep.tiles, 256),
      bar('Sprite cells (16×16)', rep.spriteCells, 242),
      bar('Object types', rep.types, 64),
      bar('Scenes', rep.scenes, 32),
      h('p', { class: 'muted small' }, `ROM size: ${rep.romKB} KB HuCard image (${rep.banks} banks used).`),
      ...r.warnings.map((w) => h('div', { class: 'msg msg-warn small' }, w)));
  }).catch((e) => { box.innerHTML = ''; box.append(h('div', { class: 'msg msg-warn' }, e.message)); });
  return box;
}
