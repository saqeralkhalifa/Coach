// The level of an athlete, old planner against new, with made-up athletes. Usage: node test.mjs <old> <new>
import { makeDb } from "../friday-cycle/fakedb.mjs";
import { load, setNow } from "../friday-cycle/load.mjs";
const [OLD, NEW] = process.argv.slice(2), T = "2027-01-08", U = (i) => `0000000${i}-0000-0000-0000-000000000000`;
const add = (s, n) => new Date(Date.parse(s + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const base = { status: "active", paid_until: "2099-01-01", lang: "en", country: "Bahrain", has_hr: true, other_races: [], coach_notes: [], strength_pref: "none", recovery_pref: "standard", first_plan_approved: true, training_method: "am", birth_year: 1990, years_training: "gt5", train_days: ["Sat", "Sun", "Mon", "Tue", "Wed", "Fri"], swim_days: ["Sun", "Tue"], long_day: "Fri" };
const P = [
  { tag: "after a 70.3, no watch", a: { race_distance: "70.3", race_date: "2026-12-11", weekly_hours: 10 }, w: [[120, 200, 80], [120, 200, 80], [120, 200, 80, "R"], [120, 200, 80], [85, 77, 71, "T"], [0, 80, 30, "T"], [50, 85, 36, "R"], [40, 60, 30], [40, 60, 30]] },
  { tag: "70.3 in a year, no watch", a: { race_distance: "70.3", race_date: "2027-12-09", weekly_hours: 6 }, w: [[106, 178, 70], [108, 180, 72], [119, 207, 83], [60, 110, 50, "R"], [128, 238, 95], [140, 274, 109]] },
  { tag: "marathon on Friday", a: { race_distance: "marathon", race_date: "2027-01-15", weekly_hours: 8, coach_notes: [{ text: "Long runs on Fridays. The half on 8 Jan stays easy. From 9 to 14 January short easy runs only." }] }, w: [[300, 0, 0], [320, 0, 0], [200, 0, 0, "R"], [340, 0, 0], [350, 0, 0], [200, 0, 0, "T"]] },
  { tag: "10 km in four days", a: { race_distance: "10k", race_date: "2027-01-13", weekly_hours: 4 }, w: [[200, 0, 0], [210, 0, 0], [220, 0, 0]] },
  { tag: "marathon in spring, after a half", a: { race_distance: "marathon", race_date: "2027-03-20", last_race_date: "2026-12-26", last_race_distance: "70.3", weekly_hours: 9 }, w: [[200, 200, 60], [200, 200, 60], [200, 200, 60], [150, 120, 40, "T"], [100, 80, 30, "T"], [0, 40, 20], [60, 60, 20]] },
];
async function run(file) {
  const t = { profiles: [], plans: [], sessions: [], workouts: [], session_done: [], checkins: [], plan_batches: [], flags: [], admins: [], intervals_tokens: [], session_feedback: [], busy_blocks: [], fitness_results: [], clearances: [], ramadan_dates: [] };
  let id = 1;
  P.forEach((c, i) => { const u = U(i + 1); t.profiles.push({ ...base, ...c.a, user_id: u });
    c.w.forEach((w, k) => { const ws = add("2027-01-01", -7 * (c.w.length - 1 - k)), pid = id++; t.plans.push({ id: pid, user_id: u, week_start: ws, status: "approved", is_recovery: w[3] === "R", is_taper: w[3] === "T", created_at: ws });
      ["run", "bike", "swim"].forEach((sp, j) => { for (let d = 0; d < 3; d++) if (w[j]) t.sessions.push({ id: id++, plan_id: pid, user_id: u, day: add(ws, d * 2), sport: sp, kind: "easy", intensity: "easy", minutes: Math.round(w[j] / 3), steps: [] }); }); }); });
  globalThis.fetch = async () => new Response("{}", { status: 200 }); setNow(T + "T07:00:00Z");
  const o = await (await load(file, makeDb(t)))("?dry=1"); return Object.fromEntries(o.dry.map((x) => [x.user, x]));
}
const o = await run(OLD), n = await run(NEW), tot = (x) => x.ctx.caps_minutes.run + x.ctx.caps_minutes.bike + x.ctx.caps_minutes.swim; let bad = 0;
const chk = (t, ok, d) => { bad += !ok; console.log(ok ? "PASS" : "FAIL", t, d ?? ""); }, k = (i) => U(i).slice(0, 8);
chk("70.3 athlete returns to the level before the race", tot(n[k(1)]) >= 185 && tot(n[k(1)]) <= 200 && !n[k(1)].ctx.is_recovery, `${tot(o[k(1)])} to ${tot(n[k(1)])} as the first step toward 400`);
chk("nothing recorded: the week stops growing", tot(n[k(2)]) <= 524 && tot(o[k(2)]) > 524, `${tot(o[k(2)])} to ${tot(n[k(2)])}`);
chk("long run grows without a watch", n[k(2)].ctx.single_run_max_min > o[k(2)].ctx.single_run_max_min, `${o[k(2)].ctx.single_run_max_min} to ${n[k(2)].ctx.single_run_max_min}, long ${o[k(2)].ctx.long_run_max_min} to ${n[k(2)].ctx.long_run_max_min}`);
chk("marathon week has no hard session", n[k(3)].ctx.hard_sessions_max === 0 && n[k(3)].prompt.includes("rule 26.4"), `${o[k(3)].ctx.hard_sessions_max} to ${n[k(3)].ctx.hard_sessions_max}`);
chk("the athlete's own dated words reach the planner, and only those", n[k(3)].prompt.includes("rule 26.5") && /rule 26\.5[^\n]*"From 9 to 14 January short easy runs only\."/.test(n[k(3)].prompt.replaceAll("\\\"", "\"")) && !/rule 26\.5[^\n]*stays easy/.test(n[k(3)].prompt) && !n[k(1)].prompt.includes("rule 26.5"));
chk("volume first: one hard session at most on the way back", n[k(1)].ctx.hard_sessions_max <= 1, `hard ${n[k(1)].ctx.hard_sessions_max}`);
chk("10 km on Wednesday: the last threshold day is before the week", n[k(4)].ctx.hard_sessions_max === 0 || n[k(4)].prompt.includes("2027-01-09"), `hard ${n[k(4)].ctx.hard_sessions_max}`);
chk("a target in 10 weeks sets the phase, not the earlier race", n[k(5)].ctx.phase !== "recovery" && n[k(5)].ctx.hard_sessions_max <= 1 && tot(n[k(5)]) <= 215, `${o[k(5)].ctx.phase} ${tot(o[k(5)])} to ${n[k(5)].ctx.phase} ${tot(n[k(5)])}, hard ${n[k(5)].ctx.hard_sessions_max}`);
console.log(bad ? `${bad} failed` : "8 of 8"); process.exit(bad ? 1 : 0);
