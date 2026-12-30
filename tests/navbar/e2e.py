# Page test for the Calendar item in the main bar (30 December 2026). Made-up member, stand-in database. Nothing live is read.
import asyncio, json, os, sys, re, datetime as dt, http.server, threading, functools, importlib.util
from playwright.async_api import async_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else "/tmp/navbar"; os.makedirs(SHOTS, exist_ok=True)
src = open(os.path.join(ROOT, "tests", "weeklist", "e2e.py")).read(); sys.argv = ["x", "/tmp/weeklist"]
ns = {"__file__": os.path.join(ROOT, "tests", "weeklist", "e2e.py"), "__name__": "wl"}; exec(src[:src.index("async def run")], ns)
PORT = 8097
JS = """(sel) => { const v = [...document.querySelectorAll(sel)].filter(a => a.offsetParent !== null || getComputedStyle(a).display !== 'none' && a.getClientRects().length);
  return v.map(a => { const r = a.getBoundingClientRect(); return { t:a.textContent.trim(), h:a.getAttribute('href'), l:r.left, r:r.right, w:r.width, sw:a.scrollWidth, cw:a.clientWidth, y:r.height }; }) }"""
async def run():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    tot = [0, 0]
    def chk(name, c, info=""):
        tot[0 if c else 1] += 1
        if not c: print("FAIL", name, info)
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path="/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None, args=["--no-sandbox"])
        for width in (320, 360, 390, 768, 1024, 1100, 1180, 1280, 1400, 1440, 1600):
          for lang in ("en", "ar"):
            for who in ("member", "visitor"):
                sd = ns["seed"](lang, "same")
                if who == "visitor": sd["user"] = None
                ctx = await br.new_context(viewport=dict(width=width, height=800), timezone_id="Asia/Bahrain")
                ms = int(dt.datetime.fromisoformat("2026-12-30T07:38:00+00:00").timestamp() * 1000); errs = []
                await ctx.add_init_script(ns["DATE_JS"] % ms)
                await ctx.add_init_script("window.__SEED=" + json.dumps(sd) + ";try{localStorage.setItem('am-lang','%s');localStorage.setItem('lang','%s');%s}catch(e){}" % (lang, lang, "localStorage.setItem('sb-test-auth-token','{\"access_token\":\"x\"}');" if who == "member" else ""))
                async def route(r):
                    u = r.request.url
                    if "supabase-js" in u: return await r.fulfill(status=200, body=ns["FAKE"], content_type="application/javascript")
                    if u.startswith("http://127.0.0.1:%d" % PORT): return await r.continue_()
                    return await r.fulfill(status=204, body="")
                await ctx.route("**/*", route); pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
                await pg.goto("http://127.0.0.1:%d/index.html?lang=%s%s" % (PORT, lang, "#week" if who == "member" else ""))
                if who == "member": await pg.wait_for_selector("#weekGrid .wday", timeout=15000)
                await pg.wait_for_timeout(500)
                tag = "%d [%s] %s" % (width, lang, who); want = "/calendar/" if lang == "en" else "/ar/calendar/"; word = "Calendar" if lang == "en" else "التقويم"
                bar = await pg.evaluate(JS, "#tabs .hnav a"); tabs = await pg.evaluate(JS, "#apptabs a")
                use = bar if width >= 1024 else tabs
                if width >= 1024 or who == "member":
                    c = [a for a in use if a["h"] == want]; chk(tag + ": Calendar is in the bar once", len(c) == 1 and c[0]["t"] == word, [a["t"] for a in use])
                    chk(tag + ": only this language", all(a["h"] != ("/ar/calendar/" if lang == "en" else "/calendar/") for a in use))
                    s = sorted(use, key=lambda a: a["l"]); chk(tag + ": items do not touch", all(x["r"] <= y["l"] + .5 for x, y in zip(s, s[1:])))
                    chk(tag + ": no word cut", all(a["sw"] <= a["cw"] + 1 for a in use), [(a["t"], a["sw"], a["cw"]) for a in use])
                    chk(tag + ": tall enough to tap", all(a["y"] >= 44 for a in use))
                    chk(tag + ": inside the screen", s[0]["l"] >= 0 and s[-1]["r"] <= width + .5, (s[0]["l"], s[-1]["r"]))
                if width >= 1024:
                    edge = await pg.evaluate("[document.querySelector('.pnav-r').getBoundingClientRect(), document.querySelector('.pbrand').getBoundingClientRect()].map(r => [r.left, r.right])"); s = sorted(bar, key=lambda a: a["l"])
                    lo, hi = (edge[1][1], edge[0][0]) if lang == "en" else (edge[0][1], edge[1][0])
                    chk(tag + ": clear of the logo and the buttons", s[0]["l"] >= lo and s[-1]["r"] <= hi, (lo, s[0]["l"], s[-1]["r"], hi))
                if who == "member" and width < 1024: chk(tag + ": five tabs", len(tabs) == 5, len(tabs))
                ov = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"); chk(tag + ": no sideways overflow", ov <= 1, ov)
                await pg.screenshot(path=os.path.join(SHOTS, "%s_%d_%s.png" % (who, width, lang)))
                await pg.click("#menuBtn"); await pg.wait_for_timeout(150); m = await pg.evaluate(JS, "#hpanel a")
                chk(tag + ": first in the menu", want in [a["h"] for a in m[:2]], [a["t"] for a in m[:3]])
                await pg.goto("http://127.0.0.1:%d%s" % (PORT, want)); await pg.wait_for_timeout(150)
                st = await pg.evaluate("(() => { const a = document.querySelector('.tnav .start'); return [a.textContent, a.getAttribute('href')]; })()")
                chk(tag + ": the way back", ("#week" in st[1]) == (who == "member"), st)
                ov = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"); chk(tag + ": calendar page, no overflow", ov <= 1, ov)
                chk(tag + ": no script error", not errs, errs[:2]); await ctx.close()
        await br.close()
    print("%d passed, %d failed" % tuple(tot)); srv.shutdown()
asyncio.run(run())
