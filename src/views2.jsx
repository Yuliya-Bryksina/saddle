import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { app, go, back, tab, toast, nav } from './store.js';
import { pos, rec, watch, unwatch, startCompass, pause, finish, addTime, currentRoute, progHeight } from './rec.js';
import * as M from './map.js';
import { Icon, Round, Profile, Fact, Ask, Sheet, Thumb } from './parts.jsx';
import { bbox, dist, bearing, nztm, toGpx, fromGpx, nearest, cumulative, interp, climbOf, smooth, lengthOf } from './geo.js';
import { timeline, hm, clock, km, mt } from './pace.js';
import { dropRegion } from './tiles.js';
import { all, put, del, kv } from './db.js';
import { loadAll } from './data.js';
import { colorOf, Head, Denied, mb, TABS } from './views1.jsx';

const hourOf = (t) => { const d = new Date(t); return d.getHours() + d.getMinutes() / 60; };
const compass = (b) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(b / 45) % 8];

export function Go() {
  const s = rec.use(), p = pos.use(), a = app.use();
  const [follow, setFollow] = useState(true), [ask, setAsk] = useState(false), [pocket, setPocket] = useState(false), [ph, setPh] = useState(280), panel = useRef(), zoomed = useRef(false);
  const trip = s.trip, r = currentRoute(), ride = trip?.mode === 'ride', color = colorOf(trip?.mode);
  const huts = useMemo(() => { if (!r) return []; const b = bbox([r.line]); return (a.data?.stays || []).filter((q) => q.at[0] > b[0] - 0.01 && q.at[0] < b[2] + 0.01 && q.at[1] > b[1] - 0.01 && q.at[1] < b[3] + 0.01).map((q) => ({ ...q, n: nearest(r.line, r.cum, q.at) })).filter((q) => q.n.off < 200).sort((x, y) => x.n.along - y.n.along); }, [r, a.data]);
  const tl = useMemo(() => (r?.prof ? timeline(r.prof, trip.mode) : null), [r]);
  useEffect(() => { M.show(['dots'], false); M.show(['doc'], false); if (r) M.setRoute(r, color); const f = () => setFollow(false); M.ready.then(() => M.map.on('dragstart', f)); return () => { M.map?.off('dragstart', f); M.setRoute(null); M.setDone([]); M.show(['doc', 'dots'], true); }; }, []);
  useEffect(() => { if (panel.current) setPh(panel.current.offsetHeight); });
  useEffect(() => { document.documentElement.style.setProperty('--ctl', innerHeight - ph - 80 + 'px'); }, [ph]);
  useEffect(() => { if (r) M.ready.then(() => { if (!zoomed.current) M.fit(bbox([r.line]), { top: 130, left: 40, right: 60, bottom: ph + 30 }); }); }, [r]);
  useEffect(() => {
    if (!p.fix) return;
    const head = p.heading ?? (s.speed > 0.6 ? p.fix.heading : null);
    M.setMe(p.fix, head, ride ? 'me-ride' : 'me-walk');
    if (follow) { M.map.easeTo({ center: p.fix.at, zoom: zoomed.current ? M.map.getZoom() : 15, padding: { top: 100, bottom: ph, left: 0, right: 0 }, duration: 700, easing: (t) => t }); zoomed.current = true; }
  }, [p.fix, p.heading, follow]);
  useEffect(() => { if (trip) M.setDone([trip.pts]); }, [trip?.pts.length]);
  if (!trip) return <Gone />;
  const along = s.prog?.along ?? 0, left = r ? Math.max(0, r.cum.at(-1) - along) : null, started = s.prog?.started;
  const toStart = r && p.fix && !started ? dist(p.fix.at, r.line[0]) : null;
  let eta = null;
  if (tl && p.fix) { const used = interp(r.prof.d, tl, along), k = along > 800 && trip.moving > 300 ? Math.max(0.6, Math.min(2.2, trip.moving / 3600 / used)) : 1; eta = p.fix.t + (tl.at(-1) - used) * k * 36e5; }
  const card = (() => {
    if (p.error === 'denied') return ['loc', 'Location is off', 'Turn it on in Settings to be guided', 0];
    if (!p.fix) return ['loc', 'Looking for your position', p.error || 'Stay outside with a clear view of the sky', 0];
    if (s.paused) return ['minus', 'Paused', 'Nothing is being recorded', 0];
    if (!r) return ['up', ride ? 'Free ride' : 'Free walk', `Recording for ${hm((trip.end - trip.start) / 36e5)}`, p.heading != null ? 0 : 0];
    if (!started) return ['up', 'Go to the start', `${km(toStart)} to the ${compass(bearing(p.fix.at, r.line[0]))} in a straight line`, bearing(p.fix.at, r.line[0]) - (p.heading ?? 0)];
    if (s.off) return ['up', 'You are off the track', `It is ${km(Math.max(10, s.prog.off))} to the ${compass(s.prog.brg)}`, s.prog.brg - (p.heading ?? 0)];
    if (s.prog.hole) return ['warn', 'No mapped line here', 'Follow the markers on the ground', 0];
    if (left < 40) return ['flag', 'You made it', 'Tap Finish to save the trip', 0];
    const next = huts.find((h) => h.n.along > along + 60), z0 = progHeight(along), look = Math.min(ride ? 2000 : 1000, left), z1 = progHeight(along + look);
    const line = z0 === null ? '' : z1 - z0 > look * 0.05 ? `Up ${Math.round(z1 - z0)} m in the next ${km(look)}` : z0 - z1 > look * 0.05 ? `Down ${Math.round(z0 - z1)} m in the next ${km(look)}` : `Little climbing for the next ${km(look)}`;
    if (next) return ['up', next.name, `${km(next.n.along - along)} ahead. ${line}`, 0];
    return [ride ? 'mtn' : 'up', line || 'Follow the track', `${km(left)} to the finish`, 0];
  })();
  const alt = s.alt ?? p.fix?.alt;
  const end = async (keep) => { const t = await finish(); if (keep) go('trip', { id: t.id, fresh: true }, true); else { await del('trips', t.id); app.set({ trips: await all('trips') }); tab('explore'); } };
  return <div class={trip.mode}>
    <div class="hud">
      <div class={`card ${s.off && started && !s.paused ? 'off' : ''}`} role="status"><Icon n={card[0] === 'flag' ? 'check' : card[0]} s={38} w={2.6} style={{ transform: `rotate(${card[3]}deg)`, transition: 'transform .3s' }} /><div style={{ minWidth: 0 }}><b>{card[1]}</b><span>{card[2]}</span></div></div>
      {trip.demo && <span class="pill"><i class="bad" />Demo, a minute passes each second</span>}
      {!trip.demo && p.fix && <span class="pill"><i class={s.weak ? 'bad' : ''} />{s.weak ? `Weak GPS, within ${Math.round(p.fix.acc)} m` : `GPS within ${Math.round(p.fix.acc)} m`}</span>}
      {s.gap && <button class="pill" style={{ textAlign: 'left' }} onClick={() => rec.set({ gap: false })}><i class="bad" />The phone was locked, so part of the line is straight. Use pocket mode instead.</button>}
      {p.error === 'denied' && <Denied />}
    </div>
    <div class="side" style={{ bottom: ph + 14 + 'px' }}>
      <Round n="pocket" label="Pocket mode" onClick={() => setPocket(true)} />
      <Round n="loc" label="Centre on me" on={follow} onClick={() => { startCompass(); setFollow(true); if (p.fix) M.map.easeTo({ center: p.fix.at, zoom: Math.max(14, M.map.getZoom()) }); }} />
    </div>
    <div class="panel" ref={panel}>
      {ride ? <div class="between" style={{ alignItems: 'flex-end' }}><div class="row" style={{ alignItems: 'baseline', gap: '8px' }}><span class="speed">{Math.round((s.paused ? 0 : s.speed) * 3.6)}</span><span class="sec" style={{ fontSize: '20px', fontWeight: 600 }}>km/h</span></div><div class="fact" style={{ alignItems: 'flex-end' }}><b style={{ fontSize: '32px', lineHeight: '36px' }}>{km(r && started ? left : trip.dist)}</b><span>{r && started ? 'to the finish' : 'ridden'}</span></div></div>
        : <div class="facts three big"><Fact v={alt != null ? mt(alt) : '–'} k="Above sea level" /><Fact v={km(trip.dist)} k="Walked" />{r ? <Fact v={started ? km(left) : km(r.cum.at(-1))} k="To the finish" /> : <Fact v={mt(trip.up)} k="Climbed" />}</div>}
      {ride && <div class="facts"><Fact v={alt != null ? mt(alt) : '–'} k="Altitude" /><Fact v={km(trip.dist)} k="Ridden" /><Fact v={mt(trip.up)} k="Climbed" /><Fact v={hm(trip.moving / 3600)} k="Moving" /></div>}
      {r?.prof && <Profile prof={r.prof} h={ride ? 66 : 58} color={color} tint={ride ? '#DCE8F5' : '#FBE3D4'} done={along} label="Your progress on the elevation profile" />}
      {r && <div class="between sm"><span>Climbed <b>{mt(trip.up)}</b></span>{eta && started && left > 40 && <span>Finish about <b>{clock(hourOf(eta))}</b></span>}</div>}
      <div class="row" style={{ gap: '10px' }}><button class="btn line" onClick={() => pause(!s.paused)}>{s.paused ? 'Resume' : 'Pause'}</button><button class="btn ink" onClick={() => setAsk(true)}>Finish</button><button class="btn red" style={{ flex: 'none', width: '84px' }} onClick={() => go('safety')}>SOS</button></div>
    </div>
    {ask && <Ask title="Finish this trip?" text={trip.pts.length < 2 ? 'Nothing has been recorded yet.' : `${km(trip.dist)} in ${hm((trip.end - trip.start) / 36e5)}.`} onClose={() => setAsk(false)} actions={[...(trip.pts.length > 1 ? [{ t: 'Save to logbook', kind: 'main', do: () => end(true) }] : []), { t: 'Delete it', do: () => end(false) }, { t: 'Keep going', kind: 'soft', do: () => setAsk(false) }]} />}
    {pocket && <Pocket s={s} trip={trip} left={r && started ? left : null} onExit={() => setPocket(false)} />}
  </div>;
}
function Gone() { useEffect(() => { if (nav.get().view === 'go') tab('explore'); }, []); return null; }
function Pocket({ s, trip, left, onExit }) {
  const [go, setGo] = useState(false), t = useRef();
  const down = () => { setGo(true); t.current = setTimeout(onExit, 1000); }, up = () => { setGo(false); clearTimeout(t.current); };
  return <div class="pocket" onClick={(e) => e.stopPropagation()}>
    <div><div class="num">{km(trip.dist)}</div>{left !== null && <p>{km(left)} to go</p>}</div>
    {s.off && <p class="off">You are off the track</p>}
    <p style={{ maxWidth: '290px' }}>Put the phone away like this. The screen must stay on, because an iPhone stops web apps when it locks.</p>
    <button class={`hold ${go ? 'go' : ''}`} onPointerDown={down} onPointerUp={up} onPointerCancel={up} onPointerLeave={up} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onExit()}><i /><span>Hold to unlock</span></button>
  </div>;
}

export async function shareFile(name, text) {
  const f = new File([text], name, { type: 'application/gpx+xml' });
  try {
    if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f] });
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } catch (e) { if (e.name !== 'AbortError') toast('Sharing did not work.'); }
}
const when = (t) => new Intl.DateTimeFormat('en-NZ', { weekday: 'long', day: 'numeric', month: 'long' }).format(t.start) + `, ${clock(hourOf(t.start))} to ${clock(hourOf(t.end))}`;
export function tripProfile(t) {
  const pts = t.pts.filter((p) => p[2] != null); if (pts.length < 8) return null;
  const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + dist(pts[i - 1], pts[i])); if (d.at(-1) < 100) return null;
  const n = Math.min(300, pts.length), D = Array.from({ length: n }, (_, i) => (d.at(-1) * i) / (n - 1)), raw = pts.map((p) => p[2]), e = smooth(D.map((q) => interp(d, raw, q)), 2);
  return { d: D, e, max: Math.max(...e), min: Math.min(...e) };
}
export function Trip({ id, fresh }) {
  const s = app.use(), t = s.trips.find((q) => q.id === id), [h, setH] = useState(0), [ask, setAsk] = useState(false), [name, setName] = useState(t?.name || '');
  const prof = useMemo(() => t && tripProfile(t), [id]);
  useEffect(() => { if (!t) return; M.show(['dots', 'doc'], false); M.setMe(null); if (t.pts.length > 1) { M.setRoute({ line: t.pts.map((p) => [p[0], p[1]]) }, M.C.ink); M.fit(bbox([t.pts]), { top: 90, left: 40, right: 40, bottom: innerHeight * 0.62 + 20 }); } return () => { M.setRoute(null); M.show(['dots', 'doc'], true); }; }, [id]);
  if (!t) return <Gone />;
  const upd = async (p) => { const n = { ...t, ...p }; await put('trips', n); app.set({ trips: await all('trips') }); };
  const pace = t.dist > 100 && t.moving ? (t.mode === 'ride' ? `${(t.dist / t.moving * 3.6).toFixed(1)} km/h` : `${Math.round(t.moving / 60 / (t.dist / 1000))} min/km`) : '–';
  return <div class={t.mode}>
    <div class="top"><Round n={fresh ? 'x' : 'back'} label="Close" onClick={() => (fresh ? tab('logbook') : back())} /><Round n="share" label="Share as a GPX file" onClick={() => shareFile(`${t.name.replace(/[^\p{L}\d ]+/gu, ' ').trim()}.gpx`, toGpx(t.name, t.pts))} /></div>
    <Sheet snaps={[0.3, 0.62, 0.9]} start={1} onSnap={setH} label="Trip">
      <div class="scroll stack" style={{ paddingBottom: '18px' }}>
        <div><h1>{t.name}</h1><p class="sec">{when(t)}{t.demo && '. Demo, not in your totals.'}</p></div>
        <div class="facts three"><Fact v={km(t.dist)} k="Distance" /><Fact v={hm(t.moving / 3600)} k="Moving" /><Fact v={pace} k={t.mode === 'ride' ? 'Average speed' : 'Pace'} /><Fact v={mt(t.up)} k="Climbed" /><Fact v={mt(t.down)} k="Descended" /><Fact v={t.max != null ? mt(t.max) : '–'} k="High point" /></div>
        {prof && <Profile prof={prof} h={80} color="#14382D" tint="#D9E6DD" />}
        <div class="col" style={{ gap: '10px' }}><h2>How was the track?</h2><div class="row" style={{ gap: '8px' }}>{['Good', 'Muddy', 'Icy', 'Damaged'].map((c) => <button class="chip" style={{ flex: 1, padding: 0 }} aria-pressed={t.cond === c} onClick={() => upd({ cond: t.cond === c ? null : c })}>{c}</button>)}</div></div>
        <label class="field">Name<input value={name} maxLength={80} onInput={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== t.name && upd({ name: name.trim() })} /></label>
        <label class="field">Notes<input value={t.note || ''} maxLength={300} placeholder="Only on this phone" onChange={(e) => upd({ note: e.target.value })} /></label>
        <button class="btn soft warn" style={{ flex: 'none' }} onClick={() => setAsk(true)}><Icon n="trash" s={20} />Delete trip</button>
      </div>
      {fresh && <div class="foot"><button class="btn main" onClick={() => tab('logbook')}>Done</button></div>}
    </Sheet>
    {ask && <Ask title="Delete this trip?" text="It can’t be brought back." onClose={() => setAsk(false)} actions={[{ t: 'Delete', kind: 'red', do: async () => { await del('trips', id); const trips = await all('trips'); fresh ? tab('logbook') : back(); app.set({ trips }); } }, { t: 'Keep it', do: () => setAsk(false) }]} />}
  </div>;
}

export function Logbook() {
  const s = app.use(), trips = s.trips.filter((t) => t.done).sort((a, b) => b.start - a.start), real = trips.filter((t) => !t.demo);
  const sum = (k) => real.reduce((q, t) => q + (t[k] || 0), 0), walks = real.filter((t) => t.mode === 'walk').length, rides = real.length - walks;
  useEffect(() => {
    const L = trips.filter((t) => t.pts.length > 1);
    M.show(['doc', 'stays'], false); M.setRoute(null); M.setMe(null); M.setDone(L.map((t) => t.pts));
    M.set('dots', L.map((t) => ({ type: 'Feature', properties: { id: t.id, mode: t.mode }, geometry: { type: 'Point', coordinates: t.pts[0].slice(0, 2) } })));
    M.fit([166.2, -47.4, 178.8, -34.3], { top: 90, bottom: innerHeight * 0.5 + 10, left: 10, right: 10 });
    return () => { M.setDone([]); M.show(['doc', 'stays'], true); M.setDoc(app.get().data, app.get().mode); };
  }, [trips.length]);
  return <Sheet snaps={[TABS + 100, 0.5, 0.88]} start={1} label="Logbook">
    <div class="scroll withtabs">
      <div class="between" style={{ marginBottom: '14px', alignItems: 'flex-start' }}><h1>Where you’ve been</h1></div>
      {real.length > 0 && <div class="facts three" style={{ marginBottom: '16px' }}><Fact v={km(sum('dist'))} k="Distance" /><Fact v={mt(sum('up'))} k="Climbed" /><Fact v={hm(sum('moving') / 3600)} k={[walks && `${walks} ${walks === 1 ? 'walk' : 'walks'}`, rides && `${rides} ${rides === 1 ? 'ride' : 'rides'}`].filter(Boolean).join(', ')} /></div>}
      {!trips.length && <div class="stack"><p>Your trips will appear here with distance, climb and a profile. They stay on this phone.</p><button class="btn ink" style={{ flex: 'none' }} onClick={() => tab('explore')}>Choose a track</button></div>}
      {trips.map((t) => <button class="item" onClick={() => go('trip', { id: t.id })}><Thumb lines={t.pts.length > 1 ? [t.pts] : null} color={colorOf(t.mode)} /><span><b>{t.name}</b><span class="sec sm">{new Intl.DateTimeFormat('en-NZ', { day: 'numeric', month: 'long' }).format(t.start)}, {km(t.dist)}, {hm(t.moving / 3600)}</span>{t.demo && <span class="sec sm">Demo</span>}</span></button>)}
      <div style={{ height: '16px' }} />
    </div>
  </Sheet>;
}

export function Safety() {
  const p = pos.use(), s = rec.use(), [who, setWho] = useState({ name: '', tel: '' }), [edit, setEdit] = useState(false), [, tick] = useState(0);
  useEffect(() => { watch(); kv.get('contact').then((c) => (c ? setWho(c) : setEdit(true))); const t = setInterval(() => tick((n) => n + 1), 30000); return () => { unwatch(); clearInterval(t); }; }, []);
  const f = p.fix, g = f && nztm(f.at[0], f.at[1]), sp = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const trip = s.trip, due = trip?.due, left = due ? due - Date.now() : 0, tot = due ? due - trip.start : 1;
  const alt = s.alt ?? f?.alt, old = f && !f.demo ? Math.round((Date.now() - f.t) / 60000) : 0;
  const msg = () => `${f.demo ? 'TEST MESSAGE. ' : ''}My position: ${f.at[1].toFixed(5)}, ${f.at[0].toFixed(5)} (NZTM E ${sp(g[0])} N ${sp(g[1])}), within ${Math.round(f.acc)} m, at ${clock(hourOf(Date.now()))}. https://maps.google.com/?q=${f.at[1].toFixed(5)},${f.at[0].toFixed(5)}`;
  const copy = async () => { try { await navigator.clipboard.writeText(msg()); toast('Copied.'); } catch { toast('Copying is not allowed here.'); } };
  const inStack = nav.get().depth > 0;
  return <div class="page" style={{ zIndex: inStack ? 8 : 5 }}>
    {inStack ? <Head t="Safety" /> : <div class="head plain"><h1>Safety</h1></div>}
    <div class={`scroll stack ${inStack ? '' : 'withtabs'}`} style={{ paddingTop: '6px' }}>
      {due && <div class="col" style={{ gap: '10px' }}>
        <h2>{left > 0 ? `Be back by ${clock(hourOf(due))}` : `You were due at ${clock(hourOf(due))}`}</h2>
        <div class="bar"><div style={{ width: `${Math.max(3, Math.min(100, (1 - left / tot) * 100))}%`, background: left > 0 ? undefined : 'var(--warn)' }} /></div>
        <div class="between sm"><span>{left > 0 ? `${hm(left / 36e5)} left` : `${hm(-left / 36e5)} late. Tell someone you are fine.`}</span></div>
        <div class="row" style={{ gap: '10px' }}><button class="btn line" onClick={() => addTime(36e5)}>Add an hour</button>{who.tel && f && <a class="btn ok" href={`sms:${who.tel}&body=${encodeURIComponent(`I'm fine. ${msg()}`)}`}>Text {who.name || 'them'}</a>}</div>
      </div>}
      <section class="box stack" style={{ gap: '12px' }}>
        <h2>Where you are now</h2>
        {p.error === 'denied' ? <Denied /> : !f ? <div class="row sec"><span class="spin" />{p.error || 'Looking for your position'}</div> : <>
          <div class="grid"><span class="sec">NZTM grid</span><span class="num" style={{ fontSize: '21px' }}>E {sp(g[0])}<br />N {sp(g[1])}</span><span class="sec">Lat, long</span><span class="num">{f.at[1].toFixed(5)}, {f.at[0].toFixed(5)}</span>{alt != null && <><span class="sec">Altitude</span><span class="num">{mt(alt)}</span></>}<span class="sec">Accuracy</span><span class="num">within {Math.round(f.acc)} m{old > 1 ? `, ${old} min ago` : ''}</span></div>
          <div class="row" style={{ gap: '10px' }}><button class="btn" onClick={copy}>Copy</button><button class="btn" onClick={() => (navigator.share ? navigator.share({ text: msg() }).catch(() => {}) : copy())}><Icon n="share" s={20} />Send</button></div>
        </>}
      </section>
      <div class="col" style={{ gap: '10px' }}>
        <a class="btn red" style={{ minHeight: '66px', fontSize: '23px', flex: 'none' }} href="tel:111"><Icon n="phone" s={26} />Call 111</a>
        <p>Ask for Police and read out the grid. <b style={{ fontWeight: 700 }}>No signal? Set off your distress beacon.</b> This app can’t replace one.</p>
      </div>
      <div class="note hot"><Icon n="info" /><span>In this test version nobody is alerted by itself if you are late. Send your plan to someone before you leave.</span></div>
      <div class="col" style={{ gap: '10px', paddingBottom: '18px' }}>
        <div class="between"><h2>Your contact</h2>{!edit && <button class="chip" onClick={() => setEdit(true)}>Change</button>}</div>
        {edit ? <><label class="field">Name<input value={who.name} autocomplete="off" onInput={(e) => setWho({ ...who, name: e.target.value })} /></label><label class="field">Phone<input type="tel" value={who.tel} autocomplete="off" onInput={(e) => setWho({ ...who, tel: e.target.value.replace(/[^\d+]/g, '') })} /></label><button class="btn ink" style={{ flex: 'none' }} onClick={() => { kv.set('contact', who); setEdit(false); toast('Saved on this phone only.'); }}>Save</button></> : <p>{who.name || 'No name'}{who.tel && `, ${who.tel}`}</p>}
      </div>
    </div>
  </div>;
}

export function Saved() {
  const s = app.use(), [use, setUse] = useState(null), [ask, setAsk] = useState(null), file = useRef(), inStack = nav.get().depth > 0;
  useEffect(() => { navigator.storage?.estimate?.().then((e) => setUse(e.usage)); }, [s.regions]);
  const add = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const g = fromGpx(await f.text()), len = lengthOf(g.line); if (len < 50) throw new Error('The track in this file is too short.');
      const r = { id: 'own:' + Date.now(), own: true, mode: app.get().mode, name: g.name || f.name.replace(/\.gpx$/i, ''), intro: '', diff: '', time: '', at: g.line[0], line: g.line, len, loop: dist(g.line[0], g.line.at(-1)) < 80 };
      await put('routes', r); app.set({ routes: await all('routes') }); go('track', { id: r.id });
    } catch (x) { toast(x.message); }
  };
  const refresh = async () => { toast('Updating the track list.'); try { await loadAll((d) => app.set({ data: d }), true); toast('The track list is up to date.'); } catch { toast('The update did not load. The old list still works.'); } };
  return <div class="page">
    {inStack ? <Head t="Saved" /> : <div class="head plain"><h1>Saved</h1></div>}
    <div class={`scroll stack ${inStack ? '' : 'withtabs'}`} style={{ paddingTop: '6px' }}>
      <div class="col" style={{ gap: '4px' }}><h2>Maps that work without signal</h2><p class="sec sm">{use ? `The app uses ${mb(use)} on this phone.` : ''}</p></div>
      <div class="col">
        {s.saving && <div class="todo"><span class="spin" /><span style={{ flex: 1 }}>Saving, {Math.round(s.saving.part * 100)}%</span><button class="chip" onClick={s.saving.stop}>Stop</button></div>}
        {s.regions.map((r) => <div class="todo"><button style={{ flex: 1, textAlign: 'left', minHeight: '48px' }} onClick={() => go('track', { id: r.id })}><b style={{ fontWeight: 600 }}>{r.name}</b><br /><span class="sec sm">{mb(r.bytes)}, saved {new Intl.DateTimeFormat('en-NZ', { day: 'numeric', month: 'long' }).format(r.t)}</span></button><button aria-label={`Delete the map of ${r.name}`} style={{ width: '44px', height: '44px', display: 'grid', placeItems: 'center' }} onClick={() => setAsk({ title: 'Delete this map?', text: `${r.name} will need signal again.`, run: async () => { await dropRegion(r.id); app.set({ regions: await all('regions') }); } })}><Icon n="trash" s={22} /></button></div>)}
        {!s.regions.length && !s.saving && <p style={{ borderTop: '1px solid var(--line)', padding: '12px 0' }}>Open a track and tap Save map. The map, contours and huts around it are then on your phone.</p>}
      </div>
      <div class="col">
        <h2 style={{ marginBottom: '8px' }}>Your own routes</h2>
        {s.routes.map((r) => <div class="todo"><button style={{ flex: 1, textAlign: 'left', minHeight: '48px' }} onClick={() => go('track', { id: r.id })}><b style={{ fontWeight: 600 }}>{r.name}</b><br /><span class="sec sm">{km(r.len)}</span></button><button aria-label={`Delete ${r.name}`} style={{ width: '44px', height: '44px', display: 'grid', placeItems: 'center' }} onClick={() => setAsk({ title: 'Delete this route?', text: r.name, run: async () => { await del('routes', r.id); app.set({ routes: await all('routes') }); } })}><Icon n="trash" s={22} /></button></div>)}
        <input type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" ref={file} onChange={add} hidden />
        <button class="btn line" style={{ flex: 'none', marginTop: '10px' }} onClick={() => file.current.click()}><Icon n="plus" s={20} />Add a GPX file</button>
      </div>
      <div class="col" style={{ paddingBottom: '18px' }}>
        <h2 style={{ marginBottom: '8px' }}>About this test version</h2>
        <button class="todo" onClick={refresh}><span style={{ flex: 1 }}>Update the track list<br /><span class="sec sm">{s.data ? `${s.data.walk.length.toLocaleString('en-NZ')} walks, ${s.data.ride.length} rides, loaded ${new Intl.DateTimeFormat('en-NZ', { day: 'numeric', month: 'long' }).format(s.data.t)}` : 'Not loaded yet'}</span></span><Icon n="chev" s={20} /></button>
        <div class="todo" style={{ display: 'block', padding: '12px 0' }}><p class="sm">Version {__VERSION__}. Tracks, huts and campsites: Department of Conservation, CC BY 4.0. Map: © OpenStreetMap contributors, OpenMapTiles, OpenFreeMap. Heights: Mapzen Terrain Tiles with LINZ data. Forecast: Open-Meteo, CC BY 4.0.</p><p class="sm" style={{ marginTop: '8px' }}>Your trips, position and contact stay on this phone. To load maps and forecasts the app asks those services for the area you look at.</p></div>
      </div>
    </div>
    {ask && <Ask title={ask.title} text={ask.text} onClose={() => setAsk(null)} actions={[{ t: 'Delete', kind: 'red', do: async () => { await ask.run(); setAsk(null); } }, { t: 'Keep it', do: () => setAsk(null) }]} />}
  </div>;
}
