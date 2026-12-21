# Database tests for training methods (db-pending/training_methods.sql). Run after tests/coach-mode/reset.sh.
import subprocess, json, sys
SARA='00000000-0000-0000-0000-0000000000a1'; YOU='00000000-0000-0000-0000-0000000000a2'; OMAR='00000000-0000-0000-0000-0000000000a3'
def q(sql, who=None):
    pre = "" if who is None else f"set role authenticated; set request.jwt.claims = '{json.dumps({'sub':who,'role':'authenticated'})}';"
    r=subprocess.run(["psql","-h","/tmp","-p","54322","-U","postgres","-d","am","-tAq","-v","ON_ERROR_STOP=1","-c",pre+sql],capture_output=True,text=True)
    return (r.stdout.strip(), r.stderr.strip())
res=[]
def check(name, ok, detail=""): res.append((name, ok, detail))
def err(sql, who, word): o,e=q(sql,who); return word in e
def upd(m, who): return f"update profiles set training_method='{m}' where user_id='{who}' returning training_method"
o,e=q(f"select training_method from profiles where user_id='{SARA}'"); check("Every athlete starts on the Arabian Method", o=="am", o+e)
check("A method cannot be chosen while the switch is off", err(upd('daniels',SARA),SARA,"methods_off"))
o,e=q(upd('am',SARA),SARA); check("Choosing the Arabian Method works with the switch off", o=="am", o+e)
q("update feature_flags set enabled=true where name='methods'")
o,e=q(upd('daniels',SARA),SARA); check("A marathon runner can choose Daniels", o=="daniels", o+e)
o,e=q(f"select training_method_at is not null from profiles where user_id='{SARA}'"); check("The time of the choice is recorded", o=="t", o+e)
o,e=q(upd('canova',SARA),SARA); check("A marathon runner with 3 to 5 years can choose Canova", o=="canova", o+e)
check("An unknown method is refused", err(upd("magic",SARA),SARA,"method_blocked:unknown") or err(upd("magic",SARA),SARA,"profiles_training_method_known"))
check("A triathlon method is refused for a marathon runner", err(upd('friel',SARA),SARA,"method_blocked:triathlon_only"))
q(f"update profiles set train_days='{{sat,sun,mon,wed}}' where user_id='{SARA}'")
check("Hansons needs five training days", err(upd('hansons',SARA),SARA,"method_blocked:five_days"))
q(f"update profiles set years_training='1to2' where user_id='{YOU}'")
check("Norwegian double threshold needs three years of training", err(upd('norwegian_dt',YOU),YOU,"method_blocked:three_years"))
o,e=q(upd('maf',YOU),YOU); check("MAF is open to every level", o=="maf", o+e)
q(f"update profiles set race_distance='70.3' where user_id='{OMAR}'")
o,e=q(upd('trisutto',OMAR),OMAR); check("A 70.3 athlete can choose Trisutto", o=="trisutto", o+e)
check("A 70.3 athlete cannot choose Daniels", err(upd('daniels',OMAR),OMAR,"method_blocked:running_only"))
o,e=q(upd('eighty20',OMAR),OMAR); check("80/20 is open to triathletes", o=="eighty20", o+e)
o,e=q(f"update profiles set training_method='daniels' where user_id='{SARA}' returning 1",YOU); check("An athlete cannot change another athlete's method", o=="", o+e)
o,e=q(f"select training_method from profiles where user_id='{SARA}'"); check("Sara's method is unchanged by that attempt", o=="canova", o+e)
q(f"update profiles set race_distance='10k' where user_id='{SARA}'")
o,e=q(f"select training_method from profiles where user_id='{SARA}'"); check("Changing the race keeps the saved method (the planner falls back)", o=="canova", o+e)
o,e=q(f"select method_block_reason(training_method, race_distance, years_training, coalesce(array_length(train_days,1),0)) from profiles where user_id='{SARA}'"); check("The database reports why the old method no longer fits", o=="marathon_only", o+e)
check("Members cannot call the trigger function", err("select profiles_method_check()",SARA,"permission denied") or err("select profiles_method_check()",SARA,"trigger functions can only be called"))
q("update feature_flags set enabled=false where name='methods'")
ok=sum(1 for r in res if r[1]); print(f"{ok} of {len(res)} passed")
for n,k,d in res: print(("PASS " if k else "FAIL ")+n+("" if k else "  "+d[:300]))
json.dump([{"name":n,"ok":k} for n,k,d in res], open("/home/claude/lab/methods_db.json","w"))
sys.exit(0 if ok==len(res) else 1)
