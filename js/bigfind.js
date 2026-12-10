'use strict';
// The big community find (10 Dec, first version: the season's find is a T-Rex). Art: tools/src/Community_find.aseprite -> tools/bones_export.py -> assets/props/bones.png.
//   About once an hour (BIG.every, give or take), the next dig you make in a dig site turns up the corner of something big instead of a find: a "!" and a
//   note to dig around it. It lies under a 2x2 block of spots (the one you dug and three beside it, chosen where all four can be dug); those spots are marked
//   until they are dug, and the four holes stay open (no refilling) while the find is there.
//   With all four dug the bone lies in the big hole. Work it (press at it: no minigame): each go turns up bone fragments (S.frag, a currency for later).
//   After BIG.work goes the piece is yours (S.bigS.carry): take it to the curator, who adds it to the season's total (S.bigS.given).
//   For now this is all on your own game: the holes show to others like any hole, but the bone, the work and the season's total are yours alone.
//   Test: ?big in the address makes every dig a big find while you have none.
const BIGS = { id: 'trex', n: 'T-Rex', goal: 6, pieces: [['head', 'T-Rex Skull'], ['larm', 'T-Rex Left Arm'], ['rarm', 'T-Rex Right Arm'], ['lleg', 'T-Rex Left Leg'], ['rleg', 'T-Rex Right Leg'], ['tail', 'T-Rex Tail']] };   // (pieces: in assets/props/bones.png order)
const BIG = { every: 3600, jitter: 0.2, first: [600, 2400], work: 12, digK: 0.45, fragMore: 0.35 };   // seconds between chances (plus or minus jitter); the first chance this long after you start; goes to work a find out; how long a go takes (x your dig time); chance a go gives 2 fragments
const nowS = () => Date.now() / 1000;
function bigSeason() { if (!S.bigS || S.bigS.id !== BIGS.id) S.bigS = { id: BIGS.id, carry: [], given: {} }; return S.bigS; }
const bigPct = () => Math.min(1, Object.values(bigSeason().given).reduce((a, b) => a + b, 0) / BIGS.goal);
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
function bigSpotOk(tx, ty, zone, pz) {   // could this spot be part of a big find: the same dig site, dry, on the same level, not dug, not by a wall
  const x = (tx + 0.5) * TS, y = (ty + 0.5) * TS;
  if (holeAt(tx, ty) || isWater(x, y) || (pitV(tx, ty) & 1) || Math.abs(pitZ(x, y) - pz) > 0.5) return false;
  if (((siteAt(x, y) || zoneSite(x, y)) | 0) !== (zone | 0)) return false;
  return !blockedAt(x, y + 4, 6, 6) && !(typeof bldgAt === 'function' && bldgAt(x, y));
}
const BIG_TEST = /[?&]big\b/.test(location.search);   // ?big in the address: every dig is a big find, and a dig that can't be one says why
function bigNo(why) { if (BIG_TEST) UI.toast('Big find test: ' + why, 'info'); return false; }
function bigStart(a) {   // this dig turns up the corner of a big find? (a 2x2 block of diggable spots around it)
  if (S.big) return bigNo('you already have one going' + (S.big.area !== AREA ? ' in another area' : ''));
  if (TUT.on() || (!BIG_TEST && (S.tut | 0) < 99)) return BIG_TEST ? bigNo('not during the first digs of the walkthrough') : false;   // (testing: any time after the walkthrough's scripted digs)
  if (a.e) return bigNo('not up on a cliff top');
  if (isWater(a.x, a.y)) return bigNo('not in water');
  if (!bigDue()) return false;
  const opts = [];
  for (const bx of [a.tx - 1, a.tx]) for (const by of [a.ty - 1, a.ty]) if (bigTiles({ bx, by }).every(([x, y]) => (x === a.tx && y === a.ty) || bigSpotOk(x, y, a.zone, a.depth))) opts.push([bx, by]);
  if (!opts.length) return bigNo('no room here for a 2x2 find. Try open ground');
  const [bx, by] = opts[Math.floor(Math.random() * opts.length)], given = bigSeason().given, fewest = Math.min(...BIGS.pieces.map(p => given[p[0]] | 0));
  const pick = BIGS.pieces.map((p, i) => i).filter(i => (given[BIGS.pieces[i][0]] | 0) === fewest);   // (the pieces the museum has fewest of)
  S.big = { p: pick[Math.floor(Math.random() * pick.length)], bx, by, area: AREA, zone: a.zone | 0, dug: [[a.tx, a.ty]], work: 0, at: nowS() };
  S.bigAt = nowS() + BIG.every * (1 + rnd(-BIG.jitter, BIG.jitter));
  HOLES.push({ tx: a.tx, ty: a.ty, t: 0, e: 0, big: true }); a.holed = true; NET.dug(a);
  floater(ME.x, ME.y - 34, '!', '#ffd24a'); sfx('rare'); vib(40); shake(1.6, 0.2); burst(a.x, a.y, '#e8d8b8', 8, 40, 0.6, 80, 1);
  if (!S.bigHint) { S.bigHint = 1; UI.banner('Something big is buried here!', 'Dig the marked spots around it to uncover it'); }
  else UI.toast('Something big! Dig the marked spots around it', 'gold');
  saveState(); return true;
}
function bigDig(a) {   // called when a dig finishes (js/dig.js): a big find's spot, or the start of one. true: handled (no ordinary find)
  if (bigHas(a.tx, a.ty) && !bigDugAt(a.tx, a.ty)) {
    S.big.dug.push([a.tx, a.ty]); HOLES.push({ tx: a.tx, ty: a.ty, t: 0, e: 0, big: true }); a.holed = true; NET.dug(a);
    S.frag = (S.frag | 0) + 1; floater(a.x, a.y - 12, '+1 bone fragment', '#e8d8b8'); burst(a.x, a.y, '#e8d8b8', 6, 36, 0.5, 80, 1);
    if (S.big.dug.length >= 4) { UI.banner('Uncovered the ' + BIGS.pieces[S.big.p][1] + '!', 'Keep working it for bone fragments'); sfx('rare'); }
    else floater(a.x, a.y - 22, (4 - S.big.dug.length) + ' more to dig', '#ffd24a');
    saveState(); UI.refresh(); return true;
  }
  return bigStart(a);
}
function bigWork(a) {   // one go at the uncovered find
  const b = S.big; if (!b) return; b.work++;
  const n = Math.random() < BIG.fragMore ? 2 : 1; S.frag = (S.frag | 0) + n;
  floater(a.x, a.y - 14, '+' + n + ' bone fragment' + (n > 1 ? 's' : ''), '#e8d8b8'); burst(a.x, a.y, '#e8d8b8', 5, 34, 0.5, 80, 1);
  if (b.work >= BIG.work) {   // done: the piece is the finder's
    const name = BIGS.pieces[b.p][1]; bigSeason().carry.push(BIGS.pieces[b.p][0]);
    for (const h of HOLES) if (h.big && bigHas(h.tx, h.ty)) { h.big = false; h.t = 0; }   // (the holes fill in as usual from now)
    S.season = S.season || {}; S.season.events = (S.season.events | 0) + 1;   // ("Events attended" in the community window)
    S.big = null; UI.banner('You dug up the ' + name + '!', 'Take it to the curator at the museum'); sfx('rare'); vib([20, 30, 40]);
  }
  saveState(); UI.refresh();
}
function bigTick() {   // the find's holes stay open (and come back after a reload)
  if (!bigHere()) return;
  for (const [x, y] of S.big.dug) { const h = holeAt(x, y); if (!h) HOLES.push({ tx: x, ty: y, t: 0, e: 0, big: true }); else { h.big = true; h.t = 0; } }
}
function bigTargets(px, py, consider) {   // standing by the uncovered find: work it
  if (!bigOpen()) return; const cx = (S.big.bx + 1) * TS, cy = (S.big.by + 1) * TS;
  const d = Math.hypot(Math.max(Math.abs(px - cx) - TS, 0), Math.max(Math.abs(py - 2 - cy) - TS, 0)); if (d < 16) consider('fossil', null, cx, cy, d, 30, -20);
}
function bigWorkStart(t) {   // (startAction) a go at it: the dig animation, a little quicker, no hole, no find, no minigame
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
  const names = s.carry.map(p => (BIGS.pieces.find(q => q[0] === p) || [p, p])[1]), total = Object.values(s.given).reduce((a, b) => a + b, 0);
  s.carry = []; saveState();
  UI.banner('The curator takes your ' + names.join(', ') + '!', `${BIGS.n} exhibit: ${Math.round(bigPct() * 100)}% (${Math.min(total, BIGS.goal)} of ${BIGS.goal} pieces)`); sfx('rare');
  return true;
}
if (typeof UI !== 'undefined' && UI.openTalk) { const talk = UI.openTalk; UI.openTalk = function (...a) { if (bigTurnIn()) { setTimeout(() => talk.apply(UI, a), 1600); return; } return talk.apply(UI, a); }; }
if (typeof SEASON !== 'undefined') { SEASON.name = 'The T-Rex'; SEASON.desc = 'Something big is buried on the island. Dig it up piece by piece and bring each piece to the curator.'; Object.defineProperty(SEASON, 'pct', { get: () => Math.max(0.02, bigPct()) }); }   // the community window's season bar (js/hud.js): for now, the pieces you have brought in
if (BIG_TEST) setTimeout(() => UI.toast('Big find test is on: your next dig turns one up', 'gold'), 4000);
