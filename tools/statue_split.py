#!/usr/bin/env python3
"""The east wing's statue, cut from its finished picture (tools/src/Museum_expanded.aseprite, 'Standing sculpture' > Layer 11) into the six pieces you donate.
Each pixel of the finished statue goes to the piece whose own drawing ('Sculpture parts': Head, Torso, Left arm, Rightarm, Left leg, Right leg) covers it, or else to
the nearest one; so the pieces fit together exactly into the finished statue. Writes the six pictures into assets/museum/decor.png (a row of their own) and decor.json,
and moves the six objects in maps/museum.json to where they stand. The statue's shadow (Layer 12) only shows once all six are on show (js/art.js).
Run:  python3 tools/statue_split.py"""
import sys, json; sys.path.insert(0, 'tools')
import numpy as np
from ase_tiles import read_all
from PIL import Image
W, H, L, I = read_all('tools/src/Museum_expanded.aseprite')
COMPLETE = 59; PARTS = {65: 'left_leg', 66: 'right_leg', 61: 'torso', 63: 'left_arm', 64: 'right_arm', 62: 'head'}
OX, OY = -9, 36   # the museum map's origin in the drawing (tools/museum_expanded_export.py)
full = np.array(I[COMPLETE]); A = full[:, :, 3] > 0
own = {k: np.array(I[i])[:, :, 3] > 0 for i, k in PARTS.items()}
ys, xs = np.nonzero(A); who = {}
pts = {k: np.argwhere(m) for k, m in own.items()}
for y, x in zip(ys, xs):
    hit = [k for k in PARTS.values() if own[k][y, x]]
    if len(hit) == 1: who[(y, x)] = hit[0]; continue
    cand = hit or list(PARTS.values())   # (covered by two or none: the closest piece's own drawing wins)
    who[(y, x)] = min(cand, key=lambda k: np.min(np.abs(pts[k][:, 0] - y) + np.abs(pts[k][:, 1] - x)) if len(pts[k]) else 1e9)
dec = Image.open('assets/museum/decor.png').convert('RGBA'); D = json.load(open('assets/museum/decor.json'))
row = dec.height + 1; pieces = {}
for k in PARTS.values():
    im = np.zeros_like(full)
    for (y, x), kk in who.items():
        if kk == k: im[y, x] = full[y, x]
    p = Image.fromarray(im, 'RGBA'); b = p.getbbox(); pieces[k] = (p.crop(b), b)
wtot = sum(c.width + 1 for c, _ in pieces.values()); hmax = max(c.height for c, _ in pieces.values())
out = Image.new('RGBA', (max(dec.width, wtot), row + hmax)); out.alpha_composite(dec, (0, 0)); x = 0; M = json.load(open('maps/museum.json'))
for k, (c, b) in pieces.items():
    out.alpha_composite(c, (x, row)); n = 'statue_' + k; cxm = (b[0] + b[2]) // 2
    D[n] = {'sx': x, 'sy': row, 'w': c.width, 'h': c.height, 'ax': cxm - b[0], 'ay': c.height, 'solid': 0, 'label': 'Statue ' + k.replace('_', ' ')}; x += c.width + 1
    for o in M['objects']:
        if o.get('n') == n: o['x'] = int(cxm - OX); o['y'] = int(b[3] - OY)
out.save('assets/museum/decor.png'); json.dump(D, open('assets/museum/decor.json', 'w'), separators=(',', ':')); json.dump(M, open('maps/museum.json', 'w'), separators=(',', ':'))
print({k: (c.size, b) for k, (c, b) in pieces.items()})
