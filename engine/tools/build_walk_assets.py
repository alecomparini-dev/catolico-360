"""Prepara vistas direcionais e mapas de movimento para o experimento do Degrau 5.

Requer Pillow, NumPy e OpenCV somente na geração offline; a engine usa os arquivos prontos.
Execute: python3 tools/build_walk_assets.py endpoints | build
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image

ENGINE = Path(__file__).resolve().parents[1]
ROOT = ENGINE / "assets/walk"
WIDTH, HEIGHT = 1280, 640
FLOW_WIDTH, FLOW_HEIGHT = 256, 128
FLOW_RANGE = 0.35


def sample(image: np.ndarray, x: np.ndarray, y: np.ndarray) -> np.ndarray:
    h, w = image.shape[:2]
    x = np.clip(x, 0, w - 1)
    y = np.clip(y, 0, h - 1)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    x1, y1 = np.minimum(x0 + 1, w - 1), np.minimum(y0 + 1, h - 1)
    tx, ty = x - x0, y - y0
    if image.ndim == 3:
        tx, ty = tx[..., None], ty[..., None]
    return ((1 - ty) * ((1 - tx) * image[y0, x0] + tx * image[y0, x1])
            + ty * ((1 - tx) * image[y1, x0] + tx * image[y1, x1]))


def endpoint(point: str, heading: int) -> Image.Image:
    """Mesmo referencial/UV do cubemap da engine; FOV vertical 90°, aspecto 2:1."""
    y, x = np.mgrid[0:HEIGHT, 0:WIDTH]
    dx = (2 * (x + 0.5) / WIDTH - 1) * WIDTH / HEIGHT
    dy = 1 - 2 * (y + 0.5) / HEIGHT
    dz = -np.ones_like(dx)
    if heading == 180:
        dx, dz = -dx, -dz
    ax, ay, az = np.abs(dx), np.abs(dy), np.abs(dz)
    dominant = np.argmax(np.stack([ax, ay, az]), axis=0)
    output = np.zeros((HEIGHT, WIDTH, 3), dtype=np.float32)
    faces = [
        ("px", (dominant == 0) & (dx > 0), -dz / ax, dy / ax),
        ("nx", (dominant == 0) & (dx < 0), dz / ax, dy / ax),
        ("py", (dominant == 1) & (dy > 0), dx / np.maximum(ay, 1e-6), -dz / np.maximum(ay, 1e-6)),
        ("ny", (dominant == 1) & (dy < 0), dx / np.maximum(ay, 1e-6), dz / np.maximum(ay, 1e-6)),
        ("pz", (dominant == 2) & (dz > 0), dx / az, dy / az),
        ("nz", (dominant == 2) & (dz < 0), -dx / az, dy / az),
    ]
    for name, mask, u, v in faces:
        source = np.asarray(Image.open(ENGINE / f"assets/panoramas/{point}/full/{name}.webp").convert("RGB"), dtype=np.float32)
        s = source.shape[0]
        output[mask] = sample(source, (u[mask] + 1) * s / 2 - 0.5, (1 - v[mask]) * s / 2 - 0.5)
    return Image.fromarray(np.uint8(np.clip(output, 0, 255)))


def endpoints() -> None:
    for direction, start, end, heading in [("ida", "p0", "p1", 0), ("volta", "p1", "p0", 180)]:
        directory = ROOT / direction
        directory.mkdir(parents=True, exist_ok=True)
        for index, point in [(0, start), (5, end)]:
            endpoint(point, heading).save(directory / f"{index:02}.png")
    print("Quatro vistas de extremidade projetadas a partir dos cubemaps.")


def optical_flow(first: Image.Image, second: Image.Image) -> np.ndarray:
    """DIS com refinamento variacional; estima correspondência 2D, não profundidade."""
    import cv2
    size = (512, 256)
    a = np.asarray(first.convert("L").resize(size, Image.Resampling.LANCZOS))
    b = np.asarray(second.convert("L").resize(size, Image.Resampling.LANCZOS))
    estimator = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    estimator.setFinestScale(0)
    estimator.setGradientDescentIterations(25)
    estimator.setVariationalRefinementIterations(10)
    flow = estimator.calc(a, b, None)
    flow[..., 0] /= size[0]
    flow[..., 1] /= size[1]
    flow = cv2.resize(flow, (FLOW_WIDTH, FLOW_HEIGHT), interpolation=cv2.INTER_AREA)
    return np.clip(flow, -FLOW_RANGE, FLOW_RANGE)


def confidence(flow: np.ndarray, reverse: np.ndarray, first: Image.Image, second: Image.Image) -> np.ndarray:
    y, x = np.mgrid[:FLOW_HEIGHT, :FLOW_WIDTH]
    px, py = x + flow[..., 0] * FLOW_WIDTH, y + flow[..., 1] * FLOW_HEIGHT
    round_trip = np.linalg.norm(flow + sample(reverse, px, py), axis=-1)
    a = np.asarray(first.convert("L").resize((FLOW_WIDTH, FLOW_HEIGHT)), dtype=float) / 255
    b = np.asarray(second.convert("L").resize((FLOW_WIDTH, FLOW_HEIGHT)), dtype=float) / 255
    mismatch = np.abs(a - sample(b, px, py))
    valid = (px >= 0) & (px < FLOW_WIDTH) & (py >= 0) & (py < FLOW_HEIGHT)
    return valid * np.clip(1 - round_trip / 0.04, 0, 1) * np.clip(1 - mismatch / 0.4, 0, 1)


def encode_flow(flow: np.ndarray, certainty: np.ndarray, path: Path) -> None:
    encoded = np.zeros((*flow.shape[:2], 3), dtype=np.uint8)
    # R/G = deslocamento normalizado, y positivo para baixo; 128 representa zero exato.
    encoded[..., :2] = np.clip(np.round(flow / FLOW_RANGE * 127 + 128), 1, 255).astype(np.uint8)
    encoded[..., 2] = np.uint8(np.round(certainty * 255))
    Image.fromarray(encoded).save(path)


def build() -> None:
    manifest = {"width": WIDTH, "height": HEIGHT, "verticalFov": 90, "flowRange": FLOW_RANGE, "routes": {}}
    for direction in ["ida", "volta"]:
        directory = ROOT / direction
        frames = []
        for index in range(6):
            source = Image.open(directory / f"{index:02}.png").convert("RGB")
            if abs(source.width / source.height - 2) > 0.02:
                raise ValueError(f"{directory}/{index:02}.png precisa ter aspecto 2:1, recebido {source.size}")
            source = source.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
            source.save(directory / f"{index:02}.webp", quality=88, method=6)
            frames.append(source)
        for index in range(5):
            forward = optical_flow(frames[index], frames[index + 1])
            backward = optical_flow(frames[index + 1], frames[index])
            encode_flow(forward, confidence(forward, backward, frames[index], frames[index + 1]), directory / f"{index:02}-forward.png")
            encode_flow(backward, confidence(backward, forward, frames[index + 1], frames[index]), directory / f"{index:02}-backward.png")
        files = list(directory.glob("*.webp")) + list(directory.glob("*-forward.png")) + list(directory.glob("*-backward.png"))
        manifest["routes"][direction] = {"frames": 6, "intervals": 5, "bytes": sum(p.stat().st_size for p in files)}
        print(direction, manifest["routes"][direction], flush=True)
    (ROOT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["endpoints", "build"])
    args = parser.parse_args()
    endpoints() if args.command == "endpoints" else build()
