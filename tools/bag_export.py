#!/usr/bin/env python3
"""The backpack window drawn in tools/src/Backpack.aseprite, cut for the game (assets/ui/bag/): frame (the panel, 4 px corners, stretched to fit the slots),
slot (one 16 x 16 slot), filter (the sort button, 7 x 7), tip (the dropdown a pixel under the panel, flush with its right edge, 65 x 39, with its 28 x 28 picture box), thin (the same thin-bordered box for any dropdown).
Positions are in js/hud.js (HUD.p_bag).   Run:  python3 tools/bag_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_tiles import read_all
W, H, L, I = read_all('tools/src/Backpack.aseprite'); by = {l['name']: i for i, l in enumerate(L)}
cut = lambda n: I[by[n]].crop(I[by[n]].getbbox())
cut('Layer 1').save('assets/ui/bag/frame.png'); cut('Layer 4').save('assets/ui/bag/filter.png')
I[by['Layer 3']].crop((5, 15, 21, 31)).save('assets/ui/bag/slot.png')
box = (33, 37, 98, 76)   # the dropdown: a rounded thin-bordered box a pixel below the panel (the stray marks above it in the file are left out)
base = I[by['Layer 1 (2)']].crop(box); base.save('assets/ui/bag/thin.png')   # the thin-bordered box every dropdown uses (3 px corners)
tip = base.copy(); tip.alpha_composite(I[by['Layer 5']].crop(box)); tip.save('assets/ui/bag/tip.png')   # the backpack's dropdown, with its picture box
print('ok')
