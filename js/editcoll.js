'use strict';
// The map editor's Collisions tool (js/editor.js calls in here). See js/collide.js for where colliders are kept.
//   Objects: click a thing to see its boxes (yellow). Drag a box to move it, drag its edge or corner to resize it, Add box / Delete box,
//     Reset puts back the game's own boxes. Every copy of that kind of object changes with it, on every map.
//   Block area / Free area: drag out a rectangle on the map. Block = solid. Free = walkable even over water or the museum's walls.
//   Click one to select it (drag to move or resize it, Delete removes it).
//   Round: the selected box becomes the oval inside it (and back). Lasso: draw a shape freehand instead of a box (for objects, the selected one's).
// Saved with "Save to project": object colliders to maps/colliders.json, areas in the map itself.
const CE = { mode: 'obj', inst: null, key: null, box: -1, drag: null, aSel: null, dirty: false, lasso: false, draw: null };
const COLL_DRAFT = 'littledig.coll.draft';
const collCopy = b => JSON.parse(JSON.stringify(b));
const collTol = () => Math.max(1.5, 4 / ED.zoom);
function collEdBoxes() { return CE.key ? (COLL.kinds[CE.key] || (CE.inst ? collBoxes(CE.inst) : [])) : []; }
function collOwn() { if (CE.key && !COLL.kinds[CE.key]) COLL.kinds[CE.key] = collEdBoxes().map(collCopy); return COLL.kinds[CE.key]; }   // (the first change: the game's boxes become this kind's own)
function collHit(b, wx, wy) {   // where on collider b (world coords) the point is: 'in', an edge/corner like 'nw' 'e' (boxes), or null
  if (b.p) return collShapeHit(collSolid(b, { x: 0, y: 0 }), wx - collTol(), wy - collTol(), wx + collTol(), wy + collTol()) ? 'in' : null;
  const t = collTol(), [x, y, w, h] = b; if (wx < x - t || wx > x + w + t || wy < y - t || wy > y + h + t) return null;
  let s = ''; if (Math.abs(wy - y) <= t) s += 'n'; else if (Math.abs(wy - (y + h)) <= t) s += 's';
  if (Math.abs(wx - x) <= t) s += 'w'; else if (Math.abs(wx - (x + w)) <= t) s += 'e';
  return s || (wx >= x && wx <= x + w && wy >= y && wy <= y + h ? 'in' : null);
}
const collAbs = b => !CE.inst ? b : b.p ? { p: b.p.map(([x, y]) => [x + CE.inst.x, y + CE.inst.y]) } : [b[0] + CE.inst.x, b[1] + CE.inst.y, b[2], b[3], b[4] || 0];
function collSeeInside() { for (const o of W.objs) if (o.k === 'bldg') o.fade = CE.inst === o ? 0 : 1; }   // (a building being edited shows its inside)
function collSelect(inst) { CE.inst = inst; collSeeInside(); CE.key = inst ? inst.ckey || collKey(inst.src) : null; CE.box = -1; refreshInspector(); }
function collReselect() { if (!CE.inst) return; const src = CE.inst.src; CE.inst = W.objs.find(o => o.src === src) || null; collSeeInside(); }
function collRebuild() { const keep = ED.sel && ED.sel.src; rebuildObjects(); collReselect(); ED.sel = keep ? findRuntime(keep) : null; }
function collSaveDraft() { try { localStorage.setItem(COLL_DRAFT, JSON.stringify({ kinds: COLL.kinds })); } catch (e) { } CE.dirty = true; ED.unsaved = true; updateBar(); }

function collDown(wx, wy) {
  if (CE.lasso && (CE.mode !== 'obj' || CE.key)) { CE.draw = [[Math.round(wx), Math.round(wy)]]; CE.drag = { lasso: true }; return; }   // (a shape drawn freehand: collUp keeps it)
  if (CE.mode === 'obj') {
    const B = collEdBoxes();
    for (let i = B.length - 1; i >= 0; i--) { const h = collHit(collAbs(B[i]), wx, wy); if (h) { CE.box = i; CE.drag = { list: 'kind', i, h, sx: wx, sy: wy, b0: collCopy(B[i]) }; refreshInspector(); return; } }
    let best = null, ba = 1e9;   // a solid under the pointer (the smallest), else any object there
    for (const o of W.solids) { const x = o.x + o.box[0], y = o.y + o.box[1], a = o.box[2] * o.box[3]; if (o.inst && wx >= x && wx <= x + o.box[2] && wy >= y && wy <= y + o.box[3] && a < ba) { ba = a; best = o.inst; } }
    collSelect(best || hitTest(wx, wy));
    const B2 = collEdBoxes(); for (let i = B2.length - 1; i >= 0; i--) if (collHit(collAbs(B2[i]), wx, wy)) { CE.box = i; refreshInspector(); break; }   // (the box you clicked on is selected too, ready for Round or Delete)
    return;
  }
  const L = MAPDATA[CE.mode] || (MAPDATA[CE.mode] = []);
  for (let i = L.length - 1; i >= 0; i--) { const h = collHit(L[i], wx, wy); if (h) { CE.aSel = i; CE.drag = { list: 'area', i, h, sx: wx, sy: wy, b0: collCopy(L[i]) }; refreshInspector(); return; } }
  const x = Math.round(wx), y = Math.round(wy); L.push([x, y, 1, 1]); CE.aSel = L.length - 1; CE.drag = { list: 'area', i: CE.aSel, h: 'se', sx: x, sy: y, b0: [x, y, 1, 1], fresh: true };
}
function collMove(wx, wy) {
  const d = CE.drag;
  if (d.lasso) { const l = CE.draw[CE.draw.length - 1]; if (Math.hypot(wx - l[0], wy - l[1]) >= 1.5) CE.draw.push([Math.round(wx), Math.round(wy)]); return; }
  const dx = Math.round(wx - d.sx), dy = Math.round(wy - d.sy), b = d.b0.p ? { p: d.b0.p.map(([x, y]) => [x + dx, y + dy]) } : d.b0.slice();
  if (b.p) { if (d.list === 'kind') collOwn()[d.i] = b; else MAPDATA[CE.mode][d.i] = b; d.moved = true; return; }
  if (d.h === 'in') { b[0] += dx; b[1] += dy; }
  else {
    if (d.h.includes('w')) { b[0] = Math.min(d.b0[0] + dx, d.b0[0] + d.b0[2] - 1); b[2] = d.b0[0] + d.b0[2] - b[0]; }
    if (d.h.includes('e')) b[2] = Math.max(1, d.b0[2] + dx);
    if (d.h.includes('n')) { b[1] = Math.min(d.b0[1] + dy, d.b0[1] + d.b0[3] - 1); b[3] = d.b0[1] + d.b0[3] - b[1]; }
    if (d.h.includes('s')) b[3] = Math.max(1, d.b0[3] + dy);
  }
  if (d.list === 'kind') collOwn()[d.i] = b; else MAPDATA[CE.mode][d.i] = b;
  d.moved = true;
}
function collSimplify(P, eps) {   // fewer points, same shape (Ramer-Douglas-Peucker)
  if (P.length < 3) return P; const [a, b] = [P[0], P[P.length - 1]]; let im = 0, dm = 0;
  for (let i = 1; i < P.length - 1; i++) { const [x, y] = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = Math.abs((b[0] - a[0]) * (a[1] - y) - (a[0] - x) * (b[1] - a[1])) / L; if (d > dm) { dm = d; im = i; } }
  return dm > eps ? collSimplify(P.slice(0, im + 1), eps).slice(0, -1).concat(collSimplify(P.slice(im), eps)) : [a, b];
}
function collSimplifyLoop(P, eps) {   // a closed shape: split at the point farthest from the start, so the two halves can be thinned (a loop's ends meet: thinned whole it would vanish)
  if (P.length < 4) return P; let k = 1, dm = 0; for (let i = 1; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[0][0], P[i][1] - P[0][1]); if (d > dm) { dm = d; k = i; } }
  return collSimplify(P.slice(0, k + 1), eps).slice(0, -1).concat(collSimplify(P.slice(k).concat([P[0]]), eps).slice(0, -1));
}
function collSmooth(P) {   // a hand-drawn shape made smooth: corners cut (Chaikin, closed loop, a few rounds), then thinned out again
  for (let k = 0; k < 3; k++) { const Q = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; Q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } P = Q; }
  return collSimplifyLoop(P, 0.35).map(([x, y]) => [Math.round(x * 2) / 2, Math.round(y * 2) / 2]);
}
function collUp() {
  const d = CE.drag; CE.drag = null;
  if (d.lasso) { const P = collSmooth(collSimplifyLoop(CE.draw, 0.8)); CE.draw = null; if (P.length < 3) return;
    if (CE.mode === 'obj') { const B = collOwn(); B.push({ p: P.map(([x, y]) => [x - CE.inst.x, y - CE.inst.y]) }); CE.box = B.length - 1; collSaveDraft(); collRebuild(); }
    else { const L = MAPDATA[CE.mode] || (MAPDATA[CE.mode] = []); L.push({ p: P }); CE.aSel = L.length - 1; collRebuild(); commit(); }
    refreshInspector(); return; } if (!d.moved) { if (d.fresh) { MAPDATA[CE.mode].splice(d.i, 1); CE.aSel = null; } return; }
  if (d.list === 'kind') { collSaveDraft(); collRebuild(); } else { collRebuild(); commit(); }
  refreshInspector();
}
function collDelete() {
  if (CE.mode === 'obj') { if (CE.box < 0) return; collOwn().splice(CE.box, 1); CE.box = -1; collSaveDraft(); collRebuild(); }
  else { if (CE.aSel == null) return; MAPDATA[CE.mode].splice(CE.aSel, 1); CE.aSel = null; collRebuild(); commit(); }
  refreshInspector();
}
function collClick(p) {
  if (p === 'obj' || p === 'block' || p === 'free') { CE.mode = p; CE.box = -1; CE.aSel = null; ED.tool = 'coll'; }
  else if (p === 'add' && CE.key) { const B = collOwn(); B.push([-6, -4, 12, 4]); CE.box = B.length - 1; collSaveDraft(); collRebuild(); }
  else if (p === 'delbox') collDelete();
  else if (p === 'lasso') CE.lasso = !CE.lasso;
  else if (p === 'round') { const L = CE.mode === 'obj' ? (CE.box >= 0 ? collOwn() : null) : MAPDATA[CE.mode], i = CE.mode === 'obj' ? CE.box : CE.aSel, b = L && L[i];
    if (b && !b.p) { if (b[4]) b.length = 4; else b[4] = 1; if (CE.mode === 'obj') collSaveDraft(); collRebuild(); if (CE.mode !== 'obj') commit(); } }
  else if (p === 'reset' && CE.key && confirm('Put back the game\'s own collider for every ' + COLL_LABEL(CE.key) + '?')) { delete COLL.kinds[CE.key]; CE.box = -1; collSaveDraft(); collRebuild(); }
  refreshInspector();
}
function collInspector(el) {
  const m = CE.mode, btn = (k, t) => `<button data-ed="coll:${k}" data-cm="${k}" class="${m === k ? 'on' : ''}">${t}</button>`;
  let h = `<div class="edtools">${btn('obj', 'Objects')}${btn('block', 'Block area')}${btn('free', 'Free area')}</div>
    <div class="edtools"><button data-ed="coll:lasso" class="${CE.lasso ? 'on' : ''}" title="Draw a collider freehand instead of a box">Lasso</button><button data-ed="coll:round" ${(m === 'obj' ? CE.box >= 0 && !(collEdBoxes()[CE.box] || {}).p : CE.aSel != null && !((MAPDATA[m] || [])[CE.aSel] || {}).p) ? '' : 'disabled'} title="Click a box first: it becomes the oval inside it (and back)">Round</button></div>`;
  if (m === 'obj') {
    if (!CE.key) h += '<p class="mut">Click an object to edit its collider. Red: everything solid now.</p>';
    else {
      const B = collEdBoxes(), own = !!COLL.kinds[CE.key];
      h += `<b>${esc2(COLL_LABEL(CE.key))}</b><p class="mut">${B.length} box${B.length === 1 ? '' : 'es'}${own ? ' (edited)' : ' (the game\'s own)'}. Changes every one of these, on every map.</p>`;
      if (CE.box >= 0 && B[CE.box]) { const b = B[CE.box], r = collBound(b); h += `<p class="mut">${b.p ? 'Lassoed shape' : b[4] ? 'Round box' : 'Box'} ${CE.box + 1}: x ${r[0]} y ${r[1]}, ${r[2]} × ${r[3]}</p>`; }
      h += `<div class="edtools"><button data-ed="coll:add">Add box</button><button data-ed="coll:delbox" ${CE.box < 0 ? 'disabled' : ''}>Delete box</button><button data-ed="coll:reset" ${own ? '' : 'disabled'}>Reset</button></div>`;
    }
    h += `<p class="mut">${CE.lasso ? 'Lasso on: drag around the shape to add it to the selected object.' : 'Drag a box to move it, its edge or corner to resize it.'} A lassoed shape can be moved, not resized.</p>`;
  } else {
    const L = MAPDATA[m] || [];
    h += `<p class="mut">${m === 'block' ? 'Solid wherever you draw. ' : 'Walkable wherever you draw, even over water or the museum\'s walls (solid objects still stop you). '}Drag on the map to draw one; click one to move or resize it; Delete removes it. ${L.length} on this map.</p>`;
  }
  el.innerHTML = h;
}
function collShape(b, cx, cy, col, fill, a) {   // one collider drawn: filled faintly, outlined
  if (b.p) { g.beginPath(); b.p.forEach(([x, y], i) => i ? g.lineTo(x - cx + 0.5, y - cy + 0.5) : g.moveTo(x - cx + 0.5, y - cy + 0.5)); g.closePath(); if (fill) { g.globalAlpha = a; g.fillStyle = fill; g.fill(); } g.globalAlpha = 1; if (col) { g.strokeStyle = col; g.lineWidth = 1 / ED.zoom * 1.5; g.stroke(); } return; }
  const [x, y, w, h] = b;
  if (b[4]) { g.beginPath(); g.ellipse(x + w / 2 - cx, y + h / 2 - cy, w / 2, h / 2, 0, 0, 7); if (fill) { g.globalAlpha = a; g.fillStyle = fill; g.fill(); } g.globalAlpha = 1; if (col) { g.strokeStyle = col; g.lineWidth = 1 / ED.zoom * 1.5; g.stroke(); outline(x - cx, y - cy, w, h, 'rgba(255,255,255,0.25)'); } return; }
  if (fill) { g.globalAlpha = a; g.fillStyle = fill; g.fillRect(x - cx, y - cy, w, h); g.globalAlpha = 1; } if (col) outline(x - cx, y - cy, w, h, col);
}
function collDraw(cx, cy) {
  for (const o of W.solids) { if (o.k === 'ablock') continue; const b = o.src ? (o.src.p ? { p: o.src.p.map(([x, y]) => [x + o.x, y + o.y]) } : [o.x + o.box[0], o.y + o.box[1], o.box[2], o.box[3], 1]) : [o.x + o.box[0], o.y + o.box[1], o.box[2], o.box[3]]; collShape(b, cx, cy, null, '#ff3b3b', 0.28); }
  for (const [k, col] of [['block', '#ff9a1f'], ['free', '#3bd46a']]) (MAPDATA[k] || []).forEach((b, i) => collShape(b, cx, cy, CE.mode === k && CE.aSel === i ? '#ffffff' : col, col, 0.28));
  if (CE.mode === 'obj' && CE.inst) {
    const s = runtimeSpr(CE.inst); if (s) outline(CE.inst.x - s.ax - cx, CE.inst.y - s.ay - cy, s.width, s.height, 'rgba(255,255,255,0.35)');
    const insts = W.objs.filter(o => o !== CE.inst && o.ckey === CE.key);   // the other copies, faintly
    collEdBoxes().forEach((b, i) => {
      collShape(collAbs(b), cx, cy, i === CE.box ? '#ffffff' : '#ffe14a', '#ffe14a', 0.45);
      for (const o of insts) collShape(b.p ? { p: b.p.map(([x, y]) => [x + o.x, y + o.y]) } : [b[0] + o.x, b[1] + o.y, b[2], b[3], b[4] || 0], cx, cy, 'rgba(255,225,74,0.5)', null, 0);
    });
  }
  if (CE.draw && CE.draw.length > 1) { g.beginPath(); CE.draw.forEach(([x, y], i) => i ? g.lineTo(x - cx + 0.5, y - cy + 0.5) : g.moveTo(x - cx + 0.5, y - cy + 0.5)); g.strokeStyle = '#ffffff'; g.lineWidth = 1.5 / ED.zoom; g.stroke(); }
}
function collCursor(wx, wy) {   // the pointer over a box: the right arrows
  if (CE.lasso) return 'crosshair'; const L = CE.mode === 'obj' ? collEdBoxes().map(collAbs) : MAPDATA[CE.mode] || [];
  for (let i = L.length - 1; i >= 0; i--) { const h = collHit(L[i], wx, wy); if (h) return h === 'in' ? 'move' : h + '-resize'; }
  return 'crosshair';
}
async function collSave() {   // with "Save to project": the object colliders
  if (!CE.dirty) return true; const body = JSON.stringify({ kinds: COLL.kinds }, null, 0);
  try { const r = await fetch('maps/colliders.json', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body }); if (!r.ok) throw 0; CE.dirty = false; try { localStorage.removeItem(COLL_DRAFT); } catch (e) { } return true; }
  catch (e) { download('colliders.json', body); msg('Downloaded colliders.json too: put it in the maps folder.'); return false; }
}
function collLoadDraft() { try { const d = JSON.parse(localStorage.getItem(COLL_DRAFT) || 'null'); if (d && d.kinds) { COLL.kinds = d.kinds; CE.dirty = true; } } catch (e) { } }   // (unsaved edits from last time; also used by "Play this map")
