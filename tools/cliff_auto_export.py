#!/usr/bin/env python3
"""The modular cliff (tools/src/Cliff_modular.aseprite: the L-shaped plateau drawn beside the two-step cliff) cut into pieces the game puts together
for any shape you paint in the editor (js/cliffs.js). assets/tiles/cliff_auto.png:
  row 0: grass, one 8 x 8 quarter of a 16 px cell per piece, with 8 px around it for the fringe that hangs over the cell's edge (24 x 24 each), 20 pieces:
         for each quarter (top left, top right, bottom left, bottom right): outer corner, edge along the top/bottom, edge along the side, inner corner, plain grass
  row 1 (y 24): the stone face under the grass's front edge, half a cell wide per piece (24 x 40 each: 8 px of margin on both sides, from 8 px above the cell's
         bottom edge down 32 px): left end, middle left half, middle right half, right end.   Run:  python3 tools/cliff_auto_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_tiles import read_all
from PIL import Image
W, H, L, I = read_all('tools/src/Cliff_modular.aseprite')
cl = [i for i, l in enumerate(L) if l['name'] == 'Cliff' and l['parent'] is None][0]
kids = {L[i]['name']: i for i in range(len(L)) if L[i]['parent'] == cl}
face = I[kids['Layer 8']]
col = [i for i, l in enumerate(L) if l['name'] == 'Tilemap Layer 4' and l['parent'] is None][0]   # the L's left arm
grass = Image.new('RGBA', (W, H)); grass.alpha_composite(I[kids['Tilemap Layer 3']]); grass.alpha_composite(I[col])   # the L (its left side, top and bottom)
low = I[kids['Layer 11']]   # the low top beside it (its rounded right side)
GX, GY = 22, 151   # the grid the L is drawn on: cell (i, j) is at GX + 16 i, GY + 16 j; the low top's cells are 101 + 16 i, 167 + 16 j
FL = set()
for x in (54, 70, 86): FL.add((x, 151))
for y in (167, 183, 199):
    for x in (22, 38, 54, 70, 86): FL.add((x, y))
for y in (215, 231):
    for x in (22, 38): FL.add((x, y))
FW = {(x, y) for x in (85, 101, 117, 133, 149) for y in (167, 183, 199, 215)}
SRC = {'L': (grass, FL, GX, GY), 'W': (low, FW, 101, 167)}
OUTER, HEDGE, VEDGE, INNER, FULL = range(5)
def piece(src, cx, cy, qx, qy, kind, mirror=False):   # the quarter (qx, qy: 0 or 1) of a cell, with the margin its fringe hangs into: an outer corner both ways out,
    img, F, gx, gy = SRC[src]; p = img.load()                # an edge only straight out, an inner corner and plain grass none (their neighbours draw those edges)
    cell = lambda x, y: (gx + (x - gx) // 16 * 16, gy + (y - gy) // 16 * 16)
    x0, y0 = cx + qx * 8 - 8, cy + qy * 8 - 8; dx, dy = (1 if qx else -1), (1 if qy else -1); out = Image.new('RGBA', (24, 24)); o = out.load()
    for y in range(24):
        for x in range(24):
            mx = -1 if x < 8 else 1 if x >= 16 else 0; my = -1 if y < 8 else 1 if y >= 16 else 0
            if mx or my:
                ok = (kind == OUTER and mx in (0, dx) and my in (0, dy)) or (kind == HEDGE and mx == 0 and my == dy) or (kind == VEDGE and my == 0 and mx == dx)
                if not ok or cell(x0 + x, y0 + y) in F: continue
            sx, sy = x0 + x, y0 + y
            if 0 <= sx < W and 0 <= sy < H: o[x, y] = p[sx, sy]
    return out.transpose(Image.FLIP_LEFT_RIGHT) if mirror else out
# for each quarter: outer corner, edge along the top/bottom, edge along the side, inner corner, plain: (source, cell, which quarter of it, mirrored)
Q = {'tl': [('L', (54, 151), 0, 0, 0), ('L', (70, 151), 0, 0, 0), ('L', (22, 183), 0, 0, 0), ('L', (54, 167), 0, 0, 0), ('L', (70, 183), 0, 0, 0)],
     'tr': [('W', (149, 167), 1, 0, 0), ('L', (70, 151), 1, 0, 0), ('W', (149, 183), 1, 0, 0), ('L', (54, 167), 0, 0, 1), ('L', (70, 183), 1, 0, 0)],
     'bl': [('L', (22, 231), 0, 1, 0), ('L', (70, 199), 0, 1, 0), ('L', (22, 183), 0, 1, 0), ('L', (38, 199), 1, 1, 1), ('L', (70, 183), 0, 1, 0)],
     'br': [('L', (38, 231), 1, 1, 0), ('L', (70, 199), 1, 1, 0), ('L', (38, 215), 1, 1, 0), ('L', (38, 199), 1, 1, 0), ('L', (70, 183), 1, 1, 0)]}
out = Image.new('RGBA', (20 * 24, 64)); k = 0
for q in ('tl', 'tr', 'bl', 'br'):
    for kind, (src, (cx, cy), a, b, m) in enumerate(Q[q]):
        out.alpha_composite(piece(src, cx, cy, a, b, kind, bool(m)), (k * 24, 0)); k += 1
# the face: halves of a 16 px column, from the cell's bottom edge - 8 down 32 px, with 8 px either side where the piece is an end
def fhalf(cx, by, h, keepL, keepR, ymin=None):
    o = Image.new('RGBA', (24, 40)); p = face.load(); q = o.load(); x0 = cx + h * 8 - 8
    for y in range(40):
        for x in range(24):
            sx, sy = x0 + x, by - 8 + y
            if (x < 8 and not keepL) or (x >= 16 and not keepR): continue
            if ymin is not None and (x < 8 or x >= 16) and sy < ymin: continue
            if 0 <= sx < W and 0 <= sy < H: q[x, y] = p[sx, sy]
    return o
for k, pc in enumerate([fhalf(22, 247, 0, True, False), fhalf(70, 215, 0, False, False), fhalf(70, 215, 1, False, False), fhalf(38, 247, 1, False, True, 247)]):
    out.alpha_composite(pc, (k * 24, 24))
out.save('assets/tiles/cliff_auto.png'); print('cliff_auto', out.size)
# the two stairs down a plateau's east side, as drawn (stone and the grass over it): assets/tiles/cliff_stair_15.png from a full level down to the half level
# (15 px), assets/tiles/cliff_stair_9.png from the half level to the ground (9 px). js/cliffs.js knows where each sits against the edge.
for g, n in (('Group 2 (4)', 'cliff_stair_15'), ('Group 2 (3)', 'cliff_stair_9')):
    gi = kids[g]; st = Image.new('RGBA', (W, H))
    for i, l in enumerate(L):
        if l['parent'] == gi and l['vis'] and i in I: st.alpha_composite(I[i])
    st.crop(st.getbbox()).save('assets/tiles/%s.png' % n); print(n, st.getbbox())

# The faces for every height (tools/src/Cliff_levels.aseprite: one strip per floor, each floor's face 8 px taller): assets/tiles/cliff_faces.png, a row of
# 64 px per drop of 8, 16, 24, 32 and 40 px. Each row, from 16 px above the bottom edge of the grass's cells (the grass hangs over it) down to the foot:
#   x 0-24 the left end (with the sliver of side face west of the corner), x 24-72 three middles, x 72-88 the right end tucked under grass that goes on south,
#   x 88-104 the sliver of side face east of a right-hand corner (the cell's last 8 px and 8 px beyond).
W2, H2, L2, I2 = read_all('tools/src/Cliff_levels.aseprite')
FLOORS = [('Floor I', 8, 103, 128), ('Floor 2', 8, 151, 128), ('Floor 3 (3)', 8, 215, 128), ('Floor 4', 168, 103, 288), ('Floor 5', 168, 183, 288)]   # (group, west edge x, cells' bottom y, east cap x)
fo = Image.new('RGBA', (112, 64 * 5))   # (x 104-112: the right end of a face, from the arm that goes south on the right: its cells are a row lower)
for m, (gname, ox, cb, ex) in enumerate(FLOORS):
    gi = [i for i, l in enumerate(L2) if l['name'] == gname][0]
    fl = [i for i, l in enumerate(L2) if l['parent'] == gi and l['name'].startswith('Layer 9')][0]; F = I2[fl]
    y0 = cb - 16; row = m * 64
    fo.alpha_composite(F.crop((ox - 8, y0, ox + 16, y0 + 64)), (0, row))
    for k in range(3): fo.alpha_composite(F.crop((ox + 16 * (k + 1), y0, ox + 16 * (k + 2), y0 + 64)), (24 + 16 * k, row))
    fo.alpha_composite(F.crop((ox + 64, y0, ox + 80, y0 + 64)), (72, row))
    fo.alpha_composite(F.crop((ex, y0, ex + 16, y0 + 64)), (88, row))
    fo.alpha_composite(F.crop((ox + 88, cb, ox + 96, cb + 64)), (104, row))
fo.save('assets/tiles/cliff_faces.png'); print('cliff_faces', fo.size)

# The floors are laid out like the 16-tile grass set (a tile at each corner where four cells meet, picked by which of the four are raised), but only the tiles with
# a south edge, each with its face hanging below it. assets/tiles/cliff_dual.png: a row of 64 px per floor (8 to 40 px drop), 16 px per tile: the tile and,
# under the halves that have a south edge, the face below it (face layer only, so nothing of the tiles beneath). Tiles: masks 1, 2, 3 (four of them), 6, 7, 9, 11
# (TL 1 + TR 2 + BL 4 + BR 8). The rest of the tops use the grass tile set (assets/tiles/grass.png).
DUAL = [(1, 6, 2), (2, 5, 2), (3, 1, 1), (3, 2, 1), (3, 3, 1), (3, 4, 1), (6, 8, 0), (7, 6, 0), (9, 0, 0), (11, 5, 1)]   # (mask, column, row) in each floor's strip
ORIG = [('Floor I', 0, 80), ('Floor 2', 0, 128), ('Floor 3 (3)', 0, 192), ('Floor 4', 160, 80), ('Floor 5', 160, 160)]
do = Image.new('RGBA', (16 * len(DUAL), 64 * 5))
for m, (gname, sx, sy) in enumerate(ORIG):
    gi = [i for i, l in enumerate(L2) if l['name'] == gname][0]
    kid = {L2[i]['name'][:7]: i for i in range(len(L2)) if L2[i]['parent'] == gi}
    gr, fa = I2[kid['Layer 1']], I2[kid['Layer 9']]
    for n, (mask, c, r) in enumerate(DUAL):
        x0, y0 = sx + c * 16, sy + r * 16; t = Image.new('RGBA', (16, 64))
        for half, top in ((0, 1), (1, 2)):   # (the face in the tile itself only under its raised halves: an empty half may hold the face of the tile above)
            if mask & top: t.alpha_composite(fa.crop((x0 + half * 8, y0, x0 + half * 8 + 8, y0 + 16)), (half * 8, 0))
        t.alpha_composite(gr.crop((x0, y0, x0 + 16, y0 + 16)))
        for half, top, bot in ((0, 1, 4), (1, 2, 8)):
            if mask & top and not mask & bot: t.alpha_composite(fa.crop((x0 + half * 8, y0 + 16, x0 + half * 8 + 8, y0 + 64)), (half * 8, 16))
        do.alpha_composite(t, (n * 16, m * 64))
def keep_attached(im):   # drop stray bits of a neighbouring face that the crops pick up: per tile, only pixels joined (8-way) to its top 16 px stay
    px = im.load(); W, H = im.size
    for tx in range(0, W, 16):
        for ty in range(0, H, 64):
            seen = set(); st = [(x, y) for x in range(16) for y in range(16) if px[tx + x, ty + y][3]]
            seen.update(st)
            while st:
                x, y = st.pop()
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        q = (x + dx, y + dy)
                        if 0 <= q[0] < 16 and 0 <= q[1] < 64 and q not in seen and px[tx + q[0], ty + q[1]][3]: seen.add(q); st.append(q)
            for x in range(16):
                for y in range(64):
                    if (x, y) not in seen and px[tx + x, ty + y][3]: px[tx + x, ty + y] = (0, 0, 0, 0)
    return im
keep_attached(do)
do.save('assets/tiles/cliff_dual.png'); print('cliff_dual', do.size)
