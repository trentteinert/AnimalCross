#!/usr/bin/env python3
"""The collection log window (built at any size in the game from its pieces) drawn in tools/src/Clog.aseprite (128 x 172), cut for the game (assets/ui/clog/): bg (the frame, close box, grid panel,
big picture box and tier boxes), tab_on / tab (the chosen tab and the others, stretched to fit in the game), slot (one 16 x 16 item slot), arrow_l / arrow_r
(the page buttons). Positions are in js/hud.js (HUD.p_log).   Run:  python3 tools/clog_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_tiles import read_all
from PIL import Image
W, H, L, I = read_all('tools/src/Clog.aseprite'); by = {l['name']: i for i, l in enumerate(L)}
bg = Image.new('RGBA', (W, H))
for n in ['Layer 1', 'Layer 2', 'Layer 2 (3)', 'Layer 5', 'Layer 7']: bg.alpha_composite(I[by[n]])
bg.save('assets/ui/clog/bg.png')
cut = lambda n: I[by[n]].crop(I[by[n]].getbbox())
cut('Layer 2 (4)').save('assets/ui/clog/tab_on.png'); cut('Layer 2 (5)').save('assets/ui/clog/tab.png')
I[by['Layer 3']].crop((11, 33, 27, 49)).save('assets/ui/clog/slot.png')
cut('Layer 6').save('assets/ui/clog/arrow_l.png'); cut('Layer 6 (2)').save('assets/ui/clog/arrow_r.png')
for n, f in [('Layer 1', 'frame'), ('Layer 2 (3)', 'panel'), ('Layer 2', 'close'), ('Layer 5', 'big'), ('Layer 7', 'tiers')]: cut(n).save('assets/ui/clog/%s.png' % f)   # the pieces the window is built from at any size (frame: 4 px corners, panel: 3 px corners; the middles stretch)
print('ok')
