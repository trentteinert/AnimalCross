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
# pets: one layer per way it faces (and its idle), three frames each -> assets/chars/pet_<id>.png: a row per pose (PET_ROWS order), every cell the same size,
# the feet at the middle of the cell's bottom. npc.json 'pets': {id: {w, h, n, rows}}
PETS = {'bones': {'w': 'Bones w', 'e': 'Pones e', 's': 'Bones s', 'n': 'Bones n', 'idle': 'Bones idle'}}
meta['pets'] = {}
for pid, rows in PETS.items():
    lay = {k: next(i for i, l in enumerate(L) if l['name'] == n) for k, n in rows.items()}
    boxes = {k: [f[li].getbbox() for f in F if f.get(li) is not None and f[li].getbbox()] for k, li in lay.items()}
    cw = max(max(b[2] for b in bs) - min(b[0] for b in bs) for bs in boxes.values()) + 2; ch = max(max(b[3] for b in bs) - min(b[1] for b in bs) for bs in boxes.values())
    order = list(rows); out = Image.new('RGBA', (cw * len(F), ch * len(order)))
    for r, k in enumerate(order):
        bs = boxes[k]; x0 = min(b[0] for b in bs); x1 = max(b[2] for b in bs); y1 = max(b[3] for b in bs)
        for i, f in enumerate(F):
            im = f[lay[k]].crop((x0, y1 - ch, x1, y1)); out.alpha_composite(im, (i * cw + (cw - (x1 - x0)) // 2, r * ch))
    out.save('assets/chars/pet_%s.png' % pid); meta['pets'][pid] = {'w': cw, 'h': ch, 'n': len(F), 'rows': order}
json.dump(meta, open('assets/chars/npc.json', 'w'))
print(meta['pets'])

# Talk-box faces drawn facing you (12 Dec): a layer's frame where it has one (the middle) -> assets/chars/<id>_front.png (js/express.js KEEPERS.<name>.img)
FRONTS = {'kudo': 'Kudo', 'bits': 'Bits'}   # file id: the layer's name starts with this
try:
    from ase_frames import read_frames as _rf
    _W, _H, _L, _F, _d = _rf('tools/src/Characters.aseprite')
    for fid, pre in FRONTS.items():
        _k = [i for i, l in enumerate(_L) if l['name'].strip().startswith(pre)]
        _fr = [f for f in (1, 0, 2) if _k and _k[0] in _F[f] and _F[f][_k[0]].getbbox()]
        if _fr: _im = _F[_fr[0]][_k[0]]; _im.crop(_im.getbbox()).save('assets/chars/%s_front.png' % fid); print(fid + '_front', _im.getbbox())
except Exception as e: print('fronts: skipped', e)
