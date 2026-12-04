"""Phase 4 Enemy Generator for Crown of Ashes.
Generates all 7 standard enemy families (normal, fast, tank, shooter, bomber, healer, shield)
plus boss-spawned minions (mini) and the floating Elite Crown overlay.
Each family gets:
  - idle (4f): walk / scuttle / hover cycle
  - telegraph (3f): clear pre-attack windup (bright glow, jaws/fuse/orb/shield)
  - hurt (1f): recoil stagger pose
  - death (5f): pixel disintegration (flash -> fracture -> crumble -> embers -> ash)
Strictly obeys the 48-color master palette, 1px hard outlines, and top-left lighting.
"""
import math
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.dirname(__file__))

from pixlib import Canvas, load_palette

PAL_JSON = os.path.join(ROOT, 'art', 'palette', 'palette.json')
_PAL_DATA, P, _PAL_ORD = load_palette(PAL_JSON)

OUT_ENEMY_DIR = os.path.join(ROOT, 'art', 'source', 'enemies')


def make_death_frames(base_img, accent_col, ash_col='ash_light'):
    """Generate a crisp 5-frame pixel-art crumble/disintegration sequence from a base sprite."""
    w, h = base_img.w, base_img.h
    cx, cy = w / 2.0, h / 2.0
    frames = []

    # Frame 0: Bright impact flash (ivory + accent highlight inside silhouette)
    f0 = Canvas(w, h)
    for y in range(h):
        for x in range(w):
            rgba = base_img.get(x, y)
            if rgba[3] == 0:
                continue
            if rgba == P['ink']:
                f0.set(x, y, P['ink'])
            else:
                f0.set(x, y, P['ivory'] if (x + y) % 2 == 0 else P[accent_col])
    frames.append(f0)

    # Frame 1: Fracture & split outward by 1px with bright core cracks
    f1 = Canvas(w, h)
    for y in range(h):
        for x in range(w):
            rgba = base_img.get(x, y)
            if rgba[3] == 0:
                continue
            dx = -1 if x < cx - 2 else (1 if x > cx + 2 else 0)
            dy = -1 if y < cy - 2 else (1 if y > cy + 2 else 0)
            # Carve jagged crack lines through center
            if abs(x - cx) < 1.2 and (y % 2 == 0):
                continue
            if abs(y - cy) < 1.2 and (x % 2 == 1):
                continue
            col = P[accent_col] if ((x * 3 + y * 5) % 5 == 0 and rgba != P['ink']) else rgba
            f1.set(x + dx, y + dy, col)
    f1.add_outline(P['ink'])
    frames.append(f1)

    # Frame 2: Chunky 2x2 debris flying outward & glowing embers
    f2 = Canvas(w, h)
    for y in range(1, h - 1, 2):
        for x in range(1, w - 1, 2):
            rgba = base_img.get(x, y)
            if rgba[3] == 0 or rgba == P['ink']:
                continue
            if ((x * 7 + y * 11) % 3) != 0:
                continue
            ox = int(round((x - cx) * 0.25))
            oy = int(round((y - cy) * 0.25)) - 1
            col = P[accent_col] if ((x + y) % 4 == 0) else P[ash_col]
            f2.rect(x + ox, y + oy, 2, 2, col)
    f2.add_outline(P['ink'])
    frames.append(f2)

    # Frame 3: Falling ash & fading ember cinders
    f3 = Canvas(w, h)
    for i in range(6):
        ang = (i / 6.0) * math.pi * 2 + 0.4
        dist = min(w, h) * 0.30
        px = int(cx + math.cos(ang) * dist)
        py = int(cy + math.sin(ang) * dist) + 1
        col = P[accent_col] if i % 2 == 0 else P['ash_mid']
        f3.rect(px, py, 2, 2, col)
    f3.add_outline(P['ink'])
    frames.append(f3)

    # Frame 4: Settling soot specks on ground
    f4 = Canvas(w, h)
    gy = h - 4
    for px in (int(cx) - 4, int(cx) - 1, int(cx) + 3):
        f4.rect(px, gy, 2, 1, P['ash_mid'])
    f4.add_outline(P['ink'])
    frames.append(f4)

    return frames


def make_hurt_frame(base_img, rim_col='ivory'):
    """Shift sprite 1px back and add bright top-left hurt glint."""
    c = Canvas(base_img.w, base_img.h)
    c.blit(base_img, -1, -1)
    # Bright top-left hit glint on interior pixels
    for y in range(2, min(base_img.h - 2, base_img.h // 2 + 1)):
        for x in range(2, min(base_img.w - 2, base_img.w // 2 + 2)):
            px = c.get(x, y)
            if px[3] > 0 and px != P['ink']:
                if (x + y) % 2 == 0:
                    c.set(x, y, P[rim_col])
    return c


# ═══════════════════════════════════════════════════════════════════════
# 1. NORMAL — ASH CRAWLER (20x20): Horned earthen cave-crawler
# ═══════════════════════════════════════════════════════════════════════
def draw_normal(mode='idle', f=0):
    c = Canvas(20, 20)
    bob = 1 if (mode == 'idle' and f in (1, 3)) else 0
    leg_l = -1 if (mode == 'idle' and f == 0) else (1 if (mode == 'idle' and f == 2) else 0)
    leg_r = -leg_l
    tele = (mode == 'telegraph')
    cy = 9 + bob - (1 if tele and f >= 1 else 0)

    # Jagged horn-nubs
    c.rect(4, cy - 7, 2, 3, P['earth_hi'])
    c.rect(14, cy - 7, 2, 3, P['earth_warm'])
    # Craggy body
    c.ellipse(10, cy, 7.2, 5.5 + (0.6 if tele and f == 2 else 0), P['earth_mid'])
    c.ellipse(8.5, cy - 1.5, 5, 3.5, P['earth_warm'])
    c.rect(6, cy - 4, 4, 2, P['earth_hi'])
    c.ellipse(12.5, cy + 2, 4, 3, P['earth_dark'])
    # Splayed clawed legs
    c.rect(4 + leg_l, 15, 3, 2, P['earth_dark'])
    c.rect(13 + leg_r, 15, 3, 2, P['earth_deep'])
    # Glowing eyes
    eye_c = P['ebullet_mid'] if (tele and f == 2) else (P['pbullet_mid'] if tele else P['ember_org'])
    eye_hi = P['pure_white'] if (tele and f == 2) else P['ivory']
    for ex in (6, 12):
        c.rect(ex, cy - 2, 2, 2, P['ink'])
        c.set(ex, cy - 1, eye_c)
        c.set(ex, cy - 2, eye_hi)
    # Maw (opens blazing wide on telegraph!)
    if tele:
        mh = 2 + f
        c.rect(7, cy + 1, 6, mh, P['ink'])
        c.rect(8, cy + 2, 4, max(1, mh - 2), P['ember_red'] if f == 0 else P['ember_org'])
        if f == 2:
            c.rect(9, cy + 2, 2, 1, P['ivory'])
    else:
        c.rect(8, cy + 2, 4, 1, P['ink'])
    c.add_outline(P['ink'])
    return c


# ═══════════════════════════════════════════════════════════════════════
# 2. FAST — CINDER MITE (16x16): Low darting 6-legged plum/ember wedge
# ═══════════════════════════════════════════════════════════════════════
def draw_fast(mode='idle', f=0):
    c = Canvas(16, 16)
    tele = (mode == 'telegraph')
    cy = 8 + (1 if mode == 'idle' and f % 2 == 1 else 0)
    shift = 1 if (tele and f == 2) else 0

    # Swept antennae
    c.rect(3, cy - 5, 2, 2, P['plum_peak'])
    c.rect(11, cy - 5, 2, 2, P['plum_hi'])
    # Compact wedge carapace
    c.ellipse(8 + shift, cy, 5.2, 3.6, P['plum_mid'])
    c.ellipse(6.5 + shift, cy - 1, 3.2, 2.0, P['plum_hi'])
    c.rect(5 + shift, cy - 2, 3, 1, P['plum_peak'])
    c.rect(10 + shift, cy, 3, 3, P['plum_dark'])
    # Scuttling insect legs (6 alternating spikes)
    o = 1 if f % 2 == 0 else 0
    for lx in (3, 7, 11):
        c.rect(lx, cy + 3 + ((lx + o) % 2), 2, 2, P['plum_deep'])
    # Blazing eyes + snapping mandibles on telegraph
    e_col = P['ebullet_mid'] if (tele and f >= 1) else P['ember_org']
    c.rect(5 + shift, cy - 1, 2, 2, P['ink']); c.set(5 + shift, cy - 1, e_col)
    c.rect(9 + shift, cy - 1, 2, 2, P['ink']); c.set(9 + shift, cy - 1, e_col)
    if tele:
        c.rect(6 + shift, cy + 1, 4, 2, P['ivory'] if f == 2 else P['pbullet_mid'])
    c.add_outline(P['ink'])
    return c


# ═══════════════════════════════════════════════════════════════════════
# 3. TANK — SLAG BRUTE (24x24): Horned iron-slate furnace juggernaut
# ═══════════════════════════════════════════════════════════════════════
def draw_tank(mode='idle', f=0):
    c = Canvas(24, 24)
    tele = (mode == 'telegraph')
    bob = 1 if (mode == 'idle' and f in (1, 3)) else 0
    leg_l = -1 if (mode == 'idle' and f == 0) else (1 if (mode == 'idle' and f == 2) else 0)
    leg_r = -leg_l
    cy = 11 + bob - (1 if tele and f == 2 else 0)

    # Heavy curved horns
    c.rect(3, cy - 8, 3, 4, P['steel_peak'])
    c.rect(4, cy - 6, 3, 3, P['slate_hi'])
    c.rect(18, cy - 8, 3, 4, P['slate_mid'])
    c.rect(17, cy - 6, 3, 3, P['slate_dark'])
    # Hulking iron body
    c.ellipse(12, cy, 8.8, 7.2, P['slate_dark'])
    c.ellipse(9.5, cy - 2, 6, 4.5, P['slate_mid'])
    c.rect(6, cy - 5, 5, 2, P['slate_hi'])
    c.rect(7, cy - 6, 3, 1, P['steel_peak'])
    c.ellipse(15, cy + 2, 5, 4, P['slate_deep'])
    # Stomping legs
    c.rect(5 + leg_l, 18, 4, 3, P['slate_dark'])
    c.rect(15 + leg_r, 18, 4, 3, P['slate_deep'])
    # Visor slit + glowing slag-furnace chest grate
    glow_mid = P['pbullet_mid'] if tele else P['ember_org']
    glow_core = P['pure_white'] if (tele and f == 2) else P['ivory']
    c.rect(8, cy - 4, 8, 3, P['ink'])
    c.rect(9, cy - 3, 6, 1, glow_mid)
    c.rect(10, cy - 3, 3, 1, glow_core)
    # Chest furnace belly (flares wide on telegraph!)
    fw = 6 + (2 if tele and f >= 1 else 0)
    fx = 12 - fw // 2
    c.rect(fx - 1, cy + 1, fw + 2, 4, P['ink'])
    c.rect(fx, cy + 2, fw, 2, P['ember_red'] if not tele else glow_mid)
    c.rect(fx + 1, cy + 2, max(2, fw - 2), 1, glow_core)
    c.add_outline(P['ink'])
    return c


# ═══════════════════════════════════════════════════════════════════════
# 4. SHOOTER — EMBER SPITTER (20x20): Pointed hooded cultist imp
# ═══════════════════════════════════════════════════════════════════════
def draw_shooter(mode='idle', f=0):
    c = Canvas(20, 20)
    tele = (mode == 'telegraph')
    bob = 1 if (mode == 'idle' and f in (1, 3)) else 0
    cy = 10 + bob

    # Pointed cultist hood
    for row in range(6):
        hw = 1 + row
        c.rect(10 - hw, cy - 8 + row, hw * 2, 1, P['plum_mid'])
        c.rect(10 - hw, cy - 8 + row, max(1, hw), 1, P['plum_hi'])
    c.set(9, cy - 7, P['plum_peak'])
    # Hood shadow face & robed body
    c.rect(6, cy - 2, 8, 5, P['ink'])
    c.rect(5, cy + 3, 10, 4, P['plum_dark'])
    c.rect(6, cy + 3, 4, 3, P['plum_mid'])
    # Feet
    off = 1 if (mode == 'idle' and f == 2) else 0
    c.rect(6 - off, 16, 3, 2, P['plum_deep'])
    c.rect(11 + off, 16, 3, 2, P['plum_deep'])
    # Venom eyes
    c.set(7, cy - 1, P['venom_glow'])
    c.set(12, cy - 1, P['venom_glow'])
    # Telegraph: bright RESERVED MAGENTA energy orb charging in open maw!
    if tele:
        r = 1.6 + f * 0.65
        c.ellipse(10, cy + 1.5, r + 0.8, r + 0.8, P['ebullet_rim'])
        c.ellipse(10, cy + 1.5, r, r, P['ebullet_mid'])
        c.rect(9, cy + 1, 2, 2, P['pure_white'] if f == 2 else P['ebullet_core'])
    c.add_outline(P['ink'])
    return c


# ═══════════════════════════════════════════════════════════════════════
# 5. BOMBER — PYRE LOBBER (20x20): Swollen bomb-belly gremlin + sparking fuse
# ═══════════════════════════════════════════════════════════════════════
def draw_bomber(mode='idle', f=0):
    c = Canvas(20, 20)
    tele = (mode == 'telegraph')
    bob = 1 if (mode == 'idle' and f in (1, 3)) else 0
    swell = 0.7 if (tele and f == 2) else (0.3 if tele else 0)
    cy = 11 + bob

    # Fuse stem & live sparks at top!
    c.rect(9, cy - 8, 2, 3, P['earth_hi'])
    spark_col = P['pure_white'] if (tele and f == 2) else (P['ebullet_mid'] if tele else P['pbullet_mid'])
    c.rect(9 + (f % 2), cy - 10, 2, 2, spark_col)
    if tele:
        c.set(7, cy - 9, P['ember_org'])
        c.set(12, cy - 9, P['pbullet_mid'])
    # Swollen bomb torso
    c.ellipse(10, cy, 6.4 + swell, 5.4 + swell, P['crim_mid'])
    c.ellipse(8.5, cy - 1.5, 4.4 + swell * 0.5, 3.5 + swell * 0.5, P['ember_red'])
    # Glowing volatile core belly
    core_col = P['ivory'] if (tele and f == 2) else (P['pbullet_mid'] if tele else P['ember_org'])
    c.ellipse(10, cy + 1, 3.0 + swell, 2.2 + swell, core_col)
    if tele and f >= 1:
        c.rect(9, cy, 2, 2, P['pure_white'])
    # Stubby legs
    leg = 1 if (mode == 'idle' and f == 0) else 0
    c.rect(6 - leg, 16, 3, 2, P['crim_deep'])
    c.rect(11 + leg, 16, 3, 2, P['crim_deep'])
    # Manic squinting eyes
    c.rect(6, cy - 3, 3, 2, P['ink']); c.set(7, cy - 3, P['pbullet_mid'])
    c.rect(11, cy - 3, 3, 2, P['ink']); c.set(12, cy - 3, P['pbullet_mid'])
    c.add_outline(P['ink'])
    return c


# ═══════════════════════════════════════════════════════════════════════
# 6. HEALER — ASH ACOLYTE (20x20): Floating emerald-censer lantern priest
# ═══════════════════════════════════════════════════════════════════════
def draw_healer(mode='idle', f=0):
    c = Canvas(20, 20)
    tele = (mode == 'telegraph')
    hover = -1 if (f in (1, 2)) else 0
    cy = 10 + hover

    # Tall hooded acolyte robe (floats above floor!)
    c.ellipse(9, cy - 4, 4.5, 4.0, P['moss_mid'])
    c.rect(6, cy - 6, 4, 2, P['moss_hi'])
    c.rect(5, cy - 1, 8, 7, P['moss_dark'])
    c.rect(6, cy - 1, 3, 6, P['moss_mid'])
    # Floating hem tail
    c.rect(6 + (f % 2), cy + 6, 5, 2, P['moss_deep'])
    # Gold ceremonial cross trim on chest
    c.rect(8, cy + 1, 2, 4, P['gold_hi'])
    c.rect(7, cy + 2, 4, 1, P['gold_hi'])
    # Shadowed face + bright eyes
    c.rect(6, cy - 4, 6, 3, P['ink'])
    c.set(7, cy - 3, P['venom_glow']); c.set(10, cy - 3, P['venom_glow'])
    # Held emerald healing censer lantern (lifts & flares on telegraph/heal!)
    ly = cy - (3 if tele else 0)
    c.rect(14, ly - 2, 1, 4, P['gold_mid'])
    c.rect(13, ly + 1, 4, 4, P['moss_hi'] if not tele else P['venom_glow'])
    c.rect(14, ly + 2, 2, 2, P['ivory'] if tele else P['venom_glow'])
    if tele and f >= 1:
        c.set(15, ly - 1, P['ivory'])
        c.set(15, ly + 6, P['venom_glow'])
    c.add_outline(P['ink'])
    return c


# ═══════════════════════════════════════════════════════════════════════
# 7. SHIELD — IRON BULWARK (24x24): Wide riveted steel tower-shield defender
# ═══════════════════════════════════════════════════════════════════════
def draw_shield(mode='idle', f=0):
    c = Canvas(24, 24)
    tele = (mode == 'telegraph')
    bob = 1 if (mode == 'idle' and f in (1, 3)) else 0
    push = 2 if (tele and f == 2) else (1 if tele else 0)
    cy = 11 + bob

    # Armored body peeking behind tower shield
    c.rect(6, cy - 7, 10, 6, P['slate_mid'])
    c.rect(7, cy - 7, 5, 2, P['slate_hi'])
    # Glowing amber eye slit over shield rim
    c.rect(8, cy - 5, 7, 2, P['ink'])
    c.rect(9, cy - 5, 5, 1, P['pbullet_mid'] if not tele else P['ivory'])
    # Massive riveted tower shield across front
    sx = 4 + push
    c.rect(sx, cy - 3, 14, 12, P['slate_dark'])
    c.rect(sx + 1, cy - 2, 12, 10, P['slate_mid'])
    c.rect(sx + 1, cy - 2, 5, 9, P['slate_hi'])
    c.rect(sx + 1, cy - 2, 12, 2, P['steel_peak'])
    # Gold shield boss / cross reinforcement (glows on charge telegraph!)
    trim = P['ivory'] if (tele and f == 2) else (P['pbullet_mid'] if tele else P['gold_mid'])
    c.rect(sx + 6, cy - 1, 2, 8, trim)
    c.rect(sx + 2, cy + 2, 10, 2, trim)
    # Rivets
    for rx, ry in ((sx + 2, cy - 1), (sx + 11, cy - 1), (sx + 2, cy + 6), (sx + 11, cy + 6)):
        c.set(rx, ry, P['ivory'])
    # Heavy boots underneath
    leg = 1 if (mode == 'idle' and f == 0) else 0
    c.rect(6 - leg, 19, 4, 2, P['slate_deep'])
    c.rect(13 + leg, 19, 4, 2, P['slate_deep'])
    c.add_outline(P['ink'])
    return c


# ═══════════════════════════════════════════════════════════════════════
# 8. MINI — DUNGEON MINION (16x16): Hopping ash-imp / boss minion
# ═══════════════════════════════════════════════════════════════════════
def draw_mini(mode='idle', f=0):
    c = Canvas(16, 16)
    tele = (mode == 'telegraph')
    hop = -2 if (mode == 'idle' and f == 1) else (-1 if f == 2 else 0)
    cy = 9 + hop

    # Tiny pointy ears
    c.rect(4, cy - 5, 2, 2, P['ash_light'])
    c.rect(10, cy - 5, 2, 2, P['ash_mid'])
    # Round imp body
    c.ellipse(8, cy, 4.5, 4.0, P['ash_mid'])
    c.ellipse(7, cy - 1, 3.0, 2.4, P['ash_light'])
    c.set(6, cy - 2, P['bone_gray'])
    # Glowing eyes
    ec = P['ebullet_mid'] if tele else P['ember_org']
    c.rect(5, cy - 1, 2, 2, P['ink']); c.set(6, cy - 1, ec)
    c.rect(9, cy - 1, 2, 2, P['ink']); c.set(10, cy - 1, ec)
    # Stubby feet
    c.rect(5, cy + 3, 2, 2, P['ash_dark'])
    c.rect(9, cy + 3, 2, 2, P['ash_dark'])
    c.add_outline(P['ink'])
    return c


# ═══════════════════════════════════════════════════════════════════════
# 9. ELITE CROWN OVERLAY (16x10, 2f): Floating burned-gold elite crest
# ═══════════════════════════════════════════════════════════════════════
def draw_elite_crown(f=0):
    c = Canvas(16, 10)
    y0 = 1 if f == 1 else 2
    c.rect(3, y0 + 4, 10, 3, P['gold_dark'])
    c.rect(3, y0 + 3, 10, 2, P['gold_mid'])
    c.rect(3, y0 + 1, 2, 3, P['gold_hi'])
    c.rect(7, y0, 2, 4, P['gold_hi'])
    c.rect(11, y0 + 1, 2, 3, P['gold_hi'])
    c.set(7, y0, P['ivory'])
    c.set(3, y0 + 1, P['ivory'])
    c.rect(7, y0 + 4, 2, 1, P['ember_red'] if f == 0 else P['ember_org'])
    c.add_outline(P['ink'])
    return c


ENEMY_SPECS = [
    ('normal',  draw_normal,  'ember_org',  'earth_warm'),
    ('fast',    draw_fast,    'plum_peak',  'plum_hi'),
    ('tank',    draw_tank,    'ember_org',  'slate_hi'),
    ('shooter', draw_shooter, 'ebullet_mid','plum_hi'),
    ('bomber',  draw_bomber,  'pbullet_mid','ember_red'),
    ('healer',  draw_healer,  'venom_glow', 'moss_hi'),
    ('shield',  draw_shield,  'gold_hi',    'slate_hi'),
    ('mini',    draw_mini,    'ember_org',  'bone_gray'),
]


def main():
    os.makedirs(OUT_ENEMY_DIR, exist_ok=True)
    count = 0
    for fam, fn, accent, ash in ENEMY_SPECS:
        # 4 idle/move frames
        idle_frames = [fn('idle', i) for i in range(4)]
        for i, img in enumerate(idle_frames):
            img.save_png(os.path.join(OUT_ENEMY_DIR, f'enemy_{fam}_idle_0{i}.png'))
            count += 1
        # 3 telegraph frames
        for i in range(3):
            fn('telegraph', i).save_png(os.path.join(OUT_ENEMY_DIR, f'enemy_{fam}_telegraph_0{i}.png'))
            count += 1
        # 1 hurt frame
        make_hurt_frame(idle_frames[0]).save_png(os.path.join(OUT_ENEMY_DIR, f'enemy_{fam}_hurt_00.png'))
        count += 1
        # 5 death crumble frames
        for i, dimg in enumerate(make_death_frames(idle_frames[0], accent, ash)):
            dimg.save_png(os.path.join(OUT_ENEMY_DIR, f'enemy_{fam}_death_0{i}.png'))
            count += 1

    # Elite floating crown (2f)
    for i in range(2):
        draw_elite_crown(i).save_png(os.path.join(OUT_ENEMY_DIR, f'enemy_elite_crown_0{i}.png'))
        count += 1

    print(f'Generated {len(ENEMY_SPECS)} enemy families + elite crown ({count} PNGs in art/source/enemies/)')


if __name__ == '__main__':
    main()
