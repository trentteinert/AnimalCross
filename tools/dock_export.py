"""The dock and its campsite (tools/src/Dock.aseprite) -> assets/bldg/dock_*.png and their places in the art, in assets/bldg/bldg.json under 'dock'.
Run: python3 tools/dock_export.py"""
import sys, json
sys.path.insert(0, 'tools')
from ase_frames import read_frames
from PIL import Image
W, H, L, F, _ = read_frames('tools/src/Dock.aseprite'); fr = F[0]
LN = {l['name']: i for i, l in enumerate(L)}
def lay(*names):   # layers drawn together
    im = Image.new('RGBA', (W, H))
    for n in names:
        p = fr.get(LN[n]);
        if p: im.alpha_composite(p)
    return im
PIECES = {   # name: the layers in it
    'planks': ('Layer 5', 'Layer 6'), 'boat': ('Layer 7',), 'crate': ('Layer 12',), 'mattock': ('Layer 11',), 'brush': ('Layer 10',),
    'fire_a': ('Layer 2', 'Layer 9', 'Layer 18', 'Layer 17'), 
    'bench': ('Layer 14',), 'board': ('Layer 16',), 'sitter': ('Layer 15',)}
meta = json.load(open('assets/bldg/bldg.json')); meta['dock'] = {}
for n, ls in PIECES.items():
    im = lay(*ls); bb = im.getbbox()
    if n == 'bench':   # (13 Dec) just the log: the stump at its left end is left out
        x = bb[0]
        while any(im.getpixel((x, y))[3] for y in range(bb[1], bb[3])): x += 1
        while not any(im.getpixel((x, y))[3] for y in range(bb[1], bb[3])): x += 1
        c = Image.new('RGBA', (W, H)); c.alpha_composite(im.crop((x, 0, W, H)), (x, 0)); im = c; bb = im.getbbox()
    im.crop(bb).save('assets/bldg/dock_%s.png' % ('log' if n == 'bench' else n)); meta['dock'][n] = [bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]]   # (the bench's file is dock_log: a new name, so phones holding the old picture with the stump load it fresh)
# the fire's second frame: its flames mirrored (the file's other flame layer is a different size, off to the side)
fl = fr[LN['Layer 9']]; bb = fl.getbbox(); m = fl.crop(bb).transpose(Image.FLIP_LEFT_RIGHT); im = lay('Layer 2'); im.alpha_composite(m, (bb[0], bb[1])); im.alpha_composite(lay('Layer 18', 'Layer 17'))
fa = meta['dock']['fire_a']; im.crop((fa[0], fa[1], fa[0] + fa[2], fa[1] + fa[3])).save('assets/bldg/dock_fire_b.png'); meta['dock']['fire_b'] = list(fa)
json.dump(meta, open('assets/bldg/bldg.json', 'w'), indent=1); print(meta['dock'])
