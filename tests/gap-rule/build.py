# Makes weekly-plans v27 from v26 (31 December 2026). Each edit must match exactly once.
s=open('fn-applied/weekly-plans-v26.ts',encoding='utf-8').read()
def r(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:80]); s=s.replace(a,b)
s="""// 31 Dec 2026 (v27): the return after a break rule (70 or 50 percent) needs a record to judge from: a workout, a session marked Done
//   or a rated session in the last 35 days, or a connected watch. A race date alone no longer counts as a last training day for an
//   athlete with no watch and no Done record. Rules version 2026-12-31-gap.
"""+s
r('  version: "2026-12-22-friday",','  version: "2026-12-31-gap",')
r('  previous_version: "2026-12-22-audit",','  previous_version: "2026-12-22-friday",')
r("""    const lastW = [...ws.map((w) => w.started_at.slice(0, 10)), ...(p.last_race_date ? [p.last_race_date] : [])].sort().pop();
""","""    const { data: doneRows } = await db.from("session_done").select("day").eq("user_id", p.user_id).gte("day", addDays(t, -35)).lte("day", t);
    const trainedDays = [...ws.map((w) => w.started_at.slice(0, 10)), ...(doneRows ?? []).map((d) => d.day)];
    // With no watch and nothing marked Done, silence is not a break: the plan keeps its usual limits.
    const canJudge = trainedDays.length > 0 || !!p.intervals_connected_at;
    const lastW = canJudge ? [...trainedDays, ...(p.last_race_date && p.last_race_date <= t ? [p.last_race_date] : [])].sort().pop() : null;
""")
open('fn-pending/weekly-plans-v27.ts','w',encoding='utf-8').write(s)
