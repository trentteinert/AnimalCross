'use strict';
// The merchant's shop: buy backpack upgrades and general supplies, sell finds. Augment crates, restoration supplies and cosmetics are listed as coming soon.
const coinTxt = n => `<span class="coins">${n | 0}</span>`;
// The shop window (tools/src/Shop_page.aseprite, tools/shop_export.py): tabs (Sell, Mattocks, Brushes, Utility), a page of rows (the find in its slot, its name and a
// line under it, the price on a pill button, a divider), page arrows and Sell all at the foot. Built from pieces like the collection log, about two thirds of the screen.
// The merchant opens it on Sell (or Utility when you carry nothing); the anvil on Mattocks, the workbench on Brushes.
const SHOP_TABS = [['sell', 'Sell'], ['util', 'Utility']];   // (tools are at the equipment stall now: js/equip.js)
UI.openShop = function (tab, title, only) { UI.stitle = title || 'Market Stall'; UI.sonly = only ? tab : null; UI.stab = SHOP_TABS.some(t => t[0] === tab) ? tab : (S.arts.length ? 'sell' : 'util'); UI.renderShop(UI.stab); sfx('pop'); };   // only: just that tab (a shopkeeper who only buys, or only sells)
const spareArts = () => S.arts.map((a, i) => ({ a, i })).filter(q => typeof donState !== 'function' || donState(q.a) === 'have');   // what the museum doesn't want: safe to sell
const coin = n => `<img class="sc" src="assets/ui/hud/ic_gold.png" alt="">${n}`;
UI.renderShop = function (tab) {
  if (UI.sonly) tab = UI.sonly;   // (a one-tab shopkeeper)
  tab = UI.stab = SHOP_TABS.some(t => t[0] === tab) ? tab : (UI.stab || 'sell'); let rows = [], foot = null;
  if (tab === 'sell') {
    rows = S.arts.map((a, i) => ({ a, i })).sort((p, q) => sellArt(q.a) - sellArt(p.a)).map(({ a, i }) => { const st = typeof donState === 'function' ? donState(a) : 'have';
      return { pic: clogPic(a.id, a.tier, 12), name: esc(nameOf(a)), sub: `${a.pct}% intact${st === 'fresh' ? ' · museum wants' : st === 'swap' ? ' · better copy' : ''}`, warn: st !== 'have', btn: { label: coin(sellArt(a)), act: 'shopsell:a' + i } }; });
    if (SALVAGE_ON) Object.keys(SELL_MAT).filter(id => (S.mats[id] | 0) > 0).forEach(id => rows.push({ pic: clogPic(id, 0, 12), name: esc(ITEM[id].name), sub: '×' + S.mats[id], btn: { label: coin(SELL_MAT[id]), act: 'shopsell:m' + id } }));
    const sp = spareArts(), tot = sp.reduce((t, q) => t + sellArt(q.a), 0); foot = sp.length ? { label: `Sell all spares ${coin(tot)}`, act: 'shopsellall' } : { label: 'Sell all spares', dis: true };
  } else {
    const owned = S.bag | 0;
    const bi = Math.min(owned, BAGS.length - 1);   // only the next backpack: buy it, then the upgrade takes its place
    rows = utilRows().concat([BAGS[bi]].map((b, k, _, i = bi) => ({ pic: uPic('backpack'), name: owned > i ? 'Backpack (fully upgraded)' : i ? 'Upgrade Backpack' : esc(b.n), sub: `${esc(b.d)} (${BAG_BASE + BAGS.slice(0, i + 1).reduce((a, x) => a + x.add, 0)} in all)`,
      btn: i < owned ? { label: 'Owned', dis: true } : i > owned ? { label: 'Later', dis: true } : { label: coin(b.cost), act: 'shopbuy:bag', dis: S.coins < b.cost } })));
    if (SALVAGE_ON) Object.keys(BUY_MAT).forEach(id => rows.push({ pic: clogPic(id, 0, 12), name: esc(ITEM[id].name), sub: `${S.mats[id] | 0} in your bag`, btn: { label: coin(BUY_MAT[id]), act: 'shopbuy:' + id, dis: S.coins < BUY_MAT[id] || !bagFits(id) } }));
  }
  UI.listWin('shop', { title: UI.stitle || 'Market Stall', count: coin(S.coins | 0), tabs: UI.sonly ? [] : SHOP_TABS, tab, tabAct: 'stab', rows, foot, footSpace: true, fit: Math.max(S.arts.length, 5),   // (Utility shows at most five rows: refill and upgrade for the lunchbox and the thermos, the backpack)
    pk: 'shop/' + tab, empty: tab === 'sell' ? 'Nothing to sell. Go dig!' : 'Nothing here yet' }); WIN.redraw = () => UI.renderShop();
};
// A list window in the shop's pieces: title (with a count beside it), tabs, rows of slot + name + pill button, a wide button along the bottom and page arrows.
UI.listWin = function (type, o) {
  const rows = o.rows, foot = o.foot, tabs = o.tabs || [], top = tabs.length ? 30 : 20;
  const sz = HUD.comSize(), W = sz.W, fit = Math.max(2, o.fit || rows.length), ph = Math.min(sz.H - 7 - top, 4 + fit * 22 + (foot || o.footSpace ? 15 : 0) + 1 + (o.noteH || 0)), H = top + ph + 7, pw = W - 14,   // (as tall as its fullest tab needs, up to two thirds of the screen)
    per = Math.max(2, Math.floor((ph - 4 - (foot || o.footSpace ? 15 : 0) - (o.noteH || 0)) / 22))   /* noteH: room kept for the note under the rows */, n = Math.max(1, Math.ceil(rows.length / per)), pk = o.pk, pg = WIN.page[pk] = clamp(WIN.page[pk] | 0, 0, n - 1);
  const tw = tabs.length ? Math.floor((W - 18 - (tabs.length - 1)) / tabs.length) : 0;
  let h = `<b class="ct" style="${cp(6, 4, W - 52, 12)}">${esc(o.title)}</b>${o.count != null ? `<span class="ccount" style="${cp(W - 52, 4, 33, 12)}">${o.count}</span>` : ''}<button class="cx" data-act="close" aria-label="Close" style="${cp(W - 16, 4, 12, 12)}"></button>`
    + tabs.map(([id, l], k) => `<button class="ctab${id === o.tab ? ' on' : ''}${tw < 27 ? ' sm' : ''}" data-act="${o.tabAct}:${id}" style="${cp(11 + k * (tw + 1), 21, tw, 9)}">${l}</button>`).join('')
    + `<i class="cpanel" style="${cp(7, top, pw, ph)}"></i>`;
  rows.slice(pg * per, pg * per + per).forEach((r, k) => { const y = top + 4 + k * 22, bw = r.btn ? r.btn.w || 23 : -2, tx = r.pic == null ? 11 : 30;   // (a row with no pic or no button: its text takes the room)
    h += (r.pic == null ? '' : `<span class="sslot" style="${cp(11, y, 16, 16)}">${r.pic}</span>`) + `<div class="stx${r.dim ? ' dim' : ''}" style="${cp(tx, y, W - 15 - tx - bw, 16)}"><b>${r.name}</b><small class="${r.warn ? 'w' : ''}">${r.sub || ''}</small></div>`
      + (!r.btn ? '' : `<button class="spill${r.btn.cls ? ' ' + r.btn.cls : ''}${r.btn.dis ? ' dis' : ''}" ${r.btn.dis ? '' : `data-act="${r.btn.act}"`} style="${cp(W - 13 - bw, y + 2, bw, 11)}">${r.btn.label}</button>`) + `<i class="sline" style="${cp(tx, y + 18, W - 11 - tx, 1)}"></i>`; });
  if (o.note) h += `<p class="cnote" style="${cp(12, top + 4 + Math.min(per, rows.length) * 22 + 1, pw - 10, ph - 8 - Math.min(per, rows.length) * 22 - (foot ? 15 : 0))}">${o.note}</p>`;
  if (!rows.length) h += `<p class="cempty" style="${cp(12, top + 6, pw - 10, 30)}">${o.empty || 'Nothing here yet'}</p>`;
  const fy = top + ph - 15;
  if (foot) h += `<button class="spill wide${foot.dis ? ' dis' : ''}${foot.cls ? ' ' + foot.cls : ''}" ${foot.dis ? '' : `data-act="${foot.act}"`} style="${cp(11, fy, n > 1 ? W - 63 : W - 22, 11)}">${foot.label}</button>`;
  if (n > 1) h += `<button class="carr" data-act="wpg:${pk}:-1" style="${cp(W - 49, fy + 1, 10, 9)}"><img src="assets/ui/clog/arrow_l.png" alt=""></button><span class="cpg" style="${cp(W - 38, fy + 1, 16, 9)}">${pg + 1}/${n}</span><button class="carr" data-act="wpg:${pk}:1" style="${cp(W - 21, fy + 1, 10, 9)}"><img src="assets/ui/clog/arrow_r.png" alt=""></button>`;
  UI.open(type, h); const sh = document.querySelector('#modal .sheet'); if (sh) { sh.classList.remove('win', 'bpk', 'com'); sh.classList.add('clog', 'shop2'); sh.style.width = `calc(var(--cu)*${W})`; sh.style.height = `calc(var(--cu)*${H})`; }
};
function shopSellAll() { const sp = spareArts(); if (!sp.length) { sfx('no'); return; } let gain = 0; sp.sort((p, q) => q.i - p.i).forEach(q => { gain += sellArt(q.a); S.arts.splice(q.i, 1); }); S.coins += gain; sfx('coin'); UI.toast('Sold ' + sp.length + ' for +' + gain + ' coins', 'gold'); if (typeof TASKS !== 'undefined') TASKS.ev('sell', { n: sp.length }); UI.refresh(); }
function shopBuy(what) {
  if (what === 'bag') {
    const b = BAGS[S.bag | 0]; if (!b || S.coins < b.cost) { sfx('no'); return; }
    S.coins -= b.cost; S.bag++; sfx('level'); UI.toast((S.bag > 1 ? 'Backpack upgraded: ' : 'Backpack bought: ') + bagCap() + ' slots', 'gold');
  } else {
    const p = BUY_MAT[what]; if (!p || S.coins < p) { sfx('no'); return; } if (!bagFits(what)) { UI.toast('Your bag is full', 'info'); sfx('no'); return; }
    S.coins -= p; S.mats[what] = (S.mats[what] | 0) + 1; sfx('coin');
  }
  UI.refresh();
}
function shopSell(what) {
  let gain = 0;
  if (what[0] === 'a') { const i = +what.slice(1), a = S.arts[i]; if (!a) { sfx('no'); return; } gain = sellArt(a); S.arts.splice(i, 1); if (typeof TASKS !== 'undefined') TASKS.ev('sell', { n: 1 }); }
  else { const id = what.slice(1); if (!(S.mats[id] > 0)) { sfx('no'); return; } gain = SELL_MAT[id]; S.mats[id]--; }
  S.coins += gain; sfx('coin'); UI.toast('+' + gain + ' coins', 'gold'); UI.refresh();
}
