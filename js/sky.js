'use strict';
// Life in the sky (art: tools/src/Birds.aseprite -> assets/props/birds.png, tools/birds_export.py).
//   Birds now and then fly over you: a small bird (blue, red or tan) on its own, or ducks in a V. They fly high: you see them over everything,
//   and their shadows slide over the ground below them. None indoors, none at night.
//   Clouds drift by: only their shadows show, big crisp-edged patches crossing the ground with the wind.
// All the timings are in SKY_CFG. sky(dt) moves them (called from tick); skyDraw draws them over the scene (called from render).
const SKY_CFG = {
  birdGap: [18, 45],      // seconds between flights
  duckOdds: 0.3,          // how many of the flights are ducks
  ducks: [3, 6],          // how many ducks in a V
  alt: [55, 80],          // px: how high they fly (how far their shadow is below them)
  cloudGap: [25, 70],     // seconds between clouds
  cloudShade: 0.11,       // how dark a cloud's shadow is at noon (12 Dec: half as dark, was 0.22)
  wind: [11, 3]           // px/s the clouds drift
};
const BIRD_ART = { blue: { y: 0, w: 13, h: 10, face: -1 }, red: { y: 10, w: 13, h: 10, face: -1 }, tan: { y: 20, w: 13, h: 10, face: -1 }, duck: { y: 30, w: 21, h: 16, face: 1 }, gull: { y: 46, w: 19, h: 15, face: -1 } };   // (13 Dec: the seagull, over the Shores)   // (face: which way the art looks: the small birds left, the duck right)
const skyOn = () => true;   // (for a settings switch later)
const SKY = { birds: [], clouds: [], tb: 8, tc: 4, shapes: null };
const skr = (a, b) => a + Math.random() * (b - a);
const skyOk = () => skyOn() && W.theme !== 'museum' && W.theme !== 'cave' && !(typeof EDIT !== 'undefined' && EDIT) && !(typeof isNight === 'function' && isNight());

function skyFlight() {   // a flight across the screen, passing near you
  const dir = Math.random() < 0.5 ? 1 : -1, cx = cam.x + VW / 2, cy = cam.y + VH / 2, ang = skr(-0.35, 0.35), vx = Math.cos(ang) * dir, vy = Math.sin(ang);
  const x0 = cx - vx * (VW / 2 + 80), y0 = cy + skr(-VH * 0.3, VH * 0.3) - vy * (VW / 2 + 80);   // starts off screen, aimed through the middle
  if (Math.random() < SKY_CFG.duckOdds) {
    const n = Math.round(skr(SKY_CFG.ducks[0], SKY_CFG.ducks[1] + 0.99)), sp = skr(48, 60), alt = skr(SKY_CFG.alt[0], SKY_CFG.alt[1]);
    for (let i = 0; i < n; i++) { const row = Math.ceil(i / 2), side = i === 0 ? 0 : i % 2 ? 1 : -1;   // the V: a leader, then pairs behind it to each side
      SKY.birds.push({ art: 'duck', x: x0 - vx * row * 13 - vy * side * row * 11, y: y0 - vy * row * 13 + vx * side * row * 11, vx: vx * sp, vy: vy * sp, alt: alt + skr(-3, 3), ph: Math.random() * 7, t: 0 }); }
  } else {   // a small bird: its art flies down to the south-west at 45 degrees; half of them go south-east instead (the art flipped)
    const ux = Math.SQRT1_2 * (Math.random() < 0.5 ? -1 : 1), uy = Math.SQRT1_2, D = Math.max(VW, VH) / 2 + 60, side = skr(-VW * 0.3, VW * 0.3), sp = skr(62, 80);
    const shore = typeof digZoneAt === 'function' && ME && (digZoneAt(ME.x, ME.y) || {}).id === 'shores';   // (on the Shores: seagulls)
    SKY.birds.push({ art: shore && Math.random() < 0.85 ? 'gull' : ['blue', 'red', 'tan'][Math.floor(Math.random() * 3)], x: cx - ux * D + uy * side, y: cy - uy * D - ux * side, vx: ux * sp, vy: uy * sp, alt: skr(SKY_CFG.alt[0], SKY_CFG.alt[1]), ph: 0, t: 0, glide: skr(0.8, 1.6) });
  }
}
function cloudShape(i) {   // a blob of shadow: overlapping puffs, cut to a crisp outline
  const w = 220 + (i % 3) * 50, h = Math.round(w * 0.55), c = mk(w, h), q = c.g;
  for (let k = 0; k < 14; k++) { const r = skr(h * 0.2, h * 0.36), x = skr(r + 4, w - r - 4), y = skr(r * 0.7 + 4, h - r * 0.7 - 4), gr = q.createRadialGradient(x, y, 0, x, y, r);   // soft-edged puffs (no canvas blur: phones' Safari lacks it)
    gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = gr; q.save(); q.translate(x, y); q.scale(1.4, 0.75); q.translate(-x, -y); q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); q.restore(); }
  { const id = q.getImageData(0, 0, w, h), d = id.data; for (let k = 3; k < d.length; k += 4) d[k] = d[k] > 70 ? 200 : 0; q.putImageData(id, 0, 0); }   // a hard edge: one even shade inside the outline, nothing outside (Trenton: a crisp line, not a soft fade). 70: where the outline falls on the blurry puffs; 200: as dark as the old middles
  return c;
}
function sky(dt) {
  if (!skyOk()) { SKY.birds.length = 0; SKY.clouds.length = 0; return; }
  if ((SKY.tb -= dt) <= 0) { SKY.tb = skr(SKY_CFG.birdGap[0], SKY_CFG.birdGap[1]); skyFlight(); }
  if ((SKY.tc -= dt) <= 0) { SKY.tc = skr(SKY_CFG.cloudGap[0], SKY_CFG.cloudGap[1]);
    if (!SKY.shapes) SKY.shapes = [0, 1, 2, 3].map(cloudShape); const s = SKY.shapes[Math.floor(Math.random() * 4)], [wx, wy] = SKY_CFG.wind;
    SKY.clouds.push({ s, x: cam.x - s.width - 20, y: cam.y + skr(-s.height * 0.5, VH - s.height * 0.5) - wy / wx * (s.width + 20), t: 0 }); }   // from upwind (west), crossing the view
  for (const b of SKY.birds) { b.x += b.vx * dt; b.y += b.vy * dt; b.t += dt; }
  SKY.birds = SKY.birds.filter(b => b.t < 4 || (b.x > cam.x - 140 && b.x < cam.x + VW + 140 && b.y > cam.y - 140 && b.y < cam.y + VH + 160));
  for (const c of SKY.clouds) { c.x += SKY_CFG.wind[0] * dt; c.y += SKY_CFG.wind[1] * dt; c.t += dt; }
  SKY.clouds = SKY.clouds.filter(c => c.x < cam.x + VW + 40 && c.t < 200);
}
function birdFrame(b) {   // the ducks flap all the way; a small bird flaps, then glides a moment with its wings out
  if (b.art === 'duck') return Math.floor(b.t * 10 + b.ph) % 7; const p = b.t % (b.glide + 0.9); return p < 0.9 ? Math.floor(p * 10) % 7 : 0;
}
const skySnap = v => { const k = (typeof Z === 'number' ? Z : 1) * (typeof DPR === 'number' ? DPR : 1); return Math.round(v * k) / k; };   // to the nearest screen pixel, not the nearest game pixel: smooth movement, still sharp
function skyGround(cx, cy) {   // the birds' shadows, on the ground with the holes and footprints: trees, rocks and people drawn after it stand in front of them (game.js)
  const out = typeof BLDG_OUT === 'number' ? BLDG_OUT : 1, im = ASSET.img.birds;
  if (!SKY.birds.length || out <= 0.01 || !im || !skyOk()) return; const sun = (typeof SUN === 'number' ? SUN : 1) * out;
  if (!SKY.dark) { const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.g.globalCompositeOperation = 'source-in'; c.g.fillStyle = '#10141c'; c.g.fillRect(0, 0, im.width, im.height); SKY.dark = c; }   // the birds as dark shapes
  for (const b of SKY.birds) {   // the bird's shape, dark and flattened, straight below it
    const A = BIRD_ART[b.art], f = birdFrame(b), fl = Math.sign(b.vx || 1) !== A.face, sx = skySnap(b.x - cx), sy = skySnap(b.y - cy);
    g.save(); g.globalAlpha = 0.22 * sun; g.translate(sx, sy); if (fl) g.scale(-1, 1); g.drawImage(SKY.dark, f * A.w, A.y, A.w, A.h, -A.w / 2, -A.h / 4, A.w, A.h / 2); g.restore();
  }
}
function skyDraw(cx, cy, now) {   // over the finished scene: cloud shadows (on trees and roofs too), then the birds up high
  const out = typeof BLDG_OUT === 'number' ? BLDG_OUT : 1;   // indoors: no clouds or birds over the room (they fade as you walk in)
  if ((!SKY.birds.length && !SKY.clouds.length) || out <= 0.01) return; const sun = (typeof SUN === 'number' ? SUN : 1) * out, im = ASSET.img.birds;
  if (im && !SKY.dark) { const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.g.globalCompositeOperation = 'source-in'; c.g.fillStyle = '#10141c'; c.g.fillRect(0, 0, im.width, im.height); SKY.dark = c; }   // the birds as dark shapes, for their shadows
  const sh = shadeOpen(cx, cy), g0 = g; if (sh) g = sh;   // the shadows are drawn on a layer of their own, so on buildings they can be moved to where they really fall (shadeClose)
  for (const c of SKY.clouds) { const fade = Math.min(1, c.t / 4); g.globalAlpha = SKY_CFG.cloudShade * sun * fade; g.drawImage(c.s, skySnap(c.x - cx), skySnap(c.y - cy)); }
  g.globalAlpha = 1; if (sh) { g = g0; shadeClose(); }
  if (im) for (const b of SKY.birds) {
    const A = BIRD_ART[b.art], f = birdFrame(b), fl = Math.sign(b.vx || 1) !== A.face, sx = skySnap(b.x - cam.x), sy = skySnap(b.y - b.alt - cam.y);   // (up in the sky: placed by the camera's exact spot, not the ground's whole pixels, so it glides smoothly while you walk)
    g.save(); g.globalAlpha = out; g.translate(sx, sy); if (fl) g.scale(-1, 1); g.drawImage(im, f * A.w, A.y, A.w, A.h, -Math.round(A.w / 2), -Math.round(A.h / 2), A.w, A.h); g.restore();
  }
}

// ---- shadows from the sky on buildings ----
// A cloud's or a bird's shadow falls straight down. On flat ground it shows where it is drawn, but a roof is up in the air and a front wall stands upright:
//   a roof shows the shadow on the ground it covers (that ground would be drawn lower down the screen, by the building's height),
//   a front wall shows, all the way up, the shadow at its foot (so a cloud's edge sweeps across a wall as a straight vertical line).
// SHADE_PROF: for each building, which row of its picture each row shows the shadow of (rows counted in the building's own picture).
//   roof: the first row of the front wall (above it is the roof); foot: the ground line under the wall.
const SHADE_TILT = 0.7;   // the sun stands a little to the south, so shadows fall a little to the north: a front wall shows, each px further up it, the ground this many px further north (behind it),
//   and a roof the ground a little less far south than straight below it.
//   (0 would be the sun straight overhead: the whole wall would show the one row at its foot, and a bird's small shadow became a streak the height of the wall)
const SHADE_PROF = {
  matt: { roof: 72, foot: 180 }, bits: { roof: 69, foot: 178 }, thrift: { roof: 102, foot: 179 },
  museum: r => r < 82 ? r + 64 - SHADE_TILT * 52 : r < 134 ? 146 - SHADE_TILT * (134 - r) : r < 138 ? r + 12 : r < 167 ? (r + 117.9) / 1.7059 : r };   // the museum: roof, then the wall and columns (standing on the porch, 12 px up), the porch, the steps down, the ground
const SHADE = { L: null, segs: {}, pool: [], list: [], sil: null, M: 120 };   // M: how far below the screen the shadows are drawn too (a roof can show the shadow of ground off the bottom of the screen)
function shadeSegs(key, h) {   // a building's rows as runs drawn with one drawImage each: a run of rows showing a run of ground rows, evenly stretched (k: ground rows per row; 0 for a wall)
  if (SHADE.segs[key]) return SHADE.segs[key]; const P = SHADE_PROF[key], f = typeof P === 'function' ? P : r => r < P.roof ? r + (P.foot - P.roof) * (1 - SHADE_TILT) : P.foot - SHADE_TILT * (P.foot - r), segs = []; let cur = null;
  for (let r = 0; r < h; r++) { const s = f(r);
    if (cur && Math.abs(s - (cur.s0 + cur.k * (r - cur.r0))) < 0.01) { cur.n++; continue; }
    if (cur && cur.n === 1) { cur.k = s - cur.s0; cur.n = 2; continue; }
    cur = { r0: r, n: 1, s0: s, k: 0 }; segs.push(cur); }
  return SHADE.segs[key] = segs;
}
function shadeMuseumSil(s) {   // the museum's outline: all its pieces together
  if (SHADE.sil) return SHADE.sil; const c = mk(s.width, s.height); for (const p of [s.ground, s, s.door, s.cols]) if (p) c.g.drawImage(p, 0, 0); return SHADE.sil = c;
}
function shadeOpen(cx, cy) {   // the buildings on screen; if there are any, a fresh shadow layer (drawn on like the screen) to draw the shadows on
  const list = SHADE.list; list.length = 0; if (!W || !W.objs || typeof G0 === 'undefined') return null;
  for (const o of W.objs) {
    let key, sil, a = 1;
    if (o.k === 'bldg' && o.spr && o.spr.m && o.src) { key = o.src.v; sil = o.spr; a = o.fade == null ? 1 : o.fade; }
    else if (o.k === 'museum' && o.spr && o.spr.ground) { key = 'museum'; sil = shadeMuseumSil(o.spr); }
    else continue;
    if (!SHADE_PROF[key] || a <= 0.01) continue;
    const bx = Math.round(o.x - (o.spr.ax || 0) - cx), by = Math.round(o.y - (o.spr.ay || 0) - cy);
    if (bx + sil.width < 0 || bx > VW || by + sil.height < 0 || by > VH) continue;
    list.push({ key, sil, a, bx, by });
  }
  if (!list.length) return null;
  const T = G0.getTransform(), w = cv.width, h = cv.height + Math.ceil(SHADE.M * T.a);
  if (!SHADE.L || SHADE.L.width !== w || SHADE.L.height !== h) SHADE.L = mk(w, h);
  const q = SHADE.L.g; q.setTransform(1, 0, 0, 1, 0, 0); q.globalAlpha = 1; q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, w, h); q.setTransform(T); q.imageSmoothingEnabled = false; SHADE.T = T;
  return q;
}
function shadeClose() {   // move the shadow on each building to where it falls, then lay the layer over the screen
  const L = SHADE.L, q = L.g, T = SHADE.T, K = T.a, list = SHADE.list; q.setTransform(1, 0, 0, 1, 0, 0); q.globalAlpha = 1;
  list.forEach((b, i) => {   // first each building's own shadow, from the layer as drawn ...
    const w = b.sil.width, h = b.sil.height, pw = Math.ceil(w * K), ph = Math.ceil(h * K), dx = b.bx * K + T.e, dy = b.by * K + T.f;
    let P = SHADE.pool[i]; if (!P || P.width < pw || P.height < ph) P = SHADE.pool[i] = mk(Math.max(pw, P ? P.width : 0), Math.max(ph, P ? P.height : 0));
    const pg = P.g; pg.globalCompositeOperation = 'source-over'; pg.clearRect(0, 0, P.width, P.height); pg.imageSmoothingEnabled = true;
    for (const s of shadeSegs(b.key, h)) {
      const sh = s.k ? s.k * s.n * K : 1; pg.drawImage(L, dx, dy + s.s0 * K, w * K, sh, 0, s.r0 * K, w * K, s.n * K); }
    pg.imageSmoothingEnabled = false; pg.globalCompositeOperation = 'destination-in'; pg.drawImage(b.sil, 0, 0, w * K, h * K); pg.globalCompositeOperation = 'source-over';   // only where the building is
    b.P = P; b.dx = dx; b.dy = dy; b.pw = w * K; b.ph = h * K;
  });
  q.imageSmoothingEnabled = false;
  for (const b of list) { q.globalAlpha = b.a; q.globalCompositeOperation = 'destination-out'; q.drawImage(b.sil, b.dx, b.dy, b.pw, b.ph); }   // ... then the shadow as drawn taken off the building ...
  q.globalCompositeOperation = 'source-over';
  for (const b of list) { q.globalAlpha = b.a; q.drawImage(b.P, 0, 0, b.pw, b.ph, b.dx, b.dy, b.pw, b.ph); }   // ... and the moved one put on instead
  q.globalAlpha = 1; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(L, 0, 0, cv.width, cv.height, 0, 0, cv.width, cv.height); g.restore();
}

// (13 Dec) Ducks floating on the water (placed in the editor: 'duckw'). Each paddles slowly round its spot, turning as it goes, bobbing,
// its underside seen through the water with a rippling line where it meets it (like the dock's posts and the boat: js/buildings.js)
const DUCKW = { wl: 6, r: [14, 5], sp: [0.15, 0.11] };   // the water line (row of the picture); how far it wanders (x, y); how fast
function duckSpr(flip) {   // the duck, facing right (as drawn) or left
  const k = flip ? '_duckL' : '_duckR'; if (SPR[k]) return SPR[k]; const im = ASSET.img.duckw; if (!im || !im.width) return null;
  const c = mk(im.width, im.height); if (flip) { c.g.translate(im.width, 0); c.g.scale(-1, 1); } c.g.drawImage(im, 0, 0); c.ax = Math.floor(im.width / 2); c.ay = im.height - 1; return SPR[k] = c;
}
function duckPos(o, now) { const a = now * DUCKW.sp[0] + o.ph, b = now * DUCKW.sp[1] + o.ph * 2; return { x: o.hx + Math.sin(a) * DUCKW.r[0], y: o.hy + Math.sin(b) * DUCKW.r[1], left: Math.cos(a) < 0 }; }
function duckDraw(o, cx, cy, now) {
  const p = duckPos(o, now), sp = duckSpr(p.left); if (!sp) return; o.x = p.x; o.y = p.y;
  const bob = Math.round(Math.sin(now * 2.3 + o.ph * 5) * 0.7), qx = Math.round(p.x - sp.ax - cx), qy = Math.round(p.y - sp.ay - cy) + bob;
  g.drawImage(dockSub(sp, DUCKW.wl), qx, qy); dockRipple(sp, DUCKW.wl - bob, qx, qy, now);
}
