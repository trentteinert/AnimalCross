'use strict';
// ---- shared helpers -------------------------------------------------------
const $ = s => document.querySelector(s);
// Playtest build: friends get the game only. The editor and the test options in the address (?edit, ?hour=, ?rain=...) work on your own computer, or anywhere with ?dev added
const PLAYTEST_LOCK = true;   // false while you are still building the world: the editor and test options work everywhere. Set it to true before sending the link to testers
const DEV = !PLAYTEST_LOCK || location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)$/.test(location.hostname) || /[?&](dev|edit)(&|$)/.test(location.search);
const BUILD = 'Playtest 1 (2026-12-13)';
try { const lv = document.getElementById('lver'); if (lv) lv.textContent = BUILD; } catch (e) { }   // (on the loading screen too, 12 Dec)   // shown in the corner and in Settings > Feedback: change it each time you send testers a new version
const NET_SERVER = 'wss://littledig-server.angelasbirthday.workers.dev';   // the multiplayer server once it is deployed, e.g. 'wss://littledig-server.<you>.workers.dev' (server/README.md). Empty: everyone plays on their own
const NET_URL = (() => { const q = new URLSearchParams(location.search).get('net'); if (q != null) return q; if (location.protocol !== 'file:' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return 'ws://127.0.0.1:8787/island/main'; return NET_SERVER ? NET_SERVER.replace(/\/$/, '') + '/island/main' : ''; })();   // (?net=<url> tries another server; ?net= plays alone)
const SB_URL = 'https://fdlkvjxsxconlmgtonee.supabase.co', SB_KEY = 'sb_publishable_Wp0BATmh-dnDvbc9nITsUQ_NcEljXtb';   // accounts and cloud saves (Supabase: js/auth.js). The publishable key is meant to be public; never put the secret key here
const DISCORD_URL = 'https://discord.gg/vD5n8jdD6T';   // the community server (a never-expiring invite that gives the Player role): Settings > Feedback, the corner link and the now-and-then nudge (js/hud.js)
const FEEDBACK_URL = '';   // a Google Form (or any page) for feedback: leave empty and "Give feedback" copies the questions and the player's stats for them to paste into a message instead
const EDIT = DEV && /[?&]edit(&|$)/.test(location.search);
// features switched off for now (their code and map data are kept; the editor still shows dig sites): flip to true to bring them back
const FEATURES = { npcs: false, sites: true, fx: false, groundDetail: false, light: true, shadows: false, rim: false };   /* (12 Dec: the edge light is off for everyone; Settings > High contrast character outlines you instead) */   // fx = day/night tint, rain, clouds, vignette, water ripples, light glows: off so the art is seen exactly as painted; groundDetail = the generated grass tufts, soft tonal patches and tiny flowers on the ground
const MAP_DRAFT_KEY = 'littleisland.map.draft';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
function pickW(w) {
  let t = 0; for (const x of w) t += x;
  let r = Math.random() * t;
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; }
  return w.length - 1;
}

// ---- the loop: what comes out of the ground, what it takes to dig, and what you can make ------------------------------------------
const RAR = [{ n: 'Common', c: '#d7e0ea' }, { n: 'Uncommon', c: '#8fe09a' }, { n: 'Rare', c: '#78bfff' }];
const ARTIFACTS = [   // collectible finds: each one is found with a "% intact" (how well it survived the dig). `art` is its picture in the museum art (assets/museum/pieces.json for a piece of a set, items.json for a whole display item): every ring, jug and arrowhead is a find of its own
  { id: 'jug', art: 'clay_jug', name: 'Clay Jug', r: 0, desc: 'Plain, sturdy, and probably leaked.' },
  { id: 'ancient_bowl', art: 'ancient_bowl', name: 'Ancient Bowl', r: 0, desc: 'Deep enough for soup and a long story.' },
  { id: 'ancient_urn', art: 'ancient_urn', name: 'Ancient Urn', r: 0, desc: 'Holds nothing now, but it holds on.' },
  { id: 'ancient_decorative_vase', art: 'ancient_decorative_vase', name: 'Decorative Vase', r: 0, desc: 'Painted with somebody\'s favourite pattern.' },
  { id: 'clay_token', art: 'clay_token', name: 'Clay Token', r: 0, desc: 'A tally of something. Beans, probably.' },
  { id: 'bone_flute', art: 'bone_flute', name: 'Bone Flute', r: 0, desc: 'Still plays one note. A sad one.' },
  { id: 'serving_plater', art: 'serving_plater', name: 'Serving Platter', r: 0, desc: 'Built for a feast nobody remembers.' },
  { id: 'ancient_tablet', art: 'ancient_tablet', name: 'Stone Tablet', r: 0, desc: 'A shopping list, or a law. Hard to say.' },
  { id: 'ancient_sickle', art: 'ancient_sickle', name: 'Ancient Sickle', r: 0, desc: 'Harvested a great many Tuesdays.' },
  { id: 'decorative_wooden_comb', art: 'decorative_wooden_comb', name: 'Wooden Comb', r: 0, desc: 'Several teeth short of a comb.' },
  { id: 'cylindrical_standing_totem', art: 'cylindrical_standing_totem', name: 'Round Totem', r: 0, desc: 'Tall, round and quietly smug.' },
  { id: 'horned_standing_totem', art: 'horned_standing_totem', name: 'Horned Totem', r: 0, desc: 'Hard to forgive those horns.' },
  { id: 'open_candleholder', art: 'open_candleholder', name: 'Open Candleholder', r: 0, desc: 'Open to suggestions, and candles.' },
  { id: 'caged_candleholder', art: 'caged_candleholder', name: 'Caged Candleholder', r: 0, desc: 'The candle was probably the dangerous one.' },
  { id: 'bowl', art: 'ancient_decorative_bowl', name: 'Decorative Bowl', r: 1, desc: 'Somebody cared how their soup looked.' },
  { id: 'painted_clay_jug', art: 'painted_clay_jug', name: 'Painted Clay Jug', r: 1, desc: 'Painted by hand, then used for water.' },
  { id: 'merchant_scale', art: 'merchant_scale', name: 'Merchant Scale', r: 1, desc: 'Honest, mostly.' },
  { id: 'fancy_broach', art: 'fancy_broach', name: 'Fancy Brooch', r: 1, desc: 'Pinned to someone who mattered.' },
  { id: 'signet_ring', art: 'signet_ring', name: 'Signet Ring', r: 1, desc: 'Sealed a great many letters.' },
  { id: 'mysterious_hat', art: 'mysterious_hat', name: 'Mysterious Hat', r: 1, desc: 'Nobody knows why it is pointed.' },
  { id: 'ceremonial_dagger', art: 'ceremonial_dagger', name: 'Ceremonial Dagger', r: 1, desc: 'For ceremonies, not for cake.' },
  { id: 'ceremonial_cutlass', art: 'ceremonial_cutlass', name: 'Ceremonial Cutlass', r: 1, desc: 'Far too ornate to have seen a fight.' },
  { id: 'small_arrowhead', art: 'small_arrowhead', name: 'Small Arrowhead', r: 1, desc: 'Small, sharp, and decorative at heart.' },
  { id: 'meadium_arrowhead', art: 'meadium_arrowhead', name: 'Medium Arrowhead', r: 1, desc: 'Good for birds, in a pinch.' },
  { id: 'large_arrowhead_2', art: 'large_arrowhead_2', name: 'Large Arrowhead', r: 1, desc: 'Meant for something that was larger.' },
  { id: 'large_arrow_head', art: 'large_arrow_head', name: 'Long Arrowhead', r: 1, desc: 'Longer than it ever needed to be.' },
  { id: 'cutlass_left', art: 'cutlass_left', name: 'Twin Cutlass (Left)', r: 1, desc: 'Half of a matched pair, and the sharper half.' },
  { id: 'cutlass_right', art: 'cutlass_right', name: 'Twin Cutlass (Right)', r: 1, desc: 'Its twin is around here somewhere.' },
  { id: 'longsword', art: 'longsword', name: 'Longsword', r: 1, desc: 'Long on reach, short on manners.' },
  { id: 'shield', art: 'shield', name: 'Shield', r: 1, desc: 'Dented in all the right places.' },
  { id: 'bust', art: 'bust', name: 'Marble Bust', r: 1, desc: 'Very serious about its nose.' },
  { id: 'bust_2', art: 'bust_2', name: 'Noble Bust', r: 1, desc: 'Looks like it has opinions on taxes.' },
  { id: 'coin', art: 'ancient_coin', name: 'Stamped Coin', r: 2, desc: 'The stamp is a little crooked.' },
  { id: 'sun_mask', art: 'sun_mask', name: 'Sun Mask', r: 2, desc: 'Worn for something. A festival, a play, a bad joke. We don\'t know yet.' },
  { id: 'decorative_thrown', art: 'decorative_thrown', name: 'Decorative Throne', r: 2, desc: 'Very grand, very uncomfortable. Whoever sat here wanted to be seen sitting.' },
  { id: 'emerald_ring', art: 'emerald_ring', name: 'Emerald Ring', r: 2, desc: 'Green as a pond in summer.' },
  { id: 'saphire_ring', art: 'saphire_ring', name: 'Sapphire Ring', r: 2, desc: 'Deep blue, like a good puddle.' },
  { id: 'ruby_ring', art: 'ruby_ring', name: 'Ruby Ring', r: 2, desc: 'Red enough to be a warning.' },
  { id: 'diamond_ring', art: 'diamond_ring', name: 'Diamond Ring', r: 2, desc: 'Sparkles with no help at all.' },
  { id: 'emerald_amulet', art: 'emerald_amulet', name: 'Emerald Amulet', r: 2, desc: 'A green that keeps secrets.' },
  { id: 'saphire_amulet', art: 'saphire_amulet', name: 'Sapphire Amulet', r: 2, desc: 'The blue of a calm lake.' },
  { id: 'ruby_amulet', art: 'ruby_amulet', name: 'Ruby Amulet', r: 2, desc: 'Red and, somehow, still warm.' },
  { id: 'diamond_amulet', art: 'diamond_amulet', name: 'Diamond Amulet', r: 2, desc: 'Clear as a promise.' }];
const ART_BY_R = [0, 1, 2].map(r => ARTIFACTS.filter(a => a.r === r));   // a find first picks its rarity (by dig site tier and depth), then which one of that rarity
const ZONE_EXHIBIT = { meadows: 'Monument', wetlands: 'Vases', shores: 'Ritual site', cliffside: 'Statue', deep: 'Deep Dig exhibit' };   // the dig zone each permanent exhibit's pieces turn up in (11 Dec)
const EX_ALIAS = { 'Deep Dig exhibit': ['Monument', 'ex_monument_', 'ex_deep_'] };   // PLACEHOLDER (11 Dec): the Deep Dig's exhibit is a copy of the Monument until its own art comes: [the set it borrows its picture from, that set's id prefix, its own]
const EXHIBITS = [   // pieces of the museum's permanent exhibits: found while digging like artifacts, but a piece is simply collected (no 'percent intact'). `art` is the piece in assets/museum/pieces.json
  { id: 'cerimonial_vase', art: 'cerimonial_vase', name: 'Ceremonial Vase', set: 'Vases', ex: true, r: 1, desc: 'Plain, patient, and waiting for flowers.' },
  { id: 'painted_cerimonial_vase', art: 'painted_cerimonial_vase', name: 'Painted Ceremonial Vase', set: 'Vases', ex: true, r: 1, desc: 'Painted for an occasion long since over.' },
  { id: 'ex_statue_head', art: 'ex_statue_head', name: 'Statue Head', set: 'Statue', ex: true, r: 1, desc: 'A calm face, searching for a body.' },
  { id: 'ex_statue_torso', art: 'ex_statue_torso', name: 'Statue Torso', set: 'Statue', ex: true, r: 1, desc: 'The middle of something grand.' },
  { id: 'ex_statue_left_arm', art: 'ex_statue_left_arm', name: 'Statue Left Arm', set: 'Statue', ex: true, r: 1, desc: 'Reaching for a handshake from long ago.' },
  { id: 'ex_statue_right_arm', art: 'ex_statue_right_arm', name: 'Statue Right Arm', set: 'Statue', ex: true, r: 1, desc: 'Still pointing at something.' },
  { id: 'ex_statue_left_leg', art: 'ex_statue_left_leg', name: 'Statue Left Leg', set: 'Statue', ex: true, r: 1, desc: 'Mid-stride, and then it stopped.' },
  { id: 'ex_statue_right_leg', art: 'ex_statue_right_leg', name: 'Statue Right Leg', set: 'Statue', ex: true, r: 1, desc: 'The other half of a very long walk.' },
  { id: 'ex_monument_base', art: 'ex_monument_base', name: 'Monument Base', set: 'Monument', ex: true, r: 1, desc: 'Heavy enough to hold up a legend.' },
  { id: 'ex_monument_middle', art: 'ex_monument_middle', name: 'Monument Middle', set: 'Monument', ex: true, r: 1, desc: 'Carved with something important.' },
  { id: 'ex_monument_top', art: 'ex_monument_top', name: 'Monument Top', set: 'Monument', ex: true, r: 1, desc: 'The crown of the carved monument.' },
  { id: 'ex_deep_base', art: 'ex_monument_base', name: 'Deep Relic Base', set: 'Deep Dig exhibit', ex: true, r: 1, desc: 'Placeholder: a new exhibit is on its way.' },   // (PLACEHOLDER: the Monument's art, EX_ALIAS)
  { id: 'ex_deep_middle', art: 'ex_monument_middle', name: 'Deep Relic Middle', set: 'Deep Dig exhibit', ex: true, r: 1, desc: 'Placeholder: a new exhibit is on its way.' },
  { id: 'ex_deep_top', art: 'ex_monument_top', name: 'Deep Relic Top', set: 'Deep Dig exhibit', ex: true, r: 1, desc: 'Placeholder: a new exhibit is on its way.' },
  { id: 'ex_ritual_center', art: 'ex_ritual_center', name: 'Ritual Centerpiece', set: 'Ritual site', ex: true, r: 1, desc: 'We call it a ritual circle. It may just have been where people met.' },
  { id: 'ex_ritual_stone1', art: 'ex_ritual_stone1', name: 'Ritual Stone 1', set: 'Ritual site', ex: true, r: 1, desc: 'The first of nine that keep the circle.' },
  { id: 'ex_ritual_stone2', art: 'ex_ritual_stone2', name: 'Ritual Stone 2', set: 'Ritual site', ex: true, r: 1, desc: 'The second of nine that keep the circle.' },
  { id: 'ex_ritual_stone3', art: 'ex_ritual_stone3', name: 'Ritual Stone 3', set: 'Ritual site', ex: true, r: 1, desc: 'The third of nine that keep the circle.' },
  { id: 'ex_ritual_stone4', art: 'ex_ritual_stone4', name: 'Ritual Stone 4', set: 'Ritual site', ex: true, r: 1, desc: 'The fourth of nine that keep the circle.' },
  { id: 'ex_ritual_stone5', art: 'ex_ritual_stone5', name: 'Ritual Stone 5', set: 'Ritual site', ex: true, r: 1, desc: 'The fifth of nine that keep the circle.' },
  { id: 'ex_ritual_stone6', art: 'ex_ritual_stone6', name: 'Ritual Stone 6', set: 'Ritual site', ex: true, r: 1, desc: 'The sixth of nine that keep the circle.' },
  { id: 'ex_ritual_stone7', art: 'ex_ritual_stone7', name: 'Ritual Stone 7', set: 'Ritual site', ex: true, r: 1, desc: 'The seventh of nine that keep the circle.' },
  { id: 'ex_ritual_stone8', art: 'ex_ritual_stone8', name: 'Ritual Stone 8', set: 'Ritual site', ex: true, r: 1, desc: 'The eighth of nine that keep the circle.' },
  { id: 'ex_ritual_stone9', art: 'ex_ritual_stone9', name: 'Ritual Stone 9', set: 'Ritual site', ex: true, r: 1, desc: 'The ninth of nine that keep the circle.' }];
const SALVAGE = [     // crafting materials: found while digging (scrap comes from processing extra commons at camp)
  { id: 'nails', name: 'Rusty Nails', desc: 'Iron, if you squint.' },
  { id: 'boot', name: 'Worn Boot', desc: 'Only the one. Of course.' },
  { id: 'fabric', name: 'Torn Fabric', desc: 'Used to be a flag, or a sock.' },
  { id: 'scrap', name: 'Scrap', desc: 'What a spare common find is worth at camp.' }];
// what kind of thing each find is (the collection log is ordered by these, the card and the case plaques name it)
const ART_CATS = [
  ['weaponry', 'Weaponry', ['ceremonial_dagger', 'ceremonial_cutlass', 'cutlass_left', 'cutlass_right', 'longsword', 'shield', 'small_arrowhead', 'meadium_arrowhead', 'large_arrowhead_2', 'large_arrow_head']],
  ['pottery', 'Pottery', ['jug', 'painted_clay_jug', 'ancient_bowl', 'bowl', 'ancient_urn', 'ancient_decorative_vase', 'serving_plater']],
  ['jewelry', 'Jewelry', ['signet_ring', 'emerald_ring', 'saphire_ring', 'ruby_ring', 'diamond_ring', 'emerald_amulet', 'saphire_amulet', 'ruby_amulet', 'diamond_amulet', 'fancy_broach', 'decorative_wooden_comb', 'mysterious_hat']],
  ['ritual', 'Ritual & Arts', ['bust', 'bust_2', 'sun_mask', 'cylindrical_standing_totem', 'horned_standing_totem', 'decorative_thrown', 'coin', 'clay_token', 'merchant_scale', 'ancient_tablet', 'ancient_sickle', 'open_candleholder', 'caged_candleholder', 'bone_flute']]];
const CAT_NAME = { exhibit: 'Exhibit Piece' }; ART_CATS.forEach(([k, n, ids]) => { CAT_NAME[k] = n; ids.forEach(id => { const a = ARTIFACTS.find(q => q.id === id); if (a) a.cat = k; }); });
EXHIBITS.forEach(e => e.cat = 'exhibit');
ARTIFACTS.sort((a, b) => ART_CATS.findIndex(c => c[0] === a.cat) - ART_CATS.findIndex(c => c[0] === b.cat) || a.r - b.r);   // grouped, commons first within a group (a stable sort keeps the order above otherwise)
const ITEM = {}; ARTIFACTS.concat(SALVAGE, EXHIBITS).forEach(i => ITEM[i.id] = i);
const MATTOCKS = [   // lv: the level you must be to buy it (11 Dec, after the pacing simulation: 8 / 15 / 25; Bronze none: the walkthrough buys it). t: seconds a dig takes (before speed boosts). tier: the dig zones it opens (SITES / ZONES tier). bonus: % more likely (relative) that a find comes up decorated or gilded. cost: coins, at the workbench (js/gear.js)
  { n: 'Stone Mattock', tier: 0, t: 6, bonus: 0, cost: 0, col: '#b3a184' },     // the tutorial's: open ground only
  { n: 'Bronze Mattock', tier: 1, t: 4.2, bonus: 5, cost: 30, lv: 0, col: '#c08a40' },   // (cheap: the walkthrough ends with buying it)
  { n: 'Steel Mattock', tier: 2, t: 3.6, bonus: 10, cost: 2000, lv: 8, col: '#8a919c' },   // (11 Dec: 2,000, was 2,500)
  { n: 'Gold Mattock', tier: 3, t: 3.3, bonus: 12, cost: 6000, lv: 15, col: '#e8c04a' },   // (10 Dec: between Steel and Diamond; it opens the Deep Dig)
  { n: 'Diamond Mattock', tier: 3, t: 3, bonus: 15, cost: 12000, lv: 25, col: '#8fe0e8' }];   // (11 Dec: Gold 6,000 (was 8,000), Diamond 12,000 for testing (was 20,000))   // (the very end: was 25,000)   // (dig times: between the old 3.5 / 2.5 / 1.8 s and the brief's 10 / 7 / 6 / 5 s, in the brief's proportions)
const BRUSHES = [    // one in use at a time, bought once at the equipment stall. wide: size of the green zone. lo, hi: how intact a find comes up for the worst and the best brushing (times its potential). auto: brushes itself
  { id: 'std', n: 'Brush', wide: 1, lo: 0.5, hi: 1, cost: 0, d: 'Plain brushing', col: '#c9a46a' },
  { id: 'wide', n: 'Wide Brush', wide: 1.35, lo: 0.5, hi: 1, cost: 150, d: 'A wider green zone: easier brushing', col: '#e8d9a2' },
  { id: 'prec', n: 'Precision Brush', wide: 0.72, lo: 0.45, hi: 1.12, cost: 300, d: 'A narrow green zone, but brushed well finds come up more intact', col: '#9ec8e0' },
  { id: 'auto', n: 'Automatic Brush', wide: 1, lo: 0.5, hi: 1, auto: 0.55, cost: 1200, d: 'Brushes for you: no tapping, a fair result (less than brushing well)', col: '#c0a0e0' }];
const STATUE_ORDER = ['ex_statue_left_leg', 'ex_statue_right_leg', 'ex_statue_torso', 'ex_statue_left_arm', 'ex_statue_right_arm', 'ex_statue_head'];   // the statue is found, and donated, from the feet up
const MONUMENT_ORDER = ['ex_monument_base', 'ex_monument_middle', 'ex_monument_top'];   // the carving, from the bottom up
const DEEP_ORDER = ['ex_deep_base', 'ex_deep_middle', 'ex_deep_top'];
const EX_CHAINS = [STATUE_ORDER, MONUMENT_ORDER, DEEP_ORDER], chainOf = id => EX_CHAINS.find(c => c.includes(id));   // exhibits built in order
const STALL_KINDS = ['shop', 'gear', 'ward'];   // the market stalls: the merchant, the equipment stall, the wardrobe (tools/stalls_export.py)
const BAG_BASE = 3;   // inventory slots you start with. Each artifact you hold takes a slot, and each kind of salvage takes one slot however many you carry
const BAGS = [        // backpack upgrades sold by Matt (Mattocks n More), bought in order; `add` slots on top of the one before
  { n: 'Backpack', add: 4, cost: 40, d: '+4 slots' },
  { n: 'Backpack', add: 8, cost: 120, d: '+8 slots' }];
const bagCap = () => BAG_BASE + BAGS.slice(0, S.bag | 0).reduce((a, b) => a + b.add, 0);
const bagUsed = () => S.arts.length + Object.keys(S.mats).filter(k => (S.mats[k] | 0) > 0).length;
const bagFits = id => bagUsed() < bagCap() || (id in S.mats && (S.mats[id] | 0) > 0);   // room for one more of this: a new artifact or a new kind of salvage needs a free slot; more of a salvage you already carry does not
const SELL_ART = [6, 20, 50];   // what the merchant pays for an artifact by rarity, scaled by how intact it is
const TIER_MULT = [1, 1.7, 3];   // a decorated find sells for more, a gilded one for much more
const coinBoost = () => (typeof wishBlessed === 'function' && wishBlessed()) ? WISH.bless : 1;   // (14 Dec) a wish come true: +25% coins too (selling, the museum's pay, coins in the ground: js/well.js)
const sellArt = a => Math.max(1, Math.round(SELL_ART[ITEM[a.id].r] * TIER_MULT[clamp((a.tier | 0) || 1, 1, 3) - 1] * (0.4 + 0.6 * a.pct / 100) * (typeof EQ !== 'undefined' ? EQ.calc().sellMult : 1) * coinBoost()));   // (the Haggler augment: js/gear.js)
const BUY_MAT = { nails: 5, fabric: 6, boot: 10, scrap: 8 }, SELL_MAT = { nails: 2, fabric: 3, boot: 5, scrap: 4 };   // general supplies: what one costs, and what the merchant pays for one
const RECIPES = [];   // (crafting tools from salvage is gone: mattocks are bought at the workbench, brushes at the equipment stall: js/gear.js)
const SITES = [{ id: 'wild', n: 'Open ground', tier: 0 },   // 0 = ordinary ground: you can dig almost anywhere, but only the marked sites below (painted onto the map, SITE layer) have good odds; a site opens when your mattock tier reaches its tier
  { id: 'meadow', n: 'Meadow Dig', tier: 1, col: '#7a5a3a', kudos: 0 },
  { id: 'hillside', n: 'Hillside Dig', tier: 2, col: '#6e5238', kudos: 0 },   // (zones open with the mattock alone now: kudos count toward augment slots instead, js/gear.js)
  { id: 'deep', n: 'Deep Dig', tier: 3, col: '#5e4632', kudos: 0 }];
// The character creator only offers these colours: earthy, natural, and all readable against the cream panels and the green grass.
const SKIN = ['#f6d3b3', '#e9b98f', '#d49a6a', '#b57a4a', '#8a5a36', '#5e3b24'];
const HAIRC = ['#2b1d1a', '#4a3022', '#6e4a2c', '#a8512f', '#c2652f', '#d8a24a', '#9a968c', '#d9d2bc'];
const PALETTE = {
  hair: HAIRC, skin: SKIN,
  eyes: ['#513b30', '#7a5a2f', '#3f6f9a', '#4a7a4a', '#6b7480', '#2a2a30'],
  shirt: ['#b4533a', '#d9a441', '#3f6fb0', '#2f8a7a', '#8a3a4a', '#4a4f5c', '#b8905a', '#3f6a3f'],
  jeans: ['#4f6f9a', '#34455f', '#3a3a44', '#6b5a4a', '#8f7a52', '#3f5a3f'],
  boots: ['#a8641e', '#4a3326', '#2a2a30', '#7a2f2a', '#6b6b70', '#5a5a3a']
};

// ---- save state -----------------------------------------------------------
const SAVE_KEY = 'littledig.loop.v1';
const NAME_PUNS = ['Archie', 'Dusty', 'Indy', 'Bonesy', 'Fossilda', 'Relicca', 'Shovelle', 'Sandy', 'Ruinald', 'Digby', 'Klayton'];   // a new player's name until they pick one
const punName = () => NAME_PUNS[Math.floor(Math.random() * NAME_PUNS.length)] + '#' + (1000 + Math.floor(Math.random() * 9000));
function defaultState() {
  return {
    exBag: 1, name: punName(), created: false, look: {}, sound: true, lefty: false, fx: true, light: true, objShadow: false, rim: true,
    mats: { nails: 0, boot: 0, fabric: 0, scrap: 0 },   // salvage and scrap
    arts: [],                                            // artifacts you hold: { id, pct }
    col: {},                                             // collection record: id -> { n: found, best: best % intact }
    gear: { mattock: 0, brush: 0 }, eqv: 2,              // indexes into MATTOCKS / BRUSHES (eqv: the equipment layout of this save: js/gear.js)
    stats: { digs: 0, dry: 0 },
    coins: 0,                                            // money, from selling finds to the merchant
    since: Date.now(), friends: {}, muted: {}, blocked: {},   // (friends.js: when you started; your friends, mutes and blocks, by friend key)
    mv5: 1, frag: 0, fragAll: 0, big: null, bigAt: 0, bigHint: 0, bigS: null,                 // the big community find (js/bigfind.js): bone fragments, the find you are uncovering, when the next can turn up, the first-time note shown, this season's pieces carried and giventhis season's pieces carried and given
    tut: 0, don: {}, donP: {}, donK: {}, kudos: 0,                           // the first-time walkthrough's step (js/tutorial.js); what you have donated: id -> tier, id -> % intact
    xp: 0, gems: 0,                                      // experience (levels, js/hud.js) and gems (one per level up; nothing to spend them on yet)
    bag: 0,                                              // how many backpack upgrades you own (index into BAGS)
    wear: {}, owned: [], cont: {}                        // equipment worn (slot -> id) and owned, the lunchbox and thermos and what is in them (js/equip.js)
  };
}
let S = defaultState();
function loadState() {
  try {
    if (/[?&]reset/.test(location.search)) { localStorage.removeItem(SAVE_KEY); return; }
    const j = localStorage.getItem(SAVE_KEY);
    if (!j) { const old = JSON.parse(localStorage.getItem('littledig.proto.v1') || 'null'); if (old) { for (const k of ['name', 'created', 'look', 'sound', 'lefty']) if (old[k] !== undefined) S[k] = old[k]; if (/^digger#/.test(S.name)) S.name = 'trent'; } return; }   // a fresh game keeps the name and look from the earlier save
    const o = JSON.parse(j), d = defaultState();
    S = Object.assign(d, o);
    S.mats = Object.assign(d.mats, o.mats || {}); S.gear = Object.assign(d.gear, o.gear || {});
    if (!o.since) S.since = Date.now(); for (const k of ['friends', 'muted', 'blocked']) if (!S[k] || typeof S[k] !== 'object') S[k] = {};
    if (!o.mv5) { S.mv5 = 1; if (o.eqv && ((o.gear && o.gear.mattock) | 0) >= 3) S.gear.mattock = 4; }   // (10 Dec: the Gold Mattock went in before the Diamond one, so a Diamond Mattock is now number 4)
    if (!o.eqv) { S.eqv = 2; const m = (o.gear && o.gear.mattock) | 0; S.gear.mattock = (o.tut | 0) >= 99 ? [0, 1, 2, 4][Math.min(3, m + 1)] : 0; S.gear.brush = 0; S.brushes = ['std']; }   // (from before the Stone mattock: Bronze, Iron, Steel move up to Bronze, Steel, Diamond; the Specialty Brush is gone; mid-walkthrough: Stone)
    S.look = Object.assign(d.look, o.look || {});
    S.coins = Math.max(0, o.coins | 0); S.xp = Math.max(0, o.xp | 0); S.gems = Math.max(0, o.gems | 0); S.tut = o.tut == null ? ((o.stats && o.stats.digs) ? 99 : 0) : o.tut | 0; S.don = o.don || {}; S.donP = o.donP || {}; S.kudos = Math.max(0, o.kudos | 0); S.donK = o.donK || {};
    if (!o.exBag) { S.exBag = 1; for (const e of EXHIBITS) if (S.col && S.col[e.id] && S.col[e.id].n > 0 && S.don[e.id] == null) { S.don[e.id] = 1; S.donP[e.id] = 100; S.donK[e.id] = KUDOS_R[e.r | 0]; S.kudos += KUDOS_R[e.r | 0]; } }   // (exhibit pieces found before they went through the bag were put on show straight away: they stay on show, and now count their kudos)   // (a save from before the walkthrough skips it) S.bag = clamp(o.bag | 0, 0, BAGS.length);
    S.stats = Object.assign(d.stats, o.stats || {}); if (!Array.isArray(S.arts)) S.arts = []; if (!S.col || typeof S.col !== 'object') S.col = {};
    if (/^digger#/.test(S.name)) S.name = punName();   // old auto-generated names
    S.furnace = null;   // (the furnace is only scenery now: an old smelting job is dropped)
  } catch (e) { }
}
let saveTimer = 0, SAVE_LOCK = false;   // SAVE_LOCK: a save from the cloud has just been written and the page is reloading: nothing may write over it
function saveState() {
  clearTimeout(saveTimer); if (SAVE_LOCK) return;
  saveTimer = setTimeout(() => { if (SAVE_LOCK) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { } }, 400);
}
function badName(n) {
  if (!/^[A-Za-z0-9_.#-]{3,14}$/.test(n)) return 'Use 3-14 letters, numbers, . _ - or #';
  const l = n.toLowerCase();
  for (const w of ['fuck', 'shit', 'nazi', 'rape', 'bitch', 'admin', 'mod_']) if (l.includes(w)) return 'Please pick a different name';
  if (/^mod[_.-]|moderator/.test(l) || (typeof wordCheck === 'function' && (w => w.hate || w.masked)(wordCheck(n.replace(/[_.#-]/g, ' '))))) return 'Please pick a different name';   // (the chat filter's words too: js/filter.js)
  return '';
}
