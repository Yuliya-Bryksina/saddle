// Walking time: 3.5 km/h, close to DOC times, plus an hour for every 500 m climbed. Riding: 14 km/h plus an hour for every 600 m.
export const RATE = { walk: [3.5, 500], ride: [14, 600] };
export function timeline(prof, mode) {
  const [v, c] = RATE[mode], t = [0];
  for (let i = 1; i < prof.d.length; i++) t.push(t[i - 1] + (prof.d[i] - prof.d[i - 1]) / 1000 / v + Math.max(0, prof.e[i] - prof.e[i - 1]) / c);
  return t;
}
export const hm = (h) => { const m = Math.max(0, Math.round(h * 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
export const clock = (h) => { const m = Math.round((((h % 24) + 24) % 24) * 60) % 1440, H = Math.floor(m / 60); return `${((H + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${H < 12 ? 'am' : 'pm'}`; };
export const km = (m) => (m < 995 ? `${Math.round(m / 10) * 10} m` : m < 99500 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 1000)} km`);
export const mt = (m) => `${Math.round(m).toLocaleString('en-NZ')} m`;
