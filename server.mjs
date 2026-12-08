// Engine Room - local server
//   serves the editor (app/), stores projects (projects/), launches an emulator,
//   and can rebuild the engine with cc65.
//   node server.mjs   ->  http://localhost:8642
import http from 'node:http';
import { readFile, writeFile, readdir, mkdir, stat, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, extname, dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const APP = join(ROOT, 'app');
const PROJECTS = join(ROOT, 'projects');
const BUILD = join(ROOT, 'build');
const CONFIG = join(ROOT, 'config.json');
const PORT = Number(process.env.PORT) || 8642;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.bin': 'application/octet-stream',
  '.woff2': 'font/woff2',
};

// ------------------------------------------------------------------ config / emulator detection
const EMULATOR_GUESSES = [
  { name: 'Mednafen', path: 'E:/isos/saturn/mednafen/mednafen.exe', args: ['{rom}'] },
  { name: 'Mednafen', path: 'C:/Program Files/Mednafen/mednafen.exe', args: ['{rom}'] },
  { name: 'Mednafen', path: 'C:/mednafen/mednafen.exe', args: ['{rom}'] },
  { name: 'RetroArch (Beetle PCE Fast)', path: 'C:/RetroArch-Win64/retroarch.exe', args: ['-L', 'C:/RetroArch-Win64/cores/mednafen_pce_fast_libretro.dll', '{rom}'] },
  { name: 'Geargrafx', path: 'C:/Geargrafx/Geargrafx.exe', args: ['{rom}'] },
];

async function loadConfig() {
  let cfg = {};
  try { cfg = JSON.parse(await readFile(CONFIG, 'utf8')); } catch { /* first run */ }
  if (!cfg.emulator) {
    const found = EMULATOR_GUESSES.find((e) => existsSync(e.path));
    cfg.emulator = found ? { ...found } : { name: 'Custom', path: '', args: ['{rom}'] };
    await saveConfig(cfg);
  }
  return cfg;
}
const saveConfig = (cfg) => writeFile(CONFIG, JSON.stringify(cfg, null, 2));

// ------------------------------------------------------------------ helpers
const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || body instanceof Buffer ? body : JSON.stringify(body));
};
const readBody = (req, limit = 32 * 1024 * 1024) => new Promise((ok, bad) => {
  const chunks = []; let size = 0;
  req.on('data', (c) => { size += c.length; if (size > limit) { bad(new Error('body too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => ok(Buffer.concat(chunks)));
  req.on('error', bad);
});
const safeName = (n) => String(n || '').replace(/[^a-zA-Z0-9 _\-.]/g, '').trim().slice(0, 80);
const projectFile = (name) => join(PROJECTS, safeName(name) + '.pcem.json');

// ------------------------------------------------------------------ API
async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // after 'api'
  const method = req.method;

  if (parts[0] === 'projects' && parts.length === 1 && method === 'GET') {
    await mkdir(PROJECTS, { recursive: true });
    const files = (await readdir(PROJECTS)).filter((f) => f.endsWith('.pcem.json'));
    const list = await Promise.all(files.map(async (f) => {
      const s = await stat(join(PROJECTS, f));
      return { name: f.replace(/\.pcem\.json$/, ''), modified: s.mtime.toISOString(), size: s.size };
    }));
    list.sort((a, b) => b.modified.localeCompare(a.modified));
    return send(res, 200, list);
  }
  if (parts[0] === 'projects' && parts.length === 2) {
    const name = safeName(decodeURIComponent(parts[1]));
    if (!name) return send(res, 400, { error: 'bad project name' });
    const file = projectFile(name);
    if (method === 'GET') {
      if (!existsSync(file)) return send(res, 404, { error: 'not found' });
      return send(res, 200, await readFile(file, 'utf8'));
    }
    if (method === 'PUT') {
      const body = await readBody(req);
      JSON.parse(body.toString('utf8')); // validate
      await mkdir(PROJECTS, { recursive: true });
      await writeFile(file, body);
      return send(res, 200, { ok: true, name });
    }
    if (method === 'DELETE') {
      if (existsSync(file)) await unlink(file);
      return send(res, 200, { ok: true });
    }
  }
  if (parts[0] === 'config') {
    if (method === 'GET') return send(res, 200, await loadConfig());
    if (method === 'PUT') {
      const cfg = { ...(await loadConfig()), ...JSON.parse((await readBody(req)).toString('utf8')) };
      await saveConfig(cfg);
      return send(res, 200, cfg);
    }
  }
  if (parts[0] === 'run' && method === 'POST') {
    const rom = await readBody(req);
    if (rom.length < 16384 || rom.length % 8192) return send(res, 400, { error: 'not a PCE ROM image' });
    const name = safeName(url.searchParams.get('name') || 'game').replace(/\s+/g, '_') || 'game';
    await mkdir(BUILD, { recursive: true });
    const romPath = join(BUILD, name + '.pce');
    await writeFile(romPath, rom);
    const { emulator } = await loadConfig();
    if (!emulator?.path || !existsSync(emulator.path)) return send(res, 400, { error: 'No emulator configured. Set the emulator path in Settings.', romPath });
    const args = (emulator.args?.length ? emulator.args : ['{rom}']).map((a) => a.replace('{rom}', romPath));
    const child = spawn(emulator.path, args, { cwd: dirname(emulator.path), detached: true, stdio: 'ignore' });
    child.on('error', () => {});
    child.unref();
    return send(res, 200, { ok: true, romPath, emulator: emulator.name });
  }
  if (parts[0] === 'engine' && parts[1] === 'rebuild' && method === 'POST') {
    try {
      const { buildEngine } = await import('./engine/build.mjs');
      buildEngine();
      return send(res, 200, { ok: true });
    } catch (e) {
      return send(res, 500, { error: String(e.message || e) });
    }
  }
  return send(res, 404, { error: 'unknown endpoint' });
}

// ------------------------------------------------------------------ static
async function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  let file;
  if (p === '/engine.bin') file = join(ROOT, 'engine', 'engine.bin');
  else file = resolve(APP, '.' + p);
  if (!file.startsWith(APP + sep) && !file.endsWith(join('engine', 'engine.bin'))) return send(res, 403, 'forbidden', 'text/plain');
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch {
    send(res, 404, 'not found', 'text/plain');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else await serveStatic(req, res, url);
  } catch (e) {
    send(res, 500, { error: String(e.message || e) });
  }
});

server.listen(PORT, '127.0.0.1', async () => {
  const cfg = await loadConfig();
  console.log(`Engine Room running at http://localhost:${PORT}`);
  console.log(`Emulator: ${cfg.emulator?.path || '(not set - configure in Settings)'}`);
});
