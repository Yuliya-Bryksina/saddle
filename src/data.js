// Tracks, huts and campsites from the Department of Conservation's public map service.
import { kv, get, put } from './db.js';
import { stitch } from './geo.js';
const S = 'https://services1.arcgis.com/3JjYDyG3oajxU6HO/ArcGIS/rest/services/';
async function query(layer, params, size = 1000) {
  const out = [];
  for (let off = 0; ; off += size) {
    const q = new URLSearchParams({ where: '1=1', outSR: '4326', f: 'geojson', orderByFields: 'OBJECTID', resultOffset: off, resultRecordCount: size, ...params });
    const r = await fetch(`${S}${layer}/FeatureServer/0/query?${q}`);
    if (!r.ok) throw new Error(`DOC map service answered ${r.status}`);
    const j = await r.json();
    if (j.error) throw new Error(j.error.message || 'DOC map service error');
    out.push(...j.features);
    if (!(j.exceededTransferLimit || j.properties?.exceededTransferLimit) || !j.features.length) return out;
  }
}
export const guid = (url) => { const m = /link\/([0-9a-f]{32})/i.exec(url || ''); return m && m[1].toLowerCase().replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5'); };
const LINES = { walk: 'DOC_WebsiteWalkingandTrampingLns_DTO', ride: 'DOC_WebsiteMountainBikingLns_DTO' };
const POINTS = { walk: ['DOC_Walking_Experiences', 'completionTime', 'walkingAndTrampingWebPage'], ride: ['DOC_Mountain_Bike_Tracks', 'bikingTime', 'mountainBikingTrackWebPage'] };
const coords = (g) => (!g ? [] : g.type === 'MultiLineString' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : []);

async function loadTracks(mode) {
  const [layer, time, page] = POINTS[mode];
  const fs = await query(layer, { outFields: `name,introduction,difficulty,${time},${page}`, geometryPrecision: 5 });
  const byId = new Map();
  for (const f of fs) {
    const p = f.properties, g = guid(p[page]);
    if (!g || !f.geometry || !p.name) continue;
    byId.set(g, { id: `${mode}:${g}`, mode, name: p.name.trim(), intro: p.introduction || '', diff: p.difficulty || '', time: p[time] || '', url: p[page], at: f.geometry.coordinates });
  }
  return [...byId.values()];
}
async function loadLines(mode) {
  const fs = await query(LINES[mode], { outFields: 'EPISERVERGUID,Shape__Length', maxAllowableOffset: 0.0003, geometryPrecision: 5 }, 500);
  const m = {};
  for (const f of fs) {
    const g = f.properties.EPISERVERGUID?.toLowerCase(); if (!g) continue;
    const e = (m[g] ??= { len: 0, c: [] });
    e.len += f.properties.Shape__Length || 0; e.c.push(...coords(f.geometry));
  }
  return m;
}
async function loadStays() {
  const f = 'TechObjectName,SubObjectType,CharValue2,CharValue3,CharValue4,CharValue7,CharValue11';
  const [h, c] = await Promise.all([query('DOC_Huts_Open_Data', { outFields: f, geometryPrecision: 5 }), query('DOC_Campsites_Open_Data', { outFields: f, geometryPrecision: 5 })]);
  const mk = (kind) => (x) => ({ kind, name: x.properties.TechObjectName, type: x.properties.SubObjectType || '', open: (x.properties.CharValue2 || '') === 'OPEN', has: x.properties.CharValue3 || '', beds: kind === 'hut' ? parseInt(x.properties.CharValue4) || 0 : 0, at: x.geometry?.coordinates });
  return [...h.map(mk('hut')), ...c.map(mk('camp'))].filter((q) => q.at && q.name);
}
const KEY = 'doc1';
export async function loadAll(onUpdate, force) {
  const have = await kv.get(KEY).catch(() => null);
  if (have) onUpdate(have);
  if (have && !force && Date.now() - have.t < 7 * 864e5) return have;
  const [walk, ride] = await Promise.all([loadTracks('walk'), loadTracks('ride')]);
  const d = { t: Date.now(), walk, ride, lines: have?.lines || null, stays: have?.stays || [] };
  onUpdate(d);
  const [lw, lr, stays] = await Promise.all([loadLines('walk'), loadLines('ride'), loadStays()]);
  d.lines = { walk: lw, ride: lr }; d.stays = stays;
  onUpdate({ ...d });
  await kv.set(KEY, d);
  return d;
}
export async function fullLine(track) {
  if (track.line) return { line: track.line, side: [], len: track.len, loop: track.loop };
  const have = await get('lines', track.id).catch(() => null);
  if (have) return have;
  const fs = await query(LINES[track.mode], { where: `EPISERVERGUID='${track.id.split(':')[1]}'`, outFields: 'EPISERVERGUID', geometryPrecision: 6 });
  const s = stitch(fs.flatMap((f) => coords(f.geometry)));
  if (s) put('lines', s, track.id).catch(() => {});
  return s;
}
const POP = {
  walk: ['tongariro alpine crossing', 'roys peak', 'hooker valley', 'abel tasman coast', 'routeburn track', 'milford track', 'kepler track', 'heaphy track', 'rakiura track', 'lake waikaremoana', 'tongariro northern circuit', 'paparoa track', 'kauaeranga kauri', 'cathedral cove', 'key summit', 'avalanche peak', 'mueller hut', 'rob roy', 'ben lomond', 'taranaki falls', 'tama lakes', 'isthmus peak', 'putangirua pinnacles', 'mt holdsworth - jumbo', 'sealy tarns', 'devils punchbowl', 'pouakai crossing', 'mt robert', 'cape kidnappers', 'mount fyffe', 'mt fyffe'],
  ride: ['remutaka rail trail', 'timber trail', 'old coach road', 'queen charlotte', 'heaphy', 'old ghost', 'paparoa', '42 traverse', 'moerangi', 'mangapurua', 'st james', 'fishers', 'kaiteriteri', 'alps 2 ocean', 'waikaremoana', 'whirinaki']
};
// for each well-known name the closest match, so Kepler Track does not bring every short walk along it
export const popular = (list, mode) => POP[mode].map((p) => list.filter((t) => t.name.toLowerCase().includes(p)).sort((a, b) => a.name.length - b.name.length)[0]).filter((t, i, a) => t && a.indexOf(t) === i);
// hours in DOC's own wording, for example '4 hr 30 min walk' or '11 - 12 hr return'
export function docHours(text) {
  const s = (text || '').toLowerCase(); if (!s || /day|night/.test(s)) return null;
  const m = /(\d+(?:\.\d+)?)\s*(?:(?:-|–|to)\s*\d+(?:\.\d+)?\s*)?(h(?:ou)?rs?|min)[a-z]*\s*(?:(\d+)\s*min)?/.exec(s); if (!m) return null;
  const range = /^\d+(?:\.\d+)?\s*(?:-|–|to)/.test(m[0]);
  return { h: m[2] === 'min' ? m[1] / 60 : +m[1] + (m[3] && !range ? m[3] / 60 : 0), ret: /return/.test(s) };
}
