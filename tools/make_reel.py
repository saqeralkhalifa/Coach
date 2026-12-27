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

What it does (numbers refer to the standard):
  7  1080 x 1920, 30 fps, H.264 high and AAC 192k, 14 to 18 seconds.
  8  the strongest action picture first, with the headline on screen from frame one and a fast push in.
  9  at 0.5 s "In the spotlight" with the English name and the Arabic name under it, Readex Pro, on a night band.
  10 every picture fills the upright frame; square and landscape pictures become two or three upright crops
     (wide, then the face or medal close up), never a blurred band.
  11 cuts on the beat every 1.2 to 1.8 s, one hold of about 2.5 s on the first picture, and each cut a
     different motion (punch in, slide, whip) in turn.
  12 one fact every two or three cuts, English above Arabic, timed to the cut.
  13 all text between y 250 and y 1520 (nothing in the top 250 px or the bottom 400 px); the logo stays at 56,230.
  14 a 2 s end screen: the name, "Read the full story", arabianmethod.com/notables and اقرأ القصة كاملة.
  15 the last 0.3 s fades into the first frame, so the reel loops cleanly.
  16 only tracks of about 120 BPM or faster (115 and up); the audio starts so the drop lands at 0.5 s, with the
     name; neighbouring packages get different tracks.
  17 the reel json records everything above.
Arabic is shaped with Pillow's raqm layout (tools/fonts/ReadexPro-700.ttf and -500.ttf, made from the site's
Readex Pro woff2 files with fonttools: the Latin and Arabic subsets merged, so Western digits work in Arabic lines).
"""
import json, math, os, re, subprocess, sys
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, features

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
KIND_RANK = {"action": 0, "portrait": 1, "group": 2}
MOTIONS = ["punch", "slide", "whip"]

assert features.check("raqm"), "Pillow needs raqm for Arabic"


def font(path, size):
    return ImageFont.truetype(path, size, layout_engine=ImageFont.Layout.RAQM)


def xy(s, default=(0.5, 0.35)):
    m = re.findall(r"(-?\d+(?:\.\d+)?)%", s or "")
    return (float(m[0]) / 100, float(m[1]) / 100) if len(m) >= 2 else default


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


def end_screen(en, ar, logo):
    im = Image.new("RGB", (W, H), NIGHT)
    d = ImageDraw.Draw(im)
    fe, le = fit_lines(FONT_B, 100, en, W - 140, 2)
    fa, la = fit_lines(FONT_B, 84, ar, W - 140, 2, rtl=True)
    f2 = font(FONT_B, 72)
    f3 = font(FONT_M, 54)
    f4 = font(FONT_B, 66)
    y = 560
    y = draw_lines(d, fe, le, y, WHITE)
    y = draw_lines(d, fa, la, y + 10, WHITE, rtl=True, lh=1.42)
    d.line((W / 2 - 160, y + 40, W / 2 + 160, y + 40), fill=GOLD, width=6)
    y += 110
    d.text((W / 2, y), "Read the full story", font=f2, fill=GOLD, anchor="ma"); y += 112
    d.text((W / 2, y), "اقرأ القصة كاملة", font=f4, fill=GOLD, anchor="ma", direction="rtl", language="ar"); y += 120
    d.text((W / 2, y), "arabianmethod.com/notables", font=f3, fill=WHITE, anchor="ma"); y += 80
    assert y < SAFE_BOTTOM, "end screen text runs into the bottom safe zone"
    im.paste(logo, (LOGO_X, LOGO_Y), logo)
    return im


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


def upright(im, c, margin=1.16):
    """The upright 9:16 crop of im around c, resized to W*margin x H*margin, so motion never shows an edge."""
    ch = im.height / c.get("zoom", 1.0)
    cw = ch * W / H
    if cw > im.width:
        cw = im.width; ch = cw * H / W
    cx = min(max(c["x"] * im.width, cw / 2), im.width - cw / 2)
    cy = min(max(c["y"] * im.height, ch / 2), im.height - ch / 2)
    box = (int(cx - cw / 2), int(cy - ch / 2), int(cx + cw / 2), int(cy + ch / 2))
    tw, th = int(W * margin), int(H * margin)
    # crop a little wider than the frame so the motions have room; fall back to scaling when at the edge
    out = im.crop(box).resize((W, H), Image.LANCZOS)
    big = out.resize((tw, th), Image.LANCZOS)
    return big, box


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
    y0 = (bh - chh) / 2
    x0 = max(0, min(bw - cw, x0))
    fr = big.crop((int(x0), int(y0), int(x0 + cw), int(y0 + chh))).resize((W, H), Image.BILINEAR)
    if motion == "whip" and not first and t < 0.12:
        fr = fr.filter(ImageFilter.BoxBlur(int(18 * (1 - t / 0.12)) + 1))
    return fr


# ---------- music ----------
def pick_track(pkg, tracks, forced=None):
    if forced:
        return next(t for t in tracks if t["file"] == forced)
    ok = [t for t in tracks if t.get("bpm", 0) >= MIN_BPM and t["end"] - (t["drop"] - DROP_AT) >= 18.2]
    assert ok, "no track of 115 BPM or more in tracks.json; run music_prep.py"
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

    logo = Image.open(os.path.join(HERE, "logo-arabian-method.png")).convert("RGBA")
    logo = logo.resize((LOGO_W, round(logo.height * LOGO_W / logo.width)), Image.LANCZOS)
    en_name, ar_name = feat["en"]["name"], feat["ar"]["name"]
    head = headline_img(feat["hook_en"], feat["hook_ar"])
    name = name_img(en_name, ar_name)
    facts = [fact_img(f["en"], f["ar"]) for f in feat["facts"][:4]]
    high_y = LOGO_Y + logo.height + 40

    def face_y(cut):  # where the main face sits in the frame for this cut, 0 top to 1 bottom
        p, c = cut[2]
        im = ims[p]
        fx, fy = xy(photos[p].get("face"), xy(photos[p].get("pos"), (0.5, 0.35)))
        ch = im.height / c.get("zoom", 1.0)
        cw = ch * W / H
        if cw > im.width:
            cw = im.width; ch = cw * H / W
        cy = min(max(c["y"] * im.height, ch / 2), im.height - ch / 2)
        return (fy * im.height - (cy - ch / 2)) / ch

    # text keeps clear of the face: low bands when the face is in the upper part of the frame, high bands otherwise
    f0 = face_y(cuts[0])
    if f0 < 0.5:
        name_y = SAFE_BOTTOM - name.height - 20
        head_y = name_y - head.height - 16
    else:
        head_y = high_y
        name_y = head_y + head.height + 16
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
        fi = 0
        for ci in range(0, len(later_cuts), step):
            if fi >= nf:
                break
            span = later_cuts[ci:min(ci + step, len(later_cuts))]
            t0, t1 = span[0][0], span[-1][1]
            low = all(face_y(c) < 0.55 for c in span)
            fy = SAFE_BOTTOM - facts[fi].height - 20 if low else high_y
            texts.append({"t0": t0, "t1": t1, "img": facts[fi], "y": fy, "en": feat["facts"][fi]["en"], "ar": feat["facts"][fi]["ar"], "what": f"fact {fi + 1}", "anim": True, "place": "low" if low else "high"})
            fi += 1
    for tx in texts:
        assert tx["y"] >= SAFE_TOP and tx["y"] + tx["img"].height <= SAFE_BOTTOM, f"{tx['what']} leaves the safe zone"

    bigs = {}
    for ci, (t0, t1, (p, c)) in enumerate(cuts):
        bigs[ci], c["box"] = upright(ims[p], c)
    end = end_screen(en_name, ar_name, logo)

    out = os.path.join(pkg, out_name)
    offset = max(0.0, tr["drop"] - DROP_AT)
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                           "-r", str(FPS), "-i", "-", "-ss", f"{offset:.3f}", "-t", f"{total:.3f}", "-i", os.path.join(music, tr["file"]),
                           "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
                           "-pix_fmt", "yuv420p", "-profile:v", "high",
                           "-af", f"afade=t=in:d=0.04,afade=t=out:st={total - 0.35:.3f}:d=0.35,alimiter=limit=0.95",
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
            if t - photo_end < 0.12:  # a quick flash into the end screen on the beat
                frame = ImageEnhance.Brightness(frame).enhance(1.6 - 5 * (t - photo_end))
            if t >= total - LOOP_LEN and first_frame is not None:
                a = (t - (total - LOOP_LEN)) / LOOP_LEN
                frame = Image.blend(frame, first_frame, ease_io(a))
        else:
            ci = next(i for i, c in enumerate(cuts) if c[0] <= t < c[1])
            t0, t1, _ = cuts[ci]
            frame = frame_of(bigs[ci], motions[ci], t - t0, t1 - t0, first=(ci == 0))
            if ci > 0 and t - t0 < 0.06:
                frame = ImageEnhance.Brightness(frame).enhance(1.25)
            frame = frame.convert("RGBA")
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
            frame.alpha_composite(logo, (LOGO_X, LOGO_Y))
            frame = frame.convert("RGB")
            if fi == 0:
                first_frame = frame.copy()
        ff.stdin.write(frame.tobytes())
    ff.stdin.close(); ff.wait()
    assert ff.returncode == 0, "ffmpeg failed"

    if out_name == "reel.mp4":
        vpath = os.path.join(pkg, "card-vertical.jpg")
        if os.path.exists(vpath):
            cover = Image.open(vpath).convert("RGB").resize((W, H), Image.LANCZOS)
            cover.paste(logo, (LOGO_X, LOGO_Y), logo)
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
