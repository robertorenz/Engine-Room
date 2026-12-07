// Sprite editor: 16x16 and 32x32 images used as object animation frames.
import { h, iconButton, field, textInput, select, thumb, confirmDialog, modal, button, toast } from '../ui.js';
import { pixelEditor } from '../pixeleditor.js';
import { newImage, uid } from '../model.js';

export function render(main, app) {
  const p = app.project;
  const st = app.sel.sprites || (app.sel.sprites = { id: p.images[0]?.id });
  let im = p.images.find((i) => i.id === st.id) || p.images[0];
  if (im) st.id = im.id;

  const list = h('div', { class: 'sprite-list' });
  for (const it of p.images) {
    const users = p.objects.filter((o) => o.frames.includes(it.id)).map((o) => o.name);
    list.append(h('button', { type: 'button', class: 'sprite-item' + (it.id === st.id ? ' active' : ''), onclick: () => { st.id = it.id; app.render(); }, title: users.length ? 'Used by: ' + users.join(', ') : 'Not used by any object' },
      thumb(it.pixels, it.w, it.h, p.palettes.spr[it.palette | 0], 40, '#1b2431'),
      h('span', { class: 'sprite-name' }, it.name), h('small', {}, `${it.w}×${it.h}`)));
  }
  if (!p.images.length) list.append(h('div', { class: 'empty' }, 'No sprite images yet. Add one with +.'));

  const listPanel = h('div', { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h4', {}, `Images (${p.images.length})`),
      h('div', { class: 'list-tools' }, iconButton('plus', 'New image', add), iconButton('copy', 'Duplicate', dup), iconButton('trash', 'Delete', del, 'danger-ghost'))),
    h('div', { class: 'panel-body' }, list));

  let center, side, ed;
  if (im) {
    const pal = p.palettes.spr[im.palette | 0];
    ed = pixelEditor({
      pixels: im.pixels, w: im.w, h: im.h, palette: pal, zoom: im.w === 32 ? 14 : 24, gridEvery: 8, color: st.color ?? 1,
      onColor: (c) => { st.color = c; }, onBefore: () => app.checkpoint(), onChange: () => app.changed(),
    });
    center = h('div', { class: 'panel' }, h('div', { class: 'panel-body' }, ed));
    const users = p.objects.filter((o) => o.frames.includes(im.id));
    side = h('div', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('h4', {}, 'Image')),
      h('div', { class: 'panel-body' },
        field('Name', textInput(im.name, (v) => { app.checkpoint(); im.name = v; app.changed(); app.render(); })),
        field('Edit with sprite palette', select(p.palettes.spr.map((_, i) => [i, 'Sprite palette ' + i]), im.palette | 0, (v) => { app.checkpoint(); im.palette = +v; app.changed(); app.render(); }),
          'Only for editing; the object decides the palette used in the game.'),
        h('div', { class: 'muted small' }, `Size ${im.w}×${im.h} · ${im.w === 32 ? 4 : 1} sprite cell${im.w === 32 ? 's' : ''}`),
        h('h5', {}, 'Used by'),
        users.length ? h('ul', { class: 'plain' }, users.map((o) => h('li', {}, h('a', { href: '#objects', onclick: (e) => { e.preventDefault(); app.sel.objects = { id: o.id }; app.show('objects'); } }, o.name))))
          : h('p', { class: 'muted small' }, 'No object uses this image yet. Add it as a frame in the Objects page.'),
        h('div', { class: 'msg msg-info small' }, 'Colour 0 is transparent. Right-click paints colour 0. Number keys 0–9 pick colours.')));
  } else {
    center = h('div', { class: 'panel' }, h('div', { class: 'panel-body empty-big' }, h('p', {}, 'Create your first sprite image.'), button('+ New image', add, 'primary')));
    side = h('div');
  }

  main.append(h('div', { class: 'page' },
    h('div', { class: 'page-head' }, h('div', {}, h('h2', {}, 'Sprites'), h('p', { class: 'muted' }, 'Draw the images used as object frames. 16×16 and 32×32 sizes are supported (up to 64 sprites on screen, 16 per line).'))),
    h('div', { class: 'three-col' }, listPanel, center, side)));

  async function add() {
    const size = await modal({
      title: 'New sprite image', body: h('p', {}, 'Choose the image size.'),
      actions: [{ label: 'Cancel' }, { label: '32 × 32', value: 32 }, { label: '16 × 16', value: 16, cls: 'primary' }],
    });
    if (!size) return;
    app.checkpoint();
    const n = newImage('Image ' + (p.images.length + 1), size);
    if (im) n.palette = im.palette;
    p.images.push(n); st.id = n.id; app.changed(); app.render();
  }
  function dup() {
    if (!im) return;
    app.checkpoint(); const c = JSON.parse(JSON.stringify(im)); c.id = uid('img'); c.name += ' copy';
    p.images.splice(p.images.indexOf(im) + 1, 0, c); st.id = c.id; app.changed(); app.render();
  }
  async function del() {
    if (!im) return;
    const users = p.objects.filter((o) => o.frames.includes(im.id));
    if (!(await confirmDialog('Delete image', users.length ? `"${im.name}" is a frame of ${users.map((o) => o.name).join(', ')}. It will be removed from those objects. Delete it?` : `Delete "${im.name}"?`, 'Delete', true))) return;
    app.checkpoint();
    for (const o of users) o.frames = o.frames.filter((f) => f !== im.id);
    p.images.splice(p.images.indexOf(im), 1); st.id = p.images[0]?.id; app.changed(); app.render();
    toast('Image deleted');
  }
  return () => ed?.destroy();
}
