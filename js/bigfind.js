'use strict';
// The big community find (10 Dec; the season's find is a T-Rex). Art: tools/src/Community_find.aseprite -> tools/bones_export.py -> assets/props/bones.png.
//   About once an hour (BIG.every, give or take), the next dig you make turns up the corner of something big instead of a find: a "!", and everyone on the
//   island gets a banner: "Big dig found! Community event started in the Meadows". It lasts BIG.life (5 minutes) from then.
//   It lies under a 2x2 block of spots (the one dug and three beside it); anyone can dig the other three (marked until dug). Its holes stay open while it lasts.
//   Uncovered, anyone can work it: you dig on and on (moving or pressing again stops), each go turning up bone fragments (S.frag, a currency for later).
//   When the time is up the holes fill back in, and the one who found it gets the piece (S.bigS.carry), if it was uncovered: they take it to the curator,
//   who adds it to the season's total (S.bigS.given). (The season's total is still each player's own for now.)
//   Online the event is shared through the server (server/src/index.js: 'bigstart', 'bigdug' -> 'big'); offline, or on a server without them, it is just yours.
//   Test: ?big in the address makes every dig a big find while none is going.
const BIGS = { id: 'trex', n: 'T-Rex', goal: 200, island: null, pieces: [['head', 'T-Rex Skull Fragment'], ['larm', 'T-Rex Arm Fragment'], ['rarm', 'T-Rex Arm Fragment'], ['lleg', 'T-Rex Leg Fragment'], ['rleg', 'T-Rex Leg Fragment'], ['tail', 'T-Rex Tail Fragment']] };   // (pieces: in assets/props/bones.png order; a big find gives a fragment of one, not the whole bone)
//   goal: fragments the whole island brings the curator to finish the season's T-Rex (meant to take 2-3 weeks: tune here). island: the server's count {id, n, g: by piece} (server/src/index.js 'bigturn' -> 'seas')
const BIG = { every: 3600, jitter: 0.2, first: [600, 2400], life: 300, digK: 0.45, fragMore: 0.35 };   // seconds between chances (plus or minus jitter); the first chance this long after you start; how long the event lasts; how long a go takes (x your dig time); chance a go gives 2 fragments
const BIG_TEST = /[?&]big\b/.test(location.search);   // ?big in the address: every dig is a big find, and a dig that can't be one says why
const nowS = () => Date.now() / 1000;
const bigFrag = n => { S.frag = (S.frag | 0) + n; S.fragAll = (S.fragAll | 0) + n; };   // (S.fragAll: every fragment ever found, for the leaderboard: S.frag is what you have to spend)
function bigSeason() { if (!S.bigS || S.bigS.id !== BIGS.id) S.bigS = { id: BIGS.id, carry: [], given: {} }; return S.bigS; }
const bigMine = () => Object.values(bigSeason().given).reduce((a, b) => a + b, 0);   // fragments you have brought in
const bigTotal = () => BIGS.island && BIGS.island.id === BIGS.id ? BIGS.island.n | 0 : bigMine();   // the island's (online), else your own
const bigPct = () => Math.min(1, bigTotal() / BIGS.goal);
function bigSeasGot(z) { if (!z || z.id !== BIGS.id) return; BIGS.island = z; if (UI.isOpen && UI.cur === 'hcom' && WIN.redraw) WIN.redraw(); }   // (js/net.js: 'seas' and the welcome)
function bigDue() {
  if (BIG_TEST) return true;
  if (!S.bigAt) { S.bigAt = nowS() + rnd(BIG.first[0], BIG.first[1]); saveState(); }
  return nowS() >= S.bigAt;
}
const bigHere = () => S.big && S.big.area === AREA;
const bigTiles = b => [[b.bx, b.by], [b.bx + 1, b.by], [b.bx, b.by + 1], [b.bx + 1, b.by + 1]];
const bigHas = (tx, ty) => bigHere() && tx >= S.big.bx && tx <= S.big.bx + 1 && ty >= S.big.by && ty <= S.big.by + 1;
const bigDugAt = (tx, ty) => S.big.dug.some(d => d[0] === tx && d[1] === ty);
const bigOpen = () => bigHere() && S.big.dug.length >= 4;
const bigLeft = () => S.big ? Math.max(0, S.big.until - Date.now()) / 1000 : 0;
const bigClock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
function bigPlace(tx, ty) {   // the name of the part of the island it is in: the painted dig zone there, or the nearest one (a dirt path in the Meadows is still the Meadows)
  const name = z => (typeof ZONE_LABEL !== 'undefined' && ZONE_LABEL[z.id]) || z.n || z.id;
  for (let r = 0; r <= 40; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const z = digZoneAt((tx + dx + 0.5) * TS, (ty + dy + 0.5) * TS); if (z) return name(z);
  }
  return AREA === 'island' ? 'the island' : AREA;
}
function bigSpotOk(tx, ty, zone, pz) {   // could this spot be part of a big find: the same dig site, dry, on the same level, not dug, not by a wall
  const x = (tx + 0.5) * TS, y = (ty + 0.5) * TS;
  if (holeAt(tx, ty) || isWater(x, y) || (pitV(tx, ty) & 1) || Math.abs(pitZ(x, y) - pz) > 0.5) return false;
  if (((siteAt(x, y) || zoneSite(x, y)) | 0) !== (zone | 0)) return false;
  return !blockedAt(x, y + 4, 6, 6) && !(typeof bldgAt === 'function' && bldgAt(x, y));
}
function bigNo(why) { if (BIG_TEST) UI.toast('Big find test: ' + why, 'info'); return false; }
const bigIn = pl => /^the /i.test(pl) ? pl : 'the ' + pl;   // ("in the Meadows")
function bigAnnounce(b) { UI.banner('Big dig found!', 'Community event started in ' + bigIn(b.place) + ' (' + Math.round(BIG.life / 60) + ' min)'); sfx('rare'); }
function bigStart(a) {   // this dig turns up the corner of a big find? (a 2x2 block of diggable spots around it)
  if (S.big) return bigNo('one is already going' + (S.big.place ? ' in ' + bigIn(S.big.place) : ''));
  if (TUT.on() || (!BIG_TEST && (S.tut | 0) < 99)) return BIG_TEST ? bigNo('not during the first digs of the walkthrough') : false;   // (testing: any time after the walkthrough's scripted digs)
  if (a.e) return bigNo('not up on a cliff top');
  if (isWater(a.x, a.y)) return bigNo('not in water');
  if (!bigDue()) return false;
  const opts = [];
  for (const bx of [a.tx - 1, a.tx]) for (const by of [a.ty - 1, a.ty]) if (bigTiles({ bx, by }).every(([x, y]) => (x === a.tx && y === a.ty) || bigSpotOk(x, y, a.zone, a.depth))) opts.push([bx, by]);
  if (!opts.length) return bigNo('no room here for a 2x2 find. Try open ground');
  const [bx, by] = opts[Math.floor(Math.random() * opts.length)], given = (BIGS.island && BIGS.island.g) || bigSeason().given, fewest = Math.min(...BIGS.pieces.map(p => given[p[0]] | 0));
  const pick = BIGS.pieces.map((p, i) => i).filter(i => (given[BIGS.pieces[i][0]] | 0) === fewest);   // (the pieces the museum has fewest of)
  S.big = { p: pick[Math.floor(Math.random() * pick.length)], bx, by, area: AREA, zone: a.zone | 0, place: bigPlace(a.tx, a.ty), dug: [[a.tx, a.ty]], work: 0, until: Date.now() + BIG.life * 1000, mine: true };
  S.bigAt = nowS() + BIG.every * (1 + rnd(-BIG.jitter, BIG.jitter));
  HOLES.push({ tx: a.tx, ty: a.ty, t: 0, e: 0, big: true }); a.holed = true; NET.dug(a);
  NET.send({ t: 'bigstart', a: AREA, p: S.big.p, bx, by, place: S.big.place, dug: S.big.dug });   // (everyone on the island hears of it: js/net.js)
  floater(ME.x, ME.y - 34, '!', '#ffd24a'); vib(40); shake(1.6, 0.2); burst(a.x, a.y, '#e8d8b8', 8, 40, 0.6, 80, 1);
  bigAnnounce(S.big); if (!S.bigHint) { S.bigHint = 1; setTimeout(() => UI.banner('Something big is buried here!', 'Dig the marked spots around it to uncover it'), 2600); }
  saveState(); return true;
}
function bigDig(a) {   // called when a dig finishes (js/dig.js): a big find's spot, or the start of one. true: handled (no ordinary find)
  if (bigHas(a.tx, a.ty) && !bigDugAt(a.tx, a.ty)) {
    S.big.dug.push([a.tx, a.ty]); HOLES.push({ tx: a.tx, ty: a.ty, t: 0, e: 0, big: true }); a.holed = true; NET.dug(a); NET.send({ t: 'bigdug', tx: a.tx, ty: a.ty });
    bigFrag(1); floater(a.x, a.y - 12, '+1 bone fragment', '#e8d8b8'); burst(a.x, a.y, '#e8d8b8', 6, 36, 0.5, 80, 1);
    if (S.big.dug.length >= 4) { UI.banner('Uncovered the ' + BIGS.pieces[S.big.p][1] + '!', 'Dig at it for bone fragments: ' + bigClock(bigLeft()) + ' left'); sfx('rare'); }
    else floater(a.x, a.y - 22, (4 - S.big.dug.length) + ' more to dig', '#ffd24a');
    saveState(); UI.refresh(); return true;
  }
  return bigStart(a);
}
function bigGot(m) {   // (js/net.js) the island's big find, from the server: one started (by you or someone else), a spot dug, or none going
  if (!m.b) { if (S.big && !S.big.mine) { S.big = null; for (const h of HOLES) if (h.big) { h.big = false; h.t = 0; } } return; }
  const b = m.b, same = S.big && S.big.bx === b.bx && S.big.by === b.by && S.big.area === b.a;
  const ann = m.start || m.join || (S.big && S.big.mine);
  if (!same) { if (S.big) for (const h of HOLES) if (h.big) { h.big = false; h.t = 0; } S.big = { p: b.p, bx: b.bx, by: b.by, area: b.a, zone: 0, place: b.place, dug: [], work: 0, until: 0, mine: false }; if (ann) bigAnnounce(S.big); }   // (if yours and someone else's started at once: theirs reached the server first, so theirs is the island's)
  const B = S.big; B.until = Date.now() + b.left; for (const d of b.dug) if (!bigDugAt(d[0], d[1])) B.dug.push([d[0], d[1]]);
  saveState();
}
function bigWork(a) {   // one go at the uncovered find: fragments (and you dig on: js/dig.js)
  if (!S.big) return; S.big.work = (S.big.work | 0) + 1;
  const n = Math.random() < BIG.fragMore ? 2 : 1; bigFrag(n);
  floater(a.x, a.y - 14, '+' + n + ' bone fragment' + (n > 1 ? 's' : ''), '#e8d8b8'); burst(a.x, a.y, '#e8d8b8', 5, 34, 0.5, 80, 1);
  saveState(); UI.refresh();
}
function bigEnd() {   // the time is up: the holes fill in; the finder gets the piece (if it was uncovered)
  const b = S.big; S.big = null; if (A && A.fossil) endAct();
  for (const h of HOLES) if (h.big) { h.big = false; h.t = 0; }
  const name = BIGS.pieces[b.p][1], took = b.mine || b.work > 0;
  if (took) { S.season = S.season || {}; S.season.events = (S.season.events | 0) + 1; }   // ("Events attended" in the community window)
  if (b.mine && b.dug.length >= 4) { bigSeason().carry.push(BIGS.pieces[b.p][0]); UI.banner('You got the ' + name + '!', 'Take it to the curator at the museum'); sfx('rare'); vib([20, 30, 40]); }
  else if (b.mine) UI.banner('The ' + name + ' sank back into the ground', 'It wasn\'t uncovered in time');
  else UI.toast('The big dig in ' + bigIn(b.place || 'island') + ' is over', 'info');
  saveState(); UI.refresh();
}
function bigTick() {   // the event's holes stay open (and come back after a reload); it ends when its time is up
  if (S.big && Date.now() >= S.big.until) { bigEnd(); return; }
  if (AREA !== 'museum') bigTick.told = false;
  else if (!bigTick.told && bigSeason().carry.length) { bigTick.told = true; UI.toast('Bring your ' + BIGS.n + ' piece to the curator', 'gold'); }
  if (!bigHere()) return;
  for (const [x, y] of S.big.dug) { const h = holeAt(x, y); if (!h) HOLES.push({ tx: x, ty: y, t: 0, e: 0, big: true }); else { h.big = true; h.t = 0; } }
}
function bigTargets(px, py, consider) {   // standing by the uncovered find: dig at it
  if (!bigOpen()) return; const cx = (S.big.bx + 1) * TS, cy = (S.big.by + 1) * TS;
  const d = Math.hypot(Math.max(Math.abs(px - cx) - TS, 0), Math.max(Math.abs(py - 2 - cy) - TS, 0)); if (d < 16) consider('fossil', null, cx, cy, d, 30, -20);
}
function bigWorkStart(t) {   // (startAction) dig at it: the dig animation over and over, no hole, no find, no minigame (js/dig.js keeps it going)
  const b = S.big, cx = (b.bx + 1) * TS, cy = (b.by + 1) * TS, tx = Math.floor(ME.x / TS) < b.bx + 1 ? b.bx : b.bx + 1, ty = Math.floor(ME.y / TS) < b.by + 1 ? b.by : b.by + 1;
  A = { k: 'dig', fossil: true, t: 0, dur: EQ.calc().digTime * BIG.digK, tx, ty, zone: 0, dir: t.dir, hit: digAnim(t.dir) ? 4 / DIGE.fps : 0, x: cx, y: cy, e: 0, fx: 0, depth: pitZ(cx, cy) };
}
function bigDraw(cx, cy) {   // the bone in its hole (only where it is dug so far), and the spots still to dig
  if (!bigHere()) return; const b = S.big, im = ASSET.img.bones, now = performance.now() / 1000;
  const ox = b.bx * TS - cx, oy = b.by * TS - cy + Math.round(pitZ((b.bx + 1) * TS, (b.by + 1) * TS) * PIT_U);
  for (const [x, y] of bigTiles(b)) {
    const lx = (x - b.bx) * TS, ly = (y - b.by) * TS;
    if (bigDugAt(x, y)) { if (im) g.drawImage(im, b.p * 32 + lx, ly, TS, TS, ox + lx, oy + ly, TS, TS); continue; }
    g.globalAlpha = 0.45 + 0.35 * Math.sin(now * 4); g.fillStyle = '#f6e7b8';   // a spot to dig: four little corner marks, gently pulsing
    const X = Math.round(ox + lx), Y = Math.round(oy + ly);
    for (const [qx, qy, w, h] of [[2, 3, 3, 1], [2, 3, 1, 3], [11, 3, 3, 1], [13, 3, 1, 3], [2, 12, 3, 1], [2, 10, 1, 3], [11, 12, 3, 1], [13, 10, 1, 3]]) g.fillRect(X + qx, Y + qy, w, h);
    g.globalAlpha = 1;
  }
}
function bigTurnIn() {   // at the curator: the pieces you carry go to the season's exhibit
  const s = bigSeason(); if (!s.carry.length) return false;
  for (const p of s.carry) s.given[p] = (s.given[p] | 0) + 1;
  if (typeof NET !== 'undefined' && NET.on) { for (let i = 0; i < s.carry.length; i += 3) NET.send({ t: 'bigturn', id: BIGS.id, k: s.carry.slice(i, i + 3) }); if (BIGS.island) BIGS.island.n = (BIGS.island.n | 0) + s.carry.length; }   // (the server's answer sets the real count)
  const names = [...new Set(s.carry.map(p => (BIGS.pieces.find(q => q[0] === p) || [p, p])[1]))];
  s.carry = []; saveState();
  UI.banner('The curator takes your ' + names.join(', ') + '!', `The island's ${BIGS.n}: ${Math.round(bigPct() * 100)}% (${Math.min(bigTotal(), BIGS.goal)} of ${BIGS.goal} fragments)`); sfx('rare');
  return true;
}
if (typeof UI !== 'undefined' && UI.openTalk) { const talk = UI.openTalk; UI.openTalk = function (...a) { if (bigTurnIn()) { setTimeout(() => talk.apply(UI, a), 1600); return; } return talk.apply(UI, a); }; }
if (typeof SEASON !== 'undefined') { SEASON.name = 'The T-Rex'; SEASON.desc = 'Something big is buried on the island. Big digs turn up fragments of it: bring them to the curator and the whole island fills in the skeleton.'; SEASON.pic = trexPic; Object.defineProperty(SEASON, 'pct', { get: () => Math.max(0.02, bigPct()) }); }   // the community window's season bar (js/hud.js): for now, the pieces you have brought in
if (BIG_TEST) setTimeout(() => UI.toast('Big find test is on: your next dig turns one up', 'gold'), 4000);
// ---- the fragment shop (placeholder, 10 Dec): Fossil Fran stands by the curator. Season-only rewards for bone fragments are coming: for now she shows what is planned.
const FRAG_SHOP = { x: 578, y: 494, name: 'Fossil Fran', items: [['T-Rex Hat', 'A hat with teeth. Season only'], ['Fossil Pet', 'A little dino that follows you around'], ['Dino Mattock Skin', 'Your mattock, but prehistoric'], ['Fossil Attachment', 'Fossils turn up more often']] };
let FRAG_NPC = null;
function fragNpc() {   // (js/game.js adds her to the people drawn, in the museum)
  if (AREA !== 'museum') return null;
  if (!FRAG_NPC) FRAG_NPC = { k: 'npc', art: 'fran', id: 'fran', t: 0, bubble: null, bt: 0, sub: 0, name: FRAG_SHOP.name, look: cleanLook({ hair: '#9a968c', skin: '#d49a6a', eyes: '#4a7a4a', shirt: '#2f8a7a', jeans: '#6b5a4a', boots: '#4a3326', hairStyle: 'default' }), rk: 0, lv: 0, a: 'museum', x: FRAG_SHOP.x, y: FRAG_SHOP.y, tx: FRAG_SHOP.x, ty: FRAG_SHOP.y, dir: 'd', m: false, elev: 0, ac: '', shop: true };
  return FRAG_NPC;
}
function fragTargets(px, py, consider) { const f = fragNpc(); if (!f) return; const d = Math.hypot(f.x - px, f.y - py); consider('fragshop', f, f.x, f.y - 6, d, 26, -10); }
UI.openFragShop = function () {
  const rows = FRAG_SHOP.items.map(([n, d]) => ({ pic: '<span class="lbr">?</span>', name: esc(n), sub: esc(d), btn: { label: 'Soon', dis: true, w: 27 } }));
  UI.listWin('fragshop', { talk: keeperTalk('Fran'), noteH: 14, title: 'Fragment Shop', count: `<img class="sc" src="assets/ui/hud/ic_frag.png" alt="">${S.frag | 0}`, rows, fit: 4, note: 'Season rewards for bone fragments are coming soon. Keep digging at big finds!', pk: 'fragshop' }); sfx('pop');
};

// The season exhibit's picture in the community window (js/hud.js): the T-Rex (tools/trex_export.py) faded out, its bits filling in with colour as the island's bar fills
const TREX = { img: null, map: null, ok: 0, N: 0 };
(function () { const ld = (src, k) => { const im = new Image(); im.onload = () => { TREX[k] = im; if (++TREX.ok === 2 && UI.isOpen && UI.cur === 'hcom' && WIN.redraw) WIN.redraw(); }; im.src = src; }; ld('assets/ui/trex.png', 'img'); ld('assets/ui/trex_map.png', 'map'); })();
function trexPic(pct) {
  if (TREX.ok < 2) return null;
  const w = TREX.img.width, h = TREX.img.height, cv = mk(w, h), q = cv.g; q.drawImage(TREX.img, 0, 0);
  const d = q.getImageData(0, 0, w, h), m = mk(w, h); m.g.drawImage(TREX.map, 0, 0); const md = m.g.getImageData(0, 0, w, h).data;
  if (!TREX.N) { for (let i = 0; i < md.length; i += 4) if (md[i + 3]) TREX.N = Math.max(TREX.N, md[i] + 1); }
  const lit = Math.floor(clamp(pct, 0, 1) * TREX.N + 1e-6), p = d.data;
  for (let i = 0; i < p.length; i += 4) { if (!p[i + 3] || md[i] < lit) continue; const l = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2], f = 0.62; p[i] = l * (1 - f) + 222 * f; p[i + 1] = l * (1 - f) + 214 * f; p[i + 2] = l * (1 - f) + 196 * f; }   // not filled in yet: grey, faded toward the page
  q.putImageData(d, 0, 0); cv.key = 'trex' + lit; return cv;
}
