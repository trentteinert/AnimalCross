'use strict';
// Express collectors: the stalls out in the zones (yellow, pink and blue: map objects k 'shop', 'gear', 'ward'). Their keeper takes your finds to the
// museum for you, so you can stay out digging, and keeps a share for the trip: you get EXPRESS_CUT of the coins, kudos and XP the curator would give.
// The finds go on show just the same (a new piece, or a better copy swapped in; the old copy comes back to your bag).
const EXPRESS_CUT = 0.6;
const EXPRESS = {   // the keeper of each colour of stall
  shop: { who: 'Goldie', title: 'Express Collector', lines: ['Saves you the walk back to town! I only keep a little for my trouble.', 'Straight to the curator, safe and sound. Well, mostly sound.', 'You dig, I deliver. That\'s the deal.', 'The museum\'s a long way off. My legs are younger than yours.'] },
  gear: { who: 'Rosie', title: 'Express Collector', lines: ['Hand it over, I\'ll run it up to the museum for you!', 'A small cut for a long walk. Fair, I\'d say.', 'Stay out here and keep digging. I\'ve got this.', 'The curator knows my knock by now.'] },
  ward: { who: 'Skye', title: 'Express Collector', lines: ['Express delivery to the museum! Cheap, quick, mostly careful.', 'Why walk all the way back? I\'m going anyway.', 'Fragile? I\'ll wrap it twice.', 'The cases fill up faster with a little help.'] },
};
for (const k in EXPRESS) { const e = EXPRESS[k]; KEEPERS[e.who] = { n: e.who, lines: e.lines, stall: k }; }   // (their faces: the head of the stall's own stallholder art)
const _keeperFace = keeperFace;
keeperFace = function (who) {
  const k = KEEPERS[who]; if (!k || !k.stall) return _keeperFace(who); if (k.face != null) return k.face;
  try { const m = SPR[k.stall] && SPR[k.stall].merchant; if (!m) return ''; const d = m.g.getImageData(0, 0, m.width, m.height).data; let x0 = m.width, x1 = -1, y0 = -1;
    for (let y = 0; y < m.height && y0 < 0; y++) for (let x = 0; x < m.width; x++) if (d[(y * m.width + x) * 4 + 3]) { y0 = y; break; }
    for (let y = y0; y < y0 + 12; y++) for (let x = 0; x < m.width; x++) if (d[(y * m.width + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    const c = mk(20, 20); c.g.imageSmoothingEnabled = false; c.g.fillStyle = '#cfe0c0'; c.g.fillRect(0, 0, 20, 20); c.g.drawImage(m, Math.round(10 - (x0 + x1 + 1) / 2), 2 - y0); k.face = c.toDataURL();
  } catch (e) { k.face = ''; } return k.face;
};
UI.openExpress = function (o) {
  UI.xpObj = o; const E = EXPRESS[o.k] || EXPRESS.shop, cut = EXPRESS_CUT, order = ['fresh', 'swap', 'order', 'have'];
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
