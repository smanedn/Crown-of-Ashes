"""Phase 3 Playable Character Generator for Crown of Ashes.
Generates all 39 playable characters (40 sprites including Eos & Nox for Duo):
  - 24x24 sprites: idle (2f), walk (4f), dash (2f), hurt (1f) = 9 frames each (360 sprites)
  - 48x48 true native 1px portraits (40 portraits)
Every character obeys the 48-color master palette, 1px dark ink outline,
top-left directional lighting, and has an unmistakable silhouette across 4 base rigs.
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

OUT_CHAR_DIR = os.path.join(ROOT, 'art', 'source', 'characters')

# Palette ramps (dark, mid, hi, peak) using ONLY the 48-color master palette (never reserved signals!)
RAMPS = {
    'slate':  ('slate_deep', 'slate_dark', 'slate_mid', 'slate_hi', 'steel_peak'),
    'crim':   ('crim_deep',  'crim_dark',  'crim_mid',  'ember_red', 'ember_org'),
    'moss':   ('moss_deep',  'moss_dark',  'moss_mid',  'moss_hi', 'venom_glow'),
    'cyan':   ('cyan_deep',  'cyan_dark',  'cyan_mid',  'cyan_hi', 'frost_peak'),
    'plum':   ('plum_deep',  'plum_dark',  'plum_mid',  'plum_hi', 'plum_peak'),
    'earth':  ('earth_deep', 'earth_dark', 'earth_mid', 'earth_warm', 'earth_hi'),
    'gold':   ('earth_dark', 'gold_dark',  'gold_mid',  'gold_hi', 'ivory'),
    'ash':    ('void_dark',  'ash_dark',   'ash_mid',   'ash_light', 'bone_gray'),
    'bone':   ('ash_dark',   'ash_mid',    'ash_light', 'bone_gray', 'pale_ash'),
    'ember':  ('crim_dark',  'crim_mid',   'ember_red', 'ember_org', 'pbullet_mid'),
}

# All 40 character specs (matching exact IDs in shared/data.js; duo splits into eos + nox)
# Fields: (id, rig, body_ramp, accent, eye, head_style, weapon_style, face_style)
CHARACTERS = [
    ('vex',      'A', 'slate', 'gold_hi',     'ember_org',  'hood',      'orb',      'mask'),
    ('bryn',     'B', 'crim',  'plum_peak',   'ivory',      'potheart',  'satchel',  'eyes'),
    ('kael',     'A', 'earth', 'ember_org',   'pbullet_mid','brimhat',   'pistol',   'shadow'),
    ('zara',     'A', 'plum',  'venom_glow',  'venom_glow', 'curvehood', 'vial',     'eyes'),
    ('rex',      'B', 'crim',  'gold_hi',     'pbullet_mid','furnace',   'mortar',   'visor'),
    ('mira',     'C', 'moss',  'gold_hi',     'venom_glow', 'spirehat',  'rifle',    'oneeye'),
    ('echo',     'A', 'gold',  'ember_org',   'ivory',      'forkhorn',  'bellstaff','visor'),
    ('shade',    'A', 'plum',  'steel_peak',  'frost_peak',   'twintail',  'wisp',     'hollow'),
    ('finn',     'A', 'cyan',  'venom_glow',  'ivory',      'antler',    'bouncorb', 'eyes'),
    ('vael',     'C', 'plum',  'gold_hi',     'plum_peak',  'halo',      'starwand', 'thirdeye'),
    ('torr',     'C', 'gold',  'cyan_hi',     'frost_peak',   'rod',       'coil',     'visor'),
    ('omen',     'C', 'plum',  'ember_red',   'ember_org',  'mitre',     'sigil',    'hollow'),
    ('dust',     'A', 'earth', 'gold_hi',     'venom_glow', 'turban',    'flask',    'eyes'),
    ('nyx',      'A', 'plum',  'plum_peak',   'plum_peak',  'crescent',  'daggers',  'eyes'),
    ('bulk',     'B', 'earth', 'steel_peak',  'ember_org',  'towershld', 'triple',   'visor'),
    ('spark',    'D', 'gold',  'ember_org',   'ivory',      'spikes',    'spark',    'wide'),
    ('grave',    'D', 'bone',  'ash_light',   'ember_red',  'skull',     'scythe',   'skull'),
    ('lyra',     'C', 'crim',  'gold_hi',     'ivory',      'ribbon',    'lute',     'eyes'),
    ('gale',     'A', 'moss',  'frost_peak',    'ivory',      'feather',   'windorb',  'eyes'),
    ('terra',    'B', 'earth', 'moss_hi',     'gold_hi',    'monolith',  'fist',     'rune'),
    ('pyro',     'C', 'ember', 'pbullet_mid', 'ivory',      'brazier',   'flame',    'hollow'),
    ('frost',    'C', 'cyan',  'frost_peak',    'ivory',      'tiara',     'icestaff', 'eyes'),
    ('luna',     'C', 'bone',  'crim_mid',    'frost_peak',   'veil',      'chalice',  'eyes'),
    ('sol',      'C', 'gold',  'ember_org',   'ivory',      'sunburst',  'shield',   'visor'),
    ('jester',   'D', 'plum',  'gold_hi',     'ember_org',  'jester',    'cards',    'grin'),
    ('ninja',    'A', 'ash',   'crim_mid',    'frost_peak',   'shinobi',   'katana',   'band'),
    ('sniper',   'A', 'moss',  'ember_org',   'ember_red',  'scope',     'longrifle','monocle'),
    ('mech',     'B', 'slate', 'ember_org',   'cyan_hi',    'boxmech',   'pod',      'visor'),
    ('wraith',   'D', 'plum',  'frost_peak',    'frost_peak',   'ghost',     'chain',    'hollow'),
    ('alch',     'C', 'moss',  'gold_hi',     'venom_glow', 'beak',      'vial',     'beak'),
    ('berserk',  'B', 'crim',  'bone_gray',   'pbullet_mid','bullhorn',  'axe',      'angry'),
    ('summoner', 'C', 'plum',  'cyan_hi',     'cyan_hi',    'ritual',    'tome',     'eyes'),
    ('chrono',   'A', 'cyan',  'gold_hi',     'gold_hi',    'hourglass', 'clock',    'visor'),
    ('plague',   'B', 'moss',  'earth_hi',    'pbullet_mid','gasmask',   'tank',     'gasmask'),
    ('mimic',    'D', 'bone',  'plum_hi',     'gold_hi',    'splitmask', 'orb',      'split'),
    ('gambler',  'A', 'gold',  'ember_red',   'ivory',      'diehelm',   'cards',    'die'),
    ('twin',     'A', 'slate', 'gold_hi',     'cyan_hi',    'janus',     'dualwand', 'split'),
    ('voidc',    'C', 'ash',   'plum_hi',     'plum_peak',  'singul',    'voidorb',  'void'),
    ('eos',      'D', 'gold',  'ivory',       'ivory',      'dawn',      'orb',      'eyes'),
    ('nox',      'D', 'plum',  'ember_org',   'ember_org',  'dusk',      'wisp',     'eyes'),
]


def draw_char_frame(spec, anim='idle', frame=0):
    """Render a crisp 24x24 pixel-art character frame (outline added cleanly at end)."""
    cid, rig, ramp_name, accent_id, eye_id, head_st, wep_st, face_st = spec
    r0, r1, r2, r3, r4 = [P[k] for k in RAMPS[ramp_name]]
    acc = P[accent_id]
    eye = P[eye_id]
    ink = P['ink']

    c = Canvas(24, 24)

    # Animation pose offsets (pixel-exact, never blurred or subpixel!)
    bob = 0
    lean = 0
    leg_l = 0
    leg_r = 0
    arm_y = 0
    if anim == 'idle':
        bob = 1 if frame == 1 else 0
        arm_y = -1 if frame == 1 else 0
    elif anim == 'walk':
        bob = 1 if frame in (1, 3) else 0
        if frame == 0:
            leg_l, leg_r = -1, 1
        elif frame == 2:
            leg_l, leg_r = 1, -1
        arm_y = -1 if frame in (0, 2) else 0
    elif anim == 'dash':
        lean = 2 if frame == 0 else 1
        bob = 1
        leg_l, leg_r = -2, -1
    elif anim == 'hurt':
        lean = -2
        bob = -1

    cx = 10 + lean  # slightly left of center to give room for right-facing weapon
    hy = 8 + bob    # head center y (leaves headroom for tall crests + 1px ink outline)
    by = 15 + bob   # torso center y

    # ── 1. RIG BODY + LEGS ──
    if rig == 'A':  # Cloaked Wanderer
        # Legs
        c.rect(cx - 3 + leg_l, 18, 2, 3, r0)
        c.rect(cx + 1 + leg_r, 18, 2, 3, r0)
        c.rect(cx - 3 + leg_l, 20, 2, 1, P['ash_dark'])
        c.rect(cx + 1 + leg_r, 20, 2, 1, P['ash_dark'])
        # Flowing cloak torso
        c.rect(cx - 4, by - 3, 9, 6, r2)
        c.rect(cx - 5, by, 10, 4, r1)
        c.rect(cx - 4, by - 3, 3, 5, r3)  # top-left light
        c.rect(cx + 3, by - 2, 2, 6, r0)  # right shadow
        # Collar / scarf
        c.rect(cx - 4, by - 3, 9, 2, acc)
        c.rect(cx - 3, by - 3, 4, 1, r4)
        # Dash cloak trail
        if anim == 'dash':
            c.rect(cx - 8, by - 1, 3, 3, r2)
            c.rect(cx - 9, by + 1, 2, 2, r1)

    elif rig == 'B':  # Heavy Juggernaut
        # Wide armored boots
        c.rect(cx - 5 + leg_l, 18, 3, 3, r0)
        c.rect(cx + 2 + leg_r, 18, 3, 3, r0)
        c.rect(cx - 5 + leg_l, 20, 3, 1, P['ash_mid'])
        c.rect(cx + 2 + leg_r, 20, 3, 1, P['ash_mid'])
        # Broad boxy torso & heavy pauldrons
        c.rect(cx - 6, by - 3, 13, 7, r2)
        c.rect(cx - 7, by - 3, 3, 4, r3)  # left pauldron
        c.rect(cx - 7, by - 3, 2, 2, r4)
        c.rect(cx + 5, by - 3, 3, 4, r1)  # right pauldron
        c.rect(cx - 5, by - 2, 4, 5, r3)
        c.rect(cx + 3, by - 2, 3, 6, r0)
        # Belt + chest emblem
        c.rect(cx - 5, by - 3, 11, 1, acc)
        c.rect(cx - 1, by - 1, 3, 3, acc)
        c.set(cx, by, P['ivory'])
        if anim == 'dash':
            c.rect(cx - 9, by, 2, 2, acc)

    elif rig == 'C':  # Tall Caster / Cultist
        # Robed hem & narrow feet
        c.rect(cx - 2 + leg_l, 19, 2, 2, r0)
        c.rect(cx + 1 + leg_r, 19, 2, 2, r0)
        c.rect(cx - 4, by - 3, 8, 8, r2)
        c.rect(cx - 5, by + 2, 10, 3, r1)
        c.rect(cx - 4, by - 3, 3, 7, r3)
        c.rect(cx + 2, by - 2, 2, 7, r0)
        # Vertical ceremonial stole
        c.rect(cx - 1, by - 3, 2, 8, acc)
        c.set(cx - 1, by - 2, P['ivory'])
        if anim == 'dash':
            c.rect(cx - 8, by + 1, 3, 2, acc)

    else:  # Rig D — Eccentric / Ethereal (floating wisp tail or springy stance)
        tail_dx = -1 if frame % 2 == 0 else 1
        if head_st in ('ghost', 'dawn', 'dusk', 'skull'):
            # Hovering tapered ethereal tail
            c.rect(cx - 4, by - 3, 8, 6, r2)
            c.rect(cx - 3, by - 3, 3, 5, r3)
            c.rect(cx + 2, by - 2, 2, 5, r0)
            c.rect(cx - 2 + tail_dx, by + 3, 5, 2, r1)
            c.rect(cx - 1 + tail_dx * 2, by + 5, 3, 2, r0)
            c.set(cx + tail_dx * 2, by + 7, acc)
        else:
            # Nimble asymmetric stance (Spark, Jester, Mimic)
            c.rect(cx - 3 + leg_l, 18, 2, 3, r1)
            c.rect(cx + 2 + leg_r, 18, 2, 3, r0)
            c.rect(cx - 4, by - 3, 8, 6, r2)
            c.rect(cx - 4, by - 3, 4, 5, r3)
            c.rect(cx + 1, by - 2, 3, 5, r0)
            # Diamond harlequin/jagged trim
            c.rect(cx - 3, by - 3, 7, 2, acc)
            c.set(cx, by, acc)

    # ── 2. HEAD + SIGNATURE HEADGEAR ──
    # Base head volume
    c.rect(cx - 4, hy - 3, 9, 7, r2)
    c.rect(cx - 3, hy - 4, 7, 1, r3)
    c.rect(cx - 4, hy - 3, 3, 5, r3)
    c.rect(cx + 3, hy - 2, 2, 5, r0)

    # Signature headgear silhouettes (dramatically distinct tops!)
    if head_st == 'hood':
        c.rect(cx - 3, hy - 5, 7, 2, r3)
        c.rect(cx - 5, hy - 2, 1, 5, r2)
    elif head_st == 'potheart':
        c.rect(cx - 5, hy - 4, 11, 2, r3)
        c.rect(cx - 2, hy - 6, 2, 2, acc)
        c.rect(cx + 1, hy - 6, 2, 2, acc)
        c.rect(cx - 1, hy - 5, 3, 2, acc)
    elif head_st == 'brimhat':
        c.rect(cx - 7, hy - 3, 15, 2, r1)
        c.rect(cx - 6, hy - 3, 7, 1, r3)
        c.rect(cx - 4, hy - 6, 8, 3, r2)
        c.rect(cx - 4, hy - 4, 8, 1, acc)
    elif head_st == 'curvehood':
        c.rect(cx - 5, hy - 5, 8, 2, r3)
        c.rect(cx - 7, hy - 4, 3, 2, r2)
        c.rect(cx - 8, hy - 2, 2, 2, r1)
    elif head_st == 'furnace':
        c.rect(cx - 5, hy - 4, 11, 7, r2)
        c.rect(cx - 4, hy - 5, 9, 2, r3)
        c.rect(cx - 1, hy - 6, 3, 2, acc)
    elif head_st == 'spirehat':
        c.rect(cx - 7, hy - 2, 15, 2, r1)
        c.rect(cx - 4, hy - 4, 8, 2, r2)
        c.rect(cx - 3, hy - 6, 6, 2, r3)
        c.rect(cx - 1, hy - 8, 3, 2, r4)
    elif head_st == 'forkhorn':
        c.rect(cx - 5, hy - 7, 2, 4, acc)
        c.rect(cx + 4, hy - 7, 2, 4, acc)
        c.set(cx - 5, hy - 7, P['ivory'])
        c.set(cx + 4, hy - 7, P['ivory'])
    elif head_st == 'twintail':
        c.rect(cx - 6, hy - 5, 3, 3, r2)
        c.rect(cx - 8, hy - 3, 3, 3, r1)
        c.rect(cx - 4, hy - 5, 7, 2, r3)
    elif head_st == 'antler':
        c.rect(cx - 6, hy - 6, 2, 3, acc)
        c.rect(cx - 7, hy - 7, 2, 2, r4)
        c.rect(cx + 5, hy - 6, 2, 3, acc)
        c.rect(cx + 6, hy - 7, 2, 2, r4)
    elif head_st == 'halo':
        c.rect(cx - 4, hy - 7, 9, 1, acc)
        c.rect(cx - 5, hy - 6, 2, 1, acc)
        c.rect(cx + 4, hy - 6, 2, 1, acc)
        c.set(cx, hy - 7, P['ivory'])
    elif head_st == 'rod':
        c.rect(cx, hy - 7, 1, 4, acc)
        c.rect(cx - 2, hy - 6, 5, 1, acc)
        c.set(cx, hy - 7, P['frost_peak'])
        c.rect(cx - 4, hy - 5, 2, 2, r4)
        c.rect(cx + 3, hy - 5, 2, 2, r4)
    elif head_st == 'mitre':
        c.rect(cx - 3, hy - 6, 7, 3, r2)
        c.rect(cx - 2, hy - 8, 5, 2, r3)
        c.rect(cx, hy - 7, 1, 4, acc)
    elif head_st == 'turban':
        c.rect(cx - 5, hy - 5, 11, 3, r3)
        c.rect(cx - 4, hy - 6, 9, 2, r4)
        c.rect(cx - 1, hy - 5, 3, 2, acc)
        c.rect(cx - 6, hy - 2, 2, 5, r2)
    elif head_st == 'crescent':
        c.rect(cx - 3, hy - 7, 2, 3, acc)
        c.rect(cx + 2, hy - 7, 2, 3, acc)
        c.rect(cx - 2, hy - 5, 5, 1, acc)
    elif head_st == 'towershld':
        c.rect(cx - 6, hy - 4, 13, 3, r3)
        c.rect(cx - 7, hy - 2, 2, 7, P['ash_light'])
        c.rect(cx + 6, hy - 2, 2, 7, P['ash_mid'])
    elif head_st == 'spikes':
        for sx, sy in ((-5, -5), (-2, -7), (1, -8), (4, -6), (6, -4)):
            c.rect(cx + sx, hy + sy, 2, 3, r4 if sx < 2 else acc)
    elif head_st == 'skull':
        c.rect(cx - 4, hy - 4, 9, 6, P['pale_ash'])
        c.rect(cx - 3, hy - 5, 7, 2, P['ivory'])
        c.rect(cx - 2, hy - 6, 1, 2, P['gold_mid'])
        c.rect(cx + 2, hy - 6, 1, 2, P['gold_mid'])
    elif head_st == 'ribbon':
        c.rect(cx - 5, hy - 5, 10, 2, r3)
        c.rect(cx - 7, hy - 3, 3, 2, acc)
        c.rect(cx - 8, hy - 1, 2, 3, acc)
    elif head_st == 'feather':
        c.rect(cx - 6, hy - 5, 8, 2, r3)
        c.rect(cx - 8, hy - 6, 4, 2, acc)
        c.rect(cx - 9, hy - 5, 2, 2, P['ivory'])
    elif head_st == 'monolith':
        c.rect(cx - 6, hy - 5, 13, 5, r2)
        c.rect(cx - 5, hy - 6, 11, 2, r3)
        c.rect(cx - 4, hy - 6, 4, 2, acc)  # mossy rock brow
    elif head_st == 'brazier':
        c.rect(cx - 5, hy - 4, 11, 2, P['ash_light'])
        c.rect(cx - 3, hy - 6, 7, 2, P['ember_red'])
        c.rect(cx - 2, hy - 7, 5, 2, P['ember_org'])
        c.rect(cx - 1, hy - 7 + (frame % 2), 3, 1, P['pbullet_mid'])
    elif head_st == 'tiara':
        c.rect(cx - 4, hy - 6, 2, 3, acc)
        c.rect(cx - 1, hy - 8, 3, 5, acc)
        c.rect(cx + 3, hy - 6, 2, 3, acc)
        c.set(cx, hy - 8, P['ivory'])
    elif head_st == 'veil':
        c.rect(cx - 5, hy - 5, 10, 2, r4)
        c.rect(cx - 6, hy - 3, 2, 7, r3)
        c.rect(cx - 1, hy - 7, 3, 2, acc)
    elif head_st == 'sunburst':
        for sx, sy in ((-5, -4), (-3, -6), (0, -7), (3, -6), (5, -4)):
            c.rect(cx + sx, hy + sy, 2, 2, r4)
        c.rect(cx - 3, hy - 5, 7, 2, acc)
    elif head_st == 'jester':
        c.rect(cx - 7, hy - 5, 4, 2, r3)
        c.set(cx - 7, hy - 4, acc)
        c.rect(cx - 1, hy - 8, 3, 4, acc)
        c.rect(cx + 4, hy - 5, 4, 2, r2)
        c.set(cx + 7, hy - 4, acc)
    elif head_st == 'shinobi':
        c.rect(cx - 5, hy - 4, 10, 2, acc)
        c.rect(cx - 8, hy - 3 + (frame % 2), 3, 2, acc)
        c.rect(cx - 9, hy - 2, 2, 2, P['crim_dark'])
    elif head_st == 'scope':
        c.rect(cx - 4, hy - 5, 9, 2, r3)
        c.rect(cx + 1, hy - 2, 5, 3, P['ash_light'])
        c.rect(cx + 3, hy - 1, 2, 1, acc)
    elif head_st == 'boxmech':
        c.rect(cx - 5, hy - 5, 11, 8, r2)
        c.rect(cx - 5, hy - 5, 11, 2, r4)
        c.rect(cx - 2, hy - 7, 1, 2, acc)
        c.rect(cx + 2, hy - 7, 1, 2, acc)
    elif head_st == 'ghost':
        c.rect(cx - 3, hy - 6, 7, 3, r3)
        c.rect(cx - 2, hy - 7, 5, 2, r4)
    elif head_st == 'beak':
        c.rect(cx - 4, hy - 5, 9, 2, r3)
        c.rect(cx + 3, hy - 1, 4, 2, P['bone_gray'])
        c.set(cx + 6, hy, P['pale_ash'])
    elif head_st == 'bullhorn':
        c.rect(cx - 7, hy - 5, 3, 2, acc)
        c.rect(cx - 7, hy - 7, 2, 3, P['pale_ash'])
        c.rect(cx + 5, hy - 5, 3, 2, acc)
        c.rect(cx + 6, hy - 7, 2, 2, P['bone_gray'])  # broken horn!
    elif head_st == 'ritual':
        c.rect(cx - 5, hy - 6, 2, 3, acc)
        c.rect(cx + 4, hy - 6, 2, 3, acc)
        c.rect(cx - 2, hy - 7, 5, 3, r3)
    elif head_st == 'hourglass':
        c.rect(cx - 3, hy - 7, 7, 1, acc)
        c.rect(cx - 2, hy - 6, 5, 1, P['frost_peak'])
        c.rect(cx - 1, hy - 5, 3, 1, acc)
        c.rect(cx - 2, hy - 4, 5, 1, P['frost_peak'])
    elif head_st == 'gasmask':
        c.rect(cx - 5, hy - 4, 11, 7, r1)
        c.rect(cx - 4, hy - 5, 9, 2, r3)
        c.rect(cx, hy + 1, 5, 3, acc)
    elif head_st == 'splitmask':
        c.rect(cx - 4, hy - 4, 4, 6, P['pale_ash'])
        c.rect(cx, hy - 4, 5, 6, P['plum_mid'])
        c.rect(cx - 2, hy - 6, 5, 2, acc)
    elif head_st == 'diehelm':
        c.rect(cx - 5, hy - 6, 10, 9, P['pale_ash'])
        c.rect(cx - 5, hy - 6, 10, 2, P['ivory'])
        c.set(cx - 3, hy - 4, ink)
        c.set(cx + 2, hy - 4, ink)
        c.set(cx, hy - 2, acc)
        c.set(cx - 3, hy, ink)
        c.set(cx + 2, hy, ink)
    elif head_st == 'janus':
        c.rect(cx - 4, hy - 5, 4, 7, P['gold_hi'])
        c.rect(cx, hy - 5, 5, 7, P['cyan_mid'])
    elif head_st == 'singul':
        c.rect(cx - 4, hy - 5, 9, 8, ink)
        c.rect_outline(cx - 4, hy - 5, 9, 8, acc)
        c.rect(cx - 1, hy - 2, 3, 2, P['plum_peak'])
    elif head_st == 'dawn':
        c.rect(cx - 3, hy - 6, 7, 2, P['gold_hi'])
        c.rect(cx - 1, hy - 8, 3, 2, P['ivory'])
    elif head_st == 'dusk':
        c.rect(cx - 4, hy - 7, 2, 3, P['ember_org'])
        c.rect(cx + 3, hy - 7, 2, 3, P['ember_org'])
        c.rect(cx - 2, hy - 5, 5, 1, P['plum_hi'])

    # ── 3. FACE / EYES ──
    if face_st == 'mask':
        c.rect(cx - 3, hy - 2, 7, 5, P['pale_ash'])
        c.rect(cx - 2, hy - 1, 2, 2, ink); c.set(cx - 2, hy, eye)
        c.rect(cx + 1, hy - 1, 2, 2, ink); c.set(cx + 1, hy, eye)
    elif face_st == 'visor':
        c.rect(cx - 3, hy - 1, 7, 3, ink)
        c.rect(cx - 2, hy, 5, 1, eye)
        c.set(cx - 1, hy, P['ivory'])
    elif face_st == 'oneeye':
        c.rect(cx - 3, hy - 1, 7, 3, ink)
        c.rect(cx, hy, 2, 1, eye)
        c.set(cx, hy, P['ivory'])
    elif face_st == 'hollow':
        c.rect(cx - 3, hy - 2, 7, 5, ink)
        c.rect(cx - 2, hy - 1, 2, 2, eye)
        c.rect(cx + 1, hy - 1, 2, 2, eye)
    elif face_st == 'thirdeye':
        c.rect(cx - 3, hy - 1, 7, 3, ink)
        c.set(cx - 2, hy, eye); c.set(cx + 2, hy, eye)
        c.rect(cx, hy - 3, 2, 2, P['ivory'])
        c.set(cx, hy - 3, eye)
    elif face_st == 'skull':
        c.rect(cx - 2, hy - 2, 2, 2, ink); c.set(cx - 2, hy - 1, eye)
        c.rect(cx + 1, hy - 2, 2, 2, ink); c.set(cx + 1, hy - 1, eye)
        c.rect(cx - 2, hy + 1, 5, 1, ink)
    elif face_st == 'grin':
        c.rect(cx - 3, hy - 2, 7, 5, P['pale_ash'])
        c.set(cx - 2, hy - 1, ink); c.set(cx + 2, hy - 1, ink)
        c.rect(cx - 2, hy + 1, 5, 1, eye)
    elif face_st == 'band':
        c.rect(cx - 3, hy - 1, 7, 2, P['ash_dark'])
        c.set(cx - 1, hy - 1, eye); c.set(cx + 2, hy - 1, eye)
    elif face_st == 'monocle':
        c.rect(cx - 3, hy - 1, 7, 3, P['ash_dark'])
        c.set(cx - 1, hy, P['ivory'])
        c.rect(cx + 1, hy - 1, 3, 3, acc)
        c.set(cx + 2, hy, eye)
    elif face_st == 'angry':
        c.rect(cx - 3, hy - 1, 7, 3, ink)
        c.rect(cx - 2, hy, 2, 1, eye); c.rect(cx + 1, hy, 2, 1, eye)
        c.set(cx, hy - 1, r3)
    elif face_st == 'gasmask':
        c.rect(cx - 3, hy - 1, 2, 2, eye)
        c.rect(cx + 1, hy - 1, 2, 2, eye)
    elif face_st == 'split':
        c.set(cx - 2, hy - 1, ink)
        c.set(cx + 2, hy - 1, eye)
    elif face_st == 'rune':
        c.rect(cx - 2, hy - 1, 5, 2, ink)
        c.set(cx - 1, hy - 1, eye); c.set(cx + 1, hy - 1, eye)
    elif face_st in ('die', 'void'):
        pass
    elif face_st == 'wide':
        c.rect(cx - 3, hy - 1, 7, 3, ink)
        c.rect(cx - 2, hy - 1, 2, 2, eye)
        c.rect(cx + 1, hy - 1, 2, 2, eye)
    elif face_st == 'shadow':
        c.rect(cx - 3, hy - 1, 7, 3, ink)
        c.set(cx - 1, hy, eye); c.set(cx + 2, hy, eye)
    elif face_st == 'beak':
        c.rect(cx - 2, hy - 1, 2, 2, ink)
        c.set(cx - 1, hy - 1, eye)
        c.set(cx + 2, hy - 1, eye)
    else:  # 'eyes'
        c.rect(cx - 3, hy - 2, 7, 4, P['ash_dark'])
        c.set(cx - 1, hy - 1, eye); c.set(cx + 2, hy - 1, eye)

    # ── 4. SIGNATURE WEAPON / FLOATING ACCESSORY (right side) ──
    wx = cx + 6
    wy = by - 1 + arm_y
    if wep_st == 'orb':
        c.rect(wx + 1, wy - 1, 3, 3, acc); c.set(wx + 1, wy - 1, P['ivory'])
    elif wep_st == 'satchel':
        c.rect(wx, wy, 4, 4, P['earth_warm']); c.rect(wx + 1, wy + 1, 2, 2, acc)
    elif wep_st == 'pistol':
        c.rect(wx, wy, 5, 2, P['ash_light']); c.rect(wx, wy + 2, 2, 2, P['earth_warm'])
    elif wep_st == 'vial':
        c.rect(wx + 1, wy - 1, 3, 4, acc); c.set(wx + 2, wy - 2, P['pale_ash'])
    elif wep_st == 'mortar':
        c.rect(wx + 1, wy - 1, 5, 4, P['ash_mid']); c.rect(wx + 2, wy, 3, 2, P['bone_gray'])
    elif wep_st == 'rifle':
        c.rect(wx - 1, wy, 8, 2, P['ash_light']); c.rect(wx - 1, wy, 4, 1, P['steel_peak'])
    elif wep_st == 'longrifle':
        c.rect(wx - 2, wy, 9, 2, P['ash_mid']); c.rect(wx + 2, wy, 5, 1, P['steel_peak'])
    elif wep_st == 'bellstaff':
        c.rect(wx + 1, wy - 4, 2, 8, P['earth_warm']); c.rect(wx, wy - 5, 4, 3, acc)
    elif wep_st == 'wisp':
        c.rect(wx + 1, wy - 2, 3, 3, acc); c.set(wx + 2, wy - 1, P['ivory'])
    elif wep_st == 'bouncorb':
        c.rect(wx + 1, wy - 1, 4, 4, P['cyan_hi']); c.rect(wx + 2, wy, 2, 2, P['frost_peak'])
    elif wep_st == 'starwand':
        c.rect(wx + 1, wy - 3, 1, 7, P['earth_hi'])
        c.rect(wx, wy - 4, 3, 3, acc); c.set(wx + 1, wy - 3, P['ivory'])
    elif wep_st == 'coil':
        c.rect(wx + 1, wy - 3, 3, 6, P['gold_mid']); c.rect(wx + 1, wy - 2, 3, 1, P['cyan_hi']); c.rect(wx + 1, wy, 3, 1, P['cyan_hi'])
    elif wep_st == 'sigil':
        c.rect_outline(wx, wy - 2, 5, 5, acc); c.set(wx + 2, wy, P['ivory'])
    elif wep_st == 'flask':
        c.rect(wx + 1, wy, 3, 3, P['earth_hi']); c.set(wx + 2, wy - 1, acc)
    elif wep_st == 'daggers':
        c.rect(wx, wy - 1, 5, 1, P['steel_peak']); c.rect(wx + 1, wy + 2, 4, 1, P['steel_peak'])
    elif wep_st == 'triple':
        c.rect(wx, wy - 2, 5, 5, P['ash_mid']); c.rect(wx + 4, wy - 2, 2, 1, P['steel_peak']); c.rect(wx + 4, wy, 2, 1, P['steel_peak']); c.rect(wx + 4, wy + 2, 2, 1, P['steel_peak'])
    elif wep_st == 'spark':
        c.set(wx + 1, wy - 2, P['ivory']); c.rect(wx, wy - 1, 4, 2, acc); c.set(wx + 2, wy + 1, P['ember_org'])
    elif wep_st == 'scythe':
        c.rect(wx + 1, wy - 5, 1, 10, P['earth_mid']); c.rect(wx - 2, wy - 6, 5, 2, P['pale_ash'])
    elif wep_st == 'lute':
        c.rect(wx, wy - 1, 4, 4, P['earth_warm']); c.rect(wx + 1, wy - 4, 2, 3, P['gold_hi'])
    elif wep_st == 'windorb':
        c.rect(wx + 1, wy - 1, 4, 3, P['frost_peak']); c.set(wx + 2, wy, P['moss_hi'])
    elif wep_st == 'fist':
        c.rect(wx, wy - 1, 4, 4, P['earth_warm']); c.rect(wx, wy - 1, 2, 2, P['earth_hi'])
    elif wep_st == 'flame':
        c.rect(wx + 1, wy - 2, 3, 4, P['ember_red']); c.rect(wx + 1, wy - 3, 2, 3, P['ember_org']); c.set(wx + 2, wy - 2, P['ivory'])
    elif wep_st == 'icestaff':
        c.rect(wx + 1, wy - 4, 1, 9, P['cyan_dark']); c.rect(wx, wy - 5, 3, 3, P['frost_peak'])
    elif wep_st == 'chalice':
        c.rect(wx, wy - 2, 4, 2, P['gold_hi']); c.rect(wx + 1, wy, 2, 2, P['gold_mid']); c.set(wx + 1, wy - 2, P['crim_mid'])
    elif wep_st == 'shield':
        c.rect(wx, wy - 2, 4, 6, P['gold_mid']); c.rect(wx + 1, wy - 1, 2, 4, P['ivory'])
    elif wep_st == 'cards':
        c.rect(wx, wy - 2, 2, 3, P['ivory']); c.rect(wx + 2, wy - 1, 2, 3, P['ember_red'])
    elif wep_st == 'katana':
        c.rect(wx, wy - 3, 1, 6, P['steel_peak']); c.rect(wx + 1, wy - 4, 1, 5, P['ivory']); c.rect(wx - 1, wy + 1, 3, 1, acc)
    elif wep_st == 'pod':
        c.rect(wx - 1, wy - 4, 4, 4, P['ash_light']); c.set(wx + 1, wy - 3, P['ember_red']); c.set(wx + 1, wy - 1, P['ember_org'])
    elif wep_st == 'chain':
        c.rect(wx, wy - 1, 2, 2, P['ash_light']); c.rect(wx + 2, wy + 1, 2, 2, P['bone_gray'])
    elif wep_st == 'axe':
        c.rect(wx + 1, wy - 4, 1, 8, P['earth_mid']); c.rect(wx + 2, wy - 4, 3, 4, P['steel_peak'])
    elif wep_st == 'tome':
        c.rect(wx + 1, wy - 2, 4, 5, P['plum_hi']); c.rect(wx + 2, wy - 1, 2, 3, P['ivory'])
    elif wep_st == 'clock':
        c.rect(wx, wy - 2, 5, 5, P['gold_hi']); c.rect(wx + 1, wy - 1, 3, 3, P['cyan_deep']); c.set(wx + 2, wy, P['ivory'])
    elif wep_st == 'tank':
        c.rect(wx, wy - 2, 4, 6, P['moss_mid']); c.rect(wx + 1, wy - 1, 2, 4, P['venom_glow'])
    elif wep_st == 'dualwand':
        c.rect(wx, wy - 3, 2, 5, P['gold_hi']); c.rect(cx - 7, wy - 2, 2, 5, P['cyan_hi'])
    elif wep_st == 'voidorb':
        c.rect(wx, wy - 2, 4, 4, ink); c.rect_outline(wx, wy - 2, 4, 4, P['plum_peak'])

    # Crisp 1px hard dark ink outline around every pixel
    c.add_outline(ink)

    # Hurt flash rim accent (pure palette ivory glint on top-left)
    if anim == 'hurt':
        c.rect(cx - 2, hy - 3, 4, 1, P['ivory'])

    return c


def build_portrait_for_char(spec):
    """True 1px native 48x48 portrait for every character (preserving Phase 1 handcrafted vex/rex/mira)."""
    cid, rig, ramp_name, accent_id, eye_id, head_st, wep_st, face_st = spec
    if cid == 'vex':
        return p1.build_portrait_vex()
    if cid == 'rex':
        return p1.build_portrait_rex()
    if cid == 'mira':
        return p1.build_portrait_mira()

    r0, r1, r2, r3, r4 = [P[k] for k in RAMPS[ramp_name]]
    acc = P[accent_id]
    eye = P[eye_id]
    ink = P['ink']

    # Atmospheric stepped background using character's own palette ramp
    c = Canvas(48, 48, P['void_dark'])
    c.rect(2, 2, 44, 44, r0)
    c.rect(4, 4, 40, 38, r1)
    for y in range(4, 42):
        for x in range(4, 44):
            s = x + y
            if 10 <= s <= 30 and (x + y) % 2 == 0:
                c.set(x, y, r2)
            elif y >= 34 and (x + y) % 2 == 0:
                c.set(x, y, r0)

    # Native 1px upper-body bust tailored to rig + headgear + face!
    bust = Canvas(48, 48)
    # Shoulders by rig
    if rig == 'B':
        bust.ellipse(24, 45, 20, 12, r1)
        bust.ellipse(10, 39, 7, 6, r2); bust.ellipse(9, 37, 4, 3, r3)
        bust.ellipse(38, 39, 7, 6, r0)
    elif rig == 'C':
        bust.ellipse(24, 45, 14, 13, r1)
        bust.ellipse(21, 43, 10, 9, r2)
        bust.rect(21, 32, 6, 13, acc)
    elif rig == 'D':
        bust.ellipse(24, 44, 15, 12, r1)
        bust.ellipse(21, 41, 11, 8, r2)
        bust.rect(16, 33, 16, 3, acc)
    else:
        bust.ellipse(24, 45, 17, 13, r1)
        bust.ellipse(21, 42, 13, 9, r2)
        bust.rect(14, 32, 20, 3, acc)
        bust.rect(16, 32, 9, 1, r4)

    # Head base (true 1px smooth oval)
    bust.ellipse(24, 22, 11.5, 11, r1)
    bust.ellipse(21, 19, 9.5, 8.5, r2)
    bust.ellipse(18, 15, 5, 3.5, r3)

    # Distinct portrait headgear silhouettes
    if head_st in ('brimhat', 'spirehat'):
        bust.ellipse(24, 17, 18, 3.5, r1)
        bust.ellipse(20, 16, 12, 2, r3)
        for row in range(11):
            hw = max(2, int(9 - row * (0.7 if head_st == 'spirehat' else 0.35)))
            bust.rect(24 - hw, 15 - row, hw * 2, 1, r2)
            bust.rect(24 - hw, 15 - row, max(1, hw), 1, r3)
        bust.rect(16, 14, 16, 2, acc)
    elif head_st in ('forkhorn', 'antler', 'bullhorn', 'ritual', 'crescent', 'dusk'):
        bust.rect(10, 8, 4, 10, acc); bust.rect(10, 8, 2, 8, P['ivory'])
        bust.rect(34, 8, 4, 10, acc); bust.rect(34, 8, 2, 6, r4)
    elif head_st in ('halo', 'sunburst', 'tiara', 'dawn'):
        bust.ellipse(24, 9, 13, 3, acc)
        bust.ellipse(24, 9, 9, 1.5, r1)
        bust.rect(22, 5, 4, 5, P['ivory'])
    elif head_st in ('brazier', 'spikes'):
        for fx, fh in ((15, 7), (19, 10), (23, 12), (27, 9), (31, 6)):
            bust.rect(fx, 14 - fh, 3, fh, acc if fx % 2 else r4)
    elif head_st in ('jester',):
        bust.rect(7, 10, 8, 4, r3); bust.rect(6, 12, 3, 3, acc)
        bust.rect(21, 5, 6, 8, acc)
        bust.rect(33, 10, 8, 4, r2); bust.rect(39, 12, 3, 3, acc)
    elif head_st in ('boxmech', 'diehelm', 'monolith', 'towershld'):
        bust.rect(12, 10, 24, 20, r2)
        bust.rect(12, 10, 24, 4, r4)
        bust.rect(28, 14, 8, 16, r0)
        if head_st == 'diehelm':
            bust.rect(13, 11, 22, 18, P['pale_ash'])
            for dx, dy in ((16, 14), (29, 14), (23, 20), (16, 25), (29, 25)):
                bust.rect(dx, dy, 3, 3, acc if dx == 23 else ink)
    elif head_st in ('singul',):
        bust.ellipse(24, 21, 11, 11, acc)
        bust.ellipse(24, 21, 8.5, 8.5, ink)
        bust.ellipse(24, 21, 3, 3, eye)
    elif head_st in ('skull',):
        bust.ellipse(24, 21, 10.5, 10.5, P['bone_gray'])
        bust.ellipse(22, 19, 8.5, 8, P['pale_ash'])
        bust.rect(18, 28, 12, 4, P['bone_gray'])
        for tx in (19, 23, 27):
            bust.rect(tx, 29, 2, 3, ink)
    elif head_st in ('splitmask', 'janus'):
        bust.rect(14, 12, 10, 18, P['pale_ash'] if head_st == 'splitmask' else P['gold_hi'])
        bust.rect(24, 12, 10, 18, P['plum_mid'] if head_st == 'splitmask' else P['cyan_mid'])
    elif head_st in ('turban', 'veil', 'ribbon', 'feather', 'shinobi'):
        bust.rect(12, 10, 24, 6, r3)
        bust.rect(14, 9, 18, 3, r4)
        bust.rect(21, 10, 6, 5, acc)
    elif head_st in ('hourglass', 'rod', 'mitre', 'potheart'):
        bust.rect(19, 5, 10, 8, acc)
        bust.rect(21, 6, 6, 4, P['ivory'])
    elif head_st in ('beak', 'gasmask', 'scope'):
        bust.rect(24, 21, 11, 5, acc)
        bust.rect(26, 22, 7, 2, P['ivory'])

    # Portrait face / eyes (unless diehelm or singul already drew face)
    if head_st not in ('diehelm', 'singul'):
        if face_st == 'visor':
            bust.rect(14, 19, 20, 6, ink)
            bust.rect(16, 21, 16, 2, eye)
            bust.rect(18, 21, 6, 1, P['ivory'])
        elif face_st == 'oneeye' or face_st == 'monocle':
            bust.rect(15, 19, 18, 6, ink)
            bust.rect(24, 20, 6, 4, eye)
            bust.rect(25, 21, 2, 2, P['ivory'])
        else:
            if face_st in ('hollow', 'shadow', 'eyes', 'angry', 'wide'):
                bust.ellipse(24, 22, 8.5, 6.5, ink)
            for ex in (18, 27):
                bust.rect(ex, 20, 4, 4, ink)
                bust.rect(ex + 1, 21, 2, 2, eye)
                bust.set(ex + 1, 21, P['ivory'])
            if face_st == 'thirdeye':
                bust.rect(22, 14, 4, 4, ink)
                bust.rect(23, 15, 2, 2, eye)
            elif face_st == 'grin':
                bust.rect(18, 26, 12, 2, eye)

    bust.add_outline(ink)
    c.blit(bust, 0, 0)

    # Ceremonial 2px pixel frame with corner rivets
    c.rect_outline(0, 0, 48, 48, ink)
    c.rect_outline(1, 1, 46, 46, P['gold_dark'])
    c.rect_outline(2, 2, 44, 44, acc)
    for rx, ry in ((2, 2), (44, 2), (2, 44), (44, 44)):
        c.rect(rx, ry, 2, 2, P['gold_hi'])
        c.set(rx, ry, P['ivory'])
    return c


def main():
    os.makedirs(OUT_CHAR_DIR, exist_ok=True)
    total = 0
    for spec in CHARACTERS:
        cid = spec[0]
        # Keep Phase 1 bespoke idle_00/01 for vex/rex/mira; generate walk/dash/hurt for all 40!
        if cid == 'vex':
            idles = [p1.from_pixel_map(p1.VEX_IDLE_0, p1.VEX_LEGEND, P), p1.from_pixel_map(p1.VEX_IDLE_1, p1.VEX_LEGEND, P)]
        elif cid == 'rex':
            idles = [p1.from_pixel_map(p1.REX_IDLE_0, p1.REX_LEGEND, P), p1.from_pixel_map(p1.REX_IDLE_1, p1.REX_LEGEND, P)]
        elif cid == 'mira':
            idles = [p1.from_pixel_map(p1.MIRA_IDLE_0, p1.MIRA_LEGEND, P), p1.from_pixel_map(p1.MIRA_IDLE_1, p1.MIRA_LEGEND, P)]
        else:
            idles = [draw_char_frame(spec, 'idle', 0), draw_char_frame(spec, 'idle', 1)]

        for i, img in enumerate(idles):
            img.save_png(os.path.join(OUT_CHAR_DIR, f'char_{cid}_idle_0{i}.png'))
            total += 1
        for i in range(4):
            draw_char_frame(spec, 'walk', i).save_png(os.path.join(OUT_CHAR_DIR, f'char_{cid}_walk_0{i}.png'))
            total += 1
        for i in range(2):
            draw_char_frame(spec, 'dash', i).save_png(os.path.join(OUT_CHAR_DIR, f'char_{cid}_dash_0{i}.png'))
            total += 1
        draw_char_frame(spec, 'hurt', 0).save_png(os.path.join(OUT_CHAR_DIR, f'char_{cid}_hurt_00.png'))
        total += 1

        build_portrait_for_char(spec).save_png(os.path.join(OUT_CHAR_DIR, f'char_{cid}_portrait_00.png'))
        total += 1

    print(f'Generated {len(CHARACTERS)} characters ({total} PNGs: 9 anim frames + 1 portrait each)')


if __name__ == '__main__':
    main()
