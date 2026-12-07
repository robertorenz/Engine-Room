// Settings: counters (global values), HUD, emulator and engine.
import { h, field, textInput, numberInput, select, checkbox, button, iconButton, toast, message } from '../ui.js';

export function render(main, app) {
  const p = app.project;
  const edit = (fn, rerender = false) => { app.checkpoint(); fn(); app.changed(); if (rerender) app.render(); };

  const counters = h('div', { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h4', {}, 'Counters')),
    h('div', { class: 'panel-body' },
      h('p', { class: 'muted small' }, 'Eight global 16-bit counters (0–65535) keep their value between scenes: score, lives, keys, ammo…'),
      h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Name'), h('th', {}, 'Start value'))),
        h('tbody', {}, p.counters.map((c, i) => h('tr', {},
          h('td', { class: 'mono' }, String(i)),
          h('td', {}, textInput(c.name, (v) => edit(() => { c.name = v || 'Counter ' + i; }))),
          h('td', {}, numberInput(c.initial, (v) => edit(() => { c.initial = v; }), { min: 0, max: 65535, width: '110px' }))))))));

  const hud = h('div', { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h4', {}, 'HUD (on-screen counters)'),
      iconButton('plus', 'Add HUD counter', () => { if (p.hud.length >= 4) return toast('At most 4 HUD counters', 'warn'); edit(() => p.hud.push({ counter: 0, x: 8, y: 8, digits: 5, enabled: true }), true); })),
    h('div', { class: 'panel-body' },
      h('p', { class: 'muted small' }, 'Counters drawn with built-in digit sprites in sprite palette 15 (colour 1). Positions are in screen pixels (256×240).'),
      p.hud.length ? h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Show'), h('th', {}, 'Counter'), h('th', {}, 'X'), h('th', {}, 'Y'), h('th', {}, 'Digits'), h('th', {}, ''))),
        h('tbody', {}, p.hud.map((e, i) => h('tr', {},
          h('td', {}, checkbox('', e.enabled !== false, (on) => edit(() => { e.enabled = on; }))),
          h('td', {}, select(p.counters.map((c, k) => [k, c.name]), e.counter, (v) => edit(() => { e.counter = +v; }))),
          h('td', {}, numberInput(e.x, (v) => edit(() => { e.x = v; }), { min: 0, max: 248, width: '70px' })),
          h('td', {}, numberInput(e.y, (v) => edit(() => { e.y = v; }), { min: 0, max: 230, width: '70px' })),
          h('td', {}, numberInput(e.digits, (v) => edit(() => { e.digits = v; }), { min: 1, max: 5, width: '60px' })),
          h('td', {}, iconButton('trash', 'Remove', () => edit(() => p.hud.splice(i, 1), true), 'danger-ghost'))))))
        : h('p', { class: 'muted' }, 'No HUD counters.')));

  const emu = h('div', { class: 'panel' }, h('div', { class: 'panel-head' }, h('h4', {}, 'Emulator')), h('div', { class: 'panel-body' }, h('p', { class: 'muted small' }, 'Loading…')));
  if (app.serverOnline) {
    fetch('/api/config').then((r) => r.json()).then((cfg) => {
      const e = cfg.emulator || { name: 'Custom', path: '', args: ['{rom}'] };
      const name = textInput(e.name, () => {}), path = textInput(e.path, () => {}, { placeholder: 'C:\\Emulators\\mednafen\\mednafen.exe' }), args = textInput((e.args || ['{rom}']).join(' '), () => {});
      const body = emu.querySelector('.panel-body'); body.innerHTML = '';
      body.append(
        field('Name', name), field('Program', path, 'Mednafen, Geargrafx, RetroArch, Ootake, BizHawk…'),
        field('Arguments', args, '{rom} is replaced by the ROM path. RetroArch: -L C:\\RetroArch\\cores\\mednafen_pce_fast_libretro.dll {rom}'),
        button('Save emulator settings', async () => {
          const r = await fetch('/api/config', { method: 'PUT', body: JSON.stringify({ emulator: { name: name.value, path: path.value.trim(), args: args.value.trim().split(/\s+/).filter(Boolean) } }) });
          toast(r.ok ? 'Emulator settings saved' : 'Could not save settings', r.ok ? 'ok' : 'error');
        }, 'primary small'),
        h('h5', {}, 'Mednafen keys (default)'),
        h('p', { class: 'muted small' }, 'D-pad: W A S D · Button I: numeric keypad 3 · Button II: numeric keypad 2 · Run: Enter · Select: Tab. Alt+Shift+1 remaps the pad; Esc quits.'));
    });
  } else {
    emu.querySelector('.panel-body').innerHTML = '';
    emu.querySelector('.panel-body').append(h('div', { class: 'msg msg-warn' }, 'The editor is running without its server. Start it with "npm start" to launch emulators and save projects to disk. "Download .pce" still works.'));
  }

  const engine = h('div', { class: 'panel' },
    h('div', { class: 'panel-head' }, h('h4', {}, 'Engine')),
    h('div', { class: 'panel-body' },
      h('p', { class: 'muted small' }, 'The runtime engine (engine/engine.s) is written in HuC6280 assembly and comes pre-built. Rebuild it after changing the source; this needs cc65 (set CC65_HOME).'),
      button('Rebuild engine with cc65', async () => {
        if (!app.serverOnline) return message('Server needed', 'Start the editor with "npm start" first.', 'warn');
        const r = await fetch('/api/engine/rebuild', { method: 'POST' });
        const j = await r.json();
        if (r.ok) { app.engine = null; toast('Engine rebuilt', 'ok'); } else message('Engine build failed', j.error, 'error');
      }, 'small')));

  main.append(h('div', { class: 'page' },
    h('div', { class: 'page-head' }, h('div', {}, h('h2', {}, 'Settings'), h('p', { class: 'muted' }, 'Global values, the HUD and the tools used to test your game.'))),
    h('div', { class: 'two-col' }, h('div', { class: 'stack' }, counters, hud), h('div', { class: 'stack' }, emu, engine))));
}
