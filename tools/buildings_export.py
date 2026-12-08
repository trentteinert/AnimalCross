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
  # Mattocks 'n More (8 Dec art): groups "Outdoor gear" and "Indoors" (a mock room: floor and walls only, so the counter, Matt and the workbench are drawn by the game: standin)
  'matt':   dict(file='Mattocks_and_more', x0=11, x1=101, top=61, rb=180, bottom=190, d0=23, d1=58, out='Outdoor gear', inn='Indoors', innf=0, front=180, standin=True,
                 solid=[(5, 13, 104, 48), (5, 13, 6, 178), (101, 13, 8, 178), (5, 180, 18, 11), (58, 180, 51, 11)],   # back wall, sides, the front wall each side of the door
                 counter=(60, 80, 40, 6), anim={'neon': 25, 'mA': 26, 'mB': 27}),
  # Bits 'n Bobs (8 Dec art): groups "General store" (outside) and "Interior" (inside, frame 2). Its room is drawn: inside is the art, walls and furniture are SOLID boxes
  'bits':   dict(file='Bits_nbobs', x0=15, x1=105, top=116, rb=200, bottom=209, d0=27, d1=43, out='General store', inn='Interior', innf=1, front=198,
                 solid=[(10, 100, 100, 16), (10, 100, 5, 109), (105, 100, 5, 109), (10, 200, 17, 9), (43, 200, 67, 9), (63, 113, 38, 50), (60, 167, 34, 26)],   # back wall, sides, the front wall each side of the door, the shelves, the counter
                 counter=(60, 167, 34, 26), anim={}),
  # Kudo's Thrift (8 Dec art): groups "Thrift" (outside; its frame 2 has the sign's R gone out: it flickers) and "Indoors" (frame 1)
  'thrift': dict(file='Kudos_thrifts', x0=14, x1=104, top=106, rb=197, bottom=207, d0=55, d1=72, out='Thrift', inn='Indoors', innf=0, flick=1, front=197,
                 solid=[(9, 52, 101, 54), (9, 52, 5, 155), (104, 52, 6, 155), (9, 197, 46, 10), (72, 197, 38, 10), (14, 113, 26, 35), (18, 150, 18, 42), (80, 150, 20, 42)],   # back wall, sides, the front wall each side of the door, the till (and the shopkeeper by it), the two mannequins
                 counter=(25, 114, 14, 34), anim={}),
}
meta = {'b': {}, 'fence': {}, 'sign': {}}
for bid, G in GEO.items():
    W, H, L, F, *_ = read_frames('tools/src/%s.aseprite' % G['file'])
    def cel(i):
        for fr in F:
            if fr.get(i) is not None: return fr[i]
    anim = set(G['anim'].values())
    def group(name):   # the layers inside a group
        gi = next(i for i, l in enumerate(L) if l['name'] == name and l['type'] == 1); lv = L[gi]['lv']; out = []
        for i in range(gi + 1, len(L)):
            if L[i]['lv'] <= lv: break
            out.append(i)
        return out
    def comp(idx, k):
        im = Image.new('RGBA', (W, H))
        for i in idx:
            if L[i]['type'] == 0 and L[i]['vis'] and F[k].get(i) is not None: im.alpha_composite(F[k][i])
        return im
    if 'out' in G: body = comp([i for i in group(G['out']) if i not in anim], 0); inn = comp(group(G['inn']), G['innf'])
    else: body = comp([i for i in range(1, len(L)) if i not in anim], 0); inn = None
    bb = body.getbbox() if inn is None else tuple(f(a, b) for f, a, b in zip((min, min, max, max), body.getbbox(), inn.getbbox())); ox, oy = bb[0], bb[1]
    body.crop(bb).save('%s/%s.png' % (OUT, bid))
    if inn is not None:
        inn.crop(bb).save('%s/%s_in.png' % (OUT, bid))
    if 'flick' in G: comp(group(G['out']), G['flick']).crop(bb).save('%s/%s_flick.png' % (OUT, bid))
    for k, i in G['anim'].items(): cel(i).crop(bb).save('%s/%s_%s.png' % (OUT, bid, k))
    if 'floor' in G: fl = cel(G['floor']); fl.crop(fl.getbbox()).save('%s/%s_floor.png' % (OUT, bid))
    meta['b'][bid] = dict(x0=G['x0'] - ox, x1=G['x1'] - ox, top=G['top'] - oy, rb=G['rb'] - oy, bottom=G['bottom'] - oy, d0=G['d0'] - ox, d1=G['d1'] - ox, anim=list(G['anim']) + (['flick'] if 'flick' in G else []))
    if inn is not None:   # drawn inside: the art itself, its front wall drawn in front of you, solid boxes (picture coords)
        meta['b'][bid].update(art=True, front=G['front'] - oy, solid=[[x - ox, y - oy, w, h] for x, y, w, h in G['solid']], counter=[G['counter'][0] - ox, G['counter'][1] - oy, G['counter'][2], G['counter'][3]], standin=bool(G.get('standin')))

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
