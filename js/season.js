'use strict';
// The season's exhibit in the museum (art: tools/season_export.py -> assets/museum/season.png, season.json): a stand with the T-Rex being put together on it,
// eight steps as the island's fragments come in (bigPct: the same count the community panel shows), and a progress bar on the stand that fills with it.
// Map object {k:'season', x, y} in maps/museum.json (the box's top left). Walk up and press: how far along it is.
const SEASON_EX = { meta: null, img: null };
fetch('assets/museum/season.json').then(r => r.json()).then(j => { SEASON_EX.meta = j; const im = new Image(); im.src = 'assets/museum/season.png'; SEASON_EX.img = im; }).catch(() => { });
const seasonPct = () => SEASON_EX.force != null ? SEASON_EX.force : typeof bigPct === 'function' ? clamp(bigPct(), 0, 1) : 0;   // (force: a test value)
function seasonParts() {   // (14 Dec) the finished skeleton cut into its parts (from the art's own build-up steps): left leg, right leg, tail, head, arms, and the body between
  if (SEASON_EX.parts !== undefined) return SEASON_EX.parts; const M = SEASON_EX.meta, im = SEASON_EX.img;
  try { const W = im.naturalWidth, c = document.createElement('canvas'); c.width = W; c.height = M.h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, W, M.h).data;
    const A = (k, px, py) => d[(py * W + k * M.w + px) * 4 + 3] > 0, F = 1 + M.n, out = {};
    for (const k of ['lleg', 'rleg', 'tail', 'head', 'arm', 'body']) { const cc = document.createElement('canvas'); cc.width = M.w; cc.height = M.h; out[k] = { c: cc, g: cc.getContext('2d'), id: cc.getContext('2d').createImageData(M.w, M.h) }; }
    for (let py = 0; py < M.h; py++) for (let px = 0; px < M.w; px++) { if (!A(F, px, py)) continue;
      const k = A(2, px, py) || (A(4, px, py) && !A(3, px, py)) ? 'lleg' : A(3, px, py) || (A(5, px, py) && !A(4, px, py)) ? 'rleg' : A(F - 1, px, py) && !A(F - 2, px, py) ? 'tail' : !A(F - 1, px, py) ? 'head' : px < 40 && py > 40 ? 'arm' : 'body';
      const i = (py * W + F * M.w + px) * 4, o = (py * M.w + px) * 4, t = out[k].id.data; t[o] = d[i]; t[o + 1] = d[i + 1]; t[o + 2] = d[i + 2]; t[o + 3] = d[i + 3]; }
    for (const k in out) { out[k].g.putImageData(out[k].id, 0, 0); out[k] = out[k].c; }
    SEASON_EX.parts = out; } catch (e) { SEASON_EX.parts = null; }
  return SEASON_EX.parts;
}
const seasonPiece = k => { if (SEASON_EX.force != null) return SEASON_EX.force; const g = (typeof BIGS !== 'undefined' && BIGS.island && BIGS.island.g) || (typeof bigSeason === 'function' ? bigSeason().given : {}) || {}; return clamp((g[k] | 0) / ((typeof BIGS !== 'undefined' ? BIGS.goal : 200) / 6), 0, 1); };   // how far along one part is: its share of the season's fragments
function drawSeasonEx(o, cx, cy) {
  const M = SEASON_EX.meta, im = SEASON_EX.img; if (!M || !im || !im.complete || !im.naturalWidth) return;
  const x = Math.round(o.x - cx), y = Math.round(o.y - cy), fr = k => g.drawImage(im, k * M.w, 0, M.w, M.h, x, y, M.w, M.h), p = seasonPct();
  fr(0); fr(1);   // the stand (its bar empty) and the feet's shadows
  const P = seasonParts();
  if (!P) { const step = Math.min(M.n, Math.floor(p * M.n + 1e-6)); if (step > 0) fr(1 + step); }
  else {   // (14 Dec) the whole T-Rex is always there, faint: each part brightens as the island brings in its fragments (leg fragments, the legs...); the body with the island's total
    const f = { lleg: seasonPiece('lleg'), rleg: seasonPiece('rleg'), tail: seasonPiece('tail'), head: seasonPiece('head'), arm: (seasonPiece('larm') + seasonPiece('rarm')) / 2, body: p };
    if (p >= 1) for (const k in f) f[k] = 1;
    const a0 = g.globalAlpha; for (const k in P) { g.globalAlpha = a0 * (0.2 + 0.8 * f[k]); g.drawImage(P[k], x, y); } g.globalAlpha = a0; }
  const [bx, by, bw, bh] = M.bar, fw = Math.round(bw * p); if (fw > 0) g.drawImage(im, 10 * M.w + bx, by, fw, bh, x + bx, y + by, fw, bh);   // the bar, filled as far as the island has got
}
function seasonTargets(px, py, consider) {   // in front of the stand
  for (const o of W.objs) if (o.k === 'season') { const b = o.box, cx = o.x + b[0] + b[2] / 2, fy = o.y + b[1] + b[3]; const d = footD(o.x + b[0], o.y + b[1], o.x + b[0] + b[2], fy, px, py); if (d < 18) consider('season', o, cx, o.y + b[1] - 8, d, 30, -10); }
}
function seasonUse() {
  const n = typeof bigTotal === 'function' ? Math.min(bigTotal(), BIGS.goal) : 0;
  UI.note(`The ${BIGS.n}`, `${Math.round(seasonPct() * 100)}% built: ${n} of ${BIGS.goal} fragments. Big digs turn up more!`); sfx('pop');
}
