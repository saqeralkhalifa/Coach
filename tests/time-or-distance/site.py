# My week for sessions in rounds, by distance, with a stated pace, and two runs on one day. Stand-in database, nothing live is read.
import asyncio, json, sys, os, datetime as dt, http.server, threading, functools, importlib.util
from playwright.async_api import async_playwright
H = os.path.dirname(os.path.abspath(__file__)); N = os.path.join(H, "..", "notice")
sp = importlib.util.spec_from_file_location("n", os.path.join(N, "e2e.py")); src = open(os.path.join(N, "e2e.py")).read()
ns = {"__file__": os.path.join(N, "e2e.py"), "__name__": "x"}; sys.argv = [sys.argv[0]] + sys.argv[1:]
exec(compile(src.split("async def run():")[0], "e2e", "exec"), ns)
SHOTS = sys.argv[1] if len(sys.argv) > 1 else "/tmp/tod-shots"; os.makedirs(SHOTS, exist_ok=True)
T = "2026-12-24"
def st(m, z, en, ar, **k): return dict(min=m, zone=z, label_en=en, label_ar=ar, **k)
RW = [st(5,1,"Brisk walk","مشي سريع"), st(2,2,"Easy run","جري سهل",repeat=8), st(1,1,"Easy walk","مشي سهل",repeat=8), st(1,1,"Cool down","تهدئة")]
MP = [st(15,2,"Easy warm up","إحماء"), st(10,3,"Marathon pace 5:00 to 5:05 per km","إيقاع الماراثون 5:00 إلى 5:05 للكيلومتر"), st(5,1,"Jog","هرولة")]
def wk(i, t, sec, m): return dict(id=i, user_id=ns["UID"], started_at=T+"T"+t+":00Z", sport="run", duration_s=sec, distance_m=m, duplicate_of=None, device_name="Apple Watch", avg_hr=140)
CASES = {
 "rounds": ([dict(minutes=30, title_en="Run-walk", title_ar="جري ومشي", steps=RW)], []),
 "pace": ([dict(minutes=30, title_en="Marathon pace run", title_ar="جري بإيقاع الماراثون", steps=MP)], []),
 "distance": ([dict(minutes=45, distance_km=9, title_en="Easy run, 9 km", title_ar="جري خفيف، 9 كم", steps=[st(45,2,"Easy","سهل",km=9)])], []),
 "distdone": ([dict(minutes=45, distance_km=9, title_en="Easy run, 9 km", title_ar="جري خفيف، 9 كم", steps=[st(45,2,"Easy","سهل",km=9)])], [wk(1,"03:00",3600,9100)]),
 "two": ([dict(minutes=52, title_en="Run one", title_ar="جري أول", steps=[]), dict(minutes=20, title_en="Run two", title_ar="جري ثان", steps=[])], [wk(1,"01:00",3100,9000), wk(2,"04:00",1230,4000)]),
}
async def run():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8096), functools.partial(Q, directory=ns["ROOT"])); threading.Thread(target=srv.serve_forever, daemon=True).start()
    ok = bad = 0
    def chk(n, c, x=""):
        nonlocal ok, bad
        ok += bool(c); bad += not c
        if not c: print("FAIL", n, x)
    async with async_playwright() as pw:
        br = await pw.chromium.launch(args=["--no-sandbox"])
        for w in (390, 1280):
          for lang in ("en", "ar"):
            for case, (ss, ws) in CASES.items():
                ctx = await br.new_context(viewport=dict(width=w, height=900), locale="en-GB", timezone_id="Asia/Bahrain"); errs = []
                sd = ns["seed"](lang, False); base = [x for x in sd["tables"]["sessions"] if x["day"] == T][0]
                sd["tables"]["sessions"] = [x for x in sd["tables"]["sessions"] if x["day"] != T] + [dict(base, id=706 + i, **q) for i, q in enumerate(ss)]
                sd["tables"]["workouts"] = ws
                sd["tables"]["profiles"][0]["zones"] = dict(run=dict(hr=[[0,138],[139,146],[148,162],[164,167],[169,None]], pace=[[319,None],[282,319],[250,280],[223,247],[None,223]]))
                ms = int(dt.datetime.fromisoformat(ns["NOW"].replace("Z", "+00:00")).timestamp() * 1000)
                await ctx.add_init_script(ns["DATE_JS"] % ms)
                await ctx.add_init_script("window.__SEED=" + json.dumps(sd) + ";try{localStorage.setItem('am-lang','%s');localStorage.setItem('lang','%s');}catch(e){}" % (lang, lang))
                async def route(r):
                    u = r.request.url
                    if "supabase-js" in u: return await r.fulfill(status=200, body=ns["FAKE"], content_type="application/javascript")
                    if u.startswith("http://127.0.0.1:8096"): return await r.continue_()
                    return await r.fulfill(status=204, body="")
                await ctx.route("**/*", route); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
                await pg.goto("http://127.0.0.1:8096/index.html?lang=%s#week" % lang); await pg.wait_for_selector("#weekGrid .wday", timeout=15000); await pg.wait_for_timeout(700)
                top = await pg.eval_on_selector("#todayCard", "e => e.innerText.replace(/\\s+/g,' ')"); tag = "%d %s %s" % (w, lang, case); en = lang == "en"
                rows = await pg.eval_on_selector_all('#weekGrid .wday[data-day="%s"] details.wrow' % T, "els => els.map(e => e.textContent)")
                chk(tag + " no script error", not errs, errs); chk(tag + " no sideways scroll", await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"))
                if case == "rounds":
                    chk(tag + " rounds", ("8 rounds of:" if en else "٨ جولات، في كل جولة:") in top, top); chk(tag + " no 8 x", "8 ×" not in top and "٨ ×" not in top, top)
                    chk(tag + " nested", await pg.eval_on_selector_all("#todayCard ul.rounds li", "e => e.length") == 2)
                if case == "pace": chk(tag + " one pace only", ("4:10" not in top and "٤:١٠" not in top) and (("148 to 162") in top if en else "١٦٢" in top), top)
                if case == "distance": chk(tag + " km step", ("9 km · zone 2" in top or "9 km" in top.split("Easy run, 9 km")[1]) if en else "٩ كم" in top.split("جري خفيف، ٩ كم")[1], top); chk(tag + " about", ("about 45" if en else "نحو ٤٥") in top, top)
                if case == "distdone": chk(tag + " compared by distance", ("Done as planned" in rows[0] and "Planned 9 km" in rows[0] and "9.1 km" in rows[0]) if en else "٩ كم" in rows[0], rows)
                if case == "two": chk(tag + " each run with its own workout", len(rows) == 2 and all(("Done as planned" if en else "تم كما في الخطة") in r for r in rows), rows)
                if w == 390 and case != "two": await pg.locator("#todayCard").screenshot(path=os.path.join(SHOTS, "%s_%s.png" % (case, lang)))
                await ctx.close()
        await br.close()
    print("%d of %d passed" % (ok, ok + bad)); return bad
sys.exit(1 if asyncio.run(run()) else 0)
