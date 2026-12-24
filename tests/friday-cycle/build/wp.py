import sys; sys.path.insert(0,'/home/claude/work/build')
from apply import apply
H=open('/home/claude/work/build/week_helper.js').read().rstrip()
E_=[
("// 22 Dec 2026, audit actions A3,",
 "// 22 Dec 2026, Friday plan cycle (AI Coach project, brief claude/Arabian_Method_Friday_Cycle_Build_Brief_2026-12-22.md): the plan is written on\n//   Friday for the seven days Saturday to Friday plus the next Saturday, which the next plan rewrites; one changeover plan covers 1 to 9 Jan 2027.\n//   Every weekly limit still applies to seven days. Rules version 2026-12-22-friday.\n// 22 Dec 2026, audit actions A3,",1),
('''function weekStartOf(s) {
  const day = d(s).getUTCDay();
  return addDays(s, -((day + 2) % 7));
}''',H,1),
('  else if (daysToRace <= 6) phase = "race";',
 '  else if (daysToRace <= 6 || tailDays(weekStart).includes(a.race_date)) phase = "race";',1),
('`Week starting ${ctx.week_start} (Friday to Thursday). Week',
 '`Week starting ${ctx.week_start} (${dowLong(ctx.week_start)} to ${dowLong(addDays(ctx.week_start, 6))}, seven days). Week',1),
('function dow(s) {\n  return DOW[d(s).getUTCDay()];\n}',
 'function dow(s) {\n  return DOW[d(s).getUTCDay()];\n}\nfunction dowLong(s) {\n  return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d(s).getUTCDay()];\n}',1),
('Weeks run Friday to Thursday. Use only the athlete\'s training days,',
 'The request names the seven days of the training week and any extra day to write after them. Use only the athlete\'s training days,',1),
('  version: "2026-12-22-audit",\n  previous_version: "2026-12-21-coach",',
 '  version: "2026-12-22-friday",\n  previous_version: "2026-12-22-audit",',1),
('weekStartOf(weekParam) === weekParam ? weekParam : addDays(weekStartOf(t), 7);',
 'weekStartOf(weekParam) === weekParam ? weekParam : nextWeekStart(weekStartOf(t));\n  // A scheduled run writes a week only on the two days before it starts, so a run on another day does nothing.\n  if (!dry && !only && !replace && !racesOnly && daysBetween(t, weekStart) > 2) return json({ submitted: 0, not_due: weekStart });',1),
('      for (const x of s || []) if (x.sport in m) m[x.sport] += x.minutes;',
 '      const capEnd = addDays(w.week_start, 6);\n      for (const x of (s || []).filter((y) => y.day <= capEnd)) if (x.sport in m) m[x.sport] += x.minutes;',1),
('''    const { data: ovl } = await db.from("sessions").select("day, sport, kind, intensity, minutes, plans!inner(status, week_start)").eq("user_id", p.user_id).gte("day", weekStart).lte("day", addDays(weekStart, 6)).in("plans.status", ["approved", "sent"]).neq("plans.week_start", weekStart);
    if (ovl?.length) {''',
 '''    const tail = tailDays(weekStart);
    ctx.week_end = addDays(weekStart, 6);
    ctx.tail_days = tail;
    const { data: ovlAll } = await db.from("sessions").select("day, sport, kind, intensity, minutes, coach_edited_at, plans!inner(status, week_start)").eq("user_id", p.user_id).gte("day", weekStart).lte("day", planEndOf(weekStart)).in("plans.status", ["approved", "sent"]).neq("plans.week_start", weekStart);
    // The extra day of the plan before this one is rewritten by this plan, unless a coach changed it by hand.
    const ovl = (ovlAll ?? []).filter((x) => x.coach_edited_at || !tailDays(x.plans.week_start).includes(x.day));
    if (ovl?.length) {''',1),
('      for (const x of ovl) {\n        const parts',
 '      for (const x of ovl.filter((y) => y.day <= ctx.week_end)) {\n        const parts',1),
('      ctx.hard_sessions_max = Math.max(0, ctx.hard_sessions_max - ovl.filter((x) => x.intensity === "hard").length);',
 '      ctx.hard_sessions_max = Math.max(0, ctx.hard_sessions_max - ovl.filter((x) => x.intensity === "hard" && x.day <= ctx.week_end).length);',1),
('ctx.notes.push(`The training week now runs Friday to Thursday. ${bd.map((x) => `${x} (${dow(x)})`).join(", ")} is already covered by last week\'s plan',
 'ctx.notes.push(`${bd.map((x) => `${x} (${dow(x)})`).join(", ")} is already covered by an earlier plan',1),
('''    const seasonAll = [...(p.race_date && p.race_date >= weekStart''',
 '''    if (tail.length) {
      const raceDays = [p.race_date, ...otherRaces(p, weekStart).map((r) => r.day)].filter((x) => x && tail.includes(x));
      const free = tail.filter((x) => !raceDays.includes(x) && !(ctx.blocked_days || []).includes(x));
      const names = (xs) => xs.map((x) => `${x} (${dowLong(x)})`).join(" and ");
      if (weekStart === CYCLE_CHANGE) {
        if (free.length) ctx.notes.push(`Also write ${names(free)} after the seven days. From 9 January 2027 the training week runs Saturday to Friday and the plan is written every Friday, so this one plan covers nine days. These extra days are outside the weekly limits above, so every session on them is easy (a long session at easy intensity is allowed on the athlete's long session day), on a training day, with no strength session, and no longer than the longest session of the same sport in the seven days. ${free.includes(CYCLE_START) ? `${CYCLE_START} is rewritten by next Friday's plan.` : ""}`);
        ctx.notes.push("In the coach note, add one plain sentence saying that from now on the plan arrives every Friday and covers Saturday to the following Saturday.");
      } else if (free.length) {
        ctx.notes.push(`Also write ${names(free)}, the first day of the following week, so the athlete always sees a day ahead. It is outside the weekly limits above and next Friday's plan rewrites it, so it holds an easy session or a rest day (a long session at easy intensity only if it is the athlete's long session day), on a training day, with no strength session, and no longer than the longest session of the same sport in the seven days.`);
      }
      if (raceDays.length) ctx.notes.push(`${names(raceDays)} is a race day just after the seven days: write no session on it, and keep the last two of the seven days easy and short.`);
    }
    const seasonAll = [...(p.race_date && p.race_date >= weekStart''',1),
('.lt("starts_at", addDays(weekStart, 7) + "T00:00:00Z")','.lt("starts_at", addDays(planEndOf(weekStart), 1) + "T00:00:00Z")',1),
 ("coaching service supervised by Dr. Saqer AlKhalifa.","coaching service supervised by the Arabian Method team.",1),
]
apply('/home/claude/work/live/weekly-plans.ts','/home/claude/work/build/weekly-plans-v25.ts',E_)
