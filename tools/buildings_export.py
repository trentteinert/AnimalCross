#!/usr/bin/env python3
"""The town buildings and the outdoor pieces (Dec 2026 art):
  tools/src/Mattocks_and_more.aseprite, Bits_nbobs.aseprite, Kudos_thrifts.aseprite  -> assets/bldg/<id>.png (the building, outside), <id>_floor.png (a floor for its inside),
      and for Mattocks 'n More the neon 'S (<id>_neon.png) and the sign's mattock up and down (<id>_mA.png, <id>_mB.png)
  tools/src/Outdoor_items.aseprite -> assets/bldg/fence_*.png, sign_*.png, bridge_deck.png, bridge_rail.png, bridge_post.png, well.png, well_shadow.png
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
  'matt':   dict(file='Mattocks_and_more', x0=57, x1=147, top=61, rb=180, bottom=190, d0=69, d1=104, out='Outdoor gear', inn='Indoors', innf=0, front=180,   # (9 Dec art: the canvas grew 46 px on the left for the room; the outside is unchanged, so everything moved 46 right. The room is drawn now: no stand-ins)
                 solid=[(51, 13, 104, 48), (51, 13, 6, 178), (147, 13, 8, 178), (51, 180, 18, 11), (104, 180, 51, 11)],   # back wall, sides, the front wall each side of the door (Trenton draws the furniture's in the editor)
                 counter=(58, 74, 34, 24), poke=[(0, 88, 8, 6), (0, 87, 2, 1), (0, 94, 2, 1)], anim={'neon': 'Layer 5', 'mA': 'Layer 46', 'mB': 'Layer 46 (2)'}, glow={'letters': 'Layer 52', 'win': 'Window lightings'}, drop=['Layer 14'],
                 moving={'Layer 9': 'matt', 'Layer 19': 'lamp', 'Layer 22': 'furnace', 'Smoke': 'smoke'}, outside=['smoke'], rest=['smoke'], left=47, flat=['Layer 33', 'Layer 34']),   # flat: lying on the floor, always under you (the newspapers under the desk)   # (10 Dec) Matt's idle, the lamp by him flickering, the furnace and the smoke from its pipe (outside the wall: seen from the street too)   # counter: the desk by the shopkeeper (top left); glow: layers also saved on their own (they stay in the picture) for the neon glow
  # Bits 'n Bobs (8 Dec art): groups "General store" (outside) and "Interior" (inside, frame 2). Its room is drawn: inside is the art, walls and furniture are SOLID boxes
  'bits':   dict(file='Bits_nbobs', x0=15, x1=105, top=116, rb=200, bottom=209, d0=27, d1=43, out='General store', inn='Interior', innf=1,   # (13 Dec file: the room is on its 2nd frame)
                 front=198,
                 moving={'Layer 4': 'bob', 'Layer 6': 'steam', 'Layer 28': 'bits', 'Layer 11': 'bits'}, rest=['steam'],   # (10 Dec) the room's animations, by layer: Bob peeking round the lamp, the coffee's steam, Bits looking about (and the till by him): their frames go in the parts atlas, js/buildings.js plays them
                
                 solid=[(10, 100, 100, 16), (10, 100, 5, 109), (105, 100, 5, 109), (10, 200, 17, 9), (43, 200, 67, 9), (63, 113, 38, 50), (60, 167, 34, 26)],   # back wall, sides, the front wall each side of the door, the shelves, the counter
                 counter=(60, 167, 34, 26), anim={}, glow={'letters': 'Layer 53', 'win': 'Window lighting'}, glowMin=(150, 90), glowK=2.2),   # its red sign glows
  # Kudo's Thrift (8 Dec art): groups "Thrift" (outside, frame 1; frame 2 is an old misspelt sign, not used) and "Indoors" (frame 1)
  'thrift': dict(file='Kudos_thrifts', x0=14, x1=104, top=106, rb=197, bottom=207, d0=55, d1=72, out='Thrift', inn='Indoors', innf=0, front=197,
                 solid=[(9, 52, 101, 54), (9, 52, 5, 155), (104, 52, 6, 155), (9, 197, 46, 10), (72, 197, 38, 10), (14, 113, 26, 35), (18, 150, 18, 42), (80, 150, 20, 42)],   # back wall, sides, the front wall each side of the door, the till (and the shopkeeper by it), the two mannequins
                 counter=(25, 114, 14, 34), anim={}, glow={'letters': 'Layer 49', 'win': 'Window lighting'}, nightoff=['Layer 45 (2)'], glowMin=(150, 90), glowK=2.2,
                 moving={'Layer 20': 'clock', 'Layer 21': 'cat', 'Layer 6 (3)': 'plant', 'Layer 5': 'gum', 'Layer 7': 'sitter', 'Layer 19': 'sitter'},   # (10 Dec) the clock, the cat clock, the pot plant, the owner's bubble gum, the one on the bench
                 frames={'cat': 4, 'plant': 3, 'gum': 2, 'sitter': 4}, cut={'cat': ('cateyes', 70)}),   # cut: the cat clock's top (rows above 70: its eyes) is a piece of its own, so it can run slower than the tail   # (how many of the file's 8 frames each uses: after that they are blank or a repeat)   # its red letters glow
}
import numpy as np
def blend(base, top, mode, op):   # op 0..1
    b = np.asarray(base, dtype=np.float32) / 255; t = np.asarray(top, dtype=np.float32) / 255; a = t[..., 3:4] * op
    if mode == 1:   # multiply: darkens what is under it; over nothing it shows as itself
        rgb = np.where(b[..., 3:4] > 0, b[..., :3] * (1 - a + a * t[..., :3]), t[..., :3]); al = np.where(b[..., 3:4] > 0, b[..., 3:4], a)
        out = np.concatenate([rgb, al], -1)
    else:
        if mode != 0: print('blend mode %d drawn as normal' % mode)
        al = a + b[..., 3:4] * (1 - a); rgb = np.where(al > 0, (t[..., :3] * a + b[..., :3] * b[..., 3:4] * (1 - a)) / np.maximum(al, 1e-6), 0); out = np.concatenate([rgb, al], -1)
    return Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
def comp_raw(idx, F):   # the collision layers, whichever frame has them, shown or hidden
    im = Image.new('RGBA', F[0][next(iter(F[0]))].size if F[0] else (1, 1))
    for i in idx:
        for fr in F:
            if fr.get(i) is not None: im.alpha_composite(fr[i]); break
    return im
def rects(im, kind):   # painted pixels to boxes: red (or any colour) = solid, blue = the counter (where you talk to the shopkeeper; also solid)
    a = np.asarray(im).astype(int); on = a[..., 3] > 0; blue = on & (a[..., 2] > a[..., 0] + 40) & (a[..., 2] > a[..., 1] + 20)
    m = on if kind == 'solid' else blue; m = m.copy(); H, W = m.shape; out = []
    for y in range(H):   # greedy: the widest run on a row, grown down while the rows below match
        x = 0
        while x < W:
            if not m[y, x]: x += 1; continue
            x1 = x
            while x1 < W and m[y, x1]: x1 += 1
            y1 = y + 1
            while y1 < H and m[y1, x:x1].all(): y1 += 1
            m[y:y1, x:x1] = False; out.append((x, y, x1 - x, y1 - y)); x = x1
    return out
# (13 Dec) The shops' files were redrawn without their animated layers (Matt, the smoke, the clocks, the cat, the one on the bench...): those are read from the older
# copies, tools/src/<file>_anim.aseprite, whenever the new file has no layer of that name. drop: layers in the new file left out (a still Matt where the moving one goes).
# 'win' (glow): the 'Window lighting' layer, a mask of the glass that lights up at night (js/buildings.js glassMask)
meta = {k: v for k, v in json.load(open(OUT + '/bldg.json')).items() if k == 'dock'} if os.path.exists(OUT + '/bldg.json') else {}; meta.update({'b': {}, 'fence': {}, 'sign': {}})   # (the dock's part is written by tools/dock_export.py: kept)
for bid, G in GEO.items():
    W, H, L, F, *_ = read_frames('tools/src/%s.aseprite' % G['file'])
    def cel(i):   # a layer by its number, or by its name (safer: adding layers above it renumbers the rest)
        if isinstance(i, str): i = next(k for k, l in enumerate(L) if l['name'] == i)
        for fr in F:
            if fr.get(i) is not None: return fr[i]
    idx = lambda i: next(k for k, l in enumerate(L) if l['name'] == i) if isinstance(i, str) else i
    anim = set(idx(i) for i in G['anim'].values())
    def group(name):   # the layers inside a group
        gi = next(i for i, l in enumerate(L) if l['name'] == name and l['type'] == 1); lv = L[gi]['lv']; out = []
        for i in range(gi + 1, len(L)):
            if L[i]['lv'] <= lv: break
            out.append(i)
        return out
    def comp(idx, k):   # the layers stacked as Aseprite shows them: each layer's opacity, and its blend mode (normal or multiply)
        im = Image.new('RGBA', (W, H))
        for i in idx:
            if L[i]['type'] == 0 and L[i]['vis'] and 'collision' not in L[i]['name'].lower() and F[k].get(i) is not None: im = blend(im, F[k][i], L[i]['blend'], L[i]['op'] * (read_frames.cel_op.get(k, {}).get(i, 255)) / 65025)
        return im
    cl = [i for i, l in enumerate(L) if l['type'] == 0 and 'collision' in l['name'].lower()]   # a collision map painted in the file wins over the boxes below
    if cl and 'solid' in G:
        cm = comp_raw(cl, F); G['solid'] = rects(cm, 'solid'); c = rects(cm, 'counter')
        if c: xs = [r[0] for r in c]; ys = [r[1] for r in c]; G['counter'] = (min(xs), min(ys), max(r[0] + r[2] for r in c) - min(xs), max(r[1] + r[3] for r in c) - min(ys))
        print(bid, 'collision map:', len(G['solid']), 'boxes')
    mov = {i: G['moving'][l['name']] for i, l in enumerate(L) if l['name'] in G.get('moving', {})}
    drop = set(i for i, l in enumerate(L) if l['name'] in G.get('drop', []))
    oldNames = []; old = {}   # the moving layers missing from the new file: their frames from the older copy
    miss = list(G.get('moving', {}))   # (13 Dec: the new files keep one still frame; every moving piece's frames come from the older copy)
    if miss:
        W2, H2, L2, F2, *_ = read_frames('tools/src/%s_anim.aseprite' % G['file']); op2 = read_frames.cel_op
        for n in miss:
            i2 = next(k for k, l in enumerate(L2) if l['name'] == n); ix = [j for j in range(i2 + 1, len(L2)) if L2[j]['lv'] > L2[i2]['lv'] and all(L2[q]['lv'] > L2[i2]['lv'] for q in range(i2 + 1, j + 1))] if L2[i2]['type'] == 1 else [i2]
            def c2(k, ix=ix):
                im = Image.new('RGBA', (W2, H2))
                for j in ix:
                    if L2[j]['type'] == 0 and L2[j]['vis'] and F2[k].get(j) is not None: im = blend(im, F2[k][j], L2[j]['blend'], L2[j]['op'] * (op2.get(k, {}).get(j, 255)) / 65025)
                return im
            old[n] = [c2(k) for k in range(G.get('frames', {}).get(G['moving'][n], len(F2)))]
        oldNames = [l['name'] for l in L2]   # (the older file's layer order: where a missing piece goes among the room's pieces)
        W, H, L, F, *_ = read_frames('tools/src/%s.aseprite' % G['file'])   # (read_frames.cel_op back to the new file's)
    innAllOld = Image.new('RGBA', (W, H))
    for n, fr in old.items():
        if G['moving'][n] not in G.get('outside', []): innAllOld.alpha_composite(fr[0])
    if 'out' in G: body = comp([i for i in group(G['out']) if i not in anim], 0); inn = comp([i for i in group(G['inn']) if i not in mov and i not in drop], G['innf']); innAll = comp([i for i in group(G['inn']) if mov.get(i) not in G.get('outside', []) and i not in drop], G['innf']); innAll.alpha_composite(innAllOld)   # (a moving piece is drawn on its own, over the room; the box is still measured with it, so nothing shifts)
    else: body = comp([i for i in range(1, len(L)) if i not in anim], 0); inn = None
    bb = body.getbbox() if inn is None else tuple(f(a, b) for f, a, b in zip((min, min, max, max), body.getbbox(), innAll.getbbox()))
    if 'left' in G: bb = (G['left'],) + bb[1:]   # (the picture's left edge pinned: where the colliders were drawn against)
    ox, oy = bb[0], bb[1]
    if 'poke' in G:   # bits of the room that stick out through a wall (the stove's chimney pipe on Mattocks' left side): shown from outside too. boxes (x, y, w, h) in the saved picture's coords
        for x, y, w, h in G['poke']: box = (ox + x, oy + y, ox + x + w, oy + y + h); bit = innAll.crop(box); bit.alpha_composite(body.crop(box)); body.paste(bit, box[:2])
    body.crop(bb).save('%s/%s.png' % (OUT, bid))
    if G.get('nightoff'):   # (13 Dec) the outside with these layers left out (the awning's shadow on the windows): shown at night, when the windows are lit
        lit = comp([i for i in group(G['out']) if i not in anim and L[i]['name'] not in G['nightoff']], 0)
        if 'poke' in G:
            for x, y, w, h in G['poke']: box = (ox + x, oy + y, ox + x + w, oy + y + h); bit = innAll.crop(box); bit.alpha_composite(lit.crop(box)); lit.paste(bit, box[:2])
        lit.crop(bb).save('%s/%s_lit.png' % (OUT, bid))
    if inn is not None:
        inn.crop(bb).save('%s/%s_in.png' % (OUT, bid))
        # the room's pieces (each layer or group directly in the inside group), cut out on their own so the game can draw the standing ones (mannequins, shelves, the till) in front of you when you are behind them
        gi = next(i for i, l in enumerate(L) if l['name'] == G['inn'] and l['type'] == 1); lv = L[gi]['lv']; kids = [i for i in group(G['inn']) if L[i]['lv'] == lv + 1]
        parts = []; pnames = []; CUR = [None]
        def movPart(fr, mk_):   # a moving piece's frames into the atlas
            if mk_ in G.get('rest', []):   # one more frame on the end: the first with whatever moves taken out (the coffee with no steam, between puffs)
                a = [np.asarray(f) for f in fr]; ch = np.zeros(a[0].shape[:2], bool)
                for q in a[1:]: ch |= (q != a[0]).any(-1)
                z = a[0].copy(); z[ch] = 0; on = z[..., 3] > 0; nb = np.zeros(on.shape, int)
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if dy or dx: nb += np.roll(np.roll(on, dy, 0), dx, 1)
                z[on & (nb == 0)] = 0; fr.append(Image.fromarray(z, 'RGBA'))   # (and a lone leftover pixel: a speck of smoke that sat still in every frame)
            cut = G.get('cut', {}).get(mk_)
            halves = [(mk_, None)] if not cut else [(cut[0], (0, cut[1])), (mk_, (cut[1], H))]   # (a cut piece: the rows above the cut under its own name, the rest under the layer's)
            for key, rows in halves:
                ff = [f.copy() for f in fr]
                if rows:
                    for f in ff: a = np.asarray(f).copy(); a[:rows[0]] = 0; a[rows[1]:] = 0; f.paste(Image.fromarray(a, 'RGBA'))
                bs = [f.getbbox() for f in ff if f.getbbox()]
                pb = (min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)); pnames.append(CUR[0]); parts.append(([f.crop(pb) for f in ff], (pb[0] - bb[0], pb[1] - bb[1]), key))
        for i in kids:
            idx = group(L[i]['name']) if L[i]['type'] == 1 else [i]
            if L[i]['type'] == 1: idx = [j for j in range(i + 1, len(L)) if L[j]['lv'] > L[i]['lv'] and all(L[q]['lv'] > L[i]['lv'] for q in range(i + 1, j + 1))]   # (a group: its own layers, even if another group shares its name)
            if i in drop: continue
            if i in mov:   # a moving piece: every frame, cut from the box they all fit in, side by side in the atlas
                n_ = L[i]['name']
                CUR[0] = n_
                if n_ in old: movPart([f.copy() for f in old.pop(n_)], mov[i])   # (its frames from the older copy, in its own place among the room's pieces: the order they are drawn in)
                continue
            if L[i]['name'] in G.get('flat', []): continue   # (stays in the room picture)
            im = comp(idx, G['innf']).crop(bb); pb = im.getbbox()
            if not pb or (pb[2] - pb[0]) * (pb[3] - pb[1]) > 0.4 * (bb[2] - bb[0]) * (bb[3] - bb[1]): continue   # (the floor and walls stay in the room picture)
            pnames.append(L[i]['name']); parts.append(([im.crop(pb)], pb, None))
        for n, fr in old.items():   # moving pieces the new file has no layer for: in the place they had in the older file (after the nearest piece before them that's still here)
            k0 = len(parts); CUR[0] = n; movPart([f.copy() for f in fr], G['moving'][n]); add = parts[k0:], pnames[k0:]; del parts[k0:]; del pnames[k0:]
            at = len(parts)
            for q in reversed(oldNames[:oldNames.index(n)]):
                if q in pnames: at = max(j for j, x in enumerate(pnames) if x == q) + 1; break
            parts[at:at] = add[0]; pnames[at:at] = add[1]
        if parts:
            at = Image.new('RGBA', (sum((p[0][0].width + 1) * len(p[0]) for p in parts), max(p[0][0].height for p in parts))); x = 0; pm = []
            for fr, pb, key in parts:   # [x, y, w, h, x in the atlas] (+ frames, which animation: frame k at x in the atlas + k * (w + 1))
                for k, im in enumerate(fr): at.paste(im, (x + k * (im.width + 1), 0))
                pm.append([pb[0], pb[1], fr[0].width, fr[0].height, x] + ([len(fr), key] if key else [])); x += (fr[0].width + 1) * len(fr)
            at.save('%s/%s_parts.png' % (OUT, bid)); G['parts'] = pm
    if 'flick' in G: comp(group(G['out']), G['flick']).crop(bb).save('%s/%s_flick.png' % (OUT, bid))
    for k, i in G['anim'].items():
        c = cel(i)
        if c is None: print(bid, k, 'is empty in the file: kept the picture already exported'); continue
        c.crop(bb).save('%s/%s_%s.png' % (OUT, bid, k))
    for k, i in G.get('glow', {}).items(): cel(i).crop(bb).save('%s/%s_%s.png' % (OUT, bid, k))
    if 'floor' in G: fl = cel(G['floor']); fl.crop(fl.getbbox()).save('%s/%s_floor.png' % (OUT, bid))
    meta['b'][bid] = dict(x0=G['x0'] - ox, x1=G['x1'] - ox, top=G['top'] - oy, rb=G['rb'] - oy, bottom=G['bottom'] - oy, d0=G['d0'] - ox, d1=G['d1'] - ox, anim=list(G['anim']) + (['flick'] if 'flick' in G else []) + list(G.get('glow', {})) + (['lit'] if G.get('nightoff') else []))
    if 'glowMin' in G: meta['b'][bid]['glowMin'] = list(G['glowMin'])
    if 'outside' in G: meta['b'][bid]['outside'] = G['outside']   # (moving pieces seen from outside too)
    if 'glowK' in G: meta['b'][bid]['glowK'] = G['glowK']   # (how strong its glow is next to the neon's: a darker sign needs more)
    if inn is not None:   # drawn inside: the art itself, its front wall drawn in front of you, solid boxes (picture coords)
        meta['b'][bid].update(art=True, front=G['front'] - oy, solid=[[x - ox, y - oy, w, h] for x, y, w, h in G['solid']], counter=[G['counter'][0] - ox, G['counter'][1] - oy, G['counter'][2], G['counter'][3]], standin=bool(G.get('standin')))
        if G.get('parts'): meta['b'][bid]['parts'] = G['parts']   # [x, y, w, h (in the building's picture), x in <id>_parts.png]

W, H, L, F, *_ = read_frames('tools/src/Outdoor_items.aseprite')
LN = {l['name']: i for i, l in enumerate(L)}   # (12 Dec) layers by name: new layers in the file no longer shift what's exported
def save(i, name):
    if isinstance(i, str): i = LN[i]
    im = F[0][i]; bb = im.getbbox(); im.crop(bb).save('%s/%s.png' % (OUT, name)); return bb
# fences: a: the post the piece stands on (its foot), b: the other end (a post, or where an open end meets the next post)
FENCE = {'h': ('Layer 19', (7, 21), (48, 21)), 'h2': ('Layer 19 (4)', (7, 21), (48, 21)), 'hgate': ('Layer 19 (2)', (7, 21), (45, 21)),
         'v': ('Layer 3', (7, 13), (7, 49)), 'vopen': ('Layer 3 (2)', (5, 0), (5, 40)),
         'dd': ('Layer 19 (3)', (6, 23), (27, 43)), 'ddopen': ('Layer 19 (6)', (6, 23), (24, 37)), 'du': ('Layer 19 (5)', (27, 23), (6, 43))}
for n, (i, a, b) in FENCE.items():
    bb = save(i, 'fence_' + n); meta['fence'][n] = {'a': a, 'b': b, 'w': bb[2] - bb[0], 'h': bb[3] - bb[1]}
for n, i in (('one', 'Layer 20'), ('two', 'Layer 23')):
    bb = save(i, 'sign_' + n); meta['sign'][n] = {'w': bb[2] - bb[0], 'h': bb[3] - bb[1]}
# the two-sign picture (layer 22) split into its own signs: the arrow (pointing left), the same arrow turned round, and the small plain one under it.
# ax: the post's foot, from the picture's left (where it stands)
two = F[0][LN['Layer 23']].crop(F[0][LN['Layer 23']].getbbox())
def cut_sign(im, name):
    bb = im.getbbox(); im = im.crop(bb); im.save('%s/sign_%s.png' % (OUT, name))
    foot = [x for x in range(im.width) if im.getpixel((x, im.height - 1))[3]][0]
    meta['sign'][name] = {'w': im.width, 'h': im.height, 'ax': foot}
gap = next(y for y in range(two.height) if not any(two.getpixel((x, y))[3] for x in range(two.width)))   # the empty row between them
arrow = two.crop((0, 0, two.width, gap))
cut_sign(arrow, 'arrow_l'); cut_sign(arrow.transpose(Image.FLIP_LEFT_RIGHT), 'arrow_r'); cut_sign(two.crop((0, gap, two.width, two.height)), 'small')
deck = save('Layer 18', 'bridge_deck'); rail = save('Layer 22', 'bridge_rail'); post = save('Layer 21', 'bridge_post')
meta['bridge'] = {'rail': [rail[0] - deck[0], rail[1] - deck[1]], 'post': [post[0] - deck[0], post[1] - deck[1]]}   # the rails and posts, placed against the deck
# the wishing well (10 Dec art): its shadow (Layer 6), and the well itself (the stone ring, its front, the posts and rope, the roof, the vines), anchored at the middle of its foot
WELL = ['Layer 4', 'Layer 1', 'Layer 5', 'Layer 4 (2)', 'Layer 7']; wl = {l['name']: i for i, l in enumerate(L)}
body = Image.new('RGBA', (W, H)); [body.alpha_composite(F[0][wl[n]]) for n in WELL]; wb = body.getbbox(); body.crop(wb).save(OUT + '/well.png')
sh = F[0][wl['Layer 6']]; sb = sh.getbbox(); sh.crop(sb).save(OUT + '/well_shadow.png')
FOOT = (116, 116)   # the foot of the well in the picture (the middle of the bottom of its stone ring)
meta['well'] = {'ax': FOOT[0] - wb[0], 'ay': FOOT[1] - wb[1], 'sx': sb[0] - FOOT[0], 'sy': sb[1] - FOOT[1], 'solid': [94 - FOOT[0], 97 - FOOT[1], 46, 19]}   # solid: the stone ring's foot (x, y, w, h from the foot)
# (12 Dec) lamp posts: the arm to the left, to the right, seen from behind, from the front; the direction post (a sign with a lamp on top). ax: the post's foot
meta['lamp'] = {}
for n, ly in (('l', 'Light post'), ('r', 'Light post (2)'), ('b', 'Light post (3)'), ('f', 'Light post (4)'), ('post', 'Direction post')):
    if ly not in LN: continue
    im = F[0][LN[ly]]; bb = im.getbbox(); c = im.crop(bb); c.save('%s/lamp_%s.png' % (OUT, n))
    feet = [x for x in range(c.width) if c.getpixel((x, c.height - 1))[3]]; px = list(c.getdata())
    bulb = [(i % c.width, i // c.width) for i, p in enumerate(px) if p[3] and p[0] > 200 and p[1] > 170 and p[2] < 150]   # the lit glass (warm yellow pixels)
    bx = sum(b[0] for b in bulb) / len(bulb) if bulb else c.width / 2; by = sum(b[1] for b in bulb) / len(bulb) if bulb else 4
    meta['lamp'][n] = {'w': c.width, 'h': c.height, 'ax': (feet[0] + feet[-1]) / 2 if feet else c.width / 2, 'bulb': [round(bx, 1), round(by, 1)]}
json.dump(meta, open(OUT + '/bldg.json', 'w'), indent=1)
print(json.dumps(meta)[:600])
