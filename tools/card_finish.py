#!/usr/bin/env python3
"""Turn the Chrome capture of the card (zoom of region 0,0,535,669 saved to disk) into the posted card.
Usage: python3 tools/card_finish.py CAPTURE.png OUT/card.jpg
Writes a 1080 x 1350 JPEG (4:5, what Instagram expects) and prints its size."""
import sys
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("RGB").resize((1080, 1350), Image.LANCZOS)
im.save(out, "JPEG", quality=92, optimize=True)
print(out, im.size)
