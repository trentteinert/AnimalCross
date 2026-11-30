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

// ---- the merchant's containers and refills ---------------------------------------------------------------------------------------------------
const UTIL = {
  lunch: { n: 'Lunchbox', cost: 40, icon: 'lunchbox', slots: [1, 2, 3], up: [120, 300] },   // starts with one slot; each upgrade adds one (a meal in each, all working at once)
  thermos: { n: 'Thermos', cost: 30, icon: 'thermos' },
  meal: { n: 'Lunch Pack', cost: 12, mins: 10, b: { pres: 5 } },   // goes in the lunchbox
  coffee: { n: 'Coffee', cost: 8, mins: 10, b: { speed: 2 } } };     // goes in the thermos
const MIN = 60000;
function utilState() { const u = S.util || (S.util = {}); u.lunch = u.lunch | 0; u.thermos = !!u.thermos; u.meals = (u.meals || []).filter(t => t > Date.now()); if (!(u.coffee > Date.now())) u.coffee = 0; return u; }
const lunchSlots = () => { const u = utilState(); return u.lunch ? UTIL.lunch.slots[u.lunch - 1] : 0; };
const minsLeft = t => Math.max(1, Math.ceil((t - Date.now()) / MIN));

// ---- boosts: what you wear, plus what is in your lunchbox and thermos right now ---------------------------------------------------------------
function boost(k) {
  let v = 0; const e = S.wear || {};
  for (const s in e) { const w = WEARS[e[s]]; if (w && w.b[k]) v += w.b[k]; }
  const u = S.util; if (u) { const now = Date.now(); if (u.meals) for (const t of u.meals) if (t > now) v += UTIL.meal.b[k] || 0; if (u.coffee > now) v += UTIL.coffee.b[k] || 0; }
  return v;
}
const INF_COINS = 99999;   // testing (Settings, Data): coins never run out
setInterval(() => { if (S.infCoins && S.coins < INF_COINS) { S.coins = INF_COINS; HUD.drawStats(); if (UI.isOpen && WIN.redraw) WIN.redraw(); } }, 300);
setInterval(() => {   // tell the player when a meal or a coffee runs out
  const u = S.util; if (!u) return; const now = Date.now(), n0 = (u.meals || []).length, c0 = u.coffee;
  u.meals = (u.meals || []).filter(t => t > now); if (u.meals.length < n0) UI.toast('Your lunch pack is finished', 'info');
  if (c0 && c0 <= now) { u.coffee = 0; UI.toast('Your coffee wore off', 'info'); }
  if (u.meals.length !== n0 || c0 !== u.coffee) { saveState(); if (UI.cur === 'shop' && UI.stab === 'util') UI.renderShop(); }
}, 1000);

// ---- the merchant's Utility tab ---------------------------------------------------------------------------------------------------------------
const uPic = n => `<img class="pic" src="assets/ui/shop/${n}.png" alt="" style="width:calc(var(--cu)*12);height:calc(var(--cu)*12)">`;
// The lunchbox and thermos come with one lunch pack / coffee in them. After that one row refills each: it buys as many as there are empty slots (the lunchbox's
// size grows with its upgrades; the thermos holds one), shows the total on its button, and every pack works at once, each for its own ten minutes.
const lunchEmpty = () => Math.max(0, lunchSlots() - utilState().meals.length), coffeeEmpty = () => utilState().thermos && !utilState().coffee ? 1 : 0;
function utilRows() {
  const u = utilState(), L = UTIL.lunch, T = UTIL.thermos, M = UTIL.meal, C = UTIL.coffee, slots = lunchSlots(), rows = [];
  const mb = boostTxt(M.b), cb = boostTxt(C.b), le = lunchEmpty(), ce = coffeeEmpty();
  if (!u.lunch) rows.push({ pic: uPic('lunchbox'), name: L.n, sub: `${mb} · 1 free pack`, btn: { label: coin(L.cost), act: 'ubuy:lunch', dis: S.coins < L.cost } });
  else {
    rows.push({ pic: uPic('lunchpack'), name: `Refill Lunchbox (${slots} slot${slots > 1 ? 's' : ''})`, warn: le < slots,
      sub: le ? `${le} pack${le > 1 ? 's' : ''}, ${M.mins} min: ${mb.toLowerCase()}` : `Full · ${minsLeft(Math.min(...u.meals))} min left`,
      btn: le ? { label: coin(le * M.cost), act: 'ubuy:refill_lunch', dis: S.coins < le * M.cost } : { label: 'Full', dis: true } });
    if (u.lunch < L.slots.length) rows.push({ pic: uPic('lunchbox'), name: 'Upgrade Lunchbox', sub: `${slots} slot${slots > 1 ? 's' : ''} now, ${L.slots[u.lunch]} after`, btn: { label: coin(L.up[u.lunch - 1]), act: 'ubuy:lunchup', dis: S.coins < L.up[u.lunch - 1] } });
  }
  if (!u.thermos) rows.push({ pic: uPic('thermos'), name: T.n, sub: `${cb} · 1 free coffee`, btn: { label: coin(T.cost), act: 'ubuy:thermos', dis: S.coins < T.cost } });
  else rows.push({ pic: uPic('coffee'), name: 'Refill Thermos', warn: !ce, sub: ce ? `1 coffee, ${C.mins} min: ${cb.toLowerCase()}` : `Full · ${minsLeft(u.coffee)} min left`,
    btn: ce ? { label: coin(C.cost), act: 'ubuy:refill_coffee', dis: S.coins < C.cost } : { label: 'Full', dis: true } });
  return rows;
}
function utilBuy(what) {
  const u = utilState(), now = Date.now(), L = UTIL.lunch, M = UTIL.meal, C = UTIL.coffee;
  const price = what === 'lunchup' ? L.up[u.lunch - 1] : what === 'refill_lunch' ? lunchEmpty() * M.cost : what === 'refill_coffee' ? coffeeEmpty() * C.cost : (UTIL[what] || {}).cost;
  if (!price || S.coins < price) { sfx('no'); return; }
  if (what === 'lunch') { if (u.lunch) return; u.lunch = 1; u.meals.push(now + M.mins * MIN); UI.toast(`Lunchbox bought, with a free lunch pack: ${boostTxt(M.b).toLowerCase()} for ${M.mins} min`, 'gold'); }
  else if (what === 'lunchup') { if (!u.lunch || u.lunch >= L.slots.length) return; u.lunch++; UI.toast(`Lunchbox upgraded: ${lunchSlots()} slots`, 'gold'); }
  else if (what === 'thermos') { if (u.thermos) return; u.thermos = true; u.coffee = now + C.mins * MIN; UI.toast(`Thermos bought, with a free coffee: ${boostTxt(C.b).toLowerCase()} for ${C.mins} min`, 'gold'); }
  else if (what === 'refill_lunch') { const n = lunchEmpty(); for (let k = 0; k < n; k++) u.meals.push(now + M.mins * MIN); UI.toast(`Lunchbox refilled: ${n} lunch pack${n > 1 ? 's' : ''} for ${price} coins`, 'gold'); }
  else if (what === 'refill_coffee') { u.coffee = now + C.mins * MIN; UI.toast(`Thermos refilled: 1 coffee for ${price} coins`, 'gold'); }
  else return;
  S.coins -= price; sfx('coin'); saveState(); UI.refresh();
}

// ---- the equipment stall -------------------------------------------------------------------------------------------------------------------
const EQUIP_TABS = [['brush', 'Brushes'], ['mattock', 'Mattocks'], ['head', 'Hats'], ['hands', 'Gloves'], ['feet', 'Boots']];
UI.openEquip = function (tab) { UI.etab = EQUIP_TABS.some(t => t[0] === tab) ? tab : (UI.etab || 'brush'); UI.renderEquip(); sfx('pop'); };
UI.renderEquip = function () {
  const tab = UI.etab; let rows;
  if (tab === 'mattock' || tab === 'brush') {
    const list = tab === 'mattock' ? MATTOCKS : BRUSHES, cur = tab === 'mattock' ? S.gear.mattock : S.gear.brush;
    rows = list.map((t, k) => { const r = RECIPES.find(q => q.kind === tab && q.to === k), rs = r ? recipeState(r) : 'done';
      const sub = k === 0 ? 'Your first one' : rs === 'locked' ? 'Find a ' + esc(ITEM[r.unlock].name) + ' to unlock' : esc(r.d);
      const btn = k <= cur ? { label: k === cur ? 'In use' : 'Owned', dis: true } : rs === 'later' ? { label: 'Later', dis: true } : rs === 'locked' ? { label: 'Locked', dis: true } : { label: SALVAGE_ON ? 'Craft' : coin(r.coins), act: 'craft:' + r.id, dis: rs !== 'ready' };
      return { pic: clogPic(tab + k, 0, 12), name: esc(t.n), sub, dim: rs === 'locked' || rs === 'later', btn }; });
  } else {
    const wear = S.wear || {}, own = S.owned || [];
    rows = WEAR.filter(w => w.slot === tab).map(w => { const has = own.includes(w.id), on = wear[tab] === w.id;
      return { pic: uPic(w.icon), name: esc(w.n), sub: boostTxt(w.b) + (on ? ' · wearing' : ''), warn: on,
        btn: on ? { label: 'Take off', act: 'wear:' + w.id, w: 27 } : has ? { label: 'Wear', act: 'wear:' + w.id, cls: 'go', w: 27 } : { label: coin(w.cost), act: 'wbuy:' + w.id, dis: S.coins < w.cost, w: 27 } }; });
  }
  const b = ['pres', 'dig', 'speed'].map(k => [k, boost(k)]).filter(q => q[1]), foot = { label: b.length ? 'Boosts: ' + b.map(([k, v]) => BOOST_TXT[k](v)).join(', ') : 'No boosts yet', dis: true, cls: 'note' };
  UI.listWin('equip', { title: 'Equipment', count: coin(S.coins | 0), tabs: EQUIP_TABS, tab, tabAct: 'etab', rows, foot, fit: Math.max(MATTOCKS.length, BRUSHES.length, ...WEAR_SLOTS.map(([k]) => WEAR.filter(w => w.slot === k).length)), pk: 'equip/' + tab }); WIN.redraw = UI.renderEquip;
};
function wearBuy(id) {
  const w = WEARS[id]; if (!w || S.coins < w.cost || (S.owned || []).includes(id)) { sfx('no'); return; }
  S.coins -= w.cost; (S.owned = S.owned || []).push(id); (S.wear = S.wear || {})[w.slot] = id; sfx('level'); UI.toast(`${w.n}: ${boostTxt(w.b)}`, 'gold'); saveState(); UI.refresh();
}
function wearToggle(id) { const w = WEARS[id]; if (!w || !(S.owned || []).includes(id)) return; S.wear = S.wear || {}; S.wear[w.slot] = S.wear[w.slot] === id ? null : id; sfx('pop'); saveState(); UI.refresh(); }

// ---- the wardrobe (coming soon) -------------------------------------------------------------------------------------------------------------
const WARD_TABS = [['hat', 'Hats'], ['top', 'Tops'], ['bottom', 'Bottoms'], ['shoes', 'Shoes']];
const WARD_SOON = { hat: ['Bucket Hat', 'Beret', 'Flower Crown'], top: ['Striped Tee', 'Wool Jumper', 'Rain Jacket'], bottom: ['Shorts', 'Cargo Trousers', 'Overalls'], shoes: ['Sandals', 'Wellies', 'Sneakers'] };
UI.openWardrobe = function (tab) { UI.wtab = WARD_TABS.some(t => t[0] === tab) ? tab : (UI.wtab || 'hat'); UI.renderWardrobe(); sfx('pop'); };
UI.renderWardrobe = function () {
  const tab = UI.wtab, rows = WARD_SOON[tab].map(n => ({ pic: '', name: n, sub: 'Coming soon', dim: true, btn: { label: 'Soon', dis: true } }));
  UI.listWin('ward', { title: 'Wardrobe', count: coin(S.coins | 0), tabs: WARD_TABS, tab, tabAct: 'wtab', rows, fit: Math.max(...WARD_TABS.map(([k]) => WARD_SOON[k].length)), foot: { label: 'Change your look', act: 'hedit', cls: 'go' }, pk: 'ward/' + tab }); WIN.redraw = UI.renderWardrobe;
};

const _onClick2e = UI.onClick2;
UI.onClick2 = function (a, p1, p2, p3) {
  if (a === 'ubuy') { utilBuy(p1); return; }
  if (a === 'etab') { UI.etab = p1; UI.renderEquip(); sfx('pop'); return; }
  if (a === 'wtab') { UI.wtab = p1; UI.renderWardrobe(); sfx('pop'); return; }
  if (a === 'wbuy') { wearBuy(p1); return; }
  if (a === 'wear') { wearToggle(p1); return; }
  if (_onClick2e) _onClick2e(a, p1, p2, p3);
};
