from math import pi, sin
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
FRAME_COUNT = 8
MAX_OUTPUT_SIZE = 560


SPECS = {
    "cockroach": {
        "source": ROOT / "web/assets/cockroach-sprite.png",
        "parts": ROOT / "assets/rig-parts/cockroach",
        "pivots": {
            "antenna-left": (0.51, 0.29),
            "antenna-right": (0.49, 0.29),
            "front-left": (0.52, 0.39),
            "front-right": (0.48, 0.39),
            "middle-left": (0.52, 0.54),
            "middle-right": (0.48, 0.54),
            "rear-left": (0.52, 0.69),
            "rear-right": (0.48, 0.69),
        },
        "tripod_a": {"front-left", "middle-right", "rear-left"},
        "tripod_b": {"front-right", "middle-left", "rear-right"},
        "root_corridor": (0.30, 0.20, 0.70, 0.78),
    },
}


def rotation_for(kind, part_name, phase):
    if part_name == "antenna-left":
        return sin(phase + pi / 5) * 0.9
    if part_name == "antenna-right":
        return -sin(phase - pi / 7) * 0.9

    if part_name in SPECS[kind]["tripod_a"]:
        return sin(phase) * 1.8
    return -sin(phase) * 1.8


def patch_root_gaps(frame, source, corridor):
    width, height = source.size
    corridor_mask = Image.new("L", source.size, 0)
    draw = ImageDraw.Draw(corridor_mask)
    draw.rectangle(
        (
            int(corridor[0] * width),
            int(corridor[1] * height),
            int(corridor[2] * width),
            int(corridor[3] * height),
        ),
        fill=255,
    )
    missing = ImageChops.subtract(source.getchannel("A"), frame.getchannel("A"))
    missing = ImageChops.multiply(missing, corridor_mask)
    patch = source.copy()
    patch.putalpha(missing)
    return Image.alpha_composite(frame, patch)


def resize_for_runtime(frame):
    scale = min(1.0, MAX_OUTPUT_SIZE / max(frame.size))
    size = (round(frame.width * scale), round(frame.height * scale))
    return frame.resize(size, Image.Resampling.LANCZOS)


def render(kind, spec):
    source = Image.open(spec["source"]).convert("RGBA")
    parts = {
        path.stem: Image.open(path).convert("RGBA")
        for path in spec["parts"].glob("*.png")
    }
    output_dir = ROOT / f"assets/rendered-frames/{kind}"
    output_dir.mkdir(parents=True, exist_ok=True)

    body = parts.pop("body")
    width, height = source.size
    for index in range(FRAME_COUNT):
        phase = index / FRAME_COUNT * pi * 2
        frame = Image.new("RGBA", source.size, (0, 0, 0, 0))

        for part_name, part in parts.items():
            pivot = spec["pivots"][part_name]
            rotated = part.rotate(
                rotation_for(kind, part_name, phase),
                resample=Image.Resampling.BICUBIC,
                center=(pivot[0] * width, pivot[1] * height),
            )
            frame = Image.alpha_composite(frame, rotated)

        frame = Image.alpha_composite(frame, body)
        frame = patch_root_gaps(frame, source, spec["root_corridor"])
        frame = resize_for_runtime(frame)
        frame.save(output_dir / f"frame-{index:02d}.png", optimize=True)


for insect_kind, insect_spec in SPECS.items():
    render(insect_kind, insect_spec)
