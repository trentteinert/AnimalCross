#!/usr/bin/env python3
"""The backpack window drawn in tools/src/Backpack.aseprite, cut for the game (assets/ui/bag/): frame (the panel, 4 px corners, stretched to fit the slots),
slot (one 16 x 16 slot), filter (the sort button, 7 x 7), tip (the dropdown under the panel's bottom right corner, 67 x 41, fixed size), tipbox (its 28 x 28 picture box).
Positions are in js/hud.js (HUD.p_bag).   Run:  python3 tools/bag_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_tiles import read_all
W, H, L, I = read_all('tools/src/Backpack.aseprite'); by = {l['name']: i for i, l in enumerate(L)}
cut = lambda n: I[by[n]].crop(I[by[n]].getbbox())
cut('Layer 1').save('assets/ui/bag/frame.png'); cut('Layer 4').save('assets/ui/bag/filter.png')
I[by['Layer 3']].crop((5, 15, 21, 31)).save('assets/ui/bag/slot.png')
tip = I[by['Layer 1 (2)']].crop((31, 34, 98, 75)); tip.alpha_composite(I[by['Layer 5']].crop((31, 34, 98, 75))); tip.save('assets/ui/bag/tip.png')
print('ok')
