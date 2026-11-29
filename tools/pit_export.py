#!/usr/bin/env python3
"""The dig site pieces drawn in tools/src/Dig_site_pieces.aseprite, cut out for the pits (sunken ground) the game draws:
  face1: the wall of a one-level drop (Layer 3), face2: a two-level drop (Layer 3 (2)), drawn at the north edge of a pit and repeated sideways
  stairs_ns: the stone steps down a north/south ramp (Layer 10 (3) with its dirt, Layer 4 (2)), stairs_ew: the steps of an east/west ramp (Layer 10 (4) with Layer 7)
  floors: the colour of the pit floor one and two levels down (Layer 2, Layer 2 (2)); deeper ones are darkened further in the game
Also the same pieces recoloured for sand (tools/src/Dig_site_sand.aseprite): assets/tiles/pit_sand.png, PIT_ART_SAND.
Writes assets/tiles/pit.png, assets/tiles/pit_sand.png and js/pitdata.js.   Run:  python3 tools/pit_export.py"""
import sys, json; sys.path.insert(0, 'tools')
from ase_tiles import read_all
from PIL import Image
from collections import Counter
def export(src, out):
    W, H, L, I = read_all(src)
    by = {l['name']: i for i, l in enumerate(L)}
    def union(*names):
        im = Image.new('RGBA', (W, H))
        for n in names: im.alpha_composite(I[by[n]])
        return im.crop(im.getbbox())
    pieces = {'face1': union('Layer 3'), 'face2': union('Layer 3 (2)'), 'stairs_ns': union('Layer 10 (3)', 'Layer 4 (2)'), 'stairs_ns_short': union('Layer 10 (2)', 'Layer 4'), 'stairs_ew': union('Layer 10 (4)', 'Layer 7')}
    floor = lambda n: list(Counter(p for p in I[by[n]].get_flattened_data() if p[3]).most_common(1)[0][0][:3])
    # the soft outline around a pit's opening: the two tilesets (the ground at the top, the ground one level down), laid out by corner mask (which corners are the higher
    # ground: TL 1, TR 2, BL 4, BR 8) and kept to their outline only (the ground's own colour left out, so it goes over grass or sand as well)
    import struct, zlib
    import numpy as np
    def tilesets(path):
        d = open(path, 'rb').read(); fb, fm, old, dur, _, new = struct.unpack_from('<IHHHHI', d, 128); p = 144; out = {}
        for _ in range(new or old):
            csz, ct = struct.unpack_from('<IH', d, p); b = p + 6
            if ct == 0x2023:
                tid, tfl, nt, tw, th = struct.unpack_from('<IIIHH', d, b); q = b + 32; nl = struct.unpack_from('<H', d, q)[0]; q += 2 + nl; ln = struct.unpack_from('<I', d, q)[0]
                raw = zlib.decompressobj().decompress(d[q + 4:q + 4 + ln]); n = len(raw) // (tw * th * 4); out[tid] = [Image.frombytes('RGBA', (tw, th * n), raw[:n * tw * th * 4]).crop((0, k * th, tw, k * th + th)) for k in range(n)]
            p += csz
        return out
    def corners(t):
        a = np.array(t)[:, :, 3] > 0
        return sum(k for k, (y, x) in {1: (1, 1), 2: (1, 14), 4: (14, 1), 8: (14, 14)}.items() if a[y, x])
    TSS = tilesets(src)
    for key, tid in (('rim0', 0), ('rim1', 1)):   # Tileset 2 (id 0): the surface; Tileset 1 (id 1): one level down
        strip = Image.new('RGBA', (256, 16)); full = Image.new('RGBA', (256, 16)); tiles = TSS[tid]
        fill = Counter(p for t in tiles for p in t.get_flattened_data() if p[3]).most_common(1)[0][0]
        for t in tiles:
            m = corners(t)
            if not m: continue
            a = np.array(t); keep = (a[:, :, 3] > 0) & ~np.all(a == np.array(fill), axis=2); a[~keep] = 0; strip.paste(Image.fromarray(a), (m * 16, 0)); full.paste(t, (m * 16, 0))
        pieces[key] = strip; pieces[key.replace('rim', 'rimf')] = full   # rimf: the whole tile (its shape is where the higher ground is)
    x = 0; sheet = Image.new('RGBA', (sum(p.width + 1 for p in pieces.values()), max(p.height for p in pieces.values()))); meta = {}
    for k, p in pieces.items(): sheet.paste(p, (x, 0)); meta[k] = [x, 0, p.width, p.height]; x += p.width + 1
    for k in ('face1', 'face2'):   # how many rows at the top of a wall picture are plain ground (hidden under the ground's edge): the rock band starts below them
        a = np.array(pieces[k]); top = a[0, a.shape[1] // 2, :3]; rows = [np.mean(np.any(np.abs(a[y, :, :3].astype(int) - top.astype(int)) > 6, axis=1) & (a[y, :, 3] > 0)) for y in range(a.shape[0])]
        meta[k + '_top'] = next(y for y, r in enumerate(rows) if r > 0.2)
    meta['floors'] = [floor('Layer 2'), floor('Layer 2 (2)')]; meta['wall'] = floor('Layer 3')   # the back wall's plain colour
    sheet.save(out); return meta
dirt = export('tools/src/Dig_site_pieces.aseprite', 'assets/tiles/pit.png'); sand = export('tools/src/Dig_site_sand.aseprite', 'assets/tiles/pit_sand.png')
open('js/pitdata.js', 'w').write('// written by tools/pit_export.py: the dig site pieces in assets/tiles/pit.png ([x, y, w, h]), the pit floor colours one and two levels down and the wall colour; PIT_ART_SAND: the same for sand (assets/tiles/pit_sand.png)\nconst PIT_ART = %s;\nconst PIT_ART_SAND = %s;\n' % (json.dumps(dirt), json.dumps(sand)))
print(dirt); print(sand)
