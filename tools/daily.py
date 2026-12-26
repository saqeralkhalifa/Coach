#!/usr/bin/env python3
"""Daily spotlight step for the cloud task.

Usage: python3 tools/daily.py DATE COACH_MAIN_CHECKOUT
  DATE is today's date in Bahrain, YYYY-MM-DD.
Takes the oldest package in queue/ that has no posted.json, sets its date, builds the
Notables pages from src/, and swaps ONLY the spotlight section into the live
notables/index.html and notables/ar.html of the coach main checkout, so changes made by the
weekly update (This week, cards, photos) are never overwritten. Copies the card to
notables/cards/DATE.jpg. If the package has a reel (reel.mp4 and cover.jpg, Dr. Saqer's instruction of
26 December 2026) they are copied to notables/cards/DATE.mp4 and notables/cards/DATE-cover.jpg too,
and the JSON line carries reel_url and cover_url. Prints one JSON line describing the package.
Exit code 3 means the queue is empty.
"""
import datetime, json, os, re, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "src")
QUEUE = os.path.join(ROOT, "queue")
AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]
SECTION = re.compile(r'<section class="band tn-spot" id="spotlight">.*?</section>\n', re.S)


def pending():
    if not os.path.isdir(QUEUE):
        return []
    return [d for d in sorted(os.listdir(QUEUE))
            if os.path.isdir(os.path.join(QUEUE, d)) and not os.path.exists(os.path.join(QUEUE, d, "posted.json"))
            and os.path.exists(os.path.join(QUEUE, d, "feature.json")) and os.path.exists(os.path.join(QUEUE, d, "card.jpg"))]


def main():
    date, coach = sys.argv[1], sys.argv[2]
    d = datetime.date.fromisoformat(date)
    todo = pending()
    if not todo:
        print(json.dumps({"status": "empty"}))
        sys.exit(3)
    pkg = todo[0]
    p = os.path.join(QUEUE, pkg)
    f = json.load(open(os.path.join(p, "feature.json"), encoding="utf-8"))
    f["date"] = {"en": f"{d.day} {d.strftime('%B')} {d.year}", "ar": f"{d.day} {AR_MONTHS[d.month - 1]} {d.year}"}
    json.dump(f, open(os.path.join(SRC, "feature.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    subprocess.run([sys.executable, "build_am.py"], cwd=SRC, check=True, stdout=subprocess.DEVNULL)
    for name in ("index.html", "ar.html"):
        built = open(os.path.join(SRC, "am", "notables", name), encoding="utf-8").read()
        new = SECTION.search(built)
        assert new, f"no spotlight section in built {name}"
        live_path = os.path.join(coach, "notables", name)
        live = open(live_path, encoding="utf-8").read()
        if SECTION.search(live):
            out = SECTION.sub(lambda m: new.group(0), live, count=1)
        else:
            out = built
        assert "—" not in out and "–" not in out, f"dash in {name}"
        open(live_path, "w", encoding="utf-8").write(out)
    os.makedirs(os.path.join(coach, "notables", "cards"), exist_ok=True)
    shutil.copyfile(os.path.join(p, "card.jpg"), os.path.join(coach, "notables", "cards", f"{date}.jpg"))
    reel = None
    if os.path.exists(os.path.join(p, "reel.mp4")) and os.path.exists(os.path.join(p, "cover.jpg")):
        shutil.copyfile(os.path.join(p, "reel.mp4"), os.path.join(coach, "notables", "cards", f"{date}.mp4"))
        shutil.copyfile(os.path.join(p, "cover.jpg"), os.path.join(coach, "notables", "cards", f"{date}-cover.jpg"))
        reel = {"reel_url": f"https://arabianmethod.com/notables/cards/{date}.mp4",
                "reel_bytes": os.path.getsize(os.path.join(p, "reel.mp4")),
                "cover_url": f"https://arabianmethod.com/notables/cards/{date}-cover.jpg",
                "cover_bytes": os.path.getsize(os.path.join(p, "cover.jpg"))}
    meta = json.load(open(os.path.join(p, "meta.json"), encoding="utf-8")) if os.path.exists(os.path.join(p, "meta.json")) else {}
    print(json.dumps({
        "status": "ready", "package": pkg, "handle": f.get("handle"), "kind": f.get("kind"),
        "name": f["en"]["name"], "card_url": f"https://arabianmethod.com/notables/cards/{date}.jpg",
        "caption_file": os.path.join(p, "caption.txt"), "collaborators": [f["handle"]] if f.get("handle") else [],
        "card_bytes": os.path.getsize(os.path.join(p, "card.jpg")),
        "reel": reel, "left_after_today": len(todo) - 1, "meta": meta}, ensure_ascii=False))


if __name__ == "__main__":
    main()
