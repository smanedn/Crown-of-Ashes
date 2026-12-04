"""Zero-dependency sprite atlas packer for Crown of Ashes.
Packs art/source/**/*.png into client/assets/atlases/<name>.png + <name>.json
and writes client/assets/atlases/manifest.json + art/review/phase2_pipeline.png.
"""
import json
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.dirname(__file__))

from pixlib import Canvas, load_palette, load_png, draw_text

SOURCE_DIR = os.path.join(ROOT, 'art', 'source')
OUT_DIR = os.path.join(ROOT, 'client', 'assets', 'atlases')
PAL_JSON = os.path.join(ROOT, 'art', 'palette', 'palette.json')
META_JSON = os.path.join(SOURCE_DIR, 'metadata.json')

FRAME_RE = re.compile(r'^(.+)_(\d{2})$')

SOURCE_FOLDERS = ('characters', 'enemies', 'bosses', 'tiles', 'items', 'fx', 'ui')


def default_pivot(key, folder, w, h):
    if folder == 'tiles':
        if 'door' in key:
            return [w // 2, h // 2]
        if 'trapdoor' in key:
            return [w // 2, h // 2]
        if 'prop_' in key:
            return [w // 2, h - 2]
        return [0, 0]
    if folder == 'characters':
        if 'portrait' in key:
            return [0, 0]
        return [w // 2, h - 4]  # feet anchor on 24x24 sprite
    if folder == 'enemies':
        if 'crown' in key:
            return [w // 2, h // 2]
        if '_death_' in key:
            return [w // 2, h // 2]
        return [w // 2, h - 3]
    if folder == 'bosses':
        if 'icon' in key:
            return [w // 2, h // 2]
        return [w // 2, h - 6]
    if folder == 'items':
        return [w // 2, h // 2]
    if folder == 'fx':
        return [w // 2, h // 2]
    if folder == 'ui':
        if 'logo' in key:
            return [w // 2, h // 2]
        return [0, 0]
    return [w // 2, h // 2]


def default_hitbox(key, folder):
    if folder == 'characters' and 'portrait' not in key:
        return {'r': 12}
    if folder == 'enemies':
        if '_tank_' in key:
            return {'r': 17}
        return {'r': 12}
    if folder == 'bosses' and 'icon' not in key:
        return {'r': 36}
    if folder == 'fx' and 'proj_' in key:
        return {'r': 5}
    return None


def default_anim_cfg(anim_key, folder):
    loop = True
    fps = 6
    events = []
    if 'telegraph' in anim_key or 'death' in anim_key or 'hurt' in anim_key or 'dash' in anim_key:
        loop = False
        fps = 8
    elif 'walk' in anim_key or (folder == 'enemies' and 'idle' in anim_key):
        fps = 8
    elif 'attack' in anim_key:
        loop = False
        fps = 10
        events = [{'frame': 1, 'name': 'fire'}]
    elif folder == 'characters' and 'idle' in anim_key:
        fps = 4
    elif folder == 'bosses' and 'idle' in anim_key:
        fps = 4
    return {'fps': fps, 'loop': loop, 'events': events}


def load_override_meta():
    if os.path.isfile(META_JSON):
        with open(META_JSON, encoding='utf-8') as f:
            return json.load(f)
    return {'frames': {}, 'animations': {}}


def collect_sprites():
    sprites = []
    for folder in SOURCE_FOLDERS:
        d = os.path.join(SOURCE_DIR, folder)
        if not os.path.isdir(d):
            continue
        for fn in sorted(os.listdir(d)):
            if not fn.endswith('.png'):
                continue
            key = fn[:-4]
            path = os.path.join(d, fn)
            img = load_png(path)
            sprites.append({
                'key': key,
                'folder': folder,
                'path': path,
                'img': img,
                'w': img.w,
                'h': img.h,
            })
    return sprites


def pack_shelf(items, max_width=512, pad=1):
    """Simple, deterministic shelf-packer sorted by height desc, width desc."""
    ordered = sorted(items, key=lambda s: (-s['h'], -s['w'], s['key']))
    # Pick smallest power-of-two width >= widest item
    widest = max((s['w'] + pad * 2 for s in ordered), default=64)
    atlas_w = 64
    while atlas_w < widest and atlas_w < max_width:
        atlas_w *= 2
    # Try to keep atlas reasonably square
    total_area = sum((s['w'] + pad * 2) * (s['h'] + pad * 2) for s in ordered)
    while atlas_w * atlas_w < total_area * 1.35 and atlas_w < max_width:
        atlas_w *= 2

    x = pad
    y = pad
    shelf_h = 0
    placements = []
    for s in ordered:
        w, h = s['w'], s['h']
        if x + w + pad > atlas_w:
            x = pad
            y += shelf_h + pad
            shelf_h = 0
        placements.append((s, x, y))
        x += w + pad
        if h > shelf_h:
            shelf_h = h

    raw_h = y + shelf_h + pad
    atlas_h = max(16, ((raw_h + 15) // 16) * 16)
    canvas = Canvas(atlas_w, atlas_h)
    for s, px, py in placements:
        canvas.blit(s['img'], px, py)
    return canvas, placements


def build_atlas(atlas_name, items, overrides):
    canvas, placements = pack_shelf(items)
    os.makedirs(OUT_DIR, exist_ok=True)
    png_name = f'{atlas_name}.png'
    json_name = f'{atlas_name}.json'
    canvas.save_png(os.path.join(OUT_DIR, png_name))

    frames = {}
    anim_buckets = {}

    for s, x, y in placements:
        key = s['key']
        ov = overrides.get('frames', {}).get(key, {})
        pivot = ov.get('pivot', default_pivot(key, s['folder'], s['w'], s['h']))
        entry = {
            'x': x,
            'y': y,
            'w': s['w'],
            'h': s['h'],
            'pivot': pivot,
            'folder': s['folder'],
        }
        hb = ov.get('hitbox', default_hitbox(key, s['folder']))
        if hb:
            entry['hitbox'] = hb
        frames[key] = entry

        m = FRAME_RE.match(key)
        if m:
            anim_key, frame_idx = m.group(1), int(m.group(2))
            anim_buckets.setdefault(anim_key, []).append((frame_idx, key, s['folder'], pivot))

    animations = {}
    for anim_key in sorted(anim_buckets.keys()):
        bucket = sorted(anim_buckets[anim_key], key=lambda t: t[0])
        folder = bucket[0][2]
        pivot = bucket[0][3]
        cfg = default_anim_cfg(anim_key, folder)
        ov = overrides.get('animations', {}).get(anim_key, {})
        anim_entry = {
            'frames': [t[1] for t in bucket],
            'fps': ov.get('fps', cfg['fps']),
            'loop': ov.get('loop', cfg['loop']),
            'pivot': ov.get('pivot', pivot),
        }
        events = ov.get('events', cfg['events'])
        if events:
            anim_entry['events'] = events
        animations[anim_key] = anim_entry

    atlas_doc = {
        'meta': {
            'name': atlas_name,
            'image': png_name,
            'size': {'w': canvas.w, 'h': canvas.h},
            'pixelRatio': 2,
            'frameCount': len(frames),
            'animCount': len(animations),
        },
        'frames': frames,
        'animations': animations,
    }
    with open(os.path.join(OUT_DIR, json_name), 'w', encoding='utf-8') as f:
        json.dump(atlas_doc, f, indent=2)
    return canvas, atlas_doc


def build_phase2_review_sheet(atlas_canvas, atlas_doc):
    """Save art/review/phase2_pipeline.png showing packed atlas + 1x/2x/3x/4x scale test."""
    _data, P, _ord = load_palette(PAL_JSON)
    W = max(780, atlas_canvas.w + 48)
    H = atlas_canvas.h + 260
    sheet = Canvas(W, H, P['void_dark'])
    sheet.rect_outline(3, 3, W - 6, H - 6, P['gold_dark'])

    draw_text(sheet, 'PHASE 2 PIPELINE: PACKED ATLAS & INTEGER SCALE CHECK (1X / 2X / 3X / 4X)', W // 2, 12, P['gold_hi'], scale=1, align='center')

    # Section 1: 1x / 2x / 3x / 4x crisp scale test of Vex + Re Melma
    draw_text(sheet, '1. INTEGER PIXEL SCALE VERIFICATION (NEAREST-NEIGHBOR, ZERO BLUR)', 20, 32, P['pale_ash'], scale=1)
    sheet.rect(20, 44, W - 40, 144, P['ash_dark'])
    sheet.rect_outline(20, 44, W - 40, 144, P['ash_mid'])

    vex0 = load_png(os.path.join(SOURCE_DIR, 'characters', 'char_vex_idle_00.png'))
    vex1 = load_png(os.path.join(SOURCE_DIR, 'characters', 'char_vex_idle_01.png'))
    rex0 = load_png(os.path.join(SOURCE_DIR, 'characters', 'char_rex_idle_00.png'))
    mira0 = load_png(os.path.join(SOURCE_DIR, 'characters', 'char_mira_idle_00.png'))

    sx = 38
    for sc in (1, 2, 3, 4):
        box_w = 24 * sc
        box_h = 24 * sc
        by = 160 - box_h
        sheet.rect(sx - 4, by - 4, box_w + 8, box_h + 8, P['earth_deep'])
        sheet.rect_outline(sx - 4, by - 4, box_w + 8, box_h + 8, P['ash_light'])
        sheet.blit(vex0, sx, by, scale=sc)
        draw_text(sheet, f'{sc}X', sx + box_w // 2, 172, P['gold_hi'], scale=1, align='center')
        sx += box_w + 26

    # Frame 0 -> Frame 1 animation comparison at 3x
    ax = sx + 12
    for label, spr in (('VEX F0', vex0), ('VEX F1', vex1), ('REX F0', rex0), ('MIRA F0', mira0)):
        if ax + 76 > W - 26:
            break
        sheet.rect(ax - 2, 86, 76, 76, P['earth_deep'])
        sheet.rect_outline(ax - 2, 86, 76, 76, P['ash_mid'])
        sheet.blit(spr, ax, 88, scale=3)
        draw_text(sheet, label, ax + 36, 172, P['bone_gray'], scale=1, align='center')
        ax += 88

    # Section 2: Packed Atlas preview with frame bounding outlines
    ay = 204
    meta = atlas_doc['meta']
    draw_text(
        sheet,
        f"2. PACKED ATLAS: CORE.PNG ({meta['size']['w']}X{meta['size']['h']}, {meta['frameCount']} FRAMES, {meta['animCount']} ANIMS)",
        20,
        ay,
        P['pale_ash'],
        scale=1,
    )
    ax0 = (W - atlas_canvas.w) // 2
    ay0 = ay + 16
    # Dark checker backing
    for y in range(atlas_canvas.h):
        for x in range(atlas_canvas.w):
            col = P['ink'] if ((x // 8 + y // 8) % 2 == 0) else P['void_dark']
            sheet.set(ax0 + x, ay0 + y, col)
    sheet.blit(atlas_canvas, ax0, ay0)
    sheet.rect_outline(ax0 - 1, ay0 - 1, atlas_canvas.w + 2, atlas_canvas.h + 2, P['gold_mid'])

    out_review = os.path.join(ROOT, 'art', 'review', 'phase2_pipeline.png')
    sheet.save_png(out_review)
    return out_review


def build_phase3_review_sheet():
    """Save art/review/phase3_roster_and_fx.png showing all 40 characters + silhouettes + portraits + all FX."""
    _data, P, _ord = load_palette(PAL_JSON)
    import generate_characters as gc
    chars = [spec[0] for spec in gc.CHARACTERS]

    cols = 10
    rows = 4
    cell_w = 104
    cell_h = 122
    W = cols * cell_w + 32
    H = 64 + rows * cell_h + 190
    sheet = Canvas(W, H, P['void_dark'])
    sheet.rect_outline(3, 3, W - 6, H - 6, P['gold_dark'])

    draw_text(
        sheet,
        'PHASE 3: ALL 40 PLAYABLE CHARACTERS (2X SPRITE + 1X SILHOUETTE + 48X48 PORTRAIT) & PROJECTILES / FX',
        W // 2,
        12,
        P['gold_hi'],
        scale=1,
        align='center',
    )
    draw_text(sheet, '1. FULL ROSTER SILHOUETTE & PORTRAIT AUDIT (39 CHARS / 40 SPRITES INCL. EOS & NOX)', 16, 30, P['pale_ash'], scale=1)

    for idx, cid in enumerate(chars):
        col = idx % cols
        row = idx // cols
        bx = 16 + col * cell_w
        by = 46 + row * cell_h
        sheet.rect(bx, by, cell_w - 4, cell_h - 4, P['ash_dark'])
        sheet.rect_outline(bx, by, cell_w - 4, cell_h - 4, P['ash_mid'])

        spr = load_png(os.path.join(SOURCE_DIR, 'characters', f'char_{cid}_idle_00.png'))
        por = load_png(os.path.join(SOURCE_DIR, 'characters', f'char_{cid}_portrait_00.png'))
        sheet.blit(spr, bx + 4, by + 16, scale=2)
        # Solid silhouette on pale ash badge
        sheet.rect(bx + 54, by + 16, 40, 44, P['pale_ash'])
        sheet.blit(spr.silhouette(P['ink']), bx + 62, by + 26, scale=1)
        # Native 48x48 portrait centered below
        sheet.blit(por, bx + 26, by + 64, scale=1)
        draw_text(sheet, cid[:10].upper(), bx + (cell_w - 4) // 2, by + 5, P['gold_hi'], scale=1, align='center')

    # Section 2: Projectiles & Combat FX strip
    fy = 46 + rows * cell_h + 10
    draw_text(sheet, '2. ALL PLAYER & ENEMY PROJECTILES + COMBAT FX (3X SCALE - RESERVED MAGENTA = ENEMY THREATS)', 16, fy, P['pale_ash'], scale=1)
    sheet.rect(16, fy + 14, W - 32, 146, P['earth_deep'])
    sheet.rect_outline(16, fy + 14, W - 32, 146, P['ash_mid'])

    fx_items = [
        ('STD', 'proj_player_00'),
        ('PIERCE', 'proj_pierce_00'),
        ('BOOM', 'proj_explode_00'),
        ('FROST', 'proj_freeze_00'),
        ('POISON', 'proj_poison_00'),
        ('BURN', 'proj_burn_00'),
        ('HOMING', 'proj_homing_00'),
        ('BOUNCE', 'proj_bounce_00'),
        ('SPLIT', 'proj_split_00'),
        ('ENEMY!', 'proj_enemy_00'),
        ('BOSS!', 'proj_boss_00'),
    ]
    px = 30
    for lbl, fk in fx_items:
        img = load_png(os.path.join(SOURCE_DIR, 'fx', f'{fk}.png'))
        sheet.blit(img, px + (36 - img.w * 3) // 2, fy + 26 + (30 - img.h * 3) // 2, scale=3)
        col = P['ebullet_mid'] if lbl.endswith('!') else P['bone_gray']
        draw_text(sheet, lbl, px + 18, fy + 64, col, scale=1, align='center')
        px += 90

    # Combat FX sequences row
    fx_seqs = [
        ('MUZZLE', ['fx_muzzle_00', 'fx_muzzle_01']),
        ('HIT SPARK', ['fx_hit_00', 'fx_hit_01', 'fx_hit_02']),
        ('EXPLOSION', ['fx_explode_00', 'fx_explode_01', 'fx_explode_02', 'fx_explode_03']),
        ('DASH PUFF', ['fx_dash_00', 'fx_dash_01', 'fx_dash_02']),
        ('BARRIER', ['fx_barrier_00', 'fx_barrier_01']),
    ]
    qx = 30
    for lbl, frames in fx_seqs:
        start_x = qx
        for fk in frames:
            img = load_png(os.path.join(SOURCE_DIR, 'fx', f'{fk}.png'))
            sc = 2 if img.w >= 20 else 3
            sheet.blit(img, qx, fy + 82 + (64 - img.h * sc) // 2, scale=sc)
            qx += img.w * sc + 8
        draw_text(sheet, lbl, (start_x + qx - 8) // 2, fy + 148, P['gold_hi'], scale=1, align='center')
        qx += 28

    out_path = os.path.join(ROOT, 'art', 'review', 'phase3_roster_and_fx.png')
    sheet.save_png(out_path)
    return out_path


def build_phase4_review_sheet():
    """Save art/review/phase4_enemies.png showing all 8 enemy families: idle, telegraph, hurt, death & silhouettes."""
    _data, P, _ord = load_palette(PAL_JSON)
    fams = [
        ('normal',  'ASH CRAWLER (20X20)'),
        ('fast',    'CINDER MITE (16X16)'),
        ('tank',    'SLAG BRUTE (24X24)'),
        ('shooter', 'EMBER SPITTER (20X20)'),
        ('bomber',  'PYRE LOBBER (20X20)'),
        ('healer',  'ASH ACOLYTE (20X20)'),
        ('shield',  'IRON BULWARK (24X24)'),
        ('mini',    'MINION IMP (16X16)'),
    ]
    W = 940
    row_h = 84
    H = 68 + len(fams) * row_h + 70
    sheet = Canvas(W, H, P['void_dark'])
    sheet.rect_outline(3, 3, W - 6, H - 6, P['gold_dark'])

    draw_text(sheet, 'PHASE 4: ALL 8 ENEMY FAMILIES (IDLE / TELEGRAPH / HURT / DEATH + SILHOUETTE)', W // 2, 12, P['gold_hi'], scale=1, align='center')
    draw_text(sheet, 'FAMILY                    IDLE (2X)        TELEGRAPH WINDUP (2X)      HURT    DEATH SEQUENCE (2X)                SIL', 20, 32, P['pale_ash'], scale=1)

    for idx, (fam, label) in enumerate(fams):
        by = 48 + idx * row_h
        sheet.rect(16, by, W - 32, row_h - 6, P['ash_dark'])
        sheet.rect_outline(16, by, W - 32, row_h - 6, P['ash_mid'])
        draw_text(sheet, label, 24, by + 34, P['gold_hi'], scale=1)

        # Idle 0 & 2 at 2x
        id0 = load_png(os.path.join(SOURCE_DIR, 'enemies', f'enemy_{fam}_idle_00.png'))
        id2 = load_png(os.path.join(SOURCE_DIR, 'enemies', f'enemy_{fam}_idle_02.png'))
        cy = by + (row_h - 6 - id0.h * 2) // 2
        sheet.blit(id0, 174, cy, scale=2)
        sheet.blit(id2, 228, cy, scale=2)

        # Telegraph 0, 1, 2 at 2x
        for tf in range(3):
            timg = load_png(os.path.join(SOURCE_DIR, 'enemies', f'enemy_{fam}_telegraph_0{tf}.png'))
            sheet.blit(timg, 296 + tf * 54, cy, scale=2)

        # Hurt at 2x
        himg = load_png(os.path.join(SOURCE_DIR, 'enemies', f'enemy_{fam}_hurt_00.png'))
        sheet.blit(himg, 472, cy, scale=2)

        # Death 0..4 at 2x
        for df in range(5):
            dimg = load_png(os.path.join(SOURCE_DIR, 'enemies', f'enemy_{fam}_death_0{df}.png'))
            sheet.blit(dimg, 536 + df * 52, cy, scale=2)

        # 1x Silhouette on pale ash
        sheet.rect(816, by + 12, 92, 54, P['pale_ash'])
        sheet.blit(id0.silhouette(P['ink']), 816 + (92 - id0.w * 2) // 2, by + 12 + (54 - id0.h * 2) // 2, scale=2)

    # Elite Crown strip at bottom
    ey = 48 + len(fams) * row_h + 8
    sheet.rect(16, ey, W - 32, 50, P['earth_deep'])
    sheet.rect_outline(16, ey, W - 32, 50, P['gold_mid'])
    draw_text(sheet, 'ELITE OVERLAY (CROWN 2F + SAMPLE ELITE BRUTE):', 26, ey + 21, P['gold_hi'], scale=1)
    cr0 = load_png(os.path.join(SOURCE_DIR, 'enemies', 'enemy_elite_crown_00.png'))
    cr1 = load_png(os.path.join(SOURCE_DIR, 'enemies', 'enemy_elite_crown_01.png'))
    tk0 = load_png(os.path.join(SOURCE_DIR, 'enemies', 'enemy_tank_idle_00.png'))
    sheet.blit(cr0, 340, ey + 15, scale=2)
    sheet.blit(cr1, 386, ey + 15, scale=2)
    sheet.blit(tk0, 460, ey + 6, scale=2)
    sheet.blit(cr0, 468, ey - 2, scale=2)

    out_path = os.path.join(ROOT, 'art', 'review', 'phase4_enemies.png')
    sheet.save_png(out_path)
    return out_path


def main():
    overrides = load_override_meta()
    sprites = collect_sprites()
    if not sprites:
        print('ERROR: No source PNGs found in art/source/')
        sys.exit(1)

    # Split cleanly into category atlases for fast loading & compact textures
    groups = {
        'core': [],
        'characters': [],
        'portraits': [],
        'enemies': [],
    }
    for s in sprites:
        if s['folder'] == 'characters' and '_portrait_' in s['key']:
            groups['portraits'].append(s)
        elif s['folder'] == 'characters':
            groups['characters'].append(s)
        elif s['folder'] == 'enemies':
            groups['enemies'].append(s)
        else:
            groups['core'].append(s)

    manifest_atlases = []
    core_canvas = None
    core_doc = None
    total_frames = 0
    total_anims = 0

    for name in ('core', 'characters', 'portraits', 'enemies'):
        items = groups[name]
        if not items:
            continue
        canvas, doc = build_atlas(name, items, overrides)
        if name == 'core':
            core_canvas, core_doc = canvas, doc
        total_frames += doc['meta']['frameCount']
        total_anims += doc['meta']['animCount']
        manifest_atlases.append({
            'name': name,
            'json': f'{name}.json',
            'image': f'{name}.png',
            'frameCount': doc['meta']['frameCount'],
            'animCount': doc['meta']['animCount'],
        })
        print(f"  atlas '{name}': {canvas.w}x{canvas.h} ({doc['meta']['frameCount']} frames, {doc['meta']['animCount']} anims)")

    manifest = {
        'version': 1,
        'pixelRatio': 2,
        'virtualSize': {'w': 360, 'h': 280},
        'atlases': manifest_atlases,
    }
    with open(os.path.join(OUT_DIR, 'manifest.json'), 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=2)

    if core_canvas and core_doc:
        build_phase2_review_sheet(core_canvas, core_doc)
    build_phase3_review_sheet()
    p4_review = build_phase4_review_sheet()
    print(f'Total packed: {total_frames} frames & {total_anims} animations across {len(manifest_atlases)} atlases + {os.path.relpath(p4_review, ROOT)}')


if __name__ == '__main__':
    main()
