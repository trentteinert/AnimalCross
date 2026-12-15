'use strict';
// Pets: a little creature that follows its player around (art: tools/src/Characters.aseprite -> tools/npc_export.py -> assets/chars/pet_<id>.png).
// Four ways to walk (w e s n) and an idle that plays in spurts. Bought from Fossil Fran for bone fragments (PET_INFO; S.pets: the ones you own, S.petOut: the one with you).
// Everyone sees it: yours goes out with your look (js/net.js netLook 'pet'), so other players' pets come in on theirs (o.pet).
const PET_INFO = { bones: { n: 'Bones', kind: 'T-Rex', d: 'A baby T-Rex who follows you around', frag: 10 } };   /* (15 Dec: a baby T-Rex, not a dog) */   // (10 fragments: a price for testing)
const PET_OF = o => { const id = o === ME ? S.petOut : o && o.pet; return id && PET_INFO[id] ? id : null; };
function petPic(id) {   // his picture for a shop row: facing you, the first frame (a data URL; '' until his art is in)
  const M = petMeta(id); if (!M) return ''; if (PET_INFO[id].pic) return PET_INFO[id].pic; const r = Math.max(0, M.rows.indexOf('s')), c = mk(M.w, M.h); c.g.drawImage(PET_IMG[id], 0, r * M.h, M.w, M.h, 0, 0, M.w, M.h); return PET_INFO[id].pic = c.toDataURL();
}
function petBuy(id) {
  const P = PET_INFO[id]; if (!P) return; S.pets = S.pets || {};
  if (S.pets[id]) { S.petOut = S.petOut === id ? null : id; UI.toast(S.petOut ? P.n + ' is with you' : P.n + ' is resting at home', 'info'); }
  else if ((S.frag | 0) < P.frag) { UI.toast(`${P.n} costs ${P.frag} bone fragments (you have ${S.frag | 0})`, 'info'); sfx('no'); return; }
  else { S.frag -= P.frag; S.pets[id] = Date.now(); S.petOut = id; UI.banner(P.n + ' is yours!', 'Give him a name: tap him any time to pet him, rename him or send him home'); sfx('rare'); setTimeout(() => { UI.close(); const pt = PETS.get(ME); if (pt) PETCARD.open(pt, true); }, 2200); }
  saveState(); HUD.drawStats(); UI.openFragShop(true); if (typeof NET !== 'undefined' && NET.sendLook) NET.sendLook();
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
  const hop = p.pat && performance.now() - p.pat < 700 ? Math.round(Math.abs(Math.sin((performance.now() - p.pat) / 700 * Math.PI * 3)) * 3) : 0;   /* (15 Dec) petted: a happy little bounce */
  const x = Math.round(p.x - cx), y = Math.round(p.y - cy + pitZ(p.x, p.y) * PIT_U - (p.elev || 0)) - hop;
  const sb = Math.round(p.sub || 0);
  if (!sb) { g.fillStyle = 'rgba(30,24,20,0.22)'; g.beginPath(); g.ellipse(x, y - 1, 5, 1.6, 0, 0, Math.PI * 2); g.fill(); }
  g.save(); g.translate(snapDev(p.x - Math.round(p.x)), snapDev(p.y - Math.round(p.y)));   // (between whole pixels like you are, so walking beside you he doesn't shimmer a pixel back and forth)
  if (sb) { g.beginPath(); g.rect(x - M.w, y - M.h - 4, M.w * 2, M.h + 3); g.clip(); }   // (in the water: he sits lower, cut off at the water line)
  g.drawImage(PET_IMG[p.id], f * M.w, row * M.h, M.w, M.h, x - M.w / 2, y - M.h + sb, M.w, M.h); g.restore();
  if (sb) { g.fillStyle = 'rgba(235,248,252,0.75)'; const hw = Math.min(5, Math.round(M.w * 0.35)); g.fillRect(x - hw, y - 1, hw * 2, 1); }   // (the water line round him)
  { const hk = p.pat ? (performance.now() - p.pat) / 1300 : 1, hi = typeof ASSET !== 'undefined' && ASSET.img && ASSET.img.e_heart;   /* (15 Dec) petted: Trenton's heart emoji floats up off him */
    if (hk < 1 && hi) { g.save(); g.globalAlpha = hk < 0.7 ? 1 : (1 - hk) / 0.3; const hw = 8;   /* (15 Dec: smaller than yours: 8 px, not 12) */ g.imageSmoothingEnabled = false; g.drawImage(hi, Math.round(x - hw / 2), Math.round(y - M.h - 4 - hw - hk * 8), hw, hw); g.restore(); } }
  { const n = petNameOf(p); if (n && (!PETCARD.p || PETCARD.p !== p)) { g.save(); g.font = '6px "m6x11", monospace'; g.textAlign = 'center'; g.globalAlpha = 0.8; g.lineWidth = 1.6; g.strokeStyle = 'rgba(20,16,24,0.85)'; g.strokeText(n, x, y - M.h - 1); g.fillStyle = '#f0e6d2'; g.fillText(n, x, y - M.h - 1); g.restore(); } }   /* (15 Dec) his name, small, over him */
}

// ---- (15 Dec) his name and his card: tap a pet to see who he is; tap yours to pet him, rename him or send him home ----
function petNameOwn(id) { const n = S.petNames && S.petNames[id]; return n || (PET_INFO[id] ? PET_INFO[id].n : 'Pet'); }
function petNameOf(p) {   /* p: a pet; the name its owner gave it (others' come over the network, starred if rude) */
  const o = [...PETS].find(([, q]) => q === p); if (!o) return ''; const own = o[0];
  if (own === ME) return petNameOwn(p.id);
  const n = String(own.petN || '').replace(/_/g, ' ').trim(); if (!n) return PET_INFO[p.id] ? PET_INFO[p.id].n : '';
  const w = typeof wordCheck === 'function' ? wordCheck(n) : { clean: n }; return w.hate ? (PET_INFO[p.id] ? PET_INFO[p.id].n : '') : w.clean;
}
function petNameOk(n) {   /* letters, numbers and spaces, 1 to 12; nothing rude */
  n = String(n || '').replace(/\s+/g, ' ').trim(); if (!n || n.length > 12 || !/^[A-Za-z0-9 ]+$/.test(n)) return null;
  const w = typeof wordCheck === 'function' ? wordCheck(n) : { clean: n }; return w.hate || w.clean !== n ? null : n;
}
const PETCARD = { el: null, p: null, t: 0 };
PETCARD.close = function () { const el = PETCARD.el; PETCARD.el = PETCARD.p = null; if (el) { el.classList.add('out'); setTimeout(() => el.remove(), 250); } };
PETCARD.open = function (p, naming) {
  PETCARD.close(); const owner = ([...PETS].find(([, q]) => q === p) || [])[0]; if (!owner) return; const mine = owner === ME;
  const el = document.createElement('div'); el.className = 'petcard px'; PETCARD.el = el; PETCARD.p = p; PETCARD.t = performance.now();
  const since = mine && S.pets && S.pets[p.id] ? new Date(S.pets[p.id]).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
  const draw = (edit) => {
    el.innerHTML = edit
      ? `<b>Name your ${esc(PET_INFO[p.id].kind || 'pet')}</b><div class="pcrow"><input id="pcname" maxlength="12" value="${esc(petNameOwn(p.id))}" autocomplete="off" autocapitalize="words" enterkeyhint="done"><button class="pcb go" data-pc="save">OK</button></div><small id="pcmsg">Up to 12 letters or numbers</small>`
      : `<b>${esc(petNameOf(p))}</b><small>${mine ? (since ? 'Your baby ' + (PET_INFO[p.id].kind || 'pet') + ' since ' + since : 'Your baby ' + (PET_INFO[p.id].kind || 'pet')) : esc(owner.name || 'Someone') + '\'s baby ' + (PET_INFO[p.id].kind || 'pet')}</small>` + (mine ? `<div class="pcrow"><button class="pcb go" data-pc="pat">Pet him</button><button class="pcb" data-pc="name">Rename</button><button class="pcb" data-pc="home">Send home</button></div>` : '');
    if (edit) { const i = el.querySelector('#pcname'); setTimeout(() => { i.focus(); i.select(); }, 60); i.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') act('save'); }); i.addEventListener('keyup', e => e.stopPropagation()); }
  };
  const act = a => {
    if (a === 'pat') { p.pat = performance.now(); sfx('pop'); vib(10); PETCARD.close(); }   /* (15 Dec: the card closes, so you see him bounce and the heart) */
    else if (a === 'name') { draw(true); PETCARD.t = performance.now() + 60000; }
    else if (a === 'save') { const n = petNameOk(el.querySelector('#pcname').value); if (!n) { el.querySelector('#pcmsg').textContent = 'Try another name: letters and numbers only'; sfx('no'); return; }
      S.petNames = S.petNames || {}; S.petNames[p.id] = n; saveState(); if (typeof NET !== 'undefined' && NET.sendLook) NET.sendLook(); sfx('coin'); draw(false); PETCARD.t = performance.now(); }
    else if (a === 'home') { S.petOut = null; saveState(); if (typeof NET !== 'undefined' && NET.sendLook) NET.sendLook(); UI.toast(petNameOwn(p.id) + ' is resting at home. Fossil Fran can bring him back', 'info'); PETCARD.close(); }
  };
  el.addEventListener('pointerdown', e => { e.stopPropagation(); const b = e.target.closest('[data-pc]'); if (b) { e.preventDefault(); act(b.dataset.pc); } });
  draw(!!naming); if (naming) PETCARD.t = performance.now() + 60000; document.body.appendChild(el); PETCARD.place(); requestAnimationFrame(() => el.classList.add('in'));
};
PETCARD.place = function () {   /* over his head, kept on screen; it goes when he's out of sight or after a while */
  const el = PETCARD.el, p = PETCARD.p; if (!el || !p) return;
  if (!PETS.size || ![...PETS.values()].includes(p) || performance.now() - PETCARD.t > 7000) { PETCARD.close(); return; }
  const r = document.getElementById('game') ? document.getElementById('game').getBoundingClientRect() : { left: 0, top: 0 }, sx = r.left + (p.x - cam.x) * Z, sy = r.top + (p.y - 20 - (p.elev || 0) - cam.y) * Z;
  const w = el.offsetWidth, h = el.offsetHeight, x = clamp(sx - w / 2, 6, innerWidth - w - 6), y = clamp(sy - h - 10, 6, innerHeight - h - 6);
  el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.setProperty('--tail', clamp(sx - x, 14, w - 14) + 'px');
};
setInterval(() => PETCARD.place(), 50);
addEventListener('pointerdown', e => { if (PETCARD.el && !PETCARD.el.contains(e.target) && performance.now() - PETCARD.t > 0 && performance.now() - PETCARD.t < 1e5) PETCARD.close(); }, true);
function tapPet(e) {   /* a tap on a pet: its card */
  if (UI.isOpen || !PETS.size) return false; const wx = e.clientX / Z + Math.round(cam.x), wy = e.clientY / Z + Math.round(cam.y);
  const p = [...PETS.values()].filter(q => (q.area == null || q.area === AREA) && Math.abs(q.x - wx) < 10 && wy > q.y - 18 - (q.elev || 0) && wy < q.y + 4).sort((a, b) => Math.hypot(a.x - wx, a.y - 8 - wy) - Math.hypot(b.x - wx, b.y - 8 - wy))[0];
  if (!p) return false; PETCARD.open(p); sfx('pop'); return true;
}
