# Page test for removing a workout on My week (28 December 2026). Made-up member, stand-in database. Nothing live is read.
import asyncio, json, sys, os, datetime as dt, http.server, threading, functools
from playwright.async_api import async_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else "/tmp/notice-shots"; os.makedirs(SHOTS, exist_ok=True)
FAKE = open(os.path.join(ROOT, "tests", "notice", "fakesb.js")).read()
_r = 'rpc: function(n, a){'; assert _r in FAKE
FAKE = FAKE.replace(_r, _r + ' if(n === "workout_remove"){ var ws = T("workouts"), i = ws.findIndex(function(w){ return w.id === a.p_id; }); if(i >= 0) ws.splice(i, 1); ws.forEach(function(w){ if(w.duplicate_of === a.p_id) w.duplicate_of = null; }); return Promise.resolve({ data:i >= 0, error:null }); }')
UID = "00000000-0000-0000-0000-0000000000aa"
NOW = "2026-12-24T04:55:00Z"
def seed(lang, case):
    days = ["2026-12-18","2026-12-19","2026-12-20","2026-12-21","2026-12-22","2026-12-23","2026-12-24"]
    S = []
    for i, d in enumerate(days):
        if i in (1, 5): S.append(dict(id=700+i, plan_id=7, user_id=UID, day=d, sport="rest", kind="rest", intensity="rest", minutes=0, title_en="Rest", title_ar="راحة", steps=[]))
        else: S.append(dict(id=700+i, plan_id=7, user_id=UID, day=d, sport="run", kind="easy", intensity="easy", minutes=30, title_en="Easy run", title_ar="جري سهل", steps=[dict(min=30, zone=2, label_en="easy", label_ar="سهل")], purpose_en="Keeps the day before your long run short and easy so you can start it fresh.", purpose_ar="تبقي اليوم السابق لجريك الطويل قصيرا وسهلا."))
    P = [dict(id=7, user_id=UID, week_start="2026-12-18", status="approved", phase="build", week_index=7, weeks_to_race=8, is_recovery=False, is_taper=False, coach_note_en="A steady week.", coach_note_ar="أسبوع ثابت.", approved_at="2026-12-17T05:00:00Z", created_at="2026-12-17T04:00:00Z")]
    W, DN = [], []
    def w(i, t, secs, dup=None): W.append(dict(id=i, user_id=UID, started_at="2026-12-24T%sZ" % t, sport="run", duration_s=secs, distance_m=5000 if secs > 60 else None, duplicate_of=dup, device_name="Garmin Forerunner", avg_hr=128))
    if case == "near": w(5002, "03:07:00", 5)   # a false start three minutes before the real run
    w(5001, "03:10:00", 1800)
    if case == "mistake": w(5002, "04:31:00", 5)
    if case == "twins": w(5002, "03:10:20", 1790); w(5003, "03:11:00", 1700, 5001)
    DN.append(dict(session_id=706, user_id=UID, day="2026-12-24", source="device", created_at="2026-12-24T04:05:00Z", pushed_at="2026-12-24T04:05:00Z"))
    prof = dict(user_id=UID, full_name="Test Member", status="active", lang=lang, country="Bahrain", birth_year=1990, race_distance="half_marathon", race_name="Test Half", race_date="2027-03-12", years_training="3to5", weekly_hours=7, train_days=["Sat","Sun","Mon","Wed","Thu","Fri"], swim_days=["Mon"], long_day="Fri", progress_marks=True, first_plan_approved=True, paid_until="2099-01-01", other_races=[], consent_version="x", founding_no=7, training_method="am")
    return dict(user=dict(id=UID, email="member@example.invalid", email_confirmed_at="2026-11-01T00:00:00Z", user_metadata={}, app_metadata={}),
                tables=dict(profiles=[prof], plans=P, sessions=S, workouts=W, session_done=DN, feature_flags=[dict(name=n, enabled=True) for n in ("g1","g2","g3")], consents=[], admins=[]), rpc={})
DATE_JS = "(function(){var R=Date,N=%d;function F(){if(arguments.length===0)return new R(N);return new (Function.prototype.bind.apply(R,[null].concat([].slice.call(arguments))))();}F.prototype=R.prototype;F.now=function(){return N};F.parse=R.parse;F.UTC=R.UTC;window.Date=F;})();"
LUM = """(sel) => { const e = document.querySelector(sel); if(!e) return null; const cs = getComputedStyle(e);
 function rgb(c){ const m = c.match(/[\\d.]+/g).map(Number); return m; }
 function lum(c){ const a = c.slice(0,3).map(v => { v/=255; return v <= .03928 ? v/12.92 : Math.pow((v+.055)/1.055, 2.4); }); return .2126*a[0]+.7152*a[1]+.0722*a[2]; }
 let bgEl = e, bg = rgb(cs.backgroundColor); while((bg.length > 3 && bg[3] === 0) && bgEl.parentElement){ bgEl = bgEl.parentElement; bg = rgb(getComputedStyle(bgEl).backgroundColor); }
 const l1 = lum(rgb(cs.color)), l2 = lum(bg); return (Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05); }"""
async def run():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8094), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    ok = bad = 0
    def chk(name, cond, extra=""):
        nonlocal ok, bad
        ok += 1 if cond else 0; bad += 0 if cond else 1
        print(("PASS " if cond else "FAIL ") + name + ("  " + str(extra) if extra != "" else ""))
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        for width in (390, 1280):
          for lang in ("en", "ar"):
            for case in ("one", "mistake", "near", "twins"):
                ctx = await br.new_context(viewport=dict(width=width, height=844), locale="en-GB", timezone_id="Asia/Bahrain")
                errs = []
                sd = seed(lang, case)
                ms = int(dt.datetime.fromisoformat(NOW.replace("Z", "+00:00")).timestamp() * 1000)
                await ctx.add_init_script(DATE_JS % ms)
                await ctx.add_init_script("window.__SEED=" + json.dumps(sd) + ";try{localStorage.setItem('am-lang','%s');localStorage.setItem('lang','%s');}catch(e){}" % (lang, lang))
                async def route(r):
                    u = r.request.url
                    if "supabase-js" in u: return await r.fulfill(status=200, body=FAKE, content_type="application/javascript")
                    if u.startswith("http://127.0.0.1:8094"): return await r.continue_()
                    return await r.fulfill(status=204, body="")
                await ctx.route("**/*", route)
                pg = await ctx.new_page()
                pg.on("pageerror", lambda e: errs.append(str(e)))
                await pg.goto("http://127.0.0.1:8094/index.html?lang=%s#week%s" % (lang, "?open=today" if case == "notice" else ""))
                await pg.wait_for_selector("#weekGrid .wday", timeout=15000)
                await pg.wait_for_timeout(700)
                tag = "%d px [%s] %s" % (width, lang, case)
                row = '#weekGrid .wday[data-day="2026-12-24"] details.wrow'
                async def ids(): return await pg.evaluate("window.__SEED.tables.workouts.map(w=>w.id).sort()")
                await pg.eval_on_selector(row, "e => { e.open = true; }")
                rems = pg.locator(row + " .wrem .linkbtn"); n = await rems.count()
                want = {"one":1, "mistake":2, "near":2, "twins":1}[case]
                chk(tag + ": %d remove link(s) in today's row" % want, n == want, n)
                ntop = await pg.locator("#todayCard .wrem .linkbtn").count(); chk(tag + ": same in the top block", ntop == want, ntop)
                cr = await pg.evaluate(LUM, "#todayCard .wrem .linkbtn"); chk(tag + ": link contrast on the dark block", cr >= 4.5, round(cr, 2))
                k = {"one":0, "mistake":1, "near":0, "twins":0}[case]
                before = await ids()
                if case == "near":  # from the top block
                    scope = "#todayCard"
                else: scope = row
                link = pg.locator(scope + " .wrem .linkbtn").nth(k); txt = await link.text_content()
                if want > 1: chk(tag + ": the link names the short record", ("under a minute" if lang == "en" else "أقل من دقيقة") in txt, txt)
                h = await link.evaluate("e => e.getBoundingClientRect().height"); chk(tag + ": link is 44 px tall or more", h >= 44, h)
                await link.click()
                chk(tag + ": nothing goes before the confirmation", await ids() == before)
                await pg.screenshot(path=os.path.join(SHOTS, "ask_%s_%d_%s.png" % (case, width, lang)), full_page=True)
                keep = pg.locator(scope + " .wremb .btn").nth(1); await keep.click(); chk(tag + ": Keep it keeps it", await ids() == before)
                await pg.locator(scope + " .wrem .linkbtn").nth(k).click()
                await pg.locator(scope + " .wremb .btn").nth(0).click(); await pg.wait_for_timeout(900)
                left = await ids(); exp = {"one":[], "mistake":[5001], "near":[5001], "twins":[]}[case]
                chk(tag + ": the right records are gone", left == exp, left)
                await pg.screenshot(path=os.path.join(SHOTS, "after_%s_%d_%s.png" % (case, width, lang)))
                if exp:
                    await pg.eval_on_selector(row, "e => { e.open = true; }")
                    await pg.locator(row + " .wsfull").first.click(); await pg.wait_for_timeout(500)
                    r2 = pg.locator(".wsheet .wrem .linkbtn"); chk(tag + ": the full page opened from My week can remove it", await r2.count() == 1)
                    await r2.click(); await pg.locator(".wsheet .wremb .btn").nth(0).click(); await pg.wait_for_timeout(900)
                    chk(tag + ": removed from the full page, back on My week", await ids() == [] and await pg.query_selector(".wsheet") is None)
                ov = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                chk(tag + ": no sideways overflow", ov <= 1, ov)
                chk(tag + ": no script error", not errs, "; ".join(errs)[:200])
                await ctx.close()
        await br.close()
    print("\n%d passed, %d failed" % (ok, bad)); srv.shutdown()
asyncio.run(run())
