#!/usr/bin/env python3
"""Converte uma foto panorâmica 360° equiretangular nas 6 faces de um Cubemap (padrão WebGL / Three.js CubeTextureLoader)."""

import math
import sys
from pathlib import Path
from PIL import Image


def sample_bilinear(src_bytes: bytes, w: int, h: int, x: float, y: float) -> tuple[int, int, int]:
    """Amostragem bilinear com wrap horizontal (360°) e clamp vertical (polos)."""
    x0 = math.floor(x)
    y0 = math.floor(y)
    fx = x - x0
    fy = y - y0

    x0_w = x0 % w
    x1_w = (x0 + 1) % w
    y0_c = max(0, min(h - 1, y0))
    y1_c = max(0, min(h - 1, y0 + 1))

    i00 = (y0_c * w + x0_w) * 3
    i10 = (y0_c * w + x1_w) * 3
    i01 = (y1_c * w + x0_w) * 3
    i11 = (y1_c * w + x1_w) * 3

    w00 = (1.0 - fx) * (1.0 - fy)
    w10 = fx * (1.0 - fy)
    w01 = (1.0 - fx) * fy
    w11 = fx * fy

    r = round(src_bytes[i00] * w00 + src_bytes[i10] * w10 + src_bytes[i01] * w01 + src_bytes[i11] * w11)
    g = round(src_bytes[i00 + 1] * w00 + src_bytes[i10 + 1] * w10 + src_bytes[i01 + 1] * w01 + src_bytes[i11 + 1] * w11)
    b = round(src_bytes[i00 + 2] * w00 + src_bytes[i10 + 2] * w10 + src_bytes[i01 + 2] * w01 + src_bytes[i11 + 2] * w11)
    return r, g, b


def direction_for_face(face: str, uf: float, vf: float) -> tuple[float, float, float]:
    """
    Direção no espaço de mundo do Three.js para cada face do CubeTextureLoader.
    Segue exatamente a convenção RenderMan/WebGL usada por WebGLBackground (rx = -dx, ry = dy, rz = dz).
    """
    if face == "px":
        return -1.0, -vf, -uf
    if face == "nx":
        return 1.0, -vf, uf
    if face == "py":
        return -uf, 1.0, vf
    if face == "ny":
        return -uf, -1.0, -vf
    if face == "pz":
        return -uf, -vf, 1.0
    if face == "nz":
        return uf, -vf, -1.0
    raise ValueError(f"Face desconhecida: {face}")


def convert_equirect_to_cubemap(input_path: Path, output_dir: Path, face_size: int = 512) -> None:
    img = Image.open(input_path).convert("RGB")
    w, h = img.size
    src_bytes = img.tobytes()
    output_dir.mkdir(parents=True, exist_ok=True)

    two_pi = 2.0 * math.pi
    faces = ("px", "nx", "py", "ny", "pz", "nz")

    for face in faces:
        out = bytearray(face_size * face_size * 3)
        idx = 0
        for row in range(face_size):
            vf = 2.0 * ((row + 0.5) / face_size) - 1.0
            for col in range(face_size):
                uf = 2.0 * ((col + 0.5) / face_size) - 1.0
                dx, dy, dz = direction_for_face(face, uf, vf)
                inv_len = 1.0 / math.sqrt(dx * dx + dy * dy + dz * dz)
                dx *= inv_len
                dy *= inv_len
                dz *= inv_len

                u = math.atan2(dz, dx) / two_pi + 0.5
                v_gl = math.asin(max(-1.0, min(1.0, dy))) / math.pi + 0.5

                px = u * w - 0.5
                py = (1.0 - v_gl) * h - 0.5

                r, g, b = sample_bilinear(src_bytes, w, h, px, py)
                out[idx] = r
                out[idx + 1] = g
                out[idx + 2] = b
                idx += 3

        face_img = Image.frombytes("RGB", (face_size, face_size), bytes(out))
        face_img.save(output_dir / f"{face}.webp", format="WEBP", quality=95)
        print(f"Gerada face: {output_dir / f'{face}.webp'}")


if __name__ == "__main__":
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("assets/panoramas/p0/equirectangular.webp")
    dst = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("assets/panoramas/p0/cubemap")
    size = int(sys.argv[3]) if len(sys.argv) > 3 else 512
    convert_equirect_to_cubemap(src, dst, size)
