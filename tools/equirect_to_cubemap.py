#!/usr/bin/env python3
"""Convert equirectangular 360-degree panorama images into 6 cubemap faces.

Generates faces named px, nx, py, ny, pz, nz oriented specifically for Three.js
``BoxGeometry(1, 1, 1)`` with ``geometry.scale(1, 1, -1)``. Supports single
image files or batch conversion of an entire directory.
"""

from __future__ import annotations

import argparse
import math
from pathlib import Path
from typing import Callable

from PIL import Image

try:
    import numpy as np  # type: ignore
except ImportError:  # pragma: no cover - fallback when numpy is absent
    np = None

SUPPORTED_EXTENSIONS = {".webp", ".jpg", ".jpeg", ".png"}
FACE_NAMES = ("px", "nx", "py", "ny", "pz", "nz")
PILLOW_FORMAT_MAP = {
    "webp": "WEBP",
    "jpg": "JPEG",
    "png": "PNG",
}


def _face_direction_fns() -> dict[str, Callable[[float, float], tuple[float, float, float]]]:
    """Return mapping of face name to (a, b) -> (x, y, z) direction functions."""
    return {
        "px": lambda a, b: (1.0, -b, a),
        "nx": lambda a, b: (-1.0, -b, -a),
        "py": lambda a, b: (a, 1.0, -b),
        "ny": lambda a, b: (a, -1.0, b),
        "pz": lambda a, b: (a, -b, -1.0),
        "nz": lambda a, b: (-a, -b, 1.0),
    }


def _render_face_numpy(src_img: Image.Image, face: str, size: int) -> Image.Image:
    """Render a single cubemap face using vectorized NumPy bilinear sampling."""
    src_arr = np.asarray(src_img, dtype=np.float32)
    src_h, src_w, _ = src_arr.shape

    coords = (np.arange(size, dtype=np.float32) + 0.5) * (2.0 / size) - 1.0
    a_grid, b_grid = np.meshgrid(coords, coords)

    if face == "px":
        x, y, z = np.ones_like(a_grid), -b_grid, a_grid
    elif face == "nx":
        x, y, z = -np.ones_like(a_grid), -b_grid, -a_grid
    elif face == "py":
        x, y, z = a_grid, np.ones_like(a_grid), -b_grid
    elif face == "ny":
        x, y, z = a_grid, -np.ones_like(a_grid), b_grid
    elif face == "pz":
        x, y, z = a_grid, -b_grid, -np.ones_like(a_grid)
    elif face == "nz":
        x, y, z = -a_grid, -b_grid, np.ones_like(a_grid)
    else:
        raise ValueError(f"Unknown face: {face}")

    theta = np.arctan2(x, -z)
    phi = np.arctan2(y, np.hypot(x, z))

    u = (0.5 + theta / (2.0 * math.pi)) * src_w - 0.5
    v = (0.5 - phi / math.pi) * src_h - 0.5

    u0 = np.floor(u).astype(np.int32)
    v0 = np.floor(v).astype(np.int32)
    du = (u - u0)[..., None]
    dv = (v - v0)[..., None]

    x0 = np.mod(u0, src_w)
    x1 = np.mod(u0 + 1, src_w)
    y0 = np.clip(v0, 0, src_h - 1)
    y1 = np.clip(v0 + 1, 0, src_h - 1)

    c00 = src_arr[y0, x0]
    c10 = src_arr[y0, x1]
    c01 = src_arr[y1, x0]
    c11 = src_arr[y1, x1]

    out = (
        c00 * (1.0 - du) * (1.0 - dv)
        + c10 * du * (1.0 - dv)
        + c01 * (1.0 - du) * dv
        + c11 * du * dv
    )
    return Image.fromarray(np.clip(np.rint(out), 0, 255).astype(np.uint8), mode="RGB")


def _render_face_python(src_img: Image.Image, face: str, size: int) -> Image.Image:
    """Render a single cubemap face using pure-Python bilinear sampling."""
    src_w, src_h = src_img.size
    src_pixels = src_img.load()
    if src_pixels is None:
        raise RuntimeError("Failed to access source image pixel data.")

    out_img = Image.new("RGB", (size, size))
    out_pixels = out_img.load()
    if out_pixels is None:
        raise RuntimeError("Failed to allocate output image pixel buffer.")

    dir_fn = _face_direction_fns()[face]
    inv_two_pi = 1.0 / (2.0 * math.pi)
    inv_pi = 1.0 / math.pi
    max_y = src_h - 1
    step = 2.0 / size

    atan2 = math.atan2
    hypot = math.hypot
    floor = math.floor

    b_values = [(row + 0.5) * step - 1.0 for row in range(size)]
    a_values = [(col + 0.5) * step - 1.0 for col in range(size)]

    for row, b in enumerate(b_values):
        for col, a in enumerate(a_values):
            x, y, z = dir_fn(a, b)
            theta = atan2(x, -z)
            phi = atan2(y, hypot(x, z))

            u = (0.5 + theta * inv_two_pi) * src_w - 0.5
            v = (0.5 - phi * inv_pi) * src_h - 0.5

            u0 = floor(u)
            v0 = floor(v)
            du = u - u0
            dv = v - v0

            x0 = u0 % src_w
            x1 = (u0 + 1) % src_w
            y0 = 0 if v0 < 0 else (max_y if v0 > max_y else v0)
            v1 = v0 + 1
            y1 = 0 if v1 < 0 else (max_y if v1 > max_y else v1)

            r00, g00, b00 = src_pixels[x0, y0]
            r10, g10, b10 = src_pixels[x1, y0]
            r01, g01, b01 = src_pixels[x0, y1]
            r11, g11, b11 = src_pixels[x1, y1]

            w00 = (1.0 - du) * (1.0 - dv)
            w10 = du * (1.0 - dv)
            w01 = (1.0 - du) * dv
            w11 = du * dv

            out_pixels[col, row] = (
                int(r00 * w00 + r10 * w10 + r01 * w01 + r11 * w11 + 0.5),
                int(g00 * w00 + g10 * w10 + g01 * w01 + g11 * w11 + 0.5),
                int(b00 * w00 + b10 * w10 + b01 * w01 + b11 * w11 + 0.5),
            )

    return out_img


def _save_image(img: Image.Image, path: Path, fmt: str, quality: int) -> None:
    """Save an image in the requested format and quality."""
    pillow_fmt = PILLOW_FORMAT_MAP[fmt]
    save_kwargs: dict[str, object] = {}
    if fmt in {"webp", "jpg"}:
        save_kwargs["quality"] = quality
    if fmt == "webp":
        save_kwargs["method"] = 4
    img.save(path, format=pillow_fmt, **save_kwargs)


def convert_equirectangular_to_cubemap(
    input_path: Path,
    output_dir: Path,
    size: int = 0,
    fmt: str = "webp",
    quality: int = 92,
    stripe: bool = False,
) -> list[Path]:
    """Convert one equirectangular panorama image into 6 cubemap face images."""
    with Image.open(input_path) as raw_img:
        src_img = raw_img.convert("RGB")

    face_size = size if size > 0 else max(512, src_img.width // 4)
    output_dir.mkdir(parents=True, exist_ok=True)

    render_fn = _render_face_numpy if np is not None else _render_face_python
    written_files: list[Path] = []
    rendered_faces: list[Image.Image] = []

    for face in FACE_NAMES:
        face_img = render_fn(src_img, face, face_size)
        rendered_faces.append(face_img)
        face_path = output_dir / f"{face}.{fmt}"
        _save_image(face_img, face_path, fmt, quality)
        written_files.append(face_path)

    if stripe:
        atlas = Image.new("RGB", (face_size * len(FACE_NAMES), face_size))
        for idx, face_img in enumerate(rendered_faces):
            atlas.paste(face_img, (idx * face_size, 0))
        stripe_path = output_dir / f"stripe.{fmt}"
        _save_image(atlas, stripe_path, fmt, quality)
        written_files.append(stripe_path)

    return written_files


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Split equirectangular 360° panorama image(s) into 6 Three.js cubemap faces."
    )
    parser.add_argument(
        "input",
        type=Path,
        help="Path to an equirectangular image or a directory of images.",
    )
    parser.add_argument(
        "-o",
        "--output",
        type=Path,
        default=None,
        help=(
            "Output directory. Defaults to <input_parent>/cubemap for a single file, "
            "or <input>/cubemaps for a directory."
        ),
    )
    parser.add_argument(
        "--size",
        type=int,
        default=0,
        help="Output face width/height in pixels (default: 0 = auto max(512, width // 4)).",
    )
    parser.add_argument(
        "--format",
        choices=("webp", "jpg", "png"),
        default="webp",
        help="Output image format (default: webp).",
    )
    parser.add_argument(
        "--quality",
        type=int,
        default=92,
        help="Lossy compression quality 1-100 for webp/jpg (default: 92).",
    )
    parser.add_argument(
        "--stripe",
        action="store_true",
        help="Also save a 6x1 horizontal atlas stripe.<format> in order [px, nx, py, ny, pz, nz].",
    )
    return parser.parse_args()


def main() -> int:
    args = _parse_args()
    input_path: Path = args.input

    if not input_path.exists():
        raise SystemExit(f"Input path does not exist: {input_path}")

    if not 1 <= args.quality <= 100:
        raise SystemExit("--quality must be between 1 and 100")

    if args.size < 0:
        raise SystemExit("--size must be >= 0")

    if input_path.is_file():
        output_dir = args.output if args.output is not None else input_path.parent / "cubemap"
        written = convert_equirectangular_to_cubemap(
            input_path=input_path,
            output_dir=output_dir,
            size=args.size,
            fmt=args.format,
            quality=args.quality,
            stripe=args.stripe,
        )
        print(f"Generated {len(written)} file(s) in {output_dir}")
        return 0

    if input_path.is_dir():
        output_root = args.output if args.output is not None else input_path / "cubemaps"
        images = sorted(
            p for p in input_path.iterdir()
            if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS
        )
        if not images:
            raise SystemExit(f"No supported panorama images found in {input_path}")

        for img_path in images:
            target_dir = output_root / img_path.stem
            written = convert_equirectangular_to_cubemap(
                input_path=img_path,
                output_dir=target_dir,
                size=args.size,
                fmt=args.format,
                quality=args.quality,
                stripe=args.stripe,
            )
            print(f"[{img_path.name}] Generated {len(written)} file(s) in {target_dir}")
        return 0

    raise SystemExit(f"Unsupported input path: {input_path}")


if __name__ == "__main__":
    raise SystemExit(main())
