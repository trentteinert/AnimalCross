'use strict';
// Colliders you can edit in the map editor (Collisions tool: js/editor.js).
//   Object colliders: one set of boxes per kind of object (a kind = its k and its variant, e.g. 'bldg:thrift', 'mprop:case_tall', 'decor:3').
//     Changing them changes every copy of that object, on every map. Kept in maps/colliders.json: { kinds: { 'bldg:thrift': [[x, y, w, h], ...] } },
//     boxes relative to the object's own spot (its x, y). A kind with no entry keeps the collider the game gives it (SOLIDS, its art's collision boxes...).
//   Area colliders: per map, in the map file: block (solid rectangles anywhere) and free (walkable whatever the ground or the museum's walls say there).
// A collider is a box [x, y, w, h], a round one [x, y, w, h, 1] (the oval inside that box), or a lassoed shape { p: [[x, y], ...] } (a polygon).
const COLL = { kinds: {} };
const collKey = s => s.k + ':' + (s.v ?? s.n ?? s.d ?? s.kind ?? '');
const COLL_LABEL = key => { const [k, v] = key.split(':'); const L = typeof LABELS !== 'undefined' && LABELS[k] || k; return v ? L + ' (' + String(v).replace(/_/g, ' ') + ')' : L; };

function collApply(s, inst, n0) {   // after an object is put in the world: its solids (W.solids from n0 on) are tagged with it, or swapped for the edited ones
  if (!inst) return; const key = collKey(s); inst.ckey = key;
  for (let i = n0; i < W.solids.length; i++) W.solids[i].inst = inst;
  const ov = COLL.kinds[key]; if (!ov) return;
  W.solids.splice(n0);
  for (const b of ov) W.solids.push(collSolid(b, { k: inst.k, x: inst.x, y: inst.y, inst, owner: inst.gate ? inst : undefined, ovr: true }));
  if (inst.k === 'bldg' && inst.X0 !== undefined) {   // a building: inside starts at the inner face of its back wall (the wide box along the top), so standing behind the shop, however far its wall lets you in, is still outdoors
    const top = Math.min(...ov.map(b => b[1])), back = ov.filter(b => b[1] <= top + 2 && b[2] > (inst.X1 - inst.X0) * 0.6).sort((a, b) => b[2] - a[2])[0];
    inst.Yback = back ? inst.y + back[1] + back[3] : null;
  }
}
function collBoxes(inst) {   // this object's colliders now, relative to its spot
  return W.solids.filter(o => o.inst === inst).map(o => o.src ? JSON.parse(JSON.stringify(o.src)) : [o.x + o.box[0] - inst.x, o.y + o.box[1] - inst.y, o.box[2], o.box[3]]);
}
const collBound = b => { if (!b.p) return b.slice(0, 4); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of b.p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return [x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)]; };
function collSolid(b, o) {   // a collider (box, round box or lassoed shape) as a solid, relative to o.x, o.y
  o.box = collBound(b); if (b.p) { o.shape = 'poly'; o.poly = b.p; o.src = b; } else if (b[4]) { o.shape = 'oval'; o.src = b; } return o;
}
function collShapeHit(o, x0, y0, x1, y1) {   // does the rectangle x0..x1, y0..y1 (world) touch this round or lassoed collider?
  if (o.shape === 'oval') { const [bx, by, w, h] = o.box, cx = o.x + bx + w / 2, cy = o.y + by + h / 2, rx = w / 2, ry = h / 2, nx = clamp(cx, x0, x1), ny = clamp(cy, y0, y1); return ((nx - cx) / rx) ** 2 + ((ny - cy) / ry) ** 2 <= 1; }
  const P = o.poly.map(([x, y]) => [x + o.x, y + o.y]), inside = (px, py) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c; } return c; };
  if (inside(x0, y0) || inside(x1, y0) || inside(x0, y1) || inside(x1, y1) || inside((x0 + x1) / 2, (y0 + y1) / 2)) return true;   // a corner (or the middle) of yours in the shape
  for (const [px, py] of P) if (px >= x0 && px <= x1 && py >= y0 && py <= y1) return true;   // a point of the shape in yours
  const seg = (ax, ay, bx, by, cx, cy, dx, dy) => { const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (!d) return false; const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d; return t >= 0 && t <= 1 && u >= 0 && u <= 1; };
  const E = [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) for (const e of E) if (seg(P[j][0], P[j][1], P[i][0], P[i][1], ...e)) return true;   // an edge crossing
  return false;
}
function collArea() {   // the map's own block rectangles become solids
  for (const b of MAPDATA.block || []) W.solids.push(collSolid(b, { k: 'ablock', x: 0, y: 0 }));
}
const collFree = (x, y) => { const F = MAPDATA && MAPDATA.free; if (!F) return false; for (const b of F) { const r = collBound(b); if (x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3] && (!(b.p || b[4]) || collShapeHit(collSolid(b, { x: 0, y: 0 }), x, y, x, y))) return true; } return false; };
