'use strict';
// Gates: the fences that close a zone off until you can dig there (the lines round the Wetlands, the Cliffside and the Deep Dig; the barricades
// across the bridges out to the Shores). Fence pieces that touch post to post make one line. Each line belongs to the zone just beyond it:
//   a line of several pieces: the first zone you meet going on past it, away from the spawn;
//   a single piece (a barricade): the side its bridge (deck) is on, followed out to the first zone.
// A fence's `lock` in the map sets it by hand: a zone id, or 'none' for a fence that always stays (the editor's "Opens with").
// While its zone is shut a line is solid, and its open ends run on unseen to the water's edge (over a little dry ground at most).
// Once the zone opens (zoneOpen: the right mattock, and the zone's level if it has one) the line comes down for good, in a puff of dust.
// An empty signpost next to a shut gate says what it needs.
const GATES = [];
const GATE_RUN = 220, GATE_LAND = 24;   // px: how far an open end runs on unseen (over at most GATE_LAND of dry ground before the water)
const gateZone = id => ZONES.find(z => z.id === id) || null;
function gateIsOpen(gt) { const z = gateZone(gt.zone); if (!z || TEST_ALL_ZONES || GATES_OPEN) return true; return (z.lvl | 0) <= levelOf(S.xp).L; }   // (11 Dec: the gates open with the level alone: you can walk in and look; digging there still needs the zone's mattock, js/dig.js spotOpen)
function gateNeeds(z) { if (TEST_ALL_ZONES || GATES_OPEN) return ''; const lv = z.lvl | 0; return lv > levelOf(S.xp).L ? 'level ' + lv : ''; }   // what the gate wants (the level only)
function zoneNeeds(z) { if (TEST_ALL_ZONES) return ''; const lv = z.lvl | 0, tool = zoneOpen(z) ? '' : toolFor(z.tier); return [tool, lv > levelOf(S.xp).L ? 'level ' + lv : ''].filter(Boolean).join(' and '); }   // what digging there wants: the mattock and the level
function zoneIdAt(x, y) { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return null; const z = ZONE[ty * MW + tx]; return z ? ZONES[z - 1].id : null; }

function gateBuild() {
  GATES.length = 0; if (W.theme === 'museum' || typeof ZONES === 'undefined' || !ZONES.length) return;
  const F = W.objs.filter(o => o.k === 'fence' && o.spr && o.spr.f);
  const ends = o => { const f = o.spr.f; return [[o.x, o.y], [o.x + f.b[0] - f.a[0], o.y + f.b[1] - f.a[1]]]; };
  const near = (p, q) => Math.abs(p[0] - q[0]) <= 8 && Math.abs(p[1] - q[1]) <= 8;
  const grp = F.map((_, i) => i), root = i => { while (grp[i] !== i) i = grp[i] = grp[grp[i]]; return i; };
  const pts = o => { const [a, b] = ends(o), n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4); return Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); };
  const touch = (o, m) => { const A = pts(o), B = pts(m); return A.some(p => B.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 12)); };   // (pieces whose rails come within a post's width: one line)
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) if (touch(F[i], F[j])) grp[root(i)] = root(j);
  const lines = new Map(); F.forEach((o, i) => { const r = root(i); if (!lines.has(r)) lines.set(r, []); lines.get(r).push(o); });
  const sp = MAPDATA.spawn || { x: PW / 2, y: PH / 2 }, home = (typeof nearZoneAt === 'function' && nearZoneAt(sp.x, sp.y) || {}).id || zoneIdAt(sp.x, sp.y);
  const deck = (x, y) => { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return tx >= 0 && ty >= 0 && tx < MW && ty < MH && !!DECK[ty * MW + tx]; };
  const march = (x, y, dx, dy) => { for (let r = 8; r <= 480; r += 8) { const z = zoneIdAt(x + dx * r, y + dy * r); if (z && z !== home) return z; } return null; };
  for (const pieces of lines.values()) {
    const set = pieces.find(o => o.src && o.src.lock); let zone = set ? set.src.lock : null;
    const P = pieces.flatMap(ends), cx = P.reduce((t, p) => t + p[0], 0) / P.length, cy = P.reduce((t, p) => t + p[1], 0) / P.length;
    if (!zone) {
      if (pieces.length === 1) {   // a barricade: the side with the bridge on it, then on out to its zone
        const [a, b] = ends(pieces[0]), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
        const onDeck = s => { let n = 0; for (let r = 6; r <= 48; r += 6) if (deck(cx + nx * s * r, cy + ny * s * r)) n++; return n; };
        const s = onDeck(1) >= onDeck(-1) ? 1 : -1; zone = onDeck(s) ? march(cx, cy, nx * s, ny * s) : null;
        if (onDeck(s)) {   // the bridge beyond it is shut with its zone (the ground beside the bridge's foot can't take you round onto it)
          const t0 = Math.floor((cx + nx * s * 14) / TS) + Math.floor((cy + ny * s * 14) / TS) * MW, q = [t0], seen = new Set([t0]);
          for (let h = 0; h < q.length && h < 400; h++) { const i = q[h], x = i % MW, y = (i / MW) | 0;
            for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + ax, Y = y + ay, j = Y * MW + X; if (X < 0 || Y < 0 || X >= MW || Y >= MH || seen.has(j) || !DECK[j]) continue;
              const bx = (X + 0.5) * TS - cx, by = (Y + 0.5) * TS - cy; if (bx * nx * s + by * ny * s < 4) continue; seen.add(j); q.push(j); } }   // (only the deck on its far side)
          pieces[0].deckShut = seen;
        }
        if (!zone) { const dl = Math.hypot(cx - sp.x, cy - sp.y) || 1; zone = march(cx, cy, (cx - sp.x) / dl, (cy - sp.y) / dl); }
      } else { const dl = Math.hypot(cx - sp.x, cy - sp.y) || 1; zone = march(cx, cy, (cx - sp.x) / dl, (cy - sp.y) / dl); }
    }
    if (!zone || zone === 'none' || !gateZone(zone)) continue;
    const gt = { zone, pieces, x: cx, y: cy, extra: [], open: false, deck: pieces[0].deckShut || null };
    if (pieces.length > 1) {   // the open ends (a post no other piece meets) run on into the water, the way the last piece points
      for (const o of pieces) { const [a, b] = ends(o);
        for (const [p, q] of [[a, b], [b, a]]) {
          if (pieces.some(m => m !== o && pts(m).some(e => Math.hypot(e[0] - p[0], e[1] - p[1]) <= 12))) continue;
          const L = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, dx = (p[0] - q[0]) / L, dy = (p[1] - q[1]) / L; let land = 0;
          const sv = W.solids; W.solids = [];   // (the ground and the water only: not the fence itself)
          for (let r = 3; r <= GATE_RUN; r += 3) { const x = p[0] + dx * r, y = p[1] + dy * r, t = typeAt(x, y);
            if (blockedAt(x, y, 1, 1, true)) break; if (t === 0 || t === 1 || t === 6 || (land += 3) > GATE_LAND) break;   // (14 Dec) only across the land to the water's edge: it used to run on far out into the water
            gt.extra.push({ k: 'fencebit', x: Math.round(x), y: Math.round(y), box: [-2, -2, 4, 4], gate: gt }); }
          W.solids = sv;
        } }
      W.solids.push(...gt.extra);
    }
    GATES.push(gt);
  }
  gateTick(true);
}
const GATE_LIFT = 1.6;   // seconds a gate takes to lift away, the first time you see it once its zone is open to you (12 Dec)
function gateOnScreen(gt) { if (typeof cam === 'undefined') return false; return gt.pieces.some(o => o.x > cam.x - 10 && o.x < cam.x + VW + 10 && o.y > cam.y + 10 && o.y < cam.y + VH + 30); }
function gateTick(quiet) {   // (every frame or so, and once when the island is built): a shut gate whose zone has opened is walkable at once, and lifts away when it's first on your screen
  if (!GATES.length || (typeof EDIT !== 'undefined' && EDIT)) return; const said = new Set(), now = performance.now() / 1000;
  const first = !S.gatesUp, up = S.gatesUp || (S.gatesUp = {});   // (gates already lifted, by zone and number; the first time, the ones open already count as seen)
  GATES.forEach((gt, i) => {
    const key = gt.zone + ':' + i, gone = () => { const p = new Set(gt.pieces); W.objs = W.objs.filter(o => !p.has(o)); gt.gone = true; };
    if (gt.gone) return;
    if (gt.lifting) { if (now - gt.lifting > GATE_LIFT) gone(); return; }
    if (!gt.open) { if (!gateIsOpen(gt)) return; gt.open = true;
      const p = new Set(gt.pieces); W.solids = W.solids.filter(o => !(p.has(o) || p.has(o.owner) || p.has(o.inst) || o.gate === gt));   // (walkable straight away)
      if (first && quiet) up[key] = 1;
      if (!quiet) { const z = gateZone(gt.zone); if (!said.has(z.id)) { said.add(z.id); setTimeout(() => zoneSplash(z), 1400 + said.size * 4200); } }   // (once per zone, one after another)
    }
    if (up[key]) { gone(); return; }
    if (!gateOnScreen(gt)) return;   // (open, waiting for you to come and see it)
    gt.lifting = now; up[key] = 1; saveState(); sfx('level'); if (typeof shake === 'function') shake(0.8, 0.25);
    for (const o of gt.pieces) { o.lift = now; const f = o.spr.f; burst(o.x + (f.b[0] - f.a[0]) / 2, o.y + (f.b[1] - f.a[1]) / 2 - 4, '#b9a58a', 8, 26, 0.6, 50, 2); }
  });
  if (first) saveState();
}
function gateNear(x, y, R) { let best = null, bd = R; for (const gt of GATES) for (const o of gt.pieces) { const d = Math.hypot(o.x - x, o.y - y); if (d < bd) { bd = d; best = gt; } } return best; }
function gateSign(o) {   // an empty signpost by a gate: what it needs (or that it is open)
  const gt = gateNear(o.x, o.y, 64); if (!gt) return null; const z = gateZone(gt.zone);
  const tool = zoneOpen(z) ? '' : ` Digging there needs ${toolFor(z.tier)}.`; const nm = z.n.replace(/\s*\(.*\)\s*$/, ''); return gt.open ? (tool ? `The ${nm}: open.${tool}` : `The ${nm}: open. Good digging!`) : `The ${nm}: opens at ${gateNeeds(z) || 'a higher level'}.${tool}`;
}
// A zone with a shut gate is shut all round: you can't walk (or wade) into it from outside, so the shallows are no way round a gate.
// (Already inside one somehow, you can walk out.) Bumping into it says what it needs, now and then.
let GATE_SAID = 0;
function zoneShutAt(x, y) {
  if (!GATES.length || (typeof EDIT !== 'undefined' && EDIT)) return null; const id = zoneIdAt(x, y), ti = Math.floor(x / TS) + Math.floor(y / TS) * MW;
  for (const gt of GATES) if (!gt.open && (gt.zone === id || (gt.deck && gt.deck.has(ti)))) return gt; return null;
}
function gateStop(e, nx, ny) {
  if (e !== ME || !GATES.length) return false; const up = ME.elevZ || 0, gt = zoneShutAt(nx, ny - up); if (!gt || zoneShutAt(e.x, e.y - up)) return false;
  const now = performance.now(); if (now - GATE_SAID > 4000) { GATE_SAID = now; const z = gateZone(gt.zone); UI.toast(`${z.n}: opens at ${gateNeeds(z) || 'a higher level'}` + (zoneOpen(z) ? '' : ` (digging there needs ${toolFor(z.tier)})`), 'info'); }
  return true;
}
setInterval(() => { if (typeof W !== 'undefined' && W.theme !== 'museum') gateTick(false); }, 200);
// Signposts with nothing written on them (11 Dec): by a gate, what it needs (gateSign); anywhere else, which way things are. The way is the way you would walk,
// not a straight line: a search over the walkable tiles from the sign, and each place's direction is where that path leaves a circle SIGN_R tiles round the sign.
// An arrow sign (arrow_l / arrow_r) names the places whose path leaves on its side; a plain one names the nearest few, with their directions.
// Places: the dig zones (not the Shores, which ring the whole island, nor the zone you are in), the town (the well) and the museum.
const SIGN_R = 5, SIGN_WAYS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
let SIGN_GRID = null;
function signGrid() {   // walkable tiles (shut gates count as walkable: the sign still points past them), once
  if (SIGN_GRID && SIGN_GRID.w === MW) return SIGN_GRID; const g = new Uint8Array(MW * MH);
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) { const x = (tx + 0.5) * TS, y = (ty + 0.5) * TS; g[tx + ty * MW] = !blockedAt(x, y, 3, 3, true) || !!gateNear(x, y, 14) ? 1 : 0; }
  return SIGN_GRID = { g, w: MW };
}
function signPlaces() {
  const out = [], seen = {}, add = (n, x, y) => out.push({ n, tx: Math.floor(x / TS), ty: Math.floor(y / TS) });
  for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) { const id = ZONE[tx + ty * MW]; if (id) (seen[id] = seen[id] || []).push(tx + ty * MW); }
  const well = W.objs.find(o => o.k === 'well'), mus = W.objs.find(o => o.k === 'museum');
  if (well) add('Town', well.x, well.y + 20); if (mus) add('Museum', mus.x, mus.y + 30);
  return { out, zoneTiles: seen };
}
function signDir(o) {
  if (o.dirTxt !== undefined) return o.dirTxt; if (typeof ZONE === 'undefined' || !ZONES.length) return null;
  const { g } = signGrid(), sx = Math.floor(o.x / TS), sy = Math.floor((o.y + 10) / TS), own = digZoneAt(o.x, o.y + 10), P = signPlaces();
  const want = new Map(); P.out.forEach(p => want.set(p.tx + p.ty * MW, p.n));   // (a town or museum tile)
  const zname = {}; ZONES.forEach((z, i) => { if (z.id !== 'shores' && (!own || z.id !== own.id)) zname[i + 1] = z.n.replace(/\s*\(.*\)\s*$/, ''); });
  const par = new Int32Array(MW * MH).fill(-1), start = sx + sy * MW, q = [start], dist = new Int32Array(MW * MH); par[start] = start; const got = {};
  for (let h = 0; h < q.length; h++) {
    const i = q[h], tx = i % MW, ty = (i / MW) | 0, zn = zname[ZONE[i]], pn = want.get(i) || (Math.abs(tx - sx) + Math.abs(ty - sy) <= 2 ? null : null);
    for (const n of [zn, pn]) if (n && !got[n]) got[n] = i;
    if (Object.keys(got).length >= Object.keys(zname).length + P.out.length) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = tx + dx, ny = ty + dy, j = nx + ny * MW; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || par[j] >= 0 || !g[j]) continue; par[j] = i; dist[j] = dist[i] + 1; q.push(j); }
  }
  const res = Object.entries(got).map(([n, i]) => {   // where its path leaves the circle round the sign
    const path = []; for (let k = i; k !== start; k = par[k]) path.push(k); path.reverse();
    const out = path.find(k => Math.hypot(k % MW - sx, ((k / MW) | 0) - sy) >= SIGN_R) ?? i, ox = out % MW - sx, oy = ((out / MW) | 0) - sy;
    return { n, d: dist[i], k: ((Math.round(Math.atan2(oy, ox) / (Math.PI / 4)) % 8) + 8) % 8, ox };
  }).filter(r => r.d > 3).sort((a, b) => a.d - b.d);
  let txt = null;
  if (o.v === 'arrow_l' || o.v === 'arrow_r') { const L = o.v === 'arrow_l', on = res.filter(r => L ? r.ox < 0 : r.ox > 0).slice(0, 2).map(r => r.n); if (on.length) txt = L ? '← ' + on.join(', ') : on.join(', ') + ' →'; }
  else if (res.length) txt = res.slice(0, 3).map(r => `${r.n}: ${SIGN_WAYS[r.k]}`).join(' · ');
  return o.dirTxt = txt;
}

// (12 Dec) a zone opening, in the middle of the screen: its name big, what you need to dig there. Tap to close; it goes on its own after a few seconds
function zoneSplash(z) {
  const nm = z.n.replace(/\s*\(.*\)\s*$/, ''), are = /s$/.test(nm) ? 'are' : 'is', old = document.getElementById('zonesplash'); if (old) old.remove();
  const el = document.createElement('div'); el.id = 'zonesplash'; el.className = 'zonesplash';
  el.innerHTML = `<div class="zsbox"><small>New zone unlocked!</small><b>The ${esc(nm)}</b><span>${are} open: ${typeof GATES_OPEN !== 'undefined' && GATES_OPEN ? 'you can dig there now' : 'the gates are up'}</span><em>${zoneOpen(z) ? 'Go and dig!' : 'Dig there with ' + esc(toolFor(z.tier))}</em></div>`;
  document.body.appendChild(el); sfx('level'); vib([20, 40, 60]); requestAnimationFrame(() => el.classList.add('in'));
  const bye = () => { if (!el.isConnected) return; el.classList.remove('in'); setTimeout(() => el.remove(), 350); };
  el.addEventListener('click', e => { e.stopPropagation(); bye(); }); setTimeout(bye, 5500);
}
