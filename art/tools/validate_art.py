"""Automated art quality-gate validator for Crown of Ashes.
Run before every commit: python art/tools/validate_art.py

Checks:
1. Master palette <= 48 colors and every opaque pixel in every source PNG is in palette.json.
2. Background tiles never use the 6 reserved gameplay signal colors.
3. Naming convention compliance across art/source/**/*.png.
4. Outline presence & isolated stray-pixel hygiene checks.
5. Animation frame-size consistency, valid pivots, and zero missing/unused atlas keys.
"""
import json
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.dirname(__file__))

from pixlib import load_palette, load_png

PAL_JSON = os.path.join(ROOT, 'art', 'palette', 'palette.json')
SOURCE_DIR = os.path.join(ROOT, 'art', 'source')
ATLAS_DIR = os.path.join(ROOT, 'client', 'assets', 'atlases')

SOURCE_FOLDERS = ('characters', 'enemies', 'bosses', 'tiles', 'items', 'fx', 'ui')

# Naming patterns:
#  - Standard sprites/frames: <family>_<name>_<anim>_<frame>.png  (or <family>_<name>_<frame>.png for single-pose UI/FX/items)
#  - Tiles: tile_<biome>_<part>.png
NAME_PATTERNS = {
    'characters': re.compile(r'^char_[a-z0-9]+_[a-z0-9]+_\d{2}\.png$'),
    'enemies': re.compile(r'^enemy_[a-z0-9]+_[a-z0-9]+_\d{2}\.png$'),
    'bosses': re.compile(r'^boss_[a-z0-9]+(?:_[a-z0-9]+)?_\d{2}\.png$'),
    'tiles': re.compile(r'^tile_[a-z0-9]+_[a-z0-9_]+\.png$'),
    'items': re.compile(r'^item_[a-z0-9]+(?:_[a-z0-9]+)?_\d{2}\.png$'),
    'fx': re.compile(r'^[a-z0-9]+(?:_[a-z0-9]+)?_\d{2}\.png$'),
    'ui': re.compile(r'^[a-z0-9]+(?:_[a-z0-9]+){0,3}_\d{2}\.png$'),
}

SOFT_ALPHA_ALLOWLIST = {'shadow_00'}


def check_outline_and_strays(img, key, folder, dark_colors):
    """Verify outline presence on sprites and flag isolated single opaque pixels."""
    warnings = []
    errors = []

    if folder == 'tiles' or key in SOFT_ALPHA_ALLOWLIST or key.startswith('logo_'):
        return errors, warnings

    # Check isolated single pixels (opaque pixel with 0 opaque 4-neighbors)
    strays = []
    perimeter_total = 0
    perimeter_dark = 0
    for y in range(img.h):
        for x in range(img.w):
            rgba = img.get(x, y)
            if rgba[3] == 0:
                continue
            n_opaque = 0
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if img.get(nx, ny)[3] > 0:
                    n_opaque += 1
            if n_opaque == 0:
                strays.append((x, y))
            elif n_opaque < 4:
                perimeter_total += 1
                if rgba in dark_colors:
                    perimeter_dark += 1

    if strays:
        warnings.append(f'{key}: {len(strays)} isolated single pixel(s) at {strays[:3]}')

    # Require at least 40% of exposed silhouette perimeter pixels to be dark outline ink/ramp shadow
    if perimeter_total > 0 and not key.endswith('_portrait_00') and not key.startswith('tile_'):
        ratio = perimeter_dark / perimeter_total
        if ratio < 0.40:
            errors.append(f'{key}: weak/missing outline (only {ratio*100:.0f}% dark perimeter pixels)')

    return errors, warnings


def main():
    errors = []
    warnings = []

    # 1. Master palette check
    pal_data, P, ordered = load_palette(PAL_JSON)
    if len(ordered) > 48:
        errors.append(f'Master palette exceeds 48 colors ({len(ordered)})')
    allowed_rgba = set(P.values())
    reserved_signals = {
        P['ebullet_rim'], P['ebullet_mid'], P['ebullet_core'],
        P['signal_red'], P['hitbox_cyan'], P['pure_white'],
    }
    dark_outline_colors = {
        P['ink'], P['void_dark'], P['moss_deep'], P['ebullet_rim'],
        P['earth_deep'], P['slate_deep'], P['crim_deep'], P['plum_deep'], P['cyan_deep'],
    }

    # 2. Source PNG checks
    source_keys = {}
    for folder in SOURCE_FOLDERS:
        d = os.path.join(SOURCE_DIR, folder)
        if not os.path.isdir(d):
            continue
        pat = NAME_PATTERNS[folder]
        for fn in sorted(os.listdir(d)):
            if not fn.endswith('.png'):
                continue
            key = fn[:-4]
            full = os.path.join(d, fn)
            if not pat.match(fn):
                errors.append(f'Naming violation in {folder}/: {fn}')
            img = load_png(full)
            source_keys[key] = (folder, img.w, img.h)

            if key not in SOFT_ALPHA_ALLOWLIST:
                bad = img.validate_palette(allowed_rgba)
                if bad:
                    errors.append(f'{key}: {len(bad)} off-palette pixel(s), first={bad[0]}')
            else:
                # Even soft-alpha shadow must only use master palette RGBs
                allowed_rgb = {(r, g, b) for (r, g, b, _) in allowed_rgba}
                for y in range(img.h):
                    for x in range(img.w):
                        r, g, b, a = img.get(x, y)
                        if a > 0 and (r, g, b) not in allowed_rgb:
                            errors.append(f'{key}: off-palette RGB {(r,g,b)} at ({x},{y})')
                            break

            if folder == 'tiles':
                for y in range(img.h):
                    for x in range(img.w):
                        if img.get(x, y) in reserved_signals:
                            errors.append(f'{key}: background tile uses reserved signal color at ({x},{y})')
                            break

            o_err, o_warn = check_outline_and_strays(img, key, folder, dark_outline_colors)
            errors.extend(o_err)
            warnings.extend(o_warn)

    # 3. Atlas & Manifest checks
    manifest_path = os.path.join(ATLAS_DIR, 'manifest.json')
    if not os.path.isfile(manifest_path):
        errors.append('Missing client/assets/atlases/manifest.json (run pack_atlas.py)')
    else:
        with open(manifest_path, encoding='utf-8') as f:
            manifest = json.load(f)
        packed_frames = {}
        total_anims = 0
        for entry in manifest.get('atlases', []):
            jpath = os.path.join(ATLAS_DIR, entry['json'])
            ipath = os.path.join(ATLAS_DIR, entry['image'])
            if not os.path.isfile(jpath):
                errors.append(f'Missing atlas JSON: {entry["json"]}')
                continue
            if not os.path.isfile(ipath):
                errors.append(f'Missing atlas PNG: {entry["image"]}')
                continue
            atlas_img = load_png(ipath)
            with open(jpath, encoding='utf-8') as f:
                doc = json.load(f)
            if doc['meta']['size']['w'] != atlas_img.w or doc['meta']['size']['h'] != atlas_img.h:
                errors.append(f'{entry["name"]}: atlas meta size mismatch')

            frames = doc.get('frames', {})
            for fk, fv in frames.items():
                if fk in packed_frames:
                    errors.append(f'Duplicate atlas frame key: {fk}')
                packed_frames[fk] = fv
                if not isinstance(fv.get('pivot'), list) or len(fv['pivot']) != 2:
                    errors.append(f'{fk}: invalid or missing pivot')
                if fv['x'] < 0 or fv['y'] < 0 or fv['x'] + fv['w'] > atlas_img.w or fv['y'] + fv['h'] > atlas_img.h:
                    errors.append(f'{fk}: rect outside atlas bounds')

            for ak, av in doc.get('animations', {}).items():
                total_anims += 1
                a_frames = av.get('frames', [])
                if not a_frames:
                    errors.append(f'Animation {ak} has no frames')
                    continue
                if not isinstance(av.get('pivot'), list) or len(av['pivot']) != 2:
                    errors.append(f'Animation {ak}: missing/invalid pivot')
                sizes = set()
                for fk in a_frames:
                    if fk not in frames:
                        errors.append(f'Animation {ak} references missing frame {fk}')
                    else:
                        sizes.add((frames[fk]['w'], frames[fk]['h']))
                if len(sizes) > 1:
                    errors.append(f'Animation {ak} has inconsistent frame sizes: {sizes}')

        # Verify 1:1 coverage between art/source/ and packed atlases
        missing_in_atlas = sorted(set(source_keys.keys()) - set(packed_frames.keys()))
        extra_in_atlas = sorted(set(packed_frames.keys()) - set(source_keys.keys()))
        if missing_in_atlas:
            errors.append(f'Source sprites missing from atlas: {missing_in_atlas[:10]}')
        if extra_in_atlas:
            errors.append(f'Stale/unused keys in atlas: {extra_in_atlas[:10]}')

    # Report
    print(f'Art Validation Summary: {len(source_keys)} source sprites, {len(ordered)} palette colors')
    if warnings:
        print(f'Warnings ({len(warnings)}):')
        for w in warnings:
            print('  [WARN]', w)
    if errors:
        print(f'FAILED with {len(errors)} error(s):')
        for e in errors:
            print('  [ERR] ', e)
        sys.exit(1)
    print('ALL QUALITY GATES PASSED (0 errors)')


if __name__ == '__main__':
    main()
