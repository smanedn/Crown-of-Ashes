"""Phase 6 Environment & Tileset Generator for Crown of Ashes.
Generates all 12 dark-fantasy biome tilesets covering all 40 floors:
  caverna, cripta, inferno, abisso, santuario, caos,
  macchina, sangue, oblio, giungla, deserto, ghiacciaio
Each biome gets:
  - 4 organic 16x16 floor variants (low-value quiet palette — ZERO reserved signal colors!)
  - 3 masonry wall tiles (wall_top, wall_side, wall_corner)
  - 2 atmospheric corner props (prop_a, prop_b)
Plus shared doors (open, sealed, boss, treasure, shop, curse), animated trapdoor (2f),
and 4 animated biome torch families (ember, frost, void, moss — 2f each).
"""
import math
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.dirname(__file__))

from pixlib import Canvas, load_palette

PAL_JSON = os.path.join(ROOT, 'art', 'palette', 'palette.json')
_PAL_DATA, P, _PAL_ORD = load_palette(PAL_JSON)

OUT_TILE_DIR = os.path.join(ROOT, 'art', 'source', 'tiles')

# 12 Biome definitions — strictly quiet dark floor values so combat & bullets pop!
# (id, floor_bg, floor_mortar, floor_accent, floor_speck, wall_dark, wall_mid, wall_hi, wall_peak, pattern, prop_style)
BIOMES = [
    ('caverna',    'earth_deep', 'void_dark', 'earth_dark', 'moss_deep',  'earth_dark', 'earth_mid', 'earth_warm', 'earth_hi',   'flagstone', 'cavern'),
    ('cripta',     'void_dark',  'ink',       'slate_deep', 'ash_dark',   'slate_deep', 'slate_dark','slate_mid',  'slate_hi',   'slab',      'crypt'),
    ('inferno',    'crim_deep',  'ink',       'earth_deep', 'crim_dark',  'earth_deep', 'crim_dark', 'crim_mid',   'ember_red',  'fissure',   'inferno'),
    ('abisso',     'void_dark',  'ink',       'plum_deep',  'slate_deep', 'plum_deep',  'slate_deep','plum_dark',  'plum_mid',   'astral',    'abyss'),
    ('santuario',  'earth_deep', 'void_dark', 'ash_dark',   'gold_dark',  'earth_dark', 'ash_mid',   'gold_dark',  'gold_mid',   'checker',   'shrine'),
    ('caos',       'plum_deep',  'ink',       'void_dark',  'plum_dark',  'void_dark',  'plum_deep', 'plum_dark',  'plum_mid',   'warp',      'chaos'),
    ('macchina',   'cyan_deep',  'ink',       'slate_deep', 'cyan_dark',  'slate_deep', 'slate_dark','cyan_dark',  'cyan_mid',   'plate',     'tech'),
    ('sangue',     'void_dark',  'ink',       'crim_deep',  'crim_dark',  'crim_deep',  'ash_dark',  'crim_dark',  'crim_mid',   'cobble',    'blood'),
    ('oblio',      'void_dark',  'ink',       'ash_dark',   'ash_mid',    'void_dark',  'ash_dark',  'ash_mid',    'ash_light',  'slab',      'oblivion'),
    ('giungla',    'moss_deep',  'ink',       'earth_deep', 'moss_dark',  'moss_deep',  'moss_dark', 'earth_mid',  'moss_mid',   'mossy',     'jungle'),
    ('deserto',    'earth_deep', 'ink',       'earth_dark', 'gold_dark',  'earth_dark', 'earth_warm','earth_hi',   'gold_mid',   'sandstone', 'desert'),
    ('ghiacciaio', 'cyan_deep',  'ink',       'slate_deep', 'cyan_dark',  'cyan_deep',  'cyan_dark', 'cyan_mid',   'cyan_hi',    'ice',       'glacier'),
]

BIOME_IDS = [b[0] for b in BIOMES]


def build_biome_tiles(spec):
    bid, f_bg, f_mor, f_acc, f_spk, w_dk, w_md, w_hi, w_pk, pat, pstyle = spec
    tiles = {}

    # ── 4 ORGANIC 16x16 FLOOR VARIANTS (low-contrast, broken mortar — never harsh wireframe!) ──
    for v in range(4):
        t = Canvas(16, 16, P[f_bg])
        if pat == 'plate':
            # Riveted steel floor plate
            t.rect(0, 0, 16, 1, P[f_mor])
            t.rect(0, 0, 1, 16, P[f_mor])
            t.rect(2, 2, 1, 1, P[f_acc]); t.rect(13, 2, 1, 1, P[f_acc])
            t.rect(2, 13, 1, 1, P[f_acc]); t.rect(13, 13, 1, 1, P[f_acc])
            if v == 1:
                for gx in (5, 8, 11):
                    t.rect(gx, 6, 2, 4, P[f_mor])
            elif v == 2:
                t.rect(4, 7, 8, 1, P[f_acc])
            elif v == 3:
                t.rect(6, 5, 4, 2, P[f_spk])
        elif pat == 'checker':
            # Subtle worn cathedral paving
            t.rect(0, 0, 8, 8, P[f_acc])
            t.rect(8, 8, 8, 8, P[f_acc])
            t.rect(0, 0, 16, 1, P[f_mor])
            t.rect(0, 8, 16, 1, P[f_mor])
            if v == 1:
                t.set(3, 3, P[f_spk]); t.set(4, 3, P[f_spk])
            elif v == 2:
                for cx, cy in ((9, 3), (10, 4), (11, 4)):
                    t.set(cx, cy, P[f_mor])
            elif v == 3:
                t.rect(10, 10, 3, 2, P[f_bg])
        elif pat == 'ice':
            # Deep glacial / underwater fractured slabs
            t.rect(0, 0, 11, 1, P[f_mor])
            t.rect(0, 0, 1, 9, P[f_mor])
            if v == 0:
                for cx, cy in ((3, 4), (4, 5), (5, 5), (6, 6)):
                    t.set(cx, cy, P[f_acc])
            elif v == 1:
                for cx, cy in ((9, 3), (10, 4), (11, 5)):
                    t.set(cx, cy, P[f_spk])
            elif v == 2:
                t.rect(4, 10, 5, 1, P[f_acc])
            elif v == 3:
                t.rect(2, 2, 3, 2, P[f_acc]); t.set(11, 11, P[f_spk])
        else:
            # Organic broken flagstone / basalt / moss / sandstone paving
            t.rect(0, 0, 9, 1, P[f_mor])
            t.rect(12, 0, 4, 1, P[f_mor])
            t.rect(0, 0, 1, 7, P[f_mor])
            t.rect(0, 10, 1, 6, P[f_mor])
            t.rect(2, 1, 5, 1, P[f_acc])
            t.rect(1, 2, 1, 3, P[f_acc])
            if v == 0:
                t.rect(7, 8, 9, 1, P[f_mor])
                t.rect(7, 8, 1, 8, P[f_mor])
                t.rect(8, 9, 4, 1, P[f_acc])
            elif v == 1:
                for cx, cy in ((5, 5), (6, 6), (7, 6), (8, 7), (9, 8)):
                    t.set(cx, cy, P[f_mor])
                if pat in ('fissure', 'warp', 'astral'):
                    t.set(7, 7, P[f_spk])
            elif v == 2:
                t.rect(10, 4, 3, 2, P[f_acc])
                t.set(10, 4, P[f_spk])
                t.rect(4, 11, 2, 1, P[f_acc])
            elif v == 3:
                t.rect(3, 3, 3, 2, P[f_spk])
                t.rect(10, 10, 3, 2, P[f_acc])
                t.rect(0, 8, 6, 1, P[f_mor])
        tiles[f'{bid}_floor_{v}'] = t

    # ── WALL TOP (16x16 bevelled masonry, top-left lit) ──
    wt = Canvas(16, 16, P[w_dk])
    wt.rect(0, 0, 16, 2, P[w_hi])
    wt.rect(0, 2, 16, 6, P[w_md])
    wt.rect(0, 8, 16, 1, P['ink'])
    wt.rect(0, 9, 16, 5, P[w_dk])
    wt.rect(0, 14, 16, 2, P['ink'])
    for x in (0, 8):
        wt.rect(x, 2, 1, 6, P['ink'])
        wt.rect(x + 1, 2, 1, 5, P[w_hi])
    for x in (4, 12):
        wt.rect(x, 9, 1, 5, P['ink'])
        wt.rect(x + 1, 9, 1, 4, P[w_md])
    if pat == 'plate':
        wt.rect(2, 4, 4, 2, P[w_pk]); wt.rect(10, 4, 4, 2, P[w_pk])
    elif pat == 'mossy':
        wt.rect(2, 0, 5, 3, P['moss_mid']); wt.rect(11, 1, 3, 3, P['moss_dark'])
    elif pat == 'fissure':
        wt.rect(6, 5, 2, 6, P['ember_red'])
    tiles[f'{bid}_wall_top'] = wt

    # ── WALL SIDE (16x16) ──
    ws = Canvas(16, 16, P[w_dk])
    ws.rect(0, 0, 3, 16, P[w_hi])
    ws.rect(3, 0, 9, 16, P[w_md])
    ws.rect(12, 0, 3, 16, P[w_dk])
    ws.rect(15, 0, 1, 16, P['ink'])
    for y in (0, 8):
        ws.rect(0, y, 16, 1, P['ink'])
        ws.rect(1, y + 1, 10, 1, P[w_hi])
    if pat == 'plate':
        ws.rect(5, 3, 4, 3, P[w_pk]); ws.rect(5, 11, 4, 3, P[w_pk])
    tiles[f'{bid}_wall_side'] = ws

    # ── WALL CORNER (16x16 keystone block) ──
    wc = Canvas(16, 16, P[w_dk])
    wc.rect(0, 0, 16, 16, P[w_md])
    wc.rect(0, 0, 16, 2, P[w_pk])
    wc.rect(0, 0, 2, 16, P[w_hi])
    wc.rect(0, 14, 16, 2, P['ink'])
    wc.rect(14, 0, 2, 16, P['ink'])
    wc.rect_outline(4, 4, 8, 8, P[w_dk])
    wc.rect(6, 6, 4, 4, P[w_hi])
    tiles[f'{bid}_wall_corner'] = wc

    # ── 2 BIOME CORNER PROPS (16x16 each, decorative only) ──
    pa = Canvas(16, 16)
    pb = Canvas(16, 16)
    if pstyle == 'cavern':
        # Bone pile & Ash urn
        pa.rect(4, 10, 8, 3, P['bone_gray']); pa.rect(6, 7, 5, 4, P['pale_ash']); pa.set(7, 9, P['ink']); pa.set(9, 9, P['ink'])
        pb.rect(6, 4, 4, 2, P['earth_hi']); pb.rect(5, 6, 6, 7, P['earth_warm']); pb.rect(5, 13, 6, 2, P['earth_dark'])
    elif pstyle == 'crypt':
        # Gravestone & Skull stack
        pa.rect(4, 4, 8, 11, P['slate_mid']); pa.rect(5, 3, 6, 2, P['slate_hi']); pa.rect(7, 6, 2, 5, P['slate_deep']); pa.rect(6, 7, 4, 1, P['slate_deep'])
        pb.rect(5, 9, 6, 5, P['pale_ash']); pb.set(6, 11, P['ink']); pb.set(9, 11, P['ink']); pb.rect(4, 13, 8, 2, P['ash_light'])
    elif pstyle == 'inferno':
        # Cracked magma boulder & Iron anvil
        pa.ellipse(8, 10, 5, 4, P['ash_dark']); pa.rect(6, 8, 4, 3, P['ember_red']); pa.rect(7, 9, 2, 1, P['ember_org'])
        pb.rect(3, 6, 10, 4, P['ash_light']); pb.rect(6, 10, 4, 3, P['ash_mid']); pb.rect(4, 13, 8, 2, P['ash_dark'])
    elif pstyle == 'abyss':
        # Floating void crystal & Star obelisk
        pa.rect(7, 3, 2, 10, P['plum_hi']); pa.rect(6, 5, 4, 6, P['plum_mid']); pa.set(7, 5, P['plum_peak'])
        pb.rect(5, 3, 6, 12, P['slate_dark']); pb.rect(7, 5, 2, 6, P['cyan_hi']); pb.rect(4, 13, 8, 2, P['slate_deep'])
    elif pstyle == 'shrine':
        # Fluted gold pillar & Fallen crown plinth
        pa.rect(4, 2, 8, 13, P['ash_light']); pa.rect(3, 1, 10, 2, P['gold_mid']); pa.rect(3, 13, 10, 2, P['gold_dark']); pa.rect(6, 4, 2, 8, P['bone_gray'])
        pb.rect(4, 9, 8, 5, P['ash_mid']); pb.rect(5, 5, 6, 4, P['gold_mid']); pb.set(5, 4, P['gold_hi']); pb.set(8, 4, P['gold_hi']); pb.set(10, 4, P['gold_hi'])
    elif pstyle == 'chaos':
        # Spore mushroom & Twisted totem
        pa.rect(6, 9, 4, 5, P['bone_gray']); pa.ellipse(8, 7, 5, 3, P['plum_mid']); pa.set(6, 6, P['plum_peak']); pa.set(10, 7, P['plum_peak'])
        pb.rect(6, 3, 4, 12, P['plum_dark']); pb.rect(5, 5, 6, 3, P['plum_hi']); pb.set(7, 6, P['ember_org']); pb.set(9, 6, P['ember_org'])
    elif pstyle == 'tech':
        # Terminal console & Steel barrel
        pa.rect(4, 4, 8, 10, P['slate_mid']); pa.rect(5, 5, 6, 4, P['cyan_deep']); pa.rect(6, 6, 4, 2, P['cyan_hi'])
        pb.rect(4, 5, 8, 9, P['slate_dark']); pb.rect(4, 7, 8, 2, P['gold_mid']); pb.rect(4, 11, 8, 2, P['gold_mid'])
    elif pstyle == 'blood':
        # Skull pike & Crimson basin
        pa.rect(7, 6, 2, 9, P['earth_mid']); pa.rect(5, 3, 6, 4, P['pale_ash']); pa.set(6, 5, P['ink']); pa.set(9, 5, P['ink'])
        pb.rect(4, 9, 8, 5, P['ash_mid']); pb.rect(5, 7, 6, 3, P['crim_mid']); pb.rect(6, 7, 4, 1, P['ember_red'])
    elif pstyle == 'oblivion':
        # Cracked mirror shard & Ash hourglass
        pa.rect(6, 2, 4, 12, P['steel_peak']); pa.rect(7, 4, 2, 8, P['pale_ash']); pa.set(8, 7, P['ink'])
        pb.rect(5, 3, 6, 2, P['bone_gray']); pb.rect(5, 13, 6, 2, P['bone_gray']); pa.rect(6, 5, 4, 3, P['ash_light']); pa.rect(7, 8, 2, 2, P['gold_mid']); pa.rect(6, 10, 4, 3, P['ash_light'])
    elif pstyle == 'jungle':
        # Overgrown stump & Mossy stone idol
        pa.rect(4, 8, 8, 6, P['earth_mid']); pa.rect(4, 7, 8, 2, P['earth_hi']); pa.rect(5, 6, 4, 2, P['moss_hi'])
        pb.rect(5, 3, 6, 11, P['moss_dark']); pb.rect(6, 5, 4, 4, P['moss_mid']); pb.set(7, 6, P['venom_glow']); pb.set(9, 6, P['venom_glow'])
    elif pstyle == 'desert':
        # Sandstone obelisk & Clay amphora
        pa.rect(6, 2, 4, 12, P['earth_warm']); pa.rect(5, 12, 6, 3, P['earth_mid']); pa.rect(7, 4, 2, 6, P['gold_hi'])
        pb.rect(6, 5, 4, 2, P['earth_hi']); pb.rect(4, 7, 8, 6, P['earth_warm']); pb.rect(5, 13, 6, 2, P['earth_mid'])
    else:  # glacier
        # Crystal stalagmite & Frost lantern
        pa.rect(7, 2, 2, 12, P['cyan_hi']); pa.rect(5, 6, 6, 8, P['cyan_mid']); pa.set(7, 3, P['frost_peak'])
        pb.rect(5, 9, 6, 5, P['slate_mid']); pa.rect(6, 5, 4, 4, P['cyan_hi']); pa.rect(7, 6, 2, 2, P['frost_peak'])

    pa.add_outline(P['ink'])
    pb.add_outline(P['ink'])
    tiles[f'{bid}_prop_a'] = pa
    tiles[f'{bid}_prop_b'] = pb
    return tiles


def build_common_tiles():
    """Shared doors (6 types), animated trapdoor (2f), and 4 animated biome torch sets."""
    tiles = {}

    # ── 6 DOORWAY ARCHES (24x16 — rotated 90deg in engine for E/S/W walls!) ──
    def mk_door(style):
        d = Canvas(24, 16, P['earth_dark'])
        arch_col = {
            'open': 'ash_mid', 'sealed': 'crim_dark', 'boss': 'crim_mid',
            'treasure': 'gold_mid', 'shop': 'earth_warm', 'curse': 'plum_mid',
        }[style]
        arch_hi = {
            'open': 'ash_light', 'sealed': 'ember_red', 'boss': 'ember_org',
            'treasure': 'gold_hi', 'shop': 'gold_hi', 'curse': 'plum_hi',
        }[style]
        d.rect(0, 0, 24, 16, P[arch_col])
        d.rect(0, 0, 24, 2, P[arch_hi])
        d.rect(0, 14, 24, 2, P['ink'])
        d.rect(3, 2, 18, 14, P['ink'])

        if style == 'open':
            d.rect(5, 4, 14, 12, P['void_dark'])
            d.rect(5, 4, 14, 2, P['ash_dark'])
        elif style == 'sealed':
            d.rect(5, 4, 14, 12, P['crim_deep'])
            for bx in (7, 11, 15):
                d.rect(bx, 4, 2, 12, P['ash_light'])
                d.rect(bx, 4, 1, 12, P['bone_gray'])
            d.rect(5, 8, 14, 2, P['ash_mid'])
        elif style == 'boss':
            d.rect(5, 4, 14, 12, P['crim_deep'])
            # Skull crest
            d.rect(9, 6, 6, 5, P['pale_ash'])
            d.rect(10, 11, 4, 2, P['bone_gray'])
            d.set(10, 8, P['ink']); d.set(13, 8, P['ink'])
            d.set(10, 7, P['ember_org']); d.set(13, 7, P['ember_org'])
        elif style == 'treasure':
            d.rect(5, 4, 14, 12, P['earth_deep'])
            # Golden star emblem
            d.rect(11, 6, 2, 8, P['gold_hi'])
            d.rect(8, 9, 8, 2, P['gold_hi'])
            d.rect(11, 9, 2, 2, P['ivory'])
        elif style == 'shop':
            d.rect(5, 4, 14, 12, P['earth_deep'])
            # Hanging coin sign
            d.ellipse(12, 10, 4, 4, P['gold_mid'])
            d.rect(11, 7, 2, 6, P['gold_hi'])
            d.set(11, 7, P['ivory'])
        elif style == 'curse':
            d.rect(5, 4, 14, 12, P['plum_deep'])
            # Cursed X rune
            for i in range(6):
                d.rect(9 + i, 6 + i, 2, 1, P['plum_peak'])
                d.rect(14 - i, 6 + i, 2, 1, P['plum_peak'])
        return d

    for st in ('open', 'sealed', 'boss', 'treasure', 'shop', 'curse'):
        tiles[f'common_door_{st}'] = mk_door(st)

    # ── ANIMATED TRAPDOOR (24x18, 2f) ──
    for f in range(2):
        td = Canvas(24, 18)
        td.ellipse(12, 9, 11, 8, P['gold_dark'])
        td.ellipse(12, 9, 9.5, 6.5, P['gold_hi'] if f == 0 else P['pbullet_mid'])
        td.ellipse(12, 9, 7.5, 5, P['ink'])
        td.ellipse(12, 9, 5, 3, P['void_dark'])
        for ry in (7, 10, 12):
            td.rect(9, ry, 6, 1, P['earth_warm'])
        td.rect(9, 6, 1, 7, P['earth_mid'])
        td.rect(14, 6, 1, 7, P['earth_mid'])
        if f == 1:
            td.set(4, 7, P['ivory']); td.set(19, 10, P['ivory'])
        tiles[f'common_trapdoor_0{f}'] = td

    # ── 4 ANIMATED BIOME TORCH BRAZIERS (16x16, 2f each) ──
    torch_pal = {
        'ember': ('ember_red', 'ember_org', 'pbullet_mid', 'ivory'),
        'frost': ('cyan_dark', 'cyan_mid',  'cyan_hi',     'frost_peak'),
        'void':  ('plum_dark', 'plum_mid',  'plum_hi',     'plum_peak'),
        'moss':  ('moss_dark', 'moss_mid',  'moss_hi',     'venom_glow'),
    }
    for kind, (c0, c1, c2, c3) in torch_pal.items():
        for f in range(2):
            br = Canvas(16, 16)
            br.rect(5, 11, 6, 4, P['ash_mid'])
            br.rect(4, 8, 8, 4, P['ash_light'])
            br.rect(5, 9, 6, 2, P['ash_dark'])
            shift = 1 if f == 1 else 0
            br.rect(5, 6, 6, 3, P[c0])
            br.rect(6, 4 + shift, 4, 3, P[c1])
            br.rect(7 - shift, 3, 2, 2, P[c2])
            br.set(7 + shift, 2, P[c3])
            br.add_outline(P['ink'])
            tiles[f'common_torch_{kind}_0{f}'] = br

    return tiles


def main():
    os.makedirs(OUT_TILE_DIR, exist_ok=True)
    # Remove Phase 1 legacy tile_caverna_door/trapdoor/prop_brazier files superseded by unified common/biome set
    for old_fn in (
        'tile_caverna_door_open.png', 'tile_caverna_door_sealed.png',
        'tile_caverna_door_locked.png', 'tile_caverna_door_boss.png',
        'tile_caverna_trapdoor.png', 'tile_caverna_prop_brazier.png',
        'tile_caverna_prop_pillar.png', 'tile_caverna_prop_bones.png', 'tile_caverna_prop_urn.png',
    ):
        p = os.path.join(OUT_TILE_DIR, old_fn)
        if os.path.isfile(p):
            os.remove(p)

    count = 0
    for spec in BIOMES:
        for k, img in build_biome_tiles(spec).items():
            img.save_png(os.path.join(OUT_TILE_DIR, f'tile_{k}.png'))
            count += 1
    for k, img in build_common_tiles().items():
        img.save_png(os.path.join(OUT_TILE_DIR, f'tile_{k}.png'))
        count += 1

    print(f'Generated {len(BIOMES)} biome tilesets + common doors/trapdoor/torches ({count} PNGs in art/source/tiles/)')


if __name__ == '__main__':
    main()
