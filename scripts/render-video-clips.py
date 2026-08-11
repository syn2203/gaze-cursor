#!/usr/bin/env python3
"""把拆件动画烘焙成绿幕视频素材（walk / idle / scare）。

用法:  python3 scripts/render-video-clips.py
依赖:  Pillow, ffmpeg（PATH 中可用，macOS 通常位于 /opt/homebrew/bin）
输出:  web/assets/clips/{walk,idle,scare}.mp4
        帧序列中间产物输出到 assets/video-frames/（已被 .gitignore 忽略）

视频背景为纯绿 (0, 255, 0)，运行时由 web/renderers/video-renderer.js
中的 WebGL 片元着色器做 YUV 色度抠像（chroma key）。
"""
from math import pi, sin
from pathlib import Path
import shutil
import subprocess
import sys

from PIL import Image, ImageChops, ImageDraw
ROOT = Path(__file__).resolve().parents[1]
FRAME_DIR = ROOT / "assets/video-frames"
OUT_DIR = ROOT / "web/assets/clips"
CHROMA_KEY = (0, 255, 0)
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

# 每个 clip 的帧数 / 帧率 / 是否无缝循环
CLIPS = {
    "walk": {"frames": 48, "fps": 48, "loop": True},
    "idle": {"frames": 24, "fps": 24, "loop": True},
    "scare": {"frames": 45, "fps": 30, "loop": False},
}


def clamp(value, low, high):
    return max(low, min(high, value))


def walk_rotation(part_name, phase01, spec):
    """三脚架步态：三足同步摆动，另三足反相；触角低频摆动。"""
    phase = phase01 * 2 * pi
    if part_name == "antenna-left":
        return sin(phase + pi / 5) * 0.9
    if part_name == "antenna-right":
        return -sin(phase - pi / 7) * 0.9
    if part_name in spec["tripod_a"]:
        return sin(phase) * 1.8
    return -sin(phase) * 1.8


def idle_rotation(part_name, phase01, spec):
    """呼吸待机：腿几乎不动，触角缓缓飘动，身体由外层做缩放。"""
    phase = phase01 * 2 * pi
    if part_name == "antenna-left":
        return sin(phase + pi / 5) * 0.7
    if part_name == "antenna-right":
        return -sin(phase - pi / 7) * 0.7
    if part_name in spec["tripod_a"]:
        return sin(phase) * 0.30
    return -sin(phase) * 0.30


def scare_rotation(part_name, phase01, spec):
    """受惊扑腾：先下蹲，再剧烈高频扑腾，最后衰减回稳。"""
    if phase01 < 0.18:
        return 0.0  # 下蹲准备
    envelope = 1.0
    if phase01 > 0.72:
        envelope = clamp(1.0 - (phase01 - 0.72) / 0.28, 0.0, 1.0)
    wobble = sin((phase01 - 0.18) / 0.82 * pi * 2 * 3.5)
    amplitude = 2.6
    if part_name == "antenna-left":
        return wobble * 1.1 * envelope
    if part_name == "antenna-right":
        return -wobble * 1.1 * envelope
    if part_name in spec["tripod_a"]:
        return wobble * amplitude * envelope
    return -wobble * amplitude * envelope


def jump_curve(phase01):
    """惊吓时的整体垂直跳动：0 → 跃起 → 落地衰减 → 0（返回 0~1 的高度）。"""
    if phase01 < 0.18:
        return 0.0
    if phase01 < 0.45:
        return sin((phase01 - 0.18) / 0.27 * pi)
    if phase01 < 0.80:
        return max(0.0, 1.0 - (phase01 - 0.45) / 0.35) * 0.9
    return 0.0


def rotation_for(clip_name, part_name, phase01, spec):
    if clip_name == "walk":
        return walk_rotation(part_name, phase01, spec)
    if clip_name == "idle":
        return idle_rotation(part_name, phase01, spec)
    return scare_rotation(part_name, phase01, spec)


def even_size(width, height):
    return width - (width % 2), height - (height % 2)


def patch_root_gaps(frame, source, corridor):
    """把身体根部的空洞用源图补上（与 render-insect-frames.py 一致）。"""
    width, height = source.size
    mask = Image.new("L", source.size, 0)
    draw = ImageDraw.Draw(mask)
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
    missing = ImageChops.multiply(missing, mask)
    patch = source.copy()
    patch.putalpha(missing)
    return Image.alpha_composite(frame, patch)


def render_clip(clip_name, spec):
    source = Image.open(spec["source"]).convert("RGBA")
    parts = {
        path.stem: Image.open(path).convert("RGBA")
        for path in spec["parts"].glob("*.png")
    }
    body = parts.pop("body")
    clip = CLIPS[clip_name]
    width, height = source.size
    frame_dir = FRAME_DIR / clip_name
    frame_dir.mkdir(parents=True, exist_ok=True)
    for old in frame_dir.glob("frame-*.png"):
        old.unlink()

    for index in range(clip["frames"]):
        phase01 = index / clip["frames"]
        canvas = Image.new("RGBA", (width, height), (0, 0, 0, 0))

        for part_name, part in parts.items():
            pivot = spec["pivots"][part_name]
            rotated = part.rotate(
                rotation_for(clip_name, part_name, phase01, spec),
                resample=Image.Resampling.BICUBIC,
                center=(pivot[0] * width, pivot[1] * height),
            )
            canvas = Image.alpha_composite(canvas, rotated)

        if clip_name == "idle":
            breathe = 1.0 + 0.012 * sin(phase01 * 2 * pi)
            body_frame = body.resize(
                (round(width * breathe), round(height * breathe)),
                Image.Resampling.LANCZOS,
            )
            canvas.alpha_composite(
                body_frame,
                ((width - body_frame.width) // 2, (height - body_frame.height) // 2),
            )
        else:
            canvas.alpha_composite(body)

        canvas = patch_root_gaps(canvas, source, spec["root_corridor"])

        # 惊吓时整体垂直跳起
        dy = -int(round(jump_curve(phase01) * 14)) if clip_name == "scare" else 0

        # 合成到纯绿背景（绿幕）：dy 为负时向上跳起，超出部分自动裁切
        green = Image.new("RGB", (width, height), CHROMA_KEY)
        green.paste(canvas, (0, dy), canvas)

        # 缩放为偶数尺寸，利于 yuv420p 编码
        scale = min(1.0, MAX_OUTPUT_SIZE / max(width, height))
        nw, nh = even_size(round(width * scale), round(height * scale))
        green = green.resize((nw, nh), Image.Resampling.LANCZOS)
        green.save(frame_dir / f"frame-{index:02d}.png", optimize=True)

    print(f"  {clip_name}: {clip['frames']} 帧已渲染 -> {frame_dir}")


def encode_clip(clip_name):
    clip = CLIPS[clip_name]
    frame_dir = FRAME_DIR / clip_name
    out_dir = OUT_DIR
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"{clip_name}.mp4"
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("未找到 ffmpeg，请安装或加入 PATH")
    cmd = [
        ffmpeg, "-y",
        "-framerate", str(clip["fps"]),
        "-i", str(frame_dir / "frame-%02d.png"),
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-crf", "17",
        "-preset", "medium",
        "-movflags", "+faststart",
        str(out_path),
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        print(result.stderr, file=sys.stderr)
        raise RuntimeError(f"ffmpeg 编码 {clip_name} 失败")
    print(f"  {clip_name}: 已编码 -> {out_path} ({out_path.stat().st_size / 1024:.0f} KB)")


def main():
    for insect_kind, spec in SPECS.items():
        for clip_name in CLIPS:
            print(f"渲染 {insect_kind}/{clip_name} ...")
            render_clip(clip_name, spec)
    for clip_name in CLIPS:
        encode_clip(clip_name)
    print("完成。绿幕视频素材已生成到 web/assets/clips/")


if __name__ == "__main__":
    main()
