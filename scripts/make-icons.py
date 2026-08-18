#!/usr/bin/env python3
"""Render the PWA icons into public/icons/.

The script uses the Python standard library only, so the repository needs no
image dependency. Run the script again after you change COLORS or the glyph.

Usage:
    python3 scripts/make-icons.py
"""

import math
import struct
import subprocess
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "icons"

BACKGROUND = (35, 36, 39)     # matches --surface in the dark theme
GLYPH = (242, 243, 244)       # matches --text in the dark theme
SAMPLES = 3                   # supersampling per axis


def write_png(path: Path, pixels: list[bytes], size: int) -> None:
    """Write an 8-bit RGB PNG. `pixels` holds one bytes row per image row."""
    raw = b"".join(b"\x00" + row for row in pixels)

    def chunk(tag: bytes, data: bytes) -> bytes:
        body = tag + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    path.write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


def basket_coverage(x: float, y: float, scale: float) -> bool:
    """True if the unit-space point sits inside the basket glyph.

    `scale` shrinks the glyph around the icon centre. A maskable icon uses a
    smaller scale so the glyph stays inside the safe zone.
    """
    # Map back into the glyph design space.
    gx = (x - 0.5) / scale
    gy = (y - 0.5) / scale

    # Handle: upper half of an annulus centred on the basket rim.
    rim_y = -0.06
    radius = math.hypot(gx, gy - rim_y)
    if gy <= rim_y and 0.20 <= radius <= 0.30:
        return True

    # Body: trapezoid, wider at the rim than at the base, corners rounded.
    top, bottom = -0.06, 0.34
    if top <= gy <= bottom:
        progress = (gy - top) / (bottom - top)
        half_width = 0.42 - 0.12 * progress
        corner = 0.10 * max(0.0, progress - 0.72) / 0.28
        return abs(gx) <= half_width - corner

    return False


def render(size: int, scale: float) -> list[bytes]:
    rows = []
    step = 1.0 / (size * SAMPLES)
    for py in range(size):
        row = bytearray()
        for px in range(size):
            hits = 0
            for sy in range(SAMPLES):
                y = (py * SAMPLES + sy + 0.5) * step
                for sx in range(SAMPLES):
                    x = (px * SAMPLES + sx + 0.5) * step
                    if basket_coverage(x, y, scale):
                        hits += 1
            weight = hits / (SAMPLES * SAMPLES)
            row += bytes(
                round(BACKGROUND[i] + (GLYPH[i] - BACKGROUND[i]) * weight) for i in range(3)
            )
        rows.append(bytes(row))
    return rows


def resize(source: Path, target: Path, size: int) -> None:
    subprocess.run(
        ["sips", "-z", str(size), str(size), str(source), "--out", str(target)],
        check=True,
        capture_output=True,
    )


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)

    icon = OUT / "icon-512.png"
    write_png(icon, render(512, 0.62), 512)
    print(f"wrote {icon.relative_to(ROOT)}")

    maskable = OUT / "icon-maskable-512.png"
    write_png(maskable, render(512, 0.44), 512)
    print(f"wrote {maskable.relative_to(ROOT)}")

    for name, size in (("icon-192.png", 192), ("apple-touch-icon.png", 180)):
        resize(icon, OUT / name, size)
        print(f"wrote {(OUT / name).relative_to(ROOT)}")


if __name__ == "__main__":
    main()
