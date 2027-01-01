// 1 Jan 2027 (v34): one level for every athlete (rule set sections 21 and 26). The easy weeks after a race no longer become the new normal:
//   the level from before the taper is held, 80 percent in the first step back. Long runs grow without a watch too. With nothing recorded a week
//   never grows past the hours the athlete stated. Hard work stops 4 to 9 days before a main race, by distance. Rules version 2027-01-01-level.
// 1 Jan 2027 (v31): training zones reach the planner by name (namedZones), because a plain list was once read one zone too high.
// 1 Jan 2027 (v28 to v30): the planner is told how sessions reach the watch (rule set section 25): time or distance and never both, rounds as two
//   steps with the same repeat, whole minutes, strides, a stated pace, bricks. New ?dry=1&sample=1&user=<id> asks the model for one week and
//   returns it, with an optional made-up request in &say=; nothing is saved or sent. Rules version 2027-01-01-watch. Built by tests/watch-rules/build.py.
// 31 Dec 2026 (v27): the return after a break rule (70 or 50 percent) needs a record to judge from: a workout, a session marked Done
//   or a rated session in the last 35 days, or a connected watch. A race date alone no longer counts as a last training day for an
//   athlete with no watch and no Done record. Rules version 2026-12-31-gap.
// 25 Dec 2026 (v26): a run recorded as a whole and as its parts counts once (dedupeWorkouts).
// 22 Dec 2026, Friday plan cycle (AI Coach project, brief claude/Arabian_Method_Friday_Cycle_Build_Brief_2026-12-22.md): the plan is written on
//   Friday for the seven days Saturday to Friday plus the next Saturday, which the next plan rewrites; one changeover plan covers 1 to 9 Jan 2027.
//   Every weekly limit still applies to seven days. Rules version 2026-12-22-friday.
// 22 Dec 2026, audit actions A3, A5 (prompt line) and A7 (AI Coach project, at Dr. Saqer's instruction): start cap by experience with no watch data,
//   weekly cap from the last load week when there is no watch data, and no hard session over 75 minutes. Rules version 2026-12-22-audit.
// 21 Dec 2026, training methods (coach-preview, AI Coach project, NOT deployed): an athlete may choose one of 29 published
// methods in Training settings (profiles.training_method). applyMethod adds the method's style to the week after every limit is set,
// and may only lower a limit. Source fn-pending/methods.ts; database db-pending/training_methods.sql. Coach context (applyCoach, coach_mode_2.sql) added the same day. Rules version 2026-12-21-coach.
// 10 Dec 2026, T1 fixes (Training project build, release guard of 10 Dec 2026): a first full week holds at most one hard session
//   whatever the day (rules first_week), the prompt states the running threshold, interval and repetition minutes the checker allows
//   (rule 2.5), and a first full week has no "Why this week changed" part. Rules version 2026-12-10-t1fix.
// Build in progress 26 Nov 2026 to 25 Feb 2027: change this function only from the Training project (claude/arabian-method-coaching-spec.md, claude/ai-coach-build-log.md).
// Changed on 8 Dec 2026 from the AI Coach project at Dr. Saqer's direct request (quick fixes audit, AI Coach doc claude/Arabian_Method_Quick_Fixes_Done_2026-12-08.md):
//   athletes with a race distance and years of training but no race date get base weeks; a recent race that is not the target race
//   (profiles.last_race_date and last_race_distance) brings rule 17.1 recovery; and the ultramarathon distance (profiles.race_km).
// _shared/util.ts
// Third change on 8 Dec 2026 at Dr. Saqer's request: rule 17.1 gives Ironman the week without running that the marathon and 70.3 have,
//   the ultramarathon gets values by its length (raceRecovery), and the last race can carry its length (profiles.last_race_km).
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
var SPORT = {
  Run: "run",
  VirtualRun: "run",
  TrailRun: "run",
  Ride: "bike",
  VirtualRide: "bike",
  GravelRide: "bike",
  MountainBikeRide: "bike",
  Swim: "swim",
  OpenWaterSwim: "swim",
  WeightTraining: "strength"
};
async function sync(db, userId, oldest, newest) {
  const t = await tokenFor(db, userId);
  if (!t) return;
  const acts = await call(t.token, `/athlete/0/activities?oldest=${oldest}&newest=${newest}`);
  const rows = (acts || []).filter((a) => a && a.start_date).map((a) => {
    const z = Array.isArray(a.icu_hr_zone_times) ? a.icu_hr_zone_times : [];
    const m = (i) => typeof z[i] === "number" ? z[i] / 60 : null;
    return {
      user_id: userId,
      source: "intervals",
      external_id: String(a.id),
      started_at: a.start_date,
      sport: SPORT[a.type] ?? "other",
      duration_s: Math.round(a.moving_time ?? a.elapsed_time ?? 0),
      distance_m: a.distance ?? null,
      avg_hr: a.average_heartrate ? Math.round(a.average_heartrate) : null,
      minutes_z1: m(0) !== null ? m(0) + (m(1) ?? 0) : null,
      minutes_z2: m(2),
      minutes_z3: z.length > 3 ? z.slice(3).reduce((p, x) => p + x / 60, 0) : null,
      load: a.icu_training_load ?? null,
      device_name: a.device_name ?? null
    };
  });
  if (rows.length) await db.from("workouts").upsert(rows, { onConflict: "user_id,source,external_id" });
  const well = await call(t.token, `/athlete/0/wellness?oldest=${oldest}&newest=${newest}`);
  const cks = (well || []).filter((w) => w && w.id).map((w) => ({
    user_id: userId,
    day: w.id,
    source: "intervals",
    sleep_hours: typeof w.sleepSecs === "number" ? Math.round(w.sleepSecs / 3600 * 10) / 10 : null,
    resting_hr: typeof w.restingHR === "number" ? Math.round(w.restingHR) : null
  })).filter((c) => c.sleep_hours !== null || c.resting_hr !== null);
  if (cks.length) await db.from("checkins").upsert(cks, { onConflict: "user_id,day,source" });
}
var TRI = ["sprint", "olympic", "70.3", "ironman"];
// Rule 17.1, recovery after a race (approved 11 Nov 2026). On 8 Dec 2026 Ironman gained the week without running that the marathon
// and 70.3 already had, and the ultramarathon got values by its length (AI Coach doc claude/AI_Coach_Training_Rules.md, rule 17.1).
// Day 0 is race day. rest: no training through this day; noRun: no running through this day (easy cycling or swimming after the
// rest days); easy: easy sessions only through this day; noHard: the first hard session comes after this day. An ultramarathon whose
// length is not known gets the values for 100 km and over. The same values are in coach-chat, weekly-plans, starter-plans and the
// database function race_recovery_days, which the sessions trigger enforce_post_race_recovery uses.
function raceRecovery(dist, km) {
  if (dist === "ultra") {
    const k = Number(km) || 0;
    if (k > 42.2 && k < 60) return { rest: 2, noRun: 7, easy: 14, noHard: 21 };
    if (k >= 60 && k < 100) return { rest: 2, noRun: 7, easy: 14, noHard: 28 };
    return { rest: 2, noRun: 7, easy: 21, noHard: 28 };
  }
  const noHard = { "3k": 5, "5k": 7, "10k": 7, "15k": 10, sprint: 7, half_marathon: 10, olympic: 10, marathon: 21, "70.3": 21, ironman: 28 }[dist] ?? 7;
  const easy = { "15k": 5, half_marathon: 5, olympic: 5, marathon: 14, "70.3": 14, ironman: 14 }[dist] ?? 3;
  const long = dist === "marathon" || dist === "70.3" || dist === "ironman";
  return { rest: long ? 2 : 0, noRun: long ? 7 : 0, easy, noHard };
}
var RACE_LABEL = { "3k": "3 km", "5k": "5 km", "10k": "10 km", "15k": "15 km", half_marathon: "half marathon", marathon: "marathon", ultra: "ultramarathon", sprint: "sprint triathlon", olympic: "Olympic triathlon", "70.3": "70.3 triathlon", ironman: "Ironman triathlon" };
var ROLES = ["A", "B", "controlled", "rehearsal"];
var ROLE_LABEL = { A: "A race", B: "B race", controlled: "controlled day", rehearsal: "rehearsal" };
function raceRole(r) {
  if (r && ROLES.includes(r.role)) return r.role;
  const n = String(r && r.name || "").toLowerCase();
  if (n.includes("controlled")) return "controlled";
  if (n.includes("rehearsal")) return "rehearsal";
  return "B";
}
function roleCat(role) {
  return role === "A" ? "RACE_A" : role === "B" ? "RACE_B" : "RACE_C";
}
function controlledCap(distance) {
  if (TRI.includes(distance)) return "Controlled day cap: complete it as a supported long training session at a fixed cap and hold back from racing. Bike at intensity factor 0.65 or below (about 65% of threshold power), or in heart rate zone 2 without a power meter. Run at easy zone 2 effort and walk the aid stations. Fuel at the rate practiced in training. Stop if anything hurts.";
  return "Controlled day cap: run it as a supported long run at easy zone 2 effort (effort 3 to 4 out of 10, able to speak in full sentences), and walk the aid stations if needed. Stop if anything hurts.";
}
function otherRaces(p, from) {
  return (Array.isArray(p.other_races) ? p.other_races : []).filter((r) => r && typeof r.day === "string" && r.day >= from && RACE_LABEL[r.distance] && r.day !== p.race_date).slice(0, 12);
}
async function pushRace(db, p) {
  const t0 = today();
  const list = [];
  if (p.race_date && p.race_distance && p.race_date >= t0) {
    const role = ROLES.includes(p.race_role) ? p.race_role : "A";
    list.push({ day: p.race_date, distance: p.race_distance, name: p.race_name, cat: roleCat(role), role, target: true, id: `race-${p.race_date}` });
  }
  for (const r of otherRaces(p, t0)) {
    const role = raceRole(r);
    list.push({ day: r.day, distance: r.distance, name: r.name, cat: roleCat(role), role, target: false, id: `race-${r.day}-${r.distance}` });
  }
  if (!list.length) return null;
  const t = await tokenFor(db, p.user_id);
  if (!t) return null;
  const evs = list.map((r) => {
    const label = RACE_LABEL[r.distance] ?? r.distance;
    const ev = { external_id: r.id, category: r.cat, start_date_local: `${r.day}T00:00:00`, name: (r.name && String(r.name).trim().slice(0, 120)) || `Race day: ${label}`, description: `${r.target ? "Target race" : "Season race"}, ${ROLE_LABEL[r.role]} (${label}), from Arabian Method.${r.role === "controlled" ? " " + controlledCap(r.distance) : r.role === "rehearsal" ? " Rehearsal: use it to practice pacing, fueling and transitions." : r.role === "B" ? " B race: race it well inside training, without a full taper." : ""}` };
    return TRI.includes(r.distance) ? ev : { ...ev, type: "Run" };
  });
  try {
    await call(t.token, `/athlete/0/events/bulk?upsert=true`, { method: "POST", body: JSON.stringify(evs) });
  } catch (e) {
    await call(t.token, `/athlete/0/events/bulk?upsert=true`, { method: "POST", body: JSON.stringify(evs.map((ev) => ({ type: "Run", ...ev }))) });
  }
  return { user: p.user_id.slice(0, 8), races: list.length, ok: true };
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
function dowLong(s) {
  return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d(s).getUTCDay()];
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
  return g !== null && g >= MASTERS_AGE_FROM;
}
// Masters rules apply from age 45 (spec Part 2, Reaburn and the masters literature, review level).
var MASTERS_AGE_FROM = 45;
function avg(xs) {
  return xs.length ? xs.reduce((p, c) => p + c, 0) / xs.length : null;
}
function dedupeWorkouts(ws) {
  // 25 Dec 2026 (v26): one effort can also arrive as a whole and its parts. Within a sport the longest record counts, and a record that
  // overlaps it by more than half of its own time is left out, as is one the member marked as a duplicate.
  const out = [];
  const sorted = [...ws || []].filter((w) => w && w.started_at && (w.duration_s || 0) >= 60 && !w.duplicate_of).sort((x, y) => (y.duration_s || 0) - (x.duration_s || 0));
  for (const w of sorted) {
    const s = Date.parse(w.started_at), e = s + w.duration_s * 1e3;
    const dup = out.find((o) => {
      const os = Date.parse(o.started_at), oe = os + o.duration_s * 1e3;
      return o.sport === w.sport && Math.min(e, oe) - Math.max(s, os) > (e - s) / 2;
    });
    if (dup) {
      if (!dup.distance_m && w.distance_m && w.duration_s >= 0.95 * dup.duration_s) dup.distance_m = w.distance_m;
      continue;
    }
    out.push({ ...w });
  }
  return out.sort((x, y) => x.started_at.localeCompare(y.started_at));
}
function dailyState(rules2, today2, checkins) {
  const st = { pause: null, flag: null, downgradeHardUntil: null, reasons: [] };
  const byDay = /* @__PURE__ */ new Map();
  for (const c of checkins) {
    const prev = byDay.get(c.day);
    byDay.set(c.day, { ...prev, ...Object.fromEntries(Object.entries(c).filter(([, v]) => v !== null && v !== void 0)) });
  }
  const last = (n) => Array.from({ length: n }, (_, i) => byDay.get(addDays(today2, -i))).filter(Boolean);
  const recent = last(1)[0];
  if (recent?.warning_symptom) st.pause = "warning_symptom";
  else if (recent?.pain) st.pause = "pain";
  else if (recent?.ill || recent?.fever) st.pause = "illness";
  if (st.pause) {
    st.reasons.push(st.pause);
    return st;
  }
  const downgradeFor = (hours, why) => {
    const until = addDays(today2, Math.max(0, Math.ceil(hours / 24) - 1));
    if (!st.downgradeHardUntil || until > st.downgradeHardUntil) st.downgradeHardUntil = until;
    st.reasons.push(why);
  };
  const s3 = last(3).map((c) => c.sleep_hours).filter((x) => typeof x === "number");
  const s30 = last(30).map((c) => c.sleep_hours).filter((x) => typeof x === "number");
  const a3 = s3.length === 3 ? avg(s3) : null;
  if (a3 !== null) {
    if (a3 < rules2.sleep.three_night_avg_hours_min) downgradeFor(rules2.sleep.action_hours, "sleep_floor");
    else if (s30.length >= rules2.sleep.personal_baseline_min_days) {
      const a30 = avg(s30);
      if (a3 < a30 - rules2.sleep.below_personal_30d_avg_hours) downgradeFor(rules2.sleep.action_hours, "sleep_personal");
    }
  }
  const lastNight = last(1)[0]?.sleep_hours;
  if (typeof lastNight === "number" && lastNight < rules2.sleep.single_night_hours_min) downgradeFor(24, "sleep_single_night");
  const w = rules2.safety.resting_hr_window_days, b = rules2.safety.resting_hr_baseline_days;
  const hrW = last(w).map((c) => c.resting_hr).filter((x) => typeof x === "number");
  const hrB = Array.from({ length: b }, (_, i) => byDay.get(addDays(today2, -(i + w)))).map((c) => c?.resting_hr).filter((x) => typeof x === "number");
  if (hrW.length === w && hrB.length >= Math.floor(b / 2)) {
    if (avg(hrW) - avg(hrB) >= rules2.safety.resting_hr_rise_bpm) {
      const heavy = last(w).some((c) => c.feel === "very_tired" || c.ill);
      if (heavy) {
        st.pause = "resting_hr_with_fatigue";
        st.reasons.push(st.pause);
      } else downgradeFor(24, "resting_hr_rise");
    }
  }
  return st;
}
function taperClass(dist) {
  if (dist === "marathon" || dist === "ironman" || dist === "ultra") return "long";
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
var LEVEL_MIN_HOURS = { "3k": 2, "5k": 2, "10k": 2, "15k": 3, sprint: 2, olympic: 4, half_marathon: 4, "70.3": 6, marathon: 6, ultra: 6, ironman: 9 };
function athleteLevel(years, hours) {
  if (years === "lt1") return "beginner";
  if (years === "1to2") return hours >= 6 ? "intermediate" : "developing";
  if (years === "3to5") return hours >= 8 ? "experienced" : hours >= 4 ? "intermediate" : "developing";
  return hours >= 10 ? "competitive" : hours >= 5 ? "experienced" : "intermediate";
}
var LEVEL_GUIDE = {
  beginner: "Athlete level: beginner (rule 22). Keep sessions simple: mostly easy aerobic work, technique and strides. When hard sessions are allowed, use short controlled efforts such as 6 x 2 minutes at threshold effort.",
  developing: "Athlete level: developing (rule 22). Use the hard sessions allowed: one threshold or tempo session (for example 3 x 8 minutes) and one short interval session (for example 6 x 2 minutes), each with a full warm up and cool down.",
  intermediate: "Athlete level: intermediate (rule 22). Use the full number of hard sessions allowed, with main sets such as 3 x 10 minutes at threshold, 5 x 3 minutes at interval effort, and a steady block inside the long session in build weeks.",
  experienced: "Athlete level: experienced (rule 22). This athlete has years of training and handles real work, so the week must not look like a beginner's plan. Use the full number of hard sessions allowed with substantial main sets: bike 2 x 15 to 20 minutes at threshold, run 5 x 1 km or 4 x 6 minutes at interval effort or 3 x 10 minutes at threshold, swim 10 x 100 m at threshold pace. In build and peak weeks put race pace blocks inside the long sessions, and for triathletes add a brick run off the bike in the last 8 weeks before the race. Easy days stay easy.",
  competitive: "Athlete level: competitive (rule 22). Plan at 95 to 100% of the weekly minutes. Use every hard session the limits allow with full main sets: bike 2 x 20 minutes at threshold or 5 x 5 minutes above threshold, run 5 x 1 km or 6 x 800 m at interval effort, threshold runs of 20 to 30 minutes in blocks, swim main sets of 1,500 to 2,500 m with threshold repeats. Long sessions carry race specific work: for a 70.3, a long ride with 2 to 3 blocks of 20 to 30 minutes at race effort followed by a 15 to 30 minute run off the bike; for a marathon, marathon pace blocks inside the long run. Easy days stay easy."
};
// The last days before a main race (rule 26.4): days before the race on which the last threshold and the last interval work may fall.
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
function weekContext(rules2, a, weekStart, workouts, past) {
  const notes = [];
  const daysToRace = daysBetween(weekStart, a.race_date);
  const weeksToRace = Math.ceil(daysToRace / 7);
  const masters = isMasters(a, weekStart) || a.recovery_pref === "extra";
  const weekIndex = Math.max(1, Math.floor(daysBetween(weekStartOf(a.service_start), weekStart) / 7) + 1);
  const totalWeeks = Math.floor(daysBetween(a.service_start, a.race_date) / 7);
  const bw = rules2.progression.baseline_window_weeks;
  const winStart = addDays(weekStart, -7 * bw);
  const base = minutesBySport(workouts, winStart, weekStart);
  const inWin = workouts.map((w) => w.started_at.slice(0, 10)).filter((d2) => d2 >= winStart && d2 < weekStart).sort();
  const covered = inWin.length ? Math.min(bw, Math.max(1, Math.ceil(daysBetween(inWin[0], weekStart) / 7))) : bw;
  const baseline = { run: base.run / covered, bike: base.bike / covered, swim: base.swim / covered };
  const rawHours = (baseline.run + baseline.bike + baseline.swim) / 60;
  // A record of a few minutes does not describe an athlete, so the level never falls under half the stated hours (the same share as the baseline).
  const levelHours = rawHours > 0 ? Math.max(rawHours, Number(a.weekly_hours || 0) * (rules2.progression.reported_floor_share ?? 0.5)) : Number(a.weekly_hours || 0);
  const level = athleteLevel(a.years_training, levelHours);
  const experienced = a.years_training === "3to5" || a.years_training === "gt5";
  const triSplit = TRI.includes(a.race_distance) ? { run: 0.3, bike: 0.5, swim: 0.2 } : { run: 1, bike: 0, swim: 0 };
  const reported = Math.max(1, a.weekly_hours || 3) * 60;
  // 22 Dec 2026, audit action A3: with no watch data the starting load is capped by experience, whatever hours the athlete states.
  const startCapHours = { lt1: 5, "1to2": 7, "3to5": 10, gt5: 10 }[a.years_training] ?? 5;
  const noWatch = baseline.run + baseline.bike + baseline.swim === 0;
  if (noWatch) {
    const start = Math.min(reported, startCapHours * 60);
    baseline.run = start * triSplit.run;
    baseline.bike = start * triSplit.bike;
    baseline.swim = start * triSplit.swim;
    notes.push(start < reported ? `No watch data yet; the starting load is capped at ${startCapHours} hours a week for this level of experience, below the ${Math.round(reported / 6) / 10} hours reported. It builds from here week by week.` : "No watch data yet; baseline taken from the hours reported in the profile.");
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
  let entry = null;
  if (a.race_distance === "70.3") {
    const from = addDays(weekStart, -42);
    const longest = (sp) => Math.max(0, ...workouts.filter((w) => w.sport === sp && w.started_at.slice(0, 10) >= from).map((w) => w.duration_s / 60));
    entry = longest("swim") >= 60 && longest("bike") >= 150 && longest("run") >= 90;
  }
  const minWeeks = rules2.feasibility.min_weeks[a.race_distance] ?? 8;
  let feasible = totalWeeks >= minWeeks;
  let byHistory = false;
  if (!feasible && (entry === true || experienced && levelHours >= (LEVEL_MIN_HOURS[a.race_distance] ?? 4))) {
    feasible = true;
    byHistory = true;
    notes.push(`The athlete joined ${totalWeeks} weeks before the race but already trains about ${Math.round(levelHours * 10) / 10} hours a week with ${a.years_training === "gt5" ? "more than five" : "three to five"} years of training, so the lead time is met by prior training (rule 8.1). Plan a normal build toward the race, not a finish-safely plan.`);
  }
  if (!feasible) notes.push(`Only ${totalWeeks} weeks from start to race; the minimum for ${a.race_distance} is ${minWeeks}. Plan aims at finishing safely.`);
  if (entry === false) notes.push(byHistory ? "Some recent sessions are below the 70.3 entry marks (1 h swim, 2.5 h ride, 1.5 h run); build the missing one within the limits." : "70.3 entry fitness (1 h swim, 2.5 h ride, 1.5 h run) not yet shown; base training first.");
  const ordered = [...past].sort((x, y) => x.week_start.localeCompare(y.week_start));
  let loadRun = 0;
  const tot3 = (m) => m.run + m.bike + m.swim, held = heldLevel(rules2, a, weekStart, ordered);
  // After a race, a week far under the held level is part of the recovery and not a load week.
  const small = (w) => !!held && w.week_start >= addDays(a.race_done.day, -6) && tot3(w.planned_minutes) < rules2.level_held.load_week_min_share * tot3(held);
  for (let i = ordered.length - 1; i >= 0; i--) {
    if (ordered[i].is_recovery || small(ordered[i])) break;
    loadRun++;
  }
  const cycle = masters ? rules2.recovery.load_weeks_before_recovery["45_and_over"] : rules2.recovery.load_weeks_before_recovery.under_45;
  const tc = taperClass(a.race_distance);
  const [, taperMax] = rules2.taper.days[tc];
  const targetA = !a.race_role || a.race_role === "A";
  const isTaper = targetA && !a.base_mode && daysToRace - 3 <= taperMax && daysToRace >= 0 && weekIndex > 2;
  const isRecovery = !isTaper && weekIndex > rules2.progression.start_weeks_at_baseline && loadRun >= cycle;
  const lastLoad = [...ordered].reverse().find((w) => !w.is_recovery && !w.is_taper);
  const done = minutesBySport(workouts, addDays(weekStart, -7), weekStart);
  const pl = lastLoad ? lastLoad.planned_minutes : { run: 0, bike: 0, swim: 0 };
  // 22 Dec 2026, audit action A7: once a load week exists and there is no watch data, the cap follows that week and not the stated hours.
  const fromPlan = !!lastLoad && noWatch && pl.run + pl.bike + pl.swim > 0;
  const prev = fromPlan ? { run: Math.max(pl.run, done.run), bike: Math.max(pl.bike, done.bike), swim: Math.max(pl.swim, done.swim) } : { run: Math.max(pl.run, baseline.run, done.run), bike: Math.max(pl.bike, baseline.bike, done.bike), swim: Math.max(pl.swim, baseline.swim, done.swim) };
  const inc = rules2.progression.weekly_increase_max;
  let caps = { run: prev.run * (1 + inc.run), bike: prev.bike * (1 + inc.bike), swim: prev.swim * (1 + inc.swim) };
  if (weekIndex <= rules2.progression.start_weeks_at_baseline) caps = { ...baseline };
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
  if (isRecovery) {
    const share2 = rules2.recovery.recovery_volume_share[1];
    caps = { run: prev.run * share2, bike: prev.bike * share2, swim: prev.swim * share2 };
  }
  if (isTaper) {
    const peak = ordered.reduce((m, w) => ({ run: Math.max(m.run, w.planned_minutes.run), bike: Math.max(m.bike, w.planned_minutes.bike), swim: Math.max(m.swim, w.planned_minutes.swim) }), { ...prev });
    const [cutMin, cutMax] = rules2.taper.volume_cut_from_peak;
    const weeksLeft = Math.ceil((daysToRace + 1) / 7);
    const keep = weeksLeft <= 1 ? 1 - cutMax : weeksLeft === 2 ? 1 - cutMin : 1 - cutMin / 2;
    caps = { run: peak.run * keep, bike: peak.bike * keep, swim: peak.swim * keep };
  }
  const from30 = addDays(weekStart, -30);
  const longest30 = Math.max(0, ...workouts.filter((w) => w.sport === "run" && w.started_at.slice(0, 10) >= from30).map((w) => w.duration_s / 60));
  // Without a watch the longest planned run of the last 30 days stands in, so long runs grow for every athlete (rule 26.2).
  const planned30 = a.connected ? 0 : Math.max(0, ...ordered.filter((w) => w.week_start >= addDays(from30, -6)).map((w) => w.longest_run || 0));
  const known30 = Math.max(longest30, planned30);
  const singleMax = known30 > 0 ? Math.max(30, known30 * rules2.progression.single_run_max_vs_longest_30d, longest30 > 0 ? 0 : baseline.run * 0.3) : Math.max(30, baseline.run * 0.3);
  const runKmWeek = workouts.filter((w) => w.sport === "run" && w.started_at.slice(0, 10) >= addDays(weekStart, -7) && w.started_at.slice(0, 10) < weekStart).reduce((p, w) => p + (w.distance_m || 0) / 1e3, 0);
  const share = runKmWeek >= 64 ? rules2.progression.long_run_share_max["64km_week_or_more"] : rules2.progression.long_run_share_max.under_64km_week;
  const timeCap = a.race_distance === "marathon" || a.race_distance === "ironman" || a.race_distance === "ultra" ? rules2.progression.long_run_minutes_max.marathon_or_ironman : rules2.progression.long_run_minutes_max.other;
  // A triathlete runs two or three times a week, so a 30 percent share would make the long run shorter than the others (rule 26.3).
  const longMax = Math.min(Math.max(30, caps.run * (TRI.includes(a.race_distance) ? Math.max(share, 0.45) : share)), timeCap, singleMax);
  const yrs = { lt1: 0, "1to2": 1.5, "3to5": 4, gt5: 6 }[a.years_training];
  const req = rules2.intensity.third_hard_session_requires;
  const g = age(a, weekStart);
  let hardMax = rules2.intensity.hard_sessions_max;
  if (yrs > req.years_training_over && a.weekly_hours >= req.weekly_hours_min && g !== null && g < req.age_under && a.recovery_pref !== "extra") hardMax += 1;
  if (isRecovery) hardMax = Math.min(hardMax, rules2.recovery.recovery_hard_sessions_max);
  if (held && tot3(caps) < 0.9 * tot3(held) && !isTaper) hardMax = Math.min(hardMax, 1);
  const intervalsAllowed = !(a.years_training === "lt1" && weekIndex <= rules2.intensity.no_intervals_first_weeks_if_under_1_year);
  if (weekIndex <= rules2.progression.start_weeks_at_baseline && a.years_training === "lt1") hardMax = Math.min(hardMax, 1);
  if (a.recovery_pref === "extra" && !isMasters(a, weekStart)) notes.push("The athlete chose extra recovery (rule 23): 72 hours between hard sessions and a recovery week after every two load weeks.");
  let phase = "build";
  if (!feasible) phase = "finish_safely";
  else if (daysToRace <= 6 || tailDays(weekStart).includes(a.race_date)) phase = "race";
  else if (isTaper) phase = "taper";
  else if (a.base_mode || entry === false && !byHistory || weeksToRace > 12) phase = "base";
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
    hours_between_hard: masters ? rules2.intensity.hours_between_hard["45_and_over"] : rules2.intensity.hours_between_hard.under_45,
    intervals_allowed: intervalsAllowed,
    masters,
    level,
    level_hours: Math.round(levelHours * 10) / 10,
    rules_version: rules2.version,
    notes
  };
}
function applyReturn(ctx, ret, weekStart) {
  if (!ret) return;
  const stage = Math.floor(daysBetween(ret.cleared, weekStart) / 7) + 1;
  if (stage < 1) return;
  const scaleAll = (f) => {
    for (const sp of ["run", "bike", "swim"]) ctx.caps_minutes[sp] = Math.round(ctx.caps_minutes[sp] * f);
    ctx.long_run_max_min = Math.round(ctx.long_run_max_min * f);
    ctx.single_run_max_min = Math.round(ctx.single_run_max_min * f);
  };
  if (ret.kind === "illness") {
    if (stage > 1) return;
    scaleAll(0.5);
    ctx.hard_sessions_max = 0;
    ctx.intervals_allowed = false;
    ctx.return_stage = "illness_1";
    ctx.notes.push("Return after illness (rule 6.3): first week back, easy sessions only, at no more than half the usual load.");
    return;
  }
  if (stage > 3) return;
  scaleAll([0.5, 0.7, 0.85][stage - 1]);
  ctx.intervals_allowed = false;
  ctx.hard_sessions_max = stage === 1 ? 0 : 1;
  ctx.return_stage = `injury_${stage}`;
  ctx.notes.push(stage === 1 ? "Return after injury (rule 21), week 1 of 3 since the doctor's clearance: about half the usual load, easy sessions only, and every run as run-walk (for example 4 minutes running and 1 minute walking, repeated). Bike and swim stay easy. In the note, tell the athlete to stop and report it at once if the pain comes back." : stage === 2 ? "Return after injury (rule 21), week 2 of 3: about 70% of the usual load. Runs can be continuous if week 1 was pain free. One steady or tempo session is allowed, with no intervals or repetitions. Remind the athlete to report any pain." : "Return after injury (rule 21), week 3 of 3: about 85% of the usual load, one threshold session allowed, still no intervals or repetitions. Normal training resumes next week if there is no pain.");
}
// Rule 2.5 and the run session caps the checker in collect-plans applies (10 Dec 2026): the minutes at zone 3 or above inside one
// threshold run are at most 10% of the week's planned running minutes with a floor of 20; interval runs 8% and repetition runs 5%,
// each with a floor of 6. Stated in the prompt so a week is not held for a cap the writer was never told.
function runCapsText(ctx) {
  const run = ctx.caps_minutes?.run || 0;
  if (run <= 0 || !(ctx.hard_sessions_max > 0)) return "";
  const th = Math.max(20, Math.floor(run * 0.1)), iv = Math.max(6, Math.floor(run * 0.08)), rp = Math.max(6, Math.floor(run * 0.05));
  return `Run work caps (rule 2.5, checked by the server, and a week that breaks them waits for review): count the steps at zone 3 or above inside each run. A threshold run holds at most 10% of the running minutes you plan this week, and never less than 20 minutes is allowed, so at the run maximum of ${run} minutes a threshold run holds at most ${th} minutes at zone 3 or above. An interval run holds at most 8% (at most ${iv} minutes at the run maximum, floor 6) and a repetition run at most 5% (at most ${rp} minutes, floor 6). If you plan fewer running minutes, these caps shrink with them. Warm up, recoveries between repeats and cool down stay in zones 1 and 2.`;
}
var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12, "يناير": 1, "فبراير": 2, "مارس": 3, "أبريل": 4, "ابريل": 4, "مايو": 5, "يونيو": 6, "يوليو": 7, "أغسطس": 8, "اغسطس": 8, "سبتمبر": 9, "أكتوبر": 10, "اكتوبر": 10, "نوفمبر": 11, "ديسمبر": 12 };
function datedNotes(texts, from, to) {
  const mname = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر)[a-z]*\\.?(?:\\s+(20\\d\\d))?", link = "\\s*(?:to|until|through|and|إلى|الى|حتى|-)\\s*", out = [];
  const iso = (d, m, y) => {
    const near = y ? [+y] : [+from.slice(0, 4), +to.slice(0, 4)], opts = near.map((k) => `${k}-${String(MON[m.toLowerCase()]).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    return opts.find((x) => x >= from && x <= to) ?? opts[0];
  };
  for (const raw of texts) for (const line of String(raw ?? "").replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).split(/(?<=[.;؛])\s+/)) {
    const spans = [];
    let rest = line.replace(new RegExp(`(20\\d\\d-\\d\\d-\\d\\d)${link}(20\\d\\d-\\d\\d-\\d\\d)`, "g"), (_, a, b) => (spans.push([a, b]), " "));
    rest = rest.replace(new RegExp(`\\b(\\d{1,2})(?:\\s+${mname})?${link}(\\d{1,2})\\s+${mname}`, "gi"), (_, d1, m1, y1, d2, m2, y2) => (spans.push([iso(d1, m1 ?? m2, y1 ?? y2), iso(d2, m2, y2)]), " "));
    rest = rest.replace(/20\d\d-\d\d-\d\d/g, (d) => (spans.push([d, d]), " "));
    rest.replace(new RegExp(`\\b(\\d{1,2})\\s+${mname}`, "gi"), (_, d, m, y) => (spans.push([iso(d, m, y), iso(d, m, y)]), " "));
    const yr = (d, n) => `${+d.slice(0, 4) + n}${d.slice(4)}`;
    for (const q of spans) if (q[0] > q[1]) q[1] >= from ? q[0] = yr(q[0], -1) : q[1] = yr(q[1], 1);
    if (spans.some(([a, b]) => a <= to && b >= from)) out.push(line.trim());
  }
  return out;
}
function contextForPrompt(ctx) {
  return [
    `Week starting ${ctx.week_start} (${dowLong(ctx.week_start)} to ${dowLong(addDays(ctx.week_start, 6))}, seven days). Week ${ctx.week_index} of the athlete's plan, ${ctx.weeks_to_race === null ? "no race ahead" : `${ctx.weeks_to_race} weeks to race`}.`,
    `Phase: ${ctx.phase}.${ctx.is_recovery ? " This is a recovery week." : ""}${ctx.is_taper ? " This is a taper week: keep intensity, cut volume, keep most sessions." : ""}`,
    ctx.level ? LEVEL_GUIDE[ctx.level] : "",
    `Maximum minutes this week: run ${ctx.caps_minutes.run}, bike ${ctx.caps_minutes.bike}, swim ${ctx.caps_minutes.swim}.`,
    ctx.week_index <= 2 ? "These are the first weeks at the athlete's current level: plan close to the maximum minutes (90 to 100% of each sport), not below it." : "Plan close to the maximum minutes unless this is a recovery or taper week.",
    "Minimum session length: run 20 min, bike 30 min, swim 20 min. Use fewer, longer sessions rather than very short ones.",
    `No single run over ${ctx.single_run_max_min} min. Long run no more than ${ctx.long_run_max_min} min.`,
    `At most ${ctx.hard_sessions_max} hard sessions, at least ${ctx.hours_between_hard} hours apart.${ctx.hard_sessions_max > 0 ? " Use them unless this is a recovery week or the data suggests a problem." : ""}`,
    `At least 75% of total time in zones 1 and 2 (aim for 80%); threshold time (zone 3) under 40%.`,
    "At least one of the seven days is a full rest day with no session at all, strength included.",
    "No hard session is longer than 75 minutes in total, warm up and cool down included.",
    ctx.intervals_allowed ? "" : "No interval or repetition sessions this week; strides and steady efforts only.",
    runCapsText(ctx),
    ...ctx.notes
  ].filter(Boolean).join("\n");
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

// _shared/claude.ts
var PLAN_MODEL = "claude-sonnet-5-5";
var API2 = "https://api.anthropic.com/v1";
var headers = () => ({ "x-api-key": env("ANTHROPIC_API_KEY"), "anthropic-version": "2023-06-01", "content-type": "application/json" });
var SYSTEM = `You are the planning engine for Arabian Method, a running and triathlon coaching service supervised by the Arabian Method team.
You write one training week at a time for one adult athlete.
Method: session design follows Joe Friel for triathlon and Jack Daniels for running. Most training is easy (zones 1 and 2). Hard sessions are threshold, interval or repetition work.
Match the athlete's level, which is given in the request. An experienced or competitive athlete must get sessions with real main sets, never a beginner's week.
Hard limits are given in the request. Stay inside them. The server checks every limit after you answer and will cut or remove anything outside them, so plan within them from the start.
Zones are heart rate zones 1 to 5. Zone 1 and 2 are easy, zone 3 is threshold, zones 4 and 5 are hard intervals. When the athlete has no measured zones, describe intensity by effort in the step labels: easy means the athlete can speak in full sentences (effort 2 to 4 out of 10), threshold is comfortably hard with a few words at a time (effort 6 to 7), intervals are hard with a word or two (effort 8 to 9).
The request names the seven days of the training week and any extra day to write after them. preferences_told_to_coach holds what the athlete decided: when a note names dates in this week, follow it exactly as long as it stays inside the limits, even when you would plan more. Use only the athlete's training days, put swims on the preferred swim days where possible, and put the long session on the long session day.
Every session needs English and Arabic titles. Arabic must be Modern Standard Arabic, plain and correct.
The coach note is two or three plain sentences to the athlete explaining what the week is for, followed by one or two sentences that start with "Why this week changed:" (Arabic: "لماذا تغير هذا الأسبوع:") and explain the main reasons in plain words, using only the facts given in the request. When the request says this is the athlete's first full week, leave the "Why this week changed" part out. No medical advice, no exclamation marks, no slogans, no em or en dashes.
Never prescribe training through pain or illness. If the data suggests a problem, keep the week easy and say so in the note.
Each session has a purpose line in English and Arabic: one plain sentence on why the session is there. For any session over 90 minutes, the purpose line also gives fueling guidance: 1 to 2 hours, up to 30 grams of carbohydrate an hour; 2 to 2.5 hours, up to 60; longer, up to 90 from mixed glucose and fructose products, only in amounts the athlete has practiced; drink to thirst. Never mention supplements, caffeine or medication.
Bike threshold work is at most two blocks of 20 minutes in one session.
Do not put fitness tests into the week. Tests are optional and the athlete does them on a day of their own choosing.
Strength sessions use sport "strength" and kind "strength", 30 to 45 minutes, with steps naming the exercises (gym: squat, hip hinge, lunge or step up, calf raises, core; home: the same patterns with body weight, single leg and band versions; runners add a few low volume jumps). Strength steps use zone 1.
How sessions reach the athlete's watch (rule set section 25, 1 January 2027). The steps are sent to the watch as you write them, so write them this way:
- Time or distance, never both. A session is set by time: leave distance_km empty and write no kilometers in the title or the step labels. Only when preferences_told_to_coach asks for that session, or for sessions of that sport, by distance, set distance_km and give every step its own km; the km of the steps, repeats included, add up to distance_km, and the minutes are your estimate, so name no minutes in its title or step labels. Never use distance_km as an estimate beside a time session.
- Every step is a whole number of minutes, and the minutes of all steps, repeats included, add up to the minutes of the session. Check the sum before you answer.
- Rounds: write the work and the recovery as two steps, one directly after the other, with the same repeat. 8 rounds of 2 minutes running and 1 minute walking is {min 2, repeat 8, run} then {min 1, repeat 8, walk}. Never put a recovery inside the label of the work step, never write "repeat 8 times" or "with the walk below" in a label, and never write 8 separate pairs.
- Run and walk parts that are not whole minutes: keep the share of walking and use the nearest whole minutes, so 30 seconds and 30 seconds becomes 1 and 1, 1 minute and 90 seconds becomes 2 and 3, and 4 minutes and 30 seconds becomes 8 and 1.
- Strides: one step of 1 minute in zone 4 with the repeat, labeled "Stride: 20 seconds quick and relaxed, then easy jog or walk for the rest of the minute". No other recovery step for strides.
- A swim set with rests in seconds is one step that holds the whole set, rests included, with the set in the label, for example "8 x 100 m easy, 15 seconds rest". Meters in swim labels are fine.
- Pace: when a run step has its own target pace, such as marathon pace, write it in the label as a range in minutes per kilometer, "5:00 to 5:05 per km", and use zone 3 or above for it. The watch then holds that pace in place of the pace of the zone. Use a pace only from the athlete's measured zones or their own stated target, never one you worked out yourself, and never write "slower than" or "faster than" a pace.
- Brick: start every label with "bike" or "run", with the bike steps first.
- Start a label with what the athlete does, in a few words. The watch shows about 48 characters.`;
var TOOL = {
  name: "submit_week",
  description: "Submit the training week.",
  input_schema: {
    type: "object",
    required: ["phase", "coach_note_en", "coach_note_ar", "sessions"],
    properties: {
      phase: { type: "string" },
      coach_note_en: { type: "string" },
      coach_note_ar: { type: "string" },
      sessions: {
        type: "array",
        items: {
          type: "object",
          required: ["day", "sport", "kind", "intensity", "title_en", "title_ar", "minutes", "steps", "purpose_en", "purpose_ar"],
          properties: {
            day: { type: "string", description: "YYYY-MM-DD" },
            sport: { type: "string", enum: ["run", "bike", "swim", "brick", "strength", "rest"] },
            kind: { type: "string", enum: ["easy", "long", "threshold", "interval", "repetition", "tempo", "technique", "recovery", "strides", "brick", "strength", "test", "rest"] },
            intensity: { type: "string", enum: ["easy", "moderate", "hard", "rest"] },
            title_en: { type: "string" },
            title_ar: { type: "string" },
            purpose_en: { type: "string", description: "One plain sentence on why this session is in the plan. For sessions over 90 minutes, add the fueling guidance." },
            purpose_ar: { type: "string" },
            minutes: { type: "integer" },
            distance_km: { type: ["number", "null"], description: "Empty unless the athlete asked for this session by distance." },
            steps: {
              type: "array",
              items: {
                type: "object",
                required: ["min", "zone", "label_en", "label_ar"],
                properties: {
                  min: { type: "integer" },
                  zone: { type: "integer", minimum: 1, maximum: 5 },
                  label_en: { type: "string", description: "For brick sessions start with 'bike' or 'run'." },
                  label_ar: { type: "string" },
                  repeat: { type: "integer", description: "Rounds. The work step and its recovery step carry the same number." },
                  km: { type: ["number", "null"], description: "Only in a session the athlete asked for by distance." }
                }
              }
            }
          }
        }
      }
    }
  }
};
function planRequest(p) {
  return {
    custom_id: p.athleteKey,
    params: {
      model: PLAN_MODEL,
      max_tokens: 16e3,
      system: SYSTEM,
      tools: [TOOL],
      tool_choice: { type: "auto" },
      messages: [{
        role: "user",
        content: [
          "Limits for this week (hard rules):",
          contextForPrompt(p.ctx),
          "",
          "Athlete profile:",
          JSON.stringify(p.profile),
          "",
          "Last four weeks, minutes by sport and longest sessions:",
          JSON.stringify(p.lastWeeks),
          "",
          "Check-ins, last 14 days:",
          JSON.stringify(p.recentCheckins),
          "",
          "Write the week now by calling submit_week."
        ].join("\n")
      }]
    }
  };
}
async function submitBatch(requests) {
  const r = await fetch(`${API2}/messages/batches`, { method: "POST", headers: headers(), body: JSON.stringify({ requests }) });
  if (!r.ok) throw new Error(`Batch submit ${r.status}: ${await r.text()}`);
  return (await r.json()).id;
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

// _shared/methods.ts (21 December 2026, coach-preview, not deployed)
// The 29 published training methods an athlete may choose: twelve approved by Dr. Saqer AlKhalifa on 21 December 2026 at 08:57 Bahrain
// and seventeen more added at his instruction the same day at 09:30 ("add them all").
// (AI Coach doc "Training methods catalog draft"). Each method only shapes the week: it may lower a limit, never raise one,
// and every limit in "Limits for this week" and the checker in collect-plans still applies. Keep methodAllowed in step
// with the database function method_block_reason and methodWhy in coach.js.
var METHODS = {
  daniels: {
    name: "Daniels' Running Formula", coach: "Jack Daniels", sports: "run",
    note: "Use five intensities from the athlete's zones in Daniels' terms: easy (E), marathon (M), threshold (T), interval (I) and repetition (R). Plan two quality days (Q1 and Q2) and one long run, with easy days and strides between them. Name the intensity letter in each step label. Keep threshold, interval and repetition volume inside the caps of rule 2.5, which follow Daniels."
  },
  pfitzinger: {
    name: "Advanced Marathoning", coach: "Pete Pfitzinger", sports: "run",
    note: "Build the week around the weekend long run and a midweek medium long run (about 60 to 75 percent of the long run, all easy to steady). Add one lactate threshold run or a marathon pace run inside a long run, plus recovery runs and a general aerobic run with strides. VO2max intervals appear only in the last eight weeks."
  },
  hansons: {
    name: "Hansons Marathon Method", coach: "Keith and Kevin Hanson", sports: "run",
    note: "Spread running over more days with three key sessions: speed or strength repeats, a tempo run at goal marathon pace, and a long run that stays at or below about 26 km and about 25 to 30 percent of the week's running. The other days are easy, so that the athlete starts the long run with some fatigue from the week (cumulative fatigue)."
  },
  lydiard: {
    name: "Lydiard base training", coach: "Arthur Lydiard", sports: "run",
    note: "Follow Lydiard's phases from the weeks to the race: base weeks of steady aerobic running with one long run and no anaerobic work, then hill resistance weeks (hill bounding or hill repeats replacing one hard session), then anaerobic weeks, then sharpening with race-pace and time trials, then a taper. Say in the coach note which phase the week belongs to."
  },
  norwegian_dt: {
    name: "Norwegian double threshold", coach: "Marius Bakken", sports: "run",
    note: "Keep most running easy and put the hard work into controlled threshold sessions held below the second threshold, such as 5 x 6 minutes or 10 x 1 km at threshold heart rate with short recoveries. A threshold day may hold two threshold sessions, morning and evening, which count as two hard sessions within the limit. Replace most VO2max intervals with threshold work and keep one short hill sprint or interval session at most."
  },
  eighty20: {
    name: "80/20 Running", coach: "Matt Fitzgerald, from Stephen Seiler's research", sports: "both",
    note: "Keep at least 80 percent of the week's training time at low intensity (zones 1 and 2) and no more than 20 percent at moderate or high intensity, counted by time across all sports. Avoid moderate efforts on easy days. State the easy share of the week in the coach note."
  },
  canova: {
    name: "Canova marathon method", coach: "Renato Canova", sports: "run",
    note: "Make the work specific to marathon pace: progressive runs finishing slightly faster than marathon pace, long runs with blocks at 90 to 100 percent of marathon pace, and in the last ten weeks a special block day (two sessions on one day at or near marathon pace) at most once every two weeks, counted as two hard sessions. Easy days stay easy."
  },
  maf: {
    name: "MAF low heart rate", coach: "Phil Maffetone", sports: "both",
    note: "Plan all sessions at or below the athlete's MAF heart rate from Maffetone's 180 formula: 180 minus age, then subtract 10 more when recovering from a major illness or injury or on regular medication, subtract 5 more when injured, often ill, training inconsistently or just starting, keep it for up to two years of consistent training without problems, and add 5 for more than two years of progress without problems. Use the athlete's age, years of training and injury flag to choose, and write the MAF heart rate ceiling in every step label. Hard sessions appear only in the last six weeks before an A race. On hot days the heat rules lower the effort further.",
    tighten: (ctx) => {
      const late = ctx.phase === "peak" || ctx.phase === "taper" || ctx.phase === "race";
      ctx.hard_sessions_max = late ? Math.min(ctx.hard_sessions_max, 1) : 0;
      if (!late) ctx.intervals_allowed = false;
    }
  },
  galloway: {
    name: "Run Walk Run", coach: "Jeff Galloway", sports: "run",
    note: "Write every run as run and walk intervals from the start. Choose the ratio from the athlete's easy pace: slower than 7:30 per km, 30 seconds run and 30 seconds walk to 1 minute run and 1 minute walk; 6:15 to 7:30 per km, 2 minutes run and 1 minute walk; faster than 6:15 per km, 3 to 4 minutes run and 30 seconds walk. Put the ratio in each step label. Long runs build slowly and stay easy.",
    tighten: (ctx) => { ctx.hard_sessions_max = Math.min(ctx.hard_sessions_max, 1); ctx.intervals_allowed = false; }
  },
  friel: {
    name: "Triathlete's Training Bible", coach: "Joe Friel", sports: "tri",
    note: "Follow Friel's periods from the weeks to the race (base, build, peak, race) and give the week's key sessions to the athlete's weakest sport, judged from recent workouts and the athlete's notes. In base weeks the key sessions are aerobic endurance and muscular force; in build weeks they become race-like. Say in the coach note which period the week belongs to and which sport is the focus."
  },
  trisutto: {
    name: "Trisutto", coach: "Brett Sutton", sports: "tri",
    note: "Treat triathlon as one sport. Give the swim more frequency: on swim days use main sets with pull buoy and paddles, and add a swim where the athlete's swim days allow. Keep the bike and run mostly steady and aerobic, with strength work on the bike (big gear, low cadence) in place of some intervals. Value consistency over very hard days."
  },
  norwegian_tri: {
    name: "Norwegian triathlon method", coach: "Olav Aleksander Bu", sports: "tri",
    note: "Keep a pyramid intensity spread: most work easy, a steady share at threshold below the second threshold, and little above it. Put threshold work in the bike and run as controlled intervals held by heart rate, and use threshold swim repeats. Keep volume inside the caps and the athlete's proven volume."
  },
first: {
    name: "Run Less, Run Faster (FIRST)", coach: "Bill Pierce, Scott Murr and Ray Moss", sports: "run",
    note: "Plan three quality runs a week: a track interval session, a tempo run and a long run, each at set paces from the athlete's zones. Fill the other training days with aerobic cross-training (cycling, swimming or an elliptical) instead of extra runs. The track and tempo runs count as hard sessions; when the limit allows fewer, keep the long run and the tempo run first."
  },
  mcmillan: {
    name: "McMillan Running", coach: "Greg McMillan", sports: "run",
    note: "Use McMillan's four training zones (endurance, stamina, speed and sprint) from the athlete's paces. Judge from recent results whether the athlete is closer to a speed type or an endurance type, and give the hard sessions to the weaker side for the target distance, mostly stamina work (tempo and threshold) for a half marathon or marathon. Say in the coach note which type the week is built for."
  },
  hudson: {
    name: "Adaptive Running", coach: "Brad Hudson", sports: "run",
    note: "Add short steep hill sprints (8 to 10 seconds with full recovery) once or twice a week from the start of the block. Move from general work to race specific work as the race nears, and adjust this week from how the athlete handled the last one, using the recent feedback and workouts."
  },
  magness: {
    name: "The Science of Running", coach: "Steve Magness", sports: "run",
    note: "Mix intensities through the whole block, with work both faster and slower than race pace, and bring it closer to race pace as the race nears. Keep easy days easy and add strides twice a week."
  },
  tinman: {
    name: "Critical velocity (Tinman)", coach: "Tom Schwartz", sports: "run",
    note: "Use critical velocity intervals as the main hard session: repeats of about 2 to 6 minutes (roughly 1,000 to 1,600 m) at a pace between 10 km and 5 km race pace, held by the athlete's zones, with short jog recoveries. Add one threshold or tempo run where the limit allows and keep the other days easy."
  },
  magill: {
    name: "Build Your Running Body", coach: "Pete Magill", sports: "run",
    note: "Add two short strength and mobility sessions a week (bodyweight work for the feet, legs and core) on easy days, within the strength limit above. Keep at least one full easy day after each hard session, and favor short hill and speed work over long hard runs."
  },
  higdon: {
    name: "Hal Higdon plans", coach: "Hal Higdon", sports: "run",
    note: "Keep the week simple and steady: easy runs, one long run that grows a little each week with a lighter week every third or fourth week, one cross-training day and, for athletes past their first race, one run at goal race pace."
  },
  c25k: {
    name: "Couch to 5K", coach: "Josh Clark and the NHS", sports: "run",
    note: "Follow a nine week walk and run build: three sessions a week with a rest day between them, each starting with a brisk 5 minute walk, then run and walk intervals that grow each week from 1 minute of running and 90 seconds of walking toward 30 minutes of continuous easy running. Write the intervals in each step label. No hard sessions.",
    tighten: (ctx) => { ctx.hard_sessions_max = 0; ctx.intervals_allowed = false; }
  },
  koop: {
    name: "Training Essentials for Ultrarunning", coach: "Jason Koop", sports: "run",
    note: "Build the block around the demands of the ultramarathon: long runs and back to back long days on terrain like the race, time on feet more than pace, race fueling practiced on every long session, and one interval session in the earlier weeks. Long runs stay within the cap of rule 1.5."
  },
  uphill: {
    name: "Training for the Uphill Athlete", coach: "Scott Johnston, Steve House and Kilian Jornet", sports: "run",
    note: "Build a large aerobic base kept below the first threshold, add muscular endurance work for climbing once a week (weighted uphill hikes or uphill repeats), and use hills in long runs. Hard intensity comes only after the base is in place."
  },
  purple_patch: {
    name: "Purple Patch", coach: "Matt Dixon", sports: "tri",
    note: "Use fewer, purposeful sessions: at most two key sessions per sport a week, strength work twice a week within the strength limit above, and recovery and sleep treated as part of the plan. Leave out sessions that add hours without purpose, and say in the coach note which sessions matter most this week."
  },
  iron_fit: {
    name: "Be Iron Fit", coach: "Don Fink", sports: "tri",
    note: "Train for a long distance triathlon on limited hours: short focused sessions on weekdays and one long ride and one long run at the weekend, in three phases (base, build and peak), with the hours set by the athlete's available time."
  },
  time_crunched: {
    name: "Time-Crunched Triathlete", coach: "Chris Carmichael and Jim Rutberg", sports: "tri",
    note: "Use fewer hours at higher intensity: VO2max and threshold intervals on the bike and run, short swims with intervals, and one endurance session a week. Every hard session stays within the limit above, so on a week with fewer hard sessions allowed, keep the bike intervals first."
  },
  going_long: {
    name: "Going Long", coach: "Joe Friel and Gordo Byrn", sports: "tri",
    note: "Train for durability over long distance: long aerobic rides and runs, a steady share at race intensity in build weeks, brick runs off the bike in the last eight weeks, and fueling practice on every session over 90 minutes."
  },
  swim_smooth: {
    name: "Swim Smooth", coach: "Paul Newsome and Adam Young", sports: "tri",
    note: "The swim follows Swim Smooth: choose the swimmer type from the athlete's notes and swim times, use critical swim speed (CSS) intervals as the main swim set with steady endurance sets, and work on stroke rate. The bike and run follow the Arabian Method."
  },
  total_immersion: {
    name: "Total Immersion swimming", coach: "Terry Laughlin", sports: "tri",
    note: "The swim follows Total Immersion: technique sessions that build balance, a long streamlined body line and smooth, relaxed strokes, with fewer hard swim sets. The bike and run follow the Arabian Method."
  },
  power_meter: {
    name: "Training and Racing with a Power Meter", coach: "Hunter Allen and Andrew Coggan", sports: "tri",
    note: "The bike follows Allen and Coggan's power method: sessions set as a percentage of FTP in their power levels (active recovery, endurance, tempo, threshold, VO2max and anaerobic capacity), with sweet spot and threshold intervals as the main sets, and a 20 minute test when FTP is unknown. The swim and run follow the Arabian Method."
  }
};

const M_RUN = ["3k", "5k", "10k", "15k", "half_marathon", "marathon", "ultra"];
const M_TRI = ["sprint", "olympic", "70.3", "ironman"];
function methodAllowed(m, p) {
  if (!METHODS[m]) return false;
  const d = p.race_distance, y = p.years_training, days = (p.train_days ?? []).length;
  if (!d) return false;
  if (METHODS[m].sports === "run" && !M_RUN.includes(d)) return false;
  if (METHODS[m].sports === "tri" && !M_TRI.includes(d)) return false;
  if (["pfitzinger", "hansons"].includes(m) && !["half_marathon", "marathon"].includes(d)) return false;
  if (m === "canova" && d !== "marathon") return false;
  if (["friel", "trisutto", "norwegian_tri"].includes(m) && !M_TRI.includes(d)) return false;
  if (m === "norwegian_dt" && d === "ultra") return false;
  if (["norwegian_dt", "canova", "norwegian_tri"].includes(m) && !["3to5", "gt5"].includes(y)) return false;
  if (m === "hansons" && days < 5) return false;
  if (["first", "hudson", "magness", "tinman", "higdon"].includes(m) && d === "ultra") return false;
  if (m === "koop" && d !== "ultra") return false;
  if (m === "uphill" && !["half_marathon", "marathon", "ultra"].includes(d)) return false;
  if (m === "c25k" && (!["3k", "5k"].includes(d) || !["lt1", "1to2"].includes(y))) return false;
  if (["iron_fit", "going_long"].includes(m) && !["70.3", "ironman"].includes(d)) return false;
  if (m === "time_crunched" && d === "ironman") return false;
  if (m === "power_meter" && !p.has_power) return false;
  return true;
}

// Adds the method to the week. Called after every limit is set, so tighten() can only lower them.
function applyMethod(p, ctx) {
  const m = p.training_method;
  if (!m || m === "am" || m === "coach") return null;
  if (!methodAllowed(m, p)) {
    ctx.notes.push("The athlete chose a training method that no longer fits their race or training days, so this week follows the Arabian Method. In the coach note, say in one plain sentence that they can choose another method in Training settings.");
    return null;
  }
  const M = METHODS[m];
  const before = { h: ctx.hard_sessions_max, i: ctx.intervals_allowed };
  if (M.tighten) M.tighten(ctx);
  ctx.hard_sessions_max = Math.min(ctx.hard_sessions_max, before.h);
  if (!before.i) ctx.intervals_allowed = false;
  ctx.method = m;
  ctx.notes.push(`Training method chosen by the athlete: ${M.name}, based on the published work of ${M.coach} and not endorsed by them. Shape the week in this method's style: ${M.note} Every limit above, the safety rules and the checker still apply; where the method and a limit disagree, follow the limit and say so in the coach note in one plain sentence. Do not claim the coach wrote or approved this plan.`);
  return m;
}

// Coach mode, part 2 (21 December 2026): a checked human coach linked to the athlete can add their confirmed method lines, and the
// athlete can accept a training history summary and lab results from that coach. All three arrive as facts after every limit is set,
// so they shape the week and never raise a limit. coach_context_for (service role only) returns nothing for an athlete without an
// active, checked coach, and nothing that the athlete has not accepted.
async function applyCoach(db, p, ctx) {
  try {
    const { data: c, error } = await db.rpc("coach_context_for", { p_athlete: p.user_id });
    if (error || !c || !c.coach) return;
    const lines = Array.isArray(c.method) ? c.method.filter((x) => typeof x === "string" && x.trim()).slice(0, 20) : [];
    if (lines.length) ctx.notes.push(`The athlete's own coach, ${c.coach}, set these lines for how they plan a week: ${lines.map((x) => x.trim().replace(/\.$/, "")).join("; ")}. Shape the week in this coach's way. Every limit above, the safety rules and the checker still apply; where a line and a limit disagree, follow the limit and say so in one plain sentence in the coach note.`);
    if (c.history) ctx.notes.push(`Training history the athlete accepted from their coach (summary, for judging what the athlete has handled before; it does not lift any limit above): ${String(c.history).slice(0, 1800)}`);
    if (c.lab && typeof c.lab === "object") {
      const L = c.lab, parts = [];
      if (L.lt1_hr) parts.push(`first lactate threshold at ${L.lt1_hr} bpm`);
      if (L.lt2_hr) parts.push(`second lactate threshold at ${L.lt2_hr} bpm`);
      if (L.lt2_pace_s_km) parts.push(`running pace at the second threshold ${Math.floor(L.lt2_pace_s_km / 60)}:${String(L.lt2_pace_s_km % 60).padStart(2, "0")} a km`);
      if (L.max_hr) parts.push(`highest heart rate ${L.max_hr} bpm`);
      if (L.vo2max) parts.push(`VO2max ${L.vo2max}`);
      if (L.ftp_w) parts.push(`cycling threshold power ${L.ftp_w} W`);
      if (parts.length) ctx.notes.push(`Lab results the athlete accepted from their coach${L.test_day ? ` (tested ${L.test_day})` : ""}: ${parts.join(", ")}. Where the athlete's saved zones are missing, use these to word the heart rate and pace of each step; where saved zones exist, they come first.`);
    }
  } catch (_e) { /* coach context is optional; the week is written without it */ }
}

// _shared/rules.json
var rules_default = {
  version: "2027-01-01-level",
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
  },
  watch: {
    source: "Dr. Saqer AlKhalifa's instruction of 1 January 2027 after a run he chose by distance ended by time on his watch; rule set section 25",
    evidence: "how Intervals.icu and watches read a workout, tested on 1 January 2027; strides of about 20 seconds follow Jack Daniels, Running Formula (practitioner)",
    time_or_distance_never_both: true,
    default_by: "time",
    distance_only_when_athlete_asks: true,
    stride_seconds: 20,
    steps_in_whole_minutes: true
  },
  methods: {
    source: "Dr. Saqer AlKhalifa's approval of 21 December 2026 of the AI Coach doc Training methods catalog draft (twelve methods at 08:57 Bahrain, seventeen more at 09:30): 29 published methods an athlete may choose, each named with its coach and marked not endorsed",
    evidence: "practitioner methods (books and published writing of each coach; FIRST and Couch to 5K also have small published studies); a method may lower a limit and never raise one"
  },
  first_week: {
    source: "Dr. Saqer AlKhalifa's decision of 30 November 2026 (AI Coach doc claude/Arabian_Method_Starter_Plans_2026-11-30.md), until 10 December 2026 applied only in starter-plans; added to weekly-plans, coach-chat and coach-nudge on 10 December 2026 after one athlete got two hard sessions in a first week on 3 December",
    evidence: "coach practice; rule 2.6 (under one year of training: no intervals in the first four weeks) still applies on top",
    hard_sessions_max: 1,
    no_why_changed_note: true
  },
  run_caps_in_prompt: {
    source: "Rule 2.5 (threshold work at most 10% of weekly running) and the run session caps of the checker in collect-plans, stated in the prompt from 10 December 2026",
    evidence: "Jack Daniels, Running Formula, as for run_session_caps; the floors of 20 and 6 minutes are the checker's own values"
  },
  season: {
    source: "Spec Part 3 (season planning from the Training project): race roles A, B, controlled day and rehearsal; blocks built backward from each A race; base weeks when no race is ahead. Controlled day cap of intensity factor 0.65 from the plan for IRONMAN Oman before 70.3 Bahrain",
    evidence: "coach practice; the short taper before a second A race follows Wang and colleagues 2023 (meta-analysis)",
    roles: ["A", "B", "controlled", "rehearsal"],
    full_taper_only_for: "A",
    controlled_bike_if_max: 0.65,
    base_week_hard_sessions_max: 2,
    base_mode_after_recovery_extra_days: 7
  },
  status: "draft 4 plus build step 1 (safer rules): masters from 45, third hard session only under 45, source and evidence on every entry",
  masters: {
    age_from: 45,
    source: "Reaburn and the masters endurance literature: adaptation is intact after 45 and recovery is slower",
    evidence: "review, masters specific"
  },
  progression: {
    source: "Arabian Method rule set draft 3 (2 November 2026): gradual progression from the athlete's own recent baseline; long run caps follow Jack Daniels and Pfitzinger conventions",
    evidence: "coach practice and coach published guidance; the weekly increase limits are a convention without a trial behind them",
    start_weeks_at_baseline: 2,
    baseline_window_weeks: 4,
    reported_floor_share: 0.5,
    min_session_minutes: { run: 20, bike: 30, swim: 20 },
    weekly_increase_max: { run: 0.1, bike: 0.15, swim: 0.15 },
    single_run_max_vs_longest_30d: 1.1,
    long_run_share_max: { under_64km_week: 0.3, "64km_week_or_more": 0.25 },
    long_run_minutes_max: { marathon_or_ironman: 180, other: 150 }
  },
  intensity: {
    source: "Seiler and the polarized and pyramidal literature, a 2022 RCT in trained runners and a 2024 systematic review: about 80% easy, hard work in 1 to 3 sessions a week, normally 2 from age 45",
    evidence: "review",
    low_share_min: 0.75,
    low_share_target: 0.8,
    threshold_share_max: 0.4,
    hard_sessions_max: 2,
    third_hard_session_requires: {
      years_training_over: 5,
      weekly_hours_min: 8,
      age_under: 45,
      source: "Spec Part 2: a third hard session only for experienced athletes under 45 with enough weekly hours",
      evidence: "review level for the distribution; the age line follows the masters literature (Reaburn)"
    },
    hours_between_hard: {
      under_45: 48,
      "45_and_over": 72,
      source: "Masters recovery: hard days never consecutive, 72 hours between hard sessions from 45 (Reaburn)",
      evidence: "review, masters specific"
    },
    run_session_caps: { threshold_share_of_weekly_distance: 0.1, interval_share_of_weekly_distance: 0.08, interval_km_max: 10, repetition_share_of_weekly_distance: 0.05, repetition_km_max: 8 },
    run_session_caps_source: "Jack Daniels, Running Formula: threshold, interval and repetition volume as shares of weekly distance",
    run_session_caps_evidence: "coach published protocol",
    no_intervals_first_weeks_if_under_1_year: 4
  },
  recovery: {
    source: "Masters literature (Reaburn): a recovery week after every 2 load weeks from 45, after 3 below 45, at 50 to 60% volume with at most 1 hard session",
    evidence: "review for slower masters recovery; the exact cycle length is coach practice",
    load_weeks_before_recovery: { under_45: 3, "45_and_over": 2 },
    recovery_volume_share: [0.5, 0.6],
    recovery_hard_sessions_max: 1
  },
  taper: {
    source: "Wang and colleagues, 2023 PLOS ONE taper meta-analysis: 8 to 14 days for most races, volume down 41 to 60%, intensity and frequency kept",
    evidence: "meta-analysis; the longer IRONMAN taper is coach practice",
    days: { short: [7, 10], half: [10, 14], long: [14, 21] },
    volume_cut_from_peak: [0.41, 0.6],
    frequency_cut_max: 0.2,
    keep_intensity: true
  },
  sleep: {
    source: "Spec Part 4: sleep read against the athlete's own baseline; sports sleep literature for the 6 hour floor",
    evidence: "review level for sleep and performance; the action thresholds are coach practice",
    three_night_avg_hours_min: 6,
    below_personal_30d_avg_hours: 1,
    personal_baseline_min_days: 30,
    single_night_hours_min: 5,
    action_hours: 48
  },
  safety: {
    source: "IOC consensus on acute respiratory illness in athletes (Schwellnus and colleagues, BJSM 2022) for illness and warning symptoms; resting heart rate against a 30 day personal baseline",
    evidence: "consensus for the pause rules; the resting heart rate threshold is coach practice",
    pause_on: ["pain", "chest_pain", "fainting", "dizziness", "palpitations", "unusual_breathlessness", "illness"],
    illness_return_first_week_load_max: 0.5,
    resting_hr_rise_bpm: 7,
    resting_hr_window_days: 3,
    resting_hr_baseline_days: 30
  },
  heat: {
    source: "Heat acclimatization literature (Racinais and colleagues, consensus 2015): 10 to 14 days",
    evidence: "consensus",
    acclimatization_days: [10, 14]
  },
  feasibility: {
    source: "Arabian Method rule set: minimum build lengths by distance from coach published plans (Friel, Daniels, Pfitzinger)",
    evidence: "coach practice",
    min_weeks: { "3k": 6, "5k": 8, "10k": 8, "15k": 10, sprint: 8, olympic: 12, half_marathon: 12, "70.3": 16, marathon: 16, ultra: 24, ironman: 24 },
    rest_days_min: 1,
    training_days_min: 3
  },
  excluded: ["acwr"],
  excluded_source: "Impellizzeri and colleagues, Sports Medicine 2021: the acute to chronic workload ratio is contested and is never used to make a decision",
  excluded_evidence: "methodological critique"
};

// weekly-plans/index.ts
var rules = rules_default;
Deno.serve(async (req) => {
  try {
    requireServer(req);
  } catch (r) {
    return r;
  }
  const url = new URL(req.url);
  const dry = url.searchParams.get("dry") === "1";
  // One real answer from the model for one athlete, returned and never saved, to read a week before members get one.
  const sample = dry && url.searchParams.get("sample") === "1" && !!url.searchParams.get("user");
  const replace = url.searchParams.get("replace") === "1";
  const racesOnly = url.searchParams.get("races") === "1";
  const only = url.searchParams.get("user");
  const db = admin();
  const t = today();
  const weekParam = url.searchParams.get("week");
  const weekStart = dry && weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam) && weekStartOf(weekParam) === weekParam ? weekParam : nextWeekStart(weekStartOf(t));
  // A scheduled run writes a week only on the two days before it starts, so a run on another day does nothing.
  if (!dry && !only && !replace && !racesOnly && daysBetween(t, weekStart) > 2) return json({ submitted: 0, not_due: weekStart });
  let q = db.from("profiles").select("*").eq("status", "active").gte("paid_until", weekStart);
  if (only) q = q.eq("user_id", only);
  const { data: athletes } = await q;
  const requests = [], users = [], contexts = {}, dryOut = [], races = [];
  for (const p of athletes || []) {
    if (sample && url.searchParams.get("say")) p.coach_notes = [...(p.coach_notes ?? []), { text: url.searchParams.get("say").slice(0, 200) }];
    if (!sample) races.push(await pushRace(db, p).catch((e) => ({ user: p.user_id.slice(0, 8), error: String(e).slice(0, 300) })));
    if (racesOnly) continue;
    if (!p.race_distance || !p.years_training) continue;
    const recDays0 = raceRecovery(p.race_distance, p.race_km).noHard;
    const baseMode = !p.race_date || (p.race_date < weekStart && daysBetween(p.race_date, weekStart) > recDays0 + 7);
    const raceDateEff = baseMode ? addDays(weekStart, 26 * 7) : p.race_date;
    const targetRole = ROLES.includes(p.race_role) ? p.race_role : "A";
    if (!replace) {
      const { data: existing } = await db.from("plans").select("id").eq("user_id", p.user_id).eq("week_start", weekStart).neq("status", "rejected").limit(1);
      if (existing?.length) continue;
    }
    await sync(db, p.user_id, addDays(t, -35), t).catch((e) => console.error("sync", e));
    const [{ data: wsRaw }, { data: cks }, { data: past }, { data: first }] = await Promise.all([
      db.from("workouts").select("started_at, sport, duration_s, distance_m, minutes_z1, minutes_z2, minutes_z3, duplicate_of").eq("user_id", p.user_id).gte("started_at", addDays(t, -35)),
      db.from("checkins").select("day, sleep_hours, resting_hr, feel, pain, ill, fever, warning_symptom").eq("user_id", p.user_id).gte("day", addDays(t, -40)),
      db.from("plans").select("id, week_start, is_recovery, is_taper").eq("user_id", p.user_id).in("status", ["approved", "sent"]).lt("week_start", weekStart).order("week_start"),
      db.from("plans").select("week_start").eq("user_id", p.user_id).order("week_start").limit(1)
    ]);
    const wsD = dedupeWorkouts(wsRaw);
    const pastWeeks = [];
    let lastRows = [];
    const seenWeek = /* @__PURE__ */ new Set();
    for (const w of (past || []).slice().reverse()) {
      if (seenWeek.has(w.week_start)) continue;
      seenWeek.add(w.week_start);
      const { data: s } = await db.from("sessions").select("day, sport, kind, intensity, minutes, downgraded_reason").eq("plan_id", w.id);
      if (!pastWeeks.length) lastRows = s || [];
      const m = { run: 0, bike: 0, swim: 0 };
      const capEnd = addDays(w.week_start, 6);
      for (const x of (s || []).filter((y) => y.day <= capEnd)) if (x.sport in m) m[x.sport] += x.minutes;
      else if (x.sport === "brick") {
        m.bike += x.minutes * 0.75;
        m.run += x.minutes * 0.25;
      }
      pastWeeks.unshift({ week_start: w.week_start, is_recovery: w.is_recovery, is_taper: w.is_taper, planned_minutes: m, longest_run: Math.max(0, ...(s || []).filter((y) => y.day <= capEnd && y.sport === "run").map((y) => y.minutes || 0)) });
    }
    const { data: fbAll } = await db.from("session_feedback").select("day, rpe, feel, session_id, created_at").eq("user_id", p.user_id).gte("day", addDays(t, -28)).not("rpe", "is", null).order("created_at");
    const fbIds = [...new Set((fbAll ?? []).map((f) => f.session_id).filter(Boolean))];
    const { data: fbSess } = fbIds.length ? await db.from("sessions").select("id, sport, minutes, intensity, kind").in("id", fbIds) : { data: [] };
    const sById = new Map((fbSess ?? []).map((s) => [s.id, s]));
    const latestFb = /* @__PURE__ */ new Map();
    for (const f of fbAll ?? []) if (f.session_id) latestFb.set(f.session_id, f);
    const synthetic = [], rpeRows = [];
    for (const f of latestFb.values()) {
      const s = sById.get(f.session_id);
      if (!s || !s.minutes || f.feel === "skipped") continue;
      rpeRows.push({ day: f.day, rpe: f.rpe, minutes: s.minutes, hard: s.intensity === "hard" || ["threshold", "interval", "repetition", "tempo", "test"].includes(s.kind) });
      const parts = s.sport === "brick" ? [["bike", 0.75], ["run", 0.25]] : [[s.sport, 1]];
      for (const [sp, shr] of parts) {
        if (!["run", "bike", "swim"].includes(sp)) continue;
        if (wsD.some((w) => w.sport === sp && w.started_at.slice(0, 10) === f.day)) continue;
        synthetic.push({ started_at: `${f.day}T06:00:00Z`, sport: sp, duration_s: Math.round(s.minutes * shr * 60), distance_m: null });
      }
    }
    const ws = [...wsD, ...synthetic];
    const a = {
      birth_year: p.birth_year,
      years_training: p.years_training,
      weekly_hours: Number(p.weekly_hours || 0),
      race_date: raceDateEff,
      race_distance: p.race_distance,
      race_role: targetRole,
      base_mode: baseMode,
      train_days: p.train_days,
      swim_days: p.swim_days,
      long_day: p.long_day,
      recovery_pref: p.recovery_pref ?? "standard",
      service_start: first?.[0]?.week_start ?? weekStart
    };
    const { data: doneRows } = await db.from("session_done").select("day").eq("user_id", p.user_id).gte("day", addDays(t, -35)).lte("day", t);
    a.connected = !!p.intervals_connected_at;
    a.any_record = ws.length > 0 || (doneRows ?? []).length > 0;
    const racesDone = [[p.race_date, p.race_distance], [p.last_race_date, p.last_race_distance]].filter(([d, k]) => d && k && d < weekStart && d <= t).sort((x, y) => y[0].localeCompare(x[0]));
    if (racesDone.length) {
      a.race_done = { day: racesDone[0][0], distance: racesDone[0][1] };
      const { data: pre } = await db.from("workouts").select("started_at, sport, duration_s, distance_m, duplicate_of").eq("user_id", p.user_id).gte("started_at", addDays(a.race_done.day, -65)).lt("started_at", a.race_done.day);
      a.pre_race_workouts = dedupeWorkouts(pre);
    }
    const ctx = weekContext(rules, a, weekStart, ws, pastWeeks);
    const { data: clr } = await db.from("clearances").select("created_at").eq("user_id", p.user_id).gte("created_at", addDays(t, -35) + "T00:00:00Z").order("created_at", { ascending: false }).limit(1);
    let ret = null;
    if (clr?.length) {
      const { data: fl } = await db.from("flags").select("reason, created_at").eq("user_id", p.user_id).lt("created_at", clr[0].created_at).in("reason", ["pain", "illness", "warning_symptom", "resting_hr_with_fatigue"]).order("created_at", { ascending: false }).limit(1);
      const r0 = fl?.[0]?.reason;
      if (r0) ret = { kind: r0 === "illness" || r0 === "resting_hr_with_fatigue" ? "illness" : "pain", cleared: clr[0].created_at.slice(0, 10) };
    }
    applyReturn(ctx, ret, weekStart);
    const firstFull = !await hadFullPlanBefore(db, p.user_id, weekStart);
    if (firstFull) {
      ctx.first_full_week = true;
      ctx.hard_sessions_max = Math.min(ctx.hard_sessions_max, rules.first_week.hard_sessions_max);
      ctx.notes.push(`This is the athlete's first full week with Arabian Method (decision of 30 November 2026): at most ${ctx.hard_sessions_max} hard session${ctx.hard_sessions_max === 1 ? "" : "s"}, whatever day the plan starts. Leave the "Why this week changed" part out of the coach note, because there is no earlier week to compare with.`);
    }
    const tail = tailDays(weekStart);
    ctx.week_end = addDays(weekStart, 6);
    ctx.tail_days = tail;
    const { data: ovlAll } = await db.from("sessions").select("day, sport, kind, intensity, minutes, coach_edited_at, plans!inner(status, week_start)").eq("user_id", p.user_id).gte("day", weekStart).lte("day", planEndOf(weekStart)).in("plans.status", ["approved", "sent"]).neq("plans.week_start", weekStart);
    // The extra day of the plan before this one is rewritten by this plan, unless a coach changed it by hand.
    const ovl = (ovlAll ?? []).filter((x) => x.coach_edited_at || !tailDays(x.plans.week_start).includes(x.day));
    if (ovl?.length) {
      const bd = [...new Set(ovl.map((x) => x.day))].sort();
      ctx.blocked_days = bd;
      for (const x of ovl.filter((y) => y.day <= ctx.week_end)) {
        const parts = x.sport === "brick" ? [["bike", 0.75], ["run", 0.25]] : [[x.sport, 1]];
        for (const [sp, f] of parts) if (sp in ctx.caps_minutes) ctx.caps_minutes[sp] = Math.max(0, Math.round(ctx.caps_minutes[sp] - (x.minutes || 0) * f));
      }
      ctx.hard_sessions_max = Math.max(0, ctx.hard_sessions_max - ovl.filter((x) => x.intensity === "hard" && x.day <= ctx.week_end).length);
      const held = ovl.filter((x) => x.sport !== "rest" && x.minutes > 0).map((x) => `${x.day} ${x.sport} ${x.kind} ${x.minutes} min`);
      ctx.notes.push(`${bd.map((x) => `${x} (${dow(x)})`).join(", ")} is already covered by an earlier plan (${held.length ? held.join("; ") : "rest"}), and its minutes are already taken off the limits above. Do not write any session on that day. If it holds a hard or long session, keep the next day easy.`);
    }
    if (tail.length) {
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
    const seasonAll = [...(p.race_date && p.race_date >= weekStart ? [{ day: p.race_date, name: p.race_name, distance: p.race_distance, role: targetRole, target: true }] : []), ...otherRaces(p, weekStart).map((r) => ({ day: r.day, name: r.name, distance: r.distance, role: raceRole(r), target: false }))].sort((x, y) => x.day.localeCompare(y.day));
    ctx.season = { target: baseMode ? null : { day: p.race_date, distance: p.race_distance, role: targetRole }, base_week: baseMode, races: seasonAll.slice(0, 12) };
    if (seasonAll.length) ctx.notes.push(`Season (spec Part 3): ${seasonAll.map((r) => `${r.day} ${r.name || RACE_LABEL[r.distance]} (${RACE_LABEL[r.distance]}, ${ROLE_LABEL[r.role]}${r.target ? ", target" : ""})`).join("; ")}. The block this week builds toward ${baseMode ? "no race yet" : `the target race on ${p.race_date}`}. Only an A race gets a full taper. A B race is raced well inside training with the two days before it easy. A controlled day is a long training day at a fixed cap. A rehearsal is a short race used to practice pacing, fueling and transitions.`);
    if (targetRole !== "A" && !baseMode && p.race_date >= weekStart) ctx.notes.push(`The target race is marked as a ${ROLE_LABEL[targetRole]}, so there is no full taper: keep the two days before it easy and the day after it easy or rest.${targetRole === "controlled" ? " " + controlledCap(p.race_distance) : ""}`);
    const nearOther = otherRaces(p, weekStart).filter((r) => r.day <= addDays(weekStart, 13)).map((r) => ({ ...r, role: raceRole(r) }));
    const ctrl = nearOther.filter((r) => r.role === "controlled");
    const aOther = nearOther.filter((r) => r.role === "A");
    const bRaces = nearOther.filter((r) => r.role === "B" || r.role === "rehearsal");
    const bThis = bRaces.filter((r) => r.day <= addDays(weekStart, 6));
    const ctrlThis = ctrl.filter((r) => r.day <= addDays(weekStart, 6));
    const aThis = aOther.filter((r) => r.day <= addDays(weekStart, 6));
    const raceCount = bThis.length + ctrlThis.length + aThis.length;
    if (raceCount && ctx.hard_sessions_max > 0) ctx.hard_sessions_max = Math.max(0, ctx.hard_sessions_max - raceCount);
    if (ctrl.length) {
      ctx.controlled_days = ctrl.map((r) => ({ day: r.day, name: r.name, distance: r.distance, cap: controlledCap(r.distance) }));
      ctx.notes.push(`Controlled day${ctrl.length > 1 ? "s" : ""} (spec Part 3): ${ctrl.map((r) => `${r.name || RACE_LABEL[r.distance]} on ${r.day} (${dow(r.day)}, ${RACE_LABEL[r.distance]})`).join("; ")}. ${controlledCap(ctrl[0].distance)} Do not write the event itself into the week; it is already on the athlete's calendar with this cap. Keep the day before it short and easy and the two days after it easy or rest. State the cap in one plain sentence in the coach note.`);
    }
    if (aOther.length) {
      for (const sp of ["run", "bike", "swim"]) ctx.caps_minutes[sp] = Math.round(ctx.caps_minutes[sp] * (aThis.length ? 0.6 : 0.8));
      ctx.notes.push(`Another A race is close: ${aOther.map((r) => `${r.name || RACE_LABEL[r.distance]} on ${r.day} (${dow(r.day)}, ${RACE_LABEL[r.distance]})`).join("; ")}. Weekly minutes are already cut by ${aThis.length ? 40 : 20}% as a short taper (Wang and colleagues 2023: cut volume, keep intensity and frequency). Keep one short race pace session early in the week, keep the two days before the race easy, and do not write the race into the week.`);
    }
    if (bRaces.length) ctx.notes.push(`Secondary races the athlete entered (rule 25): ${bRaces.map((r) => `${r.name || RACE_LABEL[r.distance]} on ${r.day} (${dow(r.day)}, ${RACE_LABEL[r.distance]}, ${ROLE_LABEL[r.role]})`).join("; ")}. Do not write the race itself into the week; it is already on the athlete's calendar and counts as one of this week's hard sessions. Keep the two days before each race easy and the day after it easy or rest. Do not taper the whole week for a secondary race.`);
    if (rpeRows.length) {
      const wkLoad = [0, 1, 2].map((i) => {
        const from = addDays(weekStart, -7 * (i + 1)), to = addDays(weekStart, -7 * i);
        return Math.round(rpeRows.filter((r) => r.day >= from && r.day < to).reduce((s, r) => s + r.rpe * r.minutes, 0));
      });
      const ez = rpeRows.filter((r) => !r.hard).map((r) => r.rpe), hd = rpeRows.filter((r) => r.hard).map((r) => r.rpe);
      const aE = avg(ez), aH = avg(hd);
      ctx.notes.push(`Effort scores (session RPE, Foster method: effort 1 to 10 times minutes): weekly load ${wkLoad.join(", ")} for the last three weeks, newest first. Average effort: easy sessions ${aE === null ? "none rated" : aE.toFixed(1)}, hard sessions ${aH === null ? "none rated" : aH.toFixed(1)}.`);
      const feelsEasy = ez.length + hd.length >= 3 && (aE === null || aE <= 3) && (aH === null || aH <= 6);
      const feelsHard = aE !== null && aE >= 5 || aH !== null && aH >= 9;
      if (feelsEasy && !ctx.return_stage) {
        ctx.feels_easy = true;
        ctx.notes.push("The athlete is rating the plan as easy (rule 24). Plan at the top of the weekly limits and make the quality sessions more demanding, with longer main sets or more repetitions, while staying inside every limit.");
      } else if (feelsHard) {
        ctx.feels_hard = true;
        ctx.notes.push("The athlete is rating sessions as hard (rule 24). Keep this week at last week's level or slightly lighter, and keep easy sessions truly easy.");
      }
    }
    const win = await ramadanWindow(db, p, t);
    const weekDays = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(weekStart, i));
    const fastingDays = weekDays.filter((d2) => isFastingDay(p, win, d2));
    if (fastingDays.length >= 3) {
      for (const sp of ["run", "bike", "swim"]) ctx.caps_minutes[sp] = Math.round(ctx.caps_minutes[sp] * 0.85);
      if (!((p.race_distance === "marathon" || p.race_distance === "ironman") && ctx.weeks_to_race <= 8)) {
        ctx.long_run_max_min = Math.min(ctx.long_run_max_min, 120);
        ctx.single_run_max_min = Math.min(ctx.single_run_max_min, 120);
        ctx.notes.push("Ramadan: no session of any sport over 120 minutes this week.");
      }
      ctx.notes.push("Ramadan: weekly time has been lowered by 15%.");
    }
    if (fastingDays.length) {
      const st2 = sunTimes(fastingDays[0], p.country);
      ctx.notes.push(`Ramadan fasting days this week: ${fastingDays.map((d2) => `${d2} (${dow(d2)})`).join(", ")}. Sunset is about ${hhmm(st2.sunset)} and dawn about ${hhmm(st2.dawn)}. On these days hard sessions and any session over 60 minutes are done after iftar or before dawn, and before iftar only easy sessions of up to 60 minutes. Plan session types and lengths so this works.`);
    }
    const [{ data: fbk }, { data: busy }] = await Promise.all([
      db.from("session_feedback").select("day, rpe, feel").eq("user_id", p.user_id).gte("day", addDays(t, -21)).order("day"),
      db.from("busy_blocks").select("starts_at, ends_at, all_day, travel").eq("user_id", p.user_id).lt("starts_at", addDays(planEndOf(weekStart), 1) + "T00:00:00Z").gte("ends_at", weekStart + "T00:00:00Z").order("starts_at").limit(80)
    ]);
    const off = p.country === "United Arab Emirates" || p.country === "Oman" ? 4 : 3;
    const loc = (iso2) => new Date(Date.parse(iso2) + off * 36e5).toISOString().slice(0, 16).replace("T", " ");
    const busyText = (busy ?? []).map((b) => b.all_day ? `${loc(b.starts_at).slice(0, 10)} to ${loc(new Date(Date.parse(b.ends_at) - 1).toISOString()).slice(0, 10)} all day${b.travel ? " (travel or away)" : ""}` : `${loc(b.starts_at)} to ${loc(b.ends_at).slice(11)}${b.travel ? " (travel)" : ""}`);
    if (busyText.length) ctx.notes.push(`Busy times in the athlete's own calendar this week (local time): ${busyText.join("; ")}. Days with travel or long busy blocks get shorter sessions or sessions that work in a hotel gym, on a treadmill or in a pool; put the long session on a free day.`);
    const { data: fres } = await db.from("fitness_results").select("day, kind").eq("user_id", p.user_id).gte("day", addDays(t, -365));
    const lastOf = (kinds) => (fres ?? []).filter((r) => kinds.includes(r.kind)).map((r) => r.day).sort().pop() ?? null;
    const runLast = lastOf(["run_test", "race"]);
    const lastPlan = (pastWeeks ?? []).slice(-1)[0];
    const anyResult = (fres ?? []).length > 0;
    if (!p.zones && !anyResult) {
      ctx.notes.push("No measured zones yet. Threshold and interval sessions are still planned as normal (decision of 20 November 2026), set by perceived effort: easy is effort 2 to 4 out of 10 with full sentences, threshold is effort 6 to 7 with a few words at a time, intervals are effort 8 to 9 with a word or two. Write the effort in each step label.");
      if (ctx.week_index <= 1 || ctx.week_index % 4 === 0) ctx.notes.push("In the coach note you may add one short, friendly sentence saying that an optional fitness test, which the athlete can do on any day they choose from the Profile page, would let the coach set their zones more precisely. It is a recommendation only.");
    }
    if (p.zones) ctx.notes.push(`Measured zones: ${JSON.stringify(namedZones(p.zones))}. Mention heart rate or pace ranges in step labels where useful.`);
    const pref = p.strength_pref ?? "none";
    const raceSpecific = ctx.phase === "peak" || ctx.phase === "taper" || ctx.phase === "race";
    let strengthMax = pref === "none" ? 0 : raceSpecific ? 1 : 2;
    const daysToRaceNow = daysBetween(weekStart, raceDateEff);
    if (ctx.is_taper && daysToRaceNow < 7) strengthMax = 0;
    ctx.strength = { pref, max: strengthMax, last_day_before_race_min: 7 };
    if (strengthMax > 0) ctx.notes.push(`Strength (${pref === "gym" ? "gym" : "home, no equipment"}): ${strengthMax} session${strengthMax > 1 ? "s" : ""} this week, on the same day as a hard session (after it) or on an easy day, never the day before a hard session or the long session.${ctx.is_taper ? " Taper: light work only, and nothing in the last 7 days before the race." : ""}`);
    const rrT = raceRecovery(p.race_distance, p.race_km), recDays = rrT.noHard;
    if (!baseMode && p.race_date && p.race_date < weekStart) {
      const since = daysBetween(p.race_date, weekStart);
      if (since > recDays + 7) continue;
      ctx.phase = "recovery";
      ctx.hard_sessions_max = since >= recDays ? Math.min(ctx.hard_sessions_max, 1) : 0;
      ctx.intervals_allowed = since >= recDays;
      for (const sp of ["run", "bike", "swim"]) ctx.caps_minutes[sp] = Math.round(ctx.caps_minutes[sp] * 0.5);
      if (rrT.noRun && since < rrT.noRun) ctx.caps_minutes.run = 0;
      const labelT = p.race_distance === "ultra" && p.race_km ? `${p.race_km} km ultramarathon` : RACE_LABEL[p.race_distance] ?? p.race_distance;
      ctx.notes.push(`Post-race recovery: the athlete raced ${/^[aeiou]/i.test(labelT) ? "an" : "a"} ${labelT} on ${p.race_date}, ${since} day${since === 1 ? "" : "s"} before this week starts. Easy sessions only through day ${rrT.easy} after the race and no hard session through day ${rrT.noHard}${rrT.noRun ? `; rest on days 1 and ${rrT.rest} and no running through day ${rrT.noRun}, with easy cycling or swimming allowed after the rest days` : ""}. Remind the athlete in the note to choose the next race from the race list on the Profile page.`);
    }
    // Recovery after the athlete's last race when it is not the target race (8 Dec 2026, rule 17.1). The same values are used
    // by coach-chat and by the sessions trigger sessions_post_race_recovery, which changes any session that breaks them.
    if (p.last_race_date && p.last_race_distance && p.last_race_date !== p.race_date) {
      const lr = p.last_race_date, ld = p.last_race_distance;
      const rrL = raceRecovery(ld, p.last_race_km), rd = rrL.noHard, ed = rrL.easy;
      const weekEnd = addDays(weekStart, 6), noHard = addDays(lr, rd), easyTo = addDays(lr, ed);
      if (noHard >= weekStart) {
        const restTo = rrL.rest ? addDays(lr, rrL.rest) : null, noRunTo = rrL.noRun ? addDays(lr, rrL.noRun) : null;
        // Rule 21.1: once running is allowed again, a target race within 12 weeks sets the phase and the volume, not the earlier race.
        const towardTarget = !baseMode && p.race_date && p.race_date >= weekStart && ctx.weeks_to_race <= 12 && weekStart > (noRunTo ?? addDays(lr, 2));
        if (easyTo >= weekStart && !towardTarget) {
          ctx.phase = "recovery";
          for (const sp of ["run", "bike", "swim"]) ctx.caps_minutes[sp] = Math.round(ctx.caps_minutes[sp] * 0.5);
        }
        ctx.hard_sessions_max = noHard >= weekEnd ? 0 : Math.min(ctx.hard_sessions_max, 1);
        ctx.intervals_allowed = false;
        if (noRunTo && noRunTo >= weekEnd) ctx.caps_minutes.run = 0;
        const parts = [];
        if (restTo && restTo >= weekStart) parts.push(`rest through ${restTo}`);
        if (noRunTo && noRunTo >= weekStart) parts.push(`no running through ${noRunTo} (easy cycling or swimming after the rest days)`);
        if (easyTo >= weekStart) parts.push(`easy sessions only through ${easyTo}`);
        parts.push(`no hard session through ${noHard}`);
        const labelL = ld === "ultra" && p.last_race_km ? `${p.last_race_km} km ultramarathon` : RACE_LABEL[ld] ?? ld;
        ctx.notes.push(`Post-race recovery (rule 17.1): the athlete raced ${/^[aeiou]/i.test(labelL) ? "an" : "a"} ${labelL} on ${lr}, which is not the target race. Plan within these dates: ${parts.join("; ")}. The server changes any session that breaks them. In the coach note, say in one plain sentence that the week is built around recovery from that race.`);
      }
    }
    // The target race falls inside this week: the days after it follow rule 17.1 (8 Dec 2026; the sessions trigger enforces it).
    if (!baseMode && p.race_date && p.race_date >= weekStart && p.race_date < addDays(weekStart, 6)) {
      const partsR = [];
      if (rrT.noRun) partsR.push(`rest on ${addDays(p.race_date, 1)} and ${addDays(p.race_date, rrT.rest)}`, `no running through ${addDays(p.race_date, rrT.noRun)}`);
      partsR.push(`easy sessions only through ${addDays(p.race_date, rrT.easy)}`, `no hard session through ${addDays(p.race_date, recDays)}`);
      ctx.notes.push(`The target race is on ${p.race_date} (${dow(p.race_date)}) and is already on the athlete's calendar. After it, rule 17.1 applies: ${partsR.join("; ")}. The server changes any session after the race that breaks this.`);
    }
    // Hard work before a main race (rule 26.4). The sessions trigger sessions_race_close enforces the same days.
    const mainRaces = [...(!baseMode && targetRole === "A" && p.race_date ? [{ day: p.race_date, distance: p.race_distance }] : []), ...aOther.map((x) => ({ day: x.day, distance: x.distance }))];
    for (const mr of mainRaces) {
      const w = raceClose(mr.distance), lastTh = addDays(mr.day, -w.th), lastIv = addDays(mr.day, -w.iv);
      if (mr.day < weekStart || lastIv >= planEndOf(weekStart)) continue;
      if (lastTh < weekStart) ctx.hard_sessions_max = 0;
      else ctx.hard_sessions_max = Math.min(ctx.hard_sessions_max, Math.ceil((daysBetween(weekStart, lastTh) + 1) * 24 / ctx.hours_between_hard));
      ctx.notes.push(`The main race on ${mr.day} is close (rule 26.4). Last day for interval work (zone 4 or 5): ${lastIv}. Last day for threshold work in any sport: ${lastTh}. ${lastTh < weekStart ? "Both have passed, so the week holds no hard session in any sport. " : ""}After those days every session is easy, with strides allowed, and one short rehearsal at race pace is allowed 3 to 5 days before the race: at most 15 minutes of race pace in total, in zone 3, kind easy, intensity moderate. The two days before the race are rest or very easy.`);
    }
    const own = datedNotes((p.coach_notes ?? []).map((n) => n.text), weekStart, planEndOf(weekStart));
    if (own.length) ctx.notes.push(`The athlete already decided something for days of this week (rule 26.5). These words come before your own choice and before any advice above to plan close to the maximum; only the safety limits come before them. When they say only one kind of session, plan no other sport or kind on those days: ${own.map((x) => JSON.stringify(x)).join(" ")}`);
    if (p.race_distance === "ultra") ctx.notes.push(`The target distance is an ultramarathon${p.race_km ? ` of ${p.race_km} km` : ""}. Long runs stay within the 180 minute cap for marathon and Ironman athletes (rule 1.5).`);
    const trainedDays = [...ws.map((w) => w.started_at.slice(0, 10)), ...(doneRows ?? []).map((d) => d.day)];
    // With no watch and nothing marked Done, silence is not a break: the plan keeps its usual limits.
    const canJudge = trainedDays.length > 0 || !!p.intervals_connected_at;
    const lastW = canJudge ? [...trainedDays, ...(p.last_race_date && p.last_race_date <= t ? [p.last_race_date] : [])].sort().pop() : null;
    const gap = lastW ? daysBetween(lastW, t) : null;
    if (baseMode) {
      ctx.phase = "base";
      ctx.weeks_to_race = null;
      ctx.days_to_race = null;
      ctx.is_taper = false;
      ctx.base_week = true;
      ctx.hard_sessions_max = Math.min(ctx.hard_sessions_max, 2);
      ctx.notes.push(!p.race_date ? `No race date yet (spec Part 3): the athlete trains for the ${RACE_LABEL[p.race_distance]} without a race date. This is a base week that builds general fitness for that distance: mostly easy aerobic volume across the athlete's sports, at most ${ctx.hard_sessions_max} hard sessions of moderate length, strength if the athlete chose it, and no race-specific peak work. In the coach note, ask the athlete in one plain sentence to add their race and its date on the Profile page or in the coach chat when they have one.` : `No race ahead (spec Part 3): the last target race (${p.race_name || RACE_LABEL[p.race_distance]}, ${p.race_date}) has passed, recovery is over and no later race is entered. This is a base week that holds fitness: mostly easy aerobic volume across the athlete's sports, at most ${ctx.hard_sessions_max} hard sessions of moderate length, strength if the athlete chose it, and no race-specific peak work. In the coach note, ask the athlete in one plain sentence to add their next race on the Profile page so the coach can plan the season toward it.`);
    }
    if (gap !== null && gap >= 8 && !ctx.return_stage && !(!baseMode && p.race_date && p.race_date < weekStart)) {
      const f = gap <= 14 ? 0.7 : 0.5;
      for (const sp of ["run", "bike", "swim"]) ctx.caps_minutes[sp] = Math.round(ctx.caps_minutes[sp] * f);
      ctx.hard_sessions_max = Math.min(ctx.hard_sessions_max, gap > 14 ? 0 : 1);
      ctx.notes.push(`Return after a break: no recorded training for ${gap} days, so this week is at ${Math.round(f * 100)}% of the usual limit${gap > 14 ? " with no hard sessions" : ""}. If the break was illness, the illness rules apply instead.`);
    } else if (p.summer_active && p.race_conditions === "hot" && ctx.weeks_to_race >= 3 && ctx.weeks_to_race <= 4) {
      ctx.notes.push("Heat acclimation for a hot race: this athlete trains mostly indoors in summer, so put 60 to 90 minute easy to moderate sessions outdoors in the warmer part of the day on most days for the next 10 to 14 days, ending before the taper. The evening heat check still applies to every session.");
    }
    if (p.race_conditions === "altitude" && ctx.weeks_to_race <= 3) ctx.notes.push("The race is at altitude: in the note, advise arriving one to two weeks early if possible, otherwise the evening before, and racing by heart rate and effort.");
    if (p.race_conditions === "cool" && ctx.weeks_to_race <= 2) ctx.notes.push("The race will be cool: in the note, mention that pace will likely be faster than in hot training and to bring warm clothes for the start.");
    if (p.summer_active) ctx.notes.push("Summer indoor mode is on: plan runs on a treadmill at 1% incline, rides on the indoor trainer or Rouvy (long indoor rides at most 150 minutes, with a fan and fluids), and pool swims. Outdoor sessions only before sunrise on cooler days.");
    const why = [];
    const tot = (m) => Math.round(m.run + m.bike + m.swim);
    const capTot = ctx.caps_minutes.run + ctx.caps_minutes.bike + ctx.caps_minutes.swim;
    if (lastPlan) why.push(`Last week's plan had ${tot(lastPlan.planned_minutes)} minutes of swim, bike and run; this week's limit is ${capTot} minutes.`);
    const doneLast = minutesBySport(ws, addDays(weekStart, -7), weekStart);
    if (wsD.length || synthetic.length) why.push(`The athlete recorded about ${tot(doneLast)} minutes in the last seven days.`);
    if (ctx.is_recovery) why.push("This is a planned recovery week after the load weeks.");
    if (ctx.is_taper) why.push("This is a taper week before the race.");
    if (ctx.return_stage) why.push(`The athlete is in a graded return (${ctx.return_stage.replace("_", " week ")}).`);
    if (bThis.length) why.push("A secondary race falls in this week.");
    if (ctrlThis.length) why.push("A controlled day falls in this week.");
    if (baseMode) why.push("No race is ahead, so this is a base week that holds fitness.");
    if (ctx.feels_easy) why.push("The athlete has rated recent sessions as easy.");
    if (ctx.feels_hard) why.push("The athlete has rated recent sessions as hard.");
    const dg = lastRows.filter((x) => x.downgraded_reason).map((x) => x.downgraded_reason);
    if (dg.length) why.push(`Last week ${dg.length} session(s) were made easier by the safety rules (${[...new Set(dg)].join(", ")}).`);
    if (wsD.length) {
      const missed = lastRows.filter((x) => x.sport !== "rest" && x.minutes > 0 && x.day < t && (x.intensity === "hard" || x.kind === "long") && !wsD.some((w) => w.started_at.slice(0, 10) === x.day && (w.sport === x.sport || x.sport === "brick" && w.sport === "bike")));
      if (missed.length) why.push(`${missed.length} key session(s) from last week have no recorded workout.`);
    }
    if (why.length && !firstFull) ctx.notes.push(`Facts for the "Why this week changed" part of the coach note: ${why.join(" ")}`);
    applyMethod(p, ctx);
    await applyCoach(db, p, ctx);
    const st = dailyState(rules, t, cks || []);
    if (st.pause) continue;
    const byWeek = [0, 1, 2, 3].map((i) => {
      const from = addDays(weekStart, -7 * (i + 1)), to = addDays(weekStart, -7 * i);
      const inW = ws.filter((w) => w.started_at.slice(0, 10) >= from && w.started_at.slice(0, 10) < to);
      const sum = (sp) => Math.round(inW.filter((w) => w.sport === sp).reduce((s, w) => s + w.duration_s / 60, 0));
      const longest = (sp) => Math.round(Math.max(0, ...inW.filter((w) => w.sport === sp).map((w) => w.duration_s / 60)));
      return { week_start: from, run_min: sum("run"), bike_min: sum("bike"), swim_min: sum("swim"), longest_run_min: longest("run"), longest_ride_min: longest("bike") };
    });
    if (dry && !sample) {
      dryOut.push({ user: p.user_id.slice(0, 8), ctx, lastWeeks: byWeek, prompt: contextForPrompt(ctx) });
      continue;
    }
    const key = crypto.randomUUID();
    requests.push(planRequest({
      athleteKey: key,
      profile: {
        age: p.birth_year ? Number(t.slice(0, 4)) - p.birth_year : null,
        years_training: p.years_training,
        weekly_hours_reported: p.weekly_hours,
        level: ctx.level,
        race_distance: p.race_distance,
        race_km: p.race_distance === "ultra" ? p.race_km ?? null : void 0,
        raced_recently: p.last_race_date && p.last_race_date !== p.race_date ? { day: p.last_race_date, distance: p.last_race_distance, km: p.last_race_distance === "ultra" ? p.last_race_km ?? void 0 : void 0 } : void 0,
        race_date: baseMode ? null : p.race_date,
        race_role: baseMode ? null : targetRole,
        training_days: p.train_days,
        swim_days: p.swim_days,
        long_session_day: p.long_day,
        usual_time: p.train_time,
        heart_rate_monitor: p.has_hr,
        power_meter: p.has_power,
        indoor_trainer: p.has_trainer,
        strength_preference: p.strength_pref ?? "none",
        recovery_preference: p.recovery_pref ?? "standard",
        race_conditions: p.race_conditions ?? null,
        has_reported_injury_history: Boolean(p.injuries && p.injuries.trim()),
        preferences_told_to_coach: (p.coach_notes ?? []).map((n) => n.text),
        recent_session_feedback: (fbk ?? []).map((f) => ({ day: f.day, rpe: f.rpe, feel: f.feel }))
      },
      ctx,
      lastWeeks: byWeek,
      recentCheckins: (cks || []).filter((c) => c.day >= addDays(t, -14)).map((c) => ({ day: c.day, sleep_hours: c.sleep_hours, resting_hr: c.resting_hr, feel: c.feel }))
    }));
    users.push(p.user_id);
    contexts[key] = { user_id: p.user_id, ctx, athlete: a };
  }
  if (sample) {
    if (!requests.length) return json({ sample: null, reason: "no week to write for this athlete" });
    const r = await fetch(`${API2}/messages`, { method: "POST", headers: headers(), body: JSON.stringify(requests[0].params) });
    const a = await r.json();
    return json({ sample: a.content?.find((c) => c.type === "tool_use" && c.name === "submit_week")?.input ?? null, stop: a.stop_reason ?? a.error, usage: a.usage, week: weekStart, saved: false });
  }
  if (dry || racesOnly) return json({ dry: dryOut, races });
  if (!requests.length) return json({ submitted: 0, races });
  const id = await submitBatch(requests);
  await db.from("plan_batches").insert({ id, user_ids: users, context: contexts });
  return json({ submitted: requests.length, batch: id, races });
});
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
