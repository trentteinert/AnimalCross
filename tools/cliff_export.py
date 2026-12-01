#!/usr/bin/env python3
"""The cliff drawn in tools/src/Dig_site_cliff.aseprite ('Cliff' group), cut into a tileset: assets/tiles/cliff.png, 16 x 16 tiles in one row:
  0-8   the grass top as a 9-slice (top-left, top, top-right, left, middle, right, bottom-left, bottom, bottom-right), from the left plateau
  9-12  the stone face's top row (left end, two middles, right end) and 13-16 its bottom row; the face is 32 px tall and the grass's bottom edge hangs 12 px over it
The game builds a cliff of any size from these (js/art.js cliffSprite).   Run:  python3 tools/cliff_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_tiles import read_all
from PIL import Image
W, H, L, I = read_all('tools/src/Dig_site_cliff.aseprite')
by = {}
for i, l in enumerate(L):
    if l['parent'] is not None and L[l['parent']]['name'] == 'Cliff': by[l['name']] = i
top, face = I[by['Tilemap Layer 3']], I[by['Layer 8']]
tx0, ty0, tx1, ty1 = top.getbbox()   # the left plateau's grass
xs = [tx0, tx0 + 16, tx1 - 16]; ys = [ty0, ty0 + 16, ty1 - 16]
tiles = [top.crop((x, y, x + 16, y + 16)) for y in ys for x in xs]
fx0, fy0, fx1, fy1 = face.getbbox(); fy0 = fy1 - 32   # the face: its last 32 rows (the little squares above it are under the grass)
fcols = [fx0, fx0 + 32, fx0 + 64, fx1 - 16]
for r in (0, 16): tiles += [face.crop((x, fy0 + r, x + 16, fy0 + r + 16)) for x in fcols]
o = Image.new('RGBA', (16 * len(tiles), 16))
for k, t in enumerate(tiles): o.alpha_composite(t, (k * 16, 0))
o.save('assets/tiles/cliff.png'); print('tiles', len(tiles), 'top', (tx0, ty0, tx1, ty1), 'face', (fx0, fy0, fx1, fy1))
