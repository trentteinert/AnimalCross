#!/usr/bin/env python3
"""The season exhibit's picture in the community window: the T-Rex drawn in tools/src/Journal.aseprite (group 'T-rex', Community page).
  assets/ui/trex.png      the finished skeleton, in full colour
  assets/ui/trex_map.png  which bit fills in when: red = 0..N-1 (the bit's turn), alpha 255 where the skeleton is. The skeleton is cut into N
                          small, compact bits (k-means on the pixels), in a shuffled order, so as the season bar fills, bones here and there fill in.
Run: python3 tools/trex_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_tiles import read_all
from PIL import Image
import numpy as np
from scipy.cluster.vq import kmeans2
N = 30
W, H, L, I = read_all('tools/src/Journal.aseprite')
g = [i for i, l in enumerate(L) if l['name'] == 'T-rex'][0]
parts = [i for i in range(g + 1, len(L)) if L[i].get('lv', 0) > L[g].get('lv', 0) and 'Reference' not in L[i]['name']]
parts = parts[:next((k for k, i in enumerate(parts) if L[i].get('lv', 0) <= L[g].get('lv', 0)), len(parts))]
im = Image.new('RGBA', (W, H))
for i in parts:
    if i in I: im.alpha_composite(I[i])
im = im.crop(im.getbbox()); im.save('assets/ui/trex.png')
a = np.array(im); ys, xs = np.nonzero(a[..., 3])
pts = np.stack([xs, ys], 1).astype(float)
cent, lab = kmeans2(pts, N, seed=7, minit='++')
order = np.random.default_rng(11).permutation(N); rank = np.empty(N, int); rank[order] = np.arange(N)
m = np.zeros((im.height, im.width, 4), np.uint8); m[ys, xs, 0] = rank[lab]; m[ys, xs, 3] = 255
Image.fromarray(m).save('assets/ui/trex_map.png')
print('trex', im.size, 'bits', N, 'layers', [L[i]['name'] for i in parts])
