'use strict';
// Express collectors: Speedy Sam, out in the zones (map objects k 'shop', 'gear', 'ward': once stalls, now just Sam: js/npcart.js). He takes your finds to the
// museum for you, so you can stay out digging, and keeps a share for the trip: you get EXPRESS_CUT of the coins, kudos and XP the curator would give.
// The finds go on show just the same (a new piece, or a better copy swapped in; the old copy comes back to your bag).
const EXPRESS_CUT = 0.6;
const EXPRESS = { who: 'Sam', title: 'Speedy Sam', lines: ['Speedy Sam, express to the museum! Hand it over and I\'m off.', 'Saves you the walk back to town. I only keep a little for my trouble.',
  'You dig, I run. That\'s the deal.', 'Fastest legs on the island. Ask anyone. Well, ask me.', 'Straight to the curator, safe and sound. Mostly sound.', 'Stay out here and keep digging. I\'ve got this.'] };
KEEPERS.Sam = { n: 'Speedy Sam', lines: EXPRESS.lines, art: 'sam' }; KEEPERS.Fran.art = 'fran'; KEEPERS.Curator.art = 'curator';   // (faces from their own art: js/npcart.js)
const _keeperFace = keeperFace;
keeperFace = function (who) { const k = KEEPERS[who];
  if (k && k.part && !k.face) { try { const [b, tag] = k.part, im = ASSET.img['bl_' + b + '_parts'], pr = BL.meta.b[b].parts.find(q => q[6] === tag); if (im && pr) { const c = mk(20, 20); c.g.imageSmoothingEnabled = false; c.g.fillStyle = '#cfe0c0'; c.g.fillRect(0, 0, 20, 20); c.g.drawImage(im, pr[4], 0, pr[2], pr[3], Math.round(10 - pr[2] / 2), 3, pr[2], pr[3]); k.face = c.toDataURL(); } } catch (e) { } }   /* (a face cut from a shop's own art: the head of that piece) */ if (k && k.art && typeof npcArtFace === 'function') { const f = npcArtFace(k.art); if (f) return f; } return _keeperFace(who); };
UI.openExpress = function (o) {
  UI.xpObj = o; const E = EXPRESS, cut = EXPRESS_CUT, order = ['fresh', 'swap', 'order', 'have'];
  const rows = S.arts.map((a, i) => ({ a, i, st: donState(a) })).sort((p, q) => order.indexOf(p.st) - order.indexOf(q.st)).map(({ a, i, st }) => {
    const k = kudosOf(a), d = donK(a.id) || 0, give = n => Math.round(n * cut);
    const sub = st === 'fresh' ? `${a.pct}% · new · +${give(DONATE_PAY.fresh)} coins, +${give(k)} kudos` : st === 'swap' ? `${a.pct}% · better than the one on show · +${give(k - d)} kudos`
      : st === 'order' ? `Goes on after the ${ITEM[chainNext(a.id)].name.replace(/^(Statue|Monument) /, '').toLowerCase()}` : `${a.pct}% · the museum has a better one`;
    return { pic: clogPic(a.id, a.tier, 12), name: esc(nameOf(a)), sub, need: st === 'fresh', btn: st === 'fresh' || st === 'swap' ? { label: 'Send', act: 'xdonate:' + i, cls: 'go', w: 27 } : { label: st === 'order' ? 'Later' : 'On show', dis: true, w: 27 } };
  });
  const best = bestDonations(), tot = best.reduce((t, q) => t + Math.round(q.gain * cut), 0);
  const foot = best.length ? { label: `Send all (${best.length}) +${tot} kudos`, act: 'xdonateall', cls: 'go' } : { label: 'Send all', dis: true };
  UI.listWin('express', { talk: keeperTalk(E.who), fit: 4, footSpace: true, title: E.title, count: `<img class="sc" src="assets/ui/hud/ic_kudos.png" alt="">${S.kudos | 0}`, rows, foot, pk: 'xp/',
    note: `${E.who} takes your finds to the museum and keeps ${Math.round((1 - cut) * 100)}% of the reward. At the museum the curator gives you all of it.`, noteH: 14,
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
