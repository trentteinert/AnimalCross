'use strict';
const TS = 16, CX = 32 * TS, CY = 32 * TS, MAP_MIN = 16, MAP_MAX = 200;
let MW = 64, MH = 64, PW = MW * TS, PH = MH * TS; // map size in tiles / pixels; maps can be any size from MAP_MIN to MAP_MAX
function setMapSize(w, h) { MW = w; MH = h; PW = w * TS; PH = h * TS; DECK = new Uint8Array(w * h); SITE = new Uint8Array(w * h); ZONE = new Uint8Array(w * h); WADE = new Uint8Array(w * h); PIT = new Uint8Array(w * h); CLIFF = new Uint8Array(w * h); }
// Generator constants: only used to author the DEFAULT island. A saved map (maps/island.json) replaces all of this.
let SITE = new Uint8Array(MW * MH); // dig sites: 0 = none, 1-4 = zone (see SITES in data.js)
// Dig zones: painted in the editor (no texture, nothing changes on the ground). They tell the game what a dig here can turn up: each zone keeps its own item list (ids from data.js; empty = anything) and a level requirement for later
// Wading: a painted layer of its own (the water and land tiles are not touched): 1 = players can walk in the water here. Maps from before it start as their shallow water
let WADE = new Uint8Array(MW * MH);
const wadeT = i => WADE[i] === 1;
function serializeWade() { const rows = []; for (let ty = 0; ty < MH; ty++) { let r = ''; for (let tx = 0; tx < MW; tx++) r += WADE[ty * MW + tx]; rows.push(r); } return rows; }
let ZONE = new Uint8Array(MW * MH);   // 0 = no zone, n = ZONES[n - 1]
const DEFAULT_ZONES = [['cliffside', 'Cliffside', '#d0843c', 2], ['wetlands', 'Wetlands', '#2fb3a0', 2], ['meadows', 'Meadows', '#a6d43a', 1], ['deep', 'Deep Dig (trenches)', '#9a5ad8', 3], ['shores', 'Shores', '#3f8ef0', 1]];   // tier: the mattock (and kudos) a zone needs, as SITES 1-3 in data.js: its odds and its lock
const newZones = () => DEFAULT_ZONES.map(([id, n, col, tier]) => ({ id, n, col, tier, lvl: 0, items: [] }));
const zoneTierOf = z => { const t = z.tier | 0 || (DEFAULT_ZONES.find(d => d[0] === z.id) || [])[3] || 1; return Math.min(3, Math.max(1, t)); };
let ZONES = newZones();
const ZONE_MAX = 60;
const digZoneAt = (x, y) => { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return tx < 0 || ty < 0 || tx >= MW || ty >= MH ? null : ZONES[ZONE[ty * MW + tx] - 1] || null; };
function serializeZone() { const rows = []; for (let ty = 0; ty < MH; ty++) { let r = ''; for (let tx = 0; tx < MW; tx++) r += String.fromCharCode(48 + ZONE[ty * MW + tx]); rows.push(r); } return rows; }
// Z dimension: PIT holds the depth of the ground in half-units (0 = ground level, 2 = one unit down, 4 = two down, ...). An odd value is a RAMP: a walkway
// that slopes between its two neighbours (v-1 on its high side, v+1 on its low side). A step of more than half a unit is a wall.
let PIT = new Uint8Array(MW * MH);
let CLIFF = new Uint8Array(MW * MH);   // raised ground (js/cliffs.js): how many levels up each 16 px cell is drawn, 0 = the ground
const PIT_U = 12;   // pixels of screen height per unit of depth
let DECK = new Uint8Array(MW * MH); // wooden / stone decking laid over the tiles (piers, bridges, boardwalks): 0 = none, 1-3 = plank styles, 4-6 = the same with rails
let LASTD = 0, MAPDATA = null, MGRID = null, MDOOR = null;   // MGRID: the museum interior's tile ids; MDOOR: where the museum's door is on the island (you come out there)

function hash2(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
}
function vn(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
let GRID = null, DISTG = null;
const DIST_MEMO = { key: null };   // the last outdoor map's distances and wading depth (see TERRAIN_MEMO)
function buildDist() { // distance (in tiles) from every land tile to the nearest water tile
  const memo = !EDIT && !(typeof ED !== 'undefined' && ED.on) && MAPDATA && MAPDATA.srcKey && W.theme !== 'museum' ? MAPDATA.srcKey : null;
  if (memo && DIST_MEMO.key === memo) { DISTG = DIST_MEMO.dist; DEPTHG = DIST_MEMO.depth; WETG = DIST_MEMO.wet; return; }
  buildDistNow(); if (memo) Object.assign(DIST_MEMO, { key: memo, dist: DISTG, depth: DEPTHG, wet: WETG });
}
function buildDistNow() {
  DISTG = new Uint8Array(MW * MH).fill(255); const q = [];
  for (let i = 0; i < GRID.length; i++) { const t = GRID[i]; if (t <= 1 || t === 6) { DISTG[i] = 0; q.push(i); } }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % MW, y = (i / MW) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue; const j = ny * MW + nx; if (DISTG[j] === 255) { DISTG[j] = DISTG[i] + 1; q.push(j); } }
  }
  buildDepth();
}
let DEPTHG = null, WETG = null;   // on a fine grid (4 px cells): how far into the wading water each cell is (0 = the waterline, 1 = shoulder deep), and whether the water is drawn there
const NBX = [1, -1, 0, 0, 1, -1, 1, -1], NBY = [0, 0, 1, -1, 1, 1, -1, -1], NBC = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];   // the eight steps to a neighbouring cell, and their lengths
const WCELL = 4, WATER_EDGE = 0.33;   // the cell size; and where the drawn water starts: it reaches a little past the tile edge into the sand (measured on screen), so a cell is water where the tiles' water share passes this
function buildDepth() {   // the wading depth, from the waterline as drawn: shallow right at the beach, deepest beside the no-wading border, and deeper the further from the beach where no border is near.
  // b: how far from the beach (sand, dirt, cobble: the shores you walk in from), dd: how far to the no-wading water, both in tiles. f = the larger of b / (b + dd) and b / 10.
  // Grass meets the water as a little bank you can't step off: it isn't a beach, so the water by it is as deep as a little further out.
  if (W.theme === 'museum') { const N = (MW * TS / WCELL) * (MH * TS / WCELL); WETG = new Uint8Array(N); DEPTHG = new Float32Array(N); return; }   // indoors there is no water: the museum's walls are 'not floor' tiles, which would otherwise read as water and you would wade along the back wall
  const FW = MW * TS / WCELL, FH = MH * TS / WCELL, N = FW * FH, wet = t => t === 0 || t === 1 || t === 6, gw = (tx, ty) => tx < 0 || ty < 0 || tx >= MW || ty >= MH ? 1 : wet(GRID[ty * MW + tx]) ? 1 : 0;
  WETG = new Uint8Array(N); const kind = new Uint8Array(N);   // 0 land (not beach), 1 beach, 2 wading water, 3 no-wading water
  for (let cy = 0; cy < FH; cy++) for (let cx = 0; cx < FW; cx++) {
    const x = (cx + 0.5) * WCELL, y = (cy + 0.5) * WCELL, fx = x / TS - 0.5, fy = y / TS - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
    const w = (gw(x0, y0) * (1 - ax) + gw(x0 + 1, y0) * ax) * (1 - ay) + (gw(x0, y0 + 1) * (1 - ax) + gw(x0 + 1, y0 + 1) * ax) * ay, tx = Math.floor(x / TS), ty = Math.floor(y / TS), i = cy * FW + cx, ti = ty * MW + tx, t = GRID[ti];
    if (w > WATER_EDGE) { WETG[i] = 1; kind[i] = wet(t) && !WADE[ti] ? 3 : 2; } else kind[i] = t === 2 || t === 4 || t === 5 ? 1 : 0;
  }
  const dist = src => {   // distance (cells) from the source cells, through the wading water only (8-way steps)
    const d = new Float32Array(N).fill(1e9), q = []; for (let i = 0; i < N; i++) if (src(i)) { d[i] = 0; q.push(i); }
    for (let pass = 0; pass < 2; pass++) for (let h = 0; h < q.length; h++) { const i = q[h], x = i % FW, y = (i / FW) | 0;
      for (let n = 0; n < 8; n++) { const nx = x + NBX[n], ny = y + NBY[n]; if (nx < 0 || ny < 0 || nx >= FW || ny >= FH) continue; const j = ny * FW + nx; if (kind[j] !== 2) continue; const v = d[i] + NBC[n]; if (v < d[j] - 0.01) { d[j] = v; q.push(j); } } }
    return d; };
  const sh = dist(i => kind[i] === 1), dd = dist(i => kind[i] === 3), T = TS / WCELL;
  DEPTHG = new Float32Array(N);
  for (let i = 0; i < N; i++) { if (kind[i] === 3) { DEPTHG[i] = 1; continue; } if (kind[i] !== 2) continue;
    const b = sh[i] < 1e8 ? sh[i] / T : 10, d = dd[i] < 1e8 ? dd[i] / T : 1e9; DEPTHG[i] = Math.min(1, Math.max(b / (b + d), b / 10)); }
  for (let i = 0; i < N; i++) if (kind[i] === 0) { const x = i % FW, y = (i / FW) | 0; let m = 0;   // a grass bank: as deep as the water beside it
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= FW || ny >= FH) continue; const j = ny * FW + nx; if (kind[j] === 2) m = Math.max(m, DEPTHG[j]); }
    DEPTHG[i] = m; }
}
const WADE_MAX = 24;   // pixels: the deepest you wade, up to your shoulders
const wetAt = (x, y) => { if (!WETG) return false; const cx = Math.floor(x / WCELL), cy = Math.floor(y / WCELL), FW = MW * TS / WCELL; if (cx < 0 || cy < 0 || cx >= FW || cy >= MH * TS / WCELL || !WETG[cy * FW + cx]) return false; const tx = Math.floor(x / TS), ty = Math.floor(y / TS), t = GRID[ty * MW + tx]; return t === 2 || t === 4 || t === 5 || ((t === 0 || t === 1 || t === 6) && WADE[ty * MW + tx] === 1); };   // standing in drawn water you may wade in (the drawn water reaches a little onto the sand tiles too; never onto grass, whose bank is drawn over it)
function waterDepth(x, y) {   // 0 at the waterline, easing down (quicker at first, then slowly) to shoulder depth (WADE_MAX)
  if (!DEPTHG) return 0; const FW = MW * TS / WCELL, FH = MH * TS / WCELL, fx = x / WCELL - 0.5, fy = y / WCELL - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
  const v = (cx, cy) => cx < 0 || cy < 0 || cx >= FW || cy >= FH ? 1 : DEPTHG[cy * FW + cx];
  const f = (v(x0, y0) * (1 - ax) + v(x0 + 1, y0) * ax) * (1 - ay) + (v(x0, y0 + 1) * (1 - ax) + v(x0 + 1, y0 + 1) * ax) * ay;
  return Math.pow(clamp(f, 0, 1), 0.6) * WADE_MAX;
}
function elevAt(x, y) {   // how many pixels above the ground you stand: the museum's steps rise to its porch (12 pixels, climbing steadily over the steps). You stand at a ground position and are DRAWN that many pixels higher, so the walls' collision and the floor's drawing are lined up through museumRow() / its inverse
  if (!W.objs) return 0;
  if (typeof bridgeLift === 'function') { const b = bridgeLift(x, y); if (b) return b; }   // up on a bridge (js/buildings.js)
  const st = stairsAt(x, y); if (st) return Math.round(6 * Math.sin(Math.PI * clamp((st.yb - y) / (st.yb - st.y0), 0, 1)));   // up the stairs: you rise as you climb
  for (const o of W.objs) if (o.k === 'museum' && o.spr.gmask) {
    const lx = Math.floor(x - (o.x - 107)), yg = y - (o.y - 167); if (lx < 0 || lx >= 215 || yg < 129 || yg >= 167) return 0;
    const e = yg >= 150 ? (167 - yg) * 12 / 17 : 12, r = Math.round(yg - e); if (r < 0 || r >= 167 || !o.spr.gmask[r * 215 + lx]) return 0;   // only where there is porch or steps under where you are drawn
    return Math.round(e);
  }
  return 0;
}
function typeAt(px, py) {
  const tx = Math.floor(px / TS), ty = Math.floor(py / TS);
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) { LASTD = 0; return 0; }
  const i = ty * MW + tx; if (DECK[i]) { LASTD = -1; return 7; }
  LASTD = DISTG[i]; return GRID[i];
}
const siteAt = (x, y) => { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return tx < 0 || ty < 0 || tx >= MW || ty >= MH ? 0 : SITE[ty * MW + tx]; };
const wadeAt = (x, y) => { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return tx >= 0 && ty >= 0 && tx < MW && ty < MH && WADE[ty * MW + tx] === 1; };   // painted for wading (see WADE)
const isWater = (x, y) => { const t = typeAt(x, y); return t === 0 || t === 1 || t === 6; };

const W = { terrain: null, sites: [], objs: [], solids: [], trees: [], bushes: [], patches: [], shore: [], lamps: [], notes: [], fires: [], glows: [], lilies: [], theme: 'day', spawn: { x: 0, y: 0 }, hub: { x: 0, y: 0 }, stall: null, board: null };

// ---- terrain rendering (dual-grid autotiling, see tiles.js) -------------------
const LVL = [0, 1, 2, 4, 3, 5, 2];   // tile type -> layer: sand, then dirt, then grass on top (grass is type 3, dirt type 4)
const tileAt = (tx, ty) => (tx < 0 || ty < 0 || tx >= MW || ty >= MH) ? 0 : GRID[ty * MW + tx];
const VARIETY = { 2: 'sand_variants', 3: 'dirt_variants', 4: 'grass_variants' };   // layers with painted interior variety
function grassSeed(i, j) { return hash2(i, j, 55) < 0.14; }
function grassVariant(i, j) {   // tufts are rare (about 30% of tiles) and clump: a tile is likely to have one if a neighbour is a seed tuft
  if (grassSeed(i, j)) return true; let n = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (grassSeed(i + dx, j + dy)) n++;
  return n > 0 && hash2(i, j, 56) < 0.18 + 0.1 * n;
}
function variantCol(L, h, i, j) {   // grass: a third plain, most of the rest the small tufts (bottom row), the big tufts (top row) rare. sand and dirt: 40% plain, the rest shared evenly
  if (L === 3) {   // dirt: mostly the sparsest variants (the plain tile and the dense ones are busier than the rest), the dense top row only ~5%
    const W = [0.09, 0.34, 0.30, 0.16, 0.06, 0.0125, 0.0125, 0.0125, 0.0125]; let acc = 0;
    for (let k = 0; k < W.length; k++) { acc += W[k]; if (h < acc) return 32 + k; } return 40;
  }
  if (L !== 4) return h < 0.4 ? 32 : 33 + Math.min(7, Math.floor((h - 0.4) / 0.6 * 8));
  if (!grassVariant(i, j)) return 32; if (h < 0.98) return 33 + Math.min(3, Math.floor(h / 0.98 * 4)); return 37 + Math.min(3, Math.floor((h - 0.98) / 0.02 * 4));
}
function renderMuseum() {   // the interior: every tile drawn from the museum tile set (assets/museum/tileset.png)
  const c = mk(PW, PH), A = ASSET.img.museum_tiles;
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) { const id = MGRID[ty * MW + tx]; c.g.drawImage(A, (id & 15) * 16, (id >> 4) * 16, 16, 16, tx * 16, ty * 16, 16, 16); }
  return c;
}
function renderTerrain(R) {   // R (the editor, while you paint): redraw just those tiles (x0, y0, x1, y1) into the ground already drawn, without the finishing passes
  if (W.theme === 'museum' && MGRID) return renderMuseum();
  if (R && !W.terrain) R = null; if (R) R = { x0: Math.max(0, R.x0 - 1), y0: Math.max(0, R.y0 - 1), x1: Math.min(MW - 1, R.x1 + 1), y1: Math.min(MH - 1, R.y1 + 1), pit: R.pit };   // (a tile's grass details look at its neighbours)
  const shade = !(typeof ED !== 'undefined' && ED.on && !ED.shade);
  const memo = !R && !EDIT && !(typeof ED !== 'undefined' && ED.on) && MAPDATA && MAPDATA.srcKey ? MAPDATA.srcKey + '|' + W.theme + '|' + (FEATURES.groundDetail ? 1 : 0) + '|wet1|gb5' : null;   /* (wet1: the wetlands' darker mud, 14 Dec) */
  if (memo && TERRAIN_MEMO.key === memo) { Object.assign(WATER, TERRAIN_MEMO.water); return TERRAIN_MEMO.c; }   // back on the island from the museum: the ground as it was drawn last time (drawing it is the slow part of loading)
  const A = atlasFor(W.theme), c = R ? W.terrain : mk(PW, PH), WON = waterOn(); let cliffM = null;   // (the editor leaves out the light and shadow patches unless you turn them on: they are slow)
  const bx0 = R ? Math.max(0, R.x0 - 1) : 0, by0 = R ? Math.max(0, R.y0 - 1) : 0, bx1 = R ? Math.min(MW - 1, R.x1 + 1) : MW - 1, by1 = R ? Math.min(MH - 1, R.y1 + 1) : MH - 1;
  if (R) { c.g.save(); c.g.beginPath(); c.g.rect(R.x0 * 16 - 8, R.y0 * 16 - 8, (R.x1 - R.x0 + 1) * 16 + 16, (R.y1 - R.y0 + 1) * 16 + 16); c.g.clip(); }   // cliffM: where cliff grass was drawn (its shadow falls on the water below it)
  for (let ty = by0; ty <= by1; ty++) for (let tx = bx0; tx <= bx1; tx++) c.g.drawImage(A, Math.floor(hash2(tx, ty, 21) * 3) * 16, 0, 16, 16, tx * 16, ty * 16, 16, 16);
  for (let L = 1; L <= 6; L++) for (let j = R ? R.y0 : 0; j <= (R ? R.y1 + 1 : MH); j++) for (let i = R ? R.x0 : 0; i <= (R ? R.x1 + 1 : MW); i++) {
    const t = [tileAt(i - 1, j - 1), tileAt(i, j - 1), tileAt(i - 1, j), tileAt(i, j)]; let m = 0;
    if (L === 3 && !t.includes(4)) continue;   // dirt is only laid where a dirt tile is near: under plain grass edges it would peek out past the grass
    const wet = t.some(q => q === 0 || q === 1);   // grass meeting open water here: a little cliff, and no beach under it
    for (let k = 0; k < 4; k++) if (L === 6 ? t[k] === 6 : (LVL[t[k]] >= L || (L === 2 && WON && isOpenWater(t[k]))) && !(L === 2 && wet && t[k] === 3)) m |= 1 << k;   // (with the animated water, sand lies under it: the moving edges show the beach)
    if (!m) continue;
    if (L === 4 && wet && m !== 15 && ASSET.img.grass_cliff) { c.g.drawImage(ASSET.img.grass_cliff, m * 16, 0, 16, 16, i * 16 - 8, j * 16 - 8, 16, 16); if (!R) (cliffM || (cliffM = mk(PW, PH))).g.drawImage(ASSET.img.grass_cliff, m * 16, 0, 16, 16, i * 16 - 8, j * 16 - 8, 16, 16); continue; }   // (tools/src/Cliff_grass_tiles.aseprite)
    const hv = hash2(i, j, 30 + L), col = m === 15 ? (VARIETY[L] && ASSET.img[VARIETY[L]] ? variantCol(L, hash2(i, j, 77), i, j) : 32 + (hv > 0.9 ? 3 : Math.floor(hv / 0.9 * 3))) : m + 16 * (hv > 0.5 ? 1 : 0);
    if (m === 15 && VARIETY[L] && ASSET.img[VARIETY[L]] && hash2(i, j, 91) < 0.5) { c.g.save(); c.g.translate(i * 16 + 8, j * 16 - 8); c.g.scale(-1, 1); c.g.drawImage(A, col * 16, L * 16, 16, 16, 0, 0, 16, 16); c.g.restore(); }   // half of the interior tiles of sand, grass and dirt are mirrored (edges never are)
    else if (L === 4 && m !== 15 && W.theme !== 'cave' && ASSET.img.grass_tiles) c.g.drawImage(grassEdgeTile(m, i, j, 977), i * 16 - 8, j * 16 - 8);   // (grass edges: blades cut tile by tile, js/tiles.js)
    else c.g.drawImage(A, col * 16, L * 16, 16, 16, i * 16 - 8, j * 16 - 8, 16, 16);
  }
  if (R) { groundDetails(c); drawSites(c); if (R.pit) drawPits(c); if (!WON) drawDeck(c); c.g.restore(); return c; }   // (the water's depth, shading and the rest wait until you let go)
  if (cliffM && !WON) cliffShadow(c, cliffM);   // (the animated water draws the cliffs' shadow itself, js/water.js)
  if (shade) { groundPatches(c); cliffGroundShadows(c); } groundDetails(c); if (FEATURES.groundDetail) decorate(c); drawSites(c); drawPits(c); if (shade) pitPatches(c); try { groundBits(c); } catch (e) { } if (typeof cliffGroundShade === 'function') cliffGroundShade(c); try { wetlandShade(c); } catch (e) { } if (!WON) drawDeck(c);
  waterBuild(cliffM, c); if (memo) { TERRAIN_MEMO.key = memo; TERRAIN_MEMO.c = c; TERRAIN_MEMO.water = Object.assign({}, WATER); if (typeof TSTORE !== 'undefined') TSTORE.saveSoon(memo); } return c;   // (and saved on the device for next time: js/tstore.js)
}
const TERRAIN_MEMO = { key: null, c: null, water: null };   // the last outdoor ground drawn, with its water: kept while you are in the museum so walking back out is quick
// Light and shadow patches on the ground: big soft-edged blobs of one lighter and one darker shade laid over the plain colour of grass and of dirt wherever it shows
// (the shades are the swatches under each tile set: tools/src/Grass_tiles.aseprite, tools/src/Dirt_tiles.aseprite). Their shapes come from smooth noise in world pixels
// (three sizes: the blobs, their lobes, the ragged pixel edge), so they ignore the tile grid and the same spot always looks the same.
const GROUND_SHADES = [
  { name: 'grass', base: [145, 166, 106], lo: [139, 160, 99], hi: null, seed: 811, sizes: [72, 29, 7] },   // grass: shadow patches only (no highlight), big
  { name: 'sand', base: [225, 203, 150], lo: [221, 199, 145], hi: null, seed: 821, sizes: [72, 29, 7] },   // sand (tools/src/Sand_tileset.aseprite): like the grass, shadow patches only, big
  { name: 'dirt', base: [173, 130, 101], lo: [169, 128, 100], hi: [175, 133, 104], seed: 831, sizes: [52, 21, 6] }];   // dirt: the swatch shades a third of the way from the base (very soft), big patches
function groundPatches(c) {
  const id = c.g.getImageData(0, 0, PW, PH), d = id.data, sm = t => t * t * (3 - 2 * t);
  for (const G of GROUND_SHADES) {
    G.octs = [0.62, 0.3, 0.08].map((w, k) => { const s = G.sizes[k];   // a lattice of random values for each size (each ground has its own, so grass and dirt patches do not line up)
      const gw = Math.ceil(PW / s) + 2, gh = Math.ceil(PH / s) + 2, v = new Float32Array(gw * gh);
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) v[y * gw + x] = hash2(x, y, G.seed + k);
      return { s, w, gw, v };
    });
  }
  // (the same sums as pixel by pixel, with what only depends on the column or the row worked out once: much faster on a big map)
  const d32 = new Uint32Array(d.buffer), pack = c3 => (new Uint32Array(new Uint8ClampedArray([c3[0], c3[1], c3[2], 255]).buffer))[0];
  const mask = (new Uint32Array(new Uint8ClampedArray([255, 255, 255, 0]).buffer))[0], keys = GROUND_SHADES.map(g => pack(g.base) & mask);
  const colsOf = {}; for (const G of GROUND_SHADES) for (const o of G.octs) if (!colsOf[o.s]) { const ix = new Int32Array(PW), u = new Float64Array(PW); for (let x = 0; x < PW; x++) { const fx = x / o.s, i0 = fx | 0; ix[x] = i0; u[x] = sm(fx - i0); } colsOf[o.s] = { ix, u }; }
  const rowW = GROUND_SHADES.map(G => G.octs.map(() => 0)), rowK = GROUND_SHADES.map(G => G.octs.map(() => 0));
  for (let y = 0; y < PH; y++) {
    GROUND_SHADES.forEach((G, gi) => G.octs.forEach((o, k) => { const fy = y / o.s, iy = fy | 0; rowW[gi][k] = sm(fy - iy); rowK[gi][k] = iy * o.gw; }));
    for (let x = 0; x < PW; x++) {
      const p = y * PW + x, px = d32[p] & mask; let gi = -1;
      for (let q = 0; q < keys.length; q++) if (px === keys[q]) { gi = q; break; }   // only the plain colour (never the tile edges)
      if (gi < 0) continue; const G = GROUND_SHADES[gi], i = p * 4; let n = 0;
      for (let k = 0; k < G.octs.length; k++) {
        const o = G.octs[k], C = colsOf[o.s], u = C.u[x], w = rowW[gi][k], v = o.v, gw = o.gw, kk = rowK[gi][k] + C.ix[x];
        n += o.w * ((v[kk] * (1 - u) + v[kk + 1] * u) * (1 - w) + (v[kk + gw] * (1 - u) + v[kk + gw + 1] * u) * w);
      }
      n += (hash2(x, y, G.seed + 9) - 0.5) * 0.02;   // a few loose pixels along the edges, like the hand-drawn patches
      const col = n > 0.6 && G.hi ? G.hi : n < 0.39 ? G.lo : null; if (col) { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; }
    }
  }
  c.g.putImageData(id, 0, 0);
}
// the shadow each two-step cliff throws on the ground beside it (assets/tiles/cliff_shadow.png, multiplied in, so any ground under it darkens the same way)
function cliffGroundShadows(c) {
  const sp = cliffPairSprite(); if (!sp || !sp.shadow) return;
  c.g.save(); c.g.globalCompositeOperation = 'multiply';
  for (const s of MAPDATA.objects) if (s.k === 'cliffpair') c.g.drawImage(sp.shadow, Math.round(s.x), Math.round(s.y) - sp.height);
  c.g.restore();
}
const PIT_SHADE = { foot: 0.8, cast: 0.9, footW: 2, castW: 4, castPerLevel: 2, east: 0.92, lip: 1.14 };   // the dig sites' shadows: right at the foot of a wall (foot, 2px), the shadow the light from the top left throws off the north and west walls (cast, 4px plus 2px per level of drop), the east walls' foot, and the sunlit top row of every wall (lip)
function pitShade(d, W2, H2, X0, Y0, cols, key) {   // the light down in the dig sites: shadows along the foot of the walls and a lit line along their top (pixel-art steps, only on the flat floor and wall colours: never the outlines, steps or finds)
  const kind = new Uint8Array(W2 * H2), K = new Map(), P = PIT_SHADE, U = PIT_U;
  for (const [b, S] of cols) { const w = 2 * S[2] + S[3]; if (!K.has(b)) K.set(b, w); for (const q of S.slice(0, 2)) if (!K.has(key(q[0], q[1], q[2]))) K.set(key(q[0], q[1], q[2]), w); }   // kind = 2 x level for a floor, +1 for a wall
  for (let i = 0; i < W2 * H2; i++) kind[i] = K.get(key(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])) || 0;
  const f = new Float32Array(W2 * H2).fill(1), sh = (x, y, v, walls, lv) => { if (x < 0 || y < 0 || x >= W2 || y >= H2) return; const i = y * W2 + x, k = kind[i]; if (k === 2 * lv || (walls && k & 1)) f[i] = Math.min(f[i], v); };   // (only this level's floor: not the higher ground in front of it)
  const tx0 = Math.floor(X0 / TS), ty0 = Math.floor(Y0 / TS);
  for (let ty = ty0; ty < ty0 + Math.ceil(H2 / TS); ty++) for (let tx = tx0; tx < tx0 + W2 / TS; tx++) {
    const v = pitV(tx, ty); if (!v || (v & 1)) continue;
    const dd = v / 2, off = Math.round(dd * U), ox = tx * TS - X0, oy = ty * TS - Y0, va = pitV(tx, ty - 1), ra = (va & 1) && rampDir(tx, ty - 1);
    const dn = ra && ra[1] ? (va - 1) / 2 : pitZ(tx * TS + 8, ty * TS - 0.5), top = oy + Math.round(Math.min(dn, dd) * U), bot = oy + TS + off;
    if (dn < dd - 0.25) { const cw = P.castW + Math.round((dd - dn - 1) * P.castPerLevel); for (let r = 0; r < cw; r++) for (let x = 0; x < TS; x++) sh(ox + x, oy + off + r, r < P.footW ? P.foot : P.cast, false, dd); }   // under the north wall
    const zw = pitZ(tx * TS - 0.5, ty * TS + 8); if (zw < dd - 0.25) { const cw = P.castW + Math.round((dd - zw - 1) * P.castPerLevel); for (let y = top; y < bot; y++) for (let x = 0; x < cw; x++) sh(ox + x, y, x < P.footW ? P.foot : P.cast, true, dd); }   // beside the west wall (up the back wall too)
    const ze = pitZ(tx * TS + TS + 0.5, ty * TS + 8); if (ze < dd - 0.25) for (let y = oy + off; y < bot; y++) for (let x = 0; x < P.footW; x++) sh(ox + TS - 1 - x, y, P.east, false, dd);   // the east wall's foot
  }
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    const i = y * W2 + x; let v = f[i]; if ((kind[i] & 1) && (y === 0 || !(kind[i - W2] & 1))) v *= P.lip;   // the top row of a wall, just under the edge, catches the light
    if (v !== 1) { const j = i * 4; d[j] = Math.min(255, Math.round(d[j] * v)); d[j + 1] = Math.min(255, Math.round(d[j + 1] * v)); d[j + 2] = Math.min(255, Math.round(d[j + 2] * v)); }
  }
}
function pitPatches(c) {   // the same soft light and shadow patches on the dig sites' floors and walls (each flat colour down there gets a shade a little darker and a little lighter, in the dirt's patch sizes)
  let x0 = MW, y0 = MH, x1 = -1, y1 = -1, maxD = 0;
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) { const v = PIT[ty * MW + tx]; if (!v) continue; x0 = Math.min(x0, tx); x1 = Math.max(x1, tx); y0 = Math.min(y0, ty); y1 = Math.max(y1, ty); maxD = Math.max(maxD, v / 2); }
  if (x1 < 0) return;
  const cols = new Map(), key = (r, g, b) => (r << 16) | (g << 8) | b;
  for (const PA of [typeof PIT_ART !== 'undefined' ? PIT_ART : null, typeof PIT_ART_SAND !== 'undefined' ? PIT_ART_SAND : null]) {   // (dirt and sand)
    const F = PA ? PA.floors : [[151, 113, 88], [137, 102, 80]], WC = PA && PA.wall ? PA.wall : [121, 90, 70];
    for (let d = 1; d <= Math.ceil(maxD); d++) {   // the flat colours drawPits lays: each level's floor, and the back wall at each depth
      const b = F[Math.min(F.length - 1, d - 1)], k = d > F.length ? Math.pow(DEPTH_DARK, d - F.length) : 1, wf = Math.pow(DEPTH_DARK, Math.max(0, d - 1));
      [b.map(v => Math.round(v * k)), WC.map(v => Math.round(v * wf))].forEach((c0, w) => { const kk = key(c0[0], c0[1], c0[2]); if (!cols.has(kk)) cols.set(kk, [c0.map(v => Math.round(v * 0.975)), c0.map(v => Math.min(255, Math.round(v * 1.018))), d, w]); });
    }
  }
  const X0 = x0 * TS, Y0 = y0 * TS, W2 = (x1 - x0 + 1) * TS, H2 = Math.min(PH - Y0, (y1 - y0 + 1) * TS + Math.ceil(maxD * PIT_U)), id = c.g.getImageData(X0, Y0, W2, H2), d = id.data, sm = t => t * t * (3 - 2 * t);
  const octs = [0.62, 0.3, 0.08].map((w, k) => { const s = [52, 21, 6][k], gw = Math.ceil(PW / s) + 2, gh = Math.ceil(PH / s) + 2, v = new Float32Array(gw * gh); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) v[y * gw + x] = hash2(x, y, 851 + k); return { s, w, gw, v }; });
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
    const i = (y * W2 + x) * 4, S = cols.get(key(d[i], d[i + 1], d[i + 2])); if (!S) continue;
    const wx = X0 + x, wy = Y0 + y; let n = 0;
    for (const o of octs) { const fx = wx / o.s, fy = wy / o.s, ix = fx | 0, iy = fy | 0, u = sm(fx - ix), w = sm(fy - iy), v = o.v, gw = o.gw, k = iy * gw + ix; n += o.w * ((v[k] * (1 - u) + v[k + 1] * u) * (1 - w) + (v[k + gw] * (1 - u) + v[k + gw + 1] * u) * w); }
    n += (hash2(wx, wy, 860) - 0.5) * 0.02;
    const col = n > 0.6 ? S[1] : n < 0.39 ? S[0] : null; if (col) { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; }
  }
  pitShade(d, W2, H2, X0, Y0, cols, key);
  c.g.putImageData(id, X0, Y0);
}
const CLIFF_SHADOW = [0.82, 0.82, 0.87, 0.87, 0.87, 0.92, 0.92, 0.96];   // the cliff's shadow on the water: how much each row below its edge is darkened (two hard steps and a faint one, pixel-art style)
function cliffShadow(c, cm) {   // the water below and just right of a grass cliff is in its shadow (the light comes from above, a little from the left)
  const id = c.g.getImageData(0, 0, PW, PH), d = id.data, md = cm.g.getImageData(0, 0, PW, PH).data, N = CLIFF_SHADOW.length;
  for (let y = 0; y < PH; y++) for (let x = 1; x < PW; x++) {
    const t = GRID[(y >> 4) * MW + (x >> 4)]; if (t !== 0 && t !== 1) continue; if (md[(y * PW + x) * 4 + 3]) continue;   // open water, not under the cliff itself
    for (let k = 0; k <= N && k <= y; k++) if (md[((y - k) * PW + x - 1) * 4 + 3]) {   // cliff a pixel to the left, k rows up: right beside a cliff side (k = 0) or under its edge
      const i = (y * PW + x) * 4, f = CLIFF_SHADOW[Math.max(0, k - 1)]; d[i] *= f; d[i + 1] *= f; d[i + 2] *= f; break;
    }
  }
  c.g.putImageData(id, 0, 0);
}
function groundDetails(c) {   // the little grass sprites (tools/grass_detail_export.py) scattered over grass, away from its edges: one decision per tile, so editing one tile never reshuffles the rest
  const im = ASSET.img.grass_detail; if (!im || typeof GRASS_DETAIL === 'undefined') return;
  const grass = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH && GRID[y * MW + x] === 3;
  for (let ty = 1; ty < MH - 1; ty++) for (let tx = 1; tx < MW - 1; tx++) {
    if (hash2(tx, ty, 851) > 0.16) continue; let ok = true;
    for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (!grass(tx + dx, ty + dy)) { ok = false; break; }
    if (!ok) continue;
    const r = GRASS_DETAIL[Math.floor(hash2(tx, ty, 852) * GRASS_DETAIL.length)], x = tx * TS + Math.floor(hash2(tx, ty, 853) * (TS - r[2])), y = ty * TS + Math.floor(hash2(tx, ty, 854) * (TS - r[3]));
    if (hash2(tx, ty, 855) < 0.5) { c.g.save(); c.g.translate(x + r[2], y); c.g.scale(-1, 1); c.g.drawImage(im, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]); c.g.restore(); }   // half of them mirrored
    else c.g.drawImage(im, r[0], r[1], r[2], r[3], x, y, r[2], r[3]);
  }
}
function decorate(c) { // every decision is a per-tile hash so editing one tile never reshuffles the rest of the map
  const tufts = [0, 1, 2].map(k => { const t = mk(7, 5); RC(t, 1, 2, 1, 3, '#7d9257'); RC(t, 3, k & 1, 1, 5 - (k & 1), '#879d5d'); RC(t, 5, 2 - (k >> 1), 1, 3 + (k >> 1), '#7d9257'); PX(t, 3, k & 1, '#a7bb83'); return t; });   // (in the grass palette)
  for (let ty = 1; ty < MH - 1; ty++) for (let tx = 1; tx < MW - 1; tx++) {
    const t = GRID[ty * MW + tx], ox = tx * TS, oy = ty * TS, d = DISTG[ty * MW + tx], h = k => hash2(tx, ty, 600 + k);
    const same = GRID[ty * MW + tx - 1] === t && GRID[ty * MW + tx + 1] === t && GRID[(ty - 1) * MW + tx] === t && GRID[(ty + 1) * MW + tx] === t;
    if (!same) continue;
    if (t === 3) {
      if (h(0) < 0.34) c.g.drawImage(tufts[Math.floor(h(1) * 3)], ox + 1 + Math.floor(h(2) * 8), oy + 1 + Math.floor(h(3) * 9));
      if (h(4) < 0.05) PX(c, ox + 2 + Math.floor(h(5) * 11), oy + 2 + Math.floor(h(6) * 11), h(7) < 0.5 ? '#f5f0e0' : '#f2d65a');
      if (h(8) < 0.03) RC(c, ox + Math.floor(h(9) * 14), oy + Math.floor(h(10) * 14), 2, 1, h(11) < 0.5 ? '#d8802f' : '#c0482f');
    } else if (t === 2 && d >= 2) {
      if (h(0) < 0.1) { const px = ox + 2 + Math.floor(h(1) * 11), py = oy + 2 + Math.floor(h(2) * 11); RC(c, px, py, 2, 1, '#bfa874'); PX(c, px, py - 1, '#f4ead0'); }
    } else if (t === 4 && h(0) < 0.12) PX(c, ox + 2 + Math.floor(h(1) * 11), oy + 2 + Math.floor(h(2) * 11), '#8e8c86');
  }
}
const STRUCT_STYLES = [
  { a: '#a8723d', b: '#b27c46', hi: '#c99358', lo: '#6e4626', beam: '#6b4423', beamHi: '#8a5a30', post: '#3f2a1a', rail: '#7a5638' },
  { a: '#6e4a30', b: '#7a5238', hi: '#92684a', lo: '#3f2a1a', beam: '#4a3020', beamHi: '#6b4a34', post: '#2a1c14', rail: '#4a3020' },
  { a: '#c9b890', b: '#d2c29c', hi: '#e6d8b4', lo: '#8e7e5a', beam: '#8a7a58', beamHi: '#a8987a', post: '#5a4e38', rail: '#a8987a' }];
const deckAt = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH) ? 0 : DECK[y * MW + x];
function nearDeck(x, y, r) { const tx = Math.floor(x / TS), ty = Math.floor(y / TS), n = Math.ceil(r / TS); for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) if (deckAt(tx + dx, ty + dy)) return true; return false; }
function drawDeck(c) { drawDeckOld(c); if (typeof drawBridges === 'function') drawBridges(c); }   // (style 7: the new bridge art, js/buildings.js)
function drawDeckOld(c) { // tile-based decking: planks run along the walkway, open edges get a beam, rails and pilings appear by themselves
  const wat = (x, y) => { if (deckAt(x, y)) return false; const t = tileAt(x, y); return t <= 1 || t === 6; };
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) { // pass 1: shadow and pilings under the planks
    const id = DECK[ty * MW + tx]; if (!id || id >= 7) continue; const ox = tx * TS, oy = ty * TS, st = STRUCT_STYLES[(id - 1) % 3];
    c.g.fillStyle = 'rgba(14,34,60,0.28)'; c.g.fillRect(ox + 2, oy + 3, TS, TS);
    if (!deckAt(tx, ty + 1)) { // the deck stands up off the ground: a front face with slats under its south edge, and a shadow below that
      c.g.fillStyle = 'rgba(14,34,60,0.3)'; c.g.fillRect(ox + 2, oy + TS + 5, TS, 4);
      RC(c, ox, oy + TS, TS, 6, st.beam); RC(c, ox, oy + TS, TS, 1, st.beamHi); RC(c, ox, oy + TS + 5, TS, 1, st.post);
      for (let x = 0; x < TS; x += 4) RC(c, ox + x, oy + TS + 1, 1, 4, st.lo);
      if (wat(tx, ty + 1)) for (const px of [ox + 1, ox + TS - 5]) { RC(c, px, oy + TS + 1, 4, 9, st.post); RC(c, px, oy + TS + 1, 4, 1, st.beamHi); }
    }
  }
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) { // pass 2: planks and edge beams
    const id = DECK[ty * MW + tx]; if (!id || id >= 7) continue; const ox = tx * TS, oy = ty * TS, st = STRUCT_STYLES[(id - 1) % 3];
    const L = deckAt(tx - 1, ty), R = deckAt(tx + 1, ty), U = deckAt(tx, ty - 1), D = deckAt(tx, ty + 1), horiz = (L || R) && !(U || D);
    if (!horiz) for (let y = 0; y < TS; y += 4) {
      const k = ty * 4 + (y >> 2); RC(c, ox, oy + y, TS, 4, k & 1 ? st.b : st.a); RC(c, ox, oy + y, TS, 1, st.hi); RC(c, ox, oy + y + 3, TS, 1, st.lo);
      if (hash2(tx, k, 9 + id) < 0.35) RC(c, ox + 3 + Math.floor(hash2(tx, k, 5) * 8), oy + y + 1, 4, 1, st.a);
    } else for (let x = 0; x < TS; x += 4) {
      const k = tx * 4 + (x >> 2); RC(c, ox + x, oy, 4, TS, k & 1 ? st.b : st.a); RC(c, ox + x, oy, 1, TS, st.hi); RC(c, ox + x + 3, oy, 1, TS, st.lo);
      if (hash2(k, ty, 9 + id) < 0.35) RC(c, ox + x + 1, oy + 3 + Math.floor(hash2(k, ty, 5) * 8), 1, 4, st.a);
    }
    if (!U) { RC(c, ox, oy, TS, 2, st.beam); RC(c, ox, oy, TS, 1, st.beamHi); }
    if (!D) { RC(c, ox, oy + TS - 2, TS, 2, st.beam); RC(c, ox, oy + TS - 2, TS, 1, st.beamHi); }
    if (!L) { RC(c, ox, oy, 2, TS, st.beam); RC(c, ox, oy, 1, TS, st.beamHi); }
    if (!R) { RC(c, ox + TS - 2, oy, 2, TS, st.beam); RC(c, ox + TS - 2, oy, 1, TS, st.beamHi); }
  }
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) { // pass 3: rails along open edges that face water (so walkway ends stay open)
    const id = DECK[ty * MW + tx]; if (id < 4 || id >= 7) continue; const ox = tx * TS, oy = ty * TS, st = STRUCT_STYLES[(id - 1) % 3];
    const H = 9; // railings stand up off the deck: tall capped posts with a top rail and a lower rail between them
    const post = (x, yb) => { RC(c, x, yb - H, 2, H + 1, st.post); RC(c, x - 1, yb - H - 1, 4, 2, st.beamHi); RC(c, x - 1, yb - H + 1, 4, 1, st.beam); };
    const hrail = (x0, x1, yb) => { RC(c, x0, yb - H + 2, x1 - x0, 2, st.hi); RC(c, x0, yb - H + 4, x1 - x0, 1, st.post); RC(c, x0, yb - 4, x1 - x0, 1, st.hi); RC(c, x0, yb - 3, x1 - x0, 1, st.post); };
    const vrail = (x, y0, y1) => { RC(c, x, y0 - H + 2, 2, y1 - y0, st.hi); RC(c, x + 1, y0 - H + 2, 1, y1 - y0, st.post); RC(c, x, y0 - 4, 1, y1 - y0, st.hi); };
    const has = (x, y, dx, dy) => deckAt(x, y) >= 4 && wat(x + dx, y + dy); // does that tile carry a rail on the same side? (so a run of rails shares its posts)
    if (wat(tx, ty - 1)) { hrail(ox + 1, ox + TS + 1, oy + 3); post(ox + 1, oy + 3); if (!has(tx + 1, ty, 0, -1)) post(ox + TS + 1, oy + 3); }
    if (wat(tx, ty + 1)) { hrail(ox + 1, ox + TS + 1, oy + TS); post(ox + 1, oy + TS); if (!has(tx + 1, ty, 0, 1)) post(ox + TS + 1, oy + TS); }
    if (wat(tx - 1, ty)) { vrail(ox - 1, oy + 4, oy + TS + 4); post(ox, oy + TS + 4); if (!has(tx, ty - 1, -1, 0)) post(ox, oy + 4); }
    if (wat(tx + 1, ty)) { vrail(ox + TS - 1, oy + 4, oy + TS + 4); post(ox + TS - 1, oy + TS + 4); if (!has(tx, ty - 1, 1, 0)) post(ox + TS - 1, oy + 4); }
  }
}
const siteAtT = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH) ? 0 : SITE[y * MW + x];
function drawSites(c) { // excavation squares (placeholder art): trampled dirt, scattered finds on the surface, a rope border and a stake at each corner
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) {
    const z = SITE[ty * MW + tx]; if (!z) continue; const ox = tx * TS, oy = ty * TS, col = SITES[z].col, h = k => hash2(tx, ty, 700 + k);
    c.g.fillStyle = col; c.g.fillRect(ox, oy, TS, TS);
    c.g.fillStyle = 'rgba(0,0,0,0.12)'; for (let i = 0; i < 6; i++) c.g.fillRect(ox + Math.floor(h(i) * 14), oy + Math.floor(h(10 + i) * 14), 2, 1);       // soil texture
    c.g.fillStyle = 'rgba(255,230,190,0.10)'; for (let i = 0; i < 5; i++) c.g.fillRect(ox + Math.floor(h(20 + i) * 14), oy + Math.floor(h(30 + i) * 14), 2, 1);
    if (h(40) < 0.30) { const x = ox + 2 + Math.floor(h(41) * 10), y = oy + 3 + Math.floor(h(42) * 9); RC(c, x, y, 3, 1, '#d4a878'); RC(c, x + 1, y + 1, 2, 1, '#b88458'); }   // pottery shard
    if (h(43) < 0.20) { const x = ox + 2 + Math.floor(h(44) * 11), y = oy + 2 + Math.floor(h(45) * 11); RC(c, x, y, 2, 1, '#a8552a'); PX(c, x + 1, y + 1, '#7a3a1a'); }               // rusted fragment
    if (h(46) < 0.34) { const x = ox + 2 + Math.floor(h(47) * 10), y = oy + 2 + Math.floor(h(48) * 10); RC(c, x, y, 3, 2, '#8a8a82'); RC(c, x, y, 3, 1, '#b4b4aa'); }                    // pebble
    if (h(49) < 0.07) { const x = ox + 3 + Math.floor(h(50) * 6), y = oy + 4 + Math.floor(h(51) * 6); RC(c, x, y, 6, 1, '#5e3f24'); RC(c, x + 1, y - 1, 4, 1, '#5e3f24'); RC(c, x + 1, y + 1, 4, 1, '#7a5430'); }   // an exposed artifact shape, half buried
    const U = siteAtT(tx, ty - 1) === z, D = siteAtT(tx, ty + 1) === z, L = siteAtT(tx - 1, ty) === z, R = siteAtT(tx + 1, ty) === z;
    if (!U) { RC(c, ox, oy, TS, 1, '#efe2c0'); RC(c, ox, oy + 1, TS, 1, 'rgba(60,40,20,0.35)'); }
    if (!D) { RC(c, ox, oy + TS - 1, TS, 1, '#efe2c0'); RC(c, ox, oy + TS, TS, 1, 'rgba(60,40,20,0.35)'); }
    if (!L) { RC(c, ox, oy, 1, TS, '#efe2c0'); RC(c, ox + 1, oy, 1, TS, 'rgba(60,40,20,0.35)'); }
    if (!R) { RC(c, ox + TS - 1, oy, 1, TS, '#efe2c0'); RC(c, ox + TS, oy, 1, TS, 'rgba(60,40,20,0.35)'); }
    for (const [sx, sy, open] of [[ox, oy, !U && !L], [ox + TS - 1, oy, !U && !R], [ox, oy + TS - 1, !D && !L], [ox + TS - 1, oy + TS - 1, !D && !R]]) if (open) { RC(c, sx - 1, sy - 4, 3, 6, '#5a3a1a'); RC(c, sx - 1, sy - 4, 3, 2, '#8a5a30'); }
  }
}
function buildSiteRegions() { // one record per painted dig site (connected tiles of one zone): bounding box + tile list, used for the signs and level locks
  W.sites = []; const seen = new Uint8Array(MW * MH);
  for (let i = 0; i < SITE.length; i++) {
    if (!SITE[i] || seen[i]) continue; const z = SITE[i], q = [i], tiles = []; seen[i] = 1; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let h = 0; h < q.length; h++) {
      const j = q[h], x = j % MW, y = (j / MW) | 0; tiles.push(j); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue; const k = ny * MW + nx; if (SITE[k] === z && !seen[k]) { seen[k] = 1; q.push(k); } }
    }
    W.sites.push({ zone: z, tiles, x0: x0 * TS, y0: y0 * TS, x1: (x1 + 1) * TS, y1: (y1 + 1) * TS });
  }
}
function serializeCliff() { const rows = []; for (let ty = 0; ty < MH; ty++) { let r = ''; for (let tx = 0; tx < MW; tx++) r += CLIFF[ty * MW + tx]; rows.push(r); } return rows; }
function serializeSite() { const rows = []; for (let ty = 0; ty < MH; ty++) { let r = ''; for (let tx = 0; tx < MW; tx++) r += SITE[ty * MW + tx]; rows.push(r); } return rows; }
function serializeDeck() { const rows = []; for (let ty = 0; ty < MH; ty++) { let r = ''; for (let tx = 0; tx < MW; tx++) r += DECK[ty * MW + tx] === 8 ? 0 : DECK[ty * MW + tx]; rows.push(r);   /* (8: the dock's own cells, made again from the dock: never saved, or they came back as a bridge) */ } return rows; }

// ---- placement helpers (used when authoring the default map) ---------------------
const okGrass = (x, y, rad) => [[0, 0], [rad, 0], [-rad, 0], [0, rad], [0, -rad]].every(o => typeAt(x + o[0], y + o[1]) === 3);
const okLand = (x, y, rad) => [[0, 0], [rad, 0], [-rad, 0], [0, rad], [0, -rad]].every(o => { const t = typeAt(x + o[0], y + o[1]); return t >= 2 && t !== 6 && t !== 7; });
const distSq = (a, b, c, d) => (a - c) ** 2 + (b - d) ** 2;
function nearAny(x, y, min, list) { for (const o of list) if (distSq(x, y, o.x, o.y) < min * min) return true; return false; }
// ---- the map file --------------------------------------------------------------------
// { v:1, w:64, h:64, tiles:[64 rows of 64 digits], pier:{x0,y0,x1,y1} in tiles | null, spawn:{x,y} in px,
//   objects:[{k:'tree',kind,x,y} {k:'bush',kind,x,y} {k:'deco',v,x,y} {k:'rock'|'lamp'|'bench'|'stall'|'board'|'fountain',x,y} {k:'note',x,y,text} {k:'patch',x,y}] }
function blankMap(cave) { // a plain starter map: a grass island in the sea (or a rock chamber for caves); nothing is placed yet
  setMapSize(64, 64); GRID = new Uint8Array(MW * MH);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const d = Math.hypot((x - 32) / 22, (y - 32) / 20); GRID[y * MW + x] = cave ? (d < 0.7 ? 3 : 0) : d < 0.55 ? 3 : d < 0.72 ? 2 : d < 0.9 ? 1 : 0; }
  return { v: 1, w: 64, h: 64, theme: cave ? 'cave' : 'day', tiles: serializeTiles(), deck: serializeDeck(), site: serializeSite(), pit: serializePit(), pier: null, structs: [], spawn: { x: 32 * TS, y: 32 * TS }, objects: [] };
}
const generateDefaultMap = () => blankMap(false), generateDefaultCave = () => blankMap(true);
function serializeTiles() { const rows = []; if (MGRID) { for (let ty = 0; ty < MH; ty++) { let s = ''; for (let tx = 0; tx < MW; tx++) s += String.fromCharCode(48 + MGRID[ty * MW + tx]); rows.push(s); } return rows; }   /* the museum keeps its own tile ids */ for (let ty = 0; ty < MH; ty++) { let s = ''; for (let tx = 0; tx < MW; tx++) s += GRID[ty * MW + tx]; rows.push(s); } return rows; }
function serializeMap() { return { v: 1, w: MW, h: MH, room: MAPDATA.room, tiles: serializeTiles(), deck: serializeDeck(), site: serializeSite(), zone: serializeZone(), zones: ZONES, wade: serializeWade(), pit: serializePit(), cliff: serializeCliff(), cliffv: 3, pier: null, theme: MAPDATA.theme || 'day', structs: [], spawn: MAPDATA.spawn, objects: MAPDATA.objects, block: MAPDATA.block || [], free: MAPDATA.free || [] }; }
function validMap(m) {
  if (!(m && m.v === 1 && Array.isArray(m.tiles) && m.spawn && Array.isArray(m.objects))) return false;
  const w = m.w || 64, h = m.h || 64; if (!Number.isInteger(w) || !Number.isInteger(h) || w < MAP_MIN || h < MAP_MIN || w > MAP_MAX || h > MAP_MAX) return false;
  return m.tiles.length === h && m.tiles.every(r => typeof r === 'string' && r.length === w);
}

const SOLIDS = { camp: [[-26, -8, 52, 8], 20], shop: [[-5, -3, 10, 3], 20], gear: [[-5, -3, 10, 3], 20], ward: [[-5, -3, 10, 3], 20], bench: [[-14, -6, 28, 6], 22], campfire: [[-6, -3, 12, 3]], anvil: [[-9, -4, 18, 4], 22], hammer: [[-2, -2, 4, 2]], furnace: [[-20, -9, 40, 9], 22], tree: [[-3, -4, 6, 4]], board: [[-14, -4, 28, 4]] };   // collision boxes (and press range) of the things still in the game; add entries here for new objects
function instantiate(s) {
  let o;
  switch (s.k) {
    case 'camp': o = { k: 'camp', spr: SPR.camp }; break;
    case 'tree': { const TV = SPR.trees && SPR.trees.length ? SPR.trees[s.t != null ? clamp(s.t | 0, 0, SPR.trees.length - 1) : treePick(hash2(s.x | 0, s.y | 0, 43))] : SPR.tree; if (!TV) return;   // which variety: the map's choice (t), or mixed by place
      o = { k: 'tree', spr: TV.trunk, crown: TV.crown, shadow: TV.shadow, bare: (s.v | 0) === 1, ph: hash2(s.x | 0, s.y | 0, 41) * 6.28, shake: 0, lt: 1 + hash2(s.x | 0, s.y | 0, 42) * 5 }; break; }
    case 'shop': case 'gear': case 'ward': if (!SPR[s.k]) return; o = { k: s.k, spr: SPR[s.k] }; break;
    case 'cliffpair': { const sp = cliffPairSprite(); if (!sp) return; const P = CLIFF_PAIR, X = s.x - P.ox, Y = s.y - P.gy;   // (art position + X / + Y = map position)
      o = { k: 'cliffpair', spr: sp, cx0: X + 57, cx1: X + 170, hiEdge: X + 107, hiY0: Y + 148, hiY1: Y + 237 };   // (hiEdge: the high top's east edge: below it, your shadow stops there)   // (cx0..cx1: its plateaus' width: beside it on the ground you are drawn over it)
      const zs = P.zones.map(z => ({ x0: X + z[0], y0: Y + z[1], x1: X + z[2], y1: Y + z[3], e0: z[4], e1: z[5], top: s.y, site: z[6] ? Math.max(0, SITES.findIndex(q => q.id === z[6])) : -1, holes: [] }));
      for (const h of P.holes || []) zs[h[0]].holes.push([X + h[1], Y + h[2], X + h[3], Y + h[4]]); W.zones.push(...zs);
      for (const b of P.solid) W.solids.push({ k: 'cliffpair', x: X, y: Y, box: [b[0], b[1], b[2] - b[0], b[3] - b[1]] });
      for (const st of sp.stairs) W.objs.push({ k: 'cliffstair', spr: st, x: s.x, y: s.y, top: s.y, foot: Y + st.fy, back: Y + st.tb, where: st.where, sy: s.y + 0.48, nosel: true });   // (its drawing order is set each frame by where you are: js/game.js)
      break; }
    case 'cstair': o = { k: 'cstair', spr: cliffStairArt() }; break;   // a stair down a painted plateau's east or west side (js/cliffs.js fits it to the edge)
    case 'rope': { const sp = ropeSprite(s.v || 't'); if (!sp) return; o = { k: 'rope', spr: sp }; break; }   // a rope barrier piece (s.v: tl t tr l r bl b br short): solid from outside its dig site (see ropeSolids)
    case 'cliff': { const sp = cliffSprite(clamp(s.w | 0 || 6, 2, 40), clamp(s.h | 0 || 4, 2, 40)); if (!sp) return; o = { k: 'cliff', spr: sp, box: sp.box }; break; }
    case 'anvil': if (!SPR.anvil) return; o = { k: 'anvil', spr: SPR.anvil }; break;
    case 'hammer': if (!SPR.hammer) return; o = { k: 'hammer', spr: SPR.hammer }; break;
    case 'furnace': if (!SPR.furnace) return; o = { k: 'furnace', spr: SPR.furnace }; break;
    case 'campfire': if (!SPR.campfire) return; o = { k: 'campfire', spr: SPR.campfire[0], frames: SPR.campfire, ph: hash2(s.x | 0, s.y | 0, 9) * 4 }; break;
    case 'museum': if (!SPR.museum) return; o = { k: 'museum', spr: SPR.museum }; MDOOR = { x: s.x, y: s.y + 10 }; break;
    case 'mprop': if (!SPR.mprop || !SPR.mprop[s.n]) return; o = { k: 'mprop', spr: SPR.mprop[s.n], n: s.n, item: s.item || null, st: s.st | 0, show: s.show || null, bare: !!s.bare, ix: s.ix | 0, iy: s.iy | 0 }; if (s.sy != null) o.sy = s.sy; if (s.n === 'noentry') o.sy = s.y + 40; if (s.n === 'arch' || s.n === 'arch_narrow') o.sy = -200; break;   // stairs are part of the floor: you are always drawn on top of them   // the sign hangs in front of its doorway
    case 'mexit': o = { k: 'mexit', to: s.to, sx: s.sx, sy: s.sy }; break;
    case 'bench': if (!SPR.bench) return; o = { k: 'bench', spr: SPR.bench }; break;
    case 'decor': if (!SPR.decor[s.d]) return; o = { k: 'decor', spr: SPR.decor[s.d] }; break;
    case 'board': { const sp = boardSpr(s.v || 'task'); if (!sp) return; o = { k: 'board', v: s.v || 'task', spr: sp }; break; }   // the boards by the spawn (js/boards.js)
    case 'bldg': { const sp = bldgSpr(s.v || 'matt'); if (!sp) return; o = { k: 'bldg', v: s.v || 'matt', spr: sp }; break; }   // a shop you walk into (js/buildings.js)
    case 'fence': { const sp = fenceSpr(s.v || 'h'); if (!sp) return; o = { k: 'fence', v: s.v || 'h', spr: sp }; break; }
    case 'well': { const sp = wellSpr(); if (!sp) return; o = { k: 'well', spr: sp, box: BL.meta.well.solid.slice() }; break; }   // the wishing well (js/buildings.js)
    case 'dockpiece': dockPiece(s); return;   // (13 Dec) a piece of the dock and its campsite (js/buildings.js)
    case 'lamp': { const sp = lampSpr(s.v || 'f'); if (!sp) return; o = { k: 'lamp', v: s.v || 'f', spr: sp, box: [-2, -2, 4, 2] }; break; }   // (12 Dec) a lamp post by a path
    case 'sign': { const sp = signSpr(s.v || 'one'); if (!sp) return; o = { k: 'sign', v: s.v || 'one', spr: sp, box: [-2, -2, 4, 2] }; break; }
    case 'season': o = { k: 'season', spr: Object.assign(mk(121, 107), { ax: 0, ay: 0 }), box: [6, 64, 106, 43], sy: s.y + 105 }; break;   // the season's exhibit in the museum (js/season.js)
    case 'duckw': { const sp = duckSpr(false) || mk(15, 8); o = { k: 'duckw', spr: sp, hx: s.x, hy: s.y, ph: hash2(s.x | 0, s.y | 0, 3) * 6.28 }; break; }   // (13 Dec) a duck floating on the water (js/sky.js)
    case 'tip': o = { k: 'tip', spr: tipSpr() || mk(1, 1), sy: s.y - 60, ph: hash2(s.x | 0, s.y | 0, 7) * 3.2 }; break;   // a tip note on the ground (js/tips.js): flat, so it is drawn under anyone standing on it
    default: return;
  }
  let sd = SOLIDS[s.k];
  
  o.x = s.x; o.y = s.y; o.src = s;
  if (sd) { o.box = sd[0]; if (sd[1]) o.ia = sd[1]; }
  W.objs.push(o); if (o.box) W.solids.push(o);
  if (o.k === 'bldg') addBuilding(s, o); if (o.k === 'fence') addFence(s, o); if (o.k === 'rope') ropeSolids(s, o);
  if (o.k === 'museum') for (const [part, sy] of [['ground', -400], ['back', -21], ['cols', -11]]) W.objs.push({ k: 'museum' + part, x: o.x, y: o.y, sy: o.y + sy, spr: o.spr[part] || o.spr, part, owner: o });   // the building is drawn in three pieces at their own depths: the ground, the wall and roof (in front of you when you are south of the wall), the columns
  if (o.k === 'furnace') W.solids.push({ k: 'furnace', x: o.x, y: o.y, box: [-39, -8, 20, 8] });   // the conveyor belt beside it is solid too
  if (o.k === 'mprop' && isArch(o.n) && SPR.mprop[o.n + '_tip']) W.objs.push({ k: 'mprop', x: o.x, y: o.y, sy: o.y - 6, spr: SPR.mprop[o.n + '_tip'], n: o.n + '_tip', nosel: true });   // the top of the arch is drawn over you when you are in the doorway: you walk under it
  if (o.k === 'mprop' && o.spr.col) for (const b of o.spr.col) W.solids.push({ k: 'mprop', x: o.x, y: o.y, box: b });   // cases, the stage and the board are solid where they are painted
  if (o.k === 'museum' && o.spr.col) for (const b of o.spr.col) W.solids.push({ k: 'museum', x: o.x, y: o.y, box: b });   // the museum's walls and columns, from its collision picture
}
const TREE_WEIGHT = { 'Warm tree (5)': 0.08 };   // how common each tree variety is (1 = normal): the autumn birch (far right in tools/src/Forest_tree.aseprite) is rare
function treePick(h) { const w = SPR.trees.map(t => TREE_WEIGHT[t.name] != null ? TREE_WEIGHT[t.name] : 1), tot = w.reduce((a, b) => a + b, 0); let x = h * tot; for (let i = 0; i < w.length; i++) { x -= w[i]; if (x < 0) return i; } return w.length - 1; }
function rebuildObjects() {
  if (typeof dockReset === 'function') dockReset(); W.objs = []; W.solids = []; W.zones = []; W.trees = []; W.bushes = []; W.lamps = []; W.fires = []; W.glows = []; W.patches = []; 
  MAPDATA.objects.forEach(s => { const n0 = W.solids.length, o0 = W.objs.length; instantiate(s); const inst = W.objs.slice(o0).find(o => o.src === s); collApply(s, inst, n0); if (inst && inst.parts) bldgPartsDepth(inst); });   // (each object's colliders: its own, or the ones edited in the editor: js/collide.js)
  collArea();
  for (const c of W.objs.filter(o => o.k === 'cliffpair')) {   // nothing small stands under a cliff (its flowers and pebbles would show through it)
    const x0 = c.x - c.spr.ax, y0 = c.y - c.spr.ay, x1 = x0 + c.spr.width, y1 = c.y;
    W.objs = W.objs.filter(o => !(['decor', 'rock', 'patch'].includes(o.k) && o.x > x0 && o.x < x1 && o.y > y0 && o.y < y1));
  }
  for (const b of W.objs.filter(o => ['bldg', 'museum', 'well', 'board', 'gear', 'ward', 'shop'].includes(o.k) && o.spr)) {   // nor a plant or stone whose picture overlaps a building's (12 Dec: the museum, the well, notice boards and stalls too) (12 Dec: some behind the back wall poked through into the room)
    const B = [b.x - b.spr.ax, b.y - b.spr.ay, b.spr.width, b.spr.height], hit = o => { if (!['decor', 'rock', 'patch'].includes(o.k) || !o.spr) return false; const x = o.x - (o.spr.ax | 0), y = o.y - (o.spr.ay | 0); return x < B[0] + B[2] && x + o.spr.width > B[0] && y < B[1] + B[3] && y + o.spr.height > B[1]; };
    W.objs = W.objs.filter(o => !hit(o)); W.solids = W.solids.filter(o => !hit(o)); }
  { const plant = o => o.k === 'decor' && o.src && !/pebble|rock|stone/i.test(o.src.d || '') && typeAt(o.x, o.y - 1) === 4;   // no plants on dirt (12 Dec): stones are fine there
    W.objs = W.objs.filter(o => !plant(o)); W.solids = W.solids.filter(o => !plant(o)); }
  for (const b of W.objs.filter(o => o.k === 'bldg' && o.X0 != null)) { const out = o => !(['decor', 'rock', 'patch'].includes(o.k) && o.x > b.X0 - 3 && o.x < b.X1 + 3 && o.y > b.Y0 - 3 && o.y < b.Y1 + 3); W.objs = W.objs.filter(out); W.solids = W.solids.filter(out); }   // nor inside a building (they would show over its floor)
  for (const b of W.objs.filter(o => o.k === 'bldg')) { const off = o => o.k === 'tree' && Math.abs(o.x - b.x) < 84 && o.y > b.y - 200 && o.y < b.y + 60; W.objs = W.objs.filter(o => !off(o)); W.solids = W.solids.filter(o => !off(o)); }   // nor a tree on a building, or with its crown over one (a building stands about 180 px tall and 110 wide over its door)
  cliffBuild(); if (typeof tipAssign === 'function') tipAssign(); if (typeof gateBuild === 'function') gateBuild(); if (typeof bridgeObjs === 'function') bridgeObjs();
}
const isArch = n => /^arch/.test(n) && !/_tip$/.test(n);
function computeStairs() {   // a stairs arch with no rope across it can be walked up: you climb from the floor into the doorway and on into the corridor beyond
  W.stairs = []; if (!W.objs) return; const ropes = W.objs.filter(o => o.k === 'mprop' && o.n === 'stanchion');
  for (const o of W.objs) if (o.k === 'mprop' && isArch(o.n) && !ropes.some(r => Math.abs(r.x - o.x) < 24 && Math.abs(r.y - o.y) < 16)) { let y0 = o.y - o.spr.height + 5; for (let k = 0; k < 40; k++) { if (typeAt(o.x, y0 - k) === 5) { y0 -= k; break; } } W.stairs.push({ x0: o.x - 11, x1: o.x + 11, y0, y1: o.y + 2, yb: o.y - 2 });
    const tip = SPR.mprop[o.n + '_tip']; if (tip && tip.t0 == null) { const d = tip.g.getImageData(0, 0, tip.width, tip.height).data; tip.t0 = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) { tip.t0 = Math.floor(i / 4 / tip.width); break; } }
    const dome = o.y - o.spr.height + (tip ? tip.t0 : 0); let yt = dome; const tc = W.terrain.g;   // the wall's top edge (the dark cap) between the corridor floor and the top of the doorway: it is drawn over you while you pass through
    for (let k = 1; k < 24; k++) { const px = tc.getImageData(o.x, dome - k, 1, 1).data; if (px[0] < 30 && px[1] < 30 && px[2] < 33) break; if (px[0] > 205 && px[1] > 200 && px[2] < 200 && px[0] !== 225) break; yt = dome - k; }   // up to the dark gap (or the corridor's floor)
    let cols = null; if (tip) { const d = tip.g.getImageData(0, 0, tip.width, tip.height).data; cols = []; for (let c = 0; c < tip.width; c++) { let r = 0; for (let y = tip.t0; y < tip.height; y++) if (d[(y * tip.width + c) * 4 + 3]) { r = y - tip.t0; break; } cols.push(r); } }   // for each column, how far the curved top of the frame is below its highest point: the corners above the curve are wall too
    if (dome > yt && !wallZone(o.x, o.y - 12)) W.objs.push({ k: 'archwall', x: o.x, y: o.y, sy: o.y - 6, nosel: true, strip: { x: o.x - o.spr.ax, y: yt, w: o.spr.width, h: dome - yt, cols } }); }   // up to the corridor floor above (through the frame at the top of the doorway)
}
function wallOccluders() {   // the face of each wall between rooms, cut from the ground picture (the arch's opening left out), drawn over whatever is north of the wall's foot: you, behind it
  const L = MAPDATA && MAPDATA.walls; if (!L || !W.terrain) return;
  for (const z of L) {
    const w = z.x1 - z.x0, h = z.f1 - z.top, c = mk(w, h); c.g.drawImage(W.terrain, z.x0, z.top, w, h, 0, 0, w, h);
    for (let i = 0; i < z.hole.length; i++) c.g.clearRect(z.door[0] + i - z.x0, z.hole[i] - z.top, 1, z.f1 - z.hole[i]);   // through the arch you see what is behind the wall
    for (const o of W.solids) if (o.box && o.y >= z.f1 && o.x + o.box[0] < z.x1 && o.x + o.box[0] + o.box[2] > z.x0 && o.y + o.box[1] < z.f1) { const t = z.f1 - o.y; o.box = [o.box[0], t, o.box[2], o.box[3] - (t - o.box[1])]; }
    W.solids = W.solids.filter(o => !o.box || o.box[3] > 0);   // furniture against the wall in the south room stops at the wall: it does not reach through it
    const cuts = [0]; for (let sx = 32; sx < w; sx += 32) cuts.push(sx); if (z.deep) cuts.push(z.deep[0] - z.x0, z.deep[1] - z.x0); cuts.push(w);   // (in strips, so the part on screen is always drawn)
    const xs = [...new Set(cuts.filter(v => v >= 0 && v <= w))].sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i++) {
      const sx = xs[i], sw = xs[i + 1] - sx; if (sw <= 0) continue; const sl = mk(sw, h); sl.g.drawImage(c, sx, 0, sw, h, 0, 0, sw, h);
      const deep = z.deep && z.x0 + sx >= z.deep[0] && z.x0 + sx + sw <= z.deep[1], y = deep ? z.deep[2] : z.f0;   // the arch over a staircase stays in front of you all the way down the stairs
      sl.ax = 0; sl.ay = y - z.top; W.objs.push({ k: 'wallocc', x: z.x0 + sx, y, spr: sl, nosel: true });
    }
  }
}
function passageWalls() {   // a doorway cut through a wall (two rooms side by side): the wall's top edge and its face down to the curve of the arch hide you as you walk through, like the stairs' wall
  if (MAPDATA && MAPDATA.archwalls) for (const q of MAPDATA.archwalls) W.objs.push({ k: 'archwall', x: q.cx, y: q.by, sy: q.y, nosel: true, strip: { x: q.x, y: q.y, w: q.w, h: q.h, bot: q.bot, pw: q.pw, bandb: q.bandb } });
}
const stairsAt = (x, y) => { if (W.stairs) for (const s of W.stairs) if (x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1) return s; return null; };
function rebuildAll(keepGround) {   // keepGround: only things placed changed (the editor), the ground needn't be drawn again
  buildDist(); rebuildObjects(); if (!keepGround || !W.terrain) W.terrain = renderTerrain(); computeStairs(); passageWalls(); wallOccluders(); buildSiteRegions();
  let sx = 0, sy = 0, n = 0; for (let i = 0; i < GRID.length; i++) if (GRID[i] === 5) { sx += (i % MW) * TS + 8; sy += ((i / MW) | 0) * TS + 8; n++; }
  W.hub = n ? { x: sx / n, y: sy / n } : { x: W.spawn.x, y: W.spawn.y };
}
function computeShore() { // standing points at the dig sites (used by wandering diggers): stand on a site tile, face the next site tile
  W.shore = []; const D = [[1, 0, 'r'], [-1, 0, 'l'], [0, 1, 'd'], [0, -1, 'u']];
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) {
    const z = SITE[ty * MW + tx]; if (!z) continue;
    for (const d of D) if (siteAtT(tx + d[0], ty + d[1]) === z) { W.shore.push({ x: tx * TS + 8, y: ty * TS + 8, dir: d[2], zone: z }); break; }
  }
}
const pitV = (tx, ty) => (tx < 0 || ty < 0 || tx >= MW || ty >= MH) ? 0 : PIT[ty * MW + tx];
function rampDir(tx, ty) {   // which way a ramp tile slopes down: [dx, dy] pointing from its high side to its low side
  const v = pitV(tx, ty); let hi = null, lo = null;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const nv = pitV(tx + dx, ty + dy); if (nv === v - 1 && !hi) hi = [dx, dy]; if (nv === v + 1 && !lo) lo = [dx, dy]; }
  if (lo) return lo; if (hi) return [-hi[0], -hi[1]]; return null;
}
function pitZ(x, y) {   // how far below ground level a point is, in units (smooth along ramps)
  const tx = Math.floor(x / TS), ty = Math.floor(y / TS), v = pitV(tx, ty); if (!(v & 1)) return v / 2;
  const r = rampDir(tx, ty); if (!r) return v / 2; const fx = (x - tx * TS) / TS, fy = (y - ty * TS) / TS;
  return (v - 1) / 2 + clamp(r[0] === 1 ? fx : r[0] === -1 ? 1 - fx : r[1] === 1 ? fy : 1 - fy, 0, 1);
}
function rimY(x, y) {   // world y below which something standing in a pit is hidden behind the higher ground in front of it
  const z = pitZ(x, y); if (z < 0.01) return null;
  for (let ty = Math.floor(y / TS) + 1; ty < MH; ty++) { const zz = pitZ(x, ty * TS + 1); if (zz < z - 0.01) return ty * TS + zz * PIT_U; }
  return null;
}
function serializePit() { const rows = []; for (let ty = 0; ty < MH; ty++) { let r = ''; for (let tx = 0; tx < MW; tx++) r += PIT[ty * MW + tx]; rows.push(r); } return rows; }
function drawPits(c) {   // sunken ground at the dig sites, from the pieces in tools/src/Dig_site_pieces.aseprite (tools/pit_export.py): floors, the strata walls on the north side,
  // stone steps on the ramps. The deeper, the darker (everything down there is multiplied by DEPTH_DARK per level)
  let any = false; for (let i = 0; i < PIT.length; i++) if (PIT[i]) { any = true; break; } if (!any) return;
  const snap = mk(c.width, c.height); snap.g.drawImage(c, 0, 0); const U = PIT_U; const keep = [];   // keep: the bits of ground to put back over the pits, gathered and laid in one go at the end (one draw from the big snapshot instead of hundreds: much faster on phones)
  const SETS = [[ASSET.img.pit, typeof PIT_ART !== 'undefined' ? PIT_ART : null], [ASSET.img.pit_sand, typeof PIT_ART_SAND !== 'undefined' ? PIT_ART_SAND : null]];   // the dig site's pieces: dirt, and the same recoloured for sand
  let A = SETS[0][0], PA = SETS[0][1], SS = 0;
  const use = q => { SS = q && SETS[1][0] && SETS[1][1] ? 1 : 0; A = SETS[SS][0]; PA = SETS[SS][1]; };   // which set this tile (or corner) is drawn with
  const sandT = (tx, ty) => tx >= 0 && ty >= 0 && tx < MW && ty < MH && GRID[ty * MW + tx] === 2;   // a pit dug into sand
  const wallRGB = f => 'rgb(' + (PA && PA.wall ? PA.wall : [121, 90, 70]).map(q => Math.round(q * f)).join(',') + ')';
  const dark = d => Math.pow(DEPTH_DARK, Math.max(0, d - 1));
  const wallBands = (x, oy, w, top, d, off) => {   // a wall from level `top` down to level d (off: its foot, in pixels below the ground line): one band per level, each the darkness of its level, so a wall
    // straight down from the ground to the third floor ends as dark as the step into that floor beside it (it used to be all the lightest)
    for (let a = top; a < d - 0.001;) { const b = Math.min(d, Math.floor(a + 1e-6) + 1), y0 = Math.round(a * U), y1 = b >= d ? off : Math.round(b * U); if (y1 > y0) { c.g.fillStyle = wallRGB(dark(Math.floor(a + 1e-6) + 1)); c.g.fillRect(x, oy + y0, w, y1 - y0); } a = b; }
  };
  const floorCol = d => { const F = PA ? PA.floors : [[151, 113, 88], [137, 102, 80]], b = F[Math.min(F.length - 1, Math.max(0, Math.ceil(d) - 1))], k = d > F.length ? Math.pow(DEPTH_DARK, d - F.length) : 1; return 'rgb(' + b.map(v => Math.round(v * k)).join(',') + ')'; };
  const piece = (name, d, flipX, flipY) => {   // a piece darkened for a depth (cached)
    const key = SS + name + '|' + d + '|' + (flipX ? 1 : 0) + (flipY ? 1 : 0); drawPits.cache = drawPits.cache || {}; if (drawPits.cache[key]) return drawPits.cache[key];
    const r = PA[name], o = mk(r[2], r[3]); o.g.save(); o.g.translate(flipX ? r[2] : 0, flipY ? r[3] : 0); o.g.scale(flipX ? -1 : 1, flipY ? -1 : 1); o.g.drawImage(A, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]); o.g.restore();
    const f = dark(d); if (f < 0.999) { const id = o.g.getImageData(0, 0, r[2], r[3]), q = id.data; for (let i = 0; i < q.length; i += 4) { q[i] *= f; q[i + 1] *= f; q[i + 2] *= f; } o.g.putImageData(id, 0, 0); }
    return drawPits.cache[key] = o;
  };
  const art = PA && A;
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) {
    const v = PIT[ty * MW + tx]; if (!v) continue; const ox = tx * TS, oy = ty * TS; use(sandT(tx, ty));
    if (!(v & 1)) {
      const d = v / 2, off = Math.round(d * U), va = pitV(tx, ty - 1), ra = (va & 1) && rampDir(tx, ty - 1); let dn = ra && ra[1] ? (va - 1) / 2 : pitZ(ox + 8, oy - 0.5);   // (under a north/south flight: the wall starts at the ground the flight's tile stands for)
      c.g.fillStyle = floorCol(d); c.g.fillRect(ox, oy + Math.min(off, Math.round(dn * U)), TS, TS + off - Math.min(off, Math.round(dn * U)));   // (from the top of the opening: the wall's ragged bottom shows floor, not the ground that was there)
      if (dn < d - 0.25) {   // the wall on the north side: one or two levels of strata (more: the deepest one repeated), drawn from the edge above down onto the floor
        wallBands(ox, oy, TS, dn, d, off);   // the back wall: plain earth, darker a level at a time going down (the ground's soft edge is laid over its top)
      }
      if (pitZ(ox + 8, oy + TS + 0.5) === 0) keep.push([ox, oy + TS, TS, off]);        // the ground to the south hides the bottom of the pit
    } else {
      const r = rampDir(tx, ty) || [1, 0], hi = (v - 1) / 2, lo = (v + 1) / 2;
      if (r[1]) {   // steps down to the south: the tile itself stays the ground above (at its own level); the flight is set into the wall just below it (drawn after all the tiles)
        if (hi > 0) { c.g.fillStyle = floorCol(hi); c.g.fillRect(ox, oy + Math.round(hi * U), TS, TS); }
        (drawPits.flights || (drawPits.flights = [])).push([ox, oy + TS + Math.round(hi * U), lo, SS]);
      } else for (let k = 0; k < TS; k++) {   // steps along x: the floor column by column, then the steps seen from the side
        const t = r[0] === 1 ? (k + 0.5) / TS : 1 - (k + 0.5) / TS, z = hi + t, off = Math.round(z * U);
        c.g.fillStyle = floorCol(lo); c.g.fillRect(ox + k, oy + off, 1, TS);
        const dn2 = pitZ(ox + k + 0.5, oy - 0.5); if (dn2 < z) { const f = dark(Math.ceil(z)); c.g.fillStyle = wallRGB(f); c.g.fillRect(ox + k, oy + Math.round(dn2 * U), 1, off - Math.round(dn2 * U)); }   // the wall beside the slope (the ground's soft edge, laid after, shapes its top)   // the wall beside the slope (its corners at the low end rounded off, like the dirt's edge)
        if (pitZ(ox + k + 0.5, oy + TS + 0.5) === 0) keep.push([ox + k, oy + TS, 1, off]);
      }
      if (!r[1] && art) { const st = piece('stairs_ew', lo, r[0] > 0, false), sy0 = oy + Math.round(lo * U), sh = TS; c.g.save(); c.g.beginPath(); c.g.rect(ox, oy + Math.round(hi * U), TS, TS + Math.round((lo - hi) * U)); c.g.clip(); c.g.drawImage(st, ox + Math.round((TS - st.width) / 2), sy0 + TS - st.height); c.g.restore(); }
      if (!r[1]) for (let k = 0; k < TS; k++) if (pitZ(ox + k + 0.5, oy + TS + 0.5) === 0) keep.push([ox + k, oy + TS, 1, U * 2]);   // (the steps' foot is hidden by the ground to the south, like the floor)   // (standing on the lower floor, kept inside the tile)
    }
  }
  for (let ty = 1; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) {   // the ground in front of a pit hides everything of it that reaches down onto it (a deep floor drawn low can reach past a shallower row in front, onto the ground two rows on)
    if (PIT[ty * MW + tx]) continue; let near = false; for (let r = 1; r <= 4 && !near; r++) if (pitV(tx, ty - r)) near = true;
    if (near) keep.push([tx * TS, ty * TS, TS, TS]);
  }
  if (keep.length) { c.g.save(); c.g.beginPath(); for (const r of keep) if (r[2] > 0 && r[3] > 0) c.g.rect(r[0], r[1], r[2], r[3]); c.g.clip(); c.g.drawImage(snap, 0, 0); c.g.restore(); }
  // (the ground put back over the pits, all at once)
  if (drawPits.flights) {   // the north/south flights, set into the wall right under the ground's edge
    for (const [fx, fy, lo, fs] of drawPits.flights) if (art) { use(fs); const st = piece('stairs_ns_short', lo, false, false); c.g.save(); c.g.beginPath(); c.g.rect(fx, fy, TS, st.height); c.g.clip(); c.g.drawImage(st, fx + Math.round((TS - st.width) / 2), fy); c.g.restore(); }
    drawPits.flights = null;
  }
  const pd = (x, y) => { const v = pitV(x, y); if (!(v & 1)) return v / 2; const r = rampDir(x, y); return r && r[1] ? (v - 1) / 2 : v / 2; };   // depth for the ground's edge: a north/south flight's tile counts as the ground above it
  if (art && PA.rim0) {   // where the higher ground ends in a rounded corner, the wall under it ends with it: the bit of wall past the curve takes the look of what is beside it
    let maxD = 0; for (let i = 0; i < PIT.length; i++) maxD = Math.max(maxD, PIT[i] / 2);
    use(false); const ext = drawPits.ext || (drawPits.ext = [PA.rimf0, PA.rimf1].map(R => { const t = mk(256, 16); t.g.drawImage(A, R[0], R[1], 256, 16, 0, 0, 256, 16); const d = t.g.getImageData(0, 0, 256, 16).data, e = {};   // per row: where the ground of a lone corner (one of the four) starts and ends
      for (const m of [1, 2, 4, 8]) { e[m] = []; for (let y = 0; y < 16; y++) { let lo = 16, hi = -1; for (let x = 0; x < 16; x++) if (d[(y * 256 + m * 16 + x) * 4 + 3]) { lo = Math.min(lo, x); hi = Math.max(hi, x); } e[m].push([lo, hi]); } } e[4] = e[1].slice().reverse(); e[8] = e[2].slice().reverse(); return e; }));   // (a lone corner below is the one above, mirrored: see the outline pass)
    let PXD = null; const px = (x, y) => { if (!PXD) PXD = c.g.getImageData(0, 0, c.width, c.height).data; const i = (y * c.width + x) * 4; return [PXD[i], PXD[i + 1], PXD[i + 2]]; };   // (the picture read once, not pixel by pixel: every read stalls a phone's graphics chip)
    for (let k = 0; k < maxD; k++) for (let j = 1; j <= MH; j++) for (let i = 1; i < MW; i++) {
      const t = [pd(i - 1, j - 1), pd(i, j - 1), pd(i - 1, j), pd(i, j)], g = t.map(v => v <= k), n = g.filter(Boolean).length;
      if (n !== 1) continue;   // one corner of higher ground (the other three deeper): a rounded corner of it, at a step's end
      { const qq = g.indexOf(true); use(sandT(i - 1 + (qq & 1), j - 1 + (qq >> 1))); }
      const X = i * 16 - 8, Y = j * 16 + Math.round(k * U), q = g.indexOf(true), left = q === 0 || q === 2, E = ext[k === 0 ? 0 : 1][1 << q];
      const across = left ? X + 10 : X + 5;   // a pixel column in the pit beside, clear of the outline
      if (q < 2) {   // ground on top: past its curve the wall under it rises to meet the curve, and fills the corner down to the floor
        const xb = left ? X + E[7][1] + 1 : X + E[7][0];   // where the wall below ends (the curve's foot)
        const wc = px(left ? xb - 1 : xb, Y + 1), wall = 'rgb(' + wc[0] + ',' + wc[1] + ',' + wc[2] + ')';
        for (let y = 0; y < 8; y++) {
          const yy = Y - 8 + y, a = left ? X + E[y][1] + 1 : X + 8, b = left ? X + 8 : X + E[y][0]; if (b <= a) continue;
          c.g.fillStyle = wall; c.g.fillRect(a, yy, b - a, 1);
        }
        const wh = Math.round((Math.min(...t.filter(v => v > k)) - k) * U);   // (as tall as the drop: more than one level where the ground meets a deeper floor directly)
        c.g.fillStyle = wall; if (left) c.g.fillRect(xb, Y, X + 8 - xb, wh); else c.g.fillRect(X + 8, Y, xb - X - 8, wh);   // and on down to the floor: the wall's end follows the curve all the way
      } else for (let y = 8; y < 16; y++) {   // ground below (south of a step's end): past its curve the pit beside shows
        const yy = Y - 8 + y, a = left ? X + E[y][1] + 1 : X + 8, b = left ? X + 8 : X + E[y][0]; if (b > a) { const pc = px(across, yy); c.g.fillStyle = 'rgb(' + pc[0] + ',' + pc[1] + ',' + pc[2] + ')'; c.g.fillRect(a, yy, b - a, 1); }   // (the pit's colour beside, stretched over: drawing the picture onto itself copies all of it every time)
      }
    }
  }
  if (art && PA.rim0) {   // the soft outline around each opening: at every corner where higher ground meets a deeper pit, the outline tile for that corner (the surface's set at the top, the next set further down, darkened deeper)
    let maxD = 0; for (let i = 0; i < PIT.length; i++) maxD = Math.max(maxD, PIT[i] / 2);
    for (let k = 0; k < maxD; k++) {
      const rim = (k === 0 ? 'rim0' : 'rim1'), dz = k === 0 ? 0 : k;
      for (let j = 0; j <= MH; j++) for (let i = 0; i <= MW; i++) {
        const t = [pd(i - 1, j - 1), pd(i, j - 1), pd(i - 1, j), pd(i, j)].map(q => q * 2); let m = 0, deep = false;
        let at = false; for (let q = 0; q < 4; q++) { if (t[q] / 2 <= k) { if (t[q] / 2 > k - 1) { at = true; m |= 1 << q; } else if (k === 0) m |= 1 << q; } else deep = true; }   // (a corner of higher ground still, past this level: not this level's ground, it is the wall there)
        if (!m || !deep || m === 15 || !at) continue;   // (only where the ground at this level is itself the edge: not up on the surface past the pit's south side)
        if (k > 0 && (t[2] / 2 <= k - 1 || t[3] / 2 <= k - 1)) continue;   // (higher ground in front, to the south: it hides this level's edge, so none of it is laid over that ground)
        use(sandT(i - 1, j - 1) + sandT(i, j - 1) + sandT(i - 1, j) + sandT(i, j) >= 2);
        const X = i * 16 - 8, Y = j * 16 - 8 + Math.round(k * U), T = drawPits.tmp || (drawPits.tmp = mk(16, 16)), tg = T.g;   // the higher ground in the tile's soft shape (the ground as it was at the top, the floor of that level further down), then its outline
        tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, 16, 16);
        if (k === 0) tg.drawImage(snap, X, Y, 16, 16, 0, 0, 16, 16); else { tg.fillStyle = floorCol(k); tg.fillRect(0, 0, 16, 16); }
        const fl = m === 4 || m === 8, cm = fl ? m >> 2 : m;   // a lone corner of ground below a step's end: the rounded corner above, mirrored (so both ends of the step round off alike)
        tg.globalCompositeOperation = 'destination-in'; tg.drawImage(piece(k === 0 ? 'rimf0' : 'rimf1', 0, false, fl), cm * 16, 0, 16, 16, 0, 0, 16, 16);
        tg.globalCompositeOperation = 'source-over'; tg.drawImage(piece(rim, dz, false, fl), cm * 16, 0, 16, 16, 0, 0, 16, 16);
        if (k === 0) c.g.drawImage(T, X, Y);
        else {   // (a level down in the pit: kept to the pit's own cells, never out onto the ground around it)
          c.g.save(); c.g.beginPath(); for (let cy = Math.floor(Y / 16); cy <= Math.floor((Y + 15) / 16); cy++) for (let cx = Math.floor(X / 16); cx <= Math.floor((X + 15) / 16); cx++) if (pitV(cx, cy)) c.g.rect(cx * 16, cy * 16, 16, 16);
          c.g.clip(); c.g.drawImage(T, X, Y); c.g.restore();
        }
      }
    }
  }
}
const DEPTH_DARK = 0.86;   // each level further down is this much darker (floors past the two drawn, walls, steps)
function museumLayout(room) {   // the museum room from a floor plan: room.floor is rows of 0/1 per 32px marble block, room.exits are the corridor blocks. Walls, frame, corners, floor edges and the exit corridor are picked automatically from the tiles drawn in the template (tileset.json tmpl, see tools/museum_interior_export.py)
  const T = ASSET.mTiles.tmpl.grid, bw = clamp(room.w | 0, 2, 60), bh = clamp(room.h | 0, 2, 60), cols = 2 * bw + 8, rows = 2 * bh + 8;
  const fl = []; for (let y = 0; y < bh; y++) fl.push(((room.floor && room.floor[y]) || '1'.repeat(bw)).padEnd(bw, '0'));
  const fb = (x, y) => x >= 0 && y >= 0 && x < bw && y < bh && fl[y][x] === '1';
  const F = (cx, cy) => cx >= 3 && cy >= 5 && fb((cx - 3) >> 1, (cy - 5) >> 1);
  const K = (cx, cy) => { if (F(cx, cy)) return 0; for (let k = 1; k <= 5; k++) if (F(cx, cy + k)) return k; return 0; };   // a wall cell: how far below it the floor starts (1 to 5) = which row of the back wall it is
  const out = [];
  for (let cy = 0; cy < rows; cy++) {
    const row = [];
    for (let cx = 0; cx < cols; cx++) {
      let id = 1;
      if (F(cx, cy)) {
        const bx = (cx - 3) >> 1, by = (cy - 5) >> 1, qx = (cx - 3) & 1, qy = (cy - 5) & 1, L = !fb(bx - 1, by), R = !fb(bx + 1, by), Tt = !fb(bx, by - 1), Bt = !fb(bx, by + 1);
        const tc = L ? 3 + qx : R ? 25 + qx : 5 + 2 * Math.floor(hash2(bx, by, 7) * 10) + qx, B = hash2(bx, by, 9) < 0.5;
        const tr = Tt ? (qy ? 6 : 5) : Bt ? 15 + qy : B ? 7 + qy : (qy ? 6 : 9);
        id = T[tr][tc];
      } else {
        const k = K(cx, cy);
        if (k) { const kl = K(cx - 1, cy) !== k, kr = K(cx + 1, cy) !== k; id = T[5 - k][kl ? 3 : kr ? 26 : 4]; }
        else if (F(cx, cy - 1)) id = !F(cx - 1, cy - 1) ? T[17][3] : !F(cx + 1, cy - 1) ? T[17][26] : T[17][4];
        else if (F(cx + 1, cy - 1) && !F(cx + 1, cy)) id = T[17][2];
        else if (F(cx - 1, cy - 1) && !F(cx - 1, cy)) id = T[17][27];
        else if (F(cx + 1, cy) || K(cx + 1, cy)) id = K(cx + 1, cy) ? (K(cx + 1, cy) === 5 ? T[0][2] : T[1][2]) : (!F(cx + 1, cy + 1) ? T[16][2] : T[5][2]);
        else if (F(cx - 1, cy) || K(cx - 1, cy)) id = K(cx - 1, cy) ? (K(cx - 1, cy) === 5 ? T[0][27] : T[1][27]) : (!F(cx - 1, cy + 1) ? T[16][27] : T[5][27]);
      }
      row.push(id);
    }
    out.push(row);
  }
  const exits = (room.exits && room.exits.length ? room.exits : [{ x: bw, y: bh - 2 }]).filter(e => e.x >= 1 && e.x <= bw && e.y >= 0 && e.y < bh).slice(0, 1), ex = [];
  for (const e of exits) {   // the exit corridor: its walls, frame and the floor beside it, stamped from the template
    const cc = 3 + 2 * e.x, cr = 5 + 2 * e.y;
    for (let dr = 0; dr < 8; dr++) for (let dc = 0; dc < 3; dc++) { const x = cc - 1 + dc, y = cr - 4 + dr; if (x >= 0 && y >= 0 && x < cols && y < rows) out[y][x] = T[9 + dr][26 + dc]; }
    ex.push({ x: cc * 16 + 30, y: cr * 16 + 28, sx: cc * 16 + 8 });
  }
  const e0 = ex[0] || { x: 3 * 16 + 30, y: 5 * 16 + 28, sx: 3 * 16 + 8 };
  return { w: bw, h: bh, cols, rows, tiles: out.map(r => r.map(v => String.fromCharCode(48 + v)).join('')), floor: fl, exits, exitPos: ex, spawn: { x: e0.sx, y: e0.y } };
}
function loadMap(map) {
  if (map.theme === 'museum' && map.room && ASSET.mTiles && ASSET.mTiles.tmpl) {   // a room built in the editor is rebuilt from its floor plan, so it always matches the current tile set (the museum as drawn is a plain tile map)
    const R = museumLayout(map.room); map.room = { w: R.w, h: R.h, floor: R.floor.map(r => r), exits: R.exits }; map.w = R.cols; map.h = R.rows; map.tiles = R.tiles; map.spawn = R.spawn;
    map.objects = (map.objects || []).filter(o => o.k !== 'mexit').concat(R.exitPos.map(e => ({ k: 'mexit', x: e.x, y: e.y, to: 'island' })));
  }
  setMapSize(map.w || 64, map.h || 64); GRID = new Uint8Array(MW * MH);
  const museum = map.theme === 'museum' && ASSET.mTiles; MGRID = museum ? new Uint16Array(MW * MH) : null; const walk = museum ? new Set(ASSET.mTiles.walk) : null;
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) { const id = map.tiles[ty].charCodeAt(tx) - 48; if (museum) { MGRID[ty * MW + tx] = id; GRID[ty * MW + tx] = walk.has(id) ? 5 : 0; } else GRID[ty * MW + tx] = Math.min(6, Math.max(0, id)); }   // the museum's tiles are ids into its own tile set; the game only needs to know floor (walkable) from everything else
  MAPDATA = map; W.theme = map.theme || 'day';   // (the distances and wading depth are worked out once everything is read in: rebuildAll)
  if (!map.structs) map.structs = map.pier ? [{ t: 'pier', x0: map.pier.x0, y0: map.pier.y0, x1: map.pier.x1, y1: map.pier.y1, style: 0, rails: false, posts: true }] : [];
  map.pier = null;
  if (Array.isArray(map.deck) && map.deck.length === MH && map.deck.every(r => typeof r === 'string' && r.length === MW)) for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const v = map.deck[y].charCodeAt(x) - 48; DECK[y * MW + x] = v >= 0 && v <= 7 ? v : 0; }
  for (const q of map.structs) { const id = (q.style | 0) % 3 + 1 + (q.rails ? 3 : 0); for (let y = q.y0; y < q.y1; y++) for (let x = q.x0; x < q.x1; x++) if (x >= 0 && y >= 0 && x < MW && y < MH) DECK[y * MW + x] = id; } // old pier / bridge rectangles become deck tiles
  map.structs = [];
  if (Array.isArray(map.site) && map.site.length === MH && map.site.every(r => typeof r === 'string' && r.length === MW)) for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) SITE[y * MW + x] = FEATURES.sites || EDIT ? Math.min(4, Math.max(0, map.site[y].charCodeAt(x) - 48)) : 0;
  if (Array.isArray(map.wade) && map.wade.length === MH && map.wade.every(r => typeof r === 'string' && r.length === MW)) { for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) WADE[y * MW + x] = map.wade[y].charCodeAt(x) === 49 ? 1 : 0; }
  else for (let i = 0; i < GRID.length; i++) WADE[i] = GRID[i] === 1 || GRID[i] === 6 ? 1 : 0;   // (a map from before the wading layer: wade where it was shallow)
  ZONES = Array.isArray(map.zones) ? map.zones.filter(z => z && typeof z.n === 'string').slice(0, ZONE_MAX).map(z => ({ id: String(z.id || z.n), n: z.n, col: z.col || '#ff00ff', tier: zoneTierOf(z), lvl: z.lvl | 0, items: Array.isArray(z.items) ? z.items.filter(i => typeof i === 'string') : [] })) : newZones();
  if (Array.isArray(map.zone) && map.zone.length === MH && map.zone.every(r => typeof r === 'string' && r.length === MW)) for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const v = map.zone[y].charCodeAt(x) - 48; ZONE[y * MW + x] = v > 0 && v <= ZONES.length ? v : 0; }
  if (Array.isArray(map.pit) && map.pit.length === MH && map.pit.every(r => typeof r === 'string' && r.length === MW)) for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) PIT[y * MW + x] = Math.min(8, Math.max(0, map.pit[y].charCodeAt(x) - 48));
  if (Array.isArray(map.cliff) && map.cliff.length === MH && map.cliff.every(r => typeof r === 'string' && r.length === MW)) for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const v = Math.max(0, map.cliff[y].charCodeAt(x) - 48), cv = map.cliffv | 0; CLIFF[y * MW + x] = Math.min(CLIFF_MAX, !v || cv >= 3 ? v : cv === 2 ? [0, 1, 3, 5][Math.min(3, v)] : [0, 3, 5][Math.min(2, v)]); }   // (older maps: a 24 px level is floor 3, the half level floor 1)
  W.spawn = { x: map.spawn.x, y: map.spawn.y };
  rebuildAll(); computeShore(); if (!EDIT) clearOverlaps();
}
function clearOverlaps() {   // (12 Dec) a last sweep once everything is built: no plant or stone over a bridge, a dig site's rope or a cliff's face
  const small = o => ['decor', 'rock', 'patch'].includes(o.k) && o.spr, R = o => [o.x - (o.spr.ax | 0), o.y - (o.spr.ay | 0), o.spr.width, o.spr.height], hit = (a, r) => a[0] < r[0] + r[2] && a[0] + a[2] > r[0] && a[1] < r[1] + r[3] && a[1] + a[3] > r[1];
  const rects = W.objs.filter(o => (o.k === 'rope' || o.k === 'cliffrun' || o.k === 'sign') && o.spr).map(R);
  for (const b of (typeof BRIDGES !== 'undefined' ? BRIDGES : [])) rects.push([b.x0 - 4, b.y0 - 22, b.x1 - b.x0 + 8, b.y1 - b.y0 + 26]);   // (a bridge: its deck and the rail standing up behind it)
  const gone = new Set(W.objs.filter(o => small(o) && rects.some(r => hit(R(o), r))));
  if (gone.size) { W.objs = W.objs.filter(o => !gone.has(o)); W.solids = W.solids.filter(o => !gone.has(o) && !gone.has(o.owner)); }
}
function initWorld(map) { loadMap(map); }

// ---- collision --------------------------------------------------------------------------------------
let MSOL = null;
function museumSolidPix(x, y) {   // the museum's walls and frame are solid where they are painted: the dark frame inside a floor tile at the room's edge is not floor
  if (!MSOL) { const A = ASSET.img.museum_tiles, c = mk(A.width, A.height); c.g.drawImage(A, 0, 0); MSOL = { d: c.g.getImageData(0, 0, A.width, A.height).data, w: A.width, cache: {} }; }
  const ps = MAPDATA && MAPDATA.passages; if (ps) for (const q of ps) if (x >= q[0] && x < q[2] && y >= q[1] && y < q[3]) return false;   // a doorway through a wall's dark edge
  const tx = Math.floor(x / 16), ty = Math.floor(y / 16); if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return true; const id = MGRID[ty * MW + tx];
  const sx = (id & 15) * 16 + (Math.floor(x) & 15), sy = (id >> 4) * 16 + (Math.floor(y) & 15), i = (sy * MSOL.w + sx) * 4, d = MSOL.d;
  return d[i + 3] < 10 || 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2] < 100;   // (dark slate frame and void; the carpets are lighter)
}
// A wall between two rooms, seen from the south (maps/museum.json 'walls'): its dark top is the top of a wall whose face runs down to the south room's floor. The north room's
// floor goes on behind that face down to the wall's foot, so from the north you walk on behind the wall (it is drawn over you: see wallOccluders) until the foot, which is
// solid except under the arch. No collider sits on the dark top.
const wallZone = (px, py) => { const L = MAPDATA && MAPDATA.walls; if (L) for (const z of L) if (px >= z.x0 && px < z.x1 && py >= z.top && py < z.f1) return z; return null; };
const wallZoneBlocks = (z, px, py) => py < z.f0 ? !(px >= z.open[0] && px < z.open[1]) : !(px >= z.door[0] && px < z.door[1]);
const ROPE_LINE = { tl: [2, -1, 30, -17], t: [2, -1, 30, -1], tr: [2, -17, 30, -1], l: [14, -18, 14, -1], r: [1, -18, 1, -1], bl: [2, -17, 30, -1], b: [2, -1, 30, -1], br: [2, -1, 30, -17], short: [2, -1, 14, -1] };   // each rope piece's two posts' feet (from its cell's bottom left)
function ropeSolids(s, o) {   // a rope barrier: solid along the line from post to post, for anyone up on the ground (not down in the dig site it rings)
  const L = ROPE_LINE[s.v || 't']; if (!L) return; const dx = L[2] - L[0], dy = L[3] - L[1], n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 3));
  for (let i = 0; i <= n; i++) W.solids.push({ k: 'ropebit', rope: true, x: o.x, y: o.y, box: [L[0] + Math.round(dx * i / n) - 2, L[1] + Math.round(dy * i / n) - 2, 4, 3], owner: o });
}
let ROPE_IN = false;   // set by moveEnt: whoever is moving is down in a dig site, where the ropes round its rim are no bother
function footD(x0, y0, x1, y1, px, py) { return Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(y0 - py, 0, py - y1)); }   // (13 Dec) how far your feet are from a thing's footprint (0 inside it): to use things from any side
function bankStop(e, nx, ny) {   // (13 Dec) off grass you can't step into the water (from sand or dirt you can wade in). Out of the water onto grass is fine
  const wet = (x, y) => { const t = typeAt(x, y); return t === 0 || t === 1 || t === 6; }, t0 = typeAt(e.x, e.y), ci = Math.floor(e.y / TS) * MW + Math.floor(e.x / TS), onDock = DECK[ci] === 8; if ((t0 !== 3 && !onDock) || wet(e.x, e.y)) return false;   /* (13 Dec: nor off the dock) */   /* (only grass: sand and dirt lead into the water, as in the wetlands) */
  const n = (x, y) => wet(x - 3, y) + wet(x + 3, y) + wet(x - 3, y - 3) + wet(x + 3, y - 3);
  return n(nx, ny) > n(e.x, e.y);   // (14 Dec) only a step further INTO the water is stopped: standing on grass with your feet already touching the water (where grass, dirt and water meet in the wetlands) you could not move at all
}
function blockedAt(x, y, hw = 3, hh = 3, wade = false) {   // wade: you can walk into the shallows (deep water still stops everyone); 'stone': a kicked stone ignores water and ledges (the caller deals with falling in)   // hw/hh: half width and height of the thing being moved (you by default; small stones pass their own)
  if (x < 10 || y < 10 || x > PW - 10 || y > PH - 10) return true;
  const free = collFree(x, y);   // (a free area painted in the editor: the ground and the museum's walls don't stop you there)
  if (!free) {
  if (CLIFF_GH && wade !== 'stone' && cliffH(x, y, hw, hh) !== 0) return true;   // (under a raised plateau: its rock)
  let zmin = 99, zmax = -1;
  for (const o of [[-hw, 0], [hw, 0], [-hw, -hh], [hw, -hh]]) { const wz = wallZone(x + o[0], y + o[1]); if (wz) { if (wade !== 'stone' && wallZoneBlocks(wz, x + o[0], y + o[1])) return true; continue; } const t = stairsAt(x + o[0], y + o[1]) ? 5 : typeAt(x + o[0], y + o[1]); if (wade !== 'stone' && (t === 0 || t === 1 || t === 6) && (!wade || !wadeAt(x + o[0], y + o[1]))) return true; const z = pitZ(x + o[0], y + o[1]); if (z < zmin) zmin = z; if (z > zmax) zmax = z; }
  if (wade !== 'stone' && zmax - zmin > 0.55) return true;   // a step in the ground (the wall of a pit) can't be walked over; ramps rise gently enough
  if (MGRID && wade !== 'stone') for (const o of [[-hw, 2], [hw, 2], [-hw, -hh], [hw, -hh]]) { const px = x + o[0], py = y + o[1]; const wz = wallZone(px, py); if (wz) { if (wallZoneBlocks(wz, px, py)) return true; continue; } if (!stairsAt(px, py) && museumSolidPix(px, py)) return true; }
  }
  const x0 = x - hw, x1 = x + hw, y0 = y - hh, y1 = y;
  for (const o of W.solids) {
    const bx = o.x + o.box[0], by = o.y + o.box[1]; if (x < bx - 16 || x > bx + o.box[2] + 16 || y < by - 16 || y > by + o.box[3] + 16) continue;   // only the solids near you (judged by their own edges, so a wide building is not skipped)
    if (o.owner && o.owner.gate && o.owner.open > 0.5) continue;   // (a fence gate standing open)
    if (o.rope && (ROPE_IN || pitZ(x, y) > 0.05)) continue;   // (a rope: only from up on the ground)
    if (x1 > bx && x0 < bx + o.box[2] && y1 > by && y0 < by + o.box[3] && (!o.shape || collShapeHit(o, x0, y0, x1, y1))) return true;   // (a round or lassoed collider: js/collide.js)
  }
  return false;
}
const wetT = t => t === 0 || t === 1;
const BANK_N = 10;   // px: how far your feet stay from a grass bank to your north
function cliffStep(e, nx, ny) {   // grass that meets open water is a little cliff: you can not step from it into the water, or climb up onto it from the water (from sand you can wade in)
  if (MGRID) return false; const a = typeAt(e.x, e.y);
  if (wetT(a)) e.wm = true; else if (a !== 3) e.wm = false; else if (e.wm == null || (e.wm && ![-3, 0, 3].some(ox => wetT(typeAt(e.x + ox, e.y - 6))))) e.wm = false;   // (on grass you only count as wading right at the foot of a bank to your south, with the water just behind you)   // in the water or up on the grass: remembered, since wading up to a bank your feet can be on its edge
  if (e.wm) { const reach = Math.max(BANK_N, Math.round((e.sub || 0) * WADE_MAX) + 4), pen = (x, y) => { let n = 0; for (const ox of [-3, 3]) { if (typeAt(x + ox, y) === 3) continue; for (let oy = -5; oy >= -reach; oy -= 3) if (typeAt(x + ox, y + oy) === 3) n++; } return n; }, side = (x, y) => [-3, -1, 1, 3].filter(ox => typeAt(x + ox, y) === 3).length; if (nx !== e.x && ny === e.y && side(nx, ny) > side(e.x, e.y)) return true; const p1 = pen(nx, ny); return p1 > 0 && p1 >= pen(e.x, e.y); }   // (10 Dec: a bank to your east or west only stops you going further into it, so you can walk along it: it used to count as a bank to the north, and you got stuck against it)   // (to the north you stop with the waterline on you just short of the bank, so what is under the water isn't drawn over the grass)   // (a step that gets you less far in is always fine: you can't get stuck)   // from the water: you stop short of a bank to the north (its lip hangs over the water), and walk a little way in under one to the south (it is drawn over your legs)
  if (a === 3) { const wet = (x, y) => [[-3, 0], [3, 0], [-3, -3], [3, -3]].filter(([ox, oy]) => wetT(typeAt(x + ox, y + oy))).length, w1 = wet(nx, ny); if (w1 && w1 > wet(e.x, e.y)) return true; }   // (10 Dec: only a step further into the water is stopped: standing with the water already at your corners you could not move at all)
  return false;
}
const onRamp = (x, y) => W.zones.some(z => z.e0 !== z.e1 && x >= z.x0 && x <= z.x1 && y >= z.y0 - 3 && y <= z.y1 + 3);   // standing on a stair
function zoneAt(x, y, cur, slack) {   // raised ground (cliff tops and their stairs): the height you would stand at here, coming from height `cur`; null = you can't step there. slack: a stair's band is this much wider (once you are on it)
  let best = null, ramp = null; slack = slack || 0;   // (on a stair, it wins over the flat top it overlaps, so you climb as you walk across it)
  for (const z of W.zones) if (x >= z.x0 && x <= z.x1) { const e = z.e0 === z.e1 ? z.e0 : z.ay ? z.e0 + (z.e1 - z.e0) * clamp((y - z.y0) / (z.y1 - z.y0), 0, 1) : z.e0 + (z.e1 - z.e0) * clamp((x - z.x0) / (z.x1 - z.x0), 0, 1), yy = y, sl = z.e0 === z.e1 ? 0 : 3;   /* (a stair's band has a little room to spare, to get on and off) */ if (yy < z.y0 - sl || yy > z.y1 + sl) continue; if (z.holes.some(h => x >= h[0] && x <= h[2] && y >= h[1] && y <= h[3])) continue;   // (a stair: its band is where you are drawn)
    if (z.e0 !== z.e1) { if (Math.abs(e - cur) <= 3.5 && (ramp == null || Math.abs(e - cur) < Math.abs(ramp - cur))) ramp = e; } else if (best == null || Math.abs(e - cur) < Math.abs(best - cur)) best = e; }
  return ramp != null ? ramp : best;
}
function moveEnt(e, dx, dy) {
  let moved = false; ROPE_IN = pitZ(e.x, e.y) > 0.05;
  if (e === ME && ((W.zones && W.zones.length) || CLIFF_GH)) {   // where there are cliffs: up on one you walk only on its top and its stairs; on the ground, as usual (its sides are solid)
    const sl = 0;
    if (CLIFF_GH) {   // your height always matches where you stand (on a stair: its slope; elsewhere on painted ground: its level), so you can't get caught between the two
      const q = W.zones.find(z => z.grid && e.x >= z.x0 && e.x <= z.x1 && e.y >= z.y0 && e.y <= z.y1), cur = ME.elevZ || 0;
      if (q) { const re = q.e0 + (q.e1 - q.e0) * clamp((e.x - q.x0) / (q.x1 - q.x0), 0, 1); if (Math.abs(cur - re) > 3.5) ME.elevZ = re; }
      else if (!W.zones.some(z => !z.grid)) { const gl = cliffH(e.x, e.y, 3, 3); if (gl != null && Math.abs(cur - CLIFF_HT[gl]) > 3.5) ME.elevZ = CLIFF_HT[gl]; }
    }
    const can = (nx, ny) => { const cur = ME.elevZ || 0, z = zoneAt(nx, ny, cur, sl), gl = CLIFF_GH ? cliffH(nx, ny, 3, 3) : 0;
      let g = gl == null ? null : gl > 0 ? (liftBlocked(nx, ny, gl) ? null : CLIFF_HT[gl]) : cur < 3.5 && !blockedAt(nx, ny, 3, 3, true) && !cliffStep(e, nx, ny) ? 0 : null;   // (the ground, or a painted plateau's top: one level all under your feet)
      if (g != null && CLIFF_GH) for (const q of W.zones) if (q.grid && nx >= q.x0 - 3 && nx <= q.x1 + 3 && ny >= q.y0 + 2 && ny <= q.y1 && Math.abs(g - (q.e0 + (q.e1 - q.e0) * clamp((nx - q.x0) / (q.x1 - q.x0), 0, 1))) > 3.5) g = null;   // (a stair is in the way)
      if (CLIFF_GH) {   // a painted cliff's stair: you get on it only at its ends (not through its side), and on it its slope wins over the ground under it
        const tz = W.zones.find(q => q.grid && nx >= q.x0 && nx <= q.x1 && ny >= q.y0 && ny <= q.y1), cz = W.zones.find(q => q.grid && e.x >= q.x0 - 1 && e.x <= q.x1 + 1 && e.y >= q.y0 - 1 && e.y <= q.y1 + 1);
        if (tz && (!cz || tz.grp !== cz.grp) && nx > tz.x0 + 4 && nx < tz.x1 - 4) return null;
        const inPic = (x, y) => W.zones.some(q => q.grid && q.ax0 != null && Math.abs(cur - q.lo) < 0.5 && !(x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1) && x >= q.ax0 - 1 && x <= q.ax1 + 1 && y >= q.atop - 2 && y <= q.y1 && !(q.west ? x <= q.x0 + 4 : x >= q.x1 - 4));
        if (inPic(nx, ny) && !inPic(e.x, e.y)) return null;   // (a stair's picture is solid from below, but for its foot and its band; already inside it somehow, you can walk out)
        if (z != null && cliffStairAt(nx, ny) && onRamp(nx, ny) && Math.abs(z - cur) <= 3.5) return z;
      }   // (on a painted cliff's stair, its slope wins over the ground it stands on)
      const c = [z, g].filter(v => v != null && Math.abs(v - cur) <= 3.5).sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur))[0]; return c == null ? null : c; };
    const step = (nx, ny) => { if ((typeof gateStop === 'function' && gateStop(e, nx, ny)) || bankStop(e, nx, ny)) return false; const c = can(nx, ny); if (c == null) return false; ME.elevZ = c; e.x = nx; e.y = ny; return true; };
    if (dx && step(e.x + dx, e.y)) moved = true; if (dy && step(e.x, e.y + dy)) moved = true; return moved;
  }
  const wd = e === ME, shut = (x, y) => (typeof gateStop === 'function' && gateStop(e, x, y)) || bankStop(e, x, y);   // (a zone shut behind its gate: js/gates.js)
  if (dx && !blockedAt(e.x + dx, e.y, 3, 3, wd) && !cliffStep(e, e.x + dx, e.y) && !shut(e.x + dx, e.y)) { e.x += dx; moved = true; }
  if (dy && !blockedAt(e.x, e.y + dy, 3, 3, wd) && !cliffStep(e, e.x, e.y + dy) && !shut(e.x, e.y + dy)) { e.y += dy; moved = true; }
  return moved;
}
function distToBox(x, y, o) {
  const bx = o.x + o.box[0], by = o.y + o.box[1], cx = clamp(x, bx, bx + o.box[2]), cy = clamp(y, by, by + o.box[3]);
  return Math.hypot(x - cx, y - cy);
}

// (14 Dec) The wetlands' mud: its dirt drawn darker and a little cooler, wet, fading in over a few tiles across the zone's edge so there is no line.
// Only the dirt's own pixels (brown: red well over green and blue) are touched: the grass, the sand and the water stay as they are.
const WET_MUD = { zone: 'wetlands', fade: 3, k: [0.78, 0.8, 0.86] };
function wetlandShade(c) {
  if (W.theme !== 'day' && W.theme !== undefined && W.theme !== 'island') { if (W.theme === 'museum' || W.theme === 'cave') return; }
  const zi = typeof ZONES !== 'undefined' ? ZONES.findIndex(z => z.id === WET_MUD.zone) + 1 : 0; if (!zi) return;
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let i = 0; i < ZONE.length; i++) if (ZONE[i] === zi) { const x = i % MW, y = (i / MW) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return; const F = WET_MUD.fade; x0 = Math.max(0, x0 - F - 1); y0 = Math.max(0, y0 - F - 1); x1 = Math.min(MW - 1, x1 + F + 1); y1 = Math.min(MH - 1, y1 + F + 1);
  const tw = x1 - x0 + 1, th = y1 - y0 + 1; let a = new Float32Array(tw * th);
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) a[y * tw + x] = ZONE[(y + y0) * MW + x + x0] === zi ? 1 : 0;
  for (let pass = 0; pass < 2; pass++) {   // soft at the edge: a box blur, across then down, twice
    const b = new Float32Array(tw * th), R2 = Math.ceil(F / 2);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { let s = 0, n = 0; for (let k = -R2; k <= R2; k++) { const xx = x + k; if (xx >= 0 && xx < tw) { s += a[y * tw + xx]; n++; } } b[y * tw + x] = s / n; }
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { let s = 0, n = 0; for (let k = -R2; k <= R2; k++) { const yy = y + k; if (yy >= 0 && yy < th) { s += b[yy * tw + x]; n++; } } a[y * tw + x] = s / n; }
  }
  const PX = x0 * TS, PY = y0 * TS, W2 = Math.min(PW - PX, tw * TS), H2 = Math.min(PH - PY, th * TS), id = c.g.getImageData(PX, PY, W2, H2), d = id.data, K = WET_MUD.k;
  const at = (px, py) => { const fx = px / TS - 0.5, fy = py / TS - 0.5, ix = Math.max(0, Math.min(tw - 2, Math.floor(fx))), iy = Math.max(0, Math.min(th - 2, Math.floor(fy))), u = clamp(fx - ix, 0, 1), v = clamp(fy - iy, 0, 1);
    return (a[iy * tw + ix] * (1 - u) + a[iy * tw + ix + 1] * u) * (1 - v) + (a[(iy + 1) * tw + ix] * (1 - u) + a[(iy + 1) * tw + ix + 1] * u) * v; };   // (smooth between tile centres)
  for (let py = 0; py < H2; py++) for (let px = 0; px < W2; px++) { const i = (py * W2 + px) * 4, r = d[i], gg = d[i + 1], bb = d[i + 2]; if (d[i + 3] < 200 || !(r - gg > 22 && r - bb > 40)) continue;
    const f = at(px, py); if (f < 0.02) continue; d[i] = r * (1 - (1 - K[0]) * f); d[i + 1] = gg * (1 - (1 - K[1]) * f); d[i + 2] = bb * (1 - (1 - K[2]) * f); }
  c.g.putImageData(id, PX, PY);
}

// (14 Dec) The bits lying about (tools/src/Small_objects.aseprite, tools/ground_export.py): dirt clumps scattered over the dirt, pottery shards and
// bone fragments round the dig zones, and the diggers' bucket, trowel and crate mostly down in the trenches (at the floor's depth), the odd one up by
// the edge. Drawn into the ground picture, one decision per tile (so painting one tile never reshuffles the rest), like the grass tufts.
function groundBits(c) {
  const im = ASSET.img.ground, G = ASSET.ground; if (!im || !G || W.theme === 'museum' || W.theme === 'cave') return;
  const at = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH ? y * MW + x : -1, dirt = (x, y) => { const i = at(x, y); return i >= 0 && GRID[i] === 4 && !PIT[i] && !DECK[i]; };
  const pitFloor = (x, y) => { const i = at(x, y); return i >= 0 && PIT[i] > 0 && !(PIT[i] & 1); };
  const put = (r, tx, ty, seed, dy, flip) => { const x = tx * TS + Math.floor(hash2(tx, ty, seed) * Math.max(1, TS - r[2])), y = ty * TS + Math.floor(hash2(tx, ty, seed + 1) * Math.max(1, TS - r[3])) + (dy || 0);
    if (flip) { c.g.save(); c.g.translate(x + r[2], y); c.g.scale(-1, 1); c.g.drawImage(im, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]); c.g.restore(); } else c.g.drawImage(im, r[0], r[1], r[2], r[3], x, y, r[2], r[3]); };
  const pick = (L, tx, ty, s) => L[Math.floor(hash2(tx, ty, s) * L.length) % L.length];
  const tools = [...(G.bucket || []), ...(G.trowel || [])], bits = [...(G.shard || []), ...(G.bone || [])];   /* (15 Dec) no dirt clumps or crates: a few tools, and shards and bones here and there */
  const open = (x, y, T) => { const k = at(x, y); return k >= 0 && GRID[k] === T && !PIT[k] && !DECK[k]; };
  for (let ty = 1; ty < MH - 1; ty++) for (let tx = 1; tx < MW - 1; tx++) {
    const i = ty * MW + tx, inZone = ZONE[i] > 0 || SITE[i] > 0, h = hash2(tx, ty, 861);
    if (pitFloor(tx, ty)) {   /* down in a trench: its floor stands lower (the pit's depth), and not in the front row the wall in front hides. (15 Dec) far fewer tools */
      if (!pitFloor(tx, ty + 1)) continue; const dy = Math.round(pitZ((tx + 0.5) * TS, (ty + 0.5) * TS) * PIT_U);
      if (h < 0.006 && tools.length) put(pick(tools, tx, ty, 862), tx, ty, 863, dy, hash2(tx, ty, 864) < 0.5);
      else if (h < 0.04 && bits.length) put(pick(bits, tx, ty, 865), tx, ty, 866, dy, hash2(tx, ty, 867) < 0.5);
      continue; }
    const T = GRID[i]; if (T !== 2 && T !== 3 && T !== 4) continue;   /* (15 Dec) out on the grass, the sand and the dig zones' dirt; hardly any on the town's dirt paths */
    if (!open(tx, ty, T) || !open(tx - 1, ty, T) || !open(tx + 1, ty, T) || !open(tx, ty - 1, T) || !open(tx, ty + 1, T)) continue;   /* (away from edges) */
    const p = T === 4 ? (inZone ? 0.02 : 0.0015) : (inZone ? 0.013 : 0.0065);   /* (15 Dec: a few more shards and bones) */
    if (h < (inZone ? 0.002 : T === 4 ? 0 : 0.0012) && tools.length) put(pick(tools, tx, ty, 871), tx, ty, 872, 0, hash2(tx, ty, 873) < 0.5);   /* the odd tool left lying about: in a dig zone, or out on the grass and sand (15 Dec), never on the town's paths */
    else if (h < p && bits.length) put(pick(bits, tx, ty, 874), tx, ty, 875, 0, hash2(tx, ty, 876) < 0.5);
  }
}
