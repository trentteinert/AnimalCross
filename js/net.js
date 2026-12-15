// Multiplayer: the other diggers on your island, through the island server (server/src/index.js, a Cloudflare Durable Object).
// You see them walk about with their names and looks, their emotes and show-offs, and the holes they dig. A dig spot is one digger's at a time:
// the server says whose it is, so two people can't dig the same hole. With no server (NET_URL empty, or it can't be reached) the game plays on its own.
const NET = { ws: null, id: null, on: false, peers: new Map(), locks: new Map(), holes: new Map(), retry: 1, mvT: 0, lookT: 0, last: '', look: '' };
const netKey = (a, tx, ty) => a + ':' + tx + ':' + ty;
NET.send = m => { if (NET.ws && NET.ws.readyState === 1) try { NET.ws.send(JSON.stringify(m)); } catch (e) { } };
NET.connect = function () {
  if (!NET_URL || NET.ws || !ME) return;
  let ws; try { ws = new WebSocket(NET_URL); } catch (e) { return; }
  NET.ws = ws;
  ws.onopen = async () => { NET.retry = 1; NET.last = ''; NET.look = JSON.stringify([S.name, netLook()]); const tok = typeof AUTH !== 'undefined' ? await AUTH.token() : null; if (!S.pid) { S.pid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); saveState(); } NET.send({ t: 'hello', dev: netDev(), pid: S.pid, name: S.name, look: netLook(), x: ME.x, y: ME.y, d: ME.dir, a: AREA, e: Math.round(ME.elev || 0), tok }); };   // (signed in: your access token, so the island knows it is you)
  clearInterval(NET.hb); NET.hb = setInterval(() => { if (ws.readyState === 1) try { ws.send('ping'); } catch (e) { } }, 20000);   // the heartbeat: tells the server this game is still here (it drops the quiet ones)
  ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } NET.handle(m); };
  ws.onclose = () => { if (NET.kicked || NET.napping) { NET.ws = null; NET.on = false; NET.peers.clear(); NPCS.length = 0; return; } NET.ws = null; NET.on = false; NET.peers.clear(); NET.locks.clear(); NPCS.length = 0; NET.retry = Math.min(30, NET.retry * 2); setTimeout(NET.connect, NET.retry * 1000); };   // (tries again, waiting longer each time)
};
NET.stop = function (title, text, btn, alt) {   // this window stops (no more saving here, no more trying to reconnect) and shows why, with a button that starts it again (alt: [label, fn], a second, quieter button)
  NET.kicked = true; SAVE_LOCK = true; if (typeof AUTH !== 'undefined') AUTH.ready = false; try { NET.ws && NET.ws.close(); } catch (e) { }
  const old = document.getElementById('kicked'); if (old) old.remove(); const d = document.createElement('div'); d.id = 'kicked';
  d.innerHTML = `<div class="kbox"><b>${title}</b><p>${text}</p><button>${btn}</button>${alt ? `<button class="kalt">${alt[0]}</button>` : ''}</div>`;
  d.querySelector('button').onclick = () => location.reload(); if (alt) d.querySelector('.kalt').onclick = alt[1]; document.body.appendChild(d);   // (starting again loads the newest save: js/auth.js)
};
NET.kickedOut = () => NET.stop('You are playing somewhere else', 'Kudos was opened in another window on this device, so this one has stopped.', 'Play here instead');
NET.inUse = () => NET.stop('Your account is in use', 'Someone is playing on your account on another device right now. It frees up when they log out, or after a minute away from the game there.', 'Try again',
  ['Play logged out', () => { if (typeof AUTH !== 'undefined' && AUTH.guestHere) AUTH.guestHere(); }]);
// (10 Dec) One active game an account: the server turns away a second device while the first is in use (server/src/index.js: 'inuse'). A game with no input
// for NET_AFK leaves the island (you stay signed in) and frees the account; tapping "Keep playing" starts it again. The same device (netDev) just takes over.
const NET_AFK = 60;   // seconds with no input before you count as away
function netDev() { try { let d = localStorage.getItem('littledig.dev'); if (!d) { d = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem('littledig.dev', d); } return d; } catch (e) { return ''; } }   // this device (not in the save: a save moves between devices with your account)
NET.input = function () { const now = Date.now(); NET.inT = now; if (NET.on && now - (NET.actT || 0) > 10000) { NET.actT = now; NET.send({ t: 'act' }); } };
['pointerdown', 'touchstart', 'keydown', 'wheel'].forEach(ev => addEventListener(ev, NET.input, { capture: true, passive: true })); NET.inT = Date.now();
// Switching to another app and back is not "away": the game says goodbye while hidden (freeing the account, as being away does) and on coming back says hello again quietly, no window, no reload
NET.visT = Date.now();
document.addEventListener('visibilitychange', () => {
  const now = Date.now(); NET.visT = now; NET.inT = now;
  if (document.hidden) { NET.hidT = now; return; }
  if (NET.napping) { NET.napping = false; NET.ws = null; }
  if (!NET.kicked && !NET.ws && NET_URL) { NET.retry = 0.5; setTimeout(() => { if (!NET.ws && !NET.kicked) NET.connect(); }, 50); }   // (the phone dropped the connection while the game was in the background: straight back)
});
setInterval(() => {
  if (document.hidden && !NET.napping && NET.ws && NET.hidT && Date.now() - NET.hidT > 45000) { NET.napping = true; try { NET.ws.close(); } catch (e) { } }   // (14 Dec) left in the background (another tab, the phone's app switcher): after 45 s the game leaves the island quietly, and comes straight back when you return. Its heartbeat kept going, so others saw you frozen there for as long as the tab stayed open
  if (document.hidden || Date.now() - NET.visT < 5000) { NET.inT = Math.max(NET.inT, Date.now() - 1000); return; }   // (hidden, or just back: the clock for being away starts now)
  if (A && A !== NET.aRef) { NET.aRef = A; NET.aT0 = Date.now(); }
  if ((A && Date.now() - NET.aT0 < 90000) || (ME && ME.moving)) NET.inT = Date.now();   /* (an action counts as playing, but not one that has somehow gone on for minutes) */ if (!NET.kicked && NET.on && Date.now() - NET.inT > NET_AFK * 1000) NET.stop('You are away', 'You left the island after a minute without playing.' + (typeof AUTH !== 'undefined' && AUTH.user() ? ' You are still signed in.' : ''), 'Keep playing'); }, 2000);   // (digging, even hands-off at a big find, counts as playing; so does walking, as a finger held on the joystick sends no new touches)
const netLook = () => Object.assign({}, HERO.tint, { rk: String(typeof RANKS !== 'undefined' && S.ach ? rankOf(rankPts()) : 0), lv: String(levelOf(S.xp).L), pet: S.petOut || '', petn: S.petOut && typeof petNameOwn === 'function' ? petNameOwn(S.petOut).replace(/ /g, '_') : '' });   /* (15 Dec) his name: spaces sent as _ (the server keeps only word characters) */   // your look, plus your rank (js/tasks.js) and level, which others show by your name
const netSelf = n => !!n && n === S.name;   // a copy of you (your own game open elsewhere, or a connection the server has not dropped yet): not shown
function netPeer(p) {   // another digger, as the game draws people (see drawChar: an 'npc' with its own look)
  if (netSelf(p.name)) { NET.peers.delete(p.id); return null; }
  const o = NET.peers.get(p.id) || { k: 'npc', id: p.id, t: 0, bubble: null, bt: 0, sub: 0 };
  Object.assign(o, { fk: p.fk || o.fk || '', acct: !!p.acct, name: p.name || 'Digger', look: cleanLook(p.look || {}), pet: p.look && p.look.pet || null, petN: p.look && p.look.petn || '', rk: p.look && /^\d{1,2}$/.test(p.look.rk) ? +p.look.rk : 0, lv: p.look && /^\d{1,4}$/.test(p.look.lv) ? +p.look.lv : 0, a: p.a || 'island' });
  if (o.x == null) { o.x = p.x; o.y = p.y; } o.seen = performance.now(); o.tx = p.x; o.ty = p.y; o.dir = p.d || 'd'; o.m = !!p.m; o.elev = p.e || 0; o.ac = p.ac || '';
  NET.peers.set(p.id, o); return o;
}
function netHole(h) {   // a hole someone dug: kept until it refills, and shown while you are in its area
  const until = performance.now() / 1000 + Math.max(0, h.left) / 1000; NET.holes.set(netKey(h.a, h.tx, h.ty), { tx: h.tx, ty: h.ty, a: h.a, e: h.e || 0, until });
  if (h.a === AREA && !holeAt(h.tx, h.ty)) HOLES.push({ tx: h.tx, ty: h.ty, t: Math.max(0, HOLE_LIFE - h.left / 1000), e: h.e || 0 });
}
NET.enterArea = function () {   // back in a place: the holes dug there while you were away
  const now = performance.now() / 1000;
  for (const [k, h] of NET.holes) { if (h.until <= now) { NET.holes.delete(k); continue; } if (h.a === AREA && !holeAt(h.tx, h.ty)) HOLES.push({ tx: h.tx, ty: h.ty, t: HOLE_LIFE - (h.until - now), e: h.e }); }
  NET.last = '';
};
NET.handle = function (m) {
  const p = m.id && NET.peers.get(m.id);
  switch (m.t) {
    case 'wish': if (typeof wishGot === 'function') wishGot(m.w); return;   // the island's wishing well (js/well.js)
    case 'seas': if (typeof bigSeasGot === 'function') bigSeasGot(m.s); return;   // the island's season exhibit count (js/bigfind.js)
    case 'big': if (typeof bigGot === 'function') bigGot(m); return;
    case 'bignext': if (typeof bigNextGot === 'function') bigNextGot(m); return;   // (14 Dec) when the island's next big find can turn up   // the island's big find (js/bigfind.js)
    case 'welcome': NET.id = m.id; NET.on = true; NET.peers.clear(); (m.players || []).forEach(netPeer); (m.holes || []).forEach(netHole); NET.locks.clear(); (m.locks || []).forEach(l => NET.locks.set(netKey(l.a, l.tx, l.ty), l.by)); if (typeof bigNextGot === 'function' && m.bigNext != null) bigNextGot({ at: m.bigNext }); if (typeof bigGot === 'function' && 'big' in m) bigGot({ b: m.big, join: true }); if (typeof bigSeasGot === 'function' && m.seas) bigSeasGot(m.seas); if (typeof wishGot === 'function' && m.wish) wishGot(m.wish); if (typeof LB !== 'undefined') LB.push(true); return;
    case 'lb': if (typeof LB !== 'undefined') LB.got(m); return;
    case 'chat': if (typeof FR !== 'undefined' && p && FR.muted(p.fk)) return; if (typeof CHAT !== 'undefined') CHAT.got(m); return;   // (muted or blocked: their chat isn't shown)
    case 'inspect': case 'freq': case 'friend': case 'fon': case 'report': if (typeof FR !== 'undefined') FR.got(m); return;   // inspecting players, friends (js/friends.js)   // chat, and your name (js/chat.js)
    case 'chat-no': if (typeof CHAT !== 'undefined') CHAT.no(m); return;
    case 'namechk': if (typeof CHAT !== 'undefined') CHAT.nameAnswer(m); return;
    case 'rename': if (typeof CHAT !== 'undefined') CHAT.renamed(m); return;
    case 'inuse': NET.inUse(); return;   // your account is being played on another device
    case 'kicked': NET.kickedOut(); return;   // you opened the game somewhere else   // the leaderboard (js/boards.js)
    case 'join': netPeer(m.p); return;
    case 'leave': NET.peers.delete(m.id); return;
    case 'mv': if (p) { p.seen = performance.now(); const far = p.a !== m.a || Math.hypot(m.x - p.x, m.y - p.y) > 80; p.tx = m.x; p.ty = m.y; p.dir = m.d; p.m = m.m; p.a = m.a; p.elev = m.e || 0; p.ac = typeof m.ac === 'string' ? m.ac : ''; if (far) { p.x = m.x; p.y = m.y; } } return;   // (a jump, or into another place: no gliding there)
    case 'look': if (p && netSelf(m.name)) { NET.peers.delete(m.id); return; } if (p) { p.name = m.name; p.look = cleanLook(m.look || {}); p.pet = m.look && m.look.pet || null; p.petN = m.look && m.look.petn || ''; p.rk = m.look && /^\d{1,2}$/.test(m.look.rk) ? +m.look.rk : 0; p.lv = m.look && /^\d{1,4}$/.test(m.look.lv) ? +m.look.lv : 0; } return;
    case 'emo': if (p && !(typeof FR !== 'undefined' && FR.muted(p.fk))) { p.bubble = m.e; p.bt = 2.6; } return;
    case 'found': if (p && typeof m.item === 'string' && m.item.startsWith('att.') && typeof ATT !== 'undefined' && ATT[m.item.slice(4)] && p.a === AREA && ME) {   /* (15 Dec) someone dug up a broken attachment: same zone rule as finds */
      const zMe = digZoneAt(ME.x, ME.y), zP = digZoneAt(p.x, p.y), near = zMe ? zP === zMe : Math.hypot(p.x - ME.x, p.y - ME.y) < 320; if (near) NET.attLine(p.name, m.item.slice(4)); return; }
    case 'found': if (p && ITEM[m.item] && p.a === AREA && ME) {   // (13 Dec) someone dug something up: shown if they're in your zone (or close by, off the zones)
      const zMe = digZoneAt(ME.x, ME.y), zP = digZoneAt(p.x, p.y), near = zMe ? zP === zMe : Math.hypot(p.x - ME.x, p.y - ME.y) < 320; if (!near) return;
      NET.foundLine(p.name, m.item, m.tier, m.pct);
    } return;
    case 'show': if (p && ITEM[m.item]) {
      const it = ITEM[m.item], name = (m.tier > 1 && tierName(m.item, m.tier) ? tierName(m.item, m.tier) + ' ' : '') + it.name, col = it.ex ? '#e8d49a' : RAR[it.r | 0].c;
      HUD.chat(p.name, it.ex ? `is showing off a piece of the ${esc(it.set)}: <i style="color:${col}">${esc(name)}</i>` : `is showing off a <i style="color:${col}">${esc(name)}</i> (${m.pct | 0}%)`);
      if (p.a === AREA) burst(p.x, p.y - 36, RAR[it.r | 0].c, 10, 50, 0.8, 50, 1);
    } return;
    case 'hole': NET.locks.delete(netKey(m.a, m.tx, m.ty)); netHole(m); return;
    case 'lock': NET.locks.set(netKey(m.a, m.tx, m.ty), m.by); return;
    case 'unlock': NET.locks.delete(netKey(m.a, m.tx, m.ty)); return;
    case 'dig-no':   // someone else got there first (or it was just dug): stop
      if (A && A.k === 'dig' && !A.holed && A.tx === m.tx && A.ty === m.ty) { A.netNo = true; endAct(m.why === 'dug' ? 'Already dug. Pick another spot' : 'Someone is already digging here'); sfx('no'); }
      if (m.why === 'dug' && m.a === AREA && !holeAt(m.tx, m.ty)) HOLES.push({ tx: m.tx, ty: m.ty, t: HOLE_LIFE - 20, e: 0 });
      return;
  }
};
NET.reconnect = () => { if (NET.ws) { NET.retry = 0.5; try { NET.ws.close(); } catch (e) { } } };   // (signed in or out: say hello again as who you are now)
NET.busy = (tx, ty) => { const b = NET.locks.get(netKey(AREA, tx, ty)); return !!b && b !== NET.id; };   // someone else is digging there
NET.digStart = a => NET.send({ t: 'dig', tx: a.tx, ty: a.ty, a: AREA, e: a.e || 0 });
NET.dug = a => NET.send({ t: 'dug', tx: a.tx, ty: a.ty, a: AREA, e: a.e || 0 });
NET.undig = a => { if (!a.netNo) NET.send({ t: 'undig', tx: a.tx, ty: a.ty, a: AREA }); };
function netAct() {   // what you are doing, for the others to draw: digging ('d.<dir>.<frame>') or holding up a find ('h.<id>.<tier>.<pct>.<pose>.<kind>'), else ''
  if (A && A.k === 'dig' && digAnim(A.dir)) return 'd.' + A.dir + '.' + digFrameE(A);
  const h = ME.hold; if (h && h.res && h.res.id) return ['h', h.res.id, h.res.tier | 0 || 1, h.res.pct | 0, h.pose ? 1 : 0, h.res.kind === 'artifact' ? 'a' : 'm'].join('.');
  return '';
}
function netHold(p, dt) {   // another player's held-up find, from their action
  const q = p.ac ? p.ac.split('.') : null;
  if (!q || q[0] !== 'h' || !ITEM[q[1]]) { p.hold = null; return; }
  if (!p.hold || p.hold.key !== p.ac) p.hold = { key: p.ac, t: 0, dur: 99, res: { id: q[1], tier: +q[2] || 1, pct: +q[3] || 0, kind: q[5] === 'a' ? 'artifact' : 'mat' }, pose: q[4] === '1' ? { dir: 'd', hands: DIGD.hands } : null };
  p.hold.t += dt;
}
NET.tick = function (dt) {
  if (!NET_URL) return; if (!NET.ws && !NET.started) { NET.started = true; NET.connect(); }
  if (NET.on) {
    NET.mvT -= dt; const st = [Math.round(ME.x * 2) / 2, Math.round(ME.y * 2) / 2, ME.dir, !!ME.moving, AREA, Math.round(ME.elev || 0), netAct()], key = st.join();
    if (NET.mvT <= 0 && key !== NET.last) { NET.mvT = 0.1; NET.last = key; NET.send({ t: 'mv', x: st[0], y: st[1], d: st[2], m: st[3], a: st[4], e: st[5], ac: st[6] }); }   // ten times a second at most, and only when something changed
    NET.lookT -= dt; if (NET.lookT <= 0) { NET.lookT = 1; const lk = JSON.stringify([S.name, netLook()]); if (lk !== NET.look) { NET.look = lk; NET.send({ t: 'look', name: S.name, look: netLook() }); } }
  }
  NPCS.length = 0; const best = new Map();   // one person per name: if the server still has an old copy of someone (a connection it has not dropped yet), only the one that moved last is shown
  for (const p of NET.peers.values()) { const b = best.get(p.name); if (!b || (p.seen || 0) > (b.seen || 0)) best.set(p.name, p); }
  for (const p of NET.peers.values()) {
    if (best.get(p.name) !== p) continue;
    if (p.bt > 0) { p.bt -= dt; if (p.bt <= 0) p.bubble = null; }
    netHold(p, dt); if (p.a !== AREA) continue;
    const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), k = Math.min(1, dt * 10); p.x += dx * k; p.y += dy * k;   // glide towards where they were last seen
    p.moving = p.m || d > 0.6; if (p.moving) p.t += dt; p.face = null;
    const wd = wetAt(p.x, p.y - 1) && !(p.elev > 0.5), tgt = wd ? waterDepth(p.x, p.y - 1) / WADE_MAX : 0; p.sub += (tgt - p.sub) * Math.min(1, dt * 8);   // wading: from the water where they stand
    if (typeof FR !== 'undefined' && FR.blocked(p.fk)) continue;   // (someone you blocked: not shown)
    NPCS.push(p);
  }
};

NET.attLine = function (who, id) {   /* (15 Dec) "Kudos found a broken Swift attachment" in the chat feed */
  const a = typeof ATT !== 'undefined' && ATT[id]; if (!a || typeof HUD === 'undefined' || !HUD.chat) return;
  HUD.chat(who, `found a broken <i style="color:#e8b860">${esc(a.n)}</i>`);
  CHAT_LOG.push({ who, text: `found a broken ${a.n}`, sys: true }); while (CHAT_LOG.length > 50) CHAT_LOG.shift();
};
NET.foundLine = function (who, item, tier, pct) {   // "Kudos found a Clay Jug 82%" in the chat feed, the name in its rarity's colour (14 Dec: your own finds too)
  const it = ITEM[item]; if (!it || typeof HUD === 'undefined' || !HUD.chat) return;
  const name = (tier > 1 && tierName(item, tier) ? tierName(item, tier) + ' ' : '') + it.name, col = it.ex ? '#e8d49a' : RAR[it.r | 0].c, pc = it.ex ? '' : ` <i style="color:${pctCol(pct | 0)}">${pct | 0}%</i>`;
  HUD.chat(who, `found ${/^[aeiou]/i.test(name) ? 'an' : 'a'} <i style="color:${col}">${esc(name)}</i>${pc}`);
  CHAT_LOG.push({ who, text: `found ${name}` + (it.ex ? '' : ` (${pct | 0}% intact)`), sys: true }); while (CHAT_LOG.length > 50) CHAT_LOG.shift();
};
