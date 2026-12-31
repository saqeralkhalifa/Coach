// Friday cycle planner test: six made-up athletes go through the planner and the checker, old version against new, for the
// changeover plan (written Thu 31 Dec 2026) and two Friday plans in a row (8 and 15 Jan 2027); the Ramadan athlete also gets
// the Friday plans of 12 and 19 Feb 2027. No real member data, no network: the model's answer is a made-up week that fills
// the limits and deliberately breaks the rules of the extra days, so the checker is exercised.
// Usage: node sim.mjs <old weekly-plans> <new weekly-plans> <old collect-plans> <new collect-plans>
import { makeDb } from "./fakedb.mjs";
import { load, setNow } from "./load.mjs";
const [OLDWP, NEWWP, OLDCP, NEWCP] = process.argv.slice(2);
const DAY = 864e5, iso = (t) => new Date(t).toISOString().slice(0, 10), add = (s, n) => iso(Date.parse(s + "T00:00:00Z") + n * DAY);
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], dow = (s) => DOW[new Date(s + "T00:00:00Z").getUTCDay()];
const U = (i) => `00000000-0000-0000-0000-00000000000${i}`;
const base = { status: "active", paid_until: "2099-01-01", lang: "en", country: "Bahrain", has_hr: true, other_races: [], coach_notes: [], strength_pref: "none", recovery_pref: "standard", first_plan_approved: true, training_method: "am" };
const ATH = [
  { ...base, user_id: U(1), tag: "beginner, 5 km in March, no watch data", birth_year: 1996, years_training: "lt1", weekly_hours: 3, race_distance: "5k", race_date: "2027-03-12", train_days: ["Sat", "Mon", "Wed", "Fri"], swim_days: [], long_day: "Fri", watch: null },
  { ...base, user_id: U(2), tag: "runner in a marathon block, race 5 Feb", birth_year: 1988, years_training: "3to5", weekly_hours: 8, race_distance: "marathon", race_date: "2027-02-05", train_days: ["Sat", "Sun", "Mon", "Tue", "Wed", "Fri"], swim_days: [], long_day: "Fri", watch: { run: [70, 50, 75, 60, 45, 150] } },
  { ...base, user_id: U(3), tag: "triathlete after an Ironman on 5 Dec, 70.3 on 20 Mar", birth_year: 1985, years_training: "gt5", weekly_hours: 12, race_distance: "70.3", race_date: "2027-03-20", last_race_date: "2026-12-05", last_race_distance: "ironman", train_days: DOW, swim_days: ["Sun", "Tue", "Thu"], long_day: "Fri", strength_pref: "gym", watch: { run: [45, 50, 80], bike: [60, 75, 150], swim: [45, 45, 40] } },
  { ...base, user_id: U(4), tag: "athlete aged 54, half marathon on 19 Feb", birth_year: 1972, years_training: "gt5", weekly_hours: 6, race_distance: "half_marathon", race_date: "2027-02-19", train_days: ["Sat", "Sun", "Tue", "Thu", "Fri"], swim_days: [], long_day: "Fri", watch: { run: [45, 50, 40, 90] } },
  { ...base, user_id: U(5), tag: "athlete fasting in Ramadan, 10 km on 16 Apr", birth_year: 1990, years_training: "1to2", weekly_hours: 5, race_distance: "10k", race_date: "2027-04-16", ramadan_mode: "fasting", train_days: ["Sat", "Sun", "Tue", "Wed", "Fri"], swim_days: [], long_day: "Fri", watch: { run: [40, 45, 40, 70] } },
  { ...base, user_id: U(6), tag: "athlete with no watch, Olympic triathlon on 26 Mar, race on Sat 9 Jan", birth_year: 1993, years_training: "1to2", weekly_hours: 7, race_distance: "olympic", race_date: "2027-03-26", other_races: [{ day: "2027-01-09", name: "Club 10 km", distance: "10k", role: "B" }], train_days: ["Sat", "Sun", "Mon", "Wed", "Thu", "Fri"], swim_days: ["Sun", "Wed"], long_day: "Fri", watch: null },
];
function seed(oldCycle) {
  const t = { profiles: ATH.map((a) => ({ ...a })), plans: [], sessions: [], workouts: [], checkins: [], plan_batches: [], flags: [], admins: [], intervals_tokens: [], session_feedback: [], session_done: [], busy_blocks: [], fitness_results: [], clearances: [], ramadan_dates: [{ country: "Bahrain", starts: "2027-02-08", ends: "2027-03-09" }], session_conditions: [], race_events: [], coach_links: [] };
  // Eight weeks of history: plans on Fridays from 6 Nov to 25 Dec 2026, and watch workouts for the athletes who have a watch.
  let pid = 1, sid = 1;
  for (const a of ATH) for (let w = 0; w < 8; w++) {
    const ws = add("2026-11-06", 7 * w);
    t.plans.push({ id: pid, user_id: a.user_id, week_start: ws, status: "approved", is_recovery: w === 3, is_taper: false, created_at: ws });
    const tri = !!a.watch?.bike || a.race_distance === "olympic";
    a.train_days.forEach((d, i) => {
      const day = add(ws, (DOW.indexOf(d) - 5 + 7) % 7);
      const sport = tri ? ["run", "bike", "swim"][i % 3] : "run";
      const list = a.watch?.[sport] ?? (sport === "run" ? [30, 35, 30, 45] : sport === "bike" ? [50, 60] : [30, 35]);
      const min = Math.round(list[Math.floor(i / (tri ? 3 : 1)) % list.length] * (w === 3 ? 0.6 : 1));
      t.sessions.push({ id: sid++, plan_id: pid, user_id: a.user_id, day, sport, kind: d === a.long_day ? "long" : "easy", intensity: "easy", minutes: min, steps: [] });
      if (a.watch) t.workouts.push({ id: sid, user_id: a.user_id, started_at: day + "T03:00:00Z", sport, duration_s: min * 60, distance_m: sport === "run" ? min * 180 : null, source: "x", external_id: "w" + sid });
    });
    pid++;
  }
  return t;
}
// The made-up model answer: a session on every training day of every day the request names, long on the long day, two hard
// sessions, minutes that slightly exceed the limits, and on each extra day a hard interval run of 100 minutes plus strength.
function mockWeek(ctx, a, days) {
  const tri = ctx.caps_minutes.bike > 0 && ctx.caps_minutes.swim > 0;
  const out = []; let i = 0, hard = 0;
  for (const day of days) {
    const tail = (ctx.tail_days || []).includes(day);
    if (!a.train_days.includes(dow(day))) { out.push({ day, sport: "rest", kind: "rest", intensity: "rest", title_en: "Rest", title_ar: "راحة", minutes: 0, steps: [], purpose_en: "", purpose_ar: "" }); continue; }
    const sport = tri ? (a.swim_days.includes(dow(day)) ? "swim" : i % 2 ? "bike" : "run") : "run";
    const n = Math.max(1, a.train_days.length / (tri ? 3 : 1));
    let minutes = Math.round(ctx.caps_minutes[sport] / n * 1.1), kind = "easy", intensity = "easy";
    if (dow(day) === a.long_day) { kind = "long"; minutes = Math.round(minutes * 1.6); }
    else if (hard < 2 && sport !== "swim" && i % 2 === 1) { kind = "interval"; intensity = "hard"; hard++; }
    if (tail) { kind = "interval"; intensity = "hard"; minutes = 100; }
    const steps = intensity === "hard" ? [{ min: 15, zone: 2, label_en: "warm up", label_ar: "إحماء" }, { min: 4, zone: 4, repeat: 4, label_en: "hard", label_ar: "قوي" }, { min: Math.max(1, minutes - 31), zone: 2, label_en: "easy", label_ar: "سهل" }] : [{ min: minutes, zone: 2, label_en: "easy", label_ar: "سهل" }];
    out.push({ day, sport, kind, intensity, title_en: `${kind} ${sport}`, title_ar: "حصة", minutes, steps, purpose_en: "p", purpose_ar: "p" });
    if (tail) out.push({ day, sport: "strength", kind: "strength", intensity: "easy", title_en: "Strength", title_ar: "قوة", minutes: 40, steps: [{ min: 40, zone: 1, label_en: "squat", label_ar: "قرفصاء" }], purpose_en: "p", purpose_ar: "p" });
    i++;
  }
  return { phase: ctx.phase, coach_note_en: "Note.", coach_note_ar: "ملاحظة.", sessions: out };
}
// The database trigger plans_take_over, mirrored here (the SQL itself is tested in dbtest.sh).
function takeOver(t) {
  for (const p of t.plans.filter((x) => x.status === "approved" && !x.took)) {
    p.took = true;
    t.sessions = t.sessions.filter((s) => { const o = t.plans.find((x) => x.id === s.plan_id);
      return !(o.user_id === p.user_id && o.id !== p.id && o.week_start < p.week_start && o.status === "approved" && s.day >= p.week_start && s.day > add(o.week_start, 6) && !s.coach_edited_at); });
  }
}
async function pipeline(wpFile, cpFile, runs, label) {
  const t = seed(), db = makeDb(t);
  const wp = await load(wpFile, db), cp = await load(cpFile, db);
  let batch = null; const prompts = {};
  globalThis.fetch = async (url, init) => {
    url = String(url);
    if (url.endsWith("/messages/batches") && init?.method === "POST") { batch = JSON.parse(init.body).requests; return new Response(JSON.stringify({ id: "b" + Math.random() }), { status: 200 }); }
    if (/\/messages\/batches\/b/.test(url)) return new Response(JSON.stringify({ processing_status: "ended", results_url: "http://results" }), { status: 200 });
    if (url === "http://results") {
      const b = t.plan_batches[t.plan_batches.length - 1];
      const lines = Object.entries(b.context).map(([key, c]) => {
        const ctx = c.ctx, days = [0, 1, 2, 3, 4, 5, 6].map((i) => add(ctx.week_start, i)).concat(ctx.tail_days || []);
        return JSON.stringify({ custom_id: key, result: { type: "succeeded", message: { content: [{ type: "tool_use", name: "submit_week", input: mockWeek(ctx, c.athlete, days) }] } } });
      });
      return new Response(lines.join("\n"), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };
  const res = [];
  for (const [now, only] of runs) {
    setNow(now);
    // Athletes with a watch did every planned session up to yesterday.
    for (const x of t.sessions) { const pl = t.plans.find((q) => q.id === x.plan_id), a = ATH.find((q) => q.user_id === x.user_id);
      if (a.watch && pl.status === "approved" && x.day >= "2027-01-01" && x.day < now.slice(0, 10) && x.minutes > 0 && ["run", "bike", "swim"].includes(x.sport) && !x.rec) { x.rec = true; t.workouts.push({ id: "s" + x.id, user_id: x.user_id, started_at: x.day + "T03:00:00Z", sport: x.sport, duration_s: x.minutes * 60, distance_m: x.sport === "run" ? x.minutes * 180 : null, source: "x", external_id: "s" + x.id }); } }
    const out = await wp(only ? `?user=${only}` : "");
    for (const b of t.plan_batches) b.status ??= "submitted";
    const got = await cp("");
    const held = t.plans.filter((x) => x.status === "awaiting_approval"); for (const x of held) x.status = "approved"; // approved by hand, as on the admin page
    takeOver(t);
    const b = t.plan_batches[t.plan_batches.length - 1];
    for (const r of batch ?? []) prompts[`${now.slice(0, 10)} ${b.context[r.custom_id].user_id.slice(-1)}`] = r.params.messages[0].content;
    res.push({ now, out, got, held: held.length, contexts: b ? Object.values(b.context) : [] });
    batch = null;
  }
  return { t, res, prompts, label };
}
const RUNS = [["2026-12-31T03:00:00Z"], ["2027-01-08T07:00:00Z"], ["2027-01-15T07:00:00Z"], ["2027-02-12T07:00:00Z", U(5)], ["2027-02-19T07:00:00Z", U(5)]];
const OLDRUNS = [["2026-12-30T18:00:00Z"], ["2027-01-06T18:00:00Z"], ["2027-01-13T18:00:00Z"]];
const N = await pipeline(NEWWP, NEWCP, RUNS, "new");
const O = await pipeline(OLDWP, OLDCP, OLDRUNS, "old");
let pass = 0, fail = 0; const chk = (name, ok, extra = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (extra ? "  " + extra : "")); };
const live = (P, uid) => P.t.sessions.filter((s) => s.user_id === uid && P.t.plans.find((p) => p.id === s.plan_id)?.status === "approved");
const R = (s, sp) => s.sport === sp ? s.minutes : s.sport === "brick" ? s.minutes * (sp === "bike" ? 0.75 : sp === "run" ? 0.25 : 0) : 0;
console.log("planner runs (new):", N.res.map((r) => `${r.now.slice(0, 10)} -> ${JSON.stringify(r.out).slice(0, 60)}`).join(" | "));
for (const a of ATH) {
  const n = a.user_id.slice(-1); console.log(`\n== Athlete ${n}: ${a.tag}`);
  const plansN = N.t.plans.filter((p) => p.user_id === a.user_id && p.week_start >= "2027-01-01").sort((x, y) => x.week_start.localeCompare(y.week_start));
  chk("plans start on Fri 1 Jan, then Sat 9 and Sat 16 Jan", plansN.slice(0, 3).map((p) => p.week_start).join() === "2027-01-01,2027-01-09,2027-01-16", plansN.map((p) => p.week_start + ":" + p.status).join(" "));
  const ss = live(N, a.user_id).filter((s) => s.day >= "2027-01-01" && s.day <= "2027-01-23");
  const byDay = new Map(); for (const s of ss) byDay.set(s.day, new Set([...(byDay.get(s.day) ?? []), s.plan_id]));
  const raceDay = (a.other_races || []).map((r) => r.day);
  const missing = []; for (let d = "2027-01-01"; d <= "2027-01-23"; d = add(d, 1)) if (!byDay.has(d) && !raceDay.includes(d)) missing.push(d);
  chk("no day without a plan from 1 to 23 Jan", missing.length === 0, missing.join());
  chk("no day held by two plans", [...byDay.values()].every((x) => x.size === 1));
  if (raceDay.length) chk("the race day on Sat 9 Jan holds no planned session", !ss.some((s) => raceDay.includes(s.day) && s.sport !== "rest" && s.minutes > 0));
  for (const p of plansN) {
    const ctx = N.res.flatMap((r) => r.contexts).find((c) => c.user_id === a.user_id && c.ctx.week_start === p.week_start)?.ctx; if (!ctx) continue;
    const all = N.t.sessions.filter((s) => s.plan_id === p.id), core = all.filter((s) => s.day <= add(p.week_start, 6));
    const tail = (ctx.tail_days || []).flatMap((d) => all.filter((s) => s.day === d));
    const sums = ["run", "bike", "swim"].map((sp) => Math.round(core.reduce((x, s) => x + R(s, sp), 0)));
    chk(`week ${p.week_start}: seven day totals within the limits`, sums.every((x, i) => x <= ctx.caps_minutes[["run", "bike", "swim"][i]] + 1), `run ${sums[0]}/${ctx.caps_minutes.run} bike ${sums[1]}/${ctx.caps_minutes.bike} swim ${sums[2]}/${ctx.caps_minutes.swim}, hard ${core.filter((s) => s.intensity === "hard").length}/${ctx.hard_sessions_max}`);
    chk(`week ${p.week_start}: hard sessions within the limit`, core.filter((s) => s.intensity === "hard").length <= ctx.hard_sessions_max);
    if (p.week_start >= "2027-01-01" && tail.length) chk(`week ${p.week_start}: extra day sessions are easy, not strength, and no longer than the longest of the week`,
      tail.every((s) => s.sport === "rest" || (s.intensity === "easy" && s.sport !== "strength" && s.minutes <= Math.max(0, ...core.filter((c) => c.sport === s.sport).map((c) => c.minutes)))), tail.map((s) => `${s.day} ${s.sport} ${s.minutes}`).join(", "));
  }
  // old against new
  const oc = (ws) => O.res.flatMap((r) => r.contexts).find((c) => c.user_id === a.user_id && c.ctx.week_start === ws)?.ctx;
  const nc = (ws) => N.res.flatMap((r) => r.contexts).find((c) => c.user_id === a.user_id && c.ctx.week_start === ws)?.ctx;
  const o1 = oc("2027-01-01"), n1 = nc("2027-01-01");
  const same = (x, y) => x && y && ["caps_minutes", "hard_sessions_max", "phase", "single_run_max_min", "long_run_max_min", "is_recovery", "is_taper", "level", "hours_between_hard", "intervals_allowed"].every((k) => JSON.stringify(x[k]) === JSON.stringify(y[k]));
  chk("changeover week 1 Jan: the seven day limits equal the old version's", same(o1, n1), n1 && `caps ${JSON.stringify(n1.caps_minutes)} phase ${n1.phase}`);
  // The first Saturday week is written from the same history as the old Friday week, so its limits must be equal. The week
  // after it is written from the two made-up weeks before, which differ by weekday, so it is compared within 15 percent.
  for (const [ows, nws, tol] of [["2027-01-08", "2027-01-09", 0], ["2027-01-15", "2027-01-16", 0.15]]) {
    const o = oc(ows), nn = nc(nws); if (!o || !nn) { chk(`old ${ows} against new ${nws}: both written`, false); continue; }
    const tot = (c) => c.caps_minutes.run + c.caps_minutes.bike + c.caps_minutes.swim;
    const diff = tot(o) ? Math.abs(tot(nn) - tot(o)) / tot(o) : 0;
    chk(`old ${ows} against new ${nws}: weekly limit ${tol ? "within 15 percent" : "equal"}, same hard session limit`, diff <= tol && o.hard_sessions_max === nn.hard_sessions_max, `old ${tot(o)} min ${o.phase}, new ${tot(nn)} min ${nn.phase}, hard ${o.hard_sessions_max}/${nn.hard_sessions_max}`);
  }
}
const r5 = N.t.plans.filter((p) => p.user_id === U(5) && p.week_start >= "2027-02-01").map((p) => p.week_start).sort();
console.log("\n== Ramadan (athlete 5), Friday plans of 12 and 19 Feb");
chk("plans start on Sat 13 and Sat 20 Feb", r5.join() === "2027-02-13,2027-02-20", r5.join());
const c5 = N.res.flatMap((r) => r.contexts).find((c) => c.user_id === U(5) && c.ctx.week_start === "2027-02-13")?.ctx;
chk("Ramadan limits still apply to the seven days", !!c5 && c5.notes.some((x) => /Ramadan: weekly time has been lowered/.test(x)) && c5.notes.some((x) => /fasting days this week: 2027-02-13/.test(x)));
console.log("\n== Guards");
{ const t = seed(), db = makeDb(t), wp = await load(NEWWP, db); setNow("2027-01-01T07:00:00Z"); const o = await wp(""); chk("the Friday job on 1 Jan writes nothing (the changeover plan already covers that week)", o.not_due === "2027-01-09", JSON.stringify(o).slice(0, 80)); setNow("2026-12-23T18:00:00Z"); const o2 = await wp("?dry=1&replace=1"); chk("on Wed 23 Dec the planner still targets Fri 25 Dec with no extra day", o2.dry?.[0]?.ctx.week_start === "2026-12-25" && (o2.dry[0].ctx.tail_days || []).length === 0, JSON.stringify(o2).slice(0, 200)); }
console.log("\n== Sample of what the planner is told (athlete 2)");
for (const k of ["2026-12-31 2", "2027-01-08 2"]) { const p = N.prompts[k]; const txt = typeof p === "string" ? p : JSON.stringify(p); console.log(k, "::", (txt.match(/Week starting[^\n\\]*/) || [""])[0]); console.log("   ", (txt.match(/Also write[^\n\\]*/) || ["(no extra day line)"])[0].slice(0, 330)); }
if (process.env.DEBUG) { const c = N.res[2].contexts.find((c) => c.user_id === U(process.env.DEBUG)).ctx; console.log(JSON.stringify({ b: c.blocked_days, lvl: c.level, lh: c.level_hours }), c.notes.map((x) => x.slice(0, 160)).join("\n  ")); }
if (process.env.DEBUG) for (const P of [O, N]) for (const r of P.res) { const c = r.contexts.find((c) => c.user_id === U(process.env.DEBUG))?.ctx; if (c) console.log(P.label, r.now.slice(0, 10), c.week_start, JSON.stringify({ caps: c.caps_minutes, wi: c.week_index, rec: c.is_recovery, taper: c.is_taper, hard: c.hard_sessions_max, phase: c.phase }), P.t.plans.filter((p) => p.user_id === U(process.env.DEBUG) && p.week_start >= "2026-12-25").map((p) => p.week_start + ":" + Math.round(P.t.sessions.filter((x) => x.plan_id === p.id).reduce((a, x) => a + x.minutes, 0))).join(" ")); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
