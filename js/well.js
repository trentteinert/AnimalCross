// The wishing well in town (11 Dec): a coin project for the whole island, and somewhere for spare coins to go.
//   Press at the well: one coin drops in (no window, just a little message over the well). Everyone's coins fill one pot toward the current wish (its goal grows 25% with each one).
//   When the pot is full the wish comes true: everyone on the island is blessed with +25% XP and coins for 24 hours (WISH.bless), and everyone who tossed coins into
//   that wish gets WISH.gems gems. The pot is the server's (server/src/index.js 'wish'); offline it is your own.
// Also here: PLAYTEST_XP, a flat XP boost for the playtest (1 for none).
const WISH = { gap: 0.35, gems: 3, bless: 1.25, goal: 1000, grow: 1.25, life: 24 * 3600 * 1000, island: null };
const PLAYTEST_XP = 1.5;   // PLAYTEST (11 Dec): all XP x1.5 so testers see more zones in a session. Set 1 after the playtest
const wishState = () => WISH.island || (S.wishLocal = S.wishLocal || { k: 1, n: 0, goal: WISH.goal, until: 0 });
const wishBlessed = () => wishState().until > Date.now();
const xpBoost = () => PLAYTEST_XP * (wishBlessed() ? WISH.bless : 1);   // (js/hud.js gainXP)
function wishGot(w) {   // the island's well (the welcome, and 'wish' whenever anyone tosses coins)
  if (!w || !(w.k > 0)) return; const was = WISH.island; WISH.island = w; wishCheck(was);
}
function wishCheck(was) {   // a wish you tossed coins into came true: your gems (once), and the blessing news
  const my = S.wish || (S.wish = { k: wishState().k, gave: 0 }), w = wishState();
  if (w.k > my.k) {
    if (my.gave > 0) { S.gems = (S.gems | 0) + WISH.gems; UI.banner('Your wish came true!', `The island is blessed: +25% XP and coins for everyone for 24 hours. +${WISH.gems} gems for helping`); sfx('rare'); }
    else if (was && w.until > Date.now()) UI.banner('A wish came true!', 'The island is blessed: +25% XP and coins for 24 hours');
    S.wish = { k: w.k, gave: 0 }; saveState(); HUD.drawStats();
  }
}
function wishToss(c) {
  c = c | 0; if (!(c > 0)) return; const o = W.objs.find(q => q.k === 'well');
  if ((S.coins | 0) < c) { if (o) floater(o.x, o.y - 24, 'No coins to toss', '#e8d8b8'); sfx('no'); return; }
  wishCheck(); S.coins -= c; S.wish.gave += c; S.wishAll = (S.wishAll | 0) + c;
  if (NET.on) { NET.send({ t: 'wish', c }); const w = wishState(); if (w.n + c < w.goal) w.n += c; }   // (13 Dec: counted here at once, so the number goes up as you toss; the island's own count comes back and replaces it)
  else { const w = wishState(); w.n += c; if (w.n >= w.goal) { w.k++; w.n = 0; w.goal = Math.round(w.goal * WISH.grow / 10) * 10; w.until = Date.now() + WISH.life; } wishCheck(); }
  const w = wishState(); if (o) { burst(o.x, o.y - 14, '#f0d070', 4, 30, 0.5, 90, 1); floater(o.x, o.y - 24, `Plink! Wish ${w.k}: ${w.n.toLocaleString()} / ${w.goal.toLocaleString()}`, '#f0d070'); }
  sfx('coin'); if (typeof TASKS !== 'undefined') TASKS.achCheck(); saveState(); HUD.drawStats();
}
const wishLeft = () => { const ms = wishState().until - Date.now(), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60; return h ? `${h}h ${m}m` : `${m}m`; };
let WELL_T = 0;
function wellUse() { const t = performance.now() / 1000; if (t - WELL_T < WISH.gap) return; WELL_T = t; wishToss(1); }   // (js/buildings.js: pressing at the well drops one coin in)
