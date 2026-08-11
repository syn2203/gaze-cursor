from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]


def save_parts(source_path, output_dir, classifier):
    source = Image.open(source_path).convert("RGBA")
    width, height = source.size
    alpha = source.getchannel("A")
    groups = {}

    for y in range(height):
        for x in range(width):
            if alpha.getpixel((x, y)) == 0:
                continue
            name = classifier(x / width, y / height)
            groups.setdefault(name, Image.new("L", source.size, 0)).putpixel((x, y), alpha.getpixel((x, y)))

    output_dir.mkdir(parents=True, exist_ok=True)
    for name, mask in groups.items():
        part = source.copy()
        part.putalpha(mask)
        part.save(output_dir / f"{name}.png", optimize=True)


def cockroach_part(x, y):
    if 0.35 <= x <= 0.65 and y >= 0.20:
        return "body"
    if y < 0.31:
        return "antenna-left" if x < 0.5 else "antenna-right"
    side = "left" if x < 0.5 else "right"
    if y < 0.50:
        return f"front-{side}"
    if y < 0.68:
        return f"middle-{side}"
    return f"rear-{side}"


save_parts(
    ROOT / "web/assets/cockroach-sprite.png",
    ROOT / "assets/rig-parts/cockroach",
    cockroach_part,
)
