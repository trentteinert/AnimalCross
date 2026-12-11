'use strict';
// Townsfolk drawn from their own art (tools/src/Characters.aseprite -> tools/npc_export.py -> assets/chars/npc_<id>.png, npc.json):
// Speedy Sam (the express collector, out in the zones), the museum's curator and Fossil Fran. Each idles in spurts: its frames play at
// NPC_FRAME seconds each, now and then, and between spurts it stands still on its first frame. Sam turns round every so often.
const NPC_FRAME = 0.3;
const NPCART = { meta: null, img: {}, face: {} };
fetch('assets/chars/npc.json').then(r => r.json()).then(j => { NPCART.meta = j; for (const id in j) { if (id === 'pets') continue; const im = new Image(); im.src = 'assets/chars/npc_' + id + '.png'; NPCART.img[id] = im; } }).catch(() => { });
const npcArtOk = id => !!(NPCART.meta && NPCART.meta[id] && NPCART.img[id] && NPCART.img[id].complete && NPCART.img[id].naturalWidth);
function npcArtFrame(st, now, n) {   // st: this one's own timing (kept on its object). A spurt: the frames through once or twice, then a rest of 2 to 6 s
  if (st.next == null) st.next = now + 0.5 + Math.random() * 4;
  if (now < st.next) return 0;
  const len = (st.reps || (st.reps = 1 + (Math.random() < 0.4 ? 1 : 0))) * (n + 1) * NPC_FRAME, t = now - st.next;   // (the frames, and back to the first)
  if (t >= len) { st.next = now + 2 + Math.random() * 4; st.reps = 0; return 0; }
  return Math.floor(t / NPC_FRAME) % (n + 1) % n;
}
function drawNpcArt(id, o, cx, cy, now, flipper) {   // at o.x, o.y (its feet), with a soft shadow; flipper: turns round now and then
  if (!npcArtOk(id)) return false; const M = NPCART.meta[id], im = NPCART.img[id], st = o.art_st || (o.art_st = {});
  if (flipper) { if (st.turn == null) { st.turn = now + 3 + Math.random() * 6; st.flip = Math.random() < 0.5; } if (now > st.turn) { st.flip = !st.flip; st.turn = now + 4 + Math.random() * 7; } }
  const f = npcArtFrame(st, now, M.n), x = Math.round(o.x - cx), y = Math.round(o.y - cy);
  g.fillStyle = 'rgba(30,24,20,0.22)'; g.beginPath(); g.ellipse(x, y - 1, 6, 2, 0, 0, Math.PI * 2); g.fill();
  if (st.flip) { g.save(); g.translate(x, 0); g.scale(-1, 1); g.drawImage(im, f * M.w, 0, M.w, M.h, -M.ax, y - M.ay, M.w, M.h); g.restore(); }
  else g.drawImage(im, f * M.w, 0, M.w, M.h, x - M.ax, y - M.ay, M.w, M.h);
  return true;
}
function npcArtFace(id) {   // the head, for a shop window's talk box (a data URL; '' until the art is in)
  if (NPCART.face[id]) return NPCART.face[id]; if (!npcArtOk(id)) return '';
  const M = NPCART.meta[id], c = mk(20, 20); c.g.imageSmoothingEnabled = false; c.g.fillStyle = '#cfe0c0'; c.g.fillRect(0, 0, 20, 20);
  c.g.drawImage(NPCART.img[id], 0, 0, M.w, M.h, Math.round(10 - M.ax), 3, M.w, M.h); return NPCART.face[id] = c.toDataURL();
}
