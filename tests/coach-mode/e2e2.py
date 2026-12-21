# Browser test for coach mode part 2 (21 December 2026). Run after reset.sh and dbtest-free setup below.
import asyncio, json, subprocess
from playwright.async_api import async_playwright
import harness
BASE="http://127.0.0.1:8080/index.html"
R=[]; ERR={}
CA='00000000-0000-0000-0000-0000000000c1'; SARA='00000000-0000-0000-0000-0000000000a1'; YOU='00000000-0000-0000-0000-0000000000a2'; ADMIN='00000000-0000-0000-0000-00000000000a'
def check(n, ok, d=""): R.append((n, bool(ok), d)); print(("PASS " if ok else "FAIL ")+n+("" if ok else " | "+str(d)[:300]), flush=True)
def sql(q, who=None):
    pre = "" if who is None else f"set role authenticated; set request.jwt.claims = '{json.dumps({'sub':who,'role':'authenticated'})}';"
    return subprocess.run(["psql","-h","/tmp","-p","54322","-U","postgres","-d","am","-tAqc",pre+q],capture_output=True,text=True).stdout.strip()
AI={"calls":[]}
async def page_for(b, email, lang="en", w=1280, h=900):
    ctx=await b.new_context(viewport={"width":w,"height":h}, service_workers="block", locale="en-US")
    errs=ERR.setdefault(f"{email} {lang} {w}",[]); await harness.setup(ctx, errs)
    async def ai(route):
        body=json.loads(route.request.post_data or "{}"); AI["calls"].append(body)
        k=body.get("kind")
        out={"method":{"lines":["Long run on Friday","Two quality sessions a week, never on back to back days"]},
             "history":{"summary":"Weeks of 60 to 80 km from February to April 2026, longest run 32 km, marathon in 3:24."},
             "draft":{"draft":"Hi Sara, great week. Keep Saturday easy before the long run.","lang":"en"}}.get(k,{"error":"bad_request"})
        await route.fulfill(status=200, body=json.dumps(out), content_type="application/json")
    await ctx.route("**/functions/v1/coach-ai", ai)
    if email: await harness.login(ctx, email)
    await ctx.add_init_script("try{localStorage.setItem('mc-lang','%s')}catch(e){}" % lang)
    pg=await ctx.new_page()
    pg.on("pageerror",lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type=="error" and "integrity" not in m.text and "posthog" not in m.text and "Failed to load resource" not in m.text else None)
    return ctx, pg
async def goto(pg, hash, wait=2500, q=""):
    await pg.goto(BASE+q+"#"+hash); await pg.wait_for_timeout(wait)
async def tab(pg, name):
    await pg.locator("#v-studio .cmtabs button", has_text=name).first.click(); await pg.wait_for_timeout(1300)
async def main():
  # set up: one checked coach with Sara (zones) and Yousif (Arabic) linked
  sql("""select coach_apply('{"display_name":"Ahmed Al Mahmood","qualification":"World Triathlon Level 2","terms_version":"t","contract_version":"coach-agreement-2026-12-21","contract_name":"Test Coach Name"}')""",CA)
  sql(f"select admin_coach_decide('{CA}', true)",ADMIN)
  code=sql("select coach_invite_code()",CA)
  sql(f"select coach_invite_accept('{code}','c')",SARA); sql(f"select coach_invite_accept('{code}','c')",YOU)
  sql(f"""update profiles set zones='{{"run":{{"hr":[[0,138],[139,146],[148,162],[164,167],[169,null]],"lthr":164}}}}'::jsonb where user_id='{SARA}'""")
  sql("insert into ramadan_dates(country,hijri_year,starts,ends) values ('Other',1448,'2027-02-08','2027-03-08') on conflict do nothing")
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for lang,w in (("en",1280),("ar",390)):
      ctx,pg=await page_for(b,"coach.ahmed@test.local",lang,w)
      await goto(pg,"studio",3500)
      t=await pg.inner_text("#v-studio .cmtabs")
      names=["Athletes","Insights","Group session","Your method","Invite and requests","Profile and pricing"] if lang=="en" else ["الرياضيون","الرؤى","حصة جماعية","منهجك","الدعوات والطلبات","الملف والسعر"]
      check(f"[{lang} {w}] The coach area has the six tabs and no Coming next list", all(n in t for n in names) and "Coming next" not in t and "القادم" not in t, t)
      ov=await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
      check(f"[{lang} {w}] No sideways overflow", not ov)
      await ctx.close()
    ctx,pg=await page_for(b,"coach.ahmed@test.local")
    await goto(pg,"studio",3500)
    # records download
    await tab(pg,"Profile and pricing"); await pg.wait_for_timeout(500)
    async with pg.expect_download() as dl:
        await pg.get_by_role("button", name="Download my coaching records").click()
    d=await dl.value; import json as _j; data=_j.loads(open(await d.path()).read())
    async with pg.context.expect_page() as np:
        await pg.get_by_role("button", name="Download my signed protection agreement").click()
    w=await np.value; await w.wait_for_load_state(); wt=await w.inner_text("body")
    check("The signed agreement opens with both languages and the coach's signature", "Coach Data and Coaching Method Protection Agreement" in wt and "اتفاقية حماية بيانات المدرب" in wt and "Test Coach Name" in wt and "Dr. Saqer bin Salman AlKhalifa" in wt, wt[:200])
    await w.close()
    check("Profile and pricing downloads the coach's records as a file", d.suggested_filename.startswith("arabianmethod-coach-records-") and data["coach"]["display_name"]=="Ahmed Al Mahmood" and "athletes" in data, d.suggested_filename)
    # insights
    await tab(pg,"Insights"); t=await pg.inner_text("#cmBody")
    check("Insights list both athletes with last 7 days and last 4 weeks", "Sara" in t and "Yousif" in t and "Last 7 days" in t and "Last 4 weeks" in t, t[:300])
    check("Insights name who may need a word and offer the Friday brief", "Who may need a word" in t and "Email me the Friday brief" in t, t[-300:])
    await pg.get_by_label("Email me the Friday brief").uncheck(); await pg.wait_for_timeout(800)
    check("Turning the Friday brief off is saved", sql("select brief_email from coaches")=="f")
    await pg.get_by_label("Email me the Friday brief").check(); await pg.wait_for_timeout(800)
    await pg.screenshot(path="/home/claude/lab/shots/21_insights.png", full_page=True)
    # method
    await tab(pg,"Your method")
    await pg.get_by_text("Draft the lines from my past plans").click()
    await pg.locator("#cmBody details textarea").fill("Week 1: Sat easy 60, Sun intervals 6x800, Tue tempo 40, Fri long run 28 km. "*5)
    await pg.get_by_role("button", name="Draft the lines").click(); await pg.wait_for_timeout(900)
    vals=await pg.eval_on_selector_all("#cmBody .cmrow input.in","els=>els.map(e=>e.value)")
    check("The helper drafts method lines into the list, not yet confirmed", "Long run on Friday" in vals and sql("select jsonb_array_length(method_lines) from coaches")=="0", vals)
    await pg.locator("#cmBody .cmrow").nth(0).get_by_label("Confirmed").check()
    await pg.get_by_label("Use my confirmed lines").check()
    await pg.get_by_role("button", name="Save my method").click(); await pg.wait_for_timeout(1000)
    check("The method is saved with one confirmed line and switched on", sql("select method_on::text||'/'||(select count(*) from jsonb_array_elements(method_lines) e where (e->>'confirmed')::boolean) from coaches")=="true/1", sql("select method_lines from coaches"))
    check("The plan context now carries the confirmed line", sql(f"select coach_context_for('{SARA}')->'method'->>0")=="Long run on Friday")
    await pg.screenshot(path="/home/claude/lab/shots/22_method.png", full_page=True)
    # group session
    await tab(pg,"Group session")
    await pg.locator("#cmBody textarea").fill("Saturday 6:00 at the track, 4 x 1 km with 2 minutes easy.")
    await pg.locator("#cmBody select").select_option("2")
    await pg.get_by_role("button", name="Send to the athletes").click(); await pg.wait_for_timeout(1000)
    t=await pg.inner_text("#cmBody"); check("The group message is sent to both athletes", "Sent to 2 athletes" in t, t[-200:])
    check("Sara's copy carries her own zone 2 range", "139-146" in sql(f"select body from coach_dm where athlete_id='{SARA}' order by id desc limit 1"))
    check("Yousif's copy is in Arabic, by effort", "لا مناطق" in sql(f"select body from coach_dm where athlete_id='{YOU}' order by id desc limit 1"))
    # athlete view: season, files and draft
    await tab(pg,"Athletes"); await pg.locator("#cmBody .cmrow", has_text="Sara").get_by_role("button", name="Open").click(); await pg.wait_for_timeout(2500)
    t=await pg.inner_text("#cmBody")
    check("The athlete view shows the season with Ramadan", "Season" in t and "Ramadan" in t, t[:400])
    await pg.get_by_role("button", name="Add lab results").click()
    await pg.get_by_label("Second lactate threshold heart rate (bpm)").fill("300")
    await pg.get_by_role("button", name="Send to the athlete to accept").click(); await pg.wait_for_timeout(600)
    t=await pg.inner_text("#cmBody"); check("An impossible lab value is refused in the page", "Please check" in t, t[-300:])
    await pg.get_by_label("Second lactate threshold heart rate (bpm)").fill("166")
    await pg.get_by_label("First lactate threshold heart rate (bpm)").fill("145")
    await pg.get_by_label("Running pace at the second threshold (m:ss a km)").fill("4:15")
    await pg.get_by_role("button", name="Send to the athlete to accept").click(); await pg.wait_for_timeout(1200)
    check("Lab results are saved as waiting for the athlete", sql("select status||'/'||(vals->>'lt2_pace_s_km') from coach_files where kind='lab'")=="pending/255", sql("select * from coach_files"))
    await pg.get_by_role("button", name="Add training history").click()
    await pg.locator("#cmBody input[type=file]").set_input_files(files=[{"name":"history.csv","mimeType":"text/csv","buffer":("date,sport,km\n"+"2026-02-01,run,18\n"*20).encode()}])
    await pg.get_by_role("button", name="Write a summary from this").click(); await pg.wait_for_timeout(900)
    v=await pg.get_by_label("Summary the plan will use").input_value()
    check("The helper writes the history summary from the file", v.startswith("Weeks of 60 to 80 km") and AI["calls"][-1].get("kind")=="history" and "2026-02-01" in AI["calls"][-1].get("text",""), v)
    await pg.get_by_role("button", name="Send to the athlete to accept").click(); await pg.wait_for_timeout(1500)
    check("The history and its file are saved for the athlete to accept", sql("select status||'/'||(path like '"+CA+"/history-%')::text||'/'||file_name from coach_files where kind='history'")=="pending/true/history.csv", sql("select * from coach_files where kind='history'"))
    await pg.get_by_text("Draft it in my voice").click()
    await pg.get_by_label("What you want to say").fill("well done, keep Saturday easy")
    await pg.get_by_role("button", name="Write the draft").click(); await pg.wait_for_timeout(800)
    v=await pg.locator("#cmBody .cmsend textarea").last.input_value()
    check("The draft fills the message box and nothing is sent", v.startswith("Hi Sara") and sql(f"select count(*) from coach_dm where athlete_id='{SARA}' and body like 'Hi Sara%'")=="0", v)
    await pg.screenshot(path="/home/claude/lab/shots/23_athlete_view.png", full_page=True)
    await ctx.close()
    # the athlete accepts on Profile, in English and Arabic at phone width
    for lang in ("ar","en"):
      ctx,pg=await page_for(b,"sara@test.local",lang,390,844)
      await goto(pg,"profile",3500)
      # on a phone the page shows one part at a time: open the section list and choose My coach, as a member would
      await pg.locator("#v-profile .tocbtn").first.click(); await pg.wait_for_timeout(400)
      await pg.locator("#v-profile .ptoc button", has_text=("My coach" if lang=="en" else "مدربي")).first.click(); await pg.wait_for_timeout(800)
      t=await pg.inner_text("#cmMyCoach")
      word=("From your coach for your plan","Accept for my plan") if lang=="en" else ("من مدربك لخطتك","اقبله لخطتي")
      check(f"[{lang} 390] My coach lists the two items waiting, with Accept", word[0] in t and t.count(word[1])==2, t[-400:])
      ov=await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1"); check(f"[{lang} 390] No sideways overflow on Profile", not ov)
      if lang=="en":
        await pg.screenshot(path="/home/claude/lab/shots/24_athlete_accept.png", full_page=True)
        await pg.locator("#cmMyCoach .cmrow", has_text="Lab results").get_by_role("button", name="Accept for my plan").click(); await pg.wait_for_timeout(1500)
        check("The athlete accepts the lab results", sql("select status from coach_files where kind='lab'")=="accepted")
        check("Accepted lab results reach the plan context", sql(f"select coach_context_for('{SARA}')->'lab'->>'lt2_hr'")=="166")
        await pg.locator("#cmMyCoach .cmrow", has_text="training history").get_by_role("button", name="Decline").click(); await pg.wait_for_timeout(1500)
        check("The athlete declines the history, and it stays out of the plan", sql("select status from coach_files where kind='history'")=="declined" and sql(f"select coach_context_for('{SARA}')->>'history' is null")=="t")
        t=await pg.inner_text("#cmMyCoach"); check("The group message shows in the athlete's thread", "139-146" in t, t[:300])
      await ctx.close()
    for k,v in ERR.items(): check("No script errors: "+k, not v, v[:3])
    await b.close()
  print(sum(1 for r in R if r[1]),"of",len(R))
asyncio.run(main())
