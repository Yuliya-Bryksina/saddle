import { build } from 'esbuild';
import fs from 'fs'; import crypto from 'crypto';
const out = 'dist'; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out + '/fonts', { recursive: true });
const v = JSON.parse(fs.readFileSync('package.json')).version;
const o = { bundle: true, minify: true, format: 'esm', target: ['safari16.4', 'chrome115'], jsx: 'automatic', jsxImportSource: 'preact', legalComments: 'none', define: { __VERSION__: JSON.stringify(v) } };
await build({ ...o, entryPoints: ['src/main.jsx'], outfile: out + '/app.js' });
await build({ ...o, entryPoints: ['node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs'], outfile: out + '/maplibre-worker.js' });
await build({ entryPoints: ['src/app.css'], outfile: out + '/app.css', minify: true });
for (const f of fs.readdirSync('public')) fs.copyFileSync('public/' + f, out + '/' + f);
fs.copyFileSync('node_modules/maplibre-gl/dist/maplibre-gl.css', out + '/maplibre-gl.css');
const B = 'node_modules/@fontsource/barlow/files/barlow-', S = 'node_modules/@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-';
// latin and latin-ext in one file are not on offer, so both are declared and the browser picks
let css = fs.readFileSync(out + '/app.css', 'utf8');
const ext = [];
for (const [src, w, st, name] of [[B, 400, 'normal', 'barlow-400'], [B, 500, 'normal', 'barlow-500'], [B, 600, 'normal', 'barlow-600'], [B, 700, 'normal', 'barlow-700'], [B, 500, 'italic', 'barlow-500i'], [S, 600, 'normal', 'barlow-s-600'], [S, 700, 'normal', 'barlow-s-700']]) {
  fs.copyFileSync(`${src}latin-${w}-${st}.woff2`, `${out}/fonts/${name}.woff2`);
  fs.copyFileSync(`${src}latin-ext-${w}-${st}.woff2`, `${out}/fonts/${name}x.woff2`);
}
css = css.replace(/@font-face\{([^}]*)\}/g, (m, b) => m + `@font-face{${b.replace('.woff2', 'x.woff2')};unicode-range:U+0100-02BA,U+1E00-1E9F}`);
fs.writeFileSync(out + '/app.css', css);
const files = []; const walk = (d) => fs.readdirSync(out + d).forEach((f) => (fs.statSync(out + d + '/' + f).isDirectory() ? walk(d + '/' + f) : files.push((d + '/' + f).slice(1))));
walk('');
const h = crypto.createHash('sha256'); files.sort().forEach((f) => h.update(f).update(fs.readFileSync(out + '/' + f)));
const list = files.map((f) => (f === 'index.html' ? './' : f));
fs.writeFileSync(out + '/sw.js', fs.readFileSync('src/sw.js', 'utf8').replace('__HASH__', 'saddle-' + h.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list)));
console.log(files.map((f) => `${f} ${(fs.statSync(out + '/' + f).size / 1024).toFixed(0)}k`).join('\n'));
