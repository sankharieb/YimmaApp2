from pathlib import Path
from PIL import Image, ImageDraw
import math

root = Path("C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/assets/mascot")
expression_dir = root / "expressions"
out = Path("C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/yimma_expression_audit_sheet.png")

files = sorted([
    p for p in expression_dir.iterdir()
    if p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}
])

thumb_w = 360
thumb_h = 360
label_h = 72
cols = 4
rows = math.ceil(len(files) / cols)

sheet = Image.new(
    "RGB",
    (cols * thumb_w, rows * (thumb_h + label_h)),
    "white"
)

draw = ImageDraw.Draw(sheet)

for i, path in enumerate(files):
    img = Image.open(path).convert("RGBA")

    # Checkerboard makes real transparency vs fake backgrounds visible.
    checker = Image.new("RGBA", img.size, "white")
    cd = ImageDraw.Draw(checker)
    size = 32

    for y in range(0, img.height, size):
        for x in range(0, img.width, size):
            if (x // size + y // size) % 2:
                cd.rectangle(
                    (x, y, x + size - 1, y + size - 1),
                    fill=(225, 225, 225, 255)
                )

    checker.alpha_composite(img)
    img = checker.convert("RGB")
    img.thumbnail((thumb_w - 20, thumb_h - 20))

    canvas = Image.new("RGB", (thumb_w, thumb_h), "white")
    x = (thumb_w - img.width) // 2
    y = (thumb_h - img.height) // 2
    canvas.paste(img, (x, y))

    col = i % cols
    row = i // cols
    px = col * thumb_w
    py = row * (thumb_h + label_h)

    sheet.paste(canvas, (px, py))

    # Expression directory starts at global contact-sheet #027.
    global_num = i + 27

    label = path.name
    if len(label) > 46:
        label = label[:43] + "..."

    draw.text(
        (px + 8, py + thumb_h + 7),
        f"#{global_num:03d}",
        fill="black"
    )
    draw.text(
        (px + 8, py + thumb_h + 30),
        label,
        fill="black"
    )

sheet.save(out)

print(f"Expressions found: {len(files)}")
print(f"Created: {out}")
