// Map tiles: read from the phone first, then from the internet. Saved areas are pinned and never cleaned up.
import { kv, get, tx, req, all, put, del } from './db.js';
import { dist, cumulative, pointAt } from './geo.js';
export const ZMAX = 14;
const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/';
const OFM = 'https://tiles.openfreemap.org/planet';
let vecTpl;
async function template() {
  if (vecTpl) return vecTpl;
  const c = await kv.get('ofm').catch(() => null);
  if (c && Date.now() - c.t < 3 * 864e5) return (vecTpl = c.tpl);
  try {
    const j = await (await fetch(OFM)).json();
    vecTpl = j.tiles[0];
    kv.set('ofm', { tpl: vecTpl, t: Date.now() }).catch(() => {});
    return vecTpl;
  } catch (e) { if (c) return c.tpl; throw e; }
}
const busy = new Map();
let writes = 0;
export function getTile(kind, z, x, y, pin = 0) {
  const k = `${kind}/${z}/${x}/${y}`;
  if (busy.has(k)) return busy.get(k);
  const job = (async () => {
    const have = await get('tiles', k).catch(() => null);
    if (have) return have.b;
    const url = kind === 'dem' ? `${DEM}${z}/${x}/${y}.png` : (await template()).replace('{z}', z).replace('{x}', x).replace('{y}', y);
    let r = await fetch(url);
    if (!r.ok && kind === 'vec' && r.status !== 404 && r.status !== 204) { vecTpl = null; await kv.del('ofm').catch(() => {}); r = await fetch((await template()).replace('{z}', z).replace('{x}', x).replace('{y}', y)); }
    if (!r.ok && r.status !== 404) throw new Error(`Map tile ${r.status}`);
    const b = r.ok && r.status !== 204 ? await r.arrayBuffer() : new ArrayBuffer(0);
    put('tiles', { k, b, pin, t: Date.now() }).catch(() => {});
    if (++writes % 200 === 0) prune();
    return b;
  })().finally(() => busy.delete(k));
  busy.set(k, job);
  return job;
}
async function prune(keep = 2500) {
  await tx('tiles', 'readwrite', async (o) => {
    const ix = o.index('age'), range = IDBKeyRange.bound([0, 0], [0, Infinity]);
    let extra = (await req(ix.count(range))) - keep;
    if (extra <= 0) return;
    await new Promise((ok) => { ix.openCursor(range).onsuccess = (e) => { const c = e.target.result; if (!c || extra-- <= 0) return ok(); c.delete(); c.continue(); }; });
  }).catch(() => {});
}
export const tileX = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
export const tileY = (lat, z) => { const s = Math.sin((lat * Math.PI) / 180); return Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z); };

// Every tile within `reach` metres of the line, from the country view down to full detail
export function tilesFor(line, reach = 1500) {
  const keys = new Set(), cum = cumulative(line), n = Math.max(2, Math.ceil(cum.at(-1) / 400));
  const spots = Array.from({ length: n + 1 }, (_, i) => pointAt(line, cum, (cum.at(-1) * i) / n));
  for (let z = 5; z <= ZMAX; z++) for (const p of spots) {
    const dLat = reach / 111320, dLon = dLat / Math.cos((p[1] * Math.PI) / 180), far = z < 11 ? 1 : 0;
    for (let x = tileX(p[0] - dLon, z) - far; x <= tileX(p[0] + dLon, z) + far; x++)
      for (let y = tileY(p[1] + dLat, z) - far; y <= tileY(p[1] - dLat, z) + far; y++) { keys.add(`vec/${z}/${x}/${y}`); keys.add(`dem/${z}/${x}/${y}`); }
  }
  // contours need the neighbouring height tiles at full detail
  for (const k of [...keys]) { const [t, z, x, y] = k.split('/'); if (t === 'dem' && +z === ZMAX) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) keys.add(`dem/${z}/${+x + a}/${+y + b}`); }
  return [...keys];
}
export async function saveRegion({ id, name, line }, onStep, signal) {
  const keys = tilesFor(line);
  let done = 0, bytes = 0, bad = 0;
  const list = keys.slice();
  const run = async () => {
    while (list.length) {
      if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
      const k = list.pop(), [kind, z, x, y] = k.split('/');
      try {
        const b = await getTile(kind, +z, +x, +y, 1);
        await put('tiles', { k, b, pin: 1, t: Date.now() });
        bytes += b.byteLength;
      } catch (e) { bad++; if (bad > 12) throw new Error('The connection dropped. What was saved is kept, try again.'); list.unshift(k); await new Promise((r) => setTimeout(r, 600)); continue; }
      onStep?.(++done / keys.length, bytes);
    }
  };
  await Promise.all(Array.from({ length: 6 }, run));
  const region = { id, name, keys, bytes, t: Date.now() };
  await put('regions', region);
  return region;
}
export async function dropRegion(id) {
  const rs = await all('regions'), r = rs.find((q) => q.id === id);
  if (!r) return;
  const kept = new Set(rs.filter((q) => q.id !== id).flatMap((q) => q.keys));
  await tx('tiles', 'readwrite', (o) => { for (const k of r.keys) if (!kept.has(k)) o.delete(k); });
  await del('regions', id);
}
export const estimate = (line) => { const k = tilesFor(line); return k.filter((q) => q[0] === 'd').length * 9e4 + k.filter((q) => q[0] === 'v').length * 2.5e4; };
