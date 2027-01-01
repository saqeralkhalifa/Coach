// 1 Jan 2027 (v9): a triathlete's long run may be 45 percent of the running and is never capped under 30 minutes (rule 26.3).
// 1 Jan 2027 (v8): the writer is told how sessions reach the watch (rule set section 25), the same text as weekly-plans v30.
//   Rules version 2027-01-01-watch. Built by tests/watch-rules/build.py.
// 22 Dec 2026, Friday plan cycle (AI Coach project): weeks run Saturday to Friday from 9 Jan 2027, a starter week in the changeover week also
//   holds Friday 8 Jan, next=1 runs on Friday and does nothing more than two days before the next week starts.
// 14 Dec 2026, release schedule row (Training project build): one time setup invitation, setupinvite=1, prepared and not sent.
//   It goes only to an athlete who is confirmed, active, has not finished setup, has not signed in since 11 Dec 2026 18:00 Bahrain
//   and was never invited (profiles.setup_invited_at). setupinvite=1&dry=1 lists who would get it; setupinvite=1&preview=1&lang=en|ar
//   returns the email; only setupinvite=1&send=1 sends, and that call is made from the AI Coach project once Dr. Saqer has said so.
//   Nothing schedules it. Everything else in this function is unchanged from version 4.
// 10 Dec 2026, T1 fixes (Training project build): the prompt states the running threshold, interval and repetition minutes the
//   checker in collect-plans allows (rule 2.5), so a first week is not held for a cap the writer was never told. Rules version 2026-12-10-t1fix.
// starter-plans, written 30 Nov 2026 from the AI Coach project at Dr. Saqer's request.
// It writes plans for athletes that the weekly-plans function does not cover, and leaves weekly-plans untouched
// (weekly-plans belongs to the Training project build until 21 Jan 2027).
//   1. Athletes who have not finished the training profile get a starter week of easy running, every week.
//   2. Any eligible athlete with no plan for the current week gets one for the days left in it, so new sign-ups
//      do not wait for the Wednesday run.
// Plans go through the same Batch API, collect-plans validation and approval as every other plan.
// Params: current week by default; next=1 next week (starter athletes only); user=<id>; replace=1; dry=1;
//   onboard=1 also plans next week on Wednesday and Thursday; invite=1 emails starter athletes about finishing the profile;
//   remind=1 sends the one setup reminder about 24 hours after sign-up (hourly cron, 06:00 to 21:00 Bahrain; force=1 ignores the hours);
//   remind=1&backlog=1 sends it once to athletes who joined more than 7 days ago and were never reminded.
// Changed 8 Dec 2026 (quick fixes audit, AI Coach doc claude/Arabian_Method_Quick_Fixes_Done_2026-12-08.md): a finished profile now
//   means a race distance and years of training, with the race date optional (weekly-plans plans base weeks without a date);
//   a recent race (profiles.last_race_date and last_race_distance) brings rule 17.1 recovery into the first week; the ultramarathon
//   distance; the setup reminder; and the emails use the Night and sand theme of arabianmethod.com.
//
// Starter week rule and its sources:
//   Up to three easy sessions of 25 to 35 minutes a week (about 90 minutes), run-walk allowed, no hard sessions.
//   NHS Couch to 5K: three run-walk sessions of about 30 minutes a week for beginners (government program, coach practice level).
//   ACSM Guidelines for Exercise Testing and Prescription, 11th edition: start at light to moderate intensity when
//   fitness is unknown and progress gradually (consensus guideline).
//   WHO 2020 guidelines on physical activity: 150 to 300 minutes of moderate activity a week is the target, and starting
//   below it and building up is advised for inactive adults (consensus). The starter week is more conservative than
//   the WHO target on purpose, because the coach knows nothing about the athlete yet.
// Third change on 8 Dec 2026 at Dr. Saqer's request: rule 17.1 gives Ironman the week without running that the marathon and 70.3 have,
//   the ultramarathon gets values by its length (raceRecovery), and the last race can carry its length (profiles.last_race_km).
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string, f?: string) => {
  const v = Deno.env.get(k) ?? f;
  if (v === undefined) throw new Error(`Missing secret ${k}`);
  return v;
};
const admin = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
function isServer(req: Request) {
  const a = req.headers.get("Authorization") ?? "";
  const t = a.startsWith("Bearer ") ? a.slice(7) : "";
  if (!t) return false;
  if (t === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return true;
  try {
    const p = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return p.role === "service_role" && p.ref === new URL(env("SUPABASE_URL")).hostname.split(".")[0];
  } catch {
    return false;
  }
}
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bahrain", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const bahrainHour = () => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bahrain", hour: "2-digit", hour12: false }).format(new Date()));
const DAY = 864e5;
const d = (s: string) => new Date(s + "T00:00:00Z");
const addDays = (s: string, n: number) => new Date(d(s).getTime() + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((d(b).getTime() - d(a).getTime()) / DAY);
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dow = (s: string) => DOW[d(s).getUTCDay()];
// Friday plan cycle (Dr. Saqer's decision of 19 Dec 2026, rule section 22; schedule approved 22 Dec 2026).
// Until Thursday 31 Dec 2026 a week runs Friday to Thursday. The changeover week starts Friday 1 Jan 2027 and also holds
// Friday 8 Jan 2027. From Saturday 9 Jan 2027 a week runs Saturday to Friday. A plan also holds the days in tailDays:
// the first day of the next week, which the next plan rewrites (for the changeover plan Friday 8 and Saturday 9 Jan).
// Weeks counted before the change keep their Friday start. Keep this block the same in every function, in coach.js
// (amWeek) and in the database (am_week_start, am_week_end, am_plan_end).
var CYCLE_CHANGE = "2027-01-01", CYCLE_START = "2027-01-09";
function cycAdd(s: string, n: number) {
  return new Date(Date.parse(s + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
}
function weekStartOf(s: string) {
  const day = new Date(s + "T00:00:00Z").getUTCDay();
  if (s >= CYCLE_START) return cycAdd(s, -((day + 1) % 7));
  if (s > cycAdd(CYCLE_CHANGE, 6)) return CYCLE_CHANGE;
  return cycAdd(s, -((day + 2) % 7));
}
function weekEndOf(ws: string) {
  return cycAdd(ws, ws === CYCLE_CHANGE ? 7 : 6);
}
function nextWeekStart(ws: string) {
  return cycAdd(weekEndOf(ws), 1);
}
function prevWeekStart(ws: string) {
  return weekStartOf(cycAdd(ws, -1));
}
function tailDays(ws: string): string[] {
  if (ws === CYCLE_CHANGE) return [cycAdd(ws, 7), cycAdd(ws, 8)];
  return ws >= CYCLE_START ? [cycAdd(ws, 7)] : [];
}
function planEndOf(ws: string) {
  const tl = tailDays(ws);
  return tl.length ? tl[tl.length - 1] : cycAdd(ws, 6);
}
const TRI = ["sprint", "olympic", "70.3", "ironman"];
const RULES_VERSION = "2027-01-01-level";
const STARTER_DAYS = ["Fri", "Sun", "Tue"];
const STARTER_WEEK_MIN = 90;
const isBasic = (p: any) => !p.race_distance || !p.years_training;
const RACE_LABEL: Record<string, string> = { "3k": "3 km", "5k": "5 km", "10k": "10 km", "15k": "15 km", half_marathon: "half marathon", marathon: "marathon", ultra: "ultramarathon", sprint: "sprint triathlon", olympic: "Olympic triathlon", "70.3": "70.3 triathlon", ironman: "Ironman triathlon" };
// Rule 17.1, recovery after a race (approved 11 Nov 2026). On 8 Dec 2026 Ironman gained the week without running that the marathon
// and 70.3 already had, and the ultramarathon got values by its length (AI Coach doc claude/AI_Coach_Training_Rules.md, rule 17.1).
// Day 0 is race day. rest: no training through this day; noRun: no running through this day (easy cycling or swimming after the
// rest days); easy: easy sessions only through this day; noHard: the first hard session comes after this day. An ultramarathon whose
// length is not known gets the values for 100 km and over. The same values are in coach-chat, weekly-plans, starter-plans and the
// database function race_recovery_days, which the sessions trigger enforce_post_race_recovery uses.
function raceRecovery(dist: string, km?: number | null) {
  if (dist === "ultra") {
    const k = Number(km) || 0;
    if (k > 42.2 && k < 60) return { rest: 2, noRun: 7, easy: 14, noHard: 21 };
    if (k >= 60 && k < 100) return { rest: 2, noRun: 7, easy: 14, noHard: 28 };
    return { rest: 2, noRun: 7, easy: 21, noHard: 28 };
  }
  const noHard = ({ "3k": 5, "5k": 7, "10k": 7, "15k": 10, sprint: 7, half_marathon: 10, olympic: 10, marathon: 21, "70.3": 21, ironman: 28 } as Record<string, number>)[dist] ?? 7;
  const easy = ({ "15k": 5, half_marathon: 5, olympic: 5, marathon: 14, "70.3": 14, ironman: 14 } as Record<string, number>)[dist] ?? 3;
  const long = dist === "marathon" || dist === "70.3" || dist === "ironman";
  return { rest: long ? 2 : 0, noRun: long ? 7 : 0, easy, noHard };
}

function athleteLevel(years: string, hours: number) {
  if (years === "lt1") return "beginner";
  if (years === "1to2") return hours >= 6 ? "intermediate" : "developing";
  if (years === "3to5") return hours >= 8 ? "experienced" : hours >= 4 ? "intermediate" : "developing";
  return hours >= 10 ? "competitive" : hours >= 5 ? "experienced" : "intermediate";
}
const LEVEL_GUIDE: Record<string, string> = {
  beginner: "Athlete level: beginner (rule 22). Keep sessions simple: mostly easy aerobic work, technique and strides. When hard sessions are allowed, use short controlled efforts such as 6 x 2 minutes at threshold effort.",
  developing: "Athlete level: developing (rule 22). Use the hard sessions allowed: one threshold or tempo session (for example 3 x 8 minutes) and one short interval session (for example 6 x 2 minutes), each with a full warm up and cool down.",
  intermediate: "Athlete level: intermediate (rule 22). Use the full number of hard sessions allowed, with main sets such as 3 x 10 minutes at threshold, 5 x 3 minutes at interval effort, and a steady block inside the long session in build weeks.",
  experienced: "Athlete level: experienced (rule 22). This athlete has years of training and handles real work, so the week must not look like a beginner's plan. Use the hard sessions allowed with substantial main sets. Easy days stay easy.",
  competitive: "Athlete level: competitive (rule 22). Plan at 95 to 100% of the weekly minutes and use every hard session the limits allow with full main sets. Easy days stay easy.",
};
const STARTER_NOTE = "STARTER PLAN: this athlete has not finished the training profile, so the coach does not know their experience, weekly hours or race. Write a gentle general fitness week of easy running only, with up to three sessions of 25 to 35 minutes on the training days given, never on two days in a row. Each session starts with 5 minutes of brisk walking and uses run-walk (for example 2 minutes running and 1 minute walking, repeated) so that a newcomer can do it; a fitter athlete may run the whole time at the same easy effort. Easy effort only: 2 to 4 out of 10, able to talk in full sentences. No hard sessions, no strength and no fitness test. In the coach note, include one plain sentence saying that finishing the training profile on the Profile page will let the coach rewrite the plan around the athlete's experience, available time and race.";

function buildCtx(p: any, weekStart: string, firstDay: string, t: string) {
  const basic = isBasic(p);
  const last = addDays(weekStart, 6);
  const f = (daysBetween(firstDay, last) + 1) / 7;
  const blocked: string[] = [];
  for (let x = weekStart; x < firstDay; x = addDays(x, 1)) blocked.push(x);
  const age = p.birth_year ? Number(t.slice(0, 4)) - p.birth_year : null;
  const masters = (age !== null && age >= 45) || p.recovery_pref === "extra";
  const notes: string[] = [];
  let full: { run: number; bike: number; swim: number }, hard: number, intervals: boolean, level: string, singleMax: number, longMax: number;
  let phase = "base";
  if (basic) {
    full = { run: STARTER_WEEK_MIN, bike: 0, swim: 0 };
    hard = 0;
    intervals = false;
    level = "beginner";
    singleMax = 35;
    longMax = 35;
    notes.push(STARTER_NOTE);
  } else {
    const hours = Math.max(1, Number(p.weekly_hours || 3));
    const split = TRI.includes(p.race_distance) ? { run: 0.3, bike: 0.5, swim: 0.2 } : { run: 1, bike: 0, swim: 0 };
    full = { run: hours * 60 * split.run, bike: hours * 60 * split.bike, swim: hours * 60 * split.swim };
    hard = 1;
    intervals = p.years_training !== "lt1";
    level = athleteLevel(p.years_training, hours);
    singleMax = Math.max(30, full.run * 0.3);
    const timeCap = p.race_distance === "marathon" || p.race_distance === "ironman" || p.race_distance === "ultra" ? 180 : 150;
    longMax = Math.min(Math.max(30, full.run * (TRI.includes(p.race_distance) ? 0.45 : 0.3)), timeCap, singleMax); // rule 26.3
    notes.push("First days with Arabian Method: no watch history is used yet, so the limits come from the hours the athlete reported, and the first weeks are planned at the athlete's current level. The normal weekly plan takes over when the next training week starts.");
    if (!p.race_date) notes.push(`No race date yet: the athlete trains for the ${RACE_LABEL[p.race_distance] ?? p.race_distance} without a date, so this is a base week for that distance with no race-specific peak work. In the coach note, ask in one plain sentence for the race and its date when the athlete has one.`);
    if (p.race_distance === "ultra") notes.push(`The target distance is an ultramarathon${p.race_km ? ` of ${p.race_km} km` : ""}. Long runs stay within the 180 minute cap for marathon and Ironman athletes (rule 1.5).`);
  }
  // A recent race that is not the target race: rule 17.1 for the days this plan covers. The sessions trigger enforces the same dates.
  if (p.last_race_date && p.last_race_distance && p.last_race_date !== p.race_date) {
    const lr = p.last_race_date, ld = p.last_race_distance;
    const rr = raceRecovery(ld, p.last_race_km);
    const noHard = addDays(lr, rr.noHard), easyTo = addDays(lr, rr.easy);
    if (noHard >= firstDay) {
      const restTo = rr.rest ? addDays(lr, rr.rest) : null, noRunTo = rr.noRun ? addDays(lr, rr.noRun) : null;
      if (easyTo >= firstDay) {
        phase = "recovery";
        full = { run: full.run * 0.5, bike: full.bike * 0.5, swim: full.swim * 0.5 };
      }
      hard = 0;
      intervals = false;
      if (noRunTo && noRunTo >= last) full.run = 0;
      const parts: string[] = [];
      if (restTo && restTo >= firstDay) parts.push(`rest through ${restTo}`);
      if (noRunTo && noRunTo >= firstDay) parts.push(`no running through ${noRunTo} (easy cycling or swimming after the rest days)`);
      if (easyTo >= firstDay) parts.push(`easy sessions only through ${easyTo}`);
      parts.push(`no hard session through ${noHard}`);
      const label = ld === "ultra" && p.last_race_km ? `${p.last_race_km} km ultramarathon` : RACE_LABEL[ld] ?? ld;
      notes.push(`Post-race recovery (rule 17.1): the athlete raced ${/^[aeiou]/i.test(label) ? "an" : "a"} ${label} on ${lr}. Plan within these dates: ${parts.join("; ")}. The server changes any session that breaks them. In the coach note, say in one plain sentence that the week is built around recovery from that race.`);
    }
  }
  if (blocked.length) notes.push(`This plan is written part way through the week and covers only ${firstDay} (${dow(firstDay)}) to ${last} (${dow(last)}). Do not write any session before ${firstDay}. The weekly limits above are already reduced for the shorter week.`);
  const r = (x: number) => Math.max(0, Math.round(x));
  const daysToRace = p.race_date ? daysBetween(weekStart, p.race_date) : null;
  return {
    week_start: weekStart,
    week_index: 1,
    weeks_to_race: daysToRace === null ? null : Math.ceil(daysToRace / 7),
    days_to_race: daysToRace,
    phase,
    is_recovery: false,
    is_taper: false,
    feasible: true,
    caps_minutes: { run: r(full.run * f), bike: r(full.bike * f), swim: r(full.swim * f) },
    single_run_max_min: r(singleMax),
    long_run_max_min: r(longMax),
    hard_sessions_max: hard,
    hours_between_hard: masters ? 72 : 48,
    intervals_allowed: intervals,
    masters,
    level,
    rules_version: RULES_VERSION,
    notes,
    blocked_days: blocked,
    strength: { pref: "none", max: 0, last_day_before_race_min: 7 },
    starter: basic,
  };
}

// Rule 2.5 and the run session caps of the checker in collect-plans (10 Dec 2026), the same text as weekly-plans.
function runCapsText(ctx: any) {
  const run = ctx.caps_minutes?.run || 0;
  if (run <= 0 || !(ctx.hard_sessions_max > 0)) return "";
  const th = Math.max(20, Math.floor(run * 0.1)), iv = Math.max(6, Math.floor(run * 0.08)), rp = Math.max(6, Math.floor(run * 0.05));
  return `Run work caps (rule 2.5, checked by the server, and a week that breaks them waits for review): count the steps at zone 3 or above inside each run. A threshold run holds at most 10% of the running minutes you plan this week, and never less than 20 minutes is allowed, so at the run maximum of ${run} minutes a threshold run holds at most ${th} minutes at zone 3 or above. An interval run holds at most 8% (at most ${iv} minutes at the run maximum, floor 6) and a repetition run at most 5% (at most ${rp} minutes, floor 6). If you plan fewer running minutes, these caps shrink with them. Warm up, recoveries between repeats and cool down stay in zones 1 and 2.`;
}
function limitsText(ctx: any) {
  return [
    `Week starting ${ctx.week_start} (${dow(ctx.week_start)} to ${dow(addDays(ctx.week_start, 6))}). ${ctx.starter ? "No race chosen yet." : ctx.weeks_to_race === null ? "Week 1 of the athlete's plan, with no race date yet." : `Week 1 of the athlete's plan, ${ctx.weeks_to_race} weeks to race.`}`,
    `Phase: ${ctx.phase}.`,
    LEVEL_GUIDE[ctx.level] ?? "",
    `Maximum minutes this week: run ${ctx.caps_minutes.run}, bike ${ctx.caps_minutes.bike}, swim ${ctx.caps_minutes.swim}.`,
    "Plan close to the maximum minutes.",
    "Minimum session length: run 20 min, bike 30 min, swim 20 min. Use fewer, longer sessions rather than very short ones.",
    `No single run over ${ctx.single_run_max_min} min. Long run no more than ${ctx.long_run_max_min} min.`,
    ctx.hard_sessions_max > 0 ? `At most ${ctx.hard_sessions_max} hard session, at least ${ctx.hours_between_hard} hours from any other hard session.` : "No hard sessions this week.",
    "At least 75% of total time in zones 1 and 2 (aim for 80%); threshold time (zone 3) under 40%.",
    ctx.intervals_allowed ? "" : "No interval or repetition sessions this week; strides and steady efforts only.",
    runCapsText(ctx),
    ...ctx.notes,
  ].filter(Boolean).join("\n");
}

// Same model, system prompt and tool as weekly-plans (copied 30 Nov 2026), so collect-plans reads the answer the same way.
const PLAN_MODEL = "claude-sonnet-5-5";
const API = "https://api.anthropic.com/v1";
const headers = () => ({ "x-api-key": env("ANTHROPIC_API_KEY"), "anthropic-version": "2023-06-01", "content-type": "application/json" });
const SYSTEM = `You are the planning engine for Arabian Method, a running and triathlon coaching service supervised by the Arabian Method team.
You write one training week at a time for one adult athlete.
Method: session design follows Joe Friel for triathlon and Jack Daniels for running. Most training is easy (zones 1 and 2). Hard sessions are threshold, interval or repetition work.
Match the athlete's level, which is given in the request. An experienced or competitive athlete must get sessions with real main sets, never a beginner's week.
Hard limits are given in the request. Stay inside them. The server checks every limit after you answer and will cut or remove anything outside them, so plan within them from the start.
Zones are heart rate zones 1 to 5. Zone 1 and 2 are easy, zone 3 is threshold, zones 4 and 5 are hard intervals. When the athlete has no measured zones, describe intensity by effort in the step labels: easy means the athlete can speak in full sentences (effort 2 to 4 out of 10), threshold is comfortably hard with a few words at a time (effort 6 to 7), intervals are hard with a word or two (effort 8 to 9).
The request names the days of the training week. Use only the athlete's training days, put swims on the preferred swim days where possible, and put the long session on the long session day.
Every session needs English and Arabic titles. Arabic must be Modern Standard Arabic, plain and correct.
The coach note is two or three plain sentences to the athlete explaining what the week is for. No medical advice, no exclamation marks, no slogans, no em or en dashes.
Never prescribe training through pain or illness. If the data suggests a problem, keep the week easy and say so in the note.
Each session has a purpose line in English and Arabic: one plain sentence on why the session is there. For any session over 90 minutes, the purpose line also gives fueling guidance: 1 to 2 hours, up to 30 grams of carbohydrate an hour; 2 to 2.5 hours, up to 60; longer, up to 90 from mixed glucose and fructose products, only in amounts the athlete has practiced; drink to thirst. Never mention supplements, caffeine or medication.
Bike threshold work is at most two blocks of 20 minutes in one session.
Do not put fitness tests into the week. Tests are optional and the athlete does them on a day of their own choosing.
Strength sessions use sport "strength" and kind "strength", 30 to 45 minutes, with steps naming the exercises. Strength steps use zone 1.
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
const TOOL = {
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
            purpose_en: { type: "string" },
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
                  km: { type: ["number", "null"], description: "Only in a session the athlete asked for by distance." },
                },
              },
            },
          },
        },
      },
    },
  },
};

async function sendEmail(to: string, subject: string, html: string, text: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("MAIL_FROM", "Arabian Method <coach@arabianmethod.com>"), to: [to], subject, html, text }),
  });
  if (!r.ok) console.error("Email failed", r.status, await r.text());
  return r.ok;
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Night and sand email layout, matching arabianmethod.com: dark blue header and footer, white card on sand, gold only on dark blue.
function emailHtml(ar: boolean, parts: string[], button: { href: string; label: string }, sign: string) {
  const dir = ar ? "rtl" : "ltr", align = ar ? "right" : "left";
  const font = "'Readex Pro',Arial,Helvetica,sans-serif";
  const link = (pp: string) => esc(pp).replace(/https:\/\/arabianmethod\.com\/#[a-z]+/g, (u) => `<a href="${u}" style="color:#0F1B2D;font-weight:600">${u.replace("https://", "")}</a>`);
  return `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${dir}"><body style="margin:0;padding:0;background:#F6F2EB">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F2EB"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E5DED2;border-radius:12px;overflow:hidden">
<tr><td dir="${dir}" style="background:#0F1B2D;padding:18px 24px;font-family:${font};font-size:18px;font-weight:600;color:#E2A93B;text-align:${align}">${ar ? "المنهج العربي" : "Arabian Method"}</td></tr>
<tr><td dir="${dir}" style="padding:24px;font-family:${font};font-size:16px;line-height:1.65;color:#374151;text-align:${align}">
${parts.map((pp) => `<p style="margin:0 0 16px">${link(pp)}</p>`).join("")}
<p style="margin:24px 0"><a href="${button.href}" style="display:inline-block;background:#0F1B2D;color:#FFFFFF;text-decoration:none;font-family:${font};font-weight:600;font-size:16px;padding:12px 22px;border-radius:8px">${esc(button.label)}</a></p>
<p style="margin:16px 0 0;color:#5B6472;font-size:14px">${esc(sign)}</p></td></tr>
<tr><td dir="${dir}" style="background:#0F1B2D;padding:14px 24px;font-family:${font};font-size:13px;text-align:${align}"><a href="https://arabianmethod.com" style="color:#E2A93B;text-decoration:none">arabianmethod.com</a></td></tr>
</table></td></tr></table></body></html>`;
}

async function invite(db: any, only: string | null, dry: boolean) {
  const { data: adm } = await db.from("admins").select("user_id");
  const admins = new Set((adm ?? []).map((x: any) => x.user_id));
  let q = db.from("profiles").select("user_id, lang, race_date, race_distance, years_training").eq("status", "active");
  if (only) q = q.eq("user_id", only);
  const { data } = await q;
  const list = (data ?? []).filter((p: any) => isBasic(p) && !admins.has(p.user_id));
  let sent = 0;
  for (const p of list) {
    const ar = p.lang === "ar";
    const parts = ar
      ? [
        "خطتك الأولى موجودة الآن في صفحة أسبوعي على https://arabianmethod.com/#week، وستصلك كل حصة بالبريد الإلكتروني أيضا مساء اليوم الذي قبلها.",
        "هي خطة خفيفة من الجري السهل، لأن ملفك التدريبي لم يكتمل بعد، ولا يعرف المدرب خبرتك ولا الوقت المتاح لك ولا السباق الذي تستعد له.",
        "إذا أكملت الإعداد على https://arabianmethod.com/#setup، سيكتب المدرب خطة جديدة تناسب إجاباتك، وتحل محل الخطة الأولى حين تصبح جاهزة.",
      ]
      : [
        "Your starter plan is now on your My week page at https://arabianmethod.com/#week, and each session will also reach you by email the evening before.",
        "It is a gentle plan of easy running, because your training profile is not finished yet and the coach does not know your experience, the time you have or the race you are aiming for.",
        "If you finish your setup at https://arabianmethod.com/#setup, the coach will write a new plan around your answers, and it will replace the starter plan as soon as it is ready.",
      ];
    const sign = ar ? "فريق المنهج العربي" : "Arabian Method Team";
    const text = parts.join("\n\n") + "\n\n" + sign;
    const html = emailHtml(ar, parts, { href: "https://arabianmethod.com/#setup", label: ar ? "أكمل الإعداد" : "Finish my setup" }, sign);
    if (dry) { sent++; continue; }
    const { data: u } = await db.auth.admin.getUserById(p.user_id);
    const email = u?.user?.email;
    if (!email) continue;
    if (await sendEmail(email, ar ? "خطتك الأولى من المنهج العربي" : "Your starter plan from Arabian Method", html, text)) sent++;
  }
  return { invite: sent, of: list.length, dry };
}

// One reminder, about 24 hours after sign-up, to athletes whose setup is not finished (quick fixes audit, fix 2).
// Only athletes who joined in the last 7 days are reminded, so people who joined before this was added get no surprise email.
// backlog=1 (8 Dec 2026, at Dr. Saqer's request) sends the same single reminder once to athletes who joined more than 7 days ago
// and were never reminded, naming the day they joined. setup_reminded_at stops any second reminder in both modes.
async function remind(db: any, only: string | null, dry: boolean, force: boolean, backlog = false) {
  const h = bahrainHour();
  if (!force && (h < 6 || h >= 21)) return { remind: 0, quiet: true };
  const { data: adm } = await db.from("admins").select("user_id");
  const admins = new Set((adm ?? []).map((x: any) => x.user_id));
  const now = Date.now();
  let q = db.from("profiles").select("user_id, lang, full_name, race_distance, years_training, created_at, setup_reminded_at")
    .eq("status", "active").is("setup_reminded_at", null);
  q = backlog
    ? q.lt("created_at", new Date(now - 7 * DAY).toISOString())
    : q.lte("created_at", new Date(now - DAY).toISOString()).gte("created_at", new Date(now - 7 * DAY).toISOString());
  if (only) q = q.eq("user_id", only);
  const { data } = await q;
  const list = (data ?? []).filter((p: any) => isBasic(p) && !admins.has(p.user_id));
  let sent = 0;
  const out: any[] = [];
  for (const p of list) {
    const ar = p.lang === "ar";
    const first = String(p.full_name || "").trim().split(/\s+/)[0] || "";
    const joined = new Date(p.created_at);
    const whenEn = backlog ? `on ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Asia/Bahrain" }).format(joined)}` : "a day ago";
    const whenAr = backlog ? `في ${new Intl.DateTimeFormat("ar-u-nu-arab", { day: "numeric", month: "long", timeZone: "Asia/Bahrain" }).format(joined)}` : "قبل يوم";
    const parts = ar
      ? [
        first ? `مرحبا ${first}،` : "مرحبا،",
        `انضممت إلى المنهج العربي ${whenAr}، ولم يكتمل إعداد ملفك التدريبي بعد. وإلى أن يكتمل، لا يستطيع المدرب أن يقدم لك إلا أسبوعا تمهيديا خفيفا، لأنه لا يعرف خبرتك ولا الوقت المتاح لك كل أسبوع ولا السباق الذي تستعد له.`,
        `${backlog ? "صار الإعداد صفحة واحدة قصيرة تستغرق دقيقتين تقريبا" : "يستغرق الإعداد دقيقتين تقريبا"}: سباقك أو المسافة التي تتدرب لها، وتاريخ السباق إن كان لديك تاريخ، وسنوات تدريبك، وأيام تدريبك، وساعاتك الأسبوعية. ويمكنك أيضا أن تخبر المدرب بهذه التفاصيل في محادثة المدرب على الموقع.`,
      ]
      : [
        first ? `Hello ${first},` : "Hello,",
        `You joined Arabian Method ${whenEn}, and your training setup is not finished yet. Until it is, the coach can only give you a gentle starter week, because it does not know your experience, the time you have each week or the race you are preparing for.`,
        `${backlog ? "The setup is now one short page and takes about two minutes" : "The setup takes about two minutes"}: your race or the distance you train for, the race date if you have one, your years of training, your training days and your weekly hours. You can also tell the coach these details in the coach chat on the site.`,
      ];
    const sign = ar ? "فريق المنهج العربي" : "Arabian Method Team";
    const text = parts.join("\n\n") + "\n\nhttps://arabianmethod.com/#setup\n\n" + sign;
    const html = emailHtml(ar, parts, { href: "https://arabianmethod.com/#setup", label: ar ? "أكمل الإعداد" : "Finish my setup" }, sign);
    if (dry) { out.push(backlog ? { user: p.user_id.slice(0, 8), lang: p.lang, text } : p.user_id.slice(0, 8)); sent++; continue; }
    const { data: u } = await db.auth.admin.getUserById(p.user_id);
    const email = u?.user?.email;
    await db.from("profiles").update({ setup_reminded_at: new Date().toISOString() }).eq("user_id", p.user_id);
    if (!email) continue;
    if (await sendEmail(email, ar ? "أكمل إعداد خطتك في المنهج العربي" : "Finish setting up your Arabian Method plan", html, text)) { sent++; out.push(p.user_id.slice(0, 8)); }
  }
  return { remind: sent, of: list.length, users: out, dry };
}

// One time setup invitation (release schedule row of 14 December 2026, approved by Dr. Saqer on 10 December 2026).
// Rule: confirmed email, status active, setup not finished (isBasic), no sign in since 11 December 2026 at 18:00 Bahrain,
// never invited (profiles.setup_invited_at), not an admin. It says it is the last email about setup, so a send also sets
// setup_reminded_at, which keeps the hourly reminder from writing again. Nothing schedules this mode.
const INVITE_SINCE = "2026-12-11T15:00:00Z";
function inviteMail(ar: boolean, first: string) {
  const parts = ar
    ? [
      first ? `مرحبا ${first}،` : "مرحبا،",
      "لم يكتمل إعداد ملفك التدريبي في المنهج العربي بعد. صار الإعداد الآن محادثة قصيرة مع المدرب تستغرق دقيقتين تقريبا، يسألك فيها أسئلة بسيطة عن سباقك وأيام تدريبك وساعاتك الأسبوعية، وتجيب بكلماتك أنت بالعربية أو بالإنجليزية.",
      "بعد أن تؤكد الملخص الذي يكتبه المدرب، يظهر أسبوعك الأول عادة في صفحة أسبوعي خلال دقائق قليلة. والعضوية مجانية.",
      "هذه آخر رسالة نرسلها إليك بشأن الإعداد.",
    ]
    : [
      first ? `Hello ${first},` : "Hello,",
      "Your Arabian Method training setup is not finished yet. The setup is now a short conversation with the coach that takes about two minutes. It asks a few plain questions about your race, your training days and your weekly hours, and you answer in your own words, in English or Arabic.",
      "Once you confirm the summary the coach writes, your first week usually appears on My week in a few minutes. Membership is free.",
      "This is the last email we will send you about your setup.",
    ];
  const sign = ar ? "فريق المنهج العربي" : "The Arabian Method team";
  const button = { href: "https://arabianmethod.com/#setup", label: ar ? "ابدأ المحادثة" : "Start the conversation" };
  return {
    subject: ar ? "إعداد خطتك في المنهج العربي صار محادثة قصيرة" : "Your Arabian Method setup is now a short conversation",
    html: emailHtml(ar, parts, button, sign),
    text: parts.join("\n\n") + "\n\n" + button.label + ": https://arabianmethod.com/#setup\n\n" + sign,
  };
}
async function setupInvite(db: any, only: string | null, dry: boolean, send: boolean) {
  const { data: adm } = await db.from("admins").select("user_id");
  const admins = new Set((adm ?? []).map((x: any) => x.user_id));
  let q = db.from("profiles").select("user_id, lang, full_name, race_distance, years_training, created_at, setup_invited_at, setup_reminded_at")
    .eq("status", "active").is("setup_invited_at", null);
  if (only) q = q.eq("user_id", only);
  const { data } = await q;
  const cands = (data ?? []).filter((p: any) => isBasic(p) && !admins.has(p.user_id));
  const out: any[] = [];
  let sent = 0, en = 0, ar = 0;
  for (const p of cands) {
    const { data: u } = await db.auth.admin.getUserById(p.user_id);
    const user = u?.user;
    if (!user?.email || !user.email_confirmed_at) continue;
    if (user.last_sign_in_at && user.last_sign_in_at >= INVITE_SINCE) continue;
    const isAr = p.lang === "ar";
    if (isAr) ar++; else en++;
    const row = { user: p.user_id.slice(0, 8), lang: isAr ? "ar" : "en", joined: String(p.created_at).slice(0, 10), last_sign_in: user.last_sign_in_at ? String(user.last_sign_in_at).slice(0, 10) : null };
    if (!send || dry) { out.push(row); continue; }
    const first = String(p.full_name || "").trim().split(/\s+/)[0] || "";
    const m = inviteMail(isAr, first);
    const stamp = new Date().toISOString();
    await db.from("profiles").update({ setup_invited_at: stamp, setup_reminded_at: p.setup_reminded_at ?? stamp }).eq("user_id", p.user_id);
    if (await sendEmail(user.email, m.subject, m.html, m.text)) { sent++; out.push(row); }
  }
  return { setupinvite: send && !dry ? sent : 0, would_send: en + ar, en, ar, users: out, dry: !send || dry };
}

Deno.serve(async (req) => {
  if (!isServer(req)) return new Response("Forbidden", { status: 403 });
  const q = new URL(req.url).searchParams;
  const db = admin();
  const t = today();
  const only = q.get("user");
  const dry = q.get("dry") === "1";
  if (q.get("setupinvite") === "1") {
    if (q.get("preview") === "1") {
      const m = inviteMail(q.get("lang") === "ar", q.get("lang") === "ar" ? "سارة" : "Sara");
      return new Response(m.html, { headers: { "Content-Type": "text/html; charset=utf-8", "X-Subject": encodeURIComponent(m.subject) } });
    }
    if (!dry && q.get("send") !== "1") return json({ error: "Add dry=1 to list, preview=1&lang=en|ar to see the email, or send=1 to send." }, 400);
    return json(await setupInvite(db, only, dry, q.get("send") === "1"));
  }
  if (q.get("invite") === "1") return json(await invite(db, only, dry));
  if (q.get("remind") === "1") return json(await remind(db, only, dry, q.get("force") === "1", q.get("backlog") === "1"));
  const replace = q.get("replace") === "1";
  const cur = weekStartOf(t), nxt = nextWeekStart(cur), tomorrow = addDays(t, 1);
  // The scheduled next=1 run writes next week only on the two days before it starts.
  if (q.get("next") === "1" && !only && !dry && daysBetween(t, nxt) > 2) return json({ submitted: 0, not_due: nxt });
  const jobs: { weekStart: string; firstDay: string; starterOnly: boolean }[] = [];
  if (q.get("next") === "1") jobs.push({ weekStart: nxt, firstDay: nxt, starterOnly: true });
  else {
    if (tomorrow <= weekEndOf(cur)) jobs.push({ weekStart: cur, firstDay: tomorrow, starterOnly: false });
    if (q.get("onboard") === "1" && daysBetween(t, nxt) <= 2) jobs.push({ weekStart: nxt, firstDay: nxt, starterOnly: true });
  }
  const { data: adm } = await db.from("admins").select("user_id");
  const admins = new Set((adm ?? []).map((x: any) => x.user_id));
  let aq = db.from("profiles").select("*").eq("status", "active").gte("paid_until", t);
  if (only) aq = aq.eq("user_id", only);
  const { data: athletes } = await aq;
  const requests: any[] = [], users: string[] = [], contexts: Record<string, any> = {}, out: any[] = [];
  for (const job of jobs) {
    for (const p of athletes ?? []) {
      const who = p.user_id.slice(0, 8);
      if (admins.has(p.user_id)) continue;
      const basic = isBasic(p);
      if (job.starterOnly && !basic) continue;
      if (!replace) {
        const { data: ex } = await db.from("plans").select("id").eq("user_id", p.user_id).eq("week_start", job.weekStart).not("status", "in", "(rejected,superseded)").limit(1);
        if (ex?.length) continue;
      }
      const { data: cks } = await db.from("checkins").select("day, sleep_hours, resting_hr, feel, pain, ill, fever, warning_symptom").eq("user_id", p.user_id).gte("day", addDays(t, -14)).order("day");
      const latest = (cks ?? []).filter((c: any) => c.day >= addDays(t, -1));
      if (latest.some((c: any) => c.pain || c.ill || c.fever || c.warning_symptom)) { out.push({ user: who, skipped: "pain or illness reported" }); continue; }
      if (!basic && p.race_date && daysBetween(job.weekStart, p.race_date) < 21) { out.push({ user: who, skipped: "race within three weeks, left to the weekly plan" }); continue; }
      const ctx = buildCtx(p, job.weekStart, job.firstDay, t);
      if (job.weekStart === CYCLE_CHANGE) {
        // The changeover week also holds Friday 8 Jan 2027; the checker treats it as an extra day (easy, no longer than the longest of the seven days).
        ctx.tail_days = [addDays(job.weekStart, 7)];
        ctx.notes.push(`Also write ${ctx.tail_days[0]} (Friday) after the seven days, as an easy session or a rest day no longer than the longest session of the same sport in the seven days. From 9 January 2027 the training week runs Saturday to Friday.`);
      }
      const athlete = {
        birth_year: p.birth_year,
        years_training: p.years_training || "lt1",
        weekly_hours: Number(p.weekly_hours || (basic ? 1.5 : 3)),
        race_date: p.race_date,
        race_distance: p.race_distance,
        train_days: p.train_days?.length ? p.train_days : STARTER_DAYS,
        swim_days: p.swim_days ?? [],
        long_day: p.long_day || "Fri",
        recovery_pref: p.recovery_pref ?? "standard",
        service_start: job.weekStart,
      };
      const age = p.birth_year ? Number(t.slice(0, 4)) - p.birth_year : null;
      const profile = basic
        ? { age, profile_complete: false, training_days: athlete.train_days, long_session_day: athlete.long_day, heart_rate_monitor: p.has_hr ?? null }
        : {
          age,
          profile_complete: true,
          years_training: p.years_training,
          weekly_hours_reported: p.weekly_hours,
          level: ctx.level,
          race_distance: p.race_distance,
          race_km: p.race_distance === "ultra" ? p.race_km ?? null : undefined,
          race_date: p.race_date,
          raced_recently: p.last_race_date && p.last_race_date !== p.race_date ? { day: p.last_race_date, distance: p.last_race_distance, km: p.last_race_distance === "ultra" ? p.last_race_km ?? undefined : undefined } : undefined,
          training_days: athlete.train_days,
          swim_days: athlete.swim_days,
          long_session_day: athlete.long_day,
          usual_time: p.train_time,
          heart_rate_monitor: p.has_hr,
          power_meter: p.has_power,
          indoor_trainer: p.has_trainer,
          has_reported_injury_history: Boolean(p.injuries && String(p.injuries).trim()),
          preferences_told_to_coach: (p.coach_notes ?? []).map((n: any) => n.text),
        };
      if (dry) { out.push({ user: who, week: job.weekStart, from: job.firstDay, starter: basic, prompt: limitsText(ctx) }); continue; }
      const key = crypto.randomUUID();
      requests.push({
        custom_id: key,
        params: {
          model: PLAN_MODEL,
          max_tokens: 16000,
          system: SYSTEM,
          tools: [TOOL],
          tool_choice: { type: "auto" },
          messages: [{
            role: "user",
            content: [
              "Limits for this week (hard rules):",
              limitsText(ctx),
              "",
              "Athlete profile:",
              JSON.stringify(profile),
              "",
              "Check-ins, last 14 days:",
              JSON.stringify((cks ?? []).map((c: any) => ({ day: c.day, sleep_hours: c.sleep_hours, resting_hr: c.resting_hr, feel: c.feel }))),
              "",
              "Write the week now by calling submit_week.",
            ].join("\n"),
          }],
        },
      });
      users.push(p.user_id);
      contexts[key] = { user_id: p.user_id, ctx, athlete };
      out.push({ user: who, week: job.weekStart, from: job.firstDay, starter: basic });
    }
  }
  if (dry || !requests.length) return json({ submitted: 0, dry, athletes: out });
  const r = await fetch(`${API}/messages/batches`, { method: "POST", headers: headers(), body: JSON.stringify({ requests }) });
  if (!r.ok) return json({ error: `Batch submit ${r.status}: ${await r.text()}` }, 500);
  const id = (await r.json()).id;
  await db.from("plan_batches").insert({ id, user_ids: users, context: contexts });
  return json({ submitted: requests.length, batch: id, athletes: out });
});
