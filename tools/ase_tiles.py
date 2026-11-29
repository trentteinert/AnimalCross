"""Aseprite reader that also understands tilemap layers (tilesets + tilemap cels): read_all(path) -> W, H, layers, {layer index: full-canvas RGBA} (first frame)."""
import struct, zlib
from PIL import Image
def read_all(path):
    d = open(path, 'rb').read(); W, H = struct.unpack_from('<HH', d, 8); off = 128
    fb, fm, old, dur, _, new = struct.unpack_from('<IHHHHI', d, off); n = new or old; p = off + 16; L = []; I = {}; TS = {}
    for _ in range(n):
        csz, ct = struct.unpack_from('<IH', d, p); b = p + 6
        if ct == 0x2004:
            fl, t, lv = struct.unpack_from('<HHH', d, b); bm, op = struct.unpack_from('<HB', d, b + 10); nl = struct.unpack_from('<H', d, b + 16)[0]
            e = {'flags': fl, 'type': t, 'lv': lv, 'blend': bm, 'op': op, 'name': d[b + 18:b + 18 + nl].decode('utf8', 'replace').strip()}
            if t == 2: e['ts'] = struct.unpack_from('<I', d, b + 18 + nl)[0]
            L.append(e)
        elif ct == 0x2023:
            tid, tfl, nt, tw, th = struct.unpack_from('<IIIHH', d, b); q = b + 4 + 4 + 4 + 2 + 2 + 2 + 14; nl = struct.unpack_from('<H', d, q)[0]; q += 2 + nl
            if tfl & 1: q += 8
            if tfl & 2:
                ln = struct.unpack_from('<I', d, q)[0]; raw = zlib.decompressobj().decompress(d[q + 4:q + 4 + ln]); raw = raw.ljust(tw * th * nt * 4, b'\0'); img = Image.frombytes('RGBA', (tw, th * nt), raw[:tw * th * nt * 4])
                TS[tid] = (tw, th, [img.crop((0, k * th, tw, k * th + th)) for k in range(nt)])
        elif ct == 0x2005:
            li, x, y, op, ctype, z = struct.unpack_from('<HhhBHh', d, b)
            full = Image.new('RGBA', (W, H))
            if ctype in (0, 2):
                w, h = struct.unpack_from('<HH', d, b + 16)
                raw = d[b + 20:b + 20 + w * h * 4] if ctype == 0 else zlib.decompressobj().decompress(d[b + 20:p + csz])
                full.alpha_composite(Image.frombytes('RGBA', (w, h), raw).crop((max(0, -x), max(0, -y), w, h)), (max(0, x), max(0, y))); I[li] = full
            elif ctype == 3:
                w, h, bpt, mid = struct.unpack_from('<HHHI', d, b + 16); raw = zlib.decompressobj().decompress(d[b + 16 + 2 + 2 + 2 + 4 + 12 + 10:p + csz])
                tw, th, tiles = TS[L[li]['ts']]
                for ty in range(h):
                    for tx in range(w):
                        v = struct.unpack_from('<I', raw, (ty * w + tx) * 4)[0] & mid
                        if v and v < len(tiles): full.alpha_composite(tiles[v], (x + tx * tw, y + ty * th)) if 0 <= x + tx * tw and 0 <= y + ty * th else None
                I[li] = full
        p += csz
    st = []
    for i, l in enumerate(L):
        while st and L[st[-1]]['lv'] >= l['lv']: st.pop()
        l['parent'] = st[-1] if st else None; l['vis'] = bool(l['flags'] & 1) and all(L[j]['flags'] & 1 for j in st)
        if l['type'] == 1: st.append(i)
    return W, H, L, I
