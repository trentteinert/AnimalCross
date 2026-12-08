#!/usr/bin/env python3
"""The town buildings and the outdoor pieces (Dec 2026 art):
  tools/src/Mattocks_and_more.aseprite, Bits_nbobs.aseprite, Kudos_thrifts.aseprite  -> assets/bldg/<id>.png (the building, outside), <id>_floor.png (a floor for its inside),
      and for Mattocks 'n More the neon 'S (<id>_neon.png) and the sign's mattock up and down (<id>_mA.png, <id>_mB.png)
  tools/src/Outdoor_items.aseprite -> assets/bldg/fence_*.png, sign_*.png, bridge_deck.png, bridge_rail.png, bridge_post.png
  assets/bldg/bldg.json: where things are in each picture (the walls, the door, the posts of each fence piece)
Run:  python3 tools/buildings_export.py"""
import sys, json, os
sys.path.insert(0, 'tools')
from ase_frames import read_frames
from PIL import Image
OUT = 'assets/bldg'; os.makedirs(OUT, exist_ok=True)

# the building's walls in the art (picture coords before cropping): x0..x1 the walls, top..rb the roof (its depth is how deep the room is), bottom the ground line, door d0..d1
GEO = {
  'matt':   dict(file='Mattocks_and_more', x0=12, x1=106, top=10, rb=82, bottom=190, d0=23, d1=58, floor=9, anim={'neon': 22, 'mA': 23, 'mB': 24}),
  'bits':   dict(file='Bits_nbobs', x0=10, x1=110, top=31, rb=107, bottom=208, d0=27, d1=44, floor=4, anim={}),
  'thrift': dict(file='Kudos_thrifts', x0=11, x1=107, top=44, rb=125, bottom=207, d0=55, d1=72, floor=8, anim={}),
}
meta = {'b': {}, 'fence': {}, 'sign': {}}
for bid, G in GEO.items():
    W, H, L, F, *_ = read_frames('tools/src/%s.aseprite' % G['file'])
    def cel(i):
        for fr in F:
            if fr.get(i) is not None: return fr[i]
    anim = set(G['anim'].values())
    body = Image.new('RGBA', (W, H))
    for i, l in enumerate(L):
        if l['type'] == 0 and l['vis'] and i > 0 and i not in anim and F[0].get(i) is not None: body.alpha_composite(F[0][i])
    bb = body.getbbox(); ox, oy = bb[0], bb[1]
    body.crop(bb).save('%s/%s.png' % (OUT, bid))
    for k, i in G['anim'].items(): cel(i).crop(bb).save('%s/%s_%s.png' % (OUT, bid, k))
    fl = cel(G['floor']); fl.crop(fl.getbbox()).save('%s/%s_floor.png' % (OUT, bid))
    meta['b'][bid] = dict(x0=G['x0'] - ox, x1=G['x1'] - ox, top=G['top'] - oy, rb=G['rb'] - oy, bottom=G['bottom'] - oy, d0=G['d0'] - ox, d1=G['d1'] - ox, anim=list(G['anim']))

W, H, L, F, *_ = read_frames('tools/src/Outdoor_items.aseprite')
def save(i, name):
    im = F[0][i]; bb = im.getbbox(); im.crop(bb).save('%s/%s.png' % (OUT, name)); return bb
# fences: a: the post the piece stands on (its foot), b: the other end (a post, or where an open end meets the next post)
FENCE = {'h': (18, (7, 21), (48, 21)), 'h2': (19, (7, 21), (48, 21)), 'hgate': (12, (7, 21), (45, 21)),
         'v': (16, (7, 13), (7, 49)), 'vopen': (17, (5, 0), (5, 40)),
         'dd': (13, (6, 23), (27, 43)), 'ddopen': (14, (6, 23), (24, 37)), 'du': (15, (27, 23), (6, 43))}
for n, (i, a, b) in FENCE.items():
    bb = save(i, 'fence_' + n); meta['fence'][n] = {'a': a, 'b': b, 'w': bb[2] - bb[0], 'h': bb[3] - bb[1]}
for n, i in (('one', 21), ('two', 22)):
    bb = save(i, 'sign_' + n); meta['sign'][n] = {'w': bb[2] - bb[0], 'h': bb[3] - bb[1]}
deck = save(2, 'bridge_deck'); rail = save(3, 'bridge_rail'); post = save(4, 'bridge_post')
meta['bridge'] = {'rail': [rail[0] - deck[0], rail[1] - deck[1]], 'post': [post[0] - deck[0], post[1] - deck[1]]}   # the rails and posts, placed against the deck
json.dump(meta, open(OUT + '/bldg.json', 'w'), indent=1)
print(json.dumps(meta)[:600])
