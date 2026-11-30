'use strict';
// The HUD and its windows, from tools/src/UI.aseprite (cut by tools/ui_export.py into assets/ui/hud/): the level + coins box and the tip box at the top left,
// the clock at the top right, the column of square buttons at the bottom right (each opens a window), the round action buttons and the joystick.
// The boxes are drawn on little canvases at their own pixel size and shown at HUD.u screen pixels per art pixel (3, or 2 on a short screen), so every pixel is crisp.

// ---- level, XP and gems ------------------------------------------------------------------------------------------------------------------
const XP_NEED = L => 40 + 30 * (L - 1);   // XP from level L to the next
function levelOf(xp) { let L = 1; xp = xp | 0; while (xp >= XP_NEED(L)) { xp -= XP_NEED(L); L++; } return { L, xp, need: XP_NEED(L) }; }
function gainXP(n) {   // a level up gives a gem (gems are for later: nothing to spend them on yet)
  if (!(n > 0)) return; const a = levelOf(S.xp).L; S.xp = (S.xp | 0) + Math.round(n); const b = levelOf(S.xp).L;
  if (b > a) { S.gems = (S.gems | 0) + (b - a); setTimeout(() => { sfx('level'); UI.toast('Level ' + b + '!  +' + (b - a) + ' gem', 'gold'); }, 900); }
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
  setTxt(e.lv, 'Lv. ' + lv.L); e.xp.style.width = (100 * lv.xp / lv.need).toFixed(1) + '%'; setTxt(e.co, shortNum(S.coins)); setTxt(e.ge, shortNum(S.gems));
  e.stats.title = `Level ${lv.L} (${lv.xp}/${lv.need} XP) · ${S.coins | 0} coins · ${S.gems | 0} gems`;
};
HUD.drawClock = function () {   // the sun by day, the moon by night, and the time (12 hour)
  const e = HUD.el; if (!e.time) return; const hr = hourNow(), H = Math.floor(hr) % 24, day = H >= 6 && H < 19;
  setTxt(e.time, (H % 12 || 12) + ':' + String(Math.floor((hr % 1) * 60)).padStart(2, '0') + (H < 12 ? 'am' : 'pm'));
  const src = 'assets/ui/hud/' + (day ? 'ic_sun' : 'ic_moon') + '.png'; if (!e.sky.src.endsWith(src)) e.sky.src = src;
};
HUD.drawBag = function () {   // the bag button shows how full the bag is
  const e = HUD.el.bagn; if (!e) return; setTxt(e, bagUsed() + '/' + bagCap()); e.classList.toggle('full', bagUsed() >= bagCap());
};
HUD.setTip = function (t) {   // the tip box under the level box: what you can do right here (hidden when there is nothing)
  const el = HUD.el.tip; if (!el) return; el.querySelector('span').textContent = t || ''; el.classList.toggle('show', !!t);
};

// ---- building the HUD -------------------------------------------------------------------------------------------------------------------
const SIDE_BTNS = [['emoji', 'Emotes', 'sq_emoji'], ['com', 'Community', 'sq_com'], ['chat', 'Chat', 'sq_chat'], ['log', 'Collection log', 'sq_log'], ['bag', 'Bag', 'sq_bag'], ['set', 'Settings', 'sq_set']];
HUD.fit = function () { HUD.u = Math.min(innerWidth, innerHeight) < 520 ? 2 : 3; document.documentElement.style.setProperty('--ui', HUD.u + 'px'); };
HUD.init = function () {
  const tl = document.querySelector('#hud .tl'), tr = document.querySelector('#hud .tr');
  tl.insertAdjacentHTML('afterbegin', `<div id="hstats" class="hbox show" data-act="hpanel:bag"><div class="r"><b id="hlv"></b><div class="xpb"><i id="hxp"></i></div></div>
    <div class="r"><img src="assets/ui/hud/ic_gold.png" alt=""><span id="hco"></span><img src="assets/ui/hud/ic_gem.png" alt=""><span id="hge"></span></div></div>
    <div id="htip" class="hbox"><img src="assets/ui/hud/ic_tip.png" alt=""><span></span></div>`);
  tr.insertAdjacentHTML('afterbegin', '<div id="hclock" class="hbox show semi"><img id="hsky" alt=""><b id="htime"></b></div>');
  $('#menu').innerHTML = SIDE_BTNS.map(([k, n, img]) => `<button class="sq" data-act="hpanel:${k}" aria-label="${n}" title="${n}"><img src="assets/ui/hud/${img}.png" alt="">${k === 'bag' ? '<span id="hbagn" class="cnt"></span>' : ''}</button>`).join('');
  HUD.el = { stats: $('#hstats'), lv: $('#hlv'), xp: $('#hxp'), co: $('#hco'), ge: $('#hge'), time: $('#htime'), sky: $('#hsky'), tip: $('#htip'), bagn: $('#hbagn') };
  HUD.fit(); addEventListener('resize', HUD.fit); HUD.drawStats(); HUD.drawClock(); HUD.drawBag(); setInterval(HUD.drawClock, 15000);
};

// ---- the windows ----------------------------------------------------------------------------------------------------------------------
const HP = { tab: 'art', sel: 0, tier: 0 };
const pic = (c, key, cls) => `<img class="${cls || 'pic'}" src="${dataURL(c, key)}" alt="">`;
function logPic(id, tier, big) {   // a find's picture: the slot picture in the grid, the full art on the card
  const it = ITEM[id];
  if (big) { const src = (hasTiers(id) && tierPic(id, tier)) || (it.art && artPic(it.art)); if (src) return pic(src, 'big' + id + '#' + tier, 'pic big'); }
  if (it.art) { const s = slotIcon(id, tier); if (s) return pic(s, 'si' + id + '#' + (tier | 0)); }
  return pic(itemIcon(id, tier), 'i' + id + '#' + (tier | 0));
}
HUD.panel = function (k) { const f = HUD['p_' + k]; if (!f) return; if (UI.cur === 'h' + k) { UI.close(); return; } if (UI.isOpen) UI.close(); f(); sfx('pop'); };   // (its button again closes it)
HUD.p_log = function () {
  if (!SALVAGE_ON) HP.tab = 'art'; const list = HP.tab === 'salv' ? SALVAGE : ALL_ART, got = list.filter(i => found(i.id) || (S.mats[i.id] | 0) > 0).length, it = list[HP.sel] || list[0];
  const tabs = [['art', 'Artifacts'], ['salv', 'Salvage']].map(([t, n]) => `<button class="tab${HP.tab === t ? ' on' : ''}" data-act="hlogtab:${t}">${n}</button>`).join('');
  const grid = list.map((i, k) => { const ok = found(i.id) || (S.mats[i.id] | 0) > 0; return `<button class="slot${k === HP.sel ? ' on' : ''}${ok || LOG_REVEAL ? '' : ' dim'}" data-act="hlogsel:${k}" title="${ok || LOG_REVEAL ? esc(i.name) : '???'}">${logPic(i.id, bestTier(i.id))}</button>`; }).join('');
  let card = '';
  if (it) {
    const ok = found(it.id), show = ok || LOG_REVEAL, rar = it.r != null ? RAR[it.r] : null, c = S.col[it.id], tiered = hasTiers(it.id), t = tiered ? (HP.tier || bestTier(it.id)) : 0;
    const sub = it.ex ? 'Exhibit piece: ' + it.set : rar ? rar.n + (it.cat ? ' · ' + CAT_NAME[it.cat] : '') : 'Salvage';
    const rec = tiered ? tierRec(it.id, t) : c, stat = SALVAGE.includes(it) ? `Have <b>${S.mats[it.id] | 0}</b>` : rec ? `Found <b>${rec.n}</b>${it.ex ? '' : ` · Best <b>${rec.best}%</b>`}` : 'Not found yet';
    const tiers = tiered ? `<div class="tiers">${[1, 2, 3].map(q => `<button class="slot sm${q === t ? ' on' : ''}${tierRec(it.id, q) || LOG_REVEAL ? '' : ' dim'}" data-act="hlogtier:${q}">${logPic(it.id, q)}<i>${['I', 'II', 'III'][q - 1]}</i></button>`).join('')}</div>` : '';
    card = `<div class="lcard"><div class="cpic${show ? '' : ' dim'}">${logPic(it.id, t || 1, true)}</div><div class="ctxt"><b style="color:${rar && show ? `color-mix(in srgb,${rar.c} 30%,#3a2a1e)` : '#4a3326'}">${show ? esc(tiered ? tierName(it.id, t) + ' ' + it.name : it.name) : '???'}</b><small>${show ? sub : 'Not found yet'}</small><p>${show ? esc(it.desc || '') : ''}</p><small class="st">${stat}</small>${tiers}</div></div>`;
  }
  UI.open('hlog', `${head('Collection')}<div class="tabs">${SALVAGE_ON ? tabs : ''}<span class="cnt">${got}/${list.length} found</span></div>${card}<div class="grid">${grid}</div>`);
};
HUD.p_bag = function () {
  const lv = levelOf(S.xp), cap = bagCap(), items = [];
  if (SALVAGE_ON) SALVAGE.forEach(s => { if ((S.mats[s.id] | 0) > 0) items.push({ id: s.id, n: S.mats[s.id], name: s.name }); });
  S.arts.slice().reverse().forEach(a => items.push({ id: a.id, pct: a.pct, tier: a.tier, name: (a.tier > 1 ? tierName(a.id, a.tier) + ' ' : '') + ITEM[a.id].name }));
  const slots = Array.from({ length: Math.max(cap, items.length, BAGS.length ? cap : 0) }, (_, k) => { const it = items[k]; return `<div class="slot${k >= cap ? ' lk' : ''}" title="${it ? esc(it.name) : ''}">${it ? logPic(it.id, it.tier) + `<i>${it.n ? it.n : it.pct + '%'}</i>` : ''}</div>`; }).join('');
  const rows = [['Level', lv.L + ` <small>(${lv.xp}/${lv.need} XP)</small>`], ['Coins', S.coins | 0], ['Gems', S.gems | 0], ['Kudos', S.kudos | 0], ['Digs', S.stats.digs | 0], ['Site digs', S.stats.sdigs | 0], ['Mattock', esc(mattock().n)], ['Brush', esc(brush().n)]];
  UI.open('hbag', `${head('Bag')}<div class="bagtop"><canvas id="hme" width="48" height="72" data-act="hedit" title="Edit your character"></canvas><div class="grow"><b class="nm">${esc(S.name)}</b><button class="btn small" data-act="hedit">Edit look</button></div></div>
    <h3 class="sub">Carrying ${bagUsed()}/${cap}</h3><div class="grid bag">${slots}</div>
    <h3 class="sub">Stats</h3><div class="list">${rows.map(r => `<div class="row"><span class="grow">${r[0]}</span><b>${r[1]}</b></div>`).join('')}</div>`);
  const draw = () => { const c = document.getElementById('hme'); if (!c) { clearInterval(UI.crTimer); return; } const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, 48, 72); g.drawImage(heroSprite(0, Math.floor(Date.now() / 160) % 4 + 1), 0, 0, 48, 72); };
  clearInterval(UI.crTimer); UI.crTimer = setInterval(draw, 160); draw();
};
HUD.p_com = function () {
  const sets = EXHIBIT_SETS.map(([set, label]) => { const pieces = EXHIBITS.filter(e => e.set === set), have = pieces.filter(e => found(e.id)).length, p = exhibitPic(set);
    return `<div class="exh">${p ? pic(p, 'hx' + set + pieces.map(e => exFound(e.id) ? 1 : 0).join(''), 'pic ex') : ''}<b>${esc(label)}</b><small>${have}/${pieces.length}</small></div>`; }).join('');
  UI.open('hcom', `${head('Community')}<p class="note"><b>${S.kudos | 0} kudos</b> from donating. Kudos open new dig sites${SITES.filter(z => z.kudos > (S.kudos | 0)).length ? ' (next: ' + SITES.filter(z => z.kudos > (S.kudos | 0))[0].n + ' at ' + SITES.filter(z => z.kudos > (S.kudos | 0))[0].kudos + ')' : ''} and, soon, special items.</p><h3 class="sub">Permanent exhibits</h3><div class="exhs">${sets}</div><h3 class="sub">Season exhibit</h3><p class="note">Coming soon.</p>`);
};
HUD.p_set = function () {
  const tg = (label, on, act) => `<div class="row"><span class="grow">${label}</span><button class="btn small${on ? ' on' : ''}" data-act="${act}">${on ? 'On' : 'Off'}</button></div>`;
  UI.open('hset', `${head('Settings')}<div class="list">${tg('Sound', S.sound, 'hset:sound')}${tg('Left hand', !!S.lefty, 'hset:lefty')}<div class="row"><span class="grow">Character</span><button class="btn small" data-act="hedit">Edit</button></div></div>
    <h3 class="sub">Testing</h3><div class="list">${tg('Lighting', S.light !== false, 'hset:light')}${tg('Object shadows', S.objShadow === true, 'hset:shadow')}${tg('Edge light', S.rim !== false, 'hset:rim')}
    <div class="row"><span class="grow">Progress</span><button class="btn small" id="tr1" data-act="testreset">Reset</button></div><div class="row"><span class="grow">All data</span><button class="btn small lock" id="tr2" data-act="testwipe">Erase</button></div></div>`);
};
HUD.p_chat = function () { UI.open('hchat', `${head('Chat')}<p class="note">Chat is coming soon, once there are other diggers on the island.</p>`); };
const EMOTES = ['👋', '😄', '😂', '😍', '😮', '😢', '😡', '👍', '❤️', '✨', '🎉', '🦴'];
HUD.p_emoji = function () { UI.open('hemoji', `${head('Emotes')}<div class="emos">${EMOTES.map(e => `<button class="emo" data-act="hemo:${e}">${e}</button>`).join('')}</div>`); };
HUD.click = function (a, p1) {   // returns true when the click was the HUD's
  switch (a) {
    case 'hpanel': HUD.panel(p1); return true;
    case 'hlogtab': HP.tab = p1; HP.sel = 0; HP.tier = 0; HUD.p_log(); return true;
    case 'hlogsel': HP.sel = +p1; HP.tier = 0; HUD.p_log(); return true;
    case 'hlogtier': HP.tier = +p1; HUD.p_log(); return true;
    case 'hedit': UI.close(); UI.openMe(false); return true;
    case 'hemo': UI.close(); doEmote(p1); return true;
    case 'hset': {
      if (p1 === 'sound') { S.sound = !S.sound; if (S.sound) audioInit(); }
      if (p1 === 'lefty') { S.lefty = !S.lefty; document.body.classList.toggle('lefty', S.lefty); }
      if (p1 === 'light') { S.light = !(S.light !== false); FEATURES.light = S.light; }
      if (p1 === 'shadow') { S.objShadow = !S.objShadow; FEATURES.shadows = S.objShadow; }
      if (p1 === 'rim') { S.rim = !(S.rim !== false); FEATURES.rim = S.rim; HERO.cache = {}; HERO.skins = {}; if (typeof DIGC !== 'undefined') DIGC.c = {}; if (UI.refreshPortrait) UI.refreshPortrait(); }
      saveState(); HUD.p_set(); return true;
    }
  }
  return false;
};
HUD.openLogAt = function (id) {   // (the museum's cases open the log at their find)
  const k = ALL_ART.findIndex(a => a.id === id); if (k < 0) return; HP.tab = 'art'; HP.sel = k; HP.tier = 0; UI.plaque(null); HUD.panel('log');
};

// ---- the catch bar (the dig minigame, js/dig.js): the column with the green zone and the find, the progress bar beside it, the streak multiplier under it ----
UI.catchBar = function (c) {
  const el = document.getElementById('cgame'); if (!el) return;
  if (!c) { el.classList.add('hidden'); return; }
  if (el.classList.contains('hidden')) { el.classList.remove('hidden'); const r = A && A.res, f = document.getElementById('cfish'); if (r) f.src = dataURL(r.kind === 'artifact' || r.ex ? (slotIcon(r.id, r.tier) || itemIcon(r.id, r.tier)) : itemIcon(r.id), 'cf' + r.id + '#' + (r.tier | 0)); document.getElementById('cmult').textContent = '×' + c.mult; }
  const z = document.getElementById('czone'), f = document.getElementById('cfish'), p = document.getElementById('cprog');
  z.style.bottom = (c.z * 100).toFixed(2) + '%'; z.style.height = (c.zs * 100).toFixed(2) + '%';
  f.style.bottom = (c.f * 100).toFixed(2) + '%'; p.style.height = (c.pr * 100).toFixed(1) + '%';
};
