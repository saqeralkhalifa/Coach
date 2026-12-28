#!/usr/bin/env python3
"""Builds the spotlight reel for one package to Dr. Saqer AlKhalifa's REEL STANDARD of 27 December 2026.
REEL STANDARD 2026-12-27

Usage: python3 make_reel.py PACKAGE_DIR MUSIC_DIR [OUT_NAME] [TRACK_FILE]
  OUT_NAME defaults to reel.mp4 (reel-v2.mp4 for the test build of 0022); reel.json and cover.jpg follow it
  (reel-v2.json, cover.jpg is only written for reel.mp4).

Reads
  PACKAGE_DIR/photos/photos.json  [{"file": "photo-1.jpg", "pos": "50% 30%", "kind": "action|portrait|group",
                                    "face": "48% 28%", "crops": [{"x": 0.3, "y": 0.4, "zoom": 1.0}, ...]}, ...]
      kind orders the pictures (action first, group last; photos.json order inside a kind).
      face is the main face as "x% y%" of the picture; it centres crops and the close up of wide pictures.
      crops is optional and overrides the automatic upright crops (x, y are the crop centre as fractions,
      zoom 1 is the largest upright crop, 1.6 a close up).
  PACKAGE_DIR/feature.json  hook_en, hook_ar, facts [{"en", "ar"}], en.name, ar.name
  PACKAGE_DIR/card-vertical.jpg  the 9:16 card, used for cover.jpg
  MUSIC_DIR/tracks.json and the clips (from the Mac, never committed)
Writes PACKAGE_DIR/OUT_NAME (1080 x 1920, 30 fps, H.264 and AAC, 14 to 18 seconds), cover.jpg, and the
  reel json with "standard": "REEL STANDARD 2026-12-27", the track, BPM, every cut, crop, motion and text time.

Branding (Dr. Saqer, 27 December 2026): Team Bahrain and Arabian Method on every video. A night header with a gold
line holds Team Bahrain top left and Arabian Method top right for the whole reel, the pictures start under it so no
logo covers a face, a gold edged panel carries the last picture into the end screen, and the end screen and the cover
carry both logos. tools/logo-team-bahrain.png is his logo, drawn here in the Arabian Method gold.

What it does (numbers refer to the standard):
  7  1080 x 1920, 30 fps, H.264 high and AAC 192k, 14 to 18 seconds.
  8  the strongest action picture first, with the headline on screen from frame one and a fast push in.
  9  at 0.5 s "In the spotlight" with the English name and the Arabic name under it, Readex Pro, on a night band.
  10 every picture fills the upright frame; square and landscape pictures become two or three upright crops
     (wide, then the face or medal close up), never a blurred band.
  11 cuts on the beat every 1.2 to 1.8 s, one hold of about 2.5 s on the first picture, and each cut a
     different motion (punch in, slide, whip) in turn.
  12 one fact every two or three cuts, English above Arabic, timed to the cut.
  13 all text between y 250 and y 1520 (nothing in the top 250 px or the bottom 400 px); both logos sit in the header.
  14 a 2 s end screen: the name, "Read the full story", arabianmethod.com/notables and اقرأ القصة كاملة.
  15 the last 0.3 s fades into the first frame, so the reel loops cleanly.
  16 only tracks of about 120 BPM or faster (115 and up); the audio starts so the drop lands at 0.5 s, with the
     name; neighbouring packages get different tracks.
  17 the reel json records everything above.
Arabic is shaped with Pillow's raqm layout (tools/fonts/ReadexPro-700.ttf and -500.ttf, made from the site's
Readex Pro woff2 files with fonttools: the Latin and Arabic subsets merged, so Western digits work in Arabic lines).
"""
import json, math, os, re, subprocess, sys
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps, features

STANDARD = "REEL STANDARD 2026-12-27"
W, H, FPS = 1080, 1920, 30
LOGO_W, LOGO_X, LOGO_Y = 360, 56, 230
SAFE_TOP, SAFE_BOTTOM = 250, H - 400
NIGHT = (0x0F, 0x1B, 0x2D)
GOLD = (0xE2, 0xA9, 0x3B)
ONM = (0xA7, 0xB3, 0xC6)
WHITE = (255, 255, 255)
HERE = os.path.dirname(os.path.abspath(__file__))
FONT_B = os.path.join(HERE, "fonts", "ReadexPro-700.ttf")
FONT_M = os.path.join(HERE, "fonts", "ReadexPro-500.ttf")
MIN_BPM = 115
DROP_AT = 0.5
END_LEN = 2.0
LOOP_LEN = 0.3
# Co-branding (Dr. Saqer, 27 December 2026): Team Bahrain with Arabian Method on every video.
PIC_TOP = 0                   # pictures fill the whole frame; no blue strip on top (Dr. Saqer, 28 December 2026)
PH = H - PIC_TOP
FACE_MIN = 0.235              # a face higher than this is moved down, so it stays clear of the logos
BRAND_MID = 256               # vertical centre of both logos in the header
WIPE = 0.27                   # the night panel with the gold edge that carries the last picture into the end screen
# Tracks Dr. Saqer agreed to (28 December 2026). New reels use the three NoCopyrightSounds songs in PREFERRED. The Mixkit tracks
# he picked earlier that day are the fallback, and the last three stay so older reels can be rebuilt. Add a track only after his yes.
PREFERRED = ["ncs-heroes-tonight.m4a", "ncs-cradles.m4a", "ncs-liar.m4a"]  # 28 Dec 2026; caption must carry the "credit" of tracks.json and #ncs
MIXKIT_PICKS = ["mixkit-53-training.m4a", "mixkit-969-my-last-breath.m4a", "mixkit-413-pd.m4a", "mixkit-306-trill-beat.m4a", "mixkit-455-through-the-struggle.m4a"]
APPROVED = PREFERRED + MIXKIT_PICKS + ["mixkit-471-rising-forest.m4a", "mixkit-1183-karma.m4a", "mixkit-989-dirty-thinkin.m4a"]
KIND_RANK = {"action": 0, "portrait": 1, "group": 2}
MOTIONS = ["punch", "slide", "whip"]

assert features.check("raqm"), "Pillow needs raqm for Arabic"


def font(path, size):
    return ImageFont.truetype(path, size, layout_engine=ImageFont.Layout.RAQM)


def xy(s, default=(0.5, 0.35)):
    m = re.findall(r"(-?\d+(?:\.\d+)?)%", s or "")
    return (float(m[0]) / 100, float(m[1]) / 100) if len(m) >= 2 else default


# ---------- brand ----------
def brand_logos():
    """Arabian Method without its pill, and the Team Bahrain logo in the same gold, both trimmed RGBA."""
    am = Image.open(os.path.join(HERE, "logo-arabian-method.png")).convert("RGBA")
    red, own = am.getchannel("R"), am.getchannel("A")
    a = ImageChops.multiply(red.point(lambda v: max(0, min(255, int((v - 24) * 255 / 195)))), own)
    cream = Image.new("RGBA", am.size, (0xEF, 0xE8, 0xDC, 255))
    cut = int(am.width * 0.19)  # the star sits left of the name
    cream.paste(GOLD + (255,), (0, 0, cut, am.height))
    cream.putalpha(a)
    am = cream.crop(a.point(lambda v: 255 if v > 40 else 0).getbbox())
    tb0 = Image.open(os.path.join(HERE, "logo-team-bahrain.png")).convert("RGBA")
    tb = Image.new("RGBA", tb0.size, GOLD + (255,)); tb.putalpha(tb0.getchannel("A"))
    return am, tb.crop(tb.getchannel("A").getbbox())


def sized(im, w=None, h=None):
    k = w / im.width if w else h / im.height
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


def brand_header(am, tb, mid=BRAND_MID):
    """Both logos straight on the picture, with a light shade from the top and a soft shadow so they read on any sky."""
    hh = mid + 260
    shade = Image.new("L", (1, hh))
    for y in range(hh):
        k = min(1.0, (hh - y) / 330)
        shade.putpixel((0, y), int(70 * k * k * (3 - 2 * k)))
    im = Image.new("RGBA", (W, hh), (0, 0, 0, 0)); im.putalpha(shade.resize((W, hh)))
    a, t = sized(am, w=400), sized(tb, h=158)  # Team Bahrain on the left and larger (Dr. Saqer, 27 December 2026)
    marks = Image.new("RGBA", (W, hh), (0, 0, 0, 0))
    marks.alpha_composite(t, (LOGO_X, mid - t.height // 2))
    marks.alpha_composite(a, (W - LOGO_X - a.width, mid - a.height // 2))
    glow = marks.getchannel("A").filter(ImageFilter.GaussianBlur(16)).point(lambda v: min(225, int(v * 2.1)))
    sh = Image.new("RGBA", (W, hh), (0, 0, 0, 255)); sh.putalpha(glow)
    im.alpha_composite(sh); im.alpha_composite(marks)
    return im


# ---------- text ----------
def text_w(f, s, rtl=False):
    kw = {"direction": "rtl", "language": "ar"} if rtl else {}
    return f.getlength(s, **kw)


def wrap(f, s, width, rtl=False):
    words, lines, cur = s.split(), [], ""
    for w_ in words:
        t = (cur + " " + w_).strip()
        if text_w(f, t, rtl) <= width or not cur:
            cur = t
        else:
            lines.append(cur); cur = w_
    if cur:
        lines.append(cur)
    return lines


def fit_lines(path, size, s, width, max_lines, rtl=False, min_size=40):
    while True:
        f = font(path, size)
        lines = wrap(f, s, width, rtl)
        if len(lines) <= max_lines or size <= min_size:
            return f, lines
        size -= 4


def draw_lines(d, f, lines, y, fill, rtl=False, lh=1.22, align="center"):
    asc = f.size
    for ln in lines:
        if rtl:
            x = W / 2 if align == "center" else W - 70
            d.text((x, y), ln, font=f, fill=fill, anchor="ma" if align == "center" else "ra", direction="rtl", language="ar")
        else:
            d.text((W / 2, y), ln, font=f, fill=fill, anchor="ma")
        y += int(asc * lh)
    return y


def block(rows, band_alpha=205, pad=34, gap=14):
    """rows: list of (font, lines, fill, rtl). Returns an RGBA W x h band image."""
    h = pad
    for f, lines, fill, rtl in rows:
        h += int(f.size * (1.42 if rtl else 1.22)) * len(lines) + gap
    h += pad - gap
    im = Image.new("RGBA", (W, h), NIGHT + (band_alpha,))
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, W, 5), fill=GOLD + (255,))
    y = pad
    for f, lines, fill, rtl in rows:
        y = draw_lines(d, f, lines, y, fill, rtl, 1.42 if rtl else 1.22) + gap
    return im


def headline_img(hook_en, hook_ar):
    fe, le = fit_lines(FONT_B, 76, hook_en, W - 140, 2)
    fa, la = fit_lines(FONT_B, 64, hook_ar, W - 140, 2, rtl=True)
    return block([(fe, le, WHITE, False), (fa, la, WHITE, True)], band_alpha=215)


def name_img(en, ar):
    fk = font(FONT_M, 40)
    fe, le = fit_lines(FONT_B, 84, en, W - 140, 2)
    fa, la = fit_lines(FONT_B, 70, ar, W - 140, 2, rtl=True)
    return block([(fk, ["In the spotlight"], GOLD, False), (fe, le, WHITE, False), (fa, la, WHITE, True)], band_alpha=225)


def fact_img(en, ar):
    fe, le = fit_lines(FONT_B, 62, en, W - 90, 1, min_size=50)
    fa, la = fit_lines(FONT_B, 56, ar, W - 90, 1, rtl=True, min_size=46)
    if len(le) > 1 or len(la) > 1:
        fe, le = fit_lines(FONT_B, 62, en, W - 120, 2)
        fa, la = fit_lines(FONT_B, 56, ar, W - 120, 2, rtl=True)
    return block([(fe, le, WHITE, False), (fa, la, WHITE, True)], band_alpha=210)


def end_screen(en, ar, am, tb):
    im = Image.new("RGB", (W, H), NIGHT)
    d = ImageDraw.Draw(im)
    # the two marks side by side, Team Bahrain first because it is the account's own name
    t, a = sized(tb, h=290), sized(am, w=440)
    x = (W - (t.width + 90 + a.width)) // 2
    im.paste(t, (x, 270), t)
    d.line((x + t.width + 45, 330, x + t.width + 45, 500), fill=ONM, width=3)
    im.paste(a, (x + t.width + 90, 415 - a.height // 2), a)
    fe, le = fit_lines(FONT_B, 96, en, W - 140, 2)
    fa, la = fit_lines(FONT_B, 80, ar, W - 140, 2, rtl=True)
    y = 690 if len(le) + len(la) < 4 else 640
    y = draw_lines(d, fe, le, y, WHITE)
    y = draw_lines(d, fa, la, y + 10, WHITE, rtl=True, lh=1.42)
    d.line((W / 2 - 160, y + 36, W / 2 + 160, y + 36), fill=GOLD, width=6)
    y += 92
    d.text((W / 2, y), "Read the full story", font=font(FONT_B, 68), fill=GOLD, anchor="ma"); y += 102
    d.text((W / 2, y), "اقرأ القصة كاملة", font=font(FONT_B, 62), fill=GOLD, anchor="ma", direction="rtl", language="ar"); y += 118
    d.text((W / 2, y), "arabianmethod.com/notables", font=font(FONT_M, 52), fill=WHITE, anchor="ma"); y += 76
    assert y < SAFE_BOTTOM, "end screen text runs into the bottom safe zone"
    return im


def brand_cover(cover, am, tb, photo, face):
    """The vertical card with the opening picture running to the top edge under both logos, and no blue band above it.
    The logos sit lower than in the reel, because the profile grid cuts 240 px off the top."""
    sand = (0xF6, 0xF2, 0xEB)
    near = lambda c: max(abs(c[k] - sand[k]) for k in range(3)) < 6
    end = next(y for y in range(900, 1300) if all(near(cover.getpixel((x, y + d))) for x in (300, 540, 800) for d in range(6)))
    pic, _ = upright(photo, {"x": face[0], "y": face[1] - 0.02, "zoom": 1.0}, margin=1.0, fy=face[1], hh=end, face_min=0.52)
    cover.paste(pic, (0, 0))
    cover.paste(Image.alpha_composite(cover.crop((0, 0, W, 590)).convert("RGBA"), brand_header(am, tb, mid=330)).convert("RGB"), (0, 0))
    d = ImageDraw.Draw(cover)
    for txt, right, kw in (("In the spotlight", False, {}), ("في دائرة الضوء", True, {"direction": "rtl", "language": "ar"})):
        f = font(FONT_B, 34); w = f.getlength(txt, **kw) + 52
        x = W - 60 - w if right else 60
        d.rounded_rectangle((x, end - 92, x + w, end - 28), 32, fill=GOLD)
        d.text((x + w / 2, end - 61), txt, font=f, fill=NIGHT, anchor="mm", **kw)


# ---------- pictures ----------
def auto_crops(im, p):
    a = im.width / im.height
    fx, fy = xy(p.get("face"), xy(p.get("pos"), (0.5, 0.35)))
    if a < 0.8:
        px, py = xy(p.get("pos"), (fx, fy))
        return [{"x": px, "y": py, "zoom": 1.0, "label": "full"}]
    if a < 1.25:  # square: two upright crops, the face side and the other side
        other = 0.8 if fx < 0.5 else 0.2
        return [{"x": fx, "y": fy, "zoom": 1.0, "label": "face side"},
                {"x": other, "y": fy, "zoom": 1.0, "label": "other side"}]
    # landscape: wide left, wide right, then the face close up
    return [{"x": 0.22, "y": fy, "zoom": 1.0, "label": "wide left"},
            {"x": 0.78, "y": fy, "zoom": 1.0, "label": "wide right"},
            {"x": fx, "y": fy, "zoom": 1.7, "label": "close up"}]


def geometry(im, c, fy, hh=H, face_min=FACE_MIN):
    """The crop box, and how many frame pixels of soft extension go above the picture to bring a high face down."""
    def box(ph):
        ch = im.height / c.get("zoom", 1.0)
        cw = ch * W / ph
        if cw > im.width:
            cw = im.width; ch = cw * ph / W
        cx = min(max(c["x"] * im.width, cw / 2), im.width - cw / 2)
        cy = min(max(c["y"] * im.height, ch / 2), im.height - ch / 2)
        return cx, cy, cw, ch
    top = 0
    for _ in range(60):
        cx, cy, cw, ch = box(hh - top)
        y = top + (hh - top) * (fy * im.height - (cy - ch / 2)) / ch
        if y >= face_min * hh or top >= 0.2 * hh:
            break
        if cy - ch / 2 > 1:      # there is picture above the crop: use it first
            c = dict(c, y=max(0.0, c["y"] - 0.02))
        else:
            top += 8
    return (cx, cy, cw, ch), top, y / hh


def upright(im, c, margin=1.16, fy=0.35, hh=H, face_min=FACE_MIN):
    """The upright crop of im around c, resized to W*margin x hh*margin, so motion never shows an edge."""
    (cx, cy, cw, ch), top, _ = geometry(im, c, fy, hh, face_min)
    box = (int(cx - cw / 2), int(cy - ch / 2), int(cx + cw / 2), int(cy + ch / 2))
    pic = im.crop(box).resize((W, hh - top), Image.LANCZOS)
    if top:
        # continue the background upward: the top edge of the picture mirrored and softened, blended over the join
        out = Image.new("RGB", (W, hh)); out.paste(pic, (0, top))
        n = top + 40
        ext = ImageOps.flip(pic.crop((0, 0, W, max(24, top // 5)))).resize((W, n), Image.BICUBIC).filter(ImageFilter.GaussianBlur(70))
        mask = Image.new("L", (1, n), 255)
        for k in range(40):
            mask.putpixel((0, n - 1 - k), int(255 * k / 40))
        out.paste(ext, (0, 0), mask.resize((W, n)))
        pic = out
    return pic.resize((int(W * margin), int(hh * margin)), Image.LANCZOS), box


def ease_out(k):
    k = max(0.0, min(1.0, k)); return 1 - (1 - k) ** 3


def ease_io(k):
    k = max(0.0, min(1.0, k)); return k * k * (3 - 2 * k)


def frame_of(big, motion, t, dur, first=False):
    bw, bh = big.size
    m = bw / W
    u = t / max(0.01, dur)
    dx = 0.0
    if first:  # fast push in: most of the zoom in the first second
        z = 1.0 + (m - 1.0) * (0.75 * ease_out(t / 1.0) + 0.25 * u)
    elif motion == "punch":
        z = m - (m - 1.03) * ease_out(t / 0.3) + 0.03 * u
    elif motion == "slide":
        z = 1.10
        dx = (ease_io(u) - 0.5) * 0.9
    else:  # whip
        z = 1.04 + 0.06 * u
        dx = 0.9 * (1 - ease_out(t / 0.18)) if t < 0.18 else 0.0
    z = max(1.0, min(m, z))
    cw, chh = bw / z, bh / z
    x0 = (bw - cw) / 2 + dx * (bw - cw) / 2
    y0 = (bh - chh) * 0.1  # zoom towards the top of the picture, so heads near its top edge stay in frame
    x0 = max(0, min(bw - cw, x0))
    fr = big.crop((int(x0), int(y0), int(x0 + cw), int(y0 + chh))).resize((W, PH), Image.BILINEAR)
    if motion == "whip" and not first and t < 0.12:
        fr = fr.filter(ImageFilter.BoxBlur(int(18 * (1 - t / 0.12)) + 1))
    return fr


# ---------- music ----------
def pick_track(pkg, tracks, forced=None):
    if forced:
        return next(t for t in tracks if t["file"] == forced)
    ok = [t for t in tracks if t["file"] in PREFERRED and t.get("bpm", 0) >= MIN_BPM and t["end"] - (t["drop"] - DROP_AT) >= 18.2]
    assert ok, "none of the preferred tracks is in tracks.json"
    base = os.path.basename(os.path.normpath(pkg))
    num = int(re.match(r"(\d+)", base).group(1))
    parent = os.path.dirname(os.path.normpath(pkg))
    near = set()
    for other in os.listdir(parent) if os.path.isdir(parent) else []:
        m = re.match(r"(\d+)", other)
        if m and abs(int(m.group(1)) - num) == 1:
            for fn in ("reel.json",):
                pth = os.path.join(parent, other, fn)
                if os.path.exists(pth):
                    try:
                        near.add(json.load(open(pth))["track"])
                    except Exception:
                        pass
    for k in range(len(ok)):
        t = ok[(num + k) % len(ok)]
        if t["file"] not in near:
            return t
    return ok[num % len(ok)]


# ---------- plan ----------
def plan(shots, bpm):
    """shots: list of (photo index, crop). Returns the cut list [(t0, t1, shot)], the photo part length."""
    b = 60.0 / bpm
    hold_beats = max(4, round(2.5 / b))
    first = DROP_AT + hold_beats * b                       # about 3 s: headline, then the name on the drop
    choices = [n for n in range(2, 6) if 1.2 <= n * b <= 1.8] or [3]
    total_max, total_min = 18.0 - END_LEN, 14.0 - END_LEN
    k = len(shots) - 1
    n = None
    for cand in sorted(choices, key=lambda c: abs(c * b - 1.5)):
        if total_min <= first + k * cand * b <= total_max:
            n = cand; break
    if n is None:
        if first + k * min(choices) * b > total_max:       # too many shots: shortest cut, then drop shots
            n = min(choices)
            kmax = int((total_max - first) / (n * b))
            shots = drop_extra(shots, kmax + 1)
        else:                                              # too few: longest cut, longer if still short
            n = max(choices)
            while first + max(k, 1) * n * b < total_min and n < 8:
                n += 1
    cuts = [(0.0, first, shots[0])]
    t = first
    for s in shots[1:]:
        cuts.append((t, t + n * b, s)); t += n * b
    return cuts, t, n, hold_beats


def drop_extra(shots, keep):
    """Keep `keep` shots: first drop extra crops (the later crops of a picture), then whole pictures from the end."""
    shots = list(shots)
    while len(shots) > keep:
        seen, extra = set(), None
        for i, (p, c) in enumerate(shots):
            if p in seen:
                extra = i
            seen.add(p)
        if extra is not None:
            shots.pop(extra)
        else:
            shots.pop()
    return shots


def main():
    pkg, music = sys.argv[1], sys.argv[2]
    out_name = sys.argv[3] if len(sys.argv) > 3 else "reel.mp4"
    tracks = json.load(open(os.path.join(music, "tracks.json")))
    tr = pick_track(pkg, tracks, sys.argv[4] if len(sys.argv) > 4 else None)
    bpm = tr["bpm"]
    feat = json.load(open(os.path.join(pkg, "feature.json"), encoding="utf-8"))
    for k_ in ("hook_en", "hook_ar", "facts"):
        assert feat.get(k_), f"feature.json needs {k_}"
    photos = json.load(open(os.path.join(pkg, "photos", "photos.json"), encoding="utf-8"))
    assert len(photos) >= 2, "fewer than two photos"
    order = sorted(range(len(photos)), key=lambda i: (KIND_RANK.get(photos[i].get("kind"), 1), i))
    ims = {i: Image.open(os.path.join(pkg, "photos", photos[i]["file"])).convert("RGB") for i in order}
    shots = []
    for i in order:
        crops = photos[i].get("crops") or auto_crops(ims[i], photos[i])
        if not shots:  # the opening shot is the first crop of the strongest picture
            crops = crops[:1] + crops[1:]
        for c in crops:
            shots.append((i, c))
    # move the second and third crops of the opening picture later, so the opening picture does not repeat at once
    first_pic = shots[0][0]
    later = [s for s in shots[1:] if s[0] == first_pic]
    rest = [s for s in shots[1:] if s[0] != first_pic]
    if later and rest:
        mid = max(1, len(rest) // 2)
        rest = rest[:mid] + later + rest[mid:]
    shots = [shots[0]] + rest
    cuts, photo_end, n_beats, hold_beats = plan(shots, bpm)
    total = photo_end + END_LEN
    assert 14.0 <= total <= 18.0 + 1e-6 or len(photos) < 4, f"length {total:.2f} s outside 14 to 18 s"

    am, tb = brand_logos()
    header = brand_header(am, tb)
    en_name, ar_name = feat["en"]["name"], feat["ar"]["name"]
    head = headline_img(feat["hook_en"], feat["hook_ar"])
    name = name_img(en_name, ar_name)
    facts = [fact_img(f["en"], f["ar"]) for f in feat["facts"][:4]]
    high_y = 374

    def face_y(cut):  # where the main face sits in the frame for this cut, 0 top to 1 bottom
        p, c = cut[2]
        fx, fy = xy(photos[p].get("face"), xy(photos[p].get("pos"), (0.5, 0.35)))
        return geometry(ims[p], c, fy)[2]

    # text keeps clear of the face: low bands when the face is in the upper part of the frame, high bands otherwise
    f0 = face_y(cuts[0])
    if f0 < 0.5:
        name_y = SAFE_BOTTOM - name.height - 20
        head_y = name_y - head.height - 16
    else:
        head_y = high_y
        name_y = head_y + head.height + 16
    if f0 < 0.5 and head_y / H < f0 + 0.05:
        print("WARNING: the headline covers the face in the opening picture. Open with a picture whose face is higher, or shorten the hook to one line in each language.")
    assert head_y >= SAFE_TOP and name_y + name.height <= SAFE_BOTTOM, "headline and name do not fit the safe zone"

    # texts: the headline over the whole first shot, the name from the drop; facts every two or three cuts
    texts = [{"t0": 0.0, "t1": cuts[0][1], "img": head, "y": head_y, "en": feat["hook_en"], "ar": feat["hook_ar"], "what": "headline", "anim": False},
             {"t0": DROP_AT, "t1": cuts[0][1], "img": name, "y": name_y, "en": "In the spotlight: " + en_name, "ar": ar_name, "what": "name", "anim": True}]
    later_cuts = cuts[1:]
    nf = len(facts)
    if nf and later_cuts:
        step = 2 if len(later_cuts) >= 2 * nf else max(1, len(later_cuts) // nf)
        if len(later_cuts) >= 3 * nf + 1:
            step = 3
        sizes = [step] * nf
        if len(later_cuts) < 2 * nf:  # few cuts: share all of them between the facts
            q, extra = divmod(len(later_cuts), nf)
            sizes = [q + (1 if i < extra else 0) for i in range(nf)]
        fi = ci = 0
        while fi < nf and ci < len(later_cuts) and sizes[fi]:
            span = later_cuts[ci:ci + sizes[fi]]
            ci += sizes[fi]
            t0, t1 = span[0][0], span[-1][1]
            low = all(face_y(c) < 0.55 for c in span)
            fy = SAFE_BOTTOM - facts[fi].height - 20 if low else high_y
            texts.append({"t0": t0, "t1": t1, "img": facts[fi], "y": fy, "en": feat["facts"][fi]["en"], "ar": feat["facts"][fi]["ar"], "what": f"fact {fi + 1}", "anim": True, "place": "low" if low else "high"})
            fi += 1
    for tx in texts:
        assert tx["y"] >= SAFE_TOP and tx["y"] + tx["img"].height <= SAFE_BOTTOM, f"{tx['what']} leaves the safe zone"

    bigs = {}
    for ci, (t0, t1, (p, c)) in enumerate(cuts):
        bigs[ci], c["box"] = upright(ims[p], c, fy=xy(photos[p].get("face"), xy(photos[p].get("pos"), (0.5, 0.35)))[1])
    end = end_screen(en_name, ar_name, am, tb)

    out = os.path.join(pkg, out_name)
    offset = max(0.0, tr["drop"] - DROP_AT)
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                           "-r", str(FPS), "-i", "-", "-ss", f"{offset:.3f}", "-t", f"{total:.3f}", "-i", os.path.join(music, tr["file"]),
                           "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
                           "-pix_fmt", "yuv420p", "-profile:v", "high",
                           "-af", f"afade=t=in:d=0.04,afade=t=out:st={total - 0.35:.3f}:d=0.35,loudnorm=I=-15:TP=-2:LRA=11",
                           "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-t", f"{total:.3f}", "-movflags", "+faststart", out],
                          stdin=subprocess.PIPE)
    nframes = int(round(total * FPS))
    first_frame = None
    motions = []
    for ci in range(len(cuts)):
        motions.append("push" if ci == 0 else MOTIONS[(ci - 1) % 3])
    for fi in range(nframes):
        t = fi / FPS
        if t >= photo_end:
            frame = end.copy()
            if t >= total - LOOP_LEN and first_frame is not None:
                a = (t - (total - LOOP_LEN)) / LOOP_LEN
                frame = Image.blend(frame, first_frame, ease_io(a))
        else:
            ci = next(i for i, c in enumerate(cuts) if c[0] <= t < c[1])
            t0, t1, _ = cuts[ci]
            frame = frame_of(bigs[ci], motions[ci], t - t0, t1 - t0, first=(ci == 0))
            if ci > 0 and t - t0 < 0.06:
                frame = ImageEnhance.Brightness(frame).enhance(1.25)
            canvas = Image.new("RGBA", (W, H), NIGHT + (255,))
            canvas.paste(frame, (0, PIC_TOP)); frame = canvas
            for tx in texts:
                if tx["t0"] <= t < tx["t1"]:
                    k = (t - tx["t0"]) / 0.18 if tx["anim"] else 1.0
                    img = tx["img"]
                    if k < 1:
                        e = ease_out(k)
                        img = img.copy(); img.putalpha(img.getchannel("A").point(lambda v: int(v * e)))
                        frame.alpha_composite(img, (0, int(tx["y"] + 40 * (1 - e))))
                    else:
                        frame.alpha_composite(img, (0, tx["y"]))
            frame.alpha_composite(header, (0, 0))
            frame = frame.convert("RGB")
            if t > photo_end - WIPE:  # the end screen slides up behind a gold edge and lands on the beat
                edge = int(H * (1 - ease_io((t - photo_end + WIPE) / WIPE)))
                frame.paste(end.crop((0, edge, W, H)), (0, edge))
                ImageDraw.Draw(frame).rectangle((0, edge - 10, W, edge), fill=GOLD)
            if fi == 0:
                first_frame = frame.copy()
        ff.stdin.write(frame.tobytes())
    ff.stdin.close(); ff.wait()
    assert ff.returncode == 0, "ffmpeg failed"

    if out_name == "reel.mp4":
        vpath = os.path.join(pkg, "card-vertical.jpg")
        if os.path.exists(vpath):
            cover = Image.open(vpath).convert("RGB").resize((W, H), Image.LANCZOS)
            brand_cover(cover, am, tb, ims[order[0]], xy(photos[order[0]].get("face"), (0.5, 0.35)))
        else:
            cover = first_frame
        cover.save(os.path.join(pkg, "cover.jpg"), "JPEG", quality=92, optimize=True)

    rec = {"standard": STANDARD, "track": tr["file"], "style": tr.get("style"), "bpm": bpm,
           "audio_offset": round(offset, 3), "drop_at": DROP_AT, "seconds": round(total, 3),
           "beats_per_cut": n_beats, "hold_beats": hold_beats,
           "cuts": [{"t0": round(a, 3), "t1": round(b, 3), "file": photos[p]["file"], "post": photos[p].get("post"),
                     "kind": photos[p].get("kind"), "crop": c.get("label", "set"), "box": c["box"], "motion": motions[i]}
                    for i, (a, b, (p, c)) in enumerate(cuts)],
           "texts": [{"t0": round(x["t0"], 3), "t1": round(x["t1"], 3), "what": x["what"], "en": x["en"], "ar": x["ar"]} for x in texts],
           "end_screen": {"t0": round(photo_end, 3), "t1": round(total, 3), "en": [en_name, "Read the full story", "arabianmethod.com/notables"], "ar": [ar_name, "اقرأ القصة كاملة"]},
           "loop": f"last {LOOP_LEN} s fade into the first frame"}
    jname = "reel.json" if out_name == "reel.mp4" else os.path.splitext(out_name)[0] + ".json"
    json.dump(rec, open(os.path.join(pkg, jname), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps({"reel": out, "bytes": os.path.getsize(out), "track": tr["file"], "bpm": bpm, "seconds": round(total, 2),
                      "cuts": len(cuts), "photos": len(set(p for _, _, (p, _) in cuts))}))


if __name__ == "__main__":
    main()
