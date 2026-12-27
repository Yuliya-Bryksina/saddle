// The one map behind every screen: a topographic style drawn from OpenStreetMap tiles, terrain heights and DOC tracks
import * as ml from 'maplibre-gl';
import { source as dem } from './dem.js';
import { getTile, ZMAX } from './tiles.js';
export const C = { ink: '#14382D', walk: '#E65300', ride: '#1C5FA6', walkDark: '#A84200' };
const SEMI = ['MapSemi'], ITAL = ['MapItalic'], empty = { type: 'FeatureCollection', features: [] };
export let map;
ml.setWorkerUrl(new URL('maplibre-worker.js', document.baseURI).href);
ml.addProtocol('vec', async ({ url }) => { const [z, x, y] = url.slice(6).split('/'); return { data: (await getTile('vec', +z, +x, +y)).slice(0) }; });
dem.setupMaplibre(ml);
const halo = { 'text-halo-color': 'rgba(255,255,255,.92)', 'text-halo-width': 1.6 };
const name = ['coalesce', ['get', 'name:en'], ['get', 'name']];
const w = (...s) => ['interpolate', ['exponential', 1.5], ['zoom'], ...s];
const cls = (...k) => ['in', ['get', 'class'], ['literal', k]];
const L = (id, type, layer, extra) => ({ id, type, source: 'osm', 'source-layer': layer, ...extra });
function style() {
  return {
    version: 8,
    sources: {
      osm: { type: 'vector', tiles: ['vec://{z}/{x}/{y}'], maxzoom: ZMAX, attribution: '© OpenStreetMap, OpenMapTiles, OpenFreeMap' },
      dem: { type: 'raster-dem', tiles: [dem.sharedDemProtocolUrl], encoding: 'terrarium', tileSize: 256, maxzoom: ZMAX, attribution: 'Tracks: DOC, CC BY 4.0. Heights: Terrain Tiles, LINZ' },
      contours: { type: 'vector', tiles: [dem.contourProtocolUrl({ thresholds: { 10: [200, 1000], 11: [100, 500], 12: [50, 250], 13: [20, 100] }, elevationKey: 'ele', levelKey: 'level', contourLayer: 'c', overzoom: 0 })], maxzoom: 15 },
      doc: { type: 'geojson', data: empty }, dots: { type: 'geojson', data: empty }, stays: { type: 'geojson', data: empty },
      route: { type: 'geojson', data: empty }, done: { type: 'geojson', data: empty }, mark: { type: 'geojson', data: empty }, me: { type: 'geojson', data: empty }
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#F1EFD9' } },
      L('ice', 'fill', 'landcover', { filter: cls('ice'), paint: { 'fill-color': '#FAFCFD' } }),
      L('rock', 'fill', 'landcover', { filter: cls('rock', 'sand'), paint: { 'fill-color': ['match', ['get', 'class'], 'sand', '#F5E9C8', '#E7E4E1'] } }),
      L('grass', 'fill', 'landcover', { filter: cls('grass', 'farmland', 'wetland'), paint: { 'fill-color': ['match', ['get', 'class'], 'wetland', '#D3E5D2', '#E6ECCB'] } }),
      L('town', 'fill', 'landuse', { filter: cls('residential', 'suburb', 'neighbourhood', 'commercial', 'industrial', 'retail'), paint: { 'fill-color': '#E9E6E1' } }),
      L('wood', 'fill', 'landcover', { filter: cls('wood'), paint: { 'fill-color': '#C6DDAE' } }),
      { id: 'shade', type: 'hillshade', source: 'dem', paint: { 'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 5, 0.3, 10, 0.42, 15, 0.34], 'hillshade-shadow-color': '#3F4B55', 'hillshade-highlight-color': '#FFFFFF', 'hillshade-accent-color': '#5B6A63' } },
      L('water', 'fill', 'water', { paint: { 'fill-color': '#A9D3EA' } }),
      L('stream', 'line', 'waterway', { minzoom: 9, paint: { 'line-color': '#6FB0D6', 'line-width': w(9, 0.4, 13, 1.1, 16, 2.4) } }),
      L('park', 'line', 'park', { minzoom: 7, paint: { 'line-color': '#5C8F55', 'line-width': 1.2, 'line-opacity': 0.55, 'line-dasharray': [6, 3] } }),
      { id: 'contour', type: 'line', source: 'contours', 'source-layer': 'c', minzoom: 10.5, paint: { 'line-color': '#A8713A', 'line-opacity': ['match', ['get', 'level'], 1, 0.75, 0.42], 'line-width': ['match', ['get', 'level'], 1, 1.15, 0.6] } },
      L('building', 'fill', 'building', { minzoom: 14, paint: { 'fill-color': '#CFC8BE' } }),
      L('road-case', 'line', 'transportation', { minzoom: 8, filter: cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#8E8A80', 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 8, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 1.8, 0.4], 14, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 7, ['secondary', 'tertiary'], 5.4, 3.6], 17, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 18, 12]] } }),
      L('road', 'line', 'transportation', { minzoom: 8, filter: cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], '#FFE6A3', '#FFFFFF'], 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 8, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 1, 0.1], 14, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 5.4, ['secondary', 'tertiary'], 4, 2.4], 17, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 15.5, 10]] } }),
      L('rail', 'line', 'transportation', { minzoom: 10, filter: cls('rail'), paint: { 'line-color': '#6E6A63', 'line-width': 1.2, 'line-dasharray': [4, 2] } }),
      L('track', 'line', 'transportation', { minzoom: 11, filter: cls('track'), paint: { 'line-color': '#7A624B', 'line-width': w(11, 0.7, 16, 2.4), 'line-dasharray': [5, 2] } }),
      L('path', 'line', 'transportation', { minzoom: 11, filter: cls('path'), paint: { 'line-color': ['match', ['get', 'subclass'], 'cycleway', '#4A7FB8', '#5A4632'], 'line-width': w(11, 0.7, 16, 2.2), 'line-dasharray': [2.4, 1.6] } }),
      { id: 'doc', type: 'line', source: 'doc', minzoom: 8, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['match', ['get', 'mode'], 'ride', C.ride, C.walkDark], 'line-width': w(8, 1.1, 13, 2.4, 16, 3.4), 'line-opacity': 0.9 } },
      { id: 'dots', type: 'circle', source: 'dots', maxzoom: 10.5, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 1.7, 7, 3, 10, 5], 'circle-color': ['match', ['get', 'mode'], 'ride', C.ride, C.walk], 'circle-stroke-color': '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 5, 0.4, 9, 1.4] } },
      { id: 'route-side', type: 'line', source: 'route', filter: ['==', ['get', 'k'], 'side'], paint: { 'line-color': ['get', 'c'], 'line-width': 2.4, 'line-dasharray': [2, 1.6] } },
      { id: 'route-case', type: 'line', source: 'route', filter: ['==', ['get', 'k'], 'main'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': w(8, 5, 14, 9) } },
      { id: 'route-main', type: 'line', source: 'route', filter: ['==', ['get', 'k'], 'main'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': w(8, 3, 14, 5.5) } },
      { id: 'route-gap', type: 'line', source: 'route', filter: ['==', ['get', 'k'], 'gap'], paint: { 'line-color': '#fff', 'line-width': w(8, 3.4, 14, 6), 'line-dasharray': [1.1, 1.1] } },
      { id: 'done', type: 'line', source: 'done', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.ink, 'line-width': w(8, 3, 14, 4.5) } },
      { id: 'route-ends', type: 'circle', source: 'route', filter: ['in', ['get', 'k'], ['literal', ['start', 'end']]], paint: { 'circle-radius': 7, 'circle-color': ['match', ['get', 'k'], 'start', '#fff', ['get', 'c']], 'circle-stroke-color': ['match', ['get', 'k'], 'start', ['get', 'c'], '#fff'], 'circle-stroke-width': 3 } },
      { id: 'contour-label', type: 'symbol', source: 'contours', 'source-layer': 'c', minzoom: 12.5, filter: ['==', ['get', 'level'], 1], layout: { 'symbol-placement': 'line', 'text-field': ['to-string', ['get', 'ele']], 'text-font': SEMI, 'text-size': 10.5, 'symbol-spacing': 420 }, paint: { 'text-color': '#7E4E1E', 'text-halo-color': 'rgba(247,244,228,.95)', 'text-halo-width': 1.5 } },
      L('water-name', 'symbol', 'water_name', { minzoom: 8, layout: { 'text-field': name, 'text-font': ITAL, 'text-size': 13, 'text-max-width': 7 }, paint: { 'text-color': '#1A5276', ...halo } }),
      L('peak', 'symbol', 'mountain_peak', { minzoom: 9.5, layout: { 'text-field': ['concat', name, ['case', ['has', 'ele'], ['concat', '\n', ['to-string', ['get', 'ele']], ' m'], '']], 'text-font': SEMI, 'text-size': 12.5, 'text-max-width': 9, 'icon-image': 'peak', 'text-anchor': 'top', 'text-offset': [0, 0.5], 'text-optional': true, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 9] }, paint: { 'text-color': C.ink, ...halo } }),
      { id: 'stays', type: 'symbol', source: 'stays', minzoom: 9.5, layout: { 'icon-image': ['get', 'icon'], 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 9.5, 0.6, 13, 1], 'text-field': ['step', ['zoom'], '', 12, ['get', 'name']], 'text-font': SEMI, 'text-size': 12.5, 'text-anchor': 'top', 'text-offset': [0, 0.95], 'text-optional': true, 'text-max-width': 9 }, paint: { 'text-color': C.ink, ...halo } },
      L('place', 'symbol', 'place', { minzoom: 4, filter: cls('city', 'town', 'village', 'hamlet', 'suburb'), layout: { 'text-field': name, 'text-font': SEMI, 'text-size': ['interpolate', ['linear'], ['zoom'], 5, ['match', ['get', 'class'], 'city', 13, 10], 12, ['match', ['get', 'class'], 'city', 19, 'town', 16, 13]], 'symbol-sort-key': ['coalesce', ['get', 'rank'], 20], 'text-max-width': 8 }, paint: { 'text-color': '#2B2B28', ...halo } }),
      { id: 'mark', type: 'circle', source: 'mark', paint: { 'circle-radius': 8, 'circle-color': C.ink, 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } },
      { id: 'me-acc', type: 'fill', source: 'me', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#1F6FEB', 'fill-opacity': 0.13 } },
      { id: 'me', type: 'symbol', source: 'me', filter: ['==', ['geometry-type'], 'Point'], layout: { 'icon-image': ['get', 'icon'], 'icon-rotate': ['get', 'rot'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true } }
    ]
  };
}
function icon(size, draw) {
  const r = 3, c = document.createElement('canvas'); c.width = c.height = size * r;
  const g = c.getContext('2d'); g.scale(r, r); draw(g, size);
  return [g.getImageData(0, 0, size * r, size * r), { pixelRatio: r }];
}
function addIcons() {
  const add = (n, s, f) => map.hasImage(n) || map.addImage(n, ...icon(s, f));
  add('peak', 10, (g) => { g.fillStyle = C.ink; g.beginPath(); g.moveTo(5, 1.2); g.lineTo(9.4, 8.8); g.lineTo(0.6, 8.8); g.fill(); });
  const badge = (g, fill) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0.5, 0.5, 23, 23, 7); g.fill(); g.fillStyle = fill; g.beginPath(); g.roundRect(2, 2, 20, 20, 5.5); g.fill(); };
  add('hut', 24, (g) => { badge(g, C.ink); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(12, 6); g.lineTo(18.5, 11.6); g.lineTo(17, 11.6); g.lineTo(17, 17.5); g.lineTo(13.4, 17.5); g.lineTo(13.4, 13.4); g.lineTo(10.6, 13.4); g.lineTo(10.6, 17.5); g.lineTo(7, 17.5); g.lineTo(7, 11.6); g.lineTo(5.5, 11.6); g.fill(); });
  add('camp', 24, (g) => { badge(g, '#2F7D52'); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(12, 6); g.lineTo(18.6, 17.5); g.lineTo(13.6, 17.5); g.lineTo(12, 13.8); g.lineTo(10.4, 17.5); g.lineTo(5.4, 17.5); g.fill(); });
  const arrow = (c) => (g) => { g.shadowColor = 'rgba(20,56,45,.35)'; g.shadowBlur = 5; g.fillStyle = '#fff'; g.beginPath(); g.arc(24, 24, 18, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = c; g.beginPath(); g.moveTo(24, 11.5); g.lineTo(34, 33); g.lineTo(24, 28.4); g.lineTo(14, 33); g.fill(); };
  add('me-walk', 48, arrow(C.walk)); add('me-ride', 48, arrow(C.ride));
  add('me-dot', 30, (g) => { g.shadowColor = 'rgba(20,56,45,.35)'; g.shadowBlur = 5; g.fillStyle = '#fff'; g.beginPath(); g.arc(15, 15, 10.5, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = '#1F6FEB'; g.beginPath(); g.arc(15, 15, 7, 0, 7); g.fill(); });
}
export const NZ = [[166.2, -47.4], [178.8, -34.3]];
let ready;
export let broken = false;
export function initMap(el, view) {
  try { return makeMap(el, view); } catch (e) {
    // no WebGL: lists, profiles, recording and the forecast still work, so every map call becomes a no-op
    console.warn(e); broken = true; map = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : () => undefined) });
    return (ready = new Promise(() => {}));
  }
}
function makeMap(el, view) {
  map = new ml.Map({ container: el, style: style(), attributionControl: false, minZoom: 2.8, maxZoom: 17.5, maxBounds: [[135, -62], [210, -15]], pitchWithRotate: false, dragRotate: false, fadeDuration: 120, ...(view ? { center: view.c, zoom: view.z } : { bounds: NZ, fitBoundsOptions: { padding: { top: 90, left: 10, right: 10, bottom: innerHeight * 0.5 } } }) });
  map.touchPitch.disable();
  map.addControl(new ml.AttributionControl({ compact: true }), 'top-left');
  map.addControl(new ml.ScaleControl({ maxWidth: 90 }), 'top-left');
  map.on('styleimagemissing', () => addIcons());
  map.on('error', (e) => { if (!/tile|fetch|load/i.test(e.error?.message || '')) console.error(e.error); });
  return (ready = new Promise((ok) => map.once('load', () => { addIcons(); ok(map); setTimeout(() => el.querySelector('.maplibregl-ctrl-attrib.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show'), 6000); })));
}
const fc = (features) => ({ type: 'FeatureCollection', features });
const ls = (c, p) => ({ type: 'Feature', properties: p, geometry: { type: 'LineString', coordinates: c } });
const pt = (c, p) => ({ type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: c } });
export async function set(id, features) { await ready; map.getSource(id)?.setData(fc(features)); }
export async function show(ids, on) { await ready; for (const i of ids) map.setLayoutProperty(i, 'visibility', on ? 'visible' : 'none'); }
export function setDoc(data, mode) {
  if (!data) return;
  const list = data[mode], m = data.lines?.[mode] || {};
  set('dots', list.map((t) => pt(t.at, { id: t.id, mode })));
  set('doc', list.flatMap((t) => { const l = m[t.id.split(':')[1]]; return l ? [{ type: 'Feature', properties: { id: t.id, mode }, geometry: { type: 'MultiLineString', coordinates: l.c } }] : []; }));
}
export const setStays = (s) => set('stays', s.map((q, i) => pt(q.at, { i, name: q.name, icon: q.kind })));
export function setRoute(r, color = C.walk) {
  if (!r) return set('route', []);
  set('route', [...(r.side || []).map((l) => ls(l, { k: 'side', c: color })), ls(r.line, { k: 'main', c: color }), ...(r.gaps || []).map((l) => ls(l, { k: 'gap' })), ...(r.loop === true ? [] : [pt(r.line.at(-1), { k: 'end', c: color })]), pt(r.line[0], { k: 'start', c: color })]);
}
export const setDone = (lines) => set('done', lines.filter((l) => l.length > 1).map((l) => ls(l, {})));
export const setMark = (p) => set('mark', p ? [pt(p, {})] : []);
export function setMe(fix, heading, icon) {
  if (!fix) return set('me', []);
  const k = Math.cos((fix.at[1] * Math.PI) / 180), r = Math.min(400, fix.acc || 0) / 111320;
  const ring = Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * 2 * Math.PI; return [fix.at[0] + (Math.sin(a) * r) / k, fix.at[1] + Math.cos(a) * r]; });
  set('me', [...(r * 111320 > 12 ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }] : []), pt(fix.at, { icon: heading == null ? 'me-dot' : icon, rot: heading ?? 0 })]);
}
export async function fit(b, padding, opt = {}) { await ready; map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding, maxZoom: 15, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600, ...opt }); }
export { ready };
