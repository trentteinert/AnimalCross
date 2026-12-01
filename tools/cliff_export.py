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
o.save('assets/tiles/cliff.png'); # the whole cliff as drawn (both plateaus, their faces and the two side stairs): assets/tiles/cliff_pair.png, placed whole by the game ('cliffpair'), which walks it
# with the heights measured from the drawing: the left top 24 px up, the right top 9 px up, a stair down from the left top to the right top, and one from the right top to the ground
comp = Image.new('RGBA', (W, H))
for i, l in enumerate(L):
    if i in I and l['vis'] and l['parent'] is not None and L[l['parent']]['name'] == 'Cliff': comp.alpha_composite(I[i])   # (the plateaus and faces only: the stairs are drawn as their own pieces, below)
full = Image.new('RGBA', (W, H))
for i, l in enumerate(L):
    if i in I and l['vis'] and l['parent'] is not None and (L[l['parent']]['name'] == 'Cliff' or (L[l['parent']]['parent'] is not None and L[L[l['parent']]['parent']]['name'] == 'Cliff')): full.alpha_composite(I[i])
cb = full.getbbox(); full.crop(cb).save('assets/tiles/cliff_pair.png'); print('pair', cb)   # (the whole thing, stairs in their place between the grass layers, as drawn)
# the two stairs again on their own (the finished picture cut to each stair's shape), the same size and place as the whole picture: the game draws each over you or under you by where you stand
for g, n in (('Group 2 (4)', 'cliff_stair1'), ('Group 2 (3)', 'cliff_stair2')):
    gi = [i for i, l in enumerate(L) if l['name'] == g and l['parent'] is not None and L[l['parent']]['name'] == 'Cliff'][0]; st = Image.new('RGBA', (W, H))
    for i, l in enumerate(L):
        if l['parent'] == gi and l['vis'] and i in I: st.alpha_composite(I[i])
    m = st.getchannel('A').point(lambda v: 255 if v else 0); piece = Image.new('RGBA', (W, H)); piece.paste(full, (0, 0), m)   # (the finished picture where the stair is: it looks exactly as drawn, grass over it and all)
    piece.crop(cb).save('assets/tiles/%s.png' % n)
# the shadow the cliff throws on the ground around it (painted on the floor layer, the top-level 'Tilemap Layer 3', in the darker grass shade): only those pixels, the same size and place
# as the whole picture (assets/tiles/cliff_shadow.png). The game lays it into the ground under the cliff, darkening whatever ground is there by the same amount.
fl = [i for i, l in enumerate(L) if l['name'] == 'Tilemap Layer 3' and l['parent'] is None][0]; fp = I[fl].load(); sh = Image.new('RGBA', (W, H)); n = 0
for y in range(cb[1], cb[3] + 4):
    for x in range(cb[0] - 4, cb[2] + 4):
        if 0 <= x < W and 0 <= y < H and fp[x, y][:3] == (124, 144, 86) and fp[x, y][3]: sh.putpixel((x, y), (124, 144, 86, 255)); n += 1
sh.crop(cb).save('assets/tiles/cliff_shadow.png'); print('shadow', n)
print('tiles', len(tiles), 'top', (tx0, ty0, tx1, ty1), 'face', (fx0, fy0, fx1, fy1))

# the rope barriers ('Rope barriers' group, hidden in the file): eight pieces that go around a dig site (corners, top, bottom, left, right) and a short 16 px one.
# Each is cut on its 16 px grid cell (assets/tiles/rope_<name>.png) and anchored at the cell's bottom left, so they line up when placed on the grid.
ROPES = {'Layer 13 (7)': ('tl', (32, 160, 64, 192)), 'Layer 13 (5)': ('t', (80, 160, 112, 176)), 'Layer 13 (10)': ('tr', (128, 160, 160, 192)),
         'Layer 13 (9)': ('l', (16, 192, 32, 224)), 'Layer 13 (8)': ('r', (160, 192, 176, 224)),
         'Layer 13 (11)': ('bl', (32, 224, 64, 256)), 'Layer 13 (2)': ('b', (80, 240, 112, 256)), 'Layer 13 (12)': ('br', (128, 224, 160, 256)), 'Layer 13': ('short', (192, 224, 208, 240))}
rg = [i for i, l in enumerate(L) if l['name'] == 'Rope barriers'][0]
for i, l in enumerate(L):
    if l['parent'] == rg and l['name'] in ROPES and i in I:
        n, box = ROPES[l['name']]; I[i].crop(box).save('assets/tiles/rope_%s.png' % n)
print('ropes', len(ROPES))
