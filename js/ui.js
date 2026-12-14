'use strict';
const UI = { isOpen: false, cur: null, cr: null, crTimer: 0, hintTxt: '', actIcon: null, toastQ: [] };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const ACT_PNG = n => 'assets/ui/hud/btn_' + n.slice(1) + '.png';   // the round action button's pictures: rdig, rbrush, ruse (tools/action_buttons_export.py)
UI.init = function () {
  $('#act').insertAdjacentHTML('afterbegin', '<img id="acticon" alt="">'); $('#act').classList.add('round');
  $('#acticon').addEventListener('error', () => { const im = $('#acticon'), n = UI.actPic || 'rdig', f = im.dataset.fb | 0; im.dataset.fb = f + 1; if (f === 0) im.src = ACT_PNG(n) + '?r=' + Date.now(); else if (f === 1) im.src = actIcon(n).toDataURL(); });   // (its picture failed: tried once more from the server, then the stand-in drawn here, so the button never shows empty)   // (its picture failed: the stand-in drawn here instead, so the button never shows empty)   // (always the round button: the old square panel never shows)
  HUD.init();   // the level box, clock, tip and side buttons (js/hud.js)
  if (UI.refreshPortrait) UI.refreshPortrait(); if (typeof JR !== 'undefined') JR.load();
  document.addEventListener('click', UI.onClick);
  addEventListener('keydown', e => { if (e.code === 'Escape' && UI.isOpen && UI.cur !== 'creator') UI.close(); });
  document.body.classList.toggle('lefty', !!S.lefty);
  UI.refresh();
};

UI.refresh = function () {
  const m = $('#mats'); if (m) m.innerHTML = UI.matsHTML(); HUD.drawStats(); HUD.drawBag();
  if (UI.cur === 'camp') UI.renderCamp();
  if (UI.cur === 'shop' && UI.renderShop) UI.renderShop();
  if (UI.cur === 'equip') UI.renderEquip(); if (UI.cur === 'ward') UI.renderWardrobe();
  if (UI.cur === 'bench' && UI.openBench) UI.openBench(null, true); if (UI.cur === 'eqdbg' && UI.openEqDebug) UI.openEqDebug();
  saveState();
};

// The tip box under the level box is for getting going: always on in the walkthrough; then, while you are new (your first TIP_LEARN digs), each kind of tip shows
// for a few seconds the first TIP_TIMES times it comes up; after that it stays away, except for milestones (HUD.tipFlash: a new dig site open...).
const TIP_LEARN = 20, TIP_TIMES = 3, TIP_SECS = 5;
UI.setHint = function (t) {
  const tut = TUT.active(); t = (tut && TUT.tip()) || t; if (t === UI.hintTxt) return; UI.hintTxt = t;
  if (HUD.tipFlashing) return;   // (a milestone tip is up: it goes away by itself)
  if (tut) { HUD.setTip(t); return; }
  clearTimeout(UI.tipT); if (!t) { HUD.setTip(''); return; }
  const key = t.replace(/\d+/g, '#'), seen = S.tipSeen || (S.tipSeen = {});
  if ((S.stats.digs | 0) >= TIP_LEARN || (seen[key] | 0) >= TIP_TIMES) { HUD.setTip(''); return; }
  seen[key] = (seen[key] | 0) + 1; HUD.setTip(t); UI.tipT = setTimeout(() => { if (!HUD.tipFlashing) HUD.setTip(''); }, TIP_SECS * 1000);
};
// The pop-ups (finds, coins, level ups, unlocks): small pills stacked under the tip box in the top left, newest at the bottom; they fade on their own.
UI.pop = function (html, cls, ms) {
  const box = document.getElementById('pops'); if (!box) return; const d = document.createElement('div'); d.className = 'pop ' + (cls || ''); d.innerHTML = html; box.appendChild(d);
  setTimeout(() => d.classList.add('out'), ms || 2200); setTimeout(() => d.remove(), (ms || 2200) + 450); while (box.children.length > 4) box.firstChild.remove();
};
UI.toast = function (t, cls) { UI.pop(esc(t), cls); };
UI.note = function (label, name) { UI.pop(`<b>${esc(label)}:</b> ${esc(name)}`, 'gold', 4200); };   // "New dig site open: Hillside"
UI.banner = function (t, sub) { UI.pop(`<b>${esc(t)}</b>${sub ? ' ' + esc(sub) : ''}`, 'big', 3200); };   // the big moments (level up): the same pill, its title in bold
UI.gauge = function (pg) {   // the careful-brushing meter: a tall bar next to the action button, within thumb reach, with the needle on the left and the progress bar on the right (it turns from red through amber to green as it fills)
  const el = document.getElementById('bgame'); if (!el) return; if (!pg) { el.classList.add('hidden'); document.body.classList.remove('brushing'); return; }
  el.classList.remove('hidden'); document.body.classList.add('brushing'); document.getElementById('bgband').style.cssText = `bottom:${((pg.c - pg.w / 2) * 100).toFixed(1)}%;height:${(pg.w * 100).toFixed(1)}%`; document.getElementById('bgneedle').style.bottom = (pg.m * 100).toFixed(1) + '%'; el.classList.toggle('good', pg.cr > 0.8);
  const pr = document.getElementById('bgprog'); if (pr && pg.pr != null) { pr.style.height = (pg.pr * 100).toFixed(1) + '%'; pr.style.background = `hsl(${Math.round(8 + 108 * Math.pow(pg.pr, 1.2))} 55% ${48 + Math.round(6 * pg.pr)}%)`; el.classList.toggle('full', pg.pr > 0.97); el.classList.toggle('low', pg.pr < 0.18); }
};
UI.setAct = function (icon, prog, alert) {
  const a = $('#act');
  if (icon !== UI.actIcon) {
    UI.actIcon = icon; const rd = !icon ? (UI.actPic || 'rdig') : icon === 'beach' ? 'rdig' : /^brush\d$/.test(icon) ? 'rbrush' : 'ruse';   // (nothing to do here: the last picture, faded)   // the round buttons: dig, brush, and the hand for everything else
    if (rd && UI.actPic !== rd) { UI.actPic = rd; const im = $('#acticon'); delete im.dataset.fb; im.src = ACT_PNG(rd); }   // the picture file itself, not one copied through a canvas: on phones that run short of canvas memory (iOS, after a long session or with a big collection) a canvas copy comes out blank
    document.body.dataset.cur = icon ? rd : ''; a.classList.add('round', 'show'); a.classList.toggle('idle', !icon);   // the round button is always there (it went missing on some phones), faded when there is nothing to do where you stand   // (the pointer over the world shows what a click does)
  }
  $('#actbar').style.width = clamp(prog || 0, 0, 1) * 100 + '%'; a.classList.toggle('prog', prog != null && prog > 0); a.classList.toggle('alert', !!alert);
};

// ---- modal plumbing -------------------------------------------------------
function morph(a, b) {   // make a's insides match b's, touching only what differs (so pictures don't reload and nothing flashes)
  const an = [...a.childNodes], bn = [...b.childNodes];
  for (let i = 0; i < bn.length; i++) {
    const x = an[i], y = bn[i];
    if (!x) { a.appendChild(y.cloneNode(true)); continue; }
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) { a.replaceChild(y.cloneNode(true), x); continue; }
    if (x.nodeType === 3) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
    if (x.nodeType !== 1) continue;
    for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
    for (const at of [...y.attributes]) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
    if (x.tagName !== 'CANVAS') morph(x, y);
  }
  for (let i = an.length - 1; i >= bn.length; i--) a.removeChild(an[i]);
}
UI.open = function (type, html) {
  const cur = UI.isOpen && UI.cur === type && document.querySelector('#modal .sheet');
  if (cur) { const t = document.createElement('div'); t.innerHTML = html; morph(cur, t); if (typeof HUD !== 'undefined') requestAnimationFrame(() => HUD.snap(cur)); return; }   // the same window again: update it in place
  if (typeof joyReset === 'function') joyReset(); UI.cur = type; UI.isOpen = true; const m = $('#modal'); m.innerHTML = `<div class="sheet px" data-type="${type}">${html}</div>`; m.classList.remove('hidden');
  if (typeof HUD !== 'undefined') requestAnimationFrame(() => HUD.snap(document.querySelector('#modal .sheet')));   // (after its size is set)
  const sh = m.querySelector('.sheet'), wait = [...sh.querySelectorAll('img')].filter(i => !i.complete || !i.naturalWidth);   // a picture not ready yet: the window waits for it (a moment at most) and then shows whole, not piece by piece
  sh.style.visibility = 'hidden'; const two = new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));   // (and always a couple of frames, so its frame and buttons are drawn before it shows)
  Promise.race([Promise.all([two, ...wait.map(i => (i.decode ? i.decode() : Promise.resolve()).catch(() => {}))]), new Promise(r => setTimeout(r, 300))]).then(() => { if (sh.isConnected) sh.style.visibility = ''; });
};
UI.close = function () {
  if (!UI.isOpen) return; if (typeof WIN !== 'undefined') WIN.redraw = null;   // (a closed window is never drawn again on a resize: a phone's keyboard opening for the next window's text box would bring it back over that window)
  if (UI.journalClosed) UI.journalClosed(); if (UI.wantMe && UI.cur !== 'creator') { UI.wantMe = false; setTimeout(() => UI.openMe(true), 400); } clearInterval(UI.crTimer); UI.curTip = null; UI.isOpen = false; UI.cur = null; $('#modal').classList.add('hidden'); $('#modal').innerHTML = ''; saveState();
};
const head = (t, x) => `<div class="mh"><h2>${t}</h2>${x === false ? '' : '<button class="x" data-act="close" aria-label="Close">✕</button>'}</div>`;

UI.nearWin = function (e) {   // (14 Dec) a tap on the dark around a window closes it, but not one that just missed a tab or a button: within 14 px of the window counts as on it
  const x = e.clientX, y = e.clientY; if (x == null) return false; const m = document.getElementById('modal'); if (!m) return false;
  for (const el of m.querySelectorAll('*')) { const r = el.getBoundingClientRect(); if (r.width && r.height && x > r.left - 14 && x < r.right + 14 && y > r.top - 14 && y < r.bottom + 14) return true; }
  return false;
};
UI.onClick = function (e) {
  if (!e.target.closest('#emopop') && !e.target.closest('[data-act="hpanel:emoji"]') && typeof HUD !== 'undefined') HUD.emojiPop(false);   // (a tap anywhere else closes the emote pop-out)
  const b = e.target.closest('[data-act]'); if (!b) { if ((e.target.id === 'modal' || e.target.id === 'jr') && !UI.nearWin(e) && UI.cur !== 'creator' && UI.cur !== 'daily' && !(typeof KB !== 'undefined' && KB.live)) UI.close(); return; }   // (not while the chat is moving out of the keyboard's way)
  const [a, p1, p2, p3] = b.dataset.act.split(':'); sfx('ui');
  if (a === 'lwx') { const id = decodeURIComponent(b.dataset.act.slice(4)); UI.lwOpen = UI.lwOpen === id ? null : id; if (UI.lwLast && UI.isOpen) UI.listWin(UI.lwLast[0], UI.lwLast[1]); return; }   // (14 Dec) a shop row's whole description, opened under it (js/shop.js UI.listWin)
  if (HUD.click(a, p1, p2)) return; if (UI.gearClick && UI.gearClick(a, p1, p2)) return; if (UI.friendsClick && UI.friendsClick(a, p1, p2)) return; if (UI.journalClick && UI.journalClick(a, p1, p2)) return; if (a === 'tip' && UI.tipClick && UI.tipClick(p1)) return; if (UI.lbClick && UI.lbClick(a, p1)) return; if (UI.taskClick && UI.taskClick(a, p1, p2)) return; if (UI.chatClick && UI.chatClick(a)) return;
  switch (a) {
    case 'close': UI.close(); break;
    case 'open': UI['open' + p1[0].toUpperCase() + p1.slice(1)](p1 === 'me' ? false : undefined); break;
    case 'snd': S.sound = !S.sound; if (S.sound) audioInit(); UI.openGear(); break;
    case 'mehair': { const n = $('#mename').value; HERO.tint.hairStyle = p1; heroApply(); UI.openMe(UI.me.first); $('#mename').value = n; break; }
    case 'mecol': HERO.tint[p1] = p2; heroApply(); document.querySelectorAll('#modal .sw[data-act^="mecol:' + p1 + ':"]').forEach(b => b.classList.toggle('on', b.dataset.act === 'mecol:' + p1 + ':' + p2)); break;
    case 'meturn': UI.me.dir = (UI.me.dir + 1) % 4; UI.meDraw(); break;
    case 'merand': Object.assign(HERO.tint, randLook()); heroApply(); UI.meSync(); break;
    case 'mereset': for (const k in HERO.tint) delete HERO.tint[k]; heroApply(); UI.meSync(); break;
    case 'medone': UI.meDone(); break;
    default: if (UI.onClick2) UI.onClick2(a, p1, p2, p3);
  }
};

UI.openMe = function (first) {
  const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); UI.me = { dir: 0, first: !!first };
  const hs = HERO.tint.hairStyle || HAIR_STYLES[0], hh = HERO.hair[hs], picks = LOOK_ROLES.filter(r => r[0] === 'hair' ? hs !== 'none' && hh : (HERO.roles[r[0]] || []).length).map(([r, n]) => {   // a row of allowed colours per part, no free colour picker
    const cur = HERO.tint[r] || nearestIn(PALETTE[r], hex(r === 'hair' ? hh.main : heroRoleColor(r)));
    return `<div class="lk"><small>${n}</small><div class="sws">${PALETTE[r].map(c => `<button class="sw ${c === cur ? 'on' : ''}" style="background:${c}" data-act="mecol:${r}:${c}" aria-label="${n} ${c}"></button>`).join('')}</div></div>`;
  }).join('');
  UI.open('creator', `${head(first ? 'Make it yours' : 'Your look', !first)}${first ? '<p class="note">You are getting the hang of this! Pick a name and some clothes. You can change them later.</p>' : ''}
  <div class="crtop"><canvas id="meprev" width="96" height="144" data-act="meturn"></canvas>
  <div class="crform"><label>Name<input id="mename" maxlength="14" value="${esc(S.name)}" autocomplete="off" spellcheck="false"></label><div id="meerr" class="err"></div><div class="looks2">${picks}</div></div></div>
  <div class="chips" style="margin:6px 0"><small style="color:var(--muted);align-self:center">Hair</small>${["none", ...HAIR_STYLES].map(id => `<button class="chip ${hs === id ? "on" : ""}" data-act="mehair:${id}">${id === "none" ? "Bald" : id[0].toUpperCase() + id.slice(1)}</button>`).join("")}</div>
  <div class="foot"><button class="btn small" data-act="merand">Randomize</button><button class="btn small" data-act="mereset">Reset clothes</button></div>
  <button class="btn big" data-act="medone">${first ? 'Looks good!' : 'Save'}</button>`);
    clearInterval(UI.crTimer); UI.crTimer = setInterval(UI.meDraw, 160); UI.meDraw();
};
UI.meDraw = function () {
  const c = $('#meprev'); if (!c) return; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, c.width, c.height);
  const f = Math.floor(Date.now() / 160) % 4 + 1, spr = heroSprite([0, 2, 4, 6][UI.me.dir], f); g.drawImage(spr, 0, 0, 96, 144);
};
UI.meSync = function () { const n = $('#mename').value; UI.openMe(UI.me.first); $('#mename').value = n; };
UI.meDone = function () {
  const n = $('#mename').value.trim(), err = badName(n); if (err) { $('#meerr').textContent = err; sfx('no'); return; }
  if (n !== S.name && typeof CHAT !== 'undefined' && NET.on && !UI.meChecked) {   // a new name: asked of the island first (no one else may have it)
    $('#meerr').textContent = 'Checking the name…'; CHAT.checkName(n).then(why => { if (!$('#mename')) return; if (why) { $('#meerr').textContent = why === 'taken' ? 'Someone already has that name' : 'Please pick a different name'; sfx('no'); return; } UI.meChecked = true; UI.meDone(); UI.meChecked = false; }); return;
  }
  S.name = n; S.created = true; UI.close(); sfx('level'); UI.toast('Welcome, ' + n + '!', 'gold'); UI.refresh();
};
