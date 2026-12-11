#!/usr/bin/env python3
"""Icons for the workbench's attachments and augments (and the shop's items, for later), drawn in tools/src/Itemtest.aseprite: one layer each.
Each is centred in a 12x12 box -> assets/ui/gear/<id>.png. Run: python3 tools/gear_icons_export.py"""
import sys, os; sys.path.insert(0, 'tools')
from ase_tiles import read_all
from PIL import Image
W, H, L, I = read_all('tools/src/Itemtest.aseprite'); by = {l['name']: i for i, l in enumerate(L)}
NAMES = {   # game id: layer
  'att_pottery': 'Pottery', 'att_weaponry': 'Weaponery', 'att_fossil': 'Fossil', 'att_jewelry': 'Jewlery', 'att_ritual': 'Ritual', 'att_swift': 'Swift', 'att_precision': 'Percision',
  'aug_swift': 'Swift hands', 'aug_luck': 'Lucky finds', 'aug_gentle': 'Gentle hands', 'aug_haggle': 'Haggler', 'aug_scholar': 'Scholar', 'aug_second': 'Second look', 'aug_keen': 'Keen eye',
  'shop_lunchbox': 'Lunchbox', 'shop_thermos': 'Thermos', 'shop_coffee': 'Coffee refil', 'shop_lunch': 'Lunch', 'shop_backpack': 'Backpack', 'shop_headlamp': 'Headlamp', 'shop_hat': 'exploror hat',
  'shop_lgloves': 'Leather Gloves', 'shop_wgloves': 'Work gloves', 'shop_lboots': 'Leather boots', 'shop_wboots': 'Walking boots'}
os.makedirs('assets/ui/gear', exist_ok=True)
for k, n in NAMES.items():
    im = I[by[n]]; c = im.crop(im.getbbox())
    o = Image.new('RGBA', (12, 12)); o.alpha_composite(c, ((12 - c.width) // 2, (12 - c.height) // 2)); o.save('assets/ui/gear/%s.png' % k)
print('icons', len(NAMES))

# The mattock on the workbench mat wears what you have on: the grip takes the fitted attachment's colours, the gem the augment's (assets/ui/bench/wrap_<id>.png, gem_<id>.png)
import numpy as np
from collections import Counter

def tones(path, n, skip_dark=False):
    a = np.array(Image.open(path)); cs = [c for c, _ in Counter(map(tuple, a[a[..., 3] > 0][:, :3])).most_common()]
    cs = sorted(cs, key=lambda c: 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2])
    if skip_dark and len(cs) > n: cs = cs[1:]
    return sorted(cs[-n:] if len(cs) >= n else cs, key=lambda c: 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2])
def recolour(src, mapping, out):
    a = np.array(Image.open(src)).copy()
    for f, t in mapping.items():
        m = (a[..., 0] == f[0]) & (a[..., 1] == f[1]) & (a[..., 2] == f[2]) & (a[..., 3] > 0); a[m, :3] = t
    Image.fromarray(a).save(out)
WRAP = [(204, 178, 116), (214, 191, 135), (225, 203, 150), (247, 232, 184)]   # the grip as drawn, dark to light
GEM = [(193, 108, 85), (223, 146, 112), (250, 195, 154)]
for k in NAMES:
    if k.startswith('att_'):
        t = tones('assets/ui/gear/%s.png' % k, 3, skip_dark=True); recolour('assets/ui/bench/wrap.png', dict(zip(WRAP, [t[0], t[1], t[1], t[2]])), 'assets/ui/bench/wrap_%s.png' % k[4:])
    elif k.startswith('aug_'):
        t = tones('assets/ui/gear/%s.png' % k, 3); recolour('assets/ui/bench/gem.png', dict(zip(GEM, t)), 'assets/ui/bench/gem_%s.png' % k[4:])
print('mattock pieces recoloured')
