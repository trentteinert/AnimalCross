#!/usr/bin/env python3
"""tools/src/Small_objects.aseprite -> the scenery sheet and the ground bits (14 Dec).
  The plants, bushes and rocks (its groups 'small plants', 'big plants', 'warm bush', 'cool bush', 'rocks') -> tools/src/decor_sheet.png
  (then run tools/make_decor.py, which cuts that into assets/props/decor.png + decor.json as before).
  The bits lying on the ground -> assets/props/ground.png + ground.json: each separate shape of a layer is one sprite:
    'Dirt clumps' -> clump, 'Pottery shards' -> shard, 'Bone fragments' -> bone, 'Bucket', 'Trowel', 'Crates' -> bucket, trowel, crate.
  The game scatters them as it draws the ground (js/world.js groundBits): clumps on dirt, shards and bones round the dig sites, the tools mostly down in the trenches."""
import json, os, sys
import numpy as np
from scipy import ndimage
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ase_lib import read, leaves
W, H, L, I = read('tools/src/Small_objects.aseprite')
byname = lambda n: [i for i, l in enumerate(L) if l['name'] == n]
decor = Image.new('RGBA', (W, H))
for g in ['small plants', 'big plants', 'warm bush', 'cool bush', 'rocks']:
    for gi in byname(g):
        for i in leaves(L, gi):
            if i in I: decor.alpha_composite(I[i])
decor.save('tools/src/decor_sheet.png')
GB = {'Dirt clumps': 'clump', 'Pottery shards': 'shard', 'Bone fragments': 'bone', 'Bucket': 'bucket', 'Trowel': 'trowel', 'Crates': 'crate'}
sheet = Image.new('RGBA', (W, H)); out = {}
for name, key in GB.items():
    for i in byname(name):
        if i not in I: continue
        sheet.alpha_composite(I[i]); a = np.array(I[i])[:, :, 3] > 0; lab, k = ndimage.label(a, structure=np.ones((3, 3)))
        for j, b in enumerate(ndimage.find_objects(lab)):
            if (lab[b] == j + 1).sum() >= 4: out.setdefault(key, []).append([b[1].start, b[0].start, b[1].stop - b[1].start, b[0].stop - b[0].start])
sheet.save('assets/props/ground.png'); json.dump(out, open('assets/props/ground.json', 'w'))
print({k: len(v) for k, v in out.items()})
