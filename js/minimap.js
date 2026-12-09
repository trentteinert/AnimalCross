// The minimap, top right: the time and who's online, and a tap opens the map under them (tap again to close): the land around you, a pixel a tile, with you in the middle (white) and the other players here (gold).
// Under it, the time of day and how many players are online. The picture of the whole map is made once per map from its tiles (cheap: one pixel each),
// and the part around you is redrawn a few times a second.
const MINI = { open: false, N: 56, img: null, key: null, area: null, cv: null };
MINI.COL = { 0: [61, 120, 145], 1: [96, 160, 176], 2: [227, 207, 154], 3: [143, 174, 106], 4: [181, 138, 100], 5: [169, 164, 154], 6: [96, 160, 176], 7: [156, 117, 82] };   // deep and shallow water, sand, grass, path, cobble, pond, decking
MINI.build = function () {   // the whole map, a pixel a tile
  const c = mk(MW, MH), id = c.g.createImageData(MW, MH), d = id.data, mus = W.theme === 'museum';
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) {
    const i = ty * MW + tx; let t = GRID[i]; if (typeof DECK !== 'undefined' && DECK && DECK[i]) t = 7;
    let col = mus ? (t === 5 ? [205, 186, 150] : [92, 76, 66]) : (MINI.COL[t] || MINI.COL[3]);
    if (!mus) {
      const pz = PIT && PIT[i] ? PIT[i] / 2 : 0; if (pz > 0) col = [150, 112, 86].map(v => v * Math.pow(0.86, pz - 0.5));   // the dig sites' pits: brown, darker the deeper
      if (CLIFF_GH) { const x = tx * TS + 8, y = ty * TS + 8, lv = cliffLevelAt(x, y) || 0;
        if (lv > 0) { col = col.map(v => Math.min(255, v * (1 + 0.07 * lv))); const below = cliffLevelAt(x, y + TS); if (below != null && below < lv) col = col.map(v => v * 0.6); } }   // higher ground lighter, its south face dark
    }
    d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255;
  }
  c.g.putImageData(id, 0, 0);
  if (!mus) {
    c.g.fillStyle = 'rgb(92,124,74)'; for (const o of W.objs) if (o.k === 'tree') c.g.fillRect(Math.floor(o.x / TS), Math.floor(o.y / TS) - 1, 1, 1);   // trees: a darker dot
    c.g.fillStyle = 'rgb(180,83,58)'; for (const o of W.solids) if (o.k !== 'tree' && o.k !== 'rock' && o.k !== 'decor' && o.k !== 'patch') { const x0 = Math.floor((o.x + o.box[0]) / TS), y0 = Math.floor((o.y + o.box[1]) / TS), x1 = Math.ceil((o.x + o.box[0] + o.box[2]) / TS), y1 = Math.ceil((o.y + o.box[1] + o.box[3]) / TS); c.g.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)); }   // buildings: roof red
  }
  return c;
};
MINI.draw = function () {
  const cv = MINI.cv; if (!cv || !GRID || !ME || EDIT) return;
  const on = document.getElementById('hon'); if (on) { const live = typeof NET !== 'undefined' && NET.on, n = live ? new Set([...NET.peers.values()].map(p => p.name)).size + 1 : 0; on.classList.toggle('show', live); const b = on.querySelector('b'); if (b && b.textContent !== String(n)) b.textContent = n; on.title = n === 1 ? 'Just you online' : n + ' players online'; }
  if (!MINI.open) return;   // (closed: only the count is kept up to date)
  if (MINI.key !== MAPDATA || MINI.area !== AREA || MINI.n !== W.objs.length) { MINI.key = MAPDATA; MINI.area = AREA; MINI.n = W.objs.length; MINI.img = MINI.build(); }
  const N = MINI.N, g = cv.g, px = ME.x / TS, py = (ME.y - 4) / TS;
  const x0 = MW <= N ? -(N - MW) / 2 : clamp(Math.round(px - N / 2), 0, MW - N), y0 = MH <= N ? -(N - MH) / 2 : clamp(Math.round(py - N / 2), 0, MH - N);   // (you in the middle, but never past the map's edge)
  g.fillStyle = W.theme === 'museum' ? '#3a2f29' : 'rgb(61,120,145)'; g.fillRect(0, 0, N, N); g.drawImage(MINI.img, Math.round(-x0), Math.round(-y0));
  const dot = (x, y, col) => { x = Math.round(x - x0); y = Math.round(y - y0); g.fillStyle = 'rgba(34,40,59,.85)'; g.fillRect(x - 2, y - 2, 4, 4); g.fillStyle = col; g.fillRect(x - 1, y - 1, 2, 2); };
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
  const cv = document.getElementById('hmap'); if (!cv) return; cv.width = cv.height = MINI.N; cv.g = cv.getContext('2d'); cv.g.imageSmoothingEnabled = false; MINI.cv = cv;
  const box = document.getElementById('hmini'), flip = e => { e.preventDefault(); e.stopPropagation(); MINI.open = !MINI.open; box.classList.toggle('open', MINI.open); MINI.place(); if (MINI.open) MINI.draw(); if (typeof sfx === 'function') sfx('pop'); };
  box.addEventListener('pointerdown', flip); box.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') flip(e); });   // closed to start with
  setInterval(MINI.draw, 150); addEventListener('resize', () => setTimeout(MINI.place, 50));
};
