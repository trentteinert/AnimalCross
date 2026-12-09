#!/usr/bin/env python3
"""Tiny dev server: serves the project and lets the map editor save maps/<area>.json and maps/colliders.json (PUT).
Usage: python3 server.py [port]   (binds to localhost only)"""
import http.server, json, os, sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 5173
ROOT = os.path.dirname(os.path.abspath(__file__))
import re
sys.path.insert(0, os.path.join(ROOT, 'tools'))
try:
    import ui_list; print(ui_list.write(), 'UI pictures listed for loading at the start')   # (assets/ui/files.json, up to date with what is in assets/ui)
except Exception as e:
    print('could not list the UI pictures:', e)
MAP_RE = re.compile(r'^/maps/([a-z0-9_-]{1,24})\.json$')


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')   # (kept, but checked for changes every time: you always see your edits, and a picture shown once is reused instead of fetched again)
        super().end_headers()

    def do_PUT(self):
        m = MAP_RE.match(self.path.split('?')[0])
        if not m:
            self.send_error(405, 'Only /maps/<name>.json can be saved')
            return
        n = int(self.headers.get('Content-Length') or 0)
        if n <= 0 or n > 2_000_000:
            self.send_error(413, 'Bad size')
            return
        try:
            data = json.loads(self.rfile.read(n))
            if m.group(1) == 'colliders': assert isinstance(data.get('kinds'), dict)   # the colliders edited in the editor (js/collide.js)
            else: assert data.get('v') == 1 and len(data['tiles']) == data.get('h', 64)
        except Exception:
            self.send_error(400, 'Not a valid map')
            return
        os.makedirs(os.path.join(ROOT, 'maps'), exist_ok=True)
        with open(os.path.join(ROOT, 'maps', m.group(1) + '.json'), 'w') as f:
            json.dump(data, f, separators=(',', ':'))
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'saved')


if __name__ == '__main__':
    class Server(http.server.ThreadingHTTPServer):
        request_queue_size = 256  # the page asks for a dozen files at once
    Server(('127.0.0.1', PORT), Handler).serve_forever()
