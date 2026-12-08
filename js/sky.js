'use strict';
// Life in the sky (art: tools/src/Birds.aseprite -> assets/props/birds.png, tools/birds_export.py).
//   Birds now and then fly over you: a small bird (blue, red or tan) on its own, or ducks in a V. They fly high: you see them over everything,
//   and their shadows slide over the ground below them. None indoors, none at night.
//   Clouds drift by: only their shadows show, big soft patches crossing the ground with the wind.
// All the timings are in SKY_CFG. sky(dt) moves them (called from tick); skyDraw draws them over the scene (called from render).
const SKY_CFG = {
  birdGap: [18, 45],      // seconds between flights
  duckOdds: 0.3,          // how many of the flights are ducks
  ducks: [3, 6],          // how many ducks in a V
  alt: [55, 80],          // px: how high they fly (how far their shadow is below them)
  cloudGap: [25, 70],     // seconds between clouds
  cloudShade: 0.16,       // how dark a cloud's shadow is at noon
  wind: [11, 3]           // px/s the clouds drift
};
const BIRD_ART = { blue: { y: 0, w: 13, h: 10, face: -1 }, red: { y: 10, w: 13, h: 10, face: -1 }, tan: { y: 20, w: 13, h: 10, face: -1 }, duck: { y: 30, w: 21, h: 16, face: 1 } };   // (face: which way the art looks: the small birds left, the duck right)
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
    SKY.birds.push({ art: ['blue', 'red', 'tan'][Math.floor(Math.random() * 3)], x: cx - ux * D + uy * side, y: cy - uy * D - ux * side, vx: ux * sp, vy: uy * sp, alt: skr(SKY_CFG.alt[0], SKY_CFG.alt[1]), ph: 0, t: 0, glide: skr(0.8, 1.6) });
  }
}
function cloudShape(i) {   // a soft blob of shadow: overlapping circles, blurred
  const w = 220 + (i % 3) * 50, h = Math.round(w * 0.55), c = mk(w, h), q = c.g;
  for (let k = 0; k < 14; k++) { const r = skr(h * 0.2, h * 0.36), x = skr(r + 4, w - r - 4), y = skr(r * 0.7 + 4, h - r * 0.7 - 4), gr = q.createRadialGradient(x, y, 0, x, y, r);   // soft-edged puffs (no canvas blur: phones' Safari lacks it)
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = gr; q.save(); q.translate(x, y); q.scale(1.4, 0.75); q.translate(-x, -y); q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); q.restore(); }
  const d = q.getImageData(0, 0, w, h); for (let p = 3; p < d.data.length; p += 4) { const v = d.data[p] * 1.6, i = p >> 2, dith = ((i % w) + (Math.floor(i / w) & 1)) & 1; d.data[p] = v < 50 ? 0 : v < 110 ? (dith ? 150 : 0) : v < 170 ? 170 : 255; } q.putImageData(d, 0, 0);   // (in a few flat steps with a dithered rim: pixel-art soft, not blurry)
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
function skyDraw(cx, cy, now) {   // over the finished scene: cloud shadows, birds' shadows on the ground, then the birds up high
  const out = typeof BLDG_OUT === 'number' ? BLDG_OUT : 1;   // indoors: no clouds or birds over the room (they fade as you walk in)
  if ((!SKY.birds.length && !SKY.clouds.length) || out <= 0.01) return; const sun = (typeof SUN === 'number' ? SUN : 1) * out, im = ASSET.img.birds;
  if (im && !SKY.dark) { const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.g.globalCompositeOperation = 'source-in'; c.g.fillStyle = '#10141c'; c.g.fillRect(0, 0, im.width, im.height); SKY.dark = c; }   // the birds as dark shapes, for their shadows
  for (const c of SKY.clouds) { const fade = Math.min(1, c.t / 4); g.globalAlpha = SKY_CFG.cloudShade * sun * fade; g.drawImage(c.s, Math.round(c.x - cx), Math.round(c.y - cy)); }
  if (im) for (const b of SKY.birds) {   // the shadow: the bird's shape, dark and flattened, straight below it
    const A = BIRD_ART[b.art], f = birdFrame(b), fl = Math.sign(b.vx || 1) !== A.face, sx = Math.round(b.x - cx), sy = Math.round(b.y - cy);
    g.save(); g.globalAlpha = 0.22 * sun; g.translate(sx, sy); if (fl) g.scale(-1, 1); g.drawImage(SKY.dark, f * A.w, A.y, A.w, A.h, -A.w / 2, -A.h / 4, A.w, A.h / 2); g.restore();
  }
  g.globalAlpha = 1;
  if (im) for (const b of SKY.birds) {
    const A = BIRD_ART[b.art], f = birdFrame(b), fl = Math.sign(b.vx || 1) !== A.face, sx = Math.round(b.x - cx), sy = Math.round(b.y - b.alt - cy);
    g.save(); g.globalAlpha = out; g.translate(sx, sy); if (fl) g.scale(-1, 1); g.drawImage(im, f * A.w, A.y, A.w, A.h, -Math.round(A.w / 2), -Math.round(A.h / 2), A.w, A.h); g.restore();
  }
}
