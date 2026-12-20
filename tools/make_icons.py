#!/usr/bin/env python3
"""Make simple PWA icons (192 and 512 px PNG) with no dependencies.

Usage:
  python3 tools/make_icons.py OUT_DIR COLOR SHAPE
  COLOR is hex, e.g. "#0284c7". SHAPE is one of: grid, dumbbell, dot.

Example:
  python3 tools/make_icons.py apps/gym-tracker/icons "#0284c7" dumbbell
"""
import struct
import sys
import zlib
from pathlib import Path

WHITE = (255, 255, 255)


def hex_rgb(value):
    v = value.lstrip("#")
    return tuple(int(v[i:i + 2], 16) for i in (0, 2, 4))


def in_rounded(x, y, x0, y0, x1, y1, r):
    if not (x0 <= x < x1 and y0 <= y < y1):
        return False
    cx = min(max(x, x0 + r), x1 - r - 1)
    cy = min(max(y, y0 + r), y1 - r - 1)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def glyph(shape, s):
    """Return a list of rounded rectangles (x0, y0, x1, y1, r) in pixels for size s."""
    u = s / 100
    if shape == "grid":
        rects = []
        for gx in (24, 54):
            for gy in (24, 54):
                rects.append((gx, gy, gx + 22, gy + 22, 5))
    elif shape == "dumbbell":
        rects = [
            (22, 46, 78, 54, 2),   # bar
            (24, 30, 32, 70, 3),   # left plate
            (33, 36, 39, 64, 2),
            (68, 30, 76, 70, 3),   # right plate
            (61, 36, 67, 64, 2),
        ]
    else:
        rects = [(34, 34, 66, 66, 16)]
    return [tuple(int(v * u) for v in r) for r in rects]


def make_png(size, color, shape):
    rects = glyph(shape, size)
    radius = int(size * 0.22)
    rows = []
    for y in range(size):
        row = bytearray([0])  # filter type none
        for x in range(size):
            if not in_rounded(x, y, 0, 0, size, size, radius):
                row += bytes((0, 0, 0, 0))
            elif any(in_rounded(x, y, *r) for r in rects):
                row += bytes((*WHITE, 255))
            else:
                row += bytes((*color, 255))
        rows.append(bytes(row))

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(b"".join(rows), 9)) + chunk(b"IEND", b"")


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    out, color, shape = Path(sys.argv[1]), hex_rgb(sys.argv[2]), sys.argv[3]
    out.mkdir(parents=True, exist_ok=True)
    for size in (192, 512):
        (out / f"icon-{size}.png").write_bytes(make_png(size, color, shape))
        print(f"wrote {out / f'icon-{size}.png'}")


if __name__ == "__main__":
    main()
