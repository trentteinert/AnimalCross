"""Run: python3 tools/place_lamps.py --write   (re-run after editing paths: it replaces the lamps and posts it placed, keeps any you placed yourself)
Place lamp posts along the island's paths and direction posts at crossroads. Writes the objects into maps/island.json (replacing ones it placed before: auto:1)."""
import json, sys, math
import numpy as np
from scipy import ndimage as ndi
from skimage.morphology import skeletonize
from PIL import Image, ImageDraw
P = 'maps/island.json'; d = json.load(open(P)); W, H, TS = d['w'], d['h'], 16
T = np.array([[int(c) for c in r] for r in d['tiles']])
grid = lambda k: np.array([[c != '0' for c in r] for r in d[k]])
cliff, site, pit, deck, zone = grid('cliff'), grid('site'), grid('pit'), grid('deck'), grid('zone')
dirt = (T == 4) & ~cliff
# paths: dirt that is narrow (the dig grounds are wide fields of dirt)
dist = ndi.distance_transform_edt(dirt)
lab, n = ndi.label(dirt); wide = np.zeros_like(dirt)
for i in range(1, n + 1):
    m = lab == i
    if dist[m].max() > 4.5: wide |= ndi.binary_dilation(dist > 4.5, iterations=5) & m   # around any part too fat for a path (a field, a plaza): not a path
path = dirt & ~wide & ~site & ~pit
path = ndi.binary_opening(path, iterations=0) if False else path
lab2, n2 = ndi.label(path); sizes = ndi.sum(path, lab2, range(1, n2 + 1))
path = np.isin(lab2, [i + 1 for i, s in enumerate(sizes) if s >= 25])   # (bits too small to be a path: gone)
# where not to stand: off the path itself, not on cliffs or water or sand, not by buildings or other things
objs = [o for o in d['objects'] if not o.get('auto')]
busy = np.zeros((H, W), bool)
for o in objs:
    tx, ty = int(o['x'] // TS), int(o['y'] // TS); r = {'bldg': 7, 'museum': 9, 'well': 4, 'board': 3, 'sign': 3, 'tree': 2, 'tip': 2, 'fence': 2}.get(o['k'], 1)
    busy[max(0, ty - r - (6 if o['k'] in ('bldg', 'museum') else 0)):ty + r + 1, max(0, tx - r):tx + r + 1] = True
grass = (T == 3) & ~cliff & ~busy & ~site & ~pit & ~deck
edge = grass & ndi.binary_dilation(path) & ~path   # grass right beside a path
# crossroads: where the path's centre line branches three or four ways
sk = skeletonize(ndi.binary_closing(path, iterations=1))
nb = ndi.convolve(sk.astype(int), np.ones((3, 3), int), mode='constant') - sk
junc = sk & (nb >= 3); jl, jn = ndi.label(ndi.binary_dilation(junc, iterations=2)); cents = ndi.center_of_mass(junc, jl, range(1, jn + 1))
posts = []
for cy, cx in cents:
    if any(math.hypot(cx - px, cy - py) < 22 for px, py in posts): continue
    # stand it on the grass at the corner of the crossroads nearest its middle
    best = None
    for dy in range(-5, 6):
        for dx in range(-5, 6):
            x, y = int(round(cx)) + dx, int(round(cy)) + dy
            if 0 <= x < W and 0 <= y < H and edge[y, x] and y + 1 < H and not path[y - 1:y + 2, x].all():
                dd = math.hypot(dx, dy) + (0 if dy > 0 else 0.6)   # (rather south of the middle: it reads in front)
                if best is None or dd < best[0]: best = (dd, x, y)
    if best: posts.append((best[1], best[2]))
# lamps: along the path's edges, about every 11 tiles, never near a post or another lamp
SP = 8; lamps = []; cand = list(zip(*np.nonzero(edge)))
cand.sort(key=lambda p: (p[0] * 7 + p[1] * 13) % 101)   # (a scattered order, so they don't all bunch on one side)
for y, x in cand:
    if any(math.hypot(x - px, y - py) < 8 for px, py in posts): continue
    if any(math.hypot(x - lx, y - ly) < SP for lx, ly, _ in lamps): continue
    # which way the path is: the lamp leans over it
    left, right, up, down = path[y, x - 1], path[y, x + 1], path[y - 1, x], path[y + 1, x]
    v = 'l' if left and not right else 'r' if right and not left else 'b' if up and not down else 'f' if down and not up else None
    if not v: continue
    lamps.append((x, y, v))
out = [o for o in d['objects'] if not o.get('auto')]
for x, y, v in lamps: out.append({'k': 'lamp', 'v': v, 'x': int(x) * TS + 8, 'y': int(y) * TS + 12, 'auto': 1})
for x, y in posts: out.append({'k': 'sign', 'v': 'post', 'x': int(x) * TS + 8, 'y': int(y) * TS + 12, 'text': '', 'auto': 1})
d['objects'] = out
if '--write' in sys.argv: json.dump(d, open(P, 'w'), separators=(',', ':'))
print(len(lamps), 'lamps', len(posts), 'posts', {k: sum(1 for l in lamps if l[2] == k) for k in 'lrbf'})
# picture, to check
col = {0: (60, 100, 170), 1: (220, 200, 140), 2: (120, 150, 90), 3: (90, 150, 70), 4: (150, 105, 70)}
im = Image.new('RGB', (W, H)); px = im.load()
for y in range(H):
    for x in range(W): px[x, y] = (200, 130, 90) if path[y, x] else (70, 70, 70) if cliff[y, x] else col[T[y, x]]
S = 5; big = im.resize((W * S, H * S), 0); dr = ImageDraw.Draw(big)
for x, y, v in lamps: dr.ellipse([x * S - 3, y * S - 3, x * S + 8, y * S + 8], fill=(255, 230, 90))
for x, y in posts: dr.rectangle([x * S - 4, y * S - 4, x * S + 9, y * S + 9], fill=(255, 40, 200))
big.crop((180, 180, 900, 800)).save(sys.argv[sys.argv.index('--pic') + 1]) if '--pic' in sys.argv else None
