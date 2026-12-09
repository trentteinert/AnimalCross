'use strict';
// The map editor's Collisions tool (js/editor.js calls in here). See js/collide.js for where colliders are kept.
//   Objects: click a thing to see its boxes (yellow). Drag a box to move it, drag its edge or corner to resize it, Add box / Delete box,
//     Reset puts back the game's own boxes. Every copy of that kind of object changes with it, on every map.
//   Block area / Free area: drag out a rectangle on the map. Block = solid. Free = walkable even over water or the museum's walls.
//   Click one to select it (drag to move or resize it, Delete removes it).
// Saved with "Save to project": object colliders to maps/colliders.json, areas in the map itself.
const CE = { mode: 'obj', inst: null, key: null, box: -1, drag: null, aSel: null, dirty: false };
const COLL_DRAFT = 'littledig.coll.draft';
const collTol = () => Math.max(1.5, 4 / ED.zoom);
function collEdBoxes() { return CE.key ? (COLL.kinds[CE.key] || (CE.inst ? collBoxes(CE.inst) : [])) : []; }
function collOwn() { if (CE.key && !COLL.kinds[CE.key]) COLL.kinds[CE.key] = collEdBoxes().map(b => b.slice()); return COLL.kinds[CE.key]; }   // (the first change: the game's boxes become this kind's own)
function collHit(b, wx, wy) {   // where on box b (world coords) the point is: 'in', an edge/corner like 'nw' 'e', or null
  const t = collTol(), [x, y, w, h] = b; if (wx < x - t || wx > x + w + t || wy < y - t || wy > y + h + t) return null;
  let s = ''; if (Math.abs(wy - y) <= t) s += 'n'; else if (Math.abs(wy - (y + h)) <= t) s += 's';
  if (Math.abs(wx - x) <= t) s += 'w'; else if (Math.abs(wx - (x + w)) <= t) s += 'e';
  return s || (wx >= x && wx <= x + w && wy >= y && wy <= y + h ? 'in' : null);
}
const collAbs = b => CE.inst ? [b[0] + CE.inst.x, b[1] + CE.inst.y, b[2], b[3]] : b;
function collSeeInside() { for (const o of W.objs) if (o.k === 'bldg') o.fade = CE.inst === o ? 0 : 1; }   // (a building being edited shows its inside)
function collSelect(inst) { CE.inst = inst; collSeeInside(); CE.key = inst ? inst.ckey || collKey(inst.src) : null; CE.box = -1; refreshInspector(); }
function collReselect() { if (!CE.inst) return; const src = CE.inst.src; CE.inst = W.objs.find(o => o.src === src) || null; collSeeInside(); }
function collRebuild() { const keep = ED.sel && ED.sel.src; rebuildObjects(); collReselect(); ED.sel = keep ? findRuntime(keep) : null; }
function collSaveDraft() { try { localStorage.setItem(COLL_DRAFT, JSON.stringify({ kinds: COLL.kinds })); } catch (e) { } CE.dirty = true; ED.unsaved = true; updateBar(); }

function collDown(wx, wy) {
  if (CE.mode === 'obj') {
    const B = collEdBoxes();
    for (let i = B.length - 1; i >= 0; i--) { const h = collHit(collAbs(B[i]), wx, wy); if (h) { CE.box = i; CE.drag = { list: 'kind', i, h, sx: wx, sy: wy, b0: B[i].slice() }; refreshInspector(); return; } }
    let best = null, ba = 1e9;   // a solid under the pointer (the smallest), else any object there
    for (const o of W.solids) { const x = o.x + o.box[0], y = o.y + o.box[1], a = o.box[2] * o.box[3]; if (o.inst && wx >= x && wx <= x + o.box[2] && wy >= y && wy <= y + o.box[3] && a < ba) { ba = a; best = o.inst; } }
    collSelect(best || hitTest(wx, wy)); return;
  }
  const L = MAPDATA[CE.mode] || (MAPDATA[CE.mode] = []);
  for (let i = L.length - 1; i >= 0; i--) { const h = collHit(L[i], wx, wy); if (h) { CE.aSel = i; CE.drag = { list: 'area', i, h, sx: wx, sy: wy, b0: L[i].slice() }; refreshInspector(); return; } }
  const x = Math.round(wx), y = Math.round(wy); L.push([x, y, 1, 1]); CE.aSel = L.length - 1; CE.drag = { list: 'area', i: CE.aSel, h: 'se', sx: x, sy: y, b0: [x, y, 1, 1], fresh: true };
}
function collMove(wx, wy) {
  const d = CE.drag, dx = Math.round(wx - d.sx), dy = Math.round(wy - d.sy), b = d.b0.slice();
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
function collUp() {
  const d = CE.drag; CE.drag = null; if (!d.moved) { if (d.fresh) { MAPDATA[CE.mode].splice(d.i, 1); CE.aSel = null; } return; }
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
  else if (p === 'reset' && CE.key && confirm('Put back the game\'s own collider for every ' + COLL_LABEL(CE.key) + '?')) { delete COLL.kinds[CE.key]; CE.box = -1; collSaveDraft(); collRebuild(); }
  refreshInspector();
}
function collInspector(el) {
  const m = CE.mode, btn = (k, t) => `<button data-ed="coll:${k}" data-cm="${k}" class="${m === k ? 'on' : ''}">${t}</button>`;
  let h = `<div class="edtools">${btn('obj', 'Objects')}${btn('block', 'Block area')}${btn('free', 'Free area')}</div>`;
  if (m === 'obj') {
    if (!CE.key) h += '<p class="mut">Click an object to edit its collider. Red: everything solid now.</p>';
    else {
      const B = collEdBoxes(), own = !!COLL.kinds[CE.key];
      h += `<b>${esc2(COLL_LABEL(CE.key))}</b><p class="mut">${B.length} box${B.length === 1 ? '' : 'es'}${own ? ' (edited)' : ' (the game\'s own)'}. Changes every one of these, on every map.</p>`;
      if (CE.box >= 0 && B[CE.box]) h += `<p class="mut">Box ${CE.box + 1}: x ${B[CE.box][0]} y ${B[CE.box][1]}, ${B[CE.box][2]} × ${B[CE.box][3]}</p>`;
      h += `<div class="edtools"><button data-ed="coll:add">Add box</button><button data-ed="coll:delbox" ${CE.box < 0 ? 'disabled' : ''}>Delete box</button><button data-ed="coll:reset" ${own ? '' : 'disabled'}>Reset</button></div>`;
    }
    h += '<p class="mut">Drag a box to move it, its edge or corner to resize it.</p>';
  } else {
    const L = MAPDATA[m] || [];
    h += `<p class="mut">${m === 'block' ? 'Solid wherever you draw. ' : 'Walkable wherever you draw, even over water or the museum\'s walls (solid objects still stop you). '}Drag on the map to draw one; click one to move or resize it; Delete removes it. ${L.length} on this map.</p>`;
  }
  el.innerHTML = h;
}
function collDraw(cx, cy) {
  g.globalAlpha = 0.28; g.fillStyle = '#ff3b3b';
  for (const o of W.solids) { if (o.k === 'ablock') continue; g.fillRect(o.x + o.box[0] - cx, o.y + o.box[1] - cy, o.box[2], o.box[3]); }
  for (const [k, col] of [['block', '#ff9a1f'], ['free', '#3bd46a']]) { g.fillStyle = col; for (const b of MAPDATA[k] || []) g.fillRect(b[0] - cx, b[1] - cy, b[2], b[3]); }
  g.globalAlpha = 1;
  for (const [k, col] of [['block', '#ff9a1f'], ['free', '#3bd46a']]) (MAPDATA[k] || []).forEach((b, i) => outline(b[0] - cx, b[1] - cy, b[2], b[3], CE.mode === k && CE.aSel === i ? '#ffffff' : col));
  if (CE.mode === 'obj' && CE.inst) {
    const s = runtimeSpr(CE.inst); if (s) outline(CE.inst.x - s.ax - cx, CE.inst.y - s.ay - cy, s.width, s.height, 'rgba(255,255,255,0.35)');
    const insts = W.objs.filter(o => o !== CE.inst && o.ckey === CE.key);   // the other copies, faintly
    collEdBoxes().forEach((b, i) => {
      const a = collAbs(b); g.globalAlpha = 0.45; g.fillStyle = '#ffe14a'; g.fillRect(a[0] - cx, a[1] - cy, a[2], a[3]); g.globalAlpha = 1; outline(a[0] - cx, a[1] - cy, a[2], a[3], i === CE.box ? '#ffffff' : '#ffe14a');
      for (const o of insts) outline(o.x + b[0] - cx, o.y + b[1] - cy, b[2], b[3], 'rgba(255,225,74,0.5)');
    });
  }
}
function collCursor(wx, wy) {   // the pointer over a box: the right arrows
  const L = CE.mode === 'obj' ? collEdBoxes().map(collAbs) : MAPDATA[CE.mode] || [];
  for (let i = L.length - 1; i >= 0; i--) { const h = collHit(L[i], wx, wy); if (h) return h === 'in' ? 'move' : h + '-resize'; }
  return 'crosshair';
}
async function collSave() {   // with "Save to project": the object colliders
  if (!CE.dirty) return true; const body = JSON.stringify({ kinds: COLL.kinds }, null, 0);
  try { const r = await fetch('maps/colliders.json', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body }); if (!r.ok) throw 0; CE.dirty = false; try { localStorage.removeItem(COLL_DRAFT); } catch (e) { } return true; }
  catch (e) { download('colliders.json', body); msg('Downloaded colliders.json too: put it in the maps folder.'); return false; }
}
function collLoadDraft() { try { const d = JSON.parse(localStorage.getItem(COLL_DRAFT) || 'null'); if (d && d.kinds) { COLL.kinds = d.kinds; CE.dirty = true; } } catch (e) { } }   // (unsaved edits from last time; also used by "Play this map")
