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
grass = Image.new('RGBA', (W, H)); grass.alpha_composite(I[kids['Tilemap Layer 3']]); grass.alpha_composite(I[col])
GX, GY = 22, 151   # the grid the grass is drawn on: cell (i, j) is at GX + 16 i, GY + 16 j
F = set()   # the L's cells
for x in (54, 70, 86): F.add((x, 151))
for y in (167, 183, 199):
    for x in (22, 38, 54, 70, 86): F.add((x, y))
for y in (215, 231):
    for x in (22, 38): F.add((x, y))
cell = lambda x, y: (GX + (x - GX) // 16 * 16, GY + (y - GY) // 16 * 16)
def piece(src, cx, cy, qx, qy, mirror=False):   # the quarter (qx, qy in 0/1) of the cell at cx, cy, with the margin around it that lies in empty cells
    x0, y0 = cx + qx * 8 - 8, cy + qy * 8 - 8; out = Image.new('RGBA', (24, 24)); p = src.load(); o = out.load()
    for y in range(24):
        for x in range(24):
            sx, sy = x0 + x, y0 + y; inq = 8 <= x < 16 and 8 <= y < 16
            if not inq and cell(sx, sy) in F: continue
            if 0 <= sx < W and 0 <= sy < H: o[x, y] = p[sx, sy]
    return out.transpose(Image.FLIP_LEFT_RIGHT) if mirror else out
# [outer, edge along top/bottom, edge along the side, inner, plain] for each quarter: (cell, quarter, mirrored)
Q = {'tl': [((54, 151), 0, 0), ((70, 151), 0, 0), ((22, 183), 0, 0), ((54, 167), 0, 0), ((70, 183), 0, 0)],
     'tr': [((86, 151), 1, 0), ((70, 151), 1, 0), ((86, 183), 1, 0), ((54, 167), 0, 1), ((70, 183), 1, 0)],
     'bl': [((22, 231), 0, 1), ((70, 199), 0, 1), ((22, 183), 0, 1), ((38, 199), 1, 1), ((70, 183), 0, 1)],
     'br': [((38, 231), 1, 1), ((70, 199), 1, 1), ((86, 183), 1, 1), ((38, 199), 1, 1), ((70, 183), 1, 1)]}
out = Image.new('RGBA', (20 * 24, 64)); k = 0
for q in ('tl', 'tr', 'bl', 'br'):
    for n, ((cx, cy), a, b) in enumerate(Q[q]):
        qx, qy = (1 if q[1] == 'r' else 0), (1 if q[0] == 'b' else 0)
        if q == 'tr' and n == 3: pc = piece(grass, cx, cy, 0, 0, True)   # (no inner corner to the top right in the drawing: the top left one, mirrored)
        elif q == 'bl' and n == 3: pc = piece(grass, cx, cy, 1, 1, True)   # (nor to the bottom left: the bottom right one, mirrored)
        else: pc = piece(grass, cx, cy, qx, qy)
        out.alpha_composite(pc, (k * 24, 0)); k += 1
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
