'use strict';
// Colliders you can edit in the map editor (Collisions tool: js/editor.js).
//   Object colliders: one set of boxes per kind of object (a kind = its k and its variant, e.g. 'bldg:thrift', 'mprop:case_tall', 'decor:3').
//     Changing them changes every copy of that object, on every map. Kept in maps/colliders.json: { kinds: { 'bldg:thrift': [[x, y, w, h], ...] } },
//     boxes relative to the object's own spot (its x, y). A kind with no entry keeps the collider the game gives it (SOLIDS, its art's collision boxes...).
//   Area colliders: per map, in the map file: block (solid rectangles anywhere) and free (walkable whatever the ground or the museum's walls say there).
const COLL = { kinds: {} };
const collKey = s => s.k + ':' + (s.v ?? s.n ?? s.d ?? s.kind ?? '');
const COLL_LABEL = key => { const [k, v] = key.split(':'); const L = typeof LABELS !== 'undefined' && LABELS[k] || k; return v ? L + ' (' + String(v).replace(/_/g, ' ') + ')' : L; };

function collApply(s, inst, n0) {   // after an object is put in the world: its solids (W.solids from n0 on) are tagged with it, or swapped for the edited ones
  if (!inst) return; const key = collKey(s); inst.ckey = key;
  for (let i = n0; i < W.solids.length; i++) W.solids[i].inst = inst;
  const ov = COLL.kinds[key]; if (!ov) return;
  W.solids.splice(n0);
  for (const b of ov) W.solids.push({ k: inst.k, x: inst.x, y: inst.y, box: b.slice(0, 4), inst, owner: inst.gate ? inst : undefined, ovr: true });
}
function collBoxes(inst) {   // this object's boxes now, relative to its spot
  return W.solids.filter(o => o.inst === inst).map(o => [o.x + o.box[0] - inst.x, o.y + o.box[1] - inst.y, o.box[2], o.box[3]]);
}
function collArea() {   // the map's own block rectangles become solids
  for (const b of MAPDATA.block || []) W.solids.push({ k: 'ablock', x: 0, y: 0, box: b.slice(0, 4) });
}
const collFree = (x, y) => { const F = MAPDATA && MAPDATA.free; if (!F) return false; for (const b of F) if (x >= b[0] && x < b[0] + b[2] && y >= b[1] && y < b[1] + b[3]) return true; return false; };
