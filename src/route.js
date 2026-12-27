// What the walker chose for a track: direction, and whether to come back the same way
import { fullLine } from './data.js';
import { profile } from './dem.js';
import { store } from './store.js';
import { interp } from './geo.js';
export const opts = store({});
const cache = new Map();
export function load(track) {
  if (!cache.has(track.id)) {
    const e = { full: null, prof: null };
    e.line = fullLine(track).then((f) => (e.full = f));
    e.job = e.line.then(async (f) => { if (!f) return e; e.prof = await profile(f.line); return e; });
    e.job.catch(() => cache.delete(track.id)); e.line.catch(() => cache.delete(track.id));
    cache.set(track.id, e);
  }
  return cache.get(track.id);
}
export const optOf = (track, full) => opts.get()[track.id] || { rev: false, ret: !full?.loop && /return/i.test(track.time) };
export const setOpt = (id, o) => opts.set({ [id]: o });
export function build(full, prof, { rev, ret }) {
  let line = full.line, p = prof;
  if (rev) { line = line.slice().reverse(); if (p) p = flip(p); }
  if (ret && !full.loop) { line = [...line, ...line.slice(0, -1).reverse()]; if (p) { const len = p.d.at(-1), b = flip(p); p = { ...p, d: [...p.d, ...b.d.slice(1).map((d) => d + len)], e: [...p.e, ...b.e.slice(1)], up: p.up + p.down, down: p.up + p.down }; } }
  return { line, side: full.side, gaps: full.gaps || [], loop: full.loop || ret, prof: p, len: full.len * (ret && !full.loop ? 2 : 1) };
}
function flip(p) { const len = p.d.at(-1); return { ...p, d: p.d.map((d) => len - d).reverse(), e: p.e.slice().reverse(), up: p.down, down: p.up, maxAt: len - p.maxAt }; }
export { interp };
