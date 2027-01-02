# The whole text of a notification shows in the app (2 January 2027). The real sw.js runs in Chrome, a push is delivered to it, and the
# tap is a notificationclick event. Made-up member (fakesb.js). Nothing live is read.
import asyncio, json, os, sys, http.server, threading, functools, importlib.util
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(H,"..","..")); SH=sys.argv[1] if len(sys.argv)>1 else "/tmp/notice-text"; os.makedirs(SH,exist_ok=True)
src=open(H+"/e2e.py").read().split("async def run")[0]; E={"__file__":H+"/e2e.py"}; exec(src,E)
FULL="That work now becomes fitness while you rest and sleep tonight. Loosen the legs after Friday's two runs without adding any running stress. LAST WORDS."
ok=n=0
def chk(a,c,x=""):
    global ok,n; n+=1; ok+=bool(c); print(("PASS " if c else "FAIL ")+a,"" if c else x)
async def main():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*a): pass
    s=http.server.ThreadingHTTPServer(("127.0.0.1",8096),functools.partial(Q,directory=ROOT)); threading.Thread(target=s.serve_forever,daemon=True).start(); B="http://127.0.0.1:8096"
    async with async_playwright() as pw:
        br=await pw.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
        for w,lang in ((390,"en"),(390,"ar"),(1280,"en")):
            tag=f"{w} {lang}"; ctx=await br.new_context(viewport=dict(width=w,height=844),locale="en-GB",timezone_id="Asia/Bahrain"); await ctx.grant_permissions(["notifications"],origin=B)
            await ctx.add_init_script("window.__SEED="+json.dumps(E["seed"](lang,True))+";try{localStorage.setItem('am-lang','%s');localStorage.setItem('lang','%s')}catch(e){}"%(lang,lang))
            async def route(r):
                u=r.request.url
                if "supabase-js" in u: return await r.fulfill(status=200,body=E["FAKE"].replace('setTimeout(function(){ cb("INITIAL_SESSION", session); }, 0);','(window.__cb = window.__cb || []).push(cb); setTimeout(function(){ cb("INITIAL_SESSION", session); }, 0);'),content_type="application/javascript")
                if u.startswith(B): return await r.continue_()
                return await r.fulfill(status=204,body="")
            await ctx.route("**/*",route); errs=[]
            async def page(h="#week"):
                p=await ctx.new_page(); p.on("pageerror",lambda e:errs.append(str(e))); await p.goto(f"{B}/index.html?lang={lang}{h}"); return p
            p=await page(); await p.evaluate("navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).then(()=>1)")
            sw=ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event("serviceworker")
            push=lambda url,body=FULL: sw.evaluate("""async ([u,b])=>{let w; const e=new PushEvent('push',{data:JSON.stringify({title:'A message from your coach',body:b,url:u})}); const ps=[]; e.waitUntil=x=>ps.push(x); self.dispatchEvent(e); await Promise.all(ps)}""",[url,body])
            async def tap(): await sw.evaluate("""async ()=>{const l=await self.registration.getNotifications(); const e=new NotificationEvent('notificationclick',{notification:l[l.length-1]}); const ps=[]; e.waitUntil=x=>ps.push(x.catch(()=>{})); self.dispatchEvent(e); await Promise.all(ps)}""")
            await p.wait_for_timeout(1500); await push("https://arabianmethod.com/#week"); await tap()
            try: await p.wait_for_selector("#noticeBox",timeout=6000); tx=await p.inner_text("#noticeBox")
            except Exception as x: tx=str(x)[:80]
            chk(tag+" a tap with the app open shows the whole text",FULL in tx,tx); await p.screenshot(path=f"{SH}/{w}-{lang}.png")
            vis=await p.evaluate("(()=>{const b=document.querySelector('#noticeBox');if(!b)return 0;const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>60&&Math.abs(r.left+r.right-innerWidth)<20&&r.bottom<=innerHeight})()"); chk(tag+" the box is fully on the screen",vis)
            await p.evaluate("()=>{window.__cb.forEach(f=>f('SIGNED_IN',{}))}"); await p.wait_for_timeout(1200); chk(tag+" the box stays when the sign-in is renewed",await p.locator("#noticeBox").is_visible()); await p.click("#noticeBox button"); await p.wait_for_timeout(4500); chk(tag+" it closes and does not return",await p.locator("#noticeBox").count()==0)
            await p.close()
            # the phone opens the app at its start address, without the address of the notification
            await push("https://arabianmethod.com/#week"); await tap(); p=await page("#week")
            try: await p.wait_for_selector("#noticeBox",timeout=8000); g=FULL in await p.inner_text("#noticeBox")
            except Exception: g=False
            chk(tag+" a cold start at the start address shows it",g); await p.close()
            await push("https://arabianmethod.com/#week"); p=await page("#coach")
            try: await p.wait_for_selector("#noticeBox",timeout=8000); g=True
            except Exception: g=False
            chk(tag+" opened without a tap, it shows once",g); await p.close(); p=await page(); await p.wait_for_timeout(4500); chk(tag+" and only once",await p.locator("#noticeBox").count()==0); await p.close()
            await push("https://arabianmethod.com/#coach","Chat text"); p=await page(); await p.wait_for_timeout(4500); chk(tag+" a coach message that was not tapped stays in the chat",await p.locator("#noticeBox").count()==0)
            await tap(); await p.wait_for_timeout(2500); chk(tag+" a tapped coach message shows",await p.locator("#noticeBox").count()==1); chk(tag+" no script errors",not errs,errs); await ctx.close()
        await br.close()
    print(f"{ok} of {n}")
asyncio.run(main())
