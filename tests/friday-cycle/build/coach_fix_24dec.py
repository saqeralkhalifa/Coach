# 24 Dec 2026, found on go-live: only the real extra days of the cycle (tailDays) are locked, and the coach is told when the next plan arrives.
import re
def one(s,a,b):
    assert s.count(a)==1,(s.count(a),a[:80]); return s.replace(a,b)
for src,dst,h in (("coach-chat-v20","coach-chat-v21","// 24 Dec 2026 (v21): only the days in tailDays are locked for the coach, and the line Next weekly plan gives the arrival day and the days covered.\n"),
                  ("coach-nudge-v15","coach-nudge-v16","// 24 Dec 2026 (v16): the same change as coach-chat v21.\n")):
    s=open(f"fn-pending/{src}.ts").read()
    m=re.search(r"rows: all\.filter\(\(r\) => r\.day <= capEnd\), extra: all\.filter\(\(r\) => r\.day > capEnd\)",s); assert m,src
    s=one(s,m.group(0),"rows: all.filter((r) => !tailDays(w).includes(r.day)), extra: all.filter((r) => tailDays(w).includes(r.day))")
    s=one(s,"The plan arrives every Friday and also shows the first day of the following week, marked next_week_preview:","From Friday 8 January 2027 the plan arrives every Friday; the line Next weekly plan in the context gives the exact day and the days it covers, so use only that line when the athlete asks. A plan also shows the first day of the following week, marked next_week_preview (never before January 2027):")
    m=re.search(r"\n( *)`Plan sessions \(this week and next week\): ",s); assert m,src
    s=one(s,m.group(0),"\n"+m.group(1)+"nextPlanLine(weeks, t),"+m.group(0))
    fn='''function nextPlanLine(weeks, t) {
  if (!weeks.length) return "Next weekly plan: no plan is on file yet, so give no date.";
  const ws = nextWeekStart(weeks.map((w) => w.week_start).sort().pop()), on = addDays(ws, -1);
  if (on < t) return "Next weekly plan: it is due now, so give no date.";
  return `Next weekly plan (not written yet): arrives ${dow(on)} ${on} and covers ${dow(ws)} ${ws} to ${dow(planEndOf(ws))} ${planEndOf(ws)}. Every session listed under Plan sessions is already on My week.`;
}
'''
    m=re.search(r"\nasync function loadWeeks\(",s); assert m
    s=one(s,m.group(0),"\n"+fn+m.group(0)[1:])
    open(f"fn-pending/{dst}.ts","w").write(h+s)
