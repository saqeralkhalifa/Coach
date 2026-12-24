# Page test for the 24 December 2026 change: the coach's line on a kept session, the full workout from My week,
# and a tapped notification opening today's session. Made-up member, stand-in database (fakesb.js). Nothing live is read.
import asyncio, json, sys, os, datetime as dt, http.server, threading, functools
from playwright.async_api import async_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else "/tmp/notice-shots"; os.makedirs(SHOTS, exist_ok=True)
FAKE = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fakesb.js")).read()
UID = "00000000-0000-0000-0000-0000000000aa"
NOW = "2026-12-24T04:55:00Z"
def seed(lang, watch, two=False):
    days = ["2026-12-18","2026-12-19","2026-12-20","2026-12-21","2026-12-22","2026-12-23","2026-12-24"]
    S = []
    for i, d in enumerate(days):
        if i in (1, 5): S.append(dict(id=700+i, plan_id=7, user_id=UID, day=d, sport="rest", kind="rest", intensity="rest", minutes=0, title_en="Rest", title_ar="راحة", steps=[]))
        else: S.append(dict(id=700+i, plan_id=7, user_id=UID, day=d, sport="run", kind="easy", intensity="easy", minutes=30, title_en="Easy run", title_ar="جري سهل", steps=[dict(min=30, zone=2, label_en="easy", label_ar="سهل")], purpose_en="Keeps the day before your long run short and easy so you can start it fresh.", purpose_ar="تبقي اليوم السابق لجريك الطويل قصيرا وسهلا."))
    P = [dict(id=7, user_id=UID, week_start="2026-12-18", status="approved", phase="build", week_index=7, weeks_to_race=8, is_recovery=False, is_taper=False, coach_note_en="A steady week.", coach_note_ar="أسبوع ثابت.", approved_at="2026-12-17T05:00:00Z", created_at="2026-12-17T04:00:00Z")]
    W, DN = [], []
    if watch:
        W.append(dict(id=5001, user_id=UID, started_at="2026-12-24T03:10:00Z", sport="run", duration_s=1800, distance_m=5000, duplicate_of=None, device_name="Garmin Forerunner", avg_hr=128))
        if two: W.append(dict(id=5002, user_id=UID, started_at="2026-12-24T04:10:00Z", sport="run", duration_s=900, distance_m=2400, duplicate_of=None, device_name="Garmin Forerunner", avg_hr=120))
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
            for case in ("watch", "notice", "nowatch", "two"):
                ctx = await br.new_context(viewport=dict(width=width, height=844), locale="en-GB", timezone_id="Asia/Bahrain")
                errs = []
                sd = seed(lang, case != "nowatch", case == "two")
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
                word = "From your coach" if lang == "en" else "من مدربك"
                full = "Open the full workout" if lang == "en" else "افتح التمرين كاملا"
                row = '#weekGrid .wday[data-day="2026-12-24"] details.wrow'
                rtxt = await pg.eval_on_selector(row, "e => e.textContent")
                isopen = await pg.eval_on_selector(row, "e => e.open")
                nbtn = await pg.eval_on_selector_all(row + " .wsfull", "els => els.length")
                top = await pg.eval_on_selector("#todayCard", "e => e.hidden ? '' : e.textContent") if await pg.query_selector("#todayCard") else ""
                if case == "nowatch":
                    chk(tag + ": a session not done shows no coach line and no workout button", word not in rtxt and nbtn == 0 and word not in top)
                else:
                    chk(tag + ": today's row holds the coach's line", word in rtxt, rtxt[-160:] if word not in rtxt else "")
                    chk(tag + ": today's row offers %d full workout button(s)" % (2 if case == "two" else 1), nbtn == (2 if case == "two" else 1) and full in rtxt, nbtn)
                    old = await pg.eval_on_selector_all('#weekGrid .wday[data-day="2026-12-22"] details.wrow .wsfull', "els => els.length")
                    chk(tag + ": a past session with no workout has no button", old == 0)
                    if top:
                        chk(tag + ": the top block for today holds the line and the button", word in top and full in top)
                        cr = await pg.evaluate(LUM, "#todayCard .wsfull")
                        chk(tag + ": the button on the dark block has contrast of 4.5 or more", cr is not None and cr >= 4.5, round(cr, 2) if cr else cr)
                    else: chk(tag + ": top block present", False)
                if case == "notice":
                    chk(tag + ": the notification link opens today's row", isopen is True)
                    h = await pg.evaluate("location.hash"); chk(tag + ": the address is back to #week", h == "#week", h)
                    inview = await pg.eval_on_selector(row, "e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; }")
                    chk(tag + ": today's row is on the screen", inview)
                    await pg.screenshot(path=os.path.join(SHOTS, "notice_%d_%s.png" % (width, lang)))
                elif case == "watch":
                    chk(tag + ": without the notification link the row stays closed", isopen is False)
                    # a message from the service worker moves an open page
                    await pg.evaluate("navigator.serviceWorker && navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {data:{amOpen:'https://arabianmethod.com/#week?open=today'}}))")
                    await pg.wait_for_timeout(900)
                    chk(tag + ": a message from the service worker opens today's row", await pg.eval_on_selector(row, "e => e.open") is True)
                    await pg.locator(row + " .wsfull").first.click(); await pg.wait_for_timeout(500)
                    sheet = await pg.query_selector(".wsheet")
                    chk(tag + ": the button opens the workout page", sheet is not None)
                    if sheet: await pg.screenshot(path=os.path.join(SHOTS, "sheet_%d_%s.png" % (width, lang)))
                    await pg.go_back(); await pg.wait_for_timeout(300)
                    chk(tag + ": Back returns to My week", await pg.query_selector(".wsheet") is None and (await pg.evaluate("location.hash")).startswith("#week"))
                ov = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                chk(tag + ": no sideways overflow", ov <= 1, ov)
                chk(tag + ": no script error", not errs, "; ".join(errs)[:200])
                if case == "two": await pg.screenshot(path=os.path.join(SHOTS, "two_%d_%s.png" % (width, lang)), full_page=True)
                await ctx.close()
        await br.close()
    print("\n%d passed, %d failed" % (ok, bad)); srv.shutdown()
asyncio.run(run())
