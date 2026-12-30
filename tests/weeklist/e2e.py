# Page test for the week list on My week (30 December 2026). Made-up member, stand-in database. Nothing live is read.
import asyncio, json, sys, os, datetime as dt, http.server, threading, functools
from playwright.async_api import async_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else "/tmp/weeklist"; os.makedirs(SHOTS, exist_ok=True)
SHOTSONLY = "--shots" in sys.argv
FAKE = open(os.path.join(ROOT, "tests", "notice", "fakesb.js")).read()
UID = "00000000-0000-0000-0000-0000000000aa"; NOW = "2026-12-30T07:38:00Z"
SES = [("2026-12-25","run","Long easy run","جري طويل سهل",90),("2026-12-26","rest","Rest","راحة",0),
 ("2026-12-27","swim","Easy aerobic swim","سباحة هوائية سهلة",23),("2026-12-27","bike","Easy recovery spin","دراجة استشفاء سهلة",60),
 ("2026-12-28","run","Easy run","جري سهل",60),("2026-12-29","run","Easy run","جري سهل",40),("2026-12-29","bike","Easy aerobic ride","دراجة هوائية سهلة",60),
 ("2026-12-30","run","Medium long easy run with strides","جري سهل متوسط الطول مع تسارعات",75),
 ("2026-12-31","swim","Easy aerobic swim","سباحة هوائية سهلة",23),("2026-12-31","run","Short easy run","جري سهل قصير",30),
 ("2027-01-01","run","Workout 1: 9 km very easy, around home","التمرين 1: 9 كم سهل جدا حول المنزل",52),("2027-01-01","run","Workout 2: half marathon, 21.1 km strong and controlled","التمرين 2: نصف ماراثون 21.1 كم بقوة وتحكم",99)]
def seed(lang, case):
    S = [dict(id=700+i, plan_id=7 if d < "2027" else 8, user_id=UID, day=d, sport=sp, kind="easy", intensity="rest" if sp == "rest" else "easy", minutes=m, title_en=e, title_ar=a, steps=[], purpose_en="Easy aerobic work.", purpose_ar="عمل هوائي سهل.") for i,(d,sp,e,a,m) in enumerate(SES)]
    base = dict(user_id=UID, status="approved", phase="build", weeks_to_race=2, is_recovery=False, is_taper=False, coach_note_en="A steady week.", coach_note_ar="أسبوع ثابت.")
    P = [dict(base, id=7, week_start="2026-12-25", week_index=7, approved_at="2026-12-24T05:00:00Z", created_at="2026-12-24T04:00:00Z"), dict(base, id=8, week_start="2027-01-01", week_index=8, approved_at="2026-12-24T05:00:00Z", created_at="2026-12-24T04:00:00Z")]
    W, DN = [], []
    n = 5000
    for s in S:
        if s["sport"] == "rest" or s["day"] > "2026-12-30": continue
        if case == "mixed" and s["day"] == "2026-12-28": continue           # not done
        f = 1
        if case == "mixed" and s["title_en"] == "Easy recovery spin": f = .65 # somewhat different
        if case == "mixed" and s["title_en"] == "Easy aerobic ride": f = .3   # very different
        if case == "mixed" and s["day"] == "2026-12-30": continue            # today, still to come
        n += 1; W.append(dict(id=n, user_id=UID, started_at=s["day"] + ("T0%d:10:00Z" % (3 + n % 3)), sport=s["sport"], duration_s=int(s["minutes"]*60*f), distance_m=8000, duplicate_of=None, device_name="Garmin Forerunner", avg_hr=128))
        DN.append(dict(session_id=s["id"], user_id=UID, day=s["day"], source="device", created_at=s["day"]+"T08:00:00Z", pushed_at=None))
    W.append(dict(id=5999, user_id=UID, started_at="2026-12-29T14:00:00Z", sport="other", duration_s=4020, distance_m=3700, duplicate_of=None, device_name="Garmin Forerunner", avg_hr=95))
    prof = dict(user_id=UID, full_name="Test Member", status="active", lang=lang, country="Bahrain", birth_year=1990, race_distance="marathon", race_name="Test Marathon", race_date="2027-01-15", years_training="3to5", weekly_hours=7, train_days=["Sun","Mon","Tue","Wed","Thu","Fri"], swim_days=["Sun"], long_day="Fri", progress_marks=True, first_plan_approved=True, paid_until="2099-01-01", other_races=[], consent_version="x", founding_no=7, training_method="am")
    return dict(user=dict(id=UID, email="member@example.invalid", email_confirmed_at="2026-11-01T00:00:00Z", user_metadata={}, app_metadata={}),
                tables=dict(profiles=[prof], plans=P, sessions=S, workouts=W, session_done=DN, feature_flags=[dict(name=x, enabled=True) for x in ("g1","g2","g3")], consents=[], admins=[]), rpc={})
DATE_JS = "(function(){var R=Date,N=%d;function F(){if(arguments.length===0)return new R(N);return new (Function.prototype.bind.apply(R,[null].concat([].slice.call(arguments))))();}F.prototype=R.prototype;F.now=function(){return N};F.parse=R.parse;F.UTC=R.UTC;window.Date=F;})();"
async def run():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8095), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    tot = [0, 0]
    def chk(name, c, info=""):
        tot[0 if c else 1] += 1
        if not c: print("FAIL", name, info)
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path="/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None, args=["--no-sandbox"])
        for width in (360, 390, 1280):
          for lang in ("en", "ar"):
            for case in ("same", "mixed"):
                ctx = await br.new_context(viewport=dict(width=width, height=900), locale="en-GB", timezone_id="Asia/Bahrain", device_scale_factor=2 if width < 1000 else 1.5)
                errs = []; ms = int(dt.datetime.fromisoformat(NOW.replace("Z", "+00:00")).timestamp() * 1000)
                await ctx.add_init_script(DATE_JS % ms)
                await ctx.add_init_script("window.__SEED=" + json.dumps(seed(lang, case)) + ";try{localStorage.setItem('am-lang','%s');localStorage.setItem('lang','%s');}catch(e){}" % (lang, lang))
                async def route(r):
                    u = r.request.url
                    if "supabase-js" in u: return await r.fulfill(status=200, body=FAKE, content_type="application/javascript")
                    if u.startswith("http://127.0.0.1:8095"): return await r.continue_()
                    return await r.fulfill(status=204, body="")
                await ctx.route("**/*", route); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
                await pg.goto("http://127.0.0.1:8095/index.html?lang=%s#week" % lang)
                await pg.wait_for_selector("#weekGrid .wday", timeout=15000); await pg.wait_for_timeout(600)
                tag = "%d px [%s] %s" % (width, lang, case)
                await pg.locator("#weekGrid").screenshot(path=os.path.join(SHOTS, "%s_%d_%s.png" % (case, width, lang)))
                await pg.screenshot(full_page=True, path=os.path.join(SHOTS, "page_%s_%d_%s.png" % (case, width, lang)))
                if not SHOTSONLY: await checks(pg, tag, lang, case, chk)
                ov = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"); chk(tag + ": no sideways overflow", ov <= 1, ov)
                chk(tag + ": no script error", not errs, "; ".join(errs)[:200])
                await ctx.close()
        await br.close()
    print("\n%d passed, %d failed" % tuple(tot)); srv.shutdown()
async def checks(pg, tag, lang, case, chk):
    R = await pg.evaluate("""() => [...document.querySelectorAll('#weekGrid .wday')].map(d => ({ day:d.dataset.day, rows:[...d.querySelectorAll('.wline')].map(l => {
      const q = c => l.querySelector(c), b = e => { if(!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom]; };
      const wst = q('.wst'); return { h:l.getBoundingClientRect().height, rest:l.parentElement.classList.contains('rest'), day:q('.wdn').textContent, title:q('.wtt').textContent, dur:q('.wdur') ? q('.wdur').textContent : '',
        tick:!!q('.wst svg'), todo:!!q('.wtodo'), fit:!!q('.wfit'), words:wst ? wst.textContent.trim() : '', label:wst ? wst.getAttribute('aria-label') : '', watch:!!q('.wwatch'), bt:b(q('.wtt')), bd:b(q('.wdur')), bs:b(wst), bl:b(l) }; }) }))""")
    rows = [r for d in R for r in d["rows"]]; work = [r for r in rows if not r["rest"]]
    chk(tag + ": seven days", len(R) == 7); chk(tag + ": eleven sessions", len(work) == 11, len(work))
    chk(tag + ": the date shows once a day", all(bool(r["day"]) == (i == 0) for d in R for i, r in enumerate(d["rows"])))
    chk(tag + ": no words and no watch icon in the state", all(not r["words"] and not r["watch"] for r in work))
    chk(tag + ": the length left the title", all(r["dur"] and r["dur"] not in r["title"] for r in work))
    side = 1 if lang == "en" else 0
    if not (lang == "ar" and not tag.startswith("1280")):
        e = [r["bd"][side] for r in work]; chk(tag + ": the lengths line up", max(e) - min(e) < 1, e)
    e = [r["bs"][side] for r in work]; chk(tag + ": the marks line up", max(e) - min(e) < 1, e)
    chk(tag + ": rows are 44 px or more", min(r["h"] for r in work) >= 44)
    chk(tag + ": nothing overlaps", all(r["bt"][1] <= r["bs"][0] + 1 if lang == "en" else r["bt"][0] >= r["bs"][1] - 1 for r in work))
    by = {d["day"]:d["rows"] for d in R}
    chk(tag + ": tomorrow is an open circle with its label", by["2026-12-31"][0]["todo"] and by["2026-12-31"][0]["label"] in ("Tomorrow", "غدا"))
    chk(tag + ": done says so, and from the watch, in the label", by["2026-12-27"][0]["tick"] and ("watch" in by["2026-12-27"][0]["label"] or "ساعتك" in by["2026-12-27"][0]["label"]), by["2026-12-27"][0]["label"])
    chk(tag + ": plan marks only when the time differed", [r["fit"] for r in work].count(True) == (2 if case == "mixed" else 0))
    if case == "mixed":
        m = by["2026-12-28"][0]; chk(tag + ": a past session not done has no mark (rule 9)", not m["tick"] and not m["todo"] and not m["label"], m)
        chk(tag + ": today still to come is an open circle", by["2026-12-30"][0]["todo"])
    await pg.locator('#weekGrid .wday[data-day="2026-12-27"] summary').first.click(); await pg.wait_for_timeout(200)
    x = await pg.locator('#weekGrid .wday[data-day="2026-12-27"] .wbody').first.inner_text()
    chk(tag + ": the opened row keeps the words", ("Done, from your watch" in x and "Done as planned" in x) if lang == "en" else ("تم، من ساعتك" in x and "تم كما في الخطة" in x), x[:200])
    await pg.locator("#weekGrid").screenshot(path=os.path.join(SHOTS, "open_%s.png" % tag.replace(" ", "_")))
if __name__ == "__main__": asyncio.run(run())
