// The wishing well in town (11 Dec): a coin project for the whole island, and somewhere for spare coins to go.
//   Toss coins in (WISH.toss): each 100 coins gives you WISH.xp XP. Everyone's coins fill one pot toward the current wish (its goal grows 25% with each one).
//   When the pot is full the wish comes true: everyone on the island is blessed with +25% XP for 24 hours (WISH.bless), and everyone who tossed coins into
//   that wish gets WISH.gems gems. The pot is the server's (server/src/index.js 'wish'); offline it is your own.
// Also here: PLAYTEST_XP, a flat XP boost for the playtest (1 for none).
const WISH = { toss: [100, 1000, 10000], xp: 20, gems: 3, bless: 1.25, goal: 50000, grow: 1.25, life: 24 * 3600 * 1000, island: null };
const PLAYTEST_XP = 1.5;   // PLAYTEST (11 Dec): all XP x1.5 so testers see more zones in a session. Set 1 after the playtest
const wishState = () => WISH.island || (S.wishLocal = S.wishLocal || { k: 1, n: 0, goal: WISH.goal, until: 0 });
const wishBlessed = () => wishState().until > Date.now();
const xpBoost = () => PLAYTEST_XP * (wishBlessed() ? WISH.bless : 1);   // (js/hud.js gainXP)
function wishGot(w) {   // the island's well (the welcome, and 'wish' whenever anyone tosses coins)
  if (!w || !(w.k > 0)) return; const was = WISH.island; WISH.island = w; wishCheck(was);
  if (UI.isOpen && UI.cur === 'well') UI.openWell(true);
}
function wishCheck(was) {   // a wish you tossed coins into came true: your gems (once), and the blessing news
  const my = S.wish || (S.wish = { k: wishState().k, gave: 0 }), w = wishState();
  if (w.k > my.k) {
    if (my.gave > 0) { S.gems = (S.gems | 0) + WISH.gems; UI.banner('Your wish came true!', `The island is blessed: +25% XP for everyone for 24 hours. +${WISH.gems} gems for helping`); sfx('rare'); }
    else if (was && w.until > Date.now()) UI.banner('A wish came true!', 'The island is blessed: +25% XP for 24 hours');
    S.wish = { k: w.k, gave: 0 }; saveState(); HUD.drawStats();
  }
}
function wishToss(c) {
  c = c | 0; if (!(c > 0)) return; if ((S.coins | 0) < c) { UI.toast(`You need ${c.toLocaleString()} coins to toss that many`, 'info'); sfx('no'); return; }
  wishCheck(); S.coins -= c; S.wish.gave += c; S.wishAll = (S.wishAll | 0) + c; gainXP(c / 100 * WISH.xp);
  if (NET.on) NET.send({ t: 'wish', c });
  else { const w = wishState(); w.n += c; if (w.n >= w.goal) { w.k++; w.n = 0; w.goal = Math.round(w.goal * WISH.grow / 1000) * 1000; w.until = Date.now() + WISH.life; } wishCheck(); }
  const o = W.objs.find(q => q.k === 'well'); if (o) { burst(o.x, o.y - 14, '#f0d070', 8, 40, 0.6, 90, 1); floater(o.x, o.y - 24, `+${Math.round(c / 100 * WISH.xp)} XP`, '#8fe09a'); }
  sfx('coin'); if (typeof TASKS !== 'undefined') TASKS.achCheck(); saveState(); HUD.drawStats(); UI.openWell(true);
}
const wishLeft = () => { const ms = wishState().until - Date.now(), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60; return h ? `${h}h ${m}m` : `${m}m`; };
UI.openWell = function (again) {
  const w = wishState(), pct = Math.min(1, w.n / w.goal), bar = `<i class="wbar"><i style="width:${Math.round(pct * 100)}%"></i></i>`;
  const rows = [{ pic: '<img class="petpic" src="assets/ui/hud/ic_gold.png" alt="">', name: `Wish ${w.k}: bless the island`, sub: `${bar}${w.n.toLocaleString()} of ${w.goal.toLocaleString()} coins${S.wish && S.wish.gave ? ` · you: ${S.wish.gave.toLocaleString()}` : ''}` }]
    .concat(WISH.toss.map(c => ({ pic: '<img class="petpic" src="assets/ui/hud/ic_gold.png" alt="">', name: `Toss ${c.toLocaleString()} coins`, sub: `+${(c / 100 * WISH.xp).toLocaleString()} XP`, btn: { label: coin(c >= 1000 ? c / 1000 + 'k' : c), act: 'wtoss:' + c, w: 34, cls: 'go', dis: (S.coins | 0) < c } })));
  UI.listWin('well', { title: 'The Wishing Well', rows, fit: 4, pk: 'well',
    note: (wishBlessed() ? `<b>The island is blessed: +25% XP for ${wishLeft()} more.</b> ` : '') + `Everyone's coins fill the pot. When it's full the wish comes true: +25% XP for the whole island for a day, and ${WISH.gems} gems for everyone who helped.` });
  if (!again) sfx('coin');
};
function wellUse() { UI.openWell(); }   // (js/buildings.js: pressing at the well)
{ const tc = UI.taskClick; UI.taskClick = function (a, p, p2) { if (a === 'wtoss') { wishToss(+p); return true; } return tc ? tc(a, p, p2) : false; }; }
