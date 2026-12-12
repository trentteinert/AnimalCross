#!/usr/bin/env python3
"""Pacing simulation: a bot plays the game's own code (rollDig, recordFind, donate, sellArt, gainXP, buyMattock, achievements) in a headless browser,
with the time each thing takes modelled around it. Three players: casual, average, keen. Prints when each level, mattock and zone comes, and how many coins
they are holding while they wait (too few coins = waiting on gold; lots = waiting on levels).
Run with the game served at 127.0.0.1:5173:  python3 tools/pace_sim.py [hours]"""
import json, sys, time
from playwright.sync_api import sync_playwright
HOURS = float(sys.argv[1]) if len(sys.argv) > 1 else 30
GATES = json.loads(sys.argv[2]) if len(sys.argv) > 2 else None   # e.g. '{"m":[0,0,8,15,25],"z":{"wetlands":8,"cliffside":15,"deep":15}}'
SIM = r"""
(args) => {
  const [prof, hours, gates] = args;
  if (gates) { gates.m.forEach((lv, i) => { if (MATTOCKS[i]) MATTOCKS[i].lv = lv; }); for (const z of ZONES) if (gates.z[z.id] != null) z.lvl = gates.z[z.id]; }   // (try other level gates)
  // quiet the game's UI while the bot plays
  UI.toast = UI.pop = UI.note = UI.banner = () => {}; window.sfx = () => {}; window.floater = () => {}; window.burst = () => {}; window.saveState = () => {}; HUD.tipFlash = () => {};
  const T = { catchT: 6, emptyT: 1, walkT: prof.walk, shop: 20, trip: { meadows: 25, shores: 40, wetlands: 75, cliffside: 85, deep: 85 } };
  // a fresh save, the walkthrough done, the Bronze Mattock bought (as the walkthrough ends)
  S.col = {}; S.arts = []; S.gear = { mattock: 1, brush: 0 }; S.stats = { digs: 1, sdigs: 1, dry: 0, streak: 0 }; S.coins = 0; S.xp = 0; S.gems = 0; S.kudos = 0;
  S.don = {}; S.donP = {}; S.donK = {}; S.bag = 0; S.ach = {}; S.tut = 99; S.att = { own: [], on: [], broken: [] }; S.aug = { best: {}, on: [] };
  const zt = {}; for (let i = 0; i < MW * MH; i++) { const z = ZONE[i]; if (z && !zt[z]) zt[z] = i; }   // a spot in each zone
  const zSpot = z => { const i = zt[ZONES.indexOf(z) + 1]; return [(i % MW + 0.5) * TS, (Math.floor(i / MW) + 0.5) * TS]; };
  const canDig = z => zoneOpen(z) && (z.lvl | 0) <= levelOf(S.xp).L;
  let t = 0; const log = [], seen = {}, note = (k, extra) => { if (!seen[k]) { seen[k] = 1; log.push({ t: +(t / 3600).toFixed(2), k, lv: levelOf(S.xp).L, coins: S.coins | 0, ...(extra || {}) }); } };
  let waitLv = 0, waitCoin = 0, earned = 0, peakIdle = 0, tossed = 0; UI.openWell = () => {}; NET.on = false;
  const zoneNow = () => { const ok = ZONES.filter(canDig); return ok.sort((a, b) => b.tier - a.tier || (b.lvl | 0) - (a.lvl | 0))[0]; };
  while (t < hours * 3600) {
    const z = zoneNow(); note('zone ' + z.id);
    const [x, y] = zSpot(z), pool = zonePool(x, y);
    const res = rollDig(z.tier, prof.depth, false, pool, z.id); res.zone = z.tier; res.dzone = z.id;
    t += EQ.calc().digTime + T.walkT;
    if (res.kind === 'artifact') {
      t += T.catchT;
      if (Math.random() < prof.catch) { const P = Math.min(1, Math.max(0, prof.brush + (Math.random() - 0.5) * 0.3)); if (!res.ex) res.pct = finalPct(res.potential, P); res.mult = streakMult(); S.stats.streak++; recordFind(res); }
      else { S.stats.streak = 0; S.stats.digs++; }
    } else { t += T.emptyT; recordFind(res); }
    if (S.arts.length >= bagCap()) {   // a trip to town: donate what the museum wants, sell the rest, buy what you can
      t += 2 * T.trip[z.id] + T.shop; const c0 = S.coins;
      UI.donQuiet = true; for (let g = 0; g < 99; g++) { const b = bestDonations(); if (!b.length) break; donate(b[0].i); } UI.donQuiet = false;
      for (const a of S.arts.splice(0)) S.coins += sellArt(a);
      if (typeof TASKS !== 'undefined') TASKS.achCheck(true);
      earned += S.coins - c0;
      if (BAGS[S.bag | 0] && S.coins >= BAGS[S.bag | 0].cost + 30) { S.coins -= BAGS[S.bag | 0].cost; S.bag++; note('backpack ' + S.bag); }
      const nx = MATTOCKS[(S.gear.mattock | 0) + 1];
      if (nx) { const lvOk = (nx.lv | 0) <= levelOf(S.xp).L, coinOk = S.coins >= nx.cost;
        if (lvOk && coinOk) { buyMattock(); note('buy ' + nx.n); }
        else if (!lvOk && coinOk) { waitLv++; peakIdle = Math.max(peakIdle, S.coins - nx.cost); note('can afford ' + nx.n + ', waiting on level ' + nx.lv); }
        else if (lvOk && !coinOk) { waitCoin++; note('level ' + nx.lv + ' reached for ' + nx.n + ', waiting on coins (' + nx.cost + ')'); } }
      if (prof.wish && typeof wishToss === 'function') { const keep = (nx ? nx.cost : 0) + 2000; while (S.coins - 1000 >= keep) { wishToss(1000); tossed += 1000; } }   // (spare coins into the wishing well, keeping enough for the next mattock)
    }
    const L = levelOf(S.xp).L; for (const m of [5, 10, 15, 20, 25, 30]) if (L >= m) note('level ' + m);
  }
  return { log, end: { h: hours, lv: levelOf(S.xp).L, coins: S.coins | 0, kudos: S.kudos | 0, mattock: MATTOCKS[S.gear.mattock].n, coinsPerH: Math.round(earned / hours), digs: S.stats.digs, donated: Object.keys(S.don).length }, waitLv, waitCoin, peakIdle, tossed, boost: typeof PLAYTEST_XP !== 'undefined' ? PLAYTEST_XP : 1 };
}
"""
PROFILES = {   # catch: share of finds caught; brush: how well (0-1); walk: seconds between digs; depth: how far down they tend to dig
    'casual':  {'catch': 0.70, 'brush': 0.45, 'walk': 5, 'depth': 0.2, 'wish': 1},
    'average': {'catch': 0.85, 'brush': 0.65, 'walk': 3.5, 'depth': 0.4, 'wish': 1},
    'keen':    {'catch': 0.95, 'brush': 0.85, 'walk': 2, 'depth': 0.6, 'wish': 1}}
with sync_playwright() as p:
    b = p.chromium.launch(); out = {}
    for name, prof in PROFILES.items():
        pg = b.new_page(); pg.goto('http://127.0.0.1:5173/?net=&hour=12'); time.sleep(7)
        out[name] = pg.evaluate(SIM, [prof, HOURS, GATES]); pg.close()
    b.close()
json.dump(out, open('/tmp/pace_sim.json', 'w'), indent=1)
for name, r in out.items():
    print(f'\n== {name} ==  after {HOURS} h (XP x{r["boost"]}, tossed {r["tossed"]}): {r["end"]}   trips waiting on level {r["waitLv"]}, on coins {r["waitCoin"]}, most spare coins while waiting on a level {r["peakIdle"]}')
    for e in r['log']: print(f'  {e["t"]:6.2f} h  lv {e["lv"]:2d}  {e["coins"]:6d} coins  {e["k"]}')
