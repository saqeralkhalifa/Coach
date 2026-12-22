# Friday cycle page test: My week opened as a made-up member at 390 px in English and Arabic on each day around the
# changeover and through the first Saturday to Friday week. The database client is replaced by fakesb.js; nothing live is read.
# Usage: python3 e2e.py [folder for screenshots]
import asyncio, json, sys, os, datetime as dt, http.server, threading, functools
from playwright.async_api import async_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
FAKE = open(os.path.join(os.path.dirname(__file__), "fakesb.js")).read()
UID = "00000000-0000-0000-0000-0000000000aa"
D = lambda s: dt.date.fromisoformat(s)
iso = lambda d: d.isoformat()
TRAIN = {5: ("run", "easy", 45), 6: ("bike", "easy", 60), 0: ("swim", "easy", 40), 2: ("run", "interval", 50), 3: ("bike", "easy", 60), 4: ("run", "long", 110)}  # weekday(): Mon=0
def plan(pid, ws, first, last):
    rows = []
    d = D(first)
    while d <= D(last):
        if d.weekday() in TRAIN:
            sp, kind, mins = TRAIN[d.weekday()]
            rows.append(dict(id=pid * 100 + (d - D(first)).days, plan_id=pid, user_id=UID, day=iso(d), sport=sp, kind=kind, intensity="hard" if kind == "interval" else "easy", minutes=mins, title_en=("Long run" if kind == "long" else kind.capitalize() + " " + sp), title_ar="حصة تدريب", steps=[dict(min=mins, zone=2, label_en="easy", label_ar="سهل")], purpose_en="Builds endurance.", purpose_ar="تبني التحمل."))
        else:
            rows.append(dict(id=pid * 100 + (d - D(first)).days, plan_id=pid, user_id=UID, day=iso(d), sport="rest", kind="rest", intensity="rest", minutes=0, title_en="Rest", title_ar="راحة", steps=[]))
        d += dt.timedelta(days=1)
    return dict(id=pid, user_id=UID, week_start=ws, status="approved", phase="build", week_index=pid, weeks_to_race=8, is_recovery=False, is_taper=False, coach_note_en="A steady week.", coach_note_ar="أسبوع ثابت.", approved_at=ws + "T05:00:00Z", created_at=ws + "T04:00:00Z"), rows
# (label, now in UTC, plans on file as (id, week_start, first day, last day), days that must hold a plan row, sessions the star counts)
CASES = [
  ("Thu 31 Dec, changeover plan arrived", "2026-12-31T09:00:00Z", [(1, "2026-12-25", "2026-12-25", "2026-12-31"), (2, "2027-01-01", "2027-01-01", "2027-01-09")], 6),
  ("Fri 1 Jan", "2027-01-01T05:00:00Z", [(1, "2026-12-25", "2026-12-25", "2026-12-31"), (2, "2027-01-01", "2027-01-01", "2027-01-09")], 7),
  ("Fri 8 Jan, after the first Friday plan", "2027-01-08T10:00:00Z", [(2, "2027-01-01", "2027-01-01", "2027-01-08"), (3, "2027-01-09", "2027-01-09", "2027-01-16")], 7),
  ("Sat 9 Jan", "2027-01-09T05:00:00Z", [(2, "2027-01-01", "2027-01-01", "2027-01-08"), (3, "2027-01-09", "2027-01-09", "2027-01-16")], 6),
  ("Sun 10 Jan", "2027-01-10T05:00:00Z", [(2, "2027-01-01", "2027-01-01", "2027-01-08"), (3, "2027-01-09", "2027-01-09", "2027-01-16")], 6),
  ("Mon 11 Jan", "2027-01-11T05:00:00Z", [(3, "2027-01-09", "2027-01-09", "2027-01-16")], 6),
  ("Tue 12 Jan", "2027-01-12T05:00:00Z", [(3, "2027-01-09", "2027-01-09", "2027-01-16")], 6),
  ("Wed 13 Jan", "2027-01-13T05:00:00Z", [(3, "2027-01-09", "2027-01-09", "2027-01-16")], 6),
  ("Thu 14 Jan", "2027-01-14T05:00:00Z", [(3, "2027-01-09", "2027-01-09", "2027-01-16")], 6),
  ("Fri 15 Jan, before the new plan", "2027-01-15T03:00:00Z", [(3, "2027-01-09", "2027-01-09", "2027-01-16")], 6),
  ("Fri 15 Jan, after the new plan", "2027-01-15T10:00:00Z", [(3, "2027-01-09", "2027-01-09", "2027-01-15"), (4, "2027-01-16", "2027-01-16", "2027-01-23")], 6),
  ("Sat 16 Jan, next plan still waiting for approval", "2027-01-16T05:00:00Z", [(3, "2027-01-09", "2027-01-09", "2027-01-16")], None),
]
def seed(plans):
    P, S = [], []
    for a in plans:
        p, rows = plan(*a); P.append(p); S += rows
    prof = dict(user_id=UID, full_name="Test Member", status="active", lang="en", country="Bahrain", birth_year=1990, race_distance="half_marathon", race_name="Test Half", race_date="2027-03-12", years_training="3to5", weekly_hours=7, train_days=["Sat", "Sun", "Mon", "Wed", "Thu", "Fri"], swim_days=["Mon"], long_day="Fri", progress_marks=True, first_plan_approved=True, paid_until="2099-01-01", other_races=[], consent_version="x", founding_no=7, training_method="am")
    return dict(user=dict(id=UID, email="member@example.invalid", email_confirmed_at="2026-11-01T00:00:00Z", user_metadata={}, app_metadata={}),
                tables=dict(profiles=[prof], plans=P, sessions=S, feature_flags=[dict(name=n, enabled=True) for n in ("g2", "g3")], consents=[], admins=[]), rpc={})
DATE_JS = "(function(){var R=Date,N=%d;function F(){if(arguments.length===0)return new R(N);return new (Function.prototype.bind.apply(R,[null].concat([].slice.call(arguments))))();}F.prototype=R.prototype;F.now=function(){return N};F.parse=R.parse;F.UTC=R.UTC;window.Date=F;})();"
async def run():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    handler = functools.partial(Quiet, directory=ROOT)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8093), handler); threading.Thread(target=srv.serve_forever, daemon=True).start()
    ok = bad = 0
    def chk(name, cond, extra=""):
        nonlocal ok, bad
        if cond: ok += 1
        else: bad += 1
        print(("PASS " if cond else "FAIL ") + name + ("  " + extra if extra else ""))
    async with async_playwright() as pw:
        br = await pw.chromium.launch()
        for label, now, plans, star in CASES:
            for lang in ("en", "ar"):
                ctx = await br.new_context(viewport=dict(width=390, height=844), device_scale_factor=2, locale="en-GB", timezone_id="Asia/Bahrain")
                errs = []
                sd = seed(plans); sd["tables"]["profiles"][0]["lang"] = lang
                ms = int(dt.datetime.fromisoformat(now.replace("Z", "+00:00")).timestamp() * 1000)
                await ctx.add_init_script(DATE_JS % ms)
                await ctx.add_init_script("window.__SEED=" + json.dumps(sd) + ";try{localStorage.setItem('am-lang','%s');localStorage.setItem('lang','%s');}catch(e){}" % (lang, lang))
                async def route(r):
                    u = r.request.url
                    if "supabase-js" in u: return await r.fulfill(status=200, body=FAKE, content_type="application/javascript")
                    if u.startswith("http://127.0.0.1:8093"): return await r.continue_()
                    return await r.fulfill(status=204, body="")
                await ctx.route("**/*", route)
                pg = await ctx.new_page()
                pg.on("pageerror", lambda e: errs.append(str(e)))
                await pg.goto("http://127.0.0.1:8093/index.html?lang=%s#week" % lang)
                await pg.wait_for_selector("#weekGrid .wday", timeout=15000)
                await pg.wait_for_timeout(500)
                today = (dt.datetime.fromisoformat(now.replace("Z", "+00:00")) + dt.timedelta(hours=3)).date()
                async def days():
                    return await pg.eval_on_selector_all("#weekGrid .wday", "els => els.map(e => ({day: e.getAttribute('data-day'), text: e.innerText.replace(/\\s+/g,' ').trim(), rows: e.querySelectorAll('.wrow').length}))")
                covered = set(s["day"] for s in sd["tables"]["sessions"])
                notyet = ("arrives on Friday", "يوم الجمعة")
                tag = "%s [%s]" % (label, lang)
                ds = await days()
                sun = today - dt.timedelta(days=(today.weekday() + 1) % 7)
                chk(tag + ": this week lists Sunday to Saturday, each day once", [d["day"] for d in ds] == [iso(sun + dt.timedelta(days=i)) for i in range(7)])
                miss = [d["day"] for d in ds if d["day"] in covered and (d["rows"] != 1 or any(n in d["text"] for n in notyet))]
                chk(tag + ": every planned day shows its one row", not miss, ",".join(miss))
                wait = [d["day"] for d in ds if d["day"] not in covered and D(d["day"]) > today and not any(n in d["text"] for n in notyet)]
                chk(tag + ": a day no plan reaches yet says the plan arrives on Friday", not wait, ",".join(wait))
                if star is not None:
                    st = await pg.eval_on_selector("#wkStar", "e => e.hidden ? '' : e.innerText")
                    import re
                    m = re.search(r"(\d+|[٠-٩]+)\s*(?:of|من)\s*(\d+|[٠-٩]+)", st)
                    tot = int(m.group(2).translate(str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789"))) if m else None
                    chk(tag + ": the week star counts %d sessions (the training week, without the extra day)" % star, tot == star, st.replace("\n", " ")[:60])
                # the coming week
                nx = pg.locator(".wnav button").last
                if await nx.is_enabled():
                    await nx.click(); await pg.wait_for_timeout(400)
                    d2 = await days()
                    fri = [d for d in d2 if D(d["day"]).weekday() == 4][0]
                    exp = fri["day"] in covered
                    chk(tag + ": next week, Friday %s %s" % (fri["day"], "shows its session" if exp else "says the plan arrives on Friday"), (fri["rows"] == 1 and not any(n in fri["text"] for n in notyet)) if exp else any(n in fri["text"] for n in notyet), fri["text"][:70])
                    if today.weekday() == 5 and star is not None:
                        full = [d["day"] for d in d2 if d["day"] in covered]
                        chk(tag + ": on a Saturday the whole coming week is in view (Sunday to Saturday)", len(full) == 7, "%d of 7 days" % len(full))
                    if SHOTS and today.weekday() == 5: await pg.screenshot(path=os.path.join(SHOTS, "%s_%s_next.png" % (iso(today), lang)), full_page=True)
                    await pg.locator(".wnav button").first.click(); await pg.wait_for_timeout(300)
                chk(tag + ": no script error", not errs, "; ".join(errs)[:200])
                ov = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                chk(tag + ": no sideways overflow at 390 px", ov <= 1, str(ov))
                if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, "%s_%s_%s.png" % (iso(today), "am" if "before" in label else "x", lang)), full_page=True)
                await ctx.close()
        await br.close()
    print("\n%d passed, %d failed" % (ok, bad)); srv.shutdown()
    sys.exit(1 if bad else 0)
asyncio.run(run())
