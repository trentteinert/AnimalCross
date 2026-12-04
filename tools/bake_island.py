"""Bake the island: draw it once in a headless browser and save the result as maps/island.bake, shipped with the game.

A first visit then loads the island from that file instead of drawing it (the slow part of loading on a phone). The file is
only used when it was made from exactly the same code, pictures and map as the page that loads it (js/tstore.js checks a
fingerprint), so after ANY change to js/, assets/ or maps/island.json run this again before you push, or the game quietly
falls back to drawing the island (as it did before the bake existed).

  python3 tools/bake_island.py        (needs: pip install playwright && playwright install chromium)
"""
import base64, functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *a):
        pass


def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Handler, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = 'http://localhost:%d/?net=&loadhold&nocache&area=island' % srv.server_address[1]
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={'width': 390, 'height': 844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(url)
        pg.wait_for_function("window.__game && AREA === 'island' && TERRAIN_MEMO.key && DIST_MEMO.key", timeout=300000)
        if errs:
            sys.exit('The page had errors, not baking:\n' + '\n'.join(errs))
        info = pg.evaluate("""async () => { const u8 = await TSTORE.makeBake(); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
          return { b64: btoa(s), ver: await TSTORE.version(), key: TERRAIN_MEMO.key }; }""")
        b.close()
    srv.shutdown()
    data = base64.b64decode(info['b64'])
    out = os.path.join(ROOT, 'maps', 'island.bake')
    with open(out, 'wb') as f:
        f.write(data)
    print('Baked %s: %.1f MB, version %s' % (os.path.relpath(out, ROOT), len(data) / 1e6, info['ver']))


if __name__ == '__main__':
    main()
