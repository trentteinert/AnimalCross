#!/usr/bin/env python3
"""The emote pop-out drawn in tools/src/Emoji_pop_out.aseprite, cut for the game (assets/ui/emoji/): frame (the thin-bordered box, 3 px corners, stretched to fit the slots)
and slot (one 16 x 16 slot). The game lays the slots 4 to a row, 18 px apart, 3 px in from the edge (js/hud.js HUD.emojiPop).   Run:  python3 tools/emoji_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_tiles import read_all
W, H, L, I = read_all('tools/src/Emoji_pop_out.aseprite'); by = {l['name']: i for i, l in enumerate(L)}
I[by['Layer 1']].save('assets/ui/emoji/frame.png')
I[by['Layer 3']].crop((3, 3, 19, 19)).save('assets/ui/emoji/slot.png')
# the emotes themselves (tools/src/Emoji_pop_out_art.aseprite): each 12 x 12, named by what it is
W2, H2, L2, I2 = read_all('tools/src/Emoji_pop_out_art.aseprite'); b2 = {l['name']: i for i, l in enumerate(L2)}
from PIL import Image
EMO = {'Layer 2 (2)': 'wave', 'Layer 5 (2)': 'smile', 'Layer 5 (4)': 'laugh', 'Layer 6': 'party', 'Layer 5 (3)': 'grin', 'Layer 5': 'cry', 'Layer 2': 'thumbs', 'Layer 4': 'heart'}
for n, f in EMO.items():
    im = I2[b2[n]]; c = im.crop(im.getbbox()); o = Image.new('RGBA', (12, 12)); o.alpha_composite(c, ((12 - c.width) // 2, (12 - c.height) // 2)); o.save('assets/ui/emoji/e_%s.png' % f)
print('ok')
