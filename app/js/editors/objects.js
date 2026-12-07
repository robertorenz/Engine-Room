// Object editor: object types with animation, movement and flags (Fusion "active objects").
import { h, iconButton, field, textInput, numberInput, select, checkbox, thumb, confirmDialog, modal, button, toast, drawIndexed } from '../ui.js';
import { newObject, uid } from '../model.js';
import { LIMITS } from '../rombuilder.js';

export const MOVEMENT_INFO = {
  static: ['Static', 'Does not move by itself (it still animates and can be moved by events).'],
  eight: ['Eight directions (player)', 'Controlled with the D-pad in 8 directions. Good for top-down games and shooters.'],
  platform: ['Platform (player)', 'Left/right on the D-pad, button I jumps (hold for higher jumps). Falls with gravity.'],
  bounce: ['Bouncing ball', 'Moves diagonally and bounces off solid tiles (and the world edges with "Stay inside the world").'],
  patrolH: ['Patrol left/right', 'Walks horizontally and turns around at walls. With gravity it walks on the ground and falls off ledges.'],
  patrolV: ['Patrol up/down', 'Moves vertically and turns around at walls.'],
  chase: ['Chase the player', 'Moves toward the object flagged as "Player". Without gravity it flies straight at the player; with gravity it runs along the ground.'],
  linear: ['Bullet / straight line', 'Moves straight in its direction. Destroyed when it hits a wall or leaves the world.'],
  heli: ['Helicopter (player)', 'Flies with the D-pad in 8 directions and sinks slowly when up/down are released, so it settles on the ground. Always faces left or right, so "same direction" shots go forward.'],
};
const DIRS = [[0, 'Right'], [1, 'Left'], [2, 'Up'], [3, 'Down']];
const FLAG_INFO = [
  ['solid', 'Collides with solid tiles', 'Stops at solid tiles and stands on platforms.'],
  ['stayIn', 'Stay inside the world', 'Cannot leave the scene area; the edges act as walls.'],
  ['killOut', 'Destroy when it leaves the world', 'Removes the object once it is fully outside the scene.'],
  ['player', 'Player', 'The object that "Chase" movements follow.'],
  ['camera', 'Camera follows', 'The screen scrolls to keep this object centred.'],
  ['flip', 'Mirror when facing left', 'Draws the sprite mirrored when it moves left.'],
  ['front', 'In front of the background', 'Uncheck to draw behind background tiles (colour 0 of tiles stays see-through).'],
  ['animAlways', 'Animate when not moving', 'By default the animation only plays while the object moves.'],
];

export function render(main, app) {
  const p = app.project;
  const st = app.sel.objects || (app.sel.objects = { id: p.objects[0]?.id });
  const o = p.objects.find((x) => x.id === st.id) || p.objects[0];
  if (o) st.id = o.id;
  let raf = 0;

  const list = h('div', { class: 'obj-list' });
  for (const it of p.objects) {
    const im = p.images.find((i) => i.id === it.frames[0]);
    list.append(h('button', { type: 'button', class: 'obj-item' + (it.id === st.id ? ' active' : ''), onclick: () => { st.id = it.id; app.render(); } },
      im ? thumb(im.pixels, im.w, im.h, p.palettes.spr[it.palette | 0], 36, '#1b2431') : h('span', { class: 'noimg' }, '?'),
      h('span', { class: 'grow' }, h('strong', {}, it.name), h('small', { class: 'muted block' }, MOVEMENT_INFO[it.movement]?.[0] || it.movement))));
  }
  if (!p.objects.length) list.append(h('div', { class: 'empty' }, 'No objects yet.'));
  const listPanel = h('div', { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h4', {}, `Objects (${p.objects.length}/${LIMITS.types})`),
      h('div', { class: 'list-tools' }, iconButton('plus', 'New object', add), iconButton('copy', 'Duplicate', dup), iconButton('trash', 'Delete', del, 'danger-ghost'))),
    h('div', { class: 'panel-body' }, list));

  if (!o) {
    main.append(h('div', { class: 'page' }, head(), h('div', { class: 'two-col' }, listPanel,
      h('div', { class: 'panel' }, h('div', { class: 'panel-body empty-big' }, h('p', {}, 'Objects are the things in your game: the player, enemies, coins, bullets…'), button('+ New object', add, 'primary'))))));
    return;
  }

  const set = (fn, rerender = false) => { app.checkpoint(); fn(); app.changed(); if (rerender) app.render(); };

  // ---- animation frames
  const frames = h('div', { class: 'frames' });
  o.frames.forEach((id, i) => {
    const im = p.images.find((x) => x.id === id);
    if (!im) return;
    frames.append(h('div', { class: 'frame' },
      thumb(im.pixels, im.w, im.h, p.palettes.spr[o.palette | 0], 48, '#1b2431'),
      h('small', {}, `${i + 1}. ${im.name}`),
      h('div', { class: 'frame-tools' },
        iconButton('up', 'Earlier', () => set(() => { if (i > 0) [o.frames[i - 1], o.frames[i]] = [o.frames[i], o.frames[i - 1]]; }, true)),
        iconButton('trash', 'Remove frame', () => set(() => o.frames.splice(i, 1), true), 'danger-ghost'))));
  });
  frames.append(h('button', { type: 'button', class: 'frame add', onclick: addFrame }, '+ Add frame'));

  // ---- preview with hitbox
  const prev = h('canvas', { class: 'obj-preview', width: 128, height: 128 });
  let tick = 0;
  const loop = () => {
    tick++;
    const ctx = prev.getContext('2d');
    ctx.fillStyle = '#1b2431'; ctx.fillRect(0, 0, 128, 128);
    const n = o.frames.length;
    if (n) {
      const fi = o.animSpeed > 0 ? Math.floor(tick / o.animSpeed) % n : 0;
      const im = p.images.find((x) => x.id === o.frames[fi]);
      if (im) {
        const s = Math.floor(112 / im.w), off = (128 - im.w * s) / 2;
        drawIndexed(ctx, im.pixels, im.w, im.h, p.palettes.spr[o.palette | 0], off, off, s);
        const hb = o.hitbox && o.hitbox.w > 0 ? o.hitbox : { x: 0, y: 0, w: im.w, h: im.h };
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
        ctx.strokeRect(off + hb.x * s, off + hb.y * s, hb.w * s, hb.h * s);
        ctx.setLineDash([]);
      }
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  const mv = o.movement || 'static';
  const showSpeed = mv !== 'static', showGrav = ['platform', 'patrolH', 'chase', 'heli'].includes(mv), showJump = mv === 'platform', showDir = ['bounce', 'patrolH', 'patrolV', 'linear'].includes(mv);
  const size = p.images.find((x) => x.id === o.frames[0])?.w || 16;
  const hb = o.hitbox || null;

  const props = h('div', { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h4', {}, o.name)),
    h('div', { class: 'panel-body' },
      h('div', { class: 'form-grid' },
        field('Name', textInput(o.name, (v) => set(() => { o.name = v || 'Object'; }, true))),
        field('Sprite palette', select(p.palettes.spr.map((_, i) => [i, 'Sprite palette ' + i]), o.palette | 0, (v) => set(() => { o.palette = +v; }, true)))),
      h('h5', {}, 'Animation'),
      frames,
      h('div', { class: 'form-grid' },
        field('Frames per animation step', numberInput(o.animSpeed, (v) => set(() => { o.animSpeed = v; }), { min: 0, max: 255 }), '0 = no animation. 60 steps = 1 second.')),
      h('h5', {}, 'Movement'),
      field('Movement type', select(Object.entries(MOVEMENT_INFO).map(([k, [l]]) => [k, l]), mv, (v) => set(() => { o.movement = v; }, true))),
      h('div', { class: 'msg msg-info small' }, MOVEMENT_INFO[mv]?.[1]),
      h('div', { class: 'form-grid' },
        showSpeed ? field('Speed (pixels per frame)', numberInput(o.speed, (v) => set(() => { o.speed = v; }), { min: 0, max: 16, step: 0.125 })) : null,
        showGrav ? field('Gravity (per frame²)', numberInput(o.gravity, (v) => set(() => { o.gravity = v; }), { min: 0, max: 4, step: 0.0625 }), { patrolH: '0 = flying patrol', chase: '0 = flies; more = runs on the ground', heli: 'Sink speed when up/down are released' }[mv] || null) : null,
        showGrav && mv !== 'heli' ? field('Max fall speed', numberInput(o.maxFall, (v) => set(() => { o.maxFall = v; }), { min: 0, max: 16, step: 0.25 })) : null,
        showJump ? field('Jump strength', numberInput(o.jump, (v) => set(() => { o.jump = v; }), { min: 0, max: 16, step: 0.25 }), 'Start speed upwards when jumping.') : null,
        showDir ? field('Start direction', select(DIRS, o.dir | 0, (v) => set(() => { o.dir = +v; }))) : null),
      h('h5', {}, 'Options'),
      h('div', { class: 'checks' }, FLAG_INFO.map(([k, label, hint]) => checkbox(label, o.flags[k], (on) => set(() => { o.flags[k] = on; }), hint))),
      h('h5', {}, 'Collision box'),
      checkbox('Use the full sprite size', !hb, (on) => set(() => { o.hitbox = on ? null : { x: 0, y: 0, w: size, h: size }; }, true)),
      hb ? h('div', { class: 'form-grid four' },
        field('X', numberInput(hb.x, (v) => set(() => { hb.x = v; }), { min: 0, max: size - 1 })),
        field('Y', numberInput(hb.y, (v) => set(() => { hb.y = v; }), { min: 0, max: size - 1 })),
        field('Width', numberInput(hb.w, (v) => set(() => { hb.w = v; }), { min: 1, max: 64 })),
        field('Height', numberInput(hb.h, (v) => set(() => { hb.h = v; }), { min: 1, max: 64 }))) : null));

  const usedIn = p.scenes.map((s) => [s, s.instances.filter((n) => n.obj === o.id).length]).filter(([, n]) => n);
  const side = h('div', { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h4', {}, 'Preview')),
    h('div', { class: 'panel-body center' }, prev, h('p', { class: 'muted small' }, 'Dashed box = collision box')),
    h('div', { class: 'panel-body' }, h('h5', {}, 'Placed in scenes'),
      usedIn.length ? h('ul', { class: 'plain' }, usedIn.map(([s, n]) => h('li', {}, `${s.name}: ${n}`))) : h('p', { class: 'muted small' }, 'Not placed yet. Use the scene editor to place instances.')));

  main.append(h('div', { class: 'page' }, head(), h('div', { class: 'three-col obj-layout' }, listPanel, props, side)));

  function head() {
    return h('div', { class: 'page-head' }, h('div', {}, h('h2', {}, 'Objects'), h('p', { class: 'muted' }, 'Each object type has an animation, a movement and options. Place instances of it in scenes and give it behaviour in the event editor.')));
  }
  function add() {
    if (p.objects.length >= LIMITS.types) return toast(`At most ${LIMITS.types} object types`, 'warn');
    app.checkpoint(); const n = newObject('Object ' + (p.objects.length + 1));
    if (p.images[0]) n.frames = [p.images[0].id];
    p.objects.push(n); st.id = n.id; app.changed(); app.render();
  }
  function dup() {
    app.checkpoint(); const c = JSON.parse(JSON.stringify(o)); c.id = uid('obj'); c.name += ' copy';
    p.objects.splice(p.objects.indexOf(o) + 1, 0, c); st.id = c.id; app.changed(); app.render();
  }
  async function del() {
    const n = p.scenes.reduce((a, s) => a + s.instances.filter((x) => x.obj === o.id).length, 0);
    if (!(await confirmDialog('Delete object', `Delete "${o.name}"${n ? ` and its ${n} placed instances` : ''}? Events that use it will stop building until you fix them.`, 'Delete', true))) return;
    app.checkpoint();
    for (const s of p.scenes) s.instances = s.instances.filter((x) => x.obj !== o.id);
    p.objects.splice(p.objects.indexOf(o), 1); st.id = p.objects[0]?.id; app.changed(); app.render();
  }
  async function addFrame() {
    if (!p.images.length) { toast('Draw a sprite image first (Sprites page)', 'warn'); return; }
    const grid = h('div', { class: 'pick-grid' });
    let closeFn;
    for (const im of p.images) grid.append(h('button', { type: 'button', class: 'pick-item', onclick: () => closeFn(im.id) },
      thumb(im.pixels, im.w, im.h, p.palettes.spr[o.palette | 0], 48, '#1b2431'), h('small', {}, `${im.name} (${im.w})`)));
    const id = await modal({ title: 'Add animation frame', body: grid, width: 620, onOpen: (_, c) => { closeFn = c; } });
    if (!id) return;
    const im = p.images.find((x) => x.id === id);
    const first = p.images.find((x) => x.id === o.frames[0]);
    if (first && first.w !== im.w) return toast('All frames of an object must have the same size', 'warn');
    set(() => o.frames.push(id), true);
  }
  return () => cancelAnimationFrame(raf);
}
