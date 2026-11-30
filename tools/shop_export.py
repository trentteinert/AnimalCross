#!/usr/bin/env python3
"""The shop window drawn in tools/src/Shop_page.aseprite, cut for the game (assets/ui/shop/): frame, panel (3 px corners), close, tab_on / tab, slot (16 x 16),
pill (the price button, 23 x 11, 3 px corners so it stretches), line (the divider colour). Rows are laid out by js/shop.js at any size.   Run:  python3 tools/shop_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_tiles import read_all
W, H, L, I = read_all('tools/src/Shop_page.aseprite'); by = {l['name']: i for i, l in enumerate(L)}
cut = lambda n: I[by[n]].crop(I[by[n]].getbbox())
for n, f in [('Layer 1', 'frame'), ('Layer 2', 'panel'), ('Layer 4', 'close'), ('Layer 6', 'pill')]: cut(n).save('assets/ui/shop/%s.png' % f)
t = I[by['Layer 3']]; t.crop((11, 21, 42, 30)).save('assets/ui/shop/tab_on.png'); t.crop((44, 21, 75, 30)).save('assets/ui/shop/tab.png')
I[by['Layer 5']].crop((11, 34, 27, 50)).save('assets/ui/shop/slot.png')
print('ok')
