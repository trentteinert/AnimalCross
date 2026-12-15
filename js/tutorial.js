'use strict';
// The first five minutes: a scripted walk through the loop. Four digs that can't go wrong (two new finds, then a worse and a better copy of the first),
// then donate the new ones to the curator, swap in the better copy, sell the spare one, and upgrade the Stone Mattock to Bronze at the workbench. S.tut is the step:
// 0-3 the four digs, 4 donate, 5 sell, 6 upgrade the Stone Mattock to Bronze at the workbench, 99 done. A hand shows where to tap (or hold), the tip box says what to do, and a pointer leads the way.
const TUT_FINDS = [{ id: 'jug', pct: 63 }, { id: 'ancient_bowl', pct: 71 }, { id: 'jug', pct: 86 }];   // two new finds, then a better copy of the first (swapped in at the museum, the curator hands the old one back to sell)
const DONATE_PAY = { fresh: 15, swap: 5 }, DONATE_XP = { fresh: 8, swap: 4 };   // what the curator gives for a new piece, and for swapping in a better copy
// Kudos: the museum's thanks. Each piece on show is worth some (rarer, a better tier and more intact are worth more), and your kudos are the sum of what is on show:
// they stack up and are never spent, and open new dig sites (SITES[].kudos) and, later, special items. Swapping in a better copy adds only the difference.
const KUDOS_R = [5, 8, 12], KUDOS_T = [1, 1.5, 2];   // by rarity (common, uncommon, rare); by tier (plain, decorated, gilded)
const kudosOf = a => { const it = ITEM[a.id], r = it.r | 0; if (it.ex) return KUDOS_R[r]; return Math.max(1, Math.round(KUDOS_R[r] * KUDOS_T[clamp(a.tier | 0 || 1, 1, 3) - 1] * (0.5 + 0.5 * (a.pct | 0) / 100))); };   // (a 40% plain comb is 4, a 100% gilded one 10)
const donK = id => S.donK && S.donK[id] != null ? S.donK[id] : S.donP && S.donP[id] != null ? kudosOf({ id, tier: (S.don && S.don[id]) || 1, pct: S.donP[id] }) : null;   // what the piece on show is worth   // what the curator gives for a new piece, and for swapping in a better copy
const TUT = {
  on: () => (S.tut | 0) < TUT_FINDS.length,                    // still on the scripted digs
  active: () => (S.tut | 0) < 99,
  find() { const f = TUT_FINDS[S.tut | 0] || TUT_FINDS[0]; return { kind: 'artifact', id: f.id, pct: f.pct, potential: f.pct, fixed: true, wild: true, tier: 1 }; },
  found() { if (TUT.on()) { S.tut = (S.tut | 0) + 1; if (S.tut >= TUT_FINDS.length) S.tut = 4; if (S.tut === 4) setTimeout(() => { UI.toast('Your bag is full!', 'gold'); sfx('level'); }, 1400); saveState(); } },
  failed() { },   // (the scripted digs can't be failed: see the catch settings in js/dig.js)
};
// ---- donations (the curator) ------------------------------------------------------------------------------------------------------------------
const chainNext = id => { const c = chainOf(id); return c && c.find(q => !(S.don && S.don[q])); };   // the piece of an ordered exhibit the curator wants next
const donState = a => { const d = donK(a.id); if (d == null && chainOf(a.id) && chainNext(a.id) !== a.id) return 'order'; return d == null ? 'fresh' : kudosOf(a) > d ? 'swap' : 'have'; };   // 'order': a statue piece whose turn has not come   // a find you hold: new to the museum, better than the one there, or not
UI.openDonate = function () {
  const first = {}; S.arts.forEach((a, i) => { if (first[a.id] == null) first[a.id] = i; });
  const order = ['fresh', 'swap', 'wait', 'order', 'have'];
  const rows = S.arts.map((a, i) => ({ a, i, st: donState(a) === 'fresh' && (S.tut | 0) === 4 && first[a.id] !== i ? 'wait' : donState(a) })).sort((p, q) => order.indexOf(p.st) - order.indexOf(q.st)).map(({ a, i, st }) => {
    const k = kudosOf(a), d = donK(a.id) || 0, was = S.donP && S.donP[a.id], shown = (S.don && S.don[a.id] > 1 ? tierName(a.id, S.don[a.id]).toLowerCase() + ' ' : '') + was + '%';
    const sub = st === 'fresh' ? `${a.pct}% intact · new · +${k} kudos` : st === 'swap' ? `${a.pct}% intact · replaces the ${shown} · +${k - d} kudos` : st === 'wait' ? `${a.pct}% intact · donate your first one` : st === 'order' ? `Goes on after the ${ITEM[chainNext(a.id)].name.replace(/^(Statue|Monument) /, '').toLowerCase()}` : `${a.pct}% intact · the ${shown} on show is better`;
    return { pic: clogPic(a.id, a.tier, 12), name: esc(nameOf(a)), sub, warn: st === 'fresh' || st === 'swap', btn: st === 'fresh' ? { label: 'Donate', act: 'donate:' + i, cls: 'go', w: 27 } : st === 'swap' ? { label: 'Swap in', act: 'donate:' + i, cls: 'go', w: 27 } : st === 'order' ? { label: 'Later', dis: true, w: 27 } : { label: 'On show', dis: true, w: 27 } };
  });
  const best = bestDonations(), tot = best.reduce((t, q) => t + q.gain, 0);
  const foot = (S.tut | 0) === 4 ? null : best.length ? { label: `Donate all (${best.length}) +${tot} kudos`, act: 'donateall', cls: 'go' } : { label: 'Donate all', dis: true };
  UI.listWin('donate', { talk: keeperTalk('Curator'), fit: 4, footSpace: true, title: 'Museum Curator', count: `<img class="sc" src="assets/ui/hud/ic_kudos.png" alt="">${S.kudos | 0}`, rows, foot, pk: 'don/', empty: 'Nothing to donate right now. ' + (UI.curTip || (UI.curTip = CURATOR_TIPS[Math.floor(Math.random() * CURATOR_TIPS.length)])) }); WIN.redraw = UI.openDonate;
};
function bestDonations() {   // for "Donate all": the most valuable copy of each find the museum wants (one per find)
  const by = {}; S.arts.forEach((a, i) => { const st = donState(a); if (st === 'have' || st === 'order') return; const g = kudosOf(a) - (donK(a.id) || 0); if (!by[a.id] || g > by[a.id].gain) by[a.id] = { i, gain: g }; }); return Object.values(by);
}
function donateAll() { if (!bestDonations().length) { sfx('no'); return; } const k0 = S.kudos | 0, c0 = S.coins | 0; let n = 0; UI.donQuiet = true; for (let g = 0; g < 99; g++) { const b = bestDonations().sort((p, q) => q.i - p.i); if (!b.length) break; donate(b[0].i); n++; } UI.donQuiet = false; UI.toast(n + ' donated!  +' + (S.coins - c0) + ' coins, +' + (S.kudos - k0) + ' kudos', 'gold'); UI.refresh(); UI.openDonate(); }
function donate(i, cut) {   // cut: what share of the coins you get (an express collector keeps the rest: js/express.js). (13 Dec: the kudos and XP are always all yours)
  const a = S.arts[i]; if (!a) return; const st = donState(a); if (st === 'have' || st === 'order') { sfx('no'); return; } cut = cut == null ? 1 : cut;
  const k0 = S.kudos | 0, val = kudosOf(a), gain = Math.round(Math.max(0, val - (donK(a.id) || 0))), pay = Math.round(DONATE_PAY[st] * cut * coinBoost());
  S.don = S.don || {}; S.donP = S.donP || {}; S.donK = S.donK || {}; const old = st === 'swap' && S.donP[a.id] != null ? { id: a.id, pct: S.donP[a.id], tier: S.don[a.id] || 1 } : null;
  S.don[a.id] = a.tier | 0 || 1; S.donP[a.id] = a.pct; S.donK[a.id] = val; S.arts.splice(i, 1);
  if (old) S.arts.push(old);   // (the curator hands back the copy that was on show: sell it, or keep it)   // (the copy on show is the one just given)
  S.coins += pay; S.kudos = k0 + gain; gainXP(DONATE_XP[st]);
  if (typeof TASKS !== 'undefined') TASKS.ev('donate'); S.season = S.season || {}; S.season.dons = (S.season.dons | 0) + 1; S.season.kudos = (S.season.kudos | 0) + gain;   // (this season's part in the community window)
  if (typeof AUG_SLOTS !== 'undefined') AUG_SLOTS.forEach((k, i) => { if (k > k0 && k <= S.kudos) setTimeout(() => { UI.note('Augment slot unlocked', `Slot ${i + 1} at the workbench`); sfx('level'); }, 1600); });   // (lifetime kudos open augment slots: js/gear.js)
  SITES.forEach(z => { if (z.kudos > k0 && z.kudos <= S.kudos && mattock().tier >= z.tier) setTimeout(() => { UI.note('New dig site open', z.n); HUD.tipFlash(`${z.n} is open: look for its marked ground`); }, 900); }); sfx(st === 'fresh' ? 'level' : 'coin');
  (UI.newShow = UI.newShow || []).push(a.id);   // (its case sparkles once the window is closed: js/museum.js)
  if (UI.donQuiet) return;
  UI.toast((st === 'fresh' ? ITEM[a.id].name + ' donated!' : 'Better ' + ITEM[a.id].name + ' on show! The old one is back in your bag.') + '  +' + pay + ' coins, +' + gain + ' kudos', 'gold');
  UI.refresh(); if (UI.cur === 'express' && UI.xpObj) UI.openExpress(UI.xpObj); else UI.openDonate();
}
// ---- (13 Dec) the arrival: you step off the boat onto the dock. The digger by the campfire calls over: grab the mattock and brush off the crate,
// then dig the ground anywhere (then the four scripted digs above). S.intro: 0 on the dock, no tools; 2 tools in hand (old saves count as 2)
const INTRO = { near: 90, grab: 20 };   // how near you must be to hear the digger by the fire; to pick the tools off the crate
const dockObj = v => W.objs && W.objs.find(o => o.k === 'dprop' && o.v === v);
TUT.init = function () { if (S.intro == null) S.intro = ((S.tut | 0) > 0 || (S.arts && S.arts.length) || (S.stats && (S.stats.digs | 0) > 0)) ? 2 : 0; };
TUT.noTools = () => (S.intro | 0) < 2 && (S.tut | 0) < 99;   // (a skipped walkthrough: tools in hand)
TUT.dockSpawn = function () {   // a new player starts on the dock, by the boat, looking toward the camp
  const p = dockObj('planks'); if (!p || !p.spr) return null; const x = p.x - 30, y = p.y - 14; return blockedAt(x, y, 3, 3, true) ? null : { x, y };
};
TUT.say = function () {   // what the digger by the fire calls out right now (a short bubble, only when useful)
  if (W.theme === 'museum' || EDIT) return null; const t = S.tut | 0;
  if ((S.intro | 0) < 2) return !TUT.metT || performance.now() - TUT.metT < 3500 ? 'Welcome to Digmere! Fresh off the boat? Thought so. You\'ve got the look.' : 'Grab that mattock and brush by the crate. Trust me, I studied this.';   // (a welcome first, then what to do)
  if (t === 0 && !A) return (S.stats && (S.stats.digs | 0) > 0) ? 'Keep at it! Tap the ground to dig again.' : 'Now tap the ground to dig!';   // (13 Dec: a dig that came to nothing, walked away from: he says to try again)
  if (t === 1 && !A && !ME.hold && S.arts.length >= 1) return 'You found something? Well, that looks important. Probably. Keep digging.';
  if (t === 2 && !A && !ME.hold && S.arts.length >= 2) return 'One more! Dig again.';
  if (t === 4 && !(S.don && Object.keys(S.don).length)) return 'Take those to the museum. The curator knows the old stuff. I know it too. Just... less.';
  return null;
};
const TOM_IDLE = ['Pirates. I reckon it was pirates.', 'Ancient? Oh, easily two hundred years. Maybe three.', 'I studied this, you know. Some of it.', 'Back again? Find anything I\'d have found?'];   /* (15 Dec) Tutor Tom, after the tutorial: wild, confident guesses */
TUT.idleSay = function () { if (TUT.active() || W.theme === 'museum' || EDIT || UI.isOpen) return null; const t = Math.floor(performance.now() / 9000); return t % 3 === 2 ? null : TOM_IDLE[Math.floor(t / 3) % TOM_IDLE.length]; };
TUT.drawSay = function (g, cx, cy) {   // the bubble over the digger by the fire (js/game.js, with the name tags)
  const txt = (TUT.active() && TUT.say()) || TUT.idleSay(), o = txt && dockObj('sitter'); if (!o || !ME || Math.hypot(ME.x - o.x, ME.y - o.y) > INTRO.near) return; if (!TUT.metT) TUT.metT = performance.now();
  g.save(); g.font = '6px "m6x11", monospace'; g.textAlign = 'center';   // (its own font, measured and drawn the same)
  const words = txt.split(' '), lines = []; let ln = ''; for (const w of words) { const t2 = ln ? ln + ' ' + w : w; if (g.measureText(t2).width > 78 && ln) { lines.push(ln); ln = w; } else ln = t2; } if (ln) lines.push(ln);
  const bw = Math.ceil(Math.max(...lines.map(l => g.measureText(l).width))) + 6, bh = lines.length * 7 + 3, x = Math.round(o.x - cx), y = Math.round(o.y - o.spr.ay - cy) - 4 - Math.round(Math.sin(performance.now() / 400)), bx = x - 5, by = y - bh - 3;   /* (13 Dec: off to his right, clear of the crate and the hand pointing at it) */
  g.fillStyle = '#2a1c1c'; g.fillRect(bx, by - 1, bw, bh + 2); g.fillRect(bx - 1, by, bw + 2, bh); g.fillStyle = '#f5e9cf'; g.fillRect(bx, by, bw, bh);
  g.fillStyle = '#2a1c1c'; g.fillRect(x - 1, by + bh + 1, 2, 2); g.fillStyle = '#f5e9cf'; g.fillRect(x - 1, by + bh, 2, 2); g.fillStyle = '#2a1c1c'; lines.forEach((l, i) => g.fillText(l, bx + (bw >> 1), by + 7 + i * 7)); g.restore();   /* (the text centred in the box, wherever the box is pushed to stay on screen) */
};
TUT.pickTarget = function (px, py, consider) {   // the crate's tools, to tap (the action button) while you have none
  if (W.theme === 'museum') return; const tm = dockObj('sitter'); if (tm && !TUT.noTools()) consider('tom', tm, tm.x, tm.y - 6, Math.hypot(px - tm.x, py - tm.y), 26, -4);   /* (15 Dec) Tutor Tom, by the fire: talk to him like anyone else */
  if (!TUT.noTools()) return; const c = dockObj('crate'); if (!c) return; consider('pickup', c, c.x, c.y - 6, Math.hypot(px - c.x, py - c.y), 28, -6);
};
TUT.take = function () {   // tapped: the mattock and brush are yours
  if (!TUT.noTools()) return; S.intro = 2; saveState(); sfx('rare'); UI.toast('Got a Stone Mattock and a Brush!', 'gold'); if (typeof HUD !== 'undefined' && HUD.tipFlash) HUD.tipFlash('Tap the ground to dig');
};
// ---- the steps ------------------------------------------------------------------------------------------------------------------------------
const inMuseum = () => W.theme === 'museum';
function tutGoal() {   // what to do now: the tip, and where the pointer leads (a world point, or null)
  const t = S.tut | 0;
  if ((S.intro | 0) < 2 && W.theme !== 'museum') { const c = dockObj('crate'); return { tip: 'Grab the mattock and brush from the crate', at: c && { x: c.x, y: c.y - 14 } }; }
  if (t < 4) return null;   // (the digs use the hand and the usual hints)
  const exitPt = () => { const o = W.objs.find(q => q.k === 'mexit'); return o && { x: o.x, y: o.y - 8 }; };
  const objPt = k => {   // a stall; or, in a shop building, its door from outside and the place that does the job once you are in (the counter, or the Mattocks workbench: js/buildings.js)
    const st = W.objs.find(q => q.k === k && !STALL_KINDS.includes(q.k)); if (st) return { x: st.x, y: st.y - 20 };   // (not Speedy Sam's spots: the old stall kinds are his now, out in the zones)
    const spot = k === 'bench' ? W.objs.find(q => q.k === 'bcounter' && q.kind === 'bench') : null, b = spot ? spot.owner : typeof bldgFor === 'function' && bldgFor(k); if (!b) return null;
    if (typeof bldgHas === 'function' && ME && !bldgHas(b, ME.x, ME.y)) { const sp = b.spr, m = sp && sp.m; if (m) return { x: b.x - sp.ax + (m.d0 + m.d1) / 2, y: b.y - 6 }; }
    const c = spot || b.counter; return c && (c.mark ? { x: c.mark[0], y: c.mark[1] } : { x: c.x, y: c.y - 20 });
  };
  if (t === 4) {
    if (inMuseum()) { const c = W.objs.find(o => typeof isCuratorObj === 'function' && isCuratorObj(o)); return { tip: S.don && S.don.jug && S.don.ancient_bowl ? 'Swap in your better Clay Jug' : 'Donate your new finds to the curator', at: c && { x: c.x, y: c.y - 30 } }; }
    return { tip: 'Bag full! Take your finds to the museum', at: MDOOR && { x: MDOOR.x, y: MDOOR.y - 24 } };
  }
  if (t === 5) return { tip: "Sell your spare Clay Jug to Bits at Bits 'n Bobs", at: inMuseum() ? exitPt() : objPt('shop') };
  if (t === 6) return { tip: 'Upgrade your Stone Mattock to Bronze at the workbench', at: inMuseum() ? exitPt() : objPt('bench') };
  return null;
}
TUT.tip = () => { const g = tutGoal(); return g ? g.tip : null; };
TUT.step = function () {   // move on when a step is done (checked every frame; cheap)
  const t = S.tut | 0; if (t >= 99) return;
  if (t === 4 && !S.arts.some(a => donState(a) !== 'have')) { S.tut = 5; UI.toast('The museum thanks you!', 'gold'); }
  else if (t === 5 && !S.arts.length) { S.tut = 6; }
  else if (t === 6 && (S.gear.mattock | 0) > 0) { S.tut = 99; setTimeout(() => { UI.banner('You are a digger now!', 'Dig at the marked sites for rarer finds'); sfx('rare'); }, 600); if (!S.created) setTimeout(() => { if (!UI.isOpen) UI.openMe(true); else UI.wantMe = true; }, 3200); }   // then: make your character
  if (S.tut !== t) { saveState(); sfx('pop'); if (S.tut >= 99 && UI.cur === 'bench') UI.openBench(null, true); if (S.tut >= 99 && typeof TASKS !== 'undefined') setTimeout(() => TASKS.achCheck(true), 4000); if (S.tut >= 99 && typeof DAILY !== 'undefined') setTimeout(DAILY.check, 9000);   /* (the daily reward waits for the walkthrough to end) */ }   // (then the achievements the walkthrough earned, in one notice)   // (the workbench's other tabs show once the walkthrough is done)
};
// ---- the hand and the pointer ---------------------------------------------------------------------------------------------------------------
function tutUiTarget() {   // while a window is open during the walkthrough: the button to press next
  const t = S.tut | 0, q = sel => document.querySelector('#modal ' + sel);
  if (t === 4 && UI.cur === 'donate') return q('.spill[data-act^="donate:"]');
  if (t === 5 && UI.cur === 'shop') return UI.stab === 'sell' ? q('.spill[data-act^="shopsell:"]') : q('[data-act="stab:sell"]');
  if (t === 6 && UI.cur === 'bench') return q('[data-act="mbuy"]');
  if (t >= 5 && t <= 6 && UI.isOpen && UI.cur !== (t === 5 ? 'shop' : 'bench')) return q('[data-act="close"]');   // (some other window: close it first)
  return null;
}
TUT.tick = function () {
  const el = document.getElementById('tuthand'); if (!el) return; if (!TUT.active() || EDIT) { el.className = 'hidden'; tutGlow(null); TUT.pointing = false; return; }
  TUT.step();
  const scr = (wx, wy) => [(wx - Math.round(cam.x)) * Z, (wy - Math.round(cam.y)) * Z];
  let mode = null, x = 0, y = 0, label = '', glow = null;
  if (TUT.noTools() && !UI.isOpen && target && target.kind === 'pickup') { const c = target.ref; [x, y] = scr(c.x, c.y - 10); mode = 'tap'; label = 'Tap to pick up'; }
  else if (TUT.on() && !UI.isOpen && !TUT.noTools()) {
    if (A && A.ph === 'catch') { const b = document.querySelector('#cgame .cfr'); if (b) { const r = b.getBoundingClientRect(); mode = 'hold'; x = r.right + 10; y = r.top + r.height * 0.55; label = 'Hold'; } }
    else if (A && A.ph === 'nudge' && A.bit) { [x, y] = scr(ME.x, ME.y - 10 + pitZ(ME.x, ME.y) * PIT_U); mode = 'tap'; label = 'Tap!'; }
    else if (!A && target && target.kind === 'dig') { const wx = (target.tx + 0.5) * TS, wy = (target.ty + 0.5) * TS; [x, y] = scr(wx, wy + pitZ(wx, wy) * PIT_U); mode = 'tap'; label = 'Tap to dig'; }
  } else if (UI.isOpen) {
    glow = tutUiTarget(); if (glow) { const r = glow.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top - 2; mode = 'point'; }
  } else {
    const g = tutGoal(); if (g && g.at) {
      [x, y] = scr(g.at.x, g.at.y); const m = 24, mt = 48 * HUD.u, W2 = innerWidth, H2 = innerHeight;   // (kept clear of the boxes along the top)
      if (x > m && x < W2 - m && y > mt && y < H2 - m) mode = 'point';
      else { const cx = W2 / 2, cy = (H2 + mt - m) / 2, dx = x - cx, dy = y - cy, k = Math.min((W2 / 2 - m) / Math.abs(dx || 1), (dy < 0 ? cy - mt : H2 - m - cy) / Math.abs(dy || 1)); x = cx + dx * k; y = cy + dy * k; mode = 'edge'; el.style.setProperty('--rot', (Math.atan2(dy, dx) * 180 / Math.PI - 90).toFixed(0) + 'deg'); }
    }
  }
  if (mode === 'point' && !UI.isOpen || mode === 'edge') {   // out in the world: never over the menu buttons, the boxes along the top or the action button; slid toward the middle until clear
    const hud = [...document.querySelectorAll('#menu > *, #act.show, #hstats, #htip.show, #hmini, #buffs')].filter(e => getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden').map(e => e.getBoundingClientRect()).filter(r => r.width && r.height);
    const hs = 12 * HUD.u * 0.75 + 6, hit = (px, py) => hud.some(r => { const x0 = px - hs / 2, x1 = px + hs / 2, y0 = mode === 'edge' ? py - hs / 2 : py - hs, y1 = mode === 'edge' ? py + hs / 2 : py; return x1 > r.left && x0 < r.right && y1 > r.top && y0 < r.bottom; });
    if (hit(x, y)) {
      const tx = x, ty = y, cx = innerWidth / 2, cy = innerHeight / 2, d = Math.hypot(cx - x, cy - y) || 1;
      for (let k = 0; k < 120 && hit(x, y); k++) { x += (cx - x) / d * 4; y += (cy - y) / d * 4; }
      if (mode === 'point') { mode = 'edge'; el.style.setProperty('--rot', (Math.atan2(ty - y, tx - x) * 180 / Math.PI - 90).toFixed(0) + 'deg'); }   // (what it points at is under a button: it points toward it from just clear of them)
    }
  }
  tutGlow(glow); TUT.pointing = !!mode;   // (while it points, the hand over things you can use stays away: one pointer at a time)
  if (!mode) { el.className = 'hidden'; return; }
  el.className = mode; el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px'; const lb = el.querySelector('b'); if (lb.textContent !== label) lb.textContent = label;
};
function tutGlow(e) { if (TUT.glow === e) return; if (TUT.glow) TUT.glow.classList.remove('tutglow'); TUT.glow = e; if (e) e.classList.add('tutglow'); }   // the button to press pulses
