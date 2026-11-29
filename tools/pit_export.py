#!/usr/bin/env python3
"""The dig site pieces drawn in tools/src/Dig_site_pieces.aseprite, cut out for the pits (sunken ground) the game draws:
  face1: the wall of a one-level drop (Layer 3), face2: a two-level drop (Layer 3 (2)), drawn at the north edge of a pit and repeated sideways
  stairs_ns: the stone steps down a north/south ramp (Layer 10 (3) with its dirt, Layer 4 (2)), stairs_ew: the steps of an east/west ramp (Layer 10 (4) with Layer 7)
  floors: the colour of the pit floor one and two levels down (Layer 2, Layer 2 (2)); deeper ones are darkened further in the game
Writes assets/tiles/pit.png and js/pitdata.js.   Run:  python3 tools/pit_export.py"""
import sys, json; sys.path.insert(0, 'tools')
from ase_tiles import read_all
from PIL import Image
from collections import Counter
W, H, L, I = read_all('tools/src/Dig_site_pieces.aseprite')
by = {l['name']: i for i, l in enumerate(L)}
def union(*names):
    im = Image.new('RGBA', (W, H))
    for n in names: im.alpha_composite(I[by[n]])
    return im.crop(im.getbbox())
pieces = {'face1': union('Layer 3'), 'face2': union('Layer 3 (2)'), 'stairs_ns': union('Layer 10 (3)', 'Layer 4 (2)'), 'stairs_ns_short': union('Layer 10 (2)', 'Layer 4'), 'stairs_ew': union('Layer 10 (4)', 'Layer 7')}
floor = lambda n: list(Counter(p for p in I[by[n]].get_flattened_data() if p[3]).most_common(1)[0][0][:3])
x = 0; sheet = Image.new('RGBA', (sum(p.width + 1 for p in pieces.values()), max(p.height for p in pieces.values()))); meta = {}
for k, p in pieces.items(): sheet.paste(p, (x, 0)); meta[k] = [x, 0, p.width, p.height]; x += p.width + 1
meta['floors'] = [floor('Layer 2'), floor('Layer 2 (2)')]
sheet.save('assets/tiles/pit.png')
open('js/pitdata.js', 'w').write('// written by tools/pit_export.py: the dig site pieces in assets/tiles/pit.png ([x, y, w, h]) and the pit floor colours one and two levels down\nconst PIT_ART = %s;\n' % json.dumps(meta))
print(meta)
