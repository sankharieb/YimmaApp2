from pathlib import Path
from PIL import Image, ImageDraw
import math

root = Path("C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/assets/mascot")
out = Path("C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/mascot_all_assets_contact_sheet.png")

files = sorted([
    p for p in root.rglob("*")
    if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}
])

print(f"Images found: {len(files)}")

if not files:
    raise SystemExit(f"No images found under: {root}")

thumb_w = 220
thumb_h = 220
label_h = 55
cols = 5
rows = math.ceil(len(files) / cols)

sheet = Image.new(
    "RGB",
    (cols * thumb_w, rows * (thumb_h + label_h)),
    "white"
)

draw = ImageDraw.Draw(sheet)

for i, path in enumerate(files):
    try:
        img = Image.open(path).convert("RGBA")

        bg = Image.new("RGBA", img.size, "white")
        bg.alpha_composite(img)
        img = bg.convert("RGB")

        img.thumbnail((thumb_w - 16, thumb_h - 16))

        canvas = Image.new("RGB", (thumb_w, thumb_h), "white")

        x = (thumb_w - img.width) // 2
        y = (thumb_h - img.height) // 2

        canvas.paste(img, (x, y))

        col = i % cols
        row = i // cols

        px = col * thumb_w
        py = row * (thumb_h + label_h)

        sheet.paste(canvas, (px, py))

        label = path.name

        if len(label) > 32:
            label = label[:29] + "..."

        draw.text(
            (px + 6, py + thumb_h + 5),
            f"{i + 1:03d} {label}",
            fill="black"
        )

    except Exception as exc:
        print(f"Skipped {path}: {exc}")

sheet.save(out)

print(f"Created: {out}")
