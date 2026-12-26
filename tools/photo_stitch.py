#!/usr/bin/env python3
"""Join the two Chrome captures of one photo (top half, bottom half, from photo-capture.js) into one JPEG.
Usage: python3 photo_stitch.py TOP.png BOTTOM.png OUT.jpg"""
import sys
from PIL import Image
top, bottom, out = Image.open(sys.argv[1]).convert("RGB"), Image.open(sys.argv[2]).convert("RGB"), sys.argv[3]
w = min(top.width, bottom.width)
top = top.resize((w, round(top.height * w / top.width)), Image.LANCZOS)
bottom = bottom.resize((w, round(bottom.height * w / bottom.width)), Image.LANCZOS)
im = Image.new("RGB", (w, top.height + bottom.height))
im.paste(top, (0, 0)); im.paste(bottom, (0, top.height))
im.save(out, "JPEG", quality=92)
print(out, im.size)
