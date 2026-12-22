"""Builds the pictures in docs/img: one GIF per pose and one panel per language.
Usage (Windows, with Pillow installed, after src/mascot/build.cmd): python tools/render_docs.py
"""
import re, subprocess, tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "img"
Z, FRAMES, STEP = 128, 90, 2          # atlas cell, frames per pose, keep one frame out of two (15 fps)
BG = (12, 12, 12)
CW, CH, SIZE = 11, 22, 20             # panel cell and font size
FONT = ImageFont.truetype("consola.ttf", SIZE)


def save_gif(frames, path):
    # one shared palette for all frames: no flicker, smaller files
    w, h = frames[0].size
    pick = frames[:: max(1, len(frames) // 8)]
    strip = Image.new("RGB", (w, h * len(pick)))
    for i, f in enumerate(pick):
        strip.paste(f, (0, i * h))
    pal = strip.quantize(128)
    out = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in frames]
    out[0].save(path, save_all=True, append_images=out[1:], duration=70, loop=0, optimize=True)


def panel(lang, ctx=23):
    ansi = subprocess.run(["node", str(ROOT / "tools/demo.mjs"), lang, str(ctx), "102", "--slot"], capture_output=True, encoding="utf-8", check=True).stdout
    lines = ansi.rstrip("\n").split("\n")
    img = Image.new("RGB", (CW * 98 + 24, CH * len(lines) + 24), BG)
    d = ImageDraw.Draw(img)
    for y, line in enumerate(lines):
        x, col = 0, (225, 230, 245)
        for part in re.split(r"(\x1b\[[0-9;]*m)", line):
            m = re.match(r"\x1b\[38;2;(\d+);(\d+);(\d+)m", part)
            if m:
                col = tuple(map(int, m.groups()))
            elif not part.startswith("\x1b"):
                for ch in part:
                    cell(d, 12 + x * CW, 12 + y * CH, ch, col)
                    x += 1
    return img


def cell(d, x, y, ch, col):
    r = {"█": (0, 0, CW, CH), "▀": (0, 0, CW, CH // 2), "▄": (0, CH // 2, CW, CH), "▌": (0, 0, CW // 2, CH)}.get(ch)
    if ch == "◊" or ch == " ":
        return
    if r:
        d.rectangle((x + r[0], y + r[1], x + r[2] - 1, y + r[3] - 1), fill=col)
    elif ch == "░":
        d.rectangle((x, y, x + CW - 1, y + CH - 1), fill=tuple((c + 3 * b) // 4 for c, b in zip(col, BG)))
    elif ch in "─│┌┐└┘├┤┬┴":
        cx, cy = x + CW // 2, y + CH // 2
        if ch in "─┌└├┬┴": d.line((cx, cy, x + CW, cy), fill=col)
        if ch in "─┐┘┤┬┴": d.line((x, cy, cx, cy), fill=col)
        if ch in "│┌┐├┤┬": d.line((cx, cy, cx, y + CH), fill=col)
        if ch in "│└┘├┤┴": d.line((cx, y, cx, cy), fill=col)
    else:
        d.text((x, y), ch, font=FONT, fill=col)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([str(ROOT / "src/mascot/mascot.exe"), "--atlas", tmp], check=True)
        names = (Path(tmp) / "atlas.txt").read_text(encoding="utf-8").split()
        with Image.open(Path(tmp) / "atlas.png") as a:
            atlas = a.convert("RGBA")
    poses = {}
    for k, name in enumerate(names):
        frames = []
        for i in range(0, FRAMES, STEP):
            f = Image.new("RGB", (Z, Z), BG)
            c = atlas.crop((i * Z, k * Z, (i + 1) * Z, (k + 1) * Z))
            f.paste(c, (0, 0), c)
            frames.append(f)
        poses[name] = frames
        save_gif(frames, OUT / f"pose-{name}.gif")
    spot = (12 + 2 * CW + (12 * CW - Z) // 2, 12 + CH + (6 * CH - Z) // 2)
    for lang in ("en", "fr", "es", "it"):
        img = panel(lang)
        img.paste(poses["write"][10], spot)
        img.save(OUT / f"panel-{lang}.png", optimize=True)
    base, hero = panel("en"), []
    for name in ("think", "read", "write", "test", "github", "waiting", "done"):
        for f in poses[name][:22] if name != "done" else poses[name][:34]:
            img = base.copy()
            img.paste(f, spot)
            hero.append(img)
    save_gif(hero, OUT / "hero.gif")


main()
