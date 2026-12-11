#!/usr/bin/env python3
"""The HUD drawn in tools/src/UI.aseprite, cut into pieces for the game (assets/ui/hud/*.png):
  boxes: box_rect (the level / tip / button box), box_pill, box_semi (the clock box): stretched from their corners in the game
  side buttons (box + icon): sq_log, sq_bag, sq_set, sq_chat, sq_com, sq_emoji; round action buttons: btn_dig, btn_brush, btn_use
  joystick: joy_ring, joy_knob; btn_discord (the round Discord button, Option 1 in the Discord btn group); icons: ic_sun, ic_moon, ic_tip, ic_gold, ic_gem, ic_kudos, ic_frag (bone fragments); ic_ach (the achievement ribbon: the Awards tab, the achievements window, achievement notices); xp_frame (the XP bar's outline); cursor (the pointing hand, also written at 3x as cursor3; cursor_dig3: the small mattock at 3x)
Run:  python3 tools/ui_export.py"""
import sys; sys.path.insert(0, 'tools')
from ase_tiles import read_all
from PIL import Image
W, H, L, I = read_all('tools/src/UI.aseprite'); by = {l['name']: i for i, l in enumerate(L)}
def piece(*names):
    im = Image.new('RGBA', (W, H))
    for n in names: im.alpha_composite(I[by[n]])
    return im.crop(im.getbbox())
P = {'box_rect': ['Layer 2 (7)'], 'box_pill': ['Pill shaped box'], 'box_semi': ['Semi-pill shaped box'],
     'sq_log': ['Layer 2 (8)', 'Layer 2'], 'sq_bag': ['Layer 2 (13)', 'Layer 2 (4)'], 'sq_set': ['Layer 2 (14)', 'Layer 7'],
     'sq_chat': ['Layer 2 (15)', 'Layer 8'], 'sq_com': ['Layer 2 (16)', 'Layer 9'], 'sq_emoji': ['Layer 2 (18)', 'Layer 11'],
     'btn_dig': ['Layer 2 (12)', 'Layer 1 (2)'], 'btn_brush': ['Layer 2 (10)', 'Layer 3 (3)'], 'btn_use': ['Layer 2 (17)', 'Layer 10'],
     'joy_ring': ['Layer 4'], 'joy_knob': ['Layer 2 (3)'], 'ic_sun': ['Day'], 'ic_moon': ['Night'], 'ic_tip': ['Layer 13'], 'ic_gold': ['Gold'], 'ic_kudos': ['Gold (2)'], 'ic_gem': ['Gems'], 'ic_frag': ['Bone shards'], 'ic_ach': ['Achievment icon'],
     'xp_frame': ['XP bar'], 'btn_discord': ['Layer 2 (20)', 'Layer 3 (4)'], 'cursor': ['Layer 12'], 'hand_soft': ['Layer 12 (2)']}   # hand_soft: the quieter hand over things you can use
for k, names in P.items(): piece(*names).save('assets/ui/hud/%s.png' % k)
c = piece('Layer 12'); c.resize((c.width * 3, c.height * 3), Image.NEAREST).save('assets/ui/hud/cursor3.png')
c = piece('Layer 1 (2)'); c.resize((c.width * 3, c.height * 3), Image.NEAREST).save('assets/ui/hud/cursor_dig3.png')   # the small mattock: the pointer over the world when a click digs
print('wrote', len(P) + 1, 'pieces')
