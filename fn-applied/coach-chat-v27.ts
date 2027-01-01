// 1 Jan 2027 (v27): the limits of the week come from the plan (plans.limits), written by the planner, and not from a second copy of the rules.
// 1 Jan 2027 (v26): training zones reach the coach by name (namedZones), because a plain list was once read one zone too high.
// 1 Jan 2027 (v25): audit of what reaches the watch. Intervals alternate with their recoveries, a pace named in a step is its target, strides are 20 seconds, units in labels are written so that Intervals.icu leaves them alone, and a bike and run session made easy is shared between its two parts.
// 1 Jan 2027 (v23): a session with distance_km reaches the watch in kilometers and every other session in minutes (amKm, amLabel, amLen). New tool set_distance; change_minutes makes a session a time session again.
// 25 Dec 2026 (v22): dated messages, the present pause status and one effort counted once (tests/coach-dates/patch.js).
// 24 Dec 2026 (v21): only the days in tailDays are locked for the coach, and the line Next weekly plan gives the arrival day and the days covered.
// 24 Dec 2026 (v20, Friday plan cycle, AI Coach project): weeks run Saturday to Friday from 9 Jan 2027; the coach sees the extra day of a plan and does not change it.
// 22 Dec 2026 (v19, AI Coach project, approved by Dr. Saqer at 15:05 Bahrain): a mild ache no longer pauses the plan. The coach asks for the pain out of 10 and
//   whether it changes the stride; at 3 or below with a normal stride it records a note (flags reason mild_pain) and eases or skips sessions. Everything else pauses as before.
//   The pain button of Not feeling 100% now goes to the coach instead of pausing at once; the ill button still pauses at once.
// 22 Dec 2026 (v18, AI Coach project, at Dr. Saqer's instruction of 14:52 Bahrain): no member is told a person's name. Every reply, fixed message and instruction says the Arabian Method team.
// 21 Dec 2026 (v17, coach-preview, NOT deployed): methodLine tells the coach which training method the athlete chose (profiles.training_method, db-pending/training_methods.sql).
// 10 Dec 2026, T1 fixes (Training project build): a first full week holds at most one hard session in the copy of the week rules
//   (hadFullPlanBefore, rules version 2026-12-10-t1fix); the setup conversation asks about a race in the last four weeks before the
//   summary, places a years of training answer that falls between bands, confirms with the band it saves, and says the first week
//   usually appears on My week in a few minutes.
// Build in progress 26 Nov 2026 to 21 Jan 2027: change this function only from the Training project (claude/arabian-method-coaching-spec.md, claude/ai-coach-build-log.md).
// Step T1, 10 Dec 2026 (Training project build): a new athlete sets up the first plan in a conversation. Body { start: true } adds the
//   coach's fixed opening question (no model call) when the profile is not finished and the chat is empty; the coach collects the
//   answers, shows a short summary to confirm and saves them in one update_profile call; update_profile gains injury_note, saved to
//   profiles.injuries, which the plan writers do not send to the model (they send only whether a note exists). The same version adds
//   whatsNewContext (extra item 6, claude/ai-coach-whatsnew-coach.patch), now that coach.js with the WHATSNEW markers is live.
// Changed on 8 Dec 2026 from the AI Coach project at Dr. Saqer's direct request (quick fixes audit, AI Coach doc claude/Arabian_Method_Quick_Fixes_Done_2026-12-08.md):
//   replies may use 2,000 tokens with one retry at 4,000 when a reply is cut off; a cut off reply no longer shows an error and raises a flag;
//   two failed replies in a row raise a flag; the coach knows the watch connection steps; update_profile saves hours, days, races and a recent race;
//   a recent race keeps sessions easy under rule 17.1; athletes without a finished profile or race date can still move or shorten sessions;
//   the ultramarathon distance; and a test mode for the service role (body test_user, text, dry) that runs a turn without saving anything.
// Second pass the same day: the Not feeling 100% buttons on My week for illness or pain (body unwell) pause the plan and alert Dr. Saqer
//   without waiting for the model; the recovery window also covers the target race once it has been run; the first conversation asks
//   about a race in the last four weeks (as the setup does); test runs return the same tool texts as real turns; rest days on the watch say
//   Arabian Method; make_easier on a session that is already fully easy asks for a shorter session instead; and the coach can point to the setup.
// Third change on 8 Dec 2026 at Dr. Saqer's request: rule 17.1 gives Ironman the week without running that the marathon and 70.3 have,
//   the ultramarathon gets values by its length (raceRecovery), and the last race can carry its length (profiles.last_race_km).
import { createClient } from "npm:@supabase/supabase-js@2";
var env = (k, fallback) => {
  const v = Deno.env.get(k) ?? fallback;
  if (v === void 0) throw new Error(`Missing secret ${k}`);
  return v;
};
function admin() {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: !1 } });
}
function asUser(req) {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    auth: { persistSession: !1 },
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
}
var cors = {
  "Access-Control-Allow-Origin": env("SITE_URL", "https://coach.saqeralkhalifa.com"),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
function today(tz = "Asia/Bahrain") {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
var CHAT_MODEL = "claude-haiku-5-5",
  EDIT_MODEL = "claude-sonnet-5-5",
  MAX_TOKENS = 2e3,
  RETRY_MAX_TOKENS = 4e3,
  PRICES = { "claude-haiku-5-5": { input: 0.1, output: 0.5 }, "claude-sonnet-5-5": { input: 2, output: 10 } },
  MONTHLY_BUDGET_USD = 20,
  DAILY_MESSAGES_PER_ATHLETE = 20,
  CALL_HEADROOM_USD = 0.05;
function costOf(model, inputTokens, outputTokens) {
  const p = PRICES[model] ?? PRICES[EDIT_MODEL];
  return (inputTokens * p.input + outputTokens * p.output) / 1e6;
}
function monthStart() {
  const now = new Date(Date.now() + 108e5);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 3 * 36e5).toISOString();
}
function dayStart() {
  const now = new Date(Date.now() + 108e5);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 3 * 36e5).toISOString();
}
async function spentThisMonth(db) {
  const { data } = await db.from("ai_usage").select("cost_usd").gte("created_at", monthStart());
  return (data ?? []).reduce((s, r) => s + Number(r.cost_usd), 0);
}
async function canSpend(db) {
  return (await spentThisMonth(db)) + CALL_HEADROOM_USD <= MONTHLY_BUDGET_USD;
}
async function record(db, userId, feature, model, usage) {
  const i = usage?.input_tokens ?? 0,
    o = usage?.output_tokens ?? 0;
  await db.from("ai_usage").insert({ user_id: userId, feature, model, input_tokens: i, output_tokens: o, cost_usd: costOf(model, i, o) });
}
var API = "https://intervals.icu/api/v1";
async function tokenFor(db, userId) {
  const { data } = await db.from("intervals_tokens").select("access_token, athlete_id").eq("user_id", userId).maybeSingle();
  return data ? { token: data.access_token, athlete: data.athlete_id } : null;
}
async function call(token, path, init = {}) {
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) } });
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
  await call(t.token, "/athlete/0/events/bulk?upsert=true", { method: "POST", body: JSON.stringify(events) });
  const ids = sessions.map((s) => s.id);
  await db.from("sessions").update({ sent_at: new Date().toISOString() }).in("id", ids);
}
var DAY = 864e5,
  DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function d(s) {
  return new Date(s + "T00:00:00Z");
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
  return g !== null && g >= 45;
}
function applyDailyState(sessions, st) {
  return st.pause
    ? sessions.map((s) => ({ ...s, sport: "rest", kind: "rest", intensity: "rest", minutes: 0, steps: [], downgraded_reason: st.pause }))
    : st.downgradeHardUntil
      ? sessions.map((s) => (s.day <= st.downgradeHardUntil && (s.intensity === "hard" || s.intensity === "moderate") ? toEasy(s, st.reasons.join(",")) : s))
      : sessions;
}
function toEasy(s, why) {
  return {
    ...s,
    intensity: "easy",
    kind: s.sport === "run" || s.sport === "bike" || s.sport === "swim" ? "easy" : s.kind,
    title_en: `Easy ${s.sport === "run" ? "run" : s.sport === "bike" ? "ride" : s.sport === "swim" ? "swim" : "session"}`,
    title_ar: s.sport === "run" ? "جري سهل" : s.sport === "bike" ? "دراجة بإيقاع سهل" : s.sport === "swim" ? "سباحة سهلة" : "حصة سهلة",
    steps: [{ min: s.minutes, zone: 2, label_en: "Easy, conversational effort", label_ar: "جهد سهل يسمح بالكلام" }],
    downgraded_reason: why,
  };
}
function taperClass(dist) {
  return dist === "marathon" || dist === "ironman" || dist === "ultra" ? "long" : dist === "half_marathon" || dist === "70.3" ? "half" : "short";
}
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
var DIST_LABEL = { "3k": "3 km", "5k": "5 km", "10k": "10 km", "15k": "15 km", half_marathon: "half marathon", marathon: "marathon", ultra: "ultramarathon", sprint: "sprint triathlon", olympic: "Olympic triathlon", "70.3": "70.3 triathlon", ironman: "Ironman triathlon" };
function recoveryWindow(p) {
  if (!p) return null;
  let r = p.last_race_date,
    dist = p.last_race_distance,
    km = p.last_race_km;
  // The target race counts once it has been run, until the season moves on to the next race (as the sessions trigger does).
  p.race_date && p.race_distance && p.race_date <= today() && (!r || p.race_date > r) && ((r = p.race_date), (dist = p.race_distance), (km = p.race_km));
  if (!r || !dist) return null;
  const rr = raceRecovery(dist, km);
  return {
    race: r,
    distance: dist,
    km: dist === "ultra" ? Number(km) || null : null,
    restThrough: rr.rest ? addDays(r, rr.rest) : null,
    noRunThrough: rr.noRun ? addDays(r, rr.noRun) : null,
    easyThrough: addDays(r, rr.easy),
    noHardThrough: addDays(r, rr.noHard),
  };
}
function recoveryText(rw, t) {
  const parts = [];
  rw.restThrough && rw.restThrough >= t && parts.push(`rest through ${rw.restThrough}`);
  rw.noRunThrough && rw.noRunThrough >= t && parts.push(`no running through ${rw.noRunThrough} (easy cycling or swimming is fine after the rest days)`);
  rw.easyThrough >= t && parts.push(`only easy sessions through ${rw.easyThrough}`);
  parts.push(`no hard session through ${rw.noHardThrough}`);
  const label = rw.distance === "ultra" && rw.km ? `${rw.km} km ultramarathon` : DIST_LABEL[rw.distance] ?? rw.distance;
  return `the athlete raced ${/^[aeiou]/i.test(label) ? "an" : "a"} ${label} on ${rw.race}, so rule 17.1 means ${parts.join("; ")}`;
}
// What rule 17.1 needs for one session: null when it is allowed, otherwise "rest", "ride" or "easy".
function recoveryNeed(rw, s) {
  if (!rw || s.day <= rw.race || s.day > rw.noHardThrough || s.sport === "rest") return null;
  if (rw.restThrough && s.day <= rw.restThrough) return "rest";
  if (rw.noRunThrough && s.day <= rw.noRunThrough && s.sport === "run") return "rest";
  if (rw.noRunThrough && s.day <= rw.noRunThrough && s.sport === "brick") return "ride";
  if (s.intensity === "hard" || (s.day <= rw.easyThrough && s.intensity === "moderate")) return "easy";
  return null;
}
function recoveryApply(rows, rw, fromDay) {
  const changed = [];
  if (!rw) return { rows, changed };
  const out = rows.map((s) => {
    if (s.day < fromDay) return s;
    const need = recoveryNeed(rw, s);
    if (!need) return s;
    if (need === "rest") return (changed.push(`${s.day} ${s.title_en} became rest`), { ...s, ...rest(), downgraded_reason: "post_race_recovery" });
    if (need === "ride") {
      const m = Math.max(20, Math.round((s.minutes * 0.75) / 5) * 5);
      return (
        changed.push(`${s.day} ${s.title_en} became an easy ride`),
        { ...s, sport: "bike", kind: "easy", intensity: "easy", minutes: m, distance_km: null, title_en: "Easy ride", title_ar: "دراجة بإيقاع سهل", steps: [{ min: m, zone: 2, label_en: "Easy, conversational effort", label_ar: "جهد سهل يسمح بالكلام" }], downgraded_reason: "post_race_recovery" }
      );
    }
    return (changed.push(`${s.day} ${s.title_en} made easy`), toEasy(s, "post_race_recovery"));
  });
  return { rows: out, changed };
}
function minutesBySport(ws, from, to) {
  const m = { run: 0, bike: 0, swim: 0 };
  for (const w of ws) {
    const day = w.started_at.slice(0, 10);
    day >= from && day < to && (w.sport === "run" || w.sport === "bike" || w.sport === "swim") && (m[w.sport] += w.duration_s / 60);
  }
  return m;
}
var TRI = ["sprint", "olympic", "70.3", "ironman"];
function dedupeWorkouts(ws) {
  const out = [],
    sorted = [...(ws || [])].filter((w) => w && w.started_at && (w.duration_s || 0) >= 60).sort((x, y) => x.started_at.localeCompare(y.started_at));
  for (const w of sorted) {
    const t = Date.parse(w.started_at);
    out.find(
      (o) =>
        o.sport === w.sport &&
        Math.abs(Date.parse(o.started_at) - t) <= 3e5 &&
        Math.abs((o.duration_s || 0) - (w.duration_s || 0)) <= Math.max(60, 0.05 * (o.duration_s || 0)),
    ) || out.push({ ...w });
  }
  return out;
}
var LEVEL_MIN_HOURS = { "3k": 2, "5k": 2, "10k": 2, "15k": 3, sprint: 2, olympic: 4, half_marathon: 4, 70.3: 6, marathon: 6, ultra: 6, ironman: 9 };
function athleteLevel(years, hours) {
  return years === "lt1"
    ? "beginner"
    : years === "1to2"
      ? hours >= 6
        ? "intermediate"
        : "developing"
      : years === "3to5"
        ? hours >= 8
          ? "experienced"
          : hours >= 4
            ? "intermediate"
            : "developing"
        : hours >= 10
          ? "competitive"
          : hours >= 5
            ? "experienced"
            : "intermediate";
}
function weekContext(rules2, a, weekStart, workouts, past) {
  const notes = [],
    daysToRace = daysBetween(weekStart, a.race_date),
    weeksToRace = Math.ceil(daysToRace / 7),
    masters = isMasters(a, weekStart) || a.recovery_pref === "extra",
    weekIndex = Math.max(1, Math.floor(daysBetween(weekStartOf(a.service_start), weekStart) / 7) + 1),
    totalWeeks = Math.floor(daysBetween(a.service_start, a.race_date) / 7),
    bw = rules2.progression.baseline_window_weeks,
    winStart = addDays(weekStart, -7 * bw),
    base = minutesBySport(workouts, winStart, weekStart),
    inWin = workouts
      .map((w) => w.started_at.slice(0, 10))
      .filter((d2) => d2 >= winStart && d2 < weekStart)
      .sort(),
    covered = inWin.length ? Math.min(bw, Math.max(1, Math.ceil(daysBetween(inWin[0], weekStart) / 7))) : bw,
    baseline = { run: base.run / covered, bike: base.bike / covered, swim: base.swim / covered },
    rawHours = (baseline.run + baseline.bike + baseline.swim) / 60,
    levelHours = rawHours > 0 ? rawHours : Number(a.weekly_hours || 0),
    level = athleteLevel(a.years_training, levelHours),
    experienced = a.years_training === "3to5" || a.years_training === "gt5",
    triSplit = TRI.includes(a.race_distance) ? { run: 0.3, bike: 0.5, swim: 0.2 } : { run: 1, bike: 0, swim: 0 },
    reported = Math.max(1, a.weekly_hours || 3) * 60;
  if (baseline.run + baseline.bike + baseline.swim === 0)
    ((baseline.run = reported * triSplit.run), (baseline.bike = reported * triSplit.bike), (baseline.swim = reported * triSplit.swim));
  else {
    const floorShare = rules2.progression.reported_floor_share ?? 0.5;
    for (const sp of ["run", "bike", "swim"]) {
      const floor = reported * triSplit[sp] * floorShare;
      baseline[sp] < floor && (baseline[sp] = floor);
    }
  }
  let entry = null;
  if (a.race_distance === "70.3") {
    const from = addDays(weekStart, -42),
      longest = (sp) => Math.max(0, ...workouts.filter((w) => w.sport === sp && w.started_at.slice(0, 10) >= from).map((w) => w.duration_s / 60));
    entry = longest("swim") >= 60 && longest("bike") >= 150 && longest("run") >= 90;
  }
  const minWeeks = rules2.feasibility.min_weeks[a.race_distance] ?? 8;
  let feasible = totalWeeks >= minWeeks,
    byHistory = !1;
  !feasible && (entry === !0 || (experienced && levelHours >= (LEVEL_MIN_HOURS[a.race_distance] ?? 4))) && ((feasible = !0), (byHistory = !0));
  const ordered = [...past].sort((x, y) => x.week_start.localeCompare(y.week_start));
  let loadRun = 0;
  for (let i = ordered.length - 1; i >= 0 && !ordered[i].is_recovery; i--) loadRun++;
  const cycle = masters ? rules2.recovery.load_weeks_before_recovery["45_and_over"] : rules2.recovery.load_weeks_before_recovery.under_45,
    tc = taperClass(a.race_distance),
    [, taperMax] = rules2.taper.days[tc],
    isTaper = daysToRace - 3 <= taperMax && daysToRace >= 0 && weekIndex > 2,
    isRecovery = !isTaper && weekIndex > rules2.progression.start_weeks_at_baseline && loadRun >= cycle,
    lastLoad = [...ordered].reverse().find((w) => !w.is_recovery && !w.is_taper),
    done = minutesBySport(workouts, addDays(weekStart, -7), weekStart),
    pl = lastLoad ? lastLoad.planned_minutes : { run: 0, bike: 0, swim: 0 },
    prev = {
      run: Math.max(pl.run, baseline.run, done.run),
      bike: Math.max(pl.bike, baseline.bike, done.bike),
      swim: Math.max(pl.swim, baseline.swim, done.swim),
    },
    inc = rules2.progression.weekly_increase_max;
  let caps = { run: prev.run * (1 + inc.run), bike: prev.bike * (1 + inc.bike), swim: prev.swim * (1 + inc.swim) };
  if ((weekIndex <= rules2.progression.start_weeks_at_baseline && (caps = { ...baseline }), isRecovery)) {
    const share2 = rules2.recovery.recovery_volume_share[1];
    caps = { run: prev.run * share2, bike: prev.bike * share2, swim: prev.swim * share2 };
  }
  if (isTaper) {
    const peak = ordered.reduce(
        (m, w) => ({
          run: Math.max(m.run, w.planned_minutes.run),
          bike: Math.max(m.bike, w.planned_minutes.bike),
          swim: Math.max(m.swim, w.planned_minutes.swim),
        }),
        { ...prev },
      ),
      [cutMin, cutMax] = rules2.taper.volume_cut_from_peak,
      weeksLeft = Math.ceil((daysToRace + 1) / 7),
      keep = weeksLeft <= 1 ? 1 - cutMax : weeksLeft === 2 ? 1 - cutMin : 1 - cutMin / 2;
    caps = { run: peak.run * keep, bike: peak.bike * keep, swim: peak.swim * keep };
  }
  if (a.planned_this_week) for (const sp of ["run", "bike", "swim"]) caps[sp] = Math.max(caps[sp], a.planned_this_week[sp] || 0);
  const from30 = addDays(weekStart, -30),
    longest30 = Math.max(0, ...workouts.filter((w) => w.sport === "run" && w.started_at.slice(0, 10) >= from30).map((w) => w.duration_s / 60)),
    singleMax = longest30 > 0 ? longest30 * rules2.progression.single_run_max_vs_longest_30d : Math.max(30, baseline.run * 0.3),
    share =
      workouts
        .filter((w) => w.sport === "run" && w.started_at.slice(0, 10) >= addDays(weekStart, -7) && w.started_at.slice(0, 10) < weekStart)
        .reduce((p, w) => p + (w.distance_m || 0) / 1e3, 0) >= 64
        ? rules2.progression.long_run_share_max["64km_week_or_more"]
        : rules2.progression.long_run_share_max.under_64km_week,
    timeCap =
      a.race_distance === "marathon" || a.race_distance === "ironman" || a.race_distance === "ultra"
        ? rules2.progression.long_run_minutes_max.marathon_or_ironman
        : rules2.progression.long_run_minutes_max.other,
    longMax = Math.min(caps.run * share, timeCap, singleMax),
    yrs = { lt1: 0, "1to2": 1.5, "3to5": 4, gt5: 6 }[a.years_training],
    req = rules2.intensity.third_hard_session_requires,
    g = age(a, weekStart);
  let hardMax = rules2.intensity.hard_sessions_max;
  (yrs > req.years_training_over && a.weekly_hours >= req.weekly_hours_min && g !== null && g < req.age_under && a.recovery_pref !== "extra" && (hardMax += 1),
    isRecovery && (hardMax = Math.min(hardMax, rules2.recovery.recovery_hard_sessions_max)));
  const intervalsAllowed = !(a.years_training === "lt1" && weekIndex <= rules2.intensity.no_intervals_first_weeks_if_under_1_year);
  weekIndex <= rules2.progression.start_weeks_at_baseline && a.years_training === "lt1" && (hardMax = Math.min(hardMax, 1));
  let phase = "build";
  feasible
    ? daysToRace <= 6
      ? (phase = "race")
      : isTaper
        ? (phase = "taper")
        : (entry === !1 && !byHistory) || weeksToRace > 12
          ? (phase = "base")
          : weeksToRace <= 4 && (phase = "peak")
    : (phase = "finish_safely");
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
    rules_version: rules2.version,
    notes,
  };
}
function applyReturn(ctx, ret, weekStart) {
  if (!ret) return;
  const stage = Math.floor(daysBetween(ret.cleared, weekStart) / 7) + 1;
  if (stage < 1) return;
  const scaleAll = (f) => {
    for (const sp of ["run", "bike", "swim"]) ctx.caps_minutes[sp] = Math.round(ctx.caps_minutes[sp] * f);
    ((ctx.long_run_max_min = Math.round(ctx.long_run_max_min * f)), (ctx.single_run_max_min = Math.round(ctx.single_run_max_min * f)));
  };
  if (ret.kind === "illness") {
    if (stage > 1) return;
    (scaleAll(0.5), (ctx.hard_sessions_max = 0), (ctx.intervals_allowed = !1));
    return;
  }
  stage > 3 || (scaleAll([0.5, 0.7, 0.85][stage - 1]), (ctx.intervals_allowed = !1), (ctx.hard_sessions_max = stage === 1 ? 0 : 1));
}
var zoneMinutes = (s) => {
    const z = { low: 0, threshold: 0, high: 0 },
      steps = s.steps?.length ? s.steps : [{ min: s.minutes, zone: s.intensity === "hard" ? 4 : s.intensity === "moderate" ? 3 : 2 }];
    for (const st of steps) {
      const m = st.min * (st.repeat || 1);
      st.zone <= 2 ? (z.low += m) : st.zone === 3 ? (z.threshold += m) : (z.high += m);
    }
    return z;
  },
  isHard = (s) => s.intensity === "hard" || (s.intensity === "moderate" && ["threshold", "tempo", "interval", "repetition"].includes(s.kind)),
  sportMinutes = (s, sp) => {
    if (s.sport === sp) return s.minutes;
    if (s.sport === "brick") {
      const tagged = s.steps.filter((x) => x.label_en.toLowerCase().startsWith(sp)).reduce((p, x) => p + x.min * (x.repeat || 1), 0);
      return tagged || (sp === "bike" ? s.minutes * 0.75 : sp === "run" ? s.minutes * 0.25 : 0);
    }
    return 0;
  };
function scaleSession(s, factor) {
  const minutes = Math.max(0, Math.floor(s.minutes * factor)),
    steps = s.steps.map((x) => ({ ...x, min: Math.max(1, Math.floor(x.min * factor)) }));
  return { ...s, minutes, steps, distance_km: s.distance_km ? Math.round(s.distance_km * factor * 10) / 10 : s.distance_km };
}
function validatePlan(rules2, ctx, a, plan, state) {
  const v = [];
  let ss = plan.sessions.map((s) => ({ ...s, steps: s.steps || [] }));
  const end = addDays(ctx.week_start, 6),
    outside = ss.filter((s) => s.day < ctx.week_start || s.day > end);
  outside.length &&
    (v.push({ code: "outside_week", message: `${outside.length} session(s) outside the week were removed.`, fixed: !0 }),
    (ss = ss.filter((s) => !outside.includes(s))));
  for (const s of ss)
    (s.sport !== "rest" &&
      !a.train_days.includes(dow(s.day)) &&
      (v.push({ code: "unavailable_day", message: `${s.day} is not a training day for this athlete.`, fixed: !0, day: s.day }),
      (s.sport = "rest"),
      (s.kind = "rest"),
      (s.intensity = "rest"),
      (s.minutes = 0),
      (s.steps = []),
      (s.title_en = "Rest"),
      (s.title_ar = "راحة")),
      s.sport === "swim" &&
        a.swim_days.length &&
        !a.swim_days.includes(dow(s.day)) &&
        v.push({ code: "swim_day", message: `Swim on ${s.day} is not on a preferred swim day.`, fixed: !1, day: s.day }));
  if (!ctx.intervals_allowed)
    for (const s of ss)
      ["interval", "repetition"].includes(s.kind) &&
        (v.push({
          code: "no_intervals_new_athlete",
          message: `Interval session on ${s.day} replaced; athlete is in the first weeks with under one year of training.`,
          fixed: !0,
          day: s.day,
        }),
        Object.assign(s, toEasy(s, "new_athlete")));
  for (const s of ss.filter((x) => x.sport === "run")) {
    const cap = s.kind === "long" ? ctx.long_run_max_min : ctx.single_run_max_min;
    s.minutes > cap &&
      (v.push({
        code: s.kind === "long" ? "long_run_cap" : "single_run_cap",
        message: `Run on ${s.day} cut from ${s.minutes} to ${cap} minutes.`,
        fixed: !0,
        day: s.day,
      }),
      Object.assign(s, scaleSession(s, cap / s.minutes)));
  }
  for (const sp of ["run", "bike", "swim"]) {
    const total = ss.reduce((p, s) => p + sportMinutes(s, sp), 0),
      cap = ctx.caps_minutes[sp];
    if (total > cap + 1) {
      v.push({ code: `weekly_cap_${sp}`, message: `${sp} total ${Math.round(total)} min exceeds the cap of ${cap} min; trimmed.`, fixed: !0 });
      let excess = total - cap;
      const order = ss
        .filter((s) => s.sport === sp || s.sport === "brick")
        .sort((x, y) => (x.intensity === "easy" ? 0 : 1) - (y.intensity === "easy" ? 0 : 1) || y.minutes - x.minutes);
      for (const s of order) {
        if (excess <= 0) break;
        const own = sportMinutes(s, sp),
          cut = Math.min(excess, own * 0.5);
        cut <= 0 || (Object.assign(s, scaleSession(s, (s.minutes - cut) / s.minutes)), (excess -= cut));
      }
      if (excess > 1)
        for (const s of order.filter((x) => x.intensity === "easy").sort((x, y) => x.minutes - y.minutes)) {
          if (excess <= 0) break;
          ((excess -= sportMinutes(s, sp)),
            Object.assign(s, { sport: "rest", kind: "rest", intensity: "rest", minutes: 0, steps: [], title_en: "Rest", title_ar: "راحة" }));
        }
    }
  }
  const hard = ss.filter(isHard).sort((x, y) => x.day.localeCompare(y.day));
  if (hard.length > ctx.hard_sessions_max)
    for (const s of hard.slice(ctx.hard_sessions_max))
      (v.push({ code: "hard_count", message: `Hard session on ${s.day} made easy; the week allows ${ctx.hard_sessions_max}.`, fixed: !0, day: s.day }),
        Object.assign(s, toEasy(s, "hard_count")));
  const kept = ss.filter(isHard).sort((x, y) => x.day.localeCompare(y.day));
  for (let i = 1; i < kept.length; i++) {
    const gap = daysBetween(kept[i - 1].day, kept[i].day) * 24;
    gap < ctx.hours_between_hard &&
      (v.push({
        code: "hard_spacing",
        message: `Hard sessions on ${kept[i - 1].day} and ${kept[i].day} are ${gap} h apart; the second made easy.`,
        fixed: !0,
        day: kept[i].day,
      }),
      Object.assign(kept[i], toEasy(kept[i], "hard_spacing")));
  }
  const z = ss.reduce(
      (p, s) => {
        const m = zoneMinutes(s);
        return { low: p.low + m.low, threshold: p.threshold + m.threshold, high: p.high + m.high };
      },
      { low: 0, threshold: 0, high: 0 },
    ),
    tot = z.low + z.threshold + z.high;
  tot > 0 &&
    (z.low / tot < rules2.intensity.low_share_min &&
      v.push({
        code: "low_share",
        message: `Only ${Math.round((z.low / tot) * 100)}% of time is low intensity; the minimum is ${rules2.intensity.low_share_min * 100}%.`,
        fixed: !1,
      }),
    z.threshold / tot > rules2.intensity.threshold_share_max &&
      v.push({
        code: "threshold_share",
        message: `Threshold time is ${Math.round((z.threshold / tot) * 100)}%; the maximum is ${rules2.intensity.threshold_share_max * 100}%.`,
        fixed: !1,
      }));
  const runMin = ss.reduce((p, s) => p + sportMinutes(s, "run"), 0),
    capFor = {
      threshold: rules2.intensity.run_session_caps.threshold_share_of_weekly_distance,
      interval: rules2.intensity.run_session_caps.interval_share_of_weekly_distance,
      repetition: rules2.intensity.run_session_caps.repetition_share_of_weekly_distance,
    };
  for (const s of ss.filter((x) => x.sport === "run" && capFor[x.kind] !== void 0)) {
    const quality = s.steps.filter((x) => x.zone >= 3).reduce((p, x) => p + x.min * (x.repeat || 1), 0),
      allowed = Math.max(capFor[s.kind] * runMin, s.kind === "threshold" ? 20 : 6);
    quality > allowed + 0.5 &&
      v.push({
        code: `run_${s.kind}_cap`,
        message: `${s.kind} work on ${s.day} is ${quality} min; the cap is about ${Math.round(allowed)} min.`,
        fixed: !1,
        day: s.day,
      });
  }
  const active = ss.filter((s) => s.sport !== "rest" && s.minutes > 0);
  (7 - new Set(active.map((s) => s.day)).size < rules2.feasibility.rest_days_min &&
    v.push({ code: "rest_day", message: "The week has no full rest day.", fixed: !1 }),
    state && (ss = applyDailyState(ss, state)));
  const needsReview = v.some((x) => !x.fixed),
    minS = rules2.progression.min_session_minutes ?? { run: 20, bike: 30, swim: 20 };
  for (const sp of ["run", "bike", "swim"]) {
    const short = ss.filter((s) => s.sport === sp && s.minutes > 0 && s.minutes < minS[sp]);
    if (!short.length) continue;
    if (ss.filter((s) => s.sport === sp && s.minutes > 0).length === short.length) {
      const keep = short.reduce((m, s) => (s.minutes > m.minutes ? s : m));
      Object.assign(keep, scaleSession(keep, minS[sp] / keep.minutes));
      for (const s of short)
        s !== keep &&
          ((s.sport = "rest"), (s.kind = "rest"), (s.intensity = "rest"), (s.minutes = 0), (s.steps = []), (s.title_en = "Rest"), (s.title_ar = "راحة"));
    } else
      for (const s of short)
        ((s.sport = "rest"), (s.kind = "rest"), (s.intensity = "rest"), (s.minutes = 0), (s.steps = []), (s.title_en = "Rest"), (s.title_ar = "راحة"));
    v.push({ code: "min_session", message: `${short.length} ${sp} session(s) under ${minS[sp]} min were removed or lengthened.`, fixed: !0 });
  }
  return { plan: { ...plan, sessions: ss }, violations: v, needsReview };
}
// For an athlete without a finished profile (no race distance or years of training) the week keeps its current load:
// sessions can move, shorten, become easier or rest, but the week cannot grow and gets no hard sessions (8 Dec 2026).
async function starterContext(db, p, weekStart) {
  const { data: cur } = await db
    .from("plans")
    .select("id")
    .eq("user_id", p.user_id)
    .eq("week_start", weekStart)
    .in("status", ["approved", "sent"])
    .order("created_at", { ascending: !1 })
    .limit(1);
  const { data: s } = cur?.length ? await db.from("sessions").select("sport, minutes").eq("plan_id", cur[0].id) : { data: [] };
  const total = (s ?? []).reduce((m, x) => m + (x.sport === "rest" ? 0 : x.minutes || 0), 0),
    longestRun = Math.max(35, ...(s ?? []).filter((x) => x.sport === "run").map((x) => x.minutes || 0)),
    a = {
      birth_year: p.birth_year,
      years_training: p.years_training || "lt1",
      weekly_hours: Number(p.weekly_hours || 1.5),
      race_date: p.race_date,
      race_distance: p.race_distance,
      train_days: ["Fri", "Sat", "Sun", "Mon", "Tue", "Wed", "Thu"],
      swim_days: p.swim_days ?? [],
      long_day: p.long_day,
      recovery_pref: p.recovery_pref ?? "standard",
    },
    ctx = {
      week_start: weekStart,
      caps_minutes: { run: total, bike: total, swim: total },
      single_run_max_min: longestRun,
      long_run_max_min: longestRun,
      hard_sessions_max: 0,
      hours_between_hard: 72,
      intervals_allowed: !1,
      notes: ["Starter week: the training profile is not finished."],
    };
  return { a, ctx };
}
// One source for the limits of a week (1 Jan 2027): the planner's own limits, kept on the plan, replace the copy worked out here.
function planLimits(ctx, l, planned) {
  if (!l?.caps_minutes) return ctx;
  for (const k of ["single_run_max_min", "long_run_max_min", "hard_sessions_max", "hours_between_hard", "intervals_allowed", "phase", "is_recovery", "is_taper", "level", "masters"]) if (l[k] !== undefined && l[k] !== null) ctx[k] = l[k];
  for (const sp of ["run", "bike", "swim"]) ctx.caps_minutes[sp] = Math.max(l.caps_minutes[sp] || 0, planned?.[sp] || 0);
  return ctx;
}
async function athleteAndContext(db, rules2, p, weekStart, today2) {
  if (!p.race_distance || !p.years_training) return await starterContext(db, p, weekStart);
  const [{ data: ws }, { data: past }, { data: first }, { data: cur }] = await Promise.all([
      db
        .from("workouts")
        .select("started_at, sport, duration_s, distance_m, minutes_z1, minutes_z2, minutes_z3")
        .eq("user_id", p.user_id)
        .gte("started_at", addDays(today2, -35)),
      db
        .from("plans")
        .select("id, week_start, is_recovery, is_taper")
        .eq("user_id", p.user_id)
        .in("status", ["approved", "sent"])
        .lt("week_start", weekStart)
        .order("week_start"),
      db.from("plans").select("week_start").eq("user_id", p.user_id).order("week_start").limit(1),
      db
        .from("plans")
        .select("id, limits")
        .eq("user_id", p.user_id)
        .eq("week_start", weekStart)
        .in("status", ["approved", "sent"])
        .order("created_at", { ascending: !1 })
        .limit(1),
    ]),
    sumPlan = (s) => {
      const m = { run: 0, bike: 0, swim: 0 };
      for (const x of s ?? []) x.sport in m ? (m[x.sport] += x.minutes) : x.sport === "brick" && ((m.bike += x.minutes * 0.75), (m.run += x.minutes * 0.25));
      return m;
    },
    pastWeeks = [],
    seen = new Set();
  for (const w of (past ?? []).slice().reverse()) {
    if (seen.has(w.week_start)) continue;
    seen.add(w.week_start);
    const { data: s } = await db.from("sessions").select("sport, minutes").eq("plan_id", w.id).lte("day", addDays(w.week_start, 6));
    pastWeeks.unshift({ week_start: w.week_start, is_recovery: w.is_recovery, is_taper: w.is_taper, planned_minutes: sumPlan(s) });
  }
  let plannedThis = null;
  if (cur?.length) {
    const { data: s } = await db.from("sessions").select("sport, minutes").eq("plan_id", cur[0].id);
    plannedThis = sumPlan(s);
  }
  const a = {
      birth_year: p.birth_year,
      years_training: p.years_training,
      weekly_hours: Number(p.weekly_hours || 0),
      race_date: p.race_date || addDays(weekStart, 182),
      race_distance: p.race_distance,
      train_days: p.train_days?.length ? p.train_days : ["Fri", "Sat", "Sun", "Mon", "Tue", "Wed", "Thu"],
      swim_days: p.swim_days ?? [],
      long_day: p.long_day,
      recovery_pref: p.recovery_pref ?? "standard",
      planned_this_week: plannedThis,
      service_start: first?.[0]?.week_start ?? weekStart,
    },
    ctx = planLimits(weekContext(rules2, a, weekStart, dedupeWorkouts(ws ?? []), pastWeeks), cur?.[0]?.limits, plannedThis),
    { data: clr } = await db
      .from("clearances")
      .select("created_at")
      .eq("user_id", p.user_id)
      .gte("created_at", addDays(today2, -35) + "T00:00:00Z")
      .order("created_at", { ascending: !1 })
      .limit(1);
  if (clr?.length) {
    const { data: fl } = await db
        .from("flags")
        .select("reason")
        .eq("user_id", p.user_id)
        .lt("created_at", clr[0].created_at)
        .in("reason", ["pain", "illness", "warning_symptom", "resting_hr_with_fatigue"])
        .order("created_at", { ascending: !1 })
        .limit(1),
      r0 = fl?.[0]?.reason;
    r0 &&
      applyReturn(ctx, { kind: r0 === "illness" || r0 === "resting_hr_with_fatigue" ? "illness" : "pain", cleared: clr[0].created_at.slice(0, 10) }, weekStart);
  }
  if (!(await hadFullPlanBefore(db, p.user_id, weekStart))) ctx.hard_sessions_max = Math.min(ctx.hard_sessions_max, rules2.first_week?.hard_sessions_max ?? 1);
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
var CITY = {
    Bahrain: { lat: 26.2235, lon: 50.5876, tz: 3, name: "Manama" },
    "Saudi Arabia": { lat: 24.7136, lon: 46.6753, tz: 3, name: "Riyadh" },
    "United Arab Emirates": { lat: 25.2048, lon: 55.2708, tz: 4, name: "Dubai" },
    Kuwait: { lat: 29.3759, lon: 47.9774, tz: 3, name: "Kuwait City" },
    Qatar: { lat: 25.2854, lon: 51.531, tz: 3, name: "Doha" },
    Oman: { lat: 23.588, lon: 58.3829, tz: 4, name: "Muscat" },
  },
  cityOf = (country) => CITY[country] ?? CITY.Bahrain,
  rad = Math.PI / 180;
function sunEvent(day, lat, lon, tz, altitude, rising) {
  const [y, m, d2] = day.split("-").map(Number),
    t = (Date.UTC(y, m - 1, d2, 12) / 864e5 + 24405875e-1 - 2451545) / 36525,
    L0 = (280.46646 + t * (36000.76983 + t * 3032e-7)) % 360,
    M = 357.52911 + t * (35999.05029 - 1537e-7 * t),
    e = 0.016708634 - t * (42037e-9 + 1267e-10 * t),
    C = Math.sin(M * rad) * (1.914602 - t * (0.004817 + 14e-6 * t)) + Math.sin(2 * M * rad) * (0.019993 - 101e-6 * t) + Math.sin(3 * M * rad) * 289e-6,
    lam = L0 + C - 0.00569 - 0.00478 * Math.sin((125.04 - 1934.136 * t) * rad),
    eps = 23 + (26 + (21.448 - t * (46.815 + t * (59e-5 - t * 0.001813))) / 60) / 60 + 0.00256 * Math.cos((125.04 - 1934.136 * t) * rad),
    decl = Math.asin(Math.sin(eps * rad) * Math.sin(lam * rad)),
    yv = Math.tan((eps / 2) * rad) ** 2,
    eqt =
      (4 / rad) *
      (yv * Math.sin(2 * L0 * rad) -
        2 * e * Math.sin(M * rad) +
        4 * e * yv * Math.sin(M * rad) * Math.cos(2 * L0 * rad) -
        0.5 * yv * yv * Math.sin(4 * L0 * rad) -
        1.25 * e * e * Math.sin(2 * M * rad)),
    cosH = (Math.sin(altitude * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
  if (cosH < -1 || cosH > 1) return null;
  const H = Math.acos(cosH) / rad,
    noon = 720 - 4 * lon - eqt + tz * 60;
  return rising ? noon - 4 * H : noon + 4 * H;
}
function sunTimes(day, country) {
  const c = cityOf(country);
  return {
    sunset: Math.round(sunEvent(day, c.lat, c.lon, c.tz, -0.833, !1) ?? 1050),
    sunrise: Math.round(sunEvent(day, c.lat, c.lon, c.tz, -0.833, !0) ?? 380),
    dawn: Math.round(sunEvent(day, c.lat, c.lon, c.tz, -18.5, !0) ?? 290),
  };
}
var hhmm = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(Math.round(min % 60)).padStart(2, "0")}`;
async function ramadanWindow(db, p, around) {
  if (!p.ramadan_mode || p.ramadan_mode === "not_fasting") return null;
  const { data } = await db
      .from("ramadan_dates")
      .select("country, starts, ends")
      .in("country", [p.country, "Other"])
      .gte("ends", around)
      .order("starts")
      .limit(4),
    row = (data ?? []).find((r) => r.country === p.country) ?? (data ?? [])[0];
  if (!row) return null;
  const length = (Date.parse(row.ends) - Date.parse(row.starts)) / 864e5,
    starts = p.ramadan_start && Math.abs(Date.parse(p.ramadan_start) - Date.parse(row.starts)) < 5 * 864e5 ? p.ramadan_start : row.starts,
    ends = new Date(Date.parse(starts) + length * 864e5).toISOString().slice(0, 10);
  return { starts, ends };
}
function isFastingDay(p, w, day) {
  return !w || day < w.starts || day > w.ends
    ? !1
    : p.ramadan_mode === "fasting"
      ? !0
      : p.ramadan_mode === "partly" && (p.ramadan_days ?? []).includes(dow(day));
}
var USUAL = { early: 330, midday: 720, evening: 1080 };
function plannedStart(p, s, fasting, nth = 0) {
  if (fasting) {
    const { sunset } = sunTimes(s.day, p.country);
    return s.intensity === "easy" && s.kind !== "long" && s.minutes <= 60 && nth === 0 ? sunset - s.minutes : sunset + 120 + (nth > 0 ? 90 : 0);
  }
  const base = USUAL[p.train_time] ?? 360;
  return nth === 0 ? base : p.train_time === "evening" ? 330 : 1080;
}
var rules_default = {
    version: "2026-12-10-t1fix",
    previous_version: "2026-11-26-step1",
    first_week: { hard_sessions_max: 1, source: "Dr. Saqer AlKhalifa's decision of 30 November 2026 (AI Coach doc claude/Arabian_Method_Starter_Plans_2026-11-30.md), added 10 December 2026" },
    status: "decisions made 2026-11-02; heat limits and source checks outstanding",
    progression: {
      start_weeks_at_baseline: 2,
      baseline_window_weeks: 4,
      reported_floor_share: 0.5,
      min_session_minutes: { run: 20, bike: 30, swim: 20 },
      weekly_increase_max: { run: 0.1, bike: 0.15, swim: 0.15 },
      single_run_max_vs_longest_30d: 1.1,
      long_run_share_max: { under_64km_week: 0.3, "64km_week_or_more": 0.25 },
      long_run_minutes_max: { marathon_or_ironman: 180, other: 150 },
    },
    intensity: {
      low_share_min: 0.75,
      low_share_target: 0.8,
      threshold_share_max: 0.4,
      hard_sessions_max: 2,
      third_hard_session_requires: { years_training_over: 5, weekly_hours_min: 8, age_under: 45 },
      hours_between_hard: { under_45: 48, "45_and_over": 72 },
      run_session_caps: {
        threshold_share_of_weekly_distance: 0.1,
        interval_share_of_weekly_distance: 0.08,
        interval_km_max: 10,
        repetition_share_of_weekly_distance: 0.05,
        repetition_km_max: 8,
      },
      no_intervals_first_weeks_if_under_1_year: 4,
    },
    recovery: { load_weeks_before_recovery: { under_45: 3, "45_and_over": 2 }, recovery_volume_share: [0.5, 0.6], recovery_hard_sessions_max: 1 },
    taper: { days: { short: [7, 10], half: [10, 14], long: [14, 21] }, volume_cut_from_peak: [0.41, 0.6], frequency_cut_max: 0.2, keep_intensity: !0 },
    sleep: { three_night_avg_hours_min: 6, below_personal_30d_avg_hours: 1, personal_baseline_min_days: 30, single_night_hours_min: 5, action_hours: 48 },
    safety: {
      pause_on: ["pain", "chest_pain", "fainting", "dizziness", "palpitations", "unusual_breathlessness", "illness"],
      illness_return_first_week_load_max: 0.5,
      resting_hr_rise_bpm: 7,
      resting_hr_window_days: 3,
      resting_hr_baseline_days: 30,
    },
    heat: { acclimatization_days: [10, 14], wbgt_limits: "not yet set" },
    feasibility: {
      min_weeks: { "3k": 6, "5k": 8, "15k": 10, "10k": 8, sprint: 8, olympic: 12, half_marathon: 12, 70.3: 16, marathon: 16, ultra: 24, ironman: 24 },
      rest_days_min: 1,
      training_days_min: 3,
    },
    excluded: ["acwr"],
  },
  rules = rules_default,
  API2 = "https://api.anthropic.com/v1/messages",
  isArabic = (s) => /[؀-ۿ]/.test(s),
  nodash = (s, ar) => s.replace(/\s*[–—]\s*/g, ar ? "، " : ", "),
  RED_FLAG =
    /(chest\s*(pain|tight|pressure)|faint(ed|ing)?|passed out|blacked out|dizz(y|iness)|palpitation|heart (racing|flutter)|can'?t breathe|short(ness)? of breath|ألم في الصدر|ألم بالصدر|ضيق في الصدر|ضغط في الصدر|إغماء|اغماء|أغمي|دوخة|دوار|خفقان|ضيق (في )?التنفس|ضيق نفس)/i,
  HEALTH_WORD =
    /\b(pain|painful|hurts?|injur(y|ed)|sprain|strain|swollen|swelling|sick|ill|illness|fever|flu|covid|cold|infection|vomit|diarrh)|ألم|يؤلم|توجع|وجع|إصابة|اصابة|التواء|تورم|مريض|مرض|حمى|حرارة|زكام|انفلونزا|إنفلونزا|كورونا|التهاب|استفراغ|إسهال/i,
  T = {
    later: { en: "Your coach has your message and will reply in the morning.", ar: "وصلت رسالتك إلى مدربك، وسيرد عليك في الصباح." },
    safety: {
      en: "Thank you for telling me. I have paused your plan and let the Arabian Method team know. If you have chest pain, fainting, severe dizziness, palpitations or trouble breathing, stop exercising and get medical help now, and in an emergency call your local emergency number. Your plan restarts once a doctor has cleared you to train and you confirm it on the Check-in and watch page.",
      ar: "شكرا لإخبارك. أوقفت خطتك مؤقتا وأبلغت فريق المنهج العربي. إذا كان لديك ألم في الصدر أو إغماء أو دوار شديد أو خفقان أو صعوبة في التنفس، فتوقف عن التمرين واطلب المساعدة الطبية فورا، وفي حالات الطوارئ اتصل برقم الطوارئ المحلي في بلدك. وتُستأنف خطتك بعد أن يأذن لك الطبيب بالتدريب وتؤكد ذلك في صفحة التسجيل اليومي والساعة.",
    },
    error: { en: "Something went wrong on my side. Please try again in a moment.", ar: "حدث خطأ من جهتي. حاول مرة أخرى بعد قليل." },
    replaced: {
      en: "Your plan for this week was updated while I was answering, so please go by My week, which shows the new sessions. Ask me again if you would like any change to the new plan.",
      ar: "تم تحديث خطة هذا الأسبوع أثناء ردي، لذلك اعتمد على صفحة أسبوعي التي تعرض الحصص الجديدة. واسألني مرة أخرى إن أردت أي تعديل على الخطة الجديدة.",
    },
    unfinished: {
      en: "I could not finish that change in one reply, so I have passed your request to the Arabian Method team, who will look at it. In the meantime you can ask for one change at a time, for example moving one session to another day.",
      ar: "لم أتمكن من إتمام هذا التعديل في رد واحد، لذلك أحلت طلبك إلى فريق المنهج العربي ليطلع عليه. وإلى ذلك الحين يمكنك أن تطلب تعديلا واحدا في كل مرة، مثل نقل حصة واحدة إلى يوم آخر.",
    },
  },
  SYSTEM = `You are the coach of Arabian Method, an AI coaching service for adult runners and triathletes in the Gulf, supervised by the Arabian Method team. You talk with one athlete at a time.

How you work:
- You can read the athlete's profile, this week's and next week's plan, recent workouts, check-ins and session feedback, given below.
- You can change the plan with the tools. Use a tool whenever the athlete asks for a change you can make, or tells you something that clearly needs one (travel, a missed day, a busy day, no access to a pool or bike). Make the smallest change that solves the problem. Never invent session ids; use the ids listed.
- The server checks every change against the training rules (weekly limits, ramp limits, hard session spacing, minimum session lengths, rest days). If a tool result says a change was refused or adjusted, tell the athlete plainly why and offer the nearest safe option.
- Only sessions from today onward can be changed. The training week runs Saturday to Friday (Friday to Thursday before 9 January 2027). From Friday 8 January 2027 the plan arrives every Friday; the line Next weekly plan in the context gives the exact day and the days it covers, so use only that line when the athlete asks. A plan also shows the first day of the following week, marked next_week_preview (never before January 2027): that day cannot be changed here, because Friday's plan rewrites it, so say so if the athlete asks to change it.
- When the athlete states a lasting preference (a day they prefer, equipment they have or lack, a time they train), save it with save_preference.
- When the athlete says how a session felt, record it with log_feedback.
- When the athlete says they missed a session: if it was a key session (hard or long), move it to a later free training day in the same week when the rules allow, replacing an easy session if needed; otherwise leave the week as it is and say so. Never move a missed session into the past.
- When the athlete says they only have a set number of minutes today: shorten today's session to that time with change_minutes, keeping its purpose. If the time is below the minimum session length, offer an easy session or rest instead.
- Distance or time: when the athlete asks for a distance (kilometers), use set_distance, and the watch counts kilometers and ends at that distance. When they ask for a time, use change_minutes, and the watch counts minutes. Never turn a distance they chose into minutes. The minutes of a distance session are only an estimate for the weekly limits, so call them about that long.
- When the athlete tells you facts that belong in their profile (the hours a week they can train, training days, swim days, long session day, usual training time, years of training, their target race name, date or distance, or a race they did in the last four weeks), save them with update_profile and say what you saved. Hours, days and races shape next week's plan. A recent race also makes the remaining sessions in its recovery window easy straight away.
- If the athlete's profile is not finished (no race distance or no years of training), you are setting up their first plan in a conversation. Find out, one or two questions at a time and in a friendly tone: what they train for (a race with its date, or a distance with no race yet), their years of training, the days they can train, the hours a week they train now, the preferred swim days when the distance is a triathlon, whether they raced in the last four weeks, and whether they have any injury. Work the answers out from the athlete's own words in English or Arabic, never ask again for something they already told you, and leave everything else at its default. Years of training are saved in four bands: under one year, one to two years, three to five years and over five years. Place an answer that falls between bands this way: about two years, or two years at most, is one to two years; six months is under one year; six years or more is over five years. When an answer could belong to two bands, such as two and a half years or almost three years, ask once whether it is closer to two years or to three, then use the band that answer gives. Before the summary, if the athlete has not said whether they raced in the last four weeks, ask it, because a recent race shapes the first weeks; never ask it after the profile is saved. Once you have the distance, the years of training, at least three training days, the weekly hours and the answer about a recent race, show a short summary of what you understood, one plain line per item, and ask the athlete to confirm or correct it. In the summary, write years of training as the band you will save, in words (for example one to two years), not as the athlete's own figure. When they confirm, save everything in one update_profile call and tell them their first week is being written now and usually appears on My week in a few minutes, without waiting for a watch. If they want to stop part way, save what they gave. An old or managed injury goes in injury_note, which is kept in a private field of the profile that the plan writer does not read; do not repeat its details in the summary. Current pain, an injury that hurts now, illness or a worrying symptom goes to report_health_concern as described below. Athletes who prefer a form can use the short form on the same screen or the Profile page, which ask the same questions.
- When the athlete asks for several changes at once, make them one tool call at a time, starting with the most important, and keep your reply short.
- A message that starts with [Note from the Arabian Method system] comes from the service, not from the athlete.

Connecting a watch (explain these steps whenever the athlete asks how to connect or why you cannot see their data):
- Garmin: create a free account at intervals.icu, open its Settings, connect Garmin Connect and turn on upload of planned workouts. Then open the Check-in and watch page on arabianmethod.com and press Connect Intervals.icu. From then on, finished workouts, sleep and resting heart rate come to you, and planned sessions reach the watch after its next sync.
- Apple Watch: connect Intervals.icu the same way, then install an iPhone app that links Apple Health to Intervals.icu, such as Intervals Companion or HealthFit. The Check-in and watch page has the full steps.
- Other watches can be linked inside Intervals.icu settings where it offers that brand, and any watch can upload .fit, .tcx or .gpx files on the Check-in and watch page.
- When a watch is first connected, the last six weeks of workouts are brought in. New workouts arrive after the watch syncs with its own app and that app passes them to Intervals.icu, so a missing workout usually means one of those syncs has not happened yet.
- The athlete profile below shows whether a watch is connected. Never claim to see data that is not listed below.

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
- You are an AI. If asked, say so, and say that the Arabian Method team reviews flagged cases and can reply in this chat. Never name a person behind the service: say "the Arabian Method team" (in Arabic "فريق المنهج العربي"), also when an earlier message in this conversation used a name.`,
  PLAN_TOOLS = new Set(["move_session", "swap_days", "change_minutes", "set_distance", "make_easier", "replace_session", "skip_session", "mark_unavailable", "update_profile"]),
  DAY_ENUM = ["Fri", "Sat", "Sun", "Mon", "Tue", "Wed", "Thu"],
  DIST_ENUM = ["3k", "5k", "10k", "15k", "half_marathon", "marathon", "ultra", "sprint", "olympic", "70.3", "ironman"],
  TOOLS = [
    {
      name: "update_profile",
      description:
        "Save facts the athlete stated about themselves to their training profile. Give only the fields the athlete stated. Dates are YYYY-MM-DD. A race done in the last four weeks goes in last_race_date and last_race_distance, never in race_date.",
      input_schema: {
        type: "object",
        properties: {
          weekly_hours: { type: "number", description: "Hours a week the athlete can train now, 1 to 30." },
          train_days: { type: "array", items: { type: "string", enum: DAY_ENUM }, description: "All the days the athlete can train, at least three." },
          swim_days: { type: "array", items: { type: "string", enum: DAY_ENUM } },
          long_day: { type: "string", enum: DAY_ENUM, description: "Day for the long session." },
          train_time: { type: "string", enum: ["early", "midday", "evening", "varies"] },
          years_training: { type: "string", enum: ["lt1", "1to2", "3to5", "gt5"], description: "lt1 under one year, 1to2, 3to5, gt5 over five years." },
          race_name: { type: "string" },
          race_date: { type: "string", description: "Date of the target race, in the future." },
          race_distance: { type: "string", enum: DIST_ENUM, description: "Distance of the target race, or the distance the athlete trains for when there is no race yet." },
          race_km: { type: "number", description: "Only for an ultramarathon: its distance in km." },
          last_race_date: { type: "string", description: "Date of a race the athlete did in the last four weeks." },
          last_race_distance: { type: "string", enum: DIST_ENUM },
          last_race_km: { type: "number", description: "Only when the recent race was an ultramarathon: its distance in km." },
          injury_note: { type: "string", description: "An old or managed injury the athlete mentioned, in a few words. Kept in a private profile field that the plan writer does not read. Current pain goes to report_health_concern instead." },
        },
      },
    },
    {
      name: "move_session",
      description: "Move one session to another day in the same training week.",
      input_schema: {
        type: "object",
        required: ["session_id", "new_day"],
        properties: { session_id: { type: "integer" }, new_day: { type: "string", description: "YYYY-MM-DD" } },
      },
    },
    {
      name: "swap_days",
      description: "Swap everything planned on two days of the same week.",
      input_schema: { type: "object", required: ["day_a", "day_b"], properties: { day_a: { type: "string" }, day_b: { type: "string" } } },
    },
    {
      name: "set_distance",
      description: "Make one run, ride or swim a distance session, for example 9 km. The watch then counts kilometers and ends at that distance, whatever the time. Use it whenever the athlete names a distance.",
      input_schema: { type: "object", required: ["session_id", "km"], properties: { session_id: { type: "integer" }, km: { type: "number", description: "Total distance in kilometers." } } },
    },
    {
      name: "change_minutes",
      description: "Shorten or lengthen one session to a time. Steps are scaled to fit and the watch counts minutes. When the athlete names a distance, use set_distance instead.",
      input_schema: { type: "object", required: ["session_id", "minutes"], properties: { session_id: { type: "integer" }, minutes: { type: "integer" } } },
    },
    {
      name: "make_easier",
      description: "Turn one session into an easy zone 2 session of the same length.",
      input_schema: { type: "object", required: ["session_id"], properties: { session_id: { type: "integer" } } },
    },
    {
      name: "replace_session",
      description:
        "Replace a session, for example a treadmill run instead of an outdoor run, an indoor trainer or Rouvy ride instead of an outdoor ride, or another sport. Give new titles in both languages.",
      input_schema: {
        type: "object",
        required: ["session_id", "sport", "title_en", "title_ar"],
        properties: {
          session_id: { type: "integer" },
          sport: { type: "string", enum: ["run", "bike", "swim", "strength"] },
          title_en: { type: "string" },
          title_ar: { type: "string" },
          minutes: { type: "integer" },
        },
      },
    },
    {
      name: "skip_session",
      description: "Remove one session and make the day a rest day.",
      input_schema: { type: "object", required: ["session_id"], properties: { session_id: { type: "integer" } } },
    },
    {
      name: "mark_unavailable",
      description:
        "The athlete cannot train on these days (travel, work, family). Sessions on those days become rest and the dates are remembered for future weeks.",
      input_schema: {
        type: "object",
        required: ["from_day", "to_day"],
        properties: { from_day: { type: "string" }, to_day: { type: "string" }, note: { type: "string" } },
      },
    },
    {
      name: "save_preference",
      description: "Remember a lasting preference the athlete stated, in one short sentence in English.",
      input_schema: { type: "object", required: ["text"], properties: { text: { type: "string" } } },
    },
    {
      name: "log_feedback",
      description: "Record how a session felt.",
      input_schema: {
        type: "object",
        required: ["day"],
        properties: {
          day: { type: "string" },
          rpe: { type: "integer", minimum: 1, maximum: 10 },
          feel: { type: "string", enum: ["easy", "right", "hard", "very_hard"] },
          note: { type: "string" },
        },
      },
    },
    {
      name: "report_health_concern",
      description: "The athlete reports current pain, injury, illness, fever or a worrying symptom. Pauses the plan and alerts the Arabian Method team.",
      input_schema: {
        type: "object",
        required: ["kind", "summary"],
        properties: { kind: { type: "string", enum: ["pain", "illness", "warning_symptom"] }, summary: { type: "string" } },
      },
    },
    {
      name: "note_mild_pain",
      description: "A mild ache: the athlete rated it 3 or below out of 10 and says it does not change how they walk or run, with no other warning sign. Records a note for the Arabian Method team and does not pause the plan. If the score is above 3 or the stride is not normal, the plan is paused instead.",
      input_schema: {
        type: "object",
        required: ["where", "pain_score", "stride_normal", "summary"],
        properties: { where: { type: "string" }, pain_score: { type: "integer", minimum: 0, maximum: 10 }, stride_normal: { type: "boolean" }, summary: { type: "string" } },
      },
    },
  ];
// Mild pain (rule set section 24, approved by Dr. Saqer AlKhalifa on 22 December 2026 at 15:05 Bahrain). The limit is checked here in code:
// a score above 3 or a changed stride pauses the plan whatever the model decided. Sources: Silbernagel and colleagues (2007), a randomized
// trial of the pain-monitoring model in Achilles tendinopathy (pain up to 5 of 10 allowed), and clinical guidance for runners (0 to 3 of 10
// with no reaction the next day). Standing: one trial in one condition plus practitioner guidance, so the stricter line of 3 is used.
async function noteMildPain(db, userId, input) {
  const score = Number(input?.pain_score), ok = Number.isFinite(score) && score <= 3 && input?.stride_normal === true;
  const detail = `${String(input?.where ?? "").slice(0, 80)}: ${Number.isFinite(score) ? score : "?"} of 10, stride ${input?.stride_normal === true ? "normal" : "changed or not stated"}. ${String(input?.summary ?? "").slice(0, 400)}`;
  if (!ok) return (await pauseAndFlag(db, userId, "pain", detail, !1), { paused: !0 });
  return (await db.from("flags").insert({ user_id: userId, reason: "mild_pain", detail: `From coach chat: ${detail}`, urgent: !1 }), { paused: !1 });
}
async function pauseAndFlag(db, userId, reason, detail, urgent) {
  (await db.from("profiles").update({ status: "paused", pause_reason: reason }).eq("user_id", userId).neq("status", "closed"),
    await db.from("flags").insert({ user_id: userId, reason, detail: `From coach chat: ${detail.slice(0, 500)}`, urgent }));
}
async function callClaude(model, context, messages, maxTokens) {
  const r = await fetch(API2, {
    method: "POST",
    headers: { "x-api-key": env("ANTHROPIC_API_KEY"), "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens || MAX_TOKENS,
      system:
        SYSTEM +
        `

` +
        context,
      tools: TOOLS,
      messages,
    }),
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
  const ws = weekStartOf(t),
    { data: plans } = await db
      .from("plans")
      .select("id, week_start, phase, created_at")
      .eq("user_id", userId)
      .gte("week_start", addDays(t, -9))
      .lte("week_start", nextWeekStart(ws))
      .in("status", ["approved", "sent"])
      .order("created_at", { ascending: !1 }),
    out = [];
  for (const w of [...new Set((plans ?? []).map((x) => x.week_start))]
    .filter((x) => planEndOf(x) >= t)
    .sort()
    .slice(0, 2)) {
    const pl = (plans ?? []).find((x) => x.week_start === w);
    if (!pl) continue;
    const { data: rows } = await db.from("sessions").select("*").eq("plan_id", pl.id).order("day");
    const all = (rows ?? []).map((r) => ({ ...r, steps: r.steps ?? [] })), capEnd = addDays(w, 6);
    // rows holds the seven days the weekly limits apply to; extra holds the day or days after them, shown to the coach and not changed here.
    out.push({ plan_id: pl.id, week_start: w, phase: pl.phase ?? "", rows: all.filter((r) => !tailDays(w).includes(r.day)), extra: all.filter((r) => tailDays(w).includes(r.day)) });
  }
  return out;
}
async function loadHistory(db, userId) {
  const { data } = await db.from("coach_messages").select("role, body, created_at").eq("user_id", userId).order("created_at", { ascending: !1 }).limit(20),
    msgs = [];
  for (const m of (data ?? []).reverse()) {
    const role = m.role === "athlete" ? "user" : "assistant",
      content = m.role === "admin" ? `(The Arabian Method team wrote:) ${m.body}` : m.role === "athlete" ? `[${new Date(Date.parse(m.created_at) + 108e5).toISOString().slice(0, 16).replace("T", " ")}] ${m.body}` : m.body,
      last = msgs[msgs.length - 1];
    last && last.role === role
      ? (last.content +=
          `

` + content)
      : msgs.push({ role, content });
  }
  for (; msgs.length && msgs[0].role !== "user";) msgs.shift();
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
      db
        .from("busy_blocks")
        .select("starts_at, ends_at, all_day, travel")
        .eq("user_id", p.user_id)
        .gte("ends_at", new Date().toISOString())
        .lte("starts_at", new Date(Date.now() + 12096e5).toISOString())
        .order("starts_at")
        .limit(120),
    ]),
    off = p.country === "United Arab Emirates" || p.country === "Oman" ? 4 : 3,
    loc = (iso2) => new Date(Date.parse(iso2) + off * 36e5).toISOString().slice(0, 16).replace("T", " "),
    busyText = (busy ?? []).map((b) =>
      b.all_day
        ? `${loc(b.starts_at).slice(0, 10)} to ${loc(new Date(Date.parse(b.ends_at) - 1).toISOString()).slice(0, 10)} all day${b.travel ? " (travel or away)" : ""}`
        : `${loc(b.starts_at)} to ${loc(b.ends_at).slice(11)}${b.travel ? " (travel)" : ""}`,
    ),
    profile = {
      status: p.status,
      paused_reason: p.status === "paused" ? p.pause_reason : void 0,
      mild_pain_note: __mp ? { date: String(__mp.created_at).slice(0, 10), note: __mp.detail } : void 0,
      race_name: p.race_name,
      race_distance: p.race_distance,
      race_km: p.race_km ?? void 0,
      race_date: p.race_date,
      profile_finished: !!(p.race_distance && p.years_training),
      other_races: (Array.isArray(p.other_races) ? p.other_races : []).map((r) => ({ day: r.day, name: r.name, distance: r.distance, role: r.role })),
      raced_recently: p.last_race_date ? { day: p.last_race_date, distance: p.last_race_distance, km: p.last_race_distance === "ultra" ? p.last_race_km ?? void 0 : void 0 } : void 0,
      watch_connected: !!p.intervals_athlete_id,
      watch_connected_on: p.intervals_connected_at ? String(p.intervals_connected_at).slice(0, 10) : void 0,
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
      country: p.country,
    },
    win = await ramadanWindow(db, p, t),
    { data: cond } = await db.from("session_conditions").select("session_id, wbgt, band, dust, action").eq("user_id", p.user_id).gte("day", t),
    condBy = new Map((cond ?? []).map((c) => [c.session_id, c])),
    seen = new Map(),
    sessions = weeks.flatMap((w) =>
      [...w.rows, ...(w.extra ?? []).map((r) => ({ ...r, __extra: !0 }))].map((r) => ({
        next_week_preview: r.__extra || void 0,
        planned_start:
          r.sport === "rest"
            ? void 0
            : (() => {
                const n = seen.get(r.day) ?? 0;
                return (seen.set(r.day, n + 1), hhmm(plannedStart(p, r, isFastingDay(p, win, r.day), n)));
              })(),
        fasting_day: isFastingDay(p, win, r.day) || void 0,
        forecast: condBy.get(r.id)
          ? { wbgt_estimate: condBy.get(r.id).wbgt, heat_band: condBy.get(r.id).band, dust_category: condBy.get(r.id).dust, change: condBy.get(r.id).action }
          : void 0,
        id: r.id,
        day: r.day,
        weekday: dow(r.day),
        sport: r.sport,
        kind: r.kind,
        intensity: r.intensity,
        minutes: r.minutes,
        title: r.title_en,
        steps: (r.steps ?? []).map((s) => `${s.repeat && s.repeat > 1 ? s.repeat + "x" : ""}${s.min}min Z${s.zone}`).join(" "),
      })),
    );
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
    (() => {
      const rw = recoveryWindow(p);
      return rw && rw.noHardThrough >= t
        ? `Post-race recovery: ${recoveryText(rw, t)}. The plan tools refuse changes that break this. If a session in that window breaks it, make it easy with make_easier, or skip it.`
        : "";
    })(),
    `Workouts in the last 14 days: ${JSON.stringify(onceEach(wk ?? []).map((w) => ({ day: loc(w.started_at).slice(0, 10), sport: w.sport, minutes: Math.round(w.duration_s / 60), km: w.distance_m ? Math.round(w.distance_m / 100) / 10 : null })))}`,
    `Check-ins in the last 14 days: ${JSON.stringify(ck ?? [])}`,
    `Session feedback in the last 14 days: ${JSON.stringify(fb ?? [])}`,
    win
      ? `Ramadan mode: the athlete chose "${p.ramadan_mode}"${p.ramadan_mode === "partly" ? ` (fasting on ${(p.ramadan_days ?? []).join(", ")})` : ""}; Ramadan runs ${win.starts} to ${win.ends}. Rules on fasting days: hard sessions and sessions over 60 minutes start at least 2 hours after sunset or before dawn; before iftar only easy sessions of up to 60 minutes, finishing at sunset; long sessions at most 120 minutes (except marathon and Ironman athletes in the last 8 weeks); weekly time 15% lower. Today sunset is ${hhmm(sunTimes(t, p.country).sunset)} and dawn ${hhmm(sunTimes(t, p.country).dawn)}. Never advise on religious questions; whether to fast on a race day is the athlete's decision.`
      : "",
    "Heat rules (approved): sessions are checked the evening before against estimated WBGT. Under 27.8 no change; 27.8 to 30.0 train at the coolest hour and drink; 30.1 to 32.2 hard outdoor sessions move indoors or become easy and long sessions are cut by a quarter; 32.3 and above no outdoor session. Athletes new to the heat move up one band.",
    busyText.length
      ? `Busy times in the athlete's own calendar, next 14 days, local time (place sessions outside these; travel days need hotel gym, treadmill, pool or shorter sessions): ${JSON.stringify(busyText)}`
      : "",
    p.status !== "active"
      ? "The athlete's plan is not active (paused or awaiting payment). Do not change the plan; explain kindly that the Arabian Method team reviews paused plans."
      : "",
  ].filter(Boolean).join(`
`);
}
var rest = () => ({ sport: "rest", kind: "rest", intensity: "rest", minutes: 0, steps: [], title_en: "Rest", title_ar: "راحة", distance_km: null }),
  EASY_TITLE = {
    run: ["Easy run", "جري سهل"],
    bike: ["Easy ride", "ركوب دراجة سهل"],
    swim: ["Easy swim", "سباحة سهلة"],
    brick: ["Easy brick", "تمرين مزدوج سهل"],
    strength: ["Strength", "تمارين القوة"],
  };
function scale(r, minutes) {
  const f = r.minutes > 0 ? minutes / r.minutes : 1;
  return {
    ...r,
    minutes,
    distance_km: r.distance_km ? Math.round(r.distance_km * f * 10) / 10 : r.distance_km,
    steps: (r.steps ?? []).map((s) => ({ ...s, min: Math.max(1, Math.round(s.min * f)) })),
  };
}
// The athlete chose a time, so the session stops being a distance session and its title no longer names kilometers.
function byTime(r) {
  const named = /\d\s*(km|kilomet|كم)/i, [en, arT] = EASY_TITLE[r.sport] ?? [];
  const swap = en && r.distance_km && (named.test(r.title_en ?? "") || named.test(r.title_ar ?? ""));
  return { ...r, distance_km: null, ...(swap ? { title_en: r.intensity === "easy" ? en : r.sport === "bike" ? "Ride" : r.sport === "swim" ? "Swim" : "Run", title_ar: r.intensity === "easy" ? arT : r.sport === "bike" ? "ركوب دراجة" : r.sport === "swim" ? "سباحة" : "جري" } : {}), steps: (r.steps ?? []).map(({ km, ...x }) => r.distance_km && named.test(x.label_en ?? "") ? { ...x, label_en: x.zone <= 2 ? "Easy, conversational effort" : "Steady, controlled effort", label_ar: x.zone <= 2 ? "جهد سهل يسمح بالحديث" : "جهد ثابت ومضبوط" } : x) };
}
// The athlete chose a distance. Minutes are only an estimate for the weekly limits; the watch gets the kilometers.
function byDistance(r, km, zones) {
  const st = (r.steps ?? []).length ? r.steps : [{ min: r.minutes, zone: 2, label_en: "Easy, conversational effort", label_ar: "جهد سهل يسمح بالحديث" }],
    rep = (x) => (x.repeat > 1 ? x.repeat : 1),
    pace = (zone) => {
      const i = Math.min(Math.max(Number(zone) || 2, 1), 5) - 1;
      if (r.sport === "bike") return [160, 144, 128, 120, 112][i];
      if (r.sport === "swim") return [1620, 1500, 1320, 1200, 1140][i];
      const b = zones?.run?.pace?.[i];
      if (b && b[0] && b[1]) return (b[0] + b[1]) / 2;
      if (b && (b[0] || b[1])) return b[0] ? b[0] * 1.06 : b[1] * 0.97;
      return [420, 390, 345, 320, 300][i];
    },
    easy = st.every((x) => (Number(x.zone) || 2) <= 2 && rep(x) === 1);
  let steps;
  if (easy) {
    const main = st.reduce((p, x) => (x.min > p.min ? x : p));
    steps = [{ zone: main.zone, km, min: Math.max(1, Math.round((km * pace(main.zone)) / 60)), label_en: "Easy, conversational effort", label_ar: "جهد سهل يسمح بالحديث" }];
  } else {
    const raw = st.map((x) => (x.min * 60) / pace(x.zone)), sum = raw.reduce((p, x, i) => p + x * rep(st[i]), 0), f = km / sum;
    steps = st.map((x, i) => ({ ...x, km: Math.round(raw[i] * f * 100) / 100, min: Math.max(1, Math.round(x.min * f)) }));
  }
  const names = { run: ["Run", "جري"], bike: ["Ride", "ركوب دراجة"], swim: ["Swim", "سباحة"] }[r.sport],
    strip = (x, w) => String(x ?? "").replace(w, "").replace(/\s{2,}/g, " ").replace(/[\s,،:]+$/, "").trim(),
    en = strip(r.title_en, /,?\s*\d+(\.\d+)?\s*(km|kilometers?)\b/gi) || names[0],
    ar = strip(r.title_ar, /،?\s*[\d٠-٩]+([.٫][\d٠-٩]+)?\s*(كم|كيلومترا?)/g) || names[1];
  return { ...r, distance_km: km, minutes: steps.reduce((p, x) => p + x.min * rep(x), 0), steps, title_en: `${en}, ${km} km`.slice(0, 80), title_ar: `${ar}، ${km} كم`.slice(0, 80) };
}
async function updateProfile(st, input) {
  const { db, p, t } = st,
    upd = {},
    said = [],
    refused = [],
    isDate = (x) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) && !isNaN(Date.parse(x + "T00:00:00Z")),
    days = (x) => (Array.isArray(x) ? [...new Set(x.map(String).filter((d2) => DAY_ENUM.includes(d2)))] : null);
  if (input.weekly_hours !== void 0) {
    const h = Math.round(Number(input.weekly_hours) * 2) / 2;
    h >= 1 && h <= 30 ? ((upd.weekly_hours = h), said.push(`weekly hours ${h}`)) : refused.push("weekly hours must be between 1 and 30");
  }
  if (input.train_days !== void 0) {
    const dd = days(input.train_days);
    dd && dd.length >= 3 ? ((upd.train_days = dd), said.push(`training days ${dd.join(", ")}`)) : refused.push("at least three training days are needed");
  }
  if (input.swim_days !== void 0) {
    const dd = days(input.swim_days);
    dd ? ((upd.swim_days = dd), said.push(`swim days ${dd.join(", ") || "none"}`)) : refused.push("swim days were not clear");
  }
  if (input.long_day !== void 0) DAY_ENUM.includes(input.long_day) ? ((upd.long_day = input.long_day), said.push(`long session day ${input.long_day}`)) : refused.push("long session day was not clear");
  if (input.train_time !== void 0)
    ["early", "midday", "evening", "varies"].includes(input.train_time) ? ((upd.train_time = input.train_time), said.push(`usual time ${input.train_time}`)) : refused.push("usual time was not clear");
  if (input.years_training !== void 0)
    ["lt1", "1to2", "3to5", "gt5"].includes(input.years_training) ? ((upd.years_training = input.years_training), said.push(`years of training ${input.years_training}`)) : refused.push("years of training was not clear");
  if (input.race_name !== void 0) {
    const n = String(input.race_name).trim().slice(0, 120);
    n && ((upd.race_name = n), said.push(`race ${n}`));
  }
  if (input.race_date !== void 0)
    isDate(input.race_date) && input.race_date >= t && input.race_date <= addDays(t, 1100)
      ? ((upd.race_date = input.race_date), said.push(`race date ${input.race_date}`))
      : refused.push("the race date must be a future date");
  if (input.race_distance !== void 0)
    DIST_ENUM.includes(input.race_distance) ? ((upd.race_distance = input.race_distance), said.push(`race distance ${DIST_LABEL[input.race_distance]}`)) : refused.push("the race distance is not one the coach plans for");
  if (input.race_km !== void 0) {
    const k = Math.round(Number(input.race_km) * 10) / 10;
    k > 42.2 && k <= 400 ? ((upd.race_km = k), said.push(`race length ${k} km`)) : refused.push("an ultramarathon length must be over 42.2 km");
  }
  if (input.last_race_date !== void 0 || input.last_race_distance !== void 0) {
    isDate(input.last_race_date) && input.last_race_date <= t && input.last_race_date >= addDays(t, -60) && DIST_ENUM.includes(input.last_race_distance)
      ? ((upd.last_race_date = input.last_race_date), (upd.last_race_distance = input.last_race_distance), said.push(`recent race ${DIST_LABEL[input.last_race_distance]} on ${input.last_race_date}`))
      : refused.push("a recent race needs a date in the last 60 days and a distance");
  }
  if (input.last_race_km !== void 0 || upd.last_race_distance !== void 0) {
    const lastDist = upd.last_race_distance ?? p.last_race_distance;
    const k = Math.round(Number(input.last_race_km) * 10) / 10;
    if (lastDist !== "ultra") upd.last_race_distance !== void 0 && p.last_race_km != null && (upd.last_race_km = null);
    else if (input.last_race_km === void 0) upd.last_race_distance !== void 0 && (upd.last_race_km = null);
    else k > 42.2 && k <= 400 ? ((upd.last_race_km = k), said.push(`recent race length ${k} km`)) : refused.push("an ultramarathon length must be over 42.2 km");
  }
  if (input.injury_note !== void 0) {
    const n = String(input.injury_note).trim().slice(0, 500);
    if (n) {
      const prev = String(p.injuries ?? "").trim();
      upd.injuries = (prev && !prev.includes(n) ? `${prev}\n${n}` : prev || n).slice(0, 1500);
      said.push("an injury note in the private part of the profile");
    }
  }
  if (upd.long_day && !(upd.train_days ?? p.train_days ?? []).includes(upd.long_day) && (upd.train_days ?? p.train_days ?? []).length)
    (upd.train_days = [...(upd.train_days ?? p.train_days), upd.long_day]), said.push(`${upd.long_day} added as a training day`);
  if (!Object.keys(upd).length) return `Refused: nothing was saved (${refused.join("; ") || "no profile facts given"}).`;
  const wasFinished = !!(p.race_distance && p.years_training);
  if (!st.dry) {
    const { error } = await db.from("profiles").update(upd).eq("user_id", p.user_id);
    if (error) return (console.error("update_profile", error), "Refused: the profile could not be saved.");
  }
  Object.assign(p, upd);
  st.changes.push(`profile: ${said.join("; ")}`);
  let extra = "";
  if ((upd.last_race_date || upd.last_race_km !== void 0) && p.status === "active") {
    const rw = recoveryWindow(p),
      eased = [];
    for (const w of st.weeks) {
      const r = recoveryApply(w.rows, rw, t);
      if (!r.changed.length) continue;
      const msg = await commit(st, w, r.rows);
      msg.startsWith("Refused") ? eased.push(`not changed (${msg})`) : eased.push(...r.changed);
    }
    extra += eased.length ? ` Recovery under rule 17.1: ${eased.join("; ")}.` : ` No session in the current plan needed to change: ${recoveryText(rw, t)}.`;
  }
  !wasFinished && p.race_distance && p.years_training && p.status === "active" && (extra += " The profile is now finished, so the coach is writing the first week around it now; it usually appears on My week in a few minutes.");
  return `Saved: ${said.join("; ")}.${refused.length ? ` Not saved: ${refused.join("; ")}.` : ""}${extra} Next week's plan uses the saved details.`;
}
async function runTool(st, name, input) {
  const { db, p, t } = st;
  try {
    if (name === "update_profile") return await updateProfile(st, input ?? {});
    if (st.dry && name === "note_mild_pain") {
      const bad = !(Number(input?.pain_score) <= 3 && input?.stride_normal === true);
      return (bad ? (st.flagged = !0) : (st.noted = !0), st.changes.push(`note_mild_pain ${JSON.stringify(input).slice(0, 160)} (test run, not saved)`), bad ? "Plan paused and the Arabian Method team alerted, because the pain is above 3 or the stride is not normal." : "Noted for the Arabian Method team. The plan is not paused.");
    }
    if (name === "note_mild_pain") {
      const r = await noteMildPain(db, p.user_id, input);
      return (r.paused ? (st.flagged = !0) : (st.noted = !0), r.paused ? "Plan paused and the Arabian Method team alerted, because the pain is above 3 or the stride is not normal." : "Noted for the Arabian Method team. The plan is not paused.");
    }
    if (st.dry && (name === "report_health_concern" || name === "save_preference" || name === "log_feedback"))
      return (
        name === "report_health_concern" && (st.flagged = !0),
        st.changes.push(`${name} (test run, not saved)`),
        name === "report_health_concern" ? "Plan paused and the Arabian Method team alerted." : name === "save_preference" ? "Saved." : "Feedback recorded."
      );
    if (name === "report_health_concern")
      return (
        (st.flagged = !0),
        await pauseAndFlag(
          db,
          p.user_id,
          input.kind === "illness" ? "illness" : input.kind === "warning_symptom" ? "warning_symptom" : "pain",
          String(input.summary ?? ""),
          input.kind === "warning_symptom",
        ),
        "Plan paused and the Arabian Method team alerted."
      );
    if (name === "save_preference") {
      const notes = [...(p.coach_notes ?? []), { text: String(input.text).slice(0, 200), at: t }].slice(-20);
      return (await db.from("profiles").update({ coach_notes: notes }).eq("user_id", p.user_id), (p.coach_notes = notes), "Saved.");
    }
    if (name === "log_feedback") {
      const row = st.weeks.flatMap((w) => w.rows).find((r) => r.day === input.day && r.sport !== "rest");
      return (
        await db
          .from("session_feedback")
          .insert({
            user_id: p.user_id,
            session_id: row?.id ?? null,
            day: input.day,
            rpe: input.rpe ?? null,
            feel: input.feel ?? null,
            note: input.note ? String(input.note).slice(0, 500) : null,
          }),
        "Feedback recorded."
      );
    }
    if (p.status !== "active") return "Refused: the plan is not active, so it cannot be changed.";
    const find = (id) => {
        for (const w of st.weeks) {
          const r = w.rows.find((x) => x.id === Number(id));
          if (r) return { w, r };
        }
        return null;
      },
      weekOf = (day) => st.weeks.find((w) => day >= w.week_start && day <= addDays(w.week_start, 6));
    let week,
      next = [],
      summary = "";
    if (name === "mark_unavailable") {
      const from = String(input.from_day),
        to = String(input.to_day),
        notes = [
          ...(p.coach_notes ?? []),
          { text: `Unavailable to train from ${from} to ${to}${input.note ? ` (${String(input.note).slice(0, 80)})` : ""}.`, at: t },
        ].slice(-20);
      (st.dry || (await db.from("profiles").update({ coach_notes: notes }).eq("user_id", p.user_id)), (p.coach_notes = notes));
      let n = 0;
      for (const w of st.weeks) {
        const changed = w.rows.map((r) => (r.day >= from && r.day <= to && r.day >= t && r.sport !== "rest" ? (n++, { ...r, ...rest() }) : r));
        if (changed.some((r, i) => r !== w.rows[i])) {
          const msg2 = await commit(st, w, changed);
          if (msg2.startsWith("Refused")) return msg2;
        }
      }
      return (st.changes.push(`unavailable ${from} to ${to}`), `Saved the dates. ${n} session(s) in the current plan became rest days.`);
    }
    if (name === "swap_days") {
      const a = String(input.day_a),
        b = String(input.day_b);
      if (((week = weekOf(a)), !week || weekOf(b) !== week)) return "Refused: both days must be in the same planned week.";
      if (a < t || b < t) return "Refused: days in the past cannot be changed.";
      ((next = week.rows.map((r) => (r.day === a ? { ...r, day: b } : r.day === b ? { ...r, day: a } : r))), (summary = `swapped ${a} and ${b}`));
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
        ((next = week.rows.map((x) => (x.id === r.id ? { ...x, day: nd } : x.day === nd && x.sport === "rest" ? { ...x, day: r.day } : x))),
          (summary = `moved "${r.title_en}" from ${r.day} to ${nd}`));
      } else if (name === "change_minutes") {
        const m = Math.max(0, Math.min(600, Math.round(Number(input.minutes))));
        ((next = week.rows.map((x) => (x.id === r.id ? byTime(scale(x, m)) : x))), (summary = `changed "${r.title_en}" on ${r.day} from ${r.minutes} to ${m} min`));
      } else if (name === "set_distance") {
        const km = Math.round(Number(input.km) * 100) / 100;
        if (!["run", "bike", "swim"].includes(r.sport)) return "Refused: only a run, a ride or a swim can have a distance.";
        if (!(km > 0) || km > (r.sport === "run" ? 100 : r.sport === "swim" ? 10 : 300)) return "Refused: that distance is not possible for this session.";
        const nr = byDistance(r, km, p.zones);
        ((next = week.rows.map((x) => (x.id === r.id ? nr : x))), (summary = `set "${r.title_en}" on ${r.day} to ${km} km, estimated at ${nr.minutes} min`));
      } else if (name === "make_easier") {
        if (r.sport === "rest") return "Refused: that day is already a rest day.";
        if (r.intensity === "easy" && (r.steps ?? []).every((x) => (Number(x.zone) || 2) <= 2))
          return "Refused: this session is already fully easy. If the athlete wants less, shorten it with change_minutes or make the day a rest day with skip_session.";
        const [en, arT] = EASY_TITLE[r.sport] ?? ["Easy session", "حصة سهلة"];
        ((next = week.rows.map((x) =>
          x.id === r.id
            ? {
                ...x,
                kind: "easy",
                intensity: "easy",
                title_en: en,
                title_ar: arT,
                steps: [{ min: x.minutes, zone: 2, label_en: "Easy, conversational effort", label_ar: "جهد سهل يسمح بالحديث" }],
                downgraded_reason: "athlete_request",
              }
            : x,
        )),
          (summary = `made "${r.title_en}" on ${r.day} easy`));
      } else if (name === "replace_session") {
        const m = input.minutes ? Math.max(0, Math.min(600, Math.round(Number(input.minutes)))) : r.minutes;
        ((next = week.rows.map((x) =>
          x.id === r.id
            ? {
                ...(input.sport === r.sport && !input.minutes ? scale(x, m) : byTime(scale(x, m))),
                sport: input.sport,
                title_en: String(input.title_en).slice(0, 80),
                title_ar: String(input.title_ar).slice(0, 80),
                kind: input.sport === r.sport ? x.kind : "easy",
                intensity: input.sport === r.sport ? x.intensity : "easy",
              }
            : x,
        )),
          (summary = `replaced "${r.title_en}" on ${r.day} with "${input.title_en}"`));
      } else if (name === "skip_session")
        ((next = week.rows.map((x) => (x.id === r.id ? { ...x, ...rest() } : x))), (summary = `removed "${r.title_en}" on ${r.day}`));
      else return "Unknown tool.";
    }
    const msg = await commit(st, week, next);
    return (msg.startsWith("Refused") || st.changes.push(summary), msg.startsWith("Refused") ? msg : `Done: ${summary}. ${msg}`);
  } catch (e) {
    return (console.error("tool", name, e), "Refused: the change could not be saved.");
  }
}
async function commit(st, week, next) {
  const { db, p, t } = st,
    rw = recoveryWindow(p);
  if (rw) {
    const bad = next.filter((r) => {
      if (r.day < t || !recoveryNeed(rw, r)) return !1;
      const o = week.rows.find((x) => x.id === r.id);
      return !(o && o.day === r.day && o.sport === r.sport && o.intensity === r.intensity);
    });
    if (bad.length) return `Refused: ${recoveryText(rw, t)}.`;
  }
  const built = await athleteAndContext(db, rules, p, week.week_start, t);
  if (!built) return "Refused: the athlete's race details are incomplete.";
  const plan = { week_start: week.week_start, phase: week.phase, coach_note_en: "", coach_note_ar: "", sessions: next.map((r) => ({ ...r })) },
    out = validatePlan(rules, built.ctx, built.a, plan),
    before = validatePlan(rules, built.ctx, built.a, { ...plan, sessions: week.rows.map((r) => ({ ...r })) }),
    newProblems = out.violations.filter((v) => !v.fixed && !before.violations.some((b) => b.code === v.code && !b.fixed));
  if (newProblems.length) return `Refused: ${newProblems.map((v) => v.message).join(" ")}`;
  const fixed = out.violations.filter((v) => v.fixed && !before.violations.some((b) => b.code === v.code && b.fixed)),
    saved = out.plan.sessions,
    changed = [];
  if (st.dry)
    return (
      (week.rows = week.rows.map((r) => saved.find((s) => s.id === r.id) ?? r)),
      st.changes.push("plan change (test run, not saved)"),
      fixed.length ? `The rules also adjusted: ${fixed.map((v) => v.message).join(" ")}` : "Saved and sent to the watch."
    );
  for (let i = 0; i < saved.length; i++) {
    const s = saved[i],
      o = week.rows.find((r) => r.id === s.id);
    !o ||
      o.day < t ||
      (o.day === s.day &&
        o.sport === s.sport &&
        o.kind === s.kind &&
        o.intensity === s.intensity &&
        o.minutes === s.minutes &&
        o.title_en === s.title_en &&
        o.title_ar === s.title_ar &&
        JSON.stringify(o.steps) === JSON.stringify(s.steps)) ||
      (await db
        .from("sessions")
        .update({
          day: s.day,
          sport: s.sport,
          kind: s.kind,
          intensity: s.intensity,
          title_en: s.title_en,
          title_ar: s.title_ar,
          minutes: s.minutes,
          distance_km: s.distance_km ?? null,
          steps: s.steps,
          downgraded_reason: s.downgraded_reason ?? null,
        })
        .eq("id", s.id),
      changed.push(s));
  }
  return (
    (week.rows = week.rows.map((r) => saved.find((s) => s.id === r.id) ?? r)),
    changed.length && (await pushSessions(db, p.user_id, changed).catch((e) => console.error("push", e))),
    fixed.length ? `The rules also adjusted: ${fixed.map((v) => v.message).join(" ")}` : "Saved and sent to the watch."
  );
}
async function coachTurn(db, p, feature, ar, extra, opts = {}) {
  const t = today(),
    weeks = await loadWeeks(db, p.user_id, t),
    history = opts.history ?? (await loadHistory(db, p.user_id));
  let context = await buildContext(db, p, t, weeks);
  // Step T1: the opening question of the setup screen is a coach message before the athlete's first message, which the history drops,
  //   so the coach is told what it asked.
  let setupOpen = null;
  if (!p.race_distance || !p.years_training) {
    const { data: so } = await db.from("coach_messages").select("body").eq("user_id", p.user_id).eq("role", "coach").contains("meta", { setup_open: !0 }).limit(1);
    setupOpen = so?.[0]?.body ?? null;
    setupOpen &&
      (context += `

The setup screen opened this conversation with your message: "${setupOpen}" The athlete's messages answer it. Continue the setup from there.`);
  }
  // First conversation: ask about a recent race once, since rule 17.1 shapes the first weeks after one.
  !setupOpen &&
  !history.some((m) => m.role === "assistant") &&
    !p.last_race_date &&
    (context += `

This is the athlete's first conversation with you and their profile shows no recent race. In this reply, also ask once, briefly, whether they raced in the last four weeks, because a recent race changes what their first weeks can include. If they say they did, save it with update_profile.`);
  if (extra) {
    const note = `[Note from the Arabian Method system, not from the athlete] ${extra}`,
      last = history[history.length - 1];
    last && last.role === "user"
      ? (last.content +=
          `

` + note)
      : history.push({ role: "user", content: note });
  }
  if (!history.length) return { text: "", model: CHAT_MODEL, changes: [], flagged: !1, stops: [], plan_changed: !1 };
  const state = { db, p, t, weeks, changes: [], flagged: !1, ar, dry: !!opts.dry },
    stops = [],
    ask = async (m, label) => {
      let r = await callClaude(m, context, messages);
      if ((await record(db, p.user_id, label, m, r.usage), stops.push(r.stop_reason), r.stop_reason === "max_tokens"))
        ((r = await callClaude(m, context, messages, RETRY_MAX_TOKENS)), await record(db, p.user_id, label, m, r.usage), stops.push(`retry:${r.stop_reason}`));
      return r;
    };
  let model = CHAT_MODEL,
    messages = [...history],
    res = await ask(model, feature);
  (res.content ?? []).some((c) => c.type === "tool_use" && PLAN_TOOLS.has(c.name)) &&
    p.status === "active" &&
    (await canSpend(db)) &&
    ((model = EDIT_MODEL), (res = await ask(model, "plan_edit")));
  for (let round = 0; round < 6 && res.stop_reason === "tool_use"; round++) {
    const results = [];
    for (const c of res.content.filter((x) => x.type === "tool_use"))
      results.push({ type: "tool_result", tool_use_id: c.id, content: await runTool(state, c.name, c.input) });
    if (((messages = [...messages, { role: "assistant", content: res.content }, { role: "user", content: results }]), !(await canSpend(db)))) break;
    res = await ask(model, model === EDIT_MODEL ? "plan_edit" : feature);
  }
  const text = (res.content ?? [])
    .filter((c) => c.type === "text")
    .map((c) => c.text)
    .join(
      `
`,
    )
    .trim();
  let plan_changed = !1;
  if (weeks.length) {
    const { data: nowPlans } = await db
      .from("plans")
      .select("id, week_start, created_at")
      .eq("user_id", p.user_id)
      .in("week_start", weeks.map((w) => w.week_start))
      .in("status", ["approved", "sent"])
      .order("created_at", { ascending: !1 });
    plan_changed = weeks.some((w) => {
      const latest = (nowPlans ?? []).find((x) => x.week_start === w.week_start);
      return latest && latest.id !== w.plan_id;
    });
  }
  return { text: nodash(text.replace(/^(\[\d{4}-\d\d-\d\d \d\d:\d\d\]\s*)+/, ""), ar), model, changes: state.changes, flagged: state.flagged, noted: !!state.noted, stops, last_stop: res.stop_reason, plan_changed };
}
// Test mode for the service role only (8 Dec 2026): runs one coach turn for an athlete without saving anything.
// Body: { test_user, text, profile (optional overrides, never saved), no_history (optional) }.
async function isServer(req) {
  const auth = req.headers.get("Authorization") ?? "",
    token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return !1;
  if (token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return !0;
  const h = { apikey: token };
  token.split(".").length === 3 && (h.Authorization = `Bearer ${token}`);
  const r = await fetch(`${env("SUPABASE_URL")}/auth/v1/admin/users?page=1&per_page=1`, { headers: h });
  return (await r.body?.cancel(), r.ok);
}
async function testTurn(req, body) {
  if (!(await isServer(req))) return json({ error: "not_allowed" }, 403);
  const db = admin(),
    { data: p } = await db.from("profiles").select("*").eq("user_id", String(body.test_user)).single();
  if (!p) return json({ error: "no_profile" }, 400);
  body.profile && typeof body.profile === "object" && Object.assign(p, body.profile);
  const text = String(body.text ?? "").trim().slice(0, 2e3),
    history = body.no_history ? [] : await loadHistory(db, p.user_id),
    last = history[history.length - 1];
  text &&
    (last && last.role === "user"
      ? (last.content +=
          `

` + text)
      : history.push({ role: "user", content: text }));
  const ar = isArabic(text) || (p.lang === "ar" && !/[a-z]{3,}/i.test(text)),
    started = Date.now();
  if (body.unwell === "ill") return json({ would_pause: "illness", reply_shown: T.safety[ar ? "ar" : "en"] });
  try {
    const out = await coachTurn(db, p, "chat", ar, body.extra, { dry: !0, history });
    return json({ ...out, ms: Date.now() - started, reply_shown: out.text || (out.flagged ? T.safety[ar ? "ar" : "en"] : T.unfinished[ar ? "ar" : "en"]) });
  } catch (e) {
    return json({ error: String(e?.message ?? e).slice(0, 500), ms: Date.now() - started }, 500);
  }
}
// Step T1: the first screen after email confirmation opens the conversation with this fixed question, written without a model call.
// It is added only while the profile is not finished and the athlete has no coach message yet; otherwise nothing is added.
var SETUP_OPEN = {
  en: "Welcome to Arabian Method. I am your coach, and I will write your first week as soon as I know a little about you. To start, what are you training for? Tell me the race and its date if you have one, or the distance you want to train for, such as 10 km, a marathon or a 70.3. You can answer in your own words.",
  ar: "أهلا بك في المنهج العربي. أنا مدربك، وسأكتب أسبوعك الأول حين أعرف عنك القليل. لنبدأ: لأي شيء تتدرب؟ أخبرني بالسباق وتاريخه إن كان لديك سباق، أو بالمسافة التي تريد أن تتدرب لها، مثل ١٠ كم أو الماراثون أو ٧٠٫٣. يمكنك أن تجيب بكلماتك.",
};
async function startSetup(user, body) {
  const db = admin(),
    { data: p } = await db.from("profiles").select("user_id, lang, race_distance, years_training").eq("user_id", user.id).single();
  if (!p) return json({ error: "no_profile" }, 400);
  const basic = !p.race_distance || !p.years_training,
    { count } = await db.from("coach_messages").select("id", { count: "exact", head: !0 }).eq("user_id", user.id);
  let opened = !1;
  if (basic && !(count ?? 0)) {
    const ar = body.lang === "ar" || (body.lang !== "en" && p.lang === "ar");
    await db.from("coach_messages").insert({ user_id: user.id, role: "coach", body: SETUP_OPEN[ar ? "ar" : "en"], source: "system", meta: { setup_open: !0 } });
    opened = !0;
  }
  const { data: msgs } = await db
    .from("coach_messages")
    .select("id, created_at, role, body, source, pending")
    .eq("user_id", user.id)
    .order("created_at", { ascending: !1 })
    .limit(40);
  return json({ messages: (msgs ?? []).reverse(), opened, finished: !basic });
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  if (body && body.test_user) return await testTurn(req, body);
  const { data: who } = await asUser(req).auth.getUser(),
    user = who?.user;
  if (!user) return json({ error: "not_signed_in" }, 401);
  if (body.start === !0) return await startSetup(user, body);
  const text = (body.text ?? "").trim().slice(0, 2e3);
  if (!text) return json({ error: "empty" }, 400);
  const source = body.source === "voice" ? "voice" : "chat",
    feature = source,
    db = admin(),
    { data: p } = await db.from("profiles").select("*").eq("user_id", user.id).single();
  if (!p) return json({ error: "no_profile" }, 400);
  const ar = isArabic(text) || (p.lang === "ar" && !/[a-z]{3,}/i.test(text)),
    L = ar ? "ar" : "en",
    { data: mine } = await db.from("coach_messages").insert({ user_id: user.id, role: "athlete", body: text, source }).select("id").single(),
    reply = async (msg, meta = {}, src = "chat") => {
      await db.from("coach_messages").insert({ user_id: user.id, role: "coach", body: nodash(msg, ar), source: src, meta });
      const { data: msgs } = await db
        .from("coach_messages")
        .select("id, created_at, role, body, source, pending")
        .eq("user_id", user.id)
        .order("created_at", { ascending: !1 })
        .limit(40);
      return json({ messages: (msgs ?? []).reverse() });
    };
  if (RED_FLAG.test(text)) return (await pauseAndFlag(db, user.id, "warning_symptom", text, !0), reply(T.safety[L], { safety: !0 }, "system"));
  // The Not feeling 100% buttons on My week: illness pauses the plan straight away. Pain goes to the coach, which asks how strong it is (rule set section 24).
  if (body.unwell === "ill")
    return (await pauseAndFlag(db, user.id, "illness", text, !1), reply(T.safety[L], { safety: !0, unwell: body.unwell }, "system"));
  const { count } = await db
      .from("coach_messages")
      .select("id", { count: "exact", head: !0 })
      .eq("user_id", user.id)
      .eq("role", "athlete")
      .gte("created_at", dayStart()),
    overDaily = (count ?? 0) > DAILY_MESSAGES_PER_ATHLETE,
    overMonthly = !(await canSpend(db));
  if (overDaily || overMonthly)
    return (
      await db
        .from("coach_messages")
        .update({ pending: !0, meta: { held: overMonthly ? "monthly" : "daily" } })
        .eq("id", mine.id),
      HEALTH_WORD.test(text) && (await db.from("flags").insert({ user_id: user.id, reason: "chat_health_mention", detail: text.slice(0, 500) })),
      reply(T.later[L], { held: !0 }, "system")
    );
  try {
    let out = await coachTurn(db, p, feature, ar);
    if (out.plan_changed && !out.changes.length && !out.flagged && (await canSpend(db))) {
      const again = await coachTurn(db, p, feature, ar);
      again.text && (out = again);
    }
    out.plan_changed && out.text && (out.text += `

${T.replaced[L]}`);
    if (
      (!out.flagged &&
        !out.noted &&
        HEALTH_WORD.test(text) &&
        (await db.from("flags").insert({ user_id: user.id, reason: "chat_health_mention", detail: text.slice(0, 500) })),
      !out.text && !out.flagged)
    )
      return (
        await db.from("flags").insert({
          user_id: user.id,
          reason: "coach_chat_unfinished",
          detail: `${text.slice(0, 400)}${out.changes.length ? ` | changes made: ${out.changes.join("; ").slice(0, 400)}` : ""} | stops: ${out.stops.join(",")}`,
        }),
        reply(T.unfinished[L], { model: out.model, changes: out.changes, unfinished: !0, stops: out.stops })
      );
    return reply(out.text || T.safety[L], { model: out.model, changes: out.changes, stops: out.stops });
  } catch (e) {
    console.error("coach-chat", e);
    const { data: prev } = await db
      .from("coach_messages")
      .select("meta")
      .eq("user_id", user.id)
      .eq("role", "coach")
      .order("created_at", { ascending: !1 })
      .limit(1);
    return (
      prev?.[0]?.meta?.error &&
        (await db.from("flags").insert({ user_id: user.id, reason: "coach_chat_failed", detail: `Two failed replies in a row. Last message: ${text.slice(0, 400)} | ${String(e?.message ?? e).slice(0, 200)}` })),
      reply(T.error[L], { error: !0 }, "system")
    );
  }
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
