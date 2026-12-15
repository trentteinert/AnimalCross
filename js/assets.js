'use strict';
// Loads the painted sprite sheets (assets/) and builds the character renderer and prop sprites from them.
// Character sheets: 4 walk frames x 8 directions, one cell = 24x38 px, feet on the bottom row.
// Direction order (rows): down, down-left, left, up-left, up, up-right, right, down-right.
const ASSET = { img: {}, props: null, ok: false };

const HAIR_STYLES = ['default'];   // ids of the hair sheets in assets/chars/hair_<id>.png; 'none' (bald) is always available
function loadAssets(cb) {
  const list = { holes: 'assets/tiles/holes.png', bones: 'assets/props/bones.png', hero_uv: 'assets/chars/hero_uv.png', dig_sheet: 'assets/chars/dig_sheet.png', items: 'assets/props/items.png', workbench: 'assets/props/workbench.png', museum_back: 'assets/props/museum_back.png', museum_ground: 'assets/props/museum_ground.png', museum_cols: 'assets/props/museum_cols.png', museum_door: 'assets/props/museum_door.png', museum_sign: 'assets/props/museum_sign.png', museum_col: 'assets/props/museum_col.png', tip_floor: 'assets/props/tip_floor.png', board_task: 'assets/props/board_task.png', board_lead: 'assets/props/board_lead.png', board_chalk: 'assets/props/board_chalk.png', museum_tiles: 'assets/museum/tileset.png', museum_props: 'assets/museum/props.png', museum_items: 'assets/museum/items.png', museum_pieces: 'assets/museum/pieces.png', museum_tiers: 'assets/museum/tiers.png', museum_decor: 'assets/museum/decor.png', museum_stars: 'assets/museum/stars.png', campfire: 'assets/props/campfire.png', anvil: 'assets/props/anvil.png', anvil_bump: 'assets/props/anvil_bump.png', hammer_bump: 'assets/props/hammer_bump.png', furnace_bump: 'assets/props/furnace_bump.png', workbench_bump: 'assets/props/workbench_bump.png', shop_stall_bump: 'assets/props/shop_stall_bump.png', shop_merchant_bump: 'assets/props/shop_merchant_bump.png', anvil_shadow: 'assets/props/anvil_shadow.png', hammer: 'assets/props/hammer.png', hammer_shadow: 'assets/props/hammer_shadow.png', furnace_body: 'assets/props/furnace_body.png', furnace_coals: 'assets/props/furnace_coals.png', furnace_coals_dim: 'assets/props/furnace_coals_dim.png', furnace_flames: 'assets/props/furnace_flames.png', furnace_smoke: 'assets/props/furnace_smoke.png', furnace_bar: 'assets/props/furnace_bar.png', furnace_shadow: 'assets/props/furnace_shadow.png', workbench_shadow: 'assets/props/workbench_shadow.png', shop_stall: 'assets/props/shop_stall.png', shop_merchant: 'assets/props/shop_merchant.png', shop_shadow: 'assets/props/shop_shadow.png', hand_soft: 'assets/ui/hud/hand_soft.png', cliff_tiles: 'assets/tiles/cliff.png', cliff_pair: 'assets/tiles/cliff_pair.png', cliff_shadow: 'assets/tiles/cliff_shadow.png', cliff_auto: 'assets/tiles/cliff_auto.png', cliff_faces: 'assets/tiles/cliff_faces.png', cliff_dual: 'assets/tiles/cliff_dual.png', cliff_stair_15: 'assets/tiles/cliff_stair_15.png', cliff_stair_9: 'assets/tiles/cliff_stair_9.png', rope_tl: 'assets/tiles/rope_tl.png', rope_t: 'assets/tiles/rope_t.png', rope_tr: 'assets/tiles/rope_tr.png', rope_l: 'assets/tiles/rope_l.png', rope_r: 'assets/tiles/rope_r.png', rope_bl: 'assets/tiles/rope_bl.png', rope_b: 'assets/tiles/rope_b.png', rope_br: 'assets/tiles/rope_br.png', rope_short: 'assets/tiles/rope_short.png', cliff_stair1: 'assets/tiles/cliff_stair1.png', cliff_stair2: 'assets/tiles/cliff_stair2.png', e_wave: 'assets/ui/emoji/e_wave.png', e_smile: 'assets/ui/emoji/e_smile.png', e_laugh: 'assets/ui/emoji/e_laugh.png', e_party: 'assets/ui/emoji/e_party.png', e_grin: 'assets/ui/emoji/e_grin.png', e_cry: 'assets/ui/emoji/e_cry.png', e_thumbs: 'assets/ui/emoji/e_thumbs.png', e_heart: 'assets/ui/emoji/e_heart.png', gear_stall: 'assets/props/gear_stall.png', gear_merchant: 'assets/props/gear_merchant.png', gear_shadow: 'assets/props/gear_shadow.png', gear_stall_bump: 'assets/props/gear_stall_bump.png', gear_merchant_bump: 'assets/props/gear_merchant_bump.png', ward_stall: 'assets/props/ward_stall.png', ward_merchant: 'assets/props/ward_merchant.png', ward_shadow: 'assets/props/ward_shadow.png', ward_stall_bump: 'assets/props/ward_stall_bump.png', ward_merchant_bump: 'assets/props/ward_merchant_bump.png', icon_log: 'assets/ui/icon_log.png', icon_brush: 'assets/ui/icon_brush.png', btn_dig: 'assets/ui/hud/btn_dig.png', btn_brush: 'assets/ui/hud/btn_brush.png', btn_use: 'assets/ui/hud/btn_use.png', icon_bag: 'assets/ui/icon_bag.png', portrait: 'assets/ui/portrait.png', icon_mattock: 'assets/ui/icon_mattock.png', hero_skin: 'assets/chars/hero_skin.png', fills: 'assets/tiles/fills.png', tree: 'assets/props/tree.png', decor: 'assets/props/decor.png?v=1214', ground: 'assets/props/ground.png?v=1214', leaves: 'assets/props/leaves.png', grass_tiles: 'assets/tiles/grass.png', sand_tiles: 'assets/tiles/sand.png', dirt_tiles: 'assets/tiles/dirt.png', grass_variants: 'assets/tiles/grass_variants.png', grass_detail: 'assets/tiles/grass_detail.png', grass_cliff: 'assets/tiles/grass_cliff.png', water_anim: 'assets/tiles/water_anim.png', trees: 'assets/props/trees.png', pit: 'assets/tiles/pit.png', pit_sand: 'assets/tiles/pit_sand.png', sand_variants: 'assets/tiles/sand_variants.png', dirt_variants: 'assets/tiles/dirt_variants.png' };
  for (const n of ['box_rect', 'box_pill', 'box_semi', 'sq_bag', 'ic_sun', 'ic_moon', 'ic_gold', 'ic_gem', 'xp_frame']) list['hud_' + n] = 'assets/ui/hud/' + n + '.png';   // the HUD's boxes and icons (js/hud.js)
  if (typeof BLDG_IMGS !== 'undefined') for (const n of BLDG_IMGS) list['bl_' + n] = 'assets/bldg/' + n + '.png' + (typeof BLDG_V !== 'undefined' ? '?v=' + BLDG_V : '');   // the town's buildings, fences, signs and the bridge (js/buildings.js)
  list.birds = 'assets/props/birds.png?v=1213c'; list.butterfly = 'assets/props/butterfly.png?v=1214'; list.duckw = 'assets/props/duck_water.png?v=1213c';   // the birds flying over (js/sky.js)
  for (const id of HAIR_STYLES) list['hair_' + id] = 'assets/chars/hair_' + id + '.png';   // hair styles: one sheet each (see tools/make_hero_sheet.py)
  let left = Object.keys(list).length + 14; const failed = [];
  const total = left, done = () => { loadProgress(0.7 * (1 - --left / total)); if (left === 0) { ASSET.ok = !failed.length; cb(failed); } };
  const mv = typeof MUSEUM_V === 'string' ? '?v=' + MUSEUM_V : '';   // the museum's pictures and their lists change together: a new version number makes a browser fetch all of them again (never a new picture with an old list)
  for (const k in list) { if (list[k].includes('assets/museum/') || list[k].includes('assets/tiles/') || list[k].includes('assets/props/trees')) list[k] += mv; const im = new Image(); im.onload = () => { ASSET.img[k] = im; done(); }; im.onerror = () => { if ((im.tries = (im.tries || 0) + 1) <= 2) { setTimeout(() => { im.src = list[k] + (list[k].includes('?') ? '&' : '?') + 'r=' + im.tries; }, 400 * im.tries); return; } failed.push(k); done(); }; im.src = list[k]; }   // (a picture that fails to come, on a patchy phone connection, is asked for twice more)
  fetch('maps/colliders.json', { cache: 'no-cache' }).then(r => r.json()).then(j => { if (j && j.kinds) COLL.kinds = j.kinds; done(); }).catch(() => { done(); });   // the colliders edited in the map editor (js/collide.js)
  fetch('assets/bldg/bldg.json').then(r => r.json()).then(j => { BL.meta = j; done(); }).catch(() => { done(); });
  fetch('assets/museum/tileset.json' + mv).then(r => r.json()).then(j => { ASSET.mTiles = j; done(); }).catch(() => { ASSET.mTiles = null; done(); });
  fetch('assets/museum/items.json' + mv).then(r => r.json()).then(j => { ASSET.mItems = j; done(); }).catch(() => { ASSET.mItems = null; done(); });
  fetch('assets/museum/pieces.json' + mv).then(r => r.json()).then(j => { ASSET.mPieces = j; done(); }).catch(() => { ASSET.mPieces = null; done(); });
  fetch('assets/museum/tiers.json' + mv).then(r => r.json()).then(j => { ASSET.mTiers = j; done(); }).catch(() => { ASSET.mTiers = null; done(); });
  fetch('assets/museum/decor.json' + mv).then(r => r.json()).then(j => { ASSET.mDecor = j; done(); }).catch(() => { ASSET.mDecor = null; done(); });
  fetch('assets/museum/props.json' + mv).then(r => r.json()).then(j => { ASSET.mProps = j; done(); }).catch(() => { ASSET.mProps = null; done(); });
  fetch('assets/props/trees.json' + mv).then(r => r.json()).then(j => { ASSET.trees = j; done(); }).catch(() => { ASSET.trees = null; done(); });
  fetch('assets/props/tree.json').then(r => r.json()).then(j => { ASSET.tree = j; done(); }).catch(() => { ASSET.tree = null; done(); });
  fetch('assets/props/decor.json').then(r => r.json()).then(j => { ASSET.decor = j; done(); }).catch(() => { ASSET.decor = null; done(); });
  fetch('assets/props/ground.json?v=1214').then(r => r.json()).then(j => { ASSET.ground = j; done(); }).catch(() => { ASSET.ground = null; done(); });   // (14 Dec) the bits lying on the ground (js/world.js groundBits)
  fetch('assets/chars/hero_hairmap.json').then(r => r.json()).then(j => { ASSET.hairMap = j.cell; done(); }).catch(() => { ASSET.hairMap = null; done(); });
  fetch('assets/chars/hero_roles.json').then(r => r.json()).then(j => { ASSET.heroRoles = j; done(); }).catch(() => { ASSET.heroRoles = {}; done(); });
}
const CHAR_SAT = 1.3;   // how much more saturated the characters are drawn than they were painted (the world stays as muted as painted)
function rimShade(c) {   // form light without an outline: pixels on a sprite's left edge lean warm and light, pixels on its right edge lean cool and dark. Nothing is added, only the edge pixels' colours shift, so thin arms and legs read as round and stand apart from the ground
  const w = c.width, h = c.height, id = c.g.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; d[i] = clamp(Math.round(l + (d[i] - l) * CHAR_SAT), 0, 255); d[i + 1] = clamp(Math.round(l + (d[i + 1] - l) * CHAR_SAT), 0, 255); d[i + 2] = clamp(Math.round(l + (d[i + 2] - l) * CHAR_SAT), 0, 255); }   // richer colour first, then the edge light
  if (FEATURES.rim === false) { c.g.putImageData(id, 0, 0); return c; }   // edge light switched off (settings): only the richer colour
  const o = new Uint8ClampedArray(d), A = (x, y) => x >= 0 && x < w && d[(y * w + x) * 4 + 3] > 8;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; if (d[i + 3] < 8) continue; const left = !A(x - 1, y), right = !A(x + 1, y);
    if (right && !left) { o[i] = d[i] * 0.66 + 30 * 0.34; o[i + 1] = d[i + 1] * 0.66 + 40 * 0.34; o[i + 2] = d[i + 2] * 0.66 + 82 * 0.34; }   // cool shade
    else if (left && !right) { o[i] = d[i] * 0.8 + 255 * 0.2; o[i + 1] = d[i + 1] * 0.8 + 226 * 0.2; o[i + 2] = d[i + 2] * 0.8 + 168 * 0.2; }   // warm light
  }
  c.g.putImageData(new ImageData(o, w, h), 0, 0); return c;
}
function recolorCanvas(c, fn) {
  const id = c.g.getImageData(0, 0, c.width, c.height), d = id.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const o = fn(d[i], d[i + 1], d[i + 2]); d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]; }
  c.g.putImageData(id, 0, 0); return c;
}
const lumOf = (r, g, b) => (0.3 * r + 0.59 * g + 0.11 * b) / 255;
// ---- the hero: pixel-art "rigging" by UV lookup ------------------------------------------------------------------------
// assets/chars/hero_uv.png holds the animation: 8 directions (rows) x 5 frames (0 = idle, 1-4 = walk cycle), cell 32x48, feet end on row 47.
// It is not stored as colours: every pixel holds a coordinate (R = x, G = y) into the skin texture assets/chars/hero_skin.png. Sprites are built by
// looking those coordinates up, so recolouring the skin recolours every frame of every animation. Rebuild everything with tools/make_hero_sheet.py.
const HC = { w: 32, h: 48, frames: 5, ax: 16, ay: 48 };
const FACE_OF_DIR = { d: 0, l: 2, u: 4, r: 6 };   // rows: 0 down, 1 down-left, 2 left, 3 up-left, 4 up, 5 up-right, 6 right, 7 down-right
const faceOf = (dx, dy) => Math.round(((Math.atan2(dy, dx) * 180 / Math.PI - 90 + 360) % 360) / 45) % 8;
const faceIdx = e => (e.face != null && e.faceDir === e.dir) ? e.face : (FACE_OF_DIR[e.dir] || 0);
const HERO = { hair: {}, base: null, data: null, uv: null, uvW: 0, roles: {}, tint: {}, cache: {}, skins: {} };
const heroLum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
function heroInit() {
  const k = mk(64, 64); k.g.drawImage(ASSET.img.hero_skin, 0, 0); HERO.base = k.g.getImageData(0, 0, 64, 64).data;
  const im = ASSET.img.hero_uv, u = mk(im.width, im.height); u.g.drawImage(im, 0, 0); HERO.uv = u.g.getImageData(0, 0, im.width, im.height).data; HERO.uvW = im.width;
  for (const id of HAIR_STYLES) {
    const im = ASSET.img['hair_' + id]; if (!im) continue; const t = mk(im.width, im.height); t.g.drawImage(im, 0, 0); const d = t.g.getImageData(0, 0, im.width, im.height).data, cnt = {};
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const k = d[i] << 16 | d[i + 1] << 8 | d[i + 2]; cnt[k] = (cnt[k] || 0) + 1; }
    const main = +Object.keys(cnt).sort((p, q) => cnt[q] - cnt[p])[0]; HERO.hair[id] = { data: d, w: im.width, main: [main >> 16, main >> 8 & 255, main & 255] };   // main = the style's most used shade: the colour picker recolours around it
  }
  HERO.roles = ASSET.heroRoles || {}; HERO.tint = S.look = cleanLook(S.look); if (!Object.keys(S.look).length) HERO.tint = S.look = cleanLook(randLook()); heroApply();   // (no look picked yet: a random one, so not everyone on the island looks the same)   // the player's look lives in the save (S.look)
}
const heroPix = (role, k) => { const q = HERO.roles[role][k]; return (q[1] * 64 + q[0]) * 4; };
function heroRoleColor(role) { // the role's main colour in the original skin (its first entry): what the colour picker starts at
  const l = HERO.roles[role] || []; if (!l.length) return [128, 128, 128]; const i = heroPix(role, 0); return [HERO.base[i], HERO.base[i + 1], HERO.base[i + 2]];
}
function heroBuild(tint) { // a skin = the original skin with the chosen colour per role; each shade keeps its brightness relation to the role's main colour
  const d = new Uint8ClampedArray(HERO.base);
  for (const role in tint) {
    const l = HERO.roles[role], hex = tint[role]; if (!l || !hex) continue;
    const t = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), rl = Math.max(1, heroLum(heroRoleColor(role)));
    l.forEach((q, k) => { const i = heroPix(role, k), f = heroLum([HERO.base[i], HERO.base[i + 1], HERO.base[i + 2]]) / rl; for (let c = 0; c < 3; c++) d[i + c] = clamp(Math.round(t[c] * f), 0, 255); });
  }
  return d;
}
function heroApply() { HERO.data = heroBuild(HERO.tint); HERO.cache = {}; saveState(); if (typeof UI !== 'undefined' && UI.refreshPortrait) UI.refreshPortrait(); }   // the local player's skin
function heroSprite(face, frame, tint) { // face 0-7 (rows), frame 0 = idle, 1-4 = walk cycle. `tint` is another character's look (their skins are cached by look)
  if (typeof face === 'string') face = FACE_OF_DIR[face] || 0;
  let data = HERO.data, cache = HERO.cache;
  if (tint) {
    const key = JSON.stringify(tint); let sk = HERO.skins[key];
    if (!sk) { if (Object.keys(HERO.skins).length > 48) HERO.skins = {}; sk = HERO.skins[key] = { data: heroBuild(tint), cache: {} }; }
    data = sk.data; cache = sk.cache;
  }
  const key = face * 16 + frame; if (cache[key]) return cache[key];
  const c = mk(HC.w, HC.h), id = c.g.createImageData(HC.w, HC.h), o = id.data;
  for (let y = 0; y < HC.h; y++) for (let x = 0; x < HC.w; x++) {
    const i = ((face * HC.h + y) * HERO.uvW + frame * HC.w + x) * 4; if (!HERO.uv[i + 3]) continue;
    const j = (HERO.uv[i + 1] * 64 + HERO.uv[i]) * 4, k = (y * HC.w + x) * 4; o[k] = data[j]; o[k + 1] = data[j + 1]; o[k + 2] = data[j + 2]; o[k + 3] = data[j + 3];
  }
  const look = tint || HERO.tint, hs = look.hairStyle || HAIR_STYLES[0], hair = hs !== 'none' && HERO.hair[hs], cell = ASSET.hairMap && ASSET.hairMap[face] && ASSET.hairMap[face][frame];
  if (hair && cell != null) {   // hair sits on top of the body, recoloured around its main shade
    const t = look.hair ? [1, 3, 5].map(i => parseInt(look.hair.slice(i, i + 2), 16)) : null, ml = Math.max(1, heroLum(hair.main));
    for (let y = 0; y < HC.h; y++) for (let x = 0; x < HC.w; x++) {
      const i = (y * hair.w + cell * HC.w + x) * 4; if (!hair.data[i + 3]) continue; const k = (y * HC.w + x) * 4, f = heroLum([hair.data[i], hair.data[i + 1], hair.data[i + 2]]) / ml;
      for (let q = 0; q < 3; q++) o[k + q] = t ? clamp(Math.round(t[q] * f), 0, 255) : hair.data[i + q]; o[k + 3] = 255;
    }
  }
  c.g.putImageData(id, 0, 0); rimShade(c); c.ax = HC.ax; c.ay = HC.ay; return cache[key] = c;
}
const LOOK_ROLES = [['hair', 'Hair'], ['eyes', 'Eyes'], ['skin', 'Skin'], ['shirt', 'Shirt'], ['jeans', 'Jeans'], ['boots', 'Boots']];
function cleanLook(l) { const o = {}; if (l && typeof l === 'object') { for (const [r] of LOOK_ROLES) if (typeof l[r] === 'string' && /^#[0-9a-fA-F]{6}$/.test(l[r])) o[r] = PALETTE[r] ? nearestIn(PALETTE[r], l[r].toLowerCase()) : l[r].toLowerCase(); if (l.hairStyle === 'none' || HAIR_STYLES.includes(l.hairStyle)) o.hairStyle = l.hairStyle; } return o; }
const nearestIn = (list, h) => { const c = hexRGB(h); let best = list[0], bd = 1e9; for (const x of list) { const d = hexRGB(x).reduce((a, v, i) => a + (v - c[i]) ** 2, 0); if (d < bd) { bd = d; best = x; } } return best; };   // snap any colour to the closest allowed one
function randLook() { const o = {}; for (const r in PALETTE) o[r] = pick(PALETTE[r]); for (const k in o) if (k !== 'hair' && !(HERO.roles[k] || []).length) delete o[k]; o.hairStyle = Math.random() < 0.85 ? pick(HAIR_STYLES) : 'none'; return o; }   // only the parts this character has   // wandering diggers get a random outfit
