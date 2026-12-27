import { useEffect, useState } from 'preact/hooks';
export function store(init) {
  let v = init; const subs = new Set();
  return {
    get: () => v,
    set: (p) => { v = { ...v, ...(typeof p === 'function' ? p(v) : p) }; subs.forEach((f) => f(v)); },
    sub: (f) => { subs.add(f); return () => subs.delete(f); },
    use() { const [s, set] = useState(v); useEffect(() => { set(v); subs.add(set); return () => subs.delete(set); }, []); return s; }
  };
}
export const app = store({ data: null, error: '', mode: 'walk', toast: '', regions: [], trips: [], routes: [], saving: null, update: null });
let tt;
export function toast(m) { clearTimeout(tt); app.set({ toast: m }); tt = setTimeout(() => app.set({ toast: '' }), 4200); }

// screens live in browser history, so the iPhone edge swipe goes back
export const nav = store({ view: 'explore', p: {}, depth: 0 });
export function go(view, p = {}, replace) {
  const depth = nav.get().depth + (replace ? 0 : 1), s = { view, p, depth };
  history[replace ? 'replaceState' : 'pushState'](s, '');
  nav.set(s);
}
export function tab(view) { const s = { view, p: {}, depth: 0 }; history.replaceState(s, ''); nav.set(s); }
export function back() { if (nav.get().depth > 0) history.back(); else tab('explore'); }
addEventListener('popstate', (e) => nav.set(e.state?.view ? e.state : { view: 'explore', p: {}, depth: 0 }));
