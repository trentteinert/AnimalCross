#!/usr/bin/env python3
"""The workbench window (mattock upgrades, attachments, augments) drawn in tools/src/Mattock_upgrade.aseprite (9 Dec 2026), cut for the game (assets/ui/bench/):
  mat.png (the round work mat with its grid), att.png and aug.png (the green and blue buttons), slots.png (the panel of 12 slots),
  shadow.png (the mattock's shadow on the mat), handle.png, head0..4.png (the mattock's head in each metal: Stone, Bronze, Steel, Gold, Diamond, recoloured from the drawn one), wrap.png (the handle with its grip: shown in place of handle.png with an attachment fitted),
  gem.png + gemsh.png (the gem and its shadow: shown with an augment on). The mattock pieces are all cut from the same box so they stack. js/gear.js lays the window out.
Run:  python3 tools/bench_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_frames import read_frames
from PIL import Image
import numpy as np
W, H, L, F, *_ = read_frames('tools/src/Mattock_upgrade.aseprite'); by = {l['name']: i for i, l in enumerate(L)}; OUT = 'assets/ui/bench'
lay = lambda n: F[0][by[n]]
def stack(names, box):
    im = Image.new('RGBA', (W, H))
    for n in names: im.alpha_composite(lay(n))
    return im.crop(box)
stack(['Layer 4', 'Layer 12'], (14, 13, 114, 113)).save(OUT + '/mat.png')
lay('Attachments').crop((9, 27, 39, 50)).save(OUT + '/att.png'); lay('Augments').crop((77, 94, 107, 117)).save(OUT + '/aug.png')
stack(['Layer 2 (7)', 'Layer 3'], (7, 123, 121, 165)).save(OUT + '/slots.png')
MB = (29, 21, 105, 97)   # the mattock's box on the mat (all its pieces, shadows included)
# (10 Dec, new file) pieces: the shadow on the mat (head 'Layer 10' + handle 'Layer 13 (2)'), the plain handle ('Handle'), the handle with its grip ('Handle (2)': shown with an attachment fitted),
#   the gem ('Layer 11') and its shadow ('Layer 14'): shown with an augment on
stack(['Layer 10', 'Layer 13 (2)'], MB).save(OUT + '/shadow.png')
lay('Handle').crop(MB).save(OUT + '/handle.png'); lay('Handle (2)').crop(MB).save(OUT + '/wrap.png')
lay('Layer 11').crop(MB).save(OUT + '/gem.png'); lay('Layer 14').crop(MB).save(OUT + '/gemsh.png')
DRAWN = [(204, 157, 80), (231, 192, 100), (248, 225, 155), (251, 239, 201)]   # the head's colours, dark to light
METALS = [[(122, 113, 101), (152, 143, 127), (182, 174, 157), (211, 205, 190)],   # Stone
          [(160, 98, 50), (192, 132, 66), (222, 170, 104), (242, 207, 154)],      # Bronze
          [(104, 112, 126), (142, 150, 163), (186, 194, 205), (226, 231, 238)],  # Steel
          [(204, 157, 80), (231, 192, 100), (248, 225, 155), (251, 239, 201)],   # Gold (10 Dec: the head as drawn)
          [(74, 160, 182), (118, 204, 220), (174, 236, 242), (226, 250, 252)]]   # Diamond
head = np.asarray(lay('Metal type').crop(MB)).copy(); d = np.array(DRAWN, float)
idx = np.argmin(((head[..., None, :3].astype(float) - d[None, None]) ** 2).sum(-1), -1)
for k, ramp in enumerate(METALS):
    o = head.copy(); o[..., :3] = np.array(ramp, np.uint8)[idx]; Image.fromarray(o, 'RGBA').save('%s/head%d.png' % (OUT, k))
print('ok')
