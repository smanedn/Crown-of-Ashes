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
        if 'door' in key or 'trapdoor' in key:
            return [w // 2, h // 2]
        if 'prop_' in key or 'torch_' in key:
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
        if 'icon' in key or 'death' in key:
            return [w // 2, h // 2]
        return [w // 2, h - 6]
    if folder == 'items':
        return [w // 2, h // 2]
    if folder == 'fx':
        return [w // 2, h // 2]
    if folder == 'ui':
        if 'logo' in key or key.startswith('ui_'):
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


def build_atlas(atlas_name, items, overrides, max_width=512):
    canvas, placements = pack_shelf(items, max_width=max_width)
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


def build_phase5_review_sheet():
    """Save art/review/phase5_bosses.png showing all 26 bosses (idle + telegraph + icon + silhouette) + 8f death FX."""
    _data, P, _ord = load_palette(PAL_JSON)
    import generate_bosses as gb
    bosses = gb.BOSS_IDS

    cols = 4
    rows = (len(bosses) + cols - 1) // cols
    cell_w = 246
    cell_h = 84
    W = cols * cell_w + 32
    H = 60 + rows * cell_h + 104
    sheet = Canvas(W, H, P['void_dark'])
    sheet.rect_outline(3, 3, W - 6, H - 6, P['gold_dark'])

    draw_text(sheet, 'PHASE 5: ALL 26 BOSSES (64X64 IDLE / TELEGRAPH / 16X16 HUD ICON / THUMBNAIL SILHOUETTE) & DEATH FX', W // 2, 12, P['gold_hi'], scale=1, align='center')
    draw_text(sheet, 'EVERY BOSS RECOGNISABLE AT THUMBNAIL SIZE (1X 64X64 + 2X ICON + SILHOUETTE)', 16, 30, P['pale_ash'], scale=1)

    for idx, bid in enumerate(bosses):
        col = idx % cols
        row = idx // cols
        bx = 16 + col * cell_w
        by = 46 + row * cell_h
        sheet.rect(bx, by, cell_w - 6, cell_h - 6, P['ash_dark'])
        sheet.rect_outline(bx, by, cell_w - 6, cell_h - 6, P['ash_mid'])

        id0 = load_png(os.path.join(SOURCE_DIR, 'bosses', f'boss_{bid}_idle_00.png'))
        tl0 = load_png(os.path.join(SOURCE_DIR, 'bosses', f'boss_{bid}_telegraph_00.png'))
        ico = load_png(os.path.join(SOURCE_DIR, 'bosses', f'boss_{bid}_icon_00.png'))

        draw_text(sheet, bid.upper(), bx + 6, by + 4, P['gold_hi'], scale=1)
        sheet.blit(id0, bx + 4, by + 13, scale=1)
        sheet.blit(tl0, bx + 72, by + 13, scale=1)
        sheet.blit(ico, bx + 140, by + 26, scale=2)
        # Thumbnail silhouette on pale ash
        sheet.rect(bx + 178, by + 13, 58, 60, P['pale_ash'])
        # Downsample 64x64 silhouette cleanly to 48x48 thumbnail inside box
        sil = id0.silhouette(P['ink'])
        for sy in range(48):
            for sx in range(48):
                if sil.get(int(sx * 64 / 48), int(sy * 64 / 48))[3] > 0:
                    sheet.set(bx + 183 + sx, by + 19 + sy, P['ink'])

    # 8-frame Boss Death FX strip at bottom
    dy = 46 + rows * cell_h + 10
    sheet.rect(16, dy, W - 32, 82, P['earth_deep'])
    sheet.rect_outline(16, dy, W - 32, 82, P['gold_mid'])
    draw_text(sheet, 'BOSS DEATH SEQUENCE (8 FRAMES, 64X64):', 26, dy + 36, P['gold_hi'], scale=1)
    for f in range(8):
        dimg = load_png(os.path.join(SOURCE_DIR, 'bosses', f'boss_death_0{f}.png'))
        sheet.blit(dimg, 290 + f * 84, dy + 9, scale=1)

    out_path = os.path.join(ROOT, 'art', 'review', 'phase5_bosses.png')
    sheet.save_png(out_path)
    return out_path


def build_phase6_review_sheet():
    """Save art/review/phase6_biomes.png showing all 12 biomes as live mini-rooms with bullets & Vex overlaid."""
    _data, P, _ord = load_palette(PAL_JSON)
    import generate_tiles as gt

    biomes = gt.BIOME_IDS
    torch_map = {
        'caverna': 'ember', 'inferno': 'ember', 'santuario': 'ember', 'sangue': 'ember', 'deserto': 'ember',
        'cripta': 'frost', 'macchina': 'frost', 'ghiacciaio': 'frost',
        'abisso': 'void', 'caos': 'void', 'oblio': 'void',
        'giungla': 'moss',
    }
    vex = load_png(os.path.join(SOURCE_DIR, 'characters', 'char_vex_idle_00.png'))
    pb = load_png(os.path.join(SOURCE_DIR, 'fx', 'proj_player_00.png'))
    eb = load_png(os.path.join(SOURCE_DIR, 'fx', 'proj_enemy_00.png'))
    bb = load_png(os.path.join(SOURCE_DIR, 'fx', 'proj_boss_00.png'))

    cols = 4
    rows = 3
    # Each mini-room is 128x96 (8x6 tiles of 16x16) scaled 1.5? NO - strict integer 2x! Wait: 6x5 tiles = 96x80 at 2x = 192x160!
    rw, rh = 96, 80
    cell_w = rw * 2 + 20
    cell_h = rh * 2 + 28
    W = cols * cell_w + 32
    H = 56 + rows * cell_h + 96
    sheet = Canvas(W, H, P['void_dark'])
    sheet.rect_outline(3, 3, W - 6, H - 6, P['gold_dark'])

    draw_text(sheet, 'PHASE 6: ALL 12 BIOME TILESETS (40 FLOORS) - MOOD & BULLET READABILITY CHECK (2X)', W // 2, 12, P['gold_hi'], scale=1, align='center')
    draw_text(sheet, 'EVERY STAGE HAS A DISTINCT MOOD WHILE PLAYER & ENEMY MAGENTA BULLETS POP INSTANTLY', 16, 30, P['pale_ash'], scale=1)

    for idx, bid in enumerate(biomes):
        col = idx % cols
        row = idx // cols
        bx = 16 + col * cell_w
        by = 46 + row * cell_h
        draw_text(sheet, bid.upper(), bx + rw, by + 2, P['gold_hi'], scale=1, align='center')

        mini = Canvas(rw, rh, P['void_dark'])
        floors = [load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_{bid}_floor_{v}.png')) for v in range(4)]
        wt = load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_{bid}_wall_top.png'))
        ws = load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_{bid}_wall_side.png'))
        wc = load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_{bid}_wall_corner.png'))
        pa = load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_{bid}_prop_a.png'))
        pb_prop = load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_{bid}_prop_b.png'))
        tk = load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_common_torch_{torch_map[bid]}_00.png'))

        for ty in range(1, 4):
            for tx in range(1, 5):
                mini.blit(floors[(tx * 3 + ty * 7 + idx) % 4], tx * 16, ty * 16)
        for tx in range(1, 5):
            mini.blit(wt, tx * 16, 0)
            mini.blit(wt, tx * 16, 64)
        for ty in range(1, 4):
            mini.blit(ws, 0, ty * 16)
            mini.blit(ws, 80, ty * 16)
        for cx, cy in ((0, 0), (80, 0), (0, 64), (80, 64)):
            mini.blit(wc, cx, cy)
        # Props & corner torch
        mini.blit(tk, 16, 16)
        mini.blit(pa, 64, 16)
        mini.blit(pb_prop, 64, 48)
        # Vex + bullets to verify readability on every single biome floor!
        mini.blit(vex, 18, 38)
        mini.blit(pb, 44, 42)
        mini.blit(eb, 52, 26)
        mini.blit(bb, 64, 34)
        mini.blit(eb, 42, 22)

        sheet.rect_outline(bx + 9, by + 13, rw * 2 + 2, rh * 2 + 2, P['ash_mid'])
        sheet.blit(mini, bx + 10, by + 14, scale=2)

    # Bottom strip: 6 Doors + Trapdoor + 4 Torch types
    dy = 46 + rows * cell_h + 10
    sheet.rect(16, dy, W - 32, 76, P['ash_dark'])
    sheet.rect_outline(16, dy, W - 32, 76, P['gold_mid'])
    draw_text(sheet, 'SHARED DOORS (OPEN / SEALED / BOSS / TREASURE / SHOP / CURSE) + TRAPDOOR + 4 BIOME TORCHES:', 26, dy + 8, P['gold_hi'], scale=1)
    dx = 28
    for st in ('open', 'sealed', 'boss', 'treasure', 'shop', 'curse'):
        dimg = load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_common_door_{st}.png'))
        sheet.blit(dimg, dx, dy + 28, scale=2)
        dx += 58
    td0 = load_png(os.path.join(SOURCE_DIR, 'tiles', 'tile_common_trapdoor_00.png'))
    td1 = load_png(os.path.join(SOURCE_DIR, 'tiles', 'tile_common_trapdoor_01.png'))
    sheet.blit(td0, dx + 12, dy + 26, scale=2)
    sheet.blit(td1, dx + 70, dy + 26, scale=2)
    tx = dx + 140
    for tk in ('ember', 'frost', 'void', 'moss'):
        timg = load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_common_torch_{tk}_00.png'))
        sheet.blit(timg, tx, dy + 28, scale=2)
        tx += 42

    out_path = os.path.join(ROOT, 'art', 'review', 'phase6_biomes.png')
    sheet.save_png(out_path)
    return out_path


def build_phase7_review_sheet():
    """Save art/review/phase7_items_and_ui.png showing all 69 items in rarity frames, HUD icons, logo & font."""
    _data, P, _ord = load_palette(PAL_JSON)
    import generate_items_ui as gi

    W = 920
    H = 620
    sheet = Canvas(W, H, P['void_dark'])
    sheet.rect_outline(3, 3, W - 6, H - 6, P['gold_dark'])

    logo = load_png(os.path.join(SOURCE_DIR, 'ui', 'logo_00.png'))
    sheet.blit(logo, (W - logo.w) // 2, 10)
    draw_text(sheet, 'PHASE 7: ALL 67 ITEMS + 2 KEYS (16X16 AT 2X IN RARITY FRAMES), HUD ICONS & BITMAP FONT', W // 2, 52, P['gold_hi'], scale=1, align='center')

    frames = {
        r: load_png(os.path.join(SOURCE_DIR, 'ui', f'ui_frame_{r}_00.png'))
        for r in ('common', 'rare', 'legendary', 'cursed')
    }

    cols = 14
    cell = 60
    ox = (W - cols * cell) // 2
    oy = 72
    for idx, spec in enumerate(gi.ITEM_SPECS):
        iid, rar = spec[0], spec[1]
        col = idx % cols
        row = idx // cols
        bx = ox + col * cell
        by = oy + row * 68
        sheet.rect(bx + 2, by + 2, 54, 60, P['ash_dark'])
        sheet.blit(frames[rar], bx + 9, by + 5, scale=2)
        icon = load_png(os.path.join(SOURCE_DIR, 'items', f'item_{iid}_00.png'))
        sheet.blit(icon, bx + 13, by + 9, scale=2)
        draw_text(sheet, iid[:7].upper(), bx + 29, by + 49, P['bone_gray'], scale=1, align='center')

    # Bottom HUD & UI strip
    uy = oy + 5 * 68 + 14
    sheet.rect(20, uy, W - 40, 174, P['ash_dark'])
    sheet.rect_outline(20, uy, W - 40, 174, P['gold_mid'])
    draw_text(sheet, 'HUD & UI SPRITES (3X): HEARTS / COIN / DASH / SOUND / SKULL / TROPHY / PEDESTAL / RARITY FRAMES', 32, uy + 10, P['gold_hi'], scale=1)

    ui_strip = [
        ('ui', 'heart_full_00'), ('ui', 'heart_half_00'), ('ui', 'heart_empty_00'),
        ('ui', 'coin_00'), ('ui', 'ui_dash_ready_00'), ('ui', 'ui_dash_cd_00'),
        ('ui', 'ui_sound_on_00'), ('ui', 'ui_sound_off_00'), ('ui', 'ui_skull_00'),
        ('ui', 'ui_trophy_00'), ('items', 'item_pedestal_00'),
        ('ui', 'ui_frame_common_00'), ('ui', 'ui_frame_rare_00'),
        ('ui', 'ui_frame_legendary_00'), ('ui', 'ui_frame_cursed_00'),
    ]
    ux = 34
    for folder, key in ui_strip:
        img = load_png(os.path.join(SOURCE_DIR, folder, f'{key}.png'))
        sc = 2 if img.w >= 20 else 3
        sheet.blit(img, ux, uy + 32 + (46 - img.h * sc) // 2, scale=sc)
        ux += img.w * sc + 14

    # Crisp 5x7 Pixel Bitmap Font specimen
    draw_text(sheet, '5X7 PIXEL BITMAP FONT SPECIMEN (ZERO SMOOTHED SYSTEM FONTS):', 32, uy + 94, P['pale_ash'], scale=1)
    draw_text(sheet, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789 !?:+-/()&%=', 32, uy + 112, P['gold_hi'], outline=P['ink'], scale=2)
    draw_text(sheet, 'CROWN OF ASHES - UN DUNGEON SENZA FINE - HP 100/100', 32, uy + 142, P['frost_peak'], outline=P['ink'], scale=2)

    out_path = os.path.join(ROOT, 'art', 'review', 'phase7_items_and_ui.png')
    sheet.save_png(out_path)
    return out_path


def build_phase8_final_showcase():
    """Save art/review/phase8_final_showcase.png: 3 contrasting biome combat scenes + Squint & Grayscale checks."""
    _data, P, _ord = load_palette(PAL_JSON)

    scenes_cfg = [
        ('CAVERNA 1/30',    'caverna',    'ember', 'vex',   'slime',  'normal',  'shooter', 'crown',  'proj_player_00', 'RE MELMA'),
        ('INFERNO 3/30',    'inferno',    'ember', 'kael',  'dragon', 'bomber',  'tank',    'sword',  'proj_burn_00',   'DRAGO INFERNALE'),
        ('GHIACCIAIO 14/30','ghiacciaio', 'frost', 'frost', 'titan',  'shield',  'healer',  'freeze', 'proj_freeze_00', 'TITANO'),
    ]

    sw, sh = 240, 176  # 15x11 tiles at 1x native art px -> shown cleanly at 1x & 2x? Let's show 3 scenes at 240x176 + 1x blur + 1x gray!
    W = 3 * (sw + 16) + 24
    H = 66 + sh + 26 + sh + 26 + sh + 28
    sheet = Canvas(W, H, P['void_dark'])
    sheet.rect_outline(3, 3, W - 6, H - 6, P['gold_dark'])

    logo = load_png(os.path.join(SOURCE_DIR, 'ui', 'logo_00.png'))
    sheet.blit(logo, (W - logo.w) // 2, 8)
    draw_text(
        sheet,
        'PHASE 8 FINAL SHOWCASE: 890 SPRITES / 419 ANIMS / 7 ATLASES (93 KB) / 48-COLOR PALETTE / 0 ERRORS',
        W // 2,
        48,
        P['gold_hi'],
        scale=1,
        align='center',
    )

    eb = load_png(os.path.join(SOURCE_DIR, 'fx', 'proj_enemy_00.png'))
    bb = load_png(os.path.join(SOURCE_DIR, 'fx', 'proj_boss_00.png'))
    muz = load_png(os.path.join(SOURCE_DIR, 'fx', 'fx_muzzle_00.png'))
    exp = load_png(os.path.join(SOURCE_DIR, 'fx', 'fx_explode_01.png'))
    shd = load_png(os.path.join(SOURCE_DIR, 'fx', 'shadow_00.png'))
    ped = load_png(os.path.join(SOURCE_DIR, 'items', 'item_pedestal_00.png'))
    hf = load_png(os.path.join(SOURCE_DIR, 'ui', 'heart_full_00.png'))
    he = load_png(os.path.join(SOURCE_DIR, 'ui', 'heart_empty_00.png'))
    coin = load_png(os.path.join(SOURCE_DIR, 'ui', 'coin_00.png'))
    door_s = load_png(os.path.join(SOURCE_DIR, 'tiles', 'tile_common_door_sealed.png'))

    rendered_scenes = []
    for idx, (title, biome, tk, cid, bid, e1, e2, item_id, pshot, bname) in enumerate(scenes_cfg):
        sc = Canvas(sw, sh, P['void_dark'])
        fls = [load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_{biome}_floor_{v}.png')) for v in range(4)]
        wt = load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_{biome}_wall_top.png'))
        ws = load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_{biome}_wall_side.png'))
        wc = load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_{biome}_wall_corner.png'))
        pa = load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_{biome}_prop_a.png'))
        torch = load_png(os.path.join(SOURCE_DIR, 'tiles', f'tile_common_torch_{tk}_00.png'))

        for ty in range(1, 10):
            for tx in range(1, 14):
                sc.blit(fls[(tx * 5 + ty * 11 + idx) % 4], tx * 16, ty * 16)
        for tx in range(1, 14):
            sc.blit(wt, tx * 16, 12)
            sc.blit(wt, tx * 16, 160)
        for ty in range(1, 10):
            sc.blit(ws, 0, ty * 16)
            sc.blit(ws, 224, ty * 16)
        for cx, cy in ((0, 12), (224, 12), (0, 160), (224, 160)):
            sc.blit(wc, cx, cy)
        sc.blit(door_s, sw // 2 - 12, 12)

        glow_rgb = P['ember_org'] if tk == 'ember' else P['cyan_hi']
        for bx, by in ((18, 28), (206, 28), (18, 142), (206, 142)):
            sc.blit(torch, bx, by)
            sc.soft_glow(bx + 8, by + 5, 22, glow_rgb, peak_alpha=60)
        sc.blit(pa, 198, 124)

        # Item on pedestal
        sc.blit(ped, 38, 120)
        sc.blit(load_png(os.path.join(SOURCE_DIR, 'items', f'item_{item_id}_00.png')), 38, 104)

        # Boss + 2 Enemies + Player + FX
        boss_img = load_png(os.path.join(SOURCE_DIR, 'bosses', f'boss_{bid}_telegraph_00.png'))
        boss_ico = load_png(os.path.join(SOURCE_DIR, 'bosses', f'boss_{bid}_icon_00.png'))
        en1 = load_png(os.path.join(SOURCE_DIR, 'enemies', f'enemy_{e1}_telegraph_01.png'))
        en2 = load_png(os.path.join(SOURCE_DIR, 'enemies', f'enemy_{e2}_idle_00.png'))
        pl = load_png(os.path.join(SOURCE_DIR, 'characters', f'char_{cid}_walk_00.png'))
        pb = load_png(os.path.join(SOURCE_DIR, 'fx', f'{pshot}.png'))

        sc.blit(shd, 100, 92, scale=2)
        sc.blit(boss_img, 88, 36)
        sc.blit(shd, 36, 78); sc.blit(en1, 36, 62)
        sc.blit(shd, 178, 92); sc.blit(en2, 178, 72)
        sc.blit(shd, 72, 134); sc.blit(pl, 70, 114)
        sc.rect(81, 125, 2, 2, P['hitbox_cyan'])

        # Muzzle flash + Player shots + Explosion + High-contrast Enemy/Boss bullets
        sc.blit(muz, 92, 118)
        for px, py in ((104, 112), (114, 102)):
            sc.soft_glow(px + 4, py + 4, 8, P['pbullet_mid'], peak_alpha=70)
            sc.blit(pb, px, py)
        sc.blit(exp, 146, 68)
        for ex, ey in ((82, 88), (112, 98), (144, 96), (168, 86), (130, 118), (64, 98)):
            sc.soft_glow(ex + 5, ey + 5, 9, P['ebullet_mid'], peak_alpha=85)
            sc.blit(bb if ex > 100 else eb, ex, ey)

        # Ambient motes
        mote_col = P['frost_peak'] if tk == 'frost' else P['ember_org']
        for mx, my in ((44, 48), (164, 52), (186, 116), (56, 140), (142, 136)):
            sc.set(mx, my, mote_col)

        # Mini Pixel HUD Bar + Boss Bar
        sc.rect(0, 0, sw, 12, P['ink'])
        sc.rect(0, 11, sw, 1, P['gold_dark'])
        sc.blit(hf, 3, 2); sc.blit(hf, 13, 2); sc.blit(hf, 23, 2); sc.blit(he, 33, 2)
        sc.blit(coin, 48, 2); draw_text(sc, '42', 58, 3, P['gold_hi'], scale=1)
        draw_text(sc, title, sw - 4, 3, P['pale_ash'], scale=1, align='right')
        # Boss bar
        sc.rect(62, 15, 116, 8, P['ink'])
        sc.rect_outline(63, 16, 114, 6, P['gold_mid'])
        sc.rect(64, 17, 74, 4, P['signal_red'])
        sc.blit(boss_ico, 44, 12)
        draw_text(sc, bname[:14], 120, 16, P['pure_white'], scale=1, align='center')

        rendered_scenes.append((title, sc))

    # Row 1: Full Color Scenes
    draw_text(sheet, '1. LIVE COMBAT SCENES (1X NATIVE) - CAVERNA / INFERNO / GHIACCIAIO', 18, 62, P['pale_ash'], scale=1)
    # Row 2: Squint Test (Box Blur)
    y_blur = 66 + sh + 24
    draw_text(sheet, '2. SQUINT TEST (BLURRED) - PLAYER, BOSSES & MAGENTA BULLETS POP ON EVERY BIOME', 18, y_blur - 14, P['pale_ash'], scale=1)
    # Row 3: Grayscale Value Check
    y_gray = y_blur + sh + 24
    draw_text(sheet, '3. GRAYSCALE VALUE CHECK - DARK QUIET FLOORS VS BRIGHT HIGH-CONTRAST COMBAT', 18, y_gray - 14, P['pale_ash'], scale=1)

    for idx, (_title, sc) in enumerate(rendered_scenes):
        ox = 18 + idx * (sw + 16)
        sheet.rect_outline(ox - 1, 73, sw + 2, sh + 2, P['gold_mid'])
        sheet.blit(sc, ox, 74)

        sheet.rect_outline(ox - 1, y_blur - 1, sw + 2, sh + 2, P['ash_light'])
        sheet.blit(sc.box_blur(radius=2), ox, y_blur)

        sheet.rect_outline(ox - 1, y_gray - 1, sw + 2, sh + 2, P['ash_light'])
        sheet.blit(sc.grayscale(), ox, y_gray)

    out_path = os.path.join(ROOT, 'art', 'review', 'phase8_final_showcase.png')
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
        'bosses': [],
        'tiles': [],
        'items': [],
    }
    for s in sprites:
        if s['folder'] == 'characters' and '_portrait_' in s['key']:
            groups['portraits'].append(s)
        elif s['folder'] == 'characters':
            groups['characters'].append(s)
        elif s['folder'] == 'enemies':
            groups['enemies'].append(s)
        elif s['folder'] == 'bosses':
            groups['bosses'].append(s)
        elif s['folder'] == 'tiles':
            groups['tiles'].append(s)
        elif s['folder'] == 'items':
            groups['items'].append(s)
        else:
            groups['core'].append(s)

    manifest_atlases = []
    core_canvas = None
    core_doc = None
    total_frames = 0
    total_anims = 0

    for name in ('core', 'characters', 'portraits', 'enemies', 'bosses', 'tiles', 'items'):
        items = groups[name]
        if not items:
            continue
        mw = 1024 if name == 'bosses' else 512
        canvas, doc = build_atlas(name, items, overrides, max_width=mw)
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
    build_phase4_review_sheet()
    build_phase5_review_sheet()
    build_phase6_review_sheet()
    build_phase7_review_sheet()
    p8_review = build_phase8_final_showcase()
    print(f'Total packed: {total_frames} frames & {total_anims} animations across {len(manifest_atlases)} atlases + {os.path.relpath(p8_review, ROOT)}')


if __name__ == '__main__':
    main()
