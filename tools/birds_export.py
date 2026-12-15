#!/usr/bin/env python3
"""Birds (tools/src/Birds.aseprite) -> assets/props/birds.png: one row per bird, 7 flap frames each, cropped to the row's box over all frames (so frames stay aligned).
Rows: blue, red, tan (small birds), duck. assets/props/birds.json: each row's y, cell w, h.   Run: python3 tools/birds_export.py"""
import sys, json
sys.path.insert(0, 'tools')
from ase_frames import read_frames
from PIL import Image
W, H, L, F, *_ = read_frames('tools/src/Birds.aseprite')
ROWS = [('blue', 'Layer 3 (3)'), ('red', 'Layer 3 (4)'), ('tan', 'Layer 3 (5)'), ('duck', 'Layer 4'), ('gull', 'Seagull')]   # (by layer name: 13 Dec, the seagull added; new layers no longer shift them)
cells = []
LN = {l['name']: k for k, l in enumerate(L)}
for n, i in ROWS:
    i = LN[i]
    bbs = [F[k][i].getbbox() for k in range(len(F)) if F[k].get(i) is not None and F[k][i].getbbox()]
    bb = (min(b[0] for b in bbs), min(b[1] for b in bbs), max(b[2] for b in bbs), max(b[3] for b in bbs))
    cells.append((n, i, bb))
SW = max(b[2] - b[0] for _, _, b in cells) * len(F); SH = sum(b[3] - b[1] for _, _, b in cells)
sheet = Image.new('RGBA', (SW, SH)); meta = {}; y = 0
for n, i, bb in cells:
    w, h = bb[2] - bb[0], bb[3] - bb[1]
    for k in range(len(F)):
        if F[k].get(i) is not None: sheet.alpha_composite(F[k][i].crop(bb), (k * w, y))
    meta[n] = {'y': y, 'w': w, 'h': h, 'n': len(F)}; y += h
im = next(F[k][LN['Duck in water']] for k in range(len(F)) if F[k].get(LN['Duck in water']) is not None); im.crop(im.getbbox()).save('assets/props/duck_water.png')   # (13 Dec) a duck floating on the water (js/sky.js duckDraw)
sheet.save('assets/props/birds.png'); json.dump(meta, open('assets/props/birds.json', 'w')); print(meta)
# (14 Dec) butterflies: two layers ('Butterfly vertical', '1utterfly horizontal': flying up/down or sideways), wings shut and open in frames 1-2 ->
# assets/props/butterfly.png: a row each (vertical, horizontal), 2 cells of 2x2, the frames lined up in the row's box (js/critters.js)
BF = [LN[n] for n in ('Butterfly vertical', '1utterfly horizontal') if n in LN]
if BF:
    bsheet = Image.new('RGBA', (4, 2 * len(BF)))
    for r, i in enumerate(BF):
        fr = [F[k][i] for k in range(len(F)) if F[k].get(i) is not None and F[k][i].getbbox()][:2]
        bbs = [f.getbbox() for f in fr]; x0, y0 = min(b[0] for b in bbs), min(b[1] for b in bbs)
        for c, f in enumerate(fr): bsheet.alpha_composite(f.crop((x0, y0, x0 + 2, y0 + 2)), (c * 2, r * 2))
    bsheet.save('assets/props/butterfly.png'); print('butterfly', bsheet.size)
