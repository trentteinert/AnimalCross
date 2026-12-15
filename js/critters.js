'use strict';
// (14 Dec) Little life on the ground: butterflies by day (tools/src/Birds.aseprite 'Butterfly vertical' / 'horizontal' -> assets/props/butterfly.png:
// wings shut, wings open), flitting from flower to flower and over the grass, sitting a while with their wings opening now and then, and off in a hurry
// when you come close. Fireflies at night: single warm pixels drifting low over the grass and among the trees, glowing on and off.
// Only round the camera (they come and go out of sight), never in the museum. Drawn over the finished, tinted scene, so a firefly glows.
const CRIT = { bf: [], ff: [], seen: 0 };
const CRIT_CFG = { bf: 7, ff: 26, flee: 30, speed: 34, fast: 85 };
const critOk = () => typeof W !== 'undefined' && W.theme !== 'museum' && W.theme !== 'cave' && typeof ME !== 'undefined' && ME;
function critGrass(x, y) { return typeof typeAt === 'function' && typeAt(x, y) === 3; }
function critPerch(near) {   // somewhere to land: a flower or a bush near by, else a spot of grass
  const cx = near ? near[0] : cam.x + VW / 2, cy = near ? near[1] : cam.y + VH / 2, R = near ? 140 : Math.max(VW, VH) * 0.7;
  const plants = W.objs.filter(o => o.k === 'decor' && o.src && /^(flower|bush)/.test(o.src.d || '') && Math.abs(o.x - cx) < R && Math.abs(o.y - cy) < R && !(o.lv > 0));
  if (plants.length && Math.random() < 0.75) { const o = plants[Math.floor(Math.random() * plants.length)], h = o.spr ? o.spr.height : 8; return [o.x + (Math.random() * 4 - 2), o.y - Math.max(2, Math.round(h * (0.55 + Math.random() * 0.3)))]; }
  for (let k = 0; k < 12; k++) { const x = cx + (Math.random() * 2 - 1) * R, y = cy + (Math.random() * 2 - 1) * R; if (critGrass(x, y)) return [x, y - 1]; }
  return null;
}
function critTick(dt) {
  if (!critOk()) { CRIT.bf.length = 0; CRIT.ff.length = 0; return; }
  const day = typeof SUN === 'number' ? SUN : 1, now = performance.now() / 1000, far = (o, m) => Math.abs(o.x - (cam.x + VW / 2)) > VW / 2 + m || Math.abs(o.y - (cam.y + VH / 2)) > VH / 2 + m;
  // butterflies: by day
  const nb = day > 0.45 ? CRIT_CFG.bf : 0;
  CRIT.bf = CRIT.bf.filter(b => !(far(b, 120) || (b.gone && far(b, 10))));
  while (CRIT.bf.filter(b => !b.gone).length < nb) { const p = critPerch(); if (!p) break; const side = Math.random() < 0.5;   // (in from the edge of the view, or already sitting somewhere off to the side)
    CRIT.bf.push({ x: p[0], y: p[1], tx: p[0], ty: p[1], st: 'sit', t: 1 + Math.random() * 4, ph: Math.random() * 9, vx: 0, vy: 0, col: Math.random() < 0.7 ? 0 : Math.random() < 0.5 ? 1 : 2 }); if (side) break; }
  if (CRIT.bf.length > nb + 2) for (const b of CRIT.bf) if (!b.gone && CRIT.bf.filter(q => !q.gone).length > nb) { b.gone = true; b.st = 'fly'; b.tx = b.x + (Math.random() < 0.5 ? -1 : 1) * 400; b.ty = b.y - 200; }
  for (const b of CRIT.bf) {
    const dMe = Math.hypot(ME.x - b.x, ME.y - 6 - b.y);
    if (dMe < CRIT_CFG.flee && !b.scared) {   // startled: off, away from you, fast
      const a = Math.atan2(b.y - ME.y, b.x - ME.x) + (Math.random() - 0.5) * 1.2, r = 70 + Math.random() * 70; b.st = 'fly'; b.scared = 1.6; b.tx = b.x + Math.cos(a) * r; b.ty = b.y + Math.sin(a) * r - 20; }
    if (b.scared) b.scared = Math.max(0, b.scared - dt) || 0;
    if (b.st === 'sit') { b.t -= dt; if (b.t <= 0) { const p = critPerch([b.x, b.y]); if (p) { b.tx = p[0]; b.ty = p[1]; b.st = 'fly'; } else b.t = 2; } continue; }
    const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy), sp = b.scared ? CRIT_CFG.fast : CRIT_CFG.speed;   // flying: a wobbly line to where it's going
    if (d < 2 && !b.gone) { b.st = 'sit'; b.t = 2 + Math.random() * 6; b.x = b.tx; b.y = b.ty; continue; }
    const wob = Math.sin(now * 7 + b.ph) * 0.9, ux = dx / (d || 1), uy = dy / (d || 1);
    b.vx += ((ux - uy * wob) * sp - b.vx) * Math.min(1, dt * 4); b.vy += ((uy + ux * wob) * sp + Math.sin(now * 11 + b.ph) * 18 - b.vy) * Math.min(1, dt * 4);
    b.x += b.vx * dt; b.y += b.vy * dt;
  }
  // fireflies: at night, over the grass and among the trees
  const nf = day < 0.3 ? Math.round(CRIT_CFG.ff * clamp((0.3 - day) / 0.2, 0, 1)) : 0;
  CRIT.ff = CRIT.ff.filter(f => !far(f, 40));
  for (let k = 0; CRIT.ff.length < nf && k < 30; k++) { const x = cam.x + Math.random() * VW, y = cam.y + Math.random() * VH; if (critGrass(x, y)) CRIT.ff.push({ x, y, hx: x, hy: y, ph: Math.random() * 20, sp: 0.5 + Math.random() * 0.7, z: 3 + Math.random() * 9 }); }
  if (CRIT.ff.length > nf) CRIT.ff.length = nf;
  for (const f of CRIT.ff) { f.x = f.hx + Math.sin(now * 0.31 * f.sp + f.ph) * 14 + Math.sin(now * 0.83 * f.sp + f.ph * 2) * 5; f.y = f.hy + Math.sin(now * 0.27 * f.sp + f.ph * 3) * 9 + Math.cos(now * 0.71 * f.sp + f.ph) * 3;
    if (Math.hypot(ME.x - f.x, ME.y - f.y) < 18) { f.hx += (f.x - ME.x) * dt * 2; f.hy += (f.y - ME.y) * dt * 2; } }   // (drift away from you a little)
}
const BF_TINT = [null, [236, 236, 244], [168, 200, 238]];   // the art's yellow, and now and then a white or a pale blue one
function bfSheet(col) {
  const im = ASSET.img.butterfly; if (!im) return null; if (!col) return im; const k = '_bf' + col; if (CRIT[k]) return CRIT[k];
  const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); const id = c.g.getImageData(0, 0, im.width, im.height), d = id.data, T = BF_TINT[col];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const l = (d[i] + d[i + 1] + d[i + 2]) / 765; d[i] = T[0] * (0.75 + 0.3 * l); d[i + 1] = T[1] * (0.75 + 0.3 * l); d[i + 2] = T[2] * (0.75 + 0.3 * l); }
  c.g.putImageData(id, 0, 0); return CRIT[k] = c;
}
function critDraw(cx, cy, now) {
  if (!critOk()) return;
  for (const b of CRIT.bf) {   // wings: flapping fast in flight; sitting, mostly shut, opening slowly now and then
    const im = bfSheet(b.col); if (!im) break; const fly = b.st === 'fly', open = fly ? Math.floor(now * 14 + b.ph) % 2 : (Math.sin(now * 1.3 + b.ph) > 0.55 ? 1 : 0);
    const row = fly && Math.abs(b.vx) > Math.abs(b.vy) * 1.2 ? 1 : 0, x = Math.round(b.x - cx - 1), y = Math.round(b.y - cy - 1) - (fly ? 4 : 0);
    if (x < -4 || y < -4 || x > VW + 4 || y > VH + 4) continue;
    if (fly) { g.fillStyle = 'rgba(30,24,20,0.18)'; g.fillRect(x, y + 6, 2, 1); }   // (a speck of shadow under it in the air)
    g.drawImage(im, open * 2, row * 2, 2, 2, x, y, 2, 2);
  }
  if (CRIT.ff.length) { const op = g.globalCompositeOperation;
    for (const f of CRIT.ff) { const gl = Math.max(0, Math.sin(now * 1.6 * f.sp + f.ph * 5)); if (gl < 0.05) continue; const x = Math.round(f.x - cx), y = Math.round(f.y - cy - f.z);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = gl * 0.35; g.fillStyle = 'rgb(200,230,90)'; g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3);   // a soft cross of glow
      g.globalAlpha = 0.4 + gl * 0.6; g.fillStyle = 'rgb(240,255,150)'; g.fillRect(x, y, 1, 1); }   // the firefly: one pixel
    g.globalAlpha = 1; g.globalCompositeOperation = op; }
}
