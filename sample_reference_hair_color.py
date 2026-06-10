#!/usr/bin/env python3
"""
Sample a color from a reference image and create a hair-color texture variant.

Examples:
  python sample_reference_hair_color.py ref.png --x 120 --y 80 --name RefGold
  python sample_reference_hair_color.py ref.png --auto --name RefGold
  python sample_reference_hair_color.py ref.png --hex "#d8a338" --name WarmGold
"""

from __future__ import annotations

import argparse
import colorsys
from collections import Counter
from pathlib import Path

from PIL import Image


SOURCE_HAIR = Path("Avatar_TohsakaRin_00_Hair_Color.png")


def parse_hex(value: str) -> tuple[int, int, int]:
    value = value.strip().lstrip("#")
    if len(value) != 6:
        raise argparse.ArgumentTypeError("hex color must look like #d8a338")
    try:
        return int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("hex color must contain only 0-9/a-f") from exc


def clamp(value: float) -> int:
    return max(0, min(255, int(round(value))))


def average_patch(image: Image.Image, x: int, y: int, radius: int) -> tuple[int, int, int]:
    rgb = image.convert("RGB")
    pixels = []
    for py in range(max(0, y - radius), min(rgb.height, y + radius + 1)):
        for px in range(max(0, x - radius), min(rgb.width, x + radius + 1)):
            pixels.append(rgb.getpixel((px, py)))
    count = len(pixels)
    return tuple(round(sum(pixel[i] for pixel in pixels) / count) for i in range(3))


def auto_sample(image: Image.Image) -> tuple[int, int, int]:
    # Estimate the dominant saturated mid-bright color. This works better than
    # picking the most frequent color when backgrounds contain black/white/gray.
    small = image.convert("RGB")
    small.thumbnail((160, 160))
    buckets = Counter()
    for r, g, b in small.getdata():
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if s < 0.18 or v < 0.18 or v > 0.96:
            continue
        key = (round(h * 24), round(s * 5), round(v * 5))
        buckets[key] += 1
    if not buckets:
        return average_patch(image, image.width // 2, image.height // 2, 6)

    hue_bucket, sat_bucket, val_bucket = buckets.most_common(1)[0][0]
    h = hue_bucket / 24
    s = max(0.25, sat_bucket / 5)
    v = max(0.35, val_bucket / 5)
    r, g, b = colorsys.hsv_to_rgb(h, s, v)
    return clamp(r * 255), clamp(g * 255), clamp(b * 255)


def recolor_pixel(r: int, g: int, b: int, a: int, target: tuple[int, int, int]) -> tuple[int, int, int, int]:
    target_f = tuple(channel / 255 for channel in target)
    luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255.0
    highlight = max(r, g, b) / 255.0
    shade = min(1.4, 0.24 + luminance * 1.08 + highlight * 0.2)
    return (
        clamp(target_f[0] * shade * 255),
        clamp(target_f[1] * shade * 255),
        clamp(target_f[2] * shade * 255),
        a,
    )


def create_variant(target: tuple[int, int, int], name: str) -> Path:
    source = Image.open(SOURCE_HAIR).convert("RGBA")
    output = Image.new("RGBA", source.size)
    output.putdata([recolor_pixel(*pixel, target) for pixel in source.getdata()])
    output_path = SOURCE_HAIR.with_name(f"Avatar_TohsakaRin_00_Hair_Color_Test_{name}.png")
    output.save(output_path)
    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Sample reference color and generate a hair-color variant.")
    parser.add_argument("reference", nargs="?", help="reference image path")
    parser.add_argument("--x", type=int, help="sample x coordinate")
    parser.add_argument("--y", type=int, help="sample y coordinate")
    parser.add_argument("--radius", type=int, default=4, help="average sample radius in pixels")
    parser.add_argument("--auto", action="store_true", help="sample dominant saturated color from image")
    parser.add_argument("--hex", type=parse_hex, help="use a hex color instead of image sampling, e.g. #d8a338")
    parser.add_argument("--name", default="Reference", help="variant name suffix")
    args = parser.parse_args()

    if args.hex:
        color = args.hex
    else:
        if not args.reference:
            raise SystemExit("reference image is required unless --hex is used")
        image = Image.open(args.reference)
        if args.auto:
            color = auto_sample(image)
        else:
            if args.x is None or args.y is None:
                raise SystemExit("provide --x and --y, or use --auto")
            color = average_patch(image, args.x, args.y, args.radius)

    output = create_variant(color, args.name)
    print(f"sampled RGB: {color[0]}, {color[1]}, {color[2]}")
    print(f"sampled HEX: #{color[0]:02x}{color[1]:02x}{color[2]:02x}")
    print(output)


if __name__ == "__main__":
    main()
