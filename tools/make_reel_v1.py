#!/usr/bin/env python3
"""Builds the spotlight reel for one package: the person's or team's photos cut to an original
action track, ending on the Night and sand card. Dr. Saqer AlKhalifa's instruction of 26 December 2026.
Kept as the fallback builder (step 19 of the REEL STANDARD 2026-12-27); tools/make_reel.py is the current builder.

Usage: python3 make_reel_v1.py PACKAGE_DIR MUSIC_DIR [TRACK_FILE]
Reads  PACKAGE_DIR/photos/photos.json  [{"file": "photo-1.jpg", "pos": "50% 20%"}, ...] in showing order
       (the first photo plays under the build, the others are cut on the beat after the drop),
       PACKAGE_DIR/card-vertical.jpg (1080 x 1920, from tools/card-vertical.js), or card.jpg (1080 x 1350) if there is none and MUSIC_DIR/tracks.json.
Writes PACKAGE_DIR/reel.mp4 (1080 x 1920, 30 fps, H.264 and AAC, what Instagram Reels expects),
       PACKAGE_DIR/cover.jpg (the card on the night background, used as the reel's cover)
       and PACKAGE_DIR/reel.json (the track and the timing used).
Needs logo-arabian-method.png next to this script; it is laid over every photo in the top left corner (the closing card has it in its header).
No photo is shown twice. Without TRACK_FILE the track rotates with the package number, so neighbouring days sound different.
"""
import json, os, re, subprocess, sys
from PIL import Image, ImageEnhance

W, H, FPS = 1080, 1920, 30
# the Arabian Method logo, static in the top left corner on every photo (Dr. Saqer, 26 December 2026);
# 230 px down so the Reels tab's own title bar does not cover it
LOGO_W, LOGO_X, LOGO_Y = 360, 56, 230
NIGHT = (0x0F, 0x1B, 0x2D)


def pos_of(s):
    m = re.findall(r"(-?\d+(?:\.\d+)?)%", s or "")
    return (float(m[0]) / 100, float(m[1]) / 100) if len(m) >= 2 else (0.5, 0.3)


def cover_fit(im, pos, scale):
    """Crop and resize im so it fills W x H times scale, keeping the point at pos in frame."""
    tw, th = int(W * scale), int(H * scale)
    r = max(tw / im.width, th / im.height)
    im = im.resize((max(tw, round(im.width * r)), max(th, round(im.height * r))), Image.LANCZOS)
    x = int((im.width - tw) * pos[0]); y = int((im.height - th) * pos[1])
    return im.crop((x, y, x + tw, y + th))


def contain_fit(im, scale):
    """Square or landscape photos: the whole photo across the frame over a blurred, darkened copy of itself."""
    from PIL import ImageFilter
    tw, th = int(W * scale), int(H * scale)
    bg = cover_fit(im, (0.5, 0.5), scale).filter(ImageFilter.GaussianBlur(40))
    bg = ImageEnhance.Brightness(bg).enhance(0.45)
    fw = int(tw * 0.96); fh = round(im.height * fw / im.width)
    if fh > th:
        fh = th; fw = round(im.width * fh / im.height)
    fg = im.resize((fw, fh), Image.LANCZOS)
    bg.paste(fg, ((tw - fw) // 2, (th - fh) // 2))
    return bg


def prepare(path, p):
    im = Image.open(path).convert("RGB")
    fit = p.get("fit") or ("contain" if im.width / im.height >= 0.95 else "cover")
    return contain_fit(im, 1.12) if fit == "contain" else cover_fit(im, pos_of(p.get("pos")), 1.12)


def card_frame(card, s=1.0):
    if card.size == (W, H):  # the vertical 9:16 card fills the frame; s > 1 zooms in slightly from the centre
        if s == 1.0:
            return card.copy()
        cw, ch = int(W / max(s, 1.0)), int(H / max(s, 1.0))
        x, y = (W - cw) // 2, (H - ch) // 2
        return card.crop((x, y, x + cw, y + ch)).resize((W, H), Image.LANCZOS)
    f = Image.new("RGB", (W, H), NIGHT)
    cw = int(1040 * s); ch = int(card.height * cw / card.width)
    c = card.resize((cw, ch), Image.LANCZOS)
    f.paste(c, ((W - cw) // 2, (H - ch) // 2))
    return f


def plan(n_photos, tr):
    """Segments (start, end, photo index). Photo 0 under the build; the rest share the drop in half bar slots."""
    bar, drop, card = tr["bar"], tr["drop"], tr["card"]
    if n_photos == 1:
        return [(0.0, card, 0)]
    segs = [(0.0, drop, 0)]
    rest = list(range(1, n_photos))
    slots = int(round((card - drop) / (bar / 2)))  # 14 half bars
    # Dr. Saqer's rule of 26 December 2026: no photo is shown twice. The photos after the first share
    # the drop evenly, each cut on a half bar line; with more photos than half bars the extra ones are left out.
    rest = rest[:slots]
    base, extra = divmod(slots, len(rest))
    t0 = drop
    for i, p in enumerate(rest):
        n = base + (1 if i < extra else 0)
        t1 = card if i == len(rest) - 1 else min(card, t0 + n * bar / 2)
        segs.append((t0, t1, p))
        t0 = t1
    return segs


def main():
    pkg, music = sys.argv[1], sys.argv[2]
    tracks = json.load(open(os.path.join(music, "tracks.json")))
    if len(sys.argv) > 3:
        tr = next(t for t in tracks if t["file"] == sys.argv[3])
    else:
        num = int(re.match(r"(\d+)", os.path.basename(os.path.normpath(pkg))).group(1))
        tr = tracks[num % len(tracks)]
    photos = json.load(open(os.path.join(pkg, "photos", "photos.json"), encoding="utf-8"))
    assert photos, "no photos"
    vpath = os.path.join(pkg, "card-vertical.jpg")
    vertical = os.path.exists(vpath)  # the 9:16 closing card (Dr. Saqer, 26 December 2026); card.jpg is the old 4:5 fallback
    card = Image.open(vpath if vertical else os.path.join(pkg, "card.jpg")).convert("RGB")
    if vertical:
        card = card.resize((W, H), Image.LANCZOS)
    # each photo is prepared once at 1.12 times the frame so the slow zoom never shows an edge
    big = [prepare(os.path.join(pkg, "photos", p["file"]), p) for p in photos]
    segs = plan(len(big), tr)
    total = tr["end"]
    nframes = int(total * FPS)
    out = os.path.join(pkg, "reel.mp4")
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                           "-r", str(FPS), "-i", "-", "-i", os.path.join(music, tr["file"]),
                           "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21",
                           "-pix_fmt", "yuv420p", "-profile:v", "high", "-c:a", "aac", "-b:a", "192k", "-ar", "44100",
                           "-shortest", "-movflags", "+faststart", out], stdin=subprocess.PIPE)
    logo_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "logo-arabian-method.png")
    logo = Image.open(logo_path).convert("RGBA")
    logo = logo.resize((LOGO_W, round(logo.height * LOGO_W / logo.width)), Image.LANCZOS)
    final_card = card_frame(card)
    for fi in range(nframes):
        t = fi / FPS
        if t >= tr["card"]:
            k = min(1.0, (t - tr["card"]) / 0.35)
            ease = 1 - (1 - k) ** 3
            s_ = (1.06 - 0.06 * ease) if vertical else (0.94 + 0.06 * ease)
            frame = card_frame(card, s_) if k < 1 else final_card
            if t - tr["card"] < 0.1:
                frame = ImageEnhance.Brightness(frame).enhance(1.5 - 5 * (t - tr["card"]))
        else:
            i, (s0, s1, p) = next((i, sg) for i, sg in enumerate(segs) if sg[0] <= t < sg[1])
            im = big[p]
            u = (t - s0) / max(0.01, s1 - s0)
            z = 1.12 - 0.10 * u if i % 2 == 0 else 1.02 + 0.10 * u  # alternate zoom in and out
            punch = 0.06 * max(0.0, 1 - (t - s0) / 0.22) if i > 0 else 0.0
            z = min(1.12, z + punch)
            cw, chh = int(im.width / z * 1.0), int(im.height / z * 1.0)
            dx = (im.width - cw) * (0.5 + (0.25 if i % 3 == 1 else -0.25 if i % 3 == 2 else 0) * (u - 0.5))
            dy = (im.height - chh) * 0.5
            frame = im.crop((int(dx), int(dy), int(dx) + cw, int(dy) + chh)).resize((W, H), Image.BILINEAR)
            if i > 0 and t - s0 < 0.07:
                frame = ImageEnhance.Brightness(frame).enhance(1.35 if i == 1 else 1.18)
        # the logo never moves: on every photo, and on the vertical card, whose night band leaves its place free.
        # The old 4:5 card carries the logo in its own header, so there it is not doubled.
        if vertical or t < tr["card"]:
            frame = frame.copy(); frame.paste(logo, (LOGO_X, LOGO_Y), logo)
        ff.stdin.write(frame.tobytes())
    ff.stdin.close(); ff.wait()
    assert ff.returncode == 0, "ffmpeg failed"
    cover = card_frame(card)
    if vertical:
        cover.paste(logo, (LOGO_X, LOGO_Y), logo)
    cover.save(os.path.join(pkg, "cover.jpg"), "JPEG", quality=92, optimize=True)
    json.dump({"track": tr["file"], "style": tr["style"], "seconds": round(total, 2),
               "segments": [[round(a, 3), round(b, 3), photos[p]["file"]] for a, b, p in segs],
               "card_from": tr["card"]}, open(os.path.join(pkg, "reel.json"), "w"), indent=1)
    print(json.dumps({"reel": out, "bytes": os.path.getsize(out), "track": tr["file"], "seconds": round(total, 2), "photos": len(big)}))


if __name__ == "__main__":
    main()
