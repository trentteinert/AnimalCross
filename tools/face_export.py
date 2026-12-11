#!/usr/bin/env python3
"""Talk-box faces cut from a room as the game draws it (the room's back wall, then its parts in order), for townsfolk who are seen behind something.
  face_bob.png: Bob in Bits 'n Bobs at the end of his peek (frame 3), behind the hanging lamp: just the two of them on the talk box's green. 20 x 20 like the other faces (js/express.js).
Run after tools/buildings_export.py:  python3 tools/face_export.py"""
import json
from PIL import Image
FACES = {'bob': ('bits', {'bob': 3}, (7, 38), [12, 14])}   # id: (building, {part tag: frame}, the crop's top left in the room, the parts to draw (in the room's order: Bob, then the lamp over him))
BG = (207, 224, 192, 255)   # the talk box's green (#cfe0c0)
B = json.load(open('assets/bldg/bldg.json'))['b']
for fid, (b, frames, (x, y), keep) in FACES.items():
    m, at = B[b], Image.open('assets/bldg/%s_parts.png' % b).convert('RGBA'); im = Image.new('RGBA', Image.open('assets/bldg/%s_in.png' % b).size, BG)
    for i, p in enumerate(m['parts']):
        if i not in keep: continue
        f = min(frames.get(p[6], 0), p[5] - 1) if len(p) > 6 else 0
        im.alpha_composite(at.crop((p[4] + f * (p[2] + 1), 0, p[4] + f * (p[2] + 1) + p[2], p[3])), (p[0], p[1]))
    im.crop((x, y, x + 20, y + 20)).save('assets/chars/face_%s.png' % fid)
print('wrote', len(FACES))
