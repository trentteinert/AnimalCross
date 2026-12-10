'use strict';
// All art is drawn in code: no image files.
function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; c.g = g; return c; }
function RC(c, x, y, w, h, col) { c.g.fillStyle = col; c.g.fillRect(x, y, w, h); }
function PX(c, x, y, col) { c.g.fillStyle = col; c.g.fillRect(x, y, 1, 1); }
function DC(c, cx, cy, r, col) { c.g.fillStyle = col; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) c.g.fillRect(cx + x, cy + y, 1, 1); }
function EL(c, cx, cy, rx, ry, col) {
  c.g.fillStyle = col;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const dx = (x - cx) / rx, dy = (y - cy) / ry; if (dx * dx + dy * dy <= 1) c.g.fillRect(x, y, 1, 1);
  }
}
function LN(c, x0, y0, x1, y1, col) {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
  for (; ;) { PX(c, x0, y0, col); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
}
function hexRGB(s) { const n = parseInt(s.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function shade(s, a) { return '#' + hexRGB(s).map(v => Math.max(0, Math.min(255, Math.round(v + a))).toString(16).padStart(2, '0')).join(''); }
function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const INK = '#2a1c1c';
function OL(c, col) {
  col = col || INK;
  const w = c.width, h = c.height, o = mk(w + 2, h + 2); o.g.drawImage(c, 1, 1);
  const id = o.g.getImageData(0, 0, w + 2, h + 2), d = id.data, W2 = w + 2, H2 = h + 2, a = new Uint8Array(W2 * H2), rgb = hexRGB(col);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] > 0 ? 1 : 0;
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    const i = y * W2 + x; if (a[i]) continue;
    if ((x > 0 && a[i - 1]) || (x < W2 - 1 && a[i + 1]) || (y > 0 && a[i - W2]) || (y < H2 - 1 && a[i + W2])) { d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = 255; }
  }
  o.g.putImageData(id, 0, 0); return o;
}
function anchor(c, ax, ay) { c.ax = ax; c.ay = ay; return c; }

const SPR = {};
const shadowCache = {};
function shadowSpr(w, h) {
  const k = w + 'x' + h; if (shadowCache[k]) return shadowCache[k];
  const c = mk(w, h); EL(c, (w - 1) / 2, (h - 1) / 2, w / 2, h / 2, 'rgba(20,24,34,0.30)'); return shadowCache[k] = c;
}

// ---- placeholder art: everything below is basic shapes until the real art arrives -------------------------------------------------
const iconCache = {};
const ITEM_CELLS = { jug: [0, 0], bowl: [1, 0], coin: [2, 0], nails: [3, 0], boot: [0, 1], fabric: [1, 1], scrap: [2, 1] };   // 8x8 painted icons in assets/props/items.png (column, row)
const artPic = n => (SPR.mpiece && SPR.mpiece[n]) || (SPR.mitem && SPR.mitem[n]) || null;   // a find's picture: a single piece, or a whole display item
const MUSEUM_REVEAL = false;   // testing: true shows everything (every case full, every exhibit piece). false = only what you have donated to the curator
const onShow = id => !!(S.don && S.don[id]);   // donated: it stands in its case
const showOK = id => MUSEUM_REVEAL || onShow(id);
function itemVisible(id) {   // is any of what a case holds yours?
  if (MUSEUM_REVEAL) return true;
  const d = ASSET.mItems && ASSET.mItems[id]; if (d && d.parts) { if (!GAME_OF_ART) { GAME_OF_ART = {}; for (const a of ARTIFACTS) GAME_OF_ART[a.art] = a.id; } return d.parts.some(q => onShow(GAME_OF_ART[q.k])); }
  return onShow(id);
}
function museumSpr(o) {   // the picture of a museum object: nothing if it is an exhibit piece you do not have, the empty display for a case with nothing of yours in it
  if (o.show && !showOK(o.show)) return null;
  if (o.n === 'statue_shadow' && !MUSEUM_REVEAL && !STATUE_ORDER.every(onShow)) return null;   // (the statue's shadow comes once it is whole)
  if (/^case_/.test(o.n) && !/_empty$/.test(o.n)) { const vis = o.item ? itemVisible(o.item) : !o.bare; if (!vis && SPR.mprop[o.n + '_empty']) return SPR.mprop[o.n + '_empty']; }
  return o.spr;
}
function caseItem(o) {   // what stands in a case: {pic, ix, iy} (a set from items.json, or a single piece where it was drawn)
  if (!o.item || !itemVisible(o.item)) return null;
  const d = ASSET.mItems && ASSET.mItems[o.item];
  if (d) { const base = SPR.mitem && SPR.mitem[o.item]; const pic = base && (mitemPic(o.item, o.st) || base); return pic ? { pic, ix: base.ix, iy: base.iy } : null; }
  const pic = SPR.mtierF && SPR.mtierF[o.item] ? SPR.mtierF[o.item][clamp(shownTier(o.item), 1, 3) - 1] : null; return pic ? { pic, ix: o.ix | 0, iy: o.iy | 0 } : null;
}
const shownTier = id => (S.don && S.don[id]) || bestTier(id);   // the tier a display case shows for a find: the best one you have donated (until donating exists: the best you have found)
let GAME_OF_ART = null;
function mitemPic(id, st) {   // what stands in a display case: the item as drawn for the museum, but made of each piece in the best tier you have of it (a ring in bronze, silver or gold...)
  const base = SPR.mitem && SPR.mitem[id]; if (!base) return null;
  if (st > 0 && base.stages) return base.stages[Math.min(st, base.stages.length) - 1];
  const d = ASSET.mItems && ASSET.mItems[id]; if (!d || !d.parts || !SPR.mtierF) return base;
  if (!GAME_OF_ART) { GAME_OF_ART = {}; for (const a of ARTIFACTS) GAME_OF_ART[a.art] = a.id; }
  const parts = d.parts.map(q => { const gid = GAME_OF_ART[q.k]; return gid && SPR.mtierF[gid] ? { gid, q } : null; }); if (parts.some(q => !q)) return base;
  const tiers = parts.map(q => MUSEUM_REVEAL || onShow(q.gid) ? clamp(shownTier(q.gid), 1, 3) : 0), key = 'd' + id + '|' + tiers.join('');   // (a piece of a set you do not have is not drawn)
  if (!iconCache[key]) { const c = mk(base.width, base.height); parts.forEach((q, i) => { if (tiers[i]) c.g.drawImage(SPR.mtierF[q.gid][tiers[i] - 1], q.q.dx, q.q.dy); }); c.ix = base.ix; c.iy = base.iy; iconCache[key] = c; }
  return iconCache[key];
}
const hasTiers = id => !!(typeof SPR !== 'undefined' && SPR.mtier && SPR.mtier[id]);
const TIER_DEF = ['Basic', 'Decorated', 'Gilded'];
const tierName0 = (id, t) => (ASSET.mTiers && ASSET.mTiers[id] && ASSET.mTiers[id].names[t - 1]) || TIER_DEF[t - 1] || '';
const tierName = (id, t) => { const n = tierName0(id, t), nm = ITEM[id] && ITEM[id].name; return n && nm && nm.toLowerCase().split(' ').includes(n.toLowerCase()) ? '' : n; };   // (no "Bone Bone Flute": a tier word already in the name is left out)
const tierPic = (id, t) => hasTiers(id) ? SPR.mtier[id][clamp(t | 0 || 1, 1, 3) - 1] : null;
function itemIcon(id, tier) {   // icons of finds and salvage (painted 8x8) and tools (16x16 placeholders). A find that has tiers is drawn in its tier
  const tk = hasTiers(id) ? clamp(tier | 0 || 1, 1, 3) : 0, ck = 'i' + id + (tk ? '#' + tk : '');
  if (iconCache[ck]) return iconCache[ck];
  const ar0 = tk ? tierPic(id, tk) : null;
  const ar = typeof ITEM !== 'undefined' && ITEM[id] && ITEM[id].art;
  if (ar) {   // finds are the museum's objects: the picture from the display case, made to fit an 11x11 slot (shrunk only if it is bigger)
    const src = ar0 || artPic(ar), c = mk(11, 11); if (!src) return c;   // (not cached until the museum art has loaded)
    const sc = Math.max(src.width, src.height) <= 5 ? 2 : Math.min(1, 10 / src.width, 10 / src.height), w = Math.max(1, Math.round(src.width * sc)), h = Math.max(1, Math.round(src.height * sc));
    c.g.imageSmoothingEnabled = sc < 1; c.g.imageSmoothingQuality = 'high'; c.g.drawImage(src, 0, 0, src.width, src.height, Math.floor((11 - w) / 2), Math.floor((11 - h) / 2), w, h);
    if (sc < 1) { const d = c.g.getImageData(0, 0, 11, 11), P = d.data; for (let i = 3; i < P.length; i += 4) P[i] = P[i] > 110 ? 255 : 0; c.g.putImageData(d, 0, 0); }   // crisp edges: no half see-through pixels
    return iconCache[ck] = c;
  }
  if (ITEM_CELLS[id] && ASSET.img.items) { const c = mk(8, 8); c.g.drawImage(ASSET.img.items, ITEM_CELLS[id][0] * 8, ITEM_CELLS[id][1] * 8, 8, 8, 0, 0, 8, 8); return iconCache['i' + id] = c; }
  if (/^brush\d$/.test(id) && ASSET.img.icon_brush) {   // your painted brush (tools/src/Mattock_and_brush.aseprite); the specialty one with its bristles recoloured
    const k = mk(16, 16); k.g.drawImage(ASSET.img.icon_brush, 0, 0); const t = +id.slice(5);
    if (t > 0 && BRUSHES[t]) { const d = k.g.getImageData(0, 0, 16, 16), P = d.data, tc = hexRGB(BRUSHES[t].col); for (let i = 0; i < P.length; i += 4) if (P[i + 3] && P[i] > 170 && P[i + 1] > 120 && P[i] > P[i + 2] + 30) { const f = (0.3 * P[i] + 0.59 * P[i + 1] + 0.11 * P[i + 2]) / 200; for (let q = 0; q < 3; q++) P[i + q] = Math.min(255, Math.round(tc[q] * f)); } k.g.putImageData(d, 0, 0); }
    return iconCache['i' + id] = k;
  }
  if (/^mattock\d$/.test(id) && ASSET.img.icon_mattock) {   // the painted mattock, with its head recoloured for iron and steel
    const k = mk(16, 16); k.g.drawImage(ASSET.img.icon_mattock, 0, 0); const t = +id.slice(7);
    if (t !== 1 && MATTOCKS[t]) { const d = k.g.getImageData(0, 0, 16, 16), P = d.data, tc = hexRGB(MATTOCKS[t].col), ml = 200; for (let i = 0; i < P.length; i += 4) if (P[i + 3] && P[i] > 190 && P[i + 1] > 140 && P[i + 2] < 150) { const f = (0.3 * P[i] + 0.59 * P[i + 1] + 0.11 * P[i + 2]) / ml; for (let q = 0; q < 3; q++) P[i + q] = Math.min(255, Math.round(tc[q] * f)); } k.g.putImageData(d, 0, 0); }
    return iconCache['i' + id] = k;
  }
  const c = mk(16, 16);
  switch (id) {
    case 'jug': EL(c, 8, 10, 4.6, 5, '#b9774a'); RC(c, 6, 3, 4, 4, '#a0643c'); RC(c, 5, 2, 6, 2, '#d89a68'); RC(c, 3, 6, 2, 4, '#8f5532'); RC(c, 5, 9, 6, 1, '#8f5532'); break;
    case 'bowl': EL(c, 8, 9, 6.5, 5, '#d8c8a0'); EL(c, 8, 7, 6, 2.6, '#a8b8c0'); RC(c, 3, 10, 10, 2, '#3f7f9f'); RC(c, 5, 13, 6, 1, '#8f7a58'); break;
    case 'coin': DC(c, 8, 8, 6, '#b88a28'); DC(c, 8, 8, 5, '#e8c050'); DC(c, 8, 8, 3, '#f6dc80'); RC(c, 7, 5, 2, 6, '#b88a28'); PX(c, 5, 5, '#fff3c4'); break;
    case 'nails': for (let i = 0; i < 3; i++) { LN(c, 3 + i * 3, 3, 6 + i * 3, 13, '#8a5a3a'); RC(c, 2 + i * 3, 2, 3, 1, '#5a3a28'); } break;
    case 'boot': RC(c, 5, 2, 5, 9, '#8a6a4a'); RC(c, 5, 10, 9, 4, '#8a6a4a'); RC(c, 5, 13, 9, 1, '#4a3a2a'); RC(c, 5, 2, 5, 1, '#5a4a38'); PX(c, 7, 5, '#c8a878'); PX(c, 7, 7, '#c8a878'); break;
    case 'fabric': RC(c, 2, 3, 12, 10, '#c9b8a0'); for (let x = 2; x < 14; x += 3) RC(c, x, 3, 1, 10, '#a89880'); for (let i = 0; i < 6; i++) RC(c, 2 + i * 2, 13, 1, 1 + (i % 3), '#c9b8a0'); break;
    case 'scrap': RC(c, 2, 8, 6, 5, '#8a909a'); RC(c, 7, 4, 6, 6, '#a8afbb'); RC(c, 5, 10, 8, 3, '#6c7380'); PX(c, 9, 5, '#dfe5ee'); break;
    case 'mattock0': case 'mattock1': case 'mattock2': case 'mattock3': case 'mattock4': { const col = MATTOCKS[+id.slice(7)].col; LN(c, 3, 14, 12, 4, '#8a5a30'); LN(c, 4, 14, 13, 4, '#a8743a'); RC(c, 9, 2, 6, 3, col); RC(c, 9, 2, 6, 1, shade(col, 40)); RC(c, 11, 5, 2, 2, '#6b4423'); break; }
    case 'brush0': case 'brush1': case 'brush2': case 'brush3': { const col = BRUSHES[+id.slice(5)].col; LN(c, 3, 14, 10, 7, '#8a5a30'); LN(c, 4, 14, 11, 7, '#a8743a'); RC(c, 10, 2, 5, 5, col); RC(c, 10, 2, 5, 1, shade(col, 35)); RC(c, 10, 6, 5, 1, shade(col, -40)); if (id === 'brush1') { PX(c, 11, 3, '#fff3c4'); PX(c, 13, 4, '#fff3c4'); } break; }
  }
  return iconCache['i' + id] = OL(c);
}
function actIcon(name) {   // buttons: dig, camp, collection book, you
  if (iconCache['a' + name]) return iconCache['a' + name];
  if (/^brush\d$/.test(name)) { if (ASSET.img.icon_brush) { const k = mk(16, 16); k.g.drawImage(ASSET.img.icon_brush, 0, 0); return iconCache['a' + name] = k; } return itemIcon(name); }   // the action button shows the painted brush while you brush
  if (name === 'beach' && ASSET.img.icon_mattock) { const k = mk(16, 16); k.g.drawImage(ASSET.img.icon_mattock, 0, 0); return iconCache['a' + name] = k; }   // painted mattock for the dig button
  if ((name === 'rdig' || name === 'rbrush' || name === 'ruse') && !ASSET.img['btn_' + name.slice(1)]) return actIcon(name === 'rdig' ? 'beach' : name === 'rbrush' ? 'brush1' : 'wave');   // (its round picture not loaded (yet): the plain icon, not kept, so the picture takes over once it is here)
  if ((name === 'rdig' || name === 'rbrush' || name === 'ruse') && ASSET.img['btn_' + name.slice(1)]) { const im = ASSET.img['btn_' + name.slice(1)], k = mk(im.width, im.height); k.g.drawImage(im, 0, 0); return iconCache['a' + name] = k; }   // the round dig and brush buttons (tools/action_buttons_export.py)
  if (name === 'bag' && ASSET.img.icon_bag) { const k = mk(16, 16); k.g.drawImage(ASSET.img.icon_bag, 0, 0); return iconCache['a' + name] = k; }   // painted 16x16 bag icon
  if (name === 'book' && ASSET.img.icon_log) { const k = mk(16, 16); k.g.drawImage(ASSET.img.icon_log, 0, 0); return iconCache['a' + name] = k; }   // painted 16x16 collection log icon
  const c = mk(16, 16);
  switch (name) {
    case 'beach': LN(c, 3, 14, 12, 4, '#8a5a30'); LN(c, 4, 14, 13, 4, '#a8743a'); RC(c, 9, 2, 6, 3, '#c08a40'); RC(c, 9, 2, 6, 1, '#e8b870'); RC(c, 11, 5, 2, 2, '#6b4423'); break;
    case 'camp': for (let y = 0; y < 11; y++) RC(c, 8 - Math.round(y * 0.65), 3 + y, 1 + Math.round(y * 1.3), 1, y % 2 ? '#e8d8b0' : '#c9503f'); RC(c, 7, 10, 2, 4, '#4a3326'); RC(c, 1, 14, 14, 1, '#6b4423'); break;
    case 'book': RC(c, 2, 1, 12, 14, '#2f8f86'); RC(c, 2, 1, 2, 14, '#1f6a63'); RC(c, 5, 3, 7, 1, '#f5e9cf'); RC(c, 5, 5, 5, 1, '#f5e9cf'); DC(c, 9, 10, 2, '#f2b84b'); break;
    case 'bag': RC(c, 3, 5, 10, 10, '#a8743a'); RC(c, 3, 5, 10, 2, '#c28a52'); RC(c, 5, 1, 6, 4, '#8a5a30'); RC(c, 6, 2, 4, 2, '#a8743a'); RC(c, 5, 10, 6, 4, '#8a5a30'); RC(c, 7, 9, 2, 2, '#f2b84b'); break;
    case 'wave': RC(c, 5, 6, 7, 8, '#f0c8a0'); RC(c, 5, 3, 1, 4, '#f0c8a0'); RC(c, 7, 2, 1, 5, '#f0c8a0'); RC(c, 9, 2, 1, 5, '#f0c8a0'); RC(c, 11, 3, 1, 4, '#f0c8a0'); RC(c, 2, 8, 3, 2, '#f0c8a0'); break;
  }
  return iconCache['a' + name] = OL(c);
}
function dataURL(c, key) { return iconCache['u' + key] || (iconCache['u' + key] = c.toDataURL()); }
const itemURL = (id, tier) => dataURL(itemIcon(id, tier), 'i' + id + (hasTiers(id) ? '#' + clamp(tier | 0 || 1, 1, 3) : ''));
const actURL = n => /^r(dig|brush|use)$/.test(n) && !ASSET.img['btn_' + n.slice(1)] ? actIcon(n).toDataURL() : dataURL(actIcon(n), 'a' + n);   // (the stand-in for a round button isn't kept either)

// the camp station: a tent, a table and a crate
function makeCamp() {
  const c = mk(60, 46);
  for (let y = 0; y < 22; y++) { const w = 6 + y * 2; RC(c, 30 - w / 2, 4 + y, w, 1, Math.floor(y / 3) % 2 ? '#e8d8b0' : '#c9503f'); }
  RC(c, 24, 18, 12, 8, '#3a2a20'); RC(c, 2, 28, 22, 3, '#8a5a30'); RC(c, 3, 31, 2, 7, '#6b4423'); RC(c, 21, 31, 2, 7, '#6b4423'); RC(c, 5, 24, 5, 4, '#c9a46a'); RC(c, 12, 25, 8, 3, '#8a919c');
  RC(c, 40, 26, 14, 12, '#a8743a'); RC(c, 40, 26, 14, 2, '#c9965a'); RC(c, 46, 26, 2, 12, '#7a5028'); RC(c, 29, 0, 2, 6, '#6b4423'); RC(c, 31, 0, 6, 3, '#f2b84b');
  return anchor(OL(c), 31, 40);
}
function maskBoxes(cv, ax, ay, whole, trim) {   // trim: leave out this share of the picture's height at the back (the top), so the solid part is not as deep   // a picture's opaque pixels as a list of solid boxes [x, y, w, h] relative to its anchor (rows with the same run are merged); `whole` makes it one box around everything
  const w = cv.width, h = cv.height, d = cv.g.getImageData(0, 0, w, h).data;
  if (whole) { let x0 = w, x1 = -1, y0 = h, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return x1 < 0 ? [] : [[x0 - ax, y0 - ay, x1 - x0 + 1, y1 - y0 + 1]]; }
  const out = []; let open = [], top = h, bot = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { top = Math.min(top, y); bot = Math.max(bot, y); }
  const from = trim ? top + Math.round((bot - top + 1) * trim) : 0;
  for (let y = 0; y <= h; y++) {
    const runs = []; if (y < h && y >= from) { let s = -1; for (let x = 0; x <= w; x++) { const on = x < w && d[(y * w + x) * 4 + 3] > 8; if (on && s < 0) s = x; if (!on && s >= 0) { runs.push([s, x - s]); s = -1; } } }
    const cur = []; for (const r of runs) { const k = r[0] + ':' + r[1], f = open.find(o => o.k === k); cur.push(f || { k, x: r[0], w: r[1], y0: y }); }
    for (const o of open) if (!cur.includes(o)) out.push([o.x - ax, o.y0 - ay, o.w, y - o.y0]); open = cur;
  }
  return out;
}
function buildSprites() {
  SPR.camp = makeCamp();
  const T = ASSET.tree, im = ASSET.img.tree;   // the tree is three layers: trunk, crown (drawn over everything, it sways) and the crown's shadow
  const cut = (img, q) => { const c = mk(q.w, q.h); c.g.drawImage(img, q.x, q.y, q.w, q.h, 0, 0, q.w, q.h); return c; };
  if (T && im) {
    const trunk = cut(im, T.trunk); trunk.ax = T.trunk.ax; trunk.ay = T.trunk.ay;
    const crown = cut(im, T.crown); crown.ax = -T.crown.ox; crown.ay = -T.crown.oy;
    const shadow = cut(im, T.shadow); shadow.g.globalCompositeOperation = 'source-in'; shadow.g.fillStyle = '#0c1a0c'; shadow.g.fillRect(0, 0, shadow.width, shadow.height); shadow.ax = -T.shadow.ox; shadow.ay = -T.shadow.oy;
    SPR.tree = { trunk, crown, shadow };
  }
  SPR.trees = [];   // the tree varieties (tools/tree_export.py, assets/props/trees.json): the same three pieces each
  if (ASSET.trees && ASSET.img.trees) for (const T2 of ASSET.trees) {
    const im2 = ASSET.img.trees, trunk = cut(im2, T2.trunk); trunk.ax = T2.trunk.ax; trunk.ay = T2.trunk.ay;
    const crown = cut(im2, T2.crown); crown.ax = -T2.crown.ox; crown.ay = -T2.crown.oy;
    const shadow = cut(im2, T2.shadow); shadow.g.globalCompositeOperation = 'source-in'; shadow.g.fillStyle = '#0c1a0c'; shadow.g.fillRect(0, 0, shadow.width, shadow.height); shadow.ax = -T2.shadow.ox; shadow.ay = -T2.shadow.oy;
    SPR.trees.push({ trunk, crown, shadow, name: T2.name });
  }
  for (const p of STALL_KINDS) if (ASSET.img[p + '_stall']) {   // a market stall is three same-size layers sharing one anchor (bottom of the counter): ground shadow, stallholder (behind the counter) and the stall itself
    const L = {}; for (const k of ['stall', 'merchant', 'shadow']) { const im = ASSET.img[p + '_' + k], c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = 27; c.ay = 65; L[k] = c; }
    SPR[p] = L.stall; SPR[p].merchant = L.merchant; SPR[p].shadow = L.shadow;
  }
  if (ASSET.img.workbench) { const im = ASSET.img.workbench, c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = 16; c.ay = 23; SPR.bench = c; const sm = ASSET.img.workbench_shadow, sh = mk(sm.width, sm.height); sh.g.drawImage(sm, 0, 0); sh.ax = 16; sh.ay = 23; c.shadow = sh; sh.own = true; }   // the workbench: table, cloth, mat and hammer in one piece, anchored at the bottom of the table; its shadow is the one you drew
  const prop = (n, ax, ay) => { const im = ASSET.img[n]; if (!im) return null; const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = ax; c.ay = ay; const sm = ASSET.img[n + '_shadow']; if (sm) { const s = mk(sm.width, sm.height); s.g.drawImage(sm, 0, 0); s.ax = ax; s.ay = ay; c.shadow = s; } return c; };   // a still prop and its cast shadow, sharing one anchor
  SPR.anvil = prop('anvil', 11, 16); SPR.hammer = prop('hammer', 3, 11);
  if (ASSET.img.furnace_body) {   // the furnace: a still body with its conveyor belt, and the parts that move while it smelts (all 96x64, same origin, anchored under the middle of the furnace itself)
    const I = ASSET.img, one = im => { const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = 76; c.ay = 64; return c; }, strip = im => [0, 1, 2, 3, 4].map(f => { const c = mk(96, 64); c.g.drawImage(im, f * 96, 0, 96, 64, 0, 0, 96, 64); c.ax = 76; c.ay = 64; return c; });
    const f = one(I.furnace_body); f.coals = one(I.furnace_coals); f.coalsDim = one(I.furnace_coals_dim); f.flames = strip(I.furnace_flames); f.smoke = strip(I.furnace_smoke); f.bar = strip(I.furnace_bar); if (I.furnace_shadow) f.shadow = one(I.furnace_shadow); SPR.furnace = f;
  }
  if (ASSET.img.campfire) { const im = ASSET.img.campfire; SPR.campfire = [0, 1, 2, 3].map(f => { const c = mk(16, 22); c.g.drawImage(im, f * 16, 0, 16, 22, 0, 0, 16, 22); c.ax = 8; c.ay = 21; return c; }); }   // a placeholder campfire: four flame frames (swap the picture for your own any time)
  if (typeof lightInit === 'function') lightInit();
  if (ASSET.img.museum_back) { const mc = im => { const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = 107; c.ay = 167; return c; }; const b = mc(ASSET.img.museum_back); b.door = mc(ASSET.img.museum_door); b.sign = mc(ASSET.img.museum_sign); b.ground = mc(ASSET.img.museum_ground); { const gd = b.ground.g.getImageData(0, 0, b.ground.width, b.ground.height).data; b.gmask = new Uint8Array(b.ground.width * b.ground.height); for (let i = 0; i < b.gmask.length; i++) b.gmask[i] = gd[i * 4 + 3] > 20 ? 1 : 0; }   // where the museum's porch and steps are (for the height you stand at)
     b.cols = mc(ASSET.img.museum_cols); SPR.museum = b;   // three layers drawn at three depths (see tools/museum_export.py)
    if (ASSET.img.museum_col) {   // the collision picture becomes a list of boxes (merged rows), relative to the building's anchor
      const im = ASSET.img.museum_col, cc = mk(im.width, im.height); cc.g.drawImage(im, 0, 0); const d = cc.g.getImageData(0, 0, im.width, im.height).data, rows = [];
      for (let y = 0; y < im.height; y++) { const runs = []; let s = -1; for (let x = 0; x <= im.width; x++) { const on = x < im.width && d[(y * im.width + x) * 4 + 3] > 8; if (on && s < 0) s = x; if (!on && s >= 0) { runs.push([s, x - s]); s = -1; } } rows.push(runs); }
      b.col = []; let open = []; const key = r => r.join(',');
      const Tinv = r => r >= 167 ? r : r >= 138 ? (r + 117.9) / 1.7059 : r + 12;   // the picture is painted where things are DRAWN; you stand 12 pixels lower than you are drawn on the porch, so the red areas move down with the floor they sit on
      for (let y = 0; y <= im.height; y++) { const runs = y < im.height ? rows[y] : [], cur = []; for (const r of runs) { const k = r[0] + ':' + r[1], f = open.find(o => o.k === k); cur.push(f ? f : { k, x: r[0], w: r[1], y0: y }); } for (const o of open) if (!cur.includes(o)) { const a = Math.round(Tinv(o.y0)), c = Math.round(Tinv(y)); b.col.push([o.x - 107, a - 167, o.w, Math.max(1, c - a)]); } open = cur; }
    }
  }   // the museum from outside: building, doors and hanging banner (same size and origin; anchored at the bottom middle of the steps)
  if (ASSET.img.museum_props && ASSET.mProps) { SPR.mprop = {}; for (const n in ASSET.mProps) { const d = ASSET.mProps[n], c = cut(ASSET.img.museum_props, { x: d.sx, y: d.sy, w: d.w, h: d.h }); c.ax = d.ax; c.ay = d.ay; if (/^case_|^stage$|^board$/.test(n)) c.col = maskBoxes(c, d.ax, d.h, n === 'stage', /^case_/.test(n) ? 0.3 : 0);   // the brown parts of a case (and the whole stage) are solid
      if (d.over) { c.over = cut(ASSET.img.museum_props, { x: d.ox, y: d.oy != null ? d.oy : d.sy, w: d.w, h: d.h }); c.overA = d.overAlpha == null ? 1 : d.overAlpha; c.overM = d.overBlend || 'normal';
      if (c.overM === 'multiply') {   // multiply needs something under it: where the case itself is under the glass it is multiplied as it is; where only the floor is, the same multiply is worked out once against the marble's colour
        const w = c.width, h = c.height, bd = c.g.getImageData(0, 0, w, h).data, gd = c.over.g.getImageData(0, 0, w, h), ob = mk(w, h), og = mk(w, h), oi = ob.g.createImageData(w, h), gi = og.g.createImageData(w, h), F = [209, 205, 191];
        for (let i = 0; i < w * h * 4; i += 4) { const a = gd.data[i + 3]; if (!a) continue; if (bd[i + 3] > 8) { oi.data[i] = gd.data[i]; oi.data[i + 1] = gd.data[i + 1]; oi.data[i + 2] = gd.data[i + 2]; oi.data[i + 3] = a; } else { gi.data[i] = F[0] * gd.data[i] / 255; gi.data[i + 1] = F[1] * gd.data[i + 1] / 255; gi.data[i + 2] = F[2] * gd.data[i + 2] / 255; gi.data[i + 3] = a; } }
        ob.g.putImageData(oi, 0, 0); og.g.putImageData(gi, 0, 0); c.overB = ob; c.overG = og;
      } } SPR.mprop[n] = c; } }   // things inside the museum: cases, stage, board, wall panels, windows
  if (SPR.mprop && ASSET.img.museum_decor && ASSET.mDecor) for (const n in ASSET.mDecor) {   // furniture, plants, windows, the welcome desk and the exhibits' cases and pieces (assets/museum/decor.json)
    const d = ASSET.mDecor[n], c = cut(ASSET.img.museum_decor, { x: d.sx, y: d.sy, w: d.w, h: d.h }); c.ax = d.ax; c.ay = d.ay; c.label = d.label; if (d.solid) c.col = maskBoxes(c, d.ax, d.h, false, 1 - d.solid); SPR.mprop[n] = c;
  }
  if (ASSET.img.museum_tiers && ASSET.mTiers) { SPR.mtier = {}; SPR.mtierF = {}; for (const n in ASSET.mTiers) { const cq = q => cut(ASSET.img.museum_tiers, { x: q[0], y: q[1], w: q[2], h: q[3] }); SPR.mtier[n] = ASSET.mTiers[n].t.map(cq); SPR.mtierF[n] = ASSET.mTiers[n].f.map(cq); } }   // t: the finds without their stands (the log's icons); f: as drawn, stand and all (the display cases)   // every artifact in its three tiers (assets/museum/tiers.json)
  if (ASSET.img.museum_pieces && ASSET.mPieces) { SPR.mpiece = {}; for (const n in ASSET.mPieces) { const d = ASSET.mPieces[n]; SPR.mpiece[n] = cut(ASSET.img.museum_pieces, { x: d.sx, y: d.sy, w: d.w, h: d.h }); } }   // every piece of a set on its own (the collection log)
  if (ASSET.img.museum_items && ASSET.mItems) { SPR.mitem = {}; for (const n in ASSET.mItems) { const d = ASSET.mItems[n], c = cut(ASSET.img.museum_items, { x: d.sx, y: d.sy, w: d.w, h: d.h }); c.ix = d.ix; c.iy = d.iy; c.label = d.label; c.case = d.case;
    if (d.stages) c.stages = d.stages.map(q => cut(ASSET.img.museum_items, { x: q[0], y: q[1], w: d.w, h: d.h })); SPR.mitem[n] = c; } }   // what is on display in a case: drawn between its base and its glass, already placed (ix, iy) for that case
  SPR.decor = {}; const D = ASSET.decor, dm = ASSET.img.decor;   // flowers, bushes, rocks and pebbles: anchored at their bottom centre
  if (D && dm) for (const n in D) { const c = cut(dm, D[n]); c.ax = D[n].ax; c.ay = D[n].ay; SPR.decor[n] = c; }
  SPR.leaves = []; const lm = ASSET.img.leaves;   // falling leaf: 4 frames x 3 variants, 5x5 cells
  if (lm) for (let f = 0; f < 4; f++) { SPR.leaves[f] = []; for (let k = 0; k < 3; k++) { const c = cut(lm, { x: f * 15 + k * 5, y: 0, w: 5, h: 5 }); c.ax = 2; c.ay = 2; SPR.leaves[f][k] = c; } }
}

// ---- cliffs (tools/cliff_export.py): a raised block of grass with a stone face below it, any size, built from the 16 px tileset ------------------------------
// w, h: the grass top in tiles. The face is 32 px tall and the grass's bottom edge hangs 12 px over it, so the picture is w*16 by h*16 + 20; anchored at its bottom left.
const CLIFF_FACE = 20;
function cliffSprite(w, h) {
  const T = ASSET.img.cliff_tiles; if (!T) return null; const key = w + 'x' + h; SPR.cliff = SPR.cliff || {}; if (SPR.cliff[key]) return SPR.cliff[key];
  const c = mk(w * 16, h * 16 + CLIFF_FACE), t = (k, x, y) => c.g.drawImage(T, k * 16, 0, 16, 16, x, y, 16, 16), fy = h * 16 - 12;
  for (let i = 0; i < w; i++) { const col = i === 0 ? 0 : i === w - 1 ? 3 : 1 + (i % 2); t(9 + col, i * 16, fy); t(13 + col, i * 16, fy + 16); }   // the face: ends, and two middles taking turns
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const r = j === 0 ? 0 : j === h - 1 ? 2 : 1, q = i === 0 ? 0 : i === w - 1 ? 2 : 1; t(r * 3 + q, i * 16, j * 16); }   // the grass top over it (a 9-slice)
  c.ax = 0; c.ay = c.height; c.box = [1, -(c.height - 5), c.width - 2, c.height - 5];   // solid all over except a few pixels at the back, so you can stand right behind it
  return SPR.cliff[key] = c;
}

// The two-step cliff exactly as drawn (assets/tiles/cliff_pair.png, tools/cliff_export.py), anchored at its bottom left. Its layout in the drawing's own pixels
// (the picture's top left is 70, 191; the ground line is y 280), measured from the art: where you can stand, how high, and the stairs between.
//   zones: [x0, y0, x1, y1, height at x0, height at x1] in ground positions (you are drawn that many pixels higher); solid: what you bump into on the ground.
const CLIFF_PAIR = { ox: 56, oy: 148, gy: 237,
  zones: [[61, 176, 103, 234, 24, 24, 'hillside'], [108, 176, 167, 234, 9, 9, 'meadow'],   // (the tops are dig zones of these sites: dig anywhere on them)
         [102, 197, 125, 208, 24, 9], [164, 198, 186, 212, 9, 0]],   // (a stair's band: drawn, its top lines up with the stair's top step at its high end and its bottom with the bottom step at its low end, so your feet stay on the steps all the way; the game gives it 3 px more room)
  holes: [[1, 104, 182, 122, 208]],   // places on a top you can't walk (zone index, x0, y0, x1, y1): the top stair's spot on the low top, so you get onto it only from its foot
  solid: [[57, 172, 107, 236], [107, 172, 170, 236], [169, 190, 180, 214]],   // (both backs at the same line, so you slide along them; the outer stair solid where it is drawn)
  tops: [[[56, 148, 109, 217], [106, 173, 121, 200]], [[107, 164, 172, 233], [170, 189, 179, 213]]],   // each top's grass as drawn, and the stair leading off it (art pixels): up there your shadow stays on these
  stairs: [['cliff_stair1', 213, 'top', 182], ['cliff_stair2', 190, 'side', 195]] };   // [picture, its foot (or, on its side, its back), where, its back as seen from up on the cliff]: up there you are behind a stair only north of its back
// The cliff tops' grass gets light and shadow patches too, big solid blobs like the ground's but from their own noise, with lighter patches as well as darker
// (raised ground in the sun), from their own noise. Only the plain grass colour is touched (never edges, fringe or stone); the same art pixel always gets the same shade.
const CLIFF_SHADE = { base: [145, 166, 106], lo: [139, 160, 99], hi: [151, 172, 111], seed: 907, sizes: [64, 26, 7], weights: [0.62, 0.3, 0.08], loAt: 0.38, hiAt: 0.62 };
function cliffPatches(c) {
  const P = CLIFF_SHADE, w = c.width, h = c.height, id = c.g.getImageData(0, 0, w, h), d = id.data, sm = t => t * t * (3 - 2 * t);
  const oct = P.sizes.map((s, k) => { const gw = Math.ceil(w / s) + 2, gh = Math.ceil(h / s) + 2, v = new Float32Array(gw * gh); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) v[y * gw + x] = hash2(x, y, P.seed + k); return { s, w: P.weights[k], gw, v }; });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; if (d[i + 3] === 0 || d[i] !== P.base[0] || d[i + 1] !== P.base[1] || d[i + 2] !== P.base[2]) continue; let n = 0;
    for (const o of oct) { const fx = x / o.s, fy = y / o.s, ix = fx | 0, iy = fy | 0, u = sm(fx - ix), t = sm(fy - iy), v = o.v, gw = o.gw, k = iy * gw + ix; n += o.w * ((v[k] * (1 - u) + v[k + 1] * u) * (1 - t) + (v[k + gw] * (1 - u) + v[k + gw + 1] * u) * t); }
    n += (hash2(x, y, P.seed + 9) - 0.5) * 0.02;
    const col = n > P.hiAt ? P.hi : n < P.loAt ? P.lo : null; if (col) { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; }
  }
  c.g.putImageData(id, 0, 0);
}
function cliffPairSprite() {
  const im = ASSET.img.cliff_pair; if (!im) return null; if (SPR.cliffPair) return SPR.cliffPair;
  const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); cliffPatches(c); c.ax = 0; c.ay = c.height;
  const sh = ASSET.img.cliff_shadow;
  if (sh) {
    c.shadow = mk(sh.width, sh.height); c.shadow.g.drawImage(sh, 0, 0); c.shadow.g.globalCompositeOperation = 'source-in';
    c.shadow.g.fillStyle = 'rgb(218,221,207)'; c.shadow.g.fillRect(0, 0, sh.width, sh.height);
  }
  c.stairs = CLIFF_PAIR.stairs.map(([n, fy, where, tb]) => { const si = ASSET.img[n]; if (!si) return null; const s = mk(si.width, si.height); s.g.drawImage(si, 0, 0); cliffPatches(s); s.ax = 0; s.ay = s.height; s.fy = fy; s.where = where; s.tb = tb; return s; }).filter(Boolean);
  return SPR.cliffPair = c;
}

// rope barriers (tools/cliff_export.py): pieces to mark off a dig site, placed on the 16 px grid, anchored at their cell's bottom left
const ROPE_KINDS = ['tl', 't', 'tr', 'l', 'r', 'bl', 'b', 'br', 'short'];
function ropeSprite(v) {
  const im = ASSET.img['rope_' + v]; if (!im) return null; SPR.rope = SPR.rope || {}; if (SPR.rope[v]) return SPR.rope[v];
  const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = 0; c.ay = c.height; return SPR.rope[v] = c;
}
