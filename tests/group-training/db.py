# Database rules of the group training form, on a local Postgres (port 54322, database gt). See CLAUDE.md, 31 December 2026.
import json, subprocess, copy, datetime
ok=n=0
def sql(q, role="anon", admin=False):
    pre=f"set role {role}; set t.admin='{'1' if admin else '0'}';" if role else ""
    r=subprocess.run(["psql","-h","/tmp","-p","54322","-U","postgres","-qAt","-d","gt","-c",pre+q],capture_output=True,text=True)
    return r.stdout.strip() if r.returncode==0 else "ERR "+r.stderr.strip().split("\n")[0]
def t(name, cond, got=""):
    global ok,n; n+=1; ok+=bool(cond)
    if not cond: print("FAIL",name,got)
q=lambda p:"select public.submit_group_training($j$"+json.dumps(p,ensure_ascii=False)+"$j$::jsonb)"
fut=(datetime.date.today()+datetime.timedelta(days=40)).isoformat()
S={"sport":"run","type":"easy","repeat":"weekly","days":[1,3],"day":"","time":"18:30","km":"5","km_to":"8.5","km_varies":False,"level":"all","free":"true","city":"Manama","venue":"Bahrain Bay","map":"https://maps.app.goo.gl/abc","note":"Bring water"}
G={"lang":"en","group_name":"Test, Runners","group_name_ar":"عداؤو الاختبار","social_type":"instagram","social":"@Test.Runners","since_year":"2019","size":"m","who":"all","country":"Bahrain","sessions":[S]}
def g(**k): x=copy.deepcopy(G); x.update(k); return x
def s(**k): x=copy.deepcopy(G); x["sessions"][0].update(k); return x
sql("truncate group_trainings; delete from calendar_items",None)
r=sql(q(G)); t("accepted",r.startswith("AM-") and len(r)==8,r)
t("same twice","already_sent" in sql(q(G)))
for name,p,e in [("no name",g(group_name=" "),"bad_name"),("bad handle",g(social="my group"),"bad_social"),("javascript link",g(social_type="website",social="javascript:alert(1)"),"bad_social"),("facebook elsewhere",g(social_type="facebook",social="https://evil.com/x"),"bad_social"),("old year",g(since_year="1900"),"bad_since"),("future year",g(since_year="2090"),"bad_since"),("country",g(country="France",social="z"),"bad_request"),("who",g(who="x",social="z"),"bad_request"),("who missing",g(who=None,social="z"),"bad_request"),("none",g(sessions=[]),"bad_sessions"),("nine",g(sessions=[S]*9),"bad_sessions"),("not a list",g(sessions="x"),"bad_sessions"),
 ("type",s(type="x"),"bad_type"),("sport",s(sport="chess"),"bad_type"),("no days",s(days=[]),"bad_day"),("day 9",s(days=[9]),"bad_day"),("past",s(repeat="once",day="2020-01-01"),"bad_day"),("31 Feb",s(repeat="once",day="2027-02-31"),"bad_"),("time",s(time="25:00"),"bad_time"),("km",s(km=""),"bad_km"),("km order",s(km_to="2"),"bad_km"),("km 0",s(km="0"),"bad_km"),("city",s(city=""),"bad_place"),("venue",s(venue=""),"bad_place"),("map",s(map="https://evil.com/maps"),"bad_map"),("map trick",s(map="https://evilgoogle.com/maps"),"bad_map"),("note",s(note="x"*161),"bad_note")]:
    r=sql(q(p)); t(name,e in r,r)
t("many days","bad_sessions" in sql(q(g(sessions=[dict(S,days=[0,1,2,3,4,5,6])]*5))))
for name,qq in [("read","select * from group_trainings"),("insert","insert into group_trainings(ref) values('x')"),("list","select admin_group_trainings()"),("decide","select admin_group_training_decide(1,true)")]:
    t("anon "+name,"permission denied" in sql(qq)); r=sql(qq,"authenticated"); t("member "+name,"ERR" in r,r)
t("nothing on the calendar yet",sql("select count(*) from calendar_items",None)=="0")
sql(q(s(repeat="once",day=fut,type="long",km_varies=True,km="",note="أحضر ١٢٣ ماء") | {"social":"other","group_name":"<b>Other</b>","group_name_ar":"","lang":"ar","who":"women"}))
a=json.loads(sql("select admin_group_trainings()","authenticated",True)); t("two waiting",len(a)==2)
t("clean name",a[0]["group_name"]=="Test Runners" and a[1]["group_name"]=="bOther/b",a[1]["group_name"]); t("handle",a[0]["social_url"]=="https://www.instagram.com/test.runners/"); t("label",a[0]["shown"][0]["label"]=="easy run")
sql("insert into calendar_items(item_key,kind,name,sport,country,link_url,weekday) values('old-1','training','Test Runners, run','run','Bahrain','https://www.instagram.com/test.runners/',2),('g-test','group','Test Runners','run','Bahrain',null,null),('g-keep','group','Keep','run','Bahrain',null,null)",None)
t("listed",len(json.loads(sql("select admin_group_trainings()","authenticated",True))[0]["listed"])==1)
i1,i2=a[0]["id"],a[1]["id"]
t("nothing chosen","nothing_chosen" in sql(f"select admin_group_training_decide({i1},true,'{{\"sessions\":[{{\"include\":false}}]}}')","authenticated",True))
t("approve",sql(f"select admin_group_training_decide({i1},true,'{{\"sessions\":[{{\"include\":true,\"city_ar\":\"المنامة\",\"time\":\"19:00\"}}]}}',true)","authenticated",True)=="2")
r=json.loads(sql("select json_agg(c order by weekday) from (select name,name_ar,details,details_ar,city_ar,weekday,start_time,link_type,group_since,free from calendar_items where item_key like 'sub-%') c","anon")); print(r[0])
t("rows",[x["weekday"] for x in r]==[1,3] and r[0]["start_time"]=="19:00:00" and r[0]["group_since"]==2019)
t("text",r[0]["details"]=="5 to 8.5 km, all levels. Bring water" and r[0]["name"]=="Test Runners, easy run" and "٨٫٥" in r[0]["details_ar"],r[0])
t("old replaced",sql("select string_agg(item_key,',') from calendar_items where active and item_key not like 'sub-%'",None)=="g-keep")
t("twice","not_waiting" in sql(f"select admin_group_training_decide({i1},true)","authenticated",True))
t("one date",sql(f"select admin_group_training_decide({i2},true)","authenticated",True)=="1")
r=json.loads(sql(f"select row_to_json(c) from calendar_items c where item_key='sub-{i2}-1'",None)); t("date row",r["day"]==fut and r["women_only"] and r["details"]=="Distance changes, all levels" and "ماء" in r["details_ar"],r)
sql(q(g(social="third"))); i3=json.loads(sql("select admin_group_trainings()","authenticated",True))[0]["id"]
t("refuse",sql(f"select admin_group_training_decide({i3},false)","authenticated",True)=="0" and sql(f"select count(*) from calendar_items where item_key like 'sub-{i3}-%'",None)=="0")
for i in range(40): last=sql(q(g(social=f"many{i}")))
t("limit an hour","busy" in last,last)
print(f"{ok} of {n}")
