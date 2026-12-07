// Build a .pce from a project file (or the built-in sample) without the editor.
//   node tools/build-rom.mjs project.pcem.json out.pce
//   node tools/build-rom.mjs --sample out.pce          (Coin Quest)
//   node tools/build-rom.mjs --sample=fuse out.pce     (any sample id from app/js/samples.js)
import { readFileSync, writeFileSync } from 'node:fs';
import { buildRom } from '../app/js/rombuilder.js';
import { sampleById } from '../app/js/samples.js';
import { normalizeProject } from '../app/js/model.js';

const argv = process.argv.slice(2);
const ei = argv.indexOf('--engine');
const enginePath = ei >= 0 ? argv.splice(ei, 2)[1] : new URL('../engine/engine.bin', import.meta.url);
const [src, out = 'build/game.pce'] = argv;
if (!src) { console.error('usage: node tools/build-rom.mjs <project.json|--sample> [out.pce]'); process.exit(1); }
const project = src.startsWith('--sample') ? sampleById(src.split('=')[1]).make() : normalizeProject(JSON.parse(readFileSync(src, 'utf8')));
const engine = readFileSync(enginePath);
const res = buildRom(project, new Uint8Array(engine));
for (const w of res.warnings) console.warn('warning:', w);
if (!res.ok) { console.error('error:', res.error); process.exit(1); }
writeFileSync(out, res.rom);
console.log(`wrote ${out} (${res.report.romKB} KB)`, res.report);
