// Equipment systems (prototype, from "Kudos Equipment Systems" brief, 7 Dec 2026): mattock upgrades, mattock attachments, augments, brushes.
//   Mattocks (MATTOCKS in js/data.js): Stone (the walkthrough's) → Bronze → Steel → Diamond, bought with coins at the workbench. Each is faster,
//     opens the next dig zones, and makes decorated and gilded finds a little more likely.
//   Attachments: only dug up (8 Dec): about 1 dig in ATT_DIG brings up a broken one, from those your mattock can find (ATTACH need). Matt at Mattocks 'n More fixes it
//     for a fee (ATT_FIX) and it is yours for good, free to swap at the workbench. A second one of the same: Matt buys it (ATT_SELL). One slot (two on the Diamond Mattock).
//   Augments: from crates (coins); one random augment. New: a random strength (Common 60%, Uncommon 30%, Rare 10%). One you already have: up one strength; at Rare, nothing.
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
  augPct: [2, 4, 7]          // what each strength gives, in %
};
const ATTACH = [   // cat: the artifact group it favours (ART_CATS), +25% relative, the group's share normalised so the odds still add up
  { id: 'pottery', n: 'Pottery Attachment', cat: 'pottery', d: 'Turns up pottery more often (+25%)', need: 1, cost: 400 },
  { id: 'weaponry', n: 'Weaponry Attachment', cat: 'weaponry', d: 'Turns up weaponry more often (+25%)', need: 1, cost: 400 },
  { id: 'fossil', n: 'Fossil Attachment', cat: 'fossil', d: 'Turns up fossils more often (+25%). No fossils on the island yet', need: 1, cost: 400 },
  { id: 'jewelry', n: 'Jewelry Attachment', cat: 'jewelry', d: 'Turns up jewelry more often (+25%)', need: 2, cost: 900 },
  { id: 'ritual', n: 'Ritual Attachment', cat: 'ritual', d: 'Turns up ritual & arts finds more often (+25%)', need: 2, cost: 900 },
  { id: 'swift', n: 'Swift Attachment', speed: 15, tier: -15, d: 'Digs 15% faster, but decorated and gilded finds are 15% rarer', need: 2, cost: 900 },
  { id: 'precision', n: 'Precision Attachment', speed: -10, tier: 15, d: 'Decorated and gilded finds are 15% more likely, but digs are 10% slower', need: 2, cost: 900 }];
const ATT = {}; ATTACH.forEach(a => ATT[a.id] = a);
const ATT_DIG = 150, ATT_FIX = [0, 60, 180], ATT_SELL = [0, 80, 220];   // 1 in this many digs; Matt's fee and what he pays for a spare, by the attachment's need (Bronze 1, Steel 2)
const CAT_BOOST = 25;   // % for a group attachment
const AUGS = [
  { id: 'swift', n: 'Swift Hands', d: v => `Dig ${v}% faster` },
  { id: 'luck', n: 'Lucky Find', d: v => `Decorated and gilded finds ${v}% more likely` },
  { id: 'gentle', n: 'Gentle Hands', d: v => `Green zone ${v}% wider when brushing` },   // (the brief's "Steady Brush": renamed, a daily task has that name)
  { id: 'haggle', n: 'Haggler', d: v => `${v}% more coins when you sell finds` }];       // (the brief's "Museum Patron": renamed, an achievement has that name)
const AUG = {}; AUGS.forEach(a => AUG[a.id] = a);
const AUG_SLOTS = [100, 400, 800];   // lifetime kudos for each augment slot
const AUG_STR = ['Common', 'Uncommon', 'Rare'];

// ---- the save ----
function eqState() {
  S.att = S.att || { own: [], on: [] }; S.att.broken = S.att.broken || []; S.aug = S.aug || { best: {}, on: [] }; S.brushes = S.brushes || ['std'];
  if (!S.brushes.includes('std')) S.brushes.unshift('std'); if (!BRUSHES[S.gear.brush] || !S.brushes.includes(BRUSHES[S.gear.brush].id)) S.gear.brush = 0;
  const slots = attSlots(); S.att.on = S.att.on.filter((id, i, a) => ATT[id] && S.att.own.includes(id) && a.indexOf(id) === i).slice(0, slots);
  S.aug.on = S.aug.on.filter((id, i, a) => AUG[id] && S.aug.best[id] != null && a.indexOf(id) === i).slice(0, augSlots());
  return S;
}
const attSlots = () => (S.gear.mattock | 0) >= 3 ? 2 : 1;
const augSlots = () => AUG_SLOTS.filter(k => (S.kudos | 0) >= k).length;
const augVal = id => S.aug && S.aug.best && S.aug.best[id] != null && S.aug.on.includes(id) ? EQ_CFG.augPct[S.aug.best[id]] : 0;

// ---- the numbers ----
const EQ = {};
EQ.calc = function () {   // everything equipment does, worked out in one place
  eqState(); const m = mattock(), b = brush(), on = S.att.on.map(id => ATT[id]), stack = (mode, list) => mode === 'mult' ? list.reduce((t, v) => t * (1 + v / 100), 1) : 1 + list.reduce((t, v) => t + v, 0) / 100;
  const speeds = on.filter(a => a.speed).map(a => a.speed).concat([augVal('swift'), boost('dig')].filter(Boolean));
  const speed = Math.max(0.25, stack(EQ_CFG.speedStack, speeds)), tiers = [m.bonus].concat(on.filter(a => a.tier).map(a => a.tier), [augVal('luck')]).filter(Boolean);
  const cat = {}; on.filter(a => a.cat).forEach(a => cat[a.cat] = 1 + CAT_BOOST / 100);
  return { digTime: m.t / speed, speedMult: speed, speeds, tierMult: Math.max(0.1, stack(EQ_CFG.tierStack, tiers)), tiers, cat,
    zone: b.wide * (1 + augVal('gentle') / 100), lo: b.lo, hi: b.hi, auto: b.auto || 0, sellMult: 1 + augVal('haggle') / 100 };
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
function attDig() {   // after a dig: now and then a broken attachment, one your mattock can find
  if ((S.tut | 0) < 99 || Math.random() * ATT_DIG >= 1) return; eqState(); const pool = ATTACH.filter(a => a.need <= (S.gear.mattock | 0)); if (!pool.length) return;
  const a = pool[Math.floor(Math.random() * pool.length)]; S.att.broken.push(a.id); saveState(); sfx('rare');
  setTimeout(() => UI.note('A broken ' + a.n + '!', `Take it to Matt at Mattocks 'n More to fix it up`), 900);
}
function attRepair() {   // at Matt's counter: he deals with one broken attachment you brought (fixes it for a fee, or buys a spare). true if he did something
  eqState(); if (!S.att.broken.length) return false; const id = S.att.broken[0], a = ATT[id];
  if (!a) { S.att.broken.shift(); saveState(); return false; }
  if (S.att.own.includes(id)) { const pay = ATT_SELL[a.need] || 80; S.att.broken.shift(); S.coins = (S.coins | 0) + pay; sfx('coin'); saveState(); UI.note('Matt buys your spare ' + a.n, `You have one already: +${pay} coins`); UI.refresh(); return true; }
  const fee = ATT_FIX[a.need] || 60; if ((S.coins | 0) < fee) { sfx('no'); UI.note(`Matt can fix your ${a.n}`, `It costs ${fee} coins: come back when you have them`); return true; }
  S.coins -= fee; S.att.broken.shift(); S.att.own.push(id); S.att.on.push(id); if (S.att.on.length > attSlots()) S.att.on.shift(); sfx('dig'); setTimeout(() => sfx('dig'), 220); setTimeout(() => sfx('level'), 520);   // (a few hammer blows)
  saveState(); UI.note(`Matt fixed your ${a.n}!`, `-${fee} coins · fitted on your mattock`); UI.refresh(); return true;
}

// ---- buying and switching ----
function buyMattock() {
  const k = (S.gear.mattock | 0) + 1, m = MATTOCKS[k]; if (!m || S.coins < m.cost) { sfx('no'); return; }
  S.coins -= m.cost; S.gear.mattock = k; sfx('level'); UI.toast(`${m.n}! Digs now take ${m.t} s`, 'gold'); saveState();
  const zn = ZONES.filter(q => q.tier === m.tier).map(q => q.n).join(', '); if (zn) setTimeout(() => { UI.note('New area unlocked', zn); HUD.tipFlash(`${zn} ${zn.includes(',') ? 'are' : 'is'} open to you now`); }, 900);
  if (k === 3) setTimeout(() => UI.toast('Two attachment slots now!', 'gold'), 2200); UI.refresh();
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
function openCrate() {
  eqState(); if (S.coins < EQ_CFG.crate) { sfx('no'); return; }
  S.coins -= EQ_CFG.crate; const a = AUGS[Math.floor(Math.random() * AUGS.length)], s = pickW(EQ_CFG.crateOdds), had = S.aug.best[a.id];
  let res; if (had == null) { S.aug.best[a.id] = s; res = 'new'; if (S.aug.on.length < augSlots()) S.aug.on.push(a.id); } else if (had < 2) { S.aug.best[a.id] = had + 1; res = 'better'; } else res = 'dup';   // a new augment: a random strength (60/30/10); one you have again: up one strength, to Rare; one already Rare: nothing
  const got = S.aug.best[a.id]; EQ.last = { id: a.id, s: got, res, had };
  UI.toast(res === 'new' ? `${AUG_STR[got]} ${a.n} (${EQ_CFG.augPct[got]}%): new!` : res === 'better' ? `${a.n} again: up to ${AUG_STR[got]} (${EQ_CFG.augPct[got]}%)!` : `${a.n} again: yours is already Rare (${EQ_CFG.augPct[2]}%)`, res === 'dup' ? 'info' : 'gold');
  sfx(res === 'dup' ? 'pop' : 'rare'); saveState(); UI.refresh();
}
function toggleAug(id) {
  eqState(); if (S.aug.best[id] == null) return; const i = S.aug.on.indexOf(id);
  if (i >= 0) S.aug.on.splice(i, 1); else if (S.aug.on.length < augSlots()) S.aug.on.push(id); else { UI.toast(augSlots() ? 'Your augment slots are full: take one off first' : `Augment slots open at ${AUG_SLOTS[0]} kudos`, 'info'); sfx('no'); return; }
  sfx('pop'); saveState(); UI.refresh();
}
function buyBrush(id) {
  const k = BRUSHES.findIndex(b => b.id === id), b = BRUSHES[k]; eqState(); if (!b || S.brushes.includes(id) || S.coins < b.cost) { sfx('no'); return; }
  S.coins -= b.cost; S.brushes.push(id); S.gear.brush = k; sfx('level'); UI.toast(b.n + ' bought: in use now', 'gold'); saveState(); UI.refresh();
}
function useBrush(id) { const k = BRUSHES.findIndex(b => b.id === id); eqState(); if (k < 0 || !S.brushes.includes(id)) return; S.gear.brush = k; sfx('pop'); saveState(); UI.refresh(); }

// ---- the workbench window: Mattock, Attachments, Augments ----
const GP = { tab: 'mattock' };
const glyph = (t, cls) => `<span class="lbr gly${cls ? ' ' + cls : ''}">${t}</span>`;
const pctTxt = v => (v > 0 ? '+' : '') + Math.round(v) + '%';
function activeTxt() {   // what your equipment does right now, in plain words
  const c = EQ.calc(), out = [`digs take ${c.digTime.toFixed(1)} s`];
  if (c.tierMult !== 1) out.push(`decorated and gilded ${pctTxt((c.tierMult - 1) * 100)}`);
  Object.keys(c.cat).forEach(k => out.push(`${(ART_CATS.find(q => q[0] === k) || [0, 'fossils'])[1].toLowerCase()} +${CAT_BOOST}%`));
  if (c.sellMult > 1) out.push(`selling ${pctTxt((c.sellMult - 1) * 100)}`); if (c.zone !== 1) out.push(`green zone ${pctTxt((c.zone - 1) * 100)}`);
  return out.join(', ');
}
UI.openBench = function (tab, again) {
  eqState(); const tut = (S.tut | 0) < 99, tabs = tut ? [['mattock', 'Mattock']] : [['mattock', 'Mattock'], ['att', 'Attachments'], ['aug', 'Augments']];
  GP.tab = tab && tabs.some(t => t[0] === tab) ? tab : tabs.some(t => t[0] === GP.tab) ? GP.tab : 'mattock'; const k = GP.tab, cur = S.gear.mattock | 0; let rows = [], note = '', foot = null;
  if (k === 'mattock') {
    rows = MATTOCKS.map((m, i) => { const zn = i ? 'opens ' + (ZONES.filter(q => q.tier === m.tier).map(q => q.n).join(', ') || SITES[m.tier].n) : 'open ground only';
      const btn = i === cur ? { label: 'In use', dis: true, cls: 'on' } : i < cur ? { label: 'Owned', dis: true } : i === cur + 1 ? { label: coin(m.cost), act: 'mbuy', dis: S.coins < m.cost, cls: S.coins >= m.cost ? 'go' : '' } : { label: 'Later', dis: true };
      return { pic: clogPic('mattock' + i, 0, 12), name: esc(m.n), sub: `${m.t} s digs · ${esc(zn)}${m.bonus ? ` · decorated/gilded +${m.bonus}%` : ''}`, dim: i > cur + 1, btn }; });
    const nx = MATTOCKS[cur + 1]; note = nx ? `Next: the ${nx.n} for ${nx.cost} coins (you have ${S.coins | 0}).` : 'You have the best mattock there is!';
  } else if (k === 'att') {
    const on = S.att.on, own = S.att.own;
    rows = ATTACH.map(a => { const has = own.includes(a.id), act = on.includes(a.id), locked = cur < a.need;
      const btn = locked ? { label: 'Needs ' + MATTOCKS[a.need].n.split(' ')[0], dis: true, w: 34 } : act ? { label: 'Fitted', act: 'atog:' + a.id, cls: 'on', w: 34 } : has ? { label: 'Fit', act: 'atog:' + a.id, cls: 'go', w: 34 } : { label: S.att.broken.includes(a.id) ? 'To Matt' : 'Dig it up', dis: true, w: 34 };
      return { pic: glyph(a.n[0], act ? 't1' : ''), name: esc(a.n), sub: esc(a.d), dim: locked, warn: act, btn }; });
    note = `Slots: ${on.length} of ${attSlots()} used` + (attSlots() < 2 ? ' (two on the Diamond Mattock)' : '') + '. Swapping is free. Now: ' + esc(activeTxt()) + '.';
  } else {
    const n = augSlots(), nx = AUG_SLOTS[n];
    rows = AUGS.filter(a => S.aug.best[a.id] != null).map(a => { const s = S.aug.best[a.id], v = EQ_CFG.augPct[s], act = S.aug.on.includes(a.id), fresh = EQ.last && EQ.last.id === a.id && EQ.last.res !== 'dup';
      return { pic: glyph(a.n[0], act ? 't1' : ''), name: esc(a.n) + (fresh ? ' <i class="newtag">new</i>' : ''), sub: `${AUG_STR[s]}: ${esc(a.d(v))}`, warn: act, btn: act ? { label: 'On', act: 'gtog:' + a.id, cls: 'on' } : { label: 'Use', act: 'gtog:' + a.id, cls: n ? 'go' : '', dis: !n } }; });
    foot = { label: `Open a crate ${coin(EQ_CFG.crate)}`, act: 'crate', dis: S.coins < EQ_CFG.crate, cls: 'go' };
    note = `Slots: ${S.aug.on.length} of ${n} used` + (nx ? `. Next slot at ${nx} lifetime kudos (you have ${S.kudos | 0})` : '') + '. A crate gives one random augment. One you already have goes up a strength, up to Rare.';
  }
  UI.listWin('bench', { title: 'Workbench', count: coin(S.coins | 0), tabs, tab: k, tabAct: 'btab', rows, fit: Math.max(MATTOCKS.length, 5), noteH: k === 'att' ? 30 : 22, note, foot, footSpace: k === 'aug', empty: 'No augments yet: open a crate', pk: 'bench/' + k });
  WIN.redraw = () => UI.openBench(GP.tab, true); if (!again) sfx('pop');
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
    case 'btab': UI.openBench(p, true); sfx('pop'); return true;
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
