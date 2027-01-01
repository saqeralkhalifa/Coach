# Makes coach-chat v27, coach-nudge v22 and starter-plans v9 (1 January 2027). Each edit must match exactly once.
def build(src, out, edits, head):
    s = open(src, encoding='utf-8').read()
    for a, b in edits:
        assert s.count(a) == 1, (src, s.count(a), a[:90]); s = s.replace(a, b)
    open(out, 'w', encoding='utf-8').write(head + s)
USE = '''// One source for the limits of a week (1 Jan 2027): the planner's own limits, kept on the plan, replace the copy worked out here.
function planLimits(ctx, l, planned) {
  if (!l?.caps_minutes) return ctx;
  for (const k of ["single_run_max_min", "long_run_max_min", "hard_sessions_max", "hours_between_hard", "intervals_allowed", "phase", "is_recovery", "is_taper", "level", "masters"]) if (l[k] !== undefined && l[k] !== null) ctx[k] = l[k];
  for (const sp of ["run", "bike", "swim"]) ctx.caps_minutes[sp] = Math.max(l.caps_minutes[sp] || 0, planned?.[sp] || 0);
  return ctx;
}
async function athleteAndContext('''
H = "// 1 Jan 2027 (v%s): the limits of the week come from the plan (plans.limits), written by the planner, and not from a second copy of the rules.\n"
build('fn-applied/coach-chat-v26.ts', 'fn-pending/coach-chat-v27.ts', [
 ('async function athleteAndContext(', USE),
 ('''        .from("plans")
        .select("id")
        .eq("user_id", p.user_id)
        .eq("week_start", weekStart)
        .in("status", ["approved", "sent"])
        .order("created_at", { ascending: !1 })
        .limit(1),
    ]),''', '''        .from("plans")
        .select("id, limits")
        .eq("user_id", p.user_id)
        .eq("week_start", weekStart)
        .in("status", ["approved", "sent"])
        .order("created_at", { ascending: !1 })
        .limit(1),
    ]),'''),
 ('    ctx = weekContext(rules2, a, weekStart, dedupeWorkouts(ws ?? []), pastWeeks),', '    ctx = planLimits(weekContext(rules2, a, weekStart, dedupeWorkouts(ws ?? []), pastWeeks), cur?.[0]?.limits, plannedThis),')], H % '27')
build('fn-applied/coach-nudge-v21.ts', 'fn-pending/coach-nudge-v22.ts', [
 ('async function athleteAndContext(', USE),
 ('  const ctx = weekContext(rules2, a, weekStart, ws ?? [], pastWeeks);\n  if (!await hadFull', '''  const ctx = weekContext(rules2, a, weekStart, ws ?? [], pastWeeks);
  const { data: cur } = await db.from("plans").select("id, limits").eq("user_id", p.user_id).eq("week_start", weekStart).in("status", ["approved", "sent"]).order("created_at", { ascending: false }).limit(1);
  if (cur?.[0]?.limits) {
    const { data: s } = await db.from("sessions").select("sport, minutes").eq("plan_id", cur[0].id);
    const m = { run: 0, bike: 0, swim: 0 };
    for (const x of s ?? []) x.sport in m ? (m[x.sport] += x.minutes) : x.sport === "brick" && (m.bike += x.minutes * 0.75, m.run += x.minutes * 0.25);
    planLimits(ctx, cur[0].limits, m);
  }
  if (!await hadFull''')], H % '22')
build('fn-applied/starter-plans-v8.ts', 'fn-pending/starter-plans-v9.ts', [
 ('longMax = Math.min(full.run * 0.3, timeCap, singleMax);', 'longMax = Math.min(Math.max(30, full.run * (TRI.includes(p.race_distance) ? 0.45 : 0.3)), timeCap, singleMax); // rule 26.3'),
 ('const RULES_VERSION = "2027-01-01-watch";', 'const RULES_VERSION = "2027-01-01-level";')],
 '// 1 Jan 2027 (v9): a triathlete\'s long run may be 45 percent of the running and is never capped under 30 minutes (rule 26.3).\n')
