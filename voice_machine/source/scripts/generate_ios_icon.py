#!/usr/bin/env python3
"""Generate an opaque 1024x1024 RGB PNG AppIcon for VM-7 Voice Machine (no alpha channel)."""
import math
import os
import struct
import zlib

W = H = 1024

def png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    chunk = chunk_type + data
    return struct.pack(">I", len(data)) + chunk + struct.pack(">I", zlib.crc32(chunk) & 0xFFFFFFFF)

def save_rgb_png(path: str, width: int, height: int, rgb_bytes: bytes):
    raw = bytearray()
    stride = width * 3
    for y in range(height):
        raw.append(0)  # filter type 0 (None)
        raw.extend(rgb_bytes[y * stride : (y + 1) * stride])
    compressed = zlib.compress(bytes(raw), level=6)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)  # 8-bit RGB, no alpha
    png = b"\x89PNG\r\n\x1a\n" + png_chunk(b"IHDR", ihdr) + png_chunk(b"IDAT", compressed) + png_chunk(b"IEND", b"")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png)

def clamp_byte(v: float) -> int:
    return max(0, min(255, int(round(v))))

def render_icon() -> bytes:
    buf = bytearray(W * H * 3)
    cx, cy = 512.0, 504.0
    platter_r = 242.0
    seam_r = 248.0
    hub_r = 68.0

    # Nothing monochrome dot-matrix strip above platter
    led_x0, led_x1 = 232.0, 792.0
    led_y0, led_y1 = 104.0, 196.0
    led_cols, led_rows = 19, 3
    lit_pattern = {
        (0, 1), (1, 1),
        (3, 2), (4, 1), (4, 2), (5, 0), (5, 1), (5, 2), (6, 1), (6, 2),
        (8, 2), (9, 0), (9, 1), (9, 2), (10, 1), (10, 2), (11, 2),
        (13, 1), (13, 2), (14, 0), (14, 1), (14, 2), (15, 2),
        (17, 1), (18, 1),
    }

    # Burnt orange record dot in lower-left corner
    rec_x, rec_y, rec_r = 188.0, 868.0, 34.0

    # 3 radial hub dimples
    dimples = [
        (cx + math.cos(math.radians(-90)) * 46.0, cy + math.sin(math.radians(-90)) * 46.0),
        (cx + math.cos(math.radians(30)) * 46.0, cy + math.sin(math.radians(30)) * 46.0),
        (cx + math.cos(math.radians(150)) * 46.0, cy + math.sin(math.radians(150)) * 46.0),
    ]

    for y in range(H):
        # Subtle vertical anodized aluminum sheen
        t_y = y / (H - 1)
        base_alum = 216.0 - t_y * 28.0
        for x in range(W):
            # Subtle deterministic bead-blast grain
            grain = (((x * 374761393 + y * 668265263) ^ (x * y)) & 0xFF) / 255.0 - 0.5
            r = g = b = base_alum + grain * 4.5

            # Outer subtle vignette
            dx = x - cx
            dy = y - cy
            dist = math.hypot(dx, dy)

            # Top Nothing monochrome dot-matrix display window
            if led_x0 <= x <= led_x1 and led_y0 <= y <= led_y1:
                r, g, b = 10.0, 11.0, 14.0
                # Soft corner rounding check
                cell_w = (led_x1 - led_x0 - 24.0) / led_cols
                cell_h = (led_y1 - led_y0 - 16.0) / led_rows
                lx = x - (led_x0 + 12.0)
                ly = y - (led_y0 + 8.0)
                if 0 <= lx < cell_w * led_cols and 0 <= ly < cell_h * led_rows:
                    ci = int(lx // cell_w)
                    ri = int(ly // cell_h)
                    dcx = lx - (ci + 0.5) * cell_w
                    dcy = ly - (ri + 0.5) * cell_h
                    dd = math.hypot(dcx, dcy)
                    if dd < 8.4:
                        if (ci, ri) in lit_pattern:
                            r, g, b = 247.0, 248.0, 250.0
                        else:
                            r, g, b = 28.0, 31.0, 38.0
                    elif dd < 12.0 and (ci, ri) in lit_pattern:
                        glow = (12.0 - dd) / 3.6
                        r += glow * 95.0
                        g += glow * 98.0
                        b += glow * 104.0

            # TP-7 Platter well seam
            elif platter_r <= dist <= seam_r:
                r, g, b = 34.0, 36.0, 39.0
            elif dist < platter_r:
                if dist <= hub_r:
                    # Dark chrome mirror center hub
                    ang = math.atan2(dy, dx)
                    sheen = 0.5 + 0.5 * math.cos(2.0 * (ang - 0.6))
                    v = 34.0 + sheen * 86.0
                    r, g, b = v, v + 2.0, v + 5.0
                    if dist > hub_r - 3.5:
                        r, g, b = 24.0, 26.0, 29.0
                    for mx, my in dimples:
                        if math.hypot(x - mx, y - my) < 6.5:
                            r, g, b = 200.0, 204.0, 210.0
                else:
                    # Spun conical brushed aluminum platter
                    ang = math.atan2(dy, dx)
                    conic = math.cos(2.0 * (ang - 0.45)) * 22.0 + math.sin(4.0 * ang) * 5.0
                    radial_rings = math.sin(dist * 0.9) * 1.4
                    v = 202.0 + conic + radial_rings + grain * 3.0
                    r, g, b = v, v + 1.0, v + 2.0
                    # Single -45 deg diametric hairline groove
                    # distance to line (dx + dy) = 0
                    groove_d = abs(dx + dy) / math.sqrt(2.0)
                    if groove_d < 2.2:
                        r -= 54.0
                        g -= 54.0
                        b -= 54.0
                    elif 2.2 <= groove_d < 4.0 and (dx + dy) > 0:
                        r += 18.0
                        g += 18.0
                        b += 18.0

            # Bottom horizontal hairline CNC seam (cleanly below platter)
            if 782 <= y <= 786:
                r, g, b = 38.0, 40.0, 43.0

            # Burnt-orange record dot
            rd = math.hypot(x - rec_x, y - rec_y)
            if rd <= rec_r:
                r, g, b = 228.0, 80.0, 38.0

            # Bottom right subtle black play square icon
            if 806 <= x <= 858 and 842 <= y <= 894:
                r, g, b = 46.0, 48.0, 52.0

            idx = (y * W + x) * 3
            buf[idx] = clamp_byte(r)
            buf[idx + 1] = clamp_byte(g)
            buf[idx + 2] = clamp_byte(b)

    return bytes(buf)

if __name__ == "__main__":
    out_path = os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
        "ios",
        "VM7VoiceMachine",
        "Assets.xcassets",
        "AppIcon.appiconset",
        "AppIcon-1024.png",
    )
    rgb = render_icon()
    save_rgb_png(out_path, W, H, rgb)
    print(f"Generated {out_path} ({os.path.getsize(out_path)} bytes)")
