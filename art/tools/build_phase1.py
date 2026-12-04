"""Phase 1 Pixel-Art Generator for Crown of Ashes.
Produces master palette strip, 3 sample characters (+ 48x48 portraits),
3 sample enemies (idle + telegraph), 1 sample boss (Re Melma 64x64),
1 sample tileset (Caverna 16x16), a full 360x280 gameplay & HUD mockup,
the Phase 1 style guide contact sheet, and automated self-review sheets.
"""
import json
import math
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.dirname(__file__))

from pixlib import Canvas, load_palette, from_pixel_map, draw_text, TRANSPARENT

PAL_JSON = os.path.join(ROOT, 'art', 'palette', 'palette.json')
PAL_DATA, P, PAL_ORDERED = load_palette(PAL_JSON)


def save_sprite(canvas, rel_path):
    out_path = os.path.join(ROOT, rel_path)
    canvas.save_png(out_path)
    return out_path


# ═══════════════════════════════════════════════════════════════════════
# 1. PALETTE SWATCH STRIP (art/palette/palette.png)
# ═══════════════════════════════════════════════════════════════════════
def build_palette_strip():
    sw = 18
    sh = 28
    c = Canvas(len(PAL_ORDERED) * sw, sh, P['ink'])
    for i, (_cid, _hex, rgba, _ramp) in enumerate(PAL_ORDERED):
        c.rect(i * sw + 1, 1, sw - 2, sh - 2, rgba)
    save_sprite(c, 'art/palette/palette.png')
    return c


# ═══════════════════════════════════════════════════════════════════════
# 2. THREE SAMPLE CHARACTERS (24x24 sprites + 48x48 portraits)
# ═══════════════════════════════════════════════════════════════════════
VEX_LEGEND = {
    'k': 'ink', '1': 'slate_deep', '2': 'slate_dark', '3': 'slate_mid',
    '4': 'slate_hi', '5': 'steel_peak', 'b': 'bone_gray', 'w': 'pale_ash',
    'a': 'ash_dark', 'm': 'ash_mid', 'g': 'gold_mid', 'y': 'gold_hi',
    'e': 'ember_org', 'i': 'ivory', 'c': 'cyan_hi', 'r': 'earth_dark',
}

VEX_IDLE_0 = [
    "........................",
    "........kkkkkk..........",
    "......kk443332kk........",
    ".....k4433332221k.......",
    "....k433wwwwbbb21k......",
    "....k32wwwwwbbba1k......",
    "....k22wwkwwbkba1k......",
    "....k22wekwwekba1k......",
    "....k22wwwwwbbba1k......",
    ".....k21wwbbbba1k.......",
    ".....kkggggggggkk.......",
    "....k4433y3332211k..kkk.",
    "...k43333333222111kkgyyk",
    "...k3333333222111k.kyeik",
    "...k333322222111k..kgeyk",
    "....k3222221111k....kkk.",
    "....k2222111111k........",
    "....k222111111k.........",
    ".....k2111kk11k.........",
    ".....k211k..k1k.........",
    ".....kaak...kak.........",
    ".....kkkk...kkk.........",
    "........................",
    "........................",
]

VEX_IDLE_1 = [
    "........................",
    "........................",
    "........kkkkkk..........",
    "......kk443332kk........",
    ".....k4433332221k.......",
    "....k433wwwwbbb21k......",
    "....k32wwwwwbbba1k......",
    "....k22wwkwwbkba1k......",
    "....k22wekwwekba1k......",
    "....k22wwwwwbbba1k......",
    ".....k21wwbbbba1k.......",
    ".....kkggggggggkk...kkk.",
    "....k4433y3332211k.kgyyk",
    "...k43333333222111kkyeik",
    "...k3333333222111k.kgeyk",
    "....k33222221111k...kkk.",
    "....k2222211111k........",
    "....k222111111k.........",
    ".....k2111kk11k.........",
    ".....k211k..k1k.........",
    ".....kaak...kak.........",
    ".....kkkk...kkk.........",
    "........................",
    "........................",
]

REX_LEGEND = {
    'k': 'ink', '1': 'crim_deep', '2': 'crim_dark', '3': 'crim_mid',
    '4': 'ember_red', '5': 'ember_org', 'y': 'pbullet_mid', 'i': 'ivory',
    'a': 'ash_dark', 'm': 'ash_mid', 'l': 'ash_light', 'b': 'bone_gray',
    'g': 'gold_dark', 'h': 'gold_mid', 'o': 'gold_hi',
}

REX_IDLE_0 = [
    "........................",
    ".......kkkkkkkk.........",
    ".....kk44433322kk.......",
    "....k443333322221k......",
    "....k433333322211k......",
    "...k433kkkyyk22211k.....",
    "...k333k5ii5k22211k.....",
    "...k333kkkyyk22111k.....",
    "....k322222222111k......",
    "..kkkghhhhhhhhggkkk.....",
    ".kbl4443333322221lbk....",
    ".kml4433goyg32211lmk.kkk",
    ".kal3333gyyg22211lakkmak",
    "..kk3333322222111kkkmbbk",
    "...k3332222221111k.kmaak",
    "...k2222222111111k..kkk.",
    "...k222211111111k.......",
    "....k22111kk1111k.......",
    "....k2111k..k111k.......",
    "....kaaak....kaak.......",
    "...kmmmmk....kmmmk......",
    "...kkkkkk....kkkkk......",
    "........................",
    "........................",
]

REX_IDLE_1 = [
    "........................",
    "........................",
    ".......kkkkkkkk.........",
    ".....kk44433322kk.......",
    "....k443333322221k......",
    "....k433333322211k......",
    "...k433kkkyyk22211k.....",
    "...k333k5ii5k22211k.....",
    "...k333kkkyyk22111k.....",
    "....k322222222111k......",
    "..kkkghhhhhhhhggkkk.....",
    ".kbl4443333322221lbk.kkk",
    ".kml4433goyg32211lmkkmak",
    ".kal3333gyyg22211lakmbbk",
    "..kk3333322222111kkkmaak",
    "...k3322222221111k..kkk.",
    "...k222222111111k.......",
    "....k22111kk1111k.......",
    "....k2111k..k111k.......",
    "....kaaak....kaak.......",
    "...kmmmmk....kmmmk......",
    "...kkkkkk....kkkkk......",
    "........................",
    "........................",
]

MIRA_LEGEND = {
    'k': 'ink', '1': 'moss_deep', '2': 'moss_dark', '3': 'moss_mid',
    '4': 'moss_hi', 'v': 'venom_glow', 'a': 'ash_dark', 'm': 'ash_mid',
    'l': 'ash_light', 's': 'steel_peak', 'g': 'gold_mid', 'y': 'gold_hi',
    'i': 'ivory',
}

MIRA_IDLE_0 = [
    ".........kk.............",
    "........k43k............",
    ".......k4332k...........",
    "......k433322k..........",
    ".....k43332221k.........",
    "...kk4333222211kk.......",
    "..k44332222211112k......",
    "....kk1aaaaaa1kk........",
    ".....k1aaviva1k.........",
    ".....k1aaaaaa1k.........",
    "......kkgyygkk..........",
    ".....k43332221k.........",
    "....k4333322211k..kkkkkk",
    "....k3333222111kksslmllk",
    "....k3332222111kkmmmmllk",
    ".....k32222111k...kkkkkk",
    ".....k22221111k.........",
    ".....k22211111k.........",
    ".....k2211111k..........",
    "......k21k.k1k..........",
    "......kaak.kak..........",
    "......kkkk.kkk..........",
    "........................",
    "........................",
]

MIRA_IDLE_1 = [
    "........................",
    ".........kk.............",
    "........k43k............",
    ".......k4332k...........",
    "......k433322k..........",
    ".....k43332221k.........",
    "...kk4333222211kk.......",
    "..k44332222211112k......",
    "....kk1aaaaaa1kk........",
    ".....k1aaviva1k.........",
    ".....k1aaaaaa1k.........",
    "......kkgyygkk..........",
    ".....k43332221k...kkkkkk",
    "....k4333322211kksslmllk",
    "....k3333222111kkmmmmllk",
    ".....k32222111k...kkkkkk",
    ".....k22221111k.........",
    ".....k22211111k.........",
    ".....k2211111k..........",
    "......k21k.k1k..........",
    "......kaak.kak..........",
    "......kkkk.kkk..........",
    "........................",
    "........................",
]


def _portrait_base(bg_ramp, accent_id):
    """Create a 48x48 atmospheric vignette portrait backdrop (frame added after drawing bust)."""
    c = Canvas(48, 48, P['void_dark'])
    c.rect(2, 2, 44, 44, P[bg_ramp[0]])
    c.rect(4, 4, 40, 38, P[bg_ramp[1]])
    # Subtle top-left dithered light shaft + bottom dark vignette
    for y in range(4, 42):
        for x in range(4, 44):
            s = x + y
            if 10 <= s <= 30 and (x + y) % 2 == 0:
                c.set(x, y, P[bg_ramp[2]])
            elif y >= 34 and (x + y) % 2 == 0:
                c.set(x, y, P[bg_ramp[0]])
    return c


def _portrait_frame(c, accent_id):
    c.rect_outline(0, 0, 48, 48, P['ink'])
    c.rect_outline(1, 1, 46, 46, P['gold_dark'])
    c.rect_outline(2, 2, 44, 44, P[accent_id])
    for rx, ry in ((2, 2), (44, 2), (2, 44), (44, 44)):
        c.rect(rx, ry, 2, 2, P['gold_hi'])
        c.set(rx, ry, P['ivory'])
    return c


def build_portrait_vex():
    """True 1px native 48x48 portrait of Vex: hooded slate wanderer, ivory mask, ember eyes & floating spark."""
    c = _portrait_base(('slate_deep', 'slate_dark', 'slate_mid'), 'cyan_hi')
    bust = Canvas(48, 48)
    # Draped cloak shoulders
    bust.ellipse(23, 44, 17, 13, P['slate_dark'])
    bust.ellipse(21, 42, 13, 9, P['slate_mid'])
    bust.ellipse(27, 45, 11, 8, P['slate_deep'])
    # Hood dome (1px smooth organic silhouette, top-left lit)
    bust.ellipse(23, 21, 13, 13, P['slate_dark'])
    bust.ellipse(20, 18, 10, 9, P['slate_mid'])
    bust.ellipse(17, 14, 5, 4, P['slate_hi'])
    bust.rect(14, 11, 5, 1, P['steel_peak'])
    # Hood inner shadow recess
    bust.ellipse(23, 22, 9, 9, P['ink'])
    # Bone-ivory mask inside hood
    bust.ellipse(23, 22, 7.5, 7.5, P['bone_gray'])
    bust.ellipse(21, 20, 6, 6, P['pale_ash'])
    bust.rect(18, 16, 4, 2, P['ivory'])
    # Mask crack detail (subtle dark-fantasy character)
    for cx, cy in ((26, 16), (25, 17), (26, 18)):
        bust.set(cx, cy, P['ash_mid'])
    # Expressive hooded eyes (deep sockets + ember-gold pupils + ivory glint)
    for ex in (18, 25):
        bust.rect(ex, 20, 4, 4, P['ink'])
        bust.rect(ex + 1, 21, 2, 2, P['ember_org'])
        bust.set(ex + 1, 21, P['ivory'])
    # Chin shadow + gold ceremonial mantle clasp & trim
    bust.rect(14, 31, 18, 3, P['gold_dark'])
    bust.rect(15, 31, 16, 2, P['gold_mid'])
    bust.rect(16, 31, 7, 1, P['gold_hi'])
    bust.rect(21, 30, 4, 5, P['gold_hi'])
    bust.rect(22, 31, 2, 3, P['cyan_hi'])
    bust.set(22, 31, P['ivory'])
    # Cloak vertical fold shading
    for fx, col in ((13, 'slate_hi'), (16, 'slate_deep'), (29, 'slate_deep'), (32, 'ink')):
        bust.rect(fx, 35, 1, 10, P[col])
    # Floating ember wisp on right foreground
    bust.ellipse(37, 29, 3.2, 3.2, P['ember_org'])
    bust.ellipse(37, 29, 2.0, 2.0, P['gold_hi'])
    bust.set(36, 28, P['ivory'])
    bust.add_outline(P['ink'])
    c.ellipse(37, 29, 6, 6, P['slate_mid'])
    c.blit(bust, 0, 0)
    return _portrait_frame(c, 'cyan_hi')


def build_portrait_rex():
    """True 1px native 48x48 portrait of Rex: crimson-armored heavy trooper with glowing forge visor."""
    c = _portrait_base(('crim_deep', 'crim_dark', 'crim_mid'), 'ember_org')
    bust = Canvas(48, 48)
    # Heavy broad pauldrons & chestplate
    bust.ellipse(24, 45, 20, 12, P['crim_dark'])
    bust.ellipse(11, 39, 7, 6, P['ash_mid'])
    bust.ellipse(10, 37, 5, 3.5, P['bone_gray'])
    bust.ellipse(37, 39, 7, 6, P['ash_dark'])
    bust.ellipse(36, 37, 4, 3, P['ash_light'])
    # Armored chest core
    bust.rect(14, 34, 20, 11, P['crim_mid'])
    bust.rect(15, 34, 8, 9, P['ember_red'])
    bust.rect(26, 35, 7, 9, P['crim_deep'])
    # Gold collar gorget + furnace core emblem
    bust.rect(13, 31, 22, 4, P['gold_dark'])
    bust.rect(14, 31, 19, 2, P['gold_mid'])
    bust.rect(15, 31, 9, 1, P['gold_hi'])
    bust.rect(21, 37, 6, 5, P['gold_dark'])
    bust.rect(22, 38, 4, 3, P['ember_org'])
    bust.rect(23, 38, 2, 2, P['ivory'])
    # Heavy domed iron-crimson helmet
    bust.ellipse(24, 20, 12.5, 11.5, P['crim_dark'])
    bust.ellipse(21, 17, 10, 8.5, P['crim_mid'])
    bust.ellipse(18, 13, 6, 4, P['ember_red'])
    bust.rect(16, 10, 5, 2, P['ember_org'])
    # Helmet crest ridge
    bust.rect(22, 8, 4, 7, P['gold_mid'])
    bust.rect(22, 8, 2, 6, P['gold_hi'])
    bust.set(22, 9, P['ivory'])
    # Recessed glowing cyclops/slit visor
    bust.rect(14, 18, 20, 6, P['ink'])
    bust.rect(15, 19, 18, 4, P['crim_deep'])
    bust.rect(16, 20, 16, 2, P['ember_org'])
    bust.rect(18, 20, 11, 2, P['pbullet_mid'])
    bust.rect(19, 20, 5, 1, P['ivory'])
    # Chin respirator grille
    bust.rect(19, 26, 10, 4, P['ash_dark'])
    for gx in (20, 23, 26):
        bust.rect(gx, 27, 2, 2, P['ash_light'])
    bust.add_outline(P['ink'])
    c.blit(bust, 0, 0)
    return _portrait_frame(c, 'ember_org')


def build_portrait_mira():
    """True 1px native 48x48 portrait of Mira: moss-cloak sniper with wide pointed hat & glowing sight eye."""
    c = _portrait_base(('moss_deep', 'moss_dark', 'moss_mid'), 'venom_glow')
    bust = Canvas(48, 48)
    # Narrow ranger cloak shoulders + leather strap
    bust.ellipse(23, 45, 15, 12, P['moss_dark'])
    bust.ellipse(20, 43, 10, 8, P['moss_mid'])
    bust.ellipse(27, 45, 9, 8, P['moss_deep'])
    # Gold neckerchief scarf
    bust.rect(16, 31, 14, 4, P['gold_dark'])
    bust.rect(17, 31, 11, 2, P['gold_mid'])
    bust.rect(17, 31, 6, 1, P['gold_hi'])
    # Diagonal bandolier
    for i in range(10):
        bust.rect(16 + i, 35 + i, 2, 2, P['earth_warm'])
    # Shadowed face under brim
    bust.ellipse(23, 25, 8, 7, P['ink'])
    bust.ellipse(23, 25, 6.5, 5.5, P['ash_dark'])
    # Glowing emerald-venom sniper eye + dark eyepatch/shadow
    bust.rect(18, 23, 3, 2, P['ash_mid'])
    bust.rect(24, 22, 5, 4, P['ink'])
    bust.rect(25, 23, 3, 2, P['moss_hi'])
    bust.rect(25, 23, 2, 1, P['venom_glow'])
    bust.set(25, 23, P['ivory'])
    # Wide-brimmed pointed dark-moss hat (signature silhouette!)
    bust.ellipse(23, 20, 18, 4, P['moss_dark'])
    bust.ellipse(19, 19, 12, 2.5, P['moss_mid'])
    bust.rect(8, 18, 9, 1, P['moss_hi'])
    # Pointed crown of hat sloping slightly left-to-top
    for row in range(13):
        hw = max(1, int(9 - row * 0.72))
        cx = 23 - (row // 4)
        y = 18 - row
        bust.rect(cx - hw, y, hw * 2, 1, P['moss_dark'])
        bust.rect(cx - hw, y, max(1, hw), 1, P['moss_mid'])
        if hw >= 2:
            bust.rect(cx - hw, y, max(1, hw // 2), 1, P['moss_hi'])
    # Hat band + gold buckle
    bust.rect(15, 16, 16, 2, P['gold_dark'])
    bust.rect(17, 16, 8, 1, P['gold_hi'])
    bust.rect(22, 15, 3, 3, P['gold_hi'])
    bust.set(23, 16, P['ink'])
    # Long steel rifle barrel slung behind right shoulder
    for i in range(15):
        bust.rect(31 + i // 2, 24 + i, 3, 2, P['ash_mid'])
        bust.set(31 + i // 2, 24 + i, P['steel_peak'])
    bust.add_outline(P['ink'])
    c.blit(bust, 0, 0)
    return _portrait_frame(c, 'venom_glow')


# ═══════════════════════════════════════════════════════════════════════
# 3. THREE SAMPLE ENEMIES (20x20 / 24x24, Idle + Telegraph)
# ═══════════════════════════════════════════════════════════════════════
ENEMY_NORMAL_LEGEND = {
    'k': 'ink', '1': 'earth_deep', '2': 'earth_dark', '3': 'earth_mid',
    '4': 'earth_warm', '5': 'earth_hi', 'e': 'ember_org', 'i': 'ivory',
    'r': 'ember_red',
}

ENEMY_NORMAL_IDLE = [
    "....................",
    "....kk........kk....",
    "...k54k.kkkk.k43k...",
    "...k544k5544k321k...",
    "..k55444433332211k..",
    "..k54443333322211k..",
    "..k44333333322211k..",
    ".k443kk333kk322111k.",
    ".k43kiek3kiek22111k.",
    ".k33krek3krek22111k.",
    ".k333kk333kk222111k.",
    ".k3333333332221111k.",
    "..k3332kkkk221111k..",
    "..k22222222211111k..",
    "...k222211111111k...",
    "...kk221kkkk111kk...",
    "..k321k......k112k..",
    "..kkkk........kkkk..",
    "....................",
    "....................",
]

ENEMY_NORMAL_TELE = [
    "...kk..........kk...",
    "..k55k.kkkkkk.k43k..",
    "..k544k555443k322k..",
    ".k554444333332221k..",
    ".k5444333333222111k.",
    ".k443kk333kk322111k.",
    ".k43kiik3kiik22111k.",
    ".k33keek3keek22111k.",
    ".k333kk333kk222111k.",
    ".k3333kkkkk2221111k.",
    ".k333krrrrrk221111k.",
    "..k22keeeeek11111k..",
    "..k222kkkkk111111k..",
    "...k222111111111k...",
    "..kk211kkkkkk111kk..",
    ".k3211k......k1112k.",
    ".kkkkk........kkkkk.",
    "....................",
    "....................",
    "....................",
]

ENEMY_SHOOTER_LEGEND = {
    'k': 'ink', '1': 'plum_deep', '2': 'plum_dark', '3': 'plum_mid',
    '4': 'plum_hi', '5': 'plum_peak', 'm': 'moss_hi', 'v': 'venom_glow',
    'p': 'ebullet_mid', 'c': 'ebullet_core', 'r': 'ebullet_rim',
}

ENEMY_SHOOTER_IDLE = [
    "........kkk.........",
    ".......k432k........",
    "......k43322k.......",
    ".....k4333221k......",
    "....k433322211k.....",
    "...k43322222111k....",
    "..k432kkkkkkkk11k...",
    "..k32k11111111k1k...",
    "...kk11m111m11kk....",
    "....k11v111v11k.....",
    "....k111111111k.....",
    "...k32211111221k....",
    "..k4332222222111k...",
    "..k3322222221111k...",
    "...k22221111111k....",
    "...k2211111111k.....",
    "....k211kk111k......",
    "....kkkk..kkkk......",
    "....................",
    "....................",
]

ENEMY_SHOOTER_TELE = [
    "........kkk.........",
    ".......k543k........",
    "......k54332k.......",
    ".....k4433221k......",
    "....k433322211k.....",
    "...k43322222111k....",
    "..k432kkkkkkkk11k...",
    "..k32k11111111k1k...",
    "...kk11v111v11kk....",
    "...k111rpppr111k....",
    "...k11rpcccp111k....",
    "...k321rpppr221k....",
    "..k43322rrr22111k...",
    "..k3322222221111k...",
    "...k22221111111k....",
    "...k2211111111k.....",
    "....k211kk111k......",
    "....kkkk..kkkk......",
    "....................",
    "....................",
]

ENEMY_TANK_LEGEND = {
    'k': 'ink', '1': 'slate_deep', '2': 'slate_dark', '3': 'slate_mid',
    '4': 'slate_hi', '5': 'steel_peak', 'a': 'ash_dark', 'r': 'ember_red',
    'o': 'ember_org', 'y': 'pbullet_mid', 'i': 'ivory',
}

ENEMY_TANK_IDLE = [
    "....kk............kk....",
    "...k54k..........k43k...",
    "...k432k..kkkk..k321k...",
    "....k322kk5443kk221k....",
    "....k32224433322211k....",
    "...k432223333222111k....",
    "..k54322kkrrkk221111k...",
    "..k4322krioork221111k...",
    ".k543222kkrrkk2211111k..",
    ".k4332222222222211111k..",
    ".k4322233koyk33221111k..",
    ".k322233kyiiyk3221111k..",
    ".k322233koyok33221111k..",
    "..k2222233kk33221111k...",
    "..k22222222222211111k...",
    "...k222221111111111k....",
    "...k22211111111111k.....",
    "...k221111kkkk1111k.....",
    "...k2111k......k11k.....",
    "..k32111k......k111k....",
    "..k22111k......k111k....",
    "..kkkkkkk......kkkkk....",
    "........................",
    "........................",
]

ENEMY_TANK_TELE = [
    "...kk..............kk...",
    "..k54k............k43k..",
    "..k432k..kkkkkk..k321k..",
    "...k322kk554433kk221k...",
    "...k3222443333222111k...",
    "..k54322kkyyykk221111k..",
    ".k54322kyiiiiyk2211111k.",
    ".k43222kkoooook2211111k.",
    ".k4332222kkkk222111111k.",
    "k5432223koyyok322111111k",
    "k432223kyiiiiyk32211111k",
    "k322223kkoooook32211111k",
    ".k3222223kkkk322211111k.",
    "..k222222222222211111k..",
    "...k2222211111111111k...",
    "...k222111kkkk11111k....",
    "...k22111k....k1111k....",
    "..k32111k......k1111k...",
    "..k22111k......k1111k...",
    "..kkkkkkk......kkkkkk...",
    "........................",
    "........................",
    "........................",
    "........................",
]


# ═══════════════════════════════════════════════════════════════════════
# 4. SAMPLE BOSS: RE MELMA (slime, 64x64 multi-part: body + crown + bones)
# ═══════════════════════════════════════════════════════════════════════
def build_boss_slime(telegraph=False):
    c = Canvas(64, 64)
    # Part 1: Symmetrical bulbous gelatinous body (top-left lighting, selective dark-moss outline)
    cy = 39 if not telegraph else 41
    rx = 24 if not telegraph else 26
    ry = 18 if not telegraph else 16

    for y in range(18, 60):
        for x in range(4, 60):
            # Wavy drip hem at bottom + domed bell silhouette
            nx = (x - 32.0) / rx
            ny = (y - cy) / ry
            wobble = 0.08 * math.sin((x - 32.0) * 0.45) if y > cy + 6 else 0.0
            d = nx * nx + ny * ny + wobble
            if y > cy + 12:
                # Flatten bottom pool slightly
                if abs(x - 32) <= rx - 1 and y <= 57 + int(math.sin(x * 0.6)):
                    d = min(d, 0.96)
            if d <= 1.0:
                # Directional top-left shading
                lx = (x - 24.0) / rx
                ly = (y - (cy - 7.0)) / ry
                ld = lx * lx + ly * ly
                if d > 0.86:
                    col = P['moss_dark']
                elif ld < 0.24:
                    col = P['venom_glow']
                elif ld < 0.62:
                    col = P['moss_hi']
                elif ny > 0.42:
                    col = P['moss_dark']
                else:
                    col = P['moss_mid']
                c.set(x, y, col)

    # Selective dark-moss outline around slime body
    c.add_outline(P['moss_deep'])

    # Specular bubble highlights (top-left)
    c.rect(16, cy - 11, 5, 3, P['venom_glow'])
    c.rect(17, cy - 12, 3, 1, P['ivory'])
    c.rect(14, cy - 6, 2, 2, P['venom_glow'])

    # Suspended ancient bones & skull inside translucent ooze (Isaac-like humor)
    # Floating rib/bone left
    c.rect(14, 43, 6, 2, P['bone_gray'])
    c.rect(13, 42, 2, 4, P['pale_ash'])
    c.rect(19, 42, 2, 4, P['bone_gray'])
    # Floating ember skull right
    c.rect(43, 42, 6, 5, P['bone_gray'])
    c.rect(44, 41, 4, 2, P['pale_ash'])
    c.set(44, 44, P['moss_deep'])
    c.set(47, 44, P['moss_deep'])
    c.rect(44, 47, 4, 1, P['ash_light'])

    # Expressive face: sunken dark eyes + ember/magenta glow + wide goofy-ominous maw
    eye_col = P['ebullet_mid'] if telegraph else P['ember_org']
    eye_core = P['ebullet_core'] if telegraph else P['ivory']
    for ex in (23, 37):
        c.rect(ex - 2, cy - 5, 6, 6, P['ink'])
        c.rect(ex - 1, cy - 4, 4, 4, P['moss_deep'])
        c.rect(ex, cy - 3, 2, 2, eye_col)
        c.set(ex, cy - 3, eye_core)

    # Wide drooling mouth
    if telegraph:
        c.rect(24, cy + 3, 16, 7, P['ink'])
        c.rect(25, cy + 4, 14, 5, P['ebullet_rim'])
        c.rect(27, cy + 5, 10, 3, P['ebullet_mid'])
        c.rect(29, cy + 6, 6, 1, P['ebullet_core'])
    else:
        c.rect(25, cy + 3, 14, 5, P['ink'])
        c.rect(26, cy + 4, 12, 3, P['crim_deep'])
        # Crooked slime teeth
        for tx in (27, 31, 35):
            c.rect(tx, cy + 4, 2, 2, P['pale_ash'])

    # Part 2: Crooked burned-iron & gold royal crown sitting atop the slime
    crown = Canvas(26, 16)
    CROWN_LEGEND = {
        'k': 'ink', 'd': 'gold_dark', 'g': 'gold_mid', 'y': 'gold_hi',
        'i': 'ivory', 'r': 'ember_red', 'e': 'ember_org', 'a': 'ash_dark',
    }
    CROWN_MAP = [
        "...........kk.............",
        "..kk......kyik......kk....",
        ".kyik.....kgyk.....kygk...",
        ".kgyk....kggyk....kggdk...",
        ".kggyk..kggydgk..kggdk....",
        "..kggyk.kgyrydk.kggdk.....",
        "..kggydkgyerddgkggdk......",
        "..kggyggggggggggggdk......",
        "..kgyyyyyyyyyggggddk......",
        "..kggdaagggdaagggddk......",
        "..kddddddddddddddddk......",
        "...kkkkkkkkkkkkkkkk.......",
    ]
    cr = from_pixel_map(CROWN_MAP, CROWN_LEGEND, P)
    crown_y = (cy - ry) - 9
    c.blit(cr, 19, crown_y)

    return c


def build_boss_slime_icon():
    c = Canvas(16, 16, P['void_dark'])
    c.ellipse(8, 10, 6, 4.5, P['moss_mid'])
    c.ellipse(7, 9, 4, 2.5, P['moss_hi'])
    c.rect(5, 3, 6, 3, P['gold_mid'])
    c.set(5, 2, P['gold_hi']); c.set(8, 2, P['gold_hi']); c.set(10, 2, P['gold_hi'])
    c.set(6, 9, P['ink']); c.set(10, 9, P['ink'])
    c.set(6, 10, P['ember_org']); c.set(10, 10, P['ember_org'])
    c.add_outline(P['ink'])
    return c


# ═══════════════════════════════════════════════════════════════════════
# 5. SAMPLE TILESET: CAVERNA (Floor 1, 16x16 tiles + doors + props)
# ═══════════════════════════════════════════════════════════════════════
def build_caverna_tiles():
    tiles = {}

    # 4 Floor variants (dark, organic flagstones — quiet value band so bullets & enemies pop!)
    for v in range(4):
        t = Canvas(16, 16, P['earth_deep'])
        # Broken organic mortar hairline (avoids harsh uniform wireframe grid)
        t.rect(0, 0, 10, 1, P['void_dark'])
        t.rect(12, 0, 4, 1, P['void_dark'])
        t.rect(0, 0, 1, 7, P['void_dark'])
        t.rect(0, 10, 1, 6, P['void_dark'])
        # Subtle worn stone top-left glint (only short segments, never full box)
        t.rect(2, 1, 5, 1, P['earth_dark'])
        t.rect(1, 2, 1, 3, P['earth_dark'])
        # Internal staggered flagstone seam on alternating variants
        if v == 0:
            t.rect(7, 8, 9, 1, P['void_dark'])
            t.rect(7, 8, 1, 8, P['void_dark'])
            t.rect(8, 9, 4, 1, P['earth_dark'])
        elif v == 1:
            # Fine diagonal stone crack
            for cx, cy in ((5, 5), (6, 6), (7, 6), (8, 7), (8, 8), (9, 9)):
                t.set(cx, cy, P['void_dark'])
            t.set(5, 4, P['earth_dark'])
            t.rect(2, 12, 4, 1, P['earth_dark'])
        elif v == 2:
            # Subtle ash pebbles & worn stone patch
            t.rect(10, 4, 3, 2, P['earth_dark'])
            t.set(10, 4, P['ash_dark'])
            t.rect(4, 11, 2, 1, P['earth_dark'])
            t.set(13, 12, P['void_dark'])
        elif v == 3:
            # Damp cavern moss speck (very dark, low contrast)
            t.rect(3, 3, 3, 2, P['moss_deep'])
            t.set(4, 3, P['moss_dark'])
            t.rect(10, 9, 3, 2, P['earth_dark'])
            t.rect(0, 8, 6, 1, P['void_dark'])
        tiles[f'floor_{v}'] = t

    # Top stone wall (bevelled brick courses, top-left lit)
    wt = Canvas(16, 16, P['earth_dark'])
    wt.rect(0, 0, 16, 2, P['earth_warm'])
    wt.rect(0, 2, 16, 1, P['earth_mid'])
    wt.rect(0, 3, 16, 5, P['earth_mid'])
    wt.rect(0, 8, 16, 1, P['earth_deep'])
    wt.rect(0, 9, 16, 5, P['earth_dark'])
    wt.rect(0, 14, 16, 2, P['void_dark'])
    # Brick vertical joints
    for x in (0, 8):
        wt.rect(x, 3, 1, 5, P['earth_deep'])
        wt.rect(x + 1, 3, 1, 4, P['earth_warm'])
    for x in (4, 12):
        wt.rect(x, 9, 1, 5, P['void_dark'])
        wt.rect(x + 1, 9, 1, 4, P['earth_mid'])
    tiles['wall_top'] = wt

    # Side stone wall
    ws = Canvas(16, 16, P['earth_dark'])
    ws.rect(0, 0, 3, 16, P['earth_warm'])
    ws.rect(3, 0, 9, 16, P['earth_mid'])
    ws.rect(12, 0, 3, 16, P['earth_dark'])
    ws.rect(15, 0, 1, 16, P['void_dark'])
    for y in (0, 8):
        ws.rect(0, y, 16, 1, P['earth_deep'])
        ws.rect(1, y + 1, 10, 1, P['earth_warm'])
    tiles['wall_side'] = ws

    # Corner stone block
    wc = Canvas(16, 16, P['earth_dark'])
    wc.rect(0, 0, 16, 16, P['earth_mid'])
    wc.rect(0, 0, 16, 2, P['earth_hi'])
    wc.rect(0, 0, 2, 16, P['earth_warm'])
    wc.rect(0, 14, 16, 2, P['void_dark'])
    wc.rect(14, 0, 2, 16, P['void_dark'])
    wc.rect_outline(4, 4, 8, 8, P['earth_dark'])
    tiles['wall_corner'] = wc

    # Doors (open, sealed, locked, boss) — 24x16 doorway arch
    def mk_door(style):
        d = Canvas(24, 16, P['earth_dark'])
        # Outer stone arch
        d.rect(0, 0, 24, 16, P['earth_mid'])
        d.rect(0, 0, 24, 2, P['earth_hi'])
        d.rect(3, 2, 18, 14, P['ink'])
        if style == 'open':
            d.rect(5, 4, 14, 12, P['void_dark'])
            d.rect(5, 4, 14, 2, P['ash_dark'])
        elif style == 'sealed':
            d.rect(5, 4, 14, 12, P['crim_deep'])
            # Iron portcullis bars
            for bx in (7, 11, 15):
                d.rect(bx, 4, 2, 12, P['ash_light'])
                d.rect(bx, 4, 1, 12, P['bone_gray'])
            d.rect(5, 8, 14, 2, P['ash_mid'])
        elif style == 'locked':
            d.rect(5, 4, 14, 12, P['earth_dark'])
            d.rect(9, 7, 6, 5, P['gold_mid'])
            d.rect(10, 5, 4, 2, P['gold_hi'])
            d.rect(11, 9, 2, 2, P['ink'])
        elif style == 'boss':
            d.rect(0, 0, 24, 2, P['ember_red'])
            d.rect(5, 4, 14, 12, P['crim_deep'])
            # Ceremonial skull crest
            d.rect(9, 6, 6, 5, P['pale_ash'])
            d.rect(10, 11, 4, 2, P['bone_gray'])
            d.set(10, 8, P['ink']); c_eye = P['ember_org']
            d.set(13, 8, P['ink'])
            d.set(10, 7, c_eye); d.set(13, 7, c_eye)
        return d

    for st in ('open', 'sealed', 'locked', 'boss'):
        tiles[f'door_{st}'] = mk_door(st)

    # Trapdoor (24x18)
    td = Canvas(24, 18)
    td.ellipse(12, 9, 11, 8, P['gold_dark'])
    td.ellipse(12, 9, 9.5, 6.5, P['gold_hi'])
    td.ellipse(12, 9, 7.5, 5, P['ink'])
    td.ellipse(12, 9, 5, 3, P['void_dark'])
    # Ladder rungs descending into dark
    for ry in (7, 10, 12):
        td.rect(9, ry, 6, 1, P['earth_warm'])
    td.rect(9, 6, 1, 7, P['earth_mid'])
    td.rect(14, 6, 1, 7, P['earth_mid'])
    tiles['trapdoor'] = td

    # 4 Caverna Props (16x16)
    # 1. Ember Brazier
    br = Canvas(16, 16)
    br.rect(5, 11, 6, 4, P['ash_mid'])
    br.rect(4, 8, 8, 4, P['ash_light'])
    br.rect(5, 9, 6, 2, P['ash_dark'])
    br.rect(5, 6, 6, 3, P['ember_red'])
    br.rect(6, 4, 4, 3, P['ember_org'])
    br.rect(7, 3, 2, 2, P['pbullet_mid'])
    br.set(7, 2, P['ivory'])
    br.add_outline(P['ink'])
    tiles['prop_brazier'] = br

    # 2. Cracked Stone Pillar
    pl = Canvas(16, 16)
    pl.rect(4, 2, 8, 13, P['earth_mid'])
    pl.rect(3, 1, 10, 3, P['earth_hi'])
    pl.rect(3, 13, 10, 2, P['earth_dark'])
    pl.rect(5, 4, 2, 9, P['earth_warm'])
    pl.rect(9, 5, 2, 7, P['earth_dark'])
    pl.set(7, 7, P['ink']); pl.set(8, 8, P['ink']); pl.set(7, 9, P['ink'])
    pl.add_outline(P['ink'])
    tiles['prop_pillar'] = pl

    # 3. Bone Pile
    bn = Canvas(16, 16)
    bn.rect(4, 10, 8, 3, P['bone_gray'])
    bn.rect(6, 7, 5, 4, P['pale_ash'])
    bn.set(7, 9, P['ink']); bn.set(9, 9, P['ink'])
    bn.rect(3, 12, 3, 2, P['pale_ash'])
    bn.rect(10, 11, 3, 2, P['ash_light'])
    bn.add_outline(P['ink'])
    tiles['prop_bones'] = bn

    # 4. Ash Urn
    ur = Canvas(16, 16)
    ur.rect(6, 4, 4, 2, P['earth_hi'])
    ur.rect(5, 6, 6, 7, P['earth_warm'])
    ur.rect(6, 7, 2, 5, P['earth_hi'])
    ur.rect(9, 7, 2, 5, P['earth_dark'])
    ur.rect(5, 13, 6, 2, P['earth_dark'])
    ur.add_outline(P['ink'])
    tiles['prop_urn'] = ur

    return tiles


# ═══════════════════════════════════════════════════════════════════════
# 6. PROJECTILES, ITEMS, HUD & PIXEL LOGO
# ═══════════════════════════════════════════════════════════════════════
def build_fx_and_ui():
    assets = {}

    # Player bullet (8x8 warm ember-gold)
    pb = Canvas(8, 8)
    pb.ellipse(4, 4, 3, 3, P['ember_org'])
    pb.ellipse(4, 4, 2, 2, P['pbullet_mid'])
    pb.rect(3, 3, 2, 2, P['ivory'])
    pb.add_outline(P['ink'])
    assets['proj_player'] = pb

    # Enemy bullet (8x8 — RESERVED high-contrast magenta-white!)
    eb = Canvas(8, 8)
    eb.ellipse(4, 4, 3, 3, P['ebullet_mid'])
    eb.rect(3, 3, 2, 2, P['ebullet_core'])
    eb.add_outline(P['ebullet_rim'])
    assets['proj_enemy'] = eb

    # Boss large bullet (10x10)
    bb = Canvas(10, 10)
    bb.ellipse(5, 5, 4, 4, P['ebullet_mid'])
    bb.ellipse(5, 5, 2.5, 2.5, P['ebullet_core'])
    bb.rect(4, 4, 2, 2, P['pure_white'])
    bb.add_outline(P['ebullet_rim'])
    assets['proj_boss'] = bb

    # Sample legendary item: Crown of Ashes (16x16)
    cr_map = [
        "................",
        ".......kk.......",
        "..kk..kyik..kk..",
        ".kyik.kgyk.kygk.",
        ".kgykkggydkkggk.",
        "..kgggyrryggdk..",
        "..kggyeeeeegdk..",
        "..kgggyyygggdk..",
        "..kgggggggggdk..",
        "..kddddddddddk..",
        "...kkkkkkkkkk...",
        "................",
    ]
    cr_leg = {'k': 'ink', 'd': 'gold_dark', 'g': 'gold_mid', 'y': 'gold_hi', 'i': 'ivory', 'r': 'ember_red', 'e': 'ember_org'}
    cr = Canvas(16, 16)
    cr.blit(from_pixel_map(cr_map, cr_leg, P), 0, 2)
    assets['item_crown'] = cr

    # Stone pedestal (16x10)
    ped = Canvas(16, 10)
    ped.rect(2, 1, 12, 2, P['ash_light'])
    ped.rect(3, 3, 10, 4, P['ash_mid'])
    ped.rect(1, 7, 14, 2, P['ash_dark'])
    ped.rect(3, 1, 5, 1, P['bone_gray'])
    ped.add_outline(P['ink'])
    assets['item_pedestal'] = ped

    # Pixel Hearts (9x8: full, half, empty)
    h_shape = [
        ".kk...kk.",
        "kffk.kffk",
        "kfffkfffk",
        "kfffffffk",
        ".kfffffk.",
        "..kfffk..",
        "...kfk...",
        "....k....",
    ]
    for mode in ('full', 'half', 'empty'):
        hc = Canvas(9, 8)
        for y, row in enumerate(h_shape):
            for x, ch in enumerate(row):
                if ch == 'k':
                    hc.set(x, y, P['ink'])
                elif ch == 'f':
                    if mode == 'empty' or (mode == 'half' and x > 4):
                        hc.set(x, y, P['ash_dark'])
                    else:
                        if x == 2 and y == 2:
                            hc.set(x, y, P['pure_white'])
                        elif y <= 2:
                            hc.set(x, y, P['signal_red'])
                        elif y >= 5:
                            hc.set(x, y, P['crim_mid'])
                        else:
                            hc.set(x, y, P['signal_red'])
        assets[f'heart_{mode}'] = hc

    # Pixel Coin (8x8)
    coin = Canvas(8, 8)
    coin.ellipse(4, 4, 3, 3, P['gold_mid'])
    coin.rect(3, 2, 2, 4, P['gold_hi'])
    coin.set(3, 2, P['ivory'])
    coin.add_outline(P['ink'])
    assets['coin'] = coin

    # Soft ground shadow (20x8)
    sh = Canvas(20, 8)
    for y in range(8):
        for x in range(20):
            nx = (x + 0.5 - 10.0) / 9.5
            ny = (y + 0.5 - 4.0) / 3.5
            if nx * nx + ny * ny <= 1.0:
                sh.set(x, y, (11, 9, 16, 110))
    assets['shadow'] = sh

    # Custom Pixel Logo: "CROWN OF ASHES" (240x36)
    logo = Canvas(240, 36)
    # Burned crown emblem centered above
    logo.blit(cr, 112, 0)
    # Chunky 2x embossed pixel lettering with gold-to-ember gradient & dark ink outline
    title = "CROWN OF ASHES"
    draw_text(logo, title, 120, 17, P['gold_dark'], outline=P['ink'], scale=2, align='center')
    draw_text(logo, title, 120, 16, P['gold_hi'], outline=None, scale=2, align='center')
    # Warm ivory top glint on top row of letters
    for x in range(logo.w):
        if logo.get(x, 16) == P['gold_hi'] or logo.get(x, 17) == P['gold_hi']:
            logo.set(x, 16, P['ivory'])
        if logo.get(x, 28) == P['gold_hi'] or logo.get(x, 29) == P['gold_hi']:
            logo.set(x, 28, P['ember_org'])
    assets['logo'] = logo

    return assets


# ═══════════════════════════════════════════════════════════════════════
# 7. FULL 360x280 GAMEPLAY & HUD MOCK-UP
# ═══════════════════════════════════════════════════════════════════════
def build_hud_mockup(chars, enemies, boss_idle, boss_icon, tiles, fx):
    W, H = 360, 280
    c = Canvas(W, H, P['void_dark'])

    # 1. Floor tiles (16x16 grid inside room walls)
    for ty in range(2, 16):
        for tx in range(2, 21):
            v = (tx * 7 + ty * 13) % 4
            c.blit(tiles[f'floor_{v}'], tx * 16 - 4, ty * 16 - 4)

    # 2. Room walls (Caverna tileset)
    for tx in range(1, 22):
        c.blit(tiles['wall_top'], tx * 16 - 4, 12)
        c.blit(tiles['wall_top'], tx * 16 - 4, 252)
    for ty in range(1, 17):
        c.blit(tiles['wall_side'], 12, ty * 16 - 4)
        c.blit(tiles['wall_side'], 332, ty * 16 - 4)
    for cx, cy in ((12, 12), (332, 12), (12, 252), (332, 252)):
        c.blit(tiles['wall_corner'], cx, cy)

    # Doors (north sealed, east boss, west open)
    c.blit(tiles['door_sealed'], W // 2 - 12, 12)
    c.blit(tiles['door_open'], W // 2 - 12, 252)

    # Grounded corner braziers tucked cleanly against room walls + additive ember glow
    for bx, by in ((28, 30), (316, 30), (28, 234), (316, 234)):
        c.blit(fx['shadow'], bx - 2, by + 11)
        c.blit(tiles['prop_brazier'], bx, by)
        c.soft_glow(bx + 8, by + 5, 28, P['ember_org'], peak_alpha=68)
    c.blit(tiles['prop_bones'], 56, 214)
    c.blit(tiles['prop_urn'], 290, 214)

    # Pedestal + Crown item drop
    c.blit(fx['shadow'], 70, 176)
    c.blit(fx['item_pedestal'], 72, 172)
    c.blit(fx['item_crown'], 72, 155)
    c.soft_glow(80, 162, 18, P['gold_hi'], peak_alpha=60)

    # Soft oval shadows under all entities
    c.blit(fx['shadow'], 102, 198)            # Vex
    c.blit(fx['shadow'], 248, 178)            # Tank
    c.blit(fx['shadow'], 270, 118)            # Shooter
    c.blit(fx['shadow'], 70, 108)             # Normal
    c.blit(fx['shadow'], 160, 104, scale=2)   # Boss shadow

    # Entities Y-sorted
    c.blit(boss_idle, 148, 54)
    c.blit(enemies['normal_idle'], 70, 94)
    c.blit(enemies['shooter_tele'], 270, 104)
    c.blit(enemies['tank_idle'], 246, 160)
    c.blit(chars['vex_0'], 100, 180)
    # Player hitbox core dot (electric cyan — never obscured!)
    c.rect(111, 191, 2, 2, P['hitbox_cyan'])

    # Projectiles with additive glow (brightest objects on screen!)
    for px, py in ((130, 174), (144, 158), (156, 142)):
        c.soft_glow(px + 4, py + 4, 10, P['pbullet_mid'], peak_alpha=85)
        c.blit(fx['proj_player'], px, py)

    boss_ring = [
        (140, 112), (164, 126), (192, 126), (214, 110),
        (124, 142), (180, 148), (228, 140), (254, 118),
    ]
    for ex, ey in boss_ring:
        c.soft_glow(ex + 5, ey + 5, 11, P['ebullet_mid'], peak_alpha=95)
        c.blit(fx['proj_boss'], ex, ey)

    # Ember impact spark on Re Melma + floating crit number
    for sx, sy in ((162, 102), (165, 99), (168, 102), (165, 105), (163, 100), (167, 104)):
        c.set(sx, sy, P['pbullet_mid'])
    c.rect(164, 101, 3, 3, P['ivory'])
    draw_text(c, "48!", 174, 62, P['gold_hi'], outline=P['ink'], scale=1, align='center')

    # 3. Pixel-Art HUD Bar (Top)
    c.rect(0, 0, W, 14, P['ink'])
    c.rect(0, 13, W, 1, P['gold_dark'])
    # Hearts
    c.blit(fx['heart_full'], 4, 3)
    c.blit(fx['heart_full'], 14, 3)
    c.blit(fx['heart_full'], 24, 3)
    c.blit(fx['heart_half'], 34, 3)
    c.blit(fx['heart_empty'], 44, 3)
    # Coin counter
    c.blit(fx['coin'], 64, 3)
    draw_text(c, "42", 74, 4, P['gold_hi'], outline=P['ink'], scale=1)
    # Floor title
    draw_text(c, "CAVERNA 1/30", W // 2, 4, P['earth_hi'], outline=P['ink'], scale=1, align='center')
    # Level/kills
    draw_text(c, "VEX LV2 K:14", W - 6, 4, P['bone_gray'], outline=P['ink'], scale=1, align='right')

    # Boss HP bar (pixel 9-slice style)
    bx, by, bw, bh = 86, 20, 188, 10
    c.rect(bx - 1, by - 1, bw + 2, bh + 2, P['ink'])
    c.rect_outline(bx, by, bw, bh, P['gold_mid'])
    c.rect(bx + 1, by + 1, bw - 2, bh - 2, P['crim_deep'])
    c.rect(bx + 1, by + 1, int((bw - 2) * 0.68), bh - 2, P['signal_red'])
    c.rect(bx + 1, by + 1, int((bw - 2) * 0.68), 2, P['ember_org'])
    c.blit(boss_icon, bx - 18, by - 3)
    draw_text(c, "RE MELMA 186/275", W // 2, by + 2, P['pure_white'], outline=P['ink'], scale=1, align='center')

    # Pixel Minimap (top-right)
    mx, my, mw, mh = W - 46, 18, 42, 36
    c.rect(mx, my, mw, mh, P['ink'])
    c.rect_outline(mx, my, mw, mh, P['ash_light'])
    # Rooms on minimap
    for rx, ry, col in (
        (mx + 17, my + 22, 'moss_mid'),
        (mx + 17, my + 14, 'moss_mid'),
        (mx + 9, my + 14, 'gold_mid'),
        (mx + 25, my + 14, 'cyan_mid'),
        (mx + 17, my + 6, 'signal_red'),
    ):
        c.rect(rx, ry, 6, 6, P[col])
    c.rect_outline(mx + 17, my + 6, 6, 6, P['pure_white'])

    # Bottom HUD bar
    c.rect(0, H - 12, W, 12, P['ink'])
    c.rect(0, H - 12, W, 1, P['ash_dark'])
    draw_text(c, "WASD/PAD:MUOVI  SHIFT:DASH  TAB:INV", 4, H - 9, P['ash_light'], scale=1)

    return c


# ═══════════════════════════════════════════════════════════════════════
# 8. BUILD PHASE 1 CONTACT SHEET + SELF-REVIEW SHEET
# ═══════════════════════════════════════════════════════════════════════
def main():
    pal_strip = build_palette_strip()

    # Characters
    chars = {
        'vex_0': from_pixel_map(VEX_IDLE_0, VEX_LEGEND, P),
        'vex_1': from_pixel_map(VEX_IDLE_1, VEX_LEGEND, P),
        'rex_0': from_pixel_map(REX_IDLE_0, REX_LEGEND, P),
        'rex_1': from_pixel_map(REX_IDLE_1, REX_LEGEND, P),
        'mira_0': from_pixel_map(MIRA_IDLE_0, MIRA_LEGEND, P),
        'mira_1': from_pixel_map(MIRA_IDLE_1, MIRA_LEGEND, P),
    }
    portraits = {
        'vex': build_portrait_vex(),
        'rex': build_portrait_rex(),
        'mira': build_portrait_mira(),
    }
    for k, img in chars.items():
        name, idx = k.split('_')
        save_sprite(img, f'art/source/characters/char_{name}_idle_0{idx}.png')
    for name, img in portraits.items():
        save_sprite(img, f'art/source/characters/char_{name}_portrait_00.png')

    # Enemies
    enemies = {
        'normal_idle': from_pixel_map(ENEMY_NORMAL_IDLE, ENEMY_NORMAL_LEGEND, P),
        'normal_tele': from_pixel_map(ENEMY_NORMAL_TELE, ENEMY_NORMAL_LEGEND, P),
        'shooter_idle': from_pixel_map(ENEMY_SHOOTER_IDLE, ENEMY_SHOOTER_LEGEND, P),
        'shooter_tele': from_pixel_map(ENEMY_SHOOTER_TELE, ENEMY_SHOOTER_LEGEND, P),
        'tank_idle': from_pixel_map(ENEMY_TANK_IDLE, ENEMY_TANK_LEGEND, P),
        'tank_tele': from_pixel_map(ENEMY_TANK_TELE, ENEMY_TANK_LEGEND, P),
    }
    for k, img in enemies.items():
        fam, anim = k.split('_')
        anim_name = 'idle' if anim == 'idle' else 'telegraph'
        save_sprite(img, f'art/source/enemies/enemy_{fam}_{anim_name}_00.png')

    # Boss
    boss_idle = build_boss_slime(telegraph=False)
    boss_tele = build_boss_slime(telegraph=True)
    boss_icon = build_boss_slime_icon()
    save_sprite(boss_idle, 'art/source/bosses/boss_slime_idle_00.png')
    save_sprite(boss_tele, 'art/source/bosses/boss_slime_telegraph_00.png')
    save_sprite(boss_icon, 'art/source/bosses/boss_slime_icon_00.png')

    # Tileset
    tiles = build_caverna_tiles()
    for name, img in tiles.items():
        save_sprite(img, f'art/source/tiles/tile_caverna_{name}.png')

    # FX & UI
    fx = build_fx_and_ui()
    for name, img in fx.items():
        folder = 'ui' if name.startswith(('heart', 'coin', 'logo')) else ('items' if name.startswith('item') else 'fx')
        save_sprite(img, f'art/source/{folder}/{name}_00.png')

    # HUD Mockup (360x280 native)
    mockup = build_hud_mockup(chars, enemies, boss_idle, boss_icon, tiles, fx)
    save_sprite(mockup, 'art/review/phase1_hud_mockup_1x.png')

    # ── MASTER STYLE GUIDE SHEET (920 x 1200) ──
    sheet = Canvas(920, 1200, P['void_dark'])
    sheet.rect_outline(4, 4, 912, 1192, P['gold_dark'])

    # Header: Logo + Subtitle
    sheet.blit(fx['logo'], 340, 12)
    draw_text(sheet, "PHASE 1 STYLE GUIDE  -  48-COLOR MASTER PALETTE  -  360X280 NATIVE (16X16 GRID)", 460, 54, P['bone_gray'], scale=1, align='center')

    # Palette strip
    sheet.blit(pal_strip, 28, 72)
    draw_text(sheet, "MASTER PALETTE (48 COLORS) - LAST 6 RESERVED FOR GAMEPLAY SIGNALS", 28, 106, P['gold_hi'], scale=1)

    # Section 1: 3 Sample Characters (3x + 1x + silhouette + 48x48 portrait)
    draw_text(sheet, "1. SAMPLE CHARACTERS (24X24 SPRITES AT 3X / 1X + SILHOUETTES + 48X48 PORTRAITS)", 28, 130, P['gold_hi'], scale=1)
    for idx, (cid, label) in enumerate([('vex', 'VEX (RIG A)'), ('rex', 'REX (RIG B)'), ('mira', 'MIRA (RIG C)')]):
        bx = 28 + idx * 296
        by = 148
        sheet.rect(bx, by, 280, 116, P['ash_dark'])
        sheet.rect_outline(bx, by, 280, 116, P['ash_mid'])
        draw_text(sheet, label, bx + 8, by + 6, P['pale_ash'], scale=1)
        # 3x sprite
        sheet.blit(chars[f'{cid}_0'], bx + 10, by + 22, scale=3)
        # 1x sprite + 2x silhouette
        sheet.blit(chars[f'{cid}_0'], bx + 92, by + 28, scale=1)
        sheet.blit(chars[f'{cid}_0'].silhouette(P['ink']), bx + 92, by + 58, scale=2)
        # 48x48 portrait at 2x (96x96)
        sheet.blit(portraits[cid], bx + 174, by + 12, scale=2)

    # Section 2: 3 Sample Enemies (Idle + Attack Telegraph + Silhouette)
    draw_text(sheet, "2. SAMPLE ENEMIES (IDLE + ATTACK TELEGRAPH AT 3X + SILHOUETTE)", 28, 280, P['gold_hi'], scale=1)
    for idx, (eid, label) in enumerate([('normal', 'ASH CRAWLER 20X20'), ('shooter', 'EMBER SPITTER 20X20'), ('tank', 'SLAG BRUTE 24X24')]):
        bx = 28 + idx * 296
        by = 298
        sheet.rect(bx, by, 280, 102, P['ash_dark'])
        sheet.rect_outline(bx, by, 280, 102, P['ash_mid'])
        draw_text(sheet, label, bx + 8, by + 6, P['pale_ash'], scale=1)
        sheet.blit(enemies[f'{eid}_idle'], bx + 12, by + 22, scale=3)
        sheet.blit(enemies[f'{eid}_tele'], bx + 104, by + 22, scale=3)
        sheet.blit(enemies[f'{eid}_idle'].silhouette(P['ink']), bx + 196, by + 28, scale=2)
        draw_text(sheet, "IDLE", bx + 32, by + 90, P['bone_gray'], scale=1)
        draw_text(sheet, "TELEGRAPH", bx + 106, by + 90, P['ebullet_mid'], scale=1)

    # Section 3: Sample Boss (Re Melma 64x64) + Caverna Tileset
    draw_text(sheet, "3. SAMPLE BOSS: RE MELMA (64X64 IDLE + TELEGRAPH) & CAVERNA TILESET (16X16 AT 2X)", 28, 416, P['gold_hi'], scale=1)
    sheet.rect(28, 434, 412, 148, P['ash_dark'])
    sheet.rect_outline(28, 434, 412, 148, P['ash_mid'])
    sheet.blit(boss_idle, 38, 444, scale=2)
    sheet.blit(boss_tele, 174, 444, scale=2)
    sheet.blit(boss_idle.silhouette(P['ink']), 314, 468, scale=1)
    sheet.blit(boss_icon, 330, 540, scale=2)
    draw_text(sheet, "IDLE", 86, 570, P['bone_gray'], scale=1)
    draw_text(sheet, "TELEGRAPH", 206, 570, P['ebullet_mid'], scale=1)
    draw_text(sheet, "1X SIL", 328, 454, P['bone_gray'], scale=1)

    # Caverna Tileset Box
    sheet.rect(456, 434, 436, 148, P['ash_dark'])
    sheet.rect_outline(456, 434, 436, 148, P['ash_mid'])
    tile_row1 = ['floor_0', 'floor_1', 'floor_2', 'floor_3', 'wall_top', 'wall_side', 'wall_corner', 'prop_brazier', 'prop_pillar', 'prop_bones', 'prop_urn']
    for i, tk in enumerate(tile_row1):
        sheet.blit(tiles[tk], 468 + i * 38, 448, scale=2)
    for i, dk in enumerate(['door_open', 'door_sealed', 'door_locked', 'door_boss', 'trapdoor']):
        sheet.blit(tiles[dk], 468 + i * 56, 496, scale=2)
    # Bullets + Item + Hearts strip
    sheet.blit(fx['proj_player'], 764, 504, scale=2)
    sheet.blit(fx['proj_enemy'], 788, 504, scale=2)
    sheet.blit(fx['proj_boss'], 812, 502, scale=2)
    sheet.blit(fx['item_pedestal'], 844, 514, scale=2)
    sheet.blit(fx['item_crown'], 844, 490, scale=2)
    draw_text(sheet, "FLOORS / WALLS / PROPS / DOORS / TRAPDOOR / BULLETS / ITEM", 468, 566, P['bone_gray'], scale=1)

    # Section 4: Full 360x280 Gameplay & HUD Mockup at 2x (720x560)
    draw_text(sheet, "4. IN-GAME VERTICAL SLICE & HUD MOCK-UP (360X280 AT 2X = 720X560)", 28, 596, P['gold_hi'], scale=1)
    sheet.rect_outline(99, 613, 722, 562, P['gold_mid'])
    sheet.blit(mockup, 100, 614, scale=2)
    save_sprite(sheet, 'art/review/phase1_style_guide.png')

    # ── AUTOMATED SELF-REVIEW SHEET (Squint + Grayscale + Silhouette) ──
    rev = Canvas(760, 440, P['void_dark'])
    rev.rect_outline(2, 2, 756, 436, P['gold_dark'])
    draw_text(rev, "PHASE 1 SELF-REVIEW: SQUINT TEST (BLUR) / GRAYSCALE VALUE / SILHOUETTES", 380, 10, P['gold_hi'], scale=1, align='center')

    # 1. Squint test (radius-3 blurred mockup at 1x)
    blurred = mockup.box_blur(radius=3)
    draw_text(rev, "SQUINT TEST (BLURRED - BULLETS & BOSS POP)", 16, 28, P['pale_ash'], scale=1)
    rev.rect_outline(15, 39, 362, 282, P['ash_light'])
    rev.blit(blurred, 16, 40)

    # 2. Grayscale value test
    gray = mockup.grayscale()
    draw_text(rev, "GRAYSCALE VALUE CHECK (DARK BG / BRIGHT COMBAT)", 384, 28, P['pale_ash'], scale=1)
    rev.rect_outline(383, 39, 362, 282, P['ash_light'])
    rev.blit(gray, 384, 40)

    # 3. Silhouette lineup on pale background so every shape reads unmistakably
    draw_text(rev, "SILHOUETTE TEST (100% SOLID INK ON PALE ASH)", 16, 332, P['pale_ash'], scale=1)
    rev.rect(16, 344, 728, 84, P['pale_ash'])
    rev.rect_outline(16, 344, 728, 84, P['ink'])
    lineup = [
        (chars['vex_0'], 2), (chars['rex_0'], 2), (chars['mira_0'], 2),
        (enemies['normal_idle'], 2), (enemies['shooter_tele'], 2), (enemies['tank_idle'], 2),
        (boss_idle, 1),
    ]
    sx = 34
    for spr, sc in lineup:
        sil = spr.silhouette(P['ink'])
        sy = 344 + (84 - sil.h * sc) // 2
        rev.blit(sil, sx, sy, scale=sc)
        sx += sil.w * sc + 38

    save_sprite(rev, 'art/review/phase1_self_review.png')

    # Strict palette & reserved-signal compliance check across every generated source Canvas
    allowed = set(P.values()) | {TRANSPARENT}
    reserved_signals = {
        P['ebullet_rim'], P['ebullet_mid'], P['ebullet_core'],
        P['signal_red'], P['hitbox_cyan'], P['pure_white'],
    }
    all_canvases = []
    for k, img in chars.items():
        all_canvases.append((f'char_{k}', img, False, False))
    for k, img in portraits.items():
        all_canvases.append((f'portrait_{k}', img, False, False))
    for k, img in enemies.items():
        all_canvases.append((f'enemy_{k}', img, False, False))
    all_canvases.extend([
        ('boss_slime_idle', boss_idle, False, False),
        ('boss_slime_telegraph', boss_tele, False, False),
        ('boss_slime_icon', boss_icon, False, False),
    ])
    for k, img in tiles.items():
        all_canvases.append((f'tile_caverna_{k}', img, False, True))  # background tiles: forbid reserved signal colors!
    for k, img in fx.items():
        all_canvases.append((f'fx_{k}', img, k == 'shadow', False))

    violations = []
    for name, img, allow_soft, forbid_signals in all_canvases:
        if not allow_soft:
            bad = img.validate_palette(allowed)
            if bad:
                violations.append(f'{name}: {len(bad)} off-palette pixels (e.g. {bad[0]})')
        if forbid_signals:
            for y in range(img.h):
                for x in range(img.w):
                    if img.get(x, y) in reserved_signals:
                        violations.append(f'{name}: reserved signal color at ({x},{y})')
                        break

    if violations:
        print('PALETTE COMPLIANCE FAILURES:', violations)
        sys.exit(1)

    print(f'Phase 1 generation complete: {len(all_canvases)} source sprites verified (0 palette/signal violations, palette={len(PAL_ORDERED)} colors)')


if __name__ == '__main__':
    main()
