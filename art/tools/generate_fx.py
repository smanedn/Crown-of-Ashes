"""Phase 3 Projectile & Combat FX Generator for Crown of Ashes.
Generates all player projectile variants, high-contrast reserved-signal enemy/boss projectiles,
muzzle flashes, hit sparks, explosions, dash dust puffs, barrier & aura rings.
"""
import math
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.dirname(__file__))

from pixlib import Canvas, load_palette

PAL_JSON = os.path.join(ROOT, 'art', 'palette', 'palette.json')
_PAL_DATA, P, _PAL_ORD = load_palette(PAL_JSON)

OUT_FX_DIR = os.path.join(ROOT, 'art', 'source', 'fx')


def mk_orb(size, outer, mid, core, rim='ink', pulse=0):
    c = Canvas(size, size)
    cx = size / 2.0
    cy = size / 2.0
    r_out = (size / 2.0) - 1.2 + (0.25 if pulse else -0.15)
    r_mid = max(1.3, r_out - 1.1)
    c.ellipse(cx, cy, r_out, r_out, P[outer])
    c.ellipse(cx, cy, r_mid, r_mid, P[mid])
    cc = size // 2 - 1
    c.rect(cc, cc, 2, 2, P[core])
    c.add_outline(P[rim])
    return c


def build_all_fx():
    sprites = {}

    # 1. Player Standard Bolt (8x8, 2f) — warm gold-ember
    for f in range(2):
        sprites[f'proj_player_0{f}'] = mk_orb(8, 'ember_org', 'pbullet_mid', 'ivory', 'ink', f)

    # 2. Player Piercing Bolt (10x6, 2f) — horizontal steel-cyan needle (rotated 90deg or flipped)
    for f in range(2):
        c = Canvas(10, 6)
        c.rect(1, 2, 7, 2, P['cyan_mid'])
        c.rect(3, 2, 5, 2, P['cyan_hi'])
        c.rect(6, 2, 2, 2, P['frost_peak'])
        c.set(8, 2 + (f % 2), P['ivory'])
        c.add_outline(P['ink'])
        sprites[f'proj_pierce_0{f}'] = c

    # 3. Player Explosive Mortar (10x10, 2f) — sizzling ember bomb
    for f in range(2):
        c = Canvas(10, 10)
        c.ellipse(5, 5, 3.6, 3.6, P['crim_mid'])
        c.ellipse(4.5, 4.5, 2.4, 2.4, P['ember_red'])
        c.rect(4, 4, 2, 2, P['pbullet_mid'] if f == 0 else P['ivory'])
        # Sparking fuse tip
        c.set(7, 2, P['ember_org'] if f == 0 else P['ivory'])
        c.set(8, 1, P['pbullet_mid'] if f == 0 else P['ember_red'])
        c.add_outline(P['ink'])
        sprites[f'proj_explode_0{f}'] = c

    # 4. Player Frost Shard (8x8, 2f) — diamond ice crystal
    for f in range(2):
        c = Canvas(8, 8)
        for y in range(1, 7):
            hw = 3 - abs(y - 3.5)
            for x in range(1, 7):
                if abs(x - 3.5) <= hw:
                    c.set(x, y, P['cyan_hi'] if (x + y + f) % 2 == 0 else P['cyan_mid'])
        c.rect(3, 3, 2, 2, P['frost_peak'])
        c.set(3, 2, P['ivory'])
        c.add_outline(P['ink'])
        sprites[f'proj_freeze_0{f}'] = c

    # 5. Player Poison Glob (8x8, 2f) — bubbling moss-venom
    for f in range(2):
        c = mk_orb(8, 'moss_mid', 'moss_hi', 'venom_glow', 'ink', f)
        c.set(2 + f, 2, P['ivory'])
        sprites[f'proj_poison_0{f}'] = c

    # 6. Player Burn Fireball (10x8, 2f) — dancing crimson-orange flame
    for f in range(2):
        c = Canvas(10, 8)
        c.ellipse(5.5, 4, 3.4, 2.8, P['ember_red'])
        c.ellipse(5.5, 4, 2.2, 1.9, P['ember_org'])
        c.rect(5, 3, 2, 2, P['pbullet_mid'])
        c.set(6, 3, P['ivory'])
        # Flame tail left
        c.rect(1, 3 + (f % 2), 2, 2, P['ember_red'])
        c.set(2, 3, P['ember_org'])
        c.add_outline(P['ink'])
        sprites[f'proj_burn_0{f}'] = c

    # 7. Player Homing Arcane Orb (8x8, 2f) — plum-ivory pulsing star
    for f in range(2):
        c = Canvas(8, 8)
        c.ellipse(4, 4, 2.8, 2.8, P['plum_mid'])
        c.rect(3, 1, 2, 6, P['plum_hi'])
        c.rect(1, 3, 6, 2, P['plum_hi'])
        c.rect(3, 3, 2, 2, P['ivory'] if f == 0 else P['plum_peak'])
        c.add_outline(P['ink'])
        sprites[f'proj_homing_0{f}'] = c

    # 8. Player Bounce Sphere (8x8, 2f) — resonant cyan-gold
    for f in range(2):
        sprites[f'proj_bounce_0{f}'] = mk_orb(8, 'cyan_mid', 'cyan_hi', 'ivory' if f == 0 else 'gold_hi', 'ink', f)

    # 9. Player Split Lightning Spark (8x8, 2f) — jagged electric bolt
    for f in range(2):
        c = Canvas(8, 8)
        pts = [(2, 2), (3, 2), (3, 3), (4, 3), (4, 4), (5, 4), (5, 5), (3, 5)] if f == 0 else \
              [(5, 2), (4, 2), (4, 3), (3, 3), (3, 4), (2, 4), (2, 5), (4, 5)]
        for x, y in pts:
            c.set(x, y, P['pbullet_mid'])
        c.rect(3, 3, 2, 2, P['ivory'])
        c.add_outline(P['ink'])
        sprites[f'proj_split_0{f}'] = c

    # 10. Enemy Bullet (8x8, 2f) — STRICT RESERVED HIGH-CONTRAST MAGENTA/WHITE SIGNAL!
    for f in range(2):
        c = Canvas(8, 8)
        r = 3.1 if f == 0 else 2.8
        c.ellipse(4, 4, r, r, P['ebullet_mid'])
        c.rect(3, 3, 2, 2, P['pure_white'] if f == 0 else P['ebullet_core'])
        c.add_outline(P['ebullet_rim'])
        sprites[f'proj_enemy_0{f}'] = c

    # 11. Boss Large Bullet (10x10, 2f) — RESERVED SIGNAL RAMP!
    for f in range(2):
        c = Canvas(10, 10)
        r = 4.1 if f == 0 else 3.7
        c.ellipse(5, 5, r, r, P['ebullet_mid'])
        c.ellipse(5, 5, 2.5 if f == 0 else 2.2, 2.5 if f == 0 else 2.2, P['ebullet_core'])
        c.rect(4, 4, 2, 2, P['pure_white'])
        c.add_outline(P['ebullet_rim'])
        sprites[f'proj_boss_0{f}'] = c

    # 12. Muzzle Flash (8x8, 2f)
    for f in range(2):
        c = Canvas(8, 8)
        if f == 0:
            c.rect(3, 1, 2, 6, P['pbullet_mid'])
            c.rect(1, 3, 6, 2, P['pbullet_mid'])
            c.rect(3, 3, 2, 2, P['ivory'])
        else:
            c.rect(3, 2, 2, 4, P['ember_org'])
            c.rect(2, 3, 4, 2, P['ember_org'])
            c.rect(3, 3, 2, 2, P['pbullet_mid'])
        c.add_outline(P['ink'])
        sprites[f'fx_muzzle_0{f}'] = c

    # 13. Impact Hit Spark (12x12, 3f)
    for f in range(3):
        c = Canvas(12, 12)
        if f == 0:
            c.rect(5, 2, 2, 8, P['pbullet_mid'])
            c.rect(2, 5, 8, 2, P['pbullet_mid'])
            c.rect(4, 4, 4, 4, P['ivory'])
        elif f == 1:
            for dx, dy in ((-3, -3), (2, -3), (-3, 2), (2, 2)):
                c.rect(6 + dx, 6 + dy, 2, 2, P['ember_org'])
            c.rect(5, 5, 2, 2, P['pbullet_mid'])
        else:
            for dx, dy in ((-4, -2), (3, -4), (-2, 3), (3, 3)):
                c.rect(6 + dx, 6 + dy, 2, 1, P['ember_red'])
        c.add_outline(P['ink'])
        sprites[f'fx_hit_0{f}'] = c

    # 14. Explosion Burst (20x20, 4f)
    for f in range(4):
        c = Canvas(20, 20)
        if f == 0:
            c.ellipse(10, 10, 5, 5, P['ember_org'])
            c.ellipse(10, 10, 3, 3, P['ivory'])
        elif f == 1:
            c.ellipse(10, 10, 8, 8, P['ember_red'])
            c.ellipse(10, 10, 6, 6, P['ember_org'])
            c.ellipse(10, 10, 3.5, 3.5, P['pbullet_mid'])
        elif f == 2:
            # Hollow ring
            for y in range(20):
                for x in range(20):
                    d = math.hypot(x + 0.5 - 10, y + 0.5 - 10)
                    if 5.2 <= d <= 8.5:
                        c.set(x, y, P['ember_org'] if d < 6.8 else P['crim_mid'])
        else:
            for ang in range(0, 360, 45):
                rx = int(10 + math.cos(math.radians(ang)) * 7)
                ry = int(10 + math.sin(math.radians(ang)) * 7)
                c.rect(rx - 1, ry - 1, 2, 2, P['ash_light'])
        c.add_outline(P['ink'])
        sprites[f'fx_explode_0{f}'] = c

    # 15. Dash Ash Puff (16x16, 3f)
    for f in range(3):
        c = Canvas(16, 16)
        if f == 0:
            c.ellipse(8, 8, 5, 4, P['pale_ash'])
            c.ellipse(7, 7, 3, 2, P['ivory'])
        elif f == 1:
            c.ellipse(6, 7, 4, 3, P['bone_gray'])
            c.ellipse(10, 9, 3.5, 3, P['ash_light'])
        else:
            c.rect(4, 6, 3, 2, P['ash_mid'])
            c.rect(10, 9, 3, 2, P['ash_mid'])
        c.add_outline(P['ink'])
        sprites[f'fx_dash_0{f}'] = c

    # 16. Arcane Barrier Ring (32x32, 2f)
    for f in range(2):
        c = Canvas(32, 32)
        for y in range(32):
            for x in range(32):
                d = math.hypot(x + 0.5 - 16, y + 0.5 - 16)
                if 13.0 <= d <= 14.8:
                    col = P['frost_peak'] if ((x + y + f) % 3 == 0) else P['cyan_hi']
                    c.set(x, y, col)
        c.add_outline(P['cyan_deep'])
        sprites[f'fx_barrier_0{f}'] = c

    # 17. Soft ground shadow (20x8, 1f)
    sh = Canvas(20, 8)
    for y in range(8):
        for x in range(20):
            nx = (x + 0.5 - 10.0) / 9.5
            ny = (y + 0.5 - 4.0) / 3.5
            if nx * nx + ny * ny <= 1.0:
                sh.set(x, y, (11, 9, 16, 110))
    sprites['shadow_00'] = sh

    return sprites


def main():
    os.makedirs(OUT_FX_DIR, exist_ok=True)
    sprites = build_all_fx()
    for key, img in sprites.items():
        img.save_png(os.path.join(OUT_FX_DIR, f'{key}.png'))
    print(f'Generated {len(sprites)} projectile & combat FX sprites in art/source/fx/')


if __name__ == '__main__':
    main()
