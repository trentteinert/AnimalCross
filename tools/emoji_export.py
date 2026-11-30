#!/usr/bin/env python3
"""The emote pop-out drawn in tools/src/Emoji_pop_out.aseprite, cut for the game (assets/ui/emoji/): frame (the thin-bordered box, 3 px corners, stretched to fit the slots)
and slot (one 16 x 16 slot). The game lays the slots 4 to a row, 18 px apart, 3 px in from the edge (js/hud.js HUD.emojiPop).   Run:  python3 tools/emoji_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_tiles import read_all
W, H, L, I = read_all('tools/src/Emoji_pop_out.aseprite'); by = {l['name']: i for i, l in enumerate(L)}
I[by['Layer 1']].save('assets/ui/emoji/frame.png')
I[by['Layer 3']].crop((3, 3, 19, 19)).save('assets/ui/emoji/slot.png')
print('ok')
