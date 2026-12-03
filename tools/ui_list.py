#!/usr/bin/env python3
"""Every picture under assets/ui as a list for the game to load and keep decoded at the start (assets/ui/files.json), so a window never puts itself
together piece by piece the first time it opens. server.py writes it every time it starts; run it by hand after adding UI pictures when you host elsewhere:
python3 tools/ui_list.py"""
import glob, json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def write():
    base = os.path.join(ROOT, 'assets', 'ui')
    files = sorted(os.path.relpath(f, base).replace(os.sep, '/') for f in glob.glob(os.path.join(base, '**', '*.png'), recursive=True))
    with open(os.path.join(base, 'files.json'), 'w') as f: json.dump(files, f, separators=(',', ':'))
    return len(files)
if __name__ == '__main__': print(write(), 'UI pictures -> assets/ui/files.json')
