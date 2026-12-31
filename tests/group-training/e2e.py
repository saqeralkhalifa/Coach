# The whole way: the form at /calendar/add/, the request in a local database, the card on the Admin page, and the calendar after approval.
# Needs the local database of db.py. Made-up groups only; nothing live is read or written.
import asyncio, json, os, subprocess, sys, functools, http.server, threading
from playwright.async_api import async_playwright
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),"..","..")); SH=sys.argv[1] if len(sys.argv)>1 else "/tmp/gt-shots"; os.makedirs(SH,exist_ok=True)
FAKE=open(os.path.join(ROOT,"tests/notice/fakesb.js")).read().replace("return Promise.resolve({ data: r === undefined ? null : r, error: null });","if(/group_training/.test(n)) return fetch('/__rpc/' + n, {method:'POST', body:JSON.stringify(a || {})}).then(function(x){ return x.json(); }); return Promise.resolve({ data: r === undefined ? null : r, error: null });")
ok=n=0
def chk(name,c,x=""):
    global ok,n; n+=1; ok+=bool(c)
    if not c: print("FAIL",name,x)
def psql(q,role,admin=False):
    r=subprocess.run(["psql","-h","/tmp","-p","54322","-U","postgres","-qAt","-d","gt","-c",f"set role {role}; set t.admin='{int(admin)}';"+q],capture_output=True,text=True)
    return (r.stdout.strip(),None) if r.returncode==0 else (None,r.stderr.strip().split("\n")[0].replace("ERROR:  ",""))
d=lambda v:"$j$"+json.dumps(v,ensure_ascii=False)+"$j$"
SEED=dict(user=dict(id="aa",email="a@example.invalid",email_confirmed_at="2026-11-01T00:00:00Z",user_metadata={},app_metadata={}),tables=dict(profiles=[dict(user_id="aa",full_name="Test Admin",status="active",lang="en",country="Bahrain",birth_year=1990)],admins=[dict(user_id="aa")],plans=[],sessions=[],workouts=[],consents=[],feature_flags=[dict(name=x,enabled=True) for x in ("g1","g2","g3","coach_mode")]),rpc=dict(coach_mode_on=True,is_admin=True,coach_me=None,admin_coaches=[]))
async def main():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*a): pass
    s=http.server.ThreadingHTTPServer(("127.0.0.1",8095),functools.partial(Q,directory=ROOT)); threading.Thread(target=s.serve_forever,daemon=True).start()
    B="http://127.0.0.1:8095"
    async with async_playwright() as pw:
        br=await pw.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
        for w in (390,1280):
          for lang in ("en","ar"):
            tag=f"{w} {lang}"; pre="/ar" if lang=="ar" else ""; subprocess.run(["psql","-h","/tmp","-p","54322","-U","postgres","-q","-d","gt","-c","truncate group_trainings; delete from calendar_items; insert into calendar_items(item_key,kind,name,sport,country,city,city_ar,weekday,start_time,link_url,venue) values('old-1','training','Pearl Test Runners, run','run','Bahrain','Manama','المنامة',2,'18:00','https://www.instagram.com/pearl.test/','Old gate')"])
            ctx=await br.new_context(viewport=dict(width=w,height=844),locale="en-GB",timezone_id="Asia/Bahrain"); errs=[]
            async def route(r):
                u=r.request.url
                if "/rest/v1/rpc/submit_group_training" in u:
                    if r.request.method=="OPTIONS": return await r.fulfill(status=204,headers={"access-control-allow-origin":"*","access-control-allow-headers":"*"})
                    out,e=psql("select to_json(submit_group_training("+d(json.loads(r.request.post_data)["p"])+"::jsonb))","anon")
                    return await r.fulfill(status=400 if e else 200,body=json.dumps({"message":e}) if e else out,headers={"access-control-allow-origin":"*","content-type":"application/json"})
                if "/__rpc/" in u:
                    a=json.loads(r.request.post_data); f=u.split("/__rpc/")[1]
                    q="select admin_group_trainings()" if f=="admin_group_trainings" else f"select to_json(admin_group_training_decide({a['p_id']},{str(a['p_approve']).lower()},{d(a.get('p_edit') or {})}::jsonb,{str(a.get('p_replace') or False).lower()}))"
                    out,e=psql(q,"authenticated",True); return await r.fulfill(status=200,body=json.dumps({"data":None if e else json.loads(out),"error":{"message":e} if e else None}),content_type="application/json")
                if "/rest/v1/calendar_items" in u:
                    out,e=psql("select coalesce(json_agg(c),'[]') from (select name,name_ar,sport,details,details_ar,country,city,city_ar,venue,venue_ar,day,weekday,start_time,valid_from,valid_until,skip_days,map_url,link_url,link_type,women_only,free from calendar_items where item_key like 'sub-%') c","anon")
                    return await r.fulfill(status=200,body=out,headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","content-type":"application/json"})
                if "supabase-js" in u: return await r.fulfill(status=200,body=FAKE,content_type="application/javascript")
                if u.startswith(B): return await r.continue_()
                return await r.fulfill(status=204,body="")
            await ctx.route("**/*",route)
            p=await ctx.new_page(); p.on("pageerror",lambda e:errs.append(str(e)))
            wide=lambda:p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            shot=lambda nm:p.screenshot(path=f"{SH}/{nm}-{w}-{lang}.png",full_page=True)
            await p.goto(B+pre+"/calendar/?show=g"); chk(tag+" way in from Groups",await p.locator("#groups .addbar a").is_visible()); await p.screenshot(path=f"{SH}/groups-{w}-{lang}.png")
            await p.click("#groups .addbar a"); await p.wait_for_url("**/calendar/add/*"); chk(tag+" no side scroll",await wide())
            await shot("empty")
            await p.click(".send"); chk(tag+" errors shown",await p.locator(".er").count()==12,await p.locator(".er").count()); chk(tag+" nothing sent",psql("select count(*) from group_trainings","postgres")[0]=="0"); await shot("errors")
            small=await p.evaluate("[...document.querySelectorAll('.addw input:not([tabindex]),.addw select,.addw button')].filter(e=>e.offsetParent).filter(e=>{const r=(e.closest('label')||e).getBoundingClientRect();return r.height<44}).map(e=>e.outerHTML.slice(0,90))"); chk(tag+" touch size",not small,small)
            nolab=await p.evaluate("[...document.querySelectorAll('.addw input,.addw select')].filter(e=>!e.labels.length&&!e.getAttribute('aria-label')).map(e=>e.id)"); chk(tag+" every field has a label",not nolab,nolab)
            await p.fill("#a-name","Pearl Test Runners"); await p.fill("#a-namear","عداؤو اللؤلؤة"); await p.fill("#a-soc","https://instagram.com/pearl.test?igsh=1"); await p.select_option("#a-c","Bahrain"); await p.select_option("#a-y","2019"); await p.select_option("#a-size","m")
            await p.select_option("#s0ktype","easy"); await p.locator('[data-f=s0-days] label').nth(1).click(); await p.locator('[data-f=s0-days] label').nth(3).click()
            await p.fill("#s0ktime","18:30"); await p.fill("#s0kkm","٥" if lang=="ar" else "5"); await p.fill("#s0kkm_to","8"); await p.select_option("#s0kcity","Manama"); await p.fill("#s0kvenue","Bahrain Bay, main gate"); await p.fill("#s0kmap","https://maps.app.goo.gl/abc123"); await p.fill("#s0knote","Call 3999 1234")
            await p.click("#addsess"); await p.select_option("#s1ksport","ride"); await p.select_option("#s1ktype","long"); await p.locator('[data-f=s1-repeat] label').nth(1).click(); await p.fill("#s1kday","2027-01-29"); await p.fill("#s1ktime","05:15"); await p.locator('[data-k=km_varies][data-i="1"]').check(); await p.select_option("#s1kcity","*"); await p.fill("#s1kcity2","Zallaq"); await p.fill("#s1kvenue","Beach car park")
            await p.check("[name=speak]"); await p.check("[name=open]"); await p.click(".send")
            chk(tag+" phone number refused",await p.locator(".er").count()==1 and await p.locator('[data-f=s0-note] .er').count()==1,await p.locator(".er").all_inner_texts())
            await p.fill("#s0knote","Bring a headlamp"); await p.reload(); chk(tag+" draft kept",await p.input_value("#s1kcity2")=="Zallaq" and await p.input_value("#a-name")=="Pearl Test Runners")
            pv=await p.inner_text("#pvl"); chk(tag+" preview",("Every Monday and Wednesday" in pv and "5 to 8 km" in pv and "6:30 PM" in pv) if lang=="en" else ("كل اثنين وأربعاء" in pv and "٥ إلى ٨ كم" in pv),pv)
            chk(tag+" no side scroll filled",await wide()); await p.check("[name=speak]"); await p.check("[name=open]"); await shot("filled"); await p.click(".send"); await p.wait_for_selector("#done:not([hidden])"); ref=await p.inner_text("#ref"); chk(tag+" reference",ref.startswith("AM-")); await shot("done")
            await p.goto(B+pre+"/calendar/?show=t&country=Bahrain"); await p.wait_for_timeout(500); chk(tag+" not on the calendar before approval","Pearl Test" not in await p.inner_text("#list") and "اللؤلؤة" not in await p.inner_text("#list"))
            await p.add_init_script("window.__SEED="+json.dumps(SEED)); await p.goto(f"{B}/index.html?lang={lang}#admin"); 
            try: await p.wait_for_selector(".gtc",timeout=9000)
            except Exception: await shot("admin-fail"); print(errs); raise
            tx=await p.inner_text(".gtc"); chk(tag+" card says all",ref in tx and ("2019" in tx or "٢٠١٩" in tx) and "Bahrain Bay" in tx and "Old gate" in tx,tx); chk(tag+" one city matched",await p.evaluate("document.querySelector('[id$=\"0city_ar\"]').value")=="المنامة"); chk(tag+" admin no side scroll",await wide()); chk(tag+" count in the menu",await p.evaluate("document.querySelector('#hpanel [data-go=admin]').dataset.n")=="1")
            await p.locator(".gtc details summary").first.click(); await p.locator("#admGroups").screenshot(path=f"{SH}/admin-{w}-{lang}.png")
            await p.locator('[id$="0venue_ar"]').fill("خليج البحرين"); await p.locator(".gtb .btn").first.click(); await p.wait_for_selector(".gtc .cmok"); await p.goto("about:blank")
            await p.goto(B+pre+"/calendar/?show=t&country=Bahrain"); await p.wait_for_timeout(600); L=await p.inner_text("#list"); await shot("calendar-after")
            chk(tag+" on the calendar after approval",("Pearl Test Runners, easy run" in L and "Free" in L) if lang=="en" else ("عداؤو اللؤلؤة، جري خفيف" in L and "خليج البحرين" in L),L[:300])
            chk(tag+" old session replaced",psql("select active from calendar_items where item_key='old-1'","postgres")[0]=="f"); chk(tag+" no script errors",not errs,errs); await ctx.close()
        await br.close()
    print(f"{ok} of {n}")
asyncio.run(main())
