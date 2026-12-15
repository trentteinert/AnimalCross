// Tasks and achievements (the plan: the "Tasks & Achievements" doc).
//   Daily tasks: three a day. Weekly tasks: five a week, one of them digging in this week's zone (the same zone for everyone).
//   They count by themselves (no accepting), pay coins and as much XP once done, and finishing the whole set pays a bonus.
//   New tasks at midnight in Texas (America/Chicago), Mondays for the weekly ones.
//   Achievements never reset. Each is worth rank points (harder ones more); your rank shows as a coloured square by your name.
// Counting: TASKS.ev(type, e) is called where the game already counts things: 'dig' (a dig finished, found or not; e.zone),
//   'find' (an artifact kept, after brushing: e.tier, e.pct), 'brush' (the brushing meter filled), 'sell' (e.n finds sold), 'donate' (the curator took a piece).
// All numbers here are first guesses to tune.
const TASK_TZ = 'America/Chicago';
const TASK_BONUS = { day: 50, week: 200 };   // what finishing all of a day's or a week's tasks is worth (in the same units as a task's c: see taskGems)
// (10 Dec) Tasks pay gems now, not coins (coins come easily from digging, so task coins hardly mattered): c / 25 gems, at least 1. A daily task is 1-3 gems, a weekly one 7-10,
// a full day about 8 and a full week about 50. They still pay XP: taskXP, a share of your current level.
const taskGems = c => Math.max(1, Math.round(c / 25));
const taskXP = c => Math.round(XP_NEED(levelOf(S.xp).L) * c / 500 * (typeof xpBoost === 'function' ? xpBoost() : 1));   // (13 Dec) a task's XP is a share of your current level (a weekly task about half a level, a daily one a tenth or so): never a jump of several levels early on. What it says is what you get (boost included)
const gem = n => `<img class="sc" src="assets/ui/hud/ic_gem.png" alt="">${n}`;
const ZONE_LABEL = { shores: 'Shores', meadows: 'Meadows', cliffside: 'Cliffside', wetlands: 'Wetlands', deep: 'the Deep Dig' };
const ZONE_ROT = ['meadows', 'shores', 'cliffside', 'wetlands', 'deep'];   // the zone of the week, in turn
const TASK_DEFS = {
  day: [
    { id: 'd_dig25', kind: 'dig', n: 'Getting Dirty', d: 'Dig 20 times', ev: 'dig', goal: 20, c: 30, easy: 1 },
    { id: 'd_dig50', kind: 'dig', n: 'Busy Hands', d: 'Dig 40 times', ev: 'dig', goal: 40, c: 55, easy: 1 },
    { id: 'd_find8', kind: 'find', n: 'First Finds', d: 'Find 6 artifacts', ev: 'find', goal: 6, c: 35, easy: 1 },
    { id: 'd_find15', kind: 'find', n: 'Treasure Hunter', d: 'Find 12 artifacts', ev: 'find', goal: 12, c: 60, easy: 1 },
    { id: 'd_brush5', kind: 'brush', n: 'Careful Hands', d: 'Brush 5 finds without losing them', ev: 'brush', goal: 5, c: 30 },
    { id: 'd_brush12', kind: 'brush', n: 'Steady Brush', d: 'Brush 10 finds without losing them', ev: 'brush', goal: 10, c: 50 },
    { id: 'd_shores', kind: 'zone', n: 'Shore Thing', d: 'Dig 25 times in Shores', ev: 'dig', zone: 'shores', goal: 25, c: 45 },
    { id: 'd_meadows', kind: 'zone', n: 'Meadow Wanderer', d: 'Dig 25 times in Meadows', ev: 'dig', zone: 'meadows', goal: 25, c: 45 },
    { id: 'd_cliffside', kind: 'zone', n: 'Cliffside Explorer', d: 'Dig 25 times in Cliffside', ev: 'dig', zone: 'cliffside', goal: 25, c: 60 },
    { id: 'd_wetlands', kind: 'zone', n: 'Wetlands Wanderer', d: 'Dig 25 times in Wetlands', ev: 'dig', zone: 'wetlands', goal: 25, c: 60 },
    { id: 'd_deep', kind: 'zone', n: 'Deep Digger', d: 'Dig 20 times in the Deep Dig', ev: 'dig', zone: 'deep', goal: 20, c: 75 },
    { id: 'd_travel', kind: 'zone', n: 'World Traveler', d: 'Dig 8 times in each of 2 zones', ev: 'dig', spread: 8, goal: 2, c: 50, need: () => zonesOpen().length >= 2 },
    { id: 'd_deco', kind: 'tier', n: 'Decorated Discovery', d: 'Find a decorated artifact', ev: 'find', test: e => (e.tier | 0) >= 2, goal: 1, c: 40 },
    { id: 'd_q75', kind: 'quality', n: 'Careful Discovery', d: 'Find an artifact at 75%+ intact', ev: 'find', test: e => e.pct >= 75, goal: 1, c: 40 },
    { id: 'd_sell10', kind: 'sell', n: 'General Store Regular', d: 'Sell 8 finds to the merchant', ev: 'sell', goal: 8, c: 35 },
    { id: 'd_don1', kind: 'museum', n: 'Museum Delivery', d: 'Give the curator a new or better piece', ev: 'donate', goal: 1, c: 40, need: () => piecesLeft() >= 1 }],
  week: [
    { id: 'w_dig400', kind: 'dig', n: 'Dedicated Digger', d: 'Dig 300 times', ev: 'dig', goal: 300, c: 250 },
    { id: 'w_zone', kind: 'zone', n: 'Zone of the Week', ev: 'dig', goal: 120, c: 200 },   // (its zone is picked each week: see taskZoneOfWeek)
    { id: 'w_find120', kind: 'find', n: 'Artifact Collector', d: 'Find 90 artifacts', ev: 'find', goal: 90, c: 220 },
    { id: 'w_brush80', kind: 'brush', n: 'Expert Brushing', d: 'Brush 60 finds without losing them', ev: 'brush', goal: 60, c: 200 },
    { id: 'w_deco12', kind: 'tier', n: 'Decorated Collection', d: 'Find 10 decorated or gilded artifacts', ev: 'find', test: e => (e.tier | 0) >= 2, goal: 10, c: 200 },
    { id: 'w_gild1', kind: 'gild', n: 'Gilded Discovery', d: 'Find a gilded artifact', ev: 'find', test: e => (e.tier | 0) >= 3, goal: 1, c: 180 },
    { id: 'w_explore', kind: 'explore', n: 'World Explorer', d: 'Dig 15 times in every zone open to you', ev: 'dig', spread: 15, goal: 3, c: 220, need: () => zonesOpen().length >= 3 },
    { id: 'w_q75', kind: 'quality', n: 'Valuable Finds', d: 'Find 12 artifacts at 75%+ intact', ev: 'find', test: e => e.pct >= 75, goal: 12, c: 220 },
    { id: 'w_sell60', kind: 'sell', n: "Merchant's Friend", d: 'Sell 45 finds to the merchant', ev: 'sell', goal: 45, c: 180 },
    { id: 'w_don5', kind: 'museum', n: 'Museum Regular', d: 'Give the curator 5 new or better pieces', ev: 'donate', goal: 5, c: 250, need: () => piecesLeft() >= 5 }]
};
const TASK_DEF = {}; TASK_DEFS.day.concat(TASK_DEFS.week).forEach(t => TASK_DEF[t.id] = t);
// (15 Dec) Guide tasks: one-off, at the top of the Daily tab while they matter, to point you at a part of the game you might miss. Paid once (S.gt)
const GUIDE_T = [
  { id: 'g_att', n: 'Fix It Up', d: 'Take a broken attachment to Matt and have him fit it on your mattock', c: 45, show: () => S.att && (S.att.broken.length > 0 || S.att.own.length > 0), done: () => S.att.own.length > 0 },
  { id: 'g_aug', n: 'Augmented', d: 'Open an augment crate at the workbench and fit an augment', c: 60, show: () => typeof augSlots === 'function' && augSlots() >= 1, done: () => S.aug && S.aug.on.length > 0 }];
function guideList() { S.gt = S.gt || {}; if (typeof eqState === 'function') eqState(); return GUIDE_T.filter(t => S.gt[t.id] !== 'c' && (S.gt[t.id] === 'r' || t.show())); }
function guideCheck() {   // a guide task just done: ready to claim, said once
  if ((S.tut | 0) < 99) return; S.gt = S.gt || {};
  for (const t of guideList()) if (!S.gt[t.id] && t.done()) { S.gt[t.id] = 'r'; TASKS.q.push(`Task complete: ${t.n}! Claim your reward at the Task Board`); saveState(); }
}

// ---- achievements: id, category, name, what it asks, the goal, how far you are (from the save), coins (and as much XP), rank points, a reward to come ----
const ACH_CATS = [['dig', 'Digging'], ['finds', 'Finds'], ['museum', 'Museum'], ['brush', 'Brushing']];   // (the achievement window's tabs; each groups a few of the doc's categories)
const allTiers = k => Object.values(S.col || {}).reduce((t, c) => t + ((c && c.tiers && c.tiers[k] && c.tiers[k].n) | 0), 0);
const bestEver = () => Math.max(0, ...ARTIFACTS.map(a => (S.col[a.id] && S.col[a.id].n > 0 ? S.col[a.id].best | 0 : 0)));
const zoneDigs = id => (S.stats.z && S.stats.z[id]) | 0;
const groupDone = q => ART_CATS.some(([, , ids]) => ids.every(id => !ITEM[id] || q(id)));
const exhibitDone = () => EXHIBIT_SETS.some(([set]) => { const ps = EXHIBITS.filter(e => e.set === set); return ps.length && ps.every(e => S.don && S.don[e.id]); });
const ACH = [
  ['tut', 'dig', 'Learning the Ropes', 'Finish the walkthrough', 1, () => (S.tut | 0) >= 99 ? 1 : 0, [25, 25], 1],   // (the walkthrough's own reward, given as it ends)
  ['dig1', 'dig', 'First Dig', 'Dig once', 1, () => S.stats.digs, [0, 10], 1],
  ['notes', 'dig', 'Well Read', 'Find and read every tip note on the island (and the one in the museum)', TIP_ALL.length, () => tipsFound(), [75, 50], 2],
  ['wish1', 'dig', 'Wishful Thinking', 'Toss 100 coins into the wishing well', 100, () => S.wishAll | 0, [0, 50], 2],
  ['big1', 'dig', 'Many Hands', 'Help uncover a big dig with other players', 1, () => S.bigWins | 0, [50, 50], 2],
  ['big10', 'dig', 'Dig Crew', 'Help uncover 10 big digs', 10, () => S.bigWins | 0, [300, 200], 5],
  ['dig25', 'dig', 'Getting Started', 'Dig 25 times', 25, () => S.stats.digs, [5, 25], 1],
  ['dig100', 'dig', 'Digging In', 'Dig 100 times', 100, () => S.stats.digs, [20, 50], 2],
  ['dig500', 'dig', 'Seasoned Excavator', 'Dig 500 times', 500, () => S.stats.digs, 120, 4],
  ['dig1k', 'dig', 'Dedicated Archaeologist', 'Dig 1,000 times', 1000, () => S.stats.digs, 250, 6],
  ['dig5k', 'dig', 'Master Excavator', 'Dig 5,000 times', 5000, () => S.stats.digs, 500, 12],
  ['dig10k', 'dig', 'Keep Digging', 'Dig 10,000 times', 10000, () => S.stats.digs, 0, 20, 'Cape (coming soon)'],
  ['z_shores', 'dig', 'Shore Explorer', 'Dig 100 times in Shores', 100, () => zoneDigs('shores'), 60, 2],
  ['z_meadows', 'dig', 'Meadow Explorer', 'Dig 100 times in Meadows', 100, () => zoneDigs('meadows'), 60, 2],
  ['z_cliffside', 'dig', 'Cliffside Explorer', 'Dig 100 times in Cliffside', 100, () => zoneDigs('cliffside'), 150, 4],
  ['z_wetlands', 'dig', 'Wetlands Explorer', 'Dig 100 times in Wetlands', 100, () => zoneDigs('wetlands'), 150, 4],
  ['z_deep', 'dig', 'Deep Explorer', 'Dig 100 times in the Deep Dig', 100, () => zoneDigs('deep'), 300, 8],
  ['z_all', 'dig', 'World Traveler', 'Dig in all 5 zones', 5, () => ZONE_ROT.filter(z => zoneDigs(z) > 0).length, 300, 8],
  ['m_steel', 'dig', 'Steel Yourself', 'Get the Steel Mattock', 1, () => (S.gear.mattock | 0) >= 2 ? 1 : 0, 100, 3],   // (the mattock and augment ones: js/gear.js)
  ['m_gold', 'dig', 'Golden Touch', 'Get the Gold Mattock', 1, () => (S.gear.mattock | 0) >= 3 ? 1 : 0, 250, 5],
  ['m_diamond', 'dig', 'Diamond Digger', 'Get the Diamond Mattock', 1, () => (S.gear.mattock | 0) >= 4 ? 1 : 0, 500, 8],
  ['aug3', 'dig', 'Fully Augmented', 'Use 3 augments at once', 3, () => (S.aug && S.aug.on ? S.aug.on.length : 0), 300, 6],
  ['find1', 'finds', 'First Discovery', 'Find an artifact', 1, () => S.stats.afound | 0, [0, 10], 1],
  ['find25', 'finds', 'Curious Collector', 'Find 25 artifacts', 25, () => S.stats.afound | 0, [10, 30], 1],
  ['find100', 'finds', 'Artifact Enthusiast', 'Find 100 artifacts', 100, () => S.stats.afound | 0, [30, 75], 2],
  ['find500', 'finds', 'Relic Researcher', 'Find 500 artifacts', 500, () => S.stats.afound | 0, 200, 5],
  ['find1k', 'finds', 'Artifact Expert', 'Find 1,000 artifacts', 1000, () => S.stats.afound | 0, 400, 8],
  ['find2500', 'finds', 'Master Collector', 'Find 2,500 artifacts', 2500, () => S.stats.afound | 0, 600, 15],
  ['q70', 'finds', 'Well Preserved', 'A find at 70%+ intact', 1, () => bestEver() >= 70 ? 1 : 0, [0, 20], 1],
  ['q90', 'finds', 'Nearly Perfect', 'A find at 90%+ intact', 1, () => bestEver() >= 90 ? 1 : 0, 50, 3],
  ['q100', 'finds', 'Perfect Find', 'A find at 100% intact', 1, () => bestEver() >= 100 ? 1 : 0, 100, 6],
  ['q90x10', 'finds', 'Careful Keeper', '10 finds at 90%+ intact', 10, () => S.stats.q90 | 0, 100, 4],
  ['q90x50', 'finds', 'Preservation Expert', '50 finds at 90%+ intact', 50, () => S.stats.q90 | 0, 250, 10],
  ['t2', 'finds', 'Something Special', 'Find a decorated artifact', 1, () => allTiers(2), [5, 20], 1],
  ['t2x25', 'finds', 'Decorated Collector', 'Find 25 decorated artifacts', 25, () => allTiers(2), 100, 3],
  ['t3', 'finds', 'Golden Discovery', 'Find a gilded artifact', 1, () => allTiers(3), 75, 3],
  ['t3x10', 'finds', 'Gilded Collector', 'Find 10 gilded artifacts', 10, () => allTiers(3), 200, 6],
  ['t3x50', 'finds', 'Gilded Expert', 'Find 50 gilded artifacts', 50, () => allTiers(3), 400, 12],
  ['col10', 'museum', 'Starting a Collection', 'Find 10 different artifacts', 10, () => ARTIFACTS.filter(a => found(a.id)).length, [10, 40], 1],
  ['col25', 'museum', 'Growing Collection', 'Find 25 different artifacts', 25, () => ARTIFACTS.filter(a => found(a.id)).length, 120, 4],
  ['colgrp', 'museum', 'Group Complete', 'Every artifact in one Collection Log group', 1, () => groupDone(found) ? 1 : 0, 150, 5],
  ['colall', 'museum', 'Complete Collection', 'Find every artifact', ARTIFACTS.length, () => ARTIFACTS.filter(a => found(a.id)).length, 0, 20, 'Hat (coming soon)'],
  ['colperf', 'museum', 'Perfect Group', 'Every artifact in one group at 90%+ intact', 1, () => groupDone(id => S.col[id] && S.col[id].n > 0 && S.col[id].best >= 90) ? 1 : 0, 300, 12],
  ['mus1', 'museum', 'Museum Supporter', 'Give the curator a piece', 1, () => Object.keys(S.don || {}).length, [0, 15], 1],
  ['mus10', 'museum', 'Generous Donor', '10 pieces in the museum', 10, () => Object.keys(S.don || {}).length, [25, 60], 2],
  ['mus25', 'museum', 'Museum Regular', '25 pieces in the museum', 25, () => Object.keys(S.don || {}).length, 150, 4],
  ['musex', 'museum', 'Exhibit Builder', 'Finish a permanent exhibit', 1, () => exhibitDone() ? 1 : 0, 150, 5],
  ['musall', 'museum', 'Museum Patron', 'Every artifact in the museum', ARTIFACTS.length, () => ARTIFACTS.filter(a => S.don && S.don[a.id]).length, 0, 20, 'Hat (coming soon)'],
  ['br1', 'brush', 'Steady Hands', 'Brush a find without losing it', 1, () => S.stats.brushed | 0, [0, 10], 1],
  ['br25', 'brush', 'Careful Excavator', 'Brush 25 finds', 25, () => S.stats.brushed | 0, [10, 40], 1],
  ['br100', 'brush', 'Brush Expert', 'Brush 100 finds', 100, () => S.stats.brushed | 0, 120, 3, 'Gloves (coming soon)'],
  ['br500', 'brush', 'Master of the Brush', 'Brush 500 finds', 500, () => S.stats.brushed | 0, 300, 8]
].map(([id, cat, n, d, goal, val, c, pts, extra]) => ({ id, cat, n, d, goal, val, c: Array.isArray(c) ? c[0] : c, x: Array.isArray(c) ? c[1] : c, pts, extra }));   // (c: coins, and as much XP; or [coins, XP] for the easy ones: mostly XP, little gold)
// Ranks: from the rank points of achievements done (harder achievements give more). Over your name: a square in the rank's colour, then your name and level.
const RANKS = [[0, 'Beginner'], [6, 'Novice'], [15, 'Apprentice'], [30, 'Journeyman'], [50, 'Adept'], [80, 'Expert'], [120, 'Veteran'], [170, 'Master'], [240, 'Grandmaster']];
const rankCol = i => `hsl(${Math.round(120 - 120 * clamp(i, 0, RANKS.length - 1) / (RANKS.length - 1))},70%,52%)`;   // the rank's colour: green for the first, through yellow and orange, to red for the top
const achCup = a => 'assets/ui/hud/ic_ach' + (a.pts >= 6 ? '' : a.pts >= 3 ? '_silver' : '_bronze') + '.png';   // (14 Dec) the trophy by how hard it is: bronze (1-2 rank points), silver (3-5), gold (6 and up)
const rankPts = () => ACH.reduce((t, a) => t + (S.ach && S.ach[a.id] ? a.pts : 0), 0);
const rankOf = p => { let i = 0; RANKS.forEach((r, k) => { if (p >= r[0]) i = k; }); return i; };
const rankTitle = i => (RANKS[i] || RANKS[0])[1];

// ---- time: days and weeks in Texas ----
const TFMT = new Intl.DateTimeFormat('en-US', { timeZone: TASK_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
function taskClock(ms) {
  const p = {}; TFMT.formatToParts(new Date(ms == null ? Date.now() : ms)).forEach(x => p[x.type] = x.value);
  const y = +p.year, m = +p.month, d = +p.day, h = +p.hour % 24, mi = +p.minute, s = +p.second, dn = Math.round(Date.UTC(y, m - 1, d) / 864e5), wd = (dn + 3) % 7;   // wd 0 = Monday
  const leftDay = ((23 - h) * 3600 + (59 - mi) * 60 + (60 - s)) * 1000;
  return { day: `${y}-${p.month}-${p.day}`, dn, week: Math.floor((dn + 3) / 7), leftDay, leftWeek: (6 - wd) * 864e5 + leftDay };
}
const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const seeded = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const shuffled = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function zonesOpen() { return ZONE_ROT.filter(id => { const z = ZONES.find(q => q.id === id); return zoneOpen(z) && zoneLvOk(z); }); }
function piecesLeft() { return ARTIFACTS.concat(EXHIBITS).filter(a => !(S.don && S.don[a.id])).length; }
function taskZoneOfWeek(week) { const z = ZONE_ROT[week % ZONE_ROT.length]; return zonesOpen().includes(z) ? z : ['shores', 'meadows'][week % 2]; }   // (the same zone for everyone that week; a player who can't dig there yet gets a tier 1 zone)

// ---- picking the tasks ----
function pickDay(key) {
  const r = seeded(hashStr('d' + key + (S.pid || S.name || ''))), ok = TASK_DEFS.day.filter(t => (!t.zone || zonesOpen().includes(t.zone)) && (!t.need || t.need()));
  const first = shuffled(ok.filter(t => t.easy), r)[0], out = [first], kinds = new Set([first.kind]);   // one task normal digging always finishes
  for (const t of shuffled(ok, r)) { if (out.length >= 3) break; if (!kinds.has(t.kind)) { out.push(t); kinds.add(t.kind); } }
  return out.map(t => ({ id: t.id, p: 0 }));
}
function pickWeek(week) {
  const r = seeded(hashStr('w' + week)), out = [{ id: 'w_dig400', p: 0 }, { id: 'w_zone', p: 0, zone: taskZoneOfWeek(week) }], kinds = new Set(['dig', 'zone']);   // (the same draw for everyone: only the week decides it)
  for (const t of shuffled(TASK_DEFS.week, r)) { if (out.length >= 5) break; if (kinds.has(t.kind) || (t.need && !t.need())) continue; out.push({ id: t.id, p: 0, n: t.kind === 'explore' ? zonesOpen().length : undefined }); kinds.add(t.kind); }
  return out;
}
function taskSets() {   // today's and this week's tasks, new ones when the day or week has turned
  const c = taskClock(); S.tk = S.tk || {};
  if (!S.tk.day || S.tk.day.k !== c.day) S.tk.day = { k: c.day, list: pickDay(c.day), bonus: 0 };
  if (!S.tk.week || S.tk.week.k !== c.week) S.tk.week = { k: c.week, list: pickWeek(c.week), bonus: 0 };
  return { day: S.tk.day, week: S.tk.week, clock: c };
}
const taskGoal = t => t.n || TASK_DEF[t.id].goal;
const taskName = t => TASK_DEF[t.id].n;
const taskDesc = t => t.zone ? `Dig ${TASK_DEF[t.id].goal} times in ${ZONE_LABEL[t.zone] || t.zone}` : t.id === 'w_explore' ? `Dig 20 times in each of ${t.n} zones` : TASK_DEF[t.id].d;

// ---- counting and paying ----
const TASKS = { q: [], qt: 0, loaded: false };
TASKS.ev = function (type, e) {
  if ((S.tut | 0) < 99) return;   // (the walkthrough doesn't count toward tasks or achievements)
  e = e || {}; const st = S.stats;
  if (type === 'dig' && e.zone) { st.z = st.z || {}; st.z[e.zone] = (st.z[e.zone] | 0) + 1; }   // (lifetime counts the game didn't keep before)
  if (type === 'brush') st.brushed = (st.brushed | 0) + 1;
  if (type === 'find' && e.pct >= 90) st.q90 = (st.q90 | 0) + 1;
  if (type === 'sell') st.sold = (st.sold | 0) + (e.n | 0);
  const sets = taskSets();
  for (const per of ['day', 'week']) {
    const set = sets[per];
    for (const t of set.list) {
      if (t.done) continue; const D = TASK_DEF[t.id]; if (!D || D.ev !== type) continue;
      const zone = t.zone || D.zone; if (zone && e.zone !== zone) continue; if (D.test && !D.test(e)) continue;
      if (D.spread) { if (!e.zone) continue; t.zs = t.zs || {}; t.zs[e.zone] = (t.zs[e.zone] | 0) + 1; t.p = Object.values(t.zs).filter(v => v >= D.spread).length; }
      else t.p += type === 'sell' ? (e.n | 0) : 1;
      if (t.p >= taskGoal(t)) { t.p = taskGoal(t); t.done = 1; t.ready = 1; TASKS.q.push(`Task complete: ${taskName(t)}! Claim your reward at the Task Board`); saveState(); }   // (paid when you claim it at the board: taskClaim)
    }
    if (!set.bonus && !set.bonusReady && set.list.every(t => t.done)) { set.bonusReady = 1; TASKS.q.push(per === 'day' ? 'All daily tasks done! Claim the bonus at the Task Board' : 'All weekly tasks done! Claim the bonus at the Task Board'); saveState(); }
  }
  guideCheck(); TASKS.achCheck();
};
const taskUnclaimed = () => { const s = taskSets(); return ['day', 'week'].reduce((n, k) => n + s[k].list.filter(t => t.ready).length + (s[k].bonusReady ? 1 : 0), 0) + GUIDE_T.filter(t => S.gt && S.gt[t.id] === 'r').length; };   // rewards waiting at the board (it shows a "!")
function taskClaim(per, i) {   // at the board: a finished task's reward (i: its row), or 'bonus' for finishing them all
  if (per === 'guide') { const t = GUIDE_T.find(q => q.id === i); if (!t || !S.gt || S.gt[t.id] !== 'r') return; S.gt[t.id] = 'c'; taskPay(t.c, t.n); sfx('coin'); TASKS.qt = 0; UI.openTasks(true); return; }
  const set = taskSets()[per]; if (!set) return;
  if (i === 'bonus') { if (!set.bonusReady || set.list.some(t => t.ready)) return; set.bonusReady = 0; set.bonus = 1; taskPay(TASK_BONUS[per], per === 'day' ? 'Daily bonus' : 'Weekly bonus'); sfx('level'); }
  else { const t = set.list[+i]; if (!t || !t.ready) return; t.ready = 0; taskPay(TASK_DEF[t.id].c, taskName(t)); sfx('coin'); }
  TASKS.qt = 0; UI.openTasks(true);
}
function taskPay(c, msg) { const g = c ? taskGems(c) : 0, xp = c ? taskXP(c) : 0; if (c) { S.gems = (S.gems | 0) + g; gainXP(xp / (typeof xpBoost === 'function' ? xpBoost() : 1)); } TASKS.q.push(msg + (c ? `: +${g} gem${g > 1 ? 's' : ''}, +${xp} XP` : '')); saveState(); }
TASKS.achCheck = function (quiet) {   // achievements reached: paid once each (S.ach remembers them)
  if ((S.tut | 0) < 99) return;   // (none during the walkthrough: they are credited, in one notice, when it ends)
  S.ach = S.ach || {}; const r0 = rankOf(rankPts()); let n = 0, coins = 0, xp = 0;
  for (const a of ACH) if (!S.ach[a.id] && a.val() >= a.goal) { S.ach[a.id] = Date.now(); if (!(quiet && a.id === 'tut')) { n++; coins += a.c; xp += a.x; } /* (the walkthrough's one gets its own notice) */ if (a.c) S.coins = (S.coins | 0) + a.c; if (a.x) gainXP(a.x); if (!quiet || a.id === 'tut') TASKS.q.push(`Achievement: ${a.n}` + (a.c ? ` (+${a.c} coins${a.x !== a.c ? `, +${a.x} XP` : ''})` : a.x ? ` (+${a.x} XP)` : '') + (a.extra ? ` · ${a.extra}` : '')); }
  if (quiet && n) TASKS.q.push(`${n} achievement${n > 1 ? 's' : ''} earned so far` + (coins || xp ? `: ${coins ? `+${coins} coins, ` : ''}+${xp} XP` : ''));
  const r1 = rankOf(rankPts()); if (r1 > r0) TASKS.q.push(`New rank: ${rankTitle(r1)}!`);
  if (n) saveState(); if (n && typeof GC !== 'undefined') GC.sync();   // (13 Dec: and to Game Center, in the app)
};
setInterval(() => {   // the notices: one at a time, and never while you are digging or brushing
  if (!TASKS.q.length || (typeof A !== 'undefined' && A) || performance.now() - TASKS.qt < 2800 || (UI.isOpen && UI.cur !== 'tasks' && UI.cur !== 'ach')) return;
  TASKS.qt = performance.now(); { const t = TASKS.q.shift(); /^\d* ?[Aa]chievement/.test(t) ? UI.pop(`<img class="tico" src="assets/ui/hud/ic_ach.png" alt="">${esc(t)}`, 'gold') : UI.toast(t, 'gold'); } sfx('coin'); if (UI.isOpen && UI.cur === 'tasks') UI.openTasks(true);
}, 400);
TASKS.init = function () {   // once the save is loaded: counters the game didn't keep before, and achievements already earned
  if (TASKS.loaded) return; TASKS.loaded = true; const st = S.stats;
  if (st.brushed == null) st.brushed = (st.afound | 0) + EXHIBITS.filter(e => found(e.id)).length;   // (every find kept went through the brush)
  if (st.q90 == null) st.q90 = ARTIFACTS.filter(a => S.col[a.id] && S.col[a.id].n > 0 && S.col[a.id].best >= 90).length;
  const first = !S.ach; taskSets(); TASKS.achCheck(first);
};
setTimeout(function wait() { if (typeof ME !== 'undefined' && ME && S.created) TASKS.init(); else setTimeout(wait, 1000); }, 1500);

// ---- the task board ----
const TB = { tab: 'day' };
const leftTxt = ms => { const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4); return h >= 24 ? Math.floor(h / 24) + 'd ' + (h % 24) + 'h' : h ? h + 'h ' + m + 'm' : m + 'm'; };
const pbar = f => `<i class="tkbar"><b style="width:${Math.round(clamp(f, 0, 1) * 100)}%"></b></i>`;
UI.openTasks = function (again) {
  guideCheck(); const sets = taskSets(), k = TB.tab, set = sets[k], c = sets.clock;
  const grows = k !== 'day' ? [] : guideList().map(t => { const rd = S.gt[t.id] === 'r', gm = taskGems(t.c), xp = taskXP(t.c), op = TB.open === 'g' + t.id;   /* the guide tasks, first */
    return { act: `tbx:g${t.id}`, on: op, more: op ? `${esc(t.d)}.<br>${rd ? 'Done! Claim it with the button.' : 'A one-off task: it stays until you do it.'} Reward: ${gm} gem${gm > 1 ? 's' : ''} and ${xp} XP.` : '', moreH: op ? 5 + 5 * Math.ceil((t.d.length + 60) / 50) : 0, need: rd,
      pic: `<span class="lbr pc">${rd ? '✓' : '★'}</span>`, name: esc(t.n), sub: rd ? 'Done! Claim your reward' : esc(t.d),
      ...(rd ? { btn: { label: 'Claim', act: `tclaim:guide:${t.id}`, w: 27, cls: 'go' } } : { slot: { act: `tbx:g${t.id}`, html: `<img src="assets/ui/hud/ic_gem.png" alt="Reward: ${gm} gems"><b class="rn">${gm}</b>` } }) }; });
  const rows = grows.concat(set.list.map((t, ti) => { const D = TASK_DEF[t.id], g = taskGoal(t), done = !!t.done, gm = taskGems(D.c), xp = taskXP(D.c), op = TB.open === k + ti;   // (12 Dec: like the achievements: the reward in a slot, tap a row to open it like a drop-down)
    const more = op ? `${esc(taskDesc(t))}.<br>` + (t.ready ? 'Done! Claim it with the button.' : done ? 'Done and claimed.' : `${t.p} of ${g} so far.`) + ` Reward: ${gm} gem${gm > 1 ? 's' : ''} and ${xp} XP.` : '';
    return { act: `tbx:${k}${ti}`, on: op, more, moreH: op ? 5 + 5 * Math.ceil((taskDesc(t).length + 44) / 50) : 0, need: !!t.ready, tid: ti,
      pic: `<span class="lbr${done ? ' t1' : ' pc'}">${done ? '✓' : Math.floor(t.p / g * 100) + '%'}</span>`, name: esc(taskName(t)), sub: `${pbar(t.p / g)}${t.ready ? 'Done! Claim your reward' : done ? 'Done!' : `${t.p}/${g} · ${esc(taskDesc(t))}`}`,
      ...(t.ready ? { btn: { label: 'Claim', act: `tclaim:${k}:${ti}`, w: 27, cls: 'go' } } : { slot: { act: `tbx:${k}${ti}`, done, html: `<img src="assets/ui/hud/ic_gem.png" alt="Reward: ${gm} gems"><b class="rn">${gm}</b>` + (done ? '<i class="rok">✓</i>' : '') } }) }; }));
  const left = set.list.filter(t => !t.done).length, B = TASK_BONUS[k];
  const bfoot = set.bonusReady ? { label: set.list.some(t => t.ready) ? 'Claim your tasks first' : `Claim the bonus: ${taskGems(B)} gems`, act: `tclaim:${k}:bonus`, cls: 'go', dis: set.list.some(t => t.ready) } : null;
  UI.listWin('tasks', { foot: bfoot, footSpace: !!bfoot, title: 'Task Board', count: 'New in ' + leftTxt(k === 'day' ? c.leftDay : c.leftWeek), tabs: [['day', 'Daily'], ['week', 'Weekly']], tab: k, tabAct: 'tbtab', rows, fit: 5,
    note: (set.bonus ? `All done! Bonus paid: ${taskGems(B)} gems.` : set.bonusReady ? 'All done! Claim the bonus below.' : `Finish ${left === set.list.length ? 'all ' + set.list.length : 'the last ' + left} for a ${taskGems(B)} gem bonus.`) + ` Tasks pay XP too. New ${k === 'day' ? 'tasks at midnight' : 'tasks Monday at midnight'} (Texas time).`, pk: 'tasks/' + k }); WIN.redraw = () => UI.openTasks(true);
  if (!again) { sfx('pop'); tbFocus(); }
};
function tbFocus() {   // (12 Dec) opening the board with a task done: the list goes to it; the first time ever, an arrow points at its Claim button
  const b = document.querySelector('#modal [data-act^="tclaim:"]:not([data-act$=":bonus"])'); if (!b) return; const box = b.closest('.srows') || b.parentElement;
  if (box && box.scrollHeight > box.clientHeight) box.scrollTop = Math.max(0, b.offsetTop - box.clientHeight / 2 + b.offsetHeight / 2);
  if (S.tbArrow) return; S.tbArrow = 1; saveState();
  const ar = document.createElement('i'); ar.className = 'tbarrow'; ar.textContent = '➜'; b.parentElement.appendChild(ar);
  const place = () => { if (!ar.isConnected) return; ar.style.left = (b.offsetLeft - 34) + 'px'; ar.style.top = (b.offsetTop + b.offsetHeight / 2 - 12) + 'px'; }; place();
  b.addEventListener('click', () => ar.remove(), { once: true }); setTimeout(() => ar.remove(), 6000);
}

// ---- achievements (opened from the Collection Log) ----
const AW = { tab: 'dig', open: null, info: '' };
function rankNote(ri, pts, nx) {   // (13 Dec) your rank under the achievements: its name and points, and the season exhibit's segmented bar (js/hud.js comBar)
  const bw = Math.max(60, HUD.comSize().W - 26), f = nx ? clamp((pts - RANKS[ri][0]) / (nx[0] - RANKS[ri][0]), 0, 1) : 1, k = 'cbar' + bw + 'x9:' + f.toFixed(3);
  return `<span class="rk2"><span class="rkt"><span>Rank <b>${rankTitle(ri)}</b></span><i>${nx ? `${pts}/${nx[0]} to ${nx[1]}` : 'the top rank!'}</i></span><img class="cbar" src="${dataURL(comBar(bw, f, 9), k)}" alt="" style="width:calc(var(--cu)*${bw});height:calc(var(--cu)*9)"></span>`;
}
UI.openAch = function (again) {
  TASKS.achCheck(); const k = AW.tab, list = ACH.filter(a => a.cat === k).sort((a, b) => (!!(S.ach || {})[a.id] - !!(S.ach || {})[b.id]) || 0), pts = rankPts(), ri = rankOf(pts), nx = RANKS[ri + 1];
  if (AW.open && !list.some(a => a.id === AW.open)) AW.open = null;
  const rows = list.map(a => { const done = !!(S.ach && S.ach[a.id]), v = Math.min(a.goal, a.val() | 0), rw = [a.c ? a.c + ' coins' : a.x ? a.x + ' XP' : '', a.extra || '', a.pts + ' rank pt' + (a.pts > 1 ? 's' : '')].filter(Boolean).join(' · ');
    const op = AW.open === a.id, more = op ? `${esc(a.d)}.<br>` + (done ? 'Earned!' : a.goal > 1 ? `${v} of ${a.goal} so far.` : 'Not yet.') + ` Reward: ${esc(rw)}.` : '';   // (tapped: it opens like a drop-down, its whole text right under it, 12 Dec)
    return { act: 'achx:' + a.id, on: op, more, moreH: op ? 5 + 5 * Math.ceil((a.d.length + 42) / 50) : 0, pic: `<img class="achpic${done ? '' : ' dim'}" src="${achCup(a)}" alt="${done ? 'Earned' : 'Not yet'}">`, name: esc(a.n), sub: `${a.goal > 1 ? pbar(v / a.goal) + (done ? '' : v + '/' + a.goal + ' · ') : ''}${esc(a.d)}`, slot: { act: 'achx:' + a.id, done, html: (a.c ? `<img src="assets/ui/hud/ic_gold.png" alt="Reward: ${a.c} coins">` : a.x ? `<img src="assets/ui/hud/ic_xp.png" alt="Reward: ${a.x} XP">` : a.extra ? `<em class="rsoon">Coming soon</em>` : `<img src="assets/ui/hud/ic_ach.png" alt="Reward">`) + (a.c || a.x ? `<b class="rn">${a.c || a.x}</b>` : '') + (done ? '<i class="rok">✓</i>' : '') } }; });   // (12 Dec: the reward was at the end of the line and cut off with "…": now a slot with its picture and amount, like an item you get)
  const got = ACH.filter(a => S.ach && S.ach[a.id]).length;
  UI.listWin('ach', { title: 'Achievements', icon: 'assets/ui/hud/ic_ach.png', count: got + '/' + ACH.length, tabs: ACH_CATS, tab: k, tabAct: 'achtab', rows, fit: 5, noteH: 22, foot: { label: '‹ Collection Log', act: 'hpanel:log' },
    note: rankNote(ri, pts, nx), pk: 'ach/' + k }); WIN.redraw = () => UI.openAch(true);   // (its page arrows redraw this window, not the one before)
  if (!again) sfx('pop');
};
UI.taskClick = function (a, p, p2) {
  if (a === 'tbtab') { TB.tab = p; UI.openTasks(true); return true; }
  if (a === 'tclaim') { taskClaim(p, p2); return true; }
  if (a === 'tbx') { TB.open = TB.open === p ? null : p; UI.openTasks(true); sfx('pop'); return true; }   // (tap a task: its whole text and reward under it)
  if (a === 'achtab') { AW.tab = p; UI.openAch(true); return true; }
  if (a === 'achx') { AW.open = AW.open === p ? null : p; UI.openAch(true); sfx('pop'); return true; }   // (tap an achievement: its whole text below the list)
  return false;
};
