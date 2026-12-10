#!/usr/bin/env python3
"""Quality stars on the museum cases' drawers (tools/src/Museum_inside_expanded.aseprite, layers 'Stars 1', 'Stars 1x2', 'Empty stars ix2').
assets/museum/stars.png: row 0 = the small drawer of a 1x1 case, row 1 = a wide drawer (2x1 / 2x2 cases); column n = n of 3 stars lit (0..3).
Each cell is 10x4. In the game a drawer's top-left is at (4, h-9) of the case sprite (the second drawer at x 19).
Run: python3 tools/stars_export.py"""
import sys, json; sys.path.insert(0, 'tools')
from ase_frames import read_frames
from PIL import Image
W, H, L, F, _ = read_frames('tools/src/Museum_inside_expanded.aseprite')
lay = {l['name']: i for i, l in enumerate(L)}
GOLD = {(129, 140, 139): (231, 192, 100), (83, 95, 112): (204, 157, 80)}
GREY = {v: k for k, v in GOLD.items()}
CW, CH = 10, 4
def grab(name, x):
    return F[0][lay[name]].crop((x, 573, x + CW, 573 + CH))
def recol(im, m, cols):
    o = im.copy(); px = o.load()
    for x in range(CW):
        if x not in cols: continue
        for y in range(CH):
            p = px[x, y]
            if p[3] and p[:3] in m: px[x, y] = m[p[:3]] + (p[3],)
    return o
def groups(im):   # the stars: runs of non-empty columns
    used = [any(im.getpixel((x, y))[3] for y in range(CH)) for x in range(CW)]; gs, cur = [], []
    for x, u in enumerate(used):
        if u: cur.append(x)
        elif cur: gs.append(cur); cur = []
    if cur: gs.append(cur)
    return gs
out = Image.new('RGBA', (CW * 4, CH * 2))
for row, src in enumerate([grab('Stars 1', 187), grab('Stars 1x2', 235)]):
    lit = recol(src, GOLD, range(CW)); gs = groups(lit); assert len(gs) == 3, gs
    for n in range(4):
        dark = {x for g in gs[n:] for x in g}
        out.paste(recol(lit, GREY, dark), (n * CW, row * CH))
out.save('assets/museum/stars.png')
print('stars.png', out.size)
