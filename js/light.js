'use strict';
// Lighting for the painted props. Each prop has a bump map (assets/props/<name>_bump.png, see tools/bump_export.py): grey = how far a pixel sticks out toward you.
// From it the game works out which way every pixel faces, then lights that from three kinds of source:
//  - the sun: one fixed direction (from the upper left and front); shading baked once per sprite, and it fades with SUN, so it goes away at night along with the cast shadows
//  - point lights (furnace window, campfires): they light the pixels that face them, with falloff and flicker, drawn additively after the night tint, plus a soft stepped glow on the ground
// Switch it all off with FEATURES.light = false (data.js).
const LIGHT_K = 0.6, SHADE_K = 0.65;   // how strong the glow and the lighting on props are (1 = as first built), and the sun's shading on props
const SUN_DIR = (() => { const v = [-0.5, 0.62, 0.78], l = Math.hypot(...v); return v.map(a => a / l); })();
let LID = 0;
const LITQ = [];   // props to light with point lights this frame (filled while drawing, used after the night tint)
const LIGHTS = []; // [{ x, y (ground), h (height above ground), z (toward you), r, k, col }]
function sunAmt(h) {   // 0 at night, 1 by day, with dawn and dusk ramps
  const up = clamp((h - 5.5) / 2.5, 0, 1), down = clamp((19.5 - h) / 2.5, 0, 1); return Math.min(up, down);
}
function bumpOf(spr, img) {   // read a bump image into a surface-direction map and bake the sun's light and shade overlays
  const w = img.width, h = img.height, c = mk(w, h); c.g.drawImage(img, 0, 0); const d = c.g.getImageData(0, 0, w, h).data, B = new Float32Array(w * h), A = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { B[i] = d[i * 4] / 10; A[i] = d[i * 4 + 3]; }
  const at = (x, y) => B[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)], n = new Float32Array(w * h * 3), dk = mk(spr.width, spr.height), lt = mk(spr.width, spr.height), od = dk.g.createImageData(spr.width, spr.height), ol = lt.g.createImageData(spr.width, spr.height);
  const flat = SUN_DIR[2];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (A[i] < 9) continue;
    let nx = -(at(x + 1, y) - at(x - 1, y)) / 2, ny = (at(x, y + 1) - at(x, y - 1)) / 2, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; n[i * 3] = nx; n[i * 3 + 1] = ny; n[i * 3 + 2] = nz;
    const sh = nx * SUN_DIR[0] + ny * SUN_DIR[1] + nz * SUN_DIR[2] - flat;   // brighter or darker than a flat face would be
    const k = i * 4; if (sh < -0.04) { od.data[k] = 24; od.data[k + 1] = 30; od.data[k + 2] = 68; od.data[k + 3] = Math.round(clamp(-sh * 1.3, 0, 0.5) * 255); }
    else if (sh > 0.04) { ol.data[k] = 255; ol.data[k + 1] = 242; ol.data[k + 2] = 206; ol.data[k + 3] = Math.round(clamp(sh * 1.0, 0, 0.36) * 255); }
  }
  dk.g.putImageData(od, 0, 0); lt.g.putImageData(ol, 0, 0); spr.nrm = n; spr.bumpv = B; spr.sunD = dk; spr.sunL = lt; spr.lw = w;
}
function lightInit() {
  const I = ASSET.img, pairs = [...STALL_KINDS.flatMap(p => [[SPR[p], p + '_stall'], [SPR[p] && SPR[p].merchant, p + '_merchant']]), [SPR.bench, 'workbench'], [SPR.anvil, 'anvil'], [SPR.hammer, 'hammer']];
  for (const [spr, n] of pairs) if (spr && I[n + '_bump']) { bumpOf(spr, I[n + '_bump']); spr.flat = n !== 'anvil' && n !== 'hammer'; }
  if (SPR.furnace && I.furnace_bump) { bumpOf(SPR.furnace, I.furnace_bump); SPR.furnace.flat = true; }
}
function litProp(o, spr, x, y, fa) {   // after a prop is drawn: its sun shading now, its point lighting later
  if (!FEATURES.light || !spr.nrm) return;
  if (SUN > 0.03) { g.globalAlpha = SUN * SHADE_K * (fa == null ? 1 : fa); g.drawImage(spr.sunD, x, y); g.drawImage(spr.sunL, x, y); g.globalAlpha = 1; }
  LITQ.push({ o, spr, x, y, fa: fa == null ? 1 : fa });
}
function collectLights(now) {   // furnaces and campfires, with their flicker
  LIGHTS.length = 0; if (!FEATURES.light) return; const dark = 0.3 + 0.7 * (1 - SUN);
  for (const o of W.objs) {
    if (o.k === 'furnace') { const fi = furnaceInfo(); if (fi.fire > 0) { const fl = 0.88 + 0.12 * Math.sin(now * 11 + o.x) + 0.05 * Math.sin(now * 23); LIGHTS.push({ o, x: o.x - 4, y: o.y, h: 10, z: 7, r: 62, k: dark * fl * fi.fire, col: [255, 160, 70] }); } }   // the furnace only lights the place while it is burning
    else if (o.k === 'campfire') { const fl = 0.85 + 0.15 * Math.sin(now * 13 + o.x) + 0.06 * Math.sin(now * 29); LIGHTS.push({ o, x: o.x, y: o.y, h: 7, z: 2, r: 70, k: dark * fl * 1.1, col: [255, 170, 80] }); }
  }
}
function lightOverlay(q, now) {   // per pixel: how much does each light (that faces this pixel) add
  const spr = q.spr, o = q.o, w = spr.lw, h = spr.height, step = Math.floor(now * 10), key = step * 4 + LIGHTS.length, sid = spr._id || (spr._id = ++LID); o._lcm = o._lcm || {};
  let e = o._lcm[sid]; if (e && e.key === key) { o._lany = e.any; return e.c; }
  const c = e ? e.c : mk(spr.width, h), id = c.g.createImageData(spr.width, h), D = id.data; let any = false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, nx = spr.nrm[i * 3], ny = spr.nrm[i * 3 + 1], nz = spr.nrm[i * 3 + 2]; if (nz === 0) continue;
    const X = o.x - spr.ax + x, Hh = spr.ay - y, Z = spr.bumpv[i]; let r = 0, gg = 0, b = 0;
    for (const L of LIGHTS) {
      let vx = L.x - X, vy = L.h - Hh, vz = (L.y - o.y) + L.z - Z, dist = Math.hypot(vx, vy, vz);
      if (spr.flat) { vx = L.x - o.x; vy = L.h - spr.ay * 0.4; vz = (L.y - o.y) + L.z; dist = Math.hypot(vx, vy, vz); }   // big props are lit as one piece (one direction and strength for the whole thing), so a wall never gets a round hot spot; only its edges and painted detail catch the light differently
      if (dist >= L.r || dist < 0.5) continue;
      const dn = Math.max(0, (nx * vx + ny * vy + nz * vz) / dist), at = (1 - dist / L.r) ** 2, a = clamp(dn * at * L.k * 1.5 * LIGHT_K, 0, 0.9);
      r += L.col[0] * a; gg += L.col[1] * a; b += L.col[2] * a;
    }
    if (r + gg + b > 2) { const k = i * 4, j = (y * spr.width + x) * 4, m = Math.max(r, gg, b, 1); D[j] = Math.min(255, r); D[j + 1] = Math.min(255, gg); D[j + 2] = Math.min(255, b); D[j + 3] = 255; any = true; }
  }
  c.g.putImageData(id, 0, 0); o._lcm[sid] = { c, key, any }; o._lany = any; return c;
}
// ---- the layers of a frame -----------------------------------------------------------------------------------------------------------------
// ground (terrain, holes, shadows)  ->  night tint  ->  glow on the ground  ->  props and people on their own layer  ->  tint  ->  light on them  ->  laid over the ground
// so the glow lies on the ground only (things standing in it cover it) and every prop and person is lit from its own shape instead.
const EC = document.createElement('canvas'), EG = EC.getContext('2d'), MC = document.createElement('canvas'), MG = MC.getContext('2d');
let ENT_ON = false, LORD = [], LIGHT_VIS = false;
const EM = { c: document.createElement('canvas') }; EM.g = EM.c.getContext('2d');
// Indoors (11 Dec): the shops are lit inside whatever the hour. The building you are in is cut out of the night tint (the street outside stays dark),
// and Bits 'n Bobs has a dodgy fluorescent tube: steady, then stutters, the odd longer brown-out (indoorFlicker, after everything is drawn).
let INDOOR = null, INDOOR_K = 0;   // the building you are standing in (js/game.js sets it each tick), and how far its light has come up (0 to 1)
const INDOOR_FADE = 0.45;   // seconds for the room's light to come up as you walk in, or die away as you leave (12 Dec: it snapped, and looked jittery)
function indoorTick(dt, b) {
  if (b && b !== INDOOR) { INDOOR = b; if (INDOOR_K > 0.5) INDOOR_K = 0.5; try { if (typeof attGreet === 'function') attGreet(b); } catch (e) { } }   // (into another building straight from one: start it half up)
  INDOOR_K = clamp(INDOOR_K + (b ? 1 : -1) * dt / INDOOR_FADE, 0, 1); if (!b && INDOOR_K <= 0) INDOOR = null;
}
function indoorMask(o) {   // the room's own outline (its inside art and front wall, not the roof), once: what gets lit, not the grass round it
  const s = o.spr; if (s._imask) return s._imask; const c = mk(s.width, s.height); if (s.inside) c.g.drawImage(s.inside, 0, 0); else c.g.drawImage(s, 0, 0); if (s.front) c.g.drawImage(s.front, 0, s.height - s.front.height);
  const id = c.g.getImageData(0, 0, s.width, s.height), D = id.data; for (let i = 0; i < D.length; i += 4) { const on = D[i + 3] > 240; D[i] = D[i + 1] = D[i + 2] = 255; D[i + 3] = on ? 255 : 0; }   // (solid pixels only: a see-through edge would light the grass under it)
  c.g.putImageData(id, 0, 0); return s._imask = c;
}
function indoorRect(cx, cy) { const o = INDOOR; if (!o || !o.spr) return null; const s = o.spr; return [o.x - s.ax - cx, o.y - s.ay - cy, s.width, s.height]; }
const INDOOR_TINT = [255, 232, 196];   // the lamps inside at night: warm, a touch dim (multiplied in, scaled by how dark it is outside)
const IM = { c: document.createElement('canvas') }; IM.g = IM.c.getContext('2d');
function nightFill(ctx, x, y, w, h, cx, cy, T) {   // fill the night tint over (x, y, w, h); the building you are in gets the warm inside light instead, cut to its own outline
  const r = indoorRect(cx, cy); if (!r) { ctx.fillRect(x, y, w, h); return; }
  const cw = ctx.canvas.width, ch = ctx.canvas.height; if (IM.c.width !== cw || IM.c.height !== ch) { IM.c.width = cw; IM.c.height = ch; }
  const g2 = IM.g, M = ctx.getTransform(), night = clamp(1 - SUN, 0, 1), tin = INDOOR_TINT.map(v => Math.round(255 - (255 - v) * night));
  g2.setTransform(1, 0, 0, 1, 0, 0); g2.globalCompositeOperation = 'source-over'; g2.clearRect(0, 0, cw, ch);
  g2.setTransform(M); g2.fillStyle = ctx.fillStyle; g2.fillRect(x, y, w, h);   // the night everywhere...
  const V = T ? new DOMMatrix([T.a, T.b, T.c, T.d, T.e, T.f]) : M; g2.setTransform(V); g2.globalCompositeOperation = 'destination-out'; g2.imageSmoothingEnabled = false; g2.globalAlpha = INDOOR_K * INDOOR_K * (3 - 2 * INDOOR_K); g2.drawImage(indoorMask(INDOOR), Math.round(r[0]), Math.round(r[1]));   // ...but not on the building
  const me = T && ME && ME._last; if (me) g2.drawImage(me[0], me[1], me[2]);   /* nor on you, all of you, when you're in there (12 Dec): standing in the doorway you were lit only where you overlapped the room */
  g2.globalAlpha = 1; g2.globalCompositeOperation = 'destination-over'; g2.fillStyle = `rgb(${tin[0]},${tin[1]},${tin[2]})`; g2.setTransform(V); g2.fillRect(Math.round(r[0]), Math.round(r[1]), r[2], r[3]); if (me) g2.fillRect(me[1], me[2], me[0].width, me[0].height);   // (the warm light under the cut-out, so it fills just the building)
  g2.setTransform(1, 0, 0, 1, 0, 0); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(IM.c, 0, 0); ctx.restore();
}
const FLICK = { next: 0, until: 0, kind: 0 };
function flickerK(now) {   // how bright the tube is now (1 = steady)
  if (now > FLICK.until && now > FLICK.next) { const r = Math.random(); FLICK.kind = r < 0.7 ? 1 : r < 0.93 ? 2 : 3; FLICK.until = now + (FLICK.kind === 1 ? 0.15 + Math.random() * 0.45 : FLICK.kind === 2 ? 0.8 + Math.random() * 1.2 : 0.12); FLICK.next = FLICK.until + 1.5 + Math.random() * 6; }
  if (now > FLICK.until) return 1;
  if (FLICK.kind === 1) return Math.sin(now * 70) + Math.sin(now * 23) > 0.3 ? 1 : 0.5;   // a stutter
  if (FLICK.kind === 2) return 0.72 + 0.06 * Math.sin(now * 90) + (Math.random() < 0.08 ? -0.2 : 0);   // a brown-out, buzzing
  return 0.3;   // it nearly goes out
}
function indoorFlicker(cx, cy, now) {
  if (!INDOOR || INDOOR.v !== 'bits') return; const k = 1 - (1 - flickerK(now)) * 0.45 * (0.35 + 0.65 * clamp(1 - SUN, 0, 1));   /* (12 Dec: about half as strong, it was too much) */ if (k > 0.98) return; const r = indoorRect(cx, cy);   // (by day, with daylight through the windows, the flicker shows less)
  g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${Math.round(k * 236)},${Math.round(k * 248)},${Math.round(k * 222)})`;
  { const m = indoorMask(INDOOR), t = m._fl || (m._fl = mk(m.width, m.height)); t.g.globalCompositeOperation = 'source-over'; t.g.clearRect(0, 0, m.width, m.height); t.g.drawImage(m, 0, 0); t.g.globalCompositeOperation = 'source-in'; t.g.fillStyle = g.fillStyle; t.g.fillRect(0, 0, m.width, m.height); g.drawImage(t, Math.round(r[0]), Math.round(r[1])); }   // (the flicker on the building's own outline only)
  g.globalCompositeOperation = 'source-over';
}
function nightTint() { if (W.theme === 'museum') return null; const tc = tintAt(hourNow()).map(v => Math.round(255 - (255 - v) * 0.72)); return tc[0] + tc[1] + tc[2] < 750 ? tc : null; }
function lightGround(cx, cy, now) {
  if (!FEATURES.light) return; const tc = nightTint(); LIGHT_VIS = SUN < 0.9 && LIGHTS.some(L => L.k > 0.02 && L.x > cx - L.r - 40 && L.x < cx + VW + L.r + 40 && L.y > cy - L.r - 40 && L.y < cy + VH + L.r + 60);
  if (tc && LIGHT_VIS) { g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${tc[0]},${tc[1]},${tc[2]})`; nightFill(g, -2, -2, VW + 4, VH + 4, cx, cy); g.globalCompositeOperation = 'source-over'; }   // (with no light on screen the tint is laid over the finished frame instead, in one go: see entEnd)
  g.globalCompositeOperation = 'lighter'; for (const L of LIGHTS) groundGlow(L, cx, cy, now); g.globalCompositeOperation = 'source-over';
}
const GLOW_K = { 0: 0.22, 1: 0.5, 2: 1.15, 3: 0.8, 4: 0.7, 5: 1.0, 6: 0.5 };   // how much of the light each ground takes: pale sand throws it back, grass and dirt soak it up, water barely holds it (it gets glints instead)
const glowCache = {};
function glowSprite(col, r) {   // a smooth round glow, brightest in the middle and eased out to nothing
  const k = col.join(',') + ':' + r; if (glowCache[k]) return glowCache[k]; const w = r * 2, c = mk(w, w), gr = c.g.createRadialGradient(r, r, 0, r, r, r);
  for (let i = 0; i <= 12; i++) { const t = i / 12, a = Math.pow(1 - t, 2.2) * 0.62; gr.addColorStop(t, `rgba(${col[0]},${col[1]},${col[2]},${a.toFixed(3)})`); }
  c.g.fillStyle = gr; c.g.fillRect(0, 0, w, w); return glowCache[k] = c;
}
function groundGlow(L, cx, cy, now) {   // the circle, tile by tile, so each kind of ground answers the light its own way
  const R = Math.round(L.r), x0 = Math.round(L.x - cx), y0 = Math.round(L.y - cy - 3), spr = glowSprite(L.col, R), n = L.k * LIGHT_K * clamp((1 - SUN) * 1.25, 0, 1); if (n < 0.02) return;
  const tx0 = Math.floor((L.x - R) / TS), tx1 = Math.floor((L.x + R) / TS), ty0 = Math.floor((L.y - R) / TS), ty1 = Math.floor((L.y + R) / TS);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const t = typeAt((tx + 0.5) * TS, (ty + 0.5) * TS), f = GLOW_K[t] == null ? 0.8 : GLOW_K[t], sx = tx * TS - cx, sy = ty * TS - cy; if (sx > VW || sy > VH || sx + TS < 0 || sy + TS < 0) continue;
    const u = sx - (x0 - R), v = (sy - y0) * 1 + R; if (u < -TS || v < -TS || u > 2 * R || v > 2 * R) continue; g.globalAlpha = clamp(n * f, 0, 1);
    const su = Math.max(0, u), sv = Math.max(0, v), sw = Math.min(TS, 2 * R - su), sh = Math.min(TS, 2 * R - sv); if (sw <= 0 || sh <= 0) continue; g.drawImage(spr, su, sv, sw, sh, sx + (su - u), sy + (sv - v), sw, sh);
    if (t === 0 || t === 1 || t === 6) { const mid = sx + 8, d = Math.hypot(mid - x0, (sy + 8 - y0) * 1.6) / R; if (d < 1) {   // water: a few warm glints that wink on and off instead of a glow
      g.globalAlpha = clamp(n * (1 - d) * 1.4, 0, 1); g.fillStyle = `rgb(${L.col[0]},${L.col[1]},${L.col[2] - 30})`;
      for (let q = 0; q < 3; q++) if (hash2(tx * 3 + q, ty, Math.floor(now * 3 + q)) < 0.45) g.fillRect(sx + Math.floor(hash2(tx, ty * 3 + q, 5) * 14), sy + Math.floor(hash2(tx + q, ty, 6) * 14), 2, 1);
    } }
  }
  g.globalAlpha = 1;
}
function entBegin() {
  ENT_ON = FEATURES.light && LIGHT_VIS;   // the separate layer is only needed when a light is on screen (the glow lies on the ground under people and props); otherwise everything is drawn straight on and tinted once at the end
  if (!ENT_ON) return; const w = cv.width, h = cv.height;
  if (EC.width !== w || EC.height !== h) { EC.width = w; EC.height = h; MC.width = w; MC.height = h; }
  EG.setTransform(1, 0, 0, 1, 0, 0); EG.clearRect(0, 0, w, h); EG.setTransform(G0.getTransform()); EG.imageSmoothingEnabled = false; g = EG;
}
function warmOf(s) { if (s._warm) return s._warm; const c = mk(s.width, s.height); c.g.drawImage(s, 0, 0); c.g.globalCompositeOperation = 'source-in'; c.g.fillStyle = 'rgb(255,168,84)'; c.g.fillRect(0, 0, s.width, s.height); return s._warm = c; }
function charLight(e, now) {   // a person standing in a light is warmed by it (a warm tint on the sprite's own pixels, strongest on the side facing the light): never brighter or see-through
  const im = e._last; if (!im) return; let k = 0, side = 0;
  for (const L of LIGHTS) { const dx = L.x - e.x, dy = (L.y - e.y) * 1.4, d = Math.hypot(dx, dy); if (d < L.r) { const a = (1 - d / L.r) ** 2 * L.k; k += a; side += dx * a; } }
  if (k < 0.02) return; k = Math.min(k, 1); const [spr, x, y] = im, w = spr.width, h = spr.height, wm = warmOf(spr), left = !(side > 0);
  g.globalCompositeOperation = 'source-atop'; g.globalAlpha = k * 0.12; g.drawImage(wm, x, y); g.globalAlpha = k * 0.09;
  if (left) g.drawImage(wm, 0, 0, w >> 1, h, x, y, w >> 1, h); else g.drawImage(wm, w >> 1, 0, w - (w >> 1), h, x + (w >> 1), y, w - (w >> 1), h);
  g.globalAlpha = 1; g.globalCompositeOperation = 'lighter';
}
function entEnd(cx, cy, now) {
  if (!ENT_ON) { LITQ.length = 0; const tc = FEATURES.light && nightTint(); if (tc) { const T = g.getTransform(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${tc[0]},${tc[1]},${tc[2]})`; nightFill(g, 0, 0, cv.width, cv.height, cx, cy, T); g.globalCompositeOperation = 'source-over'; g.setTransform(T); } if (typeof glowFlush === 'function') glowFlush(); return; }   // (the time of day's tint over ground and everything on it) ENT_ON = false; const tc = nightTint(), w = cv.width, h = cv.height, T = EG.getTransform();
  ENT_ON = false; const tc = nightTint(), w = cv.width, h = cv.height, T = EG.getTransform();   // (lost from the line above into its comment once: without it, with a light on screen nothing standing was drawn)
  if (tc) {   // tint only what is on this layer
    MG.setTransform(1, 0, 0, 1, 0, 0); MG.clearRect(0, 0, w, h); MG.drawImage(EC, 0, 0);
    EG.setTransform(1, 0, 0, 1, 0, 0); EG.globalCompositeOperation = 'multiply'; EG.fillStyle = `rgb(${tc[0]},${tc[1]},${tc[2]})`; nightFill(EG, 0, 0, w, h, cx, cy, T); EG.globalCompositeOperation = 'destination-in'; EG.drawImage(MC, 0, 0); EG.globalCompositeOperation = 'source-over'; EG.setTransform(T);
  }
  // light and glow-in-the-dark are laid down in drawing order on a layer of their own: whatever is drawn after a lit prop (a person standing in front of it...) cuts its light away
  if (EM.c.width !== w || EM.c.height !== h) { EM.c.width = w; EM.c.height = h; }
  const eg = EM.g, LQ = new Map(); for (const q of LITQ) { if (!LQ.has(q.o)) LQ.set(q.o, []); LQ.get(q.o).push(q); } LITQ.length = 0;
  eg.setTransform(1, 0, 0, 1, 0, 0); if (EM.dirty) eg.clearRect(0, 0, w, h); EM.dirty = false; eg.setTransform(T); eg.imageSmoothingEnabled = false; let any = false;   // (cleared only if something was drawn on it last time)
  for (const o of LORD) {
    const qs = LQ.get(o), im = o._last || (o.spr && o.spr.width > 8 && !o.crown && o.k !== 'bpart' ? [o.spr, Math.round(o.x - o.spr.ax - cx), Math.round(o.y - o.spr.ay - cy)] : null);
    if (any && im && !qs) { eg.globalCompositeOperation = 'destination-out'; eg.drawImage(im[0], im[1], im[2]); eg.globalCompositeOperation = 'source-over'; }
    if (qs) for (const q of qs) {   // a prop's pieces go in their own order (the shopkeeper, then the stall in front of him): each piece cuts away what is behind it, then adds its own light
      if (any) { eg.globalCompositeOperation = 'destination-out'; eg.drawImage(q.spr, q.x, q.y); eg.globalCompositeOperation = 'source-over'; }
      if (!LIGHTS.length || !LIGHTS.some(L => Math.abs(L.x - o.x) < L.r + 40 && Math.abs(L.y - o.y) < L.r + 40)) continue; const c = lightOverlay(q, now); if (!o._lany) continue; eg.globalAlpha = q.fa; eg.drawImage(c, q.x, q.y); eg.globalAlpha = 1; any = true;
    }
    if (o.k === 'furnace' && o._emis && o.spr) { eg.drawImage(o._emis, Math.round(o.x - o.spr.ax - cx), Math.round(o.y - o.spr.ay - cy)); any = true; }   // the flames glow while it burns
    if (o.frames && o.k === 'campfire' && o.spr) { const s = o.spr, em = s._em || (s._em = emissive(s)); eg.drawImage(em, Math.round(o.x - s.ax - cx), Math.round(o.y - s.ay - cy)); any = true; }
  }
  eg.globalCompositeOperation = 'source-over'; if (any) { EM.dirty = true; g.globalCompositeOperation = 'lighter'; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(EM.c, 0, 0); g.setTransform(T); g.globalCompositeOperation = 'source-over'; }   // (nothing lit: nothing to add)
  if (LIGHTS.length) { g.globalCompositeOperation = 'lighter'; charLight(ME, now); for (const n of NPCS) charLight(n, now); g.globalCompositeOperation = 'source-over'; }
  g = G0; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(EC, 0, 0); g.restore();
  if (typeof glowFlush === 'function') glowFlush();   // (neon signs: js/buildings.js)
}
function emissive(s) {   // only the bright orange and yellow pixels of a sprite
  const c = mk(s.width, s.height), id = s.g.getImageData(0, 0, s.width, s.height), d = id.data;
  for (let i = 0; i < d.length; i += 4) if (!(d[i + 3] > 200 && d[i] > 190 && d[i + 1] > 80 && d[i + 2] < 150 && d[i] > d[i + 2] * 1.6)) d[i + 3] = 0;
  c.g.putImageData(id, 0, 0); return c;
}
function tintHex(col, tc) {   // a particle's colour in the night tint
  const m = /^#([0-9a-f]{6})$/i.exec(col); if (!m) return col; const n = parseInt(m[1], 16); return `rgb(${Math.round((n >> 16) * tc[0] / 255)},${Math.round((n >> 8 & 255) * tc[1] / 255)},${Math.round((n & 255) * tc[2] / 255)})`;
}
