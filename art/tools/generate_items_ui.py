"""Phase 7 Items & UI Pixel-Art Generator for Crown of Ashes.
Generates all 67 items from shared/data.js (ITEMS) + 2 room keys (smallkey, bigkey) = 69 16x16 icons,
plus stone pedestal, 4 rarity frames (20x20), HUD icons (hearts, coin, dash, sound, skull, trophy),
and the custom 240x36 CROWN OF ASHES pixel logo.
Strictly obeys the 48-color master palette, 1px hard outlines, and top-left lighting.
"""
import math
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.dirname(__file__))

from pixlib import Canvas, load_palette, draw_text
import build_phase1 as p1

PAL_JSON = os.path.join(ROOT, 'art', 'palette', 'palette.json')
_PAL_DATA, P, _PAL_ORD = load_palette(PAL_JSON)

OUT_ITEM_DIR = os.path.join(ROOT, 'art', 'source', 'items')
OUT_UI_DIR = os.path.join(ROOT, 'art', 'source', 'ui')

# Exact 67 item IDs from shared/data.js + 2 room keys (smallkey, bigkey)
ITEM_SPECS = [
    # ── COMMON (22) ──
    ('heart',       'common',    'heart',    'ember_red',  'crim_mid',   'ivory'),
    ('boot',        'common',    'boot',     'moss_mid',   'moss_dark',  'moss_hi'),
    ('ring',        'common',    'ring',     'plum_hi',    'plum_mid',   'ivory'),
    ('bomb',        'common',    'bomb',     'ash_dark',   'ember_red',  'pbullet_mid'),
    ('pill',        'common',    'pill',     'ember_red',  'pale_ash',   'ivory'),
    ('bag',         'common',    'bag',      'earth_warm', 'gold_mid',   'gold_hi'),
    ('rope',        'common',    'rope',     'earth_warm', 'earth_mid',  'earth_hi'),
    ('nail',        'common',    'nail',     'slate_hi',   'slate_mid',  'steel_peak'),
    ('bandage',     'common',    'bandage',  'pale_ash',   'bone_gray',  'ember_red'),
    ('lens',        'common',    'lens',     'cyan_hi',    'gold_mid',   'frost_peak'),
    ('gloves',      'common',    'glove',    'earth_hi',   'earth_warm', 'ivory'),
    ('coal',        'common',    'rock',     'ash_dark',   'ember_red',  'ember_org'),
    ('sponge',      'common',    'sponge',   'earth_hi',   'gold_mid',   'earth_dark'),
    ('vial',        'common',    'vial',     'plum_hi',    'plum_mid',   'plum_peak'),
    ('tooth',       'common',    'tooth',    'pale_ash',   'bone_gray',  'ivory'),
    ('thorn',       'common',    'thorn',    'moss_mid',   'moss_dark',  'venom_glow'),
    ('feather',     'common',    'feather',  'pale_ash',   'bone_gray',  'ivory'),
    ('key',         'common',    'key',      'gold_mid',   'gold_dark',  'gold_hi'),
    ('dice',        'common',    'dice',     'pale_ash',   'plum_hi',    'ivory'),
    ('marble',      'common',    'orb',      'cyan_hi',    'cyan_mid',   'frost_peak'),
    ('cloak',       'common',    'cloak',    'slate_mid',  'slate_dark', 'gold_hi'),
    ('elixir',      'common',    'vial',     'moss_hi',    'moss_mid',   'venom_glow'),
    # ── RARE (23) ──
    ('sword',       'rare',      'sword',    'steel_peak', 'slate_hi',   'gold_hi'),
    ('shield',      'rare',      'shield',   'earth_hi',   'slate_mid',  'gold_hi'),
    ('heart2',      'rare',      'heart',    'gold_hi',    'gold_mid',   'ivory'),
    ('poison',      'rare',      'flask',    'moss_hi',    'moss_dark',  'venom_glow'),
    ('freeze',      'rare',      'crystal',  'cyan_hi',    'cyan_mid',   'frost_peak'),
    ('dagger',      'rare',      'dagger',   'steel_peak', 'cyan_hi',    'gold_mid'),
    ('wings',       'rare',      'wings',    'pale_ash',   'gold_hi',    'ivory'),
    ('lantern',     'rare',      'lantern',  'gold_mid',   'ember_org',  'pbullet_mid'),
    ('charm',       'rare',      'amulet',   'plum_peak',  'gold_hi',    'ivory'),
    ('glyph',       'rare',      'tablet',   'slate_dark', 'plum_hi',    'plum_peak'),
    ('rune',        'rare',      'rune',     'ash_mid',    'cyan_hi',    'frost_peak'),
    ('eyeball',     'rare',      'eye',      'pale_ash',   'ember_red',  'ivory'),
    ('magnet',      'rare',      'magnet',   'cyan_mid',   'ember_red',  'steel_peak'),
    ('prism',       'rare',      'prism',    'cyan_hi',    'plum_hi',    'ivory'),
    ('ankh',        'rare',      'ankh',     'gold_hi',    'gold_mid',   'ivory'),
    ('compass',     'rare',      'compass',  'gold_mid',   'cyan_hi',    'ember_red'),
    ('bell',        'rare',      'bell',     'gold_hi',    'gold_mid',   'ivory'),
    ('fossil',      'rare',      'fossil',   'earth_hi',   'earth_warm', 'bone_gray'),
    ('cross',       'rare',      'cross',    'gold_hi',    'gold_mid',   'ivory'),
    ('holyampoule', 'rare',      'flask',    'gold_hi',    'pbullet_mid','ivory'),
    ('brokenclock', 'rare',      'clock',    'gold_mid',   'cyan_hi',    'ivory'),
    ('bosseye',     'rare',      'eye',      'gold_hi',    'crim_mid',   'ember_org'),
    ('magicmirror', 'rare',      'mirror',   'cyan_hi',    'gold_mid',   'frost_peak'),
    # ── LEGENDARY (13) ──
    ('star',        'legendary', 'star',     'gold_hi',    'pbullet_mid','ivory'),
    ('potion',      'legendary', 'flask',    'plum_peak',  'plum_mid',   'ivory'),
    ('explode',     'legendary', 'orb',      'ember_org',  'ember_red',  'ivory'),
    ('vampire',     'legendary', 'fangs',    'crim_mid',   'pale_ash',   'ember_red'),
    ('double',      'legendary', 'twin',     'gold_hi',    'ember_org',  'ivory'),
    ('barrier',     'legendary', 'orb',      'cyan_hi',    'slate_hi',   'frost_peak'),
    ('sacred',      'legendary', 'heart',    'ivory',      'gold_hi',    'cyan_hi'),
    ('soul',        'legendary', 'flame',    'cyan_hi',    'cyan_mid',   'frost_peak'),
    ('tech',        'legendary', 'gear',     'cyan_hi',    'slate_mid',  'frost_peak'),
    ('abaddon',     'legendary', 'skull',    'plum_mid',   'plum_deep',  'ember_red'),
    ('crown',       'legendary', 'crown',    'gold_hi',    'gold_mid',   'ember_org'),
    ('darkblade',   'legendary', 'sword',    'plum_hi',    'plum_deep',  'plum_peak'),
    ('relic',       'legendary', 'chalice',  'gold_hi',    'gold_mid',   'ivory'),
    # ── CURSED (9) ──
    ('deal',        'cursed',    'scroll',   'plum_mid',   'crim_mid',   'ivory'),
    ('curse',       'cursed',    'skull',    'plum_hi',    'plum_deep',  'plum_peak'),
    ('wrath',       'cursed',    'flame',    'ember_red',  'crim_mid',   'pbullet_mid'),
    ('sloth',       'cursed',    'snail',    'plum_mid',   'earth_warm', 'plum_peak'),
    ('doom',        'cursed',    'hourglass','plum_hi',    'crim_mid',   'ivory'),
    ('greed',       'cursed',    'bag',      'plum_dark',  'gold_hi',    'ivory'),
    ('mirror',      'cursed',    'mirror',   'plum_hi',    'plum_deep',  'plum_peak'),
    ('lust',        'cursed',    'heart',    'plum_hi',    'crim_mid',   'plum_peak'),
    ('bloodring',   'cursed',    'ring',     'crim_mid',   'crim_dark',  'ember_org'),
    # ── ROOM KEYS (2) ──
    ('smallkey',    'common',    'key',      'steel_peak', 'slate_mid',  'ivory'),
    ('bigkey',      'legendary', 'bigkey',   'gold_hi',    'ember_org',  'ivory'),
]


def draw_item_icon(spec):
    iid, _rar, shape, c1, c2, c3 = spec
    if iid == 'crown':
        # Reuse crisp Phase 1 Crown of Ashes icon
        return p1.build_fx_and_ui()['item_crown']

    c = Canvas(16, 16)
    p1c, p2c, p3c, ink = P[c1], P[c2], P[c3], P['ink']

    if shape == 'heart':
        rows = [
            "................",
            "................",
            "...111....111...",
            "..13311..11111..",
            "..131111111121..",
            "..111111111221..",
            "...1111111221...",
            "....11111221....",
            ".....111221.....",
            "......1121......",
            ".......11.......",
        ]
        for y, r in enumerate(rows):
            for x, ch in enumerate(r):
                if ch == '1': c.set(x, y + 2, p1c)
                elif ch == '2': c.set(x, y + 2, p2c)
                elif ch == '3': c.set(x, y + 2, p3c)
    elif shape == 'boot':
        c.rect(5, 3, 5, 8, p1c); c.rect(5, 3, 2, 7, p3c)
        c.rect(5, 9, 8, 4, p1c); c.rect(5, 11, 8, 2, p2c)
    elif shape == 'ring':
        c.ellipse(8, 9, 5, 4.5, p1c)
        c.ellipse(8, 9, 2.5, 2, P['ink'])
        c.rect(6, 3, 4, 3, p3c); c.rect(7, 4, 2, 2, p2c)
    elif shape == 'bomb':
        c.ellipse(8, 10, 4.5, 4.5, p1c); c.ellipse(7, 9, 2.2, 2.2, P['ash_light'])
        c.rect(7, 4, 2, 2, P['earth_hi']); c.rect(9, 2, 2, 2, p2c); c.set(10, 2, p3c)
    elif shape == 'pill':
        c.rect(4, 5, 4, 6, p1c); c.rect(8, 5, 4, 6, p2c)
        c.rect(5, 4, 6, 8, p1c); c.rect(8, 4, 3, 8, p2c)
        c.rect(5, 5, 2, 2, p3c)
    elif shape == 'bag':
        c.ellipse(8, 10, 5, 4, p1c); c.rect(6, 4, 4, 3, p1c)
        c.rect(5, 6, 6, 2, p2c); c.rect(7, 9, 2, 3, p3c)
    elif shape == 'rope':
        c.ellipse(8, 8, 5, 5, p1c); c.ellipse(8, 8, 2.5, 2.5, P['ink'])
        for i in range(4):
            c.set(5 + i * 2, 5 + i, p3c)
    elif shape == 'nail':
        c.rect(4, 3, 8, 2, p3c); c.rect(7, 5, 2, 8, p1c); c.set(7, 13, p2c)
    elif shape == 'bandage':
        c.rect(3, 5, 10, 6, p1c); c.rect(4, 6, 8, 4, p2c)
        c.rect(7, 6, 2, 4, p3c); c.rect(6, 7, 4, 2, p3c)
    elif shape == 'lens':
        c.ellipse(7, 7, 4.5, 4.5, p2c); c.ellipse(7, 7, 3, 3, p1c); c.rect(5, 5, 2, 2, p3c)
        c.rect(10, 10, 3, 3, p2c)
    elif shape == 'glove':
        c.rect(4, 6, 7, 6, p1c); c.rect(5, 3, 2, 4, p1c); c.rect(8, 3, 2, 4, p1c); c.rect(11, 7, 2, 3, p2c)
        c.rect(4, 11, 7, 2, p3c)
    elif shape == 'rock':
        c.ellipse(8, 9, 5, 4, p1c); c.rect(6, 7, 4, 3, p2c); c.rect(7, 8, 2, 1, p3c)
    elif shape == 'sponge':
        c.rect(3, 4, 10, 8, p1c); c.rect(4, 5, 8, 6, p2c)
        for hx, hy in ((5, 6), (9, 6), (7, 9), (10, 9)):
            c.set(hx, hy, p3c)
    elif shape == 'vial':
        c.rect(6, 2, 4, 2, P['earth_hi']); c.rect(7, 4, 2, 2, P['pale_ash'])
        c.rect(5, 6, 6, 7, p1c); c.rect(6, 7, 2, 4, p3c); c.rect(8, 8, 2, 4, p2c)
    elif shape == 'flask':
        c.rect(6, 2, 4, 2, P['earth_hi']); c.rect(7, 4, 2, 2, P['pale_ash'])
        c.ellipse(8, 10, 4.5, 4, p1c); c.ellipse(7, 9, 2.5, 2, p3c); c.rect(9, 10, 2, 2, p2c)
    elif shape == 'tooth':
        c.rect(5, 3, 6, 5, p3c); c.rect(5, 8, 2, 5, p1c); c.rect(9, 8, 2, 5, p2c)
    elif shape == 'thorn':
        for i in range(9):
            c.rect(4 + i // 2, 12 - i, max(1, 5 - i // 2), 1, p1c if i < 6 else p3c)
    elif shape == 'feather':
        for i in range(9):
            c.rect(4 + i, 11 - i, 3, 2, p1c if i < 6 else p3c)
            c.set(5 + i, 12 - i, p2c)
    elif shape in ('key', 'bigkey'):
        r = 3.5 if shape == 'bigkey' else 2.8
        c.ellipse(5, 7, r, r, p1c); c.ellipse(5, 7, 1.3, 1.3, P['ink'])
        c.rect(8, 6, 6, 2, p1c); c.rect(10, 8, 2, 3, p2c); c.rect(13, 8, 1, 3, p3c)
        if shape == 'bigkey':
            c.set(4, 5, p3c); c.rect(12, 8, 2, 4, p3c)
    elif shape == 'dice':
        c.rect(3, 3, 10, 10, p1c); c.rect(3, 3, 10, 2, p3c)
        for dx, dy in ((5, 5), (10, 5), (7, 7), (5, 10), (10, 10)):
            c.set(dx, dy, p2c)
    elif shape == 'orb':
        c.ellipse(8, 8, 5, 5, p2c); c.ellipse(7.5, 7.5, 4, 4, p1c); c.rect(5, 5, 3, 2, p3c)
    elif shape == 'cloak':
        c.rect(5, 3, 6, 3, p3c); c.rect(4, 6, 8, 7, p1c); c.rect(3, 10, 10, 3, p2c)
    elif shape == 'sword':
        for i in range(8):
            c.rect(4 + i, 10 - i, 2, 2, p1c if i > 2 else p2c)
        c.rect(4, 9, 4, 2, p3c); c.rect(3, 11, 2, 2, p3c)
    elif shape == 'dagger':
        for i in range(6):
            c.rect(6 + i, 9 - i, 2, 2, p1c if i > 1 else p2c)
        c.rect(4, 9, 4, 2, p3c); c.rect(4, 11, 2, 2, p3c)
    elif shape == 'shield':
        c.rect(3, 3, 10, 7, p2c); c.rect(4, 4, 8, 6, p1c)
        c.rect(5, 10, 6, 2, p1c); c.rect(7, 12, 2, 2, p2c)
        c.rect(7, 4, 2, 7, p3c); c.rect(4, 6, 8, 2, p3c)
    elif shape == 'crystal':
        for y in range(2, 14):
            hw = max(1, 5 - abs(y - 7))
            c.rect(8 - hw, y, hw * 2, 1, p1c if y < 8 else p2c)
        c.rect(7, 4, 2, 4, p3c)
    elif shape == 'wings':
        c.rect(2, 4, 5, 6, p1c); c.rect(9, 4, 5, 6, p1c)
        c.rect(3, 3, 3, 3, p3c); c.rect(10, 3, 3, 3, p3c)
        c.rect(6, 7, 4, 3, p2c)
    elif shape == 'lantern':
        c.rect(6, 2, 4, 2, p1c); c.rect(4, 4, 8, 9, p1c)
        c.rect(5, 5, 6, 6, p2c); c.rect(7, 6, 2, 4, p3c)
    elif shape == 'amulet':
        c.rect(6, 2, 4, 3, p2c); c.ellipse(8, 9, 4.5, 4.5, p2c); c.ellipse(8, 9, 3, 3, p1c); c.set(7, 8, p3c)
    elif shape == 'tablet':
        c.rect(4, 2, 8, 12, p1c); c.rect(6, 4, 4, 2, p2c); c.rect(6, 6, 1, 5, p2c); c.rect(9, 6, 1, 5, p2c); c.set(7, 5, p3c)
    elif shape == 'rune':
        c.ellipse(8, 8, 5, 5, p1c); c.rect(7, 4, 2, 8, p2c); c.rect(5, 6, 6, 2, p3c)
    elif shape == 'eye':
        c.ellipse(8, 8, 6, 4, p1c); c.ellipse(8, 8, 3, 3, p2c); c.rect(7, 7, 2, 2, P['ink']); c.set(6, 6, p3c)
    elif shape == 'magnet':
        c.rect(3, 3, 3, 9, p2c); c.rect(10, 3, 3, 9, p1c); c.rect(3, 10, 10, 3, p2c)
        c.rect(3, 3, 3, 2, p3c); c.rect(10, 3, 3, 2, p3c)
    elif shape == 'prism':
        for y in range(10):
            hw = 1 + y // 2
            c.rect(8 - hw, 3 + y, hw * 2, 1, p1c if y < 6 else p2c)
        c.rect(7, 6, 2, 3, p3c)
    elif shape == 'ankh':
        c.ellipse(8, 5, 3, 2.5, p1c); c.ellipse(8, 5, 1.3, 1.2, P['ink'])
        c.rect(7, 7, 2, 7, p1c); c.rect(4, 8, 8, 2, p2c); c.set(7, 3, p3c)
    elif shape == 'compass':
        c.ellipse(8, 8, 5, 5, p1c); c.ellipse(8, 8, 3.5, 3.5, P['void_dark'])
        c.rect(7, 5, 2, 3, p3c); c.rect(7, 8, 2, 3, p2c)
    elif shape == 'bell':
        c.ellipse(8, 7, 4, 4, p1c); c.rect(4, 8, 8, 3, p2c); c.rect(7, 11, 2, 2, p3c)
    elif shape == 'fossil':
        c.ellipse(8, 8, 5, 5, p1c); c.ellipse(8, 8, 3, 3, p2c); c.rect(7, 7, 3, 2, p3c)
    elif shape == 'cross':
        c.rect(7, 2, 2, 12, p1c); c.rect(4, 5, 8, 2, p1c); c.rect(7, 3, 1, 9, p3c)
    elif shape == 'clock':
        c.ellipse(8, 8, 5, 5, p1c); c.ellipse(8, 8, 3.5, 3.5, P['void_dark'])
        c.rect(8, 5, 1, 4, p2c); c.rect(8, 8, 3, 1, p3c)
    elif shape == 'mirror':
        c.ellipse(8, 7, 4.5, 5, p2c); c.ellipse(8, 7, 3, 3.5, p1c); c.rect(6, 5, 2, 2, p3c)
        c.rect(7, 12, 2, 2, p2c)
    elif shape == 'star':
        c.rect(7, 2, 2, 12, p1c); c.rect(2, 7, 12, 2, p1c)
        c.rect(5, 5, 6, 6, p2c); c.rect(7, 7, 2, 2, p3c)
    elif shape == 'fangs':
        c.rect(3, 4, 10, 3, p1c); c.rect(4, 7, 2, 6, p2c); c.rect(10, 7, 2, 6, p2c)
        c.set(4, 12, p3c); c.set(10, 12, p3c)
    elif shape == 'twin':
        c.ellipse(5, 8, 3, 3, p1c); c.ellipse(11, 8, 3, 3, p2c); c.set(4, 7, p3c); c.set(10, 7, p3c)
    elif shape == 'flame':
        c.ellipse(8, 10, 4.5, 4, p2c); c.ellipse(8, 8, 3.2, 4, p1c); c.rect(7, 4, 2, 4, p3c)
    elif shape == 'gear':
        c.ellipse(8, 8, 4.5, 4.5, p2c)
        for gx, gy in ((7, 2), (7, 12), (2, 7), (12, 7)):
            c.rect(gx, gy, 2, 2, p1c)
        c.ellipse(8, 8, 2, 2, p3c)
    elif shape == 'skull':
        c.ellipse(8, 7, 4.5, 4, p1c); c.rect(6, 10, 4, 3, p2c)
        c.rect(5, 6, 2, 2, P['ink']); c.rect(9, 6, 2, 2, P['ink'])
        c.set(6, 7, p3c); c.set(10, 7, p3c)
    elif shape == 'chalice':
        c.rect(4, 3, 8, 5, p1c); c.rect(6, 8, 4, 2, p2c); c.rect(7, 10, 2, 2, p2c); c.rect(5, 12, 6, 2, p1c)
        c.rect(5, 4, 3, 2, p3c)
    elif shape == 'scroll':
        c.rect(4, 3, 8, 10, p1c); c.rect(3, 3, 10, 2, p2c); c.rect(3, 11, 10, 2, p2c)
        c.rect(6, 6, 4, 1, p3c); c.rect(6, 8, 4, 1, p3c)
    elif shape == 'snail':
        c.ellipse(8, 8, 4.5, 4, p1c); c.ellipse(8, 8, 2.2, 2, p2c); c.rect(3, 11, 10, 2, p3c)
    elif shape == 'hourglass':
        c.rect(4, 2, 8, 2, p3c); c.rect(4, 12, 8, 2, p3c)
        c.rect(5, 4, 6, 3, p1c); c.rect(7, 7, 2, 2, p2c); c.rect(5, 9, 6, 3, p2c)

    c.add_outline(ink)
    return c


def build_ui_extras():
    ui = {}
    # 4 Rarity Frames (20x20 transparent center, 2px pixel ceremonial border)
    rar_cols = {
        'common':    ('ash_mid',   'ash_light', 'bone_gray'),
        'rare':      ('cyan_dark', 'cyan_mid',  'cyan_hi'),
        'legendary': ('gold_dark', 'gold_mid',  'gold_hi'),
        'cursed':    ('plum_deep', 'plum_mid',  'plum_peak'),
    }
    for r, (c0, c1, c2) in rar_cols.items():
        f = Canvas(20, 20)
        f.rect_outline(0, 0, 20, 20, P['ink'])
        f.rect_outline(1, 1, 18, 18, P[c1])
        f.rect_outline(2, 2, 16, 16, P[c0])
        # Corner glints
        for cx, cy in ((1, 1), (18, 1), (1, 18), (18, 18)):
            f.set(cx, cy, P[c2])
        ui[f'ui_frame_{r}_00'] = f

    # Dash ready / cooldown icon (10x10 lightning bolt)
    for st, (c1, c2) in (('ready', ('cyan_hi', 'frost_peak')), ('cd', ('ash_dark', 'ash_mid'))):
        d = Canvas(10, 10)
        pts = [(5, 1), (4, 2), (3, 3), (4, 4), (5, 4), (6, 4), (5, 5), (4, 6), (3, 7), (4, 8)]
        for x, y in pts:
            d.rect(x, y, 2, 1, P[c1])
        d.set(5, 2, P[c2]); d.set(4, 4, P[c2])
        d.add_outline(P['ink'])
        ui[f'ui_dash_{st}_00'] = d

    # Sound ON / OFF icon (10x10)
    for st in ('on', 'off'):
        s = Canvas(10, 10)
        col = P['gold_hi'] if st == 'on' else P['ash_light']
        s.rect(2, 4, 2, 3, col); s.rect(4, 3, 2, 5, col)
        if st == 'on':
            s.rect(7, 3, 1, 5, P['cyan_hi']); s.rect(8, 2, 1, 7, P['frost_peak'])
        else:
            s.set(7, 4, P['signal_red']); s.set(8, 5, P['signal_red']); s.set(7, 6, P['signal_red']); s.set(8, 3, P['signal_red'])
        s.add_outline(P['ink'])
        ui[f'ui_sound_{st}_00'] = s

    # Skull icon (10x10)
    sk = Canvas(10, 10)
    sk.ellipse(5, 4.5, 3.2, 3, P['pale_ash'])
    sk.rect(3, 7, 4, 2, P['bone_gray'])
    sk.set(4, 4, P['ink']); sk.set(6, 4, P['ink'])
    sk.add_outline(P['ink'])
    ui['ui_skull_00'] = sk

    # Trophy icon (12x12)
    tr = Canvas(12, 12)
    tr.rect(3, 2, 6, 4, P['gold_hi']); tr.rect(2, 3, 1, 2, P['gold_mid']); tr.rect(9, 3, 1, 2, P['gold_mid'])
    tr.rect(5, 6, 2, 3, P['gold_mid']); tr.rect(3, 9, 6, 2, P['gold_dark']); tr.set(4, 3, P['ivory'])
    tr.add_outline(P['ink'])
    ui['ui_trophy_00'] = tr

    return ui


def main():
    os.makedirs(OUT_ITEM_DIR, exist_ok=True)
    os.makedirs(OUT_UI_DIR, exist_ok=True)

    # Save all 69 item icons
    count = 0
    for spec in ITEM_SPECS:
        img = draw_item_icon(spec)
        img.save_png(os.path.join(OUT_ITEM_DIR, f'item_{spec[0]}_00.png'))
        count += 1

    # Ensure pedestal, hearts, coin & logo exist
    p1_fx = p1.build_fx_and_ui()
    p1_fx['item_pedestal'].save_png(os.path.join(OUT_ITEM_DIR, 'item_pedestal_00.png'))
    for k in ('heart_full', 'heart_half', 'heart_empty', 'coin', 'logo'):
        p1_fx[k].save_png(os.path.join(OUT_UI_DIR, f'{k}_00.png'))

    ui_extras = build_ui_extras()
    for k, img in ui_extras.items():
        img.save_png(os.path.join(OUT_UI_DIR, f'{k}.png'))

    print(f'Generated {count} item icons + pedestal + {len(ui_extras) + 5} UI sprites')


if __name__ == '__main__':
    main()
