import os
from PIL import Image, ImageDraw

os.makedirs("icons", exist_ok=True)

ORANGE = "#e65100"
CREAM = "#fff7f0"

def make_icon(size, path):
    img = Image.new("RGB", (size, size), ORANGE)
    draw = ImageDraw.Draw(img)

    # Outer plate
    m1 = size * 0.18
    draw.ellipse([m1, m1, size - m1, size - m1], fill=CREAM)

    # Inner plate
    m2 = size * 0.30
    draw.ellipse([m2, m2, size - m2, size - m2], fill=ORANGE)

    # Centre dot
    m3 = size * 0.44
    draw.ellipse([m3, m3, size - m3, size - m3], fill=CREAM)

    img.save(path, "PNG")
    print("Created", path)

make_icon(192, "icons/icon-192.png")
make_icon(512, "icons/icon-512.png")