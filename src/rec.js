// Position, trip recording and route following
import { store, app, toast } from './store.js';
import { put, all, kv } from './db.js';
import { dist, bearing, nearest, cumulative, pointAt, interp, gapSpans } from './geo.js';
import { heightAt } from './dem.js';
export const pos = store({ fix: null, error: '', heading: null, watching: false });
export const rec = store({ on: false, paused: false, trip: null, prog: null, speed: 0, alt: null, off: false, gap: false });

let watchId = null, demo = null, lock = null, users = 0;
export function watch() {
  users++;
  if (watchId !== null || demo) return;
  if (!navigator.geolocation) return pos.set({ error: 'This phone does not share its position with web apps.' });
  pos.set({ watching: true });
  watchId = navigator.geolocation.watchPosition(
    (p) => onFix({ at: [p.coords.longitude, p.coords.latitude], acc: p.coords.accuracy, alt: p.coords.altitude, speed: p.coords.speed, heading: p.coords.heading, t: p.timestamp || Date.now() }),
    (e) => pos.set({ error: e.code === 1 ? 'denied' : e.code === 2 ? 'No position yet. Go outside or near a window.' : 'Still looking for satellites.' }),
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 30000 }
  );
}
export function unwatch() {
  users = Math.max(0, users - 1);
  if (users || rec.get().on || watchId === null) return;
  navigator.geolocation.clearWatch(watchId); watchId = null; pos.set({ watching: false });
}
let compass = false;
export async function startCompass() {
  if (compass || !window.DeviceOrientationEvent) return;
  try {
    if (DeviceOrientationEvent.requestPermission && (await DeviceOrientationEvent.requestPermission()) !== 'granted') return;
    compass = true; let last = 0;
    addEventListener('deviceorientation', (e) => {
      const h = e.webkitCompassHeading; if (h == null || Date.now() - last < 150) return;
      last = Date.now(); pos.set({ heading: h });
    });
  } catch { /* the arrow then points where you are moving */ }
}
async function awake(on) {
  try {
    if (on && !lock && document.visibilityState === 'visible') { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => (lock = null)); }
    if (!on && lock) { await lock.release(); lock = null; }
  } catch { lock = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && rec.get().on) awake(true); else if (rec.get().on) save(); });

let audio;
// iPhone lets sound play later only if it was switched on by a tap
export function primeSound() { try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { /* no sound */ } }
function beep() {
  try {
    primeSound();
    [0, 0.25].forEach((d) => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.25, audio.currentTime + d); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d + 0.2); o.connect(g).connect(audio.destination); o.start(audio.currentTime + d); o.stop(audio.currentTime + d + 0.2); });
  } catch { /* sound is a bonus */ }
}

let lastPt = null, lastFix = null, ref = null, strikes = 0, chain = Promise.resolve(), saved = 0, route = null;
const MAXV = { walk: 7, ride: 25 };
function onFix(f) {
  pos.set({ fix: f, error: '' });
  if (rec.get().on) chain = chain.then(() => record(f)).catch((e) => console.error(e));
}
async function record(f) {
  const s = rec.get(); if (!s.on || !s.trip) return;
  const trip = s.trip;
  let alt = f.alt ?? null;
  try { alt = await heightAt(f.at[0], f.at[1]); } catch { /* no map tile here: use the GPS height */ }
  const patch = { alt };
  if (f.acc > 60) { rec.set({ ...patch, weak: true }); return; }
  patch.weak = false;
  if (route) {
    const n = nearest(route.line, route.cum, f.at, s.prog ? s.prog.along : null);
    // turned back before the far end of a there-and-back route: move to the way home
    if (route.ret) { const tot = route.cum.at(-1); trip.peak = Math.max(trip.peak || 0, n.along); if (n.along < tot / 2 && trip.peak < tot / 2 && n.along < trip.peak - 150) { n.along = tot - n.along; trip.peak = n.along; } }
    const hole = !!s.prog?.started && route.spans.some(([a, b]) => n.along > a - 80 && n.along < b + 80 && n.off < 600);
    const far = !hole && n.off > Math.max(45, f.acc * 1.5);
    strikes = far ? strikes + 1 : 0;
    const off = strikes >= 3 || (far && s.off);
    if (off && !s.off && s.prog?.started) beep();
    const started = s.prog?.started || !far;
    patch.off = off; if (started) trip.along = far && s.prog ? s.prog.along : n.along;
    patch.prog = { along: far && s.prog ? s.prog.along : n.along, off: n.off, to: n.point, brg: bearing(f.at, n.point), started, hole };
  }
  if (!s.paused) {
    if (!lastPt) { lastPt = { ...f, alt }; ref = alt; trip.pts.push([f.at[0], f.at[1], alt, f.t]); }
    else {
      const d = dist(lastPt.at, f.at), dt = (f.t - lastPt.t) / 1000;
      if (dt > 0 && d / dt < MAXV[trip.mode] * (f.demo ? 3 : 1)) {
        if (d >= Math.max(5, Math.min(20, f.acc * 0.5))) {
          trip.dist += d; if (d / dt > 0.25) trip.moving += dt;
          if (alt !== null) {
            if (ref === null) ref = alt;
            if (alt - ref >= 5) { trip.up += alt - ref; ref = alt; } else if (ref - alt >= 5) { trip.down += ref - alt; ref = alt; }
            trip.max = Math.max(trip.max ?? alt, alt); trip.min = Math.min(trip.min ?? alt, alt);
          }
          trip.pts.push([f.at[0], f.at[1], alt, f.t]);
          const v = d / dt; patch.speed = dt > 90 ? v : (s.speed || v) * 0.6 + v * 0.4;
          if (dt > 180 && !f.demo) patch.gap = true;
          lastPt = { ...f, alt };
        } else if (dt > 12) patch.speed = 0;
      } else if (dt > 90) lastPt = { ...f, alt };
    }
    if (f.speed != null && f.speed >= 0 && !f.demo) patch.speed = f.speed;
  }
  lastFix = f; trip.end = f.t;
  rec.set({ ...patch, trip: { ...trip } });
  if (Date.now() - saved > 8000) save();
}
export async function save() {
  const { trip, on, paused } = rec.get(); if (!trip) return;
  saved = Date.now();
  await put('trips', trip).catch(() => toast('The phone is out of space, the trip is not being saved.'));
  await kv.set('active', on ? { id: trip.id, paused } : null).catch(() => {});
}
function setRoute(r) { route = r ? { ...r, cum: cumulative(r.line) } : null; if (!route) return; route.spans = gapSpans(route.line, route.cum, r.gaps); const l = route.line, same = (a, b) => a[0] === b[0] && a[1] === b[1]; route.ret = l.length > 3 && same(l[0], l.at(-1)) && same(l[1], l.at(-2));  }
export const currentRoute = () => route;

export async function start({ track, line, prof, gaps, mode, due, name, isDemo }) {
  users++; // keeps GPS on while recording
  primeSound(); if (!isDemo) startCompass(); // both must happen inside the tap
  setRoute(line ? { line, prof, gaps } : null);
  lastPt = lastFix = ref = null; strikes = 0;
  const trip = { id: 'trip' + Date.now(), name: name || track?.name || (mode === 'ride' ? 'Free ride' : 'Free walk'), track: track?.id || null, mode, start: Date.now(), end: Date.now(), dist: 0, up: 0, down: 0, moving: 0, max: null, min: null, pts: [], due: due || null, demo: !!isDemo, route: line ? { line, prof, gaps } : null, done: false };
  rec.set({ on: true, paused: false, trip, prog: null, speed: 0, alt: null, off: false, gap: false, weak: false });
  await save();
  awake(true);
  if (isDemo) runDemo(trip); else { users--; watch(); }
}
function runDemo(trip) {
  const c = route.cum, end = c.at(-1), v = trip.mode === 'ride' ? 4.2 : 1.15;
  let d = 0, t = Date.now();
  demo = setInterval(() => {
    if (rec.get().paused) return;
    d = Math.min(end, d + v * 60); t += 60000;
    const p = pointAt(route.line, c, d), q = pointAt(route.line, c, Math.min(end, d + 25)), j = () => (Math.random() - 0.5) * 5e-5;
    const at = [p[0] + j(), p[1] + j()];
    pos.set({ heading: null });
    onFix({ at, acc: 5, alt: null, speed: v, heading: bearing(p, q), t, demo: true });
    if (d >= end) { clearInterval(demo); demo = 0; }
  }, 1000);
}
export function pause(on) { rec.set({ paused: on, speed: 0 }); if (!on) lastPt = null; save(); }
export function addTime(ms) { const t = rec.get().trip; rec.set({ trip: { ...t, due: (t.due || Date.now()) + ms } }); save(); }
export async function finish(keep) {
  await chain;
  const { trip } = rec.get();
  if (demo !== null) { clearInterval(demo); demo = null; }
  rec.set({ on: false, paused: false }); awake(false); unwatch(); users = Math.max(0, users);
  if (watchId === null) pos.set({ fix: trip.demo ? null : pos.get().fix });
  trip.done = true; delete trip.due;
  await put('trips', trip); await kv.set('active', null);
  setRoute(null);
  app.set({ trips: await all('trips') });
  rec.set({ trip: null, prog: null, off: false });
  return trip;
}
export async function resume() {
  const a = await kv.get('active').catch(() => null); if (!a) return false;
  const trip = (await all('trips')).find((t) => t.id === a.id); if (!trip || trip.done) { kv.set('active', null); return false; }
  setRoute(trip.route);
  const l = trip.pts.at(-1);
  lastPt = l && !trip.demo ? { at: [l[0], l[1]], alt: l[2], t: l[3], acc: 10 } : null; ref = l ? l[2] : null;
  rec.set({ on: true, paused: a.paused || trip.demo, trip, prog: trip.along != null ? { along: trip.along, off: 0, brg: 0, started: true } : null, speed: 0, off: false });
  if (!trip.demo) { watch(); awake(true); } else users++;
  return true;
}
export const progHeight = (along) => (route?.prof ? interp(route.prof.d, route.prof.e, along) : null);
