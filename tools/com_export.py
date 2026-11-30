#!/usr/bin/env python3
"""The community window drawn in tools/src/Community_page.aseprite, cut for the game (assets/ui/com/): frame (4 px corners), panel (3 px corners), close, tab_on / tab.
The segmented progress bar is drawn by the game at any width (js/hud.js comBar), in the colours and with the ragged leading edge of the one in the file.
Run:  python3 tools/com_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_tiles import read_all
W, H, L, I = read_all('tools/src/Community_page.aseprite'); by = {l['name']: i for i, l in enumerate(L)}
cut = lambda n: I[by[n]].crop(I[by[n]].getbbox())
for n, f in [('Layer 1', 'frame'), ('Layer 4', 'panel'), ('Layer 2', 'close'), ('Layer 6', 'tab_on'), ('Layer 5', 'tab')]: cut(n).save('assets/ui/com/%s.png' % f)
print('ok')
