#!/usr/bin/env python3
"""The three market stalls in tools/src/Market_stall.aseprite, cut for the game (assets/props/), each 56 x 65 with the same origin (anchor 27, 65 at the bottom of the counter):
<k>_merchant.png (the stallholder, behind the table) and <k>_stall.png (posts, roof, table, cloth and goods, in front of them).
  shop: the merchant (yellow roof, x 144), gear: the equipment stall (red roof, x 74), ward: the wardrobe (blue roof, x 10). Hidden layers are left out.
Then the shop items in tools/src/Utility_items.aseprite, each in a 12 x 12 square: assets/ui/shop/<name>.png (lunchbox, thermos, coffee, lunchpack, backpack, hats, gloves, boots).
Run:  python3 tools/stalls_export.py; python3 tools/bump_export.py   (the bump maps and cast shadows)"""
import sys; sys.path.insert(0, 'tools')
from ase_tiles import read_all
from PIL import Image
W, H, L, I = read_all('tools/src/Market_stall.aseprite'); CW = 56
STALLS = {'shop': (3, 144), 'gear': (12, 74), 'ward': (21, 10)}   # group layer, left edge of its 56 px column
def kids(g): return [i for i, l in enumerate(L) if l['parent'] == g and l['vis'] and i in I]
for k, (g, x0) in STALLS.items():
    ids = kids(g); merch, stall = ids[0], ids[1:]   # the first layer in each group is the stallholder
    for name, part in (('merchant', [merch]), ('stall', stall)):
        o = Image.new('RGBA', (W, H))
        for i in part: o.alpha_composite(I[i])
        o.crop((x0, 0, x0 + CW, H)).save('assets/props/%s_%s.png' % (k, name))
W2, H2, L2, I2 = read_all('tools/src/Utility_items.aseprite'); by = {l['name']: i for i, l in enumerate(L2)}
ICONS = {'Lunchbox': 'lunchbox', 'Thermos': 'thermos', 'Coffee refil': 'coffee', 'Lunch': 'lunchpack', 'Backpack': 'backpack', 'exploror hat': 'explorer_hat', 'Headlamp': 'headlamp',
         'Work gloves': 'work_gloves', 'Leather Gloves': 'leather_gloves', 'Walking boots': 'walking_boots', 'Leather boots': 'leather_boots'}
for n, f in ICONS.items():   # each item centred in a 12 x 12 square
    im = I2[by[n]]; b = im.getbbox(); c = im.crop(b); o = Image.new('RGBA', (12, 12)); o.alpha_composite(c, ((12 - c.width) // 2, (12 - c.height) // 2)); o.save('assets/ui/shop/%s.png' % f)
print('ok')
