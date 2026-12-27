import { useEffect, useRef, useState } from 'preact/hooks';
const P = {
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', saved: 'M7 4h10v16l-5-4-5 4z', log: 'M5 3h14v18H5zM9 3v18M12.5 8H16M12.5 12H16', safe: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5',
  back: 'M15 5l-7 7 7 7', down: 'M12 4v11M7 11l5 5 5-5M5 20h14', loc: 'M12 3v3M12 18v3M3 12h3M18 12h3M12 7a5 5 0 100 10 5 5 0 000-10', wind: 'M3 9h11a3 3 0 10-3-3M3 14h15a3 3 0 11-3 3M3 18h7', check: 'M5 12.5l4.5 4.5L19 7.5',
  warn: 'M12 4l9 16H3zM12 10v4M12 17v.01', x: 'M6 6l12 12M18 6L6 18', phone: 'M5 4h4l2 5-2.5 1.500a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A15 15 0 013 6a2 2 0 012-2z', up: 'M12 20V5M6 11l6-6 6 6', share: 'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7', search: 'M11 4a7 7 0 100 14 7 7 0 000-14M16 16l5 5',
  swap: 'M7 4v14M3.500 14.500L7 18l3.500-3.500M17 20V6M13.500 9.500L17 6l3.500 3.500', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', pocket: 'M20 14.500A8 8 0 119.500 4a6.500 6.500 0 0010.500 10.500z', info: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 11v5M12 8v.01', chev: 'M9 5l7 7-7 7', mtn: 'M3 19L10 8l4 5 3-4 4 10z', dot: 'M12 5a7 7 0 100 14 7 7 0 000-14', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', play: 'M8 5l11 7-11 7z', rain: 'M7 15a4 4 0 010-8 5.500 5.500 0 0110.500 1.500A3.500 3.500 0 0117 15M8 18l-1 2.500M12 18l-1 2.500M16 18l-1 2.500'
};
export const Icon = ({ n, s = 24, w = 2, style }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={w} stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" style={{ flex: 'none', ...style }}><path d={P[n]} /></svg>;
export const Round = ({ n, label, onClick, on, cls = '' }) => <button class={`round ${on ? 'on' : ''} ${cls}`} aria-label={label} aria-pressed={on === undefined ? undefined : !!on} onClick={onClick}><Icon n={n} s={22} /></button>;

// Bottom sheet that is dragged by its top edge
export function Sheet({ snaps, start = 0, children, onSnap, label }) {
  const [i, setI] = useState(start), [h, setH] = useState(null), drag = useRef(null), el = useRef();
  const sn = snaps.map((v) => Math.round(v <= 1 ? v * innerHeight : v));
  const cur = h ?? sn[Math.min(i, sn.length - 1)];
  useEffect(() => { onSnap?.(sn[i], i); }, [i]);
  const down = (e) => { drag.current = { y: e.clientY, h: cur, t: Date.now() }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e) => { if (drag.current) setH(Math.max(sn[0] - 20, Math.min(sn.at(-1) + 10, drag.current.h + drag.current.y - e.clientY))); };
  const up = (e) => {
    const d = drag.current; if (!d) return; drag.current = null;
    const dy = d.y - e.clientY, fast = Math.abs(dy) > 24 && Date.now() - d.t < 260;
    let k = fast ? Math.max(0, Math.min(sn.length - 1, i + Math.sign(dy))) : sn.reduce((b, v, j) => (Math.abs(v - (d.h + dy)) < Math.abs(sn[b] - (d.h + dy)) ? j : b), 0);
    if (Math.abs(dy) < 5) k = i === sn.length - 1 ? Math.max(0, sn.length - 2) : i + 1;
    setH(null); setI(k);
  };
  return <section class={`sheet ${h === null ? 'ease' : ''}`} style={{ height: cur + 'px' }} ref={el} aria-label={label}>
    <button class="grab" aria-label={i === sn.length - 1 ? 'Make the panel smaller' : 'Make the panel bigger'} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setI((i + 1) % sn.length); } }}><span /></button>
    {children}
  </section>;
}

// Elevation profile: optional scrubbing, progress and marks
export function Profile({ prof, w = 358, h = 92, color, tint, at, done, onScrub, marks, label }) {
  const len = prof.d.at(-1) || 1, span = Math.max(60, prof.max - prof.min), top = 8, base = h - 1;
  const X = (d) => (d / len) * w, Y = (e) => base - 4 - ((e - prof.min) / span) * (h - top - 8);
  const step = Math.max(1, Math.floor(prof.d.length / 220)), idx = prof.d.map((_, i) => i).filter((i) => i % step === 0 || i === prof.d.length - 1);
  const line = (list) => list.map((i, k) => `${k ? 'L' : 'M'}${X(prof.d[i]).toFixed(1)} ${Y(prof.e[i]).toFixed(1)}`).join('');
  const full = line(idx), here = at ?? done;
  let hy = null;
  if (here != null) { let i = prof.d.findIndex((d) => d >= here); if (i < 0) i = prof.d.length - 1; hy = Y(prof.e[i]); }
  const passed = done != null ? idx.filter((i) => prof.d[i] <= done) : null;
  const hx = here != null ? X(here) : 0, gx = Math.max(16, Math.min(w - 16, hx));
  return <div class="profile" style={{ height: h + (onScrub ? 22 : 2) + 'px' }}>
    <svg viewBox={`0 0 ${w} ${h + (onScrub ? 22 : 2)}`} width="100%" role="img" aria-label={label || `Elevation from ${Math.round(prof.min)} to ${Math.round(prof.max)} metres`} style={{ overflow: 'visible', display: 'block' }}>
      <path d={`${full}L${w} ${base}L0 ${base}Z`} fill={tint} /><path d={full} fill="none" stroke={color} stroke-width="3" stroke-linejoin="round" stroke-linecap="round" />
      {passed?.length > 1 && <><path d={`${line(passed)}L${hx.toFixed(1)} ${base}L0 ${base}Z`} fill="#C9D8CF" /><path d={line(passed)} fill="none" stroke="#14382D" stroke-width="3" stroke-linejoin="round" /></>}
      {marks?.map((m) => <path d={`M${X(m).toFixed(1)} ${base}V${top}`} stroke="#14382D" stroke-width="1.2" stroke-dasharray="3 3" />)}
      {hy !== null && <>{onScrub && <path d={`M${hx} ${hy}V${base + 4}`} stroke="#14382D" stroke-width="2" />}<circle cx={hx} cy={hy} r="6.500" fill="#14382D" stroke="#fff" stroke-width="2.500" /></>}
      {onScrub && <><rect x={gx - 15} y={base + 3} width="30" height="19" rx="9.500" fill="#14382D" /><path d={`M${gx - 4} ${base + 9}l-3.500 3.500 3.500 3.500M${gx + 4} ${base + 9}l3.500 3.500-3.500 3.500`} fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></>}
    </svg>
    {onScrub && <input type="range" min="0" max="1000" value={Math.round((here / len) * 1000)} aria-label="Move along the track" onInput={(e) => onScrub((e.target.value / 1000) * len)} />}
  </div>;
}
export function Thumb({ lines, color }) {
  if (!lines?.length) return <span class="thumb empty" />;
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const l of lines) for (const p of l) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); }
  const k = Math.cos((((b + d) / 2) * Math.PI) / 180), s = 50 / Math.max((c - a) * k, d - b, 0.002), ox = 32 - (((a + c) / 2) * k) * s, oy = 32 + ((b + d) / 2) * s;
  return <svg class="thumb" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">{lines.map((l) => <path d={l.filter((_, i) => l.length < 90 || i % Math.ceil(l.length / 90) === 0 || i === l.length - 1).map((p, i) => `${i ? 'L' : 'M'}${(p[0] * k * s + ox).toFixed(1)} ${(oy - p[1] * s).toFixed(1)}`).join('')} fill="none" stroke={color} stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />)}</svg>;
}
export const Fact = ({ v, k }) => <div class="fact"><b>{v}</b><span>{k}</span></div>;
export function Ask({ title, text, actions, onClose }) {
  const r = useRef(); useEffect(() => { r.current?.showModal(); }, []);
  return <dialog ref={r} class="ask" onCancel={(e) => { e.preventDefault(); onClose(); }}><h2>{title}</h2>{text && <p>{text}</p>}<div>{actions.map((a) => <button class={`btn ${a.kind || 'line'}`} onClick={a.do}>{a.t}</button>)}</div></dialog>;
}
