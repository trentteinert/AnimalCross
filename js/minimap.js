// The minimap, top right: the time and who's online, and a tap opens the map under them (tap again to close): the land around you, a pixel a tile, with you in the middle (white) and the other players here (gold).
// Under it, the time of day and how many players are online. The picture of the whole map is made once per map from its tiles (cheap: one pixel each),
// and the part around you is redrawn a few times a second.
const MINI = { open: false, N: 56, S: 4, img: null, key: null, area: null, cv: null };
MINI.COL = { 0: [61, 120, 145], 1: [96, 160, 176], 2: [227, 207, 154], 3: [143, 174, 106], 4: [181, 138, 100], 5: [169, 164, 154], 6: [96, 160, 176], 7: [156, 117, 82] };   // deep and shallow water, sand, grass, path, cobble, pond, decking
MINI.KINDS = new Set(['cliffrun', 'cstairtop', 'cstair', 'bldg', 'museumback', 'museumground', 'museum', 'museumcols', 'tree', 'well', 'board', 'shop', 'gear', 'ward', 'lamp', 'dprop', 'bridgerail', 'anvil', 'sign']);
MINI.build = function () {   // (15 Dec) the whole map as a little picture, S px a tile: the ground itself scaled down, the water, then the buildings, trees and cliffs drawn small on it (it was a pixel a tile with red boxes for buildings)
  const S = MINI.S, k = S / TS, c = mk(MW * S, MH * S), q = c.g, mus = W.theme === 'museum';
  q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high';
  if (W.terrain) q.drawImage(W.terrain, 0, 0, MW * S, MH * S);
  if (!mus) { const wc = mk(MW, MH), id = wc.g.createImageData(MW, MH), d = id.data;   /* the water, a tile at a time, smoothed: deep and shallow */
    for (let i = 0; i < MW * MH; i++) { const t = GRID[i]; if ((t === 0 || t === 1 || t === 6) && !(DECK && DECK[i])) { const col = MINI.COL[t]; d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 235; } }
    wc.g.putImageData(id, 0, 0); q.drawImage(wc, 0, 0, MW * S, MH * S);
    if (typeof BRIDGES !== 'undefined') for (const b of BRIDGES) if (b.rf) q.drawImage(b.rf, b.rx * k, b.ry * k, b.rf.width * k, b.rf.height * k); }
  const L = W.objs.filter(o => MINI.KINDS.has(o.k) && o.spr && o.spr.width && o.spr.ax != null).sort((a, b) => (a.sy != null ? a.sy : a.y) - (b.sy != null ? b.sy : b.y));
  for (const o of L) { const sp = o.spr; q.drawImage(sp, (o.x - sp.ax) * k, (o.y - sp.ay - (o.up || 0)) * k, sp.width * k, sp.height * k);
    if (o.crown && o.crown.width) { const cr = o.crown; q.drawImage(cr, (o.x - (cr.ax != null ? cr.ax : cr.width / 2)) * k, (o.y - (cr.ay != null ? cr.ay : cr.height)) * k, cr.width * k, cr.height * k); } }
  return c;
};
MINI.draw = function () {
  const cv = MINI.cv; if (!cv || !GRID || !ME || EDIT) return;
  const on = document.getElementById('hon'); if (on) { const live = typeof NET !== 'undefined' && NET.on, n = live ? new Set([...NET.peers.values()].map(p => p.name)).size + 1 : 0; on.classList.toggle('show', live); const b = on.querySelector('b'); if (b && b.textContent !== String(n)) b.textContent = n; on.title = n === 1 ? 'Just you online' : n + ' players online'; }
  if (!MINI.open) return;   // (closed: only the count is kept up to date)
  const nk = W.objs.reduce((n, o) => n + (MINI.KINDS.has(o.k) ? 1 : 0), 0);   /* (only what it draws: holes coming and going don't rebuild it) */
  if (!MINI.img || MINI.key !== MAPDATA || MINI.area !== AREA || MINI.n !== nk) { MINI.key = MAPDATA; MINI.area = AREA; MINI.n = nk; MINI.img = MINI.build(); }
  const N = MINI.N, S = MINI.S, g = cv.g, px = ME.x / TS, py = (ME.y - 4) / TS;
  const x0 = MW <= N ? -(N - MW) / 2 : clamp(Math.round(px - N / 2), 0, MW - N), y0 = MH <= N ? -(N - MH) / 2 : clamp(Math.round(py - N / 2), 0, MH - N);   // (you in the middle, but never past the map's edge)
  g.fillStyle = W.theme === 'museum' ? '#3a2f29' : 'rgb(61,120,145)'; g.fillRect(0, 0, N * S, N * S); g.drawImage(MINI.img, Math.round(-x0 * S), Math.round(-y0 * S));
  const dot = (x, y, col) => { x = Math.round((x - x0) * S); y = Math.round((y - y0) * S); g.fillStyle = 'rgba(34,40,59,.9)'; g.fillRect(x - 4, y - 4, 8, 8); g.fillStyle = col; g.fillRect(x - 3, y - 3, 6, 6); };
  if (typeof NPCS !== 'undefined') for (const p of NPCS) if (p.a === AREA) dot(p.x / TS, p.y / TS, '#f2c14e');
  dot(px, py, '#ffffff');
};
MINI.place = function () {   // the open map must not cover the side buttons: if it would, it moves left to sit beside their column
  const box = document.getElementById('hmini'), menu = document.getElementById('menu'); if (!box) return;
  box.style.marginRight = box.style.marginLeft = '';
  if (!MINI.open || !menu) return;
  const a = box.getBoundingClientRect(), m = menu.getBoundingClientRect();
  if (a.bottom > m.top - 4 && a.left < m.right && a.right > m.left) { const w = m.width + 8 + 'px'; if (document.body.classList.contains('lefty')) box.style.marginLeft = w; else box.style.marginRight = w; }   // (left-handed: the buttons are on the left)
};
MINI.init = function () {   // (called from HUD.init: the box goes where the clock was, and the clock's time and sun stay in it)
  const cv = document.getElementById('hmap'); if (!cv) return; cv.width = cv.height = MINI.N * MINI.S; cv.g = cv.getContext('2d'); cv.g.imageSmoothingEnabled = false; MINI.cv = cv;
  const box = document.getElementById('hmini'), flip = e => { e.preventDefault(); e.stopPropagation(); MINI.open = !MINI.open; box.classList.toggle('open', MINI.open); MINI.place(); if (MINI.open) MINI.draw(); if (typeof sfx === 'function') sfx('pop'); };
  box.addEventListener('pointerdown', flip); box.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') flip(e); });   // closed to start with
  setInterval(MINI.draw, 150); addEventListener('resize', () => setTimeout(MINI.place, 50));
};
