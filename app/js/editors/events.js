// Event editor: "IF conditions THEN actions" lists, global and per scene (Fusion event editor).
import { h, button, iconButton, field, select, numberInput, textInput, checkbox, modal, confirmDialog, toast, thumb } from '../ui.js';
import { encodeEvent, COND } from '../rombuilder.js';
import { objectCanvas } from '../render.js';

const BUTTON_OPTS = [['I', 'Button I'], ['II', 'Button II'], ['RUN', 'Run'], ['SELECT', 'Select'], ['UP', 'Up'], ['DOWN', 'Down'], ['LEFT', 'Left'], ['RIGHT', 'Right']];
const OP_OPTS = [['==', '= equal to'], ['!=', '≠ not equal to'], ['<', '< less than'], ['>=', '≥ at least'], ['>', '> more than'], ['<=', '≤ at most']];
const FLAG_OPTS = [['solid', 'Solid'], ['platform', 'Platform'], ['hazard', 'Hazard'], ['goal', 'Goal'], ['user1', 'User 1'], ['user2', 'User 2'], ['user3', 'User 3'], ['user4', 'User 4']];
const DIR_OPTS = [[0, 'Right'], [1, 'Left'], [2, 'Up'], [3, 'Down']];

// param: [key, type, label, extra]
export const COND_DEFS = {
  collide: { group: 'Objects', label: 'Collision between two objects', params: [['a', 'obj', 'Object'], ['b', 'obj', 'collides with']], iter: true },
  each: { group: 'Objects', label: 'For each instance of an object', params: [['obj', 'obj', 'Object']], iter: true },
  outside: { group: 'Objects', label: 'Object leaves the world', params: [['obj', 'obj', 'Object']], iter: true },
  touchTile: { group: 'Objects', label: 'Object touches a tile with a flag', params: [['obj', 'obj', 'Object'], ['flag', 'flag', 'Tile flag']], iter: true },
  onGround: { group: 'Objects', label: 'Object is on the ground', params: [['obj', 'obj', 'Object']] },
  hitWall: { group: 'Objects', label: 'Object bumped into a wall', params: [['obj', 'obj', 'Object']] },
  value: { group: 'Objects', label: "Compare an object's value", params: [['obj', 'obj', 'Object'], ['op', 'op', 'is'], ['value', 'num', 'Value', { min: 0, max: 255 }]] },
  count: { group: 'Objects', label: 'Number of objects of a type', params: [['obj', 'obj', 'Object'], ['op', 'op', 'is'], ['value', 'num', 'Count', { min: 0, max: 32 }]] },
  pressed: { group: 'Joypad', label: 'Button pressed', params: [['button', 'button', 'Button']] },
  held: { group: 'Joypad', label: 'Button held down', params: [['button', 'button', 'Button']] },
  notHeld: { group: 'Joypad', label: 'Button not held', params: [['button', 'button', 'Button']] },
  start: { group: 'Scene & time', label: 'Start of the scene', params: [] },
  every: { group: 'Scene & time', label: 'Every N frames (timer)', params: [['frames', 'num', 'Frames (60 = 1 second)', { min: 1, max: 255 }]] },
  random: { group: 'Scene & time', label: 'Random chance', params: [['percent', 'num', 'Chance in % (per frame)', { min: 1, max: 100 }]] },
  counter: { group: 'Counters', label: 'Compare a counter', params: [['counter', 'counter', 'Counter'], ['op', 'op', 'is'], ['value', 'num', 'Value', { min: 0, max: 65535 }]] },
};

export const ACT_DEFS = {
  destroy: { group: 'Objects', label: 'Destroy object', params: [['obj', 'obj', 'Object']] },
  create: { group: 'Objects', label: 'Create object', params: [['obj', 'obj', 'New object'], ['at', 'objOrNone', 'Position relative to'], ['dx', 'num', 'X offset', { min: -512, max: 512 }], ['dy', 'num', 'Y offset', { min: -512, max: 512 }], ['dir', 'dirmode', 'Direction']] },
  setVX: { group: 'Movement', label: 'Set horizontal speed', params: [['obj', 'obj', 'Object'], ['value', 'num', 'Speed (pixels/frame, negative = left)', { min: -16, max: 16, step: 0.125 }]] },
  setVY: { group: 'Movement', label: 'Set vertical speed', params: [['obj', 'obj', 'Object'], ['value', 'num', 'Speed (pixels/frame, negative = up)', { min: -16, max: 16, step: 0.125 }]] },
  reverseX: { group: 'Movement', label: 'Reverse horizontal direction', params: [['obj', 'obj', 'Object']] },
  reverseY: { group: 'Movement', label: 'Reverse vertical direction', params: [['obj', 'obj', 'Object']] },
  stop: { group: 'Movement', label: 'Stop moving', params: [['obj', 'obj', 'Object']] },
  jump: { group: 'Movement', label: 'Jump', params: [['obj', 'obj', 'Object']] },
  setDir: { group: 'Movement', label: 'Set direction (restarts its movement)', params: [['obj', 'obj', 'Object'], ['dir', 'dir', 'Direction']] },
  setPos: { group: 'Position', label: 'Set position', params: [['obj', 'obj', 'Object'], ['x', 'num', 'X', { min: -512, max: 1024 }], ['y', 'num', 'Y', { min: -512, max: 1024 }]] },
  moveBy: { group: 'Position', label: 'Move by', params: [['obj', 'obj', 'Object'], ['x', 'num', 'X offset', { min: -512, max: 512 }], ['y', 'num', 'Y offset', { min: -512, max: 512 }]] },
  setValue: { group: 'Object values', label: "Set an object's value", params: [['obj', 'obj', 'Object'], ['value', 'num', 'Value', { min: 0, max: 255 }]] },
  addValue: { group: 'Object values', label: "Add to an object's value", params: [['obj', 'obj', 'Object'], ['value', 'num', 'Add (negative subtracts)', { min: -128, max: 127 }]] },
  addCounter: { group: 'Counters', label: 'Add to a counter', params: [['counter', 'counter', 'Counter'], ['value', 'num', 'Amount', { min: 0, max: 65535 }]] },
  subCounter: { group: 'Counters', label: 'Subtract from a counter', params: [['counter', 'counter', 'Counter'], ['value', 'num', 'Amount', { min: 0, max: 65535 }]] },
  setCounter: { group: 'Counters', label: 'Set a counter', params: [['counter', 'counter', 'Counter'], ['value', 'num', 'Value', { min: 0, max: 65535 }]] },
  playSound: { group: 'Sound', label: 'Play a sound', params: [['sound', 'sound', 'Sound']] },
  playMusic: { group: 'Sound', label: 'Play music', params: [['song', 'song', 'Song']] },
  stopMusic: { group: 'Sound', label: 'Stop the music', params: [] },
  breakTiles: { group: 'Background', label: 'Break tiles under an object', params: [['obj', 'obj', 'Object'], ['flag', 'flag', 'Only tiles with flag']] },
  snapGrid: { group: 'Objects', label: 'Align object to a grid', params: [['obj', 'obj', 'Object'], ['size', 'grid', 'Grid size']] },
  nextScene: { group: 'Scenes', label: 'Go to the next scene', params: [] },
  restartScene: { group: 'Scenes', label: 'Restart this scene', params: [] },
  gotoScene: { group: 'Scenes', label: 'Go to a scene', params: [['scene', 'scene', 'Scene']] },
};

export function render(main, app) {
  const p = app.project;
  if (app.sel.eventScope !== 'global' && !p.scenes.find((s) => s.id === app.sel.eventScope)) app.sel.eventScope = app.sel.scene && p.scenes.find((s) => s.id === app.sel.scene) ? app.sel.scene : 'global';
  const scope = app.sel.eventScope;
  const list = scope === 'global' ? p.globalEvents : p.scenes.find((s) => s.id === scope).events;

  const names = {
    obj: (id) => p.objects.find((o) => o.id === id)?.name || '⚠ missing object',
    scene: (id) => p.scenes.find((s) => s.id === id)?.name || '⚠ missing scene',
    sound: (id) => p.sounds.find((s) => s.id === id)?.name || '⚠ missing sound',
    song: (id) => (p.songs || []).find((s) => s.id === id)?.name || '⚠ missing song',
    counter: (i) => p.counters[i]?.name || 'Counter ' + i,
  };
  const ctx = { p, names };

  const scopeSel = select([['global', 'Global events (every scene)'], ...p.scenes.map((s) => [s.id, 'Scene: ' + s.name])], scope, (v) => { app.sel.eventScope = v; app.render(); });
  const listEl = h('div', { class: 'events' });

  const edit = (fn) => { app.checkpoint(); fn(); app.changed(); app.render(); };

  list.forEach((ev, idx) => {
    let problem = null;
    try { encodeEvent(ev, buildCtx(p), 'This event'); } catch (e) { problem = e.message; }
    const condRows = (ev.conditions || []).map((c, ci) => h('div', { class: 'ev-line cond' },
      h('span', { class: 'ev-dot' }), objIcon(p, c.a || c.obj),
      h('span', { class: 'ev-text', onclick: () => editCond(ev, ci) }, describeCond(c, ctx)),
      iconButton('edit', 'Edit condition', () => editCond(ev, ci)),
      iconButton('trash', 'Remove condition', () => edit(() => ev.conditions.splice(ci, 1)), 'danger-ghost')));
    const actRows = (ev.actions || []).map((a, ai) => h('div', { class: 'ev-line act' },
      h('span', { class: 'ev-dot' }), objIcon(p, a.obj),
      h('span', { class: 'ev-text', onclick: () => editAct(ev, ai) }, describeAct(a, ctx, ev)),
      iconButton('up', 'Move up', () => edit(() => { if (ai > 0) [ev.actions[ai - 1], ev.actions[ai]] = [ev.actions[ai], ev.actions[ai - 1]]; })),
      iconButton('edit', 'Edit action', () => editAct(ev, ai)),
      iconButton('trash', 'Remove action', () => edit(() => ev.actions.splice(ai, 1)), 'danger-ghost')));
    listEl.append(h('div', { class: 'event' + (ev.disabled ? ' disabled' : '') + (problem ? ' bad' : '') },
      h('div', { class: 'ev-head' },
        h('span', { class: 'ev-num' }, String(idx + 1)),
        h('input', { class: 'ev-comment', value: ev.comment || '', placeholder: 'Comment (what does this event do?)', onchange: (e) => edit(() => { ev.comment = e.target.value; }) }),
        checkbox('On', !ev.disabled, (on) => edit(() => { ev.disabled = !on; })),
        iconButton('up', 'Move event up', () => edit(() => { if (idx > 0) [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]]; })),
        iconButton('down', 'Move event down', () => edit(() => { if (idx < list.length - 1) [list[idx + 1], list[idx]] = [list[idx], list[idx + 1]]; })),
        iconButton('copy', 'Duplicate event', () => edit(() => list.splice(idx + 1, 0, JSON.parse(JSON.stringify(ev))))),
        iconButton('trash', 'Delete event', async () => { if (await confirmDialog('Delete event', 'Delete this event?', 'Delete', true)) edit(() => list.splice(idx, 1)); }, 'danger-ghost')),
      h('div', { class: 'ev-body' },
        h('div', { class: 'ev-col' }, h('div', { class: 'ev-label if' }, 'IF'), condRows.length ? condRows : h('div', { class: 'ev-line muted' }, 'Always (every frame)'),
          button('+ Condition', () => editCond(ev, -1), 'small ghost')),
        h('div', { class: 'ev-col' }, h('div', { class: 'ev-label then' }, 'THEN'), actRows.length ? actRows : h('div', { class: 'ev-line muted' }, 'No actions yet — the event does nothing.'),
          button('+ Action', () => editAct(ev, -1), 'small ghost'))),
      problem ? h('div', { class: 'msg msg-error small' }, problem) : null));
  });
  if (!list.length) listEl.append(h('div', { class: 'empty-big' }, h('p', {}, 'No events here yet. Events are the rules of your game: IF something happens THEN do something.')));

  main.append(h('div', { class: 'page' },
    h('div', { class: 'page-head' },
      h('div', {}, h('h2', {}, 'Event Editor'), h('p', { class: 'muted' }, 'Events run every frame from top to bottom. Global events apply in every scene; scene events only in their scene.')),
      h('div', { class: 'row gap' }, scopeSel, button('+ New event', () => edit(() => list.push({ comment: '', conditions: [], actions: [] })), 'primary'))),
    listEl,
    h('div', { class: 'msg msg-info small help' },
      h('strong', {}, 'How objects are picked. '),
      'In an event that starts with a collision, "for each", "leaves the world" or "touches a tile" condition, actions on those objects affect only the instances involved. ',
      'Actions on any other object affect every instance of it.')));

  async function editCond(ev, ci) {
    const cur = ci >= 0 ? ev.conditions[ci] : { type: 'collide' };
    const r = await editorModal('Condition', COND_DEFS, cur, p, true);
    if (!r) return;
    if (COND_DEFS[r.type].iter && ev.conditions.some((c, i) => i !== ci && COND_DEFS[c.type]?.iter)) { toast('An event can have only one collision / "for each" / leaves / touches condition', 'warn'); return; }
    edit(() => { if (ci >= 0) ev.conditions[ci] = r; else ev.conditions.push(r); });
  }
  async function editAct(ev, ai) {
    const cur = ai >= 0 ? ev.actions[ai] : { type: 'destroy' };
    const r = await editorModal('Action', ACT_DEFS, cur, p, false);
    if (!r) return;
    edit(() => { if (ai >= 0) ev.actions[ai] = r; else ev.actions.push(r); });
  }
}

function buildCtx(p) {
  return {
    typeIndex: new Map(p.objects.map((o, i) => [o.id, i])),
    sceneIndex: new Map(p.scenes.map((s, i) => [s.id, i])),
    soundIndex: new Map(p.sounds.map((s, i) => [s.id, i])),
    songIndex: new Map((p.songs || []).map((s, i) => [s.id, i])),
    timerSlot: () => 0, warnings: [],
  };
}

function objIcon(p, id) {
  const o = id && p.objects.find((x) => x.id === id);
  if (!o) return h('span', { class: 'ev-icon blank' });
  const c = objectCanvas(p, o); c.className = 'ev-icon';
  return c;
}

export function describeCond(c, { names }) {
  const not = c.not ? 'NOT ' : '';
  switch (c.type) {
    case 'collide': return `${names.obj(c.a)} collides with ${names.obj(c.b)}`;
    case 'each': return `For each ${names.obj(c.obj)}`;
    case 'outside': return `${names.obj(c.obj)} leaves the world`;
    case 'touchTile': return `${names.obj(c.obj)} touches a ${FLAG_OPTS.find((f) => f[0] === c.flag)?.[1] || c.flag} tile`;
    case 'onGround': return `${not}${names.obj(c.obj)} is on the ground`;
    case 'hitWall': return `${not}${names.obj(c.obj)} bumped into a wall`;
    case 'value': return `${not}value of ${names.obj(c.obj)} ${c.op} ${c.value}`;
    case 'count': return `${not}number of ${names.obj(c.obj)} ${c.op} ${c.value}`;
    case 'pressed': return `${not}Button ${c.button} pressed`;
    case 'held': return `${not}Button ${c.button} held down`;
    case 'notHeld': return `${not}Button ${c.button} not held`;
    case 'start': return `${not}Start of the scene`;
    case 'every': return `${not}Every ${c.frames} frames (${(c.frames / 60).toFixed(2)} s)`;
    case 'random': return `${not}Random ${c.percent}% chance`;
    case 'counter': return `${not}${names.counter(c.counter)} ${c.op} ${c.value}`;
    default: return c.type;
  }
}

export function describeAct(a, { names }, ev) {
  const it = (ev?.conditions || []).find((c) => COND_DEFS[c.type]?.iter);
  const picked = (id) => (it && (id === it.a || id === it.b || id === it.obj) ? ` (the ${it.type === 'collide' ? 'colliding' : 'selected'} one)` : '');
  const O = (id) => names.obj(id) + picked(id);
  const dirTxt = (d) => (d === 'same' ? 'same direction' : d === undefined || d === 'default' ? 'default direction' : DIR_OPTS[d]?.[1]);
  switch (a.type) {
    case 'destroy': return `Destroy ${O(a.obj)}`;
    case 'create': return `Create ${names.obj(a.obj)} ${a.at ? `at ${O(a.at)} ${fmtOff(a.dx, a.dy)}` : `at (${a.dx | 0}, ${a.dy | 0})`}, ${dirTxt(a.dir)}`;
    case 'setVX': return `Set horizontal speed of ${O(a.obj)} to ${a.value}`;
    case 'setVY': return `Set vertical speed of ${O(a.obj)} to ${a.value}`;
    case 'reverseX': return `Reverse ${O(a.obj)} horizontally`;
    case 'reverseY': return `Reverse ${O(a.obj)} vertically`;
    case 'stop': return `Stop ${O(a.obj)}`;
    case 'jump': return `${O(a.obj)} jumps`;
    case 'setDir': return `Point ${O(a.obj)} ${DIR_OPTS[a.dir | 0][1].toLowerCase()}`;
    case 'setPos': return `Move ${O(a.obj)} to (${a.x | 0}, ${a.y | 0})`;
    case 'moveBy': return `Move ${O(a.obj)} by ${fmtOff(a.x, a.y)}`;
    case 'setValue': return `Set value of ${O(a.obj)} to ${a.value}`;
    case 'addValue': return `Add ${a.value} to value of ${O(a.obj)}`;
    case 'addCounter': return `Add ${a.value} to ${names.counter(a.counter)}`;
    case 'subCounter': return `Subtract ${a.value} from ${names.counter(a.counter)}`;
    case 'setCounter': return `Set ${names.counter(a.counter)} to ${a.value}`;
    case 'playSound': return `Play sound "${names.sound(a.sound)}"`;
    case 'playMusic': return `Play music "${names.song(a.song)}"`;
    case 'stopMusic': return 'Stop the music';
    case 'breakTiles': return `Break ${FLAG_OPTS.find((f) => f[0] === a.flag)?.[1] || a.flag} tiles under ${O(a.obj)}`;
    case 'snapGrid': return `Align ${O(a.obj)} to a ${a.size || 16} px grid`;
    case 'nextScene': return 'Go to the next scene';
    case 'restartScene': return 'Restart this scene';
    case 'gotoScene': return `Go to scene "${names.scene(a.scene)}"`;
    default: return a.type;
  }
}
const fmtOff = (x, y) => `(${(x | 0) >= 0 ? '+' : ''}${x | 0}, ${(y | 0) >= 0 ? '+' : ''}${y | 0})`;

function defaultsFor(def, p) {
  const o = {};
  for (const [k, t, , ex] of def.params) {
    if (t === 'obj') o[k] = p.objects[0]?.id;
    else if (t === 'objOrNone') o[k] = p.objects[0]?.id ?? null;
    else if (t === 'button') o[k] = 'I';
    else if (t === 'op') o[k] = '==';
    else if (t === 'flag') o[k] = 'hazard';
    else if (t === 'grid') o[k] = 16;
    else if (t === 'counter') o[k] = 0;
    else if (t === 'scene') o[k] = p.scenes[0]?.id;
    else if (t === 'sound') o[k] = p.sounds[0]?.id;
    else if (t === 'song') o[k] = (p.songs || [])[0]?.id;
    else if (t === 'dir') o[k] = 0;
    else if (t === 'dirmode') o[k] = 'default';
    else if (t === 'num') o[k] = k === 'frames' ? 60 : k === 'percent' ? 50 : ex?.min > 0 ? ex.min : (k === 'value' && def.label.includes('Add') ? 1 : 0);
  }
  return o;
}

function editorModal(kind, DEFS, current, p, isCond) {
  let state = JSON.parse(JSON.stringify(current));
  if (!DEFS[state.type]) state.type = Object.keys(DEFS)[0];
  const body = h('div', { class: 'ev-form' });
  const draw = () => {
    body.innerHTML = '';
    const groups = {};
    for (const [k, d] of Object.entries(DEFS)) (groups[d.group] ||= []).push([k, d.label]);
    const typeSel = h('select', { class: 'input' }, Object.entries(groups).map(([g, items]) => h('optgroup', { label: g }, items.map(([k, l]) => h('option', { value: k, selected: k === state.type }, l)))));
    typeSel.onchange = () => { state = { type: typeSel.value, ...defaultsFor(DEFS[typeSel.value], p) }; draw(); };
    body.append(field(kind, typeSel));
    const def = DEFS[state.type];
    const fill = defaultsFor(def, p);
    for (const [k] of def.params) if (state[k] === undefined) state[k] = fill[k];
    for (const [k, t, label, ex] of def.params) body.append(field(label, paramInput(t, state[k], (v) => { state[k] = v; }, p, ex)));
    if (isCond && !def.iter) body.append(checkbox('Negate (NOT)', state.not, (on) => { state.not = on; }));
    if (state.type === 'create') body.append(h('p', { class: 'muted small' }, 'With "same direction", a bullet created by an object facing left is mirrored to its left side automatically.'));
  };
  draw();
  return modal({
    title: (current.type && DEFS[current.type] && Object.keys(current).length > 1 ? 'Edit ' : 'New ') + kind.toLowerCase(),
    body, width: 520,
    actions: [{ label: 'Cancel' }, { label: 'OK', cls: 'primary', onClick: (close) => close(state) }],
  });
}

function paramInput(t, v, set, p, ex = {}) {
  switch (t) {
    case 'obj': return p.objects.length ? select(p.objects.map((o) => [o.id, o.name]), v, set) : h('span', { class: 'msg msg-warn small' }, 'Create an object first.');
    case 'objOrNone': return select([['', '— absolute position in the scene —'], ...p.objects.map((o) => [o.id, o.name])], v ?? '', (x) => set(x || null));
    case 'button': return select(BUTTON_OPTS, v, set);
    case 'op': return select(OP_OPTS, v, set);
    case 'flag': return select(FLAG_OPTS, v, set);
    case 'grid': return select([[8, '8 px (one tile)'], [16, '16 px'], [32, '32 px']], v, (x) => set(+x));
    case 'counter': return select(p.counters.map((c, i) => [i, c.name]), v, (x) => set(+x));
    case 'scene': return select(p.scenes.map((s) => [s.id, s.name]), v, set);
    case 'sound': return p.sounds.length ? select(p.sounds.map((s) => [s.id, s.name]), v, set) : h('span', { class: 'msg msg-warn small' }, 'Create a sound first (Sounds page).');
    case 'song': return (p.songs || []).length ? select(p.songs.map((s) => [s.id, s.name]), v, set) : h('span', { class: 'msg msg-warn small' }, 'Create a song first (Music page).');
    case 'dir': return select(DIR_OPTS, v, (x) => set(+x));
    case 'dirmode': return select([['default', 'Default direction of the object'], ['same', 'Same direction as the reference object'], ...DIR_OPTS], v, (x) => set(['default', 'same'].includes(x) ? x : +x));
    case 'num': return numberInput(v, set, ex);
    default: return textInput(v, set);
  }
}
