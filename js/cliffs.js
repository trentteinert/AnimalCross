'use strict';
// Modular cliffs: raised ground painted in the editor, cell by cell where its top is drawn (CLIFF in world.js: 0 = the ground, 1 = the half level,
// 1 to 5 = floors 1 to 5, each 8 px higher; CLIFF_HT is how high each stands). The pictures are put together from the pieces of the L-shaped plateau (tools/cliff_auto_export.py, assets/tiles/cliff_auto.png): a quarter of
// grass per corner of each cell, picked by its neighbours, and the stone face under every front edge, one face per level it drops. Each row of a plateau is
// drawn as its own thing, so you pass behind it or in front of it, and up on a level you are drawn over everything of your level and lower.
const CLIFF_HT = [0, 8, 16, 24, 32, 40], CLIFF_MAX = 5;   // pixels above the ground of each floor (tools/src/Cliff_levels.aseprite: each floor's face is 8 px taller)
let CLIFF_GH = null, CLIFF_GHH = 0;   // the level of the ground at every ground position: per 16 px column, per pixel row
const cliffLv = (tx, ty) => tx < 0 || ty < 0 || tx >= MW || ty >= MH ? 0 : CLIFF[ty * MW + tx];

// A cell stands CLIFF_HT of its value pixels lower on the ground than it is drawn; where cells overlap that way the higher one wins (it is a plateau in front),
// and the strip hidden behind a plateau keeps the level of the ground just north of it.
function cliffGround() {
  let any = false; for (let i = 0; i < CLIFF.length; i++) if (CLIFF[i]) { any = true; break; }
  if (!any) { CLIFF_GH = null; return; }
  const H = PH + CLIFF_HT[CLIFF_MAX] + 16, gh = new Int8Array(MW * H).fill(-1); CLIFF_GHH = H;
  for (let tx = 0; tx < MW; tx++) {
    for (let ty = 0; ty < MH; ty++) {
      const k = CLIFF[ty * MW + tx], y0 = ty * 16 + CLIFF_HT[k];
      for (let y = y0; y < y0 + 16 && y < H; y++) { const i = y * MW + tx; if (gh[i] < k) gh[i] = k; }
    }
    let prev = 0;
    for (let y = 0; y < H; y++) { const i = y * MW + tx; if (gh[i] < 0) gh[i] = prev; prev = gh[i]; }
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

// the pieces (tools/cliff_auto_export.py): 20 grass quarters (24 x 24 each, the quarter at 8, 8) and 4 face halves (24 x 40, the half at x 8)
function cliffPieces() {
  if (SPR.cliffAuto) return SPR.cliffAuto; const im = ASSET.img.cliff_auto; if (!im) return null;
  const cut = (x, y, w, h) => { const c = mk(w, h); c.g.drawImage(im, x, y, w, h, 0, 0, w, h); return c; };
  const F = ASSET.img.cliff_faces; if (!F) return null;
  return SPR.cliffAuto = { g: [...Array(20)].map((_, k) => cut(k * 24, 0, 24, 24)), F };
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
const CLIFF_CAST = 0.13;   // the shadow a plateau throws on lower ground along its east side (the light comes from the west), two pixels wide
// one row of cells of one level (at most four, so a piece never sits far off screen): its faces, its grass, its patches and the shadow along its east end
function cliffRun(k, ty, t0, t1, P) {
  let drop = 0; for (let tx = t0; tx <= t1; tx++) drop = Math.max(drop, CLIFF_HT[k] - CLIFF_HT[Math.min(k, cliffLv(tx, ty + 1))]);
  const X0 = t0 * 16 - 8, Y0 = ty * 16 - 8, w = (t1 - t0 + 1) * 16 + 20, h = 8 + 16 + 8 + drop + 24, c = mk(w, h);
  for (let tx = t0; tx <= t1; tx++) {   // the faces (assets/tiles/cliff_faces.png): the drawn face for this drop, a half cell at a time: an end (with the sliver of side face
    const j = cliffLv(tx, ty + 1); if (j >= k) continue;   // round the corner), a middle (one of three, by place), or tucked under grass that goes on south
    const x = tx * 16 - X0, cb = ty * 16 + 16 - Y0, m = Math.min(5, Math.max(1, Math.round((CLIFF_HT[k] - CLIFF_HT[j]) / 8))), row = (m - 1) * 64, top = cb - 16;
    const v = Math.floor(hash2(tx, ty, 515) * 3), mid = 24 + 16 * v, F = P.F, wl = cliffLv(tx - 1, ty), wr = cliffLv(tx + 1, ty);
    const face = q => cliffLv(tx + q, ty) === k && cliffLv(tx + q, ty + 1) < k;
    if (wl < k) c.g.drawImage(F, 0, row, 16, 64, x - 8, top, 16, 64); else c.g.drawImage(F, mid, row, 8, 64, x, top, 8, 64);
    if (wr < k) { c.g.drawImage(F, mid + 8, row, 8, 64, x + 8, top, 8, 64); c.g.drawImage(F, 88, row, 16, 64, x + 8, top, 16, 64); }
    else if (face(1)) c.g.drawImage(F, mid + 8, row, 8, 64, x + 8, top, 8, 64); else c.g.drawImage(F, 80, row, 8, 64, x + 8, top, 8, 64);
  }
  for (let tx = t0; tx <= t1; tx++) {   // the grass, a quarter at a time: outer corner, edge, side, inner corner or plain, by the three neighbours on that corner
    const f = (dx, dy) => cliffLv(tx + dx, ty + dy) >= k, x = tx * 16 - X0, y = ty * 16 - Y0;
    [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([qx, qy], qi) => {
      const sx = qx ? 1 : -1, sy = qy ? 1 : -1, v = f(0, sy), hz = f(sx, 0), dg = f(sx, sy);
      const kind = !v && !hz ? 0 : !v ? 1 : !hz ? 2 : !dg ? 3 : 4;
      c.g.drawImage(P.g[qi * 5 + kind], x + qx * 8 - 8, y + qy * 8 - 8);
    });
  }
  cliffPatchesAt(c, X0, Y0);
  if (cliffLv(t1 + 1, ty) < k) {   // the cast shadow, just east of the grass and the face along the run's east end
    const id = c.g.getImageData(0, 0, w, h), d = id.data, xr = (t1 + 1) * 16 - X0, a0 = d.filter((_, i) => i % 4 === 3), A = (x, y) => x >= 0 && a0[y * w + x] > 0;
    for (let y = 0; y < h; y++) for (let x = xr - 2; x < Math.min(w, xr + 12); x++) {
      const i = (y * w + x) * 4; if (d[i + 3] || !(A(x - 1, y) || A(x - 2, y))) continue; if (A(x - 1, y) && !A(x - 3, y) && !A(x - 4, y)) continue;   // (not in the gaps of the ragged fringe)
      d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = Math.round(CLIFF_CAST * 255);
    }
    c.g.putImageData(id, 0, 0);
  }
  const gy = ty * 16 + 16 + CLIFF_HT[k]; c.ax = 0; c.ay = gy - Y0;   // (stands on the ground at its front edge: you are behind it north of that line)
  W.objs.push({ k: 'cliffrun', spr: c, x: X0, y: gy, lv: k, nosel: true });
}
function cliffBuild() {
  cliffGround(); if (!CLIFF_GH) return; const P = cliffPieces(); if (!P) return;
  for (let k = 1; k <= CLIFF_MAX; k++) for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW;) {
    if (cliffLv(tx, ty) !== k) { tx++; continue; }
    let t1 = tx; while (t1 + 1 < MW && cliffLv(t1 + 1, ty) === k && t1 + 1 - tx < 4) t1++;
    cliffRun(k, ty, tx, t1, P); tx = t1 + 1;
  }
  W.objs = W.objs.filter(o => !(['decor', 'rock', 'patch'].includes(o.k) && cliffLevelAt(o.x, o.y) > 0));   // nothing small stands in the rock under a plateau
  for (const o of W.objs.filter(o => o.k === 'cstair')) cliffStairSetup(o);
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
  let sy = -1e9; const hi = [];
  for (const r of W.objs) if (r.k === 'cliffrun') { const s = r.spr, rx0 = r.x, ry0 = r.y - s.ay; if (rx0 > X1 || rx0 + s.width < X0 || ry0 > Y1 || ry0 + s.height < Y0) continue; if (r.lv >= k) hi.push(r); else sy = Math.max(sy, r.y); }
  for (const r of hi) sy = Math.max(sy, r.y);
  o.spr = c; c.ax = o.x - X0; c.ay = o.y - Y0; o.sy = sy + 0.01;
  for (const r of hi) {   // the top's grass over the stair: those pixels of the plateau, drawn again just after it
    const s = r.spr, ov = mk(c.width, c.height); ov.g.drawImage(s, r.x - X0, r.y - s.ay - Y0); ov.g.globalCompositeOperation = 'destination-in'; ov.g.drawImage(c, 0, 0);
    ov.ax = c.ax; ov.ay = c.ay; W.objs.push({ k: 'cstairtop', spr: ov, x: o.x, y: o.y, sy: o.sy + 0.005, nosel: true });
  }
}
function cliffStairArt() {   // its picture in the editor's palette
  const im = ASSET.img.cliff_stair_15; if (!im) return mk(8, 8); if (SPR.cstairIcon) return SPR.cstairIcon; const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = 0; c.ay = 0; return SPR.cstairIcon = c;
}
const cliffStairAt = (x, y) => { for (const z of W.zones) if (z.grid && x >= z.x0 - 3 && x <= z.x1 + 3 && y >= z.y0 - 3 && y <= z.y1 + 3) return z; return null; };

// Up on a level (or on the ground) your shadow stays on cells of your own level, below any face that hangs over them: it never spills over a drop or up a wall
function cliffShadowRects(x, y, ez) {
  const L = CLIFF_HT.findIndex(h => Math.abs(h - ez) <= 0.5); if (L < 0) return null;
  const dy = y - CLIFF_HT[L], tx0 = Math.floor(x / 16), ty0 = Math.floor(dy / 16), out = []; let all = true;
  for (let ty = ty0 - 1; ty <= ty0 + 1; ty++) for (let tx = tx0 - 1; tx <= tx0 + 1; tx++) {
    if (cliffLv(tx, ty) !== L) { all = false; continue; }
    let top = ty * 16;
    for (let u = 1; u <= 6; u++) { const k = cliffLv(tx, ty - u), b = cliffLv(tx, ty - u + 1); if (k > L && k > b) { top = Math.max(top, (ty - u + 1) * 16 + CLIFF_HT[k] - CLIFF_HT[b]); break; } }
    if (top > ty * 16) all = false; if (top < ty * 16 + 16) out.push([tx * 16, top, tx * 16 + 16, ty * 16 + 16]);   // (as drawn)
  }
  return all ? null : out;
}
