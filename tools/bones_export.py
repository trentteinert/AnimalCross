#!/usr/bin/env python3
"""The big community find (10 Dec): the T-Rex's pieces drawn in tools/src/Community_find.aseprite, each laid in the 2x2 hole of the "Quad" group
(cells 96..128 x 48..80, last frame). Each piece is cut as the whole 32x32 block, so it sits in the hole where it was drawn.
Writes assets/props/bones.png: the pieces side by side, 32x32 each, in BONE_PIECES order (js/bigfind.js).   Run:  python3 tools/bones_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_frames import read_frames
from PIL import Image
PIECES = ['Head', 'Left arm', 'Right arm', 'Left leg', 'Right leg', 'Tail']
W, H, L, F, _ = read_frames('tools/src/Community_find.aseprite'); k = len(F) - 1; by = {l['name']: i for i, l in enumerate(L)}
out = Image.new('RGBA', (32 * len(PIECES), 32))
for n, name in enumerate(PIECES):
    c = F[k].get(by[name]) or next(f[by[name]] for f in F if f.get(by[name]) is not None)
    out.paste(c.crop((96, 48, 128, 80)), (32 * n, 0))
out.save('assets/props/bones.png'); print('wrote assets/props/bones.png')
