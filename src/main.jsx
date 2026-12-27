import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import { app, nav, go, tab } from './store.js';
import { rec, resume } from './rec.js';
import { all, kv } from './db.js';
import { loadAll } from './data.js';
import { initMap, setStays, setDoc, map } from './map.js';
import { Icon } from './parts.jsx';
import { Explore, Track, Plan, TABS } from './views1.jsx';
import { Go, Trip, Logbook, Safety, Saved } from './views2.jsx';
import { km } from './pace.js';
const V = { explore: Explore, track: Track, plan: Plan, go: Go, trip: Trip, logbook: Logbook, safety: Safety, saved: Saved };
const T = [['explore', 'Explore', 'map'], ['saved', 'Saved', 'saved'], ['logbook', 'Logbook', 'log'], ['safety', 'Safety', 'safe']];
function App() {
  const n = nav.use(), s = app.use(), r = rec.use(), View = V[n.view] || Explore;
  const tabs = n.depth === 0 && T.some((t) => t[0] === n.view);
  useEffect(() => { const ctl = { explore: 74, track: 72, trip: 72, logbook: 8 }[n.view]; if (n.view !== 'go') document.documentElement.style.setProperty('--ctl', (ctl ?? 8) + 'px'); }, [n.view]);
  return <>
    <View key={n.view + (n.p.id || '')} {...n.p} />
    {tabs && <nav class="tabs" aria-label="Main">{T.map(([v, t, i]) => <button class={v === n.view ? 'on' : ''} aria-current={v === n.view ? 'page' : undefined} onClick={() => v !== n.view && tab(v)}><Icon n={i} w={v === n.view ? 2.4 : 1.8} />{t}</button>)}</nav>}
    {r.on && n.view !== 'go' && n.view !== 'safety' && <button class="recbar" style={{ bottom: `calc(${tabs ? TABS + 12 : 90}px + var(--b))` }} onClick={() => go('go')}><Icon n="dot" s={18} /><span style={{ flex: 1, textAlign: 'left' }}>{r.paused ? 'Paused' : 'Recording'}, {km(r.trip.dist)}</span>Open</button>}
    {s.toast && <div class="toast" role="status">{s.toast}</div>}
    {s.update && !r.on && <button class="toast" style={{ textAlign: 'left' }} onClick={() => { s.update.postMessage('go'); }}>A new version is ready. Tap to update.</button>}
  </>;
}
let started = false;
async function boot() {
  const sab = document.createElement('div'); sab.style.cssText = 'position:fixed;height:env(safe-area-inset-bottom,0px)'; document.body.append(sab);
  document.documentElement.style.setProperty('--sab', sab.offsetHeight); sab.remove();
  history.replaceState({ view: 'explore', p: {}, depth: 0 }, '');
  const [view, trips, routes, regions] = await Promise.all([kv.get('view'), all('trips'), all('routes'), all('regions')]).catch(() => [null, [], [], []]);
  app.set({ trips, routes, regions, first: !view });
  initMap(document.getElementById('map'), view).then(() => { const d = app.get().data; if (d) { setDoc(d, app.get().mode); setStays(d.stays); } });
  const on = await resume();
  render(<App />, document.getElementById('ui')); started = true;
  if (on) go('go');
  let stays = null;
  loadAll((d) => { app.set({ data: d, error: '' }); if (d.stays !== stays) { stays = d.stays; setStays(d.stays); } }).catch((e) => app.set({ error: navigator.onLine === false ? 'The first start needs the internet.' : /fetch|load failed/i.test(e.message) ? 'Check the internet connection.' : e.message }));
}
boot().catch((e) => { console.error(e); const b = document.querySelector('.boot'); if (b) { b.textContent = ''; const p = document.createElement('p'); p.style.cssText = 'max-width:300px;text-align:center;padding:16px'; p.textContent = `The app did not start: ${e?.message || e}. Close it, open it again, and send this text if it repeats.`; b.append(p); } });
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  let fresh = false;
  navigator.serviceWorker.register('sw.js').then((r) => {
    const ready = (w) => w && navigator.serviceWorker.controller && (app.set({ update: w }), !started && w.postMessage('go')); // a version that did not start replaces itself
    ready(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => w.state === 'installed' && ready(w)); });
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && r.update().catch(() => {}));
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (app.get().update && !fresh) { fresh = true; location.reload(); } });
}
if (location.hash === '#test') Object.assign(window, { __app: app, __rec: rec, __nav: nav, __map: () => map });
