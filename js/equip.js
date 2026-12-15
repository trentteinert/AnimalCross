'use strict';
// The equipment stall (red roof), the wardrobe (blue roof) and the merchant's utility goods, and the boosts they give.
//   Equipment: brushes and mattocks (bought in order, as before), and headgear, gloves and boots: bought once, kept for good, one of each worn at a time.
//   Utility (the merchant): a lunchbox and a thermos are containers; what goes in them (a meal, a coffee) is bought each time and gives a boost for a while.
//   The wardrobe: clothes are coming soon; for now it lets you change your look.
// Boosts, by key:  pres  finds come up this many percentage points more intact (like a better brush)
//                  speed walk this much % faster
//                  dig   dig this much % faster

// ---- equipment you wear (placeholders: names, prices and boosts to be tuned; icons to come) -------------------------------------------------------
const WEAR_SLOTS = [['head', 'Hats', 'headgear'], ['hands', 'Gloves', 'gloves'], ['feet', 'Boots', 'boots']];
const WEAR = [
  { id: 'hat1', slot: 'head', n: 'Explorer Hat', icon: 'explorer_hat', cost: 60, b: { pres: 2 } },
  { id: 'hat2', slot: 'head', n: 'Headlamp', icon: 'headlamp', cost: 220, b: { pres: 5 } },
  { id: 'glove1', slot: 'hands', n: 'Work Gloves', icon: 'work_gloves', cost: 50, b: { dig: 10 } },
  { id: 'glove2', slot: 'hands', n: 'Leather Gloves', icon: 'leather_gloves', cost: 200, b: { dig: 20 } },
  { id: 'boot1', slot: 'feet', n: 'Walking Boots', icon: 'walking_boots', cost: 50, b: { speed: 4 } },
  { id: 'boot2', slot: 'feet', n: 'Leather Boots', icon: 'leather_boots', cost: 200, b: { speed: 8 } }];   // (icons: tools/stalls_export.py)
const WEARS = {}; WEAR.forEach(w => WEARS[w.id] = w);
const BOOST_TXT = { pres: v => `Finds +${v}% intact`, speed: v => `Walk +${v}% faster`, dig: v => `Dig +${v}% faster` };
const boostTxt = b => Object.keys(b).map(k => BOOST_TXT[k](b[k])).join(', ');

// ---- the merchant's containers: the lunchbox (lunch packs) and the thermos (coffee) -------------------------------------------------------------
// Each holds 1 slot, then 2 and 3 with upgrades. A full container's packs all work together, for one shared timer: three lunch packs is three times the boost.
// Refill tops every slot up and restarts the timer at the full ten minutes; you pay for what was used up (an empty box costs a pack a slot, a half-eaten one about half).
// The first buy comes with its slot filled.
const CONT = {
  lunch: { n: 'Lunchbox', item: 'lunch pack', cost: 40, icon: 'lunchbox', fill: 'lunchpack', slots: [1, 2, 3], up: [120, 300], per: 12, mins: 10, b: { pres: 5 } },
  thermos: { n: 'Thermos', item: 'coffee', cost: 30, icon: 'thermos', fill: 'coffee', slots: [1, 2, 3], up: [90, 220], per: 8, mins: 10, b: { speed: 2 } } };
const MIN = 60000, mulB = (b, n) => { const o = {}; for (const k in b) o[k] = b[k] * n; return o; }, plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
function contState(k) {
  S.cont = S.cont || {};
  if (!S.cont.lunch && S.util) {   // (older saves: the lunchbox and thermos as they were)
    const u = S.util, now = Date.now(), ms = (u.meals || []).filter(t => t > now);
    S.cont.lunch = { lv: u.lunch | 0, n: ms.length, until: ms.length ? Math.max(...ms) : 0 }; S.cont.thermos = { lv: u.thermos ? 1 : 0, n: u.coffee > now ? 1 : 0, until: u.coffee > now ? u.coffee : 0 };
  }
  const c = S.cont[k] || (S.cont[k] = { lv: 0, n: 0, until: 0 }); if (c.until <= Date.now()) { c.n = 0; c.until = 0; } return c;
}
const contSlots = k => { const c = contState(k); return c.lv ? CONT[k].slots[c.lv - 1] : 0; };
const minsLeft = t => Math.max(1, Math.ceil((t - Date.now()) / MIN));
function refillCost(k) {   // what topping it up costs now: a pack for each empty slot, and the eaten part of the ones running
  const C = CONT[k], c = contState(k), slots = contSlots(k), r = c.n ? Math.max(0, (c.until - Date.now()) / (C.mins * MIN)) : 0, need = slots - c.n * r;
  return need < 0.08 ? 0 : Math.max(1, Math.ceil(need * C.per));
}

// ---- boosts: what you wear, plus what is in your lunchbox and thermos right now ---------------------------------------------------------------
function boost(k) {
  let v = 0; const e = S.wear || {};
  for (const s in e) { const w = WEARS[e[s]]; if (w && w.b[k]) v += w.b[k]; }
  for (const id in CONT) { const c = S.cont && S.cont[id]; if (c && c.n && c.until > Date.now()) v += (CONT[id].b[k] || 0) * c.n; }
  return v;
}
const INF_COINS = 99999;   // testing (Settings, Data): coins never run out
setInterval(() => { if (S.infCoins && S.coins < INF_COINS) { S.coins = INF_COINS; HUD.drawStats(); if (UI.isOpen && WIN.redraw) WIN.redraw(); } }, 300);
setInterval(() => {   // tell the player when a container runs out; keep the buff timers along the top up to date
  if (!S.cont) { HUD.buffs && HUD.buffs(); return; } let ch = false;
  for (const k in CONT) { const c = S.cont[k]; if (c && c.n && c.until <= Date.now()) { c.n = 0; c.until = 0; ch = true; UI.toast(`Your ${CONT[k].n.toLowerCase()} is empty`, 'info'); } }
  if (ch) { saveState(); if (UI.cur === 'shop' && UI.stab === 'util') UI.renderShop(); }
  if (HUD.buffs) HUD.buffs();
}, 1000);
const buffTxt = k => { const c = contState(k); return `${CONT[k].n}: ${boostTxt(mulB(CONT[k].b, c.n)).toLowerCase()} · ${minsLeft(c.until)} min left`; };

// ---- the merchant's Utility tab ---------------------------------------------------------------------------------------------------------------
const uPic = n => `<img class="pic" src="assets/ui/shop/${n}.png" alt="" style="width:calc(var(--cu)*12);height:calc(var(--cu)*12)">`;
function utilRows() {
  const rows = [];
  for (const k in CONT) {
    const C = CONT[k], c = contState(k), slots = contSlots(k), bt = boostTxt(C.b);
    const lng = k === 'lunch' ? `Holds lunch packs. Each one lasts ${C.mins} minutes and your finds come up ${C.b.pres}% more intact. Comes with one free pack; Bob refills it, and an upgrade holds more packs, eaten one after another.` : `Holds coffee. Each cup lasts ${C.mins} minutes and you walk ${C.b.speed}% faster. Comes with one free cup; Bob refills it, and an upgrade holds more cups, drunk one after another.`;
    if (!c.lv) { rows.push({ long: lng, pic: uPic(C.icon), name: C.n, sub: `${bt} · 1 free ${C.item}`, btn: { label: coin(C.cost), act: 'ubuy:' + k, dis: S.coins < C.cost } }); continue; }
    const cost = refillCost(k);
    rows.push({ long: lng, pic: uPic(C.fill), name: `Refill ${C.n} (${plural(slots, 'slot')})`, warn: !cost,
      sub: cost ? `${plural(slots, C.item)}, ${C.mins} min: ${boostTxt(mulB(C.b, slots)).toLowerCase()}` : `Full · ${minsLeft(c.until)} min left`,
      btn: cost ? { label: coin(cost), act: 'ubuy:refill:' + k, dis: S.coins < cost } : { label: 'Full', dis: true } });
    if (c.lv < C.slots.length) rows.push({ long: `Your ${C.n.toLowerCase()} holds ${C.slots[c.lv]} instead of ${slots}: a refill lasts ${C.slots[c.lv] * C.mins} minutes instead of ${slots * C.mins}.`, pic: uPic(C.icon), name: `Upgrade ${C.n}`, sub: `${plural(slots, 'slot')} now, ${C.slots[c.lv]} after`, btn: { label: coin(C.up[c.lv - 1]), act: 'ubuy:up:' + k, dis: S.coins < C.up[c.lv - 1] } });
  }
  return rows;
}
function utilBuy(what, k) {
  if (what !== 'refill' && what !== 'up') { k = what; what = 'buy'; }
  const C = CONT[k]; if (!C) return; const c = contState(k), now = Date.now();
  const price = what === 'buy' ? (c.lv ? 0 : C.cost) : what === 'up' ? (c.lv && c.lv < C.slots.length ? C.up[c.lv - 1] : 0) : refillCost(k);
  if (!price || S.coins < price) { sfx('no'); return; }
  if (what === 'buy') { c.lv = 1; c.n = 1; c.until = now + C.mins * MIN; UI.toast(`${C.n} bought, with a free ${C.item}: ${boostTxt(C.b).toLowerCase()} for ${C.mins} min`, 'gold'); }
  else if (what === 'up') { c.lv++; UI.toast(`${C.n} upgraded: ${contSlots(k)} slots. Refill it to fill the new one`, 'gold'); }
  else { c.n = contSlots(k); c.until = now + C.mins * MIN; UI.toast(`${C.n} refilled: ${plural(c.n, C.item)} for ${price} coins, ${C.mins} min`, 'gold'); }
  S.coins -= price; S.bobBuys = (S.bobBuys | 0) + 1;   /* (15 Dec: Bob warms to you: js/dialog.js) */ sfx('coin'); saveState(); UI.refresh(); if (HUD.buffs) HUD.buffs();
}

// ---- the equipment stall -------------------------------------------------------------------------------------------------------------------
const EQUIP_TABS = [['brush', 'Brushes'], ['bag', 'Packs'], ['head', 'Hats'], ['hands', 'Gloves'], ['feet', 'Boots']];   // (13 Dec: the backpack moved here from Bob)   // (mattocks are upgraded at the workbench: js/gear.js)
UI.openEquip = function (tab) { UI.etab = EQUIP_TABS.some(t => t[0] === tab) ? tab : (UI.etab || 'brush'); UI.renderEquip(); sfx('pop'); };
UI.renderEquip = function () {
  const tab = UI.etab; let rows;
  if (tab === 'brush') {   // one in use at a time, bought once, free to switch (js/gear.js)
    eqState(); rows = BRUSHES.map((b, k) => { const has = S.brushes.includes(b.id), on = S.gear.brush === k;
      return { long: esc(b.d) + '. When you find something, you brush it out: stop in the green and it comes up more intact.', pic: clogPic('brush' + k, 0, 12), name: esc(b.n), sub: esc(b.d), warn: on,
        btn: on ? { label: 'In use', dis: true, cls: 'on', w: 27 } : has ? { label: 'Use', act: 'buse:' + b.id, cls: 'go', w: 27 } : { label: coin(b.cost), act: 'bbuy:' + b.id, dis: S.coins < b.cost, w: 27 } }; });
  } else if (tab === 'bag') { rows = [bagRow()];
  } else {
    const wear = S.wear || {}, own = S.owned || [];
    rows = WEAR.filter(w => w.slot === tab).map(w => { const has = own.includes(w.id), on = wear[tab] === w.id;
      return { long: `${boostTxt(w.b)} while you wear it. Buy it once and it's yours; you wear one ${{ head: 'hat', hands: 'pair of gloves', feet: 'pair of boots' }[w.slot] || 'piece'} at a time.`, pic: uPic(w.icon), name: esc(w.n), sub: boostTxt(w.b) + (on ? ' · wearing' : ''), warn: on,
        btn: on ? { label: 'Take off', act: 'wear:' + w.id, w: 27 } : has ? { label: 'Wear', act: 'wear:' + w.id, cls: 'go', w: 27 } : { label: coin(w.cost), act: 'wbuy:' + w.id, dis: S.coins < w.cost, w: 27 } }; });
  }
  const b = ['pres', 'dig', 'speed'].map(k => [k, boost(k)]).filter(q => q[1]), foot = { label: b.length ? 'Boosts: ' + b.map(([k, v]) => `+${v}% ${{ pres: 'intact', dig: 'dig speed', speed: 'walk' }[k]}`).join(' · ') : 'No boosts yet', dis: true, cls: 'note' };   // (short: it has to fit on the bar)
  UI.listWin('equip', { talk: keeperTalk('Matt'), title: 'Equipment', count: coin(S.coins | 0), tabs: EQUIP_TABS, tab, tabAct: 'etab', rows, foot, fit: Math.max(BRUSHES.length, ...WEAR_SLOTS.map(([k]) => WEAR.filter(w => w.slot === k).length)), pk: 'equip/' + tab }); WIN.redraw = UI.renderEquip;
};
function wearBuy(id) {
  const w = WEARS[id]; if (!w || S.coins < w.cost || (S.owned || []).includes(id)) { sfx('no'); return; }
  S.coins -= w.cost; (S.owned = S.owned || []).push(id); (S.wear = S.wear || {})[w.slot] = id; sfx('level'); UI.toast(`${w.n}: ${boostTxt(w.b)}`, 'gold'); saveState(); UI.refresh();
}
function wearToggle(id) { const w = WEARS[id]; if (!w || !(S.owned || []).includes(id)) return; S.wear = S.wear || {}; S.wear[w.slot] = S.wear[w.slot] === id ? null : id; sfx('pop'); saveState(); UI.refresh(); }

// ---- the wardrobe (coming soon) -------------------------------------------------------------------------------------------------------------
const WARD_TABS = [['hat', 'Hats'], ['top', 'Tops'], ['bottom', 'Bottoms'], ['shoes', 'Shoes']];
const WARD_SOON = { hat: ['Bucket Hat', 'Beret', 'Flower Crown'], top: ['Striped Tee', 'Wool Sweater', 'Rain Jacket'], bottom: ['Shorts', 'Cargo Pants', 'Overalls'], shoes: ['Sandals', 'Slippers', 'Sneakers'] };
UI.openWardrobe = function (tab) { UI.wtab = WARD_TABS.some(t => t[0] === tab) ? tab : (UI.wtab || 'hat'); UI.renderWardrobe(); sfx('pop'); };
UI.renderWardrobe = function () {
  const tab = UI.wtab, rows = WARD_SOON[tab].map(n => ({ pic: '', name: n, sub: 'Coming soon', dim: true, btn: { label: 'Soon', dis: true } }));
  UI.listWin('ward', { talk: keeperTalk('Kudo'), title: 'Wardrobe', count: coin(S.coins | 0), tabs: WARD_TABS, tab, tabAct: 'wtab', rows, fit: Math.max(...WARD_TABS.map(([k]) => WARD_SOON[k].length)), foot: { label: 'Change your look', act: 'hedit', cls: 'go' }, pk: 'ward/' + tab }); WIN.redraw = UI.renderWardrobe;
};

const _onClick2e = UI.onClick2;
UI.onClick2 = function (a, p1, p2, p3) {
  if (a === 'ubuy') { utilBuy(p1, p2); return; }
  if (a === 'buff' && p1 === 'big') { const B = S.big; if (B) { const w = typeof bigDir === 'function' && bigDir(B), way = !w ? '' : w.d < 40 ? ' (right here!)' : ` (${BIG_WAY[w.k]} of you)`; UI.toast(B.won ? `The big dig in ${bigIn(B.place)} is uncovered!` : `Big dig in ${bigIn(B.place)}${way}: ${Math.round(bigProg() * 100)}% uncovered${B.n > 1 ? `, ${B.n} digging` : ''}. Dig together before time runs out!`, 'gold'); } sfx('pop'); return; }
  if (a === 'buff' && p1 === 'wish') { UI.toast(`A wish came true: +25% XP and coins for the whole island, ${wishLeft()} left`, 'gold'); sfx('pop'); return; }
  if (a === 'buff') { UI.toast(buffTxt(p1), 'gold'); sfx('pop'); return; }
  if (a === 'etab') { UI.etab = p1; UI.renderEquip(); sfx('pop'); return; }
  if (a === 'wtab') { UI.wtab = p1; UI.renderWardrobe(); sfx('pop'); return; }
  if (a === 'wbuy') { wearBuy(p1); return; }
  if (a === 'wear') { wearToggle(p1); return; }
  if (_onClick2e) _onClick2e(a, p1, p2, p3);
};
