#!/usr/bin/env python3
"""The season's exhibit in the museum (tools/src/Museum_inside_expanded.aseprite, the 'Seasonal exhibit' layers) -> assets/museum/season.png + season.json.
Frames side by side, all the same box: 0 the stand (its progress bar empty), 1 the feet's shadows, 2-9 the skeleton built up in eight steps, 10 the bar's fill.
season.json: x, y (the box's top left on the museum map: the file is drawn 9 px right and 4 up of the map, as tools/museum_expanded_export.py places it), w, h, n (steps), bar [x, y, w, h] in the box, solid [x, y, w, h] in the box."""
import sys, json
sys.path.insert(0, 'tools')
from ase_frames import read_frames
from PIL import Image
W, H, L, F, d = read_frames('tools/src/Museum_inside_expanded.aseprite'); fr = F[0]
lay = lambda n: fr[next(i for i, l in enumerate(L) if l['name'] == n)]
def comb(*ns):
    o = Image.new('RGBA', (W, H))
    for n in ns: o.alpha_composite(lay(n))
    return o
STEPS = [('Seasonal exhibit (2)',), ('Seasonal exhibit (2)', 'Seasonal exhibit (3)'), ('Layer 79', 'Seasonal exhibit (3)'), ('Layer 79', 'Seasonal exhibit (4)'),
         ('Seasonal exhibit (5)',), ('Seasonal exhibit (6)',), ('Seasonal exhibit (7)',), ('Seasonal exhibit',)]   # (the left foot, both feet, a leg, both legs, then the body growing to the whole T-Rex)
stand, bar, shadow = lay('Layer 11').copy(), lay('Progress bar'), lay('Layer 80')
FILL = (193, 108, 85); TRACK = (96, 66, 62)   # the bar's red inside; drawn empty on the stand, filled by the game
bx = bar.getbbox(); sp = stand.load(); bp = bar.load()
for y in range(bx[1], bx[3]):
    for x in range(bx[0], bx[2]):
        if bp[x, y][3] and bp[x, y][:3] == FILL: sp[x, y] = TRACK + (255,)
fill = Image.new('RGBA', (W, H))
for y in range(bx[1], bx[3]):
    for x in range(bx[0], bx[2]):
        if bp[x, y][3] and bp[x, y][:3] == FILL: fill.putpixel((x, y), bp[x, y])
fb = fill.getbbox()
frames = [stand, shadow] + [comb(*s) for s in STEPS] + [fill]
box = [min(f.getbbox()[0] for f in frames), min(f.getbbox()[1] for f in frames), max(f.getbbox()[2] for f in frames), max(f.getbbox()[3] for f in frames)]
w, h = box[2] - box[0], box[3] - box[1]; out = Image.new('RGBA', (w * len(frames), h))
for i, f in enumerate(frames): out.alpha_composite(f.crop(box), (i * w, 0))
out.save('assets/museum/season.png')
sb = stand.getbbox()
json.dump({'x': box[0] + 9, 'y': box[1] - 4, 'w': w, 'h': h, 'n': len(STEPS), 'bar': [fb[0] - box[0], fb[1] - box[1], fb[2] - fb[0], fb[3] - fb[1]],
           'solid': [sb[0] - box[0], sb[1] - box[1] + 14, sb[2] - sb[0], sb[3] - sb[1] - 14]}, open('assets/museum/season.json', 'w'))
print(json.load(open('assets/museum/season.json')))
