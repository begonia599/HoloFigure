#!/usr/bin/env python3
"""
Create non-destructive hair color test textures from the original hair PNG.

This keeps the original texture untouched and writes:
  Avatar_TohsakaRin_00_Hair_Color_Test_Red.png
  Avatar_TohsakaRin_00_Hair_Color_Test_Blue.png
  Avatar_TohsakaRin_00_Hair_Color_Test_Violet.png
  Avatar_TohsakaRin_00_Hair_Color_Test_Silver.png
  Avatar_TohsakaRin_00_Hair_Color_Test_Gold.png
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image


SOURCE = Path("Avatar_TohsakaRin_00_Hair_Color.png")

VARIANTS = {
    "Red": (0.62, 0.12, 0.16),
    "Blue": (0.16, 0.34, 0.78),
    "Violet": (0.48, 0.22, 0.72),
    "Silver": (0.82, 0.82, 0.88),
    "Gold": (0.95, 0.62, 0.12),
}


def clamp(value: float) -> int:
    return max(0, min(255, int(round(value * 255))))


def recolor_pixel(r: int, g: int, b: int, a: int, target: tuple[float, float, float]) -> tuple[int, int, int, int]:
    # Preserve the painted light/dark detail by using the original luminance as shade.
    luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255.0
    highlight = max(r, g, b) / 255.0
    shade = min(1.35, 0.28 + luminance * 1.05 + highlight * 0.18)
    return (
        clamp(target[0] * shade),
        clamp(target[1] * shade),
        clamp(target[2] * shade),
        a,
    )


def main() -> None:
    if not SOURCE.exists():
        raise SystemExit(f"missing source texture: {SOURCE}")

    source = Image.open(SOURCE).convert("RGBA")
    pixels = list(source.getdata())

    for name, target in VARIANTS.items():
        output = Image.new("RGBA", source.size)
        output.putdata([recolor_pixel(*pixel, target) for pixel in pixels])
        output_path = SOURCE.with_name(f"Avatar_TohsakaRin_00_Hair_Color_Test_{name}.png")
        output.save(output_path)
        print(output_path)


if __name__ == "__main__":
    main()
