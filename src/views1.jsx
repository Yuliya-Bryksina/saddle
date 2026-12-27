import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { app, nav, go, back, toast } from './store.js';
import { pos, rec, watch, unwatch, startCompass, start as startRec } from './rec.js';
import * as M from './map.js';
import { Icon, Round, Sheet, Profile, Thumb, Fact, Ask } from './parts.jsx';
import { bbox, dist, pointAt, cumulative, interp, nearest } from './geo.js';
import { popular, docHours } from './data.js';
import { load, build, opts, optOf, setOpt } from './route.js';
import { timeline, hm, clock, km, mt } from './pace.js';
import { forecast, at as wx, sun } from './weather.js';
import { saveRegion, estimate } from './tiles.js';
import { all, put, kv } from './db.js';

export const colorOf = (mode) => (mode === 'ride' ? M.C.ride : M.C.walk);
export const TABS = 65;
const safeB = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sab')) || 0;
export const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^mount /, 'mt ');
export const findTrack = (id) => { const s = app.get(); return s.data?.[id.split(':')[0]]?.find((t) => t.id === id) || s.routes.find((r) => r.id === id); };
const lineOf = (d, t) => (t.line ? [t.line] : d?.lines?.[t.mode]?.[t.id.split(':')[1]]?.c);
const lenOf = (d, t) => t.len || d?.lines?.[t.mode]?.[t.id.split(':')[1]]?.len;

export function Denied() {
  return <div class="note hot"><Icon n="loc" /><span><b>The app can’t see where you are.</b> On the iPhone open Settings, Privacy &amp; Security, Location Services, Safari Websites, and choose While Using. Turn on Precise Location, then open the app again.</span></div>;
}

export function Explore() {
  const s = app.use(), p = pos.use();
  const [filter, setFilter] = useState(s.first ? 'popular' : 'near'), [q, setQ] = useState(''), [centre, setCentre] = useState(null), [pick, setPick] = useState(null), [stay, setStay] = useState(null), [h, setH] = useState(0);
  const d = s.data, mode = s.mode, list = d?.[mode] || [], color = colorOf(mode);
  const me = useRef(false), follow = useRef(false);
  useEffect(() => { M.setDoc(d, mode); M.show(['dots', 'doc', 'stays'], true); }, [d, mode]);
  useEffect(() => {
    M.setRoute(null); M.setMark(null);
    const moved = () => { const c = M.map.getCenter(); setCentre([c.lng, c.lat, M.map.getZoom()]); kv.set('view', { c: [c.lng, c.lat], z: M.map.getZoom() }); };
    const tap = (e) => {
      const r = 14, box = [[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]];
      const st = M.map.queryRenderedFeatures(box, { layers: ['stays'] })[0];
      if (st) { setStay(app.get().data.stays[st.properties.i]); return; }
      setStay(null);
      const ids = [...new Set(M.map.queryRenderedFeatures(box, { layers: ['doc', 'dots'] }).map((f) => f.properties.id))];
      if (ids.length === 1) go('track', { id: ids[0] }); else if (ids.length) setPick(ids); else setPick(null);
    };
    let live = true;
    M.ready.then(() => { if (!live) return; moved(); M.map.on('moveend', moved); M.map.on('click', tap); });
    return () => { live = false; M.map?.setPadding({ top: 0, bottom: 0 }); M.map?.off('moveend', moved); M.map?.off('click', tap); if (me.current) unwatch(); };
  }, []);
  useEffect(() => { M.setMe(p.fix, p.heading, 'me-walk'); if (p.fix && follow.current) { follow.current = false; M.map.easeTo({ center: p.fix.at, zoom: Math.max(11.5, M.map.getZoom()), padding: { bottom: h, top: 60 } }); } }, [p.fix, p.heading]);
  const locate = () => { startCompass(); setFilter('near'); setPick(null); if (!me.current) { me.current = true; watch(); } if (p.fix) M.map.easeTo({ center: p.fix.at, zoom: Math.max(12, M.map.getZoom()), padding: { bottom: h, top: 60 } }); else follow.current = true; };
  const shown = useMemo(() => {
    if (pick) return pick.map(findTrack).filter(Boolean);
    const text = plain(q.trim());
    if (text) return [...list, ...s.routes].filter((t) => plain(t.name).includes(text)).sort((a, b) => plain(a.name).indexOf(text) - plain(b.name).indexOf(text) || a.name.length - b.name.length).slice(0, 60);
    let l = list;
    if (filter === 'popular') return popular(l, mode);
    if (filter === 'easy') l = l.filter((t) => /^eas/i.test(t.diff) && !/advanced|expert/i.test(t.diff));
    if (filter === 'hard') l = l.filter((t) => /advanced|expert/i.test(t.diff));
    if (centre) l = l.map((t) => [dist(centre, t.at), t]).sort((a, b) => a[0] - b[0]).slice(0, 40).map((x) => x[1]);
    return l.slice(0, 40);
  }, [list, filter, q, pick, centre && centre[0].toFixed(3) + centre[1].toFixed(3), s.routes]);
  const wide = !centre || centre[2] < 7;
  useEffect(() => { M.map?.setPadding({ bottom: Math.min(h, innerHeight * 0.55), top: 60 }); }, [h]);
  return <div class={mode}>
    <div class="top"><label class="find"><Icon n="search" s={22} /><input type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" aria-label="Search tracks" placeholder="Search tracks in New Zealand" value={q} onInput={(e) => { setQ(e.target.value); setPick(null); }} />{q && <button aria-label="Clear search" onClick={() => setQ('')}><Icon n="x" s={20} /></button>}</label></div>
    <div class="side" style={{ bottom: Math.min(h, innerHeight * 0.6) + 14 + 'px' }}>
      <Round n="loc" label="Show where I am" onClick={locate} on={!!p.fix} />
    </div>
    <div class="side" style={{ bottom: Math.min(h, innerHeight * 0.6) + 14 + 'px', right: 'auto', left: '14px' }}>
      {!rec.get().on && <button class="recbtn" onClick={() => { startRec({ mode }); go('go'); }}><i />Record a {mode}</button>}
    </div>
    <Sheet snaps={[TABS + 92 + safeB(), 0.5, 0.88]} start={1} onSnap={setH} label="Tracks">
      <div class="between" style={{ padding: '0 16px' }}>
        <h1 style={{ fontSize: '22px', lineHeight: '26px' }}>{pick ? 'Tracks here' : q ? 'Found' : filter === 'popular' ? 'Well known' : wide ? 'New Zealand' : mode === 'walk' ? 'Walks near here' : 'Rides near here'}</h1>
        <div class="seg"><button aria-pressed={mode === 'walk'} onClick={() => { setPick(null); app.set({ mode: 'walk' }); }}>Walk</button><button aria-pressed={mode === 'ride'} onClick={() => { setPick(null); app.set({ mode: 'ride' }); }}>Ride</button></div>
      </div>
      <div class="chips">{pick ? <button class="chip" onClick={() => setPick(null)}>Show all</button> : [['near', 'Closest'], ['popular', 'Well known'], ['easy', 'Easy'], ['hard', 'Advanced']].map(([k, t]) => <button class="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{t}</button>)}</div>
      <div class="scroll withtabs">
        {stay && <div class="note" style={{ marginBottom: '12px' }}><Icon n="info" /><span><b>{stay.name}</b><br />{[stay.type, stay.beds ? `${stay.beds} bunks` : '', stay.open ? '' : 'not open'].filter(Boolean).join(', ')}{stay.has && <><br />{stay.has}</>}</span></div>}
        {M.broken && <div class="note hot" style={{ marginBottom: '12px' }}><Icon n="map" /><span><b>This browser can’t draw the map.</b> Tracks, profiles and the forecast still work.</span></div>}
        {!d && !s.error && <div class="note"><span class="spin" /><span>Loading every DOC track in New Zealand. This happens once and takes a few seconds.</span></div>}
        {s.error && !d && <div class="note hot"><Icon n="warn" /><span><b>The tracks did not load.</b> {s.error} <button class="link" onClick={() => location.reload()}>Try again</button></span></div>}
        {d && !shown.length && <p class="sec" style={{ padding: '14px 0' }}>{q ? 'No DOC track with that name. Council tracks are drawn on the map as dashed lines, and any route can be added as a GPX file in Saved.' : 'Nothing here with this filter.'}</p>}
        {shown.map((t) => { const len = lenOf(d, t), away = p.fix ? dist(p.fix.at, t.at) : null; return <button class="item" onClick={() => go('track', { id: t.id })}><Thumb lines={lineOf(d, t)} color={color} /><span><b>{t.name}</b><span class="sec sm">{[len ? km(len) : '', t.time].filter(Boolean).join(', ')}</span><span class="sm sec">{[t.diff.split(',')[0], away !== null ? `${km(away)} away` : ''].filter(Boolean).join(', ')}</span></span></button>; })}
        <div style={{ height: '16px' }} />
      </div>
    </Sheet>
  </div>;
}

export function useTrack(id) {
  const s = app.use(), o = opts.use(), track = findTrack(id);
  const [st, setSt] = useState({ full: null, prof: null, err: '' });
  useEffect(() => {
    if (!track) return; let live = true; setSt({ full: null, prof: null, err: '' });
    const e = load(track);
    e.line.then((f) => live && setSt((q) => ({ ...q, full: f, none: !f })), (x) => live && setSt((q) => ({ ...q, err: x.message })));
    e.job.then((r) => live && r.prof && setSt((q) => ({ ...q, prof: r.prof })), () => live && setSt((q) => ({ ...q, noprof: true })));
    return () => { live = false; };
  }, [id, !!track]);
  const opt = track ? o[id] || optOf(track, st.full) : null;
  const r = useMemo(() => (st.full ? build(st.full, st.prof, opt) : null), [st.full, st.prof, opt?.rev, opt?.ret]);
  return { track, r, opt, ...st, s };
}
export function useSave(track, r) {
  const s = app.use(), have = s.regions.find((q) => q.id === track?.id), now = s.saving?.id === track?.id ? s.saving : null;
  const save = async () => {
    if (app.get().saving) return toast('Another map is still being saved.');
    const ctl = new AbortController();
    app.set({ saving: { id: track.id, part: 0, stop: () => ctl.abort() } });
    navigator.storage?.persist?.();
    try {
      const f = (await load(track).line); await load(track).job.catch(() => {});
      await saveRegion({ id: track.id, name: track.name, line: f.line }, (part, bytes) => app.set({ saving: { id: track.id, part, bytes, stop: () => ctl.abort() } }), ctl.signal);
      app.set({ regions: await all('regions') }); toast(`${track.name} works without signal now.`);
    } catch (e) { toast(e.name === 'AbortError' ? 'Stopped.' : /quota/i.test(e.name + e.message) ? 'There is not enough space on the phone.' : e.message); }
    app.set({ saving: null });
  };
  return { have, now, save };
}
export const mb = (b) => (b < 1e6 ? '1 MB' : b < 1e9 ? `${Math.round(b / 1e6)} MB` : `${(b / 1e9).toFixed(1)} GB`);

export function Track({ id }) {
  const { track, r, full, opt, none, err, noprof, s } = useTrack(id), sv = useSave(track, r);
  const [at, setAt] = useState(null), [h, setH] = useState(innerHeight * 0.58), p = pos.use();
  const color = colorOf(track?.mode), cum = useMemo(() => r && cumulative(r.line), [r?.line]);
  useEffect(() => { M.show(['dots'], false); return () => { M.setRoute(null); M.setMark(null); M.show(['dots'], true); }; }, []);
  useEffect(() => { if (r) M.setRoute(r, color); }, [r?.line]);
  useEffect(() => { if (full) M.fit(bbox([full.line, ...full.side]), { top: 90, left: 40, right: 40, bottom: Math.min(h, innerHeight * 0.62) + 24 }); }, [full]);
  useEffect(() => { setAt(null); }, [opt?.rev, opt?.ret]);
  useEffect(() => { if (cum && at !== null) M.setMark(pointAt(r.line, cum, at)); }, [at]);
  useEffect(() => { M.setMe(p.fix, p.heading, 'me-walk'); }, [p.fix]);
  if (!track) return <div class="page"><Head t="Track" /><p style={{ padding: '16px' }}>{s.data ? 'This track is no longer in the DOC list.' : 'Loading…'}</p></div>;
  const pr = r?.prof, tl = pr && timeline(pr, track.mode), here = at ?? pr?.maxAt ?? 0;
  const e = pr ? interp(pr.d, pr.e, here) : 0;
  const doc = docHours(track.time), once = tl ? tl.at(-1) / (opt.ret && !full.loop ? 2 : 1) : null;
  const part = doc && once !== null && once < 0.55 * (doc.ret && !full.loop ? doc.h / 2 : doc.h), hole = r?.gaps.reduce((s, g) => s + dist(...g), 0);
  const slope = pr ? ((interp(pr.d, pr.e, Math.min(pr.d.at(-1), here + 60)) - interp(pr.d, pr.e, Math.max(0, here - 60))) / 120) * 100 : 0;
  return <div class={track.mode}>
    <div class="top"><Round n="back" label="Back" onClick={back} /></div>
    <Sheet snaps={[0.3, 0.6, 0.9]} start={1} onSnap={setH} label={track.name}>
      <div class="scroll stack" style={{ paddingBottom: '16px' }}>
        <div><h1>{track.name}</h1><p class="sec">{[track.diff, track.time && `DOC time ${track.time}`].filter(Boolean).join('. ')}</p></div>
        {err && <div class="note hot"><Icon n="warn" /><span><b>The line of this track did not load.</b> Check the connection and open it again.</span></div>}
        {none && <div class="note"><Icon n="info" /><span>DOC has a page for this track but no mapped line yet.</span></div>}
        {r && <div class="facts"><Fact v={km(r.len)} k={full.loop ? 'Loop' : opt.ret ? 'There and back' : 'One way'} /><Fact v={tl ? hm(tl.at(-1)) : '…'} k="Our estimate" /><Fact v={pr ? mt(pr.up) : '…'} k="Climb" /><Fact v={pr ? mt(pr.max) : '…'} k="High point" /></div>}
        {r && !pr && !noprof && <div class="row sec sm"><span class="spin" />Reading heights along the track</div>}
        {part && <div class="note hot"><Icon n="warn" /><span><b>This line looks incomplete.</b> DOC gives {track.time}, but its mapped line is only {km(full.len)}. Follow the DOC page and the dashed paths on the map, or add a GPX file in Saved.</span></div>}
        {hole > 0 && <div class="note hot"><Icon n="warn" /><span><b>{km(hole)} of this track is not mapped.</b> It is drawn dotted, in a straight line. Follow the markers on the ground there.</span></div>}
        {noprof && <p class="sec sm">Heights did not load. They need a connection the first time.</p>}
        {pr && <div class="col" style={{ gap: '6px' }}>
          <div class="between sm"><b style={{ fontWeight: 600 }}>{Math.abs(slope) < 4 ? 'Fairly level' : slope > 0 ? `Up, ${Math.round(slope)}% slope` : `Down, ${Math.round(-slope)}% slope`}</b><b class="num" style={{ fontSize: '17px' }}>{(here / 1000).toFixed(1)} km, {mt(e)}</b></div>
          <Profile prof={pr} color={color} tint={track.mode === 'ride' ? '#DCE8F5' : '#FBE3D4'} at={here} onScrub={setAt} />
        </div>}
        {r && !full.loop && <div class="row"><div class="seg" style={{ flex: 1 }}><button style={{ flex: 1, padding: 0 }} aria-pressed={!opt.ret} onClick={() => setOpt(id, { ...opt, ret: false })}>One way</button><button style={{ flex: 1.25, padding: 0 }} aria-pressed={opt.ret} onClick={() => setOpt(id, { ...opt, ret: true })}>There and back</button></div><button class="chip row" style={{ height: '50px', gap: '4px', padding: '0 11px' }} aria-pressed={opt.rev} onClick={() => setOpt(id, { ...opt, rev: !opt.rev })}><Icon n="swap" s={20} />Reverse</button></div>}
        {track.intro && <p>{track.intro}</p>}
        {track.url && <div class="note hot"><Icon n="warn" /><span><b>Closures are not in this app yet.</b> Before you go, check alerts on the <a href={track.url} target="_blank" rel="noopener">DOC page for this track</a>.</span></div>}
        {r && <button class="btn soft" style={{ flex: 'none' }} onClick={() => { if (rec.get().on) return toast('Finish the trip you are recording first.'); startRec({ track, line: r.line, prof: pr, gaps: r.gaps, mode: track.mode, isDemo: true }); go('go'); }}><Icon n="play" s={20} />Try it from home</button>}
        {track.own && <p class="sec sm">Added from a GPX file.</p>}
      </div>
      <div class="foot">
        <button class="btn main" disabled={!r} onClick={() => go('plan', { id })}>Plan this trip</button>
        {sv.now ? <button class="btn line" onClick={sv.now.stop}><span class="num">{Math.round(sv.now.part * 100)}%</span> Stop</button> : sv.have ? <button class="btn line" style={{ color: 'var(--ok)', borderColor: 'var(--ok)' }} onClick={() => go('saved')}><Icon n="check" s={20} w={2.6} />Map saved</button> : <button class="btn line" disabled={!r} onClick={sv.save}><Icon n="down" s={20} />Save map</button>}
      </div>
    </Sheet>
  </div>;
}
export const Head = ({ t, sub }) => <><div class="head"><button aria-label="Back" onClick={back}><Icon n="back" w={2.2} /></button><h1>{t}</h1></div>{sub && <p class="sec" style={{ padding: '0 16px 8px' }}>{sub}</p>}</>;

const dayKey = (n) => { const d = new Date(Date.now() + n * 864e5); return new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Auckland' }).format(d); };
const dayName = (n, long) => (n === 0 ? 'Today' : n === 1 && !long ? 'Tomorrow' : new Intl.DateTimeFormat('en-NZ', long ? { timeZone: 'Pacific/Auckland', weekday: 'long', day: 'numeric', month: 'long' } : { timeZone: 'Pacific/Auckland', weekday: 'short', day: 'numeric' }).format(new Date(Date.now() + n * 864e5)));
const nzHour = () => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Pacific/Auckland', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':'); return +h + +m / 60; };
const WINDY = 45, GUSTY = 65;

export function Plan({ id }) {
  const { track, r, s } = useTrack(id), sv = useSave(track, r);
  const [day, setDay] = useState(nzHour() > 14 ? 1 : 0), [h, setHour] = useState(null), [f, setF] = useState(null), [ferr, setFerr] = useState(''), [ticks, setTicks] = useState({}), [who, setWho] = useState(null), [ask, setAsk] = useState(false);
  const pr = r?.prof;
  useEffect(() => { kv.get('contact').then((c) => setWho(c || null)); }, []);
  const tl = useMemo(() => pr && timeline(pr, track.mode), [pr]);
  const hour = h ?? (day === 0 ? Math.min(20, Math.ceil(nzHour() * 2) / 2) : tl && tl.at(-1) > 5 ? 7 : 9);
  const stops = useMemo(() => {
    if (!pr) return null;
    const len = pr.d.at(-1), cum = cumulative(r.line), mk = (name, d) => ({ name, d, at: pointAt(r.line, cum, d), ele: interp(pr.d, pr.e, d), t: interp(pr.d, tl, d) });
    const out = [mk('Start', 0)]; const hi = pr.maxAt;
    if (hi > len * 0.08 && hi < len * 0.94) out.push(mk('High point', hi));
    const mid = len / 2; if (out.every((q) => Math.abs(q.d - mid) > len * 0.17)) out.push(mk('Halfway', mid));
    out.push(mk('Finish', len)); return out.sort((a, b) => a.d - b.d);
  }, [pr]);
  const ask4 = () => { setFerr(''); forecast(stops).then(setF, (e) => setFerr(navigator.onLine === false ? 'No connection, so no forecast.' : e.message)); };
  useEffect(() => { if (stops) ask4(); }, [stops]);
  if (!track) return null;
  const key = dayKey(day), got = stops && f ? stops.map((q, i) => wx(f[i], key, hour + q.t)) : null, light = f ? sun(f[0], key) : null;
  const end = tl ? hour + tl.at(-1) : null, dueH = end !== null ? Math.ceil((end + 1.5) * 2) / 2 : null;
  const isBad = (q) => q && (q.wind >= WINDY || q.gust >= GUSTY);
  let verdict = null;
  if (got?.every(Boolean)) {
    const worst = stops.map((q, i) => ({ ...q, w: got[i] })).sort((a, b) => b.w.gust - a.w.gust)[0], wet = Math.max(...got.map((q) => q.rain ?? 0)), late = light && end > light.set;
    const tm = clock(hour + worst.t);
    if (isBad(worst.w)) verdict = ['bad', 'wind', 'Strong wind.', `Gusts of ${Math.round(worst.w.gust)} km/h at the ${worst.name.toLowerCase()} around ${tm}. Try another time or day.`];
    else if (late) verdict = ['hot', 'warn', 'You would finish in the dark.', `Sunset is at ${clock(light.set)}, you would finish about ${clock(end)}.`];
    else if (wet >= 70) verdict = ['hot', 'rain', 'Rain is likely.', `${Math.round(wet)}% chance along the way. Rivers can rise quickly.`];
    else verdict = ['good', 'check', 'No strong wind or likely rain in the forecast.', light ? `You finish about ${clock(end)}, sunset is at ${clock(light.set)}.` : `You finish about ${clock(end)}.`];
  } else if (f && got) verdict = ['', 'info', 'No forecast for that time yet.', 'It covers the next 7 days.'];
  const begin = () => { if (rec.get().on) return toast('Finish the trip you are recording first.'); const now = nzHour(); startRec({ track, line: r.line, prof: pr, gaps: r.gaps, mode: track.mode, due: day === 0 && dueH > now ? Date.now() + (dueH - now) * 36e5 : tl ? Date.now() + (tl.at(-1) + 1.5) * 36e5 : null }); go('go'); };
  const text = () => `I'm going on ${track.name}${track.mode === 'ride' ? ' by bike' : ''}, ${dayName(day, true)}.\nStart about ${clock(hour)}, finish about ${clock(end)}.\nIf you have not heard from me by ${clock(dueH)}, call 111 and ask for Police.\n${track.url || `https://maps.google.com/?q=${track.at[1].toFixed(5)},${track.at[0].toFixed(5)}`}`;
  const tell = async () => { try { if (navigator.share) await navigator.share({ text: text() }); else { await navigator.clipboard.writeText(text()); toast('Copied. Paste it into a message.'); } setTicks((t) => ({ ...t, tell: true })); } catch { /* closed */ } };
  const Tick = ({ on, onClick, children }) => <button class="todo" role="checkbox" aria-checked={!!on} onClick={onClick}><span class={`tick ${on ? 'on' : ''}`}>{on && <Icon n="check" s={16} w={3.2} />}</span><span style={{ flex: 1 }}>{children}</span></button>;
  return <div class={`page ${track.mode}`}>
    <Head t="Plan the trip" sub={`${track.name}${r ? `, ${km(r.len)}` : ''}`} />
    <div class="chips" style={{ paddingTop: '4px' }}>{[0, 1, 2, 3, 4, 5, 6].map((n) => <button class="chip" aria-pressed={day === n} onClick={() => { setDay(n); setHour(null); }}>{dayName(n)}</button>)}</div>
    <div class="scroll stack" style={{ paddingBottom: '18px' }}>
      <div class="step"><span>{track.mode === 'ride' ? 'Start riding' : 'Start walking'}</span><div class="row" style={{ gap: '6px' }}><button aria-label="Half an hour earlier" onClick={() => setHour(Math.max(4, hour - 0.5))}><Icon n="minus" s={22} w={2.4} /></button><span class="num">{clock(hour)}</span><button aria-label="Half an hour later" onClick={() => setHour(Math.min(22, hour + 0.5))}><Icon n="plus" s={22} w={2.4} /></button></div></div>
      <div class="col" style={{ gap: '10px' }}>
        <h2>Weather when you get there</h2>
        {!pr && <div class="row sec sm"><span class="spin" />Reading heights along the track</div>}
        {pr && <Profile prof={pr} h={80} color={colorOf(track.mode)} tint={track.mode === 'ride' ? '#DCE8F5' : '#FBE3D4'} marks={stops.slice(1, -1).map((q) => q.d)} />}
        {stops && <div class="stops" style={{ gridTemplateColumns: `repeat(${stops.length},minmax(0,1fr))` }}>{stops.map((q, i) => { const w = got?.[i]; return <div class={`stop ${isBad(w) ? 'bad' : ''}`}><b>{clock(hour + q.t)}</b><em>{q.name}</em><strong>{w ? `${Math.round(w.temp)}°` : '–'}</strong><span>{w ? `${Math.round(w.wind)} km/h` : ' '}</span><span>{w ? `gusts ${Math.round(w.gust)}` : ' '}</span><span>{w ? `rain ${Math.round(w.rain ?? 0)}%` : ' '}</span></div>; })}</div>}
        {ferr && <div class="note hot"><Icon n="warn" /><span><b>{ferr}</b> Look at the mountain forecast on metservice.com before you go. <button class="link" onClick={ask4}>Try again</button></span></div>}
        {stops && !f && !ferr && <div class="row sec sm"><span class="spin" />Loading the forecast</div>}
        {verdict && <div class={`note ${verdict[0]}`}><Icon n={verdict[1]} /><span><b>{verdict[2]}</b> {verdict[3]}</span></div>}
        <p class="sec sm">Forecast by Open-Meteo. Ridges are often windier, so compare it with MetService.</p>
      </div>
      <div class="col">
        <h2 style={{ marginBottom: '6px' }}>Before you go</h2>
        <Tick on={!!sv.have} onClick={() => !sv.have && !sv.now && sv.save()}>{sv.have ? 'Map saved for use without signal' : sv.now ? `Saving the map, ${Math.round(sv.now.part * 100)}%` : `Save the map for use without signal${r ? `, about ${mb(estimate(r.line))}` : ''}`}</Tick>
        {track.url && <Tick on={ticks.doc} onClick={() => { open(track.url, '_blank', 'noopener'); setTicks((t) => ({ ...t, doc: true })); }}>Check closures on the DOC page</Tick>}
        <Tick on={ticks.kit} onClick={() => setTicks((t) => ({ ...t, kit: !t.kit }))}>{track.mode === 'ride' ? 'Helmet, lights, pump, warm layer, water' : 'Waterproof jacket, warm layer, food and water'}</Tick>
        <Tick on={ticks.bat} onClick={() => setTicks((t) => ({ ...t, bat: !t.bat }))}>Phone charged, power bank packed</Tick>
        <Tick on={ticks.tell} onClick={() => end !== null && tell()}>Send your plan to {who?.name || 'someone'}{dueH !== null && `, back by ${clock(dueH)}`}</Tick>
      </div>
    </div>
    <div class="foot"><button class="btn main" disabled={!r} onClick={() => (day > 0 ? setAsk(true) : begin())}>Start navigation</button></div>
    {ask && <Ask title="Start now?" text={`This plan is for ${dayName(day, true)}. Navigation starts recording straight away.`} onClose={() => setAsk(false)} actions={[{ t: 'Start now', kind: 'main', do: begin }, { t: 'Not yet', do: () => setAsk(false) }]} />}
  </div>;
}
