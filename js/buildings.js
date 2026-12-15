'use strict';
// The town's buildings and outdoor pieces (art: tools/src/Mattocks_and_more, Bits_nbobs, Kudos_thrifts, Outdoor_items .aseprite; tools/buildings_export.py).
//   {k:'bldg', v:'matt' | 'bits' | 'thrift'}  Mattocks 'n More (equipment: brushes at the counter, the workbench inside), Bits 'n Bobs (the merchant: buys and sells),
//      Kudo's Thrift (clothes: the wardrobe). Placed in the editor; x, y = the middle of the door at the ground line.
//      You walk in through the door, with no loading: once you are inside, the roof and the front wall fade away and you see the room.
//      Walls are solid all round except the door. The rooms are stand-ins until the real interior art comes.
//   {k:'fence', v:'h' | 'h2' | 'v' | 'vopen' | 'dd' | 'ddopen' | 'du' | 'hgate'}  fence pieces; x, y = the foot of the piece's first post. Placed next to each other in the
//      editor their ends snap together. 'hgate' is a gate: it swings open when someone walks up to it.
//   {k:'sign', v:'one' | 'arrow_l' | 'arrow_r' | 'small' ('two', the old two-sign picture, still shows where it was placed), text}  a signpost stuck in the ground; press at it to read it (the text is set in the editor).
//   Bridges: the decking style 7 ("Bridge") draws a run of decking two tiles deep with the new bridge art (rails and posts), see drawBridges.
const BLDG = {
  // the shopkeeper sells at the desk top left (mark: over his head); the table at the front right is the workbench (spots: other places to use, a rect and where the hand points, in the picture's pixels)
  matt: { n: "Mattocks 'n More", role: 'gear', bench: true, mark: [20, 41], spots: [{ kind: 'bench', rect: [59, 145, 34, 23], mark: [76, 141] }], brick: ['#456a5b', '#64865d', '#304d56'] },   // brick: the inside walls' colours (brick, a lighter brick, mortar), from the front
  // desks: Bits at the front desk (the art's counter) buys your finds; Bob at the back counter sells the lunchbox, thermos and refills (the backpack: Matt, 13 Dec). mark: where the hand points (over each one's head)
  bits: { n: "Bits 'n Bobs", role: 'shop', desks: [{ who: 'Bits', title: 'Bits', tab: 'sell', mark: [73, 123] }, { who: 'Bob', title: 'Bob', tab: 'util', rect: [8, 66, 60, 20], mark: [32, 52] }], brick: ['#414b58', '#535f70', '#2e3846'] },
  thrift: { n: "Kudo's Thrift", role: 'ward', spots: [{ kind: 'phone', rect: [17, 73, 23, 8], mark: [29, 48] }], brick: ['#ad7a69', '#bf8c78', '#76505b'] } };
const BLDG_IMGS = ['dock_planks', 'dock_boat', 'dock_crate', 'dock_mattock', 'dock_brush', 'dock_fire_a', 'dock_fire_b', 'dock_log', 'dock_barrel', 'dock_pot', 'dock_board', 'dock_sitter', 'lamp_l', 'lamp_r', 'lamp_b', 'lamp_f', 'lamp_post', 'well', 'well_shadow', 'matt', 'matt_in', 'matt_neon', 'matt_mA', 'matt_mB', 'matt_letters', 'matt_win', 'matt_parts', 'bits', 'bits_in', 'bits_letters', 'bits_win', 'bits_parts', 'thrift', 'thrift_in', 'thrift_letters', 'thrift_win', 'thrift_lit', 'thrift_parts', 'fence_h', 'fence_h2', 'fence_hgate', 'fence_v', 'fence_vopen', 'fence_dd', 'fence_ddopen', 'fence_du', 'sign_one', 'sign_two', 'sign_arrow_l', 'sign_arrow_r', 'sign_small', 'bridge_deck', 'bridge_rail', 'bridge_post'];
const BL = { meta: null };
const BLDG_V = '1213c';   // (13 Dec) changed when the pictures change: phones holding an hour-old copy load them fresh
const blImg = n => ASSET.img['bl_' + n];
const BACK_H = 26, FRONT_H = 9, WALL_T = 4;   // inside: how tall the back wall shows, how tall the front wall's stump is, how thick the walls are (collision)

function bldgSpr(v) {   // the building from outside, anchored at the middle of its door on the ground line
  const key = 'bl_' + v; if (SPR[key]) return SPR[key]; const im = blImg(v), m = BL.meta && BL.meta.b[v]; if (!im || !m) return null;
  const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = Math.round((m.d0 + m.d1) / 2); c.ay = m.bottom; c.m = m;
  for (const a of m.anim) { c[a] = blImg(v + '_' + a); if (c[a] && m.glowMin) c[a]._gmin = m.glowMin; }   // (glowMin: what counts as a lit pixel on this building's sign: [red at least, average at least])
  if (m.art) {   // drawn inside (Bits 'n Bobs): the inside art, and its front wall cut out to draw in front of you
    const ii = blImg(v + '_in'); c.inside = mk(ii.width, ii.height); c.inside.g.drawImage(ii, 0, 0); c.front = mk(ii.width, ii.height - m.front); c.front.g.drawImage(ii, 0, -m.front);
    c.inside.g.clearRect(0, m.front, ii.width, ii.height - m.front);
    { const d = c.inside.g.getImageData(0, 0, ii.width, ii.height).data; c.inTop = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) { c.inTop = Math.floor((i >> 2) / ii.width); break; } }   // (the top of the room as drawn: its back wall)
    c.inside.g.drawImage(ii, m.d0, m.front, m.d1 - m.d0, ii.height - m.front, m.d0, m.front, m.d1 - m.d0, ii.height - m.front); c.front.g.clearRect(m.d0, 0, m.d1 - m.d0, c.front.height);   // the doorway's floor and threshold stay underfoot: under you, not over your feet
    return SPR[key] = c;
  }
  const w = m.x1 - m.x0, dp = m.rb - m.top;
  c.floor = mk(w, dp); const fl = blImg(v + '_floor');   // the room's floor: the floor art laid edge to edge, the walls' shade along the sides and the back
  if (fl) for (let y = 0; y < dp; y += fl.height) for (let x = 0; x < w; x += fl.width) c.floor.g.drawImage(fl, x, y); else { c.floor.g.fillStyle = '#b9a988'; c.floor.g.fillRect(0, 0, w, dp); }
  const fg = c.floor.g; fg.fillStyle = 'rgba(20,16,30,0.35)'; fg.fillRect(0, 0, w, 5); fg.fillRect(0, 0, 3, dp); fg.fillRect(w - 3, 0, 3, dp); fg.fillStyle = 'rgba(20,16,30,0.18)'; fg.fillRect(3, 5, 3, dp - 5); fg.fillRect(w - 6, 5, 3, dp - 5);
  c.back = mk(w, BACK_H + 3); const bk = (BLDG[v] || {}).brick || ['#8a6a5a', '#9a7a6a', '#5a4038'], bq = c.back.g;   // the inside of the back wall: bricks in the front's colours, under a cap
  bq.fillStyle = bk[2]; bq.fillRect(0, 3, w, BACK_H);
  for (let r = 0; r * 4 < BACK_H; r++) for (let x = -(r & 1) * 4; x < w; x += 8) { bq.fillStyle = hash2(x, r, 41) < 0.2 ? bk[1] : bk[0]; bq.fillRect(x, 3 + r * 4, 7, 3); }
  c.back.g.fillStyle = 'rgba(0,0,0,0.25)'; c.back.g.fillRect(0, BACK_H, w, 3); c.back.g.fillStyle = '#d9d2c0'; c.back.g.fillRect(0, 0, w, 3); c.back.g.fillStyle = 'rgba(0,0,0,0.25)'; c.back.g.fillRect(0, 2, w, 1);
  c.front = mk(w, FRONT_H + 2); c.front.g.drawImage(im, m.x0, m.bottom - FRONT_H + 1, w, FRONT_H, 0, 2, w, FRONT_H);   // the front wall, cut down to a stump, with the doorway open
  c.front.g.fillStyle = '#d9d2c0'; c.front.g.fillRect(0, 0, w, 2); c.front.g.clearRect(m.d0 - m.x0, 0, m.d1 - m.d0, FRONT_H + 2);
  c.sides = mk(w, dp + FRONT_H); const sg = c.sides.g; sg.fillStyle = '#d9d2c0'; sg.fillRect(0, 0, 3, dp + FRONT_H); sg.fillRect(w - 3, 0, 3, dp + FRONT_H); sg.fillStyle = 'rgba(0,0,0,0.3)'; sg.fillRect(2, 0, 1, dp + FRONT_H); sg.fillRect(w - 3, 0, 1, dp + FRONT_H);
  return SPR[key] = c;
}
function counterSpr() {   // a shop counter (a stand-in): a wooden top on a darker front
  if (SPR.bl_counter) return SPR.bl_counter; const c = mk(40, 16), q = c.g;
  q.fillStyle = '#5a3a24'; q.fillRect(0, 5, 40, 11); q.fillStyle = '#9a6a40'; q.fillRect(0, 0, 40, 6); q.fillStyle = '#c08a58'; q.fillRect(0, 0, 40, 1); q.fillStyle = '#3e2818'; q.fillRect(0, 15, 40, 1);
  for (let x = 4; x < 40; x += 9) { q.fillStyle = '#4a2e1c'; q.fillRect(x, 7, 1, 8); }
  c.ax = 20; c.ay = 15; return SPR.bl_counter = c;
}
function keeperSpr(role) {   // the shopkeeper of the old stall, cut out of it
  const key = 'bl_keep_' + role; if (SPR[key]) return SPR[key]; const st = SPR[role], m = st && st.merchant; if (!m) return null;
  const d = m.getContext('2d').getImageData(0, 0, m.width, m.height).data; let x0 = m.width, y0 = m.height, x1 = 0, y1 = 0;
  for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) if (d[(y * m.width + x) * 4 + 3] > 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < x0) return null; const c = mk(x1 - x0 + 1, y1 - y0 + 1); c.g.drawImage(m, -x0, -y0); c.ax = Math.round((x1 - x0) / 2); c.ay = y1 - y0; return SPR[key] = c;
}
function fenceSpr(v) { const key = 'bl_fence_' + v; if (SPR[key]) return SPR[key]; const im = blImg('fence_' + v), f = BL.meta && BL.meta.fence[v]; if (!im || !f) return null; const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = f.a[0]; c.ay = f.a[1]; c.f = f; return SPR[key] = c; }
// ---- the wishing well (10 Dec art, tools/src/Outdoor_items.aseprite): {k:'well'}. Press at it: the island's wishing well (js/well.js)
function wellSpr() { if (SPR.bl_well) return SPR.bl_well; const im = blImg('well'), M = BL.meta && BL.meta.well; if (!im || !M) return null; const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = M.ax; c.ay = M.ay; return SPR.bl_well = c; }
function drawWell(o, cx, cy) {   // its shadow on the ground (under anyone near it), then the well
  const M = BL.meta.well, sh = blImg('well_shadow'); if (sh) G0.drawImage(sh, Math.round(o.x + M.sx - cx), Math.round(o.y + M.sy - cy));
  g.drawImage(o.spr, Math.round(o.x - o.spr.ax - cx), Math.round(o.y - o.spr.ay - cy)); glassGlow(o, 'well', Math.round(o.x - o.spr.ax - cx), Math.round(o.y - o.spr.ay - cy));   // (a little light off the water at night)
}
// (pressing at it: wellUse, js/well.js)
function lampSpr(v) {   // (12 Dec) a lamp post: l / r (the arm and lamp to that side), b (seen from behind), f (from the front); 'post': the direction post (a sign with a lamp on top)
  const key = 'bl_lamp_' + v; if (SPR[key]) return SPR[key]; const im = blImg('lamp_' + v); if (!im) return null; const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); const M = BL.meta && BL.meta.lamp && BL.meta.lamp[v];
  c.ax = M ? M.ax : im.width / 2; c.ay = im.height - 1; c.bulb = M ? M.bulb : [im.width / 2, 4]; return SPR[key] = c;
}
function signSpr(v) { if (v === 'post') return lampSpr('post'); const key = 'bl_sign_' + v; if (SPR[key]) return SPR[key]; const im = blImg('sign_' + v); if (!im) return null; const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); const M = BL.meta && BL.meta.sign && BL.meta.sign[v]; c.ax = M && M.ax != null ? M.ax : Math.round(im.width / 2) - (v === 'two' ? 1 : 0); c.ay = im.height - 1; return SPR[key] = c; }

// ---- putting them in the world (called from addObject in js/world.js) ----
function addBuilding(s, o) {   // o: the building's object, already in W.objs; its walls, its room and what stands in it
  if (o.spr.m.art) return addArtBuilding(s, o);
  const sp = o.spr, m = sp.m, X0 = o.x - sp.ax + m.x0, X1 = o.x - sp.ax + m.x1, dp = m.rb - m.top, Y0 = o.y - dp, Y1 = o.y, D0 = o.x - sp.ax + m.d0, D1 = o.x - sp.ax + m.d1, B = BLDG[s.v] || {};
  Object.assign(o, { X0, X1, Y0, Y1, D0, D1, fade: 1, role: B.role, name: B.n });
  const wall = (x, y, w, h) => W.solids.push({ k: 'bwall', x: 0, y: 0, box: [x, y, w, h], owner: o });
  wall(X0, Y0 - WALL_T, X1 - X0, WALL_T); wall(X0 - 1, Y0 - WALL_T, WALL_T, dp + WALL_T); wall(X1 - WALL_T + 1, Y0 - WALL_T, WALL_T, dp + WALL_T); wall(X0, Y1 - WALL_T, D0 - X0, WALL_T); wall(D1, Y1 - WALL_T, X1 - D1, WALL_T);
  W.objs.push({ k: 'bldgin', owner: o, x: X0, y: Y0, sy: Y0 - 0.5, spr: sp.floor, nosel: true }, { k: 'bldgfront', owner: o, x: X0, y: Y1, sy: Y1 + 0.5, spr: sp.front, nosel: true });
  const cx = Math.round(B.bench ? X0 + (X1 - X0) * 0.66 : (X0 + X1) / 2), cy = Y0 + 22;   // the counter, with the shopkeeper behind it
  const keep = keeperSpr(B.role); if (keep) W.objs.push({ k: 'bkeeper', owner: o, x: cx, y: cy - 7, spr: keep, nosel: true });
  const ctr = { k: 'bcounter', owner: o, x: cx, y: cy, spr: counterSpr(), box: [-20, -6, 40, 6], nosel: true }; W.objs.push(ctr); W.solids.push(ctr); o.counter = ctr;
  if (B.bench && SPR.bench) { const b = { k: 'bench', spr: SPR.bench, x: Math.round(X0 + 26), y: Y0 + 30, nosel: true, inside: o }; const sd = SOLIDS.bench; b.box = sd[0]; b.ia = sd[1]; W.objs.push(b); W.solids.push(b); }
}
function addArtBuilding(s, o) {   // a building with its inside drawn: walls and furniture from its solid boxes, the counter where the art has it
  const sp = o.spr, m = sp.m, B = BLDG[s.v] || {}, ox = o.x - sp.ax, oy = o.y - sp.ay;
  Object.assign(o, { X0: ox + m.x0, X1: ox + m.x1, Y0: oy + m.top, Y1: o.y, Yin: oy + (sp.inTop || m.top) + 6, fade: 1, role: B.role, name: B.n });   // (Yin: inside reaches up to the back wall, wherever its colliders let you stand)
  for (const [x, y, w, h] of m.solid) W.solids.push({ k: 'bwall', x: 0, y: 0, box: [ox + x, oy + y, w, h], owner: o });
  W.objs.push({ k: 'bldgin', owner: o, x: ox, y: oy, sy: oy + (sp.inTop || 0) - 0.5, spr: sp.inside, nosel: true },   // (under anyone in the room, right up to its back wall)
     { k: 'bldgfront', owner: o, x: ox, y: oy + m.front, sy: o.y + 0.5, spr: sp.front, nosel: true, art: true });
  const pa = blImg(s.v + '_parts'); if (pa && m.parts) o.parts = m.parts.filter(p => p[2] < (m.x1 - m.x0) * 0.7).map(p => ({ k: 'bpart', owner: o, x: ox + p[0], y: oy + p[1] + p[3], spr: pa, pr: p, nosel: true, out: !!(p[6] && m.outside && m.outside.includes(p[6])) }));   // the room's pieces: which ones stand up is worked out once its colliders are known (bldgPartsDepth)
  const [cx, cy, cw, ch] = m.counter; o.counter = { k: 'bcounter', owner: o, x: ox + cx + cw / 2, y: oy + cy + ch, rect: [ox + cx, oy + cy, cw, ch], nosel: true }; W.objs.push(o.counter);
  (B.desks || []).forEach((d, k) => {   // a shop with more than one shopkeeper: the first desk is the art's counter, the others have their own rect
    const c = k ? { k: 'bcounter', owner: o, x: ox + d.rect[0] + d.rect[2] / 2, y: oy + d.rect[1] + d.rect[3], rect: [ox + d.rect[0], oy + d.rect[1], d.rect[2], d.rect[3]], nosel: true } : o.counter;
    c.desk = d; c.mark = [ox + d.mark[0], oy + d.mark[1]]; if (k) W.objs.push(c);
  });
  if (B.mark) o.counter.mark = [ox + B.mark[0], oy + B.mark[1]];
  for (const d of B.spots || []) W.objs.push({ k: 'bcounter', owner: o, kind: d.kind, x: ox + d.rect[0] + d.rect[2] / 2, y: oy + d.rect[1] + d.rect[3], rect: [ox + d.rect[0], oy + d.rect[1], d.rect[2], d.rect[3]], mark: [ox + d.mark[0], oy + d.mark[1]], nosel: true });   // (drawn in the room's art: the Mattocks workbench)
  if (m.standin) {   // a mock room (Mattocks 'n More): the counter, the shopkeeper and the workbench are the game's own stand-ins until the art has them
    const ctr = o.counter, keep = keeperSpr(B.role); ctr.spr = counterSpr(); ctr.box = [-Math.round(cw / 2), -6, cw, 6]; W.solids.push(ctr);
    if (keep) W.objs.push({ k: 'bkeeper', owner: o, x: ctr.x, y: ctr.y - 7, spr: keep, nosel: true });
    if (B.bench && SPR.bench) { const b = { k: 'bench', spr: SPR.bench, x: Math.round(o.X0 + 24), y: o.Y0 + 30, nosel: true, inside: o }; const sd = SOLIDS.bench; b.box = sd[0]; b.ia = sd[1]; W.objs.push(b); W.solids.push(b); }
  }
}
const PART_UP = { matt: [40, 80, 4] };   // (12 Dec) pieces drawn a little earlier than their collider's foot, so you stand in front of them: [left of x, below y (in the art), px]. Mattocks' furnace: you were drawn behind it right beside it
function bldgPartsDepth(o) {   // which pieces of the room stand up, and how they are drawn in order with you (in the art's own layer order where they tie)
  //  - a piece mostly over colliders (a mannequin, the till, a shelf): drawn by the foot of the collider under each of its columns (an L-shaped desk: each arm by its own foot)
  //  - a piece lying inside one of those (the thermoses on a shelf): drawn with it, just after it
  //  - a small piece on its own (a pot plant): drawn by its own bottom edge
  //  - anything else (rugs, the floor): stays flat in the room picture, under you
  const bx0 = o.x - o.spr.ax, by0 = o.y - o.spr.ay, wall = (o.X1 - o.X0) * 0.6;
  const S = W.solids.filter(q => q.inst === o).map(q => [q.x + q.box[0], q.y + q.box[1], q.box[2], q.box[3]]).filter(r => r[2] < wall && r[3] < (o.Y1 - o.Y0) * 0.6);   // (not the walls)
  const rect = p => [bx0 + p.pr[0], by0 + p.pr[1], p.pr[2], p.pr[3]], ov = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
  const stand = [], lifted = [], lift = (p, r, sy, c0, c1) => { if (PART_UP[o.v] && r[0] - bx0 < PART_UP[o.v][0] && r[1] - by0 > PART_UP[o.v][1]) sy -= PART_UP[o.v][2]; W.objs.push(Object.assign({}, p, { c0, c1, sy })); lifted.push([r, sy]); };   // (lifted: every piece drawn in order with you, with where it sorts)
  o.parts.forEach((p, n) => {
    const r = rect(p), A = r[2] * r[3], under = S.filter(c => ov(r, c) > 0); let cov = 0; for (const c of under) cov += ov(r, c);
    if (under.length && cov > 0.3 * A) {   // standing: slice it into runs of columns with the same foot
      let x = 0; while (x < r[2]) { const f = cx => { let ft = -1; for (const c of under) if (r[0] + cx >= c[0] && r[0] + cx < c[0] + c[2]) ft = Math.max(ft, c[1] + c[3]); return ft; }, ft = f(x); let e = x + 1; while (e < r[2] && f(e) === ft) e++;
        const foot = ft > 0 ? ft : Math.max(...under.map(c => c[1] + c[3])); lift(p, r, foot - 0.5 + n * 1e-4, x, e); x = e; }
      stand.push([r, Math.max(...under.map(c => c[1] + c[3]))]); return;
    }
    const host = stand.find(([q]) => ov(r, q) > 0.6 * A); if (host) { lift(p, r, host[1] - 0.5 + n * 1e-4, 0, r[2]); return; }   // (layers above a standing piece come after it in the file)
    let over = -1; for (const [q, sy] of lifted) if (ov(r, q) > 0) over = Math.max(over, sy);   // (a piece above one already drawn in order with you, in the file: it must stay above it, like the lamp in front of the Bits keeper's face)
    if (A >= 500 && !p.pr[5]) { if (over > 0) lift(p, r, over + 1e-3 + n * 1e-4, 0, r[2]); return; }   // (a moving piece isn't in the room picture: it is always drawn on its own)
    { let sy = Math.max(r[1] + r[3] - 1, over + 1e-3); for (const [q, ft] of stand) if (ov(r, q) > 0) sy = Math.max(sy, ft - 0.5);   // (a small thing on or against a standing one that comes after it in the file, like the arrow on its stand: drawn after it)
      lift(p, r, sy + n * 1e-4, 0, r[2]); }
  });
}
function addFence(s, o) {   // its rails are solid along the line from post to post (a gate's only while it is shut)
  const f = o.spr.f, ax = f.a[0], ay = f.a[1], dx = f.b[0] - ax, dy = f.b[1] - ay, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 3));
  o.sy = o.y + Math.max(0, dy) * 0.5; if (s.v === 'hgate') { o.gate = true; o.open = 0; }
  for (let i = 0; i <= n; i++) W.solids.push({ k: 'fencebit', x: o.x, y: o.y, box: [Math.round(dx * i / n) - 2, Math.round(dy * i / n) - 3, 4, 3], owner: o });
}

// ---- each frame ----
let BLDG_OUT = 1;   // 1 outdoors, 0 inside a building (fades between): the sky hides indoors
function bldgTick(dt) {   // inside a building: its roof and front wall fade; a gate opens for anyone close by
  if (!ME) return; BLDG_OUT = 1;
  for (const o of W.objs) {
    if (o.k === 'bldg') { const inn = bldgHas(o, ME.x, ME.y); o.fade = clamp(o.fade + (inn ? -1 : 1) * dt * 5, 0, 1); BLDG_OUT = Math.min(BLDG_OUT, o.fade);
      if (o.parts && o.parts.some(p => p.pr[5])) {   // who is in the shop: someone walking in starts its "someone's here" animation (Bob peeking out)
        const now = performance.now() / 1000, who = [ME, ...(typeof NPCS !== 'undefined' ? NPCS : [])].filter(p => p && bldgHas(o, p.x, p.y)), was = o.inside || new Set(), is = new Set(who);
        if (who.some(p => !was.has(p)) && (!o.peek || now - o.peek > bobPeekLen() + 0.3)) o.peek = now; o.inside = is;   // (not while he's already looking: he'd snap back and start again)
        const pl = o.plant === undefined ? (o.plant = o.parts.find(p => p.pr[6] === 'plant') || null) : o.plant;   // brushing past the pot plant: it sways (like the bushes outside, dig.js), at most every 1.6 s
        if (pl) { const px = o.x - o.spr.ax + pl.pr[0] + pl.pr[2] / 2, py = o.y - o.spr.ay + pl.pr[1] + pl.pr[3];
          const near = new Set(who.filter(p => Math.hypot(p.x - px, (p.y - py) * 1.2) < 13)), was2 = o.plantNear || new Set();   // (you, while you walk by it; someone else, as they step up to it)
          if ([...near].some(p => p === ME ? ME.moving : !was2.has(p)) && (!o.brush || now - o.brush > 1.6)) { o.brush = now; if (near.has(ME)) sfx('rustle'); } o.plantNear = near; } } }
    else if (o.gate) { const cx = o.x + 18, near = [ME, ...(typeof NPCS !== 'undefined' ? NPCS : [])].some(p => p && Math.abs(p.x - cx) < 30 && Math.abs(p.y - o.y) < 22); o.open = clamp(o.open + (near ? 1 : -1) * dt * 4, 0, 1); }
  }
}
// The 'S of the neon sign, like a failing tube: it holds steady (mostly lit, for a long while; now and then dark for a bit),
// and between those it stutters: a quick run of on-off blinks, sometimes a weak buzz of very fast ones, then it settles, usually back on.
const NEON_CFG = { on: [1, 4], off: [0.6, 3.5], offOdds: 0.3, blinks: [3, 9], blink: [0.03, 0.14], buzzOdds: 0.25, buzz: [0.015, 0.035] };
const NEON = { seq: [], t: 0 };   // seq: what is left of the plan, [lit, seconds] steps
function neonPlan() {   // the next steady spell, with the stutter that leads into it
  const r = (a, b) => a + Math.random() * (b - a), C = NEON_CFG, buzz = Math.random() < C.buzzOdds, n = Math.round(r(C.blinks[0], C.blinks[1])), lit = Math.random() > C.offOdds;
  let st = Math.random() < 0.5;
  for (let i = 0; i < n * (buzz ? 2 : 1); i++) { NEON.seq.push([st, buzz ? r(C.buzz[0], C.buzz[1]) : r(C.blink[0], C.blink[1]) * (Math.random() < 0.2 ? 2.5 : 1)]); st = !st; }
  if (Math.random() < 0.35) NEON.seq.push([!lit, r(0.15, 0.5)], [lit, r(0.03, 0.08)], [!lit, r(0.05, 0.2)]);   // (a last catch before it settles)
  NEON.seq.push([lit, lit ? r(C.on[0], C.on[1]) : r(C.off[0], C.off[1])]);
}
function BL_NEON(now) {
  if (NEON.last == null) { NEON.last = now; NEON.seq.push([true, 1.5 + Math.random() * 4]); }
  NEON.t += Math.max(0, Math.min(0.1, now - NEON.last)); NEON.last = now;
  while (NEON.seq.length && NEON.t >= NEON.seq[0][1]) { NEON.t -= NEON.seq[0][1]; NEON.seq.shift(); if (!NEON.seq.length) neonPlan(); }
  if (!NEON.seq.length) neonPlan(); return NEON.seq[0][0];
}
// Neon glow: the lit tubes (the sign's bright yellows) blurred into a soft halo, added on top of the wall around them. Brighter as night falls.
const GLOW_CFG = { r: 5, passes: 3, day: 0.28, night: 0.45, min: 200,   // r: px the halo spreads; min: how bright a pixel must be to count as lit tube
  wideR: 26, wide: 0.28,    // the light it throws on the wall around it: how far (px, about 3x this in all), how strong next to the halo
  pool: 1.1, poolW: 1.4, poolH: 34, halo: 0.55 };   // halo: how strong the tight glow right around the tubes is   // the pool of light on the ground under the sign: how strong, how wide (x the sign's width), how deep (px)
const gmin = im => im._gmin || [GLOW_CFG.min, GLOW_CFG.min - 40];
function glowSpr(im, wide) {
  if (!im) return null; const key = wide ? '_glowW' : '_glow'; if (im[key]) return im[key]; const RR = wide ? GLOW_CFG.wideR : GLOW_CFG.r, P = RR * (GLOW_CFG.passes + 1),   /* (12 Dec: room for the whole blur: at 2x it was cut off in straight lines round the lamps) */ w = im.width + 2 * P, h = im.height + 2 * P, c = mk(w, h); c.g.drawImage(im, P, P);
  const d = c.g.getImageData(0, 0, w, h), a = d.data, R = new Float32Array(w * h), G = new Float32Array(w * h), B = new Float32Array(w * h), A = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) { const p = i * 4; if (a[p + 3] > 0 && (a[p] + a[p + 1] + a[p + 2]) / 3 >= gmin(im)[1] && a[p] >= gmin(im)[0]) { R[i] = a[p]; G[i] = a[p + 1]; B[i] = a[p + 2] * 0.8; A[i] = 1; } }
  const blur = (X, tmp) => { const r = RR;   // box blur, across then down
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w + r; x++) { if (x + r < w && x + r >= 0) s += X[y * w + x + r]; if (x - r - 1 >= 0 && x - r - 1 < w) s -= X[y * w + x - r - 1]; if (x >= 0 && x < w) tmp[y * w + x] = s / (2 * r + 1); } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h + r; y++) { if (y + r < h && y + r >= 0) s += tmp[(y + r) * w + x]; if (y - r - 1 >= 0 && y - r - 1 < h) s -= tmp[(y - r - 1) * w + x]; if (y >= 0 && y < h) X[y * w + x] = s / (2 * r + 1); } } };
  const tmp = new Float32Array(w * h); for (let k = 0; k < GLOW_CFG.passes; k++) for (const X of [R, G, B, A]) blur(X, tmp);
  let mx = 0; for (let i = 0; i < w * h; i++) mx = Math.max(mx, A[i]);
  for (let i = 0; i < w * h; i++) { const p = i * 4, f = Math.min(1, A[i] / (mx || 1) * (wide ? 1 : 1.6)), q = A[i] > 1e-4 ? 1 / A[i] : 0; a[p] = R[i] * q; a[p + 1] = G[i] * q; a[p + 2] = B[i] * q; a[p + 3] = Math.round(255 * f); }   // the light's own colour, fading out from the tube
  c.g.putImageData(d, 0, 0); c.pad = P; return im[key] = c;
}
const GLQ = { c: document.createElement('canvas') }; GLQ.g = GLQ.c.getContext('2d');   // (the glow layer: glowFlush)
const PLQ = { c: document.createElement('canvas') }; PLQ.g = PLQ.c.getContext('2d');   // (the sign's pool of light, with people cut out: glowFlush)
function tintOf(s, col) { const k = '_tint' + col; if (s[k]) return s[k]; const c = mk(s.width, s.height); c.g.drawImage(s, 0, 0); c.g.globalCompositeOperation = 'source-in'; c.g.fillStyle = `rgb(${col})`; c.g.fillRect(0, 0, s.width, s.height); return s[k] = c; }   // a sprite's shape in one colour
const GLOWQ = [];   // this frame's neon, drawn after the time of day's tint (glowFlush, from entEnd in js/light.js), so at night it still shines
// (12 Dec) Glass lit from within at night: shop windows, the windows in the doors, the trophy case's cups, the well's water. Each lights up warm, with a halo and
// (windows) a pool of light on the ground, like the neon signs. Boxes in each picture's own pixels: [x, y, w, h]
const GLASS = {
  bldg_thrift: { col: [255, 200, 130], pool: 1, r: [[12, 143, 29, 18], [76, 143, 23, 18], [54, 147, 9, 15]] },
  bldg_bits: { col: [255, 214, 150], pool: 1, r: [[48, 143, 45, 19], [22, 145, 11, 7], [22, 153, 11, 7], [22, 162, 11, 8]] },
  bldg_matt: { col: [255, 200, 130], pool: 1, r: [[66, 133, 33, 30], [25, 150, 13, 25], [41, 150, 13, 25]] },
  board_lead: { col: [255, 220, 140], k: 0.7, pool: 1, poolK: 0.5, r: [[4, 8, 20, 14]] },   /* (15 Dec) a smaller pool of light out front than the shops' */
  well: { col: [170, 220, 255], k: 0.35, r: [[14, 36, 27, 7]] } };
function lampGlow(o, cx, cy) {   // a lamp at night: its glass lit, a halo and a pool of light on the ground under it, like the neon signs
  const sp = o.spr; if (!sp || !sp.bulb) return; const key = 'lamp_' + (o.k === 'sign' ? 'post' : o.v); const lb = lampBulb(sp); if (o.frames) o.frames.forEach(f => f.bulb = sp.bulb);
  if (!GLASS[key]) { const [bx, by] = sp.bulb; GLASS[key] = { col: [255, 214, 140], k: 1.15, r: [[Math.round(bx) - 5, Math.round(by) - 5, 11, 11]], lamp: true }; }
  glassGlow(o, key, Math.round(o.x - sp.ax - cx), Math.round(o.y - sp.ay - cy));
  { const nb = Math.max(DAY_LIT * 1.5, 1 - (typeof SUN === 'number' ? SUN : 1)); if (lb) GLOWQ.push(['lit', lb, Math.round(o.x - sp.ax - cx), Math.round(o.y - sp.ay - cy), nb * g.globalAlpha]); }   /* (15 Dec) the bulb itself, bright */
  const nt = Math.max(DAY_LIT, 1 - (typeof SUN === 'number' ? SUN : 1)), lit = lampLit(sp); if (lit && nt > 0.05) GLOWQ.push(['lit', lit, Math.round(o.x - sp.ax - cx), Math.round(o.y - sp.ay - cy), nt * 0.7 * g.globalAlpha]);   // (14 Dec) and the post itself lit from its lamp: brightest at the top, fading down to its foot (it stood dark against its own light)
}
function lampBulb(sp) {   /* (15 Dec) the lamp's yellow glass (the art's own bulb pixels), bright; and the light's centre moved onto it (it was guessed, and sat on the shade) */
  if (sp._bulbM !== undefined) return sp._bulbM; try {
    const w = sp.width, h = sp.height, c = mk(w, h); c.g.drawImage(sp, 0, 0); const id = c.g.getImageData(0, 0, w, h), d = id.data; let n = 0, sx = 0, sy = 0;
    for (let i = 0; i < d.length; i += 4) { const yel = d[i + 3] > 200 && d[i] > 200 && d[i + 1] > 170 && d[i] - d[i + 2] > 60; if (yel) { const p = i >> 2; n++; sx += p % w; sy += (p / w) | 0; d[i] = 255; d[i + 1] = 236; d[i + 2] = 170; d[i + 3] = 255; } else d[i + 3] = 0; }
    if (!n) return sp._bulbM = null; c.g.putImageData(id, 0, 0); sp.bulb = [sx / n + 0.5, sy / n + 0.5]; return sp._bulbM = c; } catch (e) { return sp._bulbM = null; }
}
function lampLit(sp) {   // the lamp post's own pixels in the lamp's warm light, strongest at the bulb and fading down the post (once a sprite)
  if (sp._lit !== undefined) return sp._lit; try {
    const w = sp.width, h = sp.height, c = mk(w, h); c.g.drawImage(sp, 0, 0); const id = c.g.getImageData(0, 0, w, h), d = id.data, by = sp.bulb[1], bx = sp.bulb[0], span = Math.max(8, h - by);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i + 3] < 10) { d[i + 3] = 0; continue; }
      const dy = y - by, near = Math.hypot(x - bx, Math.min(0, dy)) < 4 && dy < 3, f = dy <= 2 ? 1 : Math.pow(clamp(1 - (dy - 2) / span, 0, 1), 1.6), l = (d[i] + d[i + 1] + d[i + 2]) / 765;
      const k = near ? 0 : (0.18 + 0.7 * l) * f; d[i] = 255 * k; d[i + 1] = 190 * k; d[i + 2] = 120 * k; d[i + 3] = 255; }   // (the bulb has its own glow; the post's side towards it lit warm)
    c.g.putImageData(id, 0, 0); return sp._lit = c; } catch (e) { return sp._lit = null; }
}
function glassMask(sp, key) {   // the glass pixels, coloured by the light behind them (the art's own shading kept)
  const G = GLASS[key]; if (!G) return null; const kk = '_glass'; if (sp[kk]) return sp[kk];
  const c = mk(sp.width, sp.height); c.g.drawImage(sp, 0, 0); const id = c.g.getImageData(0, 0, sp.width, sp.height), d = id.data, out = c.g.createImageData(sp.width, sp.height), o = out.data;
  if (sp.win && sp.win.width === sp.width) {   // (13 Dec) the art's own 'Window lighting' layer: exactly the glass that lights up, lit by the art's shading under it
    const mc = mk(sp.width, sp.height); mc.g.drawImage(sp.win, 0, 0); const md = mc.g.getImageData(0, 0, sp.width, sp.height).data, seen = new Uint8Array(sp.width * sp.height), boxes = [];
    for (let i = 0; i < seen.length; i++) { if (!md[i * 4 + 3] || d[i * 4 + 3] < 10) continue; const l = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765, f = 0.5 + 0.5 * l;
      o[i * 4] = G.col[0] * f; o[i * 4 + 1] = G.col[1] * f; o[i * 4 + 2] = G.col[2] * f; o[i * 4 + 3] = 255; }
    for (let i = 0; i < seen.length; i++) { if (seen[i] || !md[i * 4 + 3]) continue; const st = [i]; seen[i] = 1; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;   // each pane: for its pool of light on the ground
      while (st.length) { const j = st.pop(), x = j % sp.width, y = (j / sp.width) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (const n of [j - 1, j + 1, j - sp.width, j + sp.width]) if (n >= 0 && n < seen.length && !seen[n] && md[n * 4 + 3] && Math.abs((n % sp.width) - x) <= 1) { seen[n] = 1; st.push(n); } }
      boxes.push([x0, y0, x1 - x0 + 1, y1 - y0 + 1]); }
    c._r = boxes; c.g.clearRect(0, 0, sp.width, sp.height); c.g.putImageData(out, 0, 0); c._gmin = [0, 0]; return sp[kk] = c;
  }
  for (const [x0, y0, w, h] of G.r) for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { if (x < 0 || y < 0 || x >= sp.width || y >= sp.height) continue; const i = (y * sp.width + x) * 4; if (d[i + 3] < 200) continue; const l = (d[i] + d[i + 1] + d[i + 2]) / 765;
    if (l < 0.22) continue; o[i] = G.col[0] * (0.45 + 0.55 * l); o[i + 1] = G.col[1] * (0.45 + 0.55 * l); o[i + 2] = G.col[2] * (0.45 + 0.55 * l); o[i + 3] = 255; }   // (the dark frames stay dark)
  c.g.clearRect(0, 0, sp.width, sp.height); c.g.putImageData(out, 0, 0); c._gmin = [0, 0]; return sp[kk] = c;
}
const DAY_LIT = 0.2;   /* (15 Dec) windows and lamps keep a little of their light by day */
function glassGlow(o, key, bx, by) {   // at night only (it fades in through dusk)
  const G = GLASS[key], night = Math.max(DAY_LIT, clamp((1 - (typeof SUN === 'number' ? SUN : 1)) * 1.3 - 0.15, 0, 1)); if (!G || night < 0.02 || !o.spr) return;
  const m = glassMask(o.spr, key); if (!m) return; const k = night * (G.k || 1), a0 = g.globalAlpha;
  GLOWQ.push(['glass', m, bx, by, k * 0.2 * a0]); drawGlow(m, bx, by, k * 0.5);   /* (12 Dec: softer, it was a bit much) */
  if (G.lamp && GLOW_CFG.pool > 0) GLOWQ.push(['pool', bx + o.spr.bulb[0], by + o.spr.ay - 6, 20, k * 0.6, G.col.join(','), 1]);   // (round: a whole ellipse, not cut off at the top like a sign's)   // (a lamp: a round pool at its foot, under the light)
  if (G.pool && GLOW_CFG.pool > 0) for (const [x, , w] of (m._r || G.r)) if (w > 14) GLOWQ.push(['pool', bx + x + w / 2, by + o.spr.ay, w * 0.75, k * 0.55 * (G.poolK || 1), G.col.join(',')]);   // (the big windows throw light on the ground out front)
}
function drawGlow(im, bx, by, k) { if (im && k > 0) GLOWQ.push([im, bx, by, k * g.globalAlpha]); }
function litBox(im) {   // where a sign piece's lit tubes are, and how much of them (for the pool of light below)
  if (im._lb) return im._lb; const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); const a = c.g.getImageData(0, 0, im.width, im.height).data; let x0 = 1e9, x1 = -1, n = 0; const C = [0, 0, 0];
  for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 0 && a[i] >= gmin(im)[0] && (a[i] + a[i + 1] + a[i + 2]) / 3 >= gmin(im)[1]) { const x = (i >> 2) % im.width; x0 = Math.min(x0, x); x1 = Math.max(x1, x); n++; C[0] += a[i]; C[1] += a[i + 1]; C[2] += a[i + 2]; }
  const m = Math.max(1, ...C) / 255; return im._lb = { x0, x1, n, col: C.map(v => Math.round(v / m)).join(',') };   // (col: the light's colour, at full brightness)
}
function glowFronts(folk) {   // (12 Dec) what can stand in front of a glow, as drawn this frame: people, and the boards, signs, lamps, the well and trees (the task board was lit from Bits 'n Bobs behind it)
  const out = folk.map(e => e._last), cx = Math.round(cam.x), cy = Math.round(cam.y);
  for (const o of W.objs) if (o.spr && (o.k === 'board' || o.k === 'sign' || o.k === 'lamp' || o.k === 'well' || o.k === 'tree' || o.k === 'tip')) { const x = Math.round(o.x - (o.spr.ax | 0) - cx), y = Math.round(o.y - (o.spr.ay | 0) - cy); if (x < VW && y < VH && x + o.spr.width > 0 && y + o.spr.height > 0) out.push([o.spr, x, y]); }
  return out;
}
// (14 Dec) the glow layers are drawn at art resolution (one layer pixel per art pixel, a pixel of margin all round), then laid over the frame scaled up, slid by
// the camera's fractional offset: a sixteenth of the pixels to clear, fill and blend on a phone (they were each a full-screen pass at night in town: 21 fps)
function lowLayer(L, T) { const K = T.a, w = Math.ceil(g.canvas.width / K) + 2, h = Math.ceil(g.canvas.height / K) + 2; if (L.c.width !== w || L.c.height !== h) { L.c.width = w; L.c.height = h; }
  L.g.setTransform(1, 0, 0, 1, 0, 0); L.g.globalCompositeOperation = 'source-over'; L.g.globalAlpha = 1; L.g.clearRect(0, 0, w, h); L.g.setTransform(1, 0, 0, 1, 1, 1); L.g.imageSmoothingEnabled = false; return L.g; }
function lowBlit(L, T, smooth) { const K = T.a; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; const s0 = g.imageSmoothingEnabled; g.imageSmoothingEnabled = !!smooth; g.drawImage(L.c, T.e - K, T.f - K, L.c.width * K, L.c.height * K); g.imageSmoothingEnabled = s0; g.setTransform(T); }
function glowFlush() {
  if (!GLOWQ.length) return; const night = 1 - (typeof SUN === 'number' ? SUN : 1), op = g.globalCompositeOperation, a0 = g.globalAlpha; g.globalCompositeOperation = 'lighter';
  const T0 = g.getTransform(), L = GLQ.c;   // (12 Dec) the glow is drawn on its own layer first, so people standing in front of what glows can be cut out of it
  const lg = lowLayer(GLQ, T0); lg.globalCompositeOperation = 'lighter';
  for (const q of GLOWQ) if (q[0] === 'glass') { lg.globalAlpha = Math.min(1, q[4]); lg.drawImage(q[1], q[2], q[3]); }   // lit glass (glassGlow)
  const pools = GLOWQ.filter(q => q[0] === 'pool');
  if (pools.length) {   // the light on the ground in front: a soft warm ellipse, brightest under the sign. (12 Dec) Drawn on its own layer with the people cut out of it,
    // then each person standing in it is lit all over by how strong it is at their feet: it used to light just the part of you over the ellipse, flat on the ground
    const T = g.getTransform(), pg = lowLayer(PLQ, T);
    for (const [, x, y, w, k, col, round] of pools) { const h = GLOW_CFG.poolH; pg.globalAlpha = Math.min(1, k); pg.save(); if (!round) { pg.beginPath(); pg.rect(x - w - 2, y, 2 * w + 4, 2 * h); pg.clip(); } pg.translate(x, round ? y : y + h * 0.35); pg.scale(w / h, round ? 0.6 : 1);
      const rg = pg.createRadialGradient(0, 0, 0, 0, 0, h); rg.addColorStop(0, `rgba(${col},0.5)`); rg.addColorStop(0.5, `rgba(${col},0.22)`); rg.addColorStop(1, `rgba(${col},0)`); pg.fillStyle = rg; pg.fillRect(-h, -h, 2 * h, 2 * h); pg.restore(); }
    pg.globalAlpha = 1; const folk = [typeof ME !== 'undefined' ? ME : null, ...(typeof NPCS !== 'undefined' ? NPCS : [])].filter(e => e && e._last);
    pg.globalCompositeOperation = 'destination-out'; for (const [sp, sx, sy] of glowFronts(folk)) pg.drawImage(sp, sx, sy); pg.globalCompositeOperation = 'source-over';
    lowBlit(PLQ, T, true);
    for (const e of folk) { const [sp, sx, sy] = e._last, fx = sx + (sp.ax != null ? sp.ax : sp.width / 2), fy = sy + sp.height - 2; let a = 0, col = null;
      for (const [, x, y, w, k, c] of pools) { const h = GLOW_CFG.poolH; if (fy < y || fy > y + 2 * h) continue; const d = Math.hypot((fx - x) / w, (fy - y - h * 0.35) / h); if (d < 1) { const v = Math.min(1, k) * 0.5 * (1 - d) ** 1.2; if (v > a) { a = v; col = c; } } }
      if (a > 0.01 && typeof warmOf === 'function') { g.globalAlpha = a * 0.55; g.drawImage(tintOf(sp, col), sx, sy); } }
  }
  for (const [im, bx, by, k] of GLOWQ) { if (im === 'pool' || im === 'glass' || im === 'lit' || im === 'rfl') continue; const gw = glowSpr(im, true); if (gw) { lg.globalAlpha = k * GLOW_CFG.wide; lg.drawImage(gw, bx - gw.pad, by - gw.pad); }   // the wide light on the wall ...
    const gl = glowSpr(im); if (!gl) continue; lg.globalAlpha = k * GLOW_CFG.halo; lg.drawImage(gl, bx - gl.pad, by - gl.pad); if (night > 0.05) { lg.globalAlpha = k * night * 0.15; lg.drawImage(gl.tube || (gl.tube = tubeOf(im)), bx, by); } }
  { const src = GLOWQ.filter(q => q[0] !== 'pool' && q[0] !== 'lit' && q[0] !== 'rfl').map(q => q[0] === 'glass' ? [q[1], q[2], q[3]] : q), folk = [typeof ME !== 'undefined' ? ME : null, ...(typeof NPCS !== 'undefined' ? NPCS : [])].filter(e => e && e._last);
    lg.globalAlpha = 1; lg.globalCompositeOperation = 'destination-out';
    for (const [sp, sx, sy] of glowFronts(folk)) { const foot = sy + sp.height;   // someone or something in front of a thing that glows (its foot nearer than the glow's): the glow doesn't go over it
      if (src.some(([im, bx, by]) => sx < bx + im.width && sx + sp.width > bx && sy < by + im.height && foot >= by + im.height - 3)) lg.drawImage(sp, sx, sy); }
    { const lits = GLOWQ.filter(q => q[0] === 'lit'); if (lits.length) {   // (14 Dec) a lamp post lit by its own lamp: added after the cut-outs above (which took the post itself out), then only people standing in front of it are cut out of it
      lg.globalCompositeOperation = 'lighter'; for (const q of lits) { lg.globalAlpha = Math.min(1, q[4]); lg.drawImage(q[1], q[2], q[3]); }
      lg.globalAlpha = 1; lg.globalCompositeOperation = 'destination-out'; const fr = [typeof ME !== 'undefined' ? ME : null, ...(typeof NPCS !== 'undefined' ? NPCS : [])].filter(e => e && e._last).map(e => e._last);
      for (const [sp, sx, sy] of fr) if (lits.some(([, im, bx, by]) => sx < bx + im.width && sx + sp.width > bx && sy < by + im.height && sy + sp.height >= by + im.height - 1)) lg.drawImage(sp, sx, sy);
      lg.globalCompositeOperation = 'lighter'; } }
    { const rf = GLOWQ.filter(q => q[0] === 'rfl'); if (rf.length) {   /* (15 Dec) people's reflections in lit windows: taken out of the glow over the glass, so they show as a dim shape against it */
      lg.globalCompositeOperation = 'destination-out'; for (const q of rf) { lg.globalAlpha = Math.min(1, q[4]); lg.drawImage(q[1], q[2], q[3]); } lg.globalAlpha = 1; lg.globalCompositeOperation = 'lighter'; } }
    g.globalCompositeOperation = 'lighter'; lowBlit(GLQ, T0, false); }   // (the bright halo; and at night the tubes themselves, back up to full brightness)
  g.globalAlpha = a0; g.globalCompositeOperation = op; GLOWQ.length = 0;
}
function tubeOf(im) { const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); const d = c.g.getImageData(0, 0, im.width, im.height), a = d.data; for (let i = 0; i < a.length; i += 4) if (a[i] < gmin(im)[0]) a[i + 3] = 0; c.g.putImageData(d, 0, 0); return c; }
// The rooms' animations (frames side by side in the parts atlas, tools/buildings_export.py 'moving'), each on its own clock so they never line up:
//  Bits 'n Bobs. bits: the shopkeeper looks about, bored, a new way every few seconds; steam: the coffee steams now and then; bob: peeks round the lamp when someone walks in (bldgTick)
//  Mattocks 'n More. furnace and smoke: the furnace puffs, the smoke rises from its pipe outside, always, together; lamp: steady, then now and then it flickers;
//  matt: stands, and in spurts runs his idle, bobs up and down, or looks about
const ROOM_FR = 0.2;   // seconds a frame (the files' 200 ms)
const SMOKE_FADE = 1.6, ROOM_A = {};   // Mattocks' smoke: seconds it takes to thin out after a burst; ROOM_A: a part's see-through-ness this frame (set by roomFrame)
const BOB_PEEK = { step: 0.08, hold: 0.55 };   // Bob: seconds a frame out and back, and how long he looks
const bobPeekLen = () => 6 * BOB_PEEK.step + BOB_PEEK.hold;
function roomQ(st, now, pick) {   // a queue of [frame, seconds]: the next spurt when it runs out
  while (!st.q.length || now >= st.t + st.q[0][1]) { if (st.q.length) { st.t += st.q[0][1]; st.q.shift(); } if (!st.q.length) { st.q = pick(); st.t = now; } }
  return st.q[0][0];
}
function roomFrame(b, key, now) {
  const A = b.an || (b.an = {}), r = (a, z) => a + Math.random() * (z - a), F = ROOM_FR;
  if (key === 'bits') return roomQ(A.bits || (A.bits = { q: [], t: now, f: 0 }), now, () => {   // his head turns through every pose between (0 to 3 is one way round to the other), quickly, and he holds where he ends up
    const st = A.bits, q = []; let to; do to = Math.floor(Math.random() * 4); while (to === st.f);
    for (let f = st.f; f !== to;) { f += to > f ? 1 : -1; q.push([f, 0.09]); }
    q[q.length - 1][1] = Math.random() < 0.3 ? r(2.5, 5) : r(0.7, 2.2); st.f = to; return q; });
  if (key === 'steam') return roomQ(A.steam || (A.steam = { q: [[4, r(1, 5)]], t: now }), now, () => [[0, F], [1, F], [2, F], [3, F], [4, r(3, 8)]]);   // frame 4: no steam (made in the export); a puff every few seconds
  if (key === 'bob') { if (!b.peek) return 0; const t = now - b.peek, S = BOB_PEEK.step, k = Math.floor(t / S), hold = 3 * S + BOB_PEEK.hold; if (k < 3) return k + 1; if (t < hold) return 3; const back = Math.floor((t - hold) / S); return back < 3 ? 2 - back : 0; }   // a quick look round the lamp at whoever came in, and straight back: he doesn't want you to see his face
  if (key === 'furnace' || key === 'smoke') { const st = A.burn || (A.burn = { q: [], t: now }), f = roomQ(st, now, () => {   // in bursts: a few puffs, then the last smoke drifts on and fades away (SMOKE_FADE), then a pause of 2-5 s (the furnace still, the smoke gone: frame 5, made in the export)
      const q = [], n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) q.push([k, F]); q.push([-2, SMOKE_FADE], [-1, r(2, 5)]); return q; });
    if (f === -2) { if (key === 'furnace') return 0; const t = now - st.t; ROOM_A.smoke = Math.max(0, 1 - t / SMOKE_FADE); return Math.floor(t / (F * 1.6)) % 5; }   // (the smoke keeps curling, slower, as it thins out)
    return f >= 0 ? f : key === 'smoke' ? 5 : 0; }
  if (key === 'lamp') return roomQ(A.lamp || (A.lamp = { q: [], t: now }), now, () => {   // lit (frame 1) a while; then a flicker: a few quick frames, 100 ms each, sometimes all the way out
    const q = [[0, r(2.5, 9)]], n = 2 + Math.floor(Math.random() * 6); for (let i = 0; i < n; i++) q.push([1 + Math.floor(Math.random() * 4), 0.1], [0, Math.random() < 0.4 ? 0.1 : 0.2]); return q; });
  if (key === 'matt') return roomQ(A.matt || (A.matt = { q: [], t: now, f: 0 }), now, () => {   // like Bits: through every frame between to a new one, quickly, and he holds there
    const st = A.matt, q = []; let to; do to = Math.floor(Math.random() * 5); while (to === st.f);
    for (let f = st.f; f !== to;) { f += to > f ? 1 : -1; q.push([f, 0.12]); }
    q[q.length - 1][1] = Math.random() < 0.3 ? r(2.5, 5) : r(0.8, 2.5); st.f = to; return q; });
  // Kudo's Thrift: the two clocks tick, a step a second (the clock round its 8, the cat clock's 4 there and back); the owner loops his 2 frames and the one on the bench
  // his 4, at 200 ms; the pot plant is still until someone brushes past it (bldgTick), then sways, like the bushes outside
  if (key === 'clock') return Math.floor(now) % 8;
  if (key === 'cat' || key === 'cateyes') { const k = Math.floor(now * (key === 'cat' ? 2 : 1)) % 6; return k < 4 ? k : 6 - k; }   // (the tail two steps a second, the eyes one: half as fast)
  if (key === 'gum') return Math.floor(now / 0.3) % 2;   // (the owner's 2 frames, 300 ms each: a slower bob)
  if (key === 'sitter') return Math.floor(now / F) % 4;   // (the bench sitter's 4, 200 ms each)
  if (key === 'plant') { if (!b.brush) return 0; const k = Math.floor((now - b.brush) / 0.15), seq = [1, 2, 1, 0, 1, 0]; return k < seq.length ? seq[k] : 0; }
  return 0;
}
function drawBldg(o, cx, cy, now) {
  const s = o.spr, bx = Math.round(o.x - (s.ax || 0) - cx), by = Math.round(o.y - (s.ay || 0) - cy);
  if (o.k === 'bldgin' && o.owner.spr.m.art) { if (o.owner.fade < 1) g.drawImage(s, bx, by); return; }
  if (o.k === 'bpart') { if (o.owner.fade < 1 || o.out) { const p = o.pr, w = o.c1 - o.c0; ROOM_A[p[6]] = 1; const fr = p[5] ? roomFrame(o.owner, p[6], now) : 0, al = ROOM_A[p[6]], a0 = g.globalAlpha; g.globalAlpha = a0 * al; g.drawImage(s, p[4] + fr * (p[2] + 1) + o.c0, 0, w, p[3], Math.round(o.owner.x - o.owner.spr.ax + p[0] + o.c0 - cx), Math.round(o.owner.y - o.owner.spr.ay + p[1] - cy), w, p[3]); g.globalAlpha = a0; } return; }   // (a standing piece of the room, drawn over its own place in the room picture)   // (o.out: a piece outside the walls, like the smoke from Mattocks' pipe: seen from the street too)
  if (o.k === 'bldgfront' && o.art) { const f = o.owner.fade; if (f < 1) { g.globalAlpha = 1 - f; g.drawImage(s, bx, by); g.globalAlpha = 1; } return; }   // fades in as the outside fades out (it is drawn over the outside's bottom edge)
  if (o.k === 'bldgin') { const b = o.owner, bs = b.spr; if (b.fade >= 1) return; g.drawImage(bs.floor, bx, by); g.drawImage(bs.back, bx, by - BACK_H - 3); g.drawImage(bs.sides, bx, by); return; }
  if (o.k === 'bldgfront') { if (o.owner.fade >= 1) return; g.drawImage(s, Math.round(o.x - cx), Math.round(o.y - cy) - FRONT_H - 1); return; }
  if (o.k === 'bkeeper') { const up = Math.sin(now * 1.6 + o.x) > 0.55 ? 1 : 0; g.drawImage(s, bx, by - up); return; }
  const lit = s.neon && BL_NEON(now), mf = s.mA && (now % 1.6 < 0.35 ? s.mA : s.mB);   // the sign's mattock: a moment up, then down, and it rests down a while
  const k = s.letters ? (GLOW_CFG.day + (GLOW_CFG.night - GLOW_CFG.day) * (1 - (typeof SUN === 'number' ? SUN : 1))) * (s.m.glowK || 1) : 0, on = s.letters ? [s.letters, lit && s.neon, mf].filter(Boolean) : [];
  if (on.length) {   // the pool of light on the ground out front: it stays while you are inside (you can still see the street)
    let x0 = 1e9, x1 = -1, n = 0; for (const im of on) { const b = litBox(im); x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1); n += b.n; }   // as wide as the lit sign, as bright as how much of it is lit
    const L = litBox(s.letters).n || 1; if (x1 > 0 && GLOW_CFG.pool > 0) GLOWQ.push(['pool', bx + (x0 + x1) / 2, Math.round(o.y - cy), (x1 - x0) * GLOW_CFG.poolW / 2, k * GLOW_CFG.pool * (n / (L * 1.6)) * (0.3 + 0.7 * (1 - (typeof SUN === 'number' ? SUN : 1))), litBox(s.letters).col]);   // (by day the sun drowns most of it)
  }
  if (o.fade <= 0.01) return; if (o.fade < 1) g.globalAlpha = o.fade;
  g.drawImage(s, bx, by);
  if (s.lit) { const nk = Math.max(DAY_LIT, clamp((1 - (typeof SUN === 'number' ? SUN : 1)) * 1.3 - 0.15, 0, 1)); if (nk > 0.01) { const a1 = g.globalAlpha; g.globalAlpha = a1 * nk; g.drawImage(s.lit, bx, by); g.globalAlpha = a1; } }   // (13 Dec) at night, as the windows light up: the awning's shadow on them fades away (same fade as glassGlow)
  if (lit) g.drawImage(s.neon, bx, by); if (mf) g.drawImage(mf, bx, by);
  glassGlow(o, 'bldg_' + o.v, bx, by);
  try { windowShine(o, s, bx, by); } catch (e) { }
  for (const im of on) drawGlow(im, bx, by, k);   // the sign's halo and the light on its wall: gone with the outside when you are in
  g.globalAlpha = 1;
}
function drawFence(o, cx, cy) {
  const s = o.spr, bx = Math.round(o.x - s.ax - cx), by = Math.round(o.y - s.ay - cy);
  if (o.lift) {   // a zone gate lifting away (js/gates.js): a shiver, then up and out of sight
    const t = clamp((performance.now() / 1000 - o.lift) / GATE_LIFT, 0, 1); if (t >= 1) return; const sh = t < 0.2 ? Math.round(Math.sin(t * 120)) : 0, u = clamp((t - 0.2) / 0.8, 0, 1), up = Math.round(u * u * 30);
    const a0 = g.globalAlpha; g.globalAlpha = a0 * (1 - u * u); g.drawImage(s, bx + sh, by - up); g.globalAlpha = a0; return;
  }
  if (o.gate && o.open > 0.02) { const k = 1 - 0.8 * o.open, w = Math.max(1, Math.round(s.width * k)); g.drawImage(s, 0, 0, s.ax + 4, s.height, bx, by, s.ax + 4, s.height); g.drawImage(s, s.ax + 4, 0, s.width - s.ax - 4, s.height, bx + s.ax + 4, by - Math.round(o.open * 3), Math.max(1, w - s.ax - 4), s.height); return; }   // swung open: the leaf turns away from you (a stand-in until there is art for it)
  g.drawImage(s, bx, by);
}
function bldgTargets(px, py, consider) {   // called from findTarget: the counter inside a shop, signs
  for (const o of W.objs) {
    if (o.k === 'bcounter' && !bldgHas(o.owner, px, py)) continue;   // (only from inside the shop: never through its wall from the street)
    if (o.k === 'bcounter' && o.rect) { const [x, y, w, h] = o.rect, d = Math.hypot(Math.max(x - px, 0, px - x - w), Math.max(y - py, 0, py - y - h - 3)); if (d < 14) consider(o.kind || o.owner.role, o.owner, o.x, o.y - 10, d, 30, -14, { desk: o.desk, mark: o.mark || [x + w / 2, y - 4] }); }   // (art buildings: anywhere close to the counter)
    else if (o.k === 'bcounter') { const dx = Math.abs(o.x - px), dy = py - o.y; if (dx < 24 && dy > -1 && dy < 24) consider(o.owner.role, o.owner, o.x, o.y - 6, dy + dx * 0.3, 30, -14); }
    else if (o.k === 'well') { const d = footD(o.x - 24, o.y - 16, o.x + 24, o.y + 2, px, py); if (d < 18) consider('well', o, o.x, o.y - 10, d, 30, -10); }   // (13 Dec: from any side)
    else if (o.k === 'sign' && sameLv(o)) { const fy = footY(o), d = footD(o.x - 8, fy - 6, o.x + 8, fy + 2, px, py); if (d < 16) consider('sign', o, o.x, fy - 8, d, 26, -10); }   // (13 Dec: from any side)
  }
}
function signRead(o) { const t = (o.src && o.src.text || '').trim(), g = !t && typeof gateSign === 'function' ? (gateSign(o) || signDir(o)) : null; UI.note('Sign', t || g || '(nothing written on it yet)'); sfx('pop'); }
function bldgHas(o, x, y) { return x > o.X0 && x < o.X1 && y > (o.Yback != null ? o.Yback - 1 : o.Yin != null ? Math.min(o.Yin, o.Y0 - 2) : o.Y0 - 2) && y < o.Y1 - (o.spr.m.art ? 3 : -1.5); }   // is this spot inside building o (the same test that fades its roof)
function bldgIn(x, y) { for (const o of W.objs) if (o.k === 'bldg' && o.X0 !== undefined && bldgHas(o, x, y)) return o; return null; }   // the building a spot is inside, or null outdoors
function tagSeen(o) { return o === ME || !ME || typeof W === 'undefined' || bldgIn(o.x, o.y) === bldgIn(ME.x, ME.y); }   // a name, level, chat line or emote shows only if you are on the same side of a wall: both outdoors, or both in the same building
function bldgAt(x, y) { for (const o of W.objs) if (o.k === 'bldg' && x > o.X0 - 4 && x < o.X1 + 4 && y > o.Y0 - 12 && y < o.Y1 + 2) return o; return null; }   // (no digging in a building, or right against its walls)
function bldgFor(role) { return W.objs.find(o => o.k === 'bldg' && o.role === role); }   // (the walkthrough points at the shop that sells what it needs)

// ---- bridges: a run of decking style 7, two tiles deep, west to east ----
function drawBridges(c) {
  const dk = blImg('bridge_deck'), rl = blImg('bridge_rail'), pst = blImg('bridge_post'), M = BL.meta && BL.meta.bridge; if (!dk || !M) return;
  for (let ty = 0; ty < MH - 1; ty++) for (let tx = 0; tx < MW; tx++) {
    if (DECK[ty * MW + tx] !== 7 || (tx > 0 && DECK[ty * MW + tx - 1] === 7) || (ty > 0 && DECK[(ty - 1) * MW + tx] === 7)) continue;   // the west end of a run's top row
    let n = 0; while (tx + n < MW && DECK[ty * MW + tx + n] === 7) n++; const x = tx * TS, y = ty * TS, w = n * TS;
    slice3(c.g, dk, 0, dk.height, x, y, w, 10);   // the deck
    slice3(c.g, rl, 0, 16, x + M.rail[0], y + M.rail[1], w - 2 * M.rail[0], 12);   // the far rail and its posts (the near ones stand in front of you: bridgeObjs)
    posts(c.g, pst, 0, 21, x + M.post[0], y + M.post[1], w - 2 * M.post[0]);
  }
}
function slice3(q, im, sy, sh, x, y, w, e) {   // a picture stretched to width w by repeating its middle; its ends (e px) kept
  if (w <= 2 * e) { q.drawImage(im, 0, sy, im.width, sh, x, y, w, sh); return; }
  q.drawImage(im, 0, sy, e, sh, x, y, e, sh); q.drawImage(im, im.width - e, sy, e, sh, x + w - e, y, e, sh); const mw = im.width - 2 * e;
  for (let p = e; p < w - e; p += mw) { const k = Math.min(mw, w - e - p); q.drawImage(im, e, sy, k, sh, x + p, y, k, sh); }
}
function posts(q, im, sy, sh, x, y, w) {   // the two end posts, and others between them about 13 px apart
  q.drawImage(im, 0, sy, 3, sh, x, y, 3, sh); q.drawImage(im, im.width - 3, sy, 3, sh, x + w - 3, y, 3, sh); const n = Math.max(1, Math.round((w - 6) / 13));
  for (let i = 1; i < n; i++) q.drawImage(im, 11, sy, 2, sh, x + Math.round(i * (w - 2) / n), y, 2, sh);
}
const BRIDGE = { near: 23, far: 4, lift: 5, ramp: 12 };   // (10 Dec) how far down the deck your feet can go (was 29: they poked out under the near rail); how much further down the far rail's box reaches (you walked a little too far north); how far the deck stands above the ground; over how many px at each end you walk up onto it
const BRIDGES = [];
function bridgeLift(x, y) {   // how far up you stand on a bridge: its full height in the middle, rising over its first and last BRIDGE.ramp px (its end steps in the art)
  for (const b of BRIDGES) if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) return Math.round(BRIDGE.lift * clamp(Math.min(x - b.x0, b.x1 - x) / BRIDGE.ramp, 0, 1));
  return 0;
}
function bridgeObjs() {   // the near rail of each bridge: drawn in order with you, so on the bridge you are behind it
  BRIDGES.length = 0;
  const rl = blImg('bridge_rail'), pst = blImg('bridge_post'), M = BL.meta && BL.meta.bridge; if (!rl || !M) return;
  for (let ty = 0; ty < MH - 1; ty++) for (let tx = 0; tx < MW; tx++) {
    if (DECK[ty * MW + tx] !== 7 || (tx > 0 && DECK[ty * MW + tx - 1] === 7) || (ty > 0 && DECK[(ty - 1) * MW + tx] === 7)) continue;
    let n = 0; while (tx + n < MW && DECK[ty * MW + tx + n] === 7) n++; const w = n * TS, x = tx * TS, y = ty * TS;
    const c = mk(w + 8, 30); slice3(c.g, rl, 16, rl.height - 16, M.rail[0] + 4, 0, w - 2 * M.rail[0], 12); posts(c.g, pst, 21, pst.height - 21, M.post[0] + 4, M.post[1] + 21 - (M.rail[1] + 16), w - 2 * M.post[0]);
    c.ax = 4; c.ay = 0; W.objs.push({ k: 'bridgerail', x, y: y + M.rail[1] + 16, sy: y + 2 * TS - 1, spr: c, nosel: true });
    W.solids.push({ k: 'bridge', x: 0, y: 0, box: [x, y - 8, w, 10 + BRIDGE.far] }, { k: 'bridge', x: 0, y: 0, box: [x, y + BRIDGE.near, w, 2 * TS + 5 - BRIDGE.near] });   // (the near rail's box starts BRIDGE.near px down the deck: your feet stay behind the rail)
    const rf = mk(w + 8, 2 * TS + 34), dk = blImg('bridge_deck');   /* (15 Dec) the whole bridge as one picture, for its reflection in the water (js/reflect.js) */
    if (dk) slice3(rf.g, dk, 0, dk.height, 4, 22, w, 10); slice3(rf.g, rl, 0, 16, 4 + M.rail[0], 22 + M.rail[1], w - 2 * M.rail[0], 12); posts(rf.g, pst, 0, 21, 4 + M.post[0], 22 + M.post[1], w - 2 * M.post[0]); rf.g.drawImage(c, 0, 22 + M.rail[1] + 16);
    BRIDGES.push({ x0: x, x1: x + w, y0: y - 2, y1: y + 2 * TS, rf, rx: x - 4, ry: y - 22 });   // its two rails are solid: you can only get on and off at its ends
  }
}

// ---- the dock and its campsite (13 Dec; art: tools/src/Dock.aseprite, tools/dock_export.py). Each piece is its own thing on the map ('dockpiece', v: which),
// placed by the point on the ground under it, so it can be moved on its own in the editor. 'up': how far it sits above that point (the mattock and brush on the crate's lid,
// the one sitting on the bench): drawn that much higher, sorted by the ground point, so it's drawn over what it sits on. The dock itself is flat: you walk on it (DECK 8)
const DOCK_META = {"planks":[23,84,127,37],"boat":[33,60,59,21],"crate":[144,67,13,20],"mattock":[147,68,9,9],"brush":[157,84,8,8],"fire_a":[218,75,35,32],"fire_b":[218,75,35,32],"bench":[203,65,53,16],"board":[264,47,21,48],"sitter":[224,48,12,29],"barrel":[251,144,11,14],"pot":[260,97,14,13]};   // where each piece sits in the art (tools/dock_export.py also writes it to bldg.json): here in the code, so a phone holding an older bldg.json still has it
const DOCK_PIECES = { planks: { flat: 1, n: 'Dock' }, boat: { n: 'Rowboat' }, crate: { box: [-6, -4, 12, 4], n: 'Crate (map)' }, mattock: { up: 12, n: 'Mattock on the crate' }, brush: { up: 11, n: 'Brush on the crate' },
  fire: { box: [-8, -6, 16, 6], n: 'Campfire' }, bench: { box: [-25, -5, 50, 5], n: 'Log bench' }, board: { box: [-8, -3, 16, 3], n: 'DIG sign' }, sitter: { up: 3, n: 'Sitting by the fire' }, barrel: { box: [-5, -4, 10, 4], n: 'Barrel' }, pot: { box: [-4, -2, 8, 2], n: 'Pot by the fire' } };
let DOCK_CELLS = [];
function dockReset() { for (const i of DOCK_CELLS) if (DECK[i] === 8) DECK[i] = 0; DOCK_CELLS = []; }   // (the dock's walkable cells, cleared before the map's things are built again)
function dockSpr(n) { const key = 'bl_dock_' + n; if (SPR[key]) return SPR[key]; const im = blImg('dock_' + (n === 'fire' ? 'fire_a' : n === 'bench' ? 'log' : n)); if (!im) return null; const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = Math.floor(im.width / 2); c.ay = im.height - 1 + ((DOCK_PIECES[n] || {}).up || 0); return SPR[key] = c; }
function dockPiece(s) {
  const n = s.v, P = DOCK_PIECES[n], sp = dockSpr(n); if (!P || !sp) return;
  const o = { k: 'dprop', v: n, x: s.x, y: s.y, spr: sp, src: s };
  if (P.flat) {   // the dock: under everything that stands, walked on (drawn with the water: dockOver, once the objects are all in)
    setTimeout(() => { if (W.theme !== 'museum') dockOver(WATER.over); }, 0);
    o.sy = -1e6; const x0 = s.x - sp.ax, y0 = s.y - sp.ay;
    for (let ty = Math.floor(y0 / TS); ty <= Math.floor((y0 + sp.height - 8) / TS); ty++) for (let tx = Math.floor(x0 / TS); tx <= Math.floor((x0 + sp.width - 1) / TS); tx++) { const i = ty * MW + tx, mcy = (ty + 0.5) * TS; if ((mcy < y0 + 2 || mcy > y0 + sp.height - 8) && GRID[i] <= 1) continue;   /* (13 Dec: a water tile only half under the planks stays water: you can't stand on the sea beside it) */ if (tx >= 0 && ty >= 0 && tx < MW && ty < MH && (!DECK[i] || DECK[i] === 7)) { DECK[i] = 8;   /* (a 7 under it: left by a draft saved while the dock's cells were mistaken for a bridge) */ DOCK_CELLS.push(i); } }
  }
  if (n === 'fire') { const b = dockSpr('fire_b') || (() => { const im = blImg('dock_fire_b'); if (!im) return null; const c = mk(im.width, im.height); c.g.drawImage(im, 0, 0); c.ax = sp.ax; c.ay = sp.ay; return SPR.bl_dock_fire_b = c; })(); o.frames = b ? [sp, b] : [sp]; o.ph = 0; sp.bulb = [sp.width / 2 - 3, 12]; }   // (flickers: js/game.js)
  if (P.box) { o.box = P.box; W.solids.push({ k: 'dprop', x: o.x, y: o.y, box: P.box }); }   // (13 Dec: the pieces' boxes stop you now; edit them in the Collisions tool as 'dockpiece:<piece>')
  if (P.flat) dockWalls(o);
  W.objs.push(o);
}
const DOCK_WL = { planks: 34, boat: 19 };   /* (14 Dec: the boat rides higher, it looked half sunk) */   // (13 Dec) the water line on the dock's posts and the boat's hull, in rows of their pictures: below it they're under water
function dockSub(sp, wl) {   // the picture with what's under the water line seen through the water (dark, bluish, see-through), like you when you wade
  if (sp._sub) return sp._sub; const c = mk(sp.width, sp.height); c.g.drawImage(sp, 0, 0, sp.width, wl, 0, 0, sp.width, wl);
  c.g.globalAlpha = 0.4; c.g.drawImage(waterTint(sp), 0, wl, sp.width, sp.height - wl, 0, wl, sp.width, sp.height - wl); c.ax = sp.ax; c.ay = sp.ay; return sp._sub = c;
}
function dockRipple(sp, wl, x, y, now) {   // the water line where it meets the posts or the hull: a light line and a dark one under it, rippling (as on your legs)
  const runs = bodyRuns(sp, wl), wob = Math.round(Math.sin(now * 5 + x * 0.1) * 0.8); if (!runs) return;
  for (const [a, b] of runs) { const x0 = x + a - 1 - (wob > 0 ? 1 : 0), w = b - a + 3 + (wob > 0 ? 2 : 0); g.fillStyle = 'rgba(228,246,252,0.75)'; g.fillRect(x0, y + wl, w, 1); g.fillStyle = 'rgba(30,76,110,0.5)'; g.fillRect(x0 + 1, y + wl + 1, Math.max(1, w - 2), 1); }
}
function dockWalls(o) {   // (13 Dec) the dock's edges over water are solid, so you can't step off it into the sea; open where it meets land (or another deck)
  const sp = o.spr, x0 = Math.round(o.x - sp.ax), y0 = Math.round(o.y - sp.ay), x1 = x0 + sp.width, top = y0 + 4, bot = y0 + sp.height - 10, T = 6;
  const wet = (x, y) => { const tx = Math.floor(x / TS), ty = Math.floor(y / TS); if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return false; const i = ty * MW + tx, v = GRID[i]; return (v <= 1 || v === 6) && (!DECK[i] || DECK[i] === 8); };
  const add = (bx, by, bw, bh) => W.solids.push({ k: 'dprop', x: o.x, y: o.y, box: [bx - o.x, by - o.y, bw, bh] });
  for (let x = x0; x < x1; x += 8) { const w = Math.min(8, x1 - x); if (wet(x + w / 2, top - 8)) add(x, top - T, w, T); if (wet(x + w / 2, bot + 8)) add(x, bot, w, T); }   // the long sides
  for (let y = top; y < bot; y += 8) { const h = Math.min(8, bot - y); if (wet(x0 - 6, y + h / 2)) add(x0 - T, y, T, h); if (wet(x1 + 6, y + h / 2)) add(x1, y, T, h); }   // the ends
}
function dockOver(c) {   // the dock's planks in the water's top layer, slid in under what is already there (the bank's grass, the piers), only over water tiles
  const L = W.objs.filter(o => o.k === 'dprop' && o.v === 'planks'), key = L.map(o => o.x + ',' + o.y).join(';'); if (!c || !L.length || WATER.dockKey === key) return; WATER.dockKey = key;
  for (const o of L) { const sp = o.spr, x0 = Math.round(o.x - sp.ax), y0 = Math.round(o.y - sp.ay), t = mk(sp.width, sp.height), m = mk(sp.width, sp.height); m.g.fillStyle = '#000';   // (m: the water tiles under it)
    for (let ty = Math.floor(y0 / TS); ty <= Math.floor((y0 + sp.height) / TS); ty++) for (let tx = Math.floor(x0 / TS); tx <= Math.floor((x0 + sp.width) / TS); tx++) {
      if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue; const v = GRID[ty * MW + tx]; if (v <= 1 || v === 6) m.g.fillRect(tx * TS - x0, ty * TS - y0, TS, TS); }
    t.g.drawImage(dockSub(sp, DOCK_WL.planks), 0, 0); t.g.globalCompositeOperation = 'destination-in'; t.g.drawImage(m, 0, 0);
    c.g.globalCompositeOperation = 'destination-over'; c.g.drawImage(t, x0, y0); c.g.globalCompositeOperation = 'source-over'; }
}
function dockFromGroups(list) {   // (13 Dec) the first dock went on the map as two groups ('dockpier', 'dockcamp'): split into pieces, each where it was
  const out = []; for (const s of list) {
    if (s.k !== 'dockpier' && s.k !== 'dockcamp') { out.push(s); continue; }
    const M = DOCK_META; for (const n of (s.k === 'dockpier' ? ['planks', 'boat'] : ['crate', 'mattock', 'brush', 'fire', 'bench', 'board', 'sitter'])) {
      const r = M[n === 'fire' ? 'fire_a' : n]; if (!r) continue; let x = s.x + r[0] + Math.floor(r[2] / 2), y = s.y + r[1] + r[3] - 1;
      if (n === 'brush') { const c = M.crate; x = s.x + c[0] + c[2] - 4; y = s.y + c[1] + 9; }
      y += (DOCK_PIECES[n].up || 0); out.push({ k: 'dockpiece', v: n, x, y });
    }
  } return out;
}

// (14 Dec) Window glass by day: now and then a soft shine slides across the panes (two slanted bands). Only on the glass pixels (the art's 'win' layer); gone at night, when the windows light up instead.
const WSH = { c: null };
function winWhite(s) {   // the glass as plain white, and where it reaches down to
  if (s._winW !== undefined) return s._winW; const c = mk(s.width, s.height); c.g.drawImage(s.win, 0, 0); const id = c.g.getImageData(0, 0, s.width, s.height), d = id.data; let y0 = 1e9, y1 = -1;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0) { d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = 255; const y = ((i / 4) / s.width) | 0; y0 = Math.min(y0, y); y1 = Math.max(y1, y); } else d[i + 3] = 0;
  c.g.putImageData(id, 0, 0); c.y0 = y0; c.y1 = y1; return s._winW = y1 >= 0 ? c : null;
}
function windowShine(o, s, bx, by) {
  const day = typeof SUN === 'number' ? SUN : 1; if (!s.win || !s.win.width || (o.fade != null && o.fade < 0.99)) return;   /* (15 Dec) the reflections day and night; the shine by day only */
  const m = winWhite(s); if (!m) return; const W = s.width, H = s.height, now = performance.now() / 1000;
  if (!WSH.c || WSH.c.width < W || WSH.c.height < H) WSH.c = mk(Math.max(W, WSH.c ? WSH.c.width : 0), Math.max(H, WSH.c ? WSH.c.height : 0));
  const t = WSH.c.g; t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'source-over'; t.globalAlpha = 1; t.clearRect(0, 0, W, H); let any = false;
  if (typeof LORD !== 'undefined' && LORD) {   /* (15 Dec) people standing out front show faintly in the glass: as far behind it as they stand in front, so further up the wall the further back they are */
    let n = 0; for (const p of LORD) { if (!p || (p !== ME && p.k !== 'npc') || !p._last || (p.lv | 0) > 0) continue; const d = p.y - o.y; if (d < 0 || d > 90) continue;
      let [im, ix, iy, lcx, lcy, lx, ly] = p._last; if (lcx != null) { ix += lcx - (o.x - s.ax - bx) + (p.x - lx); iy += lcy - (o.y - s.ay - by) + (p.y - ly); }   /* (15 Dec) moved on to where they and the camera are this frame: it lagged a frame behind and jittered as you walked */ if (!im || ix + im.width < bx || ix > bx + W) continue;
      const f = clamp(1 - d / 90, 0, 1), sc = 1 + d / 22;   /* (15 Dec) further from the glass: fainter and softer (drawn small and blown back up, smoothed) */
      t.globalAlpha = 0.25 + 0.75 * f * f; if (sc < 1.3) t.drawImage(im, Math.round(ix - bx), Math.round(iy - by - d));
      else { const bw = Math.max(1, Math.round(im.width / sc)), bh = Math.max(1, Math.round(im.height / sc)); if (!WSH.b || WSH.b.width < im.width || WSH.b.height < im.height) WSH.b = mk(Math.max(64, im.width), Math.max(64, im.height));
        const q = WSH.b.g; q.clearRect(0, 0, WSH.b.width, WSH.b.height); q.imageSmoothingEnabled = true; q.drawImage(im, 0, 0, bw, bh); t.imageSmoothingEnabled = true; t.drawImage(WSH.b, 0, 0, bw, bh, Math.round(ix - bx), Math.round(iy - by - d), im.width, im.height); t.imageSmoothingEnabled = false; }
      t.globalAlpha = 1; n++; }
    if (n) { t.globalCompositeOperation = 'destination-in'; t.drawImage(m, 0, 0); t.globalCompositeOperation = 'source-atop'; t.fillStyle = day < 0.5 ? `rgba(30,26,40,${(0.5 - day) * 1.2})` : 'rgba(120,150,170,0.3)'; t.fillRect(0, 0, W, H); t.globalCompositeOperation = 'source-over';   /* (at night a darker shape against the lit glass) */
      const a0 = g.globalAlpha; g.globalAlpha = a0 * 0.55; g.drawImage(WSH.c, 0, 0, W, H, bx, by, W, H); g.globalAlpha = a0;
      if (day < 0.5) { const rc = s._rfc && s._rfc.width === W && s._rfc.height === H ? s._rfc : (s._rfc = mk(W, H)); rc.g.clearRect(0, 0, W, H); rc.g.drawImage(WSH.c, 0, 0, W, H, 0, 0, W, H);   /* (15 Dec: one per building, reused: a new canvas every frame ran iPhones out of canvas memory) */ GLOWQ.push(['rfl', rc, bx, by, (0.5 - day) * 1.4]); }
      t.clearRect(0, 0, W, H); } }
  const per = 11, ph = WSH.ph != null ? WSH.ph : ((now + hash2(o.x | 0, o.y | 0, 77) * per) % per) / per;   // every 11 s or so, out of step from house to house
  if (ph < 0.3 && day >= 0.3) { const span = m.y1 - m.y0 + 2, pos = -span + (ph / 0.3) * (W + span * 2);   // the shine crossing, slanted
    const band = (x, w, a) => { t.fillStyle = `rgba(255,255,255,${a})`; t.beginPath(); t.moveTo(x, m.y0); t.lineTo(x + w, m.y0); t.lineTo(x + w - span, m.y1 + 1); t.lineTo(x - span, m.y1 + 1); t.closePath(); t.fill(); };
    band(Math.round(pos), 5, 0.9); band(Math.round(pos) + 8, 2, 0.7); any = true; }
  if (!any) return;
  t.globalCompositeOperation = 'destination-in'; t.drawImage(m, 0, 0); t.globalCompositeOperation = 'source-over';
  const a0 = g.globalAlpha; g.globalAlpha = a0 * 0.08 * clamp((day - 0.3) * 2, 0, 1); g.drawImage(WSH.c, 0, 0, W, H, bx, by, W, H); g.globalAlpha = a0;
}
