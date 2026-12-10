#!/usr/bin/env python3
"""The dug holes drawn in tools/src/Holes.aseprite (10 Dec), on a 16 px grid like the game's tiles:
  frames 1-4: a hole opening up as you dig (the single one at cell 32,32); frame 5: finished holes, joined where they sit side by side
  (a pair, two L shapes and a 2x2 block: groups "Single and pair", "3top L", "3 lower L", "Quad").
Cut into 8x8 corners like an autotile: each corner of a hole looks one of five ways, by its neighbours on that corner's side and above/below it
  (none, above/below only, beside only, both but not the diagonal, both and the diagonal, and above/below or beside with a hole on the diagonal). Corners the file has no example of are the mirror image
  (left <-> right only: the shading is top to bottom) of the other side's.
Writes assets/tiles/holes.png: row 0 the 4 opening frames (16x16), row 1 the corners: 4 corners (TL TR BL BR) x 7 kinds (KINDS), 8x8 each.
Run:  python3 tools/holes_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_frames import read_frames
from PIL import Image, ImageOps
W, H, L, F, _ = read_frames('tools/src/Holes.aseprite')
def frame(k):
    im = Image.new('RGBA', (W, H))
    for i, l in enumerate(L):
        if l['type'] == 0 and l['lv'] > 0 and F[k].get(i) is not None: im.alpha_composite(F[k][i])
    return im
fin = frame(4)
GROUPS = [[(32, 16), (32, 32)], [(64, 16), (80, 16), (64, 32)], [(96, 16), (96, 32), (112, 32)], [(96, 48), (112, 48), (96, 64), (112, 64)]]   # each example's cells (top-left corners)
KINDS = ['none', 'v', 'h', 'vh', 'full', 'vd', 'hd']   # vd, hd: joined above/below (or beside) with a hole on the diagonal too: the inside curve of an L reaches into this corner
CORN = {'TL': (0, 0, -1, -1), 'TR': (8, 0, 1, -1), 'BL': (0, 8, -1, 1), 'BR': (8, 8, 1, 1)}   # x, y in the cell; which side (dx) and which way up/down (dy) its neighbours are
got = {}
for cells in GROUPS:
    S = set(cells)
    for (x, y) in cells:
        for c, (ox, oy, dx, dy) in CORN.items():
            v = (x, y + 16 * dy) in S; h = (x + 16 * dx, y) in S; dg = (x + 16 * dx, y + 16 * dy) in S
            k = 'full' if v and h and dg else 'vh' if v and h else ('vd' if dg else 'v') if v else ('hd' if dg else 'h') if h else 'none'
            got.setdefault((c, k), fin.crop((x + ox, y + oy, x + ox + 8, y + oy + 8)))
MIR = {'TL': 'TR', 'TR': 'TL', 'BL': 'BR', 'BR': 'BL'}
out = Image.new('RGBA', (4 * len(KINDS) * 8, 24))
for f in range(4): out.paste(frame(f).crop((32, 32, 48, 48)), (16 * f, 0))
for ci, c in enumerate(CORN):
    for ki, k in enumerate(KINDS):
        im = got.get((c, k))
        if im is None: im = ImageOps.mirror(got[(MIR[c], k)]); print('mirrored', c, k)
        out.paste(im, ((ci * len(KINDS) + ki) * 8, 16))
out.save('assets/tiles/holes.png'); print('wrote assets/tiles/holes.png')
