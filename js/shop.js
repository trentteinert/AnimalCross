'use strict';
// The merchant's shop: buy general supplies (Bob), sell finds (Bits). (The backpack: Matt's now.) Augment crates, restoration supplies and cosmetics are listed as coming soon.
const coinTxt = n => `<span class="coins">${n | 0}</span>`;
// The shop window (tools/src/Shop_page.aseprite, tools/shop_export.py): tabs (Sell, Mattocks, Brushes, Utility), a page of rows (the find in its slot, its name and a
// line under it, the price on a pill button, a divider), page arrows and Sell all at the foot. Built from pieces like the collection log, about two thirds of the screen.
// The merchant opens it on Sell (or Utility when you carry nothing); the anvil on Mattocks, the workbench on Brushes.
const SHOP_TABS = [['sell', 'Sell'], ['util', 'Utility']];   // (tools are at the equipment stall now: js/equip.js)
UI.openShop = function (tab, title, only) { UI.stitle = title || 'Market Stall'; UI.sellAsk = null; if (TALK.who === UI.stitle) { TALK.say = null; TALK.n = (TALK.n | 0) + 1; } UI.sonly = only ? tab : null; UI.stab = SHOP_TABS.some(t => t[0] === tab) ? tab : (S.arts.length ? 'sell' : 'util'); UI.renderShop(UI.stab); sfx('pop'); };   // only: just that tab (a shopkeeper who only buys, or only sells)
// The shopkeeper talks at the top of the shop window: a line of the day when you come in (tap for the next), and a word on what you sell them.
// (faces: a stand-in cut from the player art until the portraits are drawn)
const KEEPERS = {
  Bits: { n: 'Bits', look: { hair: '#3a2a22', skin: '#c88a5a', shirt: '#8a3a3a', jeans: '#34455f', eyes: '#2a2a30', boots: '#2a2a30', hairStyle: 'default' },
    lines: ['Back again? What have you dug up for me today?', 'Anything the museum hands back, I\'ll take off your hands. Might even find a use for it.', 'I\'m building a thing. I\'ll know what it is when it\'s done.', 'Matt wants to sell my gadgets. Matt wants to sell everything.', 'Clean finds sell better. Mind your brush.', 'Fran\'s been asking about bone shards. Good customer. Odd hours.', 'Pottery, pottery, pottery. Bring me something shiny for once!'] },
  Bob: { n: 'Bob', look: { hair: '#b8b0a0', skin: '#e0b08a', shirt: '#3a6a8a', jeans: '#4a4030', eyes: '#2a2a30', boots: '#2a2a30', hairStyle: 'default' },
    lines: ['Coffee. Hot. That\'s the whole pitch.', 'Lunch first. Digging second.', 'Bits does the talking. I do the... not talking.', 'The Mayor says hello. He also says he isn\'t the mayor.'] },
  Matt: { n: 'Matt', look: { hair: '#2a2a2a', skin: '#c88a5a', shirt: '#5a4a3a', jeans: '#3a3a3a', eyes: '#2a2a30', boots: '#2a2a30', hairStyle: 'default' },
    lines: ['That is not a mattock. That is a market-leading excavation solution.', 'Mattocks \'n More. Tell your friends. Tell your enemies.', 'Pitched the Mayor a billboard by the dock. He said no. Twice.', 'Kudo calls my shop loud. Loud sells, Kudo.', 'Bits builds incredible stuff. I just want to put a logo on it.'] },
  Kudo: { n: 'Kudo', look: { hair: '#c8a060', skin: '#e0b08a', shirt: '#6a4a8a', jeans: '#4a4a6a', eyes: '#2a2a30', boots: '#2a2a30', hairStyle: 'default' },
    lines: ['It\'s vintage. Please don\'t call it old.', 'New pieces are coming. Curated. Not rushed.', 'Mud is not an accessory. ...Unless it matches.', 'You can change your look for free, darling. You\'re welcome.'] },
  Remy: { n: 'Remy', part: ['thrift', 'sitter'],   // (on the chair in the back of the thrift shop, on his phone; his face is cut from the shop's own art)
    lines: ['Yeah, I saw that rumour. Three days ago.', 'Online, half say it was pirates, half say aliens. Both have a lot of likes.', 'There\'s a thread about the guy who found the first thing. They\'re calling it "the bin incident."', 'Mm-hm. Yeah. Totally... sorry, did you say something?', 'Hang on, I\'m about to beat my high score.', 'My battery\'s at 3%. This is a crisis.', 'Kudo says I\'m "helping." *tap tap*', '*scroll* *scroll* ...oh. You\'re still here.'] },
  Tom: { n: 'Tutor Tom', look: { hair: '#5a3a22', skin: '#d49a6a', shirt: '#6a5a2a', jeans: '#34455f', eyes: '#2a2a30', boots: '#2a2a30', hairStyle: 'default' },   /* (15 Dec) the digger by the fire on the dock; his face is cut from his own sprite (js/express.js) */
    lines: ['Pirates. I reckon it was pirates.', 'Ancient? Oh, easily two hundred years. Maybe three.', 'I studied this, you know. Some of it.', 'Find anything I\'d have found?', 'Mind the fire. It\'s older than it looks. Like me.'] },
  Fran: { n: 'Fossil Fran', look: { hair: '#8a8a7a', skin: '#d4a07a', shirt: '#7a6a3a', jeans: '#4a4030', eyes: '#2a2a30', boots: '#2a2a30', hairStyle: 'default' },
    lines: ['Bone shards! Bring me bone shards!', 'Every big dig turns up a few. I can make something of them, soon.', 'Fossils are far older than any of that pottery. Nothing to do with those people. Different story entirely.', 'The T-Rex is coming together. Can you feel it?'] },
  Curator: { n: 'Museum Curator', look: { hair: '#4a3a2a', skin: '#c88a5a', shirt: '#2a3a5a', jeans: '#2a2a3a', eyes: '#2a2a30', boots: '#2a2a30', hairStyle: 'default' },
    lines: ['Every piece tells a story. Some of them are even true.', 'I\'ve been up since... what day is it?', 'Sam says my labels are too long. Sam is wrong.', 'The Mayor came by. Well. Not the mayor. He was very clear about that.', 'A cleaner copy? Wonderful. I\'ll put it on show and hand the old one back.'] },
  'Market Stall': { n: 'Merchant', look: { hair: '#5a3a22', skin: '#d49a6a', shirt: '#6a5a2a', jeans: '#34455f', eyes: '#2a2a30', boots: '#2a2a30', hairStyle: 'default' },
    lines: ['Fresh from the ground? Let\'s have a look.', 'Prices are fair. Mostly.', 'The museum gets first pick, I get the rest. That\'s the deal.'] } };
const TALK = { who: null, i: 0, say: null };   // say: a line about what you just sold (instead of the day's lines)
function keeperFace(who) { const k = KEEPERS[who]; if (!k) return ''; if (k.face) return k.face; try { const sp = heroSprite(0, 0, k.look), c = mk(20, 20); c.g.imageSmoothingEnabled = false; c.g.fillStyle = '#cfe0c0'; c.g.fillRect(0, 0, 20, 20); const d = sp.g.getImageData(0, 0, sp.width, sp.height).data; let top = 0; find: for (let y = 0; y < sp.height; y++) for (let x = 0; x < sp.width; x++) if (d[(y * sp.width + x) * 4 + 3]) { top = y; break find; } c.g.drawImage(sp, Math.round(10 - sp.width / 2), 3 - top); k.face = c.toDataURL(); } catch (e) { k.face = ''; } return k.face; }
function keeperTalk(who) {   // what goes in the window's talk box (who: the shopkeeper; the shop's own one if not given)
  who = who || UI.stitle; const k = KEEPERS[who]; if (!k) return null;
  if (TALK.who !== who) { TALK.who = who; TALK.say = null; TALK.node = null; const d = Math.floor(Date.now() / 86400000); TALK.i = d % k.lines.length; TALK.n = 0; }   // (a new day, a new first line)
  if (!UI.isOpen) TALK.node = null;   // (a window just opening: the conversation starts over)
  if (!UI.isOpen && who === 'Matt' && typeof attBroken === 'function' && attBroken()) TALK.node = 'brk';   /* (15 Dec) with a broken attachment on you, he asks about it first */
  const tr = typeof TREES !== 'undefined' && TREES[who], node = tr && TALK.node ? tr[TALK.node] : null, say = node && node.say;   // replies to pick from (js/dialog.js)
  const text = TALK.say || (say ? (Array.isArray(say) ? say[(TALK.n | 0) % say.length] : say) : k.lines[(TALK.i + TALK.n) % k.lines.length]);
  return { name: k.n, face: keeperFace(who), text: '"' + esc(text) + '"', more: !tr && !TALK.say, opts: tr ? (node ? node.opts : tr.start).map(o => o[0]) : null };
}
function keeperReact(a) {   // Bits says something about what you sold: more for rarer, fancier or cleaner finds
  const it = ITEM[a.id], r = it.r | 0, nm = nameOf(a), pick = l => l[Math.floor(Math.random() * l.length)];
  let t;
  if (a.tier >= 3 || r >= 3) t = pick([`A ${nm}?! Now that's something special. Careful, careful...`, `I've waited years to see a ${nm}. You've made my week.`, `Gilded and everything! I'll put this one up front.`]);
  else if (r >= 2) t = pick([`Ooh, a ${nm}. Don't see many of these.`, `A ${nm}! Somebody's going to love this.`, `Now that's a find. This ${nm} won't stay on my shelf long.`]);
  else if (a.tier === 2) t = pick([`Look at the detail on this ${nm}. Lovely.`, `Decorated, too. Nice.`]);
  else t = pick([`A ${nm}. Always need a few of these.`, `Thanks! I'll find a home for it.`, `Another ${nm}? I'll take it.`, `Good, good. Keep them coming.`]);
  if (a.pct >= 95 && r < 2) t += ' Barely a scratch on it!'; else if (a.pct < 40) t += ' Bit worse for wear, mind.';
  TALK.say = t;
}
const spareArts = () => S.arts.map((a, i) => ({ a, i })).filter(q => typeof donState !== 'function' || donState(q.a) === 'have');   // what the museum doesn't want: safe to sell
const coin = n => `<img class="sc" src="assets/ui/hud/ic_gold.png" alt="">${n}`;
UI.renderShop = function (tab) {
  if (UI.sonly) tab = UI.sonly;   // (a one-tab shopkeeper)
  tab = UI.stab = SHOP_TABS.some(t => t[0] === tab) ? tab : (UI.stab || 'sell'); let rows = [], foot = null;
  if (tab === 'sell') {
    rows = S.arts.map((a, i) => ({ a, i })).sort((p, q) => sellArt(q.a) - sellArt(p.a)).map(({ a, i }) => { const st = typeof donState === 'function' ? donState(a) : 'have';
      const need = st === 'fresh', ask = UI.sellAsk === i;   // the museum still needs it: marked out, and selling takes a second tap
      return { long: ITEM[a.id] && ITEM[a.id].desc ? esc(ITEM[a.id].desc) + (need ? ' The museum still needs this one: give it to the curator instead for kudos.' : '') : null, pic: clogPic(a.id, a.tier, 12), name: esc(nameOf(a)), sub: need ? `${a.pct}% intact · Museum needs this!` : `${a.pct}% intact${st === 'swap' ? ' · better than the museum\'s' : ''}`, warn: st === 'swap', need,
        btn: ask ? { label: 'Sell?', act: 'shopsell:a' + i, cls: 'bad' } : { label: coin(sellArt(a)), act: need ? 'shopask:' + i : 'shopsell:a' + i } }; })
      .sort((p, q) => (q.need ? 1 : 0) - (p.need ? 1 : 0));
    if (SALVAGE_ON) Object.keys(SELL_MAT).filter(id => (S.mats[id] | 0) > 0).forEach(id => rows.push({ pic: clogPic(id, 0, 12), name: esc(ITEM[id].name), sub: '×' + S.mats[id], btn: { label: coin(SELL_MAT[id]), act: 'shopsell:m' + id } }));
    const sp = spareArts(), tot = sp.reduce((t, q) => t + sellArt(q.a), 0); foot = sp.length ? { label: `Sell all spares ${coin(tot)}`, act: 'shopsellall' } : { label: 'Sell all spares', dis: true };
  } else {
    rows = utilRows();   // (13 Dec: the backpack is at Mattocks 'n More now: bagRow, js/equip.js)
    if (SALVAGE_ON) Object.keys(BUY_MAT).forEach(id => rows.push({ pic: clogPic(id, 0, 12), name: esc(ITEM[id].name), sub: `${S.mats[id] | 0} in your bag`, btn: { label: coin(BUY_MAT[id]), act: 'shopbuy:' + id, dis: S.coins < BUY_MAT[id] || !bagFits(id) } }));
  }
  UI.listWin('shop', { talk: keeperTalk(), title: UI.stitle || 'Market Stall', count: coin(S.coins | 0), tabs: UI.sonly ? [] : SHOP_TABS, tab, tabAct: 'stab', rows, foot, footSpace: true, fit: Math.max(S.arts.length, 5),   // (Utility shows at most five rows: refill and upgrade for the lunchbox and the thermos, the backpack)
    pk: 'shop/' + tab, empty: tab === 'sell' ? 'Nothing to sell. Go dig!' : 'Nothing here yet' }); WIN.redraw = () => UI.renderShop();
};
// A list window in the shop's pieces: title (with a count beside it), maybe the shopkeeper talking (o.talk), tabs, rows of slot + name + pill button
// (they scroll: o.vis of them show, 4 in a shop), a wide button along the bottom.
const LIST_SHOPS = new Set(['shop', 'equip', 'ward', 'fragshop', 'donate', 'express']);   // (11 Dec: shops show 4 rows and scroll, instead of pages)
const talkH = t => t.opts && t.opts.length ? 45 : 32;   // the talk box's height: taller with a row of replies
function talkBox(t, pw) {   // face, name and line; then your replies (tap one), or with none, tap the box for their next line
  const n = t.opts ? t.opts.length : 0, gw = n ? Math.floor((pw - 6 - (n - 1) * 2) / n) : 0;
  return `<div class="ctalk"${n ? '' : ' data-act="talknext"'} style="${cp(7, 18, pw, talkH(t))}"><span class="tface" style="${cp(3, 3, 26, 26)}">${t.face ? `<img src="${t.face}" alt="">` : ''}</span><b style="${cp(33, 3, pw - 38, 7)}">${esc(t.name)}</b><p style="${cp(33, 10, pw - 38, 21)}">${t.text}</p>`
    + (t.more ? `<i class="tmore" style="${cp(pw - 10, 25, 7, 5)}">▸</i>` : '') + (n ? t.opts.map((l, i) => `<button class="topt" data-act="talkopt:${i}" style="${cp(3 + i * (gw + 2), 32, gw, 10)}">${esc(l)}</button>`).join('') : '') + '</div>';
}
UI.listWin = function (type, o) {
  UI.lwLast = [type, o];
  o.rows.forEach((r, k) => {   // (14 Dec) a row whose line under its name doesn't fit: tap it and it opens like a drop-down with the whole text (as achievements and tasks do; which ones overflow: after drawing, below)
    if ((r.act && !r._lw) || !r.sub || (r.more && !r._lw)) return; const id = type + ':' + k + ':' + String(r.name).replace(/<[^>]*>/g, '').slice(0, 30); r._lw = id;
    if (UI.lwOpen === id) { const full = r.long || r.sub, txt = String(full).replace(/<[^>]*>/g, ''); r.act = 'lwx:' + encodeURIComponent(id); r.on = true; r.more = full; r.moreH = 6 + 6.5 * Math.ceil(txt.length / 40); } else { r.act = null; r.on = false; r.more = null; } });
  const rows = o.rows, foot = o.foot, tabs = o.tabs || [], tk = o.talk ? talkH(o.talk) + 4 : 0, top = (tabs.length ? 30 : 20) + tk;
  const sz = HUD.comSize(), W = sz.W, fit = Math.max(2, o.fit || rows.length), fh = foot || o.footSpace ? 15 : 0, nh = o.noteH || 0,
    want = Math.max(2, Math.min(fit, o.vis || (LIST_SHOPS.has(type) ? 4 : fit))), roomRows = Math.max(2, Math.floor((sz.H + tk - 7 - top - 4 - fh - nh) / 22)),
    vis = Math.min(want, roomRows), ph = 4 + vis * 22 + fh + 1 + nh, H = top + ph + 7, pw = W - 14, rh = vis * 22;
  const tw = tabs.length ? Math.floor((W - 18 - (tabs.length - 1)) / tabs.length) : 0;
  let h = `<b class="ct" style="${cp(6, 4, W - 52, 12)}">${o.icon ? `<img class="tico" src="${o.icon}" alt="">` : ''}${esc(o.title)}</b>${o.count != null ? `<span class="ccount" style="${cp(W - 52, 4, 33, 12)}">${o.count}</span>` : ''}<button class="cx" data-act="close" aria-label="Close" style="${cp(W - 16, 4, 12, 12)}"></button>`;
  if (o.talk) h += talkBox(o.talk, pw);   // the shopkeeper: face, name, what they're saying and your replies, in a bordered box at the top
  h += tabs.map(([id, l], k) => `<button class="ctab${id === o.tab ? ' on' : ''}${tw < 27 ? ' sm' : ''}" data-act="${o.tabAct}:${id}" style="${cp(11 + k * (tw + 1), 21 + tk, tw, 9)}">${l}</button>`).join('')
    + `<i class="cpanel" style="${cp(7, top, pw, ph)}"></i>`;
  let rh2 = '';
  let yy = 2; rows.forEach((r, k) => { const y = yy, bw = r.btn ? r.btn.w || 23 : r.slot ? 14 : -2, tx = r.pic == null ? 4 : 23; yy += 22 + (r.more ? r.moreH || 20 : 0);   // (a row with no pic or no button: its text takes the room)   (x and y here: inside the scrolling box, which starts 7 in and 2 down)
    rh2 += (r.need ? `<i class="sneed" style="${cp(1, y - 1, pw - 4, 20)}"></i>` : '') + (r.pic == null ? '' : `<span class="sslot"${r.act ? ` data-act="${r.act}"` : ''} style="${cp(4, y, 16, 16)}">${r.pic}</span>`) + `<div class="stx${r.dim ? ' dim' : ''}${r.on ? ' on' : ''}"${r.act ? ` data-act="${r.act}" role="button"` : ''} style="${cp(tx, y, W - 22 - tx - bw, 16)}"><b>${r.name}</b><small class="${r.warn ? 'w' : ''}${r.need ? ' need' : ''}">${r.sub || ''}</small></div>`
      + (r.slot ? `<span class="sslot rslot${r.slot.done ? ' got' : ''}"${r.slot.act ? ` data-act="${r.slot.act}"` : ''} style="${cp(W - 36, y, 16, 16)}">${r.slot.html}</span>` : '') + (!r.btn ? '' : (r.btn.cap ? `<i class="scap" style="${cp(W - 20 - bw, y, bw, 5)}">${r.btn.cap}</i>` : '') + `<button class="spill${r.btn.cls ? ' ' + r.btn.cls : ''}${r.btn.dis ? ' dis' : ''}" ${r.btn.dis ? '' : `data-act="${r.btn.act}"`} style="${cp(W - 20 - bw, y + (r.btn.cap ? 5 : 2), bw, 11)}">${r.btn.label}</button>`) + (r.more ? `<p class="smore" style="${cp(tx, y + 18, W - 20 - tx, (r.moreH || 20) - 1)}">${r.more}</p>` : '') + `<i class="sline" style="${cp(tx, y + 18 + (r.more ? r.moreH || 20 : 0), W - 18 - tx, 1)}"></i>`; });   // (r.more: a row opened like a drop-down, its details right under it; the rows below move down inside the list, the window keeps its size)
  if (rows.length) h += `<div class="srows${yy - 2 > rh ? ' more' : ''}" data-pk="${o.pk || type}" style="${cp(7, top + 2, pw, rh + 2)}">${rh2}<i class="send" style="${cp(0, yy, 1, 1)}"></i></div>`;
  const used = Math.min(rh, yy - 2);   // (how much of the list's room the rows take: an opened row counts, 12 Dec)
  if (o.note) h += `<p class="cnote" style="${cp(12, top + 4 + used + 1, pw - 10, ph - 8 - used - (foot ? 15 : 0))}">${o.note}</p>`;
  if (!rows.length) h += `<p class="cempty" style="${cp(12, top + 6, pw - 10, Math.min(30, rh))}">${o.empty || 'Nothing here yet'}</p>`;
  const fy = top + ph - 15;
  if (foot) h += `<button class="spill wide${foot.dis ? ' dis' : ''}${foot.cls ? ' ' + foot.cls : ''}" ${foot.dis ? '' : `data-act="${foot.act}"`} style="${cp(11, fy, W - 22, 11)}">${foot.label}</button>`;
  const same = UI.isOpen && UI.cur === type, sc = same && document.querySelector('#modal .srows'), keep = sc && sc.dataset.pk === (o.pk || type) ? sc.scrollTop : 0;
  UI.open(type, h); const sh = document.querySelector('#modal .sheet'); if (sh) { sh.classList.remove('win', 'bpk', 'com'); sh.classList.add('clog', 'shop2'); sh.style.width = `calc(var(--cu)*${W})`; sh.style.height = `calc(var(--cu)*${H})`; }
  const sc2 = document.querySelector('#modal .srows'); if (sc2 && sc2.scrollTop !== keep) sc2.scrollTop = keep;   // (a new tab starts at its top; the same list keeps its place as you sell)
  { const els = document.querySelectorAll('#modal .srows .stx'); rows.forEach((r, k) => { const el = els[k], sm = el && el.querySelector('small'); if (!r._lw || !el || r.act) return;
    if (sm && (r.long || sm.scrollWidth > sm.clientWidth + 1)) {   /* (15 Dec) a row with more to say (r.long), or whose line is cut off, opens */ el.dataset.act = 'lwx:' + encodeURIComponent(r._lw); el.setAttribute('role', 'button'); el.classList.add('lwx'); const pic = el.previousElementSibling; if (pic && pic.classList.contains('sslot') && !pic.dataset.act) pic.dataset.act = el.dataset.act; } }); }
};
UI.openChat = function (who, title) {   // a shopkeeper with nothing to sell: just the talk box (tap it for their next line)
  const t = keeperTalk(who); if (!t) return; const sz = HUD.comSize(), W = sz.W, pw = W - 14, H = 18 + talkH(t) + 7;
  const h = `<b class="ct" style="${cp(6, 4, W - 52, 12)}">${esc(title || t.name)}</b><button class="cx" data-act="close" aria-label="Close" style="${cp(W - 16, 4, 12, 12)}"></button>` + talkBox(t, pw);
  UI.open('chat', h); const sh = document.querySelector('#modal .sheet'); if (sh) { sh.classList.remove('win', 'bpk', 'com'); sh.classList.add('clog', 'shop2'); sh.style.width = `calc(var(--cu)*${W})`; sh.style.height = `calc(var(--cu)*${H})`; }
  WIN.redraw = () => UI.openChat(who, title);
};
function bagRow() {   // the next backpack: buy it, then the upgrade takes its place (sold by Matt: js/equip.js)
  const owned = S.bag | 0, i = Math.min(owned, BAGS.length - 1), b = BAGS[i];
  return { long: 'A bigger backpack carries more finds, so you can keep digging longer before heading back to town to sell.', pic: uPic('backpack'), name: owned > i ? 'Backpack (fully upgraded)' : i ? 'Upgrade Backpack' : esc(b.n), sub: `${esc(b.d)} (${BAG_BASE + BAGS.slice(0, i + 1).reduce((a, x) => a + x.add, 0)} in all)`,
    btn: i < owned ? { label: 'Owned', dis: true, w: 27 } : { label: coin(b.cost), act: 'shopbuy:bag', dis: S.coins < b.cost, w: 27 } };
}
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
  UI.sellAsk = null; if (what[0] === 'a') { const i = +what.slice(1), a = S.arts[i]; if (!a) { sfx('no'); return; } gain = sellArt(a); if (KEEPERS[UI.stitle]) keeperReact(a); S.arts.splice(i, 1); if (typeof TASKS !== 'undefined') TASKS.ev('sell', { n: 1 }); }
  else { const id = what.slice(1); if (!(S.mats[id] > 0)) { sfx('no'); return; } gain = SELL_MAT[id]; S.mats[id]--; }
  S.coins += gain; sfx('coin'); UI.toast('+' + gain + ' coins', 'gold'); UI.refresh();
}
