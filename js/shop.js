'use strict';
// The merchant's shop: buy backpack upgrades and general supplies, sell finds. Augment crates, restoration supplies and cosmetics are listed as coming soon.
const coinTxt = n => `<span class="coins">${n | 0}</span>`;
UI.openShop = function (tab) { UI.stab = tab === 'sell' || tab === 'gear' ? tab : (S.arts.length ? 'sell' : 'gear'); UI.renderShop(UI.stab); sfx('pop'); };   // (anything else, like the old 'buy': sell if you carry something)
const spareArts = () => S.arts.map((a, i) => ({ a, i })).filter(q => typeof donState !== 'function' || donState(q.a) === 'have');   // what the museum doesn't want: safe to sell
UI.renderShop = function (tab) {   // the market stall: sell what you carry, buy bags (and supplies, while salvage is on), more coming soon
  tab = UI.stab = tab === 'sell' || tab === 'gear' ? tab : UI.stab === 'gear' ? 'gear' : 'sell'; let rows = [], foot = '';
  if (tab === 'sell') {
    rows = S.arts.map((a, i) => ({ a, i })).sort((p, q) => sellArt(q.a) - sellArt(p.a)).map(({ a, i }) => { const st = typeof donState === 'function' ? donState(a) : 'have';
      return { icon: logPic(a.id, a.tier), name: esc(nameOf(a)), sub: `${a.pct}% intact${st === 'fresh' ? ' · the museum wants this' : st === 'swap' ? ' · better than the one on show' : ''}`, btn: { label: sellArt(a) + 'g', act: 'shopsell:a' + i, cls: st === 'have' ? '' : 'warn' } }; });
    if (SALVAGE_ON) Object.keys(SELL_MAT).filter(id => (S.mats[id] | 0) > 0).forEach(id => rows.push({ icon: logPic(id), name: esc(ITEM[id].name), sub: '×' + S.mats[id], btn: { label: SELL_MAT[id] + 'g', act: 'shopsell:m' + id } }));
    const sp = spareArts(), tot = sp.reduce((t, q) => t + sellArt(q.a), 0);
    foot = `<button class="wbtn${sp.length ? '' : ' dis'}"${sp.length ? ' data-act="shopsellall"' : ''}>Sell all spares${sp.length ? ` (${sp.length}) +${tot}g` : ''}</button>`;
  } else if (tab === 'gear') {
    const owned = S.bag | 0;
    rows = BAGS.map((b, i) => ({ icon: '<img class="pic" src="assets/ui/hud/sq_bag.png" alt="">', name: esc(b.n), sub: `${esc(b.d)} (${BAG_BASE + BAGS.slice(0, i + 1).reduce((a, x) => a + x.add, 0)} in all)`,
      btn: i < owned ? { label: 'Owned', dis: true } : i > owned ? { label: 'Later', dis: true } : { label: b.cost + 'g', act: 'shopbuy:bag', dis: S.coins < b.cost } }));
    if (SALVAGE_ON) Object.keys(BUY_MAT).forEach(id => rows.push({ icon: logPic(id), name: esc(ITEM[id].name), sub: `${S.mats[id] | 0} in your bag`, btn: { label: BUY_MAT[id] + 'g', act: 'shopbuy:' + id, dis: S.coins < BUY_MAT[id] || !bagFits(id) } }));
    [['Augment crates', 'Mystery crates with small bonuses'], ['Restoration kit', 'Clean up a find before you donate it'], ['Cosmetics', 'Hats, shirts, boots and cloaks']].forEach(([n, d]) => rows.push({ icon: '', name: n, sub: d, btn: { label: 'Soon', dis: true }, cls: 'dim' }));
  }
  WIN.open('shop', { key: 'shop', title: 'Market Stall', coins: true, tabs: [['sell', 'Sell'], ['gear', 'Gear']], tab, tabAct: 'stab', rows, foot, empty: 'Nothing to sell. Dig something up first!' }, () => UI.renderShop());
};
function shopSellAll() { const sp = spareArts(); if (!sp.length) { sfx('no'); return; } let gain = 0; sp.sort((p, q) => q.i - p.i).forEach(q => { gain += sellArt(q.a); S.arts.splice(q.i, 1); }); S.coins += gain; sfx('coin'); UI.toast('Sold ' + sp.length + ' for +' + gain + ' coins', 'gold'); UI.refresh(); }
function shopBuy(what) {
  if (what === 'bag') {
    const b = BAGS[S.bag | 0]; if (!b || S.coins < b.cost) { sfx('no'); return; }
    S.coins -= b.cost; S.bag++; sfx('level'); UI.toast(b.n + ' bought: ' + bagCap() + ' slots', 'gold');
  } else {
    const p = BUY_MAT[what]; if (!p || S.coins < p) { sfx('no'); return; } if (!bagFits(what)) { UI.toast('Your bag is full', 'info'); sfx('no'); return; }
    S.coins -= p; S.mats[what] = (S.mats[what] | 0) + 1; sfx('coin');
  }
  UI.refresh();
}
function shopSell(what) {
  let gain = 0;
  if (what[0] === 'a') { const i = +what.slice(1), a = S.arts[i]; if (!a) { sfx('no'); return; } gain = sellArt(a); S.arts.splice(i, 1); }
  else { const id = what.slice(1); if (!(S.mats[id] > 0)) { sfx('no'); return; } gain = SELL_MAT[id]; S.mats[id]--; }
  S.coins += gain; sfx('coin'); UI.toast('+' + gain + ' coins', 'gold'); UI.refresh();
}
