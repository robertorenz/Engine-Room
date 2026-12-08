// Engine Room - shared renderers for scenes, tiles and object previews.
import { drawIndexed } from './ui.js';
import { vceToHex } from './rombuilder.js';

export function tileCache(project) {
  const cache = new Map();
  return (t, p) => {
    const key = t + ':' + p;
    let c = cache.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = 8; c.height = 8;
      const tile = project.tiles[t];
      if (tile) drawIndexed(c.getContext('2d'), tile.pixels, 8, 8, project.palettes.bg[p & 15]);
      cache.set(key, c);
    }
    return c;
  };
}

export function imageCanvas(project, imageId, pal) {
  const im = project.images.find((i) => i.id === imageId);
  if (!im) return null;
  const c = document.createElement('canvas'); c.width = im.w; c.height = im.h;
  drawIndexed(c.getContext('2d'), im.pixels, im.w, im.h, project.palettes.spr[pal & 15]);
  return c;
}

// first frame of an object type (canvas), or a placeholder
export function objectCanvas(project, obj, flip = false) {
  const id = obj?.frames?.[0];
  const c = id ? imageCanvas(project, id, obj.palette) : null;
  if (c && flip) {
    const f = document.createElement('canvas'); f.width = c.width; f.height = c.height;
    const ctx = f.getContext('2d'); ctx.translate(c.width, 0); ctx.scale(-1, 1); ctx.drawImage(c, 0, 0);
    return f;
  }
  if (c) return c;
  const p = document.createElement('canvas'); p.width = 16; p.height = 16;
  const ctx = p.getContext('2d'); ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, 0, 16, 16); ctx.fillStyle = '#111'; ctx.font = 'bold 12px sans-serif'; ctx.fillText('?', 5, 13);
  return p;
}

export const backdrop = (project) => vceToHex(project.palettes.bg[0][0]);

// draw a whole scene (tiles + optional instances) at 1 px per pixel into ctx
export function drawScene(ctx, project, scene, { instances = true, cache = tileCache(project) } = {}) {
  const w = scene.width, hgt = scene.height;
  ctx.fillStyle = backdrop(project);
  ctx.fillRect(0, 0, w * 8, hgt * 8);
  for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) {
    const cell = scene.map[y * 64 + x] | 0;
    const t = cell & 0xFF;
    if (t === 0 && isEmptyTile(project, 0)) continue;
    ctx.drawImage(cache(t, (cell >> 8) & 15), x * 8, y * 8);
  }
  if (instances) {
    const objCache = new Map();
    for (const inst of scene.instances) {
      const o = project.objects.find((ob) => ob.id === inst.obj);
      if (!o) continue;
      const key = o.id + (inst.dir === 1 ? 'f' : '');
      if (!objCache.has(key)) objCache.set(key, objectCanvas(project, o, inst.dir === 1 && o.flags?.flip));
      ctx.drawImage(objCache.get(key), inst.x, inst.y);
    }
  }
}

function isEmptyTile(project, t) {
  const tile = project.tiles[t];
  return !tile || tile.pixels.every((v) => v === 0);
}

export function sceneThumb(project, scene, maxW = 256) {
  const full = document.createElement('canvas');
  full.width = scene.width * 8; full.height = scene.height * 8;
  drawScene(full.getContext('2d'), project, scene);
  const s = Math.min(1, maxW / full.width);
  const c = document.createElement('canvas');
  c.width = Math.round(full.width * s); c.height = Math.round(full.height * s);
  const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(full, 0, 0, c.width, c.height);
  return c;
}
