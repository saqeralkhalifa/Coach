# The app renews its sign-in when it comes back to the front, and every page is then drawn a second time (found 2 January 2027).
# The opened session of a tapped notification must survive that. Made-up member. Nothing live is read.
import asyncio, json, os, sys, http.server, threading, functools
from playwright.async_api import async_playwright
def setup(ROOT,port):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*a): pass
    s=http.server.ThreadingHTTPServer(("127.0.0.1",port),functools.partial(Q,directory=ROOT)); threading.Thread(target=s.serve_forever,daemon=True).start()
H=os.path.dirname(os.path.abspath(__file__)); E={"__file__":H+"/e2e.py"}; exec(open(H+"/e2e.py").read().split("async def run")[0],E)
FAKE=E["FAKE"].replace('setTimeout(function(){ cb("INITIAL_SESSION", session); }, 0);','(window.__cb = window.__cb || []).push(cb); setTimeout(function(){ cb("INITIAL_SESSION", session); }, 0);')
assert "__cb" in FAKE
NOW="2026-12-24T04:55:00Z"
import datetime as dt
ms=int(dt.datetime.fromisoformat(NOW.replace("Z","+00:00")).timestamp()*1000)
STATE="""()=>{const r=document.querySelector('#weekGrid .wday[data-day="2026-12-24"] details.wrow'); const l=r&&r.querySelector('.coachline'); const tc=document.querySelector('#todayCard'); const line=l&&l.textContent.replace(/^From your coach: /,''); const vis=l?l.checkVisibility():false; const q=l?l.getBoundingClientRect():null;
 return {row_open:r&&r.open, line_visible:vis, on_screen: !!(vis&&q.top>=0&&q.bottom<=innerHeight), line_in_top_block: !!(tc&&line&&tc.checkVisibility()&&tc.textContent.includes(line)), hash:location.hash}}"""
async def main():
    setup(os.path.abspath(H+"/../.."),8097); B="http://127.0.0.1:8097"
    async with async_playwright() as pw:
        br=await pw.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
        async def mk():
            ctx=await br.new_context(viewport=dict(width=390,height=844),timezone_id="Asia/Bahrain",service_workers="block")
            await ctx.add_init_script(E["DATE_JS"]%ms); await ctx.add_init_script("window.__SEED="+json.dumps(E["seed"]("en",True)))
            async def route(r):
                u=r.request.url
                if "supabase-js" in u: return await r.fulfill(status=200,body=FAKE,content_type="application/javascript")
                if u.startswith(B): return await r.continue_()
                return await r.fulfill(status=204,body="")
            await ctx.route("**/*",route); return ctx, await ctx.new_page()
        sign="window.__cb.forEach(f=>f('SIGNED_IN',{user:window.__SEED.user}))"
        for name,url,steps in [
          ("A the December test: opens at the notification's address","#week?open=today",[]),
          ("B same, then the sign-in is renewed","#week?open=today",[sign]),
          ("C the app opens at its start address","#week",[]),
          ("D app already open, moved by the tap","#week",["location.hash='#week?open=today'"]),
          ("E same as D, then the sign-in is renewed","#week",["location.hash='#week?open=today'",sign]),
          ("F sign-in renewed while the tapped page is loading","#week",["location.hash='#week?open=today';"+sign])]:
            ctx,p=await mk(); await p.goto(f"{B}/index.html?lang=en{url}"); await p.wait_for_selector("#weekGrid .wday",timeout=15000); await p.wait_for_timeout(900)
            for s in steps: await p.evaluate("()=>{"+s+"}"); await p.wait_for_timeout(1500)
            r=await p.evaluate(STATE); good=r["on_screen"] or name[0]=="C"; print("PASS" if good else "FAIL", name, r); await ctx.close()
        await br.close()
asyncio.run(main())
