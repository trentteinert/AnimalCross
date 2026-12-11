#!/usr/bin/env python3
"""Townsfolk with their own art: tools/src/Characters.aseprite -> assets/chars/npc_<id>.png (the frames side by side) + assets/chars/npc.json.
Each character is one layer, its frames the file's frames. npc.json: {id: {w, h, n, ax, ay}}: frame size, how many, and the feet (the middle of the bottom row) in a frame."""
import json, sys
sys.path.insert(0, 'tools')
from ase_frames import read_frames
from PIL import Image
W, H, L, F, durs = read_frames('tools/src/Characters.aseprite')
CHARS = {'sam': 'Speedy sam', 'curator': 'Museum curator', 'fran': 'Fossil fran'}
meta = {}
for cid, lname in CHARS.items():
    li = next(i for i, l in enumerate(L) if l['name'] == lname)
    fr = [f[li] for f in F if f.get(li) is not None]
    bb = [im.getbbox() for im in fr]; x0 = min(b[0] for b in bb); y0 = min(b[1] for b in bb); x1 = max(b[2] for b in bb); y1 = max(b[3] for b in bb)
    w, h = x1 - x0, y1 - y0; out = Image.new('RGBA', (w * len(fr), h))
    for i, im in enumerate(fr): out.alpha_composite(im.crop((x0, y0, x1, y1)), (i * w, 0))
    out.save('assets/chars/npc_%s.png' % cid)
    first = fr[0].crop((x0, y0, x1, y1)); xs = [x for x in range(w) if any(first.getpixel((x, y))[3] for y in range(h - 8, h))]   # (the legs: the bottom 8 rows)
    meta[cid] = {'w': w, 'h': h, 'n': len(fr), 'ax': round((min(xs) + max(xs) + 1) / 2) if xs else w // 2, 'ay': h}
json.dump(meta, open('assets/chars/npc.json', 'w'))
print(meta)
