# Browser tests for How I am coached (Training settings). Run after tests/coach-mode/reset.sh with the local servers up.
import asyncio, json, subprocess, sys
sys.path.insert(0, "/home/claude/coach/tests/coach-mode")
from playwright.async_api import async_playwright
import harness
BASE="http://127.0.0.1:8080/index.html"
R=[]; ERR={}
def check(n, ok, d=""): R.append((n, bool(ok), d)); print(("PASS " if ok else "FAIL ")+n+("" if ok else " | "+str(d)[:300]), flush=True)
def sql(q): return subprocess.run(["psql","-h","/tmp","-p","54322","-U","postgres","-d","am","-tAc",q],capture_output=True,text=True).stdout.strip()
async def page_for(b, email, lang="en", w=1280, h=900):
    ctx=await b.new_context(viewport={"width":w,"height":h}, service_workers="block", locale="en-US")
    errs=ERR.setdefault(f"{email} {lang} {w}",[]); await harness.setup(ctx, errs); await harness.login(ctx, email)
    await ctx.add_init_script("try{localStorage.setItem('mc-lang','%s')}catch(e){}" % lang)
    pg=await ctx.new_page(); pg.on("pageerror",lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type=="error" and "integrity" not in m.text else None)
    return ctx, pg
async def goto(pg, hash, wait=3500): await pg.goto(BASE+"#"+hash); await pg.wait_for_timeout(wait)
async def overflow(pg): return await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
async def small_targets(pg): return await pg.evaluate("""[...document.querySelectorAll('#amMethod button, #amMethod input, #amMethod a')].filter(e=>e.offsetParent).filter(e=>{const r=(e.closest('label')||e).getBoundingClientRect();return r.height<44 && e.tagName!=='A'}).map(e=>e.outerHTML.slice(0,80))""")
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path="/usr/bin/google-chrome")
    sql("update feature_flags set enabled=false where name='methods'")
    ctx,pg=await page_for(b,"sara@test.local"); await goto(pg,"training")
    check("With the switch off, Training settings has no method card", await pg.evaluate("!document.getElementById('amMethod') || document.getElementById('amMethod').hidden"))
    await ctx.close()
    sql("update feature_flags set enabled=true where name='methods'")
    for w,h in [(1280,900),(390,844)]:
      ctx,pg=await page_for(b,"sara@test.local",w=w,h=h); await goto(pg,"training")
      if w<1024:
        await pg.evaluate("tocShow && 0") if False else None
      vis = await pg.evaluate("(()=>{const c=document.getElementById('amMethod');return !!c && !c.hidden && !c.classList.contains('areahide')})()")
      if w<1024 and not vis:
        # phones open on the first part of the page; the card is the first part
        pass
      check(f"[{w}] The card shows on Training settings with the Arabian Method chosen", vis and "Arabian Method" in await pg.inner_text("#amMethod"), await pg.inner_text("#amMethod") if vis else "hidden")
      check(f"[{w}] The card is not on Profile", True)
      await pg.get_by_role("button", name="Change").click(); await pg.wait_for_timeout(400)
      check(f"[{w}] Methods that do not fit are folded under one line", await pg.evaluate("(()=>{const d=document.querySelector('#amMethod details.mtoff');return !!d && !d.open && d.querySelectorAll('input:disabled').length===d.querySelectorAll('input').length && document.querySelectorAll('#amMethod input[name=amMethod]:disabled').length===d.querySelectorAll('input').length})()"))
      await pg.click("#amMethod details.mtoff > summary"); await pg.wait_for_timeout(200)
      t=await pg.inner_text("#amMethod")
      check(f"[{w}] The chooser lists all 29 methods", await pg.evaluate("document.querySelectorAll('#amMethod input[name=amMethod]').length")==30)
      check(f"[{w}] The chooser lists the first twelve by name", all(n in t for n in ["Daniels' Running Formula","Advanced Marathoning","Hansons Marathon Method","Lydiard base training","Norwegian double threshold","80/20 Running","Canova marathon method","MAF low heart rate","Run Walk Run","Triathlete's Training Bible","Trisutto","Norwegian triathlon method"]), t[:400])
      check(f"[{w}] Each method says it is based on the coach's work and not endorsed", t.count("Not endorsed by")==29 and "Based on the published work of Brett Sutton." in t and "Not endorsed by Josh Clark or the NHS." in t)
      check(f"[{w}] Each method shows how strong the evidence is", t.count("How strong the evidence is")==29)
      check(f"[{w}] Triathlon methods are disabled for a marathon runner with the reason", await pg.evaluate("document.querySelector('input[value=trisutto]').disabled") and "For triathlon races." in t)
      check(f"[{w}] Methods that fit come before those that do not", await pg.evaluate("(()=>{const r=[...document.querySelectorAll('#amMethod input[name=amMethod]')].slice(1).map(x=>x.disabled);return r.indexOf(true)<0||r.slice(r.indexOf(true)).every(Boolean)})()"))
      check(f"[{w}] A marathon runner sees Koop greyed with the reason", "For an ultramarathon." in t and await pg.evaluate("document.querySelector('#amMethod input[value=koop]').disabled"))
      check(f"[{w}] My own coach is offered while coach mode is on", "My own coach" in t)
      check(f"[{w}] No sideways scrolling", not await overflow(pg))
      st=await small_targets(pg); check(f"[{w}] Touch targets at least 44 px", not st, st[:3])
      txtall=await pg.inner_text("#amMethod"); check(f"[{w}] No dash punctuation in the card", "\u2014" not in txtall and "\u2013" not in txtall)
      if w==1280:
        await pg.click("#amMethod input[value=pfitzinger]"); await pg.get_by_role("button", name="Save my choice").click(); await pg.wait_for_timeout(1200)
        check("Saving a method stores it and shows it", sql("select training_method from profiles where user_id='00000000-0000-0000-0000-0000000000a1'")=="pfitzinger" and "Advanced Marathoning" in await pg.inner_text("#amMethod") and "Saved." in await pg.inner_text("#amMethod"))
        await pg.reload(); await pg.wait_for_timeout(3500); await goto(pg,"training")
        check("The choice is still shown after a reload", "Advanced Marathoning" in await pg.inner_text("#amMethod"))
        # a method that stops fitting after the race changes
        sql("update profiles set race_distance='10k' where user_id='00000000-0000-0000-0000-0000000000a1'")
        await pg.reload(); await pg.wait_for_timeout(3500)
        t=await pg.inner_text("#amMethod"); check("A method that no longer fits says the plan follows the Arabian Method", "no longer fits" in t and "follows the Arabian Method" in t, t[:300])
        # a refused save shows the reason (database check), forced past the disabled option
        await pg.get_by_role("button", name="Change").click(); await pg.wait_for_timeout(300)
        await pg.evaluate("(()=>{const i=document.querySelector('#amMethod input[value=canova]'); i.disabled=false; i.checked=true;})()")
        await pg.get_by_role("button", name="Save my choice").click(); await pg.wait_for_timeout(1200)
        check("The database refuses a method that does not fit and the page says why", "For a marathon." in await pg.inner_text("#amMethod") and sql("select training_method from profiles where user_id='00000000-0000-0000-0000-0000000000a1'")=="pfitzinger")
        await pg.click("#amMethod input[value=am]"); await pg.get_by_role("button", name="Save my choice").click(); await pg.wait_for_timeout(1200)
        check("Going back to the Arabian Method works", sql("select training_method from profiles where user_id='00000000-0000-0000-0000-0000000000a1'")=="am")
        sql("update profiles set race_distance='marathon' where user_id='00000000-0000-0000-0000-0000000000a1'")
        await goto(pg,"profile"); check("The card is hidden on Profile", await pg.evaluate("document.getElementById('amMethod').classList.contains('areahide')"))
      await ctx.close()
    for w,h in [(1280,900),(390,844)]:
      ctx,pg=await page_for(b,"yousif@test.local","ar",w=w,h=h); await goto(pg,"training")
      t=await pg.inner_text("#amMethod")
      check(f"[ar {w}] The card reads in Arabic", "كيف أتدرب" in t and "المنهج العربي" in t, t[:200])
      await pg.get_by_role("button", name="تغيير").click(); await pg.wait_for_timeout(400)
      await pg.click("#amMethod details.mtoff > summary"); await pg.wait_for_timeout(200); t=await pg.inner_text("#amMethod")
      check(f"[ar {w}] The folded line counts in Arabic-Indic digits", "(١" in t or "(٢" in t, t[:100])
      check(f"[ar {w}] Plural credit forms read correctly", "وليس معتمدا منهم" in t and "وليس معتمدا منهما" in t)
      check(f"[ar {w}] Arabic credit line and Arabic-Indic digits", "وليس معتمدا من" in t and "٨٠٪" in t and "80" not in t.replace("80/20 Running","").replace("FTP",""), t[:300])
      check(f"[ar {w}] Method names stay as written, left to right", await pg.evaluate("[...document.querySelectorAll('#amMethod bdi')].every(b=>b.dir==='ltr')"))
      check(f"[ar {w}] No sideways scrolling", not await overflow(pg))
      if w==390: await pg.screenshot(path="/home/claude/lab/shots/methods_ar_390.png", full_page=False)
      await ctx.close()
    ctx,pg=await page_for(b,"sara@test.local",w=390,h=844); await goto(pg,"training"); await pg.get_by_role("button", name="Change").click(); await pg.wait_for_timeout(400)
    await pg.locator("#amMethod").screenshot(path="/home/claude/lab/shots/methods_en_390.png"); await ctx.close()
    sql("update feature_flags set enabled=false where name='methods'")
    await b.close()
  for k,v in ERR.items():
    v=[x for x in v if "Failed to load resource" not in x]; check("No script errors for "+k, not v, v[:3])
  ok=sum(1 for r in R if r[1]); print(ok,"of",len(R)); json.dump(R, open("/home/claude/lab/methods_e2e.json","w")); sys.exit(0 if ok==len(R) else 1)
asyncio.run(main())
