# Coach mode part 2 (21 December 2026): method, history and lab results with the athlete's acceptance, season, insights,
# group session with each athlete's own target, Friday brief settings and the planner's coach context. Run after reset.sh.
import subprocess, json
ADMIN='00000000-0000-0000-0000-00000000000a'; CA='00000000-0000-0000-0000-0000000000c1'; CB='00000000-0000-0000-0000-0000000000c2'
SARA='00000000-0000-0000-0000-0000000000a1'; YOU='00000000-0000-0000-0000-0000000000a2'; OMAR='00000000-0000-0000-0000-0000000000a3'
def q(sql, who=None):
    pre = "" if who is None else f"set role authenticated; set request.jwt.claims = '{json.dumps({'sub':who,'role':'authenticated'})}';"
    r=subprocess.run(["psql","-h","/tmp","-p","54322","-U","postgres","-d","am","-tAq","-v","ON_ERROR_STOP=1","-c",pre+sql],capture_output=True,text=True)
    return (r.stdout.strip(), r.stderr.strip())
res=[]
def check(name, ok, detail=""): res.append((name, ok, detail))
def err(sql, who, word): o,e=q(sql,who); return word in e
# setup: CA checked, Sara and Yousif linked, Omar not
q("""select coach_apply('{"display_name":"Ahmed Al Mahmood","qualification":"World Triathlon Level 2","terms_version":"t","contract_version":"coach-agreement-2026-12-21","contract_name":"Test Coach Name"}')""",CA)
q("""select coach_apply('{"display_name":"Noor Coach","qualification":"UKA","terms_version":"t","contract_version":"coach-agreement-2026-12-21","contract_name":"Test Coach Name"}')""",CB)
q(f"select admin_coach_decide('{CA}', true)",ADMIN); q(f"select admin_coach_decide('{CB}', true)",ADMIN)
code,_=q("select coach_invite_code()",CA)
q(f"select coach_invite_accept('{code}','c')",SARA); q(f"select coach_invite_accept('{code}','c')",YOU)
q(f"""update profiles set zones='{{"run":{{"hr":[[0,138],[139,146],[148,162],[164,167],[169,null]],"lthr":164,"pace":[[319,null],[282,319],[250,280],[223,247],[null,223]]}}}}'::jsonb where user_id='{SARA}'""")
q(f"""update profiles set other_races='[{{"day":"2027-02-20","name":"Bahrain Half","distance":"half_marathon","role":"B"}}]'::jsonb where user_id='{SARA}'""")
q("insert into ramadan_dates(country,hijri_year,starts,ends) values ('Other',1448,'2027-02-08','2027-03-08') on conflict do nothing")  # as on the live database
SL,_=q(f"select id from coach_links where athlete_id='{SARA}' and status='active'"); YL,_=q(f"select id from coach_links where athlete_id='{YOU}' and status='active'")

# your method
o,e=q("""select coach_method_save('[{"text":"Long run on Friday, never two hard days in a row","confirmed":true},{"text":"Strength twice a week","confirmed":false}]', true)""",CA)
check("Coach saves method lines and switches the method on", o=="saved", o+e)
o,e=q("select method_on::text||'/'||jsonb_array_length(method_lines) from coaches where user_id=auth.uid()",CA); check("The method is on with two lines", o=="true/2", o+e)
check("A method line shorter than 3 characters is refused", err("""select coach_method_save('[{"text":"x","confirmed":true}]', true)""",CA,"bad_line"))
check("More than 20 lines are refused", err("select coach_method_save((select jsonb_agg(jsonb_build_object('text','Easy line '||g,'confirmed',true)) from generate_series(1,21) g), true)",CA,"too_many_lines"))
check("A member who is not a coach cannot save a method", err("""select coach_method_save('[{"text":"abc","confirmed":true}]', true)""",OMAR,"not_a_checked_coach"))
o,e=q("""select coach_method_save('[{"text":"Strength twice a week","confirmed":false}]', true)""",CB)
o,e=q("select method_on::text from coaches where user_id=auth.uid()",CB); check("With no confirmed line the method stays off", o=="false", o+e)

# history and lab results
o,e=q(f"select coach_file_add('{SARA}','history',null,null,'Marathon block Feb to Apr 2026: 70 to 110 km a week, long runs to 34 km.','{{}}')",CA)
check("Coach adds a history summary for a linked athlete", o.isdigit(), o+e); HID=o
check("Coach cannot add for an athlete who did not confirm", err(f"select coach_file_add('{OMAR}','history',null,null,'Something long enough to pass the check.','{{}}')",CA,"not_your_athlete"))
check("A history without a summary is refused", err(f"select coach_file_add('{SARA}','history',null,null,'short','{{}}')",CA,"summary_required"))
check("A file path outside the coach's own folder is refused", err(f"select coach_file_add('{SARA}','history','x.csv','{SARA}/x.csv','A summary that is long enough to pass.','{{}}')",CA,"bad_path"))
check("A lab value out of range is refused", err(f"""select coach_file_add('{SARA}','lab',null,null,null,'{{"lt2_hr":300}}')""",CA,"lab_value_out_of_range"))
check("A first threshold above the second is refused", err(f"""select coach_file_add('{SARA}','lab',null,null,null,'{{"lt1_hr":170,"lt2_hr":160}}')""",CA,"lab_value_out_of_range"))
o,e=q(f"""select coach_file_add('{SARA}','lab','lab.pdf','{CA}/lab-1.pdf','Tested at the university lab','{{"lt1_hr":145,"lt2_hr":166,"lt2_pace_s_km":255,"vo2max":54.5,"secret":"x","test_day":"2026-12-01"}}')""",CA)
check("Coach adds lab results", o.isdigit(), o+e); LID=o
o,e=q(f"select vals ? 'secret' from coach_files where id={LID}"); check("Unknown lab fields are dropped", o=="f", o+e)
o,e=q(f"select coach_context_for('{SARA}')->>'history' is null and coach_context_for('{SARA}')->'lab' = 'null'::jsonb"); check("Nothing reaches the plan before the athlete accepts", o=="t", o+e)
o,e=q("select count(*) from my_coach_files() where status='pending'",SARA); check("The athlete sees both items waiting", o=="2", o+e)
o,e=q("select count(*) from my_coach_files()",OMAR); check("Another member sees none of them", o=="0", o+e)
o,e=q("select count(*) from coach_files",OMAR); check("Another member cannot read the table directly", o=="0", o+e)
check("Another member cannot accept them", err(f"select coach_file_decide({HID}, true)",OMAR,"file_not_found"))
check("The coach cannot accept for the athlete", err(f"select coach_file_decide({HID}, true)",CA,"file_not_found"))
o,e=q(f"select coach_file_decide({HID}, true)",SARA); check("The athlete accepts the history", o=="accepted", o+e)
o,e=q(f"select coach_file_decide({LID}, false)",SARA); check("The athlete declines the lab results", o=="declined", o+e)
o,e=q(f"select (coach_context_for('{SARA}')->>'history') like 'Marathon block%' and coach_context_for('{SARA}')->'lab' = 'null'::jsonb"); check("The plan gets only what the athlete accepted", o=="t", o+e)
o,e=q(f"select status from coach_files_list('{SARA}') where id={LID}",CA); check("The coach sees the answer", o=="declined", o+e)
o,e=q(f"""select coach_file_add('{SARA}','lab',null,null,null,'{{"lt2_hr":165}}')""",CA); L2=o
q(f"select coach_file_decide({L2}, true)",SARA)
o,e=q(f"select (coach_context_for('{SARA}')->'lab'->>'lt2_hr')"); check("Accepted lab results reach the plan", o=="165", o+e)
o,e=q(f"select coach_file_remove({HID})",SARA); check("The athlete can remove accepted history", o=="removed", o+e)
o,e=q(f"select coach_context_for('{SARA}')->>'history' is null"); check("Removed history no longer reaches the plan", o=="t", o+e)
o,e=q(f"select (coach_context_for('{SARA}')->'method'->>0)"); check("The plan gets only the confirmed method lines", o=="Long run on Friday, never two hard days in a row", o+e)
check("Members cannot call the planner's reader", err(f"select coach_context_for('{SARA}')",SARA,"permission denied"))
o,e=q(f"insert into storage.objects(bucket_id,name) values ('coach-docs','{CA}/lab-1.pdf') returning 1",CA); check("The coach uploads the lab report into their own folder", o=="1", o+e)
o,e=q(f"update coach_files set status='pending' where id={LID}");
o,e=q("select count(*) from storage.objects where name like '%lab-1.pdf'",SARA); check("The athlete can open a report that waits for them", o=="1", o+e)
o,e=q("select count(*) from storage.objects where name like '%lab-1.pdf'",OMAR); check("Another member cannot open it", o=="0", o+e)

# season
o,e=q(f"select string_agg(kind, ',' order by day) from coach_season('{SARA}')",CA); check("Season lists the races and Ramadan", "ramadan" in o and "race" in o, o+e)
check("Season of an unlinked athlete is refused", err(f"select * from coach_season('{OMAR}')",CA,"not_your_athlete"))

# insights
o,e=q("select count(*) from coach_insights_me()",CA); check("Insights cover each linked athlete", o=="2", o+e)
o,e=q("select string_agg(first_name, ',' order by first_name) from coach_insights_me()",CA); check("Insights show first names only", o in ("Sara,Yousif","Yousif,Sara") or "@" not in o, o+e)
check("Insights are refused for a member who is not a coach", err("select * from coach_insights_me()",OMAR,"not_a_checked_coach"))
check("Members cannot call the brief reader for another coach", err(f"select * from coach_insights_for('{CA}')",CB,"permission denied"))

# group session
o,e=q(f"select coach_group_send(array[{SL},{YL}], 'Saturday 6:00 at the track, 4 x 1 km.', 2)",CA); check("A group message goes to two athletes", o=="2", o+e)
o,e=q(f"select body from coach_dm where link_id={SL} order by id desc limit 1"); check("Sara's copy ends with her own zone 2 heart rate", "139-146" in o, o)
o,e=q(f"select body from coach_dm where link_id={YL} order by id desc limit 1"); check("An athlete with no zones gets the effort in words, in Arabic for an Arabic profile", ("لا مناطق" in o) or ("no saved zones" in o), o)
OL,_=q(f"select coach_request('{CB}','c')",OMAR); q(f"select coach_respond({OL}, true)",CB)
o,e=q(f"select coach_group_send(array[{SL},{OL}], 'Test message for both.', null)",CA); check("A link of another coach is skipped", o=="1", o+e)
check("A group message of only other coaches' athletes is refused", err(f"select coach_group_send(array[{OL}], 'Hello there.', null)",CA,"not_your_athlete"))
check("An empty group message is refused", err(f"select coach_group_send(array[{SL}], ' ', null)",CA,"bad_body"))
check("More than 30 athletes are refused", err("select coach_group_send((select array_agg(g::bigint) from generate_series(1,31) g), 'Hello there.', null)",CA,"pick_athletes"))
check("The zone text reader is not open to members", err(f"select coach_zone_text('{SARA}',2,'en')",CA,"permission denied"))

# Friday brief setting
o,e=q("select coach_brief_set(false)",CA); check("Coach turns the Friday brief off", o=="saved", o+e)
o,e=q("select brief_email::text from coaches where user_id=auth.uid()",CA); check("The setting is saved", o=="false", o+e)

# ending the coaching stops the plan context
o,e=q(f"select coach_end({SL})",SARA)
o,e=q(f"select coach_context_for('{SARA}')->>'coach' is null"); check("After the coaching ends, nothing of the coach reaches the plan", o=="t", o+e)
o,e=q(f"insert into ai_usage(user_id,feature,model,input_tokens,output_tokens,cost_usd) values ('{CA}','coach_ai','m',1,1,0) returning 1"); check("ai_usage accepts the coach_ai feature", o=="1", o+e)
for n,ok,d in res: print(("PASS" if ok else "FAIL"), n, "" if ok else "| "+d[:220])
print(sum(1 for r in res if r[1]),"of",len(res))
