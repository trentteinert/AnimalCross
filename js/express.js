'use strict';
// Express collectors: Speedy Sam, out in the zones (map objects k 'shop', 'gear', 'ward': once stalls, now just Sam: js/npcart.js). He takes your finds to the
// museum for you, so you can stay out digging, and keeps the coins for the trip (13 Dec: EXPRESS_CUT is your share of the coins: none). The kudos and XP are all yours.
// The finds go on show just the same (a new piece, or a better copy swapped in; the old copy comes back to your bag).
const EXPRESS_CUT = 0;
const EXPRESS = { who: 'Sam', title: 'Speedy Sam', lines: ['Museum delivery? Quick, careful, and right on schedule.', 'You\'re four seconds late. I\'ll allow it.', 'The curator gave me a six-page label to deliver. For a spoon.', 'Speedy Sam, express to the museum! Hand it over and I\'m off.', 'Saves you the walk back to town. I just keep the coins for my trouble.',
  'You dig, I run. That\'s the deal.', 'Fastest legs on the island. Ask anyone. Well, ask me.', 'Straight to the curator, safe and sound. Mostly sound.', 'Stay out here and keep digging. I\'ve got this.'] };
KEEPERS.Sam = { n: 'Speedy Sam', lines: EXPRESS.lines, art: 'sam' }; KEEPERS.Fran.art = 'fran'; KEEPERS.Curator.art = 'curator'; KEEPERS.Sam.artFr = KEEPERS.Fran.artFr = KEEPERS.Curator.artFr = 1;
KEEPERS.Matt.part = ['matt', 'matt', 1]; KEEPERS.Remy.part = ['thrift', 'sitter', 1];   // (the most head-on frame of their own shop art)
KEEPERS.Bob.face = 'assets/chars/face_bob.png';   // (peeking round the lamp: tools/face_export.py)
KEEPERS.Kudo.img = 'assets/chars/kudo_front.png'; KEEPERS.Bits.img = 'assets/chars/bits_front.png';   // (drawn facing you in Characters.aseprite: tools/npc_export.py)
for (const k of Object.values(KEEPERS)) if (k.img) { k.imgEl = new Image(); k.imgEl.onload = () => { if (UI.isOpen && WIN.redraw) WIN.redraw(); }; k.imgEl.src = k.img; }   // (loaded at the start, so the first talk already has them)
/* Talking heads: each townsfolk's most head-on frame of their own art, its head centred in the 20 x 20 talk-box picture.
   k.part = [building, part tag, frame] (from that shop's parts atlas, the tallest part with the tag); k.art + k.artFr (js/npcart.js) */
function faceCut(img, sx, sy, w, h, dy) {   // dy: up or down from the head's top at 3 (not used now; kept for a tall hat)
  const t = mk(w, h); t.g.drawImage(img, sx, sy, w, h, 0, 0, w, h); const d = t.g.getImageData(0, 0, w, h).data, a = (x, y) => d[(y * w + x) * 4 + 3];
  let top = 0; find: for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a(x, y)) { top = y; break find; }
  let x0 = w, x1 = -1; for (let y = top; y < Math.min(h, top + 10); y++) for (let x = 0; x < w; x++) if (a(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }   /* (the head: the top 10 rows) */
  const c = mk(20, 20); c.g.imageSmoothingEnabled = false; c.g.fillStyle = '#cfe0c0'; c.g.fillRect(0, 0, 20, 20); c.g.drawImage(t, Math.round(10 - (x0 + x1 + 1) / 2), 3 - top + (dy | 0)); return c.toDataURL();
}
const _keeperFace = keeperFace;
keeperFace = function (who) { const k = KEEPERS[who];
  if (who === 'Tom' && !k.face && typeof dockObj === 'function') { const o = dockObj('sitter'), sp = o && o.spr; if (sp && sp.width) try { k.face = faceCut(sp, 0, 0, sp.width, sp.height); } catch (e) { } }   /* (Tutor Tom: from his own sprite by the fire) */
  if (k && k.part && !k.face) { try { const [b, tag, f, dy] = k.part, im = ASSET.img['bl_' + b + '_parts'], pr = BL.meta.b[b].parts.filter(q => q[6] === tag).sort((p, q) => q[3] - p[3])[0]; if (im && pr) k.face = faceCut(im, pr[4] + Math.min(f | 0, pr[5] - 1) * (pr[2] + 1), 0, pr[2], pr[3], dy); } catch (e) { } }
  if (k && k.img) { if (k.imgFace) return k.imgFace; if (!k.imgEl) { k.imgEl = new Image(); k.imgEl.onload = () => { if (UI.isOpen && WIN.redraw) WIN.redraw(); }; k.imgEl.src = k.img; } if (k.imgEl.complete && k.imgEl.naturalWidth) return k.imgFace = faceCut(k.imgEl, 0, 0, k.imgEl.naturalWidth, k.imgEl.naturalHeight); }   // (its own cache: the generated face may already sit in k.face)
  if (k && k.art && typeof npcArtOk === 'function' && npcArtOk(k.art)) { if (!k.face) { const M = NPCART.meta[k.art], f = Math.min(k.artFr | 0, M.n - 1); k.face = faceCut(NPCART.img[k.art], f * M.w, 0, M.w, M.h); } return k.face; }
  return _keeperFace(who); };
UI.openExpress = function (o) {
  UI.xpObj = o; const E = EXPRESS, cut = EXPRESS_CUT, order = ['fresh', 'swap', 'order', 'have'];
  const rows = S.arts.map((a, i) => ({ a, i, st: donState(a) })).sort((p, q) => order.indexOf(p.st) - order.indexOf(q.st)).map(({ a, i, st }) => {
    const k = kudosOf(a), d = donK(a.id) || 0, give = n => Math.round(n * cut);
    const sub = st === 'fresh' ? `${a.pct}% · new · +${k} kudos` : st === 'swap' ? `${a.pct}% · better than the one on show · +${k - d} kudos`
      : st === 'order' ? `Goes on after the ${ITEM[chainNext(a.id)].name.replace(/^(Statue|Monument) /, '').toLowerCase()}` : `${a.pct}% · the museum has a better one`;
    return { pic: clogPic(a.id, a.tier, 12), name: esc(nameOf(a)), sub, need: st === 'fresh', btn: st === 'fresh' || st === 'swap' ? { label: 'Send', act: 'xdonate:' + i, cls: 'go', w: 27 } : { label: st === 'order' ? 'Later' : 'On show', dis: true, w: 27 } };
  });
  const best = bestDonations(), tot = best.reduce((t, q) => t + Math.round(q.gain), 0);
  const foot = best.length ? { label: `Send all (${best.length}) +${tot} kudos`, act: 'xdonateall', cls: 'go' } : { label: 'Send all', dis: true };
  UI.listWin('express', { talk: keeperTalk(E.who), fit: 4, footSpace: true, title: E.title, count: `<img class="sc" src="assets/ui/hud/ic_kudos.png" alt="">${S.kudos | 0}`, rows, foot, pk: 'xp/',
    note: `${E.who} takes your finds to the museum and keeps the coins for his trouble. Your kudos and XP are all yours.`, noteH: 14,
    empty: 'Nothing the museum needs right now. Keep digging!' });
  WIN.redraw = () => UI.openExpress(o);
};
function expressAll() {
  if (!bestDonations().length) { sfx('no'); return; } const k0 = S.kudos | 0, c0 = S.coins | 0; let n = 0; UI.donQuiet = true;
  for (let g = 0; g < 99; g++) { const b = bestDonations().sort((p, q) => q.i - p.i); if (!b.length) break; donate(b[0].i, EXPRESS_CUT); n++; }
  UI.donQuiet = false; UI.toast(n + ' sent to the museum!  +' + (S.coins - c0) + ' coins, +' + (S.kudos - k0) + ' kudos', 'gold'); UI.refresh(); UI.openExpress(UI.xpObj);
}
const _onClickX = UI.onClick2;
UI.onClick2 = function (a, p1, p2, p3) {
  if (a === 'xdonate') { donate(+p1, EXPRESS_CUT); return; }
  if (a === 'xdonateall') { expressAll(); return; }
  if (_onClickX) _onClickX(a, p1, p2, p3);
};
