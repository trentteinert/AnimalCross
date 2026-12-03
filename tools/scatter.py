#!/usr/bin/env python3
"""Dress a map's bare land: trees, bushes, flowers, rocks and pebbles, in clumps, where nothing has been placed by hand yet. Run after editing a map's shape:
   python3 tools/scatter.py maps/island.json [seed]
It first takes away scenery standing somewhere it can't be (in water, in a dig pit, a tree on a path, on a cliff stair), then fills land that has nothing within
a few tiles, keeping clear of buildings, the spawn point, stairs, paths and pits, and of cliff edges (painted cliff tops get a thinner dressing; things on a top
stand on it in the game). Grass tufts aren't placed: the game draws those by itself."""
import json, math, random, sys
FRESH = '--fresh' in sys.argv; sys.argv = [a for a in sys.argv if a != '--fresh']   # --fresh: take away all the scenery first and dress the map anew
P = sys.argv[1] if len(sys.argv) > 1 else 'maps/island.json'; SEED = int(sys.argv[2]) if len(sys.argv) > 2 else 17
m = json.load(open(P)); W, H = m['w'], m['h']; rnd = random.Random(SEED)
T = [[int(c) for c in r] for r in m['tiles']]; C = [[int(c) for c in r] for r in m.get('cliff', ['0' * W] * H)]; PT = [[int(c) for c in r] for r in m.get('pit', ['0' * W] * H)]
DY = [0, 8, 0, 8, 0, 8]; E = [0, 16, 16, 32, 32, 48]   # (js/cliffs.js: an odd floor is drawn 8 px low; how far below its cells a floor stands on the ground)
t = lambda x, y: T[y][x] if 0 <= x < W and 0 <= y < H else 0
c = lambda x, y: C[y][x] if 0 <= x < W and 0 <= y < H else 0
pit = lambda x, y: PT[y][x] if 0 <= x < W and 0 <= y < H else 0
def noise(x, y, s, k):   # smooth value noise in tiles: clumps of trees, open meadows
    def h(i, j): return (math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453) % 1
    fx, fy = x / s, y / s; ix, iy = math.floor(fx), math.floor(fy); u, v = fx - ix, fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
    return (h(ix, iy) * (1 - u) + h(ix + 1, iy) * u) * (1 - v) + (h(ix, iy + 1) * (1 - u) + h(ix + 1, iy + 1) * u) * v
keep = {'shop', 'gear', 'ward', 'museum', 'camp', 'bench', 'campfire', 'anvil', 'hammer', 'furnace'}
stairs = [o for o in m['objects'] if o['k'] == 'cstair']; buildings = [o for o in m['objects'] if o['k'] in keep]
def stand_cell(o):   # the cell a thing stands on (on a painted top: that top's cell)
    tx = int(o['x'] // 16)
    for k in range(5, 0, -1):
        ty = int((o['y'] - 1 - DY[k]) // 16)
        if c(tx, ty) == k: return tx, ty, k
    return tx, int((o['y'] - 1) // 16), 0
def hidden(tx, ty):   # ground hidden under a plateau's rock (its footprint is drawn north of it)
    for r in range(1, 4):
        k = c(tx, ty - r)
        if k and E[k] // 16 >= r: return True
    return False
removed = 0; objs = []
for o in m['objects']:
    if o['k'] in ('decor', 'tree'):
        if FRESH: removed += 1; continue
        tx, ty, k = stand_cell(o); tt = t(tx, ty)
        near_stair = any(abs(o['x'] - s['x']) < 28 and -12 < o['y'] - s['y'] < 40 for s in stairs)
        if tt in (0, 1, 6) or pit(tx, ty) or (o['k'] == 'tree' and tt == 4) or near_stair or (k == 0 and c(tx, ty) == 0 and hidden(tx, ty)):
            removed += 1; continue
    objs.append(o)
placed = [o for o in objs if o['k'] in ('decor', 'tree')]
def clear_of(x, y, d, kinds=None):
    for o in placed:
        if (kinds is None or o['k'] in kinds) and (o['x'] - x) ** 2 + (o['y'] - y) ** 2 < d * d: return False
    return True
def ok_spot(tx, ty, tree):   # -> (x, y) to put it at, or None
    k = c(tx, ty); R = 1 if tree else 0
    for j in (range(-1, 2) if k else range(-R - (1 if tree else 0), R + 2)):   # (a tree's crown needs room north of it too; on a narrow terrace, just its own row and those beside it)
        for i in range(-R, R + 1):
            if t(tx + i, ty + j) != 3 or pit(tx + i, ty + j) or c(tx + i, ty + j) != k: return None
    for j in range(-2, 3):
        for i in range(-2, 3):
            if t(tx + i, ty + j) == 4 and (tree or (i, j) == (0, 0)) or pit(tx + i, ty + j): return None
    if k == 0 and hidden(tx, ty): return None
    if k and any(c(tx + i, ty + 1) != k for i in (-1, 0, 1)): return None   # (back from a top's front edge)
    x = tx * 16 + rnd.randint(3, 13); y = ty * 16 + DY[k] + rnd.randint(9, 15)
    for b in buildings:
        if abs(x - b['x']) < 90 and -40 < y - b['y'] < 70: return None
    if (x - m['spawn']['x']) ** 2 + (y - m['spawn']['y']) ** 2 < 56 ** 2: return None
    for s in stairs:   # (a tree's crown reaches far up: keep trees well south of a stair, and clear of its sides)
        if abs(x - s['x']) < (56 if tree else 32) and -30 < y - s['y'] < (130 if tree else 50): return None
    return x, y
added = {'tree': 0, 'decor': 0}
cells = [(x, y) for y in range(2, H - 2) for x in range(2, W - 2)]; rnd.shuffle(cells)
for tx, ty in cells:   # trees: in clumps (by noise), never too close, only where the land is bare
    if t(tx, ty) != 3: continue
    k = c(tx, ty); dense = noise(tx, ty, 9, 1); p = (0.10 if dense > 0.55 else 0.025) * (0.6 if k else 1)
    if rnd.random() > p: continue
    s = ok_spot(tx, ty, True)
    if not s or not clear_of(*s, 44, {'tree'}): continue
    if not clear_of(*s, 40): continue
    o = {'k': 'tree', 'x': s[0], 'y': s[1]}; placed.append(o); objs.append(o); added['tree'] += 1
FLOWERS = ['flower%d' % i for i in range(8)]; BUSH = ['bush%d' % i for i in range(8)]; STONE = ['rock0', 'rock1', 'pebble0', 'pebble1', 'pebble2']
rnd.shuffle(cells)
for tx, ty in cells:   # the small things: flowers in little patches of one kind, bushes, and stones (stones on dirt too)
    tt = t(tx, ty)
    if tt not in (3, 4): continue
    k = c(tx, ty)
    if rnd.random() > (0.16 if tt == 3 else 0.06) * (0.5 if k else 1): continue
    if tt == 4:
        if pit(tx, ty) or (k == 0 and hidden(tx, ty)): continue
        x, y = tx * 16 + rnd.randint(2, 14), ty * 16 + DY[k] + rnd.randint(4, 15)
        if not clear_of(x, y, 40): continue
        o = {'k': 'decor', 'd': rnd.choice(['pebble0', 'pebble1', 'pebble2', 'rock0']), 'x': x, 'y': y}
    else:
        s = ok_spot(tx, ty, False)
        if not s or not clear_of(*s, 40): continue
        f = noise(tx, ty, 6, 3); kind = FLOWERS[int(noise(tx, ty, 5, 4) * 8) % 8] if f > 0.5 else rnd.choice(BUSH) if rnd.random() < 0.55 else rnd.choice(STONE)
        o = {'k': 'decor', 'd': kind, 'x': s[0], 'y': s[1]}; placed.append(o)
        if kind.startswith("flower"):   # (flowers used to come in little patches of one kind; now one at a time)
            for _ in range(0):   # (no second one any more: side by side they read as duplicates)
                q = {'k': 'decor', 'd': kind, 'x': s[0] + rnd.randint(-10, 10), 'y': s[1] + rnd.randint(-6, 6)}
                qx, qy = int(q['x'] // 16), int((q['y'] - 1 - DY[k]) // 16)
                if t(qx, qy) == 3 and c(qx, qy) == k and not pit(qx, qy) and not (k == 0 and hidden(qx, qy)) and not (k and c(qx, qy + 1) != k) and clear_of(q['x'], q['y'], 8): placed.append(q); objs.append(q); added['decor'] += 1
    if o not in placed: placed.append(o)
    objs.append(o); added['decor'] += 1
m['objects'] = objs; json.dump(m, open(P, 'w'), separators=(',', ':'))
print('removed', removed, 'added', added, 'objects now', len(objs))
