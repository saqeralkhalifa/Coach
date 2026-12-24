import sys; sys.path.insert(0,'/home/claude/work/build')
from apply import apply
H=open('/home/claude/work/build/week_helper.js').read().rstrip()
L='/home/claude/work/live/'; O='/home/claude/coach/fn-pending/'
# starter-plans v7
apply(L+'starter-plans.ts',O+'starter-plans-v7.ts',[
 ("coaching service supervised by Dr. Saqer AlKhalifa.","coaching service supervised by the Arabian Method team.",1),
 ('const sign = ar ? "د. صقر آل خليفة" : "Dr. Saqer AlKhalifa";','const sign = ar ? "فريق المنهج العربي" : "The Arabian Method team";',1),
 ("// 14 Dec 2026, release schedule row","// 22 Dec 2026, Friday plan cycle (AI Coach project): weeks run Saturday to Friday from 9 Jan 2027, a starter week in the changeover week also\n//   holds Friday 8 Jan, next=1 runs on Friday and does nothing more than two days before the next week starts.\n// 14 Dec 2026, release schedule row",1),
 ("const weekStartOf = (s: string) => addDays(s, -((d(s).getUTCDay() + 2) % 7));",""+H.replace("function cycAdd(s, n)","function cycAdd(s: string, n: number)").replace("function weekStartOf(s)","function weekStartOf(s: string)").replace("function weekEndOf(ws)","function weekEndOf(ws: string)").replace("function nextWeekStart(ws)","function nextWeekStart(ws: string)").replace("function prevWeekStart(ws)","function prevWeekStart(ws: string)").replace("function tailDays(ws)","function tailDays(ws: string): string[]").replace("function planEndOf(ws)","function planEndOf(ws: string)"),1),
 ("The normal weekly plan takes over from next Friday.","The normal weekly plan takes over when the next training week starts.",1),
 ("`Week starting ${ctx.week_start} (Friday to Thursday). ","`Week starting ${ctx.week_start} (${dow(ctx.week_start)} to ${dow(addDays(ctx.week_start, 6))}). ",1),
 ("Weeks run Friday to Thursday. Use only the athlete's training days,","The request names the days of the training week. Use only the athlete's training days,",1),
 ("const cur = weekStartOf(t), nxt = addDays(cur, 7), tomorrow = addDays(t, 1);","const cur = weekStartOf(t), nxt = nextWeekStart(cur), tomorrow = addDays(t, 1);\n  // The scheduled next=1 run writes next week only on the two days before it starts.\n  if (q.get(\"next\") === \"1\" && !only && !dry && daysBetween(t, nxt) > 2) return json({ submitted: 0, not_due: nxt });",1),
 ("if (tomorrow <= addDays(cur, 6)) jobs.push","if (tomorrow <= weekEndOf(cur)) jobs.push",1),
 ('if (q.get("onboard") === "1" && (dow(t) === "Wed" || dow(t) === "Thu")) jobs.push','if (q.get("onboard") === "1" && daysBetween(t, nxt) <= 2) jobs.push',1),
 ("      const ctx = buildCtx(p, job.weekStart, job.firstDay, t);","      const ctx = buildCtx(p, job.weekStart, job.firstDay, t);\n      if (job.weekStart === CYCLE_CHANGE) {\n        // The changeover week also holds Friday 8 Jan 2027; the checker treats it as an extra day (easy, no longer than the longest of the seven days).\n        ctx.tail_days = [addDays(job.weekStart, 7)];\n        ctx.notes.push(`Also write ${ctx.tail_days[0]} (Friday) after the seven days, as an easy session or a rest day no longer than the longest session of the same sport in the seven days. From 9 January 2027 the training week runs Saturday to Friday.`);\n      }",1),
])
# post-race-note v3
apply(L+'post-race-note.ts',O+'post-race-note-v3.ts',[
 ("var addDays = (s, n) => new Date(d(s).getTime() + n * 864e5).toISOString().slice(0, 10);","var addDays = (s, n) => new Date(d(s).getTime() + n * 864e5).toISOString().slice(0, 10);\n// 22 Dec 2026 (v3, Friday plan cycle, AI Coach project): the week of a plan comes from the shared week block.\n"+H,1),
 ("const end = addDays(plan.week_start, 6), races = prRaces(p, results);","const end = weekEndOf(plan.week_start), races = prRaces(p, results);",1),
 ('.lte("week_start", t).gte("week_start", addDays(t, -6))','.lte("week_start", t).gte("week_start", addDays(t, -7))',1),
])
# progress-marks v3
apply(L+'progress-marks.ts',O+'progress-marks-v3.ts',[
 ('''// Weeks run Friday to Thursday, as in coach.js weekStartOf.
function weekStartOf(s) {
  const day = new Date(s + "T00:00:00Z").getUTCDay();
  return addDays(s, -((day + 2) % 7));
}''',"// 22 Dec 2026 (v3, Friday plan cycle, AI Coach project): the week comes from the shared week block, as in coach.js.\n"+H,1),
])
# daily v20
apply(L+'daily.ts',O+'daily-v20.ts',[
 ("// Build in progress 26 Nov 2026 to 1 Apr 2027: change this function only from the Training project","// Version 20, 22 Dec 2026 (Friday plan cycle, AI Coach project): a session the next plan replaced is taken off the member's Intervals.icu calendar\n//   (table sessions_replaced, PUT /athlete/0/events/bulk-delete by external id), and the week recap reads the week before from the shared week block.\n// Build in progress 26 Nov 2026 to 1 Apr 2027: change this function only from the Training project",1),
 ("function addDays(s, n) {","// Friday plan cycle, shared week block.\n"+H+"\nfunction addDays(s, n) {",1),
 ('''  const z = (await db.from("profiles").select("zones").eq("user_id", userId).maybeSingle()).data?.zones ?? null;
  const events = sessions.flatMap((s) => {''','''  const z = (await db.from("profiles").select("zones").eq("user_id", userId).maybeSingle()).data?.zones ?? null;
  try {
    const { data: gone } = await db.from("sessions_replaced").select("session_id").eq("user_id", userId).is("removed_at", null).limit(50);
    if (gone?.length) {
      await call(t.token, `/athlete/0/events/bulk-delete`, { method: "PUT", body: JSON.stringify(gone.flatMap((g) => [`coach-${g.session_id}`, `coach-${g.session_id}-bike`, `coach-${g.session_id}-run`].map((external_id) => ({ external_id })))) });
      await db.from("sessions_replaced").update({ removed_at: (/* @__PURE__ */ new Date()).toISOString() }).in("session_id", gone.map((g) => g.session_id));
    }
  } catch (e) {
    console.error("replaced", String(e));
  }
  const events = sessions.flatMap((s) => {''',1),
 ("const prevStart = addDays(weekStart, -7), prevEnd = addDays(weekStart, -1);","const prevStart = prevWeekStart(weekStart), prevEnd = addDays(weekStart, -1);",1),
])
