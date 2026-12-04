"""Phase 5 Boss Generator for Crown of Ashes.
Generates all 26 unique bosses from shared/data.js (BDEFS):
  - 64x64 sprites: idle (2f) + telegraph (2f) with multi-part layering & selective dark outlines
  - 16x16 HUD bar portrait icon per boss (26 icons)
  - 64x64 dramatic 8-frame boss disintegration/death sequence (boss_death_00..07)
Strictly obeys the 48-color master palette, hard pixel edges, top-left lighting,
and unmistakable thumbnail-size silhouettes across all 26 bosses.
"""
import math
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.dirname(__file__))

from pixlib import Canvas, load_palette
import build_phase1 as p1

PAL_JSON = os.path.join(ROOT, 'art', 'palette', 'palette.json')
_PAL_DATA, P, _PAL_ORD = load_palette(PAL_JSON)

OUT_BOSS_DIR = os.path.join(ROOT, 'art', 'source', 'bosses')

BOSS_IDS = [
    'slime', 'knight', 'demon', 'void', 'angel', 'chaos', 'machine', 'blood',
    'eternal', 'oblivion', 'golem', 'dragon', 'lich', 'serpent', 'spider',
    'phantom', 'titan', 'warden', 'chimera', 'mechboss', 'omega', 'hydra',
    'necro', 'kraken', 'forge', 'reaper',
]


def draw_eyes(c, x1, x2, y, tele=False, f=0, col='ember_org', size=4):
    ec = P['ebullet_mid'] if tele else P[col]
    core = P['pure_white'] if (tele and f == 1) else P['ivory']
    for ex in (x1, x2):
        c.rect(ex, y, size, size, P['ink'])
        if size >= 4:
            c.rect(ex + 1, y + 1, size - 2, size - 2, ec)
            c.set(ex + 1, y + 1, core)
        else:
            c.set(ex + 1, y + 1, ec)


def make_icon_from_boss(boss_img, bg_col='void_dark', frame_col='gold_dark'):
    """Downsample/crop a crisp 16x16 HUD emblem directly from the boss's 64x64 sprite."""
    c = Canvas(16, 16, P[bg_col])
    # Nearest-neighbor sample the active bounding box of the boss into 14x14 center
    min_x, min_y, max_x, max_y = 63, 63, 0, 0
    for y in range(64):
        for x in range(64):
            if boss_img.get(x, y)[3] > 0:
                if x < min_x: min_x = x
                if x > max_x: max_x = x
                if y < min_y: min_y = y
                if y > max_y: max_y = y
    bw = max(1, max_x - min_x + 1)
    bh = max(1, max_y - min_y + 1)
    span = max(bw, bh)
    ox = min_x - (span - bw) // 2
    oy = min_y - (span - bh) // 2
    for dy in range(1, 15):
        for dx in range(1, 15):
            sx = ox + int((dx - 1) * span / 14)
            sy = oy + int((dy - 1) * span / 14)
            px = boss_img.get(sx, sy)
            if px[3] > 0:
                c.set(dx, dy, px)
    c.rect_outline(0, 0, 16, 16, P['ink'])
    c.rect_outline(1, 1, 14, 14, P[frame_col])
    return c


# ═══════════════════════════════════════════════════════════════════════
# 26 BESPOKE MULTI-PART BOSS RENDERERS (64x64)
# ═══════════════════════════════════════════════════════════════════════
def draw_boss(bid, tele=False, f=0):
    if bid == 'slime':
        img = p1.build_boss_slime(telegraph=tele)
        if f == 1:
            # Subtle 1px squish bob on frame 1
            out = Canvas(64, 64)
            out.blit(img, 0, 1)
            return out
        return img

    c = Canvas(64, 64)
    bob = 1 if f == 1 else 0
    cy = 34 + bob
    ink = P['ink']

    if bid == 'knight':
        # Horned steel dread-knight with sweeping crimson cape, kite shield & greatsword
        c.ellipse(32, 46 + bob, 20, 12, P['crim_dark'])
        c.ellipse(29, 44 + bob, 14, 9, P['crim_mid'])
        # Broad armored chest & pauldrons
        c.rect(18, 28 + bob, 28, 24, P['slate_dark'])
        c.rect(20, 30 + bob, 12, 20, P['slate_mid'])
        c.ellipse(16, 33 + bob, 8, 6, P['slate_hi'])
        c.ellipse(48, 33 + bob, 8, 6, P['slate_dark'])
        # Horned dread helm
        c.rect(22, 12 + bob, 20, 18, P['slate_mid'])
        c.rect(23, 13 + bob, 9, 15, P['slate_hi'])
        c.rect(25, 13 + bob, 5, 3, P['steel_peak'])
        # Sweeping steel horns
        c.rect(12, 8 + bob, 10, 5, P['steel_peak']); c.rect(10, 5 + bob, 5, 6, P['ivory'])
        c.rect(42, 8 + bob, 10, 5, P['slate_hi']); c.rect(49, 5 + bob, 5, 6, P['steel_peak'])
        # T-visor slit
        c.rect(25, 19 + bob, 14, 4, ink)
        c.rect(30, 19 + bob, 4, 9, ink)
        vc = P['ebullet_mid'] if tele else P['ember_red']
        c.rect(26, 20 + bob, 12, 2, vc)
        c.rect(29, 20 + bob, 4, 2, P['pure_white'] if tele else P['pbullet_mid'])
        # Greatsword right (lifts on telegraph!)
        sy = 8 - (4 if tele else 0) + bob
        c.rect(52, sy, 4, 34, P['steel_peak'])
        c.rect(54, sy, 2, 34, P['slate_hi'])
        c.rect(47, sy + 28, 14, 4, P['gold_hi'])
        # Shield left
        c.rect(6, 32 + bob, 12, 18, P['slate_mid'])
        c.rect(8, 34 + bob, 8, 14, P['crim_mid'])
        c.rect(11, 36 + bob, 2, 10, P['gold_hi'])
        c.add_outline(ink)

    elif bid == 'demon':
        # Winged crimson archfiend with curved ram horns & molten maw
        # Bat wings left & right (flap on frame 1 / telegraph!)
        wy = 18 - (4 if tele or f == 1 else 0)
        for side in (-1, 1):
            wx = 32 + side * 22
            c.ellipse(wx, wy + 12, 10, 14, P['crim_deep'])
            c.ellipse(wx - side * 2, wy + 10, 7, 10, P['crim_dark'])
            c.rect(wx - 4, wy, 8, 3, P['ember_red'])
        # Muscular horned torso & head
        c.ellipse(32, 38 + bob, 16, 17, P['crim_mid'])
        c.ellipse(28, 35 + bob, 11, 12, P['ember_red'])
        c.ellipse(32, 21 + bob, 12, 10, P['crim_mid'])
        c.ellipse(29, 19 + bob, 8, 6, P['ember_red'])
        # Curved ram horns
        c.rect(12, 10 + bob, 10, 5, P['ash_light']); c.rect(10, 14 + bob, 5, 7, P['ash_mid'])
        c.rect(42, 10 + bob, 10, 5, P['ash_mid']); c.rect(49, 14 + bob, 5, 7, P['ash_dark'])
        # Blazing eyes + molten grin
        draw_eyes(c, 24, 36, 18 + bob, tele, f, 'pbullet_mid', 4)
        c.rect(24, 26 + bob, 16, 6 if tele else 4, ink)
        c.rect(26, 27 + bob, 12, 4 if tele else 2, P['ebullet_mid'] if tele else P['ember_org'])
        if tele:
            c.rect(28, 28 + bob, 8, 2, P['pure_white'])
        # Fiery chest rune
        c.rect(29, 37 + bob, 6, 8, P['ember_org'])
        c.rect(30, 38 + bob, 4, 6, P['pbullet_mid'])
        c.add_outline(ink)

    elif bid == 'void':
        # Floating black-hole monolith with orbiting plum-cyan gravity rings & abyss eye
        # Orbiting angled rings
        for ang in range(0, 360, 8):
            rad = math.radians(ang + (20 if f == 1 else 0))
            rx = int(32 + math.cos(rad) * 26)
            ry = int(32 + math.sin(rad) * 11)
            c.rect(rx - 1, ry - 1, 3, 3, P['cyan_hi'] if ang % 24 == 0 else P['plum_hi'])
        # Fractured dark-slate monolith core
        c.ellipse(32, 32 + bob, 16, 21, P['plum_deep'])
        c.ellipse(30, 30 + bob, 13, 17, P['slate_deep'])
        c.rect_outline(20, 14 + bob, 24, 36, P['plum_mid'])
        # Central singularity eye
        c.ellipse(32, 30 + bob, 10, 8, ink)
        c.ellipse(32, 30 + bob, 7, 5, P['ebullet_mid'] if tele else P['plum_peak'])
        c.rect(31, 26 + bob, 2, 8, P['pure_white'] if tele else ink)
        # Orbiting gravity shards
        for sx, sy in ((10, 16), (50, 18), (12, 48), (48, 46)):
            c.rect(sx, sy + (bob if sx < 32 else -bob), 5, 5, P['plum_mid'])
            c.rect(sx + 1, sy + 1 + (bob if sx < 32 else -bob), 2, 2, P['frost_peak'])
        c.add_outline(ink)

    elif bid == 'angel':
        # Six-winged corrupted seraph with cracked gold halo & burning central eye
        # 6 Wings (upper, mid, lower)
        for wy, wx_off, ww, wh, col in (
            (18, 22, 11, 7, 'ivory'),
            (32, 24, 12, 7, 'gold_hi'),
            (46, 20, 9, 6, 'ash_light'),
        ):
            dy = -2 if (tele or f == 1) else 0
            c.ellipse(32 - wx_off, wy + dy, ww, wh, P[col])
            c.ellipse(32 + wx_off, wy + dy, ww, wh, P['gold_mid'] if col == 'gold_hi' else P['bone_gray'])
        # Cracked gilded halo
        c.ellipse(32, 11 + bob, 14, 4, P['gold_hi'])
        c.ellipse(32, 11 + bob, 10, 2, P['void_dark'])
        c.rect(31, 7 + bob, 2, 3, ink)  # crack in halo!
        # Robed golden-ivory body
        c.ellipse(32, 36 + bob, 12, 18, P['bone_gray'])
        c.ellipse(30, 34 + bob, 9, 15, P['pale_ash'])
        c.rect(29, 24 + bob, 6, 26, P['gold_mid'])
        # Single burning seraph eye
        c.ellipse(32, 24 + bob, 8, 6, ink)
        c.ellipse(32, 24 + bob, 6, 4, P['ebullet_mid'] if tele else P['gold_hi'])
        c.rect(30, 22 + bob, 4, 4, P['pure_white'] if tele else P['ember_red'])
        c.add_outline(ink)

    elif bid == 'chaos':
        # Asymmetric swirling chaos mask + 4 floating spikes + jagged crown
        # 4 orbiting chaos shards
        offs = [(10, 14), (50, 14), (8, 44), (52, 44)]
        for i, (sx, sy) in enumerate(offs):
            dy = (2 if (i + f) % 2 == 0 else -2)
            c.rect(sx, sy + dy, 6, 6, P['ebullet_mid'] if tele else P['plum_hi'])
            c.rect(sx + 1, sy + dy + 1, 3, 3, P['pure_white'] if tele else P['gold_hi'])
        # Spiked chaos crown
        for sx, sh in ((18, 12), (24, 16), (31, 18), (38, 15), (44, 11)):
            c.rect(sx, 22 - sh + bob, 4, sh, P['plum_hi'] if sx < 32 else P['ember_org'])
        # Asymmetric split mask body
        c.ellipse(32, 36 + bob, 18, 17, P['plum_mid'])
        c.ellipse(27, 34 + bob, 11, 14, P['plum_hi'])
        c.ellipse(38, 36 + bob, 10, 14, P['crim_mid'])
        # Asymmetric manic eyes (one huge, one slit)
        c.ellipse(25, 32 + bob, 6, 6, ink); c.ellipse(25, 32 + bob, 4, 4, P['ebullet_mid'] if tele else P['pbullet_mid']); c.rect(24, 31 + bob, 2, 2, P['pure_white'])
        c.rect(35, 30 + bob, 9, 4, ink); c.rect(36, 31 + bob, 7, 2, P['frost_peak'] if not tele else P['pure_white'])
        # Jagged chaos grin
        c.rect(22, 42 + bob, 20, 6, ink)
        for tx in range(24, 40, 4):
            c.rect(tx, 43 + bob, 2, 3, P['ivory'])
        c.add_outline(ink)

    elif bid == 'machine':
        # Octagonal steel-cyan dreadnought with rotary laser eye & flank cannons
        c.rect(12, 16 + bob, 40, 34, P['slate_dark'])
        c.rect(16, 12 + bob, 32, 42, P['slate_mid'])
        c.rect(18, 14 + bob, 14, 38, P['slate_hi'])
        c.rect(18, 14 + bob, 28, 3, P['steel_peak'])
        # Twin side cannons
        for sx in (4, 52):
            c.rect(sx, 24 + bob, 8, 16, P['cyan_dark'])
            c.rect(sx + 1, 26 + bob, 6, 12, P['cyan_mid'])
            c.rect(sx + 2, 38 + bob, 4, 4, P['ebullet_mid'] if tele else P['cyan_hi'])
        # Central rotary laser aperture
        c.ellipse(32, 33 + bob, 12, 12, ink)
        c.ellipse(32, 33 + bob, 9, 9, P['cyan_dark'])
        c.ellipse(32, 33 + bob, 6, 6, P['ebullet_mid'] if tele else P['cyan_hi'])
        c.rect(30, 31 + bob, 4, 4, P['pure_white'] if tele else P['frost_peak'])
        # Corner bolts & antennae
        c.rect(20, 6 + bob, 3, 7, P['cyan_hi'])
        c.rect(41, 6 + bob, 3, 7, P['cyan_hi'])
        c.add_outline(ink)

    elif bid == 'blood':
        # Roiling crimson blood-pool leviathan with clutching bone hands & blood-crown
        c.ellipse(32, 44 + bob, 25, 13, P['crim_deep'])
        c.ellipse(32, 40 + bob, 21, 14, P['crim_dark'])
        c.ellipse(32, 35 + bob, 17, 15, P['crim_mid'])
        c.ellipse(28, 31 + bob, 11, 10, P['ember_red'])
        # Dripping blood spires on top
        for sx, sh in ((20, 9), (26, 14), (32, 16), (38, 13), (43, 8)):
            c.rect(sx, 23 - sh + bob + (f if sx % 2 == 0 else 0), 4, sh, P['ember_red'] if sx < 34 else P['crim_mid'])
        # Clutching bone hands emerging left & right
        for sx in (8, 48):
            c.rect(sx, 38 + bob, 8, 6, P['pale_ash'])
            c.rect(sx, 34 + bob, 2, 5, P['ivory'])
            c.rect(sx + 3, 33 + bob, 2, 6, P['ivory'])
            c.rect(sx + 6, 35 + bob, 2, 5, P['bone_gray'])
        # Weeping glowing eyes + wide crimson maw
        draw_eyes(c, 23, 37, 30 + bob, tele, f, 'pbullet_mid', 4)
        c.rect(24, 38 + bob, 16, 6, ink)
        c.rect(26, 39 + bob, 12, 4, P['ebullet_mid'] if tele else P['crim_deep'])
        c.add_outline(ink)

    elif bid == 'eternal':
        # Twin-ringed celestial astrolabe being with golden hourglass & frost star core
        for ang in range(0, 360, 10):
            r1 = math.radians(ang + f * 15)
            c.rect(int(32 + math.cos(r1) * 25) - 1, int(32 + math.sin(r1) * 25) - 1, 2, 2, P['gold_hi'])
            c.rect(int(32 + math.cos(r1) * 18) - 1, int(32 + math.sin(r1) * 10) - 1, 2, 2, P['cyan_hi'])
        # Golden hourglass core
        for row in range(14):
            hw = max(2, 12 - row)
            c.rect(32 - hw, 15 + row + bob, hw * 2, 1, P['gold_mid'])
            c.rect(32 - hw, 48 - row + bob, hw * 2, 1, P['gold_mid'])
            c.rect(32 - hw, 15 + row + bob, max(1, hw), 1, P['gold_hi'])
            c.rect(32 - hw, 48 - row + bob, max(1, hw), 1, P['gold_hi'])
        # Blazing frost/magenta eternal star center
        c.ellipse(32, 32 + bob, 7, 7, ink)
        c.ellipse(32, 32 + bob, 5, 5, P['ebullet_mid'] if tele else P['frost_peak'])
        c.rect(31, 30 + bob, 2, 4, P['pure_white'])
        c.rect(30, 31 + bob, 4, 2, P['pure_white'])
        c.add_outline(ink)

    elif bid == 'oblivion':
        # Colossal bone-ash eclipse skull ringed by dark-iron chains
        c.ellipse(32, 32 + bob, 24, 23, P['ash_dark'])
        c.ellipse(32, 28 + bob, 18, 17, P['bone_gray'])
        c.ellipse(28, 24 + bob, 13, 12, P['pale_ash'])
        c.rect(24, 14 + bob, 8, 3, P['ivory'])
        # Skeletal jaw & teeth
        c.rect(20, 42 + bob, 24, 11, P['bone_gray'])
        c.rect(22, 43 + bob, 20, 9, ink)
        for tx in range(23, 41, 4):
            c.rect(tx, 43 + bob, 2, 4, P['pale_ash'])
            c.rect(tx, 49 + bob, 2, 3, P['ash_light'])
        # Hollow eclipse eyes
        for ex in (21, 35):
            c.ellipse(ex + 3, 28 + bob, 5, 6, ink)
            c.rect(ex + 2, 27 + bob, 3, 3, P['ebullet_mid'] if tele else P['frost_peak'])
            if tele:
                c.set(ex + 3, 28 + bob, P['pure_white'])
        # Iron chain links left & right
        for cy_l in (16, 26, 36, 46):
            c.rect_outline(6, cy_l + bob, 7, 7, P['ash_light'])
            c.rect_outline(51, cy_l + bob, 7, 7, P['ash_mid'])
        c.add_outline(ink)

    elif bid == 'golem':
        # Towering mossy cavern-stone colossus with carved gold rune-brow & boulder fists
        # Massive stone shoulders & torso
        c.rect(14, 16 + bob, 36, 36, P['earth_mid'])
        c.rect(16, 18 + bob, 18, 30, P['earth_warm'])
        c.rect(18, 18 + bob, 12, 6, P['earth_hi'])
        c.rect(38, 20 + bob, 10, 30, P['earth_dark'])
        # Moss patches on head & left shoulder
        c.rect(16, 13 + bob, 16, 5, P['moss_mid'])
        c.rect(18, 13 + bob, 10, 3, P['moss_hi'])
        c.rect(38, 14 + bob, 10, 4, P['moss_dark'])
        # Giant boulder fists left & right (slam down on telegraph!)
        fy = 36 + (5 if tele else -2 * bob)
        c.rect(4, fy, 12, 16, P['earth_warm']); c.rect(5, fy + 1, 6, 6, P['earth_hi'])
        c.rect(48, fy, 12, 16, P['earth_dark']); c.rect(49, fy + 1, 6, 6, P['earth_mid'])
        # Carved glowing rune visor & chest glyph
        rc = P['ebullet_mid'] if tele else P['gold_hi']
        c.rect(22, 24 + bob, 20, 6, ink)
        c.rect(25, 26 + bob, 4, 2, rc)
        c.rect(35, 26 + bob, 4, 2, rc)
        c.rect(28, 36 + bob, 8, 8, ink)
        c.rect(30, 38 + bob, 4, 4, P['pure_white'] if tele else P['gold_hi'])
        c.add_outline(ink)

    elif bid == 'dragon':
        # Broad-winged crimson-ember wyrm with horned drake skull & fiery throat
        # Huge crimson-gold dragon wings
        wy = 16 - (4 if tele or f == 1 else 0)
        for side in (-1, 1):
            c.ellipse(32 + side * 20, wy + 12, 12, 14, P['crim_dark'])
            c.ellipse(32 + side * 19, wy + 11, 9, 10, P['crim_mid'])
            c.rect(32 + side * 14 - 4, wy, 10, 3, P['ember_org'])
        # Thick scaled neck, chest & horned dragon head
        c.ellipse(32, 42 + bob, 16, 14, P['crim_mid'])
        c.ellipse(32, 44 + bob, 10, 10, P['gold_mid'])  # plated dragon belly
        c.ellipse(32, 22 + bob, 13, 10, P['ember_red'])
        c.rect(24, 14 + bob, 16, 6, P['ember_org'])
        # Twin sweeping drake horns
        c.rect(14, 6 + bob, 5, 11, P['gold_hi']); c.rect(12, 4 + bob, 4, 5, P['ivory'])
        c.rect(45, 6 + bob, 5, 11, P['gold_mid']); c.rect(48, 4 + bob, 4, 5, P['gold_hi'])
        # Fierce eyes + roaring fire-breath maw
        draw_eyes(c, 23, 37, 19 + bob, tele, f, 'pbullet_mid', 4)
        c.rect(22, 26 + bob, 20, 9 if tele else 5, ink)
        c.rect(24, 27 + bob, 16, 7 if tele else 3, P['ember_org'])
        if tele:
            c.rect(26, 28 + bob, 12, 5, P['pbullet_mid'])
            c.rect(29, 29 + bob, 6, 3, P['pure_white'])
        c.add_outline(ink)

    elif bid == 'lich':
        # Crowned undead sorcerer with jawless skull, violet cloak & floating phylactery
        c.ellipse(32, 42 + bob, 16, 16, P['plum_deep'])
        c.rect(20, 30 + bob, 24, 24, P['plum_dark'])
        c.rect(22, 32 + bob, 10, 20, P['plum_mid'])
        c.rect(29, 30 + bob, 6, 24, P['gold_mid'])
        # Skull head + spiked lich crown
        c.ellipse(32, 20 + bob, 10, 10, P['pale_ash'])
        c.rect(27, 26 + bob, 10, 5, P['bone_gray'])
        c.rect(22, 7 + bob, 20, 5, P['gold_mid'])
        for sx in (22, 28, 34, 40):
            c.rect(sx, 4 + bob, 2, 4, P['gold_hi'])
        draw_eyes(c, 25, 35, 18 + bob, tele, f, 'plum_peak', 4)
        # Floating violet phylactery gem on right & rib-staff on left
        c.rect(10, 14 + bob, 3, 40, P['bone_gray'])
        c.rect(8, 10 + bob, 7, 7, P['plum_hi'])
        c.ellipse(52, 26 - bob * 2, 6, 8, P['ebullet_mid'] if tele else P['plum_hi'])
        c.rect(50, 24 - bob * 2, 4, 4, P['pure_white'] if tele else P['ivory'])
        c.add_outline(ink)

    elif bid == 'serpent':
        # Coiled emerald-scaled cobra/basilisk hood with forked crimson tongue & fangs
        # Thick coiled body base
        c.ellipse(32, 48 + bob, 24, 10, P['moss_dark'])
        c.ellipse(32, 44 + bob, 20, 8, P['moss_mid'])
        c.ellipse(28, 42 + bob, 14, 5, P['moss_hi'])
        # Flared cobra hood
        c.ellipse(32, 25 + bob, 21, 15, P['moss_mid'])
        c.ellipse(32, 25 + bob, 15, 12, P['gold_mid'])  # hooded pattern
        c.ellipse(32, 24 + bob, 10, 11, P['moss_hi'])
        # Fanged viper eyes + tongue
        draw_eyes(c, 24, 36, 19 + bob, tele, f, 'pbullet_mid', 4)
        c.rect(25, 27 + bob, 14, 6 if tele else 4, ink)
        c.rect(26, 27 + bob, 2, 4, P['ivory']); c.rect(36, 27 + bob, 2, 4, P['ivory'])
        # Forked crimson tongue
        c.rect(31, 32 + bob, 2, 7, P['ebullet_mid'] if tele else P['ember_red'])
        c.rect(29, 38 + bob, 2, 2, P['ember_red']); c.rect(33, 38 + bob, 2, 2, P['ember_red'])
        c.add_outline(P['moss_deep'])

    elif bid == 'spider':
        # 8-legged plum-obsidian broodmother with 6 glowing magenta eyes & swollen sac
        # 8 articulated spider legs (4 left, 4 right)
        for i, ly in enumerate((20, 29, 38, 47)):
            kick = (2 if (i + f) % 2 == 0 else -2)
            c.rect(4, ly + kick, 14, 3, P['plum_dark']); c.rect(4, ly + kick, 3, 7, P['plum_deep'])
            c.rect(46, ly - kick, 14, 3, P['plum_dark']); c.rect(57, ly - kick, 3, 7, P['plum_deep'])
        # Swollen brood abdomen behind
        c.ellipse(32, 24 + bob, 18, 14, P['plum_deep'])
        c.ellipse(29, 21 + bob, 13, 10, P['plum_dark'])
        c.ellipse(32, 22 + bob, 6, 5, P['plum_hi'])
        # Cephalothorax + 6 glowing eyes + fangs
        c.ellipse(32, 39 + bob, 14, 11, P['plum_mid'])
        c.ellipse(29, 36 + bob, 9, 7, P['plum_hi'])
        ec = P['pure_white'] if (tele and f == 1) else P['ebullet_mid']
        for ex, ey in ((23, 37), (27, 35), (31, 34), (35, 35), (39, 37), (31, 38)):
            c.rect(ex, ey + bob, 2, 2, ec)
        c.rect(26, 46 + bob, 3, 5, P['ivory']); c.rect(35, 46 + bob, 3, 5, P['ivory'])
        c.add_outline(ink)

    elif bid == 'phantom':
        # Weeping pale-ash spectral monarch with ragged floating shroud & spectral chains
        c.ellipse(32, 26 + bob, 16, 16, P['ash_light'])
        c.ellipse(29, 23 + bob, 12, 12, P['pale_ash'])
        # Ragged floating hem tendrils
        for tx, th in ((16, 16), (22, 22), (29, 25), (36, 21), (43, 15)):
            dy = (2 if (tx + f) % 2 == 0 else 0)
            c.rect(tx, 34 + bob, 6, th + dy, P['bone_gray'] if tx < 34 else P['ash_light'])
        # Cracked silver crown
        c.rect(22, 8 + bob, 20, 4, P['steel_peak'])
        c.rect(24, 5 + bob, 3, 4, P['ivory']); c.rect(31, 4 + bob, 3, 5, P['ivory']); c.rect(38, 5 + bob, 3, 4, P['steel_peak'])
        # Weeping hollow eyes & wailing mouth
        for ex in (23, 35):
            c.rect(ex, 22 + bob, 5, 8, ink)
            c.rect(ex + 1, 24 + bob, 3, 3, P['ebullet_mid'] if tele else P['frost_peak'])
        c.ellipse(32, 34 + bob, 5 if tele else 3, 6 if tele else 4, ink)
        if tele:
            c.ellipse(32, 34 + bob, 3, 4, P['ebullet_mid'])
        c.add_outline(ink)

    elif bid == 'titan':
        # Colossal frost-steel armored giant with twin shoulder pylons & blazing cyan reactor
        # Massive shoulder pylons
        c.rect(6, 10 + bob, 14, 24, P['slate_hi']); c.rect(8, 12 + bob, 6, 18, P['steel_peak'])
        c.rect(44, 10 + bob, 14, 24, P['slate_dark']); c.rect(46, 12 + bob, 6, 18, P['slate_mid'])
        # Hulking armored chest
        c.rect(14, 18 + bob, 36, 36, P['slate_mid'])
        c.rect(18, 20 + bob, 16, 32, P['slate_hi'])
        # Small domed titan head nested between pylons
        c.rect(24, 8 + bob, 16, 13, P['steel_peak'])
        c.rect(26, 13 + bob, 12, 4, ink)
        c.rect(28, 14 + bob, 8, 2, P['ebullet_mid'] if tele else P['frost_peak'])
        # Massive glowing chest arc-reactor
        c.ellipse(32, 36 + bob, 10, 10, ink)
        c.ellipse(32, 36 + bob, 8, 8, P['ebullet_mid'] if tele else P['cyan_hi'])
        c.ellipse(32, 36 + bob, 4, 4, P['pure_white'] if tele else P['frost_peak'])
        c.add_outline(ink)

    elif bid == 'warden':
        # Iron-barred dungeon jailer with roaring furnace-cage torso & giant keyring
        c.rect(14, 18 + bob, 36, 36, P['ash_mid'])
        c.rect(16, 20 + bob, 14, 32, P['ash_light'])
        # Domed iron jailer hood
        c.ellipse(32, 16 + bob, 13, 10, P['ash_mid'])
        c.rect(24, 14 + bob, 16, 4, ink)
        c.rect(26, 15 + bob, 12, 2, P['ebullet_mid'] if tele else P['signal_red'])
        # Iron-barred furnace cage in belly
        c.rect(20, 28 + bob, 24, 20, ink)
        c.rect(22, 30 + bob, 20, 16, P['ember_red'] if not tele else P['ebullet_mid'])
        c.rect(25, 33 + bob, 14, 10, P['pbullet_mid'] if not tele else P['pure_white'])
        for bx in (24, 30, 36, 42):
            c.rect(bx, 28 + bob, 2, 20, P['ash_light'])
        # Giant golden jailer key on right hip
        c.ellipse(53, 30 + bob, 5, 5, P['gold_hi']); c.ellipse(53, 30 + bob, 2, 2, ink)
        c.rect(52, 35 + bob, 3, 14, P['gold_mid'])
        c.rect(55, 42 + bob, 4, 2, P['gold_hi']); c.rect(55, 46 + bob, 4, 2, P['gold_hi'])
        c.add_outline(ink)

    elif bid == 'chimera':
        # Three-headed mythical beast: gold lion left, horned goat center, emerald serpent right
        c.ellipse(32, 42 + bob, 21, 14, P['earth_warm'])
        c.ellipse(28, 40 + bob, 14, 10, P['earth_hi'])
        # Left head: Golden Lion
        c.ellipse(16, 26 + bob, 10, 10, P['gold_mid'])
        c.ellipse(16, 26 + bob, 6, 6, P['gold_hi'])
        draw_eyes(c, 12, 18, 24 + bob, tele, f, 'ember_red', 3)
        # Center head: Horned Goat
        c.ellipse(32, 20 + bob, 9, 10, P['bone_gray'])
        c.rect(24, 8 + bob, 3, 8, P['ash_light']); c.rect(37, 8 + bob, 3, 8, P['ash_mid'])
        draw_eyes(c, 27, 34, 18 + bob, tele, f, 'pbullet_mid', 3)
        # Right head: Venom Serpent
        c.ellipse(48, 26 + bob, 9, 9, P['moss_mid'])
        c.ellipse(47, 25 + bob, 6, 6, P['moss_hi'])
        draw_eyes(c, 44, 50, 24 + bob, tele, f, 'venom_glow', 3)
        c.add_outline(ink)

    elif bid == 'mechboss':
        # Hulking twin-turret cybernetic war-walker with cyan cockpit & missile racks
        # Legs / walker treads
        c.rect(12, 48, 12, 10, P['slate_dark']); c.rect(40, 48, 12, 10, P['slate_dark'])
        # Missile pods top-left & top-right
        for sx in (6, 46):
            c.rect(sx, 10 + bob, 12, 14, P['slate_mid'])
            for mx in (sx + 2, sx + 7):
                for my in (12, 18):
                    c.rect(mx, my + bob, 3, 3, P['ebullet_mid'] if tele else P['ember_red'])
        # Wide boxy armored chassis
        c.rect(14, 16 + bob, 36, 32, P['slate_mid'])
        c.rect(16, 18 + bob, 16, 28, P['slate_hi'])
        # Glowing cyan cockpit canopy
        c.rect(20, 20 + bob, 24, 12, ink)
        c.rect(22, 22 + bob, 20, 8, P['ebullet_mid'] if tele else P['cyan_hi'])
        c.rect(24, 23 + bob, 12, 3, P['pure_white'] if tele else P['frost_peak'])
        # Front gatling vent
        c.rect(24, 36 + bob, 16, 8, P['ash_dark'])
        for vx in range(26, 39, 3):
            c.rect(vx, 38 + bob, 2, 4, P['gold_hi'])
        c.add_outline(ink)

    elif bid == 'omega':
        # Final God-Construct: radiant starburst halo, interlocking golden rings & omniscient eye
        # 8 radiant starburst spikes
        for ang in range(0, 360, 45):
            rad = math.radians(ang + (10 if f == 1 else 0))
            for step in range(14, 29, 2):
                px = int(32 + math.cos(rad) * step)
                py = int(32 + math.sin(rad) * step)
                c.rect(px - 1, py - 1, 3, 3, P['ivory'] if step > 22 else P['gold_hi'])
        # Interlocking halo rings
        for ang in range(0, 360, 8):
            rad = math.radians(ang)
            c.rect(int(32 + math.cos(rad) * 20) - 1, int(32 + math.sin(rad) * 20) - 1, 3, 3, P['gold_mid'])
        # Ivory celestial core + omniscient eye
        c.ellipse(32, 32 + bob, 15, 15, P['pale_ash'])
        c.ellipse(30, 30 + bob, 12, 12, P['ivory'])
        c.ellipse(32, 32 + bob, 9, 6, ink)
        c.ellipse(32, 32 + bob, 6, 4, P['ebullet_mid'] if tele else P['gold_hi'])
        c.rect(31, 29 + bob, 2, 6, P['pure_white'] if tele else P['crim_mid'])
        c.add_outline(ink)

    elif bid == 'hydra':
        # Three-necked emerald swamp hydra with snapping fanged jaws & dorsal frills
        c.ellipse(32, 46 + bob, 22, 12, P['moss_dark'])
        c.ellipse(30, 44 + bob, 16, 9, P['moss_mid'])
        # 3 distinct snaking necks & heads!
        heads = [(14, 24 + (bob * 2)), (32, 14 - bob), (50, 24 + (bob * 2))]
        for hx, hy in heads:
            # Neck
            for t in range(10):
                nx = int(hx + (32 - hx) * (t / 10.0))
                ny = int(hy + (44 - hy) * (t / 10.0))
                c.ellipse(nx, ny, 4.5, 4.5, P['moss_mid'])
            # Head + frill + glowing eye + jaw
            c.ellipse(hx, hy, 8, 7, P['moss_hi'])
            c.rect(hx - 4, hy - 8, 8, 3, P['venom_glow'])
            c.rect(hx - 3, hy - 2, 3, 3, ink); c.set(hx - 2, hy - 1, P['ebullet_mid'] if tele else P['pbullet_mid'])
            c.rect(hx + 1, hy - 2, 3, 3, ink); c.set(hx + 2, hy - 1, P['ebullet_mid'] if tele else P['pbullet_mid'])
            c.rect(hx - 4, hy + 2, 8, 4 if tele else 2, ink)
            c.rect(hx - 3, hy + 2, 2, 2, P['ivory']); c.rect(hx + 1, hy + 2, 2, 2, P['ivory'])
        c.add_outline(P['moss_deep'])

    elif bid == 'necro':
        # Horned bone-cathedral ritualist flanked by two orbiting skulls & soul-lantern
        c.rect(20, 26 + bob, 24, 30, P['plum_deep'])
        c.rect(22, 28 + bob, 10, 26, P['plum_dark'])
        c.rect(29, 26 + bob, 6, 28, P['plum_hi'])
        # Tall horned cathedral mitre
        c.rect(22, 10 + bob, 20, 16, P['plum_dark'])
        c.rect(25, 5 + bob, 14, 7, P['plum_mid'])
        c.rect(18, 6 + bob, 4, 10, P['bone_gray']); c.rect(42, 6 + bob, 4, 10, P['bone_gray'])
        draw_eyes(c, 25, 35, 17 + bob, tele, f, 'plum_peak', 4)
        # Two orbiting floating skulls left & right
        for sx, sy in ((10, 28 - bob * 2), (54, 28 + bob * 2)):
            c.ellipse(sx, sy, 6, 6, P['pale_ash'])
            c.rect(sx - 3, sy - 1, 2, 2, ink); c.rect(sx + 1, sy - 1, 2, 2, ink)
            if tele:
                c.set(sx - 2, sy, P['ebullet_mid']); c.set(sx + 2, sy, P['ebullet_mid'])
        c.add_outline(ink)

    elif bid == 'kraken':
        # Bulbous abyssal-cyan sea horror with 6 curling tentacles & gleaming amber eyes
        # 6 curling tentacles spreading along bottom & sides
        for i, tx in enumerate((8, 16, 25, 39, 48, 56)):
            wiggle = 3 if (i + f) % 2 == 0 else -3
            c.rect(tx - 3, 34, 6, 20, P['cyan_dark'])
            c.rect(tx - 3 + wiggle, 48, 6, 8, P['cyan_mid'])
            c.set(tx - 1, 42, P['frost_peak']); c.set(tx - 1, 48, P['frost_peak'])
        # Huge domed squid mantle
        c.ellipse(32, 24 + bob, 18, 16, P['cyan_mid'])
        c.ellipse(27, 20 + bob, 12, 10, P['cyan_hi'])
        c.rect(22, 13 + bob, 8, 3, P['frost_peak'])
        # Huge glowing amber kraken eyes & beak
        draw_eyes(c, 20, 38, 25 + bob, tele, f, 'pbullet_mid', 6)
        c.ellipse(32, 36 + bob, 5, 4, ink)
        c.rect(30, 34 + bob, 4, 4, P['ebullet_mid'] if tele else P['gold_hi'])
        c.add_outline(P['cyan_deep'])

    elif bid == 'forge':
        # Living iron-brick crucible furnace with roaring magma maw & twin chimneys
        # Twin smokestacks top
        c.rect(14, 6 + bob, 9, 14, P['ash_mid']); c.rect(15, 4 + bob, 7, 3, P['ember_org'])
        c.rect(41, 6 + bob, 9, 14, P['ash_dark']); c.rect(42, 4 + bob, 7, 3, P['ember_org'])
        # Riveted furnace body
        c.rect(10, 18 + bob, 44, 38, P['ash_mid'])
        c.rect(12, 20 + bob, 20, 34, P['ash_light'])
        c.rect(10, 18 + bob, 44, 4, P['earth_hi'])
        # Glowing forge eyes
        draw_eyes(c, 19, 39, 25 + bob, tele, f, 'pbullet_mid', 5)
        # Roaring arched magma furnace mouth
        c.rect(18, 35 + bob, 28, 17, ink)
        c.rect(20, 37 + bob, 24, 13, P['ember_red'] if not tele else P['ebullet_mid'])
        c.rect(22, 40 + bob, 20, 9, P['ember_org'] if not tele else P['pbullet_mid'])
        c.rect(25, 43 + bob, 14, 5, P['ivory'] if not tele else P['pure_white'])
        c.add_outline(ink)

    elif bid == 'reaper':
        # Crimson-hooded grim reaper sweeping a massive curved pale-steel crescent scythe
        # Massive curved crescent scythe arc behind & right
        c.rect(46, 8 + bob, 4, 48, P['earth_mid'])  # scythe haft
        for sx in range(18, 52):
            curve_y = 8 + int(((sx - 34) ** 2) * 0.025) + bob
            c.rect(sx, curve_y, 3, 5, P['steel_peak'] if sx < 44 else P['ivory'])
            c.rect(sx, curve_y + 4, 3, 2, P['slate_mid'])
        # Flowing crimson-black tattered robe
        c.ellipse(28, 42 + bob, 16, 16, P['crim_deep'])
        c.ellipse(26, 40 + bob, 12, 13, P['crim_dark'])
        c.rect(18, 32 + bob, 10, 22, P['crim_mid'])
        # Deep crimson cowl + burning eyes inside darkness
        c.ellipse(28, 22 + bob, 12, 11, P['crim_mid'])
        c.ellipse(28, 23 + bob, 8, 8, ink)
        draw_eyes(c, 22, 30, 21 + bob, tele, f, 'signal_red', 4)
        c.add_outline(ink)

    return c


def build_boss_death_frames():
    """Dramatic 8-frame 64x64 boss explosion / disintegration sequence (shared by all 26 bosses)."""
    frames = []
    for f in range(8):
        c = Canvas(64, 64)
        if f == 0:
            # Blinding white-gold implosion core
            c.ellipse(32, 32, 22, 22, P['gold_hi'])
            c.ellipse(32, 32, 14, 14, P['ivory'])
            c.ellipse(32, 32, 7, 7, P['pure_white'])
        elif f == 1:
            # Starburst shockwave + magenta/ember rays
            for ang in range(0, 360, 30):
                rad = math.radians(ang)
                for st in range(6, 28, 2):
                    px = int(32 + math.cos(rad) * st)
                    py = int(32 + math.sin(rad) * st)
                    c.rect(px - 1, py - 1, 3, 3, P['ivory'] if st < 16 else P['ember_org'])
            c.ellipse(32, 32, 15, 15, P['pure_white'])
        elif f == 2:
            # Expanding fiery shockwave ring + secondary pops
            for y in range(64):
                for x in range(64):
                    d = math.hypot(x - 32, y - 32)
                    if 13 <= d <= 24:
                        c.set(x, y, P['pbullet_mid'] if d < 18 else P['ember_red'])
            for ox, oy in ((18, 20), (46, 22), (20, 44), (44, 46)):
                c.ellipse(ox, oy, 7, 7, P['ember_org'])
                c.ellipse(ox, oy, 4, 4, P['ivory'])
        elif f == 3:
            # Wide crimson-ember ring + flying stone/bone chunks
            for y in range(64):
                for x in range(64):
                    d = math.hypot(x - 32, y - 32)
                    if 19 <= d <= 27:
                        c.set(x, y, P['ember_org'] if d < 23 else P['crim_mid'])
            for ang in range(0, 360, 45):
                rad = math.radians(ang + 15)
                px = int(32 + math.cos(rad) * 16)
                py = int(32 + math.sin(rad) * 16)
                c.rect(px - 2, py - 2, 5, 5, P['bone_gray'])
        elif f == 4:
            # Fractured smoke clouds & glowing cinders
            for ang in range(0, 360, 45):
                rad = math.radians(ang)
                px = int(32 + math.cos(rad) * 21)
                py = int(32 + math.sin(rad) * 21)
                c.ellipse(px, py, 5, 5, P['ash_light'] if ang % 90 == 0 else P['ember_red'])
            c.ellipse(32, 32, 9, 9, P['ash_mid'])
        elif f == 5:
            # Dispersing ash plumes
            for ang in range(0, 360, 60):
                rad = math.radians(ang + 20)
                px = int(32 + math.cos(rad) * 23)
                py = int(32 + math.sin(rad) * 23)
                c.ellipse(px, py, 4, 4, P['ash_mid'])
                c.rect(px - 1, py - 1, 2, 2, P['ember_org'])
        elif f == 6:
            # Drifting ember sparks
            for i in range(8):
                ang = i * (math.pi / 4)
                px = int(32 + math.cos(ang) * 24)
                py = int(32 + math.sin(ang) * 20) + 4
                c.rect(px - 1, py - 1, 3, 2, P['ash_light'] if i % 2 else P['ember_org'])
        else:
            # Final settling ash dust
            for px in (18, 28, 36, 44):
                c.rect(px, 46, 3, 2, P['ash_mid'])
        c.add_outline(P['ink'])
        frames.append(c)
    return frames


def main():
    os.makedirs(OUT_BOSS_DIR, exist_ok=True)
    count = 0
    for bid in BOSS_IDS:
        id0 = draw_boss(bid, tele=False, f=0)
        id1 = draw_boss(bid, tele=False, f=1)
        tl0 = draw_boss(bid, tele=True, f=0)
        tl1 = draw_boss(bid, tele=True, f=1)
        icon = p1.build_boss_slime_icon() if bid == 'slime' else make_icon_from_boss(id0)

        id0.save_png(os.path.join(OUT_BOSS_DIR, f'boss_{bid}_idle_00.png'))
        id1.save_png(os.path.join(OUT_BOSS_DIR, f'boss_{bid}_idle_01.png'))
        tl0.save_png(os.path.join(OUT_BOSS_DIR, f'boss_{bid}_telegraph_00.png'))
        tl1.save_png(os.path.join(OUT_BOSS_DIR, f'boss_{bid}_telegraph_01.png'))
        icon.save_png(os.path.join(OUT_BOSS_DIR, f'boss_{bid}_icon_00.png'))
        count += 5

    for i, df in enumerate(build_boss_death_frames()):
        df.save_png(os.path.join(OUT_BOSS_DIR, f'boss_death_0{i}.png'))
        count += 1

    print(f'Generated all {len(BOSS_IDS)} bosses + 26 icons + 8-frame boss death ({count} PNGs in art/source/bosses/)')


if __name__ == '__main__':
    main()
