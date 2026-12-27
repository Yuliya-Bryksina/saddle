// Hourly forecast for several heights on a route (Open-Meteo, free for non-commercial use)
const cache = new Map();
export async function forecast(points) {
  const key = points.map((p) => p.at.map((v) => v.toFixed(3)).join()).join('|'), c = cache.get(key);
  if (c && Date.now() - c.t < 18e5) return c.v;
  const q = new URLSearchParams({
    latitude: points.map((p) => p.at[1].toFixed(4)).join(), longitude: points.map((p) => p.at[0].toFixed(4)).join(), elevation: points.map((p) => Math.round(p.ele)).join(),
    hourly: 'temperature_2m,precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m', daily: 'sunrise,sunset', timezone: 'Pacific/Auckland', forecast_days: '7'
  });
  let r, j;
  for (let go = 0; ; go++) { // mobile signal drops requests, so try three times before giving up
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
    try { r = await fetch('https://api.open-meteo.com/v1/forecast?' + q, { signal: ctl.signal }); j = await r.json(); break; }
    catch { if (go === 2 || navigator.onLine === false) throw new Error('The forecast did not load.'); await new Promise((ok) => setTimeout(ok, 700 * (go + 1))); }
    finally { clearTimeout(t); }
  }
  if (!r.ok || j.error) throw new Error(/limit/i.test(j.reason || '') ? 'The free forecast service is busy. Try again later.' : 'The forecast did not load.');
  const v = (Array.isArray(j) ? j : [j]).map((x) => ({ h: x.hourly, d: x.daily }));
  cache.set(key, { t: Date.now(), v });
  return v;
}
// local: 'YYYY-MM-DD', hour: decimal NZ hours from that midnight
export function at(f, day, hour) {
  const i0 = f.h.time.indexOf(`${day}T00:00`); if (i0 < 0) return null;
  const x = i0 + hour, i = Math.floor(x), u = x - i;
  if (i + 1 >= f.h.time.length) return null;
  const g = (k) => { const a = f.h[k]?.[i], b = f.h[k]?.[i + 1]; return a == null ? null : a + ((b ?? a) - a) * u; };
  return { temp: g('temperature_2m'), rain: g('precipitation_probability'), mm: g('precipitation'), wind: g('wind_speed_10m'), gust: g('wind_gusts_10m') };
}
export const sun = (f, day) => { const i = f.d.time.indexOf(day); if (i < 0) return null; const h = (s) => +s.slice(11, 13) + +s.slice(14, 16) / 60; return { rise: h(f.d.sunrise[i]), set: h(f.d.sunset[i]) }; };
