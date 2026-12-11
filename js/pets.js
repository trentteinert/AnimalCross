'use strict';
// Pets: a little creature that follows its player around (art: tools/src/Characters.aseprite -> tools/npc_export.py -> assets/chars/pet_<id>.png).
// Four ways to walk (w e s n) and an idle that plays in spurts. For now only Bones, and only for the player named Trent (a test):
// everyone sees it, yours and other players' (worked out from the name, so nothing goes over the network yet).
const PET_OF = name => /^trent$/i.test(String(name || '').split('#')[0].trim()) ? 'bones' : null;   // (later: what the player owns and has out)
const PETS = new Map();   // owner -> pet
const PET_IMG = {};
const PET_WALK = 50, PET_ROAM = 26, PET_FAR = 260;   // px/s: his walk (a little quicker to catch up), his amble when he wanders; past PET_FAR away he just appears by you
const PET_LEASH = 40, PET_NEAR = 30;   // px: he sets off after you once you are this far away, and wanders within PET_NEAR of you while you stand still
function petMeta(id) { const M = NPCART.meta && NPCART.meta.pets && NPCART.meta.pets[id]; if (!M) return null; if (!PET_IMG[id]) { PET_IMG[id] = new Image(); PET_IMG[id].src = 'assets/chars/pet_' + id + '.png'; } return PET_IMG[id].complete && PET_IMG[id].naturalWidth ? M : null; }
function petsTick(dt, now) {   // each frame: who has a pet, and each pet walks after its owner, or wanders about near them
  const owners = [ME, ...(typeof NPCS !== 'undefined' ? NPCS : [])].filter(o => o && PET_OF(o === ME ? S.name : o.name));
  for (const [o] of PETS) if (!owners.includes(o)) PETS.delete(o);
  for (const o of owners) {
    let p = PETS.get(o); const id = PET_OF(o === ME ? S.name : o.name);
    if (!p || p.id !== id) { p = { k: 'pet', id, x: o.x - 12, y: o.y + 2, dir: 's', moving: false, t: 0, st: {}, goal: null, rest: now + 1 }; PETS.set(o, p); }
    p.elev = o === ME ? (ME.elev || 0) : (o.elev || 0); p.area = o === ME ? AREA : o.a;
    const far = Math.hypot(o.x - p.x, o.y - p.y);
    if (far > PET_FAR) { p.x = o.x - 12; p.y = o.y + 2; p.goal = null; p.moving = false; continue; }
    if (far > PET_LEASH && (!p.goal || !p.goal.follow)) p.goal = { follow: true };   // you've walked off: after you
    if (!p.goal && now > p.rest) {   // standing about: now and then a little wander somewhere near you
      const a = Math.random() * Math.PI * 2, r = 12 + Math.random() * (PET_NEAR - 12); p.goal = { x: o.x + Math.cos(a) * r, y: o.y + Math.sin(a) * r * 0.6 + 2 };
    }
    if (!p.goal) { p.moving = false; continue; }
    let gx = p.goal.x, gy = p.goal.y;
    if (p.goal.follow) { const back = DV[o.dir || 'd'] || [0, 1]; gx = o.x - back[0] * 16; gy = o.y - back[1] * 11 + 1; }   // (a spot just behind you)
    const dx = gx - p.x, dy = gy - p.y, d = Math.hypot(dx, dy);
    if (d < 2 || (p.goal.follow && far < PET_LEASH * 0.55 && d < 8)) { p.goal = null; p.moving = false; p.t = 0; p.rest = now + 2 + Math.random() * 5; continue; }   // there: he stops, facing the way he was going
    const sp = Math.min(p.goal.follow ? PET_WALK * (far > 56 ? 1.5 : 1) : PET_ROAM, d / dt);
    p.x += dx / d * sp * dt; p.y += dy / d * sp * dt; p.moving = true; p.t += dt * sp / PET_WALK;   // (his steps keep pace with his speed)
    p.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'w' : 'e') : (dy < 0 ? 'n' : 's');
  }
}
function petsDrawList(L, cx, cy) { for (const p of PETS.values()) if ((p.area == null || p.area === AREA) && p.x > cx - 20 && p.x < cx + VW + 20 && p.y > cy - 10 && p.y < cy + VH + 30) L.push(p); }
function drawPet(p, cx, cy, now) {
  const M = petMeta(p.id); if (!M) return; const still = !p.moving, front = still && p.dir === 's', row = M.rows.indexOf(front ? 'idle' : p.dir), f = !still ? Math.floor(p.t / 0.16) % M.n : front ? npcArtFrame(p.st, now, M.n) : 0;   // stopped: he stays facing that way (the idle is facing you; idles for the other ways to come)
  const x = Math.round(p.x - cx), y = Math.round(p.y - cy + pitZ(p.x, p.y) * PIT_U - (p.elev || 0));
  g.fillStyle = 'rgba(30,24,20,0.22)'; g.beginPath(); g.ellipse(x, y - 1, 5, 1.6, 0, 0, Math.PI * 2); g.fill();
  g.drawImage(PET_IMG[p.id], f * M.w, row * M.h, M.w, M.h, x - M.w / 2, y - M.h, M.w, M.h);
}
