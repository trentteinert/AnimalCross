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

// ---- pixel fonts (the small one from the level box, the big one from the clock) ------------------------------------------------------------
const FONT_S = { h: 5, g: {
  '0': ['###', '#.#', '#.#', '#.#', '###'], '1': ['.#.', '##.', '.#.', '.#.', '###'], '2': ['###', '..#', '.#.', '#..', '###'], '3': ['###', '..#', '.##', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'], '5': ['###', '#..', '###', '..#', '###'], '6': ['###', '#..', '###', '#.#', '###'], '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'], '9': ['###', '#.#', '###', '..#', '###'], 'L': ['#..', '#..', '#..', '#..', '###'], 'v': ['...', '#.#', '#.#', '#.#', '.#.'],
  '.': ['.', '.', '.', '.', '#'], '/': ['..#', '..#', '.#.', '#..', '#..'], 'k': ['#..', '#.#', '##.', '#.#', '#.#'], ' ': ['.', '.', '.', '.', '.'] } };
const FONT_B = { h: 10, g: {
  '0': ['.####.', '######', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '######', '.####.'],
  '1': ['..##..', '.###..', '####..', '..##..', '..##..', '..##..', '..##..', '..##..', '######', '######'],
  '2': ['.####.', '######', '##..##', '....##', '...###', '..###.', '.###..', '###...', '######', '######'],
  '3': ['.####.', '######', '##..##', '....##', '..###.', '..####', '....##', '##..##', '######', '.####.'],
  '4': ['##..##', '##..##', '##..##', '##..##', '######', '######', '....##', '....##', '....##', '....##'],
  '5': ['######', '######', '##....', '#####.', '######', '....##', '....##', '##..##', '######', '.####.'],
  '6': ['.####.', '######', '##....', '#####.', '######', '##..##', '##..##', '##..##', '######', '.####.'],
  '7': ['######', '######', '....##', '...##.', '...##.', '..##..', '..##..', '.##...', '.##...', '.#....'],
  '8': ['.####.', '######', '##..##', '##..##', '.####.', '######', '##..##', '##..##', '######', '.####.'],
  '9': ['.####.', '######', '##..##', '##..##', '######', '.#####', '....##', '##..##', '######', '.####.'],
  ':': ['..', '..', '##', '##', '..', '..', '##', '##', '..', '..'] } };
const HUD_INK = '#22283b';
function textW(s, F) { let w = 0; for (const ch of String(s)) w += ((F.g[ch] || F.g['0'])[0].length) + 1; return Math.max(0, w - 1); }
function drawText(g, s, x, y, F, col) {
  g.fillStyle = col || HUD_INK;
  for (const ch of String(s)) { const gl = F.g[ch] || F.g['0']; for (let r = 0; r < gl.length; r++) for (let c = 0; c < gl[r].length; c++) if (gl[r][c] === '#') g.fillRect(x + c, y + r, 1, 1); x += gl[0].length + 1; }
}
const shortNum = n => n >= 100000 ? Math.floor(n / 1000) + 'k' : String(n | 0);

// ---- drawing the boxes ------------------------------------------------------------------------------------------------------------------
function nine(g, im, x, y, w, h, s) {   // a box of any size from a small one: its corners (s pixels) kept, the edges and middle stretched
  const W = im.width, H = im.height, mw = W - 2 * s, mh = H - 2 * s, iw = w - 2 * s, ih = h - 2 * s;
  const part = (sx, sy, sw, sh, dx, dy, dw, dh) => { if (dw > 0 && dh > 0) g.drawImage(im, sx, sy, sw, sh, dx, dy, dw, dh); };
  part(0, 0, s, s, x, y, s, s); part(W - s, 0, s, s, x + w - s, y, s, s); part(0, H - s, s, s, x, y + h - s, s, s); part(W - s, H - s, s, s, x + w - s, y + h - s, s, s);
  part(s, 0, mw, s, x + s, y, iw, s); part(s, H - s, mw, s, x + s, y + h - s, iw, s); part(0, s, s, mh, x, y + s, s, ih); part(W - s, s, s, mh, x + w - s, y + s, s, ih);
  part(s, s, mw, mh, x + s, y + s, iw, ih);
}
const HUD = { u: 3, el: {} };
const hudImg = n => ASSET.img['hud_' + n];
HUD.canvas = function (id, w, h) {   // (re)size one of the HUD's canvases: w x h art pixels shown at HUD.u
  const c = HUD.el[id]; if (!c) return null; if (c.width !== w) c.width = w; if (c.height !== h) c.height = h;
  c.style.width = w * HUD.u + 'px'; c.style.height = h * HUD.u + 'px'; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, w, h); return g;
};

HUD.drawStats = function () {   // Lv and the XP bar on top, coins and gems below (the box widens if the numbers need it)
  if (!HUD.el.stats || !hudImg('box_rect')) return;
  const lv = levelOf(S.xp), lt = 'Lv.' + lv.L, cs = shortNum(S.coins), gs = shortNum(S.gems);
  const barX = Math.max(24, 5 + textW(lt, FONT_S) + 3), gemX = Math.max(26, 12 + textW(cs, FONT_S) + 4), w = Math.max(48, barX + 24, gemX + 6 + textW(gs, FONT_S) + 5);
  const g = HUD.canvas('stats', w, 18); nine(g, hudImg('box_rect'), 0, 0, w, 18, 4);
  drawText(g, lt, 5, 3, FONT_S); g.drawImage(hudImg('xp_frame'), barX, 4); const bw = Math.round(18 * lv.xp / lv.need); if (bw > 0) { g.fillStyle = '#e7c064'; g.fillRect(barX + 1, 5, bw, 1); }
  g.drawImage(hudImg('ic_gold'), 6, 10); drawText(g, cs, 12, 10, FONT_S); g.drawImage(hudImg('ic_gem'), gemX, 10); drawText(g, gs, gemX + 6, 10, FONT_S);
  HUD.el.stats.title = `Level ${lv.L} (${lv.xp}/${lv.need} XP) · ${S.coins | 0} coins · ${S.gems | 0} gems`;
};
HUD.drawClock = function () {   // the sun by day, the moon by night, and the time (12 hour)
  if (!HUD.el.clock || !hudImg('box_semi')) return;
  const hr = hourNow(), H = Math.floor(hr) % 24, t = (H % 12 || 12) + ':' + String(Math.floor((hr % 1) * 60)).padStart(2, '0'), day = H >= 6 && H < 19;
  const tw = textW(t, FONT_B), w = Math.max(48, 15 + tw + 6), g = HUD.canvas('clock', w, 18); nine(g, hudImg('box_semi'), 0, 0, w, 18, 7);
  const ic = hudImg(day ? 'ic_sun' : 'ic_moon'); g.drawImage(ic, 4, 4); drawText(g, t, 15 + Math.floor((w - 21 - tw) / 2), 4, FONT_B);
};
HUD.drawBag = function () {   // the bag button shows how full the bag is
  if (!HUD.el.bagc || !hudImg('sq_bag')) return; const g = HUD.canvas('bagc', 18, 18); g.drawImage(hudImg('sq_bag'), 0, 0);
  const t = bagUsed() + '/' + bagCap(), w = textW(t, FONT_S), full = bagUsed() >= bagCap();
  g.fillStyle = '#e1e1cc'; g.fillRect(16 - w - 1, 10, w + 2, 7); drawText(g, t, 16 - w, 11, FONT_S, full ? '#b0402f' : HUD_INK);
};
HUD.setTip = function (t) {   // the tip box under the level box: what you can do right here (hidden when there is nothing)
  const el = HUD.el.tip; if (!el) return; el.querySelector('span').textContent = t || ''; el.classList.toggle('show', !!t);
};

// ---- building the HUD -------------------------------------------------------------------------------------------------------------------
const SIDE_BTNS = [['emoji', 'Emotes', 'sq_emoji'], ['com', 'Community', 'sq_com'], ['chat', 'Chat', 'sq_chat'], ['log', 'Collection log', 'sq_log'], ['bag', 'Bag', 'sq_bag'], ['set', 'Settings', 'sq_set']];
HUD.fit = function () {
  HUD.u = Math.min(innerWidth, innerHeight) < 520 ? 2 : 3; document.documentElement.style.setProperty('--ui', HUD.u + 'px');
  HUD.drawStats(); HUD.drawClock(); HUD.drawBag();
};
HUD.init = function () {
  const tl = document.querySelector('#hud .tl'), tr = document.querySelector('#hud .tr');
  tl.insertAdjacentHTML('afterbegin', '<canvas id="hstats" class="hcv" data-act="hpanel:bag"></canvas><div id="htip" class="hbox"><img src="assets/ui/hud/ic_tip.png" alt=""><span></span></div>');
  tr.insertAdjacentHTML('afterbegin', '<canvas id="hclock" class="hcv"></canvas>');
  $('#menu').innerHTML = SIDE_BTNS.map(([k, n, img]) => `<button class="sq" data-act="hpanel:${k}" aria-label="${n}" title="${n}">${k === 'bag' ? '<canvas id="hbag" class="hcv"></canvas>' : `<img src="assets/ui/hud/${img}.png" alt="">`}</button>`).join('');
  HUD.el = { stats: $('#hstats'), clock: $('#hclock'), tip: $('#htip'), bagc: $('#hbag') };
  HUD.fit(); addEventListener('resize', HUD.fit); setInterval(HUD.drawClock, 15000);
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
HUD.panel = function (k) { const f = HUD['p_' + k]; if (!f) return; if (UI.isOpen) UI.close(); f(); sfx('pop'); };
HUD.p_log = function () {
  const list = HP.tab === 'salv' ? SALVAGE : ALL_ART, got = list.filter(i => found(i.id) || (S.mats[i.id] | 0) > 0).length, it = list[HP.sel] || list[0];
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
  UI.open('hlog', `${head('Collection')}<div class="tabs">${tabs}<span class="cnt">${got}/${list.length}</span></div>${card}<div class="grid">${grid}</div>`);
};
HUD.p_bag = function () {
  const lv = levelOf(S.xp), cap = bagCap(), items = [];
  SALVAGE.forEach(s => { if ((S.mats[s.id] | 0) > 0) items.push({ id: s.id, n: S.mats[s.id], name: s.name }); });
  S.arts.slice().reverse().forEach(a => items.push({ id: a.id, pct: a.pct, tier: a.tier, name: (a.tier > 1 ? tierName(a.id, a.tier) + ' ' : '') + ITEM[a.id].name }));
  const slots = Array.from({ length: Math.max(cap, items.length, BAGS.length ? cap : 0) }, (_, k) => { const it = items[k]; return `<div class="slot${k >= cap ? ' lk' : ''}" title="${it ? esc(it.name) : ''}">${it ? logPic(it.id, it.tier) + `<i>${it.n ? it.n : it.pct + '%'}</i>` : ''}</div>`; }).join('');
  const rows = [['Level', lv.L + ` <small>(${lv.xp}/${lv.need} XP)</small>`], ['Coins', S.coins | 0], ['Gems', S.gems | 0], ['Digs', S.stats.digs | 0], ['Site digs', S.stats.sdigs | 0], ['Mattock', esc(mattock().n)], ['Brush', esc(brush().n)]];
  UI.open('hbag', `${head('Bag')}<div class="bagtop"><canvas id="hme" width="48" height="72" data-act="hedit" title="Edit your character"></canvas><div class="grow"><b class="nm">${esc(S.name)}</b><button class="btn small" data-act="hedit">Edit look</button></div></div>
    <h3 class="sub">Carrying ${bagUsed()}/${cap}</h3><div class="grid bag">${slots}</div>
    <h3 class="sub">Stats</h3><div class="list">${rows.map(r => `<div class="row"><span class="grow">${r[0]}</span><b>${r[1]}</b></div>`).join('')}</div>`);
  const draw = () => { const c = document.getElementById('hme'); if (!c) { clearInterval(UI.crTimer); return; } const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, 48, 72); g.drawImage(heroSprite(0, Math.floor(Date.now() / 160) % 4 + 1), 0, 0, 48, 72); };
  clearInterval(UI.crTimer); UI.crTimer = setInterval(draw, 160); draw();
};
HUD.p_com = function () {
  const sets = EXHIBIT_SETS.map(([set, label]) => { const pieces = EXHIBITS.filter(e => e.set === set), have = pieces.filter(e => found(e.id)).length, p = exhibitPic(set);
    return `<div class="exh">${p ? pic(p, 'hx' + set + pieces.map(e => exFound(e.id) ? 1 : 0).join(''), 'pic ex') : ''}<b>${esc(label)}</b><small>${have}/${pieces.length}</small></div>`; }).join('');
  UI.open('hcom', `${head('Community')}<h3 class="sub">Permanent exhibits</h3><div class="exhs">${sets}</div><h3 class="sub">Season exhibit</h3><p class="note">Coming soon.</p>`);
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
