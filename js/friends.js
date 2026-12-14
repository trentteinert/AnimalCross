'use strict';
// Players: tap someone to inspect them (their look, level and totals), add them as a friend, mute, block or report them.
// Who someone is to these is their friend key (fk: the server's short stand-in for their account or guest id, server/src/index.js friendKey), so it
// stays the same when they change their name. Kept in the save: S.friends / S.muted / S.blocked = { fk: name }.
// Friends: a request goes to them if they're on the island ('freq'); they say yes ('facc') and the server tells you both ('friend').
// The friends list opens from the players-online count by the clock: who's on now and where ('fon').
const FR = { cur: null, info: null, asked: {}, inc: {}, on: {}, rep: false, timer: 0 };
FR.muted = fk => !!fk && !!(S.muted && S.muted[fk] || S.blocked && S.blocked[fk]);
FR.blocked = fk => !!fk && !!(S.blocked && S.blocked[fk]);
const FR_AREA = { island: 'on the island', museum: 'in the museum' };

function tapPlayer(e) {   // a tap on another player opens their card
  if (UI.isOpen || !NPCS.length) return false; const wx = e.clientX / Z + Math.round(cam.x), wy = e.clientY / Z + Math.round(cam.y);
  const p = NPCS.filter(n => n.k === 'npc' && n.id && Math.abs(n.x - wx) < 9 && wy > n.y - 32 && wy < n.y + 3).sort((a, b) => Math.hypot(a.x - wx, a.y - 14 - wy) - Math.hypot(b.x - wx, b.y - 14 - wy))[0];
  if (!p) return false; FR.open(p); return true;
}
FR.open = function (p) {
  FR.cur = { id: p.id, fk: p.fk, n: p.name, look: p.look, acct: p.acct }; FR.info = null; FR.rep = false; sfx('pop');
  if (NET.on) NET.send({ t: 'inspect', id: p.id }); UI.openInspect();
};
FR.got = function (m) {
  if (m.t === 'inspect') { if (!FR.cur || m.id !== FR.cur.id) return; if (m.gone) { FR.info = { gone: true }; } else { FR.info = m; FR.cur.fk = m.fk || FR.cur.fk; FR.cur.n = m.n; FR.cur.look = m.look || FR.cur.look; } if (UI.cur === 'insp') UI.openInspect(); return; }
  if (m.t === 'freq') { if (!m.fk || FR.blocked(m.fk)) return; if (S.friends[m.fk]) { NET.send({ t: 'facc', id: m.id }); return; }   // (already friends here: just say yes)
    FR.inc[m.fk] = { id: m.id, n: m.n }; FR.bubble(`<b>${esc(m.n)}</b> asked to be your friend`, null, m.fk); FR.dot(); FR.redraw(); return; }
  if (m.t === 'friend') { if (!m.fk) return; const was = !!S.friends[m.fk]; S.friends[m.fk] = m.n; delete FR.inc[m.fk]; delete FR.asked[m.fk]; saveState(); if (!was) { FR.bubble(`You and <b>${esc(m.n)}</b> are friends now`); sfx('rare'); } FR.dot(); FR.redraw(); return; }
  if (m.t === 'fon') { FR.on = m.on || {}; if (UI.cur === 'friends') UI.openFriends(); return; }
  if (m.t === 'report') { UI.toast(m.ok ? 'Thanks: your report went to the moderators' : 'That report could not be sent right now', m.ok ? 'gold' : 'info'); return; }
};
FR.redraw = () => { if (UI.cur === 'insp') UI.openInspect(); else if (UI.cur === 'friends') UI.openFriends(); };

// ---- the player card ----
function frScene(c, look) {   // a little meadow behind them, and them standing in it
  const g2 = c.getContext('2d'), w = c.width, h = c.height; g2.imageSmoothingEnabled = false;
  const band = (y0, y1, col) => { g2.fillStyle = col; g2.fillRect(0, y0, w, y1 - y0); };
  // (12 Dec) the sky as it is on the island now: day, the warm colours of dusk and dawn, or night with the moon and stars; the ground darkens with it
  const hr = typeof hourNow === 'function' ? hourNow() : 12, sun = typeof sunAmt === 'function' ? sunAmt(hr) : 1, mix = (a, b, t) => { const p = q => [1, 3, 5].map(i => parseInt(q.slice(i, i + 2), 16)), A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; };
  const DAY = ['#9fd0ec', '#b6dcef', '#cfe7ef'], DUSK = ['#5d6aa6', '#d68c7c', '#f1b77e'], NIGHT = ['#121a38', '#1a254c', '#26325e'];
  const sky = DAY.map((c, i) => sun > 0.5 ? mix(DUSK[i], c, (sun - 0.5) * 2) : mix(NIGHT[i], DUSK[i], sun * 2));
  band(0, 12, sky[0]); band(12, 22, sky[1]); band(22, 36, sky[2]);   /* (down under the hills: there were gaps there) */
  if (sun > 0.25) { const sy = Math.round(5 + (1 - Math.min(1, (sun - 0.25) / 0.6)) * 16), am = hr < 12; g2.fillStyle = sun > 0.7 ? '#f6e08a' : '#f4a35e'; g2.fillRect(am ? 14 : w - 22, sy, 7, 7); g2.fillStyle = sun > 0.7 ? '#fbeeb4' : '#f8c486'; g2.fillRect(am ? 15 : w - 21, sy + 1, 5, 5); }   // the sun, low at dawn and dusk
  if (sun < 0.3) { const a = Math.min(1, (0.3 - sun) / 0.2); g2.globalAlpha = a; const MX = w - 24, MY = 4; ['.xxx.', 'xxxxx', 'xxx..', 'xxx..', 'xxxxx', '.xxx.'].forEach((r, y) => { for (let x = 0; x < 5; x++) if (r[x] === 'x') { g2.fillStyle = x < 2 ? '#f2f0dc' : '#d8d8c6'; g2.fillRect(MX + x, MY + y, 1, 1); } });   // the moon (a crescent)
    g2.fillStyle = '#f4f0d8'; for (let k = 0; k < 14; k++) { const x = (k * 37 + 11) % (w - 4), y = (k * 13 + 3) % 22; if (Math.abs(x - (w - 21)) > 6 || y > 12) g2.fillRect(x, y, 1, 1); } g2.globalAlpha = 1; }   // stars
  if (sun > 0.35) { g2.globalAlpha = Math.min(1, (sun - 0.35) / 0.3); g2.fillStyle = sun > 0.7 ? '#ffffff' : '#f6d6c4'; g2.fillRect(14, 7, 9, 2); g2.fillRect(16, 6, 5, 1); g2.fillRect(w - 52, 10, 8, 2); g2.globalAlpha = 1; }   // clouds
  for (let x = 0; x < w; x++) { const hy = 28 + Math.round(3 * Math.sin(x / 9) + 2 * Math.sin(x / 4.3)); g2.fillStyle = '#8dae78'; g2.fillRect(x, hy, 1, h - hy); }   // far hills
  band(36, h, '#9bbd6a'); g2.fillStyle = '#a8c876'; for (let x = 3; x < w; x += 11) g2.fillRect(x, 39 + (x % 3), 2, 1);   // the grass
  g2.fillStyle = '#b57b55'; g2.fillRect(0, 42, w, 2); g2.fillStyle = '#c48a5f'; g2.fillRect(0, 44, w, h - 44);   // the path they stand on
  g2.fillStyle = 'rgba(40,30,20,.25)'; g2.fillRect(Math.round(w / 2) - 6, 41, 12, 2);   // their shadow
  try { const sp = heroSprite(0, 0, look); g2.drawImage(sp, Math.round(w / 2 - sp.width / 2), 42 - sp.height); } catch (e) { }
  if (sun < 0.95) { g2.globalCompositeOperation = 'multiply'; g2.fillStyle = sun > 0.5 ? mix('#d8a888', '#ffffff', (sun - 0.5) * 2) : mix('#7078a8', '#d8a888', sun * 2); g2.fillRect(0, 24, w, h - 24); g2.globalCompositeOperation = 'source-over'; }   // the ground (and them) in the light of the hour
}
const frMonth = t => { const d = new Date(t); return d.toLocaleString('en-US', { month: 'short' }) + ' ' + d.getFullYear(); };
UI.openInspect = function () {
  const c = FR.cur; if (!c) return; const i = FR.info, W = 136, fk = c.fk, fr = fk && S.friends[fk], mute = !!(fk && S.muted[fk]);
  let h = `<b class="ct" style="${cp(6, 4, W - 26, 12)}">Player</b><button class="cx" data-act="close" aria-label="Close" style="${cp(W - 16, 4, 12, 12)}"></button>`
    + `<i class="cpanel" style="${cp(7, 19, W - 14, 50)}"></i><canvas id="frscene" width="${W - 18}" height="46" style="${cp(9, 21, W - 18, 46)}"></canvas>`
    + `<b class="frname" style="${cp(W / 2 - 36, 64, 72, 12)}">${esc(c.n)}</b>`;
  const chip = (x, y, w, t, ic) => `<span class="frchip" style="${cp(x, y, w, 11)}">${ic ? `<img src="assets/ui/hud/${ic}.png" alt="">` : ''}${t}</span>`;
  if (!i) h += `<span class="frsub" style="${cp(8, 84, W - 16, 8)}">Looking them up…</span>`;
  else if (i.gone) h += `<span class="frsub" style="${cp(8, 84, W - 16, 8)}">They've left the island</span>`;
  else { const cw = (W - 18) / 3;
    h += chip(8, 81, cw, `Lv ${i.lv || 1}`) + chip(9 + cw, 81, cw, `${i.fi} finds`) + chip(10 + 2 * cw, 81, cw, `${i.dn} in museum`)
      + chip(9 + cw, 94, cw, `${i.ku} kudos`, 'ic_kudos')
      + `<span class="frsub" style="${cp(8, 107, W - 16, 8)}">${i.sn ? 'Digging since ' + frMonth(i.sn) : ''}${i.acct ? '' : (i.sn ? ' · ' : '') + 'Playing as a guest'}</span>`; }
  const big = fr ? { l: 'Friends ✓', a: 'frx' } : FR.inc[fk] ? { l: 'Accept friend request', a: 'fracc', cls: 'go' } : FR.asked[fk] ? { l: 'Asked', dis: true } : { l: 'Add friend', a: 'fradd', cls: 'go' };
  h += `<button class="spill${big.cls ? ' ' + big.cls : ''}${big.dis || !fk || !NET.on ? ' dis' : ''}" ${big.a && fk && NET.on ? `data-act="${big.a}"` : ''} style="${cp(8, 117, W - 16, 12)}">${big.l}</button>`;
  const bw = (W - 20) / 3;
  if (FR.rep) h += `<span class="frsub" style="${cp(8, 132, W - 16, 7)}">Report for:</span>` + [['chat', 'Rude chat'], ['name', 'Bad name'], ['cheat', 'Cheating']].map(([k, l], n) => `<button class="spill" data-act="frrep:${k}" style="${cp(8 + n * (bw + 2), 140, bw, 11)}">${l}</button>`).join('')
    + `<button class="spill" data-act="frrep:" style="${cp(8, 153, W - 16, 11)}">Cancel</button>`;
  else h += `<button class="spill" data-act="frmute" style="${cp(8, 133, bw, 11)}">${mute ? 'Unmute' : 'Mute'}</button><button class="spill frbad" data-act="frblock" style="${cp(10 + bw, 133, bw, 11)}">Block</button><button class="spill" data-act="frreport" style="${cp(12 + 2 * bw, 133, bw, 11)}">Report</button>`;
  const H = FR.rep ? 169 : 149;
  UI.open('insp', h); const sh = document.querySelector('#modal .sheet'); if (sh) { sh.classList.remove('win', 'bpk', 'com'); sh.classList.add('clog', 'shop2', 'frw'); sh.style.width = `calc(var(--cu)*${W})`; sh.style.height = `calc(var(--cu)*${H})`; }
  const cv = document.getElementById('frscene'); if (cv) frScene(cv, c.look);
};

// ---- the friends list ----
UI.openFriends = function () {
  const W = 136, fs = Object.entries(S.friends || {}), inc = Object.entries(FR.inc), bl = Object.entries(S.blocked || {});
  const rows = []; let y = 22;
  const line = (t, cls) => { rows.push(`<span class="frhead${cls ? ' ' + cls : ''}" style="${cp(9, y, W - 18, 8)}">${t}</span>`); y += 9; };
  if (inc.length) { line('Friend requests'); for (const [fk, r] of inc) { rows.push(`<span class="frrow" style="${cp(9, y, W - 64, 11)}">${esc(r.n)}</span><button class="spill go" data-act="fraccl:${fk}" style="${cp(W - 54, y, 22, 11)}">Yes</button><button class="spill" data-act="frno:${fk}" style="${cp(W - 30, y, 21, 11)}">No</button>`); y += 13; } y += 2; }
  line(`Friends (${fs.length})`);
  if (!fs.length) { rows.push(`<span class="frsub l" style="${cp(9, y, W - 18, 14)}">None yet. Tap someone on the island to see their card and add them.</span>`); y += 16; }
  fs.sort((a, b) => (FR.on[b[0]] ? 1 : 0) - (FR.on[a[0]] ? 1 : 0) || a[1].localeCompare(b[1]));
  for (const [fk, n] of fs) { const o = FR.on[fk]; rows.push(`<span class="frrow" style="${cp(9, y, W - 46, 11)}"><i class="frdot${o ? ' on' : ''}"></i>${esc(o ? o.n : n)}<small>${o ? FR_AREA[o.a] || 'online' : 'offline'}</small></span><button class="spill" data-act="frrm:${fk}" style="${cp(W - 36, y, 27, 11)}">Remove</button>`); y += 13; }
  if (bl.length) { y += 2; line(`Blocked (${bl.length})`); for (const [fk, n] of bl) { rows.push(`<span class="frrow" style="${cp(9, y, W - 46, 11)}">${esc(n)}</span><button class="spill" data-act="frunb:${fk}" style="${cp(W - 36, y, 27, 11)}">Unblock</button>`); y += 13; } }
  const H = Math.max(80, y + 8);
  const h = `<b class="ct" style="${cp(6, 4, W - 26, 12)}">Friends</b><button class="cx" data-act="close" aria-label="Close" style="${cp(W - 16, 4, 12, 12)}"></button><i class="cpanel" style="${cp(5, 18, W - 10, H - 22)}"></i>` + rows.join('');
  UI.open('friends', h); const sh = document.querySelector('#modal .sheet'); if (sh) { sh.classList.remove('win', 'bpk', 'com'); sh.classList.add('clog', 'shop2', 'frw'); sh.style.width = `calc(var(--cu)*${W})`; sh.style.height = `calc(var(--cu)*${H})`; }
  if (!FR.timer) FR.timer = setInterval(() => { if (UI.cur !== 'friends') { clearInterval(FR.timer); FR.timer = 0; return; } FR.ask(); }, 10000);
};
FR.ask = () => { const ks = Object.keys(S.friends || {}); if (NET.on && ks.length) NET.send({ t: 'fon', ks }); };
FR.openList = () => { FR.ask(); UI.openFriends(); sfx('pop'); };
FR.honHit = function (e) {   // (14 Dec) the players-online count's tap area: from a little left of the dot to the map's arrow, the box's whole height (it was just the dot and number, and taps opened the map)
  const h = document.getElementById('hon'), bx = document.getElementById('hmini'); if (!h || !bx || !h.offsetParent || e.clientX == null) return false;
  const r = h.getBoundingClientRect(), B = bx.getBoundingClientRect(), ch = bx.querySelector('.mchev'), cl = ch ? ch.getBoundingClientRect().left : r.right + 6, mr = bx.querySelector('.mrow'), M = mr ? mr.getBoundingClientRect() : B;
  return e.clientX >= r.left - 16 && e.clientX < cl - 1 && e.clientY >= Math.max(B.top, M.top - 8) && e.clientY <= Math.min(B.bottom, M.bottom + 8);
};
document.addEventListener('pointerdown', e => { if ((e.target.closest && e.target.closest('#hon') || FR.honHit(e)) && !UI.isOpen) { e.preventDefault(); e.stopPropagation(); FR.honDown = Date.now(); FR.openList(); } }, true);
document.addEventListener('click', e => { if (FR.honDown && Date.now() - FR.honDown < 700 && FR.honHit(e)) { e.preventDefault(); e.stopPropagation(); } }, true);   // (and the click that follows doesn't open the map as well)   // (the players-online count by the clock opens the friends list; the rest of that box still opens the map)

UI.friendsClick = function (a, p1) {
  const c = FR.cur, fk = c && c.fk;
  switch (a) {
    case 'fradd': if (!fk) return true; FR.asked[fk] = true; NET.send({ t: 'freq', id: c.id }); UI.toast(`Friend request sent to ${c.n}`, 'gold'); UI.openInspect(); return true;
    case 'fracc': { const r = FR.inc[fk]; if (r) NET.send({ t: 'facc', id: r.id, fk }); return true; }
    case 'fraccl': { const r = FR.inc[p1]; if (r) NET.send({ t: 'facc', id: r.id, fk: p1 }); return true; }
    case 'frno': delete FR.inc[p1]; FR.dot(); UI.openFriends(); return true;
    case 'frx': UI.toast(`You and ${c.n} are friends. Remove them from the friends list by the clock`, 'info'); return true;
    case 'frrm': delete S.friends[p1]; saveState(); UI.openFriends(); return true;
    case 'frunb': delete S.blocked[p1]; saveState(); UI.openFriends(); return true;
    case 'frmute': if (!fk) return true; if (S.muted[fk]) delete S.muted[fk]; else S.muted[fk] = c.n; saveState(); UI.toast(S.muted[fk] ? `${c.n} is muted: you won't see their chat or emotes` : `${c.n} isn't muted any more`, 'info'); UI.openInspect(); return true;
    case 'frblock': if (!fk) return true; S.blocked[fk] = c.n; delete S.friends[fk]; delete FR.inc[fk]; saveState(); UI.close(); UI.toast(`${c.n} is blocked: you won't see them or their chat. Unblock in the friends list by the clock`, 'info'); return true;
    case 'frreport': FR.rep = true; UI.openInspect(); return true;
    case 'frrep': FR.rep = false; if (p1 && c) { NET.send({ t: 'report', id: c.id, why: { chat: 'Rude chat', name: 'Bad name', cheat: 'Cheating' }[p1] }); } UI.openInspect(); return true;
  }
  return false;
};

// (14 Dec) friend news: a speech bubble drops out of the players-online dot by the clock (its tail pointing at it), stays a few seconds, and shrinks back into it
// (the way a new find tucks into the Log button). Tap it to open the friends list. While a request waits, the dot has a little "!".
FR.bq = [];
FR.bubble = function (html, sub, ask) { FR.bq.push([html, sub, ask]); if (FR.bq.length === 1) FR.bubNext(); };
FR.bubNext = function () {
  const q = FR.bq[0]; if (!q) return; const hon = document.getElementById('hon'); sfx('pop');
  const done = () => { FR.bq.shift(); if (FR.bq.length) setTimeout(FR.bubNext, 250); };
  if (!hon || !hon.offsetParent) { UI.toast(q[0].replace(/<[^>]+>/g, ''), 'gold'); setTimeout(done, 1200); return; }
  const r = hon.getBoundingClientRect(), el = document.createElement('div'); el.className = 'frbub px';
  el.innerHTML = `<div class="frbt"><span>${q[0]}</span>${q[1] ? `<small>${q[1]}</small>` : ''}</div>` + (q[2] ? `<button class="frb yes" aria-label="Accept"></button><button class="frb no" aria-label="Decline"></button>` : '');
  if (q[2]) el.classList.add('ask'); document.body.appendChild(el);
  const w = el.offsetWidth, cx = r.left + r.width / 2, left = Math.max(8, Math.min(innerWidth - w - 8, cx - w / 2));
  el.style.left = left + 'px'; el.style.top = (r.bottom + 10) + 'px'; el.style.setProperty('--tail', (cx - left) + 'px'); el.style.transformOrigin = `${cx - left}px -8px`;
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
  const tuck = () => { if (!el.isConnected) return; el.classList.remove('in'); el.classList.add('out'); hon.classList.remove('pulse'); void hon.offsetWidth; hon.classList.add('pulse'); setTimeout(() => { el.remove(); hon.classList.remove('pulse'); done(); }, 420); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); clearTimeout(el._t);
    const yes = e.target.closest('.yes'), no = e.target.closest('.no'), fk = q[2], r = fk && FR.inc[fk];   // (14 Dec) a request: the green tick says yes, the red cross no, right there; the rest of the bubble opens the friends list
    if (yes && r) { NET.send({ t: 'facc', id: r.id, fk }); sfx('pop'); tuck(); return; }
    if (no && fk) { delete FR.inc[fk]; FR.dot(); FR.redraw(); sfx('ui'); tuck(); return; }
    el.remove(); done(); if (!UI.isOpen) FR.openList(); });
  ['touchstart', 'touchend', 'click', 'mousedown'].forEach(ev => el.addEventListener(ev, e => e.stopPropagation()));   // (a tap on the bubble isn't a tap on the ground)
  el._t = setTimeout(tuck, q[2] ? 9000 : 4200);   // (a request stays longer: time to answer it)
};
FR.dot = function () { const hon = document.getElementById('hon'); if (hon) hon.classList.toggle('frreq', Object.keys(FR.inc || {}).length > 0); };
