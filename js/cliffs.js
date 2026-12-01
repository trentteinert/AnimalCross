'use strict';
// Modular cliffs: raised ground painted in the editor, cell by cell where its top is drawn (CLIFF in world.js: 0 = the ground, 1 to CLIFF_MAX = that many
// levels up). The pictures are put together from the pieces of the L-shaped plateau (tools/cliff_auto_export.py, assets/tiles/cliff_auto.png): a quarter of
// grass per corner of each cell, picked by its neighbours, and the stone face under every front edge, one face per level it drops. Each row of a plateau is
// drawn as its own thing, so you pass behind it or in front of it, and up on a level you are drawn over everything of your level and lower.
const CLIFF_E = 24, CLIFF_MAX = 4;   // pixels one level rises (the face under the grass's front edge), and the highest level
let CLIFF_GH = null, CLIFF_GHH = 0;   // the level of the ground at every ground position: per 16 px column, per pixel row
const cliffLv = (tx, ty) => tx < 0 || ty < 0 || tx >= MW || ty >= MH ? 0 : CLIFF[ty * MW + tx];

// A cell n levels up stands n * CLIFF_E pixels lower on the ground than it is drawn; where cells overlap that way the higher one wins (it is a plateau in front),
// and the strip hidden behind a plateau keeps the level of the ground just north of it.
function cliffGround() {
  let any = false; for (let i = 0; i < CLIFF.length; i++) if (CLIFF[i]) { any = true; break; }
  if (!any) { CLIFF_GH = null; return; }
  const H = PH + CLIFF_E * CLIFF_MAX + 16, gh = new Int8Array(MW * H).fill(-1); CLIFF_GHH = H;
  for (let tx = 0; tx < MW; tx++) {
    for (let ty = 0; ty < MH; ty++) {
      const k = CLIFF[ty * MW + tx], y0 = ty * 16 + k * CLIFF_E;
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
  return SPR.cliffAuto = { g: [...Array(20)].map((_, k) => cut(k * 24, 0, 24, 24)), f: [...Array(4)].map((_, k) => cut(k * 24, 24, 24, 40)) };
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
  let drop = 0; for (let tx = t0; tx <= t1; tx++) drop = Math.max(drop, k - cliffLv(tx, ty + 1));
  const X0 = t0 * 16 - 8, Y0 = ty * 16 - 8, w = (t1 - t0 + 1) * 16 + 20, h = 8 + 16 + 8 + drop * CLIFF_E + 16, c = mk(w, h);
  for (let tx = t0; tx <= t1; tx++) {   // the faces: one per level it drops, the lowest first
    const j = cliffLv(tx, ty + 1); if (j >= k) continue; const x = tx * 16 - X0;
    const endL = !(cliffLv(tx - 1, ty) === k && cliffLv(tx - 1, ty + 1) < k), endR = !(cliffLv(tx + 1, ty) === k && cliffLv(tx + 1, ty + 1) < k);
    for (let s = k - j - 1; s >= 0; s--) { const y = ty * 16 + 16 - 8 + s * CLIFF_E - Y0; c.g.drawImage(P.f[endL ? 0 : 1], x - 8, y); c.g.drawImage(P.f[endR ? 3 : 2], x, y); }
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
  const gy = ty * 16 + 16 + k * CLIFF_E; c.ax = 0; c.ay = gy - Y0;   // (stands on the ground at its front edge: you are behind it north of that line)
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

// A stair down a plateau's front face (placed in the editor at the foot of the face): it reaches from the top's front edge down over the face and a step out
// onto the lower ground, and you walk it north and south. (Placeholder art until the stair is drawn.)
function cliffStairSetup(o) {
  const tx = Math.floor(o.x / 16); let r = -1, k = 0, j = 0;
  for (let ty = Math.floor((o.y - 4) / 16); ty >= Math.max(0, Math.floor(o.y / 16) - 12); ty--) {   // the nearest front edge above where it was put
    const a = cliffLv(tx, ty), b = cliffLv(tx, ty + 1); if (a > b) { r = ty; k = a; j = b; break; }
  }
  if (r < 0) { o.spr = null; return; }
  const top = (r + 1) * 16 - 4, foot = (r + 1) * 16 + (k - j) * CLIFF_E, bot = foot + 14, gy = (r + 1) * 16 + k * CLIFF_E;
  o.spr = cliffStairArt(bot - top); o.spr.ax = 1; o.spr.ay = gy - top; o.x = tx * 16; o.y = gy; o.sy = gy + 0.02;
  W.zones.push({ grid: true, ay: true, x0: tx * 16 + 2, x1: tx * 16 + 14, y0: gy - 4, y1: gy + 14, e0: k * CLIFF_E, e1: j * CLIFF_E, top: gy, site: -1, holes: [], stair: o });
}
function cliffStairArt(h) {
  const key = 'cstair' + h; if (SPR[key]) return SPR[key]; const c = mk(18, h), G = c.g;
  G.fillStyle = '#6f7a6c'; G.fillRect(0, 0, 18, h); G.fillStyle = '#8f9a88'; G.fillRect(1, 0, 16, h - 1);
  for (let y = 2; y < h - 3; y += 5) { G.fillStyle = '#d5d8c6'; G.fillRect(1, y, 16, 2); G.fillStyle = '#b3baa7'; G.fillRect(1, y + 2, 16, 2); G.fillStyle = '#7d887a'; G.fillRect(1, y + 4, 16, 1); }
  return SPR[key] = c;
}
const cliffStairAt = (x, y) => { for (const z of W.zones) if (z.grid && x >= z.x0 - 3 && x <= z.x1 + 3 && y >= z.y0 - 3 && y <= z.y1 + 3) return z; return null; };

// Up on a level (or on the ground) your shadow stays on cells of your own level, below any face that hangs over them: it never spills over a drop or up a wall
function cliffShadowRects(x, y, ez) {
  const L = Math.round(ez / CLIFF_E); if (Math.abs(ez - L * CLIFF_E) > 1) return null;
  const dy = y - L * CLIFF_E, tx0 = Math.floor(x / 16), ty0 = Math.floor(dy / 16), out = []; let all = true;
  for (let ty = ty0 - 1; ty <= ty0 + 1; ty++) for (let tx = tx0 - 1; tx <= tx0 + 1; tx++) {
    if (cliffLv(tx, ty) !== L) { all = false; continue; }
    let top = ty * 16;
    for (let u = 1; u <= 6; u++) { const k = cliffLv(tx, ty - u), b = cliffLv(tx, ty - u + 1); if (k > L && k > b) { top = Math.max(top, (ty - u + 1) * 16 + (k - b) * CLIFF_E); break; } }
    if (top > ty * 16) all = false; if (top < ty * 16 + 16) out.push([tx * 16, top, tx * 16 + 16, ty * 16 + 16]);   // (as drawn)
  }
  return all ? null : out;
}
