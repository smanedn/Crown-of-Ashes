"""Zero-dependency PNG-32 pixel-art rasterizer and helper library for Crown of Ashes."""
import json
import math
import os
import struct
import zlib

TRANSPARENT = (0, 0, 0, 0)


def hex_to_rgba(h, alpha=255):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), alpha)


def load_palette(palette_json_path):
    with open(palette_json_path, encoding='utf-8') as f:
        data = json.load(f)
    colors = {}
    ordered = []
    for ramp in data['ramps']:
        for c in ramp['colors']:
            rgba = hex_to_rgba(c['hex'])
            colors[c['id']] = rgba
            ordered.append((c['id'], c['hex'], rgba, ramp['name']))
    return data, colors, ordered


class Canvas:
    def __init__(self, w, h, bg=TRANSPARENT):
        self.w = w
        self.h = h
        self.buf = bytearray(w * h * 4)
        if bg != TRANSPARENT:
            r, g, b, a = bg
            for i in range(0, len(self.buf), 4):
                self.buf[i] = r
                self.buf[i + 1] = g
                self.buf[i + 2] = b
                self.buf[i + 3] = a

    def copy(self):
        c = Canvas(self.w, self.h)
        c.buf[:] = self.buf
        return c

    def get(self, x, y):
        if x < 0 or y < 0 or x >= self.w or y >= self.h:
            return TRANSPARENT
        idx = (y * self.w + x) * 4
        return (self.buf[idx], self.buf[idx + 1], self.buf[idx + 2], self.buf[idx + 3])

    def set(self, x, y, rgba):
        if x < 0 or y < 0 or x >= self.w or y >= self.h:
            return
        r, g, b, a = rgba
        if a == 0:
            return
        idx = (y * self.w + x) * 4
        if a == 255 or self.buf[idx + 3] == 0:
            self.buf[idx] = r
            self.buf[idx + 1] = g
            self.buf[idx + 2] = b
            self.buf[idx + 3] = a
        else:
            # Alpha blend (used only for glow/shadow overlays)
            sa = a / 255.0
            da = self.buf[idx + 3] / 255.0
            out_a = sa + da * (1.0 - sa)
            if out_a > 0:
                self.buf[idx] = int((r * sa + self.buf[idx] * da * (1.0 - sa)) / out_a)
                self.buf[idx + 1] = int((g * sa + self.buf[idx + 1] * da * (1.0 - sa)) / out_a)
                self.buf[idx + 2] = int((b * sa + self.buf[idx + 2] * da * (1.0 - sa)) / out_a)
                self.buf[idx + 3] = int(out_a * 255)

    def add_blend(self, x, y, rgba):
        if x < 0 or y < 0 or x >= self.w or y >= self.h:
            return
        r, g, b, a = rgba
        if a == 0:
            return
        idx = (y * self.w + x) * 4
        f = a / 255.0
        self.buf[idx] = min(255, int(self.buf[idx] + r * f))
        self.buf[idx + 1] = min(255, int(self.buf[idx + 1] + g * f))
        self.buf[idx + 2] = min(255, int(self.buf[idx + 2] + b * f))

    def rect(self, x, y, w, h, rgba):
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.set(xx, yy, rgba)

    def rect_outline(self, x, y, w, h, rgba):
        for xx in range(x, x + w):
            self.set(xx, y, rgba)
            self.set(xx, y + h - 1, rgba)
        for yy in range(y, y + h):
            self.set(x, yy, rgba)
            self.set(x + w - 1, yy, rgba)

    def ellipse(self, cx, cy, rx, ry, rgba):
        x0 = int(math.floor(cx - rx - 1))
        x1 = int(math.ceil(cx + rx + 1))
        y0 = int(math.floor(cy - ry - 1))
        y1 = int(math.ceil(cy + ry + 1))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                nx = (x + 0.5 - cx) / rx
                ny = (y + 0.5 - cy) / ry
                if nx * nx + ny * ny <= 1.0:
                    self.set(x, y, rgba)

    def soft_glow(self, cx, cy, radius, rgb, peak_alpha=90):
        r, g, b = rgb[:3]
        x0 = max(0, int(cx - radius))
        x1 = min(self.w - 1, int(cx + radius))
        y0 = max(0, int(cy - radius))
        y1 = min(self.h - 1, int(cy + radius))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                d = math.hypot(x - cx, y - cy) / radius
                if d < 1.0:
                    a = int(peak_alpha * (1.0 - d) * (1.0 - d))
                    self.add_blend(x, y, (r, g, b, a))

    def blit(self, src, dx, dy, scale=1, flip_x=False):
        for sy in range(src.h):
            for sx in range(src.w):
                rgba = src.get(src.w - 1 - sx if flip_x else sx, sy)
                if rgba[3] == 0:
                    continue
                if scale == 1:
                    self.set(dx + sx, dy + sy, rgba)
                else:
                    bx = dx + sx * scale
                    by = dy + sy * scale
                    for oy in range(scale):
                        for ox in range(scale):
                            self.set(bx + ox, by + oy, rgba)

    def add_outline(self, outline_rgba):
        """Add a crisp 1px 4-neighbor hard outline around all opaque pixels."""
        src = self.copy()
        for y in range(self.h):
            for x in range(self.w):
                if src.get(x, y)[3] > 0:
                    continue
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if src.get(nx, ny)[3] > 0:
                        self.set(x, y, outline_rgba)
                        break

    def silhouette(self, fill_rgba=(11, 9, 16, 255)):
        out = Canvas(self.w, self.h)
        for y in range(self.h):
            for x in range(self.w):
                if self.get(x, y)[3] > 0:
                    out.set(x, y, fill_rgba)
        return out

    def grayscale(self):
        out = Canvas(self.w, self.h)
        for y in range(self.h):
            for x in range(self.w):
                r, g, b, a = self.get(x, y)
                if a == 0:
                    continue
                lum = int(0.299 * r + 0.587 * g + 0.114 * b)
                out.set(x, y, (lum, lum, lum, a))
        return out

    def box_blur(self, radius=3):
        """Fast 2-pass separable box blur for the Squint Test self-review."""
        tmp = Canvas(self.w, self.h)
        out = Canvas(self.w, self.h)
        span = radius * 2 + 1
        # Horizontal pass
        for y in range(self.h):
            for x in range(self.w):
                sr = sg = sb = 0
                for dx in range(-radius, radius + 1):
                    cx = max(0, min(self.w - 1, x + dx))
                    r, g, b, _ = self.get(cx, y)
                    sr += r; sg += g; sb += b
                tmp.set(x, y, (sr // span, sg // span, sb // span, 255))
        # Vertical pass
        for y in range(self.h):
            for x in range(self.w):
                sr = sg = sb = 0
                for dy in range(-radius, radius + 1):
                    cy = max(0, min(self.h - 1, y + dy))
                    r, g, b, _ = tmp.get(x, cy)
                    sr += r; sg += g; sb += b
                out.set(x, y, (sr // span, sg // span, sb // span, 255))
        return out

    def validate_palette(self, allowed_rgba, allow_alpha=False):
        """Return list of offending (x, y, rgba) pixels not in allowed_rgba."""
        bad = []
        for y in range(self.h):
            for x in range(self.w):
                rgba = self.get(x, y)
                if rgba[3] == 0:
                    continue
                if allow_alpha and rgba[3] < 255:
                    continue
                if rgba not in allowed_rgba:
                    bad.append((x, y, rgba))
        return bad

    def save_png(self, filepath):
        os.makedirs(os.path.dirname(filepath), exist_ok=True)
        raw_rows = bytearray()
        stride = self.w * 4
        for y in range(self.h):
            raw_rows.append(0)  # PNG filter type 0 (None)
            start = y * stride
            raw_rows.extend(self.buf[start:start + stride])

        def chunk(tag, data):
            crc = zlib.crc32(tag + data) & 0xFFFFFFFF
            return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', crc)

        ihdr = struct.pack('>IIBBBBB', self.w, self.h, 8, 6, 0, 0, 0)
        idat = zlib.compress(bytes(raw_rows), 9)
        png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', idat) + chunk(b'IEND', b'')
        with open(filepath, 'wb') as f:
            f.write(png)


def load_png(filepath):
    """Pure-Python PNG-32 (RGBA8 / RGB8) reader for atlas packing & validation."""
    with open(filepath, 'rb') as f:
        data = f.read()
    if data[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError(f'Not a PNG file: {filepath}')
    pos = 8
    w = h = bit_depth = color_type = 0
    idat = bytearray()
    while pos < len(data):
        length = struct.unpack('>I', data[pos:pos + 4])[0]
        ctype = data[pos + 4:pos + 8]
        chunk_data = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if ctype == b'IHDR':
            w, h, bit_depth, color_type, _comp, _filt, _inter = struct.unpack('>IIBBBBB', chunk_data)
            if bit_depth != 8 or color_type not in (2, 6):
                raise ValueError(f'Unsupported PNG format (depth={bit_depth}, type={color_type}): {filepath}')
        elif ctype == b'IDAT':
            idat.extend(chunk_data)
        elif ctype == b'IEND':
            break

    bpp = 4 if color_type == 6 else 3
    stride = w * bpp
    raw = zlib.decompress(bytes(idat))
    recon = bytearray(h * stride)

    def paeth(a, b, c):
        p = a + b - c
        pa = abs(p - a)
        pb = abs(p - b)
        pc = abs(p - c)
        if pa <= pb and pa <= pc:
            return a
        return b if pb <= pc else c

    src_i = 0
    for y in range(h):
        ftype = raw[src_i]
        src_i += 1
        row_start = y * stride
        prev_start = (y - 1) * stride
        for x in range(stride):
            val = raw[src_i + x]
            a = recon[row_start + x - bpp] if x >= bpp else 0
            b = recon[prev_start + x] if y > 0 else 0
            c = recon[prev_start + x - bpp] if (x >= bpp and y > 0) else 0
            if ftype == 0:
                recon[row_start + x] = val
            elif ftype == 1:
                recon[row_start + x] = (val + a) & 0xFF
            elif ftype == 2:
                recon[row_start + x] = (val + b) & 0xFF
            elif ftype == 3:
                recon[row_start + x] = (val + ((a + b) >> 1)) & 0xFF
            elif ftype == 4:
                recon[row_start + x] = (val + paeth(a, b, c)) & 0xFF
            else:
                raise ValueError(f'Unsupported PNG filter {ftype}: {filepath}')
        src_i += stride

    out = Canvas(w, h)
    if bpp == 4:
        out.buf[:] = recon
    else:
        for i in range(w * h):
            out.buf[i * 4] = recon[i * 3]
            out.buf[i * 4 + 1] = recon[i * 3 + 1]
            out.buf[i * 4 + 2] = recon[i * 3 + 2]
            out.buf[i * 4 + 3] = 255
    return out


def from_pixel_map(rows, legend, palette):
    h = len(rows)
    w = max(len(r) for r in rows) if h else 0
    c = Canvas(w, h)
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in ('.', ' '):
                continue
            cid = legend[ch]
            c.set(x, y, palette[cid])
    return c


# ── CRISP 5x7 PIXEL BITMAP FONT (ASCII + Italian accents) ──
FONT_5X7 = {
    'A': ["01110","10001","10001","11111","10001","10001","10001"],
    'B': ["11110","10001","10001","11110","10001","10001","11110"],
    'C': ["01110","10001","10000","10000","10000","10001","01110"],
    'D': ["11110","10001","10001","10001","10001","10001","11110"],
    'E': ["11111","10000","10000","11110","10000","10000","11111"],
    'F': ["11111","10000","10000","11110","10000","10000","10000"],
    'G': ["01110","10001","10000","10111","10001","10001","01110"],
    'H': ["10001","10001","10001","11111","10001","10001","10001"],
    'I': ["01110","00100","00100","00100","00100","00100","01110"],
    'J': ["00111","00010","00010","00010","10010","10010","01100"],
    'K': ["10001","10010","10100","11000","10100","10010","10001"],
    'L': ["10000","10000","10000","10000","10000","10000","11111"],
    'M': ["10001","11011","10101","10101","10001","10001","10001"],
    'N': ["10001","11001","10101","10011","10001","10001","10001"],
    'O': ["01110","10001","10001","10001","10001","10001","01110"],
    'P': ["11110","10001","10001","11110","10000","10000","10000"],
    'Q': ["01110","10001","10001","10001","10101","10010","01101"],
    'R': ["11110","10001","10001","11110","10100","10010","10001"],
    'S': ["01111","10000","10000","01110","00001","00001","11110"],
    'T': ["11111","00100","00100","00100","00100","00100","00100"],
    'U': ["10001","10001","10001","10001","10001","10001","01110"],
    'V': ["10001","10001","10001","10001","10001","01010","00100"],
    'W': ["10001","10001","10001","10101","10101","11011","10001"],
    'X': ["10001","10001","01010","00100","01010","10001","10001"],
    'Y': ["10001","10001","01010","00100","00100","00100","00100"],
    'Z': ["11111","00001","00010","00100","01000","10000","11111"],
    '0': ["01110","10011","10101","10101","11001","10001","01110"],
    '1': ["00100","01100","00100","00100","00100","00100","01110"],
    '2': ["01110","10001","00001","00110","01000","10000","11111"],
    '3': ["11110","00001","00001","01110","00001","00001","11110"],
    '4': ["00010","00110","01010","10010","11111","00010","00010"],
    '5': ["11111","10000","11110","00001","00001","10001","01110"],
    '6': ["01110","10000","11110","10001","10001","10001","01110"],
    '7': ["11111","00001","00010","00100","01000","01000","01000"],
    '8': ["01110","10001","10001","01110","10001","10001","01110"],
    '9': ["01110","10001","10001","01111","00001","00001","01110"],
    ' ': ["00000","00000","00000","00000","00000","00000","00000"],
    ':': ["00000","00100","00100","00000","00100","00100","00000"],
    '.': ["00000","00000","00000","00000","00000","01100","01100"],
    '-': ["00000","00000","00000","11111","00000","00000","00000"],
    '/': ["00001","00010","00010","00100","01000","01000","10000"],
    '(': ["00010","00100","01000","01000","01000","00100","00010"],
    ')': ["01000","00100","00010","00010","00010","00100","01000"],
    '+': ["00000","00100","00100","11111","00100","00100","00000"],
    '!': ["00100","00100","00100","00100","00100","00000","00100"],
    '#': ["01010","11111","01010","01010","11111","01010","00000"],
    ',': ["00000","00000","00000","00000","00100","00100","01000"],
    '&': ["01100","10010","10100","01000","10101","10010","01101"],
    '=': ["00000","00000","11111","00000","11111","00000","00000"],
    '%': ["11001","11010","00100","01000","10011","00011","00000"],
    'x': ["00000","00000","10001","01010","00100","01010","10001"],
}


def draw_text(canvas, text, x, y, color, outline=None, scale=1, align='left'):
    s = text.upper()
    total_w = len(s) * 6 * scale - scale
    if align == 'center':
        x = x - total_w // 2
    elif align == 'right':
        x = x - total_w

    def stamp(ox, oy, col):
        cx = x + ox
        for ch in s:
            glyph = FONT_5X7.get(ch, FONT_5X7[' '])
            for gy, row in enumerate(glyph):
                for gx, bit in enumerate(row):
                    if bit == '1':
                        canvas.rect(cx + gx * scale, y + oy + gy * scale, scale, scale, col)
            cx += 6 * scale

    if outline:
        for dx, dy in ((-scale, 0), (scale, 0), (0, -scale), (0, scale)):
            stamp(dx, dy, outline)
    stamp(0, 0, color)
