"""Print lower-body pixels as JSON. Used by the preservation test."""
import json
import sys

from PIL import Image

path, x0, y0, x1, y1 = sys.argv[1:]
box = [float(x0), float(y0), float(x1), float(y1)]
image = Image.open(path).convert("RGB")
width, height = image.size
pixels = image.load()
out = []
top = int(height * box[1])
bottom = int(height * box[3])
for y in range(top, bottom, 8):
    for x in range(int(width * box[0]), int(width * box[2]), 8):
        red, green, blue = pixels[x, y]
        out.append({"r": red, "g": green, "b": blue, "y": (y - top) / max(1, bottom - top)})
print(json.dumps(out))
