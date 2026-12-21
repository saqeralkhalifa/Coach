import asyncio
from playwright.async_api import async_playwright
import harness
from e2e import page_for, goto
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for lang in ["en","ar"]:
      for w,h in [(390,844),(1280,900)]:
        tag=f"{lang}_{w}"
        ctx,pg=await page_for(b,"coach.ahmed@test.local",lang,w,h); await goto(pg,"studio",3500)
        await pg.screenshot(path=f"shots/s_{tag}_studio_list.png", full_page=True)
        await pg.locator("#v-studio .cmrow").first.locator("button").click(); await pg.wait_for_timeout(2500)
        await pg.screenshot(path=f"shots/s_{tag}_studio_week.png", full_page=True)
        ov=await pg.evaluate("document.documentElement.scrollWidth > innerWidth+1"); print(tag,"studio overflow",ov)
        small=await pg.evaluate("""Array.from(document.querySelectorAll('#v-studio button, #v-studio a.btn, #v-studio input:not([type=checkbox]), #v-studio textarea')).filter(e=>e.offsetParent).map(e=>[e.textContent.trim().slice(0,20)||e.getAttribute('aria-label'), Math.round(e.getBoundingClientRect().height)]).filter(x=>x[1]<44)""")
        print(tag,"small targets",small[:8])
        await ctx.close()
        ctx,pg=await page_for(b,"sara@test.local",lang,w,h); await goto(pg,"profile",3500)
        if w<1024:
          bar=pg.locator(".tocbtn").first
          if await bar.count(): 
            await bar.click(); await pg.wait_for_timeout(400)
            await pg.locator(".ptoc button", has_text="My coach" if lang=="en" else "مدربي").first.click(); await pg.wait_for_timeout(800)
        await pg.evaluate("document.getElementById('cmMyCoach').scrollIntoView()"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"shots/s_{tag}_mycoach.png", full_page=False)
        vis=await pg.evaluate("document.querySelector('#cmMyCoach .cmbody').innerText.length"); print(tag,"my coach visible",vis)
        await ctx.close()
        ctx,pg=await page_for(b,None,lang,w,h); await goto(pg,"coaches",2500)
        await pg.screenshot(path=f"shots/s_{tag}_join.png", full_page=True); await ctx.close()
    await b.close()
if __name__ == "__main__": asyncio.run(main())
async def more():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for lang in ["en","ar"]:
      ctx,pg=await page_for(b,"sara@test.local",lang,390,844); await goto(pg,"week",4500)
      await pg.evaluate("var x=document.querySelector('#weekGrid .cmfrom'); if(x){ var d=x.closest('details'); if(d) d.open=true; x.scrollIntoView({block:'center'}); }"); await pg.wait_for_timeout(500)
      await pg.screenshot(path=f"shots/m_{lang}_week_label.png")
      await goto(pg,"coach",4000); await pg.screenshot(path=f"shots/m_{lang}_coach_note.png")
      await ctx.close()
    await b.close()
if __name__ == "__main__": asyncio.run(more())
