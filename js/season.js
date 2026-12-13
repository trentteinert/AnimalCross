'use strict';
// The season's exhibit in the museum (art: tools/season_export.py -> assets/museum/season.png, season.json): a stand with the T-Rex being put together on it,
// eight steps as the island's fragments come in (bigPct: the same count the community panel shows), and a progress bar on the stand that fills with it.
// Map object {k:'season', x, y} in maps/museum.json (the box's top left). Walk up and press: how far along it is.
const SEASON_EX = { meta: null, img: null };
fetch('assets/museum/season.json').then(r => r.json()).then(j => { SEASON_EX.meta = j; const im = new Image(); im.src = 'assets/museum/season.png'; SEASON_EX.img = im; }).catch(() => { });
const seasonPct = () => SEASON_EX.force != null ? SEASON_EX.force : typeof bigPct === 'function' ? clamp(bigPct(), 0, 1) : 0;   // (force: a test value)
function drawSeasonEx(o, cx, cy) {
  const M = SEASON_EX.meta, im = SEASON_EX.img; if (!M || !im || !im.complete || !im.naturalWidth) return;
  const x = Math.round(o.x - cx), y = Math.round(o.y - cy), fr = k => g.drawImage(im, k * M.w, 0, M.w, M.h, x, y, M.w, M.h), p = seasonPct();
  fr(0); fr(1);   // the stand (its bar empty) and the feet's shadows
  const step = Math.min(M.n, Math.floor(p * M.n + 1e-6)); if (step > 0) fr(1 + step);   // the skeleton so far (all eight steps only once it's complete)
  const [bx, by, bw, bh] = M.bar, fw = Math.round(bw * p); if (fw > 0) g.drawImage(im, 10 * M.w + bx, by, fw, bh, x + bx, y + by, fw, bh);   // the bar, filled as far as the island has got
}
function seasonTargets(px, py, consider) {   // in front of the stand
  for (const o of W.objs) if (o.k === 'season') { const b = o.box, cx = o.x + b[0] + b[2] / 2, fy = o.y + b[1] + b[3]; const d = footD(o.x + b[0], o.y + b[1], o.x + b[0] + b[2], fy, px, py); if (d < 18) consider('season', o, cx, o.y + b[1] - 8, d, 30, -10); }
}
function seasonUse() {
  const n = typeof bigTotal === 'function' ? Math.min(bigTotal(), BIGS.goal) : 0;
  UI.note(`The ${BIGS.n}`, `${Math.round(seasonPct() * 100)}% built: ${n} of ${BIGS.goal} fragments. Big digs turn up more!`); sfx('pop');
}
