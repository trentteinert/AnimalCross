'use strict';
// Map editor: open the game with ?edit. Paint tiles, place objects, drag out the pier, set the spawn point.
// Edits autosave to a browser draft; "Save to project" writes maps/island.json (needs server.py), "Export" downloads it.
const ED = {
  on: false, zoom: 3, cam: { x: 0, y: 0 }, tool: 'paint', mt: 'floor', mtile: 0, tile: 3, brush: 1, place: null, sel: null, snap: 8, grid: true,
  undo: [], redo: [], cur: '', keys: {}, mouse: { sx: 0, sy: 0, wx: 0, wy: 0, in: false }, dirty: false, stroke: null, strokeChanged: false,
  pan: null, mv: null, shade: false, drect: null, msg: '', msgT: 0, last: 0, lastWheel: 0, unsaved: false
};
const TILE_NAMES = ['Deep water', 'Shallow water', 'Sand', 'Grass', 'Dirt path', 'Cobble', 'Pond'];
const TILE_COL = ['#2e6294', '#5fa8c0', '#f1d8a6', '#abb488', '#c89676', '#c9b790', '#54a0b8'];
const PAL = [
  { k: 'camp', n: 'Camp (process and craft)' }, { k: 'shop', n: 'Merchant stall' }, { k: 'gear', n: 'Equipment stall' }, { k: 'ward', n: 'Wardrobe stall' }, { k: 'bench', n: 'Workbench' }, { k: 'campfire', n: 'Campfire' }, { k: 'board', v: 'task', n: 'Task board' }, { k: 'board', v: 'lead', n: 'Leaderboard' }, { k: 'board', v: 'chalk', n: 'Chalkboard' }, { k: 'tip', n: 'Tip note (its text: the next unused tip in js/tips.js, or set id)' }, { k: 'cliff', n: 'Cliff (test, 6 x 4)' }, { k: 'cliffpair', n: 'Cliff, two steps with stairs' }, { k: 'cstair', n: 'Cliff stair (its top left on the east or west edge of a painted cliff, where the top step goes)' }, { k: 'rope', v: 'tl', n: 'Rope barrier: top left' }, { k: 'rope', v: 't', n: 'Rope barrier: top' }, { k: 'rope', v: 'tr', n: 'Rope barrier: top right' }, { k: 'rope', v: 'l', n: 'Rope barrier: left' }, { k: 'rope', v: 'r', n: 'Rope barrier: right' }, { k: 'rope', v: 'bl', n: 'Rope barrier: bottom left' }, { k: 'rope', v: 'b', n: 'Rope barrier: bottom' }, { k: 'rope', v: 'br', n: 'Rope barrier: bottom right' }, { k: 'rope', v: 'short', n: 'Rope barrier: short (16 px)' }, { k: 'anvil', n: 'Anvil' }, { k: 'hammer', n: 'Decorative hammer' }, { k: 'furnace', n: 'Furnace' }, { k: 'tree', v: 0, n: 'Tree' }, { k: 'tree', v: 1, n: 'Bare tree' },
  { k: 'decor', d: 'flower0', n: 'Flower: red' }, { k: 'decor', d: 'flower1', n: 'Flower: purple' }, { k: 'decor', d: 'flower2', n: 'Flower: gold' }, { k: 'decor', d: 'flower3', n: 'Flower: small red' }, { k: 'decor', d: 'flower4', n: 'Flower: small white' }, { k: 'decor', d: 'flower5', n: 'Flower: poppy' }, { k: 'decor', d: 'flower6', n: 'Flower: blue' }, { k: 'decor', d: 'flower7', n: 'Flower: pink' },
  { k: 'decor', d: 'bush0', n: 'Bush 1' }, { k: 'decor', d: 'bush1', n: 'Bush 2' }, { k: 'decor', d: 'bush2', n: 'Bush 3' }, { k: 'decor', d: 'bush3', n: 'Bush 4' }, { k: 'decor', d: 'bush4', n: 'Bush 1 (olive)' }, { k: 'decor', d: 'bush5', n: 'Bush 2 (olive)' }, { k: 'decor', d: 'bush6', n: 'Bush 3 (olive)' }, { k: 'decor', d: 'bush7', n: 'Bush 4 (olive)' },
  { k: 'decor', d: 'rock0', n: 'Rock' }, { k: 'decor', d: 'rock1', n: 'Big rock' }, { k: 'decor', d: 'pebble0', n: 'Pebble 1' }, { k: 'decor', d: 'pebble1', n: 'Pebble 2' }, { k: 'decor', d: 'pebble2', n: 'Pebble 3' },
  { k: 'bldg', v: 'matt', n: "Mattocks 'n More (equipment shop)" }, { k: 'bldg', v: 'bits', n: "Bits 'n Bobs (merchant)" }, { k: 'bldg', v: 'thrift', n: "Kudo's Thrift (clothes)" },
  { k: 'fence', v: 'h', n: 'Fence: east-west' }, { k: 'fence', v: 'h2', n: 'Fence: east-west 2' }, { k: 'fence', v: 'v', n: 'Fence: north-south' }, { k: 'fence', v: 'vopen', n: 'Fence: north-south, open end' },
  { k: 'fence', v: 'dd', n: 'Fence: diagonal down' }, { k: 'fence', v: 'ddopen', n: 'Fence: diagonal down, open end' }, { k: 'fence', v: 'du', n: 'Fence: diagonal up' }, { k: 'fence', v: 'hgate', n: 'Fence gate (opens as you walk up)' },
  { k: 'duckw', n: 'Duck (on the water)' }, { k: 'sign', v: 'one', n: 'Signpost' }, { k: 'sign', v: 'arrow_l', n: 'Arrow sign, left' }, { k: 'sign', v: 'arrow_r', n: 'Arrow sign, right' }, { k: 'sign', v: 'small', n: 'Signpost, small' }, { k: 'sign', v: 'post', n: 'Direction post (lamp)' }, ...Object.keys(DOCK_PIECES).map(v => ({ k: 'dockpiece', v, n: DOCK_PIECES[v].n })), { k: 'lamp', v: 'l', n: 'Lamp post, arm left' }, { k: 'lamp', v: 'r', n: 'Lamp post, arm right' }, { k: 'lamp', v: 'b', n: 'Lamp post, from behind' }, { k: 'lamp', v: 'f', n: 'Lamp post, from the front' }, { k: 'well', n: 'Wishing well' },
  // (the nature and decoration sprites were removed while they are remade: add new palette entries here)
];
let EPAL = PAL;   // the palette in use: the museum has its own (cases with every item, wall panels, stage...)
function museumPal() {   // cases (empty; pick what goes in them from the list above) and everything else that stands in the room
  const P = [], M = ASSET.mProps || {}, nice = { case_1x1: '1x1 case', case_2x1: '2x1 case', case_2x2: '2x2 case', case_3x2: '3x2 case (permanent exhibit)', case_3x3: '3x3 case (old)', case_3x1: '3x1 case (old)', case_1x2: '1x2 case (old)', stage: 'Stage', board: 'Information board', statue: 'Statue', panel_fossils: 'Fossil panel', panel_scorpion: 'Scorpion panel', plaque: 'Plaque', window: 'Window', stanchion: 'Stairs rope', arch: 'Stairs arch', arch_narrow: 'Stairs arch (narrow)', noentry: 'No entry sign', exit_sign: 'Exit sign' };
  for (const n of ['case_1x1', 'case_2x1', 'case_2x2', 'case_3x2', 'stage', 'board', 'statue', 'panel_fossils', 'panel_scorpion', 'plaque', 'window', 'arch', 'arch_narrow', 'noentry', 'stanchion', 'exit_sign']) if (M[n]) P.push({ k: 'mprop', pn: n, n: nice[n] });
  if (ASSET.mDecor) for (const n of Object.keys(ASSET.mDecor).sort((a, b) => ASSET.mDecor[a].label.localeCompare(ASSET.mDecor[b].label))) if (M[n] || SPR.mprop[n]) P.push({ k: 'mprop', pn: n, n: ASSET.mDecor[n].label });   // everything in decor.json: furniture, plants, windows, the exhibits
  return P;
}
function itemSelectHTML() {
  const I = ASSET.mItems || {}, nice = { case_1x1: '1x1 case', case_2x1: '2x1 case', case_2x2: '2x2 case', case_3x2: '3x2 case (permanent exhibit)' };
  return `<label class="edth">Case with an item<select id="edNext"><option value="">Choose a case and item...</option>${Object.keys(nice).map(c => `<optgroup label="${nice[c]}"><option value="${c}|">Empty</option>${Object.keys(I).filter(id => I[id].case === c).map(id => `<option value="${c}|${id}">${esc2(I[id].label)}</option>`).join('')}</optgroup>`).join('')}</select></label>`;
}
const mpCache = {};
function mpropPic(pn, item, st) {   // a museum prop as one picture (case + what is in it + glass), for the palette and the editor's ghost
  const key = pn + '|' + (item || '') + '|' + (st | 0); if (mpCache[key]) return mpCache[key];
  const s = SPR.mprop && SPR.mprop[pn]; if (!s) return null; const it = item && SPR.mitem && SPR.mitem[item], pic = it ? (mitemPic(item, st) || it) : null;
  const top = it ? Math.min(0, it.iy) : 0, h = Math.max(s.height, it ? it.iy + it.height : 0) - top, c = mk(s.width, h); c.g.drawImage(s, 0, -top);
  if (pic) c.g.drawImage(pic, it.ix, it.iy - top);
  if (s.over && MUSEUM_GLASS) { c.g.globalAlpha = s.overA; if (s.overB) { c.g.drawImage(s.overG, 0, -top); c.g.globalCompositeOperation = 'multiply'; c.g.drawImage(s.overB, 0, -top); c.g.globalCompositeOperation = 'source-over'; } else c.g.drawImage(s.over, 0, -top); c.g.globalAlpha = 1; }
  c.ax = s.ax; c.ay = s.ay - top; return mpCache[key] = c;
}
const LABELS = { bldg: 'Building', fence: 'Fence', sign: 'Signpost', mprop: 'Museum', camp: 'Camp', shop: 'Stall', bench: 'Workbench', campfire: 'Campfire', tip: 'Tip note', board: 'Board', anvil: 'Anvil', hammer: 'Hammer', furnace: 'Furnace', tree: 'Tree', decor: 'Scenery' };

function entrySpr(e) {
  switch (e.k) {
    case 'camp': return SPR.camp;
    case 'shop': case 'gear': case 'ward': return SPR[e.k];
    case 'bench': return SPR.bench;
    case 'campfire': return SPR.campfire && SPR.campfire[0];
    case 'tip': return tipSpr();
    case 'duckw': return duckSpr(false);
    case 'board': return boardSpr(e.v || 'task');
    case 'bldg': return bldgSpr(e.v || 'matt');
    case 'fence': return fenceSpr(e.v || 'h');
    case 'sign': return signSpr(e.v || 'one');
    case 'lamp': return lampSpr(e.v || 'f');
    case 'dockpiece': return dockSpr(e.v || 'crate');
    case 'well': return wellSpr();
    case 'cliff': return cliffSprite(e.w || 6, e.h || 4);
    case 'cliffpair': return cliffPairSprite();
    case 'cstair': return cliffStairArt();
    case 'rope': return ropeSprite(e.v || 't');
    case 'anvil': return SPR.anvil;
    case 'hammer': return SPR.hammer;
    case 'furnace': return SPR.furnace;
    case 'tree': return SPR.tree && SPR.tree.trunk;
    case 'decor': return SPR.decor[e.d];
    case 'mprop': return mpropPic(e.pn, e.item, 0);
  }
}
function runtimeSpr(o) {
  return o.spr;
}
const anc = s => ({ ax: s.ax != null ? s.ax : s.width / 2, ay: s.ay != null ? s.ay : s.height });
const iconCache2 = {};
function palIcon(i) {
  const ck = (EPAL === PAL ? 'p' : 'm') + i; if (iconCache2[ck]) return iconCache2[ck];
  const s = entrySpr(EPAL[i]), c = mk(40, 40), sc = Math.min(40 / s.width, 40 / s.height, 2); const w = Math.round(s.width * sc), h = Math.round(s.height * sc);
  c.g.drawImage(s, Math.round((40 - w) / 2), Math.round((40 - h) / 2), w, h); return iconCache2[ck] = c.toDataURL();
}
const snapv = v => ED.snap > 1 ? Math.round(v / ED.snap) * ED.snap : Math.round(v);
function msg(t) { ED.msg = t; ED.msgT = performance.now(); const el = $('#edStatus'); if (el) el.dataset.msg = t; }
const esc2 = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function startEditor(src) {
  ED.on = true; document.body.classList.add('editing'); $('#hud').style.display = 'none'; $('#modal').style.display = 'none'; $('#loading').classList.add('hidden');
  injectEditorCSS(); buildEditorUI(); bindEditor();
  ED.cam = { x: W.spawn.x - (innerWidth / ED.zoom) / 2 + 120 / ED.zoom, y: W.spawn.y - innerHeight / ED.zoom / 2 - 40 };
  ED.cur = snapshot(); updateBar(); refreshInspector(); const th = $('#edTheme'); if (th) th.value = W.theme;
  msg(src === 'draft' ? 'Loaded your draft (unsaved edits from last time).' : src === 'file' ? 'Loaded maps/' + AREA + '.json.' : 'Loaded a new default map. Press Save to project to create maps/' + AREA + '.json.');
  requestAnimationFrame(edLoop);
}

// ---- history ----------------------------------------------------------------------------
const snapshot = () => JSON.stringify(serializeMap());
function resizeMap(nw, nh, centred) { // grow or shrink the map; new ground is water, and everything placed moves with the land
  nw = clamp(Math.round(nw) || MW, MAP_MIN, MAP_MAX); nh = clamp(Math.round(nh) || MH, MAP_MIN, MAP_MAX); if (nw === MW && nh === MH) { msg('The map is already ' + MW + ' x ' + MH + '.'); return; }
  const m = JSON.parse(snapshot()), ox = centred ? Math.floor((nw - MW) / 2) : 0, oy = centred ? Math.floor((nh - MH) / 2) : 0, rows = [];
  for (let y = 0; y < nh; y++) { let r = ''; for (let x = 0; x < nw; x++) { const sx = x - ox, sy = y - oy; r += sx >= 0 && sy >= 0 && sx < MW && sy < MH ? m.tiles[sy][sx] : '0'; } rows.push(r); }
  const inside = o => o.x >= 0 && o.y >= 0 && o.x < nw * TS && o.y < nh * TS;
  m.objects.forEach(o => { o.x += ox * TS; o.y += oy * TS; }); m.objects = m.objects.filter(inside);
  (m.structs || []).forEach(q => { q.x0 += ox; q.x1 += ox; q.y0 += oy; q.y1 += oy; }); m.structs = (m.structs || []).filter(q => q.x1 > 0 && q.y1 > 0 && q.x0 < nw && q.y0 < nh);
  m.spawn = { x: clamp(m.spawn.x + ox * TS, 8, nw * TS - 8), y: clamp(m.spawn.y + oy * TS, 8, nh * TS - 8) };
  const od = m.deck || []; m.deck = []; for (let y = 0; y < nh; y++) { let r = ''; for (let x = 0; x < nw; x++) { const sx = x - ox, sy = y - oy; r += sx >= 0 && sy >= 0 && sx < MW && sy < MH && od[sy] ? od[sy][sx] : '0'; } m.deck.push(r); }
  const op = m.pit || []; m.pit = []; for (let y = 0; y < nh; y++) { let r = ''; for (let x = 0; x < nw; x++) { const sx = x - ox, sy = y - oy; r += sx >= 0 && sy >= 0 && sx < MW && sy < MH && op[sy] ? op[sy][sx] : '0'; } m.pit.push(r); }
  const oc = m.cliff || []; m.cliff = []; for (let y = 0; y < nh; y++) { let r = ''; for (let x = 0; x < nw; x++) { const sx = x - ox, sy = y - oy; r += sx >= 0 && sy >= 0 && sx < MW && sy < MH && oc[sy] ? oc[sy][sx] : '0'; } m.cliff.push(r); }
  const os = m.site || []; m.site = []; for (let y = 0; y < nh; y++) { let r = ''; for (let x = 0; x < nw; x++) { const sx = x - ox, sy = y - oy; r += sx >= 0 && sy >= 0 && sx < MW && sy < MH && os[sy] ? os[sy][sx] : '0'; } m.site.push(r); }
  const ow = m.wade || []; m.wade = []; for (let y = 0; y < nh; y++) { let r = ''; for (let x = 0; x < nw; x++) { const sx = x - ox, sy = y - oy; r += sx >= 0 && sy >= 0 && sx < MW && sy < MH && ow[sy] ? ow[sy][sx] : '0'; } m.wade.push(r); }
  const oz = m.zone || []; m.zone = []; for (let y = 0; y < nh; y++) { let r = ''; for (let x = 0; x < nw; x++) { const sx = x - ox, sy = y - oy; r += sx >= 0 && sy >= 0 && sx < MW && sy < MH && oz[sy] ? oz[sy][sx] : '0'; } m.zone.push(r); }
  m.w = nw; m.h = nh; m.tiles = rows; delete m.room; loadMap(m); ED.sel = null; commit(); refreshInspector(); msg('Map is now ' + nw + ' x ' + nh + ' tiles. New ground is water; paint land onto it.');
}
function resizeMuseum(fw, fh) {   // the room's floor plan at a new size: new floor is added on the right and bottom, the rest is kept
  const m = JSON.parse(snapshot()), tm = ASSET.mTiles.tmpl; fw = clamp(Math.round(fw) || 12, tm.minW, 60); fh = clamp(Math.round(fh) || 6, tm.minH, 60);
  const o = m.room, floor = []; for (let y = 0; y < fh; y++) floor.push(((o.floor[y] || '').slice(0, fw)).padEnd(fw, '1'));
  m.room = { w: fw, h: fh, floor, exits: (o.exits || []).filter(e => e.x <= fw && e.y < fh) }; loadMap(m); ED.sel = null; commit(); refreshInspector(); msg('The room is now ' + fw + ' x ' + fh + ' floor tiles.');
}
function commit() {
  const s = snapshot(); if (s === ED.cur) return;
  ED.undo.push(ED.cur); if (ED.undo.length > 80) ED.undo.shift(); ED.cur = s; ED.redo = []; ED.unsaved = true;
  try { localStorage.setItem(areaDraftKey(AREA), s); } catch (e) { } updateBar();
}
function applySnap(s) {
  loadMap(JSON.parse(s)); ED.sel = null; ED.cur = s; ED.unsaved = true; try { localStorage.setItem(areaDraftKey(AREA), s); } catch (e) { } refreshInspector(); updateBar();
}
function undo() { if (!ED.undo.length) return; ED.redo.push(ED.cur); applySnap(ED.undo.pop()); }
function redo() { if (!ED.redo.length) return; ED.undo.push(ED.cur); applySnap(ED.redo.pop()); }

// ---- editing actions ----------------------------------------------------------------------
const findRuntime = src => W.objs.find(o => o.src === src) || null;
function rebuildAndSelect(src) { rebuildAll(!(src && src.k === 'cliffpair')); computeShore(); ED.sel = src ? findRuntime(src) : null; refreshInspector(); }
const isMus = () => W.theme === 'museum' && MAPDATA && MAPDATA.room && ASSET.mTiles && ASSET.mTiles.tmpl;
function paintBlock(tx, ty) {   // museum: add or remove one 32px marble block of floor, or put the exit corridor there. The walls, corners, frame and floor edges around it are placed for you
  const room = MAPDATA.room, bx = Math.floor((tx - 3) / 2), by = Math.floor((ty - 5) / 2);
  if (ED.mt === 'exit') { if (bx < 1 || bx > room.w || by < 0 || by >= room.h) return; if (room.exits && room.exits[0] && room.exits[0].x === bx && room.exits[0].y === by) return; room.exits = [{ x: bx, y: by }]; }
  else { if (bx < 0 || by < 0 || bx >= room.w || by >= room.h) return; const v = ED.mt === 'floor' ? '1' : '0', r = room.floor[by]; if (r[bx] === v) return; room.floor[by] = r.slice(0, bx) + v + r.slice(bx + 1); }
  const R = museumLayout(room), walk = new Set(ASSET.mTiles.walk);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const id = R.tiles[y].charCodeAt(x) - 48; MGRID[y * MW + x] = id; GRID[y * MW + x] = walk.has(id) ? 5 : 0; }
  room.exits = R.exits; MAPDATA.spawn = R.spawn; W.spawn = { x: R.spawn.x, y: R.spawn.y };
  const m = MAPDATA.objects.find(o => o.k === 'mexit'); if (m && R.exitPos[0]) { m.x = R.exitPos[0].x; m.y = R.exitPos[0].y; }
  ED.dirty = true; ED.strokeChanged = true;
}
const WALLP = { panel_fossils: -14, panel_scorpion: -14, plaque: -14, window: -10, arch: 0, arch_narrow: 0, noentry: -23, stanchion: 6, exit_sign: -24 };   // pictures that hang on the back wall: how far their bottom is above the floor's top edge
function wallY(n, x, y) {   // snap a wall picture so it sits on the wall behind the floor under it
  if (!(n in WALLP) || !GRID) return null; const cx = clamp(Math.floor(x / TS), 0, MW - 1); let cy = clamp(Math.floor(y / TS), 0, MH - 1);
  if (GRID[cy * MW + cx] === 5) { while (cy > 0 && GRID[(cy - 1) * MW + cx] === 5) cy--; }
  else { let f = -1; for (let k = 1; k <= 8 && cy + k < MH; k++) if (GRID[(cy + k) * MW + cx] === 5) { f = cy + k; break; } if (f < 0) return null; cy = f; while (cy > 0 && GRID[(cy - 1) * MW + cx] === 5) cy--; }
  return cy * TS + WALLP[n];
}
const isRawMus = () => W.theme === 'museum' && MAPDATA && !MAPDATA.room && MGRID;
function paintAt(tx, ty) {
  if (isMus()) { paintBlock(tx, ty); return; }
  if (isRawMus()) { const b = ED.brush, o = Math.floor((b - 1) / 2), walk = new Set(ASSET.mTiles.walk); for (let dy = 0; dy < b; dy++) for (let dx = 0; dx < b; dx++) { const x = tx - o + dx, y = ty - o + dy; if (x < 0 || y < 0 || x >= MW || y >= MH) continue; const i = y * MW + x; if (MGRID[i] !== ED.mtile) { MGRID[i] = ED.mtile; GRID[i] = walk.has(ED.mtile) ? 5 : 0; ED.dirty = true; ED.strokeChanged = true; } } return; }   // the museum as drawn: paint its own tiles
  const b = ED.brush, o = Math.floor((b - 1) / 2);
  for (let dy = 0; dy < b; dy++) for (let dx = 0; dx < b; dx++) {
    const x = tx - o + dx, y = ty - o + dy; if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
    if (ED.tile === 950 || ED.tile === 951) { const v = ED.tile - 950; if (WADE[y * MW + x] !== v) { WADE[y * MW + x] = v; ED.strokeChanged = true; ED.wadeOnly = true; } continue; }   // wading: only the mark, the water and land are left as they are
    if (ED.tile >= 800 && ED.tile < 900) { const id = ED.tile - 800; if (ZONE[y * MW + x] !== id) { ZONE[y * MW + x] = id; ED.strokeChanged = true; ED.zoneOnly = true; } continue; }   // zones are only marks: the ground isn't touched or redrawn
    { const r = ED.drect || (ED.drect = { x0: x, y0: y, x1: x, y1: y }); r.x0 = Math.min(r.x0, x); r.y0 = Math.min(r.y0, y); r.x1 = Math.max(r.x1, x); r.y1 = Math.max(r.y1, y); if (ED.tile >= 400 && ED.tile < 600) r.pit = true; if (ED.tile < 100 && (wetT(ED.tile) || wetT(GRID[y * MW + x]) || ED.tile === 6 || GRID[y * MW + x] === 6)) ED.strokeWet = true; }   // (what to redraw while you paint)
    if (ED.tile >= 600) { const id = ED.tile - 600; if (CLIFF[y * MW + x] !== id) { CLIFF[y * MW + x] = id; ED.dirty = true; ED.cliffDirty = true; ED.strokeChanged = true; } continue; }
    if (ED.tile >= 400) { const id = ED.tile - 400; if (PIT[y * MW + x] !== id) { PIT[y * MW + x] = id; ED.dirty = true; ED.strokeChanged = true; } continue; }
    if (ED.tile >= 200) { const id = ED.tile - 200; if (SITE[y * MW + x] !== id) { SITE[y * MW + x] = id; ED.dirty = true; ED.strokeChanged = true; } continue; }
    if (ED.tile >= 100) { const id = ED.tile - 100; if (DECK[y * MW + x] !== id) { DECK[y * MW + x] = id; ED.dirty = true; ED.strokeChanged = true; } continue; }
    if (GRID[y * MW + x] !== ED.tile) { GRID[y * MW + x] = ED.tile; ED.dirty = true; ED.strokeChanged = true; }
  }
}
function lineTiles(x0, y0, x1, y1, fn) {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
  for (let n = 0; n < 400; n++) { fn(x0, y0); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
}
function placeAt(wx, wy) {
  const e = ED.place; if (!e) { msg('Pick an object from the palette first.'); return; }
  const o = { k: e.k, x: snapv(wx), y: snapv(wy) }; if (e.kind) o.kind = e.kind; if (e.v != null) o.v = e.v; if (e.style) o.style = e.style; if (e.d) o.d = e.d; if (e.k === 'mprop') { o.n = e.pn; if (e.item) o.item = e.item; }
  if (e.k === 'fence') fenceSnap(o);   // (its end lands on a fence post close by: pieces join up)
  if (e.k === 'sign') o.text = '';
  if (e.k === 'portal') { o.to = e.style === 'exit' ? 'island' : 'cave'; o.sx = e.style === 'exit' ? 512 : 512; o.sy = e.style === 'exit' ? 224 : 912; } if (e.k === 'note') o.text = 'Write your tip here.';
  if (o.k === 'mprop') { const wy = wallY(o.n, o.x, o.y); if (wy != null) o.y = wy; }
  MAPDATA.objects.push(o); rebuildAndSelect(o); commit();
}
function fenceSnap(o) {   // a fence piece placed near another: one of its ends moves onto the nearest post end within 10 px
  const me = BL.meta && BL.meta.fence[o.v]; if (!me) return; const ends = q => { const f = BL.meta.fence[q.v]; return f ? [[q.x, q.y], [q.x + f.b[0] - f.a[0], q.y + f.b[1] - f.a[1]]] : []; };
  const mine = [[0, 0], [me.b[0] - me.a[0], me.b[1] - me.a[1]]]; let best = null;
  for (const q of MAPDATA.objects) if (q.k === 'fence') for (const e of ends(q)) for (const m of mine) { const d = Math.hypot(o.x + m[0] - e[0], o.y + m[1] - e[1]); if (d < 10 && (!best || d < best.d)) best = { d, x: e[0] - m[0], y: e[1] - m[1] }; }
  if (best) { o.x = best.x; o.y = best.y; }
}
function hitTest(wx, wy) {
  const objs = W.objs.slice().sort((a, b) => b.y - a.y);
  for (const o of objs) { if (o.nosel) continue; const s = runtimeSpr(o); if (!s) continue; const x0 = o.x - s.ax, y0 = o.y - s.ay; if (wx >= x0 && wx < x0 + s.width && wy >= y0 && wy < y0 + s.height) return o; }
  return null;
}
function deleteSel() {
  if (!ED.sel) return; const list = MAPDATA.objects, i = list.indexOf(ED.sel.src); if (i >= 0) list.splice(i, 1);
  ED.sel = null; rebuildAll(true); computeShore(); refreshInspector(); commit();
}
function setSpawn(wx, wy) {
  const x = Math.round(wx), y = Math.round(wy);
  if (blockedAt(x, y)) { msg('That spot is blocked (water or an object). Click walkable ground.'); return; }
  MAPDATA.spawn = { x, y }; W.spawn = { x, y }; commit(); msg('Spawn point set.');
}

// ---- input ---------------------------------------------------------------------------------------
function updMouse(e) { ED.mouse = { sx: e.clientX, sy: e.clientY, wx: e.clientX / ED.zoom + ED.cam.x, wy: e.clientY / ED.zoom + ED.cam.y, in: true }; }
function bindEditor() {
  const inp = $('#inp');
  inp.addEventListener('pointerdown', edDown); inp.addEventListener('pointermove', edMove); inp.addEventListener('pointerup', edUp); inp.addEventListener('pointercancel', edUp);
  inp.addEventListener('pointerleave', () => { ED.mouse.in = false; }); inp.addEventListener('wheel', edWheel, { passive: false });
  addEventListener('keydown', edKey); addEventListener('keyup', e => { ED.keys[e.code] = false; });
  const ed = $('#ed'); ed.addEventListener('click', edClick); ed.addEventListener('input', edInput); ed.addEventListener('change', edChange);
}
function edDown(e) {
  try { $('#inp').setPointerCapture(e.pointerId); } catch (_) { } updMouse(e);
  if (e.button === 1 || e.button === 2 || ED.keys.Space) { ED.pan = { sx: e.clientX, sy: e.clientY, cx: ED.cam.x, cy: ED.cam.y }; return; }
  if (e.button !== 0) return;
  const { wx, wy } = ED.mouse, tx = Math.floor(wx / TS), ty = Math.floor(wy / TS);
  switch (ED.tool) {
    case 'paint': ED.stroke = { tx, ty }; ED.strokeChanged = false; ED.strokeWet = false; paintAt(tx, ty); break;
    case 'place': placeAt(wx, wy); break;
    case 'select': { const h = hitTest(wx, wy); ED.sel = h; ED.mv = h ? { dx: h.x - wx, dy: h.y - wy, moved: false } : null; refreshInspector(); break; }
    case 'spawn': setSpawn(wx, wy); break;
    case 'coll': collDown(wx, wy); break;   // (js/editcoll.js)
  }
}
function edMove(e) {
  updMouse(e);
  if (ED.pan) { ED.cam.x = ED.pan.cx - (e.clientX - ED.pan.sx) / ED.zoom; ED.cam.y = ED.pan.cy - (e.clientY - ED.pan.sy) / ED.zoom; return; }
  const { wx, wy } = ED.mouse, tx = Math.floor(wx / TS), ty = Math.floor(wy / TS);
  if (CE.drag) { collMove(wx, wy); return; }
  if (ED.stroke) { lineTiles(ED.stroke.tx, ED.stroke.ty, tx, ty, paintAt); ED.stroke.tx = tx; ED.stroke.ty = ty; }
  else if (ED.mv && ED.sel) {
    const nx = snapv(wx + ED.mv.dx); let ny = snapv(wy + ED.mv.dy); if (ED.sel.src.k === 'mprop') { const wy2 = wallY(ED.sel.src.n, nx, ny); if (wy2 != null) ny = wy2; }
    if (nx !== ED.sel.x || ny !== ED.sel.y) { ED.sel.x = ED.sel.src.x = nx; ED.sel.y = ED.sel.src.y = ny; ED.mv.moved = true; refreshInspector(true); }
  }
}
function edUp() {
  if (ED.pan) { ED.pan = null; return; }
  if (CE.drag) { collUp(); return; }
  if (ED.stroke) {
    ED.stroke = null;
    if (ED.strokeChanged && ED.wadeOnly && (ED.tile === 950 || ED.tile === 951)) { ED.wadeOnly = false; buildDepth(); commit(); }
    else if (ED.strokeChanged && ED.zoneOnly && ED.tile >= 800 && ED.tile < 900) { ED.zoneOnly = false; commit(); }   // zones change nothing on the ground: nothing to redraw
    else if (ED.strokeChanged) { ED.zoneOnly = false; const keep = ED.sel && ED.sel.src; ED.dirty = false; ED.drect = null; rebuildAll(!ED.strokeWet && !ED.shade && !isMus() && !isRawMus()); computeShore(); ED.sel = keep ? findRuntime(keep) : null; commit(); }
  } else if (ED.mv) {
    const m = ED.mv; ED.mv = null;
    if (m.moved) { if (ED.sel && ED.sel.k === 'dprop' && ED.sel.v === 'planks') { const k = ED.sel.src; rebuildAll(); ED.sel = findRuntime(k); }   /* (the dock: drawn with the water, so the ground is drawn again) */ else if (ED.sel && (ED.sel.fl || /^arch/.test(ED.sel.src.n || ''))) { const k = ED.sel.src; rebuildAll(true); ED.sel = findRuntime(k); } else if (ED.sel) { const k = ED.sel.src; rebuildObjects(); ED.sel = findRuntime(k); } commit(); }   // (anything with pieces or colliders of its own: rebuilt where it now stands)
  }
}
function edWheel(e) {
  e.preventDefault(); const now = performance.now(); if (now - ED.lastWheel < 130) return; ED.lastWheel = now;
  const z = clamp(ED.zoom + (e.deltaY < 0 ? 1 : -1), 1, 6); if (z === ED.zoom) return;
  const wx = e.clientX / ED.zoom + ED.cam.x, wy = e.clientY / ED.zoom + ED.cam.y; ED.zoom = z; ED.cam.x = wx - e.clientX / z; ED.cam.y = wy - e.clientY / z; updateBar();
}
function edKey(e) {
  if (e.target && e.target.id === 'edZoneName' && e.key === 'Enter') { e.preventDefault(); addZone(); return; }
  const t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
  ED.keys[e.code] = true; const mod = e.ctrlKey || e.metaKey;
  if (e.code === 'Space') e.preventDefault();
  if (mod && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && e.code === 'KeyY') { e.preventDefault(); redo(); return; }
  if (mod && e.code === 'KeyS') { e.preventDefault(); saveProject(); return; }
  if (e.code === 'Delete' || e.code === 'Backspace') { e.preventDefault(); if (ED.tool === 'coll') collDelete(); else deleteSel(); return; }
  if (e.code === 'Escape') { ED.sel = null; refreshInspector(); return; }
  if (e.code === 'KeyG') { ED.grid = !ED.grid; updateBar(); return; }
  if (W.theme === 'museum' && /^Digit[1-7]$/.test(e.code)) return;
  if (/^Digit[1-7]$/.test(e.code)) { ED.tile = +e.code.slice(5) - 1; ED.tool = 'paint'; updateBar(); }
}
function edClick(e) {
  const b = e.target.closest('[data-ed]'); if (!b) return; const [a, p] = b.dataset.ed.split(':');
  switch (a) {
    case 'tool': ED.tool = p; if (p !== 'place') ED.place = ED.place; if (p !== 'coll') { CE.inst = null; CE.key = null; collSeeInside(); } refreshInspector(); break;
    case 'coll': collClick(p); break;
    case 'tile': ED.tile = +p; ED.tool = 'paint'; if (ED.tile >= 800 && ED.tile < 900 && $('#edZones')) $('#edZones').innerHTML = zonesHTML(); break;
    case 'mt': ED.mt = p; ED.tool = 'paint'; break;
    case 'mtile': ED.mtile = +p; ED.tool = 'paint'; break;
    case 'autoroom': if (confirm('Replace the whole museum with a new room that builds its own walls? (You can undo this.)')) { const m = JSON.parse(snapshot()); m.room = { w: 12, h: 6 }; m.objects = m.objects.filter(o => o.k === 'mexit'); loadMap(m); ED.sel = null; commit(); refreshInspector(); msg('A new room built from its floor plan. Reload the editor to see its tools.'); } break;
    case 'brush': ED.brush = +p; ED.tool = 'paint'; break;
    case 'pal': ED.place = EPAL[+p]; ED.tool = 'place'; break;
    case 'undo': undo(); break; case 'redo': redo(); break;
    case 'grid': ED.grid = !ED.grid; break;
    case 'shade': ED.shade = !ED.shade; W.terrain = renderTerrain(); $('#edShade').classList.toggle('on', ED.shade); break;
    case 'zoomin': ED.zoom = clamp(ED.zoom + 1, 1, 6); break; case 'zoomout': ED.zoom = clamp(ED.zoom - 1, 1, 6); break;
    case 'mroom': resizeMuseum(+$('#edRW').value, +$('#edRH').value); break;
    case 'resize': resizeMap(+$('#edMW').value, +$('#edMH').value, $('#edGrow').value === 'c'); break;
    case 'save': saveProject(); break; case 'export': download('island.json', JSON.stringify(serializeMap())); if (Object.keys(COLL.kinds).length) { setTimeout(() => download('colliders.json', JSON.stringify({ kinds: COLL.kinds })), 400); msg('Exported island.json and colliders.json (the object colliders). Both go in the maps folder.'); } else msg('Exported island.json. Put it in the maps folder to use it.'); break;   // (object colliders live in their own file: maps/colliders.json)
    case 'import': $('#edFile').click(); break;
    case 'play': try { localStorage.setItem(areaDraftKey(AREA), snapshot()); } catch (_) { } location.href = location.pathname + '?map=draft&area=' + AREA; break;
    case 'reset': if (confirm('Replace the whole map with the default island? (You can undo this.)')) { loadMap(defaultFor(AREA)); ED.sel = null; commit(); refreshInspector(); } break;
    case 'reloadfile': discardDraft(); break;
    case 'del': deleteSel(); break;
    case 'addzone': addZone(); break;
    case 'zones': ED.zones = ED.zones === false; break;
    case 'waterz': ED.waterZ = !ED.waterZ; break;
  }
  updateBar();
}
function edInput(e) {
  if (e.target.id === 'edNoteText' && ED.sel) { ED.sel.src.text = e.target.value; ED.sel.text = e.target.value; }
}
function edChange(e) {
  const t = e.target;
  if (t.id === 'edSnap') ED.snap = +t.value;
  else if (t.id === 'edArea') { let a = t.value; if (a === '__new') a = (prompt('Name for the new area (letters, numbers, - or _)') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24); if (a) location.href = location.pathname + '?edit&area=' + a; else t.value = AREA; }
  else if (t.id === 'edZoneTier') { const z = ZONES[ED.tile - 801]; if (z) { z.tier = +t.value; MAPDATA.zones = ZONES; commit(); $('#edZones').innerHTML = zonesHTML(); updateBar(); } }
  else if (t.id === 'edTheme') { MAPDATA.theme = t.value; W.theme = t.value; rebuildAll(); commit(); }
  else if (t.id === 'edNext') { if (!t.value) return; const [pn, item] = t.value.split('|'); ED.place = { k: 'mprop', pn, item: item || undefined, n: pn }; ED.tool = 'place'; updateBar(); }
  else if (ED.sel && t.id === 'edMItem') { const v = t.value || null; if (v) ED.sel.src.item = v; else delete ED.sel.src.item; delete ED.sel.src.st; rebuildAndSelect(ED.sel.src); commit(); }
  else if (ED.sel && t.id === 'edMSt') { const v = +t.value; if (v) ED.sel.src.st = v; else delete ED.sel.src.st; rebuildAndSelect(ED.sel.src); commit(); }
  else if (ED.sel && t.id === 'edFLock') { if (t.value) ED.sel.src.lock = t.value; else delete ED.sel.src.lock; rebuildAndSelect(ED.sel.src); commit(); }
  else if (ED.sel && t.id === 'edSignT') { ED.sel.src.text = t.value.slice(0, 140); commit(); }
  else if (ED.sel && t.id === 'edPTo') { ED.sel.src.to = t.value.trim().toLowerCase(); ED.sel.to = ED.sel.src.to; commit(); }
  else if (ED.sel && (t.id === 'edPSx' || t.id === 'edPSy')) { const k = t.id === 'edPSx' ? 'sx' : 'sy'; ED.sel.src[k] = Math.round(+t.value) || 0; ED.sel[k] = ED.sel.src[k]; commit(); }
  else if (t.id === 'edFile' && t.files[0]) {
    const r = new FileReader(); r.onload = () => { try { const m = JSON.parse(r.result); if (!validMap(m)) throw 0; loadMap(m); ED.sel = null; commit(); refreshInspector(); msg('Imported the map.'); } catch (_) { msg('That file is not a valid map.'); } t.value = ''; }; r.readAsText(t.files[0]);
  }
}
function download(name, text) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
async function saveProject() {
  await collSave();   // (the object colliders: maps/colliders.json)
  const body = JSON.stringify(serializeMap());
  try { const r = await fetch('maps/' + AREA + '.json', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body }); if (!r.ok) throw new Error(r.status); ED.unsaved = false; msg('Saved to maps/' + AREA + '.json. The game will load it.'); }
  catch (err) { download('island.json', body); msg('Could not write to the project folder, so I downloaded island.json. Put it in the maps folder.'); }
  updateBar();
}
async function discardDraft() {
  if (!confirm('Throw away your draft and reload maps/island.json?')) return;
  try { localStorage.removeItem(areaDraftKey(AREA)); } catch (_) { }
  try { const r = await fetch('maps/' + AREA + '.json', { cache: 'no-store' }); const m = r.ok ? await r.json() : null; loadMap(validMap(m) ? m : defaultFor(AREA)); } catch (_) { loadMap(defaultFor(AREA)); }
  ED.sel = null; ED.undo = []; ED.redo = []; ED.cur = snapshot(); ED.unsaved = false; refreshInspector(); updateBar(); msg('Draft discarded.');
}

// ---- loop and drawing ---------------------------------------------------------------------------------------
function edLoop(ts) {
  const dt = Math.min(0.05, (ts - ED.last) / 1000 || 0.016); ED.last = ts;
  try { edUpdate(dt); edRender(ts / 1000); } catch (e) { console.error(e); }
  requestAnimationFrame(edLoop);
}
function edUpdate(dt) {
  const k = ED.keys, sp = 460 / ED.zoom * dt;
  if (k.KeyA || k.ArrowLeft) ED.cam.x -= sp; if (k.KeyD || k.ArrowRight) ED.cam.x += sp; if (k.KeyW || k.ArrowUp) ED.cam.y -= sp; if (k.KeyS || k.ArrowDown) ED.cam.y += sp;
  if (ED.dirty) { buildDist(); if (ED.stroke && ED.drect) renderTerrain(ED.drect); else W.terrain = renderTerrain(); ED.drect = null; if (ED.cliffDirty) { rebuildObjects(); ED.sel = null; ED.cliffDirty = false; } ED.dirty = false; }
  ED.cam.x = clamp(ED.cam.x, -200 / ED.zoom, PW - innerWidth / ED.zoom + 60 / ED.zoom); ED.cam.y = clamp(ED.cam.y, -80 / ED.zoom, PH - innerHeight / ED.zoom + 80 / ED.zoom);
  $('#inp').style.cursor = ED.pan ? 'grabbing' : ED.keys.Space ? 'grab' : ED.tool === 'paint' ? 'crosshair' : ED.tool === 'place' ? 'copy' : ED.tool === 'select' ? 'default' : ED.tool === 'coll' ? collCursor(ED.mouse.wx, ED.mouse.wy) : 'crosshair';
}
function outline(x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h); }
function edRender(now) {
  Z = ED.zoom; VW = innerWidth / Z; VH = innerHeight / Z; g.setTransform(DPR * Z, 0, 0, DPR * Z, 0, 0); g.imageSmoothingEnabled = false;
  const cx = Math.round(ED.cam.x), cy = Math.round(ED.cam.y);
  g.fillStyle = '#121a27'; g.fillRect(0, 0, VW, VH); g.drawImage(W.terrain, -cx, -cy); drawWater(cx, cy, performance.now() / 1000);
  if (fxOn()) fxWater(cx, cy, now);
  const L = W.objs.filter(o => o.x > cx - 160 && o.x < cx + VW + 80 && o.y + (o.k === 'bldgin' ? o.spr.height : 0) > cy - 10 && o.y < cy + VH + 100).sort((a, b) => (a.sy ?? a.y) - (b.sy ?? b.y));
  for (const o of L) drawEnt(o, cx, cy, now); drawCrowns(cx, cy, now); glowFlush();
  if ((ED.waterZ || (ED.tool === 'paint' && (ED.tile === 950 || ED.tile === 951))) && !isMus() && !isRawMus()) drawWaterZones(cx, cy);
  if (ED.zones !== false && ED.tool !== 'coll' && !(ED.tool === 'paint' && (ED.tile === 950 || ED.tile === 951)) && !isMus() && !isRawMus()) drawZones(cx, cy);   // (not while painting water: only the water's zones then)
  if (ED.tool === 'coll') collDraw(cx, cy);
  if (ED.grid) {
    g.fillStyle = 'rgba(255,255,255,0.11)'; const lw = 1 / Z;
    for (let x = Math.max(0, Math.floor(cx / TS)) * TS; x <= Math.min(PW, cx + VW); x += TS) g.fillRect(x - cx, Math.max(0, -cy), lw, Math.min(PH - cy, VH));
    for (let y = Math.max(0, Math.floor(cy / TS)) * TS; y <= Math.min(PH, cy + VH); y += TS) g.fillRect(Math.max(0, -cx), y - cy, Math.min(PW - cx, VW), lw);
  }
  outline(-cx, -cy, PW, PH, 'rgba(242,184,75,0.6)');
  { const sx = Math.round(W.spawn.x - cx), sy = Math.round(W.spawn.y - cy); g.fillStyle = 'rgba(20,24,34,0.4)'; g.fillRect(sx - 5, sy - 1, 10, 2); g.fillStyle = '#f5e9cf'; g.fillRect(sx, sy - 16, 1, 16); g.fillStyle = '#e8483a'; g.fillRect(sx + 1, sy - 16, 8, 5); g.fillStyle = '#fff'; g.fillRect(sx + 1, sy - 16, 8, 1); }
  if (ED.sel) {
    const s = ED.sel; if (s.fl) { g.fillStyle = '#f2b84b'; for (let i = 0; i < 32; i++) { const a = i * 0.196; g.fillRect(Math.round(s.x + Math.cos(a) * 26 - cx), Math.round(s.y + Math.sin(a) * 21 - cy), 2, 2); } }
    else { const sp = runtimeSpr(s); if (sp) outline(Math.round(s.x - sp.ax - cx) - 1, Math.round(s.y - sp.ay - cy) - 1, sp.width + 2, sp.height + 2, '#f2b84b'); }
  }
  const m = ED.mouse;
  if (m.in && !ED.pan) {
    const tx = Math.floor(m.wx / TS), ty = Math.floor(m.wy / TS);
    if (ED.tool === 'paint' && isMus()) { const bx = Math.floor((tx - 3) / 2), by = Math.floor((ty - 5) / 2); outline(48 + bx * 32 - cx, 80 + by * 32 - cy, 32, 32, ED.mt === 'floor' ? '#6fd08c' : ED.mt === 'exit' ? '#f2b84b' : '#e8483a'); }
    else if (ED.tool === 'paint' && isRawMus()) { const b = ED.brush, o = Math.floor((b - 1) / 2); g.globalAlpha = 0.6; for (let dy = 0; dy < b; dy++) for (let dx = 0; dx < b; dx++) g.drawImage(ASSET.img.museum_tiles, (ED.mtile & 15) * 16, (ED.mtile >> 4) * 16, 16, 16, (tx - o + dx) * TS - cx, (ty - o + dy) * TS - cy, 16, 16); g.globalAlpha = 1; outline((tx - o) * TS - cx, (ty - o) * TS - cy, b * TS, b * TS, '#f2b84b'); }
    else if (ED.tool === 'paint') { const b = ED.brush, o = Math.floor((b - 1) / 2); outline((tx - o) * TS - cx, (ty - o) * TS - cy, b * TS, b * TS, '#f2b84b'); if (ED.tile >= 1000) { const id = ED.tile - 1000; g.globalAlpha = 0.6; for (let dy = 0; dy < b; dy++) for (let dx = 0; dx < b; dx++) g.drawImage(ASSET.img.museum_tiles, (id & 15) * 16, (id >> 4) * 16, 16, 16, (tx - o + dx) * TS - cx, (ty - o + dy) * TS - cy, 16, 16); g.globalAlpha = 1; } else { g.fillStyle = TILE_COL[ED.tile]; g.globalAlpha = 0.35; g.fillRect((tx - o) * TS - cx, (ty - o) * TS - cy, b * TS, b * TS); g.globalAlpha = 1; } }
    else if (ED.tool === 'place' && ED.place) {
      const px = snapv(m.wx), py = snapv(m.wy);
      if (ED.place.k === 'patch') { g.fillStyle = 'rgba(255,170,210,0.9)'; for (let i = 0; i < 24; i++) { const a = i * 0.2618; g.fillRect(Math.round(px + Math.cos(a) * 24 - cx), Math.round(py + Math.sin(a) * 19 - cy), 1, 1); } }
      else { const s = entrySpr(ED.place), a = anc(s); g.globalAlpha = 0.6; g.drawImage(s, Math.round(px - a.ax - cx), Math.round(py - a.ay - cy)); g.globalAlpha = 1; }
    } else if (ED.tool === 'spawn') outline(tx * TS - cx, ty * TS - cy, TS, TS, '#f2b84b');
    const st = $('#edStatus'); if (st) { const ty2 = typeAt(m.wx, m.wy), recent = performance.now() - ED.msgT < 6000; st.textContent = (recent && ED.msg ? ED.msg + '   |   ' : '') + 'tile ' + tx + ',' + ty + ' · ' + (ty2 === 7 ? 'Decking' : TILE_NAMES[ty2] || '') + (siteAt(m.wx, m.wy) ? ' · ' + SITES[siteAt(m.wx, m.wy)].n + ' dig site' : '') + (isWater(m.wx, m.wy) ? (wadeAt(m.wx, m.wy) ? ' · wading' : ' · no wading') : '') + (digZoneAt(m.wx, m.wy) ? ' · zone: ' + digZoneAt(m.wx, m.wy).n : '') + ' · px ' + Math.round(m.wx) + ',' + Math.round(m.wy); }
  }
}

// ---- UI ----------------------------------------------------------------------------------------------------
function zonesHTML() {
  const cur = ED.tile > 800 && ED.tile < 900 ? ZONES[ED.tile - 801] : null;
  return ZONES.map((z, i) => `<button class="edt" data-ed="tile:${801 + i}" data-t="${801 + i}"><span style="background:${z.col}"></span>${esc2(z.n)} (tier ${z.tier})</button>`).join('')
    + (cur ? `<label class="edth">Tier for ${esc2(cur.n)} (the mattock it needs, and its odds)<select id="edZoneTier">${[1, 2, 3].map(t => `<option value="${t}"${cur.tier === t ? ' selected' : ''}>Tier ${t}: ${esc2(MATTOCKS.find(m => m.tier >= t).n)}${SITES[t].kudos ? ', ' + SITES[t].kudos + ' kudos' : ''}</option>`).join('')}</select></label>` : '')
    + `<button class="edt" data-ed="tile:800" data-t="800"><span style="background:#4a6a3a"></span>Remove zone</button>`
    + `<div class="edzadd"><input id="edZoneName" type="text" maxlength="28" placeholder="New zone name"><button data-ed="addzone">Add</button></div>`;
}
function addZone() {
  const inp = $('#edZoneName'), n = (inp && inp.value || '').trim(); if (!n) { msg('Type a name for the new zone first.'); return; }
  if (ZONES.length >= ZONE_MAX) { msg('That is the most zones a map can have.'); return; }
  if (ZONES.some(z => z.n.toLowerCase() === n.toLowerCase())) { msg('There is already a zone called ' + n + '.'); return; }
  const used = ZONES.map(z => z.col); let col = '#ff00ff', best = -1;
  for (let k = 0; k < 24; k++) { const c = hsl2hex(Math.random() * 360, 55 + Math.random() * 30, 48 + Math.random() * 14), d = Math.min(...used.map(u => colDist(u, c))); if (d > best) { best = d; col = c; } }   // a random colour, as unlike the others as a few tries can find
  let id = n.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'zone'; while (ZONES.some(z => z.id === id)) id += '_';
  ZONES.push({ id, n, col, tier: 1, lvl: 0, items: [] }); MAPDATA.zones = ZONES; commit();
  $('#edZones').innerHTML = zonesHTML(); ED.tile = 800 + ZONES.length; ED.tool = 'paint'; updateBar(); msg('Added the ' + n + ' zone. Paint it onto the map.');
}
function hsl2hex(h, s, l) { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, '0'); return '#' + f(0) + f(8) + f(4); }
function colDist(a, b) { const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); const x = p(a), y = p(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); }
const ZPAT = {};
function zonePat(col, cx, cy) {   // one-pixel diagonal stripes, every 6 px, fixed to the map (not the screen) so they don't swim as you pan
  let p = ZPAT[col]; if (!p) { const c = mk(6, 6); c.g.fillStyle = col; for (let i = 0; i < 6; i++) c.g.fillRect(i, 5 - i, 1, 1); p = ZPAT[col] = g.createPattern(c, 'repeat'); }
  if (p.setTransform) p.setTransform(new DOMMatrix().translate(-cx, -cy)); return p;
}
const WZ_COL = { 0: '#ff6a3c', 1: '#ffffff' };   // deep water (no wading: players can't go there) and the shallows you can walk in
function drawWaterZones(cx, cy) {   // the water as zones: where players can wade and where they can't, at a glance (editor only)
  const on = ED.tool === 'paint' && (ED.tile === 950 || ED.tile === 951), x0 = Math.max(0, Math.floor(cx / TS)), y0 = Math.max(0, Math.floor(cy / TS)), x1 = Math.min(MW - 1, Math.floor((cx + VW) / TS)), y1 = Math.min(MH - 1, Math.floor((cy + VH) / TS));
  const kind = (x, y) => { if (x < 0 || y < 0 || x >= MW || y >= MH) return 0; const i = y * MW + x, t = GRID[i]; return t === 0 || t === 1 || t === 6 ? (WADE[i] ? 1 : 0) : -1; };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const v = kind(x, y); if (v < 0) continue; const X = x * TS - cx, Y = y * TS - cy, col = WZ_COL[v];
    g.globalAlpha = v ? (on ? 0.35 : 0.25) : (on ? 0.75 : 0.55); g.fillStyle = zonePat(col, cx, cy); g.fillRect(X, Y, TS, TS);
    if (!v) { g.globalAlpha = on ? 0.95 : 0.8; g.fillStyle = col; if (kind(x, y - 1) === 1) g.fillRect(X, Y, TS, 1); if (kind(x, y + 1) === 1) g.fillRect(X, Y + TS - 1, TS, 1); if (kind(x - 1, y) === 1) g.fillRect(X, Y, 1, TS); if (kind(x + 1, y) === 1) g.fillRect(X + TS - 1, Y, 1, TS); }   // a solid line where the deep water starts
  }
  g.globalAlpha = 1;
}
function drawZones(cx, cy) {   // the painted zones, tinted in their colour with a solid edge (editor only: the game shows nothing)
  const on = ED.tool === 'paint' && ED.tile >= 800 && ED.tile < 900, x0 = Math.max(0, Math.floor(cx / TS)), y0 = Math.max(0, Math.floor(cy / TS)), x1 = Math.min(MW - 1, Math.floor((cx + VW) / TS)), y1 = Math.min(MH - 1, Math.floor((cy + VH) / TS));
  const at = (x, y) => x < 0 || y < 0 || x >= MW || y >= MH ? 0 : ZONE[y * MW + x];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const v = ZONE[y * MW + x]; if (!v || !ZONES[v - 1]) continue; const X = x * TS - cx, Y = y * TS - cy, col = ZONES[v - 1].col;
    g.globalAlpha = on ? 0.1 : 0.07; g.fillStyle = col; g.fillRect(X, Y, TS, TS);   // a faint tint, so the ground under it still reads
    g.globalAlpha = on ? 0.7 : 0.45; g.fillStyle = zonePat(col, cx, cy); g.fillRect(X, Y, TS, TS);   // thin diagonal stripes in the zone's colour
    g.globalAlpha = on ? 0.95 : 0.7; g.fillStyle = col;
    if (at(x, y - 1) !== v) g.fillRect(X, Y, TS, 1); if (at(x, y + 1) !== v) g.fillRect(X, Y + TS - 1, TS, 1); if (at(x - 1, y) !== v) g.fillRect(X, Y, 1, TS); if (at(x + 1, y) !== v) g.fillRect(X + TS - 1, Y, 1, TS);
  }
  g.globalAlpha = 1;
}
function buildEditorUI() {
  const el = document.createElement('div'); el.id = 'ed';
  const tiles = TILE_NAMES.map((n, i) => i === 5 ? '' : `<button class="edt" data-ed="tile:${i}" data-t="${i}"><span style="background:${TILE_COL[i]}"></span>${n}<kbd>${i + 1}</kbd></button>`).join('')
    + `<h4>Decking (piers, bridges, boardwalks)</h4>` + ['Driftwood', 'Dark oak', 'Pale stone', 'Driftwood + rails', 'Dark oak + rails', 'Pale stone + rails', 'Bridge (new art: 2 tiles deep, east-west)'].map((n, i) => `<button class="edt" data-ed="tile:${101 + i}" data-t="${101 + i}"><span style="background:${STRUCT_STYLES[i % 3].a}"></span>${n}</button>`).join('')
    + `<button class="edt" data-ed="tile:100" data-t="100"><span style="background:#1c4a6e"></span>Remove decking</button>`
    + `<h4>Dig sites (a better mattock opens each tier)</h4>` + [1, 2, 3].map(z => `<button class="edt" data-ed="tile:${200 + z}" data-t="${200 + z}"><span style="background:${SITES[z].col}"></span>${SITES[z].n} (tier ${SITES[z].tier})</button>`).join('')
    + `<button class="edt" data-ed="tile:200" data-t="200"><span style="background:#4a6a3a"></span>Remove dig site</button>`
    + `<h4>Wading (no texture: where players can walk in the water)</h4><button class="edt" data-ed="tile:951" data-t="951"><span style="background:#ffffff"></span>Wading area</button><button class="edt" data-ed="tile:950" data-t="950"><span style="background:#ff6a3c"></span>No wading (too deep)</button>`
    + `<h4>Dig zones (no texture: what a dig here can turn up)</h4><div id="edZones">${zonesHTML()}</div>`
    + `<h4>Depth (pits and walkways going down)</h4>` + [[2, 'Pit floor, 1 down', '#6a4b2e'], [4, 'Pit floor, 2 down', '#4e3622'], [1, 'Ramp 0 to 1', '#8a6a40'], [3, 'Ramp 1 to 2', '#8a6a40'], [5, 'Ramp 2 to 3', '#8a6a40'], [6, 'Pit floor, 3 down', '#3e2c1c']].map(t => `<button class="edt" data-ed="tile:${400 + t[0]}" data-t="${400 + t[0]}"><span style="background:${t[2]}"></span>${t[1]}</button>`).join('')
    + `<button class="edt" data-ed="tile:400" data-t="400"><span style="background:#4a6a3a"></span>Remove depth (ground level)</button>`
    + `<h4>Cliffs (paint where the top is; paint a higher level on top to stack)</h4>` + [1, 2, 3, 4, 5].map(k => `<button class="edt" data-ed="tile:${600 + k}" data-t="${600 + k}"><span style="background:${['', '#8fa36c', '#9fb07a', '#b9c48e', '#d0d8a6', '#e6ecc4'][k]}"></span>Cliff, floor ${k} (${8 * k} px up)</button>`).join('')
    + `<button class="edt" data-ed="tile:600" data-t="600"><span style="background:#4a6a3a"></span>Remove cliff (ground level)</button>`;
  const MUS = W.theme === 'museum' && ASSET.mTiles && ASSET.mTiles.tmpl; EPAL = MUS ? museumPal() : PAL;
  const pal = EPAL.map((e, i) => `<button class="edp" data-ed="pal:${i}" data-p="${i}" title="${esc2(e.n)}"><img src="${palIcon(i)}" alt="${esc2(e.n)}"></button>`).join('');
  el.innerHTML = `
  <div class="edbar">
    <label>Area<select id="edArea">${areaOptions()}</select></label><i></i><button data-ed="undo" id="edUndo">Undo</button><button data-ed="redo" id="edRedo">Redo</button><i></i>
    <button data-ed="grid" id="edGrid">Grid</button><button data-ed="zones" id="edZoneT" title="Show or hide the painted dig zones (Meadows, Wetlands, Cliffside...). Hidden while you paint wading">Dig zones</button><button data-ed="waterz" id="edWaterT" title="Show where players can wade (white) and the deep water they can't enter (orange). Always shown while painting wading">Water zones</button><button data-ed="shade" id="edShade" title="The grass's light and shadow patches (slow to redraw, so off while you edit)">Shading</button><label>Snap <select id="edSnap"><option value="1">1px</option><option value="4">4px</option><option value="8" selected>8px</option><option value="16">16px</option></select></label><i></i>
    <button data-ed="zoomout">-</button><span id="edZoom">3x</span><button data-ed="zoomin">+</button><i></i>
    <button data-ed="save" id="edSave" class="pri">Save to project</button><button data-ed="export">Export</button><button data-ed="import">Import</button><button data-ed="play" class="go">Play this map</button>
    <input type="file" id="edFile" accept=".json,application/json" hidden>
  </div>
  <div class="edside">
    <h4>Tool</h4>
    <div class="edtools">
      <button data-ed="tool:paint" data-tool="paint">${W.theme === 'museum' ? 'Build room' : 'Paint tiles'}</button><button data-ed="tool:place" data-tool="place">Place object</button>
      <button data-ed="tool:select" data-tool="select">Select / move</button><button data-ed="tool:spawn" data-tool="spawn">Spawn point</button><button data-ed="tool:coll" data-tool="coll">Collisions</button>
    </div>
    <div id="edCollP" style="display:flex;flex-direction:column;gap:6px;margin-top:8px"></div>
    ${MUS && !MAPDATA.room ? museumRawHTML() : MUS ? '' : `<h4>Tiles</h4><div class="edtl">${tiles}</div>
    <h4>Brush size</h4><div class="edbr">${[1, 2, 3, 5].map(n => `<button data-ed="brush:${n}" data-b="${n}">${n}x${n}</button>`).join('')}</div>`}
    <h4>Objects</h4>${MUS ? itemSelectHTML() : ''}<div class="edpal">${pal}</div>
    <h4>Selected</h4><div id="edInsp"></div>
    ${MUS && !MAPDATA.room ? '' : MUS ? museumRoomHTML() : `<h4>Map</h4><label class="edth">Size (tiles)<span class="edsz"><input id="edMW" type="number" min="32" max="200" value="${MW}"> × <input id="edMH" type="number" min="32" max="200" value="${MH}"></span></label><label class="edth">Grow from<select id="edGrow"><option value="c">Centre (map stays in the middle)</option><option value="tl">Top-left (add water right / bottom)</option></select></label><div class="edtools"><button data-ed="resize">Apply size</button></div><label class="edth">Look<select id="edTheme"><option value="day">Overworld</option><option value="cave">Cave (dark, glowing)</option></select></label><div class="edtools"><button data-ed="reset">Reset to default</button><button data-ed="reloadfile">Discard draft</button></div>`}
    <p class="edhelp">Pan: right-drag, middle-drag, Space+drag, or WASD. Zoom: mouse wheel. Undo: Ctrl+Z. Delete: Del. Save: Ctrl+S. Tiles: keys 1-7. Piers and bridges are decking tiles: paint them like any tile. Grid: G.</p>
  </div>
  <div class="edstatus" id="edStatus"></div>`;
  document.body.appendChild(el);
}
function museumRawHTML() {   // the museum as drawn: paint its own tiles
  const T = ASSET.mTiles, A = ASSET.img.museum_tiles, walk = new Set(T.walk), btn = id => { const c = mk(16, 16); c.g.drawImage(A, (id & 15) * 16, (id >> 4) * 16, 16, 16, 0, 0, 16, 16); return `<button class="edm" data-ed="mtile:${id}" data-t="${id}" title="tile ${id}"><img src="${c.toDataURL()}"></button>`; };
  const ids = [...Array(T.count).keys()];
  return `<h4>Floor tiles (walkable)</h4><div class="edmt">${ids.filter(i => walk.has(i)).map(btn).join('')}</div><h4>Walls, frame, void (solid)</h4><div class="edmt">${ids.filter(i => !walk.has(i)).map(btn).join('')}</div>
    <h4>Brush size</h4><div class="edbr">${[1, 2, 3, 5].map(n => `<button data-ed="brush:${n}" data-b="${n}">${n}x${n}</button>`).join('')}</div>
    <div class="edtools" style="margin-top:8px"><button data-ed="autoroom">New auto-built room</button></div><p class="mut">This is the museum as you drew it. A new auto-built room places walls and corners for you, but only makes one room.</p>`;
}
function museumRoomHTML() {
  const r = MAPDATA.room || { w: 12, h: 6 }, tm = ASSET.mTiles.tmpl;
  return `<h4>Room</h4><div class="edtools"><button data-ed="mt:floor" data-mt="floor">Add floor</button><button data-ed="mt:erase" data-mt="erase">Remove floor</button><button data-ed="mt:exit" data-mt="exit">Exit door</button></div>
    <p class="mut">Click or drag. Walls, corners and the frame are placed for you. The exit door goes on the right wall, next to a floor tile. Leave 3 tiles between rooms or floors above each other, so there is space for the back wall.</p>
    <label class="edth">Room size (floor tiles)<span class="edsz"><input id="edRW" type="number" min="${tm.minW}" max="60" value="${r.w}"> × <input id="edRH" type="number" min="${tm.minH}" max="60" value="${r.h}"></span></label><div class="edtools"><button data-ed="mroom">Apply size</button></div>`;
}
function areaOptions() { const list = ['island', 'museum']; if (!list.includes(AREA)) list.push(AREA); return list.map(a => `<option value="${a}" ${a === AREA ? 'selected' : ''}>${a}</option>`).join('') + '<option value="__new">New area...</option>'; }
function updateBar() {
  const $$ = s => document.querySelectorAll(s); if (!$('#ed')) return;
  $('#edUndo').disabled = !ED.undo.length; $('#edRedo').disabled = !ED.redo.length; $('#edGrid').classList.toggle('on', ED.grid); if ($('#edZoneT')) $('#edZoneT').classList.toggle('on', ED.zones !== false); if ($('#edWaterT')) $('#edWaterT').classList.toggle('on', !!ED.waterZ); $('#edZoom').textContent = ED.zoom + 'x';
  $('#edSave').textContent = ED.unsaved ? 'Save to project *' : 'Save to project';
  $$('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === ED.tool)); $$('.edt').forEach(b => b.classList.toggle('on', +b.dataset.t === ED.tile && ED.tool === 'paint'));
  $$('.edm').forEach(b => b.classList.toggle('on', +b.dataset.t === ED.mtile && ED.tool === 'paint')); $$('[data-mt]').forEach(b => b.classList.toggle('on', b.dataset.mt === ED.mt && ED.tool === 'paint')); $$('.edbr button').forEach(b => b.classList.toggle('on', +b.dataset.b === ED.brush)); $$('.edp').forEach(b => b.classList.toggle('on', ED.place === EPAL[+b.dataset.p] && ED.tool === 'place'));
}
function refreshInspector(quick) {
  const el = $('#edInsp'); if (!el) return; const cp = $('#edCollP'); if (cp) { if (ED.tool === 'coll') collInspector(cp); else cp.innerHTML = ''; } const s = ED.sel;
  if (!s) { el.innerHTML = '<p class="mut">Nothing selected. Use Select / move and click an object.</p>'; return; }
  if (quick) { const c = $('#edCoords'); if (c) c.textContent = 'x ' + s.x + '  y ' + s.y; return; }
  const src = s.src, k = src.k; let extra = '';
  if (k === 'portal') extra = `<label>Goes to area<input id="edPTo" type="text" value="${esc2(src.to || '')}"></label><div class="ednums"><label>Lands at x<input id="edPSx" type="number" value="${src.sx || 0}"></label><label>Lands at y<input id="edPSy" type="number" value="${src.sy || 0}"></label></div><p class="mut">Where the player appears in that area, in pixels. Open that area in the editor and read the pixel position from the status bar.</p>`;
  if (k === 'mprop') {
    const n = src.n, I = ASSET.mItems || {}, it = src.item && I[src.item];
    extra = `<p class="mut">${esc2(n.replace(/_/g, ' '))}</p>`;
    if (/^case_/.test(n)) extra += `<label>On display<select id="edMItem"><option value="">(empty)</option>${Object.keys(I).filter(id => I[id].case === n).map(id => `<option value="${id}" ${id === src.item ? 'selected' : ''}>${esc2(I[id].label)}</option>`).join('')}</select></label>`;
    if (it && it.stages) extra += `<label>Built so far<select id="edMSt"><option value="0">Finished</option>${it.stages.map((_, i) => `<option value="${i + 1}" ${i + 1 === (src.st | 0) ? 'selected' : ''}>Stage ${i + 1} of ${it.stages.length + 1}</option>`).join('')}</select></label>`;
  }
  if (k === 'sign') extra = `<label>What it says<textarea id="edSignT" rows="3" maxlength="140">${esc2(src.text || '')}</textarea></label>`;
  if (k === 'fence') { const g = typeof GATES !== 'undefined' && GATES.find(q => q.pieces.some(o => o.src === src)), auto = g ? 'auto: ' + ((ZONES.find(z => z.id === g.zone) || {}).n || g.zone) : 'auto: stays';
    extra = `<label>Opens with<select id="edFLock"><option value="">${esc2(auto)}</option><option value="none" ${src.lock === 'none' ? 'selected' : ''}>Never (always stays)</option>${ZONES.map(z => `<option value="${esc2(z.id)}" ${src.lock === z.id ? 'selected' : ''}>${esc2(z.n)}</option>`).join('')}</select></label><p class="mut">A fence line comes down once you can dig in its zone. One piece of a line sets the whole line.</p>`; }
  if (k === 'bldg') extra = '<p class="mut">Placed by the middle of its door, on the ground line. You walk in through the door.</p>';
  if (k === 'patch') extra = '<p class="mut">Flowers are scattered on grass inside this circle.</p>';
  el.innerHTML = `<b>${LABELS[k] || k}</b><div id="edCoords" class="mut">x ${s.x}  y ${s.y}</div>${extra}<button data-ed="del" class="danger">Delete</button>`;
}
function injectEditorCSS() {
  const st = document.createElement('style');
  st.textContent = `
  body.editing{overflow:hidden}#ed{position:fixed;inset:0;z-index:30;pointer-events:none;font-size:13px;color:#f5e9cf}
  #ed button,#ed select,#ed textarea,#ed label{font:inherit}
  .edbar{position:absolute;left:236px;right:8px;top:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:#243044;padding:6px 8px;pointer-events:auto;box-shadow:0 0 0 3px #0f1624}
  .edbar i{width:1px;height:20px;background:#3b4d6e;margin:0 2px}.edbar label{display:flex;gap:4px;align-items:center;color:#9db0cf}.edbar select{background:#101826;color:#f5e9cf;border:0;padding:3px}
  #ed button{background:#33466a;color:#f5e9cf;border:0;padding:5px 9px;cursor:pointer}#ed button:hover{background:#3f5782}#ed button:disabled{opacity:.4;cursor:default}
  #ed button.on{background:#2f7f6f;color:#fff}#ed button.pri{background:#b8841f}#ed button.go{background:#2f7f6f}#ed button.danger{background:#8a3a30;margin-top:8px}
  .edside{position:absolute;left:0;top:0;bottom:0;width:228px;background:#1b2538;overflow:auto;padding:10px;pointer-events:auto;box-shadow:3px 0 0 #0f1624}
  .edside h4{margin:12px 0 6px;font-size:11px;color:#9db0cf;font-weight:400;text-transform:uppercase;letter-spacing:.06em}.edside h4:first-child{margin-top:0}
  .edtools{display:flex;flex-wrap:wrap;gap:5px}.edtl{display:flex;flex-direction:column;gap:4px}.edt{display:flex!important;align-items:center;gap:8px;text-align:left}.edt span{width:16px;height:16px;display:block;box-shadow:0 0 0 1px #0f1624}
  .edt kbd{margin-left:auto;color:#9db0cf;font-size:11px}.edbr{display:flex;gap:5px}
  .edmt{display:grid;grid-template-columns:repeat(6,1fr);gap:3px}.edm{padding:2px!important;display:grid;place-items:center}.edm img{width:28px;height:28px;image-rendering:pixelated}
  .edpal{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}.edp{padding:3px!important;display:grid;place-items:center}.edp img{width:40px;height:40px;image-rendering:pixelated}
  #edInsp{display:flex;flex-direction:column;gap:6px}#edInsp label{display:flex;flex-direction:column;gap:3px;color:#9db0cf}#edInsp select,#edInsp textarea{background:#101826;color:#f5e9cf;border:0;padding:5px;resize:vertical}
  .mut{color:#9db0cf;margin:0}.edhelp{color:#9db0cf;font-size:11.5px;line-height:1.45;margin-top:14px}
  .edstatus{position:absolute;left:236px;right:8px;bottom:8px;background:#243044cc;padding:5px 10px;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px}
  .edsopt{display:flex;flex-direction:column;gap:5px}.edsopt label,.ednums label{display:flex;flex-direction:column;gap:3px;color:#9db0cf}.edsopt label.chk{flex-direction:row;align-items:center;gap:6px}
  .edsopt select,.ednums input{background:#101826;color:#f5e9cf;border:0;padding:4px}.ednums{display:grid;grid-template-columns:1fr 1fr;gap:5px}
  .edth{display:flex;flex-direction:column;gap:3px;color:#9db0cf;margin-bottom:6px}.edth select,#edInsp input[type=text],#edInsp input[type=number]{background:#101826;color:#f5e9cf;border:0;padding:4px}
  .edzadd{display:flex;gap:4px;margin-top:4px}.edzadd input{flex:1;min-width:0;background:#101826;color:#f5e9cf;border:0;padding:4px}
  #inp{left:0!important}`;
  document.head.appendChild(st);
}
