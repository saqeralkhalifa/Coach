# Makes weekly-plans v34 from v31 (v32 and v33 were live for minutes and wrote no plan) (1 January 2027): rule set sections 21 and 26. Each edit must match exactly once.
s = open('fn-applied/weekly-plans-v31.ts', encoding='utf-8').read()
def r(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:100]); s = s.replace(a, b)
s = """// 1 Jan 2027 (v34): one level for every athlete (rule set sections 21 and 26). The easy weeks after a race no longer become the new normal:
//   the level from before the taper is held, 80 percent in the first step back. Long runs grow without a watch too. With nothing recorded a week
//   never grows past the hours the athlete stated. Hard work stops 4 to 9 days before a main race, by distance. Rules version 2027-01-01-level.
""" + s
r('  version: "2027-01-01-watch",\n  previous_version: "2026-12-31-gap",', """  version: "2027-01-01-level",
  previous_version: "2027-01-01-watch",
  level_held: {
    source: "Dr. Saqer AlKhalifa's decision of 19 December 2026 (rule set section 21) and his instruction of 1 January 2027 that every fix applies to all athletes (section 26)",
    evidence: "Mujika and Padilla 2000 for the principle; the 6 week window, the 80 percent step and the 56 days are this service's values",
    window_weeks: 6, first_step_share: 0.8, holds_days_after_race: 56, load_week_min_share: 0.7, step_up_max: 1.5, cross_training_share: 0.5
  },
  race_close: {
    source: "Pfitzinger (Marathon and Beyond): no hard interval session within nine days of a marathon and no tempo run within about seven; the shorter distances are this service's values",
    evidence: "practitioner; Bosquet 2007 and Wang 2023 (meta-analyses) keep intensity in the taper, so one short rehearsal at race pace stays",
    last_threshold_days: { long: 7, half: 5, short: 4 }, last_interval_days: { long: 9, half: 5, short: 4 }, rehearsal_minutes_max: 15
  },""")
r('function weekContext(rules2, a, weekStart, workouts, past) {', """// The last days before a main race (rule 26.4): days before the race on which the last threshold and the last interval work may fall.
function raceClose(dist) {
  return ["marathon", "70.3", "ironman", "ultra"].includes(dist) ? { th: 7, iv: 9 } : ["half_marathon", "olympic", "15k"].includes(dist) ? { th: 5, iv: 5 } : { th: 4, iv: 4 };
}
// The level held after a race (rules 21.3 and 26.1): average weekly minutes by sport in the 6 weeks before the taper of the last race.
function heldLevel(rules2, a, weekStart, past) {
  const d = a.race_done;
  if (!d || weekStart <= d.day || weekStart > addDays(d.day, rules2.level_held.holds_days_after_race)) return null;
  const taper = rules2.taper.days[taperClass(d.distance)][1], to = addDays(d.day, -taper), from = addDays(to, -7 * rules2.level_held.window_weeks);
  const ref = { run: 0, bike: 0, swim: 0 };
  const rec = (a.pre_race_workouts ?? []).filter((w) => w.started_at.slice(0, 10) >= from && w.started_at.slice(0, 10) < to);
  if (rec.length >= 6) {
    const first = rec.map((w) => w.started_at.slice(0, 10)).sort()[0], weeks = Math.max(1, Math.ceil(daysBetween(first, to) / 7)), m = minutesBySport(rec, from, to);
    for (const sp of ["run", "bike", "swim"]) ref[sp] = m[sp] / weeks;
  } else {
    const load = past.filter((w) => !w.is_recovery && !w.is_taper && addDays(w.week_start, 6) < d.day).slice(-rules2.level_held.window_weeks);
    if (!load.length || a.connected) return null;
    for (const sp of ["run", "bike", "swim"]) ref[sp] = load.reduce((p, w) => p + w.planned_minutes[sp], 0) / load.length;
  }
  return ref.run + ref.bike + ref.swim > 0 ? ref : null;
}
function weekContext(rules2, a, weekStart, workouts, past) {""")
r('  const levelHours = rawHours > 0 ? rawHours : Number(a.weekly_hours || 0);', """  // A record of a few minutes does not describe an athlete, so the level never falls under half the stated hours (the same share as the baseline).
  const levelHours = rawHours > 0 ? Math.max(rawHours, Number(a.weekly_hours || 0) * (rules2.progression.reported_floor_share ?? 0.5)) : Number(a.weekly_hours || 0);""")
r('  let loadRun = 0;\n  for (let i = ordered.length - 1; i >= 0; i--) {\n    if (ordered[i].is_recovery) break;', """  let loadRun = 0;
  const tot3 = (m) => m.run + m.bike + m.swim, held = heldLevel(rules2, a, weekStart, ordered);
  // After a race, a week far under the held level is part of the recovery and not a load week.
  const small = (w) => !!held && w.week_start >= addDays(a.race_done.day, -6) && tot3(w.planned_minutes) < rules2.level_held.load_week_min_share * tot3(held);
  for (let i = ordered.length - 1; i >= 0; i--) {
    if (ordered[i].is_recovery || small(ordered[i])) break;""")
r('  if (weekIndex <= rules2.progression.start_weeks_at_baseline) caps = { ...baseline };\n', """  if (weekIndex <= rules2.progression.start_weeks_at_baseline) caps = { ...baseline };
  else if (held) {
    const last = ordered[ordered.length - 1], step = last && tot3(last.planned_minutes) < rules2.level_held.load_week_min_share * tot3(held) ? rules2.level_held.first_step_share : 1;
    // One step: at most half as much again as the last planned week, or one hour more, whichever is larger (rule 26.1).
    const lastTot = last ? tot3(last.planned_minutes) : tot3(held), room = Math.min(1, Math.max(lastTot * rules2.level_held.step_up_max, lastTot + 60) / (tot3(held) * step));
    for (const sp of ["run", "bike", "swim"]) {
      const h = held[sp] * step * room * (sp !== "run" && !TRI.includes(a.race_distance) ? rules2.level_held.cross_training_share : 1);
      caps[sp] = Math.max(caps[sp], h);
      prev[sp] = Math.max(prev[sp], h);
    }
    notes.push(`Level held after the race of ${a.race_done.day} (rule 21.3): the athlete trained about ${Math.round(tot3(held))} minutes a week before the taper, so this week's limit returns toward that in steps. The easy weeks after the race are not the athlete's normal level. Easy volume comes back first; the dates of rule 17.1 still decide intensity.`);
  }
  // With nothing recorded (no watch, nothing marked Done or rated) a week never grows past the hours the athlete stated.
  const silent = noWatch && !a.connected && !a.any_record;
  if (silent) {
    const top = Math.max(reported, tot3(prev)), sum = tot3(caps);
    if (sum > top) {
      for (const sp of ["run", "bike", "swim"]) caps[sp] *= top / sum;
      if (!isRecovery && !isTaper) notes.push("No training has been recorded, so this week does not grow past the hours the athlete stated. In the coach note, say in one plain sentence that marking sessions as Done on My week, or connecting a watch, lets the plan grow.");
    }
  }
""")
r('  const singleMax = longest30 > 0 ? longest30 * rules2.progression.single_run_max_vs_longest_30d : Math.max(30, baseline.run * 0.3);', """  // Without a watch the longest planned run of the last 30 days stands in, so long runs grow for every athlete (rule 26.2).
  const planned30 = a.connected ? 0 : Math.max(0, ...ordered.filter((w) => w.week_start >= addDays(from30, -6)).map((w) => w.longest_run || 0));
  const known30 = Math.max(longest30, planned30);
  const singleMax = known30 > 0 ? Math.max(30, known30 * rules2.progression.single_run_max_vs_longest_30d, longest30 > 0 ? 0 : baseline.run * 0.3) : Math.max(30, baseline.run * 0.3);""")
r('  const longMax = Math.min(caps.run * share, timeCap, singleMax);', """  // A triathlete runs two or three times a week, so a 30 percent share would make the long run shorter than the others (rule 26.3).
  const longMax = Math.min(Math.max(30, caps.run * (TRI.includes(a.race_distance) ? Math.max(share, 0.45) : share)), timeCap, singleMax);""")
r('.select("day, sport, kind, intensity, minutes, downgraded_reason").eq("plan_id", w.id);', '.select("day, sport, kind, intensity, minutes, downgraded_reason").eq("plan_id", w.id);')
r('planned_minutes: m });\n', 'planned_minutes: m, longest_run: Math.max(0, ...(s || []).filter((y) => y.day <= capEnd && y.sport === "run").map((y) => y.minutes || 0)) });\n')
r('    const ctx = weekContext(rules, a, weekStart, ws, pastWeeks);', """    const { data: doneRows } = await db.from("session_done").select("day").eq("user_id", p.user_id).gte("day", addDays(t, -35)).lte("day", t);
    a.connected = !!p.intervals_connected_at;
    a.any_record = ws.length > 0 || (doneRows ?? []).length > 0;
    const racesDone = [[p.race_date, p.race_distance], [p.last_race_date, p.last_race_distance]].filter(([d, k]) => d && k && d < weekStart && d <= t).sort((x, y) => y[0].localeCompare(x[0]));
    if (racesDone.length) {
      a.race_done = { day: racesDone[0][0], distance: racesDone[0][1] };
      const { data: pre } = await db.from("workouts").select("started_at, sport, duration_s, distance_m, duplicate_of").eq("user_id", p.user_id).gte("started_at", addDays(a.race_done.day, -65)).lt("started_at", a.race_done.day);
      a.pre_race_workouts = dedupeWorkouts(pre);
    }
    const ctx = weekContext(rules, a, weekStart, ws, pastWeeks);""")
r('    const { data: doneRows } = await db.from("session_done").select("day").eq("user_id", p.user_id).gte("day", addDays(t, -35)).lte("day", t);\n    const trainedDays', '    const trainedDays')
r("""        if (easyTo >= weekStart) {
          ctx.phase = "recovery";""", """        // Rule 21.1: once running is allowed again, a target race within 12 weeks sets the phase and the volume, not the earlier race.
        const towardTarget = !baseMode && p.race_date && p.race_date >= weekStart && ctx.weeks_to_race <= 12 && weekStart > (noRunTo ?? addDays(lr, 2));
        if (easyTo >= weekStart && !towardTarget) {
          ctx.phase = "recovery";""")
r('    if (p.race_distance === "ultra") ctx.notes.push(`The target distance is an ultramarathon', """    // Hard work before a main race (rule 26.4). The sessions trigger sessions_race_close enforces the same days.
    const mainRaces = [...(!baseMode && targetRole === "A" && p.race_date ? [{ day: p.race_date, distance: p.race_distance }] : []), ...aOther.map((x) => ({ day: x.day, distance: x.distance }))];
    for (const mr of mainRaces) {
      const w = raceClose(mr.distance), lastTh = addDays(mr.day, -w.th), lastIv = addDays(mr.day, -w.iv);
      if (mr.day < weekStart || lastIv >= planEndOf(weekStart)) continue;
      if (lastTh < weekStart) ctx.hard_sessions_max = 0;
      else ctx.hard_sessions_max = Math.min(ctx.hard_sessions_max, Math.ceil((daysBetween(weekStart, lastTh) + 1) * 24 / ctx.hours_between_hard));
      ctx.notes.push(`The main race on ${mr.day} is close (rule 26.4). Last day for interval work (zone 4 or 5): ${lastIv}. Last day for threshold work in any sport: ${lastTh}. ${lastTh < weekStart ? "Both have passed, so the week holds no hard session in any sport. " : ""}After those days every session is easy, with strides allowed, and one short rehearsal at race pace is allowed 3 to 5 days before the race: at most 15 minutes of race pace in total, in zone 3, kind easy, intensity moderate. The two days before the race are rest or very easy.`);
    }
    if (p.race_distance === "ultra") ctx.notes.push(`The target distance is an ultramarathon""")
r("Use only the athlete's training days, put swims", "preferences_told_to_coach holds what the athlete decided: when a note names dates in this week, follow it exactly as long as it stays inside the limits, even when you would plan more. Use only the athlete's training days, put swims")
# Volume first: no second hard session while the week is still climbing back to the held level (rule 26.1).
r('  if (isRecovery) hardMax = Math.min(hardMax, rules2.recovery.recovery_hard_sessions_max);\n', """  if (isRecovery) hardMax = Math.min(hardMax, rules2.recovery.recovery_hard_sessions_max);
  if (held && tot3(caps) < 0.9 * tot3(held) && !isTaper) hardMax = Math.min(hardMax, 1);
""")
# The athlete's own words about dates in this week reach the planner as a limit, not only as a preference (rule 26.5).
r('function contextForPrompt(ctx) {', """var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12, "يناير": 1, "فبراير": 2, "مارس": 3, "أبريل": 4, "ابريل": 4, "مايو": 5, "يونيو": 6, "يوليو": 7, "أغسطس": 8, "اغسطس": 8, "سبتمبر": 9, "أكتوبر": 10, "اكتوبر": 10, "نوفمبر": 11, "ديسمبر": 12 };
function datedNotes(texts, from, to) {
  const mname = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر)[a-z]*\\\\.?(?:\\\\s+(20\\\\d\\\\d))?", link = "\\\\s*(?:to|until|through|and|إلى|الى|حتى|-)\\\\s*", out = [];
  const iso = (d, m, y) => {
    const near = y ? [+y] : [+from.slice(0, 4), +to.slice(0, 4)], opts = near.map((k) => `${k}-${String(MON[m.toLowerCase()]).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    return opts.find((x) => x >= from && x <= to) ?? opts[0];
  };
  for (const raw of texts) for (const line of String(raw ?? "").replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).split(/(?<=[.;؛])\\s+/)) {
    const spans = [];
    let rest = line.replace(new RegExp(`(20\\\\d\\\\d-\\\\d\\\\d-\\\\d\\\\d)${link}(20\\\\d\\\\d-\\\\d\\\\d-\\\\d\\\\d)`, "g"), (_, a, b) => (spans.push([a, b]), " "));
    rest = rest.replace(new RegExp(`\\\\b(\\\\d{1,2})(?:\\\\s+${mname})?${link}(\\\\d{1,2})\\\\s+${mname}`, "gi"), (_, d1, m1, y1, d2, m2, y2) => (spans.push([iso(d1, m1 ?? m2, y1 ?? y2), iso(d2, m2, y2)]), " "));
    rest = rest.replace(/20\\d\\d-\\d\\d-\\d\\d/g, (d) => (spans.push([d, d]), " "));
    rest.replace(new RegExp(`\\\\b(\\\\d{1,2})\\\\s+${mname}`, "gi"), (_, d, m, y) => (spans.push([iso(d, m, y), iso(d, m, y)]), " "));
    const yr = (d, n) => `${+d.slice(0, 4) + n}${d.slice(4)}`;
    for (const q of spans) if (q[0] > q[1]) q[1] >= from ? q[0] = yr(q[0], -1) : q[1] = yr(q[1], 1);
    if (spans.some(([a, b]) => a <= to && b >= from)) out.push(line.trim());
  }
  return out;
}
function contextForPrompt(ctx) {""")
r('    "No hard session is longer than 75 minutes in total, warm up and cool down included.",', """    "At least one of the seven days is a full rest day with no session at all, strength included.",
    "No hard session is longer than 75 minutes in total, warm up and cool down included.",""")
r('    if (p.race_distance === "ultra") ctx.notes.push(`The target distance is an ultramarathon', """    const own = datedNotes((p.coach_notes ?? []).map((n) => n.text), weekStart, planEndOf(weekStart));
    if (own.length) ctx.notes.push(`The athlete already decided something for days of this week (rule 26.5). These words come before your own choice and before any advice above to plan close to the maximum; only the safety limits come before them. When they say only one kind of session, plan no other sport or kind on those days: ${own.map((x) => JSON.stringify(x)).join(" ")}`);
    if (p.race_distance === "ultra") ctx.notes.push(`The target distance is an ultramarathon""")
open('fn-pending/weekly-plans-v34.ts', 'w', encoding='utf-8').write(s)
