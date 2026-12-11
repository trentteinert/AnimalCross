'use strict';
// Modular cliffs: raised ground painted in the editor, cell by cell where its top is drawn (CLIFF in world.js: 0 = the ground, 1 = the half level,
// 1 to 5 = floors 1 to 5, each 8 px higher; CLIFF_HT is how high each stands). The tops are tiled like the ground (cliffRow): the grass tile set, and
// where a top has a south edge the drawn floor for that drop (tools/src/Cliff_levels.aseprite). Each row of a top is its own thing to draw, so you pass
// behind it or in front of it, and up on a level you are drawn over everything of your level and lower.
const CLIFF_HT = [0, 8, 16, 24, 32, 40], CLIFF_DY = [0, 8, 0, 8, 0, 8], CLIFF_MAX = 5;   // pixels above the ground of each floor (tools/src/Cliff_levels.aseprite: each floor's face is 8 px taller);
// an odd floor is drawn 8 px below its cells, so every face ends on a cell line and faces side by side line up
let CLIFF_GH = null, CLIFF_GHH = 0;   // the level of the ground at every ground position: per 16 px column, per pixel row
const cliffLv = (tx, ty) => tx < 0 || ty < 0 || tx >= MW || ty >= MH ? 0 : CLIFF[ty * MW + tx];

// A cell stands CLIFF_HT of its value pixels lower on the ground than it is drawn; where cells overlap that way the higher one wins (it is a plateau in front),
// and the strip hidden behind a plateau keeps the level of the ground just north of it.
function cliffGround() {
  let any = false; for (let i = 0; i < CLIFF.length; i++) if (CLIFF[i]) { any = true; break; }
  if (!any) { CLIFF_GH = null; return; }
  const H = PH + CLIFF_HT[CLIFF_MAX] + 24, gh = new Int8Array(MW * H).fill(-1), lo = new Int8Array(H); CLIFF_GHH = H;
  for (let tx = 0; tx < MW; tx++) {
    lo.fill(99);
    for (let ty = 0; ty < MH; ty++) {
      const k = CLIFF[ty * MW + tx], y0 = ty * 16 + CLIFF_DY[k] + CLIFF_HT[k];
      for (let y = y0; y < y0 + 16 && y < H; y++) { const i = y * MW + tx; if (gh[i] < k) gh[i] = k; if (k < lo[y]) lo[y] = k; }
    }
    let prev = 0;   // (a gap takes the lowest ground just north of it: a plateau that ends there does not run on into it)
    for (let y = 0; y < H; y++) { const i = y * MW + tx; if (gh[i] < 0) gh[i] = prev; else prev = lo[y] < 99 ? lo[y] : gh[i]; }
  }
  CLIFF_GH = gh;
}
function cliffLevelAt(x, y) {
  if (!CLIFF_GH) return 0; const tx = Math.floor(x / 16), yi = Math.floor(y);
  if (tx < 0 || tx >= MW || yi < 0 || yi >= CLIFF_GHH) return 0; return CLIFF_GH[yi * MW + tx];
}
function cliffH(x, y, hw, hh) {   // the level under a box of feet (hw either side, hh deep): null where it straddles an edge
  const a = cliffLevelAt(x - hw, y); for (const [ox, oy] of [[hw, 0], [-hw, -hh], [hw, -hh]]) if (cliffLevelAt(x + ox, y + oy) !== a) return null;
  return a;
}

// the pieces: the floors' tiles with a south edge (assets/tiles/cliff_dual.png, tools/cliff_auto_export.py: per floor a 64 px row, 16 px per tile with its face
// hanging below) and the grass tile set for every other tile (assets/tiles/grass.png, one tile per corner mask, the same as the ground's)
const CLIFF_DUAL = { 1: [0], 2: [1], 3: [2, 3, 4, 5], 6: [6], 7: [7], 9: [8], 11: [9] };   // corner mask (TL 1, TR 2, BL 4, BR 8) -> its tiles in cliff_dual.png
function cliffPieces() {
  const D = ASSET.img.cliff_dual, G = ASSET.img.grass_tiles; return D && G ? { D, G } : null;
}
function cliffPatchesAt(c, ox, oy) {   // the tops' light and shadow patches (CLIFF_SHADE, art.js), from noise in map pixels so they run on across rows and plateaus
  const P = CLIFF_SHADE, w = c.width, h = c.height, id = c.g.getImageData(0, 0, w, h), d = id.data, sm = t => t * t * (3 - 2 * t);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; if (d[i + 3] === 0 || d[i] !== P.base[0] || d[i + 1] !== P.base[1] || d[i + 2] !== P.base[2]) continue; let n = 0;
    for (let k = 0; k < P.sizes.length; k++) {
      const s = P.sizes[k], fx = (x + ox) / s, fy = (y + oy) / s, ix = Math.floor(fx), iy = Math.floor(fy), u = sm(fx - ix), t = sm(fy - iy), v = (a, b) => hash2(a, b, P.seed + 40 + k);
      n += P.weights[k] * ((v(ix, iy) * (1 - u) + v(ix + 1, iy) * u) * (1 - t) + (v(ix, iy + 1) * (1 - u) + v(ix + 1, iy + 1) * u) * t);
    }
    n += (hash2(x + ox, y + oy, P.seed + 9) - 0.5) * 0.02;
    const col = n > P.hiAt ? P.hi : n < P.loAt ? P.lo : null; if (col) { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; }
  }
  c.g.putImageData(id, 0, 0);
}
const CLIFF_CAST = [0.16, 0.08]; let CLIFF_SHPIX = [];   // the shadow a plateau throws on lower ground along its east side (the light comes from the west), two pixels wide
// The tops are laid out like the ground: a 16 px tile where four cells meet (drawn 8 px up and left of the cell corner), chosen by which of the four are at
// this level or higher. A tile with a south edge comes from the floor for the drop in front of it, face and all; any other from the grass tile set.
// One row of corners of one level (at most four tiles, so a piece never sits far off screen) is one thing to draw.
function cliffMask(k, i, j) {   // (a cell above a drop that is higher than this level is left to that level, which draws that edge and its face)
  const f = (x, y) => cliffLv(x, y) >= k, top = (x, y) => f(x, y) && !(cliffLv(x, y) > k && cliffLv(x, y + 1) < k);
  return (top(i - 1, j - 1) ? 1 : 0) | (top(i, j - 1) ? 2 : 0) | (f(i - 1, j) ? 4 : 0) | (f(i, j) ? 8 : 0);
}
function cliffFaceTile(k, i, j, m) {   // a tile with a south edge: which floor's (by the bigger drop under its halves) and which of its tiles
  let drop = 0; if ((m & 1) && !(m & 4)) drop = Math.max(drop, CLIFF_HT[k] - CLIFF_HT[cliffLv(i - 1, j)]); if ((m & 2) && !(m & 8)) drop = Math.max(drop, CLIFF_HT[k] - CLIFF_HT[cliffLv(i, j)]);
  const L = CLIFF_DUAL[m]; if (!L || !drop) return null;
  return { sx: L[Math.floor(hash2(i, j, 515) * L.length)] * 16, sy: (Math.min(5, Math.max(1, Math.round(drop / 8))) - 1) * 64 };
}
function cliffRow(k, j, i0, i1, P, faces) {
  const X0 = i0 * 16 - 8, Y0 = j * 16 - 8 + CLIFF_DY[k], w = (i1 - i0 + 1) * 16 + 4, c = mk(w, 64); let east = [];
  for (let i = i0; i <= i1; i++) {
    const m = cliffMask(k, i, j), x = i * 16 - 8 - X0; if (!m) continue;
    const ft = cliffFaceTile(k, i, j, m);
    if (ft) { c.g.drawImage(P.D, ft.sx, ft.sy, 16, 64, x, 0, 16, 64); faces.push({ k, x: i * 16 - 8, y: Y0, sx: ft.sx, sy: ft.sy }); }
    else if (m === 15) { c.g.fillStyle = 'rgb(145,166,106)'; c.g.fillRect(x, 0, 16, 16); }   // (plain top: one flat colour, like the ground's plain grass; the patches go over it)
    else c.g.drawImage(grassEdgeTile(m, i, j, 961 + k) || P.G, x, 0);   // (blades cut tile by tile, js/tiles.js)   // (blades trimmed at random, js/tiles.js)
    { const hi = [[i - 1, j - 1, 0, 0], [i, j - 1, 8, 0], [i - 1, j, 0, 8], [i, j, 8, 8]].filter(q => cliffLv(q[0], q[1]) > k);   // (the quarters over higher cells: theirs to draw)
      if (hi.length) { for (const q of hi) c.g.clearRect(x + q[2], q[3], 8, 8); } }
    if ((((m & 1) && !(m & 2)) || ((m & 4) && !(m & 8))) && cliffLv(i, j - ((m & 4) ? 0 : 1)) < k) east.push(x + 8);
  }
  cliffPatchesAt(c, X0, Y0);
  const im = ASSET.img.grass_detail;   // the little grass sprites on plain top, as on the ground (one decision per tile)
  if (im && typeof GRASS_DETAIL !== 'undefined') for (let i = i0; i <= i1; i++) {
    if (cliffMask(k, i, j) !== 15 || hash2(i, j, 851 + k) > 0.16) continue;
    const r = GRASS_DETAIL[Math.floor(hash2(i, j, 852) * GRASS_DETAIL.length)], x = i * 16 - 8 - X0 + Math.floor(hash2(i, j, 853) * (16 - r[2])), y = Math.floor(hash2(i, j, 854) * (16 - r[3]));
    if (hash2(i, j, 855) < 0.5) { c.g.save(); c.g.translate(x + r[2], y); c.g.scale(-1, 1); c.g.drawImage(im, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]); c.g.restore(); } else c.g.drawImage(im, r[0], r[1], r[2], r[3], x, y, r[2], r[3]);
  }
  if (east.length) {   // the cast shadow just east of an east edge (the light comes from the west), two pixels wide, on the ground below
    const id = c.g.getImageData(0, 0, w, 64), d = id.data, a0 = d.filter((_, q) => q % 4 === 3), A = (x, y) => x >= 0 && x < w && a0[y * w + x] > 0;
    for (const xr of east) for (let y = 0; y < 16; y++) for (let x = xr - 2; x < Math.min(w, xr + 4); x++) {   // (its own tile's rows only: the rows overlap)

      const q = (y * w + x) * 4; if (d[q + 3] || !(A(x - 1, y) || A(x - 2, y) || A(x - 3, y) || A(x - 4, y))) continue; if (A(x - 1, y) && !A(x - 3, y) && !A(x - 4, y)) continue;   // (not in the gaps of the ragged fringe)
      CLIFF_SHPIX.push(X0 + x, Y0 + y, A(x - 1, y) || A(x - 2, y) ? CLIFF_CAST[0] : CLIFF_CAST[1], k);
    }
  }
  const gy = j * 16 + CLIFF_DY[k] + CLIFF_HT[k]; c.ax = 0; c.ay = gy - Y0;   // (it stands on the ground at its cells' line, where a face meets the ground: north of that you are behind it, south of it in front)
  W.objs.push({ k: 'cliffrun', spr: c, x: X0, y: gy - k * 0.001, lv: k, nosel: true });   // (level with a higher one's row: drawn after it, it is in front)
}
function cliffBuild() {
  cliffGround(); W.cliffGroundShade = null; if (!CLIFF_GH) return; const P = cliffPieces(); if (!P) return; const faces = W.cliffFaces = []; CLIFF_SHPIX = [];
  for (let k = 1; k <= CLIFF_MAX; k++) for (let j = 0; j <= MH; j++) for (let i = 0; i <= MW;) {
    const live = q => { const m = cliffMask(k, q, j); if (!m) return false; const eq = (x, y) => cliffLv(x, y) === k; return eq(q - 1, j - 1) || eq(q, j - 1) || eq(q - 1, j) || eq(q, j); };   // (only where a cell of this level is: higher ground draws its own)
    if (!live(i)) { i++; continue; }
    let i1 = i; while (i1 + 1 <= MW && live(i1 + 1) && i1 + 1 - i < 4) i1++;
    cliffRow(k, j, i, i1, P, faces); i = i1 + 1;
  }
  for (const r of W.objs) if (r.k === 'cliffrun') {   // a face hangs over lower tops in front of it: those are cut away under it (it is drawn before them when the drop is small)
    const s = r.spr, x0 = r.x, y0 = r.y - s.ay; let cut = false;
    for (const f of faces) {
      const yb = f.y + 8 + CLIFF_HT[f.k] - CLIFF_HT[r.lv];   // (only what is behind the face: drawn above where its foot meets this level)
      if (f.k <= r.lv || f.x >= x0 + s.width || f.x + 16 <= x0 || yb <= y0 || f.y + 64 <= y0) continue;
      if (!cut) { s.g.globalCompositeOperation = 'destination-out'; cut = true; }   // (the whole piece, its own tile too: an odd floor is drawn 8 px low, so its face can sit over a lower top's next row)
      s.g.save(); s.g.beginPath(); s.g.rect(f.x - x0, 0, 16, yb - y0); s.g.clip(); s.g.drawImage(P.D, f.sx, f.sy, 16, 64, f.x - x0, f.y - y0, 16, 64); s.g.restore();
    }
    if (cut) s.g.globalCompositeOperation = 'source-over';
  }
  cliffShade(faces, P);
  cliffLift();
  W.objs = W.objs.filter(o => !(['decor', 'rock', 'patch'].includes(o.k) && !o.lv && cliffLevelAt(o.x, o.y) > 0));   // nothing small stands in the rock under a plateau
  for (const o of W.objs.filter(o => o.k === 'cstair')) cliffStairSetup(o);
  { const G = W.zones.filter(z => z.grid).sort((a, b) => a.y0 - b.y0);   // stairs side by side (one above the other): one wide stair, no gap between them, walked from one onto the other
    for (const z of G) z.grp = z;
    for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) { const a = G[i], b = G[j];
      if (a.x0 === b.x0 && a.x1 === b.x1 && a.e0 === b.e0 && a.e1 === b.e1 && b.y0 - a.y1 >= 0 && b.y0 - a.y1 <= 4) { a.y1 = b.y0; b.grp = a.grp; } } }
}

// Things put on a top in the editor (flowers, bushes, rocks, trees...) stand on it: drawn where they were put, ordered with the top's rows (just after the row
// they stand in), and solid up there instead of on the ground below
const cliffTopAt = (x, y) => { for (let k = CLIFF_MAX; k >= 1; k--) if (cliffLv(Math.floor(x / 16), Math.floor((y - 1 - CLIFF_DY[k]) / 16)) === k) return k; return 0; };
function cliffRowFinder(rows) {   // the cliff pieces over each 32 px square, in the order given (the one drawn last first): a pixel only looks through the few that can cover it, not all of them
  const B = 32, map = new Map(), none = [];
  for (const r of rows) { const s = r.spr, x0 = r.x, y0 = Math.round(r.y - s.ay);
    for (let by = Math.floor(y0 / B); by <= Math.floor((y0 + s.height - 1) / B); by++) for (let bx = Math.floor(x0 / B); bx <= Math.floor((x0 + s.width - 1) / B); bx++) { const k = by * 100000 + bx; let l = map.get(k); if (!l) map.set(k, l = []); l.push(r); } }
  return (wx, wy) => map.get(Math.floor(wy / B) * 100000 + Math.floor(wx / B)) || none;
}
function cliffShade(faces, P) {   // the shadows a plateau throws (the light comes from the top left): under each face's ragged foot (two rows, then two fainter) and beside its east edges.
  // Each shadow pixel darkens whatever is seen there: the lower top drawn last at that spot, or the ground itself (W.cliffGroundShade, laid on the terrain). Not over anything as high as the plateau.
  const dd = (() => { const t = mk(P.D.width, P.D.height); t.g.drawImage(P.D, 0, 0); return t.g.getImageData(0, 0, P.D.width, P.D.height); })(), Aof = (x, y) => dd.data[(y * dd.width + x) * 4 + 3] > 0;
  for (const f of faces) for (let x = 0; x < 16; x++) {
    let yb = -1; for (let y = 63; y >= 2; y--) if (Aof(f.sx + x, f.sy + y) && Aof(f.sx + x, f.sy + y - 1) && Aof(f.sx + x, f.sy + y - 2)) { yb = y; break; } if (yb < 0) continue;
    for (let r = 1; r <= 4; r++) if (yb + r > 63 || !Aof(f.sx + x, f.sy + yb + r)) CLIFF_SHPIX.push(f.x + x, f.y + yb + r, r <= 2 ? CLIFF_CAST[0] : CLIFF_CAST[1], f.k);
  }
  const rows = W.objs.filter(o => o.k === 'cliffrun').sort((a, b) => b.y - a.y), img = new Map(), data = r => { if (!img.has(r)) img.set(r, r.spr.g.getImageData(0, 0, r.spr.width, r.spr.height)); return img.get(r); };
  const done = new Set(), ground = [], near = cliffRowFinder(rows);
  for (let n = 0; n < CLIFF_SHPIX.length; n += 4) {
    const wx = CLIFF_SHPIX[n], wy = CLIFF_SHPIX[n + 1], a = CLIFF_SHPIX[n + 2], k = CLIFF_SHPIX[n + 3], key = wx * 100000 + wy; if (done.has(key)) continue; done.add(key);
    let hit = null;
    for (const r of near(wx, wy)) { const s = r.spr, x = wx - r.x, y = wy - Math.round(r.y - s.ay); if (x < 0 || y < 0 || x >= s.width || y >= s.height) continue; const d = data(r).data, i = (y * s.width + x) * 4; if (d[i + 3] > 0) { hit = [r, d, i]; break; } }   // (the one drawn last there)
    if (!hit) { ground.push(wx, wy, a); continue; }
    const [r, d, i] = hit; if (r.lv >= k || d[i + 3] < 200) continue;   // (the plateau itself, or something as high: no shadow on it)   // (the plateau itself, or something as high: no shadow on it)
    const f = 1 - a; d[i] *= f; d[i + 1] *= f; d[i + 2] *= f;
  }
  for (const [r, d] of img) r.spr.g.putImageData(d, 0, 0);
  W.cliffGroundShade = ground;
}
function cliffGroundShade(c) {   // the plateaus' shadows that fall on the ground (see cliffShade)
  const G = W.cliffGroundShade; if (!G || !G.length) return;
  for (let n = 0; n < G.length; n += 3) { c.g.fillStyle = 'rgba(0,0,0,' + G[n + 2] + ')'; c.g.fillRect(G[n], G[n + 1], 1, 1); }
}
function liftSort(o) { const k = o.lv, r = Math.floor((o.y - 1 - CLIFF_DY[k]) / 16); o.sy = (r + 1) * 16 + CLIFF_DY[k] + CLIFF_HT[k] + 0.005; }   // drawn just after the row of the top it stands in
function cliffLift() {
  W.lsolids = [];
  for (const o of W.objs) {
    if (!['decor', 'tree', 'rock', 'patch', 'tip', 'sign', ...STALL_KINDS].includes(o.k)) continue; const k = cliffTopAt(o.x, o.y); if (!k) continue;   // (tip notes and signposts too: up on a top they are drawn on it, not under it)
    o.lv = k; liftSort(o); if (o.k === 'tip') o.sy0 = o.sy;
    const si = W.solids.indexOf(o); if (si >= 0) { W.solids.splice(si, 1); W.lsolids.push({ x: o.x, y: o.y + CLIFF_HT[k], box: o.box, lv: k }); }
  }
  liftShadows();
}
function liftShadows() {   // a tree up on a top: its shadow is painted into the top itself, so the next piece of the top (drawn after the tree) can't cut it off
  const rows = W.objs.filter(o => o.k === 'cliffrun').sort((a, b) => b.y - a.y), img = new Map(), data = r => { if (!img.has(r)) img.set(r, r.spr.g.getImageData(0, 0, r.spr.width, r.spr.height)); return img.get(r); };
  const sd = new Map(), near = cliffRowFinder(rows);
  for (const o of W.objs) {
    if (o.k !== 'tree' || !o.lv || !o.shadow) continue; const sh = o.shadow;
    if (!sd.has(sh)) { const t = mk(sh.width, sh.height); t.g.drawImage(sh, 0, 0); sd.set(sh, t.g.getImageData(0, 0, sh.width, sh.height).data); }
    const S = sd.get(sh), x0 = Math.round(o.x - sh.ax), y0 = Math.round(o.y - sh.ay);
    for (let j = 0; j < sh.height; j++) for (let i = 0; i < sh.width; i++) {
      const si = (j * sh.width + i) * 4; if (!S[si + 3]) continue; const wx = x0 + i, wy = y0 + j;
      for (const r of near(wx, wy)) { const sp = r.spr, x = wx - r.x, y = wy - Math.round(r.y - sp.ay); if (x < 0 || y < 0 || x >= sp.width || y >= sp.height) continue; const d = data(r).data, di = (y * sp.width + x) * 4; if (!d[di + 3]) continue;   // (the piece drawn last there)
        if (r.lv === o.lv && d[di + 3] > 200) { const a = 0.3 * S[si + 3] / 255; for (let c = 0; c < 3; c++) d[di + c] = d[di + c] * (1 - a) + S[si + c] * a; }   // (only on the tree's own top: not over higher ground, nor off the edge)
        break; }
    }
  }
  for (const [r, d] of img) r.spr.g.putImageData(d, 0, 0);
}
function liftBlocked(x, y, lv) {   // a trunk or rock up on a top, where you stand at ground position x, y on level lv
  if (!W.lsolids) return false;
  for (const o of W.lsolids) { if (o.lv !== lv) continue; const bx = o.x + o.box[0], by = o.y + o.box[1]; if (x + 3 > bx && x - 3 < bx + o.box[2] && y > by && y - 3 < by + o.box[3]) return true; }
  return false;
}

// The stairs (tools/cliff_auto_export.py, drawn on the two-step cliff) go down a plateau's east side, or its west side mirrored: the big one down two floors
// (16 px), the small one down one (8 px); a bigger drop uses them one after the other. Each is put in the
// editor with its top left at the edge (o.x on the line between the cells, o.y where its top step is drawn). Where it sits against the edge and the band you
// walk on (in ground pixels, from where the edge is) are measured from the drawing: dx the picture, x0..x1 the walk, band its depth.
const CSTAIR = { 16: { n: 'cliff_stair_15', dx: 2, x0: -2, x1: 21, band: 11 }, 8: { n: 'cliff_stair_9', dx: 3, x0: -3, x1: 19, band: 14 } };
function cliffStairSetup(o) {
  const ex = Math.round(o.x / 16), row = Math.floor((o.y + 4) / 16), a = cliffLv(ex - 1, row), b = cliffLv(ex, row);
  if (a === b) return;   // (not at an edge: it stays as its palette picture, so you can see it and move it)
  const west = a < b, k = Math.max(a, b), j = Math.min(a, b), D = CLIFF_HT[k] - CLIFF_HT[j];
  const parts = [...Array(Math.floor(D / 16)).fill(16), ...(D % 16 ? [8] : [])];   // (the big stair for each 16 px, the small one for 8 left over)
  if (!parts) return; const dir = west ? -1 : 1, bx = ex * 16;
  let x = bx, y = Math.round(o.y), e = CLIFF_HT[k]; const pieces = [], zs = [];
  for (const d of parts) {
    const S = CSTAIR[d], im = ASSET.img[S.n]; if (!im) return; const p = mk(im.width, im.height);
    if (west) { p.g.translate(im.width, 0); p.g.scale(-1, 1); } p.g.drawImage(im, 0, 0);
    const px = west ? x - S.dx - im.width : x + S.dx;
    pieces.push({ p, px, py: y }); zs.push({ x0: west ? x - S.x1 : x + S.x0, x1: west ? x - S.x0 : x + S.x1, y0: y + e, y1: y + e + S.band });
    const nx = west ? px : px + im.width, N = CSTAIR[8]; x = west ? nx + N.dx : nx - N.dx; y += d; e -= d;   // (the next one starts right where this one's picture ends, a step lower)
  }
  { const gx0 = Math.min(...zs.map(z => z.x0)), gx1 = Math.max(...zs.map(z => z.x1));   // one slope from the top to the bottom, so you walk them as one stair
    W.zones.push({ grid: true, x0: gx0, x1: gx1, y0: Math.min(...zs.map(z => z.y0)), y1: Math.max(...zs.map(z => z.y1)), e0: west ? CLIFF_HT[j] : CLIFF_HT[k], e1: west ? CLIFF_HT[k] : CLIFF_HT[j], top: zs[0].y0, site: -1, holes: [], stair: o }); }
  const X0 = Math.min(...pieces.map(q => q.px)), Y0 = Math.min(...pieces.map(q => q.py)), X1 = Math.max(...pieces.map(q => q.px + q.p.width)), Y1 = Math.max(...pieces.map(q => q.py + q.p.height));
  const c = mk(X1 - X0, Y1 - Y0); for (const q of pieces) c.g.drawImage(q.p, q.px - X0, q.py - Y0);
  // drawn over the plateau it comes down from and anything lower that it lies on, under the grass of its top (that hangs over its top step)
  // its place in the drawing order: its foot line (the bottom of the band you walk on), like the two-step cliff's stairs: from the ground you are behind it north of
  // that and in front of it south of it; and after the lower tops it lies on
  const zn = W.zones.filter(z => z.stair === o), sy = Math.max(...zn.map(z => z.y1)); const hi = [];
  for (const r of W.objs) if (r.k === 'cliffrun') {
    const s = r.spr, rx0 = r.x, ry0 = r.y - s.ay; if (rx0 > X1 || rx0 + s.width < X0 || ry0 > Y1 || ry0 + s.height < Y0) continue;
    if (r.lv >= k) { hi.push(r); continue; }
    s.g.globalCompositeOperation = 'destination-out'; s.g.drawImage(c, X0 - rx0, Y0 - ry0); s.g.globalCompositeOperation = 'source-over';   // (the lower top it lies on: cut out under it, so the order between them doesn't matter)
  }
  for (const z of zn) { z.ax0 = X0; z.ax1 = X1; z.ay0 = Y0; z.ay1 = Y1; z.atop = Y0 + CLIFF_HT[j]; z.west = west; z.lo = CLIFF_HT[j]; z.hi = CLIFF_HT[k]; }   // (its picture, for the walls around it: from below you can't walk into it, only onto its foot)
  o.spr = c; c.ax = o.x - X0; c.ay = o.y - Y0; o.sy = o.sy0 = sy + 0.01; o.lo = CLIFF_HT[j]; o.hi = CLIFF_HT[k];
  for (const r of hi) {   // the top's grass over the stair: those pixels of the plateau, drawn again just after it
    const s = r.spr, ov = mk(c.width, c.height); ov.g.drawImage(s, r.x - X0, r.y - s.ay - Y0); ov.g.globalCompositeOperation = 'destination-in'; ov.g.drawImage(c, 0, 0);
    ov.ax = c.ax; ov.ay = c.ay; W.objs.push({ k: 'cstairtop', spr: ov, x: o.x, y: o.y, sy: o.sy + 0.005, sy0: o.sy + 0.005, stair: o, nosel: true });
  }
}
function cliffStairArt() {   // its picture in the editor's palette
  const im = ASSET.img.cliff_stair_15; if (!im) return mk(8, 8); if (SPR.cstairIcon) return SPR.cstairIcon; const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = 0; c.ay = 0; return SPR.cstairIcon = c;
}
const cliffStairAt = (x, y) => { for (const z of W.zones) if (z.grid && x >= z.x0 - 3 && x <= z.x1 + 3 && y >= z.y0 - 3 && y <= z.y1 + 3) return z; return null; };

// Up on a level (or on the ground) your shadow stays on cells of your own level, below any face that hangs over them: it never spills over a drop or up a wall
function cliffShadowRects(x, y, ez) {
  const L = CLIFF_HT.findIndex(h => Math.abs(h - ez) <= 0.5); if (L < 0) return null;
  const dy = y - CLIFF_HT[L] - CLIFF_DY[L], tx0 = Math.floor(x / 16), ty0 = Math.floor(dy / 16), out = []; let all = true;   // (in cells; drawn CLIFF_DY lower)
  for (let ty = ty0 - 1; ty <= ty0 + 1; ty++) for (let tx = tx0 - 1; tx <= tx0 + 1; tx++) {
    if (cliffLv(tx, ty) !== L) { all = false; continue; }
    const t0 = ty * 16 + CLIFF_DY[L], t1 = t0 + 16; let top = t0;   // (as drawn)
    for (let u = 1; u <= 6; u++) { const k = cliffLv(tx, ty - u), b = cliffLv(tx, ty - u + 1); if (k > L && k > b) { top = Math.max(top, (ty - u + 1) * 16 + CLIFF_DY[k] + CLIFF_HT[k] - CLIFF_HT[b]); break; } }
    if (top > t0) all = false; if (top < t1) out.push([tx * 16, top, tx * 16 + 16, t1]);
  }
  if (all) return null;
  for (const z of W.zones) if (z.grid && z.ay0 != null && (Math.abs(z.hi - CLIFF_HT[L]) < 0.5 || Math.abs(z.lo - CLIFF_HT[L]) < 0.5) && z.ax1 > x - 24 && z.ax0 < x + 24) out.push([z.ax0, z.ay0, z.ax1, z.ay1]);   // (and onto the stairs leading off this level: your shadow doesn't stop short at their edge)
  return out;
}
