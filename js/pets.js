'use strict';
// Pets: a little creature that follows its player around (art: tools/src/Characters.aseprite -> tools/npc_export.py -> assets/chars/pet_<id>.png).
// Four ways to walk (w e s n) and an idle that plays in spurts. For now only Bones, and only for the player named Trent (a test):
// everyone sees it, yours and other players' (worked out from the name, so nothing goes over the network yet).
const PET_OF = name => /^trent$/i.test(String(name || '').split('#')[0].trim()) ? 'bones' : null;   // (later: what the player owns and has out)
const PETS = new Map();   // owner -> pet
const PET_IMG = {};
const PET_GAP = 16, PET_RUN = 90, PET_FAR = 260;   // px: how close it keeps (behind you), its top speed (px/s, a little faster than you), past this it just appears by you
function petMeta(id) { const M = NPCART.meta && NPCART.meta.pets && NPCART.meta.pets[id]; if (!M) return null; if (!PET_IMG[id]) { PET_IMG[id] = new Image(); PET_IMG[id].src = 'assets/chars/pet_' + id + '.png'; } return PET_IMG[id].complete && PET_IMG[id].naturalWidth ? M : null; }
function petsTick(dt, now) {   // each frame: who has a pet, and each pet walks after its owner
  const owners = [ME, ...(typeof NPCS !== 'undefined' ? NPCS : [])].filter(o => o && PET_OF(o === ME ? S.name : o.name));
  for (const [o] of PETS) if (!owners.includes(o)) PETS.delete(o);
  for (const o of owners) {
    let p = PETS.get(o); const id = PET_OF(o === ME ? S.name : o.name);
    if (!p || p.id !== id) { p = { k: 'pet', id, x: o.x - 10, y: o.y + 2, dir: 's', moving: false, t: 0, st: {} }; PETS.set(o, p); }
    const back = DV[o.dir || 'd'] || [0, 1], tx = o.x - back[0] * PET_GAP, ty = o.y - back[1] * PET_GAP * 0.7 + 1, dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);   // (a spot just behind its owner)
    if (d > PET_FAR) { p.x = tx; p.y = ty; p.moving = false; continue; }
    const far = Math.hypot(o.x - p.x, o.y - p.y);
    if (d > 3 && (p.moving || far > PET_GAP + 6)) {   // (it sets off once you are a little way off, and stops when it is at your heels)
      const sp = Math.min(PET_RUN * (far > 60 ? 1.6 : 1), d / dt); p.x += dx / d * sp * dt; p.y += dy / d * sp * dt; p.moving = true; p.t += dt;
      p.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'w' : 'e') : (dy < 0 ? 'n' : 's');
    } else { p.moving = false; p.t = 0; }
    p.elev = o === ME ? (ME.elev || 0) : (o.elev || 0); p.area = o === ME ? AREA : o.a;
  }
}
function petsDrawList(L, cx, cy) { for (const p of PETS.values()) if ((p.area == null || p.area === AREA) && p.x > cx - 20 && p.x < cx + VW + 20 && p.y > cy - 10 && p.y < cy + VH + 30) L.push(p); }
function drawPet(p, cx, cy, now) {
  const M = petMeta(p.id); if (!M) return; const row = M.rows.indexOf(p.moving ? p.dir : 'idle'), f = p.moving ? Math.floor(p.t / 0.13) % M.n : npcArtFrame(p.st, now, M.n);
  const x = Math.round(p.x - cx), y = Math.round(p.y - cy + pitZ(p.x, p.y) * PIT_U - (p.elev || 0));
  g.fillStyle = 'rgba(30,24,20,0.22)'; g.beginPath(); g.ellipse(x, y - 1, 5, 1.6, 0, 0, Math.PI * 2); g.fill();
  g.drawImage(PET_IMG[p.id], f * M.w, row * M.h, M.w, M.h, x - M.w / 2, y - M.h, M.w, M.h);
}
