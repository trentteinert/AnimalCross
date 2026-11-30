#!/usr/bin/env python3
"""The collection log window drawn in tools/src/Clog.aseprite (128 x 172), cut for the game (assets/ui/clog/): bg (the frame, title box, close box, grid panel,
big picture box and tier boxes), tab (one tab, stretched to fit in the game), slot (one item slot), arrow_l / arrow_r (the page arrows). Positions are in js/hud.js (CLOG).
Run:  python3 tools/clog_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_tiles import read_all
from PIL import Image
W, H, L, I = read_all('tools/src/Clog.aseprite'); by = {l['name']: i for i, l in enumerate(L)}
bg = Image.new('RGBA', (W, H))
for n in ['Layer 1', 'Layer 2', 'Layer 2 (2)', 'Layer 2 (3)', 'Layer 5', 'Layer 7']: bg.alpha_composite(I[by[n]])
bg.save('assets/ui/clog/bg.png')
tab = I[by['Layer 2 (4)']].crop((11, 25, 42, 37)); tab.save('assets/ui/clog/tab.png')     # 31 x 12
on = tab.copy(); px = on.load(); fill = px[15, 5]
for x in range(1, on.width - 1): px[x, on.height - 1] = fill   # the chosen tab: open at the bottom, joined to the panel below
on.save('assets/ui/clog/tab_on.png')
I[by['Layer 3']].crop((10, 37, 30, 56)).save('assets/ui/clog/slot.png')         # 20 x 19
I[by['Layer 6']].crop(I[by['Layer 6']].getbbox()).save('assets/ui/clog/arrow_l.png')
I[by['Layer 4']].crop(I[by['Layer 4']].getbbox()).save('assets/ui/clog/arrow_r.png')
print('ok')
