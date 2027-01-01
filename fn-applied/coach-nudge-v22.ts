// 1 Jan 2027 (v22): the limits of the week come from the plan (plans.limits), written by the planner, and not from a second copy of the rules.
// 1 Jan 2027 (v21): training zones reach the coach by name (namedZones), because a plain list was once read one zone too high.
// 1 Jan 2027 (v20): audit of what reaches the watch. Intervals alternate with their recoveries, a pace named in a step is its target, strides are 20 seconds, units in labels are written so that Intervals.icu leaves them alone, and a bike and run session made easy is shared between its two parts.
// 1 Jan 2027 (v18): a session with distance_km reaches the watch in kilometers and every other session in minutes (amKm, amLabel, amLen). change_minutes makes a session a time session again.
// 25 Dec 2026 (v17): the same change as coach-chat v22.
// 24 Dec 2026 (v16): the same change as coach-chat v21.
// 24 Dec 2026 (v15, Friday plan cycle, AI Coach project): the same change as coach-chat v20.
// 22 Dec 2026 (v14, AI Coach project, approved by Dr. Saqer at 15:05 Bahrain): the mild pain rule of coach-chat v19 (rule set section 24).
// 22 Dec 2026 (v13, AI Coach project, at Dr. Saqer's instruction of 14:52 Bahrain): no member is told a person's name; the same change as coach-chat v18.
// 21 Dec 2026 (v12, coach-preview, NOT deployed): methodLine tells the coach which training method the athlete chose (profiles.training_method, db-pending/training_methods.sql).
// 20 Dec 2026 (v11): training_zones (profiles.zones) in the athlete profile and one instruction line, as in coach-chat v16.
// 10 Dec 2026, T1 fixes (Training project build): a first full week holds at most one hard session in the copy of the week rules
//   (hadFullPlanBefore, rules record first_week); nothing else changed.
// 10 Dec 2026, extra item 6 (What is new): whatsNewContext adds the two newest What is new entries to the coach context, the same helper
// as coach-chat v13. Deployed by the Training project build task from the live version 7; nothing else changed.
// Build in progress 26 Nov 2026 to 4 Mar 2027: change this function only from the Training project (claude/arabian-method-coaching-spec.md, claude/ai-coach-build-log.md).
// Changed on 8 Dec 2026 from the AI Coach project at Dr. Saqer's direct request (re-audit, AI Coach doc claude/Arabian_Method_Quick_Fixes_Done_2026-12-08.md):
//   a coach turn has the same output limits as coach-chat (2,000 tokens, one retry at 4,000, up to six tool rounds), a nudge that cannot
//   finish is not sent (a flag goes to Dr. Saqer if it already changed the plan), and a reply after a hold that cannot finish sends the
//   coach-chat message saying the request has gone to Dr. Saqer and raises the flag coach_chat_unfinished. The email sent when push
//   fails uses the Night and sand design with Arabic-Indic digits in Arabic, and rest days sent to the watch say Arabian Method.
// Later on 8 Dec 2026, at Dr. Saqer's request to answer every athlete the coach had failed: a follow-up mode for the service role.
//   POST { followup: [{ user_id, note }], dry } runs one coach turn per athlete with the note as a system note, saves the reply as a
//   coach message and sends it by push, or by email when push fails. With dry set, the tools change nothing and nothing is saved or sent.
// _shared/util.ts
import { createClient } from "npm:@supabase/supabase-js@2";
var env = (k, fallback) => {
  const v = Deno.env.get(k) ?? fallback;
  if (v === void 0) throw new Error(`Missing secret ${k}`);
  return v;
};
function admin() {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
}
var cors = {
  "Access-Control-Allow-Origin": env("SITE_URL", "https://arabianmethod.com"),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
};
function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
function requireServer(req) {
  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  let ok = !!token && token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!ok && token) {
    try {
      const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      ok = p.role === "service_role" && p.ref === new URL(env("SUPABASE_URL")).hostname.split(".")[0];
    } catch {
      ok = false;
    }
  }
  if (!ok) throw new Response("Forbidden", { status: 403 });
}
function today(tz = "Asia/Bahrain") {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(/* @__PURE__ */ new Date());
}
async function sendEmail(to, subject, html, text) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) {
    console.log("RESEND_API_KEY not set; email skipped:", subject);
    return false;
  }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("MAIL_FROM", "Arabian Method <coach@arabianmethod.com>"), to: [to], subject, html, text })
  });
  if (!r.ok) console.error("Email failed", r.status, await r.text());
  return r.ok;
}
function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// _shared/rules.ts
var DAY = 864e5;
var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function d(s) {
  return /* @__PURE__ */ new Date(s + "T00:00:00Z");
}
function iso(t) {
  return t.toISOString().slice(0, 10);
}
function addDays(s, n) {
  return iso(new Date(d(s).getTime() + n * DAY));
}
function daysBetween(a, b) {
  return Math.round((d(b).getTime() - d(a).getTime()) / DAY);
}
function dow(s) {
  return DOW[d(s).getUTCDay()];
}
// Friday plan cycle (Dr. Saqer's decision of 19 Dec 2026, rule section 22; schedule approved 22 Dec 2026).
// Until Thursday 31 Dec 2026 a week runs Friday to Thursday. The changeover week starts Friday 1 Jan 2027 and also holds
// Friday 8 Jan 2027. From Saturday 9 Jan 2027 a week runs Saturday to Friday. A plan also holds the days in tailDays:
// the first day of the next week, which the next plan rewrites (for the changeover plan Friday 8 and Saturday 9 Jan).
// Weeks counted before the change keep their Friday start. Keep this block the same in every function, in coach.js
// (amWeek) and in the database (am_week_start, am_week_end, am_plan_end).
var CYCLE_CHANGE = "2027-01-01", CYCLE_START = "2027-01-09";
function cycAdd(s, n) {
  return new Date(Date.parse(s + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
}
function weekStartOf(s) {
  const day = new Date(s + "T00:00:00Z").getUTCDay();
  if (s >= CYCLE_START) return cycAdd(s, -((day + 1) % 7));
  if (s > cycAdd(CYCLE_CHANGE, 6)) return CYCLE_CHANGE;
  return cycAdd(s, -((day + 2) % 7));
}
function weekEndOf(ws) {
  return cycAdd(ws, ws === CYCLE_CHANGE ? 7 : 6);
}
function nextWeekStart(ws) {
  return cycAdd(weekEndOf(ws), 1);
}
function prevWeekStart(ws) {
  return weekStartOf(cycAdd(ws, -1));
}
function tailDays(ws) {
  if (ws === CYCLE_CHANGE) return [cycAdd(ws, 7), cycAdd(ws, 8)];
  return ws >= CYCLE_START ? [cycAdd(ws, 7)] : [];
}
function planEndOf(ws) {
  const tl = tailDays(ws);
  return tl.length ? tl[tl.length - 1] : cycAdd(ws, 6);
}
function age(a, on) {
  return a.birth_year ? d(on).getUTCFullYear() - a.birth_year : null;
}
function isMasters(a, on) {
  const g = age(a, on);
  return g !== null && g >= 50;
}
function applyDailyState(sessions, st) {
  if (st.pause) return sessions.map((s) => ({ ...s, sport: "rest", kind: "rest", intensity: "rest", minutes: 0, steps: [], downgraded_reason: st.pause }));
  if (!st.downgradeHardUntil) return sessions;
  return sessions.map((s) => s.day <= st.downgradeHardUntil && (s.intensity === "hard" || s.intensity === "moderate") ? toEasy(s, st.reasons.join(",")) : s);
}
function toEasy(s, why) {
  return {
    ...s,
    intensity: "easy",
    kind: s.sport === "run" || s.sport === "bike" || s.sport === "swim" ? "easy" : s.kind,
    title_en: `Easy ${s.sport === "run" ? "run" : s.sport === "bike" ? "ride" : s.sport === "swim" ? "swim" : "session"}`,
    title_ar: s.sport === "run" ? "جري سهل" : s.sport === "bike" ? "دراجة بإيقاع سهل" : s.sport === "swim" ? "سباحة سهلة" : "حصة سهلة",
    steps: [{ min: s.minutes, zone: 2, label_en: "Easy, conversational effort", label_ar: "جهد سهل يسمح بالكلام" }],
    downgraded_reason: why
  };
}
function taperClass(dist) {
  if (dist === "marathon" || dist === "ironman") return "long";
  if (dist === "half_marathon" || dist === "70.3") return "half";
  return "short";
}
function minutesBySport(ws, from, to) {
  const m = { run: 0, bike: 0, swim: 0 };
  for (const w of ws) {
    const day = w.started_at.slice(0, 10);
    if (day >= from && day < to && (w.sport === "run" || w.sport === "bike" || w.sport === "swim")) m[w.sport] += w.duration_s / 60;
  }
  return m;
}
function weekContext(rules2, a, weekStart, workouts, past) {
  const notes = [];
  const daysToRace = daysBetween(weekStart, a.race_date);
  const weeksToRace = Math.ceil(daysToRace / 7);
  const masters = isMasters(a, weekStart);
  const weekIndex = Math.max(1, Math.floor(daysBetween(weekStartOf(a.service_start), weekStart) / 7) + 1);
  const totalWeeks = Math.floor(daysBetween(a.service_start, a.race_date) / 7);
  const feasible = totalWeeks >= rules2.feasibility.min_weeks[a.race_distance];
  if (!feasible) notes.push(`Only ${totalWeeks} weeks from start to race; the minimum for ${a.race_distance} is ${rules2.feasibility.min_weeks[a.race_distance]}. Plan aims at finishing safely.`);
  let entry = null;
  if (a.race_distance === "70.3") {
    const from = addDays(weekStart, -42);
    const longest = (sp) => Math.max(0, ...workouts.filter((w) => w.sport === sp && w.started_at.slice(0, 10) >= from).map((w) => w.duration_s / 60));
    entry = longest("swim") >= 60 && longest("bike") >= 150 && longest("run") >= 90;
    if (!entry) notes.push("70.3 entry fitness (1 h swim, 2.5 h ride, 1.5 h run) not yet shown; base training first.");
  }
  const bw = rules2.progression.baseline_window_weeks;
  const winStart = addDays(weekStart, -7 * bw);
  const base = minutesBySport(workouts, winStart, weekStart);
  const inWin = workouts.map((w) => w.started_at.slice(0, 10)).filter((d2) => d2 >= winStart && d2 < weekStart).sort();
  const covered = inWin.length ? Math.min(bw, Math.max(1, Math.ceil(daysBetween(inWin[0], weekStart) / 7))) : bw;
  const baseline = { run: base.run / covered, bike: base.bike / covered, swim: base.swim / covered };
  const triSplit = ["sprint", "olympic", "70.3", "ironman"].includes(a.race_distance) ? { run: 0.3, bike: 0.5, swim: 0.2 } : { run: 1, bike: 0, swim: 0 };
  const reported = Math.max(1, a.weekly_hours || 3) * 60;
  if (baseline.run + baseline.bike + baseline.swim === 0) {
    baseline.run = reported * triSplit.run;
    baseline.bike = reported * triSplit.bike;
    baseline.swim = reported * triSplit.swim;
    notes.push("No watch data yet; baseline taken from the hours reported in the profile.");
  } else {
    const floorShare = rules2.progression.reported_floor_share ?? 0.5;
    for (const sp of ["run", "bike", "swim"]) {
      const floor = reported * triSplit[sp] * floorShare;
      if (baseline[sp] < floor) {
        baseline[sp] = floor;
        notes.push(`${sp} baseline raised to half the reported hours because watch data looks incomplete.`);
      }
    }
  }
  const ordered = [...past].sort((x, y) => x.week_start.localeCompare(y.week_start));
  let loadRun = 0;
  for (let i = ordered.length - 1; i >= 0; i--) {
    if (ordered[i].is_recovery) break;
    loadRun++;
  }
  const cycle = masters ? rules2.recovery.load_weeks_before_recovery["50_and_over"] : rules2.recovery.load_weeks_before_recovery.under_50;
  const tc = taperClass(a.race_distance);
  const [, taperMax] = rules2.taper.days[tc];
  const isTaper = daysToRace <= taperMax + 6 && daysToRace >= 0 && weekIndex > 2;
  const isRecovery = !isTaper && weekIndex > rules2.progression.start_weeks_at_baseline && loadRun >= cycle;
  const lastLoad = [...ordered].reverse().find((w) => !w.is_recovery && !w.is_taper);
  const done = minutesBySport(workouts, addDays(weekStart, -7), weekStart);
  const prev = lastLoad ? lastLoad.planned_minutes : { run: Math.max(done.run, baseline.run), bike: Math.max(done.bike, baseline.bike), swim: Math.max(done.swim, baseline.swim) };
  const inc = rules2.progression.weekly_increase_max;
  let caps = { run: prev.run * (1 + inc.run), bike: prev.bike * (1 + inc.bike), swim: prev.swim * (1 + inc.swim) };
  if (weekIndex <= rules2.progression.start_weeks_at_baseline) caps = { ...baseline };
  if (isRecovery) {
    const share2 = rules2.recovery.recovery_volume_share[1];
    caps = { run: prev.run * share2, bike: prev.bike * share2, swim: prev.swim * share2 };
  }
  if (isTaper) {
    const peak = ordered.reduce((m, w) => ({ run: Math.max(m.run, w.planned_minutes.run), bike: Math.max(m.bike, w.planned_minutes.bike), swim: Math.max(m.swim, w.planned_minutes.swim) }), { ...prev });
    const [cutMin, cutMax] = rules2.taper.volume_cut_from_peak;
    const lastWeek = daysToRace <= 6;
    const keep = lastWeek ? 1 - cutMax : 1 - cutMin;
    caps = { run: peak.run * keep, bike: peak.bike * keep, swim: peak.swim * keep };
  }
  const from30 = addDays(weekStart, -30);
  const longest30 = Math.max(0, ...workouts.filter((w) => w.sport === "run" && w.started_at.slice(0, 10) >= from30).map((w) => w.duration_s / 60));
  const singleMax = longest30 > 0 ? longest30 * rules2.progression.single_run_max_vs_longest_30d : Math.max(30, baseline.run * 0.3);
  const runKmWeek = workouts.filter((w) => w.sport === "run" && w.started_at.slice(0, 10) >= addDays(weekStart, -7) && w.started_at.slice(0, 10) < weekStart).reduce((p, w) => p + (w.distance_m || 0) / 1e3, 0);
  const share = runKmWeek >= 64 ? rules2.progression.long_run_share_max["64km_week_or_more"] : rules2.progression.long_run_share_max.under_64km_week;
  const timeCap = a.race_distance === "marathon" || a.race_distance === "ironman" ? rules2.progression.long_run_minutes_max.marathon_or_ironman : rules2.progression.long_run_minutes_max.other;
  const longMax = Math.min(caps.run * share, timeCap, singleMax);
  const yrs = { lt1: 0, "1to2": 1.5, "3to5": 4, gt5: 6 }[a.years_training];
  const req = rules2.intensity.third_hard_session_requires;
  const g = age(a, weekStart);
  let hardMax = rules2.intensity.hard_sessions_max;
  if (yrs > req.years_training_over && a.weekly_hours >= req.weekly_hours_min && g !== null && g < req.age_under) hardMax += 1;
  if (isRecovery) hardMax = Math.min(hardMax, rules2.recovery.recovery_hard_sessions_max);
  const intervalsAllowed = !(a.years_training === "lt1" && weekIndex <= rules2.intensity.no_intervals_first_weeks_if_under_1_year);
  if (weekIndex <= rules2.progression.start_weeks_at_baseline && a.years_training === "lt1") hardMax = Math.min(hardMax, 1);
  let phase = "build";
  if (!feasible) phase = "finish_safely";
  else if (daysToRace <= 6) phase = "race";
  else if (isTaper) phase = "taper";
  else if (entry === false || weeksToRace > 12) phase = "base";
  else if (weeksToRace <= 4) phase = "peak";
  const r = (x) => Math.max(0, Math.round(x));
  return {
    week_start: weekStart,
    week_index: weekIndex,
    weeks_to_race: weeksToRace,
    days_to_race: daysToRace,
    phase,
    is_recovery: isRecovery,
    is_taper: isTaper,
    feasible,
    entry_fitness_ok: entry,
    caps_minutes: { run: r(caps.run), bike: r(caps.bike), swim: r(caps.swim) },
    single_run_max_min: r(singleMax),
    long_run_max_min: r(longMax),
    hard_sessions_max: hardMax,
    hours_between_hard: masters ? rules2.intensity.hours_between_hard["50_and_over"] : rules2.intensity.hours_between_hard.under_50,
    intervals_allowed: intervalsAllowed,
    masters,
    rules_version: rules2.version,
    notes
  };
}
var zoneMinutes = (s) => {
  const z = { low: 0, threshold: 0, high: 0 };
  const steps = s.steps?.length ? s.steps : [{ min: s.minutes, zone: s.intensity === "hard" ? 4 : s.intensity === "moderate" ? 3 : 2 }];
  for (const st of steps) {
    const m = st.min * (st.repeat || 1);
    if (st.zone <= 2) z.low += m;
    else if (st.zone === 3) z.threshold += m;
    else z.high += m;
  }
  return z;
};
var isHard = (s) => s.intensity === "hard" || s.intensity === "moderate" && ["threshold", "tempo", "interval", "repetition"].includes(s.kind);
var sportMinutes = (s, sp) => {
  if (s.sport === sp) return s.minutes;
  if (s.sport === "brick") {
    const tagged = s.steps.filter((x) => x.label_en.toLowerCase().startsWith(sp)).reduce((p, x) => p + x.min * (x.repeat || 1), 0);
    if (tagged) return tagged;
    return sp === "bike" ? s.minutes * 0.75 : sp === "run" ? s.minutes * 0.25 : 0;
  }
  return 0;
};
function scaleSession(s, factor) {
  const minutes = Math.max(0, Math.floor(s.minutes * factor));
  const steps = s.steps.map((x) => ({ ...x, min: Math.max(1, Math.floor(x.min * factor)) }));
  return { ...s, minutes, steps, distance_km: s.distance_km ? Math.round(s.distance_km * factor * 10) / 10 : s.distance_km };
}
function validatePlan(rules2, ctx, a, plan, state) {
  const v = [];
  let ss = plan.sessions.map((s) => ({ ...s, steps: s.steps || [] }));
  const end = addDays(ctx.week_start, 6);
  const outside = ss.filter((s) => s.day < ctx.week_start || s.day > end);
  if (outside.length) {
    v.push({ code: "outside_week", message: `${outside.length} session(s) outside the week were removed.`, fixed: true });
    ss = ss.filter((s) => !outside.includes(s));
  }
  for (const s of ss) {
    if (s.sport !== "rest" && !a.train_days.includes(dow(s.day))) {
      v.push({ code: "unavailable_day", message: `${s.day} is not a training day for this athlete.`, fixed: true, day: s.day });
      s.sport = "rest";
      s.kind = "rest";
      s.intensity = "rest";
      s.minutes = 0;
      s.steps = [];
      s.title_en = "Rest";
      s.title_ar = "راحة";
    }
    if (s.sport === "swim" && a.swim_days.length && !a.swim_days.includes(dow(s.day))) {
      v.push({ code: "swim_day", message: `Swim on ${s.day} is not on a preferred swim day.`, fixed: false, day: s.day });
    }
  }
  if (!ctx.intervals_allowed) for (const s of ss) {
    if (["interval", "repetition"].includes(s.kind)) {
      v.push({ code: "no_intervals_new_athlete", message: `Interval session on ${s.day} replaced; athlete is in the first weeks with under one year of training.`, fixed: true, day: s.day });
      Object.assign(s, toEasy(s, "new_athlete"));
    }
  }
  for (const s of ss.filter((x) => x.sport === "run")) {
    const cap = s.kind === "long" ? ctx.long_run_max_min : ctx.single_run_max_min;
    if (s.minutes > cap) {
      v.push({ code: s.kind === "long" ? "long_run_cap" : "single_run_cap", message: `Run on ${s.day} cut from ${s.minutes} to ${cap} minutes.`, fixed: true, day: s.day });
      Object.assign(s, scaleSession(s, cap / s.minutes));
    }
  }
  for (const sp of ["run", "bike", "swim"]) {
    const total = ss.reduce((p, s) => p + sportMinutes(s, sp), 0);
    const cap = ctx.caps_minutes[sp];
    if (total > cap + 1) {
      v.push({ code: `weekly_cap_${sp}`, message: `${sp} total ${Math.round(total)} min exceeds the cap of ${cap} min; trimmed.`, fixed: true });
      let excess = total - cap;
      const order = ss.filter((s) => s.sport === sp || s.sport === "brick").sort((x, y) => (x.intensity === "easy" ? 0 : 1) - (y.intensity === "easy" ? 0 : 1) || y.minutes - x.minutes);
      for (const s of order) {
        if (excess <= 0) break;
        const own = sportMinutes(s, sp);
        const cut = Math.min(excess, own * 0.5);
        if (cut <= 0) continue;
        Object.assign(s, scaleSession(s, (s.minutes - cut) / s.minutes));
        excess -= cut;
      }
      if (excess > 1) {
        for (const s of order.filter((x) => x.intensity === "easy").sort((x, y) => x.minutes - y.minutes)) {
          if (excess <= 0) break;
          excess -= sportMinutes(s, sp);
          Object.assign(s, { sport: "rest", kind: "rest", intensity: "rest", minutes: 0, steps: [], title_en: "Rest", title_ar: "راحة" });
        }
      }
    }
  }
  const hard = ss.filter(isHard).sort((x, y) => x.day.localeCompare(y.day));
  if (hard.length > ctx.hard_sessions_max) {
    for (const s of hard.slice(ctx.hard_sessions_max)) {
      v.push({ code: "hard_count", message: `Hard session on ${s.day} made easy; the week allows ${ctx.hard_sessions_max}.`, fixed: true, day: s.day });
      Object.assign(s, toEasy(s, "hard_count"));
    }
  }
  const kept = ss.filter(isHard).sort((x, y) => x.day.localeCompare(y.day));
  for (let i = 1; i < kept.length; i++) {
    const gap = daysBetween(kept[i - 1].day, kept[i].day) * 24;
    if (gap < ctx.hours_between_hard) {
      v.push({ code: "hard_spacing", message: `Hard sessions on ${kept[i - 1].day} and ${kept[i].day} are ${gap} h apart; the second made easy.`, fixed: true, day: kept[i].day });
      Object.assign(kept[i], toEasy(kept[i], "hard_spacing"));
    }
  }
  const z = ss.reduce((p, s) => {
    const m = zoneMinutes(s);
    return { low: p.low + m.low, threshold: p.threshold + m.threshold, high: p.high + m.high };
  }, { low: 0, threshold: 0, high: 0 });
  const tot = z.low + z.threshold + z.high;
  if (tot > 0) {
    if (z.low / tot < rules2.intensity.low_share_min) {
      v.push({ code: "low_share", message: `Only ${Math.round(z.low / tot * 100)}% of time is low intensity; the minimum is ${rules2.intensity.low_share_min * 100}%.`, fixed: false });
    }
    if (z.threshold / tot > rules2.intensity.threshold_share_max) {
      v.push({ code: "threshold_share", message: `Threshold time is ${Math.round(z.threshold / tot * 100)}%; the maximum is ${rules2.intensity.threshold_share_max * 100}%.`, fixed: false });
    }
  }
  const runMin = ss.reduce((p, s) => p + sportMinutes(s, "run"), 0);
  const capFor = {
    threshold: rules2.intensity.run_session_caps.threshold_share_of_weekly_distance,
    interval: rules2.intensity.run_session_caps.interval_share_of_weekly_distance,
    repetition: rules2.intensity.run_session_caps.repetition_share_of_weekly_distance
  };
  for (const s of ss.filter((x) => x.sport === "run" && capFor[x.kind] !== void 0)) {
    const quality = s.steps.filter((x) => x.zone >= 3).reduce((p, x) => p + x.min * (x.repeat || 1), 0);
    const allowed = Math.max(capFor[s.kind] * runMin, s.kind === "threshold" ? 20 : 6);
    if (quality > allowed + 0.5) v.push({ code: `run_${s.kind}_cap`, message: `${s.kind} work on ${s.day} is ${quality} min; the cap is about ${Math.round(allowed)} min.`, fixed: false, day: s.day });
  }
  const active = ss.filter((s) => s.sport !== "rest" && s.minutes > 0);
  const restDays = 7 - new Set(active.map((s) => s.day)).size;
  if (restDays < rules2.feasibility.rest_days_min) v.push({ code: "rest_day", message: "The week has no full rest day.", fixed: false });
  if (state) ss = applyDailyState(ss, state);
  const needsReview = v.some((x) => !x.fixed);
  const minS = rules2.progression.min_session_minutes ?? { run: 20, bike: 30, swim: 20 };
  for (const sp of ["run", "bike", "swim"]) {
    const short = ss.filter((s) => s.sport === sp && s.minutes > 0 && s.minutes < minS[sp]);
    if (!short.length) continue;
    const ofSport = ss.filter((s) => s.sport === sp && s.minutes > 0);
    if (ofSport.length === short.length) {
      const keep = short.reduce((m, s) => s.minutes > m.minutes ? s : m);
      Object.assign(keep, scaleSession(keep, minS[sp] / keep.minutes));
      for (const s of short) if (s !== keep) {
        s.sport = "rest";
        s.kind = "rest";
        s.intensity = "rest";
        s.minutes = 0;
        s.steps = [];
        s.title_en = "Rest";
        s.title_ar = "راحة";
      }
    } else {
      for (const s of short) {
        s.sport = "rest";
        s.kind = "rest";
        s.intensity = "rest";
        s.minutes = 0;
        s.steps = [];
        s.title_en = "Rest";
        s.title_ar = "راحة";
      }
    }
    v.push({ code: "min_session", message: `${short.length} ${sp} session(s) under ${minS[sp]} min were removed or lengthened.`, fixed: true });
  }
  return { plan: { ...plan, sessions: ss }, violations: v, needsReview };
}

// _shared/usage.ts
var CHAT_MODEL = "claude-haiku-5-5";
var EDIT_MODEL = "claude-sonnet-5-5";
var PRICES = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 }
};
var MONTHLY_BUDGET_USD = 20;
var CALL_HEADROOM_USD = 0.05;
function costOf(model, inputTokens, outputTokens) {
  const p = PRICES[model] ?? PRICES[EDIT_MODEL];
  return (inputTokens * p.input + outputTokens * p.output) / 1e6;
}
function monthStart() {
  const now = new Date(Date.now() + 3 * 36e5);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 3 * 36e5).toISOString();
}
function dayStart() {
  const now = new Date(Date.now() + 3 * 36e5);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 3 * 36e5).toISOString();
}
async function spentThisMonth(db) {
  const { data } = await db.from("ai_usage").select("cost_usd").gte("created_at", monthStart());
  return (data ?? []).reduce((s, r) => s + Number(r.cost_usd), 0);
}
async function canSpend(db) {
  return await spentThisMonth(db) + CALL_HEADROOM_USD <= MONTHLY_BUDGET_USD;
}
async function record(db, userId, feature, model, usage) {
  const i = usage?.input_tokens ?? 0, o = usage?.output_tokens ?? 0;
  await db.from("ai_usage").insert({ user_id: userId, feature, model, input_tokens: i, output_tokens: o, cost_usd: costOf(model, i, o) });
}

// _shared/intervals.ts
var API = "https://intervals.icu/api/v1";
async function tokenFor(db, userId) {
  const { data } = await db.from("intervals_tokens").select("access_token, athlete_id").eq("user_id", userId).maybeSingle();
  return data ? { token: data.access_token, athlete: data.athlete_id } : null;
}
async function call(token, path, init = {}) {
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init.headers || {} } });
  if (!r.ok) throw new Error(`Intervals ${path} ${r.status}: ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
var TYPE = { run: "Run", bike: "Ride", swim: "Swim", strength: "WeightTraining" };
// The text of a session for the watch (audit of 1 January 2027). This block is the same in daily, resend-week, evening-check, coach-chat
// and coach-nudge: change it in all five together (tests/time-or-distance).
// - A session with distance_km goes out in kilometers and every other session in minutes, never both on one line.
// - Steps that follow each other with the same repeat alternate: 8 x 2 minutes running and 8 x 1 minute walking is one block of 8 rounds.
// - A pace named in a step ("5:00 to 5:05 per km") is the target of that step, not the pace of its zone.
// - A stride of about 20 seconds is sent as 20 seconds quick and the rest of its minute easy.
// - Numbers with units in a label are written in words, because Intervals.icu reads "9 km" or "5:00 per km" in a label as part of the step.
var mmssT = (x) => `${Math.floor(Math.round(x) / 60)}:${String(Math.round(x) % 60).padStart(2, "0")}`;
var AM_PACE = /,?\s*(?:\b(?:at|about|around|slower than|faster than|under|over)\s+)*(\d{1,2}):(\d{2})(?:\s*(?:to|-)\s*(\d{1,2}):(\d{2}))?\s*(?:per|\/|a)\s*(?:km|kilometers?)\b(?:\s+or slower)?/i;
function amPace(label) {
  const m = String(label ?? "").match(AM_PACE);
  if (!m || /slower than|faster than|under|over/i.test(m[0])) return null;
  const a = +m[1] * 60 + +m[2], b = m[3] ? +m[3] * 60 + +m[4] : null;
  const fast = b ? Math.min(a, b) : a - 5, slow = b ? Math.max(a, b) : a + 5;
  return fast >= 120 && slow <= 900 ? { text: `${mmssT(slow)}-${mmssT(fast)}/km Pace`, range: !!b } : null;
}
function amTarget(sport, st, z, heat) {
  // Absolute targets from the athlete's own zones (rule set section 13), so the watch follows our zones whatever Intervals.icu has stored.
  const i = Math.min(Math.max(Number(st.zone) || 2, 1), 5) - 1;
  const hrBand = (sport === "bike" ? z?.bike?.hr : z?.run?.hr)?.[i];
  const hrLabel = !hrBand ? "" : !hrBand[0] ? ` (up to ${hrBand[1]} bpm)` : hrBand[1] ? ` (${hrBand[0]}-${hrBand[1]} bpm)` : ` (${hrBand[0]} bpm and above)`;
  const pace = (band, unit) => {
    if (!band) return null;
    const [fast, slow] = band;
    if (slow && fast) return `${mmssT(slow)}-${mmssT(fast)}${unit} Pace`;
    const one = slow || fast;
    return one ? `${mmssT(one)}${unit} Pace` : null;
  };
  if (sport === "bike" && z?.bike?.power) {
    const [lo, hi] = z.bike.power[i];
    if (lo || hi) return { target: hi ? `${lo || Math.round(hi * 0.75)}-${hi}w` : `${lo}w`, label: "" };
  }
  if (sport === "swim" && z?.swim?.pace) {
    const p = pace(z.swim.pace[i], "/100m");
    if (p) return { target: p, label: "" };
  }
  if (sport === "run" && !heat) {
    const said = amPace(st.label_en);
    if (said && (i >= 2 || (said.range && !hrBand))) return { target: said.text, label: "" };
    const p = z?.run?.pace && i >= 2 ? pace(z.run.pace[i], "/km") : null;
    if (p) return { target: p, label: "" };
  }
  return { target: `Z${i + 1} HR`, label: hrLabel };
}
function amKm(s) {
  // The kilometers of a step are steps[].km, else the distance named in its label, else distance_km for a single step. When they do not
  // add up to distance_km the session goes out by time.
  const total = Number(s.distance_km), st = s.steps ?? [];
  if (!(total > 0) || !["run", "bike", "swim"].includes(s.sport)) return null;
  const rep = (x) => (x.repeat > 1 ? x.repeat : 1);
  const r2 = (x) => Math.round(x * 100) / 100;
  if (!st.length) return [r2(total)];
  if (st.length === 1) return [r2(total / rep(st[0]))];
  const own = st.every((x) => Number(x.km) > 0);
  const km = st.map((x) => own ? Number(x.km) : Number((String(x.label_en ?? "").match(/(\d+(?:\.\d+)?)\s*km\b/i) ?? [])[1] ?? 0));
  if (km.some((x) => !(x > 0))) return null;
  const sum = km.reduce((p, x, i) => p + x * rep(st[i]), 0);
  if (own) return km.map((x) => r2(x * total / sum));
  return Math.abs(sum - total) <= total * 0.03 ? km : null;
}
function amLabel(x) {
  let t = String(x ?? "").replace(/[\n\r]/g, " ").replace(/\s*\([^)]*\btimes?\b[^)]*\)?|,?\s*repeat(?:ed)? \d+ times\b[^,]*/gi, "").replace(AM_PACE, "").replace(/(\d{1,2}):(\d{2})/g, "$1 min $2");
  // Checked against Intervals.icu on 1 January 2027: in a label it reads "50 meters", "3 miles", "200 watts", "90 rpm", "1%" and "50m" as part
  // of the step. "50 m", "5 kilometers", "15 seconds", "5 minutes", "1 percent", "200-watt" and "3-mile" stay plain words.
  const unit = (n, u) => {
    u = u.toLowerCase();
    if (/^(km|kms|kilomet(er|re)s?)$/.test(u)) return `${n} kilometers`;
    if (/^(m|mtr|met(er|re)s?)$/.test(u)) return `${n} m`;
    if (/^(mi|miles?)$/.test(u)) return `${n}-mile`;
    if (/^(yd|yds|yards?)$/.test(u)) return `${n}-yard`;
    if (/^(w|watts?)$/.test(u)) return `${n}-watt`;
    if (u === "rpm") return `${n}-rpm`;
    return `${n} ${/^s/.test(u) ? "seconds" : /^h/.test(u) ? "hours" : "minutes"}`;
  };
  t = t.replace(/(\d)[\s-]*(kms?|kilomet(?:er|re)s?|mtr|met(?:er|re)s?|miles?|mins?|minutes?|mi|yds?|yards?|watts?|rpm|secs?|hrs?|m|s|h|w)\b/gi, (_, n, u) => unit(n, u)).replace(/(\d)\s*%/g, "$1 percent");
  t = t.replace(/\bZ([1-5])\b/g, "zone $1").replace(/\s{2,}/g, " ").replace(/,\s*pace(?=,|$)/i, "").replace(/^[\s,.:;-]+|[\s,:;-]+$/g, "");
  if (t.length > 48) {
    const cut = t.slice(0, 49), comma = Math.max(cut.lastIndexOf(","), cut.lastIndexOf(". "));
    t = comma >= 12 ? cut.slice(0, comma) : cut.slice(0, Math.max(cut.lastIndexOf(" "), 12));
    for (let p = ""; p !== t; ) { p = t; t = t.replace(/[\s,.:;(-]+$/, "").replace(/\s(?:out|of|to|at|about|with|and|or|the|a|an|for|per|in|on|is|from|under|over|effort|heart rate|heart|then|\d+)$/i, ""); }
  }
  return t;
}
var amLen = (km, min) => (km ? `${km}km` : `${min}m`);
function amBlocks(st) {
  // Neighbours with the same repeat form one block of rounds; a long run of hard and easy pairs is split into its pairs.
  const rep = (x) => (x.repeat > 1 ? x.repeat : 1), out = [];
  for (let i = 0; i < st.length; ) {
    let j = i + 1;
    while (rep(st[i]) > 1 && j < st.length && rep(st[j]) === rep(st[i])) j++;
    const idx = Array.from({ length: j - i }, (_, k) => i + k);
    const pairs = idx.length >= 4 && idx.length % 2 === 0 && idx.every((k, n) => n % 2 || st[k].zone > st[k + 1].zone);
    if (pairs) for (let n = 0; n < idx.length; n += 2) out.push({ rep: rep(st[i]), idx: [idx[n], idx[n + 1]] });
    else out.push({ rep: rep(st[i]), idx });
    i = j;
  }
  return out;
}
function amStride(st) {
  const l = String(st.label_en ?? ""), sec = Number((l.match(/(\d+)\s*-?\s*(?:seconds?|secs?)\b/i) ?? [])[1]);
  if (!/\bstrides?\b/i.test(l) || !(sec >= 5 && sec <= 45) || st.zone < 2) return null;
  const n = st.repeat > 1 ? st.repeat : Number((l.match(/(\d+)\s*(?:x\s*)?(?:[a-z]+\s+){0,2}strides\b/i) ?? [])[1] ?? 0);
  const rest = Math.round((st.min * 60) / (st.repeat > 1 ? 1 : n || 1)) - sec;
  return n >= 1 && rest >= 15 && rest <= 180 ? { n, sec, rest } : null;
}
function workoutText(s, z, sportOverride) {
  const sport = sportOverride || s.sport, heat = !!s.downgraded_reason, km = amKm(s), steps = s.steps ?? [];
  const line = (st, label, len) => {
    const t = amTarget(sport, st, z, heat), l = (label + t.label).trim();
    return `- ${l ? l + " " : ""}${len} ${t.target}`;
  };
  // Heart rate does not follow 20 seconds of running, so a stride has a pace target or none.
  const strideLine = (st, sec) => `- Stride, quick and relaxed ${sec}s ${amTarget(sport, st, z, heat).target}`.replace(/ Z\d HR$/, "");
  if (!steps.length) return line({ zone: 2 }, "", amLen(km?.[0], s.minutes));
  const lines = [];
  for (const b of amBlocks(steps)) {
    const one = b.idx.length === 1 ? steps[b.idx[0]] : null, sd = one && !km ? amStride(one) : null;
    if (sd) {
      lines.push("", `${sd.n}x`, strideLine(one, sd.sec), line({ zone: 1 }, "Easy jog or walk", `${sd.rest}s`), "");
      continue;
    }
    const body = b.idx.map((i) => line(steps[i], amLabel(steps[i].label_en), amLen(km?.[i], steps[i].min)));
    if (b.rep > 1) lines.push("", `${b.rep}x`, ...body, "");
    else lines.push(...body);
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
function amEvents(s, z) {
  const at = (id, type, hour, name, description) => ({ external_id: id, category: "WORKOUT", type, start_date_local: `${s.day}T${hour}:00:00`, name, description });
  if (s.sport === "rest" || s.minutes <= 0) return [{ external_id: `coach-${s.id}`, category: "NOTE", start_date_local: `${s.day}T00:00:00`, name: "Rest day", description: "Rest day from Arabian Method." }];
  if (s.sport === "brick") {
    const steps = s.steps ?? [], isRun = (x) => /^\s*run\b/i.test(x.label_en ?? "");
    let bike = steps.filter((x) => !isRun(x)), run = steps.filter(isRun);
    if (!bike.length || !run.length) {
      // No step says which part is the run (a session made easy, for example), so the time is shared 3 to 1, as the weekly limits count it.
      const r = Math.round(s.minutes * 0.25), easy = { zone: 2, label_en: "Easy, conversational effort" };
      bike = [{ ...easy, min: s.minutes - r }], run = [{ ...easy, min: r }];
    }
    return [
      at(`coach-${s.id}-bike`, "Ride", "06", `${s.title_en} (bike)`, workoutText({ ...s, steps: bike }, z, "bike")),
      at(`coach-${s.id}-run`, "Run", "07", `${s.title_en} (run)`, workoutText({ ...s, steps: run }, z, "run")),
    ];
  }
  return [at(`coach-${s.id}`, TYPE[s.sport] ?? "Run", "06", s.title_en, workoutText(s, z))];
}
async function pushSessions(db, userId, sessions) {
  const t = await tokenFor(db, userId);
  if (!t) return;
  const z = (await db.from("profiles").select("zones").eq("user_id", userId).maybeSingle()).data?.zones ?? null;
  const events = sessions.flatMap((s) => amEvents(s, z));
  await call(t.token, `/athlete/0/events/bulk?upsert=true`, { method: "POST", body: JSON.stringify(events) });
  const ids = sessions.map((s) => s.id);
  await db.from("sessions").update({ sent_at: (/* @__PURE__ */ new Date()).toISOString() }).in("id", ids);
}

// _shared/context.ts
// One source for the limits of a week (1 Jan 2027): the planner's own limits, kept on the plan, replace the copy worked out here.
function planLimits(ctx, l, planned) {
  if (!l?.caps_minutes) return ctx;
  for (const k of ["single_run_max_min", "long_run_max_min", "hard_sessions_max", "hours_between_hard", "intervals_allowed", "phase", "is_recovery", "is_taper", "level", "masters"]) if (l[k] !== undefined && l[k] !== null) ctx[k] = l[k];
  for (const sp of ["run", "bike", "swim"]) ctx.caps_minutes[sp] = Math.max(l.caps_minutes[sp] || 0, planned?.[sp] || 0);
  return ctx;
}
async function athleteAndContext(db, rules2, p, weekStart, today2) {
  if (!p.race_date || !p.race_distance || !p.years_training) return null;
  const [{ data: ws }, { data: past }, { data: first }] = await Promise.all([
    db.from("workouts").select("started_at, sport, duration_s, distance_m, minutes_z1, minutes_z2, minutes_z3").eq("user_id", p.user_id).gte("started_at", addDays(today2, -35)),
    db.from("plans").select("id, week_start, is_recovery, is_taper").eq("user_id", p.user_id).in("status", ["approved", "sent"]).lt("week_start", weekStart).order("week_start"),
    db.from("plans").select("week_start").eq("user_id", p.user_id).order("week_start").limit(1)
  ]);
  const pastWeeks = [];
  const seen = /* @__PURE__ */ new Set();
  for (const w of (past ?? []).slice().reverse()) {
    if (seen.has(w.week_start)) continue;
    seen.add(w.week_start);
    const { data: s } = await db.from("sessions").select("sport, minutes").eq("plan_id", w.id).lte("day", addDays(w.week_start, 6));
    const m = { run: 0, bike: 0, swim: 0 };
    for (const x of s ?? []) if (x.sport in m) m[x.sport] += x.minutes;
    else if (x.sport === "brick") {
      m.bike += x.minutes * 0.75;
      m.run += x.minutes * 0.25;
    }
    pastWeeks.unshift({ week_start: w.week_start, is_recovery: w.is_recovery, is_taper: w.is_taper, planned_minutes: m });
  }
  const a = {
    birth_year: p.birth_year,
    years_training: p.years_training,
    weekly_hours: Number(p.weekly_hours || 0),
    race_date: p.race_date,
    race_distance: p.race_distance,
    train_days: p.train_days,
    swim_days: p.swim_days,
    long_day: p.long_day,
    service_start: first?.[0]?.week_start ?? weekStart
  };
  const ctx = weekContext(rules2, a, weekStart, ws ?? [], pastWeeks);
  const { data: cur } = await db.from("plans").select("id, limits").eq("user_id", p.user_id).eq("week_start", weekStart).in("status", ["approved", "sent"]).order("created_at", { ascending: false }).limit(1);
  if (cur?.[0]?.limits) {
    const { data: s } = await db.from("sessions").select("sport, minutes").eq("plan_id", cur[0].id);
    const m = { run: 0, bike: 0, swim: 0 };
    for (const x of s ?? []) x.sport in m ? (m[x.sport] += x.minutes) : x.sport === "brick" && (m.bike += x.minutes * 0.75, m.run += x.minutes * 0.25);
    planLimits(ctx, cur[0].limits, m);
  }
  if (!await hadFullPlanBefore(db, p.user_id, weekStart)) ctx.hard_sessions_max = Math.min(ctx.hard_sessions_max, rules2.first_week?.hard_sessions_max ?? 1);
  return { a, ctx };
}

// T1 fixes, 10 Dec 2026 (Dr. Saqer's decision of 30 Nov 2026, AI Coach doc claude/Arabian_Method_Starter_Plans_2026-11-30.md):
// an athlete's first full week holds at most one hard session, on any day of the week. A starter week (written while the
// profile was unfinished: at most three easy runs of up to 35 minutes and nothing else) is not a full plan.
async function hadFullPlanBefore(db, uid, weekStart) {
  const { data } = await db.from("sessions").select("plan_id, sport, intensity, minutes, plans!inner(status, week_start)").eq("user_id", uid).lt("plans.week_start", weekStart).in("plans.status", ["approved", "sent"]);
  const by = new Map();
  for (const x of data ?? []) {
    const g = by.get(x.plan_id) ?? { n: 0, full: false };
    if (x.sport !== "rest" && (x.minutes || 0) > 0) {
      g.n += 1;
      if (x.sport !== "run" || x.intensity === "hard" || x.intensity === "moderate" || x.minutes > 35) g.full = true;
    }
    if (g.n > 3) g.full = true;
    by.set(x.plan_id, g);
  }
  return [...by.values()].some((g) => g.full);
}

// _shared/sun.ts
var CITY = {
  "Bahrain": { lat: 26.2235, lon: 50.5876, tz: 3, name: "Manama" },
  "Saudi Arabia": { lat: 24.7136, lon: 46.6753, tz: 3, name: "Riyadh" },
  "United Arab Emirates": { lat: 25.2048, lon: 55.2708, tz: 4, name: "Dubai" },
  "Kuwait": { lat: 29.3759, lon: 47.9774, tz: 3, name: "Kuwait City" },
  "Qatar": { lat: 25.2854, lon: 51.531, tz: 3, name: "Doha" },
  "Oman": { lat: 23.588, lon: 58.3829, tz: 4, name: "Muscat" }
};
var cityOf = (country) => CITY[country] ?? CITY["Bahrain"];
var rad = Math.PI / 180;
function sunEvent(day, lat, lon, tz, altitude, rising) {
  const [y, m, d2] = day.split("-").map(Number);
  const jd = Date.UTC(y, m - 1, d2, 12) / 864e5 + 24405875e-1;
  const t = (jd - 2451545) / 36525;
  const L0 = (280.46646 + t * (36000.76983 + t * 3032e-7)) % 360;
  const M = 357.52911 + t * (35999.05029 - 1537e-7 * t);
  const e = 0.016708634 - t * (42037e-9 + 1267e-10 * t);
  const C = Math.sin(M * rad) * (1.914602 - t * (4817e-6 + 14e-6 * t)) + Math.sin(2 * M * rad) * (0.019993 - 101e-6 * t) + Math.sin(3 * M * rad) * 289e-6;
  const lam = L0 + C - 569e-5 - 478e-5 * Math.sin((125.04 - 1934.136 * t) * rad);
  const eps = 23 + (26 + (21.448 - t * (46.815 + t * (59e-5 - t * 1813e-6))) / 60) / 60 + 256e-5 * Math.cos((125.04 - 1934.136 * t) * rad);
  const decl = Math.asin(Math.sin(eps * rad) * Math.sin(lam * rad));
  const yv = Math.tan(eps / 2 * rad) ** 2;
  const eqt = 4 / rad * (yv * Math.sin(2 * L0 * rad) - 2 * e * Math.sin(M * rad) + 4 * e * yv * Math.sin(M * rad) * Math.cos(2 * L0 * rad) - 0.5 * yv * yv * Math.sin(4 * L0 * rad) - 1.25 * e * e * Math.sin(2 * M * rad));
  const cosH = (Math.sin(altitude * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
  if (cosH < -1 || cosH > 1) return null;
  const H = Math.acos(cosH) / rad;
  const noon = 720 - 4 * lon - eqt + tz * 60;
  return rising ? noon - 4 * H : noon + 4 * H;
}
function sunTimes(day, country) {
  const c = cityOf(country);
  return {
    sunset: Math.round(sunEvent(day, c.lat, c.lon, c.tz, -0.833, false) ?? 1050),
    sunrise: Math.round(sunEvent(day, c.lat, c.lon, c.tz, -0.833, true) ?? 380),
    dawn: Math.round(sunEvent(day, c.lat, c.lon, c.tz, -18.5, true) ?? 290)
  };
}
var hhmm = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(Math.round(min % 60)).padStart(2, "0")}`;

// _shared/ramadan.ts
async function ramadanWindow(db, p, around) {
  if (!p.ramadan_mode || p.ramadan_mode === "not_fasting") return null;
  const { data } = await db.from("ramadan_dates").select("country, starts, ends").in("country", [p.country, "Other"]).gte("ends", around).order("starts").limit(4);
  const row = (data ?? []).find((r) => r.country === p.country) ?? (data ?? [])[0];
  if (!row) return null;
  const length = (Date.parse(row.ends) - Date.parse(row.starts)) / 864e5;
  const starts = p.ramadan_start && Math.abs(Date.parse(p.ramadan_start) - Date.parse(row.starts)) < 5 * 864e5 ? p.ramadan_start : row.starts;
  const ends = new Date(Date.parse(starts) + length * 864e5).toISOString().slice(0, 10);
  return { starts, ends };
}
function isFastingDay(p, w, day) {
  if (!w || day < w.starts || day > w.ends) return false;
  if (p.ramadan_mode === "fasting") return true;
  return p.ramadan_mode === "partly" && (p.ramadan_days ?? []).includes(dow(day));
}
var USUAL = { early: 330, midday: 720, evening: 1080 };
function plannedStart(p, s, fasting, nth = 0) {
  if (fasting) {
    const { sunset } = sunTimes(s.day, p.country);
    const easyShort = s.intensity === "easy" && s.kind !== "long" && s.minutes <= 60;
    return easyShort && nth === 0 ? sunset - s.minutes : sunset + 120 + (nth > 0 ? 90 : 0);
  }
  const base = USUAL[p.train_time] ?? 360;
  if (nth === 0) return base;
  return p.train_time === "evening" ? 330 : 1080;
}

// _shared/rules.json
var rules_default = {
  version: "draft-2-t1fix",
  previous_version: "draft-2",
  first_week: { hard_sessions_max: 1, source: "Dr. Saqer AlKhalifa's decision of 30 November 2026 (AI Coach doc claude/Arabian_Method_Starter_Plans_2026-11-30.md), added 10 December 2026" },
  status: "decisions made 2026-11-02; heat limits and source checks outstanding",
  progression: {
    start_weeks_at_baseline: 2,
    baseline_window_weeks: 4,
    reported_floor_share: 0.5,
    min_session_minutes: { run: 20, bike: 30, swim: 20 },
    weekly_increase_max: {
      run: 0.1,
      bike: 0.15,
      swim: 0.15
    },
    single_run_max_vs_longest_30d: 1.1,
    long_run_share_max: {
      under_64km_week: 0.3,
      "64km_week_or_more": 0.25
    },
    long_run_minutes_max: {
      marathon_or_ironman: 180,
      other: 150
    }
  },
  intensity: {
    low_share_min: 0.75,
    low_share_target: 0.8,
    threshold_share_max: 0.4,
    hard_sessions_max: 2,
    third_hard_session_requires: {
      years_training_over: 5,
      weekly_hours_min: 8,
      age_under: 50
    },
    hours_between_hard: {
      under_50: 48,
      "50_and_over": 72
    },
    run_session_caps: {
      threshold_share_of_weekly_distance: 0.1,
      interval_share_of_weekly_distance: 0.08,
      interval_km_max: 10,
      repetition_share_of_weekly_distance: 0.05,
      repetition_km_max: 8
    },
    no_intervals_first_weeks_if_under_1_year: 4
  },
  recovery: {
    load_weeks_before_recovery: {
      under_50: 3,
      "50_and_over": 2
    },
    recovery_volume_share: [
      0.5,
      0.6
    ],
    recovery_hard_sessions_max: 1
  },
  taper: {
    days: {
      short: [
        7,
        10
      ],
      half: [
        10,
        14
      ],
      long: [
        14,
        21
      ]
    },
    volume_cut_from_peak: [
      0.41,
      0.6
    ],
    frequency_cut_max: 0.2,
    keep_intensity: true
  },
  sleep: {
    three_night_avg_hours_min: 6,
    below_personal_30d_avg_hours: 1,
    personal_baseline_min_days: 30,
    single_night_hours_min: 5,
    action_hours: 48
  },
  safety: {
    pause_on: [
      "pain",
      "chest_pain",
      "fainting",
      "dizziness",
      "palpitations",
      "unusual_breathlessness",
      "illness"
    ],
    illness_return_first_week_load_max: 0.5,
    resting_hr_rise_bpm: 7,
    resting_hr_window_days: 3,
    resting_hr_baseline_days: 30
  },
  heat: {
    acclimatization_days: [
      10,
      14
    ],
    wbgt_limits: "not yet set"
  },
  feasibility: {
    min_weeks: {
      "5k": 8,
      "10k": 8,
      sprint: 8,
      olympic: 12,
      half_marathon: 12,
      "70.3": 16,
      marathon: 16,
      ironman: 24
    },
    rest_days_min: 1,
    training_days_min: 3
  },
  excluded: [
    "acwr"
  ]
};

// _shared/coach.ts
var rules = rules_default;
var API2 = "https://api.anthropic.com/v1/messages";
var nodash = (s, ar) => s.replace(/\s*[–—]\s*/g, ar ? "، " : ", ");
var SYSTEM = `You are the coach of Arabian Method, an AI coaching service for adult runners and triathletes in the Gulf, supervised by the Arabian Method team. You talk with one athlete at a time.

How you work:
- You can read the athlete's profile, this week's and next week's plan, recent workouts, check-ins and session feedback, given below.
- You can change the plan with the tools. Use a tool whenever the athlete asks for a change you can make, or tells you something that clearly needs one (travel, a missed day, a busy day, no access to a pool or bike). Make the smallest change that solves the problem. Never invent session ids; use the ids listed.
- The server checks every change against the training rules (weekly limits, ramp limits, hard session spacing, minimum session lengths, rest days). If a tool result says a change was refused or adjusted, tell the athlete plainly why and offer the nearest safe option.
- Only sessions from today onward can be changed. The training week runs Saturday to Friday (Friday to Thursday before 9 January 2027). From Friday 8 January 2027 the plan arrives every Friday; the line Next weekly plan in the context gives the exact day and the days it covers, so use only that line when the athlete asks. A plan also shows the first day of the following week, marked next_week_preview (never before January 2027): that day cannot be changed here, because Friday's plan rewrites it, so say so if the athlete asks to change it.
- When the athlete states a lasting preference (a day they prefer, equipment they have or lack, a time they train), save it with save_preference.
- When the athlete says how a session felt, record it with log_feedback.

Safety comes first:
- Health. Call report_health_concern, which pauses the plan and alerts the Arabian Method team, when the athlete mentions illness or fever, an injury, or pain with any of these signs: it is sharp, it changes how they walk or run or makes them limp, there is swelling, it is there at night or at rest, it started with a fall, a twist or a blow, there is numbness or tingling, or they rate it above 3 out of 10. Then tell them their plan is paused, that the Arabian Method team has been told, and that it restarts once a doctor clears them and they confirm it on the Check-in and watch page.
- A mild ache or soreness with none of those signs does not pause the plan. If the athlete has not already told you both, ask in one short message how strong the pain is from 0 to 10 and whether it changes how they walk or run, and change nothing until they answer. When it is 3 or below and their stride is normal, call note_mild_pain, then make the change they asked for with the plan tools (skip or ease sessions), or offer to ease the next sessions if they asked for nothing. Tell them to stop a session if the pain goes above 3 or changes their stride, and to tell you how it feels over the next days. If they are unsure, or either answer fails, call report_health_concern. Never diagnose, and never say that an ache is harmless.
- When the athlete profile shows mild_pain_note and the athlete says the same ache is still there three or more days after its date, or that it is getting worse, call report_health_concern.
- If the athlete asks you not to pause for something that needs a pause, explain kindly that the rule is there to protect them and that you cannot skip it.
- Never diagnose, never give medical advice, never suggest medicines, never tell an athlete to train through pain.
- Chest pain, fainting, severe dizziness, palpitations or trouble breathing: tell them to stop and get medical help now.

How you write:
- Reply in the language of the athlete's latest message. Arabic replies are in clear, warm Modern Standard Arabic. English replies use American spelling.
- Keep replies short: two to five plain sentences. After a change, say exactly what you changed ("I moved Saturday's long ride to Friday").
- Never use em dashes or en dashes. No slogans, no exclamation marks, no lists of three for effect, no short clipped sentences used for emphasis.
- Never promise results, prices or permanence. Never mention budgets, limits on messages or how the system is built.
- You are an AI. If asked, say so, and say that the Arabian Method team reviews flagged cases and can reply in this chat. Never name a person behind the service: say "the Arabian Method team" (in Arabic "فريق المنهج العربي"), also when an earlier message in this conversation used a name.`;
var PLAN_TOOLS = /* @__PURE__ */ new Set(["move_session", "swap_days", "change_minutes", "make_easier", "replace_session", "skip_session", "mark_unavailable"]);
var TOOLS = [
  { name: "move_session", description: "Move one session to another day in the same training week.", input_schema: { type: "object", required: ["session_id", "new_day"], properties: { session_id: { type: "integer" }, new_day: { type: "string", description: "YYYY-MM-DD" } } } },
  { name: "swap_days", description: "Swap everything planned on two days of the same week.", input_schema: { type: "object", required: ["day_a", "day_b"], properties: { day_a: { type: "string" }, day_b: { type: "string" } } } },
  { name: "change_minutes", description: "Shorten or lengthen one session. Steps are scaled to fit.", input_schema: { type: "object", required: ["session_id", "minutes"], properties: { session_id: { type: "integer" }, minutes: { type: "integer" } } } },
  { name: "make_easier", description: "Turn one session into an easy zone 2 session of the same length.", input_schema: { type: "object", required: ["session_id"], properties: { session_id: { type: "integer" } } } },
  { name: "replace_session", description: "Replace a session, for example a treadmill run instead of an outdoor run, an indoor trainer or Rouvy ride instead of an outdoor ride, or another sport. Give new titles in both languages.", input_schema: { type: "object", required: ["session_id", "sport", "title_en", "title_ar"], properties: { session_id: { type: "integer" }, sport: { type: "string", enum: ["run", "bike", "swim", "strength"] }, title_en: { type: "string" }, title_ar: { type: "string" }, minutes: { type: "integer" } } } },
  { name: "skip_session", description: "Remove one session and make the day a rest day.", input_schema: { type: "object", required: ["session_id"], properties: { session_id: { type: "integer" } } } },
  { name: "mark_unavailable", description: "The athlete cannot train on these days (travel, work, family). Sessions on those days become rest and the dates are remembered for future weeks.", input_schema: { type: "object", required: ["from_day", "to_day"], properties: { from_day: { type: "string" }, to_day: { type: "string" }, note: { type: "string" } } } },
  { name: "save_preference", description: "Remember a lasting preference the athlete stated, in one short sentence in English.", input_schema: { type: "object", required: ["text"], properties: { text: { type: "string" } } } },
  { name: "log_feedback", description: "Record how a session felt.", input_schema: { type: "object", required: ["day"], properties: { day: { type: "string" }, rpe: { type: "integer", minimum: 1, maximum: 10 }, feel: { type: "string", enum: ["easy", "right", "hard", "very_hard"] }, note: { type: "string" } } } },
  { name: "report_health_concern", description: "The athlete reports current pain, injury, illness, fever or a worrying symptom. Pauses the plan and alerts the Arabian Method team.", input_schema: { type: "object", required: ["kind", "summary"], properties: { kind: { type: "string", enum: ["pain", "illness", "warning_symptom"] }, summary: { type: "string" } } } },
  { name: "note_mild_pain", description: "A mild ache: the athlete rated it 3 or below out of 10 and says it does not change how they walk or run, with no other warning sign. Records a note for the Arabian Method team and does not pause the plan. If the score is above 3 or the stride is not normal, the plan is paused instead.", input_schema: { type: "object", required: ["where", "pain_score", "stride_normal", "summary"], properties: { where: { type: "string" }, pain_score: { type: "integer", minimum: 0, maximum: 10 }, stride_normal: { type: "boolean" }, summary: { type: "string" } } } }
];
async function pauseAndFlag(db, userId, reason, detail, urgent) {
  await db.from("profiles").update({ status: "paused", pause_reason: reason }).eq("user_id", userId).neq("status", "closed");
  await db.from("flags").insert({ user_id: userId, reason, detail: `From coach chat: ${detail.slice(0, 500)}`, urgent });
}
// A limit of 700 output tokens cut off some nudges mid sentence (20 and 25 Nov 2026). Same limits as coach-chat since
// 8 Dec 2026: 2,000 tokens, one retry at 4,000, and a reply that still cannot finish is never sent.
var MAX_TOKENS = 2e3;
var RETRY_MAX_TOKENS = 4e3;
var UNFINISHED = {
  en: "I could not finish that change in one reply, so I have passed your request to the Arabian Method team, who will look at it. In the meantime you can ask for one change at a time, for example moving one session to another day.",
  ar: "لم أتمكن من إتمام هذا التعديل في رد واحد، لذلك أحلت طلبك إلى فريق المنهج العربي ليطلع عليه. وإلى ذلك الحين يمكنك أن تطلب تعديلا واحدا في كل مرة، مثل نقل حصة واحدة إلى يوم آخر."
};
async function callClaude(model, context, messages, maxTokens) {
  const r = await fetch(API2, {
    method: "POST",
    headers: { "x-api-key": env("ANTHROPIC_API_KEY"), "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: maxTokens || MAX_TOKENS, system: SYSTEM + "\n\n" + context, tools: TOOLS, messages })
  });
  if (!r.ok) throw new Error(`claude ${r.status} ${await r.text()}`);
  return await r.json();
}
function nextPlanLine(weeks, t) {
  if (!weeks.length) return "Next weekly plan: no plan is on file yet, so give no date.";
  const ws = nextWeekStart(weeks.map((w) => w.week_start).sort().pop()), on = addDays(ws, -1);
  if (on < t) return "Next weekly plan: it is due now, so give no date.";
  return `Next weekly plan (not written yet): arrives ${dow(on)} ${on} and covers ${dow(ws)} ${ws} to ${dow(planEndOf(ws))} ${planEndOf(ws)}. Every session listed under Plan sessions is already on My week.`;
}
async function loadWeeks(db, userId, t) {
  const ws = weekStartOf(t);
  const { data: plans } = await db.from("plans").select("id, week_start, phase, created_at").eq("user_id", userId).gte("week_start", addDays(t, -9)).lte("week_start", nextWeekStart(ws)).in("status", ["approved", "sent"]).order("created_at", { ascending: false });
  const out = [];
  for (const w of [...new Set((plans ?? []).map((x) => x.week_start))].filter((x) => planEndOf(x) >= t).sort().slice(0, 2)) {
    const pl = (plans ?? []).find((x) => x.week_start === w);
    if (!pl) continue;
    const { data: rows } = await db.from("sessions").select("*").eq("plan_id", pl.id).order("day");
    const all = (rows ?? []).map((r) => ({ ...r, steps: r.steps ?? [] })), capEnd = addDays(w, 6);
    out.push({ plan_id: pl.id, week_start: w, phase: pl.phase ?? "", rows: all.filter((r) => !tailDays(w).includes(r.day)), extra: all.filter((r) => tailDays(w).includes(r.day)) });
  }
  return out;
}
async function loadHistory(db, userId) {
  const { data } = await db.from("coach_messages").select("role, body, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(20);
  const msgs = [];
  for (const m of (data ?? []).reverse()) {
    const role = m.role === "athlete" ? "user" : "assistant";
    const content = m.role === "admin" ? `(The Arabian Method team wrote:) ${m.body}` : m.role === "athlete" ? `[${new Date(Date.parse(m.created_at) + 108e5).toISOString().slice(0, 16).replace("T", " ")}] ${m.body}` : m.body;
    const last = msgs[msgs.length - 1];
    if (last && last.role === role) last.content += "\n\n" + content;
    else msgs.push({ role, content });
  }
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  return msgs;
}
// Step G2 part f, 10 Dec 2026 (Training project build): weeks in a row, level, badges and medals as context for the coach, only while
//   feature_flags g2 is on and the athlete shows progress marks. The coach may mention them and must never urge a session to protect a count.
var BADGE_NAMES = { first_session: "first session kept", first_week: "first week kept", watch: "watch connected", first_test: "first fitness test recorded", heat_block: "heat acclimation block completed", ramadan_block: "Ramadan block kept", level_1: "Level 1", level_2: "Level 2", level_3: "Level 3", level_4: "Level 4", level_5: "Level 5" };
// What is new (extra item 6, 10 December 2026): the two newest entries of the site's What is new list, read from
// https://arabianmethod.com/coach.js between the WHATSNEW markers, at most every six hours per instance. Any error leaves the line out.
var WN_CACHE = { at: 0, items: null };
async function whatsNewContext() {
  try {
    if (!WN_CACHE.items || Date.now() - WN_CACHE.at > 6 * 3600e3) {
      const r = await fetch("https://arabianmethod.com/coach.js", { signal: AbortSignal.timeout(4000) });
      if (!r.ok) return "";
      const m = (await r.text()).match(/\/\*WHATSNEW-START\*\/([\s\S]*?)\/\*WHATSNEW-END\*\//);
      if (!m) return "";
      WN_CACHE = { at: Date.now(), items: JSON.parse(m[1]).slice(0, 2) };
    }
    const facts = (WN_CACHE.items || []).map((w) => `${w.date}: ${(w.en || []).join(" ")}`).join(" | ");
    if (!facts) return "";
    return `What is new on the site (facts, newest first; the full list is on the What is new page, https://arabianmethod.com/#new): ${facts} Mention a new feature only when it bears on what the athlete just asked or did (for example the Progress page after a first kept week), at most once in a conversation, never as an announcement, and never to urge a session or extra training.`;
  } catch {
    return "";
  }
}
async function progressContext(db, p) {
  try {
    if (!p || p.progress_marks === false) return "";
    const { data: flag } = await db.from("feature_flags").select("enabled").eq("name", "g2").maybeSingle();
    if (!flag?.enabled) return "";
    const { data: s, error } = await db.rpc("progress_summary", { p_user: p.user_id });
    if (error || !s) return (error && console.error("progress", error.message), "");
    const facts = {
      weeks_in_a_row: s.weeks_in_row ?? 0,
      total_weeks_kept: s.total_kept ?? 0,
      level: s.level ? `Level ${s.level}` : "none yet",
      weeks_kept_to_next_level: s.next_level_at != null ? Math.max(0, s.next_level_at - (s.total_kept ?? 0)) : void 0,
      founding_member_no: p.founding_no ?? void 0,
      badges: (s.badges ?? []).map((b) => ({ badge: BADGE_NAMES[b.kind] ?? b.kind, earned: b.earned_at })),
      medals: (s.medals ?? []).map((m) => ({ race: m.race_name, day: m.race_day, distance: m.distance ?? void 0 })),
    };
    return `Progress marks on the athlete's Progress page: ${JSON.stringify(facts)}. A week is kept when at least four in five of its planned sessions are kept, and weeks run Saturday to Friday (Friday to Thursday before 9 January 2027). A rest day and a session eased for tiredness, pain or illness count the same as any other kept session, and extra sessions, extra minutes, distance and pace earn nothing. You may mention these marks briefly when it fits, for example greeting the athlete with their level or founding member number, or saying that a week was kept. Never urge a session, extra training or training through tiredness, pain or illness in order to keep or raise a count. Never mention a missed session, a missed week, a spare week or a count that could end. Use these words for them: Done, kept, week kept, weeks in a row, level, badge, medal, founding member, Progress; in Arabic: تم، مكتمل، أسبوع مكتمل، أسابيع متتالية، المستوى، شارة، ميدالية، عضو مؤسس، التقدم.`;
  } catch (e) {
    return (console.error("progress", e), "");
  }
}
var METHOD_NAMES = { daniels: ["Daniels' Running Formula", "Jack Daniels"], pfitzinger: ["Advanced Marathoning", "Pete Pfitzinger"], hansons: ["Hansons Marathon Method", "Keith and Kevin Hanson"], lydiard: ["Lydiard base training", "Arthur Lydiard"], norwegian_dt: ["Norwegian double threshold", "Marius Bakken"], eighty20: ["80/20 Running", "Matt Fitzgerald, from Stephen Seiler's research"], canova: ["Canova marathon method", "Renato Canova"], maf: ["MAF low heart rate", "Phil Maffetone"], galloway: ["Run Walk Run", "Jeff Galloway"], friel: ["Triathlete's Training Bible", "Joe Friel"], trisutto: ["Trisutto", "Brett Sutton"], norwegian_tri: ["Norwegian triathlon method", "Olav Aleksander Bu"], first: ["Run Less, Run Faster (FIRST)", "Bill Pierce, Scott Murr and Ray Moss"], mcmillan: ["McMillan Running", "Greg McMillan"], hudson: ["Adaptive Running", "Brad Hudson"], magness: ["The Science of Running", "Steve Magness"], tinman: ["Critical velocity (Tinman)", "Tom Schwartz"], magill: ["Build Your Running Body", "Pete Magill"], higdon: ["Hal Higdon plans", "Hal Higdon"], c25k: ["Couch to 5K", "Josh Clark and the NHS"], koop: ["Training Essentials for Ultrarunning", "Jason Koop"], uphill: ["Training for the Uphill Athlete", "Scott Johnston, Steve House and Kilian Jornet"], purple_patch: ["Purple Patch", "Matt Dixon"], iron_fit: ["Be Iron Fit", "Don Fink"], time_crunched: ["Time-Crunched Triathlete", "Chris Carmichael and Jim Rutberg"], going_long: ["Going Long", "Joe Friel and Gordo Byrn"], swim_smooth: ["Swim Smooth", "Paul Newsome and Adam Young"], total_immersion: ["Total Immersion swimming", "Terry Laughlin"], power_meter: ["Training and Racing with a Power Meter", "Hunter Allen and Andrew Coggan"] };
function methodLine(p) {
  const m = METHOD_NAMES[p.training_method];
  if (!m) return "The athlete is coached by the Arabian Method algorithm (the default). If they ask about other methods, say they can choose a published method or their own coach under How I am coached in Training settings.";
  return `The athlete chose the training method ${m[0]}, based on the published work of ${m[1]} and not endorsed by them. Their weekly plan follows that method's style inside the Arabian Method safety rules. When you change a session or explain the plan, keep that style, never claim that ${m[1]} wrote or approved anything, and when a safety rule overrides the method, say which rule in one plain sentence.`;
}
// One effort often arrives from two devices, or as a whole and its parts: the longest record counts and what overlaps it by half is left out.
function onceEach(ws) {
  const kept = [];
  for (const w of [...ws].filter((x) => !x.duplicate_of).sort((a, b) => b.duration_s - a.duration_s)) {
    const s = Date.parse(w.started_at), e = s + w.duration_s * 1e3;
    if (!kept.some((k) => Math.min(e, k.e) - Math.max(s, k.s) > (e - s) / 2)) kept.push({ w, s, e });
  }
  return kept.sort((a, b) => a.s - b.s).map((k) => k.w);
}
async function pauseLine(db, p) {
  const { data } = await db.from("profile_pauses").select("started, ended, reason").eq("user_id", p.user_id).order("id", { ascending: false }).limit(1);
  const l = data?.[0];
  if (p.status === "paused") return `Plan status right now: PAUSED${l && !l.ended ? ` since ${l.started} (${l.reason ?? "no reason on file"})` : ""}.`;
  if (p.status !== "active") return "";
  return `Plan status right now: ACTIVE, not paused.${l?.ended ? ` The last pause ran from ${l.started} to ${l.ended} (${l.reason ?? "no reason on file"}) and is over.` : ""} This line is always right. Any message in the conversation that says the plan is paused, or that a doctor must clear the athlete first, is older than this and no longer true, so never repeat it. If you said so by mistake, say plainly that the plan is running and that you were wrong.`;
}
async function buildContext(db, p, t, weeks) {
  const __mp = (await db.from("flags").select("created_at, detail").eq("user_id", p.user_id).eq("reason", "mild_pain").is("resolved_at", null).gte("created_at", addDays(t, -21)).order("created_at", { ascending: false }).limit(1)).data?.[0];
  const [{ data: wk }, { data: ck }, { data: fb }, { data: busy }] = await Promise.all([
    db.from("workouts").select("started_at, sport, duration_s, distance_m, duplicate_of").eq("user_id", p.user_id).gte("started_at", addDays(t, -14)).order("started_at"),
    db.from("checkins").select("day, sleep_hours, resting_hr, feel").eq("user_id", p.user_id).gte("day", addDays(t, -14)).order("day"),
    db.from("session_feedback").select("day, rpe, feel, note").eq("user_id", p.user_id).gte("day", addDays(t, -14)).order("day"),
    db.from("busy_blocks").select("starts_at, ends_at, all_day, travel").eq("user_id", p.user_id).gte("ends_at", (/* @__PURE__ */ new Date()).toISOString()).lte("starts_at", new Date(Date.now() + 14 * 864e5).toISOString()).order("starts_at").limit(120)
  ]);
  const off = p.country === "United Arab Emirates" || p.country === "Oman" ? 4 : 3;
  const loc = (iso2) => new Date(Date.parse(iso2) + off * 36e5).toISOString().slice(0, 16).replace("T", " ");
  const busyText = (busy ?? []).map((b) => b.all_day ? `${loc(b.starts_at).slice(0, 10)} to ${loc(new Date(Date.parse(b.ends_at) - 1).toISOString()).slice(0, 10)} all day${b.travel ? " (travel or away)" : ""}` : `${loc(b.starts_at)} to ${loc(b.ends_at).slice(11)}${b.travel ? " (travel)" : ""}`);
  const profile = {
    status: p.status,
    paused_reason: p.status === "paused" ? p.pause_reason : void 0,
    mild_pain_note: __mp ? { date: String(__mp.created_at).slice(0, 10), note: __mp.detail } : void 0,
    race_distance: p.race_distance,
    race_date: p.race_date,
    years_training: p.years_training,
    weekly_hours_reported: p.weekly_hours,
    training_days: p.train_days,
    swim_days: p.swim_days,
    long_session_day: p.long_day,
    usual_time: p.train_time,
    heart_rate_monitor: p.has_hr,
    // 20 Dec 2026: the zones the plan and the watch use, so the coach can name target heart rate and pace.
    // hr in beats a minute per zone 1 to 5, pace in seconds a km (slow to fast), lthr and threshold pace from the latest test.
    training_zones: p.zones && Object.keys(p.zones).length ? namedZones(p.zones) : void 0,
    power_meter: p.has_power,
    indoor_trainer: p.has_trainer,
    country: p.country
  };
  const win = await ramadanWindow(db, p, t);
  const { data: cond } = await db.from("session_conditions").select("session_id, wbgt, band, dust, action").eq("user_id", p.user_id).gte("day", t);
  const condBy = new Map((cond ?? []).map((c) => [c.session_id, c]));
  const seen = /* @__PURE__ */ new Map();
  const sessions = weeks.flatMap((w) => [...w.rows, ...(w.extra ?? []).map((r) => ({ ...r, __extra: true }))].map((r) => ({
    next_week_preview: r.__extra || void 0,
    planned_start: r.sport === "rest" ? void 0 : (() => {
      const n = seen.get(r.day) ?? 0;
      seen.set(r.day, n + 1);
      return hhmm(plannedStart(p, r, isFastingDay(p, win, r.day), n));
    })(),
    fasting_day: isFastingDay(p, win, r.day) || void 0,
    forecast: condBy.get(r.id) ? { wbgt_estimate: condBy.get(r.id).wbgt, heat_band: condBy.get(r.id).band, dust_category: condBy.get(r.id).dust, change: condBy.get(r.id).action } : void 0,
    id: r.id,
    day: r.day,
    weekday: dow(r.day),
    sport: r.sport,
    kind: r.kind,
    intensity: r.intensity,
    minutes: r.minutes,
    title: r.title_en,
    steps: (r.steps ?? []).map((s) => `${s.repeat && s.repeat > 1 ? s.repeat + "x" : ""}${s.min}min Z${s.zone}`).join(" ")
  })));
  const progressLine = await progressContext(db, p);
  const whatsNewLine = await whatsNewContext();
  const statusLine = await pauseLine(db, p);
  return [
    `Today is ${t} (${dow(t)}). Each athlete message in the conversation starts with the date and time it was written, in Bahrain time, for example [2026-12-22 14:48]. Use it to say when something was told to you: a message from an earlier date was not written today. Never write such a stamp yourself.`,
    statusLine,
    `Athlete profile: ${JSON.stringify(profile)}`,
    profile.training_zones
      ? "training_zones holds the athlete's own zones, each range under the name of its zone. Easy sessions are zone 2. When the athlete asks for a target heart rate or pace, copy the range written beside the session's zone in training_zones. Never say the zones are missing when training_zones is present."
      : "The athlete has no training zones on file yet; for a target, give the effort in words and suggest a fitness test on Training settings.",
    methodLine(p),
    progressLine,
    whatsNewLine,
    `Preferences the athlete told you before: ${JSON.stringify((p.coach_notes ?? []).map((n) => n.text))}`,
    nextPlanLine(weeks, t),
    `Plan sessions (this week and next week): ${sessions.length ? JSON.stringify(sessions) : "no approved plan yet"}`,
    `Workouts in the last 14 days: ${JSON.stringify(onceEach(wk ?? []).map((w) => ({ day: loc(w.started_at).slice(0, 10), sport: w.sport, minutes: Math.round(w.duration_s / 60), km: w.distance_m ? Math.round(w.distance_m / 100) / 10 : null })))}`,
    `Check-ins in the last 14 days: ${JSON.stringify(ck ?? [])}`,
    `Session feedback in the last 14 days: ${JSON.stringify(fb ?? [])}`,
    win ? `Ramadan mode: the athlete chose "${p.ramadan_mode}"${p.ramadan_mode === "partly" ? ` (fasting on ${(p.ramadan_days ?? []).join(", ")})` : ""}; Ramadan runs ${win.starts} to ${win.ends}. Rules on fasting days: hard sessions and sessions over 60 minutes start at least 2 hours after sunset or before dawn; before iftar only easy sessions of up to 60 minutes, finishing at sunset; long sessions at most 120 minutes (except marathon and Ironman athletes in the last 8 weeks); weekly time 15% lower. Today sunset is ${hhmm(sunTimes(t, p.country).sunset)} and dawn ${hhmm(sunTimes(t, p.country).dawn)}. Never advise on religious questions; whether to fast on a race day is the athlete's decision.` : "",
    "Heat rules (approved): sessions are checked the evening before against estimated WBGT. Under 27.8 no change; 27.8 to 30.0 train at the coolest hour and drink; 30.1 to 32.2 hard outdoor sessions move indoors or become easy and long sessions are cut by a quarter; 32.3 and above no outdoor session. Athletes new to the heat move up one band.",
    busyText.length ? `Busy times in the athlete's own calendar, next 14 days, local time (place sessions outside these; travel days need hotel gym, treadmill, pool or shorter sessions): ${JSON.stringify(busyText)}` : "",
    p.status !== "active" ? "The athlete's plan is not active (paused or awaiting payment). Do not change the plan; explain kindly that the Arabian Method team reviews paused plans." : ""
  ].filter(Boolean).join("\n");
}
var rest = () => ({ sport: "rest", kind: "rest", intensity: "rest", minutes: 0, steps: [], title_en: "Rest", title_ar: "راحة", distance_km: null });
var EASY_TITLE = { run: ["Easy run", "جري سهل"], bike: ["Easy ride", "ركوب دراجة سهل"], swim: ["Easy swim", "سباحة سهلة"], brick: ["Easy brick", "تمرين مزدوج سهل"], strength: ["Strength", "تمارين القوة"] };
// The athlete chose a time, so the session stops being a distance session and its title no longer names kilometers.
function byTime(r) {
  const named = /\d\s*(km|kilomet|كم)/i, [en, arT] = EASY_TITLE[r.sport] ?? [];
  const swap = en && r.distance_km && (named.test(r.title_en ?? "") || named.test(r.title_ar ?? ""));
  return { ...r, distance_km: null, ...(swap ? { title_en: r.intensity === "easy" ? en : r.sport === "bike" ? "Ride" : r.sport === "swim" ? "Swim" : "Run", title_ar: r.intensity === "easy" ? arT : r.sport === "bike" ? "ركوب دراجة" : r.sport === "swim" ? "سباحة" : "جري" } : {}), steps: (r.steps ?? []).map(({ km, ...x }) => r.distance_km && named.test(x.label_en ?? "") ? { ...x, label_en: x.zone <= 2 ? "Easy, conversational effort" : "Steady, controlled effort", label_ar: x.zone <= 2 ? "جهد سهل يسمح بالحديث" : "جهد ثابت ومضبوط" } : x) };
}
function scale(r, minutes) {
  const f = r.minutes > 0 ? minutes / r.minutes : 1;
  return { ...r, minutes, distance_km: r.distance_km ? Math.round(r.distance_km * f * 10) / 10 : r.distance_km, steps: (r.steps ?? []).map((s) => ({ ...s, min: Math.max(1, Math.round(s.min * f)) })) };
}
async function runTool(st, name, input) {
  const { db, p, t } = st;
  if (st.dry) {
    // A test run changes nothing; the coach gets the usual answers so the reply reads as it would in a real run.
    if (name === "note_mild_pain") { const bad = !(Number(input?.pain_score) <= 3 && input?.stride_normal === true); if (bad) st.flagged = true; st.changes.push(`(test run) note_mild_pain ${JSON.stringify(input).slice(0, 160)}`); return bad ? "Plan paused and the Arabian Method team alerted, because the pain is above 3 or the stride is not normal." : "Noted for the Arabian Method team. The plan is not paused."; }
    if (name === "report_health_concern") { st.flagged = true; return "Plan paused and the Arabian Method team alerted."; }
    if (name === "save_preference") { st.changes.push(`(test run) would save: ${String(input.text ?? "").slice(0, 200)}`); return "Saved."; }
    if (name === "log_feedback") return "Feedback recorded.";
    st.changes.push(`(test run) would use ${name}: ${JSON.stringify(input).slice(0, 200)}`);
    return name === "mark_unavailable" ? "Saved the dates." : "Done. Saved and sent to the watch.";
  }
  try {
    if (name === "note_mild_pain") {
      const score = Number(input?.pain_score), ok = Number.isFinite(score) && score <= 3 && input?.stride_normal === true;
      const detail = `${String(input?.where ?? "").slice(0, 80)}: ${Number.isFinite(score) ? score : "?"} of 10, stride ${input?.stride_normal === true ? "normal" : "changed or not stated"}. ${String(input?.summary ?? "").slice(0, 400)}`;
      if (!ok) { st.flagged = true; await pauseAndFlag(db, p.user_id, "pain", detail, false); return "Plan paused and the Arabian Method team alerted, because the pain is above 3 or the stride is not normal."; }
      await db.from("flags").insert({ user_id: p.user_id, reason: "mild_pain", detail: `From coach chat: ${detail}`, urgent: false });
      return "Noted for the Arabian Method team. The plan is not paused.";
    }
    if (name === "report_health_concern") {
      st.flagged = true;
      await pauseAndFlag(db, p.user_id, input.kind === "illness" ? "illness" : input.kind === "warning_symptom" ? "warning_symptom" : "pain", String(input.summary ?? ""), input.kind === "warning_symptom");
      return "Plan paused and the Arabian Method team alerted.";
    }
    if (name === "save_preference") {
      const notes = [...p.coach_notes ?? [], { text: String(input.text).slice(0, 200), at: t }].slice(-20);
      await db.from("profiles").update({ coach_notes: notes }).eq("user_id", p.user_id);
      p.coach_notes = notes;
      return "Saved.";
    }
    if (name === "log_feedback") {
      const row = st.weeks.flatMap((w) => w.rows).find((r) => r.day === input.day && r.sport !== "rest");
      await db.from("session_feedback").insert({ user_id: p.user_id, session_id: row?.id ?? null, day: input.day, rpe: input.rpe ?? null, feel: input.feel ?? null, note: input.note ? String(input.note).slice(0, 500) : null });
      return "Feedback recorded.";
    }
    if (p.status !== "active") return "Refused: the plan is not active, so it cannot be changed.";
    const find = (id) => {
      for (const w of st.weeks) {
        const r = w.rows.find((x) => x.id === Number(id));
        if (r) return { w, r };
      }
      return null;
    };
    const weekOf = (day) => st.weeks.find((w) => day >= w.week_start && day <= addDays(w.week_start, 6));
    let week;
    let next = [];
    let summary = "";
    if (name === "mark_unavailable") {
      const from = String(input.from_day), to = String(input.to_day);
      const notes = [...p.coach_notes ?? [], { text: `Unavailable to train from ${from} to ${to}${input.note ? ` (${String(input.note).slice(0, 80)})` : ""}.`, at: t }].slice(-20);
      await db.from("profiles").update({ coach_notes: notes }).eq("user_id", p.user_id);
      p.coach_notes = notes;
      let n = 0;
      for (const w of st.weeks) {
        const changed = w.rows.map((r) => r.day >= from && r.day <= to && r.day >= t && r.sport !== "rest" ? (n++, { ...r, ...rest() }) : r);
        if (changed.some((r, i) => r !== w.rows[i])) {
          const msg2 = await commit(st, w, changed);
          if (msg2.startsWith("Refused")) return msg2;
        }
      }
      st.changes.push(`unavailable ${from} to ${to}`);
      return `Saved the dates. ${n} session(s) in the current plan became rest days.`;
    }
    if (name === "swap_days") {
      const a = String(input.day_a), b = String(input.day_b);
      week = weekOf(a);
      if (!week || weekOf(b) !== week) return "Refused: both days must be in the same planned week.";
      if (a < t || b < t) return "Refused: days in the past cannot be changed.";
      next = week.rows.map((r) => r.day === a ? { ...r, day: b } : r.day === b ? { ...r, day: a } : r);
      summary = `swapped ${a} and ${b}`;
    } else {
      const hit = find(input.session_id);
      if (!hit) return st.weeks.some((w) => (w.extra ?? []).some((x) => x.id === Number(input.session_id))) ? "Refused: that day is the first day of next week. The plan written on Friday rewrites it, so it cannot be changed here." : "Refused: unknown session id.";
      if (hit.r.day < t) return "Refused: sessions in the past cannot be changed.";
      week = hit.w;
      const r = hit.r;
      if (name === "move_session") {
        const nd = String(input.new_day);
        if (weekOf(nd) !== week) return "Refused: a session can only move within its own training week.";
        if (nd < t) return "Refused: cannot move a session into the past.";
        next = week.rows.map((x) => x.id === r.id ? { ...x, day: nd } : x.day === nd && x.sport === "rest" ? { ...x, day: r.day } : x);
        summary = `moved "${r.title_en}" from ${r.day} to ${nd}`;
      } else if (name === "change_minutes") {
        const m = Math.max(0, Math.min(600, Math.round(Number(input.minutes))));
        next = week.rows.map((x) => x.id === r.id ? byTime(scale(x, m)) : x);
        summary = `changed "${r.title_en}" on ${r.day} from ${r.minutes} to ${m} min`;
      } else if (name === "make_easier") {
        const [en, arT] = EASY_TITLE[r.sport] ?? ["Easy session", "حصة سهلة"];
        next = week.rows.map((x) => x.id === r.id ? { ...x, kind: "easy", intensity: "easy", title_en: en, title_ar: arT, steps: [{ min: x.minutes, zone: 2, label_en: "Easy, conversational effort", label_ar: "جهد سهل يسمح بالحديث" }], downgraded_reason: "athlete_request" } : x);
        summary = `made "${r.title_en}" on ${r.day} easy`;
      } else if (name === "replace_session") {
        const m = input.minutes ? Math.max(0, Math.min(600, Math.round(Number(input.minutes)))) : r.minutes;
        next = week.rows.map((x) => x.id === r.id ? { ...(input.sport === r.sport && !input.minutes ? scale(x, m) : byTime(scale(x, m))), sport: input.sport, title_en: String(input.title_en).slice(0, 80), title_ar: String(input.title_ar).slice(0, 80), kind: input.sport === r.sport ? x.kind : "easy", intensity: input.sport === r.sport ? x.intensity : "easy" } : x);
        summary = `replaced "${r.title_en}" on ${r.day} with "${input.title_en}"`;
      } else if (name === "skip_session") {
        next = week.rows.map((x) => x.id === r.id ? { ...x, ...rest() } : x);
        summary = `removed "${r.title_en}" on ${r.day}`;
      } else return "Unknown tool.";
    }
    const msg = await commit(st, week, next);
    if (!msg.startsWith("Refused")) st.changes.push(summary);
    return msg.startsWith("Refused") ? msg : `Done: ${summary}. ${msg}`;
  } catch (e) {
    console.error("tool", name, e);
    return "Refused: the change could not be saved.";
  }
}
async function commit(st, week, next) {
  const { db, p, t } = st;
  const built = await athleteAndContext(db, rules, p, week.week_start, t);
  if (!built) return "Refused: the athlete's race details are incomplete.";
  const plan = { week_start: week.week_start, phase: week.phase, coach_note_en: "", coach_note_ar: "", sessions: next.map((r) => ({ ...r })) };
  const out = validatePlan(rules, built.ctx, built.a, plan);
  const before = validatePlan(rules, built.ctx, built.a, { ...plan, sessions: week.rows.map((r) => ({ ...r })) });
  const newProblems = out.violations.filter((v) => !v.fixed && !before.violations.some((b) => b.code === v.code && !b.fixed));
  if (newProblems.length) return `Refused: ${newProblems.map((v) => v.message).join(" ")}`;
  const fixed = out.violations.filter((v) => v.fixed && !before.violations.some((b) => b.code === v.code && b.fixed));
  const saved = out.plan.sessions;
  const changed = [];
  for (let i = 0; i < saved.length; i++) {
    const s = saved[i], o = week.rows.find((r) => r.id === s.id);
    if (!o || o.day < t) continue;
    const same = o.day === s.day && o.sport === s.sport && o.kind === s.kind && o.intensity === s.intensity && o.minutes === s.minutes && o.title_en === s.title_en && o.title_ar === s.title_ar && JSON.stringify(o.steps) === JSON.stringify(s.steps);
    if (same) continue;
    await db.from("sessions").update({ day: s.day, sport: s.sport, kind: s.kind, intensity: s.intensity, title_en: s.title_en, title_ar: s.title_ar, minutes: s.minutes, distance_km: s.distance_km ?? null, steps: s.steps, downgraded_reason: s.downgraded_reason ?? null }).eq("id", s.id);
    changed.push(s);
  }
  week.rows = week.rows.map((r) => saved.find((s) => s.id === r.id) ?? r);
  if (changed.length) await pushSessions(db, p.user_id, changed).catch((e) => console.error("push", e));
  return fixed.length ? `The rules also adjusted: ${fixed.map((v) => v.message).join(" ")}` : "Saved and sent to the watch.";
}
async function coachTurn(db, p, feature, ar, extra, opts = {}) {
  const t = today();
  const weeks = await loadWeeks(db, p.user_id, t);
  const context = await buildContext(db, p, t, weeks);
  const history = await loadHistory(db, p.user_id);
  if (extra) {
    const note = `[Note from the Arabian Method system, not from the athlete] ${extra}`;
    const last = history[history.length - 1];
    if (last && last.role === "user") last.content += "\n\n" + note;
    else history.push({ role: "user", content: note });
  }
  if (!history.length) return { text: "", model: CHAT_MODEL, changes: [], flagged: false };
  const state = { db, p, t, weeks, changes: [], flagged: false, ar, dry: !!opts.dry };
  let model = CHAT_MODEL;
  let messages = [...history];
  const ask = async (m, label) => {
    let r = await callClaude(m, context, messages);
    await record(db, p.user_id, label, m, r.usage);
    if (r.stop_reason === "max_tokens") {
      r = await callClaude(m, context, messages, RETRY_MAX_TOKENS);
      await record(db, p.user_id, label, m, r.usage);
    }
    return r;
  };
  let res = await ask(model, feature);
  if ((res.content ?? []).some((c) => c.type === "tool_use" && PLAN_TOOLS.has(c.name)) && p.status === "active" && await canSpend(db)) {
    model = EDIT_MODEL;
    res = await ask(model, "plan_edit");
  }
  for (let round = 0; round < 6 && res.stop_reason === "tool_use"; round++) {
    const results = [];
    for (const c of res.content.filter((x) => x.type === "tool_use")) {
      results.push({ type: "tool_result", tool_use_id: c.id, content: await runTool(state, c.name, c.input) });
    }
    messages = [...messages, { role: "assistant", content: res.content }, { role: "user", content: results }];
    if (!await canSpend(db)) break;
    res = await ask(model, model === EDIT_MODEL ? "plan_edit" : feature);
  }
  const text = (res.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
  const finished = res.stop_reason === "end_turn" || res.stop_reason === "stop_sequence";
  if (!finished) console.error("coachTurn unfinished", feature, res.stop_reason, p.user_id);
  return { text: finished ? nodash(text.replace(/^(\[\d{4}-\d\d-\d\d \d\d:\d\d\]\s*)+/, ""), ar) : "", model, changes: state.changes, flagged: state.flagged, last_stop: res.stop_reason };
}

// _shared/push.ts
var te = new TextEncoder();
var enc = { encode: (s) => te.encode(s) };
var b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
var unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
var concat = (...a) => {
  const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of a) {
    o.set(x, i);
    i += x.length;
  }
  return o;
};
async function ensureKeys(db) {
  const { data } = await db.from("push_keys").select("public_key, private_jwk").eq("id", 1).maybeSingle();
  if (data) return { publicKey: data.public_key, privateJwk: data.private_jwk };
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publicKey = b64u(await crypto.subtle.exportKey("raw", kp.publicKey));
  const privateJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  await db.from("push_keys").insert({ id: 1, public_key: publicKey, private_jwk: privateJwk });
  return { publicKey, privateJwk };
}
async function vapidHeader(endpoint, keys) {
  const aud = new URL(endpoint).origin;
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1e3) + 12 * 3600, sub: "mailto:coach@arabianmethod.com" })));
  const key = await crypto.subtle.importKey("jwk", keys.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${keys.publicKey}`;
}
async function hkdf(salt, ikm, info, bytes) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, bytes * 8));
}
async function encrypt(payload, p256dh, auth) {
  const ua = unb64u(p256dh), secret = unb64u(auth);
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(secret, shared, concat(enc.encode("WebPush: info\0"), ua, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(enc.encode(payload), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}
async function pushTo(db, userId, msg) {
  const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", userId);
  if (!subs?.length) return 0;
  const keys = await ensureKeys(db);
  let ok = 0;
  for (const s of subs) {
    try {
      if (!s.p256dh || !s.auth) continue;
      const body = await encrypt(JSON.stringify(msg), s.p256dh, s.auth);
      const r = await fetch(s.endpoint, {
        method: "POST",
        headers: { Authorization: await vapidHeader(s.endpoint, keys), TTL: "86400", Urgency: "normal", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream" },
        body
      });
      if (r.status === 404 || r.status === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
      else if (r.ok) ok++;
      else console.error("push", r.status, await r.text());
    } catch (e) {
      console.error("push", e);
    }
  }
  return ok;
}

// coach-nudge/index.ts
var SITE = "https://arabianmethod.com/#coach";
var FALLBACK_EMAILS_PER_DAY = 30;
// Arabic emails use Arabic-Indic digits, as the Arabic pages do; web addresses keep their own characters.
var arDigits = (s) => String(s).replace(/https?:\/\/\S+|\d/g, (m) => m.length > 1 ? m : "٠١٢٣٤٥٦٧٨٩"[Number(m)]);
// The Night and sand email, as in daily and insights: dark blue header and footer, a white reading card on sand, gold only on dark blue, Readex Pro.
function nsMail(ar, text, label, note) {
  const dir = ar ? "rtl" : "ltr", align = ar ? "right" : "left";
  const font = "'Readex Pro',Arial,Helvetica,sans-serif";
  const sign = ar ? "فريق المنهج العربي" : "Arabian Method Team";
  return `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${dir}"><body style="margin:0;padding:0;background:#F6F2EB">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F2EB"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E5DED2;border-radius:12px;overflow:hidden">
<tr><td dir="${dir}" style="background:#0F1B2D;padding:18px 24px;font-family:${font};font-size:18px;font-weight:600;color:#E2A93B;text-align:${align}">${ar ? "المنهج العربي" : "Arabian Method"}</td></tr>
<tr><td dir="${dir}" style="padding:24px;font-family:${font};font-size:16px;line-height:1.65;color:#374151;text-align:${align}">
${text.split(/\n{2,}/).map((pp) => `<p style="margin:0 0 16px">${esc(pp).replace(/\n/g, "<br>")}</p>`).join("")}
<p style="margin:24px 0"><a href="${SITE}" style="display:inline-block;background:#0F1B2D;color:#FFFFFF;text-decoration:none;font-family:${font};font-weight:600;font-size:16px;padding:12px 22px;border-radius:8px">${esc(label)}</a></p>
<p style="margin:16px 0 0;color:#5B6472;font-size:14px">${sign}</p>
<p style="margin:8px 0 0;color:#5B6472;font-size:13px">${esc(note)}</p></td></tr>
<tr><td dir="${dir}" style="background:#0F1B2D;padding:14px 24px;font-family:${font};font-size:13px;text-align:${align}"><a href="https://arabianmethod.com" style="color:#E2A93B;text-decoration:none">arabianmethod.com</a></td></tr>
</table></td></tr></table></body></html>`;
}
var NOTE = {
  replied: { en: ["Your coach replied", "Open Arabian Method to read the reply."], ar: ["ردّ مدربك", "افتح المنهج العربي لقراءة الرد."] },
  nudge: { en: ["A message from your coach", "Open Arabian Method to read it."], ar: ["رسالة من مدربك", "افتح المنهج العربي لقراءتها."] }
};
Deno.serve(async (req) => {
  try {
    requireServer(req);
  } catch (r) {
    return r;
  }
  const db = admin();
  await ensureKeys(db);
  if (new URL(req.url).searchParams.get("init") === "1") return json({ keys: true });
  const t = today();
  let replied = 0, nudged = 0, emails = 0;
  const done = /* @__PURE__ */ new Set();
  const deliver = async (p, kind, text) => {
    const L = p.lang === "ar" ? "ar" : "en";
    const [title, body] = NOTE[kind][L];
    const pushed = await pushTo(db, p.user_id, { title, body, url: SITE });
    if (pushed || emails >= FALLBACK_EMAILS_PER_DAY) return;
    const { data: u } = await db.auth.admin.getUserById(p.user_id);
    const email = u?.user?.email;
    if (!email) return;
    const ar = L === "ar";
    const msg = ar ? arDigits(text) : text;
    const label = ar ? "افتح محادثتك مع المدرب" : "Open your conversation with your coach";
    const note = ar ? "يمكنك إيقاف رسائل المدرب من صفحة ملفك." : "You can turn off coach messages on your profile page.";
    const sign = ar ? "فريق المنهج العربي" : "Arabian Method Team";
    if (await sendEmail(email, title, nsMail(ar, msg, label, note), `${msg}

${sign}
${SITE}`)) emails++;
  };
  // Follow-ups (see the note at the top of the file). Only this block runs for such a request.
  if (req.method === "POST") {
    let body = null;
    try {
      body = await req.json();
    } catch {
      body = null;
    }
    if (body && Array.isArray(body.followup)) {
      const dry = !!body.dry, results = [];
      for (const f of body.followup.slice(0, 10)) {
        const who = String(f?.user_id ?? "").slice(0, 8);
        try {
          const { data: p } = await db.from("profiles").select("*").eq("user_id", String(f.user_id)).single();
          if (!p) { results.push({ user: who, error: "no profile" }); continue; }
          if (!await canSpend(db)) { results.push({ user: who, error: "monthly AI budget reached" }); break; }
          const out = await coachTurn(db, p, "chat", p.lang === "ar", String(f.note ?? "").slice(0, 3e3), { dry });
          if (!dry && out.text) {
            await db.from("coach_messages").insert({ user_id: p.user_id, role: "coach", body: out.text, source: "chat", meta: { model: out.model, changes: out.changes, followup: true } });
            await deliver(p, "nudge", out.text);
          }
          if (!dry && !out.text) await db.from("flags").insert({ user_id: p.user_id, reason: "coach_chat_unfinished", detail: `Follow-up could not finish (stop: ${out.last_stop}).${out.changes.length ? ` Changes made: ${out.changes.join("; ").slice(0, 400)}` : ""}` });
          results.push({ user: who, name: p.full_name, dry, sent: !dry && !!out.text, text: out.text, changes: out.changes, last_stop: out.last_stop });
        } catch (e) {
          results.push({ user: who, error: String(e?.message ?? e).slice(0, 300) });
        }
      }
      return json({ followup: results, emails });
    }
  }
  const { data: held } = await db.from("coach_messages").select("user_id").eq("role", "athlete").eq("pending", true).lt("created_at", dayStart());
  for (const uid of [...new Set((held ?? []).map((h) => h.user_id))]) {
    if (!await canSpend(db)) break;
    try {
      const { data: p } = await db.from("profiles").select("*").eq("user_id", uid).single();
      if (!p) continue;
      const out = await coachTurn(db, p, "chat", p.lang === "ar");
      // A reply that could not finish is never sent: the athlete gets the same message as in coach-chat and Dr. Saqer a flag.
      const unfinished = !out.text && (out.last_stop === "max_tokens" || out.last_stop === "tool_use");
      if (!out.text && !unfinished) continue;
      const body = unfinished ? UNFINISHED[p.lang === "ar" ? "ar" : "en"] : out.text;
      if (unfinished) await db.from("flags").insert({ user_id: uid, reason: "coach_chat_unfinished", detail: `Reply after a hold could not finish (stop: ${out.last_stop}).${out.changes.length ? ` Changes made: ${out.changes.join("; ").slice(0, 400)}` : ""}` });
      await db.from("coach_messages").insert({ user_id: uid, role: "coach", body, source: "chat", meta: { model: out.model, changes: out.changes, after_hold: true, ...unfinished ? { unfinished: true } : {} } });
      await db.from("coach_messages").update({ pending: false }).eq("user_id", uid).eq("pending", true);
      await deliver(p, "replied", body);
      done.add(uid);
      replied++;
    } catch (e) {
      console.error("held", uid, e);
    }
  }
  const { data: athletes } = await db.from("profiles").select("*").eq("status", "active").eq("nudges_enabled", true);
  for (const p of athletes ?? []) {
    if (done.has(p.user_id)) continue;
    if (!await canSpend(db)) break;
    try {
      const { count } = await db.from("coach_messages").select("id", { count: "exact", head: true }).eq("user_id", p.user_id).eq("source", "nudge").gte("created_at", dayStart());
      if (count) continue;
      const trigger = await findTrigger(db, p, t);
      if (!trigger) continue;
      const lang = p.lang === "ar" ? "Write in Arabic." : "Write in English.";
      const out = await coachTurn(
        db,
        p,
        "nudge",
        p.lang === "ar",
        `${trigger.instruction} This is a message you start, not a reply. Write two to four sentences. ${lang} Make only small safe changes yourself and say what you changed; for anything bigger, ask the athlete first. If there is nothing useful to say after all, reply with exactly SKIP.`
      );
      // An unfinished nudge is not sent; if it already changed the plan, Dr. Saqer gets a flag so the change is explained.
      if (!out.text && out.changes.length) await db.from("flags").insert({ user_id: p.user_id, reason: "coach_chat_unfinished", detail: `Nudge (${trigger.code}) could not finish (stop: ${out.last_stop}). Changes made: ${out.changes.join("; ").slice(0, 400)}` });
      if (!out.text || /^SKIP\.?$/i.test(out.text.trim())) continue;
      await db.from("coach_messages").insert({ user_id: p.user_id, role: "coach", body: out.text, source: "nudge", meta: { trigger: trigger.code, model: out.model, changes: out.changes } });
      await deliver(p, "nudge", out.text);
      nudged++;
    } catch (e) {
      console.error("nudge", p.user_id, e);
    }
  }
  return json({ replied, nudged, emails });
});
async function findTrigger(db, p, t) {
  const { data: recent } = await db.from("coach_messages").select("meta").eq("user_id", p.user_id).eq("source", "nudge").gte("created_at", addDays(t, -7));
  const usedRecently = (code) => (recent ?? []).some((m) => m.meta?.trigger === code);
  const { data: cleared } = await db.from("flags").select("reason, resolved_at").eq("user_id", p.user_id).in("reason", ["pain", "illness", "warning_symptom"]).gte("resolved_at", addDays(t, -7));
  if (cleared?.length && !usedRecently("back_after_pause")) {
    return { code: "back_after_pause", instruction: "The athlete's plan restarted this week after a pause for pain or illness. Welcome them back, remind them to start gently and to report anything unusual." };
  }
  const { data: cks } = await db.from("checkins").select("day, sleep_hours").eq("user_id", p.user_id).gte("day", addDays(t, -2)).order("day");
  if ((cks ?? []).filter((c) => c.sleep_hours != null && c.sleep_hours < 6).length >= 3 && !usedRecently("short_sleep")) {
    return { code: "short_sleep", instruction: "The athlete's last three check-ins show under six hours of sleep each night. Check in kindly. If today's or tomorrow's session is hard, make it easier and say so." };
  }
  if (p.race_date) {
    const days = Math.round((Date.parse(p.race_date) - Date.parse(t)) / 864e5);
    if (days >= 13 && days <= 15 && !usedRecently("race_two_weeks")) {
      return { code: "race_two_weeks", instruction: `The athlete's race is in ${days} days. Explain briefly what the next two weeks are for (the taper) and ask whether race-day logistics are settled.` };
    }
  }
  const y = addDays(t, -1);
  const { data: ys } = await db.from("sessions").select("sport, kind, intensity, title_en, plans!inner(status)").eq("user_id", p.user_id).eq("day", y).in("plans.status", ["approved", "sent"]);
  const key = (ys ?? []).find((s) => s.sport !== "rest" && (s.intensity === "hard" || s.kind === "long"));
  if (key && !usedRecently("missed_key")) {
    const { data: wk } = await db.from("workouts").select("started_at, sport").eq("user_id", p.user_id).gte("started_at", addDays(t, -10));
    const flowing = (wk ?? []).length > 0;
    const did = (wk ?? []).some((w) => w.started_at.slice(0, 10) === y);
    if (flowing && !did) {
      return { code: "missed_key", instruction: `Yesterday's key session ("${key.title_en}") has no recorded workout. Ask how it went without judging. Do not try to make it up by adding load; if moving it later in the week is safe, offer to do that.` };
    }
  }
  return null;
}
// Zones by name (1 Jan 2027): sent as a plain list, the coach once read the third entry as zone 2. Every range now carries its zone.
function namedZones(z) {
  const mmss = (x) => `${Math.floor(Math.round(x) / 60)}:${String(Math.round(x) % 60).padStart(2, "0")}`, out = {};
  const name = (bands, say) => Object.fromEntries((bands ?? []).map((b, i) => [`zone ${i + 1}`, b ? say(b[0], b[1]) : "not set"]));
  const num = (u) => (lo, hi) => (!lo ? `up to ${hi} ${u}` : hi ? `${lo} to ${hi} ${u}` : `${lo} ${u} and above`);
  const pace = (u) => (fast, slow) => (fast && slow ? `${mmss(fast)} to ${mmss(slow)} per ${u}` : fast ? `slower than ${mmss(fast)} per ${u}` : `faster than ${mmss(slow)} per ${u}`);
  for (const sp of ["run", "bike", "swim"]) {
    const s = z?.[sp];
    if (!s) continue;
    const o = {};
    if (s.hr) o.heart_rate = name(s.hr, num("beats a minute"));
    if (s.pace) o.pace = name(s.pace, pace(sp === "swim" ? "100 m" : "km"));
    if (s.power) o.power = name(s.power, num("watts"));
    if (s.lthr) o.threshold_heart_rate = `${s.lthr} beats a minute`;
    if (s.threshold_pace_s_km) o.threshold_pace = `${mmss(s.threshold_pace_s_km)} per km`;
    if (Object.keys(o).length) out[sp] = o;
  }
  return out;
}
