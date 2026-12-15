'use strict';
// The core loop, with placeholder art (basic shapes only):
//   1 choose a spot at a dig site and dig  ->  2 something comes up, held over your head with its name and how intact it is
//   3 it joins your collection  ->  4 process spare commons at camp  ->  5 craft better brushes and mattocks from salvage and scrap
//   6 a better mattock opens the next dig site.
const HOLES = [], HOLE_LIFE = 50;                 // dug spots: they refill after a while
const holeAt = (tx, ty) => HOLES.find(h => h.tx === tx && h.ty === ty);
const DUG_AWAY = /^(bush|flower|pebble)/;   // small things growing or lying on the ground: dug away with the hole, back when it fills in
function decorDug(o) {   // is this bush, flower or pebble in a hole just now? (its foot's tile). Back again when the hole refills: a bush with a few leaves
  if (o.k !== 'decor' || !o.src || !DUG_AWAY.test(o.src.d)) return false;
  const h = HOLES.length ? holeAt(Math.floor(o.x / TS), Math.floor((o.y - 1) / TS)) : null;
  if (h) { o.dugH = h; return true; }
  if (o.dugH) { o.dugH = null; if (/^bush/.test(o.src.d)) for (let i = 0; i < 4; i++) spawnLeaf(o); }
  return false;
}
const mattock = () => MATTOCKS[S.gear.mattock], brush = () => BRUSHES[S.gear.brush];
const siteOpen = z => mattock().tier >= SITES[z].tier;   // a site needs a good enough mattock (kudos now open augment slots instead: js/gear.js)
const OPEN_ZONES = new Set(['meadows']);   // dig zones the starting Stone Mattock can dig in too (they keep their tier's odds)
const TEST_ALL_ZONES = false;   // (12 Dec, for testing: the music) every gate open and every zone diggable with any mattock. Set to false to bring back the level gates and mattock tiers
const GATES_OPEN = true;   // (13 Dec, playtest) the zone gates stay open: walk anywhere and look; digging in a zone still needs its level (and its mattock)
const zoneOpen = z => !!z && (TEST_ALL_ZONES || OPEN_ZONES.has(z.id) || siteOpen(z.tier));   // (z: a painted dig zone, ZONES)
const zoneLvOk = z => TEST_ALL_ZONES || !z || (z.lvl | 0) <= levelOf(S.xp).L;   // (13 Dec) a dig zone's level reached
const spotZone = t => digZoneAt((t.tx + 0.5) * TS, (t.ty + 0.5) * TS - (t.e || 0));
const spotOpen = t => { const z = spotZone(t); return zoneLvOk(z) && (TEST_ALL_ZONES || siteOpen(t.zone) || OPEN_ZONES.has((z || {}).id)); };   // the tile you would dig (13 Dec: and the zone's level)
const spotNeed = t => { const z = spotZone(t); return z && typeof zoneNeeds === 'function' ? zoneNeeds(z) : toolFor(t.zone); };   // what digging it wants
const toolFor = z => 'the ' + (MATTOCKS.find(m => m.tier >= SITES[z].tier) || MATTOCKS[MATTOCKS.length - 1]).n;   // what a locked site needs
const found = id => !!(S.col[id] && S.col[id].n > 0);
const pctCol = p => p >= 70 ? '#8fe09a' : p >= 40 ? '#ffd877' : '#ff9a8a';

// ---- what a dig turns up ------------------------------------------------------------------------------------------------------------------
const SALVAGE_ON = false;   // salvage (nails, boots, fabric, scrap) is left out for now: digs turn up artifacts or nothing, and the log and bag don't show it
const DIG_FINDS = { artifact: 0.45, salvage: 0.40 }, WILD_FINDS = { artifact: 0.07, salvage: 0.33 };   // marked sites: nearly half the digs turn up an artifact. Open ground: rarely (the rest is dirt and pebbles)
const ART_W = { 1: [66, 32, 2], 2: [44, 40, 16], 3: [30, 40, 30] }, ART_WILD = [86, 13, 1];   // common / uncommon / rare, by dig site tier (open ground is almost all commons). (10 Dec: rares were 12% in the first zones, now 2%: they belong to the later zones)
const SALV_IDS = ['nails', 'fabric', 'boot'], SALV_W = [45, 30, 25];
const TIER_W = { 0: [90, 9.5, 0.5], 1: [72, 25, 3], 2: [64, 31, 5], 3: [56, 37, 7] };   // T1 / T2 / T3 by dig site tier: each tier is rarer than the one before it (T1 fairly common, T2 less so, T3 very rare); open ground is nearly all T1; digging deeper nudges it up a little
function rollTier(site, depth, wild) {
  const w = (TIER_W[wild ? 0 : site] || TIER_W[1]).slice(); w[0] *= Math.max(0.5, 1 - 0.1 * depth); w[1] *= 1 + 0.3 * depth; w[2] *= 1 + 0.5 * depth; const k = EQ.calc().tierMult; w[1] *= k; w[2] *= k; return pickW(w) + 1;   // (the mattock, attachments and augments scale the decorated and gilded odds: js/gear.js)
}
const zoneSite = (x, y) => { const z = digZoneAt(x, y); return z ? z.tier : 0; };   // a painted dig zone counts as a marked dig site of its tier (SITES 1-3): its better odds, and its lock
const spotName = t => { const z = digZoneAt((t.tx + 0.5) * TS, (t.ty + 0.5) * TS - (t.e || 0)); return z ? z.n : SITES[t.zone].n; };
const ZW = { last: undefined, t: -1e9, said: {}, near: null, nearOf: null, R: 6, GAP: 12, AGAIN: 60 };   // GAP: seconds between zone messages; AGAIN: before the same zone is named again
function nearZoneAt(x, y) {   // the zone a spot reads as: its own, or on a path or patch between zones, the nearest one within ZW.R tiles (for the message only: digging there still counts as no zone)
  if (ZW.nearOf !== ZONE) {   // (worked out once per map: spreading out from every zone tile, a tile at a time)
    ZW.nearOf = ZONE; const N = MW * MH, near = new Uint8Array(N), dist = new Uint8Array(N).fill(255), q = [];
    for (let i = 0; i < N; i++) if (ZONE[i]) { near[i] = ZONE[i]; dist[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) { const i = q[h], d = dist[i]; if (d >= ZW.R) continue; const x0 = i % MW, y0 = (i / MW) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x0 + dx, ny = y0 + dy; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue; const j = ny * MW + nx; if (dist[j] <= d + 1) continue; dist[j] = d + 1; near[j] = near[i]; q.push(j); } }
    ZW.near = near;
  }
  const tx = Math.floor(x / TS), ty = Math.floor(y / TS); return tx < 0 || ty < 0 || tx >= MW || ty >= MH ? null : ZONES[ZW.near[ty * MW + tx] - 1] || null;
}
function zoneWatch() {   // the zones aren't drawn: walking into one says so (its name, and what it needs if you can't dig there yet). Not too often: at most one message every ZW.GAP
  // seconds (a change meanwhile is said when the wait is over, if you are still there), and the same zone not again for ZW.AGAIN seconds
  if (!ME || EDIT || W.theme === 'museum') return; const z = nearZoneAt(ME.x, ME.y - (ME.elevZ || 0)), id = z ? z.id : null, now = performance.now() / 1000;
  if (ZW.last === undefined) { ZW.last = id; if (id != null) ZW.said[id] = now; return; }   // (where you start: not announced)
  if (id === ZW.last) return; if (now - ZW.t < ZW.GAP) return;   // (changed, but too soon after the last message: looked at again next frame, so it is said once the wait is over)
  ZW.last = id; if (!z || (TUT.on && TUT.on())) return; if (now - (ZW.said[id] || -1e9) < ZW.AGAIN) return;
  ZW.t = now; ZW.said[id] = now;
  UI.toast(zoneOpen(z) && zoneLvOk(z) ? z.n + ': good digging here' : z.n + ': digging needs ' + zoneNeeds(z), 'info');
}
function zonePool(x, y) {   // the items the dig zone here can turn up (painted in the editor; an empty list means anything)
  const z = digZoneAt(x, y); return z && z.items.length ? z.items.map(id => ITEM[id]).filter(a => a && !a.ex) : null;
}
const TUT_DOWN = { finds: 10, k: 0.25 };   // (12 Dec) the walkthrough's finds (the jug, the bowl): a quarter as likely for your next 10 finds after it, so the first few are something new
const tutDown = x => TUT_FINDS.some(f => f.id === x.id) && (S.stats.afound | 0) < TUT_FINDS.length + TUT_DOWN.finds ? TUT_DOWN.k : 1;   /* (TUT_FINDS: js/tutorial.js, loaded later) */
function rollDig(tier, depth, wild, pool, dzone) {   // dzone: the painted dig zone's id (its permanent exhibit: ZONE_EXHIBIT)   // pool: only these artifacts (the dig zone's list)   // depth: how far down the dug spot is (units): deeper strata give rarer finds that are better preserved. wild: ordinary ground, not a marked site
  depth = depth || 0;
  const st = S.stats, F = wild ? WILD_FINDS : DIG_FINDS; let kind;
  if (!wild && (!st.sdigs || st.dry >= 3)) kind = 'artifact';   // at a marked site the very first dig, and every fourth dry one, always turns up an artifact
  else { const r = Math.random(); kind = r < F.artifact ? 'artifact' : r < F.artifact + (SALVAGE_ON ? F.salvage : 0) ? 'salvage' : 'dirt'; }
  const exSet = ZONE_EXHIBIT[dzone], exList = exSet ? EXHIBITS.filter(e => e.set === exSet) : [];   // (11 Dec: each permanent exhibit turns up in its own zone only)
  if (kind === 'artifact' && st.sdigs && exList.length && Math.random() < (wild ? 0.03 : 0.14)) {   // now and then the find is a piece of the zone's permanent exhibit (no percent: you simply get it; pieces you do not have yet turn up more often)
    const ex = exList.map(e => found(e.id) ? 1 : 3); let e = exList[pickW(ex)];
    const ch = chainOf(e.id); if (ch) { const nx = ch.find(id => !found(id)); if (nx) e = ITEM[nx]; }   // (the statue and the monument turn up in order: legs, torso, arms, head; base, middle, top)
    return { kind: 'artifact', ex: true, id: e.id, pct: 100, potential: 100, wild };
  }
  if (kind === 'artifact') {
    const w = (wild ? ART_WILD : ART_W[tier] || ART_W[1]).slice(); w[0] *= Math.max(0.2, 1 - 0.25 * depth); w[2] *= 1 + 0.8 * depth;
    const rar = pickW(pool && pool.length ? w.map((v, r) => pool.some(p => p.r === r) ? v : 0) : w), sub = pool && pool.length ? pool.filter(p => p.r === rar) : ART_BY_R[rar], a = !wild && !st.sdigs ? ITEM.jug : sub[pickW(sub.map(x => EQ.catW(x) * tutDown(x)))];   // (rarity first, by the zone's tier; then one of the zone's own items of that rarity: a zone's list sets what it holds, not how rare things are)   // (in a dig zone with its own list: one of those, the rarer ones less often)
    const potential = clamp(Math.round((wild ? rnd(28, 66) : rnd(40, 88)) - a.r * 4 + boost('pres') + depth * 6), 5, 100);   // the best this find could be: rarer things are a little more fragile, brushes help. How well you brush decides how much of it you keep
    return { kind, id: a.id, pct: potential, potential, wild, tier: hasTiers(a.id) ? rollTier(tier, depth, wild) : 1 };
  }
  if (kind === 'salvage') return { kind, id: SALV_IDS[pickW(SALV_W)], n: 1 + (Math.random() < 0.4 ? 1 : 0), wild };
  return { kind, wild };
}
const finalPct = (potential, P) => { const e = EQ.calc(); return clamp(Math.round((potential * (e.lo + (e.hi - e.lo) * P) + (P > 0.9 ? (P - 0.9) * 100 : 0)) * (1 + augVal('keen') / 100)), 5, 100); };   // (Keen Eye: a few % more intact)   // (the brush sets lo and hi: js/gear.js) careful brushing keeps the find intact (P is 0 to 1); a near perfect brush adds a little extra
function recordFind(res) {
  if (res.kind === 'artifact' && typeof NET !== 'undefined' && NET.on) NET.send({ t: 'found', id: res.id, tier: res.tier || 1, pct: res.ex ? 100 : res.pct | 0 });
  if (res.kind === 'artifact' && !res.lost && typeof NET !== 'undefined' && NET.foundLine) setTimeout(() => NET.foundLine(S.name, res.id, res.tier || 1, res.ex ? 100 : res.pct | 0), 1000);   // (14 Dec) your own find in your chat feed too, as the others see it   // (13 Dec) others in your zone see it in their chat feed (js/net.js)
  const st = S.stats; st.digs++; if (!res.wild) st.sdigs = (st.sdigs | 0) + 1;
  if (res.kind === 'artifact' && !res.ex) { st.afound = (st.afound | 0) + 1; if (res.pct >= 80) st.great = (st.great | 0) + 1; } else if (res.kind === 'salvage') st.salv = (st.salv | 0) + res.n;   // counters for the journal's tasks
  if (res.ex) { if (!res.wild) st.dry = 0; const c = S.col[res.id] || (S.col[res.id] = { n: 0, best: 100 }); res.isNew = c.n === 0; c.n++; res.unlocks = []; if (bagFits(res.id)) S.arts.push({ id: res.id, pct: 100, tier: 1 }); else res.lost = true; }   // exhibit pieces: found for your collection, and into the bag like any find (the curator puts them on show)
  else if (res.kind === 'artifact') {
    if (!res.wild) st.dry = 0; const c = S.col[res.id] || (S.col[res.id] = { n: 0, best: 0 });
    const tk = (res.tier | 0) || 1, ct = (c.tiers = c.tiers || {}); if (!ct[1] && c.n > 0) ct[1] = { n: c.n, best: c.best };   // finds from before there were tiers count as the first tier
    const ctt = ct[tk] || (ct[tk] = { n: 0, best: 0 }); res.isNewTier = ctt.n === 0 && c.n > 0; ctt.n++; if (res.pct > ctt.best) ctt.best = res.pct;
    res.isNew = c.n === 0; res.isBest = c.n > 0 && res.pct > c.best; c.n++; if (res.pct > c.best) c.best = res.pct;
    if (bagFits(res.id)) S.arts.push({ id: res.id, pct: res.pct, tier: (res.tier | 0) || 1 }); else res.lost = true;   // a full bag leaves the find behind (it still counts in your collection)
    res.unlocks = res.isNew ? RECIPES.filter(r => r.unlock === res.id) : [];
  } else { if (!res.wild) st.dry++; if (res.kind === 'salvage') { st.seen = st.seen || {}; res.isNew = !st.seen[res.id]; st.seen[res.id] = 1; if (bagFits(res.id)) S.mats[res.id] = (S.mats[res.id] | 0) + res.n; else res.lost = true; } }
  if (res.id && (res.isNew || res.isNewTier)) { S.logNew = S.logNew || {}; S.logNew[res.id] = 1; if (typeof HUD !== 'undefined') HUD.drawLogBadge(); }   // new in the collection log: it glows there (and the log button shows a "!") until you look at it
  if (res.id && S.col[res.id] && res.zone != null) { const c = S.col[res.id], k = SITES[res.zone].id; c.at = c.at || {}; c.at[k] = (c.at[k] | 0) + 1; }   // where it was found (the collection log's site tabs)
  gainXP(findXP(res) * (res.mult || 1) * (1 + augVal('scholar') / 100));   // (Scholar: more XP)
  const sl = augVal('second'); if (sl && !res.wild && Math.random() * 100 < sl * 2) {   // Second Look: now and then a little extra with the find
    const gem = Math.random() < 0.1, c = gem ? 0 : Math.round((5 + Math.floor(Math.random() * 6) * (1 + (res.zone | 0))) * coinBoost());
    if (gem) S.gems = (S.gems | 0) + 1; else S.coins += c;
    setTimeout(() => { floater(ME.x, ME.y - 30, gem ? 'Second Look: +1 gem' : `Second Look: +${c} coins`, gem ? '#9ad8f0' : '#f0d070'); sfx('coin'); HUD.drawStats(); }, 1200);
  }
  if (typeof attDig === 'function') attDig(res.dzone);   // now and then a broken mattock attachment turns up too (js/gear.js)
  if (typeof TASKS !== 'undefined') { TASKS.ev('dig', { zone: res.dzone }); if (res.kind === 'artifact' && !res.ex && !res.lost) TASKS.ev('find', { zone: res.dzone, tier: (res.tier | 0) || 1, pct: res.pct }); }   // daily and weekly tasks, achievements (js/tasks.js)
}

// ---- targets and actions ----------------------------------------------------------------------------------------------------------------------
const SHOPK = ['camp', 'shop', 'gear', 'ward', 'museum', 'bench'];   // the things you press the action button at (the furnace and anvil are only scenery now; the workbench sells mattock upgrades, attachments and augments: js/gear.js)
const STATION = { furnace: { title: 'Furnace', hint: 'Press to smelt', icon: 'camp' }, anvil: { title: 'Anvil', hint: 'Press to forge tools', icon: 'anvil' }, bench: { title: 'Workbench', hint: 'Press to craft tools', icon: 'brush0' } };   // furnace: melt spare finds into scrap. anvil: forge mattocks. workbench: make brushes
const ICON = { camp: 'camp', dig: 'beach' };
function targetInfo(t) {
  if (t.kind === 'camp') return { icon: 'camp', hint: 'Press to open camp' };
  if (STALL_KINDS.includes(t.kind) && t.ref && t.ref.k === t.kind) return { icon: 'bag', hint: 'Press to send finds to the museum' };
  if (t.kind === 'shop') return { icon: 'bag', hint: t.desk ? (t.desk.tab === 'sell' ? 'Press to sell to ' : 'Press to buy from ') + t.desk.who : 'Press to browse the shop' };
  if (t.kind === 'sign') return { icon: 'book', hint: 'Press to read the sign' };
  if (t.kind === 'season') return { icon: 'book', hint: 'Press to look at the exhibit' };
  if (t.kind === 'well') return { icon: 'bag', hint: 'Press to toss a coin in the wishing well' };
  if (t.kind === 'pickup') return { icon: 'mattock0', hint: 'Press to pick up the mattock and brush' };
  if (t.kind === 'gear') return { icon: 'bag', hint: 'Press to browse equipment' };
  if (t.kind === 'phone') return { icon: 'bag', hint: 'Press to talk' };
  if (t.kind === 'tom') return { icon: 'bag', hint: 'Press to talk to Tom' };
  if (t.kind === 'ward') return { icon: 'bag', hint: 'Press to browse the wardrobe' };
  if (t.kind === 'furnace') { const fi = furnaceInfo(); return { icon: STATION.furnace.icon, hint: fi.st === 'ready' ? 'Press to take the bar' : fi.st === 'idle' ? STATION.furnace.hint : 'Smelting…' }; }
  if (t.kind === 'bench') return { icon: 'mattock' + (S.gear.mattock | 0), hint: 'Press to use the workbench' };
  if (STATION[t.kind]) return { icon: STATION[t.kind].icon, hint: STATION[t.kind].hint };
  if (t.kind === 'museum') return { icon: 'camp', hint: 'Press to enter the museum' };
  if (t.kind === 'case') return { icon: 'book', hint: 'Press to look in the case' };
  if (t.kind === 'curator') return { icon: 'bag', hint: 'Press to talk to the curator' };
  if (t.kind === 'board') return boardInfo(t.ref);
  if (t.kind === 'tip') return { icon: 'book', hint: 'Press to read the note' };
  if (t.kind === 'fragshop') return { icon: 'bag', hint: 'Press to talk to ' + FRAG_SHOP.name };
  if (t.kind === 'fossil') return { icon: 'beach', hint: S.big.won ? 'Uncovered! Dig for a few more fragments' : 'Press to dig at the big find (' + Math.round(bigProg() * 100) + '% uncovered, ' + bigClock(bigLeft()) + ' left)' };
  if (!spotOpen(t)) return { icon: 'beach', hint: 'Needs ' + spotNeed(t) + ' to dig here' };
  if (holeAt(t.tx, t.ty)) return { icon: 'beach', hint: 'Already dug. Pick another spot' };
  if (NET.busy(t.tx, t.ty)) return { icon: 'beach', hint: 'Someone is digging here' };
  if (bagUsed() >= bagCap() && !(typeof bigHas === 'function' && bigHas(t.tx, t.ty))) return { icon: 'beach', hint: 'Bag full. Sell or donate some finds' };
  return { icon: 'beach', hint: 'Press to dig' };
}
function wildOk(x, y) {   // ordinary ground you could dig: land that is clear to stand on (not water, a deck, a tree trunk or a pit wall)
  if (W.theme === 'museum') return false; const t = typeAt(x, y); if (t < 2 || t > 5) return false; const tx = Math.floor(x / TS), ty = Math.floor(y / TS);
  return !blockedAt((tx + 0.5) * TS, (ty + 0.5) * TS + 4, 6, 6);
}
const DIG_KNEE = 11;   // pixels: you can dig in the water up to your knees (WADE_MAX is shoulder deep). The same rule for where you stand and for the spot you dig
function wetDigOk(x, y) {   // a spot in the wading water shallow enough to dig: measured at the middle of its tile
  if (W.theme === 'museum') return false; const tx = Math.floor(x / TS), ty = Math.floor(y / TS), cxp = (tx + 0.5) * TS, cyp = (ty + 0.5) * TS;
  if (!isWater(cxp, cyp) || !wadeAt(cxp, cyp) || DECK[ty * MW + tx]) return false;
  return waterDepth(cxp, cyp) <= DIG_KNEE;
}
const tooDeep = () => !!(ME.wasW && (ME.sub || 0) * WADE_MAX > DIG_KNEE + 0.5);
function findTarget() {
  if (A || UI.isOpen) return null;
  const px = ME.x, py = ME.y, fv = DV[ME.dir]; let best = null;
  const consider = (kind, ref, x, y, dist, range, bias, more) => {   // more: extra fields for the target (a shop desk: which shopkeeper, where the hand points)
    if (dist > range || (TUT.on() && kind !== 'dig' && kind !== 'pickup' && kind !== 'tom') || (kind === 'dig' && TUT.noTools && TUT.noTools())) return; const dx = x - px, dy = y - py, d = Math.hypot(dx, dy) || 1;   // (during the first digs only digging counts)
    const sc = dist - (dx / d * fv[0] + dy / d * fv[1]) * 5 + (bias || 0);
    if (!best || sc < best.sc) best = Object.assign({ kind, ref, sc, dist, dir: dirOf(dx, dy) }, more);
  };
  for (const o of W.objs) {
    if (Math.abs(o.x - px) > 60 || Math.abs(o.y - py) > 60) continue;
    if (o.k === 'museum') { if (Math.abs(px - o.x) < 24 && py > o.y - 24 && py < o.y + 8) consider('museum', o, o.x, o.y - 30, Math.hypot(px - o.x, py - (o.y - 14)) * 0.5, 40, -14); continue; }   // the door is in the middle of the steps
    if (SHOPK.includes(o.k)) { if (o.lv && !sameLv(o)) continue; const fo = o.lv ? { x: o.x, y: footY(o), box: o.box } : o, bd = distToBox(px, py, fo), bx = o.x - px, by = fo.y - 4 - py, bl = Math.hypot(bx, by) || 1; if (bd < 6 || (bx / bl * fv[0] + by / bl * fv[1]) > 0.1) consider(o.k, o, o.x, fo.y, bd, o.ia, -14); }   // a station you are close to and facing wins over the ground beside it
  }
  if (typeof museumTargets === 'function') museumTargets(px, py, consider);
  if (typeof boardTargets === 'function') boardTargets(px, py, consider);   // the task board and the leaderboard (js/boards.js)
  if (typeof bldgTargets === 'function') bldgTargets(px, py, consider);   // the counters in the shops, signs (js/buildings.js)
  if (typeof bigTargets === 'function') bigTargets(px, py, consider);
  if (typeof fragTargets === 'function') fragTargets(px, py, consider);   // the fragment shop by the curator (js/bigfind.js)   // an uncovered big find to work (js/bigfind.js)
  if (typeof tipTargets === 'function') tipTargets(px, py, consider);
  if (TUT.pickTarget) TUT.pickTarget(px, py, consider);   // (13 Dec) the mattock and brush on the crate by the dock: a new player's first tap (js/tutorial.js)
  if (typeof seasonTargets === 'function') seasonTargets(px, py, consider);   // the season's exhibit in the museum (js/season.js)   // tip notes lying around (js/tips.js)   // the museum's cases and curator (js/museum.js)
  let sb = null;   // the dig spot: the site tile just in front of you
  if ((ME.elevZ || 0) > 0.5) {   // up on a cliff: only its top is yours to dig, and all of it belongs to its site (a dig zone, not marked plots)
    for (const dn of ['u', 'd', 'l', 'r']) { const v = DV[dn];
      for (let dd = 4; dd <= 22; dd += 2) { const sx = px + v[0] * dd, sy = py - 2 + v[1] * dd, z = W.zones.find(q => q.site >= 0 && Math.abs(q.e0 - ME.elevZ) < 1 && sx >= q.x0 - 2 && sx <= q.x1 + 2 && sy >= q.y0 - 2 && sy <= q.y1 + 2);
        if (z) { const sc = dd * 0.8 - (dn === ME.dir ? 8 : 0); if (!sb || sc < sb.sc) sb = { dn, dd, sc, z: z.site, e: z.e0, tx: Math.floor(sx / TS), ty: Math.floor(sy / TS) }; break; } } }
    const lv = CLIFF_GH && !sb ? CLIFF_HT.findIndex(h => Math.abs(h - (ME.elevZ || 0)) < 1) : -1;
    if (lv > 0) for (const dn of ['u', 'd', 'l', 'r']) { const v = DV[dn];   // a painted cliff's top: dig its grass (or a dig site painted on it) like the ground's
      for (let dd = 4; dd <= 22; dd += 2) { const sx = px + v[0] * dd, sy = py - 2 + v[1] * dd, tx = Math.floor(sx / TS), ty = Math.floor(sy / TS), cxp = (tx + 0.5) * TS, cyp = (ty + 0.5) * TS;
        if (cliffH(cxp, cyp + 4, 6, 6) !== lv || cliffStairAt(cxp, cyp) || liftBlocked(cxp, cyp + 4, lv)) continue;
        const z = siteAt(sx, sy - CLIFF_HT[lv]) || zoneSite(sx, sy - CLIFF_HT[lv]), t = typeAt(sx, sy - CLIFF_HT[lv]); if (!z && (t < 2 || t > 5)) continue;
        const sc = dd * 0.8 - (dn === ME.dir ? 8 : 0); if (!sb || sc < sb.sc) sb = { dn, dd, sc, z, e: CLIFF_HT[lv], tx, ty }; break; } }
    if (sb && !best && !(TUT.noTools && TUT.noTools()) && !(typeof bldgAt === 'function' && bldgAt(px, py))) best = { kind: 'dig', ref: null, sc: sb.sc, dist: sb.dd, dir: sb.dn, zone: sb.z, e: sb.e, tx: sb.tx, ty: sb.ty };
    return best;
  }
  for (const dn of ['u', 'd', 'l', 'r']) {
    const v = DV[dn];
    for (let dd = 4; dd <= 22; dd += 2) {
      const sx = px + v[0] * dd, sy = py - 2 + v[1] * dd, inW = isWater(sx, sy), ok = inW ? wetDigOk(sx, sy) : wildOk(sx, sy);
      if (tooDeep() || (inW && !ok)) continue;   // (deeper than your knees: no digging, here or there)
      const z = siteAt(sx, sy) || (ok ? zoneSite((Math.floor(sx / TS) + 0.5) * TS, (Math.floor(sy / TS) + 0.5) * TS) : 0);
      if ((z || ok) && !(pitV(Math.floor(sx / TS), Math.floor(sy / TS)) & 1) && Math.abs(pitZ(sx, sy) - pitZ(px, py)) < 0.6) { const sc = dd * 0.8 - (dn === ME.dir ? 8 : 0); if (!sb || sc < sb.sc) sb = { dn, dd, sc, z, tx: Math.floor(sx / TS), ty: Math.floor(sy / TS) }; break; }
    }
  }
  if (sb && !best && !(TUT.noTools && TUT.noTools()) && !(typeof bldgAt === 'function' && bldgAt(px, py))) best = { kind: 'dig', ref: null, sc: sb.sc, dist: sb.dd, dir: sb.dn, zone: sb.z, tx: sb.tx, ty: sb.ty };
  return best;
}
function faceTo(t) { if (t.dir) ME.dir = t.dir; }
function endAct(msg) { if (A && A.k === 'dig' && !A.holed && !A.fossil) NET.undig(A); A = null; UI.catchBar(null); if (msg) UI.toast(msg, 'info'); }
const DIG_TIME = 3.5;   // seconds of digging at base speed (a better mattock is quicker)
const NUDGE = { wait: [0.4, 1.6], window: 2 };   // once the dig is done something stirs after a moment: "!" over your head, and you have this long to tap
const CATCH = { up: 1.7, down: 1.5, vmax: 1.0, bounce: 0.2, gain: 0.26, loss: 0.2, start: 0.3, zone: 0.3, fishK: 2.6, fishDamp: 3.6 };   // (tuned 2026-12-04: heavier green, slower to fill: was up 2.4, down 2.0, vmax 1.2, bounce 0.3, gain 0.36, loss 0.16)   // the catch bar: hold to lift the green zone, let go and it sinks; the progress fills while the find is in the green and drains while it is not
const streakMult = () => Math.min(5, 1 + Math.floor((S.stats.streak | 0) / 2));   // finds brought up in a row: every two raise the multiplier (on the XP), up to x5
// The dig animation sheet (assets/chars/dig_sheet.png): 12 rows (one per animation frame), 20 columns of 32x48 cells: body, hair, brush, the find, mattock, each with 4 directions (down, right, up, left).
const DIGD = { ax: 16, ay: 48, dirs: { d: 0, r: 1, u: 2, l: 3 }, hands: [-0.5, -37] };   // hands: where the find is held up in the last frame, from his feet
const digAnim = dir => ASSET.img.dig_sheet && DIGD.dirs[dir] != null ? DIGD : null;
const DIGC = { px: null, lk: '', c: {}, byLook: {}, roles: null, obj: {} };
function lookRoles() {   // which colours in the painted sheets belong to which part of the look, and how bright each shade is compared with its role's main colour
  if (DIGC.roles) return DIGC.roles; DIGC.roles = {};
  for (const role in HERO.roles) { const main = Math.max(1, heroLum(heroRoleColor(role))); HERO.roles[role].forEach((q, k) => { const i = heroPix(role, k), c = [HERO.base[i], HERO.base[i + 1], HERO.base[i + 2]]; DIGC.roles[c[0] << 16 | c[1] << 8 | c[2]] = [role, heroLum(c) / main]; }); }
  const jm = Math.max(1, heroLum(heroRoleColor('jeans')));   // the two darker blues painted into the digging poses (shadows on the trousers) follow your jeans colour too, as darker shades of it
  for (const c of [0x464f64, 0x323c4d]) if (!(c in DIGC.roles)) DIGC.roles[c] = ['jeans', heroLum([c >> 16, c >> 8 & 255, c & 255]) / jm];
  return DIGC.roles;
}
function lookPix(r, g2, b, y, look, upper) {   // recolour one painted pixel by role; the two browns shared by eyes/collar and boots are told apart by where they sit
  let m = lookRoles()[r << 16 | g2 << 8 | b]; const key = r << 16 | g2 << 8 | b;
  if (key === 0x513b30) m = y < upper ? ['eyes', 1] : ['boots', 1]; else if (key === 0x77543c) m = y < 43 ? ['shirt', heroLum([r, g2, b]) / Math.max(1, heroLum(heroRoleColor('shirt')))] : ['boots', m ? m[1] : 1];
  if (!m || !look[m[0]]) return [r, g2, b]; const t = [1, 3, 5].map(i => parseInt(look[m[0]].slice(i, i + 2), 16)); return [0, 1, 2].map(q => clamp(Math.round(t[q] * m[1]), 0, 255));
}
function digInit() {
  const im = ASSET.img.dig_sheet, t = mk(im.width, im.height); t.g.drawImage(im, 0, 0); DIGC.px = t.g.getImageData(0, 0, im.width, im.height).data; DIGC.w = im.width; lookRoles();
}
function digSprite(dir, fr, look0) {   // one 32x48 frame with your hair, skin and clothes colours on it (look0: another player's look)
  if (!DIGC.px) digInit(); const look = look0 || HERO.tint, lk = JSON.stringify(look); if (DIGC.lk !== lk) { DIGC.lk = lk; DIGC.c = DIGC.byLook[lk] || (DIGC.byLook[lk] = {}); if (Object.keys(DIGC.byLook).length > 24) DIGC.byLook = { [lk]: DIGC.c }; }   // (each look keeps its own frames)
  const di = DIGD.dirs[dir], key = di * 16 + fr; if (DIGC.c[key]) return DIGC.c[key];
  const c = mk(32, 48), id = c.g.createImageData(32, 48), o = id.data, P = DIGC.px, hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const cell = (col, x, y) => ((fr * 48 + y) * DIGC.w + (col * 32 + x)) * 4;
  const put = (col, fn) => { for (let y = 0; y < 48; y++) for (let x = 0; x < 32; x++) { const i = cell(col, x, y); if (!P[i + 3]) continue; const k = (y * 32 + x) * 4, r = fn(P[i], P[i + 1], P[i + 2], y); o[k] = r[0]; o[k + 1] = r[1]; o[k + 2] = r[2]; o[k + 3] = 255; } };
  put(di, (r, g2, b, y) => lookPix(r, g2, b, y, look, 36));   // body: recoloured by role
  const hs = look.hairStyle; if (hs !== 'none') { const t = look.hair ? hex(look.hair) : null, ml = heroLum([136, 96, 75]); put(4 + di, (r, g2, b) => t ? [0, 1, 2].map(q => clamp(Math.round(t[q] * heroLum([r, g2, b]) / ml), 0, 255)) : [r, g2, b]); }   // hair: recoloured around its main shade
  put(8 + di, (r, g2, b) => [r, g2, b]); put(16 + di, (r, g2, b) => [r, g2, b]);   // the brush and the mattock keep the colours they were drawn in
  c.g.putImageData(id, 0, 0); rimShade(c); return DIGC.c[key] = c;
}
function digBlob(dir, fr, prog) {   // the dirt blob drawn over the find in the sheet, with pixels brushed away at random as `prog` goes from 0 to 1
  const q = Math.min(24, Math.floor(prog * 24)), di = DIGD.dirs[dir], key = (di * 16 + fr) * 32 + q; if (DIGC.bl && DIGC.bl[key]) return DIGC.bl[key]; if (!DIGC.px) digInit(); DIGC.bl = DIGC.bl || {};
  const c = mk(32, 48), id = c.g.createImageData(32, 48), o = id.data, P = DIGC.px;
  for (let y = 0; y < 48; y++) for (let x = 0; x < 32; x++) { const i = ((fr * 48 + y) * DIGC.w + 12 * 32 + di * 32 + x) * 4; if (!P[i + 3] || hash2(x, y, 5) * 0.96 < q / 24) continue; const k = (y * 32 + x) * 4; o[k] = P[i]; o[k + 1] = P[i + 1]; o[k + 2] = P[i + 2]; o[k + 3] = 255; }
  c.g.putImageData(id, 0, 0); return DIGC.bl[key] = c;
}
function digObjAt(dir, fr) {   // where the find sits in the hole on this frame (the sheet's find column): its centre, or null when it isn't showing
  const di = DIGD.dirs[dir], key = di * 16 + fr; if (key in DIGC.obj) return DIGC.obj[key]; if (!DIGC.px) digInit();
  let x0 = 99, x1 = -1, y0 = 99, y1 = -1; for (let y = 0; y < 48; y++) for (let x = 0; x < 32; x++) if (DIGC.px[((fr * 48 + y) * DIGC.w + 12 * 32 + di * 32 + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return DIGC.obj[key] = x1 < 0 ? null : { x: (x0 + x1 + 1) / 2, y: (y0 + y1 + 1) / 2 };
}
const DIGE = { fps: 8, begin: [0, 1, 2, 3, 4, 5], clips: [[3, 4, 5], [4, 5]], brush: [6, 7], reward: [8, 9, 10, 11] };   // frames 1-6 dig, 7-8 brushing, 9-12 reward; hands: where the find is held, from the feet   // the east dig strip: frames 1-6 play when digging starts, then 'dig 2' (frames 4-6) and 'prospect' (frames 5-6) at random
function digFrameE(a) {
  if (a.ph === 'catch') return DIGE.brush[Math.floor(a.bt * DIGE.fps * 0.75) % 2];
  if (a.ph === 'reward') return DIGE.reward[Math.min(3, Math.floor(a.rt * DIGE.fps))];
  if (a.rise != null) return [2, 1, 0][Math.min(2, Math.floor(a.rise * DIGE.fps))];   // which frame of the east dig strip is showing; the random clips are chosen once and remembered so they don't flicker
  if (!a.seq) a.seq = DIGE.begin.slice(); const i = Math.floor(a.t * DIGE.fps);
  while (a.seq.length <= i) a.seq.push(...DIGE.clips[Math.floor(Math.random() * DIGE.clips.length)]);
  return a.seq[i];
}
function startAction() {
  if (A || UI.isOpen || !target) return; const t = target; faceTo(t); ME.face = FACE_OF_DIR[ME.dir]; ME.faceDir = ME.dir; ME.hold = null;
  if (t.kind === 'camp') { held = false; UI.openCamp('process'); return; }
  if (STALL_KINDS.includes(t.kind) && t.ref && t.ref.k === t.kind) { held = false; UI.openExpress(t.ref); return; }   // a stall out in the zones: an express collector (js/express.js)
  if (t.kind === 'shop') { held = false; if (t.desk) UI.openShop(t.desk.tab, t.desk.title, true); else UI.openShop('buy', t.ref && t.ref.k === 'bldg' ? t.ref.name : undefined); return; }   // (Bits 'n Bobs: Bits buys your finds, Bob sells the lunchbox, thermos, refills and backpacks)
  if (t.kind === 'sign') { held = false; signRead(t.ref); return; }
  if (t.kind === 'well') { held = false; wellUse(); return; }
  if (t.kind === 'pickup') { held = false; TUT.take(); return; }
  if (t.kind === 'gear') { held = false; UI.openEquip(); return; }   /* (15 Dec) Matt asks about a broken attachment in his window now (js/dialog.js TREES.Matt.brk) */   // (Matt fixes a broken attachment you bring him first: js/gear.js)
  if (t.kind === 'tom') { held = false; UI.openChat('Tom', 'Tutor Tom'); sfx('pop'); return; }
  if (t.kind === 'phone') { held = false; UI.openChat('Remy', "Kudo's Thrift"); sfx('pop'); return; }   // (the one on the chair in the back of the thrift shop, on his phone: only a word or two)
  if (t.kind === 'ward') { held = false; UI.openWardrobe(); return; }
  if (t.kind === 'museum') { held = false; goArea('museum', 0, 0, 'u'); return; }
  if (t.kind === 'case') { held = false; UI.openCase(t.ref); return; }
  if (t.kind === 'curator') { held = false; UI.openTalk(t.ref); return; }
  if (t.kind === 'board') { held = false; boardUse(t.ref); return; }
  if (t.kind === 'tip') { held = false; UI.openTip(t.ref); return; }
  if (t.kind === 'season') { held = false; seasonUse(); return; }
  if (t.kind === 'furnace' && collectBar()) { held = false; return; }
  if (t.kind === 'bench') { held = false; UI.openBench(); return; }
  if (STATION[t.kind]) { held = false; UI.openCamp(t.kind === 'furnace' ? 'process' : 'craft', t.kind); return; }
  if (t.kind === 'fragshop') { held = false; UI.openFragShop(); return; }
  if (t.kind === 'fossil') { if (S.big) bigWorkStart(t); return; }   // working a big find (js/bigfind.js)
  if (t.kind === 'dig') {
    if (!spotOpen(t)) { UI.toast('Digging in ' + spotName(t) + ' needs ' + spotNeed(t), 'info'); sfx('no'); return; }
    if (holeAt(t.tx, t.ty)) { UI.toast('Already dug. Pick another spot', 'info'); sfx('no'); return; }
    if (NET.busy(t.tx, t.ty)) { UI.toast('Someone is already digging here', 'info'); sfx('no'); return; }
    if (bagUsed() >= bagCap() && !(typeof bigHas === 'function' && bigHas(t.tx, t.ty))) { UI.toast('Bag full. Sell or donate some finds', 'info'); sfx('no'); return; }   // (a big find's spots: no find comes up there, so a full bag doesn't matter)
    const v = DV[t.dir];
    A = { k: 'dig', t: 0, dur: EQ.calc().digTime, tx: t.tx, ty: t.ty, zone: t.zone, dir: t.dir, hit: digAnim(t.dir) ? 4 / DIGE.fps : 0, x: (t.tx + 0.5) * TS, y: (t.ty + 0.5) * TS - (t.e || 0), e: t.e || 0, fx: 0,   /* (y: where it is drawn: up on a cliff top that is higher) */ depth: pitZ((t.tx + 0.5) * TS, (t.ty + 0.5) * TS) };
    NET.digStart(A);   // (the server holds the spot for you, or says someone else has it: js/net.js)
  }
}
function updateAct(dt) {
  if (!A) return; A.t += dt;
  if (A.k === 'dig') {
    if (A.rise != null) { A.rise += dt; if (A.rise >= 3 / DIGE.fps) endAct(); return; }   // standing back up: frames 3-2-1 played in reverse
    if (A.ph === 'nudge') {   // waiting for the find to show itself, then a short window to tap for it
      A.nt += dt; A.d = Math.max(0, A.t - A.hit);   // (you keep digging while you wait)
      if (digAnim(A.dir)) { const fr = digFrameE(A); if (fr === 4 && A.lf !== 4 && !A.bit) { burst(A.x + rnd(-3, 3), A.y + rnd(-2, 2), '#8a6a44', 6, 38, 0.55, 90, 1); sfx('dig'); } A.lf = fr; }
      if (!A.bit && A.nt >= A.nw) { A.bit = true; A.bt0 = A.nt; A.pressed = false; sfx('bite'); vib(30); shake(0.9, 0.1); burst(A.x, A.y, '#d8c8a8', 6, 30, 0.5, 80, 1); }
      if (A.bit && A.pressed) { A.pressed = false; A.ph = 'catch'; A.bt = 0; sfx('hook'); const r = A.res.kind === 'artifact' ? ITEM[A.res.id].r | 0 : A.res.ex ? 2 : 0; A.cg = { z: 0.2, zv: 0, zs: clamp(CATCH.zone * EQ.calc().zone, 0.15, 0.46), auto: EQ.calc().auto, f: 0.3, fv: 0, ft: 0.5, nt: 0.4, pr: CATCH.start, inT: 0, dif: 1 + 0.45 * r + 0.2 * A.depth, mult: streakMult() }; if (TUT.on()) A.cg.easy = true; return; }   // (while learning: the same game, but the bar barely drains and never empties)
      if (A.bit && A.nt - A.bt0 > NUDGE.window && !TUT.on()) failCatch('Too slow, it crumbled away');   // (while learning it waits for you)
      return;
    }
    if (A.ph === 'catch') {   // the catch bar: keep the find inside the green zone until the bar on the right is full
      const c = A.cg, hold = held && !UI.isOpen; A.bt += dt;
      if (c.auto && !c.easy) { c.f += (c.ft - c.f) * 2 * dt; c.z = clamp(c.f - c.zs / 2, 0, 1 - c.zs); c.in = true; c.inT += dt; c.pr = Math.min(1, c.pr + (1 - CATCH.start) / EQ_CFG.autoSecs * dt); A.rv = c.pr;   // the Automatic Brush: it brushes itself, steadily, for a fair result
        c.nt -= dt; if (c.nt <= 0) { c.nt = rnd(0.6, 1.6); c.ft = rnd(0.15, 0.85); } A.fx -= dt; if (A.fx <= 0) { A.fx = 0.22; burst(A.x + rnd(-4, 4), A.y + rnd(-3, 1), '#d8c8a8', 2, 20, 0.5, 60, 1); brushSfx(0.5); } UI.catchBar(c); if (c.pr >= 1) winCatch(); return; }
      c.zv = clamp(c.zv + (hold ? CATCH.up : -CATCH.down) * dt, -CATCH.vmax, CATCH.vmax); c.z += c.zv * dt;
      if (c.z < 0) { c.z = 0; c.zv = -c.zv * CATCH.bounce; } else if (c.z > 1 - c.zs) { c.z = 1 - c.zs; c.zv = -c.zv * CATCH.bounce; }
      c.nt -= dt; if (c.nt <= 0) {   // the find darts to a new spot now and then (rarer ones more often and further), at uneven times and by uneven amounts: now and then a second dart
        // follows straight after (often back the way it came, a feint), so you can't learn its rhythm
        const quick = Math.random() < 0.25; c.nt = (quick ? rnd(0.15, 0.4) : rnd(0.5, 2.4)) / Math.sqrt(c.dif);
        const jump = rnd(0.06, 0.3 + 0.15 * c.dif), up = c.f < 0.15 ? true : c.f > 0.85 ? false : quick && c.last != null ? Math.random() < 0.65 ? !c.last : c.last : Math.random() < 0.5;
        c.last = up; c.ft = clamp(c.f + (up ? jump : -jump), 0.04, 0.96); }
      c.fv += rnd(-1, 1) * 0.5 * Math.sqrt(c.dif) * dt;   // (a little restless wobble in between)
      c.fv += (c.ft - c.f) * CATCH.fishK * c.dif * dt; c.fv *= Math.exp(-CATCH.fishDamp * dt); c.f = clamp(c.f + c.fv * dt, 0.02, 0.98);
      c.in = c.f >= c.z && c.f <= c.z + c.zs; if (c.in) c.inT += dt;
      c.pr = clamp(c.pr + (c.in ? CATCH.gain : -CATCH.loss * Math.sqrt(c.dif) * (c.easy ? 0.25 : 1)) * dt, c.easy ? 0.08 : 0, 1); A.rv = c.pr;
      A.fx -= dt; if (A.fx <= 0) { A.fx = 0.22; if (c.in) { burst(A.x + rnd(-4, 4), A.y + rnd(-3, 1), '#d8c8a8', 2, 20, 0.5, 60, 1); brushSfx(0.5); } }
      UI.catchBar(c);
      if (c.pr >= 1) winCatch(); else if (c.pr <= 0) failCatch('It got away');
      return;
    }
    if (A.ph === 'reward') {   // stand and hold the find up; it is revealed when the last frame lands
      A.rt += dt; if (A.rt >= 3 / DIGE.fps) { recordFind(A.res); showFind(A.res, A.x, A.y); if (ME.hold) ME.hold.pose = { dir: A.dir, hands: DIGD.hands }; endAct(); }
      return;
    }
    A.d = Math.max(0, A.t - A.hit);   // digging only starts when the mattock first lands (frame 5 of the east dig); until then you are just winding up
    if (A.d <= 0) return;
    const strike = () => { burst(A.x + rnd(-3, 3), A.y + rnd(-2, 2), '#8a6a44', 6, 38, 0.55, 90, 1); burst(A.x, A.y, '#b08a58', 3, 26, 0.45, 90, 2); shake(1.1, 0.14); sfx('dig'); };   // each hit of the mattock kicks up dirt and gives the screen a small thump
    if (digAnim(A.dir)) { const fr = digFrameE(A); if (fr === 4 && A.lf !== 4) strike(); A.lf = fr; }   // the dig sound and dust happen only as the mattock lands (frame 5 of the animation)
    else { A.fx -= dt; if (A.fx <= 0) { A.fx = 0.22; strike(); } }
    if (A.d >= A.dur) {
      if (A.fossil) { bigWork(A); if (S.big && !A.pressed) { A.t = A.hit; A.d = 0; A.lf = -1; return; } if (digAnim(A.dir)) A.rise = 0; else endAct(); return; }   // digging at a big find: on and on, until you move, press again or it ends (js/bigfind.js)
      if (bigDig(A)) { if (digAnim(A.dir)) A.rise = 0; else endAct(); return; }   // one of a big find's spots, or the start of one: no ordinary find   // a go at a big find, or one of its spots (js/bigfind.js): no ordinary find
      const res = TUT.on() ? TUT.find() : rollDig(SITES[A.zone].tier, A.depth, !A.zone, zonePool(A.x, A.y), (digZoneAt(A.x, A.y) || {}).id); res.zone = A.zone | 0; { const dz = digZoneAt(A.x, A.y); if (dz) res.dzone = dz.id; }   // (the first four digs are scripted: js/tutorial.js)
      HOLES.push({ tx: A.tx, ty: A.ty, t: 0, e: A.e || 0 }); A.holed = true; NET.dug(A); const hx = A.x, hy = A.y;
      if (res.kind !== 'dirt') { A.res = res; if (UI.catchPrep) UI.catchPrep(res); A.ph = 'nudge'; A.nt = 0; A.nw = TUT.on() ? rnd(0.3, 0.6) : rnd(NUDGE.wait[0], NUDGE.wait[1]); A.bit = false; A.fx = 0; A.rv = 0; return; }   // something is down there: wait for it to show itself
      recordFind(res); if (digAnim(A.dir)) A.rise = 0; else endAct();
      showFind(res, hx, hy);
    }
  }
}
function winCatch() {   // caught: how long it spent in the green sets how intact it is; then it is held up
  const a = A, c = a.cg, r = a.res, P = c.auto && !c.easy ? c.auto : clamp(c.inT / Math.max(0.5, a.bt), 0, 1); r.P = P; r.win = true; r.mult = c.mult;
  if (r.kind === 'artifact' && !r.ex && !r.fixed) r.pct = finalPct(r.potential, P);
  S.stats.streak = (S.stats.streak | 0) + 1; floater(a.x, a.y - 12, streakMult() > c.mult ? 'x' + streakMult() + ' streak!' : 'Got it!', '#8fe09a'); sfx('catch');
  UI.catchBar(null); a.ph = 'reward'; a.rt = 0; TUT.found(); if (typeof TASKS !== 'undefined') TASKS.ev('brush');
}
function failCatch(msg) {   // missed: the find is lost (the hole stays dug) and the streak starts again
  const a = A; S.stats.streak = 0; S.stats.digs = (S.stats.digs | 0) + 1; if (!a.res.wild) S.stats.sdigs = (S.stats.sdigs | 0) + 1; if (typeof TASKS !== 'undefined') TASKS.ev('dig', { zone: a.res.dzone }); if (typeof attDig === 'function') attDig(a.res && a.res.dzone); UI.catchBar(null); floater(a.x, a.y - 12, msg, '#ff9a8a'); sfx('no'); vib([10, 30, 10]);
  if (digAnim(a.dir)) { a.ph = null; a.res = null; a.rise = 0; } else endAct();
  UI.refresh();
}
function cancelAct() {   // pushing the stick walks away: during the catch (or before tapping the "!") the find is lost
  if (A && A.k === 'dig' && A.res && (A.ph === 'nudge' || A.ph === 'catch')) { failCatch('Walked away'); endAct(); return; }
  if (A && A.k === 'dig' && A.res && A.ph === 'reward') return;   // got it: you always stop and hold it up (a moment; then walking puts it away). Walking used to skip the pose and show the name bigger, floating
  endAct();
}
function actState() {
  if (!A) return null;
  if (A.k === 'dig') {
    if (A.ph === 'nudge') return { icon: 'beach', prog: 0, alert: !!A.bit, hint: A.bit ? 'Something is there! Tap!' : 'Digging...' };
    if (A.ph === 'catch') return { icon: 'brush' + S.gear.brush, prog: 0, alert: false, hint: 'Hold to raise your brush (the green). Keep the find in it to fill the gold bar' };
    return { icon: A.ph ? 'brush' + S.gear.brush : 'beach', prog: A.ph === 'reward' ? 1 : (A.d || 0) / A.dur, alert: false, hint: A.ph ? 'Nice!' : 'Digging...' };
  }
}
// showing off a find from the collection log: you face the camera and hold it up over your head (the pose you find things in), and it goes in chat
const CHAT_LOG = [];   // (chat is not on yet: what you would have said is kept here, and shown in the chat window)
function showOff(id, tier) {
  const it = ITEM[id]; if (!it || !found(id)) return; const rec = hasTiers(id) ? tierRec(id, tier) : S.col[id], pct = it.ex ? 100 : (rec && rec.best) || 0;
  if (A) return; autoWalk = null; ME.dir = 'd'; ME.faceDir = 'd'; ME.face = FACE_OF_DIR.d;
  ME.hold = { res: { kind: 'artifact', id, tier: tier || 1, pct, ex: !!it.ex }, t: 0, dur: 4, pose: { dir: 'd', hands: DIGD.hands } };
  const name = (tier > 1 && tierName(id, tier) ? tierName(id, tier) + ' ' : '') + it.name, col = it.ex ? '#e8d49a' : RAR[it.r | 0].c;
  CHAT_LOG.push({ who: S.name, text: it.ex ? `is showing off a piece of the ${it.set}: ${name}` : `is showing off a ${name} (${pct}% intact)` }); if (CHAT_LOG.length > 20) CHAT_LOG.shift();
  HUD.chat(S.name, it.ex ? `is showing off a piece of the ${esc(it.set)}: <i style="color:${col}">${esc(name)}</i>` : `is showing off a <i style="color:${col}">${esc(name)}</i> (${pct}%)`);
  sfx('rare'); burst(ME.x, ME.y - 36, RAR[it.r | 0].c, 10, 50, 0.8, 50, 1); NET.send({ t: 'show', id, tier: tier || 1, pct });
}
const EMPTY_LINES = {   /* (15 Dec) what you turn up when there is nothing to find: a few for anywhere, a few for each zone */
  any: ['Just worms under here. You apologize to them', 'Ants moving house. You let them pass', 'Just dirt and pebbles', 'A beetle waves at you. Nothing else down here'],
  meadows: ['Mhmm, smells like summer', 'A ladybug lands on your knee, then leaves'],
  shores: ['#CRABS', 'Sand, shells and more sand', 'A hermit crab moved out of this one'],
  wetlands: ['Ugh, just mud. Lots of mud', 'A tadpole found a new home'],
  cliffside: ['Just a rock', 'A lizard scurried away'],
  deep: ['Old dirt. Very old dirt', 'A worm, this deep? Respect'],
};
function emptyLine(x, y) {
  const z = typeof digZoneAt === 'function' ? digZoneAt(x, y) : null, L = [...EMPTY_LINES.any, ...((z && EMPTY_LINES[z[0]]) || []), ...((z && EMPTY_LINES[z[0]]) || [])];   /* (the zone's own lines twice as likely) */
  if (Math.random() < 0.7) return 'Just dirt and pebbles';   /* (15 Dec) mostly the plain line; the fun ones now and then */
  let t = L[Math.floor(Math.random() * L.length)];
  if (t === emptyLine.last || t === 'Just dirt and pebbles') t = L[Math.floor(Math.random() * L.length)]; emptyLine.last = t;
  if (t === '#CRABS') { const n = 1 + Math.floor(Math.random() * 5); t = n === 1 ? 'A crab blinks slowly at you' : n + ' crabs blink slowly at you'; }
  return t;
}
function showFind(res, hx, hy) {   // the find is held up over your head with its name and how intact it is
  if (res.kind === 'dirt') { floater(hx, hy - 8, emptyLine(hx, hy), '#d8c8a8', 2.2, 1); sfx('no'); UI.refresh(); return; }
  ME.hold = { res, t: 0, dur: res.kind === 'artifact' ? 4 : 2.6 };
  const rr = res.kind === 'artifact' ? ITEM[res.id].r : 0;
  sfx(rr >= 1 ? 'rare' : 'catch'); vib(rr >= 1 ? [20, 40, 30] : 20);
  burst(ME.x, ME.y - 30, res.kind === 'artifact' ? RAR[rr].c : '#d8c8a8', 8 + rr * 8, 60 + rr * 15, 0.9, 50, rr >= 1 ? 2 : 1);
  if (res.lost) { setTimeout(() => { floater(ME.x, ME.y - 46, 'Bag full!', '#ff9a8a'); sfx('no'); }, 700); UI.toast('Your bag is full. Sell something to the merchant', 'info'); }
  if (res.kind === 'artifact' && !res.lost && (res.isNew || res.isNewTier) && typeof HUD !== 'undefined' && HUD.newFind) setTimeout(() => HUD.newFind(res), 1100);   // (14 Dec) new in the collection log: the card at the top (js/hud.js HUD.newFind)
  if (res.unlocks && res.unlocks.length) setTimeout(() => UI.note('Recipe unlocked', res.unlocks.map(r => r.name).join(', ')), 1400);
  UI.refresh();
}
function tickHoles(dt) { if (typeof bigTick === 'function') bigTick(); for (let i = HOLES.length - 1; i >= 0; i--) { if (HOLES[i].big) continue; HOLES[i].t += dt; if (HOLES[i].t > HOLE_LIFE) HOLES.splice(i, 1); } }

// ---- drawing: dug spots, site signs, the find above your head, the mattock -----------------------------------------------------------------------
function drawHoles(cx, cy) {
  for (const h of HOLES) if (!(h.e > 0 && CLIFF_GH)) drawHoleAt(h, cx, cy);   // (holes up on a painted cliff are drawn with it: js/game.js)
  if (typeof bigDraw === 'function') bigDraw(cx, cy);   // a big find: its bone, and the spots still to dig (js/bigfind.js)
  if (!(A && (A.e || 0) > 0 && CLIFF_GH)) drawHoleOpening(cx, cy);
}
// The holes' art (tools/src/Holes.aseprite, tools/holes_export.py: assets/tiles/holes.png): four frames of a hole opening up as you dig, then the finished
// hole, joined to the holes beside, above and below it like an autotile: each 8x8 corner of a hole is one of HOLE_K, by its neighbours on that corner's sides
const HOLE_K = ['none', 'v', 'h', 'vh', 'full', 'vd', 'hd'], HOLE_C = [[0, 0, -1, -1], [8, 0, 1, -1], [0, 8, -1, 1], [8, 8, 1, 1]];   // corners TL TR BL BR: x, y in the tile, which side, which way up/down
const HOLE_FILL = 4;   // its last seconds: it fills back in, the opening frames backwards, one a second (and no longer joins the holes beside it)
const holeFill = h => h.t > HOLE_LIFE - HOLE_FILL ? 3 - Math.min(3, Math.floor(h.t - (HOLE_LIFE - HOLE_FILL))) : -1;   // the opening frame it is back to, or -1 (still open)
const holeNb = (h, dx, dy) => { const o = holeAt(h.tx + dx, h.ty + dy); return !!o && (o.e || 0) === (h.e || 0) && holeFill(o) < 0; };   // (a hole up on a cliff top doesn't join one at its foot)
function drawHoleAt(h, cx, cy) {
  const ry = pitZ((h.tx + 0.5) * TS, (h.ty + 0.5) * TS) > 0.01 ? rimY((h.tx + 0.5) * TS, (h.ty + 0.5) * TS) : null;   // (14 Dec) a hole down in a dig site is cut off by the ground in front of it, like you are: it used to show over the site's front edge and the rope
  if (ry != null) { g.save(); g.beginPath(); g.rect(h.tx * TS - cx - 4, -1000, TS + 8, ry - cy + 1000); g.clip(); drawHoleAt0(h, cx, cy); g.restore(); return; }
  drawHoleAt0(h, cx, cy);
}
function drawHoleAt0(h, cx, cy) {
  const x = h.tx * TS - cx, y = h.ty * TS - cy + Math.round(pitZ((h.tx + 0.5) * TS, (h.ty + 0.5) * TS) * PIT_U) - (h.e || 0); if (x < -20 || x > VW || y < -20 || y > VH) return;
  const wh = isWater((h.tx + 0.5) * TS, (h.ty + 0.5) * TS), im = ASSET.img.holes;   // (dug under the water: the same, murky)
  g.globalAlpha = wh ? 0.4 : 1;
  if (!im) { g.fillStyle = '#392632'; g.fillRect(x + 1, y + 4, 14, 8); g.globalAlpha = 1; return; }
  const fill = holeFill(h); if (fill >= 0) { g.drawImage(im, fill * 16, 0, 16, 16, x, y, 16, 16); g.globalAlpha = 1; return; }   // filling back in: smaller each second
  HOLE_C.forEach(([ox, oy, dx, dy], ci) => {
    const v = holeNb(h, 0, dy), hz = holeNb(h, dx, 0), dg = holeNb(h, dx, dy);
    const k = v && hz && dg ? 4 : v && hz ? 3 : v ? (dg ? 5 : 1) : hz ? (dg ? 6 : 2) : 0, n = ci * HOLE_K.length + k;
    g.drawImage(im, n * 8, 16, 8, 8, x + ox, y + oy, 8, 8);
  });
  g.globalAlpha = 1;
}
function drawHoleOpening(cx, cy) {   // a hole opening up: frame 1 as someone else starts their dig, frames 1-4 as yours goes on
  const im = ASSET.img.holes, put = (f, x, y) => { if (im) g.drawImage(im, f * 16, 0, 16, 16, x - 8, y - 8, 16, 16); else { g.fillStyle = '#392632'; g.fillRect(x - 2 - f, y - 2, 4 + 2 * f, 4); } };
  if (NET.on) for (const [k, by] of NET.locks) { if (by === NET.id) continue; const q = k.split(':'); if (q[0] !== AREA) continue; { const wx = (+q[1] + 0.5) * TS, wy = (+q[2] + 0.5) * TS, z = pitZ(wx, wy), ry = z > 0.01 ? rimY(wx, wy) : null; if (ry != null) { g.save(); g.beginPath(); g.rect(Math.round(wx - cx) - 12, -1000, 24, ry - cy + 1000); g.clip(); } put(0, Math.round(wx - cx), Math.round(wy - cy + z * PIT_U)); if (ry != null) g.restore(); } }   // someone else's dig, starting (down in a pit: at its depth, cut off by the ground in front)
  if (A && A.k === 'dig' && !A.fossil && A.d > 0 && A.rise == null && !A.ph) {   // the hole opening up while you dig
    const u = clamp((A.d || 0) / A.dur, 0, 1), ry = A.depth > 0.01 ? rimY(A.x, A.y) : null;   /* (14 Dec) down in a dig site, cut off by the ground in front, like the finished hole */
    if (ry != null) { g.save(); g.beginPath(); g.rect(Math.round(A.x - cx) - 12, -1000, 24, ry - cy + 1000); g.clip(); }
    put(Math.min(3, Math.floor(u * 4)), Math.round(A.x - cx), Math.round(A.y - cy + A.depth * PIT_U));
    if (ry != null) g.restore();
  }
}
function drawLockedShade(cx, cy) {   // dig sites you can't work yet are dimmed
  for (const r of W.sites) {
    if (siteOpen(r.zone) || r.x1 < cx || r.x0 > cx + VW || r.y1 < cy || r.y0 > cy + VH) continue;
    if (!r._sh) { const c = mk(Math.ceil(r.x1 - r.x0) + TS, Math.ceil(r.y1 - r.y0) + TS); c.g.fillStyle = 'rgba(30,14,14,0.42)'; for (const j of r.tiles) { const tx = j % MW, ty = (j / MW) | 0; c.g.fillRect(tx * TS - r.x0, ty * TS - r.y0, TS, TS); } r._sh = c; }   // (drawn once, then laid down in one go)
    g.drawImage(r._sh, Math.round(r.x0 - cx), Math.round(r.y0 - cy));
  }
}
function drawSiteBoards(cx, cy) {   // a sign on every dig site: its name and what it needs
  for (const r of W.sites) {
    if (r.x1 < cx - 40 || r.x0 > cx + VW + 40 || r.y1 < cy - 20 || r.y0 > cy + VH + 40) continue;
    const zn = SITES[r.zone], locked = !siteOpen(r.zone), sx = Math.round((r.x0 + r.x1) / 2 - cx), sy = Math.round(r.y0 - cy - 9), txt = zn.n, sub = locked ? 'Needs ' + toolFor(r.zone) : 'Tier ' + zn.tier + ' dig site';
    g.font = 'bold 7px "m6x11", monospace'; const w = Math.max(g.measureText(txt).width, g.measureText(sub).width, 40) + 8;
    const mx = ME.x - cx, my = ME.y - cy; g.globalAlpha = Math.abs(mx - sx) < w / 2 + 10 && my - 52 < sy + 9 && my > sy - 12 ? 0.3 : 1;   // the sign fades when you stand behind it
    g.fillStyle = locked ? '#4a2f2f' : '#6b4423'; g.fillRect(sx - w / 2, sy - 12, w, 17); g.fillStyle = locked ? '#8a5a5a' : '#a8743a'; g.fillRect(sx - w / 2, sy - 12, w, 1); g.fillStyle = '#2a1c14'; g.fillRect(sx - 1, sy + 5, 2, 4);
    g.fillStyle = '#f5e9cf'; g.textAlign = 'center'; g.fillText(txt, sx, sy - 5); g.font = '6px "m6x11", monospace'; g.fillStyle = locked ? '#ff9a8a' : '#a8e8a0'; g.fillText(sub, sx, sy + 2); g.globalAlpha = 1;
  }
}
function drawDigMarker(cx, cy, now) {   // the corners of the tile you would dig: drawn on the ground, under you and everything standing on it
  if (!target || target.kind !== 'dig' || !S.digMark) return;   // (Settings, Graphics: Dig marker; off unless turned on)
  const x = target.tx * TS - cx, y = target.ty * TS - cy + Math.round(pitZ((target.tx + 0.5) * TS, (target.ty + 0.5) * TS) * PIT_U) - (target.e || 0), ok = spotOpen(target) && !holeAt(target.tx, target.ty); g.fillStyle = ok ? `rgba(255,255,255,${0.26 + 0.08 * Math.sin(now * 3)})` : 'rgba(255,120,110,0.35)';   // (faint: a hint, not a box)
  const L = 3;   // only the four corners are marked: short L-shapes, not a full box
  g.fillRect(x, y, L, 1); g.fillRect(x, y, 1, L); g.fillRect(x + TS - L, y, L, 1); g.fillRect(x + TS - 1, y, 1, L);
  g.fillRect(x, y + TS - 1, L, 1); g.fillRect(x, y + TS - L, 1, L); g.fillRect(x + TS - L, y + TS - 1, L, 1); g.fillRect(x + TS - 1, y + TS - L, 1, L);
}
const visTop = c => { if (c.vt != null) return c.vt; let t = 0; try { const w = c.width, h = c.height, d = (c.g || c.getContext('2d')).getImageData(0, 0, w, h).data; t = h; for (let y = 0; y < h && t === h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 20) { t = y; break; } } catch (e) { } return c.vt = t; };   // the first row of a picture with something drawn in it
function drawMarker(cx, cy, now) {   // the bobbing arrow over a camp or other thing you can use
  if (!target || target.kind === 'dig' || TUT.pointing) return;   // (the walkthrough's own pointer is showing: not two at once)
  if (target.mark) { const bob = Math.round(Math.sin(now * 6) * 1.5), hs = ASSET.img.hand_soft, mx = Math.round(target.mark[0] - cx), my = Math.round(target.mark[1] - cy + bob); if (hs) { g.save(); g.globalAlpha = 0.9; g.translate(mx + 4, my); g.rotate(Math.PI); g.drawImage(hs, 0, 0); g.restore(); } return; }   // (a shop desk: over the shopkeeper's head, not the building's roof)
  if (!target.ref) return;   // (a target with no thing to point at, like a big find's spot: nothing to hover over. Without this the frame stopped here, before the time of day's tint and the lit signs)
  const o = target.ref, bob = Math.round(Math.sin(now * 6) * 1.5), px = Math.round(o.x - cx), py = Math.round(o.y - 44 - cy + bob), hs = ASSET.img.hand_soft, sp = o.k === 'mprop' && typeof museumSpr === 'function' ? (museumSpr(o) || o.spr) : o.spr, top = sp && sp.ay && o.k !== 'museum' ? Math.round(o.y - sp.ay + visTop(sp) - 2 - cy + bob) : py;   // (the hand just above the top of what is drawn)
  if (hs) { g.save(); g.globalAlpha = 0.9; g.translate(px + 4, top); g.rotate(Math.PI); g.drawImage(hs, 0, 0); g.restore(); return; }   // the soft hand, its finger pointing down at it (tools/src/UI.aseprite); turned over, its fingertip (4 pixels in from its left) lands on the spot
  g.fillStyle = '#2a1c1c'; g.fillRect(px - 3, py - 1, 7, 2); g.fillRect(px - 2, py + 1, 5, 2); g.fillRect(px - 1, py + 3, 3, 1);
  g.fillStyle = '#f2b84b'; g.fillRect(px - 2, py, 5, 1); g.fillRect(px - 1, py + 1, 3, 1); g.fillRect(px, py + 2, 1, 1);
}
function drawHoldIcon(e, cx, cy, now) {   // the find rises above your head and bobs (yours, or another player's: e.hold)
  const H = e === ME ? ME.hold : e.hold; if (!H) return;
  if (H.pose) { const h = H, ic = itemIcon(h.res.id, h.res.tier), u = Math.min(1, h.t / 0.2), fade = clamp((h.dur - h.t) / 0.35, 0, 1); g.globalAlpha = fade; g.drawImage(ic, Math.round(e.x + h.pose.hands[0] - ic.width / 2 - cx), Math.round(e.y + h.pose.hands[1] - ic.height / 2 - cy + (1 - u) * 4), ic.width, ic.height); g.globalAlpha = 1; return; }   // held between the hands of the reward pose
  const h = H, r = h.res, ic = itemIcon(r.id, r.tier), big = r.kind === 'artifact', u = Math.min(1, h.t / 0.24), k = 2.70158, eb = 1 + k * Math.pow(u - 1, 3) + 1.70158 * Math.pow(u - 1, 2);
  const fade = clamp((h.dur - h.t) / 0.35, 0, 1), sz = Math.round(ic.width * (big ? 3 : 2) * eb), bob = Math.round(Math.sin(now * 4)), top = Math.round(e.y - 44 - sz + bob - cy);
  g.globalAlpha = fade;
  if (big && r.pct >= 80) { g.fillStyle = 'rgba(255,240,170,0.9)'; for (let i = 0; i < 4; i++) { const a = now * 2 + i * 1.57, rr = sz * 0.55 + 4; g.fillRect(Math.round(e.x - cx + Math.cos(a) * rr), Math.round(top + sz / 2 + Math.sin(a) * rr * 0.7), 2, 2); } }
  g.drawImage(ic, Math.round(e.x - sz / 2 - cx), top, sz, sz); g.globalAlpha = 1;
}
function drawHoldText(cx, cy) {   // over the held find: its name in the rarity colour and, for artifacts, how intact it is, each with a thin dark shadow
  if (!ME.hold) return; const h = ME.hold, r = h.res, it = ITEM[r.id], big = r.kind === 'artifact', x = Math.round(ME.x - cx);
  const y = Math.round(ME.y + pitZ(ME.x, ME.y) * PIT_U - (ME.elev || 0) - (h.pose ? 45 : 44 + 16 * (big ? 3 : 2)) - cy), col = big ? RAR[it.r].c : '#d8c8a8', txt = big ? (r.tier > 1 ? tierName(r.id, r.tier) + ' ' : '') + it.name : '+' + r.n + ' ' + it.name;
  g.globalAlpha = clamp((h.dur - h.t) / 0.35, 0, 1) * (h.t > 0.2 ? 1 : h.t / 0.2); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const line = (t, yy, c, f) => { g.font = f; g.fillStyle = 'rgba(14,10,8,0.9)'; g.fillText(t, x + 1, yy + 1); g.fillText(t, x, yy + 1); g.fillText(t, x + 1, yy); g.fillStyle = c; g.fillText(t, x, yy); };
  if (big) line(r.ex ? ((ITEM[r.id] && ITEM[r.id].name) || 'Exhibit piece') : r.pct + '% intact', y, r.ex ? '#e8d49a' : pctCol(r.pct), 'bold 7px "m6x11", monospace');   /* (14 Dec) just how intact it is over your head; a new find's name goes on the card at the top (HUD.newFind) */
  else line(txt, y, col, 'bold 7px "m6x11", monospace');
  g.globalAlpha = 1; g.font = '6px "m6x11", monospace';
}
// ---- trees: the crown is drawn over everything and sways; leaves drift down from it ---------------------------------------------------------------------
const objUp = o => o.lv && typeof CLIFF_HT !== 'undefined' ? CLIFF_HT[o.lv] : 0;   // how high the top it stands on is (0 on the ground)
const sameLv = o => Math.abs((ME.elevZ || 0) - objUp(o)) < 1.5;   // only things on the level you are walking on react to you
const footY = o => o.y + objUp(o);   // where it stands in the coordinates you walk in (up on a top, you walk that much further down than you are drawn)
const LEAVES = [], BUSH_HOLD = 3;   // seconds a bush stays squashed after you step off it
function tickTrees(dt) {
  if (!W.objs) return; const t = performance.now() / 1000;
  for (const o of W.objs) {
    if (o.k === 'decor' && /^bush/.test(o.src.d)) {   // walk onto a bush and it squashes down; step off and it springs back
      if (o.dugH) continue;   // (dug away: nothing to squash)
      const fy = footY(o), on = sameLv(o) && Math.abs(ME.x - o.x) < o.spr.width / 2 && ME.y > fy - 8 && ME.y < fy + 5;
      if (on && !o.lock) { o.lock = true; o.hold = BUSH_HOLD; if (ME.moving) { for (let i = 0; i < 5; i++) spawnLeaf(o); sfx('rustle'); } }   // stepping on squashes it, and it stays flat for a few seconds after you leave; until it has sprung back up it cannot be squashed again
      if (o.lock) { if (on) o.hold = BUSH_HOLD; else o.hold -= dt; if (o.hold <= 0 && (o.sq || 0) < 0.05) o.lock = false; }
      const down = o.lock && (on || o.hold > 0); o.on = on; o.sq = (o.sq || 0) + ((down ? 1 : 0) - (o.sq || 0)) * Math.min(1, dt * (down ? 14 : 10)); continue;
    }
    if (o.k === 'decor' && /^flower/.test(o.src.d)) {   // flowers bend away as you brush through, then wobble back upright
      const near = sameLv(o) && Math.abs(ME.x - o.x) < 11 && Math.abs(ME.y - footY(o)) < 9;
      if (near && ME.moving && (!o.rt || t - o.rt > 0.5)) { o.rt = t; o.lv = (o.x >= ME.x ? 1 : -1) * 9; }
      o.lv = o.lv || 0; o.lp = o.lp || 0; o.lv += (-o.lp * 90 - o.lv * 7) * dt; o.lp += o.lv * dt;
      o.lean = o.lp; continue;
    }
    if (o.k === 'decor' && ROLL[o.src.d]) {   // pebbles and small rocks get kicked and roll; the bigger the stone, the less it rolls
      const f = ROLL[o.src.d]; o.vx = o.vx || 0; o.vy = o.vy || 0; o.ang = o.ang || 0;
      const R = STONE_R[o.src.d], cyo = o.spr.height / 2, dx = o.x - ME.x, dy = footY(o) - cyo - (ME.y - 2), d = Math.hypot(dx, dy * 1.3);   // distance from you to the middle of the stone
      if (ME.moving && sameLv(o) && d < R + 5 && d > 0.1) { const k = 62 * f / d; o.vx = dx * k; o.vy = dy * k; }
      const sp = Math.hypot(o.vx, o.vy);
      if (sp > 2.5) {
        const nx = o.x + o.vx * dt, ny = o.y + o.vy * dt, z0 = pitZ(o.x, o.y);
        if (o.lv) {   // up on a top: it rolls about on that top (not off the edge, not through a trunk or onto a stair)
          const ok = (x, y) => cliffTopAt(x, y) === o.lv && cliffTopAt(x, y - R * 1.4) === o.lv && !liftBlocked(x, y + objUp(o), o.lv) && !cliffStairAt(x, y + objUp(o));
          if (ok(nx, o.y)) o.x = nx; else o.vx *= -0.35; if (ok(o.x, ny)) o.y = ny; else o.vy *= -0.35;
          o.ang += (o.vx >= 0 ? 1 : -1) * sp * dt / R; const fr = Math.exp(-3.2 * dt); o.vx *= fr; o.vy *= fr; liftSort(o); continue;
        }   // a stone can roll off a ledge (it drops to the lower ground) or into the water (it sinks), but not up a wall
        if (!blockedAt(nx, o.y, R, R * 1.4, 'stone') && pitZ(nx, o.y) > z0 - 0.55) o.x = nx; else o.vx *= -0.35;
        if (!blockedAt(o.x, ny, R, R * 1.4, 'stone') && pitZ(o.x, ny) > pitZ(o.x, o.y) - 0.55) o.y = ny; else o.vy *= -0.35;
        o.ang += (o.vx >= 0 ? 1 : -1) * sp * dt / R;
        const fr = Math.exp(-3.2 * dt); o.vx *= fr; o.vy *= fr;
        if (isWater(o.x, o.y - 1)) { o.dead = true; burst(o.x, o.y - 2, '#d8f0f8', 7, 36, 0.55, 100, 1); RP.push({ x: o.x, y: o.y, t: 0, max: 0.8, big: false }); }   // plop: it sinks out of sight
      } else o.vx = o.vy = 0;
      { const tz = pitZ(o.x, o.y); o.pz = o.pz == null ? tz : o.pz + (tz - o.pz) * Math.min(1, dt * 9); }   // the stone drops to the ground it is on
      continue;
    }
    if (o.k !== 'tree') continue; o.sx = 0;
    if (Math.abs(o.x - ME.x) > 220 || Math.abs(o.y - ME.y) > 260) continue;   // only trees near you are alive
    o.shake = Math.max(0, o.shake - dt); const sw = o.bare ? 0 : Math.round(Math.sin(t * 0.8 + o.ph) * 1.2 + Math.sin(t * 1.9 + o.ph * 2) * 0.5); o.sx = sw + Math.round(Math.sin(t * 42) * o.shake * 2.4);
    if (!o.bare && SPR.leaves.length) { o.lt -= dt; if (o.lt <= 0) { o.lt = rnd(3.5, 8); spawnLeaf(o); } }
    if (ME.moving && sameLv(o) && Math.hypot(ME.x - o.x, (ME.y - footY(o)) * 1.2) < 13 && !o.bare) { if (!o.rt || t - o.rt > 1.6) { o.rt = t; o.shake = 0.55; for (let i = 0; i < 4; i++) spawnLeaf(o); } }   // brush past the trunk and the crown rustles
  }
  if (W.objs.some(o => o.dead)) W.objs = W.objs.filter(o => !o.dead);   // stones that rolled into the water are gone
  for (let i = LEAVES.length - 1; i >= 0; i--) {
    const l = LEAVES[i]; l.t += dt;
    if (!l.land) { l.y += l.vy * dt; l.x += (Math.sin(l.t * 1.7 + l.ph) * 9 + l.vx) * dt; if (l.y >= l.gy) { l.y = l.gy; l.land = true; l.lt = 0; } }
    else { l.lt += dt; if (l.lt > 3.5) LEAVES.splice(i, 1); }
  }
}
const ROLL = { pebble0: 1, pebble1: 0.85, pebble2: 0.75, rock0: 0.3 };
const STONE_R = { pebble0: 1.5, pebble1: 2, pebble2: 2.5, rock0: 3.5 };   // each stone's collider radius: a tight circle around the middle of its sprite, which is also what it spins around   // how far each stone rolls when kicked; rock1 is too big to move
const LEAF_TINT = new WeakMap();   // a crown (or bush) picture -> the falling-leaf frames recoloured to its own leaf colours
function leafSetFor(img) {
  if (!img || !SPR.leaves.length) return SPR.leaves; let set = LEAF_TINT.get(img); if (set) return set;
  const lum = (r, g2, b) => 0.3 * r + 0.59 * g2 + 0.11 * b;
  let pal = null;
  try {   // the crown's colours, darkest to lightest (only fully drawn pixels; greys and browns of the trunk barely show in a crown)
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, cols = [];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) cols.push([d[i], d[i + 1], d[i + 2]]);
    c.width = c.height = 0;   // (let the phone have its canvas memory back at once: iOS has a hard limit)
    if (cols.length > 20) { cols.sort((a, b) => lum(...a) - lum(...b)); pal = [0.2, 0.5, 0.8].map(q => cols[Math.floor(q * (cols.length - 1))]); }
  } catch (e) { }
  if (!pal) { LEAF_TINT.set(img, SPR.leaves); return SPR.leaves; }
  set = SPR.leaves.map(fr => fr.map(src => {   // each leaf pixel takes the crown colour at the same lightness rank (dark edge, mid, highlight)
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d'); x.drawImage(src, 0, 0);
    const id = x.getImageData(0, 0, c.width, c.height), d = id.data, ls = [];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) ls.push(lum(d[i], d[i + 1], d[i + 2]));
    const lo = Math.min(...ls), hi = Math.max(...ls);
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const f = hi > lo ? (lum(d[i], d[i + 1], d[i + 2]) - lo) / (hi - lo) : 0.5, p = pal[f < 0.34 ? 0 : f < 0.67 ? 1 : 2]; d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; }
    x.putImageData(id, 0, 0); c.ax = src.ax; c.ay = src.ay; return c;
  }));
  LEAF_TINT.set(img, set); return set;
}
function spawnLeaf(o) {
  if (o.k === 'decor') { const w = o.spr.width; LEAVES.push({ x: o.x + rnd(-w / 3, w / 3), y: o.y - rnd(4, o.spr.height * 0.7), vy: rnd(14, 24), vx: rnd(-8, 8), ph: rnd(0, 6.28), t: 0, k: Math.floor(rnd(0, 3)), gy: o.y + rnd(-2, 6), land: false, lt: 0, set: leafSetFor(o.spr) }); return; }
  const c = o.crown, x = o.x - c.ax + rnd(0.15, 0.85) * c.width, y = o.y - c.ay + rnd(0.4, 0.95) * c.height;
  LEAVES.push({ x, y, vy: rnd(10, 17), vx: rnd(-3, 3), ph: rnd(0, 6.28), t: 0, k: Math.floor(rnd(0, 3)), gy: o.y + rnd(-8, 12), land: false, lt: 0, set: leafSetFor(o.crown) });
}
function drawCrowns(cx, cy, now) {
  for (const o of W.objs) {
    if (o.k !== 'tree' || o.bare || !o.crown) continue; const c = o.crown, x = o.x - c.ax, y = o.y - c.ay;
    if (x + c.width < cx - 10 || x > cx + VW + 10 || y + c.height < cy - 10 || y > cy + VH + 10) continue;
    let a = 1; if (false) { const over = ME.x + 9 > x && ME.x - 9 < x + c.width && ME.y > y && ME.y - 46 < y + c.height; o.fa = (o.fa == null ? 1 : o.fa) + ((over ? 0.38 : 1) - (o.fa == null ? 1 : o.fa)) * 0.18; a = o.fa; }
    const sx = o.sx || 0, px = Math.round(x - cx), py = Math.round(y - cy), h = c.height, b1 = Math.round(h * 0.34), b2 = Math.round(h * 0.67);
    if (a < 1) g.globalAlpha = a;
    g.drawImage(c, 0, 0, c.width, b1, px + sx, py, c.width, b1);                                   // the top of the crown sways most,
    g.drawImage(c, 0, b1, c.width, b2 - b1, px + Math.round(sx * 0.6), py + b1, c.width, b2 - b1);   // the middle less,
    g.drawImage(c, 0, b2, c.width, h - b2, px + Math.round(sx * 0.25), py + b2, c.width, h - b2);   // and the bottom hardly at all
    g.globalAlpha = 1;
  }
}
function drawLeaf(l, cx, cy) {
  if (l.x < cx - 10 || l.x > cx + VW + 10 || l.y < cy - 10 || l.y > cy + VH + 10) return;
  const fr = l.land ? 3 : Math.floor(l.t * 7) % 4, s = (l.set || SPR.leaves)[fr][l.k]; if (l.land) g.globalAlpha = clamp(1 - Math.max(0, l.lt - 2.5), 0, 1);
  g.drawImage(s, Math.round(l.x - s.ax - cx), Math.round(l.y - s.ay - cy)); g.globalAlpha = 1;
}

// ---- a dithered ghost of you over whatever hides you (objects in front of you, the rim of a pit) --------------------------------------------------
const GHOST_MODE = new URLSearchParams(location.search).get('ghost') || 'outline';   // how you show through things in front of you: 'fade' (the object turns see-through), 'outline' (a thin outline of you), 'dither' (a sparse ghost of you)
const GHOST = { sil: null, mask: null, checker: null, tmp: null };
const GHOST_BIG = new Set(['bldg', 'shop', 'gear', 'ward', 'camp', 'museumback', 'museumcols', 'wallocc']);   // only walls and buildings show your outline when they hide you; benches, anvils, fires, plants and rocks do not
function behindAlpha(o) {   // 'fade' mode: an object drawn over you turns see-through while it covers you
  if (GHOST_MODE !== 'fade' || !o.spr || !ME || o.k === 'me' || o.k === 'tree' || o.k === 'decor' || o.nosel) return 1;   // (the top of a doorway arch stays solid: you walk under it)
  const s = o.spr, over = o.y > ME.y && ME.x + 9 > o.x - s.ax && ME.x - 9 < o.x - s.ax + s.width && ME.y > o.y - s.ay && ME.y - 46 < o.y;
  o.fa = (o.fa == null ? 1 : o.fa) + ((over ? 0.38 : 1) - (o.fa == null ? 1 : o.fa)) * 0.18; return o.fa;
}
function drawGhost(L, cx, cy) {
  const e = ME, spr = heroSprite(faceIdx(e), (A && A.k === 'dig') || ME.hold ? 0 : heroFrameOf(e), null), w = spr.width, h = spr.height;
  const bob = A && A.k === 'dig' ? -Math.round(Math.max(0, Math.sin(A.t * 15))) : ME.wave ? -(Math.floor(ME.wave.t * 8) % 2) : 0, z = pitZ(e.x, e.y);
  const sx = Math.round(e.x - spr.ax - cx), sy = Math.round(e.y - spr.ay - cy + bob) + Math.round(z * PIT_U) - Math.round(ME.elev || 0);
  const near = (x0, y0, sw, sh) => x0 + sw > sx && x0 < sx + w && y0 + sh > sy && y0 < sy + h;
  const front = (GHOST_MODE === 'fade' ? [] : L.slice(L.indexOf(e) + 1).filter(o => o.spr && GHOST_BIG.has(o.k) && !(o.k === 'bldg' && o.fade < 1) && near(o.x - o.spr.ax - cx, o.y - o.spr.ay - cy, o.spr.width, o.spr.height))).map(o => ({ spr: o.spr, px: Math.round(o.x - o.spr.ax - cx), py: Math.round(o.y - o.spr.ay - cy) }));   // things drawn after you that overlap you
  const ry = z > 0.01 ? rimY(e.x, e.y) : null;
  if (!front.length && ry == null) return;
  if (!GHOST.mask) { GHOST.tmp = mk(48, 56); GHOST.mask = mk(48, 56); GHOST.sil = mk(48, 56); GHOST.checker = mk(48, 56); for (let y = 0; y < 56; y++) for (let x = 0; x < 48; x++) if ((x & 1) && (y & 1)) GHOST.checker.g.fillRect(x, y, 1, 1); }
  const M = GHOST.mask, Sil = GHOST.sil, ox = 8, oy = 4;   // work area: your sprite sits at (ox, oy) inside it
  M.g.clearRect(0, 0, 48, 56); Sil.g.clearRect(0, 0, 48, 56);
  M.g.globalCompositeOperation = 'source-over'; M.g.fillStyle = '#fff';
  if (ry != null) M.g.fillRect(0, Math.round(ry - cy - sy) + oy, 48, 56);
  for (const o of front) M.g.drawImage(o.spr, o.px - sx + ox, o.py - sy + oy);   // where something solid is drawn over you
  if (GHOST_MODE === 'outline') {   // a one pixel outline of you, only where something hides you
    const T = GHOST.tmp; T.g.clearRect(0, 0, 48, 56); T.g.globalCompositeOperation = 'source-over'; T.g.drawImage(spr, ox, oy); T.g.globalCompositeOperation = 'source-in'; T.g.fillStyle = '#fff'; T.g.fillRect(0, 0, 48, 56); T.g.globalCompositeOperation = 'source-over';
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) Sil.g.drawImage(T, dx, dy);
    Sil.g.globalCompositeOperation = 'destination-out'; Sil.g.drawImage(T, 0, 0);
    Sil.g.globalCompositeOperation = 'source-atop'; Sil.g.fillStyle = 'rgba(255,238,200,0.7)'; Sil.g.fillRect(0, 0, 48, 56);
  } else {
    Sil.g.drawImage(spr, ox, oy);
    Sil.g.globalCompositeOperation = 'destination-out'; Sil.g.drawImage(GHOST.checker, 0, 0); Sil.g.drawImage(GHOST.checker, 1, 0); Sil.g.drawImage(GHOST.checker, 0, 1);   // dither: only one pixel in four is kept
    Sil.g.globalCompositeOperation = 'source-atop'; Sil.g.fillStyle = 'rgba(190,225,255,0.12)'; Sil.g.fillRect(0, 0, 48, 56);
  }
  Sil.g.globalCompositeOperation = 'destination-in'; Sil.g.drawImage(M, 0, 0); Sil.g.globalCompositeOperation = 'source-over';
  g.save(); g.translate(snapDev(e.x - Math.round(e.x)), snapDev(e.y - Math.round(e.y))); g.globalAlpha = GHOST_MODE === 'outline' ? 0.55 : 0.55; g.drawImage(Sil, sx - ox, sy - oy); g.restore();
}
function drawMattock(e, cx, cy, now) {   // placeholder dig animation: the character stands in the idle pose and swings the mattock down into the spot
  const dv = DV[e.dir] || [0, 1], hx = e.x + dv[0] * 6, hy = e.y - 17 + (dv[1] < 0 ? -2 : 0), raised = [hx - dv[0] * 3, hy - 15];
  const cyc = (A.t * 2.4) % 1, u = cyc < 0.62 ? 1 - cyc / 0.62 : (cyc - 0.62) / 0.38, ease = cyc < 0.62 ? u : u * u;   // lift slowly, strike fast
  const tx = raised[0] + (A.x - raised[0]) * (1 - ease), ty = raised[1] + (A.y - 3 - raised[1]) * (1 - ease);
  const x0 = Math.round(hx - cx), y0 = Math.round(hy - cy), x1 = Math.round(tx - cx), y1 = Math.round(ty - cy), col = mattock().col;
  lineG(x0, y0, x1, y1, '#7a5230'); lineG(x0 + 1, y0, x1 + 1, y1, '#a8743a');
  g.fillStyle = col; g.fillRect(x1 - 3, y1 - 1, 7, 3); g.fillStyle = shade(col, 45); g.fillRect(x1 - 3, y1 - 1, 7, 1); g.fillStyle = shade(col, -50); g.fillRect(x1 - 3, y1 + 1, 7, 1);
}

// ---- UI: materials chip, collection, gear, camp --------------------------------------------------------------------------------------------------
const chipIcon = id => `<img src="${itemURL(id)}" alt="">`;
UI.matsHTML = () => ['nails', 'fabric', 'boot', 'scrap'].map(id => `<span class="mt" title="${ITEM[id].name}">${chipIcon(id)}<b>${S.mats[id] | 0}</b></span>`).join('') + `<span class="mt${bagUsed() >= bagCap() ? ' full' : ''}" title="Bag slots"><img src="${actURL('bag')}" alt=""><b>${bagUsed()}/${bagCap()}</b></span><span class="mt coin" title="Coins"><b>${S.coins | 0}</b></span>`;   // materials, bag slots used and coins
function extrasOf(id) {   // spare copies of a common find: everything except your best one
  const list = S.arts.filter(a => a.id === id).sort(byBest); return list.slice(1);
}
const byBest = (p, q) => ((q.tier | 0) || 1) - ((p.tier | 0) || 1) || q.pct - p.pct;   // your best copy: the highest tier, then the most intact
const scrapFor = a => 1 + (a.pct >= 60 ? 1 : 0) + (((a.tier | 0) || 1) - 1);
const costHTML = cost => Object.keys(cost).map(id => `<span class="cst ${(S.mats[id] | 0) >= cost[id] ? 'ok' : 'no'}">${chipIcon(id)}${S.mats[id] | 0}/${cost[id]}</span>`).join('');

UI.openBook = function () {
  const total = ARTIFACTS.length, got = ARTIFACTS.filter(a => found(a.id)).length;
  const cards = ARTIFACTS.map(a => {
    const c = S.col[a.id], ok = c && c.n > 0;
    return `<div class="card ${ok ? '' : 'unk'}" style="--rc:${RAR[a.r].c}"><img src="${itemURL(a.id)}" alt=""><b>${ok ? esc(a.name) : '???'}</b><small>${ok ? RAR[a.r].n : 'Not found yet'}</small>`
      + (ok ? `<div class="pbar"><i style="width:${c.best}%;background:${pctCol(c.best)}"></i></div><small>Best ${c.best}% intact · found ${c.n}</small><p>${esc(a.desc)}</p>` : '') + '</div>';
  }).join('');
  const salv = SALVAGE.map(s => `<span class="mt big" title="${esc(s.desc)}">${chipIcon(s.id)}<b>${esc(s.name)}</b> ×${S.mats[s.id] | 0}</span>`).join('');
  UI.open('book', `${head('Collection')}<p class="note">${got} of ${total} artifacts found</p><div class="cards">${cards}</div><h3 class="sub">Salvage</h3><div class="mats">${salv}</div>`);
};
UI.openGear = function () {
  const m = mattock(), b = brush();
  const sites = SITES.slice(1).map((s, i) => `<div class="row"><div class="grow"><b>${esc(s.n)}</b><small>Tier ${s.tier}</small></div><span class="${siteOpen(i + 1) ? 'okt' : 'lockt'}">${siteOpen(i + 1) ? 'Open' : 'Needs ' + toolFor(i + 1)}</span></div>`).join('');
  UI.open('gear', `${head('Gear')}<div class="list"><div class="row"><img src="${itemURL('mattock' + S.gear.mattock)}" alt=""><div class="grow"><b>${esc(m.n)}</b><small>${m.t} s digs</small></div></div>
    <div class="row"><img src="${itemURL('brush' + S.gear.brush)}" alt=""><div class="grow"><b>${esc(b.n)}</b><small>${esc(b.d)}</small></div></div></div>
    <h3 class="sub">Dig sites</h3><p class="note">You can dig almost anywhere, but only these marked sites have good odds of real artifacts.</p><div class="list">${sites}</div><p class="note">Upgrade your mattock at the workbench.</p><div class="foot"><button class="btn small" data-act="snd">Sound: ${S.sound ? 'On' : 'Off'}</button><button class="btn small" data-act="testmenu">Test tools</button></div>`);
};
UI.openCamp = function (tab, station) { UI.cstation = station || null; UI.ctab = tab; UI.renderCamp(tab || 'process'); sfx('pop'); };   // station: 'furnace', 'anvil' or 'bench' show just their own job
UI.renderCamp = function (tab) {   // the furnace (smelt spare commons) and the anvil and workbench (better tools), in the shared window layout
  const st = UI.cstation; UI.ctab = tab = st === 'furnace' ? 'process' : st ? 'craft' : (tab || UI.ctab || 'process'); let rows, note = '';
  if (tab === 'process') {
    rows = ARTIFACTS.filter(a => a.r === 0).map(a => { const ex = extrasOf(a.id), scrap = ex.reduce((t, x) => t + scrapFor(x), 0);
      return { icon: logPic(a.id, bestTier(a.id)), name: esc(a.name), sub: ex.length ? ex.length + ' spare → ' + scrap + ' scrap' : 'No spares', btn: { label: 'Smelt', act: 'process:' + a.id, dis: !ex.length || !!S.furnace } }; });
    const fi = furnaceInfo(); note = S.furnace ? (fi.st === 'ready' ? 'A bar is waiting on the belt' : 'Smelting...') : '';
  } else {
    rows = RECIPES.filter(r => !st || (st === 'anvil' ? r.kind === 'mattock' : r.kind === 'brush')).map(r => { const rs = recipeState(r), ic = logPic((r.kind === 'mattock' ? 'mattock' : 'brush') + r.to);
      const price = SALVAGE_ON ? 'Craft' : r.coins + 'g';
      return { icon: ic, name: esc(r.name), sub: rs === 'locked' ? 'Find a ' + esc(ITEM[r.unlock].name) + ' to unlock' : esc(r.d), cls: rs === 'locked' || rs === 'later' ? 'dim' : '',
        btn: rs === 'done' ? { label: 'Owned', dis: true } : rs === 'later' ? { label: 'Later', dis: true } : rs === 'locked' ? { label: 'Locked', dis: true } : { label: price, act: 'craft:' + r.id, dis: rs !== 'ready', cls: rs === 'ready' ? 'on' : '' } }; });
  }
  const title = st ? STATION[st].title : 'Camp', tabs = st ? null : [['process', 'Process'], ['craft', 'Craft']];
  WIN.open('camp', { key: 'camp' + (st || ''), title, coins: !SALVAGE_ON && tab === 'craft', note, tabs, tab, tabAct: 'ctab', rows }, () => UI.renderCamp());
};
function recipeState(r) {   // 'done' | 'locked' | 'later' | 'ready' | 'short'
  const cur = r.kind === 'mattock' ? S.gear.mattock : S.gear.brush;
  if (cur >= r.to) return 'done'; if (cur < r.to - 1) return 'later';   // a recipe makes the tool right after the one you hold
  if (!found(r.unlock)) return 'locked';
  if (!SALVAGE_ON) return S.coins >= r.coins ? 'ready' : 'short';   // (without salvage the tools cost coins)
  return Object.keys(r.cost).every(id => (S.mats[id] | 0) >= r.cost[id]) ? 'ready' : 'short';
}
function recipeRow(r) {
  const st = recipeState(r), icon = itemURL((r.kind === 'mattock' ? 'mattock' : 'brush') + r.to);
  let right;
  if (st === 'done') right = '<span class="okt">Owned</span>'; else if (st === 'later') right = '<span class="lockt">Craft the one before first</span>';
  else if (st === 'locked') right = `<span class="lockt">Find a ${esc(ITEM[r.unlock].name)} to unlock</span>`;
  else right = `<button class="btn small ${st === 'ready' ? '' : 'dis'}" data-act="craft:${r.id}">Craft</button>`;
  const cost = st === 'locked' || st === 'later' ? '' : `<div class="costs">${SALVAGE_ON ? costHTML(r.cost) : '<span class="coins">' + r.coins + ' coins</span>'}</div>`;
  return `<div class="row ${st === 'locked' || st === 'later' ? 'dim' : ''}"><img src="${icon}" alt=""><div class="grow"><b>${esc(r.name)}</b><small>${esc(r.d)}</small>${cost}</div>${right}</div>`;
}
function craft(id) {
  const r = RECIPES.find(x => x.id === id); if (!r || recipeState(r) !== 'ready') { sfx('no'); return; }
  if (SALVAGE_ON) for (const k in r.cost) S.mats[k] -= r.cost[k]; else S.coins -= r.coins;
  if (r.kind === 'mattock') S.gear.mattock = r.to; else S.gear.brush = r.to;
  sfx('level'); UI.toast(r.name + ' crafted!', 'gold');
  if (r.kind === 'mattock') { const z = SITES.findIndex((s, i) => i && s.tier === mattock().tier); const zn = ZONES.filter(q => q.tier === z).map(q => q.n).join(', ') || (z > 0 ? SITES[z].n : ''); if (z > 0 && siteOpen(z)) setTimeout(() => { UI.note('New area unlocked', zn); HUD.tipFlash(`${zn} ${zn.includes(',') ? 'are' : 'is'} open to dig`); }, 600); }
  UI.refresh(); if (UI.cur === 'camp') UI.renderCamp();
}
const FURN = { burn: 4, wait: 1.2, slide: 1.1 };   // seconds: the furnace burns, goes quiet for a moment, then the bar slides out along the belt
function furnaceInfo() {   // where the furnace is in its job (saved in S.furnace as { n: scrap in the bar, t0: when it started }, so it carries on if you close the game)
  const j = S.furnace; if (!j) return { st: 'idle', fire: 0 }; const t = (Date.now() - j.t0) / 1000, w = FURN.burn + FURN.wait;
  if (t < FURN.burn) return { st: 'burn', fire: 1, t }; if (t < w) return { st: 'wait', fire: 0.45, t };
  if (t < w + FURN.slide) return { st: 'slide', fire: 0, frame: Math.min(4, Math.floor((t - w) / (FURN.slide / 5))), t }; return { st: 'ready', fire: 0, frame: 4, t };
}
function barSpot(o) { return { x: o.x - 76 + 42.5, y: o.y - 64 + 50.5 }; }   // where the finished bar rests on the belt
function startSmelt(id) {   // melt the spare copies of one find into a bar of scrap
  if (S.furnace) { UI.toast(furnaceInfo().st === 'ready' ? 'Take the bar off the belt first' : 'The furnace is busy', 'info'); sfx('no'); return; }
  const ex = extrasOf(id); if (!ex.length) { sfx('no'); return; }
  let scrap = 0; ex.forEach(x => { scrap += scrapFor(x); }); const keep = S.arts.filter(a => a.id === id).sort(byBest)[0];
  S.arts = S.arts.filter(a => a.id !== id); S.arts.push(keep); S.furnace = { n: scrap, t0: Date.now() };
  sfx('pop'); UI.close(); UI.toast(`Smelting ${ex.length} spare ${ITEM[id].name}${ex.length > 1 ? 's' : ''}…`, 'info'); UI.refresh();
}
function collectBar() {   // take the bar off the belt: it is worth its scrap
  const fi = furnaceInfo(); if (fi.st !== 'ready') return false;
  if (!bagFits('scrap')) { UI.toast('Your bag is full. Sell or donate some finds', 'info'); sfx('no'); return true; }
  const n = S.furnace.n; S.mats.scrap = (S.mats.scrap | 0) + n; S.furnace = null; sfx('coin'); UI.toast(`+${n} scrap`, 'gold'); UI.refresh(); const o = W.objs.find(q => q.k === 'furnace'); if (o) { const b = barSpot(o); floater(b.x, b.y - 8, `+${n} scrap`, '#e8d9a2'); burst(b.x, b.y, '#e8c06a', 6, 30, 0.5, 40, 1); } return true;
}
UI.openTest = function () {   // testing tools: start the dig-and-collect loop again from nothing
  UI.open('gear', `${head('Test tools')}<p class="note">For testing. Both buttons ask you to tap twice, because they can't be undone.</p>
    <div class="list"><div class="row"><div class="grow"><b>Reset progress</b><small>Clears the collection, materials, artifacts, tools, counts and every dug hole. Keeps your name and look.</small></div><button class="btn small" data-act="testreset" id="tr1">Reset</button></div>
    <div class="row"><div class="grow"><b>Erase everything</b><small>Deletes the whole save, character included, and reloads so you start at the character creator.</small></div><button class="btn small lock" data-act="testwipe" id="tr2">Erase</button></div></div>`);
};
UI.testConfirm = function (id, label, fn) {   // first tap arms the button, a second tap within a few seconds does it
  const b = document.getElementById(id); if (!b) return; if (b.dataset.armed) { fn(); return; }
  b.dataset.armed = '1'; b.textContent = 'Sure?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = label; } }, 3500);
};
const RESET_KEEP = ['pid', 'uid', 'discord', 'ptGreet'];   // (13 Dec) what Reset progress keeps: only what ties the save to your account (and the playtest welcome, read once). Everything else starts over: your name and look (picked again at the end of the walkthrough), settings, friends, progress
UI.onClick2 = function (a, p1) {
  switch (a) {
    case 'testmenu': UI.openTest(); break;
    case 'unstuck': UI.close(); A = null; ME.hold = null; ME.elevZ = 0; ME.elev = 0; ME.x = W.spawn.x; ME.y = W.spawn.y; ME.dir = 'd'; autoWalk = null; UI.toast('Back at the start'); break;   // (Settings: if you ever get caught somewhere, back to the area's start)
    case 'testreset': UI.testConfirm('tr1', 'Reset', () => {   // (12 Dec) everything goes but who you are and your settings: it used to clear a list of the old save's parts only, so newer ones (augments, achievements, pets, fragments...) stayed
      const keep = {}; for (const k of RESET_KEEP) if (k in S) keep[k] = S[k];
      const rev0 = S.rev | 0; for (const k of Object.keys(S)) delete S[k]; Object.assign(S, defaultState(), keep); S.created = false; S.intro = 0;   /* (13 Dec: a brand new start ends, like a new player's, with picking your name and look: yours are kept, ready to change) */ S.rev = rev0 + 1; delete S.pos;   /* (its save number goes on up: a reset save must count as newer than the old one in the cloud) */   /* (13 Dec: a brand new start: on the dock, no tools) */
      HOLES.length = 0; ME.hold = null; A = null; try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { } UI.close();   /* (written now, then nothing writes over it before the reload: where you stood would come back) */ UI.toast('Progress reset', 'info'); const go = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { } SAVE_LOCK = true; location.reload(); };   /* (13 Dec: the lock only now, after the cloud copy went up: locked, it was never sent, and the old cloud save came back on the reload) */ (typeof AUTH !== 'undefined' && AUTH.user && AUTH.user() ? AUTH.push(true).catch(() => {}) : Promise.resolve()).then(() => setTimeout(go, 150));   // (signed in: the cloud copy is reset too, before the reload)   // (a fresh start: the island, the gates and the walkthrough come back as new)
    }); break;
    case 'testwipe': UI.testConfirm('tr2', 'Erase', () => { try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem('littledig.proto.v1'); } catch (e) { } S = defaultState(); location.reload(); }); break;
    case 'ctab': UI.renderCamp(p1); break;
    case 'process': startSmelt(p1); break;
    case 'craft': craft(p1); break;
    case 'stab': UI.renderShop(p1); break;
    case 'shopbuy': shopBuy(p1); break;
    case 'shopsell': shopSell(p1); break;
    case 'shopask': UI.sellAsk = +p1; UI.toast('The museum still needs this one. Tap Sell? to sell it anyway', 'info'); sfx('no'); UI.renderShop(); break;
    case 'talkopt': talkOpt(p1); break;
    case 'talknext': if (TALK.say) TALK.say = null; else TALK.n = (TALK.n | 0) + 1; sfx('pop'); if (WIN.redraw) WIN.redraw(); break;
    case 'shopsellall': shopSellAll(); break;
  }
};

// ---- the "You" button: a little portrait of your character in your colours (assets/ui/portrait.png: body, shadow and hair, with and without hair) ----
const PORT = { px: null };
function portraitIcon() {
  const im = ASSET.img.portrait; if (!im) return null;
  if (!PORT.px) { const t = mk(im.width, im.height); t.g.drawImage(im, 0, 0); PORT.px = t.g.getImageData(0, 0, im.width, im.height).data; PORT.w = im.width; }
  const look = HERO.tint, hair = look.hairStyle !== 'none', row = hair ? 0 : 1, P = PORT.px, c = mk(16, 16), id = c.g.createImageData(16, 16), o = id.data;
  const at = (col, x, y) => ((row * 16 + y) * PORT.w + col * 16 + x) * 4, put = (k, r, g2, b, a) => { o[k] = r; o[k + 1] = g2; o[k + 2] = b; o[k + 3] = a; };
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const i = at(1, x, y); if (P[i + 3]) put((y * 16 + x) * 4, P[i], P[i + 1], P[i + 2], 105); }   // the drop shadow, see-through
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const i = at(0, x, y); if (!P[i + 3]) continue; const r = lookPix(P[i], P[i + 1], P[i + 2], y, look, 16); put((y * 16 + x) * 4, r[0], r[1], r[2], 255); }
  if (hair) {
    const t = look.hair ? [1, 3, 5].map(i => parseInt(look.hair.slice(i, i + 2), 16)) : null, ml = heroLum([136, 96, 75]);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const i = at(2, x, y); if (!P[i + 3]) continue; const f = heroLum([P[i], P[i + 1], P[i + 2]]) / ml; put((y * 16 + x) * 4, ...(t ? [0, 1, 2].map(q => clamp(Math.round(t[q] * f), 0, 255)) : [P[i], P[i + 1], P[i + 2]]), 255); }
  }
  c.g.putImageData(id, 0, 0); return c;
}
UI.refreshPortrait = function () { const im = document.querySelector('.mbtn[data-act="open:me"] img'), c = HERO.base && portraitIcon(); if (im && c) im.src = c.toDataURL(); };
