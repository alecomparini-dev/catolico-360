"""Converte os panoramas de teste 2:1 em seis faces de cubemap.

Requer Pillow: python3 -m pip install Pillow
Execute na pasta engine: python3 tools/build_cubemap.py p0 p1
"""

from __future__ import annotations

import argparse
from io import BytesIO
from math import asin, atan2, pi, sqrt
from pathlib import Path

from PIL import Image


ENGINE_DIR = Path(__file__).resolve().parents[1]
SOURCES = {
    "p0": ENGINE_DIR / "assets/panoramas/capela-entrada.png",
    "p1": ENGINE_DIR / "assets/panoramas/capela-antes-altar.jpg",
}
FULL_SIZE = 512
PREVIEW_SIZE = 128
FACE_NAMES = ("px", "nx", "py", "ny", "pz", "nz")


def direction(face: str, x: float, y: float) -> tuple[float, float, float]:
    """Usa os eixos e UV da BoxGeometry do Three.js, vistos por dentro."""
    return {
        "px": (1, y, -x),
        "nx": (-1, y, x),
        "py": (x, 1, -y),
        "ny": (x, -1, y),
        "pz": (x, y, 1),
        "nz": (-x, y, -1),
    }[face]


def sample_bilinear(
    source: Image.Image, pixels: object, x: float, y: float
) -> tuple[int, int, int]:
    width, height = source.size
    x0 = int(x // 1)
    y0 = max(0, min(height - 1, int(y // 1)))
    x1 = x0 + 1
    y1 = min(height - 1, y0 + 1)
    tx = x - x0
    ty = y - y0
    top_left = pixels[x0 % width, y0]
    top_right = pixels[x1 % width, y0]
    bottom_left = pixels[x0 % width, y1]
    bottom_right = pixels[x1 % width, y1]
    return tuple(
        round(
            (1 - ty) * ((1 - tx) * top_left[channel] + tx * top_right[channel])
            + ty * ((1 - tx) * bottom_left[channel] + tx * bottom_right[channel])
        )
        for channel in range(3)
    )


def create_face(source: Image.Image, face_name: str, size: int) -> Image.Image:
    width, height = source.size
    source_pixels = source.load()
    face = Image.new("RGB", (size, size))
    destination_pixels = face.load()

    for row in range(size):
        face_y = 1 - 2 * (row + 0.5) / size
        for column in range(size):
            face_x = 2 * (column + 0.5) / size - 1
            dx, dy, dz = direction(face_name, face_x, face_y)
            length = sqrt(dx * dx + dy * dy + dz * dz)
            longitude = atan2(dx, -dz)
            latitude = asin(dy / length)
            source_x = (0.5 + longitude / (2 * pi)) * width - 0.5
            source_y = (0.5 - latitude / pi) * height - 0.5
            destination_pixels[column, row] = sample_bilinear(
                source, source_pixels, source_x, source_y
            )

    return face


def encoded_size(face: Image.Image, format_name: str, **options: object) -> int:
    output = BytesIO()
    face.save(output, format=format_name, **options)
    return output.tell()


def build_cubemap(point: str) -> None:
    source_path = SOURCES[point]
    destination = ENGINE_DIR / "assets/panoramas" / point
    source = Image.open(source_path).convert("RGB")
    if source.width != source.height * 2:
        raise ValueError("O panorama de origem precisa ter proporção exata de 2:1.")

    full_directory = destination / "full"
    preview_directory = destination / "preview"
    full_directory.mkdir(parents=True, exist_ok=True)
    preview_directory.mkdir(parents=True, exist_ok=True)

    totals = {"webp": 0, "jpeg": 0, "png": 0, "preview": 0}
    for face_name in FACE_NAMES:
        full = create_face(source, face_name, FULL_SIZE)
        preview = full.resize((PREVIEW_SIZE, PREVIEW_SIZE), Image.Resampling.LANCZOS)
        full.save(full_directory / f"{face_name}.webp", format="WEBP", quality=88)
        preview.save(preview_directory / f"{face_name}.webp", format="WEBP", quality=68)

        totals["webp"] += (full_directory / f"{face_name}.webp").stat().st_size
        totals["preview"] += (preview_directory / f"{face_name}.webp").stat().st_size
        totals["jpeg"] += encoded_size(full, "JPEG", quality=88)
        totals["png"] += encoded_size(full, "PNG", optimize=True)

    print(f"{point.upper()} — origem {source_path.suffix[1:].upper()}: {source_path.stat().st_size:,} bytes")
    print(f"Prévia WebP {PREVIEW_SIZE}px, seis faces: {totals['preview']:,} bytes")
    print(f"Completo WebP {FULL_SIZE}px, seis faces: {totals['webp']:,} bytes")
    print(f"Comparação JPEG qualidade 88: {totals['jpeg']:,} bytes")
    print(f"Comparação PNG sem perda: {totals['png']:,} bytes")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("points", nargs="+", choices=tuple(SOURCES))
    args = parser.parse_args()
    for point in dict.fromkeys(args.points):
        build_cubemap(point)


if __name__ == "__main__":
    main()
