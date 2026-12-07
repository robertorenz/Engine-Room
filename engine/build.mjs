// Assemble the runtime engine with cc65 (ca65 + ld65) -> engine/engine.bin
// Usage: node engine/build.mjs        (set CC65_HOME to point at your cc65 folder)
import { execFileSync } from 'node:child_process';
import { existsSync, statSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

export function findCc65() {
  const candidates = [];
  if (process.env.CC65_HOME) candidates.push(join(process.env.CC65_HOME, 'bin'), process.env.CC65_HOME);
  candidates.push('O:/ai/tools/cc65/bin', 'C:/cc65/bin', 'C:/Program Files/cc65/bin');
  const exe = process.platform === 'win32' ? '.exe' : '';
  for (const c of candidates) if (existsSync(join(c, 'ca65' + exe))) return { ca65: join(c, 'ca65' + exe), ld65: join(c, 'ld65' + exe) };
  return { ca65: 'ca65', ld65: 'ld65' }; // hope they are on PATH
}

// test = true builds engine-test.bin, whose joypad is replaced by a scripted sequence
// script = path to a .inc file with ".byte frames, pad" pairs (ending in 0) to replace the default test input
export function buildEngine({ test = false, script = null, name: outName = null } = {}) {
  const { ca65, ld65 } = findCc65();
  const name = outName || (test ? 'engine-test' : 'engine');
  const src = join(here, 'engine.s');
  const obj = join(here, name + '.o');
  const out = join(here, name + '.bin');
  const defs = test ? ['-D', 'AUTOTEST'] : [];
  if (test && script) { copyFileSync(script, join(here, 'autoscript.inc')); defs.push('-D', 'AUTOSCRIPT'); }
  execFileSync(ca65, ['--cpu', 'huc6280', ...defs, '-o', obj, '-l', join(here, name + '.lst'), src], { stdio: 'inherit' });
  execFileSync(ld65, ['-C', join(here, 'engine.cfg'), '-o', out, '-m', join(here, name + '.map'), '-Ln', join(here, name + '.lbl'), obj], { stdio: 'inherit' });
  const size = statSync(out).size;
  if (size !== 16384) throw new Error(`engine.bin should be 16384 bytes, got ${size}`);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const si = process.argv.indexOf('--script');
  if (si > 0) { console.log('scripted test engine built:', buildEngine({ test: true, script: process.argv[si + 1], name: process.argv[si + 2] || 'engine-script' })); process.exit(0); }
  console.log('engine built:', buildEngine());
  console.log('test engine built:', buildEngine({ test: true }));
}
