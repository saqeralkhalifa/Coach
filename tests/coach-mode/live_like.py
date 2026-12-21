import asyncio
from playwright.async_api import async_playwright
from e2e import page_for, goto, check, R, ERR
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for who in ["sara@test.local","admin@test.local"]:
      for lang in ["en","ar"]:
        ctx,pg=await page_for(b,who,lang,390,844)
        for h in ["week","coach","raceplan","profile","training","connect"] + (["admin"] if "admin" in who else []):
          await goto(pg,h,2500)
          t=await pg.evaluate("document.body.innerText")
          hid=await pg.evaluate("Array.from(document.querySelectorAll(\"[data-when=coach]\")).every(a=>a.hidden)"); bad=([] if hid else ["menu entry shows"])+[x for x in ["Coach area","منطقة المدرب","My coach","Find a coach","From your coach"] if x in t]
          check(f"Live-like database ({who.split('@')[0]}, {lang}): #{h} opens with no coach mode text", not bad, bad)
        await goto(pg,"studio",1500); check(f"Live-like database ({who.split('@')[0]}, {lang}): #studio stays empty", (await pg.inner_text("#cmBody")).strip()=="")
        await ctx.close()
    ctx,pg=await page_for(b,None,"en",390,844); await goto(pg,"coaches",2000); check("Live-like database, visitor: the coach page shows its present text", "What is coming for coaches" in await pg.inner_text("#v-coaches"))
    await goto(pg,"register",2000); check("Live-like database, visitor: registration has no coach choice", not await pg.evaluate("!!document.getElementById('cmRole')"))
    await ctx.close(); await b.close()
  for k,v in ERR.items():
    v=[x for x in v if "Failed to load resource" not in x]; check("No script errors for "+k, not v, v[:3])
  print(sum(1 for r in R if r[1]),"of",len(R))
asyncio.run(main())
