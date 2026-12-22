import sys; sys.path.insert(0,'/home/claude/work/build')
from apply import apply
H=open('/home/claude/work/build/week_helper.js').read().rstrip()
OLDW='''function weekStartOf(s) {
  const day = d(s).getUTCDay();
  return addDays(s, -((day + 2) % 7));
}'''
RULE="- Only sessions from today onward can be changed. Weeks run Friday to Thursday."
RULE2="- Only sessions from today onward can be changed. The training week runs Saturday to Friday (Friday to Thursday before 9 January 2027). The plan arrives every Friday and also shows the first day of the following week, marked next_week_preview: that day cannot be changed here, because Friday's plan rewrites it, so say so if the athlete asks to change it."
PM=", and weeks run Friday to Thursday. A rest day"
PM2=", and weeks run Saturday to Friday (Friday to Thursday before 9 January 2027). A rest day"
common=[
 (OLDW,H,1),
 (RULE,RULE2,1),
 ("Move one session to another day in the same Friday to Thursday week.","Move one session to another day in the same training week.",1),
 (PM,PM2,1),
 ("a session can only move within its own Friday to Thursday week.","a session can only move within its own training week.",1),
 ('if (!hit) return "Refused: unknown session id.";','if (!hit) return st.weeks.some((w) => (w.extra ?? []).some((x) => x.id === Number(input.session_id))) ? "Refused: that day is the first day of next week. The plan written on Friday rewrites it, so it cannot be changed here." : "Refused: unknown session id.";',1),
]
chat=common+[
 ('''      .gte("week_start", addDays(ws, -6))
      .lte("week_start", addDays(ws, 7))''','''      .gte("week_start", addDays(t, -9))
      .lte("week_start", nextWeekStart(ws))''',1),
 ('''    .filter((x) => addDays(x, 6) >= t)
    .sort()''','''    .filter((x) => planEndOf(x) >= t)
    .sort()''',1),
 ('out.push({ plan_id: pl.id, week_start: w, phase: pl.phase ?? "", rows: (rows ?? []).map((r) => ({ ...r, steps: r.steps ?? [] })) });',
  'const all = (rows ?? []).map((r) => ({ ...r, steps: r.steps ?? [] })), capEnd = addDays(w, 6);\n    // rows holds the seven days the weekly limits apply to; extra holds the day or days after them, shown to the coach and not changed here.\n    out.push({ plan_id: pl.id, week_start: w, phase: pl.phase ?? "", rows: all.filter((r) => r.day <= capEnd), extra: all.filter((r) => r.day > capEnd) });',1),
 ('''    sessions = weeks.flatMap((w) =>
      w.rows.map((r) => ({''','''    sessions = weeks.flatMap((w) =>
      [...w.rows, ...(w.extra ?? []).map((r) => ({ ...r, __extra: !0 }))].map((r) => ({
        next_week_preview: r.__extra || void 0,''',1),
 ('const { data: s } = await db.from("sessions").select("sport, minutes").eq("plan_id", w.id);','const { data: s } = await db.from("sessions").select("sport, minutes").eq("plan_id", w.id).lte("day", addDays(w.week_start, 6));',1),
 ("// 21 Dec 2026 (v17, coach-preview, NOT deployed)","// 22 Dec 2026 (v18, Friday plan cycle, AI Coach project): weeks run Saturday to Friday from 9 Jan 2027; the coach sees the extra day of a plan and does not change it.\n// 21 Dec 2026 (v17, coach-preview, NOT deployed)",1),
]
nudge=common+[
 ('.gte("week_start", addDays(ws, -6)).lte("week_start", addDays(ws, 7))','.gte("week_start", addDays(t, -9)).lte("week_start", nextWeekStart(ws))',1),
 ('.filter((x) => addDays(x, 6) >= t).sort().slice(0, 2)','.filter((x) => planEndOf(x) >= t).sort().slice(0, 2)',1),
 ('out.push({ plan_id: pl.id, week_start: w, phase: pl.phase ?? "", rows: (rows ?? []).map((r) => ({ ...r, steps: r.steps ?? [] })) });',
  'const all = (rows ?? []).map((r) => ({ ...r, steps: r.steps ?? [] })), capEnd = addDays(w, 6);\n    out.push({ plan_id: pl.id, week_start: w, phase: pl.phase ?? "", rows: all.filter((r) => r.day <= capEnd), extra: all.filter((r) => r.day > capEnd) });',1),
 ('const sessions = weeks.flatMap((w) => w.rows.map((r) => ({','const sessions = weeks.flatMap((w) => [...w.rows, ...(w.extra ?? []).map((r) => ({ ...r, __extra: true }))].map((r) => ({\n    next_week_preview: r.__extra || void 0,',1),
 ('const { data: s } = await db.from("sessions").select("sport, minutes").eq("plan_id", w.id);','const { data: s } = await db.from("sessions").select("sport, minutes").eq("plan_id", w.id).lte("day", addDays(w.week_start, 6));',1),
 ("// 21 Dec 2026 (v12, coach-preview, NOT deployed)","// 22 Dec 2026 (v13, Friday plan cycle, AI Coach project): the same change as coach-chat v18.\n// 21 Dec 2026 (v12, coach-preview, NOT deployed)",1),
]
apply('/home/claude/work/live/coach-chat.ts','/home/claude/coach/fn-pending/coach-chat-v18.ts',chat)
apply('/home/claude/work/live/coach-nudge.ts','/home/claude/coach/fn-pending/coach-nudge-v13.ts',nudge)
