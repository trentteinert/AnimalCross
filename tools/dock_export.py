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
PIECES = {   # name: the layers in it (13 Dec file: the stump's gone, a sign at an angle, a new sitter, a barrel, the pot on its own)
    'planks': ('Layer 5', 'Layer 6'), 'boat': ('Layer 7',), 'crate': ('Layer 12',), 'mattock': ('Layer 11',), 'brush': ('Layer 10',),
    'fire_a': ('Layer 2', 'Layer 9', 'Layer 18'), 'fire_b': ('Layer 2', 'Layer 3', 'Layer 18'),
    'bench': ('Layer 14',), 'board': ('Layer 16',), 'sitter': ('Layer 15',), 'barrel': ('Layer 19',), 'pot': ('Layer 17',)}
meta = json.load(open('assets/bldg/bldg.json')); meta['dock'] = {}
FILE = {'bench': 'log'}   # (a file name of its own: a new name, so phones holding the old picture with the stump load it fresh)
for n, ls in PIECES.items():
    im = lay(*ls); bb = im.getbbox()
    if n == 'fire_b': bb = tuple(meta['dock']['fire_a'][:2]) + (meta['dock']['fire_a'][0] + meta['dock']['fire_a'][2], meta['dock']['fire_a'][1] + meta['dock']['fire_a'][3])   # (the same box as the first frame)
    im.crop(bb).save('assets/bldg/dock_%s.png' % FILE.get(n, n)); meta['dock'][n] = [bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]]
json.dump(meta, open('assets/bldg/bldg.json', 'w'), indent=1); print(meta['dock'])
