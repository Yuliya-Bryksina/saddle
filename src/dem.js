// Heights. Reads terrain tiles without the canvas, because Safari may blur canvas pixels and that would corrupt them.
import mlcontour from 'maplibre-contour';
import { getTile, ZMAX } from './tiles.js';
import { cumulative, pointAt, smooth, climbOf } from './geo.js';
export async function decodePng(buf) {
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 60) return { width: 256, height: 256, data: new Float32Array(65536) };
  let p = 8, w, h, type, depth, inter; const parts = [];
  while (p < b.length) {
    const n = v.getUint32(p), t = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]);
    if (t === 'IHDR') { w = v.getUint32(p + 8); h = v.getUint32(p + 12); depth = b[p + 16]; type = b[p + 17]; inter = b[p + 20]; }
    else if (t === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + n));
    else if (t === 'IEND') break;
    p += n + 12;
  }
  if (depth !== 8 || inter || (type !== 2 && type !== 6)) throw new Error('Unexpected terrain tile');
  const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const c = type === 2 ? 3 : 4, row = w * c, out = new Float32Array(w * h);
  let prev = new Uint8Array(row), cur = new Uint8Array(row), q = 0, o = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[q++];
    for (let i = 0; i < row; i++) {
      const x = raw[q++], a = i >= c ? cur[i - c] : 0, u = prev[i];
      let r = x;
      if (f === 1) r = x + a; else if (f === 2) r = x + u; else if (f === 3) r = x + ((a + u) >> 1);
      else if (f === 4) { const d = i >= c ? prev[i - c] : 0, e = a + u - d, pa = Math.abs(e - a), pb = Math.abs(e - u), pc = Math.abs(e - d); r = x + (pa <= pb && pa <= pc ? a : pb <= pc ? u : d); }
      cur[i] = r;
    }
    for (let i = 0; i < row; i += c) out[o++] = Math.max(-50, cur[i] * 256 + cur[i + 1] + cur[i + 2] / 256 - 32768);
    [prev, cur] = [cur, prev];
  }
  return { width: w, height: h, data: out };
}
const pattern = 'dem/{z}/{x}/{y}';
export const source = new mlcontour.DemSource({ url: pattern, encoding: 'terrarium', maxzoom: ZMAX, worker: false, cacheSize: 60 });
const mgr = new mlcontour.LocalDemManager({
  demUrlPattern: pattern, cacheSize: 60, encoding: 'terrarium', maxzoom: ZMAX, timeoutMs: 40000,
  getTile: async (url) => { const [, z, x, y] = url.split('/'); return { data: new Blob([await getTile('dem', +z, +x, +y)]) }; },
  decodeImage: async (blob) => decodePng(await blob.arrayBuffer())
});
source.manager = mgr;
const tile = (z, x, y) => mgr.fetchAndParseTile(z, x, y, new AbortController());
export async function heightAt(lon, lat, z = ZMAX) {
  const n = 2 ** z, s = Math.sin((lat * Math.PI) / 180);
  const fx = ((lon + 180) / 360) * n, fy = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
  const tx = Math.floor(fx), ty = Math.floor(fy), t = await tile(z, tx, ty);
  const x = Math.max(0, Math.min(t.width - 1.001, (fx - tx) * t.width - 0.5)), y = Math.max(0, Math.min(t.height - 1.001, (fy - ty) * t.height - 0.5));
  const i = Math.floor(x), j = Math.floor(y), u = x - i, w = y - j, g = (a, b) => t.data[b * t.width + a];
  return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - w) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * w;
}
export async function profile(line) {
  const cum = cumulative(line), len = cum.at(-1), z = len < 14000 ? 14 : len < 60000 ? 13 : 12;
  const n = Math.max(24, Math.min(600, Math.round(len / (len < 14000 ? 20 : 40))));
  const d = Array.from({ length: n + 1 }, (_, i) => (len * i) / n);
  const raw = await Promise.all(d.map((q) => { const p = pointAt(line, cum, q); return heightAt(p[0], p[1], z); }));
  const e = smooth(raw, Math.max(1, Math.round(45 / (len / n))));
  const { up, down } = climbOf(e);
  let hi = 0, lo = 0; e.forEach((q, i) => { if (q > e[hi]) hi = i; if (q < e[lo]) lo = i; });
  return { d, e, up, down, max: e[hi], min: e[lo], maxAt: d[hi] };
}
