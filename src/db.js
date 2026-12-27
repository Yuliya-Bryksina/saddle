// Small IndexedDB wrapper. Everything the app stores stays on the phone.
const NAME = 'saddle', VER = 1;
let opening;
export function open() {
  return (opening ??= new Promise((ok, no) => {
    const r = indexedDB.open(NAME, VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('kv');
      const t = d.createObjectStore('tiles', { keyPath: 'k' });
      t.createIndex('age', ['pin', 't']);
      d.createObjectStore('lines');
      d.createObjectStore('routes', { keyPath: 'id' });
      d.createObjectStore('trips', { keyPath: 'id' });
      d.createObjectStore('regions', { keyPath: 'id' });
    };
    r.onsuccess = () => { r.result.onclose = () => (opening = null); ok(r.result); };
    r.onerror = () => { opening = null; no(r.error); };
  }));
}
const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function tx(store, mode, fn) {
  const d = await open();
  const t = d.transaction(store, mode);
  const done = new Promise((ok, no) => { t.oncomplete = ok; t.onerror = () => no(t.error); t.onabort = () => no(t.error || new Error('aborted')); });
  const out = await fn(t.objectStore(store));
  await done;
  return out;
}
export const get = (s, k) => tx(s, 'readonly', (o) => req(o.get(k)));
export const all = (s) => tx(s, 'readonly', (o) => req(o.getAll()));
export const put = (s, v, k) => tx(s, 'readwrite', (o) => req(k === undefined ? o.put(v) : o.put(v, k)));
export const del = (s, k) => tx(s, 'readwrite', (o) => req(o.delete(k)));
export const kv = { get: (k) => get('kv', k), set: (k, v) => put('kv', v, k), del: (k) => del('kv', k) };
export { req };
