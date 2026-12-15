// (14 Dec) Reflections in the water: whatever stands at the water's edge or in it (people, the boat, trees, posts, buildings by the shore) is drawn
// again upside down under its feet, only where there is water (the water's own picture is the mask: foam and the thin water at the shore take
// less of it), faint and a little blue, its rows nudged a pixel by the waves so it shimmers. Drawn by drawWater (js/water.js) over the water and
// under the grass and cliffs that hang over it, from last frame's list of things standing (LORD, js/light.js). At night it darkens with the light.
const RFL = { c: null, g: null, on: true };
const RFL_SKIP = new Set(['leaf', 'hole', 'holeA', 'tip', 'cstairtop', 'bpart', 'rope', 'sign', 'flower', 'grass', 'pebble']);
function rflNearWater(x, y, wd, ht) {   // any water where its reflection would fall: from its feet down as far as it is tall (14 Dec: it only looked 12 px down, so walking towards the water your reflection popped in whole)
  for (let k = 1; k <= ht + 2; k += 3) for (const ox of [0, -wd * 0.35, wd * 0.35]) if (isWater(x + ox, y + k)) return true;
  return false;
}
function waterReflect(cx, cy, now, x0, y0, w, h) {
  if (!RFL.on || !LORD || !LORD.length || W.theme === 'museum' || !WATER.cv) return;
  if (!RFL.c || RFL.c.width !== w || RFL.c.height !== h) { RFL.c = mk(w, h); RFL.g = RFL.c.g; }
  const R = RFL.g; R.setTransform(1, 0, 0, 1, 0, 0); R.globalCompositeOperation = 'source-over'; R.globalAlpha = 1; R.clearRect(0, 0, w, h); R.imageSmoothingEnabled = false;
  const dx = (RFL.cx == null ? cx : RFL.cx) - cx, dy = (RFL.cy == null ? cy : RFL.cy) - cy;   // (people's pictures were placed against last frame's camera)
  let top = 1e9, bot = -1e9;
  for (const o of LORD) {
    const brg = (o === ME || o.k === 'npc' || o.k === 'pet') && (o.elev || 0) > 0.5 && typeof BRIDGES !== 'undefined' ? BRIDGES.find(b => o.x >= b.x0 && o.x <= b.x1 && o.y >= b.y0 && o.y <= b.y1) : null;   /* (15 Dec) up on a bridge: mirrored about the water at the bridge's foot */
    if (brg && o._last) { const [im, lx, ly] = o._last; if (!im) continue; const ix = lx + dx, iy = ly + dy, fy = brg.y1 - cy; R.setTransform(1, 0, 0, -1, cx - x0, cy - y0 + 2 * fy); R.drawImage(im, ix, iy); top = Math.min(top, fy); bot = Math.max(bot, fy + (fy - iy) + 2); continue; }
    if (!o || RFL_SKIP.has(o.k) || o.crown || (o.elev || 0) > 0.5 || (o.lv | 0) > 0) continue;
    if (o.k === 'dprop' && typeof DOCK_WL !== 'undefined' && DOCK_WL[o.v] && o.spr && o.spr.ax != null) {   // (14 Dec) the dock and the boat stand in the water: mirrored at their own water line. Of the dock only its front edge and posts
      const sp = o.spr, wl = DOCK_WL[o.v], s0 = DOCK_PIECES[o.v] && DOCK_PIECES[o.v].flat ? Math.max(0, wl - 6) : 0, ix = Math.round(o.x - sp.ax - cx), iy = Math.round(o.y - sp.ay - cy), fy = iy + wl;   // show: a flat deck seen from above has no reflection
      if (ix > VW + 8 || ix + sp.width < -8 || fy > VH + 4 || fy + wl < -4) continue;
      R.setTransform(1, 0, 0, -1, cx - x0, cy - y0 + 2 * fy); R.drawImage(sp, 0, s0, sp.width, wl - s0, ix, iy + s0, sp.width, wl - s0);
      top = Math.min(top, fy); bot = Math.max(bot, fy + wl - s0 + 2); continue; }
    if (o.k === 'dprop' && typeof DOCK_PIECES !== 'undefined' && DOCK_PIECES[o.v] && DOCK_PIECES[o.v].flat) continue;
    let im, ix, iy;
    if ((o === ME || o.k === 'npc') && o._last) { if (o === ME && (ME.elev || 0) > 0.5) continue; [im, ix, iy] = o._last; ix += dx; iy += dy; }   // (on the shore too: wherever the reflection falls on water)
    else if (o.spr && o.spr.width > 3 && o.spr.ax != null) { im = o.spr; ix = Math.round(o.x - o.spr.ax - cx); iy = Math.round(o.y - o.spr.ay - cy); }
    else continue;
    if (!im || !im.width || ix > VW + 8 || ix + im.width < -8) continue;
    const sb = o === ME ? ME.sub || 0 : (o.k === 'npc' ? o.sub || 0 : 0), fy = Math.round(o.y - cy - (sb > 0.03 && typeof WADE_MAX !== 'undefined' ? WADE_MAX * sb : 0)); if (fy > VH + 4 || fy + im.height < -4) continue;   // (wading or swimming: the water line on them, and only what is above it)
    const sh = Math.min(im.height, fy - iy); if (sh <= 0) continue;
    if (!rflNearWater(o.x, o.y, im.width, Math.min(im.height, o.y - cy - iy + 2))) continue;
    R.setTransform(1, 0, 0, -1, cx - x0, cy - y0 + 2 * fy); R.drawImage(im, 0, 0, im.width, sh, ix, iy, im.width, sh);   // (flipped about its feet: a point y above them lands as far below)
    top = Math.min(top, fy); bot = Math.max(bot, fy + sh + 2);
  }
  if (typeof BRIDGES !== 'undefined' && AREA === 'island') for (const b of BRIDGES) {   /* (15 Dec) the bridges, mirrored about their foot where it meets the water */
    if (!b.rf) continue; const ix = b.rx - cx, iy = b.ry - cy, fy = b.y1 - cy; if (ix > VW + 8 || ix + b.rf.width < -8 || fy > VH + 4 || fy + b.rf.height < -4) continue;
    R.setTransform(1, 0, 0, -1, cx - x0, cy - y0 + 2 * fy); R.drawImage(b.rf, ix, iy); top = Math.min(top, fy); bot = Math.max(bot, fy + (b.y1 - b.ry) + 2); }
  RFL.cx = cx; RFL.cy = cy;
  if (top > bot) return;
  R.setTransform(1, 0, 0, 1, 0, 0);
  R.globalCompositeOperation = 'destination-in'; R.drawImage(WATER.cv, 0, 0);   // only on the water
  R.globalCompositeOperation = 'source-atop'; R.fillStyle = 'rgba(70,122,138,0.5)';   /* (lighter: a reflection, not a shadow) */ R.fillRect(0, 0, w, h);   // the water's colour in it
  const tc = typeof nightTint === 'function' && FEATURES.light ? nightTint() : null;
  if (tc) { const dk = clamp(1 - (tc[0] + tc[1] + tc[2]) / 765, 0, 0.85) * 0.45;   /* (15 Dec: less: at night they all but vanished) */ if (dk > 0.02) { R.fillStyle = `rgba(8,14,30,${dk})`; R.fillRect(0, 0, w, h); } }   // (dark with the night)
  R.globalCompositeOperation = 'source-over';
  const ry0 = clamp(Math.floor(top - (y0 - cy)), 0, h), ry1 = clamp(Math.ceil(bot - (y0 - cy)), 0, h), ox = x0 - cx, oy = y0 - cy;
  g.save(); g.globalAlpha = 0.28;   /* (14 Dec: subtler) */
  for (let py = ry0; py < ry1; py += 2) {   // the rows in pairs, each nudged sideways by the waves (whole pixels)
    const wy = y0 + py, off = Math.round(Math.sin(wy * 0.42 + now * 2.6) * 0.7 + Math.sin(wy * 0.13 - now * 1.3) * 0.5);
    g.drawImage(RFL.c, 0, py, w, Math.min(2, ry1 - py), ox + off, oy + py, w, Math.min(2, ry1 - py));
  }
  g.restore();
}
