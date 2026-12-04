#!/usr/bin/env python3
"""Record a posted package. Usage: python3 tools/mark.py PACKAGE DATE JSON_RESULT
JSON_RESULT is the ig-publish response, for example {"ok":true,"media_id":"..","permalink":"..","collab":"sent"}.
Writes queue/PACKAGE/posted.json and queue/PACKAGE/whatsapp-ready.txt (the Instagram link put in place of INSTAGRAM_LINK),
and appends one line to queue/posted-log.txt."""
import datetime, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pkg, date, res = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
p = os.path.join(ROOT, "queue", pkg)
res["date"] = date
res["recorded_utc"] = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
json.dump(res, open(os.path.join(p, "posted.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
w = os.path.join(p, "whatsapp.txt")
if os.path.exists(w) and res.get("permalink"):
    open(os.path.join(p, "whatsapp-ready.txt"), "w", encoding="utf-8").write(
        open(w, encoding="utf-8").read().replace("INSTAGRAM_LINK", res["permalink"]))
with open(os.path.join(ROOT, "queue", "posted-log.txt"), "a", encoding="utf-8") as fh:
    fh.write(f"{date} | {pkg} | {res.get('permalink') or 'NOT POSTED'} | collab {res.get('collab', 'unknown')} | {res.get('error', '')}\n")
