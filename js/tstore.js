// The drawn island, saved on the device: drawing the ground, the water and the wading depth is the slow part of loading (seconds on an older phone).
// After the first visit it is kept in the browser's storage (IndexedDB), and the next load reads it back instead of drawing it again.
// It is only used when nothing it was made from has changed: the map file, and a fingerprint of every script, picture and list the game loaded. A new
// version of the game (any code or art) has a new fingerprint, so the island is drawn fresh once and saved again. The editor never uses it.
const TSTORE = { db: null, ver: null, timer: 0 };
TSTORE.SKIP = ['caus', 'noise', 'cv', 'img'];   // water textures and the screen buffer: not part of the map's water (made again on their own)
TSTORE.ok = () => !EDIT && !qs.has('customtiles') && !qs.has('nocache') && typeof indexedDB !== 'undefined' && typeof createImageBitmap === 'function'
  && !!(window.crypto && crypto.subtle) && !!HTMLCanvasElement.prototype.toBlob;
TSTORE.open = function () {
  return TSTORE.db || (TSTORE.db = new Promise((res, rej) => { const r = indexedDB.open('kudos-ground', 1); r.onupgradeneeded = () => r.result.createObjectStore('g'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
};
TSTORE.tx = (mode, f) => TSTORE.open().then(db => new Promise((res, rej) => { const t = db.transaction('g', mode), q = f(t.objectStore('g')); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error); }));
TSTORE.version = function () {   // the fingerprint of what the game is made of (worked out once a session, before the first map is drawn)
  if (TSTORE.ver) return TSTORE.ver;
  const urls = new Set([...document.scripts].map(s => s.src).filter(Boolean));
  for (const k in ASSET.img) { const s = ASSET.img[k] && ASSET.img[k].src; if (s && !s.startsWith('data:')) urls.add(s); }
  for (const e of performance.getEntriesByType('resource')) if (/\/assets\/.*\.json(\?|$)/.test(e.name)) urls.add(e.name);
  const list = [...urls].filter(u => u.startsWith(location.origin)).sort();
  return TSTORE.ver = Promise.all(list.map(u => fetch(u, { cache: 'force-cache' }).then(r => r.ok ? r.arrayBuffer() : new ArrayBuffer(0)).catch(() => new ArrayBuffer(0)).then(b => crypto.subtle.digest('SHA-256', b))))
    .then(ds => { const all = new Uint8Array(ds.length * 32); ds.forEach((d, i) => all.set(new Uint8Array(d), i * 32)); return crypto.subtle.digest('SHA-256', new TextEncoder().encode(list.join('\n')).buffer).then(n => { const both = new Uint8Array(all.length + 32); both.set(all); both.set(new Uint8Array(n), all.length); return crypto.subtle.digest('SHA-256', both); }); })
    .then(h => [...new Uint8Array(h)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join(''));
};
const tsGz = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';   // (the grids are mostly the same value over and over: squeezed, they take little room)
TSTORE.pack = async function (v) {
  if (v == null) return { t: 'n' };
  if (v instanceof HTMLCanvasElement) { const b = await new Promise(r => v.toBlob(r, 'image/png')); if (!b) throw new Error('toBlob'); return { t: 'c', w: v.width, h: v.height, b }; }
  if (ArrayBuffer.isView(v)) { const raw = new Blob([new Uint8Array(v.buffer, v.byteOffset, v.byteLength)]); return { t: 'a', k: v.constructor.name, z: tsGz, b: tsGz ? await new Response(raw.stream().pipeThrough(new CompressionStream('gzip'))).blob() : raw }; }
  return { t: 'v', v };
};
TSTORE.unpack = async function (p) {
  if (p.t === 'n') return null;
  if (p.t === 'c') { const bm = await createImageBitmap(p.b), c = mk(p.w, p.h); c.g.drawImage(bm, 0, 0); if (bm.close) bm.close(); return c; }
  if (p.t === 'a') { const buf = p.z ? await new Response(p.b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : await p.b.arrayBuffer(); return new window[p.k](buf); }
  return p.v;
};
const tsKeys = map => ({ area: map.srcKey.split(':')[0], tkey: map.srcKey + '|' + (map.theme || 'day') + '|' + (FEATURES.groundDetail ? 1 : 0) });   // (tkey: the same key renderTerrain keeps its drawing under)
TSTORE.load = async function (map) {   // before a map is built: if this island was drawn and saved before, put it where renderTerrain and buildDist look first (TERRAIN_MEMO, DIST_MEMO)
  try {
    if (!TSTORE.ok() || !map || !map.srcKey || map.theme === 'museum' || map.theme === 'cave') return;
    const { area, tkey } = tsKeys(map); if (TERRAIN_MEMO.key === tkey && DIST_MEMO.key === map.srcKey) return;
    const ver = await TSTORE.version(), rec = await TSTORE.tx('readonly', s => s.get(area));
    if (!rec || rec.ver !== ver || rec.tkey !== tkey) return;
    const water = {}, dist = {}; for (const k in rec.water) water[k] = await TSTORE.unpack(rec.water[k]); for (const k in rec.dist) dist[k] = await TSTORE.unpack(rec.dist[k]);
    const c = await TSTORE.unpack(rec.terrain);
    if (typeof waterTextures === 'function' && ASSET.img.water_anim) waterTextures();
    TERRAIN_MEMO.key = tkey; TERRAIN_MEMO.c = c; TERRAIN_MEMO.water = Object.assign({}, WATER, water);
    Object.assign(DIST_MEMO, { key: map.srcKey, dist: dist.dist, depth: dist.depth, wet: dist.wet });
    TSTORE.hit = area;
  } catch (e) { console.warn('Saved island not used:', e); }
};
TSTORE.saveSoon = function (tkey) {   // a freshly drawn island: saved a few seconds after it is shown, while nothing much is happening
  if (!TSTORE.ok()) return; clearTimeout(TSTORE.timer);
  TSTORE.timer = setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(() => TSTORE.save(tkey), { timeout: 3000 }) : TSTORE.save(tkey)), 4000);
};
TSTORE.save = async function (tkey) {
  try {
    const M = TERRAIN_MEMO, srcKey = tkey.split('|')[0]; if (M.key !== tkey || DIST_MEMO.key !== srcKey || !M.c) return;
    const ver = await TSTORE.version(), rec = { ver, tkey, terrain: await TSTORE.pack(M.c), water: {}, dist: {} };
    for (const k in M.water) if (!TSTORE.SKIP.includes(k)) rec.water[k] = await TSTORE.pack(M.water[k]);
    for (const k of ['dist', 'depth', 'wet']) rec.dist[k] = await TSTORE.pack(DIST_MEMO[k]);
    if (M.key !== tkey) return;   // (moved on to another map meanwhile)
    await TSTORE.tx('readwrite', s => s.put(rec, srcKey.split(':')[0])); TSTORE.saved = srcKey;
  } catch (e) { console.warn('Island not saved:', e); }
};
