# Scores trial weeks of every member against the rules (1 January 2027). Input: a JSON list of {u, race_date, race, ctx, sample}.
# Usage: python3 -I week_audit.py <file>. The file holds member data and never goes into the repository.
import json, sys, re, datetime as D
d = lambda s: D.date.fromisoformat(s)
HARDK = {"threshold", "tempo", "interval", "repetition"}
WIN = {"5k": (4, 4), "3k": (4, 4), "10k": (4, 4), "15k": (5, 5), "sprint": (4, 4), "olympic": (5, 5), "half_marathon": (5, 5), "marathon": (7, 9), "70.3": (7, 9), "ironman": (7, 9), "ultra": (7, 9)}
rep = lambda x: max(1, x.get("repeat") or 1)
hi = lambda s: sum(x["min"] * rep(x) for x in s["steps"] if x["zone"] >= 3)
stride = lambda s: all("tride" in x["label_en"] for x in s["steps"] if x["zone"] >= 3)
def hard(s): return s["intensity"] == "hard" or (s["intensity"] == "moderate" and s["kind"] in HARDK)
total = 0
for a in json.load(open(sys.argv[1])):
    out, c, S = [], a["ctx"], [s for s in a["sample"]["sessions"] if s["sport"] != "rest" and s["minutes"] > 0]
    ws = d(c["week_start"]); W = [s for s in S if d(s["day"]) < ws + D.timedelta(7)]
    for s in S:
        t = sum(x["min"] * rep(x) for x in s["steps"])
        if t != s["minutes"]: out.append(f'{s["day"]} {s["sport"]} steps {t} minutes {s["minutes"]}')
        if s.get("distance_km"): out.append(f'{s["day"]} distance nobody asked for')
        if re.search("[–—]", json.dumps(s, ensure_ascii=False)): out.append(f'{s["day"]} dash in text')
        i = 0; st = s["steps"]
        for i, x in enumerate(st):
            if rep(x) > 1 and not stride({"steps": [x | {"zone": 4}]}) and not any(0 <= j < len(st) and rep(st[j]) == rep(x) for j in (i - 1, i + 1)): out.append(f'{s["day"]} {s["sport"]} rounds with no partner: {x["label_en"]}')
    for sp in ("run", "bike", "swim"):
        m = sum(s["minutes"] for s in W if s["sport"] == sp) + sum(s["minutes"] * (0.75 if sp == "bike" else 0.25) for s in W if s["sport"] == "brick" and sp != "swim")
        cap = c["caps_minutes"].get(sp, 0)
        if m > cap * 1.02 + 1: out.append(f"{sp} {m:.0f} over the limit {cap}")
        if cap > 40 and m < cap * .6 and not c["is_recovery"] and not c["is_taper"]: out.append(f"{sp} {m:.0f} far under the limit {cap}")
    r = [s["minutes"] for s in W if s["sport"] == "run"]
    if r and max(r) > c["single_run_max_min"]: out.append(f'run {max(r)} over the single run limit {c["single_run_max_min"]}')
    H = sorted((s for s in W if hard(s)), key=lambda s: s["day"])
    if len({s["day"] for s in H}) > c["hard_sessions_max"]: out.append(f'{len(H)} hard sessions, limit {c["hard_sessions_max"]}')
    for x, y in zip(H, H[1:]):
        if (d(y["day"]) - d(x["day"])).days * 24 < c["hours_between_hard"]: out.append(f'hard sessions {x["day"]} and {y["day"]} too close')
    if len({s["day"] for s in W}) > 6: out.append("no rest day")
    lo = sum(s["minutes"] - hi(s) for s in W if s["sport"] != "strength"); al = sum(s["minutes"] for s in W if s["sport"] != "strength")
    if al and lo / al < .75: out.append(f"only {lo/al:.0%} easy")
    for rc in a["races"]:
        rd = d(rc["day"]); th, iv = WIN.get(rc["distance"], (4, 4))
        for s in S:
            left = (rd - d(s["day"])).days
            if left == 0: out.append(f'{s["sport"]} {s["minutes"]} on race day')
            if rc.get("role", "A") != "A": continue
            zn = max([x["zone"] for x in s["steps"] if "tride" not in x["label_en"]] or [0])
            if 0 < left < (iv if zn >= 4 else th) and hi(s) > 15 and not stride(s): out.append(f'{s["sport"]} {s["kind"]} with {hi(s)} hard minutes {left} days before the {rc["distance"]}')
            if 0 < left < 7 and s["sport"] == "strength": out.append(f'strength {left} days before the race')
    total += len(out); print(a["u"], a["race"], a["race_date"], c["phase"], "caps", c["caps_minutes"], "planned", al, "hard", len(H), "OK" if not out else ""); [print("    -", o) for o in out]
print("findings", total)
