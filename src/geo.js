// Geometry: distances, stitching DOC line pieces into one route, progress along it, NZTM, GPX.
const R = 6371008.8, rad = Math.PI / 180;
export function dist(a, b) {
  const dLat = (b[1] - a[1]) * rad, dLon = (b[0] - a[0]) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
export function bearing(a, b) {
  const y = Math.sin((b[0] - a[0]) * rad) * Math.cos(b[1] * rad);
  const x = Math.cos(a[1] * rad) * Math.sin(b[1] * rad) - Math.sin(a[1] * rad) * Math.cos(b[1] * rad) * Math.cos((b[0] - a[0]) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}
export function cumulative(line) {
  const c = [0];
  for (let i = 1; i < line.length; i++) c.push(c[i - 1] + dist(line[i - 1], line[i]));
  return c;
}
export const lengthOf = (line) => cumulative(line).at(-1);
export function bbox(lines) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const l of lines) for (const p of l) {
    if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1];
    if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1];
  }
  return b;
}
export function pointAt(line, cum, d) {
  if (d <= 0) return line[0].slice(0, 2);
  if (d >= cum.at(-1)) return line.at(-1).slice(0, 2);
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
  const t = (d - cum[lo]) / (cum[hi] - cum[lo] || 1);
  return [line[lo][0] + (line[hi][0] - line[lo][0]) * t, line[lo][1] + (line[hi][1] - line[lo][1]) * t];
}
export function interp(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  if (x >= xs.at(-1)) return ys.at(-1);
  let lo = 0, hi = xs.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
  return ys[lo] + (ys[hi] - ys[lo]) * ((x - xs[lo]) / (xs[hi] - xs[lo] || 1));
}
// Nearest place on a line. near = the last known distance along it. Among places that are about equally close
// (the two legs of a there-and-back walk, switchbacks, a loop's start and end) the one next to the last known wins, going forward rather than back.
export function nearest(line, cum, p, near = null) {
  const kx = Math.cos(p[1] * rad) * rad * R, ky = rad * R, hits = [];
  let min = Infinity;
  for (let i = 1; i < line.length; i++) {
    const ax = (line[i - 1][0] - p[0]) * kx, ay = (line[i - 1][1] - p[1]) * ky;
    const bx = (line[i][0] - p[0]) * kx, by = (line[i][1] - p[1]) * ky;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    const x = ax + dx * t, y = ay + dy * t, off = Math.hypot(x, y);
    if (off < min) min = off;
    if (off <= min + 25) hits.push({ off, along: cum[i - 1] + (cum[i] - cum[i - 1]) * t, i, point: [p[0] + x / kx, p[1] + y / ky] });
  }
  const from = near ?? 0;
  let best = null, score = Infinity;
  for (const h of hits) { if (h.off > min + 25) continue; const d = h.along - from, s = h.off + (d < 0 ? -d * 0.4 : d * 0.08); if (s < score) { score = s; best = h; } }
  return best;
}

// DOC keeps a track as separate pieces in any order, with side branches and small gaps.
// Join the pieces and pick the line a walker follows from end to end.
export function stitch(multi) {
  const SNAP = 25;
  let lines = multi.map((l) => l.map((p) => [p[0], p[1]]).filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1])).filter((l) => l.length > 1);
  if (!lines.length) return null;
  if (lines.length === 1) return shape(lines[0], []);
  // cut a line where another one starts from its middle
  const ends = lines.flatMap((l) => [l[0], l.at(-1)]);
  const cut = [];
  for (const l of lines) {
    const at = new Set();
    for (const e of ends) {
      if (dist(e, l[0]) < SNAP || dist(e, l.at(-1)) < SNAP) continue;
      let b = SNAP, k = -1;
      for (let i = 1; i < l.length - 1; i++) { const d = dist(e, l[i]); if (d < b) { b = d; k = i; } }
      if (k < 0) {
        const c = cumulative(l), n = nearest(l, c, e);
        if (n.off < SNAP && n.along > SNAP && n.along < c.at(-1) - SNAP) { l.splice(n.i, 0, n.point); k = n.i; }
      }
      if (k > 0) at.add(k);
    }
    const ks = [0, ...[...at].sort((a, b) => a - b), l.length - 1];
    for (let i = 1; i < ks.length; i++) if (ks[i] > ks[i - 1]) cut.push(l.slice(ks[i - 1], ks[i] + 1));
  }
  const nodes = [];
  const node = (p) => { let k = nodes.findIndex((q) => dist(p, q) < SNAP); if (k < 0) k = nodes.push(p) - 1; return k; };
  const seen = new Set();
  let edges = [];
  for (const l of cut) {
    const a = node(l[0]), b = node(l.at(-1)), len = lengthOf(l);
    if (a === b && len < SNAP * 2) continue;
    const key = [Math.min(a, b), Math.max(a, b), Math.round(len / 15)].join();
    if (seen.has(key)) continue;
    seen.add(key); edges.push({ a, b, l, len });
  }
  if (!edges.length) return shape(lines.sort((a, b) => lengthOf(b) - lengthOf(a))[0], []);
  const comps = () => {
    const id = nodes.map((_, i) => i), f = (i) => (id[i] === i ? i : (id[i] = f(id[i])));
    for (const e of edges) id[f(e.a)] = f(e.b);
    return f;
  };
  // DOC lines have holes where the land is not theirs. Bridge up to 1.5 km and remember it, so the app can say so.
  for (let guard = 0; guard < 60; guard++) {
    const f = comps(); let best = null;
    const used = new Set(edges.flatMap((e) => [e.a, e.b]));
    for (const i of used) for (const j of used) if (i < j && f(i) !== f(j)) { const d = dist(nodes[i], nodes[j]); if (d < 1500 && (!best || d < best.d)) best = { i, j, d }; }
    if (!best) break;
    edges.push({ a: best.i, b: best.j, l: [nodes[best.i], nodes[best.j]], len: best.d, gap: true });
  }
  const f = comps(), sum = {};
  for (const e of edges) sum[f(e.a)] = (sum[f(e.a)] || 0) + e.len;
  const main = +Object.entries(sum).sort((a, b) => b[1] - a[1])[0][0];
  const use = edges.filter((e) => f(e.a) === main), rest = edges.filter((e) => f(e.a) !== main);
  const adj = new Map();
  use.forEach((e, k) => { for (const n of [e.a, e.b]) { if (!adj.has(n)) adj.set(n, []); adj.get(n).push(k); } });
  const deg = (n) => adj.get(n).reduce((s, k) => s + (use[k].a === use[k].b ? 2 : 1), 0);
  const leaves = [...adj.keys()].filter((n) => deg(n) === 1);
  let path = [];
  if (leaves.length >= 2) {
    let best = -1;
    for (const s of leaves) {
      const d = new Map([[s, 0]]), via = new Map(), todo = new Set(adj.keys());
      while (todo.size) {
        let u = null; for (const n of todo) if (d.has(n) && (u === null || d.get(n) < d.get(u))) u = n;
        if (u === null) break; todo.delete(u);
        for (const k of adj.get(u)) { const v = use[k].a === u ? use[k].b : use[k].a, nd = d.get(u) + use[k].len; if (!d.has(v) || nd < d.get(v)) { d.set(v, nd); via.set(v, [k, u]); } }
      }
      for (const t of leaves) if (d.get(t) > best) { best = d.get(t); path = []; for (let n = t; n !== s;) { const [k, u] = via.get(n); path.unshift([k, u]); n = u; } }
    }
  } else {
    let best = 0, steps = 0;
    const go = (n, used, len, trail) => {
      if (len > best) { best = len; path = trail.slice(); }
      if (++steps > 20000) return;
      for (const k of adj.get(n)) if (!used.has(k)) { used.add(k); trail.push([k, n]); go(use[k].a === n ? use[k].b : use[k].a, used, len + use[k].len, trail); trail.pop(); used.delete(k); }
    };
    for (const n of leaves.length ? leaves : [...adj.keys()].slice(0, 6)) go(n, new Set(), 0, []);
  }
  const line = [], on = new Set();
  let against = 0;
  for (const [k, from] of path) {
    const e = use[k]; on.add(k);
    const fwd = e.a === from; against += fwd ? -e.len : e.len;
    const pts = fwd ? e.l : e.l.slice().reverse();
    line.push(...(line.length ? pts.slice(1) : pts));
  }
  if (against > 0) line.reverse();
  const gaps = use.filter((e, k) => e.gap && on.has(k) && e.len > 60).map((e) => e.l);
  return shape(line, [...use.filter((e, k) => !on.has(k) && !e.gap), ...rest].map((e) => e.l), gaps);
}
function shape(line, side, gaps = []) {
  const cum = cumulative(line), len = cum.at(-1);
  const back = dist(line[0], line.at(-1));
  let loop = back < 80 && len > 300;
  if (!loop && len > 600) { // a stem with a loop at the end finishes where it met itself
    const n = nearest(line.slice(0, Math.max(2, Math.floor(line.length * 0.6))), cum, line.at(-1));
    if (n.off < 20 && len - n.along > 300) loop = 'stem';
  }
  return { line, side, len, loop, gaps };
}
// where along a (possibly reversed or doubled) line the holes are, in metres
export function gapSpans(line, cum, gaps) {
  if (!gaps?.length) return [];
  const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7, out = [];
  for (let i = 1; i < line.length; i++) for (const [p, q] of gaps) if ((same(line[i - 1], p) && same(line[i], q)) || (same(line[i - 1], q) && same(line[i], p))) out.push([cum[i - 1], cum[i]]);
  return out;
}

// WGS84 / NZGD2000 to New Zealand Transverse Mercator (EPSG:2193), the grid on Topo50 maps
export function nztm(lon, lat) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, FE = 1600000, FN = 10000000, l0 = 173 * rad;
  const e2 = 2 * f - f * f, ep = e2 / (1 - e2), p = lat * rad, s = Math.sin(p), c = Math.cos(p), t = Math.tan(p);
  const N = a / Math.sqrt(1 - e2 * s * s), T = t * t, C = ep * c * c, A = (lon * rad - l0) * c;
  const e4 = e2 * e2, e6 = e4 * e2;
  const M = a * ((1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * p - ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * p) + ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * p) - ((35 * e6) / 3072) * Math.sin(6 * p));
  const E = FE + k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep) * A ** 5) / 120);
  const Nn = FN + k0 * (M + N * t * ((A * A) / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep) * A ** 6) / 720));
  return [E, Nn];
}
export function smooth(z, n) {
  return z.map((_, i) => { let s = 0, w = 0; for (let k = -n; k <= n; k++) { const j = Math.min(z.length - 1, Math.max(0, i + k)), g = n + 1 - Math.abs(k); s += z[j] * g; w += g; } return s / w; });
}
export function climbOf(z, step = 5) {
  let up = 0, down = 0, ref = z[0];
  for (const v of z) { if (v - ref >= step) { up += v - ref; ref = v; } else if (ref - v >= step) { down += ref - v; ref = v; } }
  return { up, down };
}
const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
export function toGpx(name, pts) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Saddle test" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${esc(name)}</name><trkseg>\n` +
    pts.map((p) => `<trkpt lat="${p[1].toFixed(6)}" lon="${p[0].toFixed(6)}">${p[2] != null ? `<ele>${p[2].toFixed(1)}</ele>` : ''}${p[3] ? `<time>${new Date(p[3]).toISOString()}</time>` : ''}</trkpt>`).join('\n') +
    '\n</trkseg></trk></gpx>\n';
}
export function fromGpx(text) {
  const x = new DOMParser().parseFromString(text, 'application/xml');
  if (x.querySelector('parsererror')) throw new Error('This file is not a GPX track.');
  const name = x.querySelector('trk > name, rte > name, metadata > name')?.textContent?.trim();
  const read = (sel) => [...x.querySelectorAll(sel)].map((p) => [+p.getAttribute('lon'), +p.getAttribute('lat')]).filter((p) => isFinite(p[0]) && isFinite(p[1]));
  let segs = [...x.querySelectorAll('trkseg')].map((s) => [...s.querySelectorAll('trkpt')].map((p) => [+p.getAttribute('lon'), +p.getAttribute('lat')])).filter((s) => s.length > 1);
  if (!segs.length) { const r = read('rtept'); if (r.length > 1) segs = [r]; }
  if (!segs.length) throw new Error('This GPX file has no track in it.');
  return { name, line: segs.flat() };
}
