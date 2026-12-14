'use strict';
// The season's exhibit in the museum (art: tools/season_export.py -> assets/museum/season.png, season.json): a stand with the T-Rex being put together on it,
// eight steps as the island's fragments come in (bigPct: the same count the community panel shows), and a progress bar on the stand that fills with it.
// Map object {k:'season', x, y} in maps/museum.json (the box's top left). Walk up and press: how far along it is.
const SEASON_EX = { meta: null, img: null };
fetch('assets/museum/season.json').then(r => r.json()).then(j => { SEASON_EX.meta = j; const im = new Image(); im.src = 'assets/museum/season.png'; SEASON_EX.img = im; }).catch(() => { });
const seasonPct = () => SEASON_EX.force != null ? SEASON_EX.force : typeof bigPct === 'function' ? clamp(bigPct(), 0, 1) : 0;   // (force: a test value)
function seasonBoxes() {   // for each step: the rows its new bones take up (top, bottom), from the art (once)
  if (SEASON_EX.boxes !== undefined) return SEASON_EX.boxes; const M = SEASON_EX.meta, im = SEASON_EX.img;
  try { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = M.h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, M.h).data;
    const a = (k, px, py) => d[(py * c.width + k * M.w + px) * 4 + 3] > 0, out = [];
    for (let s = 1; s <= M.n; s++) { let y0 = -1, y1 = -1; for (let py = 0; py < M.h; py++) for (let px = 0; px < M.w; px++) if (a(1 + s, px, py) && (s === 1 || !a(s, px, py))) { if (y0 < 0) y0 = py; y1 = py; }
      out.push(y0 < 0 ? null : [y0, y1]); }
    SEASON_EX.boxes = out; } catch (e) { SEASON_EX.boxes = null; }
  return SEASON_EX.boxes;
}
function drawSeasonEx(o, cx, cy) {
  const M = SEASON_EX.meta, im = SEASON_EX.img; if (!M || !im || !im.complete || !im.naturalWidth) return;
  const x = Math.round(o.x - cx), y = Math.round(o.y - cy), fr = k => g.drawImage(im, k * M.w, 0, M.w, M.h, x, y, M.w, M.h), p = seasonPct();
  fr(0); fr(1);   // the stand (its bar empty) and the feet's shadows
  const step = Math.min(M.n, Math.floor(p * M.n + 1e-6)); if (step > 0) fr(1 + step);   // the skeleton so far (all eight steps only once it's complete)
  if (step < M.n && p > 0) { const bx = seasonBoxes(), b = bx && bx[step]; if (b) {   // (14 Dec) and the next step growing in from the bottom up, as far as the island has got towards it (a few pixels of foot as soon as anything's in)
    const f = p * M.n - step, h = b[1] - b[0] + 1, rows = Math.min(h, Math.max(3, Math.round(f * h))), sy = b[1] + 1 - rows;
    g.drawImage(im, (2 + step) * M.w, sy, M.w, rows, x, y + sy, M.w, rows); } }
  const [bx, by, bw, bh] = M.bar, fw = Math.round(bw * p); if (fw > 0) g.drawImage(im, 10 * M.w + bx, by, fw, bh, x + bx, y + by, fw, bh);   // the bar, filled as far as the island has got
}
function seasonTargets(px, py, consider) {   // in front of the stand
  for (const o of W.objs) if (o.k === 'season') { const b = o.box, cx = o.x + b[0] + b[2] / 2, fy = o.y + b[1] + b[3]; const d = footD(o.x + b[0], o.y + b[1], o.x + b[0] + b[2], fy, px, py); if (d < 18) consider('season', o, cx, o.y + b[1] - 8, d, 30, -10); }
}
function seasonUse() {
  const n = typeof bigTotal === 'function' ? Math.min(bigTotal(), BIGS.goal) : 0;
  UI.note(`The ${BIGS.n}`, `${Math.round(seasonPct() * 100)}% built: ${n} of ${BIGS.goal} fragments. Big digs turn up more!`); sfx('pop');
}
