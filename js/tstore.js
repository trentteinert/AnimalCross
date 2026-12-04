// The drawn island, saved on the device: drawing the ground, the water and the wading depth is the slow part of loading (seconds on an older phone).
// After the first visit it is kept in the browser's storage (IndexedDB), and the next load reads it back instead of drawing it again.
// It is only used when nothing it was made from has changed: the map file, and a fingerprint of every script, picture and list the game loaded. A new
// version of the game (any code or art) has a new fingerprint, so the island is drawn fresh once and saved again. The editor never uses it.
const TSTORE = { db: null, ver: null, timer: 0 };
TSTORE.SKIP = ['caus', 'noise', 'cv', 'img'];   // water textures and the screen buffer: not part of the map's water (made again on their own)
TSTORE.ok = () => !EDIT && !/[?&](customtiles|nocache)(=|&|$)/.test(location.search) && typeof indexedDB !== 'undefined' && typeof createImageBitmap === 'function'
  && !!(window.crypto && crypto.subtle) && !!HTMLCanvasElement.prototype.toBlob;
TSTORE.open = function () {
  return TSTORE.db || (TSTORE.db = new Promise((res, rej) => { const r = indexedDB.open('kudos-ground', 1); r.onupgradeneeded = () => r.result.createObjectStore('g'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
};
TSTORE.tx = (mode, f) => TSTORE.open().then(db => new Promise((res, rej) => { const t = db.transaction('g', mode), q = f(t.objectStore('g')); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error); }));
TSTORE.version = function () {   // the fingerprint of what the game is made of (worked out once a session, before the first map is drawn)
  if (TSTORE.ver) return TSTORE.ver;
  const urls = new Set([...document.scripts].map(s => s.src).filter(Boolean));
  for (const k in ASSET.img) { const s = ASSET.img[k] && ASSET.img[k].src; if (s && !s.startsWith('data:')) urls.add(s); }
  for (const e of performance.getEntriesByType('resource')) if (/\/assets\/(?!ui\/).*\.json(\?|$)/.test(e.name)) urls.add(e.name);   // (the lists the pictures came with; the menus' own, loaded later, don't touch the ground)
  const list = [...urls].filter(u => u.startsWith(location.origin)).sort();
  return TSTORE.ver = Promise.all(list.map(u => fetch(u, { cache: 'force-cache' }).then(r => r.ok ? r.arrayBuffer() : new ArrayBuffer(0)).catch(() => new ArrayBuffer(0)).then(b => crypto.subtle.digest('SHA-256', b))))
    .then(ds => { const all = new Uint8Array(ds.length * 32); ds.forEach((d, i) => all.set(new Uint8Array(d), i * 32)); return crypto.subtle.digest('SHA-256', new TextEncoder().encode(list.map(u => u.slice(location.origin.length)).join('\n')).buffer).then(n => { const both = new Uint8Array(all.length + 32); both.set(all); both.set(new Uint8Array(n), all.length); return crypto.subtle.digest('SHA-256', both); }); })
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
    const ver = await TSTORE.version(); let rec = await TSTORE.tx('readonly', s => s.get(area)).catch(() => null), from = area;
    if (!rec || rec.ver !== ver || rec.tkey !== tkey) { rec = await TSTORE.baked(area); from = area + ' (baked)'; }   // not on this device yet: the copy shipped with the game (tools/bake_island.py), if it was made from this very version
    if (!rec || rec.ver !== ver || rec.tkey !== tkey) return;
    const water = {}, dist = {}; for (const k in rec.water) water[k] = await TSTORE.unpack(rec.water[k]); for (const k in rec.dist) dist[k] = await TSTORE.unpack(rec.dist[k]);
    const c = await TSTORE.unpack(rec.terrain);
    if (typeof waterTextures === 'function' && ASSET.img.water_anim) waterTextures();
    TERRAIN_MEMO.key = tkey; TERRAIN_MEMO.c = c; TERRAIN_MEMO.water = Object.assign({}, WATER, water);
    Object.assign(DIST_MEMO, { key: map.srcKey, dist: dist.dist, depth: dist.depth, wet: dist.wet });
    TSTORE.hit = from;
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

// The island drawn ahead of time and shipped with the game (maps/<area>.bake, made by tools/bake_island.py), so even a first visit skips the drawing.
// One file: 4 bytes (the header's length), the header (JSON: ver, tkey, and each part's packing without its bytes), then the parts' bytes one after another.
// It starts downloading as soon as the page loads, alongside the pictures. Made from another version of the game, it is simply not used.
TSTORE.bakeReq = {};
TSTORE.fetchBake = area => TSTORE.bakeReq[area] || (TSTORE.bakeReq[area] = fetch('maps/' + area + '.bake').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null));
if (TSTORE.ok()) TSTORE.fetchBake('island');
TSTORE.baked = async function (area) {
  const buf = await TSTORE.fetchBake(area); if (!buf || buf.byteLength < 8) return null;
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let at = 4 + n;
  const part = p => { if (p.t !== 'n' && p.t !== 'v') { if (p.z && !tsGz) throw new Error('no gzip here'); p.b = new Blob([new Uint8Array(buf, at, p.size)]); at += p.size; } return p; };
  const rec = { ver: head.ver, tkey: head.tkey, terrain: part(head.terrain), water: {}, dist: {} };
  for (const k of head.order.water) rec.water[k] = part(head.water[k]); for (const k of head.order.dist) rec.dist[k] = part(head.dist[k]);
  return rec;
};
TSTORE.makeBake = async function () {   // (tools/bake_island.py runs this on a freshly drawn island: the file's bytes)
  const M = TERRAIN_MEMO, parts = [], head = { ver: await TSTORE.version(), tkey: M.key, water: {}, dist: {}, order: { water: [], dist: [] } };
  const add = async v => { const p = await TSTORE.pack(v), meta = Object.assign({}, p); delete meta.b; if (p.b) { meta.size = p.b.size; parts.push(p.b); } return meta; };
  head.terrain = await add(M.c);
  for (const k in M.water) if (!TSTORE.SKIP.includes(k)) { head.water[k] = await add(M.water[k]); head.order.water.push(k); }
  for (const k of ['dist', 'depth', 'wet']) { head.dist[k] = await add(DIST_MEMO[k]); head.order.dist.push(k); }
  const hb = new TextEncoder().encode(JSON.stringify(head)), len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, hb.length, true);
  return new Uint8Array(await new Blob([len, hb, ...parts]).arrayBuffer());
};
