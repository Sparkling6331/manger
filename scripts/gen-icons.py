"""Generates the app icons and the logo sent to Google, using Pillow. Run by GitHub Actions before npm build."""
from PIL import Image, ImageDraw
import os

BACKGROUND = "#103d39"
CUTLERY = "#ddfa76"
SCALE = 4  # drawn larger, then reduced, for smooth edges


def make_icon(size: int) -> Image.Image:
    side = 512 * SCALE
    img = Image.new("RGB", (side, side), BACKGROUND)
    draw = ImageDraw.Draw(img)

    def bar(x0, y0, x1, y1, radius):
        draw.rounded_rectangle([v * SCALE for v in (x0, y0, x1, y1)], radius=radius * SCALE, fill=CUTLERY)

    # Fork: three tines, a rounded base, a handle
    for x in (126, 170, 214):
        bar(x - 13, 112, x + 13, 226, 13)
    draw.pieslice([v * SCALE for v in (113, 146, 227, 270)], 0, 180, fill=CUTLERY)
    bar(152, 240, 188, 400, 18)

    # Knife: a blade with a round back, a handle
    draw.pieslice([v * SCALE for v in (298, 112, 422, 392)], 180, 270, fill=CUTLERY)
    bar(340, 112, 376, 400, 18)
    draw.rectangle([v * SCALE for v in (340, 126, 360, 252)], fill=CUTLERY)

    return img.resize((size, size), Image.LANCZOS)


os.makedirs("public/icons", exist_ok=True)

for size in [180, 192, 512]:
    make_icon(size).save(f"public/icons/icon-{size}.png")
    print(f"✓ icon-{size}.png")

make_icon(180).save("public/apple-touch-icon.png")
print("✓ apple-touch-icon.png")
make_icon(120).save("public/logo-120.png")
print("✓ logo-120.png")
