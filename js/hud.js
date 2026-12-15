'use strict';
// The HUD and its windows, from tools/src/UI.aseprite (cut by tools/ui_export.py into assets/ui/hud/): the level + coins box and the tip box at the top left,
// the clock at the top right, the column of square buttons at the bottom right (each opens a window), the round action buttons and the joystick.
// The boxes are drawn on little canvases at their own pixel size and shown at HUD.u screen pixels per art pixel (3, or 2 on a short screen), so every pixel is crisp.

// ---- level, XP and gems ------------------------------------------------------------------------------------------------------------------
const XP_NEED = L => Math.round(400 + 60 * Math.pow(L, 1.55));   // XP from level L to the next. (10 Dec, was 40 + 30 (L - 1): tuned with the playtest simulation for a player who keeps a x4-5 streak going: level 10 in about an hour, 20 in about 5, 30 in about 14, 40 in about 30)
function levelOf(xp) { let L = 1; xp = xp | 0; while (xp >= XP_NEED(L)) { xp -= XP_NEED(L); L++; } return { L, xp, need: XP_NEED(L) }; }
function gainXP(n) {   // (gems come only from the daily reward: js/daily.js)
  if (!(n > 0)) return; if (typeof xpBoost === 'function') n *= xpBoost();   // (the playtest boost and a wish's blessing: js/well.js)
  const a = levelOf(S.xp).L; S.xp = (S.xp | 0) + Math.round(n); const b = levelOf(S.xp).L;
  if (b > a) setTimeout(() => { sfx('level'); UI.toast('Level ' + b + '!', 'gold'); }, 900);
  if (typeof GATES_OPEN !== 'undefined' && GATES_OPEN && typeof zoneSplash === 'function') { let k = 0; for (const z of ZONES) if ((z.lvl | 0) > a && (z.lvl | 0) <= b) setTimeout(() => zoneSplash(z), 2600 + 4200 * k++); }   // (13 Dec) the gates stay open: reaching a zone's level is when its digging opens
  for (let L = a + 1; L <= b; L++) if (L % 5 === 0 && HUD.fbLevel) setTimeout(() => HUD.fbLevel(L), 5000);   // every 5 levels, the playtest asks how the last five went (13 Dec: also when a big reward jumps past one)   // (13 Dec) every 5 levels, the playtest asks how the last five went
  HUD.drawStats();
}
function findXP(res) {   // what a dig is worth: a little for digging, more for what comes up (rarer is more), a bonus for something new
  let n = 2 + (res.wild ? 0 : 1);
  if (res.kind === 'artifact') n += 6 + 6 * (ITEM[res.id].r | 0) + (res.isNew ? 10 : 0) + (res.pct >= 80 ? 4 : 0);
  else if (res.ex) n += 25;
  else if (res.kind === 'salvage') n += 1;
  return n;
}

const shortNum = n => n >= 100000 ? Math.floor(n / 1000) + 'k' : String(n | 0);
const HUD = { u: 3, el: {} };
const setTxt = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };   // (only touch what changed)
HUD.drawStats = function () {   // Lv and the XP bar on top, coins and gems below
  const e = HUD.el; if (!e.lv) return; const lv = levelOf(S.xp);
  setTxt(e.lv, 'Lv. ' + lv.L); e.xp.style.width = (100 * lv.xp / lv.need).toFixed(1) + '%'; setTxt(e.co, shortNum(S.coins)); setTxt(e.ge, shortNum(S.gems)); setTxt(e.ku, shortNum(S.kudos)); if (e.fr) setTxt(e.fr, shortNum(S.frag | 0));
  e.stats.title = `Level ${lv.L} (${lv.xp}/${lv.need} XP) · ${S.coins | 0} coins · ${S.gems | 0} gems · ${S.kudos | 0} kudos · ${S.frag | 0} bone fragments`;
};
HUD.drawClock = function () {   // the sun by day, the moon by night, and the time (12 hour)
  const e = HUD.el; if (!e.time) return; const hr = hourNow(), H = Math.floor(hr) % 24, day = H >= 6 && H < 19;
  setTxt(e.time, (H % 12 || 12) + ':' + String(Math.floor((hr % 1) * 60)).padStart(2, '0') + (H < 12 ? 'am' : 'pm'));
  const src = 'assets/ui/hud/' + (day ? 'ic_sun' : 'ic_moon') + '.png'; if (!e.sky.src.endsWith(src)) e.sky.src = src;
};
HUD.drawLogBadge = function () { const b = document.querySelector('#menu [data-act="hpanel:log"]'); if (b) b.classList.toggle('badge', !!(S.logNew && Object.keys(S.logNew).length)); };   // a "!" on the log button while there are new finds you haven't looked at
HUD.drawBag = function () {   // the bag button shows how full the bag is
  const e = HUD.el.bagn; if (!e) return; setTxt(e, bagUsed() + '/' + bagCap()); e.classList.toggle('full', bagUsed() >= bagCap());
};
HUD.chat = function (who, html, ment) {   // a chat line in the bottom left: small, over the world, gone in a few seconds (the find's name in its rarity's colour)
  let box = document.getElementById('chatfeed'); if (!box) { box = document.createElement('div'); box.id = 'chatfeed'; document.getElementById('hud').appendChild(box); }
  const d = document.createElement('div'); d.className = 'cl' + (ment ? ' ment' : ''); d.innerHTML = `<b>${esc(who)}</b> ${html}`; box.appendChild(d);
  setTimeout(() => d.classList.add('out'), 4000); setTimeout(() => d.remove(), 4600); while (box.children.length > 4) box.firstChild.remove();
};
HUD.tipFlash = function (t, secs) {   // a milestone tip: shows for a while whoever you are (a new dig site open...)
  HUD.tipFlashing = true; HUD.setTip(t); clearTimeout(HUD.tipFT); HUD.tipFT = setTimeout(() => { HUD.tipFlashing = false; HUD.setTip(''); UI.hintTxt = null; }, (secs || 7) * 1000);
};
HUD.setTip = function (t) {   // the tip box under the level box: what you can do right here (hidden when there is nothing)
  const el = HUD.el.tip; if (!el) return; el.querySelector('span').textContent = t || ''; el.classList.toggle('show', !!t);
};

// ---- building the HUD -------------------------------------------------------------------------------------------------------------------
const SIDE_BTNS = [['emoji', 'Emotes', 'sq_emoji'], ['com', 'Community', 'sq_com'], ['chat', 'Chat', 'sq_chat'], ['log', 'Collection log', 'sq_log'], ['bag', 'Bag', 'sq_bag'], ['set', 'Settings', 'sq_set']];
HUD.snapPx = v => { const d = window.devicePixelRatio || 1; return Math.round(v * d) / d; };   // a page position on a whole screen pixel
HUD.snap = function (el) {   // nudge a centred window onto whole screen pixels, so its pixel art lines up with the screen's
  if (!el) return; el.style.translate = ''; const r = el.getBoundingClientRect(), t = getComputedStyle(el).transform, m = t && t !== 'none' ? new DOMMatrix(t) : { m41: 0, m42: 0 }, x = r.left - m.m41, y = r.top - m.m42;   // (where it sits once its slide-in is over)
  el.style.translate = `${(HUD.snapPx(x) - x).toFixed(3)}px ${(HUD.snapPx(y) - y).toFixed(3)}px`;
};
const UI_FILES = ['emoji/e_wave.png','emoji/e_smile.png','emoji/e_laugh.png','emoji/e_party.png','emoji/e_grin.png','emoji/e_cry.png','emoji/e_thumbs.png','emoji/e_heart.png','shop/backpack.png','shop/coffee.png','shop/explorer_hat.png','shop/headlamp.png','shop/leather_boots.png','shop/leather_gloves.png','shop/lunchbox.png','shop/lunchpack.png','shop/thermos.png','shop/walking_boots.png','shop/work_gloves.png','bag/filter.png','bag/frame.png','bag/slot.png','bag/thin.png','bag/tip.png','clog/arrow_l.png','clog/arrow_r.png','clog/bg.png','clog/big.png','clog/close.png','clog/frame.png','clog/panel.png','clog/slot.png','clog/tab.png','clog/tab_on.png','clog/tiers.png','com/close.png','com/frame.png','com/panel.png','com/tab.png','com/tab_on.png','emoji/frame.png','emoji/slot.png','hud/box_pill.png','hud/box_rect.png','hud/box_semi.png','hud/btn_brush.png','hud/btn_dig.png','hud/btn_use.png','hud/cursor.png','hud/cursor3.png','hud/cursor_dig3.png','hud/ic_gem.png','hud/ic_ach.png','hud/ic_gold.png','hud/ic_kudos.png','hud/ic_moon.png','hud/ic_sun.png','hud/ic_tip.png','hud/joy_knob.png','hud/joy_ring.png','hud/sq_bag.png','hud/sq_chat.png','hud/sq_com.png','hud/sq_emoji.png','hud/sq_log.png','hud/sq_set.png','hud/xp_frame.png','shop/close.png','shop/frame.png','shop/panel.png','shop/pill.png','shop/slot.png','shop/tab.png','shop/tab_on.png'];   // every window's art (assets/ui/...): loaded and decoded at the start, so a window shows complete the first time it opens
HUD.preload = function () {
  // every UI picture, loaded and kept decoded from the start: the list in assets/ui/files.json (written from the folder: tools/ui_list.py, server.py), every picture the
  // stylesheet uses, and the list below in case the file is missing. Kept on screen, a pixel each and all but invisible: phone browsers throw away pictures nothing
  // is showing, and a window opened later would then put itself together piece by piece
  const wd = document.createElement('div'); wd.id = 'uiwarm'; wd.setAttribute('aria-hidden', 'true'); document.body.appendChild(wd); HUD.imgs = []; const seen = new Set();
  const add = u => { const url = new URL(u, location.href).href; if (seen.has(url)) return; seen.add(url); const im = new Image(); im.alt = ''; im.src = url; if (im.decode) im.decode().catch(() => {}); HUD.imgs.push(im); wd.appendChild(im); };
  UI_FILES.forEach(f => add('assets/ui/' + f));
  try { for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch (e) { continue; } for (const r of rules) { const t = r.cssText || ''; for (const m of t.matchAll(/url\("?([^")]+\.png)"?\)/g)) add(new URL(m[1], sh.href || location.href).href); } } } catch (e) { }
  fetch('assets/ui/files.json').then(r => r.ok ? r.json() : []).then(l => l.forEach(f => add('assets/ui/' + f))).catch(() => {});
  const actWarm = () => { if (!ASSET.img || !ASSET.img.btn_dig) { setTimeout(actWarm, 300); return; } for (const n of ['rdig', 'rbrush', 'ruse']) { const im = new Image(); im.alt = ''; im.src = ACT_PNG(n); if (im.decode) im.decode().catch(() => {}); wd.appendChild(im); } }; actWarm();   // (the action button's three pictures too: dig, brush, use)
  const warm = () => { const list = ALL_ART.slice(); let k = 0; const step = dl => { while (k < list.length && (!dl || dl.timeRemaining() > 2)) { const it = list[k++]; try { clogPic(it.id, bestTier(it.id), 12); } catch (e) { } } if (k < list.length) idle(step); }; idle(step); };   // the log's item pictures, a few at a time when the game is idle
  const idle = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 500 }) : setTimeout(() => f(null), 50)); setTimeout(warm, 2500);
};
const UI_SCALES = [0.7, 0.8, 0.9, 1, 1.15, 1.3, 1.5];   // Settings, Game: UI size (the slider snaps to these)
const uiStep = () => clamp(S.uiStep == null ? 3 : S.uiStep | 0, 0, UI_SCALES.length - 1);
HUD.ins = () => {   // the edges the phone keeps clear (a notch, the island, a home-screen app's clock and wifi): [top, right, bottom, left] in page pixels
  if (!document.body) return [0, 0, 0, 0];
  const pr = document.getElementById('insets') || document.body.appendChild(Object.assign(document.createElement('i'), { id: 'insets', style: 'position:fixed;visibility:hidden;pointer-events:none;padding:var(--sat) var(--sar) var(--sab) var(--sal)' }));
  const cs = getComputedStyle(pr); return ['Top', 'Right', 'Bottom', 'Left'].map(k => parseFloat(cs['padding' + k]) || 0);
};
HUD.vw = () => { const i = HUD.ins(); return Math.min(innerWidth, document.documentElement.clientWidth || innerWidth, window.visualViewport ? visualViewport.width : innerWidth) - i[1] - i[3]; };   // the width you can actually see (Safari's side bar can take some), inside the edges the phone keeps clear
HUD.ww = () => HUD.vw() - (HUD.mres || 0);   // (13 Dec) the width a window may use: the side buttons' column kept clear
HUD.vh = () => { const i = HUD.ins(); return Math.min(innerHeight, window.visualViewport ? visualViewport.height : innerHeight) - i[0] - i[2]; };
HUD.fit = function () {
  if (typeof KB !== 'undefined' && KB.live) return;   // (the phone keyboard is up: the HUD and the windows keep their size while you type: js/kb.js)
  const vw = HUD.vw(), vh = HUD.vh();
  HUD.u = Math.min((Math.min(vw, vh) < 520 ? 2 : 3) * UI_SCALES[uiStep()], (vw - 24) / 128);   // (never so big that the narrowest window, 128 art pixels, can't fit across the screen)
  const dpr = window.devicePixelRatio || 1; HUD.px = Math.max(1, Math.round(Math.min(HUD.u, 4) * dpr)) / dpr; while (HUD.px * 128 > vw - 24 && HUD.px * dpr > 1) HUD.px -= 1 / dpr;   // (rounding up must not push it over; and never past 4 page pixels an art pixel, however big the screen)   // one art pixel = a whole number of screen pixels (on a 2.625x phone, 2 page pixels would be 5.25 screen pixels and thin borders would drop out)
  const put = () => {
    document.documentElement.style.setProperty('--ui', HUD.px + 'px');
    document.documentElement.style.setProperty('--sb', Math.max(1, Math.round(HUD.px * 1.25 * dpr)) / dpr + 'px');   // the side buttons: a quarter bigger
    document.documentElement.style.setProperty('--th', Math.max(1, Math.round(HUD.px * 0.75 * dpr)) / dpr + 'px');   // the pointing hand: a little smaller than the rest
    document.documentElement.style.setProperty('--ab', Math.max(1, Math.round(HUD.px * 1.5 * dpr)) / dpr + 'px');   // the action button: half as big again, still on whole screen pixels
  };
  put();
  {   // the right-hand column (the map and the side buttons) must fit the screen's height: a short or landscape screen, or a big UI size, shrinks it until it does
    const mini = document.getElementById('hmini'), menu = document.getElementById('menu'), H = innerHeight;
    // the side buttons into the corner the phone keeps clear on one side only (a home-screen web app whose clock and wifi sit down the right edge: the
    // edge below them is free). A notch or island sits on both sides alike and keeps them clear of it; so do the clock and wifi when the buttons reach up past a third
    const [, sr, , sl] = HUD.ins(), root = document.documentElement.style;
    root.setProperty('--sarm', (sr > sl + 20 ? 0 : sr) + 'px'); root.setProperty('--salm', (sl > sr + 20 ? 0 : sl) + 'px');
    const over = () => { if (!mini || !menu || !menu.children.length) return false; const a = (typeof MINI !== 'undefined' && MINI.open ? mini.querySelector('.mrow') || mini : mini).getBoundingClientRect(), m = menu.getBoundingClientRect(); return m.top < a.bottom + 4 || m.bottom > H || m.top < 0; };   // (open, the map moves aside instead: MINI.place)
    for (let k = 0; k < 12 && HUD.px * dpr > 1 && over(); k++) { HUD.px -= 1 / dpr; put(); }
    if (menu && menu.getBoundingClientRect().top < H * 0.3) { root.setProperty('--sarm', sr + 'px'); root.setProperty('--salm', sl + 'px'); }
    if (typeof MINI !== 'undefined' && MINI.place) MINI.place();
  }
  const mres = (() => { const m = document.getElementById('menu'); if (!m || !m.children.length) return 0; const r = m.getBoundingClientRect(); return r.width ? Math.ceil(innerWidth - r.left + 6) : 0; })();   /* (13 Dec) the side buttons' column, kept clear: the windows open beside it, not under it */
  document.documentElement.style.setProperty('--mres', mres + 'px'); HUD.mres = Math.max(0, mres - HUD.ins()[1]) + 2; const ww = Math.max(128, vw - HUD.mres - 8);
  { const want = Math.min(ww / 128, (vh - 24) / 172, 4.5) * UI_SCALES[uiStep()]; HUD.wpx = Math.max(1, Math.floor(Math.min(want, ww / 128, (vh - 24) / 150) * dpr) / dpr); HUD.wu = HUD.wpx; }   // the menus: as big as the screen allows (a 128 art pixel window nearly fills a phone's width), on whole screen pixels; never smaller than the HUD, never taller than the screen
  for (const v of ['--wu', '--bu', '--cu']) document.documentElement.style.setProperty(v, HUD.wpx + 'px');
};
HUD.init = function () {
  const tl = document.querySelector('#hud .tl'), tr = document.querySelector('#hud .tr');
  tl.insertAdjacentHTML('afterbegin', `<div id="hstats" class="hbox show"><div class="r"><b id="hlv"></b><div class="xpb"><i id="hxp"></i></div></div>
    <div class="r"><img src="assets/ui/hud/ic_gold.png" alt=""><span id="hco"></span><img src="assets/ui/hud/ic_gem.png" alt=""><span id="hge"></span><img src="assets/ui/hud/ic_kudos.png" alt=""><span id="hku"></span><img src="assets/ui/hud/ic_frag.png" alt=""><span id="hfr"></span></div></div>
    <div id="htip" class="hbox"><img src="assets/ui/hud/ic_tip.png" alt=""><span></span></div><div id="pops"></div>`);
  tr.insertAdjacentHTML('afterbegin', '<div id="hmini" class="hbox show" role="button" tabindex="0" aria-label="Map" title="Tap for the map"><div class="mrow"><span class="mt"><img id="hsky" alt=""><b id="htime"></b></span><span id="hon" title="Players online"><i></i><b></b></span><span class="mchev"></span></div><canvas id="hmap"></canvas></div><div id="buffs"></div>');   // the minimap, with the time and who's online under it (js/minimap.js)
  { const m = $('#menu'); if (m && m.parentElement !== document.body) document.body.appendChild(m); }   /* (12 Dec) the side buttons sit above an open window, so you can go straight from one menu to another */
  $('#menu').innerHTML = SIDE_BTNS.map(([k, n, img]) => `<button class="sq" data-act="hpanel:${k}" aria-label="${n}" title="${n}"><img src="assets/ui/hud/${img}.png" alt="">${k === 'bag' ? '<span id="hbagn" class="cnt"></span>' : ''}</button>`).join('');
  if (typeof MINI !== 'undefined') MINI.init();
  HUD.el = { stats: $('#hstats'), lv: $('#hlv'), xp: $('#hxp'), co: $('#hco'), ge: $('#hge'), ku: $('#hku'), fr: $('#hfr'), time: $('#htime'), sky: $('#hsky'), tip: $('#htip'), bagn: $('#hbagn') };
  if (typeof museumObjs === 'function') setTimeout(museumObjs, 1500);
  HUD.preload();   // (load the museum's layout early: the community window draws its exhibits from it)
  addEventListener('orientationchange', () => [300, 900].forEach(t => setTimeout(() => { HUD.fit(); if (UI.isOpen && WIN.redraw) WIN.redraw(); }, t)));   // (a phone turning: Safari's sizes settle a little after the turn, so the HUD and an open window fit again then)
  HUD.fit(); if (window.visualViewport) visualViewport.addEventListener('resize', () => { if (typeof KB !== 'undefined' && KB.live) return; HUD.fit(); if (UI.isOpen && WIN.redraw) WIN.redraw(); }); addEventListener('resize', () => { HUD.fit(); if (UI.cur === 'hlog') HUD.p_log(); if (UI.cur === 'hcom') HUD.p_com(); }); HUD.drawStats(); HUD.drawClock(); HUD.drawBag(); HUD.drawLogBadge(); setInterval(HUD.drawClock, 15000);
};

// ---- the windows ----------------------------------------------------------------------------------------------------------------------
// Every window has the same layout (like the market stall in the game that inspired this): the title and your coins along the top with the close button,
// a row of tabs, then a page of rows (a framed picture, a name with a line under it, a button or a note on the right) and arrows for more pages.
const WIN = { page: {} };
WIN.per = (rh, chrome) => { const u = HUD.wu || 3, h = Math.min(172 * u, innerHeight - 24); return Math.max(3, Math.floor((h - chrome * u) / (rh * u))); };   // rows that fit on a page
WIN.row = r => `<div class="wrow${r.cls ? ' ' + r.cls : ''}"${r.act ? ` data-act="${r.act}"` : ''}>${r.noslot ? '' : `<div class="wslot">${r.icon || ''}</div>`}<div class="wtx"><b>${r.name}</b>${r.sub ? `<small>${r.sub}</small>` : ''}</div>`
  + (r.btn ? `<button${r.btn.id ? ` id="${r.btn.id}"` : ''} class="wbtn${r.btn.dis ? ' dis' : ''}${r.btn.cls ? ' ' + r.btn.cls : ''}"${r.btn.dis ? '' : ` data-act="${r.btn.act}"`}>${r.btn.label}</button>` : r.right != null ? `<span class="wr">${r.right}</span>` : '') + '</div>';
WIN.html = function (o) {
  const top = `<div class="wh"><b>${o.title}</b>${o.coins ? `<span class="wc"><img src="assets/ui/hud/ic_gold.png" alt="">${S.coins | 0}</span>` : ''}${o.note ? `<span class="wc">${o.note}</span>` : ''}<button class="wx" data-act="close" aria-label="Close">✕</button></div>`;
  const tabs = o.tabs ? `<div class="wtabs">${o.tabs.map(([id, l]) => `<button class="wtab${id === o.tab ? ' on' : ''}" data-act="${o.tabAct}:${id}">${l}</button>`).join('')}</div>` : '';
  let body = o.body || '';
  if (o.rows) {
    const per = WIN.per(o.rows.length && o.rows.every(r => r.noslot) ? 15 : 22, 22 + (o.tabs ? 12 : 0) + (o.foot ? 12 : 0) + 12), pk = o.key + '/' + (o.tab || ''), n = Math.max(1, Math.ceil(o.rows.length / per)), pg = WIN.page[pk] = clamp(WIN.page[pk] | 0, 0, n - 1);
    body = `<div class="wlist">${o.rows.length ? o.rows.slice(pg * per, pg * per + per).map(WIN.row).join('') : `<p class="wempty">${o.empty || 'Nothing here yet.'}</p>`}</div>`
      + (n > 1 ? `<div class="wpg"><button class="wbtn sm${pg ? '' : ' dis'}"${pg ? ` data-act="wpg:${pk}:-1"` : ''}>&lsaquo;</button><span>${pg + 1}/${n}</span><button class="wbtn sm${pg < n - 1 ? '' : ' dis'}"${pg < n - 1 ? ` data-act="wpg:${pk}:1"` : ''}>&rsaquo;</button></div>` : '');
  }
  return top + tabs + `<div class="wbody">${body}</div>` + (o.foot ? `<div class="wfoot">${o.foot}</div>` : '');
};
WIN.open = function (type, o, redraw) { WIN.redraw = redraw; UI.open(type, WIN.html(o)); const sh = document.querySelector('#modal .sheet'); if (sh) sh.classList.add('win'); };

const HP = { tab: 'all', detail: null, tier: 0, btab: 'items' };
const pic = (c, key, cls) => `<img class="${cls || 'pic'}" src="${dataURL(c, key)}" alt="">`;
function logPic(id, tier, big) {   // a find's picture: the slot picture in a row, the full art on the card
  const it = ITEM[id] || {};
  if (big) { const src = (hasTiers(id) && tierPic(id, tier)) || (it.art && artPic(it.art)); if (src) return pic(src, 'big' + id + '#' + tier, 'pic big'); }
  if (it.art) { const s = slotIcon(id, tier); if (s) return pic(s, 'si' + id + '#' + (tier | 0)); }
  return pic(itemIcon(id, tier), 'i' + id + '#' + (tier | 0));
}
const nameOf = a => (a.tier > 1 ? tierName(a.id, a.tier) + ' ' : '') + ITEM[a.id].name;
const LOG_TABS = ART_CATS.map(c => [c[0], c[1].replace(' & Arts', '')]).concat([['exhibit', 'Exhibits']]);
const logList = tab => tab === 'exhibit' ? EXHIBITS : ALL_ART.filter(a => a.cat === tab);
HUD.panel = function (k) { if (k === 'chat') { if (UI.isOpen) UI.close(); HUD.emojiPop(false); CHAT.barToggle(); return; }   // (14 Dec) chat is a bar at the top now (js/chat.js), not a window
  if (k === 'emoji') { if (UI.isOpen) UI.close(); HUD.emojiPop(); sfx('pop'); return; } HUD.emojiPop(false); const f = HUD['p_' + k]; if (!f) return; if (UI.cur === 'h' + k) { UI.close(); return; } if (UI.isOpen) UI.close(); f(); sfx('pop'); };   // (its button again closes it)
// The collection log: its own window, drawn in tools/src/Clog.aseprite (tools/clog_export.py): the title, tabs (all, then each dig site), a page of 15 slots,
// the page arrows, the big picture of the chosen find with its three tiers under it, and what is known about it beside and below. Positions are in its art pixels.
const CLOG_TABS = [['all', 'All'], ['meadow', 'Meadow'], ['hillside', 'Hillside'], ['deep', 'Deep']];   // (the achievements: their own trophy button in the title row, not a tab)
const cp = (x, y, w, h) => `left:calc(var(--cu)*${x});top:calc(var(--cu)*${y});width:calc(var(--cu)*${w});height:calc(var(--cu)*${h})`;
const bestOdds = r => { let b = 1; for (let t = 2; t <= 3; t++) if ((ART_W[t][r] / ART_W[t].reduce((a, v) => a + v, 0)) > (ART_W[b][r] / ART_W[b].reduce((a, v) => a + v, 0))) b = t; return SITES.find(z => z.tier === b); };   // the site where a rarity turns up most often
function clogPic(id, tier, n) {   // a find's picture filling an n x n box (a pixel clear of the slot's edge): small art is blown up by whole steps, big art shrunk with crisp edges; pale art gets a soft outline so it shows on the cream
  const tk = hasTiers(id) ? clamp(tier | 0 || 1, 1, 3) : 0, ck = 'cl' + n + id + '#' + tk; let c = iconCache[ck];
  if (!c) {
    const it = ITEM[id] || {}, src0 = (tk && tierPic(id, tk)) || (it.art && artPic(it.art)) || itemIcon(id, tier), N = n * 2, s0 = mk(src0.width, src0.height); s0.g.drawImage(src0, 0, 0);
    const bb = (() => { const d = s0.g.getImageData(0, 0, s0.width, s0.height).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, L = 0, cnt = 0; for (let y = 0; y < s0.height; y++) for (let x = 0; x < s0.width; x++) { const q = (y * s0.width + x) * 4; if (d[q + 3] > 40) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); L += 0.3 * d[q] + 0.59 * d[q + 1] + 0.11 * d[q + 2]; cnt++; } } return { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1, pale: cnt && L / cnt > 170 }; })();   // (fit what is drawn, not the empty edges)
    const pad = bb.pale ? 2 : 0, room = N - pad, k = Math.min(room / bb.w, room / bb.h), up = k >= 1, sc = up ? Math.min(4, Math.floor(k)) : k,   // (blown up at most to 2 art pixels per pixel, so tiny finds don't turn into blocks)
      w = Math.max(1, Math.round(bb.w * sc)), h = Math.max(1, Math.round(bb.h * sc));
    c = mk(N, N); c.g.imageSmoothingEnabled = !up; c.g.imageSmoothingQuality = 'high'; c.g.drawImage(s0, bb.x0, bb.y0, bb.w, bb.h, Math.floor((N - w) / 2), Math.floor((N - h) / 2), w, h);
    const d = c.g.getImageData(0, 0, N, N), P = d.data; if (!up) for (let q = 3; q < P.length; q += 4) P[q] = P[q] > 110 ? 255 : 0;
    if (bb.pale) { const A = new Uint8Array(N * N); for (let q = 0; q < N * N; q++) A[q] = P[q * 4 + 3] > 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = y * N + x; if (A[q]) continue; if ((x > 0 && A[q - 1]) || (x < N - 1 && A[q + 1]) || (y > 0 && A[q - N]) || (y < N - 1 && A[q + N])) { P[q * 4] = 118; P[q * 4 + 1] = 88; P[q * 4 + 2] = 70; P[q * 4 + 3] = 255; } } }   // (a soft brown edge round pale finds, like the bone flute)
    c.g.putImageData(d, 0, 0); iconCache[ck] = c;
  }
  return `<img class="pic" src="${dataURL(c, ck)}" alt="" style="width:calc(var(--cu)*${n});height:calc(var(--cu)*${n})">`;
}
const logDone = id => hasTiers(id) ? [1, 2, 3].every(t => tierRec(id, t)) : found(id);   // every tier found (or found at all, for a find without tiers): it goes green in the log
HUD.clogSize = function () {   // the collection log fills most of the screen at the menus' pixel size: the grid takes as many 16 px slots as fit there (at least 6 x 3), and the panel and window are sized to the grid, so the margin round the slots is the same on every side
  const u = HUD.wpx, aw = Math.floor(Math.max(HUD.ww() * 0.92, 128 * u) / u), ah = Math.floor(Math.max(HUD.vh() * 0.8, 155 * u) / u);
  const cols = clamp(Math.floor((Math.min(aw, Math.floor((HUD.ww() - 24) / u)) - 14 - 8 + 2) / 18), 6, 10), rows = clamp(Math.floor((Math.min(ah, Math.floor((HUD.vh() - 8) / u)) - 95 - 8 + 2) / 18) - 1, 3, 13);   // (a row fewer than fits: room for the Achievements bar along the bottom)
  const pw = cols * 18 - 2 + 8, ph = rows * 18 - 2 + 8; return { cols, rows, pw, ph, W: pw + 14, H: 30 + ph + 65 + 14 };
};
HUD.p_log = function () {
  const all = ALL_ART, got = all.filter(i => found(i.id)).length;
  const list = HP.tab === 'all' || !CLOG_TABS.some(t => t[0] === HP.tab) ? (HP.tab = 'all', all) : all.filter(i => S.col[i.id] && S.col[i.id].at && S.col[i.id].at[HP.tab]);
  const { W, H, cols, rows, pw, ph } = HUD.clogSize(), PB = H - 79;   // (the bottom 14: the Achievements bar, as wide as the frame above it)   // the window fills the screen: the grid takes the room left above the fixed bottom part (picture, tiers, details)
  const gx = 7 + 4, gy = 30 + 4, slotAt = k => cp(gx + (k % cols) * 18, gy + Math.floor(k / cols) * 18, 16, 16);
  const per = cols * rows, n = Math.max(1, Math.ceil(list.length / per)), pk = 'clog/' + HP.tab, pg = WIN.page[pk] = clamp(WIN.page[pk] | 0, 0, n - 1);
  if (!HP.detail || !ITEM[HP.detail]) HP.detail = (list[0] || all[0]).id;
  let h = `<b class="ct" style="${cp(6, 4, W - 52, 12)}">Collection Log</b><span class="ccount" title="Finds logged" style="${cp(W - 46, 4, 27, 12)}">${got}/${all.length}</span><button class="cx" data-act="close" aria-label="Close" style="${cp(W - 16, 4, 12, 12)}"></button><i class="cpanel" style="${cp(7, 30, pw, ph)}"></i><button class="spill wide" data-act="hlogach" style="${cp(7, H - 15, pw, 11)}">Achievements ›</button>`;
  const tw = Math.floor((W - 18 - (CLOG_TABS.length - 1)) / CLOG_TABS.length);
  CLOG_TABS.forEach(([id, l], k) => { h += `<button class="ctab${id === HP.tab ? ' on' : ''}${tw < 27 ? ' sm' : ''}" data-act="hlogtab:${id}" style="${cp(11 + k * (tw + 1), 21, tw, 9)}">${l}</button>`; });
  list.slice(pg * per, pg * per + per).forEach((i, k) => { const ok = found(i.id), show = ok || LOG_REVEAL;
    h += `<button class="cslot${i.id === HP.detail ? ' on' : ''}${show ? '' : ' dim'}${ok && logDone(i.id) ? ' done' : ''}${S.logNew && S.logNew[i.id] ? ' new' : ''}" data-act="hlogsel:${i.id}" title="${show ? esc(i.name) : '???'}" style="${slotAt(k)}">${clogPic(i.id, bestTier(i.id), 12)}</button>`; });
  for (let k = list.slice(pg * per, pg * per + per).length; k < per; k++) h += `<span class="cslot empty" style="${slotAt(k)}"></span>`;   // (the rest of the page: empty slots)
  if (!list.length) h += `<p class="cempty" style="${cp(12, 30 + Math.floor(ph / 2) - 10, pw - 10, 20)}">Nothing found at ${esc((SITES.find(z => z.id === HP.tab) || {}).n || 'this site')} yet</p>`;
  h += `<button class="carr${pg ? '' : ' off'}" ${pg ? `data-act="wpg:${pk}:-1"` : ''} style="${cp(W - 45, PB + 2, 10, 9)}"><img src="assets/ui/clog/arrow_l.png" alt=""></button><span class="cpg" style="${cp(W - 34, PB + 2, 16, 9)}">${pg + 1}/${n}</span><button class="carr${pg < n - 1 ? '' : ' off'}" ${pg < n - 1 ? `data-act="wpg:${pk}:1"` : ''} style="${cp(W - 17, PB + 2, 10, 9)}"><img src="assets/ui/clog/arrow_r.png" alt=""></button>`;
  const it = ITEM[HP.detail], ok = found(it.id), show = ok || LOG_REVEAL, rar = it.r != null ? RAR[it.r] : null, tiered = hasTiers(it.id), t = tiered ? (HP.tier || bestTier(it.id)) : 1, c = S.col[it.id], rec = tiered ? tierRec(it.id, t) : c;
  h += `<i class="cbigf" style="${cp(7, PB + 10, 36, 36)}"></i><i class="ctiersf" style="${cp(5, PB + 48, 40, 12)}"></i><div class="cbig${show ? '' : ' dim'}" style="${cp(8, PB + 11, 34, 34)}">${clogPic(it.id, t, 32)}</div>`;
  [1, 2, 3].forEach((q, k) => { if (tiered || q === 1) h += `<button class="ctier${q === t ? ' on' : ''}${tierRec(it.id, q) ? ' got' : ''}${logDone(it.id) ? ' done' : ''}${tierRec(it.id, q) || LOG_REVEAL ? '' : ' dim'}" ${tiered ? `data-act="hlogtier:${q}"` : ''} style="${cp(5 + k * 14, PB + 48, 12, 12)}">${clogPic(it.id, q, 8)}</button>`; });
  const at = c && c.at ? Object.keys(c.at).sort((a, b) => c.at[b] - c.at[a]).map(k => (SITES.find(z => z.id === k) || {}).n).filter(Boolean) : [];
  const worth = it.ex ? null : sellArt({ id: it.id, tier: t, pct: rec ? rec.best : 60 }), on = S.donP && S.donP[it.id] != null;
  if (rec) h += `<button class="cshow" data-act="hshow:${it.id}:${t}" style="${cp(W - 38, H - 29, 32, 11)}">Show off</button>`;   // (hold it up over your head, and say so in chat)
  h += `<b class="cn" style="${cp(7, PB, W - 54, 9)};color:${rar && show ? `color-mix(in srgb,${rar.c} 35%,#3a2a1e)` : '#3a2a1e'}">${show ? esc(tiered && tierName(it.id, t) ? tierName(it.id, t) + ' ' + it.name : it.name) : '???'}</b>`;
  const lines = [
    `<span class="cst">${logDone(it.id) ? 'Complete!' : tiered ? [1, 2, 3].filter(q => tierRec(it.id, q)).length + ' of 3 tiers found' : ''}</span>`,
    `<span>${rar ? rar.n : ''}${it.ex ? ' · Exhibit: ' + esc(it.set) : it.cat ? ' · ' + esc(CAT_NAME[it.cat]) : ''}</span>`,
    `<span>${rec ? `Best <b>${it.ex ? 'found' : rec.best + '%'}</b> · found ${rec.n}` : 'Not found yet'}</span>`,
    worth != null ? `<span>Worth about <b>${worth}g</b></span>` : `<span>For the ${esc(it.set)} exhibit</span>`,
    `<span>${it.ex ? (z => z ? 'Turns up in the ' + esc(z.n) : '')(ZONES.find(q => ZONE_EXHIBIT[q.id] === it.set)) : at.length ? 'Found in ' + esc(at.slice(0, 2).join(', ')) : 'Turns up most at ' + esc(bestOdds(it.r | 0).n)}</span>`,
    `<span>${on ? `On show (${S.donP[it.id]}%)` : 'Not in the museum yet'}</span>`];
  h += `<div class="cinfo" style="${cp(47, PB + 11, W - 52, 36)}">${lines.join('')}</div><p class="cex" style="${cp(47, PB + 47, W - 51 - (rec ? 35 : 0), H - PB - 65)}">${show ? esc(it.desc || '') : ''}</p>`;
  const fresh = UI.cur !== 'hlog', lk = pk + ':' + pg;
  UI.open('hlog', h); if (!fresh && HP.logKey !== lk) document.querySelectorAll('#modal .cslot.new').forEach(e => { e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; });   // (the new finds' ring brightens once more when you turn to another page or tab, not when you just pick a find)
  HP.logKey = lk; const sh = document.querySelector('#modal .sheet'); if (sh) { sh.classList.remove('win'); sh.classList.add('clog'); sh.style.width = `calc(var(--cu)*${W})`; sh.style.height = `calc(var(--cu)*${H})`; } WIN.redraw = HUD.p_log;
};
// The backpack: a small panel at the top right, drawn in tools/src/Backpack.aseprite (tools/bag_export.py). Five slots to a row, the panel sized to the slots
// (so the margin round them is the same on every side), more rows as the bag grows. Tap a find and the dropdown under the panel's corner shows it big, with a few words.
const bp = (x, y, w, h) => `left:calc(var(--bu)*${x});top:calc(var(--bu)*${y});width:calc(var(--bu)*${w});height:calc(var(--bu)*${h})`;
const BAG_SORTS = [['date', 'Newest', 'Oldest'], ['rare', 'Rarest', 'Commonest'], ['pct', 'Most intact', 'Least intact']];   // each sort, its first way and the other
HUD.p_bag = function () {
  const cap = bagCap(), cols = Math.min(5, Math.max(cap, 1)), rows = Math.ceil(cap / 5), chin = !S.arts.length ? 'Empty. Go dig!' : !S.bagTip ? 'Tap a find for details' : '', W = Math.max(cols * 18 + 8, 65), H = rows * 18 + 18 + (chin ? 9 : 0),   // (a line under the slots while the bag is empty, or until you have tapped a find once)
        sx = 5 + Math.floor((W - (cols * 18 + 8)) / 2);   // (never narrower than the dropdown under it: a small bag's slots sit in the middle)
  const srt = HP.bsort || (HP.bsort = { k: 'date', d: 1 }), key = { date: a => S.arts.indexOf(a), rare: a => ((ITEM[a.id].r | 0) * 3 + ((a.tier | 0) || 1)) * 1000 + a.pct, pct: a => a.pct }[srt.k];
  const items = S.arts.slice().sort((a, b) => (key(b) - key(a)) * srt.d);   // (d = 1: newest / rarest / most intact first)
  if (HP.bsel && !S.arts.includes(HP.bsel)) HP.bsel = null;
  let h = `<b class="bt" style="${bp(5, 4, W - 32, 9)}">Backpack</b><button class="bf${HP.bmenu ? ' on' : ''}" data-act="hbagmenu" aria-label="Sort" style="${bp(W - 25, 5, 7, 7)}"></button><span class="bc${bagUsed() >= cap ? ' full' : ''}" style="${bp(W - 17, 4, 12, 9)}">${bagUsed()}/${cap}</span>`;
  for (let k = 0; k < rows * cols; k++) {
    const x = sx + (k % cols) * 18, y = 15 + Math.floor(k / cols) * 18;
    if (k >= cap) continue; const a = items[k];
    if (!a) { h += `<span class="bs" style="${bp(x, y, 16, 16)}"></span>`; continue; }
    const st = donState(a); h += `<button class="bs${a === HP.bsel ? ' on' : ''}${st !== 'have' ? ' want' : ''}" data-act="hbagsel:${S.arts.indexOf(a)}" title="${esc(nameOf(a))}" style="${bp(x, y, 16, 16)}">${clogPic(a.id, a.tier, 12).replace(/var\(--cu\)/g, 'var(--bu)')}<i>${a.pct}</i></button>`;
  }
  if (chin) h += `<span class="be" style="${bp(5, rows * 18 + 15, W - 10, 7)}">${chin}</span>`;
  if (HP.bmenu) h += `<div class="bmenu" style="left:calc(var(--bu)*${W - 60});top:calc(var(--bu)*14);width:calc(var(--bu)*58)">${BAG_SORTS.map(([k, a, b]) => `<button class="${srt.k === k ? 'on' : ''}" data-act="hbagsort:${k}">${srt.k === k ? (srt.d > 0 ? a : b) + (srt.d > 0 ? ' ▾' : ' ▴') : a}</button>`).join('')}</div>`;
  if (HP.bsel) {   // the dropdown: the find big, its name over the box, a few words beside it
    const a = HP.bsel, it = ITEM[a.id], rar = RAR[it.r | 0], st = donState(a), tx = W - 65, ty = H + 1;   // (a pixel's gap under the panel)
    h += `<i class="btip" style="${bp(tx, ty, 65, 39)}"></i><div class="bbig" style="${bp(tx + 4, ty + 9, 26, 26)}">${clogPic(a.id, a.tier, 26).replace(/var\(--cu\)/g, 'var(--bu)')}</div>`
      + `<b class="bn" style="${bp(tx + 4, ty + 1, 58, 7)};color:color-mix(in srgb,${rar.c} 35%,#3a2a1e)">${esc(nameOf(a))}</b>`
      + `<div class="bi" style="${bp(tx + 34, ty + 9, 29, 27)}"><span>${rar.n}</span><span>${a.pct}% intact</span><span>${sellArt(a)}g</span>${st !== 'have' ? `<span class="w">${st === 'fresh' ? 'Museum wants' : 'Better copy'}</span>` : ''}</div>`;
  }
  UI.open('hbag', h); const sh = document.querySelector('#modal .sheet'); if (sh) { sh.classList.remove('win', 'clog'); sh.classList.add('bpk'); sh.style.width = `calc(var(--bu)*${W})`; sh.style.height = `calc(var(--bu)*${H})`; }
};
// The community window (tools/src/Community_page.aseprite): two tabs, Seasonal (the whole island's season exhibit, its progress bar, how you took part)
// and Permanent (the museum's four exhibits). Built from pieces like the collection log, about two thirds of the screen at the HUD's pixel size.
const SEASON = { name: 'The First Dig', pct: 0.05, ends: 'Ends with the season', desc: 'Everyone on the island digs toward one big exhibit. Donate your finds to fill the bar.' };   // (placeholder until seasons are real: the bar starts at 5%)
const BAR_EDGE = [[2, 'mmdd'], [2, 'mmd'], [1, 'mdd'], [1, 'mmmmd'], [1, 'mmmd'], [1, 'md'], [1, 'mdd'], [2, 'mmd'], [2, 'mmdd'], [2, 'mmdd'], [2, 'mmmmd'], [2, 'md'], [1, 'mmmd'], [1, 'mmd'], [0, 'mmmmmd']];   // the ragged front of the fill, row by row (from the file)
function comBar(w, pct, h = 17) {   // (13 Dec: h, the height: 17 as drawn, less for a slim one)   // the segmented bar at any width: rounded segments about 14 px each, red up to pct with its ragged front
  const ck = 'cbar' + w + 'x' + h + ':' + pct.toFixed(3); if (iconCache[ck]) return iconCache[ck];
  const c = mk(w, h), B = h - 1, g = c.g, n = Math.max(3, Math.round((w - 1) / 14)), b = k => Math.round(k * (w - 1) / n), O = '#764a44'.replace('#764a44', 'rgb(118,80,68)'), Lt = 'rgb(233,233,221)', C = { r: 'rgb(193,108,85)', m: 'rgb(180,90,65)', d: 'rgb(160,79,80)' };
  const fx = Math.round(1 + pct * (w - 2)), px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  for (let k = 0; k < n; k++) { const x0 = b(k), x1 = b(k + 1);
    for (let x = x0 + 2; x <= x1 - 2; x++) { px(x, 0, O); px(x, B, O); }
    px(x0 + 1, 1, O); px(x1 - 1, 1, O); px(x0 + 1, B - 1, O); px(x1 - 1, B - 1, O);
    for (let y = 2; y <= B - 2; y++) { px(x0, y, O); px(x1, y, O); }
    for (let y = 1; y <= B - 1; y++) for (let x = (y === 1 || y === B - 1) ? x0 + 2 : x0 + 1; x <= ((y === 1 || y === B - 1) ? x1 - 2 : x1 - 1); x++) px(x, y, x < fx ? C.r : Lt);
    if (k) { px(x0, 1, Lt); px(x0, B - 1, Lt); }
  }
  if (pct > 0.004 && pct < 0.996) for (let y = 1; y <= B - 1; y++) { const [o, t] = BAR_EDGE[Math.min(14, Math.floor((y - 1) * 15 / (B - 1)))], e = fx - 1 - o; for (let q = 0; q < t.length; q++) { const x = e - (t.length - 1 - q); if (x > 0 && x < w - 1) { const cur = g.getImageData(x, y, 1, 1).data; if (cur[0] !== 118) px(x, y, C[t[q]]); } } for (let x = e + 1; x < fx; x++) { const cur = g.getImageData(x, y, 1, 1).data; if (cur[0] !== 118) px(x, y, Lt); } }
  return iconCache[ck] = c;
}
HUD.comSize = function () { const u = HUD.wpx, vw = HUD.ww(), vh = HUD.vh(); return { W: clamp(Math.floor(vw * 0.92 / u), 128, Math.max(128, Math.min(200, Math.floor((vw - 24) / u)))), H: clamp(Math.floor(vh * 0.8 / u), 172, Math.max(172, Math.min(260, Math.floor((vh - 8) / u)))) }; };
HUD.p_com = function () {
  const { W, H: H0 } = HUD.comSize(), H = H0 - 24, tab = HP.ctab || (HP.ctab = 'season'), pw = W - 14, bw = W - 13, sel0 = clamp(HP.cex | 0, 0, EXHIBIT_SETS.length - 1), np0 = EXHIBITS.filter(e => e.set === EXHIBIT_SETS[sel0][0]).length,
    textH = tab === 'perm' ? 9 + Math.max(...EXHIBIT_SETS.map(([st]) => { const q = EXHIBITS.filter(e => e.set === st).length; return Math.ceil(q / (q > 3 ? 2 : 1)); })) * 4.6 : 0,   /* (room for the longest list, so the box keeps its size from exhibit to exhibit) */ PB = tab === 'perm' ? H - 9 - textH : H - 57, ph = tab === 'perm' ? PB - 30 : PB - 30;   // (Permanent: no bar; the exhibit's name and pieces go under its box, the four info lines under them)
  const piecesAll = EXHIBITS.length, piecesHave = EXHIBITS.filter(e => exFound(e.id)).length, nx = SITES.filter(z => z.kudos > (S.kudos | 0))[0], st = S.season || {};
  const pct = tab === 'season' ? SEASON.pct : piecesHave / Math.max(1, piecesAll);
  const tw = Math.min(48, Math.floor((W - 18 - 1) / 2));
  let h = `<b class="ct" style="${cp(6, 4, W - 52, 12)}">Community</b>${tab === 'perm' ? `<span class="ccount" style="${cp(W - 52, 4, 33, 12)}"><img class="sc" src="assets/ui/hud/ic_kudos.png" alt="">${S.kudos | 0}</span>` : ''}<button class="cx" data-act="close" aria-label="Close" style="${cp(W - 16, 4, 12, 12)}"></button>`
    + [['season', 'Seasonal'], ['perm', 'Permanent']].map(([id, l], k) => `<button class="ctab${id === tab ? ' on' : ''}" data-act="hcomtab:${id}" style="${cp(11 + k * (tw + 1), 21, tw, 9)}">${l}</button>`).join('')
    + `<i class="cpanel" style="${cp(7, 30, pw, ph)}"></i>`;
  if (tab === 'season') { const sp = SEASON.pic && SEASON.pic(SEASON.pct), dp = HUD.wpx * (window.devicePixelRatio || 1), k0 = sp ? Math.min((pw - 20) / sp.width, (ph - 44) / sp.height) : 0, ks = k0 * dp >= 1 ? Math.floor(k0 * dp) / dp : k0;   // the season exhibit's picture, as big as fits in whole screen pixels
    h += `<div class="cseas" style="${cp(11, 34, pw - 8, ph - 8)}">${sp && ks > 0 ? `<img class="cspic" src="${dataURL(sp, sp.key)}" alt="" style="width:calc(var(--cu)*${(sp.width * ks).toFixed(3)});height:calc(var(--cu)*${(sp.height * ks).toFixed(3)})">` : ''}<b>${esc(SEASON.name)}</b><span>${esc(SEASON.ends)}</span><p>${esc(SEASON.desc)}</p></div>`; }
  else {   // one exhibit at a time: the four as thumbnails down the right of the box (the chosen one taller), the chosen exhibit large beside them; its name and pieces under the box
    const n = EXHIBIT_SETS.length, gap = 3, tw = 22, tx = 7 + pw - 4 - tw, avail = ph - 8, hn = Math.min(tw, Math.floor((avail - gap * (n - 1)) / (n + 1))), hs = avail - gap * (n - 1) - hn * (n - 1), sel = HP.cex = sel0;
    const picOf = (set, st) => { const pieces = EXHIBITS.filter(e => e.set === set), p = exhibitPic(set); return p ? `<img class="pic" src="${dataURL(p, 'hx' + set + pieces.map(e => exFound(e.id) ? 1 : 0).join(''))}" alt=""${st ? ` style="${st}"` : ''}>` : ''; };
    let ty = 34; EXHIBIT_SETS.forEach(([set, label], k) => { const th = k === sel ? hs : hn, tp = exhibitPic(set), tk = tp ? Math.min((tw - 5) / tp.width, (th - 5) / tp.height) : 1;   // (each thumbnail's picture sized to sit inside its frame)
      h += `<button class="cthumb${k === sel ? ' on' : ''}" data-act="hcomex:${k}" aria-label="${esc(label)}" style="${cp(tx, ty, tw, th)}">${tp ? picOf(set, `width:calc(var(--cu)*${(tp.width * tk).toFixed(3)});height:calc(var(--cu)*${(tp.height * tk).toFixed(3)});max-width:none;max-height:none`) : ''}</button>`; ty += th + gap; });
    const [set, label] = EXHIBIT_SETS[sel], pieces = EXHIBITS.filter(e => e.set === set), have = pieces.filter(e => exFound(e.id)).length, lw = tx - 3 - 10, rest = q => q.replace(/^(Statue|Monument|Ritual) /i, '').replace(/Ceremonial /i, '');
    const bp = exhibitPic(set), k0 = bp ? Math.min((lw - 6) / bp.width, (avail - 6) / bp.height) : 1, dp = HUD.wpx * (window.devicePixelRatio || 1), ks = k0 * dp >= 1 ? Math.floor(k0 * dp) / dp : k0;   // (as big as fits, in steps of whole screen pixels so its pixels stay even)
    h += `<div class="cexh big" style="${cp(10, 34, lw, avail)}">${bp ? picOf(set, `width:calc(var(--cu)*${(bp.width * ks).toFixed(3)});height:calc(var(--cu)*${(bp.height * ks).toFixed(3)});max-width:none;max-height:none`) : ''}</div>`;
    const cols = pieces.length > 3 ? 2 : 1;
    h += `<div class="cexd" style="${cp(9, 30 + ph + 3, W - 18, textH)}"><b>${have === pieces.length ? esc(label.charAt(0) + label.slice(1).toLowerCase()) : '???'} <span class="cexn">${have} of ${pieces.length}</span></b><div class="cexl" style="grid-template-columns:repeat(${cols},1fr)">`
      + pieces.map(e => `<span class="${exFound(e.id) ? 'ok' : 'no'}">${exFound(e.id) ? '✓' : '·'} ${esc(rest(ITEM[e.id].name))}</span>`).join('') + `</div></div>`;
  }
  if (tab !== 'perm') h += `<img class="cbar" src="${dataURL(comBar(bw, pct), 'cbar' + bw + ':' + pct.toFixed(3))}" alt="" style="${cp(7, PB + 2, bw, 17)}">`;
  const lines = tab === 'season'
    ? [`<b>Season progress ${Math.round(SEASON.pct * 100)}%</b>`, `<span>Events attended: ${st.events | 0}</span>`, (typeof bigMine === 'function' ? `<span>Fragments you brought: ${bigMine()}</span>` : `<span>Your donations: ${st.dons | 0}</span>`), `<span>Kudos earned: ${st.kudos | 0}</span>`]
    : [`<b>Exhibit pieces ${piecesHave}/${piecesAll}</b>`, `<span>Your kudos: ${S.kudos | 0}</span>`, `<span>${nx ? `Next dig site: ${esc(nx.n)} at ${nx.kudos}` : 'Every dig site is open'}</span>`, `<span>Pieces turn up at any dig site</span>`];
  const iy = PB + 22; if (tab !== 'perm') h += `<div class="cinfo cominfo" style="${cp(9, iy, W - 18, H - iy - 4)}">${lines.join('')}</div>`;
  UI.open('hcom', h); const sh = document.querySelector('#modal .sheet'); if (sh) { sh.classList.remove('win', 'bpk'); sh.classList.add('clog', 'com'); sh.style.width = `calc(var(--cu)*${W})`; sh.style.height = `calc(var(--cu)*${H})`; } WIN.redraw = HUD.p_com;
};
// A plain window in the shop's pieces (frame, title, close box, tabs, the inner panel, rows with a pill button on the right), fitted to what it holds.
HUD.sheet = function (type, o) {
  const W = HUD.comSize().W, tabs = o.tabs || [], ty = 21, py = tabs.length ? 30 : 20, rp = 16, rows = o.rows || [];
  const ph = o.ph || Math.max(24, rows.length * rp + 5), H = py + ph + 7, tw = tabs.length ? Math.floor((W - 18 - (tabs.length - 1)) / tabs.length) : 0;
  let h = `<b class="ct" style="${cp(6, 4, W - 26, 12)}">${esc(o.title)}</b><button class="cx" data-act="close" aria-label="Close" style="${cp(W - 16, 4, 12, 12)}"></button>`
    + tabs.map(([id, l], k) => `<button class="ctab${id === o.tab ? ' on' : ''}${tw < 27 ? ' sm' : ''}" data-act="${o.tabAct}:${id}" style="${cp(11 + k * (tw + 1), ty, tw, 9)}">${l}</button>`).join('')
    + `<i class="cpanel" style="${cp(7, py, W - 14, ph)}"></i>`;
  rows.forEach((r, k) => { const y = py + 4 + k * rp, bw = r.range ? Math.min(70, W - 70) : r.btn ? r.btn.w || 27 : 0;
    h += `<div class="stx" style="${cp(12, y + 1, W - 26 - bw, 11)}"><b>${r.name}</b>${r.sub ? `<small${r.range ? ` id="${r.range.id}v"` : ''}>${r.sub}</small>` : ''}</div>`
      + (r.range ? `<input type="range" class="crange" id="${r.range.id}" min="0" max="${r.range.n - 1}" step="1" value="${r.range.v}" style="${cp(W - 12 - bw, y + 1, bw, 11)}">` : !r.btn ? '' : `<button class="spill wide${r.btn.cls ? ' ' + r.btn.cls : ''}${r.btn.dis ? ' dis' : ''}"${r.btn.id ? ` id="${r.btn.id}"` : ''} ${r.btn.dis ? '' : `data-act="${r.btn.act}"`} style="${cp(W - 12 - bw, y + 1, bw, 11)}">${r.btn.label}</button>`)
      + (k < rows.length - 1 ? `<i class="sline" style="${cp(12, y + 14, W - 24, 1)}"></i>` : ''); });
  if (o.body) h += o.body(W, py, ph);
  UI.open(type, h); const sh = document.querySelector('#modal .sheet'); if (sh) { sh.classList.remove('win', 'bpk', 'com'); sh.classList.add('clog', 'shop2', 'set2'); sh.style.width = `calc(var(--cu)*${W})`; sh.style.height = `calc(var(--cu)*${H})`; }
};
const CAM_NAMES = ['Zoomed in', 'Zoomed out'];
const SET_TABS = [['game', 'Game'], ['look', 'Graphics'], ['acct', 'Account'], ['data', 'Data'], ['fb', 'Feedback']];
// ---- playtest feedback: a few questions and the player's numbers, copied to send back (Settings > Feedback) ----
const FB_QUESTIONS = ['What did you do first, and was it clear what to do next once the walkthrough ended?', 'Did digging (and the catch bar) feel good? What was the best moment?', 'Were the finds exciting? Did you care how intact they were?',
  'Did the first upgrade come too fast, too slow, or about right? What did you want to buy next?', 'When (if ever) did it get boring?', 'What would make you come back tomorrow?', 'Anything confusing, broken or annoying?'].map((q, i) => (i + 1) + '. ' + q + '\n   ').join('\n');
function playStats() {
  const st = S.stats || {}, mins = Math.round((st.time || 0) / 60), lv = levelOf(S.xp).L, kinds = Object.keys(S.col || {}).filter(id => S.col[id].n > 0).length, don = Object.keys(S.don || {}).length;
  return [BUILD, 'Played: ' + mins + ' min over ' + (st.sessions | 0) + ' session' + ((st.sessions | 0) === 1 ? '' : 's') + ', level ' + lv,
    'Digs: ' + (st.digs | 0) + ' (' + (st.sdigs | 0) + ' in dig zones), finds: ' + (st.afound | 0) + ', 80%+ finds: ' + (st.great | 0) + ', different items: ' + kinds,
    'Tools: ' + mattock().n + ', ' + brush().n + ', bag upgrades: ' + (S.bag | 0), 'Museum: ' + don + ' donated, ' + (S.kudos | 0) + ' kudos, coins: ' + (S.infCoins ? (S.coinsReal | 0) : (S.coins | 0)) + ', walkthrough: ' + (S.tut >= 99 ? 'done' : 'step ' + S.tut),
    'Device: ' + (matchMedia('(pointer:coarse)').matches ? 'touch' : 'mouse') + ', ' + innerWidth + 'x' + innerHeight].join('\n');
}
// ---- the Discord: a small link in the corner, and a nudge now and then until the player has opened it ----
function openDiscord() { S.discord = 1; saveState(); window.open(DISCORD_URL, '_blank', 'noopener'); discordUI(); }
function discordUI() {   // (game.js calls this once the game starts) the round Discord button at the bottom left (tools/src/UI.aseprite, Discord btn: Option 1)
  let c = document.getElementById('dchip');
  if (!DISCORD_URL) { if (c) c.remove(); return; }
  if (!c) { c = document.createElement('button'); c.id = 'dchip'; c.title = 'Join the Discord'; c.setAttribute('aria-label', 'Join the Discord'); c.onclick = openDiscord; document.body.appendChild(c); document.body.classList.add('hasdc'); }
  if (!S.discord && !discordUI.shown) { discordUI.shown = 1; setTimeout(discordNudge, 150000); }   // once a session, two and a half minutes in, until you have joined
}
function discordNudge() {   // the "join the community" card: the game's cream box, its pill buttons
  if (S.discord || document.getElementById('dnudge')) return;
  if ((S.tut | 0) < 99 || UI.isOpen || (typeof A !== 'undefined' && A)) { setTimeout(discordNudge, 20000); return; }   // (not in the walkthrough, over a window or mid-dig: a little later)
  const el = document.createElement('div'); el.id = 'dnudge';
  el.innerHTML = '<i class="dic"></i><div class="dtx"><b>Join the community!</b><span>Share your finds, trade, and hear about updates first.</span><div class="dbt"><button class="dp go">Join the Discord</button><button class="dp later">Later</button></div></div>';
  const bye = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
  el.querySelector('.go').onclick = () => { openDiscord(); bye(); }; el.querySelector('.later').onclick = bye;
  document.body.appendChild(el); sfx('pop'); setTimeout(bye, 20000);
  {   // along the top between the boxes there when it fits (a wide screen), else under them
    const box = q => [...document.querySelectorAll(q)].filter(e => e.offsetParent).map(e => e.getBoundingClientRect()), L = box('#hud .tl > *'), R = box('#hud .tr > *'), w = el.getBoundingClientRect().width;
    const l = Math.max(0, ...L.map(r => r.right)), r = Math.min(innerWidth, ...R.map(q => q.left)), top = Math.min(...L.concat(R).map(q => q.top).concat([14]));
    if (r - l >= w + 24 && Math.abs((l + r) / 2 - innerWidth / 2) < (r - l - w) / 2) el.style.top = Math.round(top) + 'px';
    else el.style.top = Math.round(Math.max(0, ...L.concat(R).map(q => q.bottom)) + 8) + 'px';
  }
}
function bugInfo() {   // what bug.html gets from the game: it adds these to the report so players don't have to type them
  const srv = (NET_URL ? NET_URL.replace(/\/island\/.*$/, '') : NET_SERVER).replace(/^ws/, 'http'), st = playStats().split('\n');
  const where = typeof ME !== 'undefined' && ME ? 'Standing at ' + Math.round(ME.x) + ', ' + Math.round(ME.y) + (typeof BLDG_OUT !== 'undefined' && BLDG_OUT < 0.5 ? ' (indoors)' : '') : '';
  return { server: srv, build: BUILD, name: S.name || '', dev: (matchMedia('(pointer:coarse)').matches ? 'touch' : 'mouse') + ', ' + innerWidth + 'x' + innerHeight, lines: [...st.slice(1, -1), where].filter(Boolean) };
}
function copyText(t, ok) {
  const done = () => UI.toast(ok, 'info'), fall = () => { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); done(); } catch (e) { UI.toast('Could not copy here', 'info'); } a.remove(); };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, fall); else fall();
}
HUD.p_set = function () {
  const tab = HP.stab || (HP.stab = 'game'), tg = (name, on, act) => ({ name, btn: { label: on ? 'On' : 'Off', act, cls: on ? 'on' : '' } });
  const rows = tab === 'game' ? [tg('Sound', S.sound, 'hset:sound'), tg('Left hand', !!S.lefty, 'hset:lefty'), { name: 'Character', btn: { label: 'Edit', act: 'hedit' } },
      { name: 'UI size', sub: Math.round(UI_SCALES[uiStep()] * 100) + '%', range: { id: 'uisz', n: UI_SCALES.length, v: uiStep() } }, { name: 'Camera', sub: CAM_NAMES[S.camZoom | 0], btn: { label: (S.camZoom | 0) ? 'Zoom in' : 'Zoom out', act: 'camtog', w: 27 } },   /* (13 Dec: two choices, a button) */
      ...((S.tut | 0) < 99 ? [{ name: 'Skip the walkthrough', sub: 'For players who know the ropes', btn: { label: 'Skip', act: 'tutskip', w: 27 } }] : []), { name: 'Stuck?', sub: 'Back to where you start', btn: { label: 'Unstuck', act: 'unstuck' } }]
    : tab === 'look' ? [{ name: 'Video mode', sub: 'No HUD, for clips and screenshots', btn: { label: 'Start', act: 'vidmode', w: 27 } }, tg('Object shadows', S.objShadow === true, 'hset:shadow'), { name: 'High contrast character', sub: 'An outline so you stand out', btn: { label: S.hiCon ? 'On' : 'Off', act: 'hset:hicon', cls: S.hiCon ? 'on' : '' } }, tg('Dig marker', !!S.digMark, 'hset:digmark'), tg('Show FPS', !!S.fps, 'hset:fps')]
    : tab === 'acct' ? (AUTH.user() && AUTH.user().email ? [{ name: AUTH.user().email, sub: 'Signed in', btn: { label: 'Log out', act: 'acctout', w: 27 } }, { name: 'Cloud save', sub: AUTH.status || 'On: saves every 10 s', btn: { label: 'Save now', act: 'acctsave', w: 27 } }]
      : [{ name: 'Account', sub: AUTH.on() ? 'Keep your progress online' : 'Not set up yet', btn: { label: 'Sign in', act: 'acctopen', cls: 'go', w: 27 } }])
    : tab === 'fb' ? [{ name: 'Report a bug', sub: 'Opens a form: it goes to Discord', btn: { label: 'Report', act: 'fbbug', cls: 'go', w: 27 } }, { name: 'Suggest an idea', sub: 'It goes to #suggestions', btn: { label: 'Suggest', act: 'fbidea', w: 27 } }, { name: 'Join the Discord', sub: 'Chat, trade and see updates', btn: { label: 'Join', act: 'discord', w: 27 } }, { name: 'Playtest welcome', sub: 'Read it again', btn: { label: 'Read', act: 'ptgreet', w: 27 } }, { name: 'Credits', sub: 'Font: m6x11 by Daniel Linssen' }]
    : [...(DEV ? [tg('Unlimited coins', !!S.infCoins, 'hset:coins')] : []), { name: 'Equipment numbers', sub: 'What your gear works out to', btn: { label: 'Open', act: 'eqdbg', w: 27 } }, { name: 'Reset progress', sub: 'Your character starts over', btn: { label: 'Reset', act: 'testreset', id: 'tr1', w: 27 } }, { name: 'Erase all data', sub: 'Starts over from scratch', btn: { label: 'Erase', act: 'testwipe', cls: 'bad', id: 'tr2', w: 27 } }];
  HUD.sheet('hset', { title: 'Settings', tabs: SET_TABS, tab, tabAct: 'hstab', rows, ph: 7 * 16 + 5 });   // (the same height on every tab) WIN.redraw = HUD.p_set;
};
// (the chat window: HUD.p_chat in js/chat.js)
const EMOTES = ['wave', 'smile', 'laugh', 'party', 'grin', 'cry', 'thumbs', 'heart'];   // drawn in tools/src/Emoji_pop_out_art.aseprite (assets/ui/emoji/e_<name>.png)
const emoImg = (e, cls) => `<img${cls ? ` class="${cls}"` : ''} src="assets/ui/emoji/e_${e}.png" alt="${e}">`;   // (four to a row: add more and the pop-out grows a row)
HUD.emojiPop = function (show) {   // the emote pop-out (tools/src/Emoji_pop_out.aseprite): a thin-bordered box beside the emote button, touching it, one emote in each slot
  let el = document.getElementById('emopop'); if (show === undefined) show = !el;
  if (!show) { if (el) el.remove(); return; }
  const cols = 4, rows = Math.ceil(EMOTES.length / cols), W = cols * 18 + 4, H = rows * 18 + 4, b = document.querySelector('#menu [data-act="hpanel:emoji"]'); if (!b) return;
  if (!el) { el = document.createElement('div'); el.id = 'emopop'; document.getElementById('hud').appendChild(el); }
  el.style.width = `calc(var(--ui)*${W})`; el.style.height = `calc(var(--ui)*${H})`;
  el.innerHTML = EMOTES.map((e, k) => `<button class="eslot" data-act="hemo:${e}" style="left:calc(var(--ui)*${3 + (k % cols) * 18});top:calc(var(--ui)*${3 + Math.floor(k / cols) * 18})" aria-label="${e}">${emoImg(e)}</button>`).join('');
  const r = b.getBoundingClientRect(), left = S.lefty, pw = W * HUD.px, ph = H * HUD.px;
  el.style.left = HUD.snapPx(left ? r.right + HUD.px : r.left - pw - HUD.px) + 'px';   // (an art pixel's gap from the button)
  el.style.top = HUD.snapPx(Math.max(4, Math.min(innerHeight - ph - 4, r.top + r.height / 2 - ph / 2))) + 'px';
};
HUD.p_emoji = function () { WIN.open('hemoji', { title: 'Emotes', body: `<div class="emos">${EMOTES.map(e => `<button class="emo" data-act="hemo:${e}">${emoImg(e)}</button>`).join('')}</div>` }); };
HUD.click = function (a, p1, p2) {   // returns true when the click was the HUD's
  switch (a) {
    case 'hpanel': if (typeof A !== 'undefined' && A && A.k === 'dig') return true; HUD.panel(p1); return true;   // (not in the middle of a dig)
    case 'dailyclaim': DAILY.claim(); return true;
    case 'dailyinfo': DAILY.info(+p1); return true;
    case 'wpg': WIN.page[p1] = (WIN.page[p1] | 0) + +p2; if (WIN.redraw) WIN.redraw(); return true;
    case 'hcomtab': HP.ctab = p1; HUD.p_com(); return true;
    case 'hcomex': HP.cex = +p1; HUD.p_com(); sfx('pop'); return true;
    case 'hlogach': UI.openAch(); return true;
    case 'hlogtab': HP.tab = p1; HP.detail = null; HP.tier = 0; HUD.p_log(); return true;
    case 'hshow': UI.close(); showOff(p1, +p2); return true;
    case 'hlogsel': HP.detail = p1; HP.tier = 0; if (S.logNew && S.logNew[p1]) { delete S.logNew[p1]; saveState(); HUD.drawLogBadge(); } HUD.p_log(); return true;
    case 'hlogback': HP.detail = null; HUD.p_log(); return true;
    case 'hlogtier': HP.tier = +p1; HUD.p_log(); return true;
    case 'hbagsel': { const a = S.arts[+p1]; HP.bsel = HP.bsel === a ? null : a; if (!S.bagTip) { S.bagTip = true; saveState(); } HP.bmenu = false; HUD.p_bag(); return true; }
    case 'hbagmenu': HP.bmenu = !HP.bmenu; HUD.p_bag(); return true;
    case 'hbagsort': { const s0 = HP.bsort; if (s0.k === p1) s0.d = -s0.d; else { s0.k = p1; s0.d = 1; } HUD.p_bag(); return true; }
    case 'hedit': UI.close(); UI.openMe(false); return true;
    case 'hemo': UI.close(); HUD.emojiPop(false); doEmote(p1); return true;
    case 'hstab': HP.stab = p1; HUD.p_set(); sfx('pop'); return true;
    case 'acctopen': if (AUTH.on()) { AUTH.err = ''; AUTH.note = ''; HUD.p_acct(); } return true;
    case 'acctoa': if (!AUTH.busy && OAUTH[p1]) { AUTH.busy = true; AUTH.note = 'Opening ' + OAUTH[p1] + '…'; HUD.p_acct(); AUTH.oauth(p1); } return true;
    case 'acctin': case 'acctup': if (!AUTH.busy) AUTH.form(a === 'acctup' ? 'up' : 'in'); return true;
    case 'acctout': AUTH.signOut(); return true;   // (the page starts over as a new game: js/auth.js)
    case 'acctsave': AUTH.push(true).then(() => { if (UI.cur) HUD.p_set(); }); return true;
    case 'discord': openDiscord(); return true;
    case 'fbidea': window.open('suggest.html#' + encodeURIComponent(JSON.stringify(bugInfo())), '_blank'); return true;
    case 'fblv': { const L = HUD.fbLvN | 0; window.open('suggest.html#' + encodeURIComponent(JSON.stringify(Object.assign(bugInfo(), { title: `Levels ${Math.max(1, L - 4)}-${L}: my thoughts`, lv: L }))), '_blank'); return true; }
    case 'camtog': S.camZoom = (S.camZoom | 0) ? 0 : 1; saveState(); resize(); HUD.p_set(); sfx('pop'); return true;
    case 'ptgreet': UI.close(); HUD.ptGreet(true); return true;
    case 'fbaskno': return true;
    case 'fbbug': window.open('bug.html#' + encodeURIComponent(JSON.stringify(bugInfo())), '_blank'); return true;
    case 'fbstats': copyText(playStats(), 'Stats copied: paste them into your message'); return true;
    case 'fbgive': if (FEEDBACK_URL) { copyText(playStats(), 'Stats copied: paste them into the form'); window.open(FEEDBACK_URL, '_blank', 'noopener'); } else copyText(FB_QUESTIONS + '\n\n' + playStats(), 'Copied: paste it into a message, answer the questions and send it back'); return true;
    case 'vidmode': UI.close(); vidMode(true); return true;
    case 'tutskip': S.tut = 99; saveState(); UI.close(); if (typeof DAILY !== 'undefined') setTimeout(DAILY.check, 3000); UI.toast('Walkthrough skipped. Happy digging!', 'info'); if (typeof TASKS !== 'undefined') setTimeout(() => TASKS.achCheck(true), 1500); return true;
    case 'hset': {
      if (p1 === 'sound') { S.sound = !S.sound; if (S.sound) audioInit(); }
      if (p1 === 'fps') S.fps = !S.fps;
      if (p1 === 'digmark') S.digMark = !S.digMark;
      if (p1 === 'hicon') S.hiCon = !S.hiCon;
      if (p1 === 'coins') { S.infCoins = !S.infCoins; if (S.infCoins) { S.coinsReal = S.coins | 0; S.coins = INF_COINS; } else { S.coins = S.coinsReal | 0; delete S.coinsReal; } HUD.drawStats(); }   // (testing: your own coins come back when it is turned off)
      if (p1 === 'lefty') { S.lefty = !S.lefty; document.body.classList.toggle('lefty', S.lefty); }
      if (p1 === 'light') { S.light = !(S.light !== false); FEATURES.light = S.light; }
      if (p1 === 'shadow') { S.objShadow = !S.objShadow; FEATURES.shadows = S.objShadow; }
      if (p1 === 'rim') { S.rim = !(S.rim !== false); FEATURES.rim = S.rim; HERO.cache = {}; HERO.skins = {}; if (typeof DIGC !== 'undefined') DIGC.c = {}; DIGC.byLook = {}; DIGC.lk = ''; if (UI.refreshPortrait) UI.refreshPortrait(); }
      saveState(); HUD.p_set(); return true;
    }
  }
  return false;
};
function bigDir(B) {   // which way the big dig is from you, in eighths of a turn (0 = east, 2 = south...), and how far (px); null in another area
  if (!B || typeof ME === 'undefined' || !ME || B.area !== AREA) return null; const dx = (B.bx + 1) * TS - ME.x, dy = (B.by + 1) * TS - (ME.y - (ME.elevZ || 0));
  return { k: ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8, d: Math.hypot(dx, dy) };
}
const BIG_WAY = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
HUD.buffs = function () {   // the boosts running now, under the clock: the lunch pack and the coffee with their minutes left; tap one for what it does
  const el = document.getElementById('buffs'); if (!el || typeof CONT === 'undefined') return;
  const h = Object.keys(CONT).filter(k => { const c = S.cont && S.cont[k]; return c && c.n && c.until > Date.now(); })
    .map(k => `<button class="buff" data-act="buff:${k}" aria-label="${CONT[k].n}"><img src="assets/ui/shop/${CONT[k].fill}.png" alt=""><b>${minsLeft(S.cont[k].until)}m</b>${S.cont[k].n > 1 ? `<i>×${S.cont[k].n}</i>` : ''}</button>`).join('');
  const B = typeof S !== 'undefined' && S.big && S.big.until > Date.now() ? S.big : null; let bh = '';   // a big find going on: how far along, first the four corners dug, then the time left (js/bigfind.js)
  let bt = '', bw = 0;   // (the big dig's time and bar change every second: patched in place below, so its icon isn't rebuilt and doesn't flicker, 12 Dec)
  if (B) { const left = Math.max(0, B.until - Date.now()), f = B.won ? 1 : bigProg(), ss = Math.ceil(left / 1000);   // (the time left, then the bar: how much is uncovered)
    bt = B.won ? 'Uncovered!' : B.dug && B.dug.length < 4 ? `Dig ${4 - B.dug.length} more · ${Math.floor(ss / 60)}:${String(ss % 60).padStart(2, '0')}` : `${Math.floor(ss / 60)}:${String(ss % 60).padStart(2, '0')} · ${Math.round(f * 100)}%`; bw = Math.round(f * 100);
    bh = `<button class="buff bigb" data-act="buff:big" aria-label="Big dig"><img src="assets/ui/hud/ic_frag.png" alt=""><span><b></b><i class="bbar"><i></i></i></span></button>`; }
  if (typeof wishBlessed === 'function' && wishBlessed()) bh += `<button class="buff" data-act="buff:wish" aria-label="Wish blessing"><img src="assets/ui/hud/ic_gold.png" alt=""><span><b>+25% XP &amp; coins</b></span></button>`;   // (a wish came true: js/well.js)
  const all = bh + h; if (all !== HUD.buffsH) { HUD.buffsH = all; el.innerHTML = all; }
  if (B) { const bb = el.querySelector('.bigb b'), bi = el.querySelector('.bigb .bbar i'); if (bb && bb.textContent !== bt) bb.textContent = bt; if (bi && bi.style.width !== bw + '%') bi.style.width = bw + '%'; }
};
// the UI size slider: the percentage follows your finger; the new size goes on when you let go (so the window doesn't move under you while you drag)
document.addEventListener('input', e => { if (e.target.id !== 'uisz') return; const v = document.getElementById('uiszv'); if (v) v.textContent = Math.round(UI_SCALES[+e.target.value] * 100) + '%'; });
document.addEventListener('input', e => { if (e.target.id !== 'camz') return; S.camZoom = +e.target.value; resize(); });   // (Settings > Camera: the view steps out as you slide)
document.addEventListener('change', e => { if (e.target.id === 'camz') { saveState(); HUD.p_set(); return; } if (e.target.id !== 'uisz') return; S.uiStep = +e.target.value; saveState(); HUD.fit(); HUD.drawStats(); if (UI.cur === 'hset') HUD.p_set(); sfx('pop'); });
HUD.openLogAt = function (id) {   // (the museum's cases open the log at their find)
  if (!ITEM[id]) return; HP.tab = ITEM[id].cat || HP.tab; HP.detail = id; HP.tier = 0; UI.plaque(null); if (UI.isOpen) UI.close(); HUD.p_log(); sfx('pop');
};
// ---- the catch bar (the dig minigame, js/dig.js): the column with the green zone and the find, the progress bar beside it, the streak multiplier under it ----
UI.catchPrep = function (r) {   // the find's picture goes into the catch bar as soon as the find is known (while you wait for the nudge), so it is ready when the bar shows
  const f = document.getElementById('cfish'), key = 'cf' + r.id + '#' + (r.tier | 0); if (!f || f.dataset.key === key) return; f.dataset.key = key;
  // the find trimmed to its own pixels and blown up in whole steps to nearly fill the column (11 of its 12 pixels), so small finds are not lost in it
  const it = ITEM[r.id] || {}, tk = hasTiers(r.id) ? clamp(r.tier | 0 || 1, 1, 3) : 0, src0 = (r.kind === 'artifact' || r.ex) ? ((tk && tierPic(r.id, tk)) || (it.art && artPic(it.art)) || slotIcon(r.id, r.tier) || itemIcon(r.id, r.tier)) : itemIcon(r.id);
  const s0 = mk(src0.width, src0.height); s0.g.drawImage(src0, 0, 0); const d = s0.g.getImageData(0, 0, s0.width, s0.height).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < s0.height; y++) for (let x = 0; x < s0.width; x++) if (d[(y * s0.width + x) * 4 + 3] > 30) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = x1 < 0 ? s0.width : x1 - x0 + 1, h = x1 < 0 ? s0.height : y1 - y0 + 1, t = mk(w, h); t.g.drawImage(s0, x1 < 0 ? 0 : -x0, x1 < 0 ? 0 : -y0);
  const k0 = 11 / Math.max(w, h), k = k0 >= 1 ? Math.floor(k0) : k0, fw = w * k, fh = h * k;
  f.style.width = `calc(var(--ui)*${fw.toFixed(2)})`; f.style.height = `calc(var(--ui)*${fh.toFixed(2)})`; f.style.margin = `0 0 calc(var(--ui)*${(-fh / 2).toFixed(2)}) calc(var(--ui)*${(-fw / 2).toFixed(2)})`;
  let out = t; if (k < 1) { out = mk(Math.max(1, Math.round(fw * 2)), Math.max(1, Math.round(fh * 2))); out.g.imageSmoothingEnabled = true; out.g.imageSmoothingQuality = 'high'; out.g.drawImage(t, 0, 0, out.width, out.height); }   // (big art shrunk smoothly, as the log does)
  f.src = dataURL(out, key + 'fit'); if (f.decode) f.decode().catch(() => {});
};
UI.catchBar = function (c) {
  const el = document.getElementById('cgame'); if (!el) return;
  if (!c) { el.classList.add('hidden'); return; }
  if (el.classList.contains('hidden')) { el.classList.remove('hidden'); if (A && A.res) UI.catchPrep(A.res); document.getElementById('cmult').textContent = '×' + c.mult; }
  const z = document.getElementById('czone'), f = document.getElementById('cfish'), p = document.getElementById('cprog');
  z.style.bottom = (c.z * 100).toFixed(2) + '%'; z.style.height = (c.zs * 100).toFixed(2) + '%';
  f.style.bottom = (c.f * 100).toFixed(2) + '%'; p.style.height = (c.pr * 100).toFixed(1) + '%';
  const br = document.getElementById('cbrush'); if (br) { const k = 'brush' + S.gear.brush; if (br.dataset.k !== k) { br.dataset.k = k; br.src = itemURL(k); } br.style.bottom = `calc(var(--ui)*${(1 + 72 * (c.z + c.zs / 2) - 6).toFixed(2)})`; }   // your brush rides beside the green
  el.classList.toggle('up', typeof held !== 'undefined' && held && !UI.isOpen);
};

// ---- the character window (your look), in the same pieces as the other windows: offered once the walkthrough is done, and from Settings any time ----
UI.openMe = function (first) {
  if (typeof WIN !== 'undefined') WIN.redraw = null;   // (not redrawn on a resize: the phone's keyboard opening for the name would otherwise redraw it, or the window before it, and take the keyboard away)
  const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); UI.me = { dir: UI.me && UI.me.first === !!first ? UI.me.dir : 0, first: !!first };
  const hs = HERO.tint.hairStyle || HAIR_STYLES[0], hh = HERO.hair[hs], roles = LOOK_ROLES.filter(r => r[0] === 'hair' ? hs !== 'none' && hh : (HERO.roles[r[0]] || []).length);
  const W = clamp(Math.floor((HUD.ww() - 16) / HUD.wpx), 128, 168), rx = 52;   // (as wide as the screen allows, so the colour swatches get room)
  const ncol = Math.max(...roles.map(([r]) => PALETTE[r].length)), sx = 38, pitch = clamp(Math.floor((W - 11 - sx) / ncol), 10, 13), sw = pitch - 3, rp = sw + 5, y0 = 84;
  const pEnd = y0 + roles.length * rp + 1, H = pEnd + 21;
  let h = `<b class="ct" style="${cp(6, 4, W - 26, 12)}">${first ? 'Make it yours' : 'Your look'}</b>${first ? '' : `<button class="cx" data-act="close" aria-label="Close" style="${cp(W - 16, 4, 12, 12)}"></button>`}`
    + `<i class="cpanel" style="${cp(7, 20, W - 14, pEnd - 20)}"></i><i class="cbigf crbox" style="${cp(11, 24, 38, 54)}"></i><canvas id="meprev" class="crprev" width="32" height="48" data-act="meturn" title="Tap to turn" style="${cp(14, 27, 32, 48)}"></canvas>`
    + `<span class="crlab" style="${cp(rx, 24, W - rx - 11, 6)}">Name</span><input id="mename" class="crname" maxlength="14" value="${esc(S.name)}" autocomplete="off" spellcheck="false" style="${cp(rx, 31, W - rx - 11, 11)}"><span id="meerr" class="crerr" style="${cp(rx, 43, W - rx - 11, 6)}"></span>`
    + `<span class="crlab" style="${cp(rx, 50, W - rx - 11, 6)}">Hair</span>` + ['none', ...HAIR_STYLES].map((id, k) => `<button class="spill crhs${hs === id ? ' on' : ''}" data-act="mehair:${id}" style="${cp(rx + k * 28, 57, 26, 11)}">${id === 'none' ? 'Bald' : id[0].toUpperCase() + id.slice(1)}</button>`).join('');
  roles.forEach(([r, n], k) => { const cur = HERO.tint[r] || nearestIn(PALETTE[r], hex(r === 'hair' ? hh.main : heroRoleColor(r))), y = y0 + k * rp;
    h += `<span class="crlab" style="${cp(12, y, sx - 14, sw)}">${n}</span>` + PALETTE[r].map((c, q) => `<button class="sw crsw${c === cur ? ' on' : ''}" style="${cp(sx + q * pitch, y, sw, sw)};background:${c}" data-act="mecol:${r}:${c}" aria-label="${n} ${c}"></button>`).join(''); });
  const bw = Math.floor((W - 26) / 3);
  h += [['merand', 'Random'], ['mereset', 'Reset'], ['medone', first ? 'Done!' : 'Save']].map(([a, l], k) => `<button class="spill${a === 'medone' ? ' go' : ''}" data-act="${a}" style="${cp(11 + k * (bw + 2), pEnd + 4, bw, 11)}">${l}</button>`).join('');
  UI.open('creator', h); const sh = document.querySelector('#modal .sheet'); if (sh) { sh.classList.remove('win', 'bpk', 'com'); sh.classList.add('clog', 'shop2', 'crt'); sh.style.width = `calc(var(--cu)*${W})`; sh.style.height = `calc(var(--cu)*${H})`; }
  clearInterval(UI.crTimer); UI.crTimer = setInterval(UI.meDraw, 160); UI.meDraw();
};
UI.meDraw = function () {
  const c = document.getElementById('meprev'); if (!c) return; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, c.width, c.height);
  if (UI.meDy == null) {   // the walk drawn centred in its box by the pixels it covers (the sprite's frame has empty room over the head): measured once over the walk's frames
    let top = 99, bot = -1; for (let f = 1; f <= 4; f++) { const sp = heroSprite(0, f), d = sp.g.getImageData(0, 0, sp.width, sp.height).data; for (let y = 0; y < sp.height; y++) for (let x = 0; x < sp.width; x++) if (d[(y * sp.width + x) * 4 + 3]) { top = Math.min(top, y); bot = Math.max(bot, y); } }
    UI.meDy = bot < 0 ? 0 : Math.round((48 - (top + bot + 1)) / 2);
  }
  g.drawImage(heroSprite([0, 2, 4, 6][UI.me.dir], Math.floor(Date.now() / 160) % 4 + 1), 0, UI.meDy, c.width, c.height);
};

// ---- now and then during the playtest (12 Dec): a small card asking how it's going, with the bug and idea forms. Not a window: play goes on under it
const FB_ASK = { after: 25 * 60, gap: 20 * 3600 * 1000, show: 25 };   // seconds played this session before it asks; at least this long between asks (ms); seconds it stays up
HUD.fbAsk = function () {
  if (FB_ASK.done || typeof S === 'undefined' || (S.tut | 0) < 99 || HUD.fbPlayed < FB_ASK.after || Date.now() - (S.fbAskAt || 0) < FB_ASK.gap || UI.isOpen || document.getElementById('fbask')) return;
  FB_ASK.done = true; S.fbAskAt = Date.now(); saveState();
  const el = document.createElement('div'); el.id = 'fbask'; el.className = 'fbask px';
  el.innerHTML = `<b>How's the playtest going?</b><span>Spotted a bug, or have an idea? It helps a lot.</span><div><button class="spill go" data-act="fbbug">Report a bug</button><button class="spill" data-act="fbidea">Share an idea</button><button class="spill" data-act="fbaskno">Later</button></div>`;
  document.getElementById('hud').appendChild(el); sfx('pop');
  const bye = () => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }; el.addEventListener('click', e => { if (e.target.closest('[data-act]')) setTimeout(bye, 50); }); setTimeout(bye, FB_ASK.show * 1000);
};
// (13 Dec) every 5 levels (5, 10, 15...): how were the last five? Opens the idea form with the levels in its title
HUD.fbLevel = function (L) {
  S.fbLv = S.fbLv || {}; if (S.fbLv[L] || document.getElementById('fbask')) return; if (UI.isOpen || (typeof A !== 'undefined' && A)) { setTimeout(() => HUD.fbLevel(L), 4000); return; }
  S.fbLv[L] = 1; S.fbAskAt = Date.now(); saveState(); HUD.fbLvN = L;
  const el = document.createElement('div'); el.id = 'fbask'; el.className = 'fbask px';
  el.innerHTML = `<b>Level ${L}! How were the last five levels?</b><span>What was fun, what was slow or confusing? A few words help a lot.</span><div><button class="spill go" data-act="fblv">Share thoughts</button><button class="spill" data-act="fbaskno">Later</button></div>`;
  document.getElementById('hud').appendChild(el); sfx('pop');
  const bye = () => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }; el.addEventListener('click', e => { if (e.target.closest('[data-act]')) setTimeout(bye, 50); }); setTimeout(bye, 40000);
};
// (13 Dec) the playtest welcome: once, the first time the game opens (and again from Settings > Feedback)
const PT_GREET = `<h2>Welcome to Digmere, playtester!</h2><p>Thanks for participating in the play test for my first game <i>Kudos: Keep Digging</i>. Your mission: push the game as hard as you can.</p>
<ul><li>Find the bugs, the flaws, anything that breaks</li><li>Tell me what's fun and what isn't</li></ul>
<p><b>Bugs?</b> Settings → Feedback → Report. It goes straight to #bug-tracker.<br><b>Ideas?</b> Settings → Feedback → Suggest, or post in #suggestions.</p>
<p><b>Playtest bonus:</b> all XP is boosted 1.5x while the playtest runs, so you can see more of the island.</p>
<p>Your progress may be reset between test builds. Be kind in the Discord, and happy digging!</p><p class="sig">— Trent</p>`;
HUD.ptGreet = function (force) {
  if (!force && (S.ptGreet || (typeof EDIT !== 'undefined' && EDIT))) return; if (document.getElementById('ptgreet')) return;
  S.ptGreet = 1; saveState(); const el = document.createElement('div'); el.id = 'ptgreet'; el.className = 'ptgreet px';
  el.innerHTML = `<div class="ptcard">${PT_GREET}<button class="spill go" data-act="ptok">Let's dig!</button></div>`;
  document.body.appendChild(el); sfx('pop'); el.addEventListener('click', e => { if (e.target.closest('[data-act="ptok"]') || e.target === el) { el.classList.add('out'); setTimeout(() => el.remove(), 300); sfx('pop'); } });
};
setTimeout(function wait() { if (typeof ME !== 'undefined' && ME && document.getElementById('loading') && document.getElementById('loading').classList.contains('hidden')) setTimeout(() => HUD.ptGreet(), 900); else setTimeout(wait, 500); }, 1500);
HUD.fbPlayed = 0; setInterval(() => { if (!document.hidden) { HUD.fbPlayed += 5; HUD.fbAsk(); } }, 5000);

// ---- video mode (12 Dec, Settings > Graphics): the HUD, names and labels go; you still walk and dig (tap to dig, the brushing games still show).
// Leave it: double-tap the top-right corner, or press H on a keyboard. It isn't saved: a restart is back to normal
let VIDMODE = false;
function vidMode(on) {
  VIDMODE = on; document.body.classList.toggle('vidmode', on);
  if (on) { const t = document.createElement('div'); t.className = 'vidhint'; t.textContent = 'Video mode: double-tap the top-right corner to leave'; document.body.appendChild(t); setTimeout(() => t.classList.add('out'), 2200); setTimeout(() => t.remove(), 3000); }
}
{ let last = 0; addEventListener('pointerdown', e => { if (!VIDMODE) return; if (e.clientX > innerWidth - 70 && e.clientY < 70) { const n = performance.now(); if (n - last < 400) { vidMode(false); e.stopPropagation(); } last = n; } }, true); }
addEventListener('keydown', e => { if ((e.key === 'h' || e.key === 'H') && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) vidMode(!VIDMODE); });
// (14 Dec) A new find for your collection log: a little card slides in at the top (its picture, NEW!, its name in its rarity's colour),
// stays a few seconds, then shrinks into the Log button on the side, which pulses. One at a time.
HUD.newQ = [];
HUD.newFind = function (res) {
  if (!res.card && !ITEM[res.id]) return; HUD.newQ.push(res); if (HUD.newQ.length === 1) HUD.newNext();
};
HUD.newNext = function () {
  const res = HUD.newQ[0]; if (!res) return; const cd = res.card;   // (card: another kind of news in the same card, e.g. a broken attachment: { pic, head, name, col, sub, to })
  let pic, name, col, head, sub, to = '#menu [data-act="hpanel:log"]';
  if (cd) ({ pic, name, col, head, sub } = cd), to = cd.to || null;
  else { const it = ITEM[res.id], tier = res.tier || 1; pic = clogPic(res.id, tier, 12);
    name = (res.isNewTier && tier > 1 && tierName(res.id, tier) ? tierName(res.id, tier) + ' ' : '') + it.name; col = it.ex ? '#e8d49a' : RAR[it.r | 0].c;
    head = res.ex ? 'New exhibit piece!' : res.isNewTier ? 'New tier!' : 'New find!'; sub = res.ex ? 'Take it to the curator' : 'Added to your collection log'; }
  const el = document.createElement('div'); el.className = 'newfind px'; el.style.setProperty('--rc', col);
  el.innerHTML = `<div class="nfpic">${pic}</div><div class="nft"><b>${head}</b><span style="color:${col}">${esc(name)}</span><small>${sub}</small></div>`;
  { let top = 10; const cb = document.getElementById('chatbar'); if (cb && document.body.classList.contains('chatting')) top = cb.getBoundingClientRect().bottom + 8; else for (const k of ['stats', 'time', 'tip']) { const e = HUD.el && HUD.el[k]; if (e && e.offsetParent && getComputedStyle(e).display !== 'none') { const r = e.getBoundingClientRect(); if (r.height) top = Math.max(top, r.bottom + 8); } } el.style.top = top + 'px'; }   // (under the boxes at the top)
  document.body.appendChild(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in'))); sfx('pop');
  const done = () => { el.remove(); HUD.newQ.shift(); if (HUD.newQ.length) setTimeout(HUD.newNext, 250); };
  const tuck = () => {   // into the Log button
    if (!el.isConnected) return; const b = to && document.querySelector(to), r = el.getBoundingClientRect();
    if (!b || !b.offsetParent) { el.classList.remove('in'); setTimeout(done, 350); return; }
    const q = b.getBoundingClientRect(), dx = q.left + q.width / 2 - (r.left + r.width / 2), dy = q.top + q.height / 2 - (r.top + r.height / 2);
    el.classList.add('tuck'); el.style.transform = `translate(calc(-50% + ${dx}px), ${dy}px) scale(.15)`; el.style.opacity = '0.2';
    setTimeout(() => { b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse'); setTimeout(() => b.classList.remove('pulse'), 700); done(); }, 480);
  };
  el.addEventListener('click', () => { clearTimeout(el._t);
    if (!cd && res.id) { el.remove(); done(); HUD.logAt(res.id, res.tier || 1); return; }   // (14 Dec) a tap on a new find: its page in the collection log
    tuck(); }); el._t = setTimeout(tuck, 3200);
};

HUD.logAt = function (id, tier) {   // the collection log, opened on one find (its page, picked, at its tier)
  if (!ITEM[id]) return; if (UI.isOpen) UI.close(); HP.tab = 'all'; HP.detail = id; HP.tier = tier || 1;
  try { const { cols, rows } = HUD.clogSize(), i = ALL_ART.findIndex(q => q.id === id); if (i >= 0) WIN.page['clog/all'] = Math.floor(i / (cols * rows)); } catch (e) { }
  HUD.panel('log');
};
