#!/usr/bin/env python3
"""The round action buttons drawn in tools/src/Mattock_and_brush.aseprite: a 16x16 disc with the small mattock (dig) or the small brush (brush) on it,
and the 16x16 brush icon above them. Writes assets/ui/btn_dig.png, assets/ui/btn_brush.png, assets/ui/icon_brush.png.   Run:  python3 tools/action_buttons_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_tiles import read_all
from PIL import Image
W, H, L, I = read_all('tools/src/Mattock_and_brush.aseprite'); by = {l['name']: i for i, l in enumerate(L)}
def cut(box, *names):
    im = Image.new('RGBA', (W, H))
    for n in names: im.alpha_composite(I[by[n]])
    return im.crop(box)
cut((16, 16, 32, 32), 'Layer 2', 'Layer 1 (2)').save('assets/ui/btn_dig.png')      # the disc and the small mattock
cut((0, 16, 16, 32), 'Layer 2 (2)', 'Layer 3 (2)').save('assets/ui/btn_brush.png')  # the disc and the small brush
cut((0, 0, 16, 16), 'Layer 3').save('assets/ui/icon_brush.png')                     # the big brush (the big mattock is unchanged: assets/ui/icon_mattock.png)
