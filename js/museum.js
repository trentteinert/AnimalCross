'use strict';
// ---- inside the museum: the plaques on the display cases and the curator ---------------------------------------------------------------
// Basic for now (made from the journal's painted pieces and the usual frames); a custom look comes later.

let GAME_ID_OF_ART = null;
function caseFinds(o) {   // the finds a museum object stands for: the pieces of a set in a case, a single find, or every piece of a permanent exhibit
  if (o.show) { const it = ITEM[o.show]; return it && it.set ? EXHIBITS.filter(e => e.set === it.set).map(e => e.id) : [o.show]; }
  if (!o.item) return [];
  const d = ASSET.mItems && ASSET.mItems[o.item];
  if (d && d.parts) {
    if (!GAME_ID_OF_ART) { GAME_ID_OF_ART = {}; for (const a of ARTIFACTS) GAME_ID_OF_ART[a.art] = a.id; }
    return [...new Set(d.parts.map(q => GAME_ID_OF_ART[q.k]).filter(id => ITEM[id]))];
  }
  return ITEM[o.item] ? [o.item] : [];
}
const isCaseObj = o => o.k === 'mprop' && !o.nosel && (o.item || o.show) && caseFinds(o).length > 0;
const starsOf = p => p >= 95 ? 3 : p >= 75 ? 2 : p >= 50 ? 1 : 0;   // quality stars for a donated piece: 50 / 75 / 95 % intact
function caseStars(o, spr, x, y) {   // the stars on a case's drawers (assets/museum/stars.png): a 1x1 has one small drawer, a 2x1 or 2x2 two wide drawers showing its two best pieces
  const m = /^case_(1x1|2x1|2x2)/.exec(o.n || ''), img = ASSET.img.museum_stars; if (!m || !img || !o.item) return;
  const wide = m[1] !== '1x1', best = [0, 0];
  for (const id of caseFinds(o)) if (S.don[id] != null) { const sx = wide ? caseSideX(o, id) - spr.width / 2 : 0, v = S.donP[id] | 0; if (sx < 3) best[0] = Math.max(best[0], v); if (!wide || sx > -3) best[1] = Math.max(best[1], v); }   // each drawer: the best piece standing above it (one in the middle: both)
  for (let i = 0; i < (wide ? 2 : 1); i++) g.drawImage(img, starsOf(best[i]) * 10, wide ? 4 : 0, 10, 4, x + 4 + i * 15, y + spr.height - 9, 10, 4);
}
function caseSideX(o, id) {   // where a piece stands across its case (x from the case's left edge), to put its stars on the drawer under it
  const d = ASSET.mItems && ASSET.mItems[o.item], base = SPR.mitem && SPR.mitem[o.item];
  if (d && base) {
    if (d.parts) { if (!GAME_OF_ART) { GAME_OF_ART = {}; for (const a of ARTIFACTS) GAME_OF_ART[a.art] = a.id; } const q = d.parts.find(q => GAME_OF_ART[q.k] === id), f = SPR.mtierF && SPR.mtierF[id]; if (q) return base.ix + q.dx + (f ? f[0].width / 2 : 0); }
    return base.ix + base.width / 2;
  }
  const f = SPR.mtierF && SPR.mtierF[id]; return (o.ix | 0) + (f ? f[0].width / 2 : 0);
}
const isCuratorObj = o => o.k === 'mprop' && /^curator/.test(o.n || '');
function museumTargets(px, py, consider) {   // called from findTarget: a case you stand in front of, the curator you stand near
  if (W.theme !== 'museum') return;
  for (const o of W.objs) {
    if (Math.abs(o.x - px) > 50 || Math.abs(o.y - py) > 50) continue;
    if (isCuratorObj(o)) { const d = Math.hypot(o.x - px, o.y - py); consider('curator', o, o.x, o.y - 6, d, 30, -10); continue; }
    if (isCaseObj(o)) {   // in front of it (south), or beside it, close to its base
      const big = !!o.show, hw = (o.spr ? Math.max(o.spr.width / 2, big ? 14 : 0) : 12) + (big ? 8 : 4), dx = Math.abs(o.x - px), dy = py - (big && o.sy != null ? Math.floor(o.sy) : o.y);   // (an exhibit piece is reached from its stand's foot: the statue's head is far above it)   // (exhibit pieces stand on pedestals: you reach them from further off)
      if (dx < hw && dy > -10 && dy < (big ? 28 : 16)) { consider('case', o, o.x, o.y - 6, Math.max(0, dy) + dx * 0.3, 40, -6); continue; }
      if (!big && o.spr) {   // beside it or behind it (a case with another right in front of it is easiest to reach from the side): close to its footprint and facing it
        const w2 = o.spr.width / 2, rx = clamp(px, o.x - w2, o.x + w2), ry = clamp(py, o.y - 14, o.y), ex = rx - px, ey = ry - py, d = Math.hypot(ex, ey), fv = DV[ME.dir] || [0, -1];
        if (d < 9 && (d < 4 || (ex * fv[0] + ey * fv[1]) / (d || 1) > 0.5)) consider('case', o, rx, ry, d, 40, -6);
      }
    }
  }
}
function whereFound(id) {
  const it = ITEM[id]; if (!it) return '';
  if (it.ex) return 'A piece of a great exhibit: turns up now and then at any dig site';
  return ['Common: the Meadow Dig and open ground', 'Uncommon: most often at the Hillside Dig', 'Rare: mostly at the Deep Dig, digging deep'][it.r] || '';
}

// A case's window: tap the case (or press at it) to open it. Built like the shop windows: each find it holds in a slot (a "?" until you have found it),
// its name, rarity and your best copy, a button to look it up in the collection log; a single find's description under it; where to look along the bottom.
UI.plaque = function () { };   // (the old plaque that showed by itself is gone)
const WHERE_SHORT = ['Look at the Meadow Dig', 'Look at the Hillside Dig', 'Look at the Deep Dig'];
UI.openCase = function (o) {
  const ids = caseFinds(o); if (!ids.length) return; UI.caseObj = o;
  const ex = ITEM[ids[0]] && ITEM[ids[0]].ex, title = ex ? (ITEM[ids[0]].set || 'Exhibit') : ids.length > 1 ? 'Display Case' : (found(ids[0]) ? ITEM[ids[0]].name : 'Display Case'), have = ids.filter(found).length;
  const rows = ids.map(id => { const it = ITEM[id], ok = found(id), c = S.col[id] || {}, t = ok && hasTiers(id) ? bestTier(id) : 0;
    return { pic: ok ? clogPic(id, t || 1, 12) : '<span class="cq">?</span>', name: ok ? esc(it.name) : '???', warn: !ok,
      sub: ok ? (it.ex ? (exFound(id) ? 'On show' : 'Found: give it to the curator') : `${RAR[it.r].n} · best ${c.best | 0}%${t > 1 ? ' · ' + esc(tierName(id, t)) : ''}`) : `${it.ex ? 'Exhibit piece' : RAR[it.r].n} · not found yet`,
      btn: { label: 'Log', act: 'caselog:' + id, w: 19 } }; });
  const miss = ids.filter(id => !found(id)), where = [...new Set(miss.map(id => ITEM[id].ex ? 'Turns up at any dig site' : WHERE_SHORT[ITEM[id].r]))];
  const one = ids.length === 1 && found(ids[0]) && ITEM[ids[0]].desc ? esc(ITEM[ids[0]].desc) : '';
  UI.listWin('case', { title, count: ids.length > 1 ? `${have}/${ids.length}` : null, rows, fit: Math.max(3, ids.length), note: one,
    foot: { label: miss.length ? where.join(' · ') : ids.length > 1 ? 'All found!' : 'Found!', dis: true, cls: 'note' }, pk: 'case/' }); WIN.redraw = () => UI.openCase(UI.caseObj); sfx('pop');
};
function tapCase(e) {   // in the museum, tapping a case on screen opens it
  if (W.theme !== 'museum' || UI.isOpen) return false; const wx = e.clientX / Z + Math.round(cam.x), wy = e.clientY / Z + Math.round(cam.y);
  const box = q => { const s = q.spr, b = [q.x - s.ax, q.y - s.ay, q.x - s.ax + s.width, q.y - s.ay + s.height]; if (q.show) { const w = Math.max(s.width, 32); b[0] = q.x - w / 2; b[2] = q.x + w / 2; b[1] -= 6; b[3] = Math.max(b[3], q.sy != null ? Math.floor(q.sy) : 0) + 12; } return b; };   // (down to the foot of its stand)   // (an exhibit piece: its pedestal and the space around it count too)
  const o = W.objs.filter(q => isCaseObj(q) && q.spr).map(q => [q, box(q)]).filter(([q, b]) => wx > b[0] && wx < b[2] && wy > b[1] && wy < b[3]).sort((p, q) => Math.abs(p[0].x - wx) - Math.abs(q[0].x - wx) || q[0].y - p[0].y).map(q => q[0])[0];
  if (!o) return false; UI.openCase(o); return true;
}
function openPlaqueInJournal(o) {   // pressing at a case opens its first find in the journal's collection log
  const id = caseFinds(o)[0]; if (!id) return; if (typeof HUD !== 'undefined') { HUD.openLogAt(id); return; }
  const idx = ALL_ART.findIndex(a => a.id === id); if (idx < 0) return;
  JR.page = 'log'; JR.tab.log = 'art'; JR.sel = idx; JR.tierFor = null;
  try { const C = jp('clog_grid').cells.length, L2 = ALL_ART.length, per = L2 > C ? C - 2 : C; JR.pgl = Math.floor(idx / per); } catch (e) { JR.pgl = 0; }
  if (JR.mode === 'single') JR.side = 1; UI.plaque(null); UI.openJournal('log');
}

// the curator: a few lines, tap to go on
const CURATOR_TIPS = ['The rarest pieces sleep deep. Dig lower at the Deep Dig for better odds.', 'A careful brush keeps more of a find intact. Stay in the green!',
  'Pieces of our great exhibits turn up at every dig site. The statue is still missing a few parts.', 'Most finds come in three tiers. Keep an eye out for the gilded ones.',
  'Every case here has a plaque. Walk up to one to see what belongs in it.'];
UI.openTalk = function () {
  UI.openDonate(); sfx('pop'); return;   // always the curator's window (donations, or a word from him when there is nothing to give)
  const have = ARTIFACTS.filter(a => found(a.id)).length, exh = EXHIBITS.filter(e => found(e.id)).length, nm = S.name || 'friend';
  const lines = [`Welcome to the museum, ${nm}!`,
    have ? `You have found ${have} of ${ARTIFACTS.length} artifacts, and ${exh} of ${EXHIBITS.length} exhibit pieces. Splendid work.` : 'Our cases are waiting. Bring me whatever you dig up: every find has a place here.',
    CURATOR_TIPS[Math.floor(Math.random() * CURATOR_TIPS.length)],
    'Bring me anything new you dig up, or a better copy of something on show.'];
  UI.talk = { lines, i: 0 }; UI.renderTalk(); sfx('pop');
};
UI.renderTalk = function () {
  const t = UI.talk; if (!t) return;
  UI.open('talk', `<div class="tname">Curator</div><p class="tline">${esc(t.lines[t.i])}</p><button class="btn small tnext" data-act="talknext">${t.i < t.lines.length - 1 ? 'Next' : 'Bye!'}</button>`);
};
const _onClick2 = UI.onClick2;
UI.onClick2 = function (a, p1, p2, p3) {
  if (a === 'caselog') { if (typeof HUD !== 'undefined') HUD.openLogAt(p1); return; }
  if (a === 'donate') { donate(+p1); return; }
  if (a === 'donateall') { donateAll(); return; }
  if (a === 'talknext' && UI.cur === 'talk') { const t = UI.talk;   // (the curator's old talk window only: a shop's talk box is js/dig.js)
    if (t && t.i < t.lines.length - 1) { t.i++; UI.renderTalk(); } else { UI.talk = null; UI.close(); } return; }
  if (_onClick2) _onClick2(a, p1, p2, p3);
};

// ---- the permanent exhibits as pictures (the journal's community page): each built from its pieces where they stand in the museum, the pieces you
// do not have yet in grey under them
const EXHIBIT_SETS = [['Statue', 'STATUE'], ['Monument', 'MONUMENT'], ['Ritual site', 'RITUAL SITE'], ['Vases', 'VASES'], ['Deep Dig exhibit', 'DEEP DIG (SOON)']];
let MUSEUM_OBJS = null, MUSEUM_OBJS_LOADING = false; const EXPIC = {};
function museumObjs() {
  if (W.theme === 'museum' && MAPDATA) return MAPDATA.objects;
  if (!MUSEUM_OBJS && !MUSEUM_OBJS_LOADING) { MUSEUM_OBJS_LOADING = true; fetch('maps/museum.json', { cache: 'no-store' }).then(r => r.json()).then(m => { MUSEUM_OBJS = m.objects; if (UI.cur === 'journal' && typeof JR !== 'undefined') JR.render(); if (UI.cur === 'hcom' && typeof HUD !== 'undefined') HUD.p_com(); }).catch(() => {}); }
  return MUSEUM_OBJS;
}
const EXHIBIT_REVEAL = false;   // testing: true shows every exhibit piece as if found
const exFound = id => EXHIBIT_REVEAL || !!(S.don && S.don[id]);   // an exhibit piece stands in its exhibit once the curator has it (found is not enough: it comes through your bag)
function exhibitPic(set) {   // a canvas of the whole exhibit (null until the museum's map is loaded)
  const objs = museumObjs(); if (!objs || !SPR.mprop) return null; const al = EX_ALIAS[set];
  if (al) { const own = id => id.replace(al[1], al[2]), src = objs.filter(o => o.show && ITEM[o.show] && ITEM[o.show].set === al[0]).map(o => Object.assign({}, o, { show: own(o.show) })); return exhibitPicOf(set, src); }   // (a placeholder: another exhibit's picture, with its own pieces found or not)
  return exhibitPicOf(set, objs);
}
function exhibitPicOf(set, objs) {
  const seenV = new Set(), ps = objs.filter(o => o.show && ITEM[o.show] && ITEM[o.show].set === set && SPR.mprop[o.n] && (set !== 'Vases' || (!seenV.has(o.show) && seenV.add(o.show)))).sort((a, b) => (a.sy != null ? a.sy : a.y) - (b.sy != null ? b.sy : b.y));
  if (!ps.length) return null;
  const key = set + ps.map(o => exFound(o.show) ? 1 : 0).join(''); if (EXPIC[key]) return EXPIC[key];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const o of ps) { const s = SPR.mprop[o.n]; x0 = Math.min(x0, o.x - s.ax); y0 = Math.min(y0, o.y - s.ay); x1 = Math.max(x1, o.x - s.ax + s.width); y1 = Math.max(y1, o.y - s.ay + s.height); }
  const c = mk(x1 - x0, y1 - y0), t = mk(c.width, c.height);
  for (const o of ps.filter(q => !exFound(q.show)).concat(ps.filter(q => exFound(q.show)))) {   // the silhouettes first: a piece you have is never hidden under one
    const s = SPR.mprop[o.n], dx = o.x - s.ax - x0, dy = o.y - s.ay - y0;
    if (exFound(o.show)) { c.g.drawImage(s, dx, dy); continue; }
    t.g.clearRect(0, 0, t.width, t.height); t.g.globalCompositeOperation = 'source-over'; t.g.drawImage(s, dx, dy); t.g.globalCompositeOperation = 'source-in'; t.g.fillStyle = '#b4b0a4'; t.g.fillRect(0, 0, t.width, t.height); t.g.globalCompositeOperation = 'source-over';   // (grey: not found yet)
    c.g.drawImage(t, 0, 0);
  }
  return EXPIC[key] = set === 'Vases' ? squeezeCols(c, 3) : c;   // (each vase stands twice in the museum: one of each here, pushed together)   // (the two vases stand far apart: pushed together so they are not tiny)
}
function squeezeCols(c, gap) {   // empty columns between things narrowed to `gap`
  const d = c.g.getImageData(0, 0, c.width, c.height).data, used = [];
  for (let x = 0; x < c.width; x++) { let u = false; for (let y = 0; y < c.height && !u; y++) if (d[(y * c.width + x) * 4 + 3]) u = true; used.push(u); }
  const keep = []; let run = 0; for (let x = 0; x < c.width; x++) { if (used[x]) { run = 0; keep.push(x); } else if (++run <= gap && keep.length) keep.push(x); }
  const o = mk(keep.length, c.height); keep.forEach((x, i) => o.g.drawImage(c, x, 0, 1, c.height, i, 0, 1, c.height)); return o;
}

// a piece just donated: once the curator's window is closed, its case sparkles (the piece is already standing in it: cases draw what you have donated)
setInterval(() => {
  if (!UI.newShow || !UI.newShow.length || UI.isOpen || W.theme !== 'museum') return; const ids = UI.newShow; UI.newShow = [];
  const cs = W.objs.filter(o => isCaseObj(o) && caseFinds(o).some(id => ids.includes(id))); if (!cs.length) return;
  cs.forEach((o, k) => setTimeout(() => { const top = o.y - (o.spr ? o.spr.ay * 0.6 : 20); for (let i = 0; i < 3; i++) setTimeout(() => burst(o.x + rnd(-8, 8), top + rnd(-6, 6), i % 2 ? '#fff4c8' : '#f2c14b', 8, 40, 0.8, -20, 1), i * 140); }, k * 250));
  sfx('rare');
}, 200);
