'use strict';
// Pets: a little creature that follows its player around (art: tools/src/Characters.aseprite -> tools/npc_export.py -> assets/chars/pet_<id>.png).
// Four ways to walk (w e s n) and an idle that plays in spurts. Bought from Fossil Fran for bone fragments (PET_INFO; S.pets: the ones you own, S.petOut: the one with you).
// Everyone sees it: yours goes out with your look (js/net.js netLook 'pet'), so other players' pets come in on theirs (o.pet).
const PET_INFO = { bones: { n: 'Bones', d: 'A little fossil dog who follows you around', frag: 10 } };   // (10 fragments: a price for testing)
const PET_OF = o => { const id = o === ME ? S.petOut : o && o.pet; return id && PET_INFO[id] ? id : null; };
function petPic(id) {   // his picture for a shop row: facing you, the first frame (a data URL; '' until his art is in)
  const M = petMeta(id); if (!M) return ''; if (PET_INFO[id].pic) return PET_INFO[id].pic; const r = Math.max(0, M.rows.indexOf('s')), c = mk(M.w, M.h); c.g.drawImage(PET_IMG[id], 0, r * M.h, M.w, M.h, 0, 0, M.w, M.h); return PET_INFO[id].pic = c.toDataURL();
}
function petBuy(id) {
  const P = PET_INFO[id]; if (!P) return; S.pets = S.pets || {};
  if (S.pets[id]) { S.petOut = S.petOut === id ? null : id; UI.toast(S.petOut ? P.n + ' is with you' : P.n + ' is resting at home', 'info'); }
  else if ((S.frag | 0) < P.frag) { UI.toast(`${P.n} costs ${P.frag} bone fragments (you have ${S.frag | 0})`, 'info'); sfx('no'); return; }
  else { S.frag -= P.frag; S.pets[id] = Date.now(); S.petOut = id; UI.banner(P.n + ' is yours!', 'He follows you everywhere. Fran can send him home and back'); sfx('rare'); }
  saveState(); HUD.drawStats(); UI.openFragShop(true);
}
{ const tc = UI.taskClick; UI.taskClick = function (a, p, p2) { if (a === 'petbuy') { petBuy(p); return true; } return tc ? tc(a, p, p2) : false; }; }
const PETS = new Map();   // owner -> pet
const PET_IMG = {};
const PET_WALK = 50, PET_ROAM = 26, PET_FAR = 260;   // px/s: his walk (a little quicker to catch up), his amble when he wanders; past PET_FAR away he just appears by you
const PET_LEASH = 40, PET_NEAR = 30;   // px: he sets off after you once you are this far away, and wanders within PET_NEAR of you while you stand still
function petMeta(id) { const M = NPCART.meta && NPCART.meta.pets && NPCART.meta.pets[id]; if (!M) return null; if (!PET_IMG[id]) { PET_IMG[id] = new Image(); PET_IMG[id].src = 'assets/chars/pet_' + id + '.png'; } return PET_IMG[id].complete && PET_IMG[id].naturalWidth ? M : null; }
function petsTick(dt, now) {   // each frame: who has a pet, and each pet walks after its owner, or wanders about near them
  const owners = [ME, ...(typeof NPCS !== 'undefined' ? NPCS : [])].filter(o => o && PET_OF(o));
  for (const [o] of PETS) if (!owners.includes(o)) PETS.delete(o);
  for (const o of owners) {
    let p = PETS.get(o); const id = PET_OF(o);
    if (!p || p.id !== id) { p = { k: 'pet', id, x: o.x - 12, y: o.y + 2, dir: 's', moving: false, t: 0, st: {}, goal: null, rest: now + 1 }; PETS.set(o, p); }
    const oe = o === ME ? (ME.elev || 0) : (o.elev || 0); p.area = o === ME ? AREA : o.a;
    { const pe = petGround(p, oe); p.elev = p.elev == null ? pe : p.elev + (pe - p.elev) * Math.min(1, dt * 18); }   // (14 Dec) his height from where HE stands (a cliff top, a stair, the ground), not from you: he no longer sinks into a cliff beside you
    { const wd = AREA === p.area && typeof wetAt === 'function' && wetAt(p.x, p.y - 1) && !(p.elev > 0.5) && !(typeof DECK !== 'undefined' && DECK[Math.floor((p.y - 1) / TS) * MW + Math.floor(p.x / TS)] > 0) ? Math.min(5, waterDepth(p.x, p.y - 1) * 0.45) : 0; p.sub = (p.sub || 0) + (wd - (p.sub || 0)) * Math.min(1, dt * 8);   // (14 Dec) wading: he sinks in, and leaves rings behind him as he goes
      if (p.sub > 0.6 && p.moving && (p.rpT = (p.rpT || 0) - dt) <= 0) { p.rpT = 0.22; ripple(p.x, p.y - 1); } }
    { const tr = o._ptrail || (o._ptrail = []), l = tr[tr.length - 1]; if (!l || Math.hypot(o.x - l[0], o.y - l[1]) > 6) { tr.push([o.x, o.y, oe]); if (tr.length > 80) tr.shift(); } }   /* (15 Dec) where you've walked: he follows your footsteps when he can't go straight to you */
    const free = (x, y) => oe > 0.5 ? Math.abs(petGround({ x, y }, oe) - oe) < 3.5 : !blockedAt(x, y, 2, 2, true), clear = (x0, y0, x1, y1) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4); for (let i = 1; i <= n; i++) if (!free(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false; return true; };
    const far = Math.hypot(o.x - p.x, o.y - p.y);
    if (far > PET_FAR) { p.x = o.x; p.y = o.y; p.goal = null; p.moving = false; continue; }
    if (far > PET_LEASH && (!p.goal || !p.goal.follow)) p.goal = { follow: true };   // you've walked off: after you
    if (!p.goal && now > p.rest) {   // standing about: now and then a little wander somewhere near you
      for (let k = 0; k < 6 && !p.goal; k++) { const a = Math.random() * Math.PI * 2, r = 12 + Math.random() * (PET_NEAR - 12), gx = o.x + Math.cos(a) * r, gy = o.y + Math.sin(a) * r * 0.6 + 2; if (clear(p.x, p.y, gx, gy)) p.goal = { x: gx, y: gy }; }   /* (only somewhere he can walk straight to) */
      if (!p.goal) p.rest = now + 1.5;
    }
    if (!p.goal) { p.moving = false; continue; }
    let gx = p.goal.x, gy = p.goal.y;
    if (p.goal.follow) { const back = DV[o.dir || 'd'] || [0, 1], bx = o.x - back[0] * 16, by = o.y - back[1] * 11 + 1, k = 1 - Math.exp(-dt * 3);   // (a spot just behind you; eased, so turning on the spot doesn't yank him round)
      p.fx = p.fx == null ? bx : p.fx + (bx - p.fx) * k; p.fy = p.fy == null ? by : p.fy + (by - p.fy) * k; gx = p.fx; gy = p.fy;
      if (!clear(p.x, p.y, gx, gy)) { const tr = o._ptrail || []; let pick = null; for (let i = tr.length - 1; i >= 0; i--) if (Math.hypot(tr[i][0] - p.x, tr[i][1] - p.y) > 3 && clear(p.x, p.y, tr[i][0], tr[i][1])) { pick = tr[i]; break; }   /* blocked: the latest of your footsteps he can see, and on from there */
        if (pick) { gx = pick[0]; gy = pick[1]; p.trk = 1; } } else p.trk = 0;
    } else { p.fx = p.fy = null; }
    const dx = gx - p.x, dy = gy - p.y, d = Math.hypot(dx, dy);
    if ((d < 2 && !p.trk) || (p.goal.follow && far < PET_LEASH * 0.55 && d < 8 && !p.trk)) { p.goal = null; p.moving = false; p.t = 0; p.v = 0; p.rest = now + 2 + Math.random() * 5; continue; }   // there: he stops, facing the way he was going
    const want = p.goal.follow ? PET_WALK * (far > 56 ? 1.5 : 1) : PET_ROAM; p.v = (p.v || 0) + (want - (p.v || 0)) * (1 - Math.exp(-dt * 6));   // (he speeds up and slows down smoothly)
    const sp = Math.min(p.v, d / dt), mx = dx / d * sp * dt, my = dy / d * sp * dt;   // (he goes round furniture and walls like you; up on a cliff top he just follows)
    if (free(p.x + mx, p.y + my)) { p.x += mx; p.y += my; p.stuck = 0; } else if (mx && free(p.x + mx, p.y)) { p.x += mx; p.stuck = 0; } else if (my && free(p.x, p.y + my)) { p.y += my; p.stuck = 0; }
    else if ((p.stuck = (p.stuck || 0) + dt) > (p.goal.follow ? 2.5 : 1.2)) { p.goal = null; p.stuck = 0; if (far > PET_LEASH) { p.x = o.x; p.y = o.y; } continue; }   // (boxed in: give up the wander; well behind you, he catches up at your side)
    p.moving = true; p.t += dt * Math.max(0.5, sp / PET_WALK);   // (his steps keep pace with his speed)
    const ax = Math.abs(dx), ay = Math.abs(dy), side = p.dir === 'w' || p.dir === 'e';   // which way he faces: it only changes once the other way clearly wins (no flicker going diagonally)
    if (side ? ay > ax * 1.4 : ax > ay * 1.4) p.dir = side ? (dy < 0 ? 'n' : 's') : (dx < 0 ? 'w' : 'e'); else if (side) p.dir = dx < 0 ? 'w' : 'e'; else p.dir = dy < 0 ? 'n' : 's';
  }
}
function petGround(p, oe) {   // how high the ground is where he stands: a stair's slope, a cliff top's level, or the ground (oe: his owner's, where we can't tell)
  if (AREA === 'island' && typeof bridgeLift === 'function') { const b = bridgeLift(p.x, p.y); if (b) return b; }   /* (15 Dec) up on a bridge */
  if (typeof CLIFF_GH === 'undefined' || !CLIFF_GH || AREA !== 'island') return oe > 0.5 ? oe : 0;
  const q = W.zones.find(z => z.grid && p.x >= z.x0 && p.x <= z.x1 && p.y >= z.y0 && p.y <= z.y1); if (q) return q.e0 + (q.e1 - q.e0) * clamp((p.x - q.x0) / (q.x1 - q.x0), 0, 1);
  const gl = cliffH(p.x, p.y, 3, 3); return gl == null ? oe : gl > 0 ? CLIFF_HT[gl] : 0;
}
function petsDrawList(L, cx, cy) { for (const p of PETS.values()) if ((p.area == null || p.area === AREA) && p.x > cx - 20 && p.x < cx + VW + 20 && p.y > cy - 10 && p.y < cy + VH + 30) L.push(p); }
function drawPet(p, cx, cy, now) {
  const M = petMeta(p.id); if (!M) return; const still = !p.moving, row = M.rows.indexOf(still ? 'idle' : p.dir), f = !still ? Math.floor(p.t / 0.16) % M.n : npcArtFrame(p.st, now, M.n);   // stopped: his idle (it faces you; idles for the other ways to come)
  const x = Math.round(p.x - cx), y = Math.round(p.y - cy + pitZ(p.x, p.y) * PIT_U - (p.elev || 0));
  const sb = Math.round(p.sub || 0);
  if (!sb) { g.fillStyle = 'rgba(30,24,20,0.22)'; g.beginPath(); g.ellipse(x, y - 1, 5, 1.6, 0, 0, Math.PI * 2); g.fill(); }
  g.save(); g.translate(snapDev(p.x - Math.round(p.x)), snapDev(p.y - Math.round(p.y)));   // (between whole pixels like you are, so walking beside you he doesn't shimmer a pixel back and forth)
  if (sb) { g.beginPath(); g.rect(x - M.w, y - M.h - 4, M.w * 2, M.h + 3); g.clip(); }   // (in the water: he sits lower, cut off at the water line)
  g.drawImage(PET_IMG[p.id], f * M.w, row * M.h, M.w, M.h, x - M.w / 2, y - M.h + sb, M.w, M.h); g.restore();
  if (sb) { g.fillStyle = 'rgba(235,248,252,0.75)'; const hw = Math.min(5, Math.round(M.w * 0.35)); g.fillRect(x - hw, y - 1, hw * 2, 1); }   // (the water line round him)
}
