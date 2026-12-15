'use strict';
// (15 Dec) Video-mode extras: a few made-up diggers who wander, dig, hold up finds, wave and chat, for filming promo clips.
// Only on your own screen and only while video mode is on: they are never sent to the server, and real players never see them.
// How many: ?crowd=N in the address (default 6, 0 turns them off). They gather round where you are when video mode starts.
const CROWD = { on: false, list: [], chatT: 8 };
const CROWD_CHAT = ['anyone found a ruby ring yet?', 'this spot is so good', 'big dig soon?', 'brb coffee', 'gilded!! finally', 'the museum is looking great', 'how do you get to the wetlands?', 'love the new lamps', 'my bag is full again lol', 'that was 98% intact!!'];
CROWD.count = () => { const q = new URLSearchParams(location.search).get('crowd'); return q === null ? 6 : clamp(parseInt(q, 10) || 0, 0, 30); };
CROWD.free = (x, y) => x > 8 && y > 8 && x < PW - 8 && y < PH - 8 && !blockedAt(x, y, 3, 3, true) && !wetAt(x, y - 1) && !(typeof bldgIn === 'function' && bldgIn(x, y));
CROWD.spot = (cx, cy, r) => { for (let k = 0; k < 40; k++) { const a = Math.random() * Math.PI * 2, d = 20 + Math.random() * r, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.75; if (CROWD.free(x, y)) return { x, y }; } return null; };
CROWD.make = function (i) {
  const s = CROWD.spot(ME.x, ME.y, 140); if (!s) return null; const nm = NAME_PUNS[(i * 7 + Math.floor(Math.random() * NAME_PUNS.length)) % NAME_PUNS.length] + '#' + (1000 + Math.floor(Math.random() * 9000));
  return { k: 'npc', crowd: true, id: null, name: nm, look: randLook(), lv: 2 + Math.floor(Math.random() * 28), rk: 0, a: AREA, x: s.x, y: s.y, home: { x: ME.x, y: ME.y }, dir: 'd', face: null, moving: false, t: 0, sub: 0, elev: 0, ac: '', bubble: null, bt: 0, hold: null,
    pet: Math.random() < 0.3 ? 'bones' : null, petN: ['Rex', 'Pebble', 'Nugget', 'Chomp', 'Biscuit', 'Tiny'][i % 6], st: 'rest', wait: Math.random() * 2, goal: null };
};
CROWD.start = function () { CROWD.list = []; const n = CROWD.count(); for (let i = 0; i < n; i++) { const b = CROWD.make(i); if (b) CROWD.list.push(b); } CROWD.on = true; };
CROWD.stop = function () { CROWD.on = false; for (let i = NPCS.length - 1; i >= 0; i--) if (NPCS[i].crowd) NPCS.splice(i, 1); CROWD.list = []; };
CROWD.tick = function (dt) {
  const want = typeof VIDMODE !== 'undefined' && VIDMODE && !EDIT && W.theme !== 'museum';
  if (want && !CROWD.on) CROWD.start(); else if (!want && CROWD.on) CROWD.stop(); if (!CROWD.on) return;
  for (let i = NPCS.length - 1; i >= 0; i--) if (NPCS[i].crowd) NPCS.splice(i, 1);   // (offline NET.tick leaves the list alone: take ours out before putting them back)
  for (const b of CROWD.list) { CROWD.step(b, dt); if (b.a === AREA) NPCS.push(b); }
  if ((CROWD.chatT -= dt) <= 0) { CROWD.chatT = 18 + Math.random() * 25; const b = CROWD.list[Math.floor(Math.random() * CROWD.list.length)];
    if (b && typeof HUD !== 'undefined' && HUD.chat && Math.hypot(b.x - ME.x, b.y - ME.y) < 400) { HUD.chat(b.name, esc(CROWD_CHAT[Math.floor(Math.random() * CROWD_CHAT.length)])); b.bubble = null; } }
};
CROWD.step = function (b, dt) {
  if (b.bt > 0) { b.bt -= dt; if (b.bt <= 0) b.bubble = null; }
  b.wait -= dt;
  if (b.st === 'walk') {
    const dx = b.goal.x - b.x, dy = b.goal.y - b.y, d = Math.hypot(dx, dy), sp = 44;
    if (d < 2) { b.st = 'arrive'; b.moving = false; }
    else { const nx = b.x + dx / d * Math.min(d, sp * dt), ny = b.y + dy / d * Math.min(d, sp * dt); if (!CROWD.free(nx, ny)) { b.st = 'rest'; b.wait = 0.4; b.moving = false; } else { b.x = nx; b.y = ny; b.moving = true; b.t += dt; b.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'l' : 'r') : (dy < 0 ? 'u' : 'd'); } }
  } else if (b.st === 'arrive') {
    const zone = typeof digZoneAt === 'function' && digZoneAt(b.x, b.y), r = Math.random();
    if (zone && r < 0.65) { b.st = 'dig'; b.wait = 3 + Math.random() * 3; b.dt0 = 0; b.dir = Math.random() < 0.5 ? 'l' : 'r'; }
    else { if (r < 0.85) { b.bubble = EMOTES[Math.floor(Math.random() * EMOTES.length)]; b.bt = 2.6; } b.st = 'rest'; b.wait = 1 + Math.random() * 3; }
  } else if (b.st === 'dig') {
    b.dt0 += dt; b.ac = 'd.' + b.dir + '.' + [0, 1, 2, 3, 4, 5, 3, 4, 5, 4, 5][Math.floor(b.dt0 * DIGE.fps) % 11];
    if (b.wait <= 0) { b.ac = ''; if (Math.random() < 0.55) { const a = ARTIFACTS[Math.floor(Math.random() * ARTIFACTS.length)], tier = Math.random() < 0.08 ? 3 : Math.random() < 0.25 ? 2 : 1, pct = 40 + Math.floor(Math.random() * 60);
        b.ac = ['h', a.id, tier, pct, 1, 'a'].join('.'); b.st = 'show'; b.wait = 2.2;
        if (typeof NET !== 'undefined' && NET.foundLine && Math.hypot(b.x - ME.x, b.y - ME.y) < 300) NET.foundLine(b.name, a.id, tier, pct); }
      else { b.st = 'rest'; b.wait = 0.8 + Math.random() * 2; } }
  } else if (b.st === 'show') { if (b.wait <= 0) { b.ac = ''; b.hold = null; b.st = 'rest'; b.wait = 1 + Math.random() * 2; } }
  else if (b.wait <= 0) { const g = CROWD.spot(b.home.x, b.home.y, 220); if (g) { b.goal = g; b.st = 'walk'; } else b.wait = 1; }
  if (typeof netHold === 'function') netHold(b, dt);
  const wd = wetAt(b.x, b.y - 1), tgt = wd ? waterDepth(b.x, b.y - 1) / WADE_MAX : 0; b.sub += (tgt - b.sub) * Math.min(1, dt * 8);
};
