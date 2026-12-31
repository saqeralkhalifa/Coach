# Page test for step T5 (31 December 2026): the check-in card on My week, filled in from the watch, the safety boxes behind
# "Something is wrong", the clearance form only while paused for health, and the Watch and devices page.
# Made-up members, stand-in database (tests/notice/fakesb.js). Nothing live is read.
import asyncio, json, sys, os, datetime as dt, http.server, threading, functools
from playwright.async_api import async_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else "/tmp/t5shots"; os.makedirs(SHOTS, exist_ok=True)
FAKE = open(os.path.join(ROOT, "tests", "notice", "fakesb.js")).read()
UID = "00000000-0000-0000-0000-0000000000aa"; NOW = "2026-12-31T05:30:00Z"; TODAY = "2026-12-31"
# The stand-in for the database trigger on_checkin: a safety box pauses the plan.
AFTER = """window.__AFTER = function(t, r, tables){ if(t !== 'checkins' || r.source !== 'checkin') return;
  var reason = r.warning_symptom ? 'warning_symptom' : r.pain ? 'pain' : (r.ill || r.fever) ? 'illness' : null;
  if(reason){ var p = tables.profiles[0]; p.status = 'paused'; p.pause_reason = reason; } };"""
def seed(lang, case):
    S = [dict(id=800+i, plan_id=9, user_id=UID, day=d, sport=sp, kind="easy", intensity="rest" if sp == "rest" else "easy", minutes=m, title_en=t, title_ar=t, steps=[], purpose_en="Easy aerobic work.", purpose_ar="عمل هوائي سهل.")
         for i, (d, sp, t, m) in enumerate([("2026-12-25","run","Long easy run",90),("2026-12-27","bike","Easy ride",60),("2026-12-29","run","Easy run",40),("2026-12-31","run","Short easy run",30)])]
    P = [dict(id=9, user_id=UID, status="approved", phase="build", week_start="2026-12-25", week_index=4, weeks_to_race=6, is_recovery=False, is_taper=False, coach_note_en="A steady week.", coach_note_ar="أسبوع ثابت.", approved_at="2026-12-24T05:00:00Z", created_at="2026-12-24T04:00:00Z")]
    prof = dict(user_id=UID, full_name="Test Member", status="active", lang=lang, country="Bahrain", birth_year=1980, race_distance="marathon", race_name="Test Marathon", race_date="2027-02-12", years_training="3to5", weekly_hours=7,
                train_days=["Sun","Tue","Thu","Fri"], swim_days=[], long_day="Fri", progress_marks=True, first_plan_approved=True, paid_until="2099-12-31", other_races=[], founding_no=7, training_method="am",
                intervals_connected_at="2026-12-01T00:00:00Z" if case in ("device", "nodata") else None)
    if case == "paused": prof.update(status="paused", pause_reason="illness")
    ck = []
    if case == "device": ck.append(dict(id=1, user_id=UID, day=TODAY, source="intervals", sleep_hours=7.3, resting_hr=40, device_sleep_hours=7.3, device_resting_hr=40, feel=None, pain=False, ill=False, fever=False, warning_symptom=False))
    return dict(user=dict(id=UID, email="member@example.invalid", email_confirmed_at="2026-11-01T00:00:00Z", user_metadata={}, app_metadata={}),
                tables=dict(profiles=[prof], plans=P, sessions=S, workouts=[], session_done=[], checkins=ck, consents=[dict(user_id=UID, kind="terms", version="2099-01-01", given_at="2026-12-01T00:00:00Z")],
                            feature_flags=[dict(name=x, enabled=True) for x in ("g1","g2","g3")], admins=[]), rpc={})
DATE_JS = "(function(){var R=Date,N=%d;function F(){if(arguments.length===0)return new R(N);return new (Function.prototype.bind.apply(R,[null].concat([].slice.call(arguments))))();}F.prototype=R.prototype;F.now=function(){return N};F.parse=R.parse;F.UTC=R.UTC;window.Date=F;})();"
async def run():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8096), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    tot = [0, 0]
    def chk(name, c, info=""):
        tot[0 if c else 1] += 1
        if not c: print("FAIL", name, info)
    async with async_playwright() as pw:
        br = await pw.chromium.launch(args=["--no-sandbox"])
        for width in (390, 1280):
          for lang in ("en", "ar"):
            for case in ("device", "nodata", "nowatch", "paused", "pain"):
                ctx = await br.new_context(viewport=dict(width=width, height=900), locale="en-GB", timezone_id="Asia/Bahrain", device_scale_factor=1)
                errs = []; ms = int(dt.datetime.fromisoformat(NOW.replace("Z", "+00:00")).timestamp() * 1000)
                await ctx.add_init_script(DATE_JS % ms)
                await ctx.add_init_script("window.__SEED=" + json.dumps(seed(lang, "device" if case == "pain" else case)) + ";" + AFTER + "try{localStorage.setItem('am-lang','%s');localStorage.setItem('lang','%s');}catch(e){}" % (lang, lang))
                async def route(r):
                    u = r.request.url
                    if "supabase-js" in u: return await r.fulfill(status=200, body=FAKE, content_type="application/javascript")
                    if u.startswith("http://127.0.0.1:8096"): return await r.continue_()
                    return await r.fulfill(status=204, body="")
                await ctx.route("**/*", route); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
                await pg.goto("http://127.0.0.1:8096/index.html?lang=%s#week" % lang)
                await pg.wait_for_timeout(2500)
                tag = "%d px [%s] %s" % (width, lang, case)
                vis = lambda sel: pg.evaluate("s => { const e = document.querySelector(s); return !!e && !e.hidden && !!(e.offsetWidth || e.offsetHeight); }", sel)
                rows = lambda: pg.evaluate("() => window.__SEED.tables.checkins.filter(r => r.source === 'checkin')")
                chk(tag + ": no Not feeling 100% button or panel", not await pg.evaluate("() => !!document.getElementById('unwellBox') || !!document.getElementById('unwellPanel')"))
                if case == "paused":
                    chk(tag + ": check-in card hidden while paused", not await vis("#ckCard"))
                    chk(tag + ": clearance form on My week while paused", await vis("#clearCard"))
                else:
                    chk(tag + ": clearance form hidden while active", not await vis("#clearCard"))
                    chk(tag + ": check-in card shows", await vis("#ckCard"))
                    box = await pg.evaluate("() => { const c = document.getElementById('ckCard').getBoundingClientRect(), s = document.getElementById('noteSlot').getBoundingClientRect(), w = document.getElementById('weekGrid').getBoundingClientRect(); return [c.top, s.top, w.top]; }")
                    chk(tag + ": card sits above the notice slot and the week", box[0] < box[2], box)
                    chk(tag + ": safety boxes start hidden", not await vis("#c-pain"))
                    chk(tag + ": four feel choices", await pg.locator("#ckFeel button").count() == 4)
                    await pg.screenshot(path=os.path.join(SHOTS, "%s_%d_%s.png" % (case, width, lang)), full_page=False)
                if case in ("device", "pain"):
                    chk(tag + ": sleep filled from the watch", await pg.input_value("#c-sleep") == "7.3")
                    chk(tag + ": resting HR filled from the watch", await pg.input_value("#c-rhr") == "40")
                    src = await pg.text_content("#ckSrcS"); chk(tag + ": says from your watch", src.strip() in ("from your watch", "من ساعتك"), src)
                if case == "device":
                    await pg.click("#ckFeel button[data-feel=fresh]")
                    await pg.fill("#c-sleep", "6.5"); src = await pg.text_content("#ckSrcS")
                    chk(tag + ": an edited value says your own value", src.strip() in ("your own value", "قيمتك أنت"), src)
                    await pg.click("#ciForm button[type=submit]"); await pg.wait_for_timeout(1200)
                    r = await rows(); chk(tag + ": one check-in row", len(r) == 1, r)
                    chk(tag + ": the hand sleep is saved, the unchanged HR is left to the watch", r and r[0]["sleep_hours"] == 6.5 and r[0]["resting_hr"] is None and r[0]["feel"] == "fresh", r)
                    chk(tag + ": summary shows after sending", await vis("#ckSum") and not await vis("#ciForm"))
                    sm = await pg.text_content("#ckSum"); chk(tag + ": summary reads the hand sleep and the watch HR", ("6 h 30" in sm and "40" in sm) if lang == "en" else ("٤٠" in sm and "ساعات" in sm), sm)
                    await pg.screenshot(path=os.path.join(SHOTS, "sent_%d_%s.png" % (width, lang)))
                    await pg.click("#ckEdit"); await pg.wait_for_timeout(500)
                    chk(tag + ": Change reopens with the hand value", await pg.input_value("#c-sleep") == "6.5" and await pg.input_value("#c-rhr") == "40")
                    await pg.fill("#c-sleep", "7.3"); await pg.click("#ciForm button[type=submit]"); await pg.wait_for_timeout(1000)
                    r = await rows(); chk(tag + ": back to the watch value sends it empty, no second row", len(r) == 1 and r[0]["sleep_hours"] is None, r)
                if case == "nodata":
                    chk(tag + ": fields empty without data", await pg.input_value("#c-sleep") == "")
                    await pg.click("#ckFeel button[data-feel=normal]"); await pg.click("#ciForm button[type=submit]"); await pg.wait_for_timeout(1000)
                    r = await rows(); chk(tag + ": a connected member may send only how they feel", len(r) == 1 and r[0]["sleep_hours"] is None and r[0]["feel"] == "normal", r)
                if case == "nowatch":
                    await pg.click("#ciForm button[type=submit]"); e1 = await pg.text_content("#ciErr")
                    chk(tag + ": asks how you feel first", bool(e1.strip()))
                    await pg.click("#ckFeel button[data-feel=tired]"); await pg.click("#ciForm button[type=submit]"); await pg.wait_for_timeout(400)
                    chk(tag + ": without a watch sleep is asked for", bool((await pg.text_content("#ciErr")).strip()) and not await rows())
                    await pg.fill("#c-sleep", "7"); await pg.click("#ciForm button[type=submit]"); await pg.wait_for_timeout(1000)
                    r = await rows(); chk(tag + ": typed sleep saved", len(r) == 1 and r[0]["sleep_hours"] == 7, r)
                if case == "pain":
                    await pg.click("#ckWrong"); chk(tag + ": Something is wrong opens the boxes", await vis("#c-pain") and await vis("[data-unwell=tired]"))
                    await pg.click("#ckFeel button[data-feel=tired]"); await pg.check("#c-pain"); await pg.click("#ciForm button[type=submit]"); await pg.wait_for_timeout(1800)
                    r = await rows(); chk(tag + ": pain box saved", len(r) == 1 and r[0]["pain"] is True, r)
                    st = await pg.evaluate("() => window.__SEED.tables.profiles[0].status"); chk(tag + ": plan paused", st == "paused")
                    chk(tag + ": paused message in view", await vis("#ciPaused"))
                    chk(tag + ": clearance form now shows", await vis("#clearCard"))
                    await pg.screenshot(path=os.path.join(SHOTS, "pain_after_%d_%s.png" % (width, lang)), full_page=True)
                ov = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"); chk(tag + ": no sideways overflow", ov <= 1, ov)
                # the Watch and devices page holds only the setup
                if case == "device":
                    await pg.goto("http://127.0.0.1:8096/index.html?lang=%s#connect" % lang); await pg.wait_for_timeout(1500)
                    chk(tag + ": Watch and devices page has no check-in form", await pg.evaluate("() => !document.querySelector('#v-connect #ciForm') && !document.querySelector('#v-connect #clearCard')"))
                    ey = await pg.evaluate("() => document.querySelector('#v-connect .eyebrow').textContent")
                    chk(tag + ": page is called Watch and devices", ey in ("Watch and devices", "الساعة والأجهزة"), ey)
                    await pg.screenshot(path=os.path.join(SHOTS, "connect_%d_%s.png" % (width, lang)))
                    ov = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"); chk(tag + ": connect page no sideways overflow", ov <= 1, ov)
                chk(tag + ": no script error", not errs, "; ".join(errs)[:300])
                await ctx.close()
        await br.close()
    print("\n%d passed, %d failed" % tuple(tot)); srv.shutdown()
asyncio.run(run())
