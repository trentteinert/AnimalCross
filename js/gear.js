// Equipment systems (prototype, from "Kudos Equipment Systems" brief, 7 Dec 2026): mattock upgrades, mattock attachments, augments, brushes.
//   Mattocks (MATTOCKS in js/data.js): Stone (the walkthrough's) → Bronze → Steel → Diamond, bought with coins at the workbench. Each is faster,
//     opens the next dig zones, and makes decorated and gilded finds a little more likely.
//   Attachments: only dug up (8 Dec): about 1 dig in ATT_DIG brings up a broken one, from those your mattock can find (ATTACH need). Matt at Mattocks 'n More fixes it
//     for a fee (ATT_FIX) and it is yours for good, free to swap at the workbench. A second one of the same: Matt buys it (ATT_SELL). One slot (two on the Diamond Mattock).
//   Augments: from crates (coins): 80% a filler prize, 20% an augment, by its tier (Legendary Swift Hands; Epic; Rare; Common). New: a random strength (I 60%, II 30%, III 10%). One you already have: up one strength; at Rare, nothing.
//     Slots open with lifetime kudos (AUG_SLOTS). Small boosts, no downsides.
//   Brushes (BRUSHES in js/data.js): Standard, Wide, Precision, Automatic; bought at the equipment stall, one in use, free to switch.
// EQ.calc() is the one place every number is worked out (dig time, category odds, tier odds, brushing); the debug window shows it (Settings).
// All values are first guesses for playtesting.
const EQ_CFG = {
  speedStack: 'add',   // how speed boosts combine (provisional): 'add' sums the percentages, then time = base / (1 + sum); 'mult' multiplies (1 + each)
  tierStack: 'add',    // the same for the decorated/gilded odds
  autoSecs: 5,         // how long the Automatic Brush takes to fill the meter (about a normal brushing)
  crate: 250,          // coins for an augment crate
  crateOdds: [60, 30, 10],   // common / uncommon / rare
  crateFiller: 0.8,   // (12 Dec) chance a crate holds a filler prize instead of an augment (CRATE_FILL, below)
  augPct: [2, 4, 7]          // what each strength gives, in %
};
const ATTACH = [   // cat: the artifact group it favours (ART_CATS), +25% relative, the group's share normalised so the odds still add up
  // zone: the dig zone it turns up in (11 Dec: each attachment belongs to a zone, so the later ones wait for the zones that open later). need: its grade, for Matt's fee
  { id: 'pottery', n: 'Pottery Attachment', cat: 'pottery', d: 'Turns up pottery more often (+25%)', zone: 'meadows', need: 1, cost: 400 },
  { id: 'weaponry', n: 'Weaponry Attachment', cat: 'weaponry', d: 'Turns up weaponry more often (+25%)', zone: 'shores', need: 1, cost: 400 },
  { id: 'jewelry', n: 'Jewelry Attachment', cat: 'jewelry', d: 'Turns up jewelry more often (+25%)', zone: 'wetlands', need: 2, cost: 900 },
  { id: 'swift', n: 'Swift Attachment', speed: 15, tier: -15, d: 'Digs 15% faster, but decorated and gilded finds are 15% rarer', zone: 'wetlands', need: 2, cost: 900 },
  { id: 'precision', n: 'Precision Attachment', speed: -10, tier: 15, d: 'Decorated and gilded finds are 15% more likely, but digs are 10% slower', zone: 'cliffside', need: 2, cost: 900 },
  { id: 'fossil', n: 'Fossil Attachment', cat: 'fossil', d: 'Turns up fossils more often (+25%). No fossils on the island yet', zone: 'deep', need: 2, cost: 900 },
  { id: 'ritual', n: 'Ritual Attachment', cat: 'ritual', d: 'Turns up ritual & arts finds more often (+25%)', zone: 'deep', need: 2, cost: 900 }];
const attZone = a => typeof ZONES !== 'undefined' ? ZONES.find(z => z.id === a.zone) : null;
const attReach = a => { const z = attZone(a); return !z || (zoneOpen(z) && (z.lvl | 0) <= levelOf(S.xp).L); };   // (you can dig where it turns up: the zone's mattock and level, js/gates.js)
const ATT = {}; ATTACH.forEach(a => ATT[a.id] = a);
const ATT_DIG = 90, ATT_FIX = [0, 20, 20], ATT_SELL = [0, 80, 220];   // 1 in this many digs in a zone that has attachments (11 Dec: was 150, anywhere); Matt's fee and what he pays for a spare, by the attachment's need (Bronze 1, Steel 2)
const CAT_BOOST = 25;   // % for a group attachment
const AUGS = [
  { id: 'swift', n: 'Swift Hands', d: v => `Dig ${v}% faster` },
  { id: 'luck', n: 'Lucky Find', d: v => `Decorated and gilded finds ${v}% more likely` },
  { id: 'gentle', n: 'Gentle Hands', d: v => `Green zone ${v}% wider when brushing` },   // (the brief's "Steady Brush": renamed, a daily task has that name)
  { id: 'haggle', n: 'Haggler', d: v => `${v}% more coins when you sell finds` },       // (the brief's "Museum Patron": renamed, an achievement has that name)
  { id: 'scholar', n: 'Scholar', d: v => `${v}% more XP from your finds` },
  { id: 'second', n: 'Second Look', d: v => `${v * 2}% chance of a bonus coin pouch (or a gem) with each find` },
  { id: 'keen', n: 'Keen Eye', d: v => `Finds come up ${v}% more intact` }];   // (10 Dec: Scholar, Second Look, Keen Eye added)       // (the brief's "Museum Patron": renamed, an achievement has that name)
const AUG = {}; AUGS.forEach(a => AUG[a.id] = a);
const AUG_SLOTS = [100, 400, 550];   // lifetime kudos for each augment slot (10 Dec: the third was 800, more than the museum can really give)
const AUG_STR = ['I', 'II', 'III'];   // an augment's strength (12 Dec: was Common / Uncommon / Rare, now those name its tier)
const AUG_TIER = { swift: 3, luck: 2, second: 2, haggle: 1, scholar: 1, keen: 0, gentle: 0 };   // (12 Dec) how good each is: Legendary, Epic, Rare, Common
const TIER_N = ['Common', 'Rare', 'Epic', 'Legendary'], TIER_COL = ['#9aa6b2', '#4f86d6', '#9b5fd6', '#e8b030'], AUGT_W = [21, 15, 9, 10];   // a crate's odds of each augment, by its tier (per augment: Swift Hands alone gets 10)
const augPick = () => AUGS[pickW(AUGS.map(a => AUGT_W[AUG_TIER[a.id]]))];

// ---- the save ----
function eqState() {
  S.att = S.att || { own: [], on: [] }; S.att.broken = S.att.broken || []; S.aug = S.aug || { best: {}, on: [] }; S.brushes = S.brushes || ['std'];
  if (!S.brushes.includes('std')) S.brushes.unshift('std'); if (!BRUSHES[S.gear.brush] || !S.brushes.includes(BRUSHES[S.gear.brush].id)) S.gear.brush = 0;
  const slots = attSlots(); S.att.on = S.att.on.filter((id, i, a) => ATT[id] && S.att.own.includes(id) && a.indexOf(id) === i).slice(0, slots);
  S.aug.on = S.aug.on.filter((id, i, a) => AUG[id] && S.aug.best[id] != null && a.indexOf(id) === i).slice(0, augSlots());
  return S;
}
const attSlots = () => (S.gear.mattock | 0) >= 4 ? 2 : 1;   // (DIAMOND: declared below)   // (two on the Diamond Mattock)
const DIAMOND = 4;   // the Diamond Mattock (MATTOCKS index): no new zone (yet); a second attachment slot and a wider green in the catch (DIAMOND_ZONE)
const DIAMOND_ZONE = 1.15;
const augSlots = () => AUG_SLOTS.filter(k => (S.kudos | 0) >= k).length;   // (kudos only)
const augVal = id => S.aug && S.aug.best && S.aug.best[id] != null && S.aug.on.includes(id) ? EQ_CFG.augPct[S.aug.best[id]] : 0;

// ---- the numbers ----
const EQ = {};
EQ.calc = function () {   // everything equipment does, worked out in one place
  eqState(); const m = mattock(), b = brush(), on = S.att.on.map(id => ATT[id]), stack = (mode, list) => mode === 'mult' ? list.reduce((t, v) => t * (1 + v / 100), 1) : 1 + list.reduce((t, v) => t + v, 0) / 100;
  const speeds = on.filter(a => a.speed).map(a => a.speed).concat([augVal('swift'), boost('dig')].filter(Boolean));
  const speed = Math.max(0.25, stack(EQ_CFG.speedStack, speeds)), tiers = [m.bonus].concat(on.filter(a => a.tier).map(a => a.tier), [augVal('luck')]).filter(Boolean);
  const cat = {}; on.filter(a => a.cat).forEach(a => cat[a.cat] = 1 + CAT_BOOST / 100);
  return { digTime: m.t / speed, speedMult: speed, speeds, tierMult: Math.max(0.1, stack(EQ_CFG.tierStack, tiers)), tiers, cat,
    zone: b.wide * (1 + augVal('gentle') / 100) * ((S.gear.mattock | 0) >= 4 ? 1.15 : 1),   /* (the Diamond Mattock: DIAMOND_ZONE) */ lo: b.lo, hi: b.hi, auto: b.auto || 0, sellMult: 1 + augVal('haggle') / 100 };
};
EQ.catW = a => (EQ.calc().cat[a.cat] || 1);   // an artifact's weight from attachments (1 = no change)
EQ.tierOdds = function (site, depth, wild) {   // the plain / decorated / gilded odds for a dig, as rollTier works them out (for the debug window)
  const w = (TIER_W[wild ? 0 : site] || TIER_W[1]).slice(); w[0] *= Math.max(0.5, 1 - 0.1 * depth); w[1] *= 1 + 0.3 * depth; w[2] *= 1 + 0.5 * depth;
  const k = EQ.calc().tierMult; w[1] *= k; w[2] *= k; const t = w[0] + w[1] + w[2]; return w.map(v => v / t);
};
EQ.catOdds = function (rar) {   // the share of each group among the finds of one rarity (all digs anywhere: zones with their own item lists differ)
  const list = ART_BY_R[rar] || [], ws = list.map(a => EQ.catW(a)), t = ws.reduce((p, q) => p + q, 0) || 1, out = {};
  list.forEach((a, i) => out[a.cat] = (out[a.cat] || 0) + ws[i] / t); return out;
};

// ---- attachments from the ground ----
function attDig(zone) {   // after a dig in a zone: now and then a broken attachment, one of that zone's (ones you don't have yet come up three times as often)
  if ((S.tut | 0) < 99 || !zone || Math.random() * ATT_DIG >= 1) return; eqState(); const pool = ATTACH.filter(a => a.zone === zone); if (!pool.length) return;
  const a = pool[pickW(pool.map(q => S.att.own.includes(q.id) || S.att.broken.includes(q.id) ? 1 : 3))]; S.att.broken.push(a.id); saveState(); sfx('rare'); setTimeout(() => { if (typeof NET !== 'undefined') { if (NET.attLine) NET.attLine(S.name, a.id); if (NET.on) NET.send({ t: 'found', id: 'att.' + a.id, tier: 1, pct: 0 }); } }, 1000);   /* (15 Dec) in your chat feed, and others' in your zone */
  setTimeout(() => { if (typeof HUD !== 'undefined' && HUD.newFind) HUD.newFind({ card: { pic: `<img class="nfatt" src="assets/ui/gear/att_${a.id}.png" alt="">`, head: 'Broken attachment!', name: a.n, col: '#e8b860', sub: S.att.own.includes(a.id) ? `A spare: Matt will buy it off you` : `Take it to Matt: he'll fix it and fit it to your mattock` } }); else UI.note('A broken ' + a.n + '!', `Take it to Matt at Mattocks 'n More to fix it up`); }, 900);   // (14 Dec) the drop-down card, like a new find's
}
function attBroken() { eqState(); const id = S.att.broken[0]; return id && ATT[id] ? ATT[id] : null; }   /* (15 Dec) the broken attachment you're carrying, if any (Matt asks about it: js/dialog.js) */
function attGreet(b) {   /* walking into Matt's with one: he calls out from behind the counter */
  if (!b || b.v !== 'matt' || !attBroken()) return; const k = W.objs.find(o => o.k === 'bkeeper' && o.owner === b) || b.counter; if (!k) return;   /* (behind his counter) */
  floater(k.x, k.y - 34, 'Got something broken for me?', '#f0e0b0', 2.8, 1);
}
function attRepair() {   // at Matt's counter: he deals with one broken attachment you brought (fixes it for a fee, or buys a spare). true if he did something
  eqState(); if (!S.att.broken.length) return false; const id = S.att.broken[0], a = ATT[id];
  if (!a) { S.att.broken.shift(); saveState(); return false; }
  if (S.att.own.includes(id)) { const pay = ATT_SELL[a.need] || 80; S.att.broken.shift(); S.coins = (S.coins | 0) + pay; sfx('coin'); saveState(); UI.note('Matt buys your spare ' + a.n, `You have one already: +${pay} coins`); UI.refresh(); return true; }
  const fee = ATT_FIX[a.need] || 60; if ((S.coins | 0) < fee) { sfx('no'); UI.note(`Matt can fix your ${a.n}`, `It costs ${fee} coins: come back when you have them`); return true; }
  S.coins -= fee; S.att.broken.shift(); S.att.own.push(id); S.att.on.push(id); if (S.att.on.length > attSlots()) S.att.on.shift(); sfx('dig'); setTimeout(() => sfx('dig'), 220); setTimeout(() => sfx('level'), 520);   // (a few hammer blows)
  saveState(); UI.note(`Matt fixed your ${a.n}!`, `-${fee} coins · fitted on your mattock`); UI.refresh(); if (typeof guideCheck === 'function') guideCheck(); return true;
}

// ---- buying and switching ----
function buyMattock() {
  const k = (S.gear.mattock | 0) + 1, m = MATTOCKS[k]; if (m && (m.lv | 0) > levelOf(S.xp).L) { UI.toast(`The ${m.n} needs level ${m.lv} (you're level ${levelOf(S.xp).L})`, 'info'); sfx('no'); return; } if (!m || S.coins < m.cost) { sfx('no'); return; }
  S.coins -= m.cost; S.gear.mattock = k; sfx('level'); UI.toast(`${m.n}! Digs now take ${m.t} s`, 'gold'); saveState();
  const zn = m.tier > MATTOCKS[k - 1].tier ? ZONES.filter(q => q.tier === m.tier && (q.lvl | 0) <= levelOf(S.xp).L).map(q => q.n).join(', ') : '';   // (a zone that also wants a higher level opens when you get there: js/gates.js) if (zn) setTimeout(() => { UI.note('New area unlocked', zn); HUD.tipFlash(`${zn} ${zn.includes(',') ? 'are' : 'is'} open to you now`); }, 900);
  if (k === 4) setTimeout(() => UI.toast('Diamond: two attachment slots, and a wider green when you catch!', 'gold'), 2200); UI.refresh();
}
function buyAttach(id) {
  const a = ATT[id]; eqState(); if (!a || S.att.own.includes(id) || (S.gear.mattock | 0) < a.need || S.coins < a.cost) { sfx('no'); return; }
  S.coins -= a.cost; S.att.own.push(id); S.att.on.push(id); if (S.att.on.length > attSlots()) S.att.on.shift();   // (fitted straight away: with the slots full, the one fitted longest ago comes off)
  sfx('level'); UI.toast(a.n + ' bought and fitted', 'gold'); saveState(); UI.refresh();
}
function toggleAttach(id) {
  eqState(); if (!S.att.own.includes(id)) return; const i = S.att.on.indexOf(id);
  if (i >= 0) S.att.on.splice(i, 1); else { S.att.on.push(id); if (S.att.on.length > attSlots()) S.att.on.shift(); }   // (slots full: the oldest one comes off)
  sfx('pop'); saveState(); UI.refresh();
}
const CRATE_FILL = [   // (12 Dec) the lesser prizes a crate can hold, more often than an augment: [weight, picture, name, what it gives]
  [40, 'ic_gold', 'Coin Pouch', () => { const n = 50 + Math.floor(Math.random() * 71); S.coins += n; return `${n} coins back`; }],
  [30, 'ic_frag', 'Fragments', () => { const n = 2 + Math.floor(Math.random() * 3); S.frag = (S.frag | 0) + n; S.fragAll = (S.fragAll | 0) + n; return `${n} bone fragments`; }],
  [22, 'ic_xp', 'XP Bundle', () => { gainXP(40); return '40 XP'; }],
  [8, 'ic_gem', 'Gem', () => { S.gems = (S.gems | 0) + 1; return '1 gem'; }]];
const FILL_COL = '#8a6f5c';
function openCrate() {
  eqState(); if (S.coins < EQ_CFG.crate) { sfx('no'); return; }
  S.coins -= EQ_CFG.crate;
  if (Math.random() < EQ_CFG.crateFiller) {   // a filler prize: kept now, shown by the reel
    const f = CRATE_FILL[pickW(CRATE_FILL.map(q => q[0]))], what = f[3](); saveState(); UI.refresh();
    crateSpin({ img: `assets/ui/hud/${f[1]}.png`, n: f[2], col: FILL_COL, label: f[2] + ': ' + what }, () => { UI.toast(`${f[2]}: ${what}`, 'info'); sfx('pop'); }); return;
  } const a = augPick(), s = pickW(EQ_CFG.crateOdds), had = S.aug.best[a.id];
  let res; if (had == null) { S.aug.best[a.id] = s; res = 'new'; if (S.aug.on.length < augSlots()) S.aug.on.push(a.id); if (typeof guideCheck === 'function') setTimeout(guideCheck, 1500); } else if (had < 2) { S.aug.best[a.id] = had + 1; res = 'better'; } else res = 'dup';   // a new augment: a random strength (60/30/10); one you have again: up one strength, to Rare; one already Rare: nothing
  const got = S.aug.best[a.id]; EQ.last = { id: a.id, s: got, res, had }; saveState(); UI.refresh();   // (kept the moment you pay: the reel below only shows it)
  crateSpin({ img: `assets/ui/gear/aug_${a.id}.png`, n: a.n, col: TIER_COL[AUG_TIER[a.id]], label: `${TIER_N[AUG_TIER[a.id]]}: ${a.n} ${AUG_STR[s]}!`, gold: AUG_TIER[a.id] === 3 }, () => {
  UI.toast(res === 'new' ? `${a.n} ${AUG_STR[got]} (${EQ_CFG.augPct[got]}%): new!` : res === 'better' ? `${a.n} again: up to ${AUG_STR[got]} (${EQ_CFG.augPct[got]}%)!` : `${a.n} again: yours is already at III (${EQ_CFG.augPct[2]}%)`, res === 'dup' ? 'info' : 'gold');
  sfx(res === 'dup' ? 'pop' : 'rare'); });
}
// ---- the crate reel (12 Dec): a strip of augment cards spins past the marker, slows, and stops on what you got (like opening a case). Tap to skip.
const CRATE_REEL = { n: 42, win: 36, dur: 5.2, cardW: 62, gap: 4 };   // cards in the strip, the one you get, seconds it spins, card width and gap (px)
const RAR_COL = ['#9aa6b2', '#9b5fd6', '#e8b030'];   // Common, Uncommon, Rare
function crateCard() {   // a card for the reel's filler: an augment or a lesser prize, as often as a crate holds them
  if (Math.random() < EQ_CFG.crateFiller) { const f = CRATE_FILL[pickW(CRATE_FILL.map(q => q[0]))]; return { img: `assets/ui/hud/${f[1]}.png`, n: f[2], col: FILL_COL }; }
  const a = augPick(); return { img: `assets/ui/gear/aug_${a.id}.png`, n: a.n, col: TIER_COL[AUG_TIER[a.id]] };
}
function crateSpin(win, done) {   // win: the card it lands on {img, n, col, label, gold}
  const old = document.getElementById('crateov'); if (old) old.remove();
  const R = CRATE_REEL, cards = [];
  for (let i = 0; i < R.n; i++) cards.push(i === R.win ? win : crateCard());
  const ov = document.createElement('div'); ov.id = 'crateov'; ov.className = 'crateov';
  ov.innerHTML = `<div class="crbox"><b class="crt">Augment crate</b><div class="crwin"><div class="crstrip">${cards.map(c => `<div class="crc" style="--rc:${c.col}"><img src="${c.img}" alt=""><span>${c.n}</span><i></i></div>`).join('')}</div><i class="crmark"></i></div><small class="crhint">Tap to skip</small></div>`;
  document.body.appendChild(ov);
  const strip = ov.querySelector('.crstrip'), box = ov.querySelector('.crwin'), step = R.cardW + R.gap, t0 = performance.now(), jit = (Math.random() - 0.5) * R.cardW * 0.7;
  const endX = () => R.win * step + R.cardW / 2 + jit - box.clientWidth / 2;
  let last = -1, over = false;
  const ease = u => 1 - Math.pow(1 - u, 4);
  const finish = () => { if (over) return; over = true; strip.style.transform = `translateX(${-endX()}px)`; const c = strip.children[R.win]; c.classList.add('won'); ov.classList.add('done');
    ov.querySelector('.crhint').textContent = win.label; ov.querySelector('.crhint').style.color = win.col;
    if (win.gold) burstDom(c); done(); setTimeout(() => { ov.classList.add('out'); setTimeout(() => ov.remove(), 300); }, 1800); };
  const frame = now => { if (over) return; const u = Math.min(1, (now - t0) / 1000 / R.dur), x = ease(u) * endX(); strip.style.transform = `translateX(${-x}px)`;
    const k = Math.floor((x + box.clientWidth / 2) / step); if (k !== last) { last = k; if (S.sound && typeof AC !== 'undefined' && AC) try { tone(1500 + Math.random() * 200, 0.025, 'square', 0.035); } catch (e) { } }   // a tick as each card passes the marker
    if (u >= 1) finish(); else requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) ov.addEventListener(ev, e => e.stopPropagation());   // (12 Dec) taps on the reel stay on the reel: one used to reach the window under it and close it
  ov.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); if (!over && performance.now() - t0 > 400) finish(); else if (over) { ov.classList.add('out'); setTimeout(() => ov.remove(), 300); } });
}
function burstDom(el) { el.classList.add('gold'); }
function toggleAug(id) {
  eqState(); if (S.aug.best[id] == null) return; const i = S.aug.on.indexOf(id);
  if (i >= 0) S.aug.on.splice(i, 1); else if (augSlots()) { S.aug.on.push(id); if (S.aug.on.length > augSlots()) S.aug.on.shift(); } if (typeof guideCheck === 'function') guideCheck();   // (slots full: the oldest one comes off, like attachments)
  else { UI.toast(`Augment slots open at ${AUG_SLOTS[0]} kudos`, 'info'); sfx('no'); return; }
  sfx('pop'); saveState(); UI.refresh();
}
function buyBrush(id) {
  const k = BRUSHES.findIndex(b => b.id === id), b = BRUSHES[k]; eqState(); if (!b || S.brushes.includes(id) || S.coins < b.cost) { sfx('no'); return; }
  S.coins -= b.cost; S.brushes.push(id); S.gear.brush = k; sfx('level'); UI.toast(b.n + ' bought: in use now', 'gold'); saveState(); UI.refresh();
}
function useBrush(id) { const k = BRUSHES.findIndex(b => b.id === id); eqState(); if (k < 0 || !S.brushes.includes(id)) return; S.gear.brush = k; sfx('pop'); saveState(); UI.refresh(); }

// ---- the workbench window (tools/src/Mattock_upgrade.aseprite, tools/bench_export.py: assets/ui/bench/) ----
// Your mattock on the round work mat, in its metal (with the grip when an attachment is fitted, the gem when an augment is on). The green button shows your
// attachments in the slots along the bottom, the blue one your augments (attachments first). Tap a slot: what it is and what you can do with it, on the line
// above the slots. Under the slots: the next mattock and its Upgrade button. 128 x 213 art pixels, shrunk to fit a short screen.
const GP = { mode: 'att', sel: {} };
const glyph = (t, cls) => `<span class="lbr gly${cls ? ' ' + cls : ''}">${t}</span>`;
const pctTxt = v => (v > 0 ? '+' : '') + Math.round(v) + '%';
const ATT_IC = { pottery: 'Po', weaponry: 'We', fossil: 'Fo', jewelry: 'Je', ritual: 'Ri', swift: 'Sw', precision: 'Pr' }, AUG_IC = { swift: 'SH', luck: 'LF', gentle: 'GH', haggle: 'Hg', scholar: 'Sc', second: 'SL', keen: 'KE' };
function activeTxt() {   // what your equipment does right now, in plain words
  const c = EQ.calc(), out = [`digs take ${c.digTime.toFixed(1)} s`];
  if (c.tierMult !== 1) out.push(`decorated and gilded ${pctTxt((c.tierMult - 1) * 100)}`);
  Object.keys(c.cat).forEach(k => out.push(`${(ART_CATS.find(q => q[0] === k) || [0, 'fossils'])[1].toLowerCase()} +${CAT_BOOST}%`));
  if (c.sellMult > 1) out.push(`selling ${pctTxt((c.sellMult - 1) * 100)}`); if (c.zone !== 1) out.push(`green zone ${pctTxt((c.zone - 1) * 100)}`);
  return out.join(', ');
}
const BW = 128, BH = 223;   // upright: the mat on top, the slots and the upgrade under it
const BENCH_L = { W: 243, H: 128, sx: 115, iy: 18, sy: 40, uy: 86 }, BENCH_P = { W: BW, H: BH, sx: 0, iy: 128, sy: 150, uy: 195 };   // (10 Dec: 10 taller for what your gear is doing, under the two buttons)   // sideways (a wide, short screen): the mat on the left, the slots and the upgrade on the right
function benchK(Y) {   // its pixel size: what fits. (A phone mid-turn can report its screen as 0 tall for a moment: never below 1, and the window looks again once it has settled)
  const k = Math.min(HUD.wpx || 3, (HUD.vh() - 8) / Y.H, (HUD.ww() - 8) / Y.W); return isFinite(k) ? Math.max(1, k) : 2;
}
function benchLay() { const vw = HUD.ww(), vh = HUD.vh(), fit = L => Math.min(HUD.wpx, (vh - 8) / L.H, (vw - 8) / L.W); return vw > vh && fit(BENCH_L) >= fit(BENCH_P) ? BENCH_L : BENCH_P; }
function benchPreload() {   // the grips and gems in every colour, loaded once, so swapping one in shows at once
  if (benchPreload.done) return; benchPreload.done = []; for (const a of ATTACH) { const i = new Image(); i.src = 'assets/ui/bench/wrap_' + a.id + '.png'; benchPreload.done.push(i); }
  for (const a of AUGS) { const i = new Image(); i.src = 'assets/ui/bench/gem_' + a.id + '.png'; benchPreload.done.push(i); }
}
const ATT_FX = { pottery: '+25% pottery', weaponry: '+25% weaponry', fossil: '+25% fossils', jewelry: '+25% jewelry', ritual: '+25% ritual & arts', swift: '+15% dig speed, −15% gilded', precision: '+15% gilded, −10% dig speed' };
const AUG_FX = { swift: v => `+${v}% dig speed`, luck: v => `+${v}% gilded`, gentle: v => `+${v}% brush zone`, haggle: v => `+${v}% sell price`, scholar: v => `+${v}% XP`, second: v => `${v * 2}% bonus pouch`, keen: v => `+${v}% intact` };
UI.openBench = function (mode, again) {
  eqState(); const Y = benchLay(), sx = Y.sx, tut = (S.tut | 0) < 99, cur = S.gear.mattock | 0, nx = MATTOCKS[cur + 1];
  if (mode === 'att' || mode === 'aug') GP.mode = mode; const md = GP.mode;
  const P = 'assets/ui/bench/', im = (f, x, y, w, h, cls) => `<img class="bimg${cls ? ' ' + cls : ''}" src="${P}${f}.png" alt="" style="${cp(x, y, w, h)}">`;
  let h = `<b class="ct" style="${cp(6, 4, 70, 12)}">Workbench</b><span class="ccount" style="${cp(Y.W - 52, 4, 33, 12)}">${coin(S.coins | 0)}</span><button class="cx" data-act="close" aria-label="Close" style="${cp(Y.W - 16, 4, 12, 12)}"></button>`;
  const fa = !tut && S.att.on[0], fg = !tut && S.aug.on[0];   // the mattock wears what you have on: the grip in the fitted attachment's colours (two: the two blended), the gem in the first augment's (tools/gear_icons_export.py)
  const fb = fa && S.att.on[1]; benchPreload();   // (every piece is always there, hidden when not worn, so fitting one changes only a picture and its visibility: the window doesn't rebuild and flash)
  h += im('mat', 14, 13, 100, 100) + im('shadow', 29, 21, 76, 76) + im(fa ? 'wrap_' + fa : 'handle', 29, 21, 76, 76) + im('wrap_' + (fb || 'pottery'), 29, 21, 76, 76, fb ? 'half' : 'half off') + im('head' + cur, 29, 21, 76, 76)
    + im('gemsh', 29, 21, 76, 76, fg ? '' : 'off') + im('gem_' + (fg || 'swift'), 29, 21, 76, 76, fg ? '' : 'off');
  if (!tut) {
    const btn = (m, f, x, y, l, n) => `<button class="bmode${md === m ? ' on' : ''}" data-act="bmode:${m}" style="${cp(x, y, 30, 23)};background-image:url(${P}${f}.png)"><b>${l}</b><small>${n}</small></button>`;
    h += btn('att', 'att', 9, 27, 'Attachments', `${S.att.on.length}/${attSlots()}`) + btn('aug', 'aug', 77, 94, 'Augments', `${S.aug.on.length}/${augSlots()}`);
    const ea = S.att.on.map(id => ATT_FX[id]).filter(Boolean), eg = S.aug.on.filter(id => S.aug.best[id] != null).map(id => AUG_FX[id](EQ_CFG.augPct[S.aug.best[id]]));   // what your gear is doing, in a few words, under its button
    h += (ea.length ? `<span class="beff" style="${cp(0, 51, 48, 6 * ea.length + 2)}">${ea.map(t => `<i>${t}</i>`).join('')}</span>` : '') + (eg.length ? `<span class="beff" style="${cp(62, 118, 60, 6 * eg.length + 2)}">${eg.map(t => `<i>${t}</i>`).join('')}</span>` : '');   // (14 Dec) each effect a little label of its own, centred under its bubble (it was loose text running into the bubble and the picture)
  }
  // the slots: attachments, or augments and then a crate
  const items = tut ? [] : md === 'att' ? ATTACH.map(a => ({ id: a.id, ic: ATT_IC[a.id], on: S.att.on.includes(a.id), have: S.att.own.includes(a.id), dim: !S.att.own.includes(a.id) }))
    : AUGS.map(a => ({ id: a.id, ic: S.aug.best[a.id] != null ? AUG_IC[a.id] : '?', on: S.aug.on.includes(a.id), have: S.aug.best[a.id] != null, dim: S.aug.best[a.id] == null, t: S.aug.best[a.id] })).concat([{ id: 'crate', crate: true }]);
  let sel = GP.sel[md]; if (!items.some(q => q.id === sel)) sel = GP.sel[md] = (items.find(q => q.on) || items.find(q => q.have) || items.find(q => q.crate) || items[0] || {}).id;
  h += im('slots', 7 + sx, Y.sy, 114, 42);
  items.forEach((q, k) => { const x = 11 + sx + 18 * (k % 6), y = Y.sy + 4 + 18 * Math.floor(k / 6);
    h += `<button class="bslot${q.id === sel ? ' sel' : ''}${q.on ? ' on' : ''}${q.dim ? ' dim' : ''}" data-act="bsel:${q.id}" style="${cp(x, y, 16, 16)}">${q.crate ? '<img class="sc big" src="assets/ui/hud/ic_gold.png" alt="">' : `<img class="gic" src="assets/ui/gear/${md}_${q.id}.png" alt="">`}${q.t != null ? `<i class="bst s${q.t}"></i>` : ''}</button>`; });
  // the line above the slots: the one you picked
  let nm = '', sub = '', act = null;
  if (tut) { nm = 'Your mattock'; sub = 'Attachments and augments open after the walkthrough'; }
  else if (md === 'att') {
    const a = ATT[sel], q = items.find(i => i.id === sel), locked = !attReach(a), broken = S.att.broken.includes(a.id), zn = (attZone(a) || {}).n || 'its zone';
    nm = esc(a.n); sub = esc(a.d);
    act = locked ? { label: 'Locked', dis: true } : q.on ? { label: 'Remove', act: 'atog:' + a.id } : q.have ? { label: 'Fit', act: 'atog:' + a.id, cls: 'go' } : { label: broken ? 'To Matt' : 'Dig it up', dis: true };
    if (!q.have) sub = broken ? 'Found broken: Matt at the counter can fix it' : locked ? `Turns up in the ${esc(zn)} (needs ${esc(zoneNeeds(attZone(a)))})` : `Not found yet: dig in the ${esc(zn)}, and one may turn up`;
  } else if (sel === 'crate') {
    nm = 'Augment crate'; sub = 'One random augment: a new one, or one you have goes up a strength'; act = { label: coin(EQ_CFG.crate), act: 'crate', dis: S.coins < EQ_CFG.crate, cls: 'go' };
  } else {
    const a = AUG[sel], s = S.aug.best[sel], n = augSlots(), on = S.aug.on.includes(sel), fresh = EQ.last && EQ.last.id === sel && EQ.last.res !== 'dup';
    if (s == null) { nm = '???'; sub = 'Not found yet: open crates'; }
    else { nm = esc(a.n) + ` ${AUG_STR[s]}`; sub = `<span style="color:${TIER_COL[AUG_TIER[a.id]]}">${TIER_N[AUG_TIER[a.id]]}</span>${fresh ? ' <span style="color:#3f9a4a">new!</span>' : ''} · ` + esc(a.d(EQ_CFG.augPct[s]));   /* (15 Dec) the tier and 'new' on the line under the name: beside it they wrapped and were cut off */
      act = on ? { label: 'Remove', act: 'gtog:' + sel } : n ? { label: 'Use', act: 'gtog:' + sel, cls: 'go' } : { label: `${AUG_SLOTS[0]} kudos`, dis: true }; }
  }
  const pill = (b, x, y, w) => `<button class="spill${b.cls ? ' ' + b.cls : ''}${b.dis ? ' dis' : ''}" ${b.dis ? '' : `data-act="${b.act}"`} style="${cp(x, y, w, 11)}">${b.label}</button>`;
  const aw = act ? 30 : -3;
  h += `<div class="stx" style="${cp(9 + sx, Y.iy, BW - 21 - aw, 20)}"><b>${nm}</b><small>${sub}</small></div>` + (act ? pill(act, sx + BW - 9 - aw, Y.iy + 4, aw) : '');
  // the upgrade
  h += `<i class="cpanel" style="${cp(7 + sx, Y.uy, 114, 22)}"></i><span class="sslot" style="${cp(10 + sx, Y.uy + 3, 16, 16)}">${clogPic('mattock' + (nx ? cur + 1 : cur), 0, 12)}</span>`;
  if (nx) { const lvLow = (nx.lv | 0) > levelOf(S.xp).L, zn = nx.tier > MATTOCKS[cur].tier ? ZONES.filter(q => q.tier === nx.tier).map(q => q.n).join(', ') : '';   // (only a mattock of a higher tier opens new zones: Diamond opens none after Gold)
    h += `<div class="stx" style="${cp(29 + sx, Y.uy + 2, 56, 18)}"><b>${esc(nx.n)}</b><small>${zn ? 'Opens ' + esc(zn) + ' · ' : ''}${nx.t} s digs${nx.bonus ? ` · +${nx.bonus}% fancy` : ''}</small></div>`
      + pill(lvLow ? { label: 'Lv ' + nx.lv, act: 'mbuy', dis: true } : { label: coin(nx.cost), act: 'mbuy', dis: S.coins < nx.cost, cls: 'go' }, 87 + sx, Y.uy + 6, 31); }
  else h += `<div class="stx" style="${cp(29 + sx, Y.uy + 2, 88, 18)}"><b>${esc(MATTOCKS[cur].n)}</b><small>The best mattock there is</small></div>`;
  UI.open('bench', h); const sh = document.querySelector('#modal .sheet');
  if (sh) { sh.classList.remove('win', 'bpk', 'com'); sh.classList.add('clog', 'shop2', 'bench2'); const k = benchK(Y);
    sh.style.setProperty('--cu', k.toFixed(3) + 'px'); sh.style.width = `calc(var(--cu)*${Y.W})`; sh.style.height = `calc(var(--cu)*${Y.H})`; }
  WIN.redraw = () => UI.openBench(null, true); if (!again) sfx('pop');
  if (!again) [250, 800].forEach(t => setTimeout(() => { if (UI.cur !== 'bench') return; const s2 = document.querySelector('#modal .sheet'), r = s2 && s2.getBoundingClientRect(); if (!r || r.width < 50 || r.height < 50 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth || benchLay() !== Y) UI.openBench(null, true); }, t));   // (opened mid-turn: laid out again once the screen has settled)
};

// ---- the debug window: every number equipment works out (Settings > Game > Equipment numbers) ----
UI.openEqDebug = function () {
  const c = EQ.calc(), z = SITES.map((s, i) => [s.n, EQ.tierOdds(i, 0, !i)]), f = v => (v * 100).toFixed(1) + '%';
  const rows = [
    { name: 'Dig time', sub: `${MATTOCKS[S.gear.mattock].t} s ÷ ${c.speedMult.toFixed(2)} = ${c.digTime.toFixed(2)} s (speeds: ${c.speeds.map(pctTxt).join(' ') || 'none'}, ${EQ_CFG.speedStack})` },
    { name: 'Decorated/gilded ×', sub: `${c.tierMult.toFixed(2)} (from ${c.tiers.map(pctTxt).join(' ') || 'nothing'}, ${EQ_CFG.tierStack})` },
    ...z.map(([n, o]) => ({ name: 'Tiers: ' + esc(n), sub: `plain ${f(o[0])} · decorated ${f(o[1])} · gilded ${f(o[2])}` })),
    ...[0, 1, 2].map(r => ({ name: 'Groups: ' + RAR[r].n, sub: Object.entries(EQ.catOdds(r)).map(([k, v]) => `${k} ${f(v)}`).join(' · ') })),
    { name: 'Brush', sub: `${esc(brush().n)}: zone ×${c.zone.toFixed(2)}, intact ${c.lo}-${c.hi} of potential${c.auto ? ', auto at ' + c.auto : ''}` },
    { name: 'Selling ×', sub: c.sellMult.toFixed(2) }];
  UI.listWin('eqdbg', { title: 'Equipment numbers', rows, fit: 7, pk: 'eqdbg' }); WIN.redraw = () => UI.openEqDebug();
};

UI.gearClick = function (a, p) {
  switch (a) {
    case 'btab': case 'bmode': UI.openBench(p, true); return true;
    case 'bsel': GP.sel[GP.mode] = p; UI.openBench(null, true); return true;
    case 'mbuy': buyMattock(); return true;
    case 'abuy': return true;   // (attachments are dug up now, not bought)
    case 'atog': toggleAttach(p); return true;
    case 'gtog': toggleAug(p); return true;
    case 'crate': openCrate(); return true;
    case 'bbuy': buyBrush(p); return true;
    case 'buse': useBrush(p); return true;
    case 'eqdbg': UI.openEqDebug(); return true;
  }
  return false;
};
