// The return after a break rule, old planner against new, with made-up athletes. Usage: node test.mjs <old> <new>
import { makeDb } from "../friday-cycle/fakedb.mjs";
import { load, setNow } from "../friday-cycle/load.mjs";
const [OLD, NEW] = process.argv.slice(2), DAY = 864e5, NOW = "2027-01-08T07:00:00Z", T = "2027-01-08";
const add = (s, n) => new Date(Date.parse(s + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
const U = (i) => `00000000-0000-0000-0000-0000000000${String(i).padStart(2, "0")}`;
const base = { status: "active", paid_until: "2099-01-01", lang: "en", country: "Bahrain", has_hr: true, other_races: [], coach_notes: [], strength_pref: "none", recovery_pref: "standard", first_plan_approved: true, training_method: "am",
  birth_year: 1985, years_training: "3to5", weekly_hours: 6, race_distance: "marathon", race_date: "2027-04-25", train_days: ["Sat", "Sun", "Mon", "Tue", "Wed", "Fri"], swim_days: [], long_day: "Fri" };
// watch and done: days before today of the last record. want: percent of the usual limit in the new version.
const C = [
  { tag: "no watch, no Done, race 28 days ago", race: 28, want: 1, was: 0.5 },
  { tag: "no watch, no Done, race 12 days ago", race: 12, want: 1, was: 0.7 },
  { tag: "no watch, no race, nothing recorded", want: 1, was: 1 },
  { tag: "no watch, last Done 10 days ago, race 28 days ago", race: 28, done: 10, want: 0.7, was: 0.5 },
  { tag: "no watch, last Done 18 days ago", race: 28, done: 18, want: 0.5, was: 0.5 },
  { tag: "no watch, Done yesterday, race 28 days ago", race: 28, done: 1, want: 1, was: 0.5 },
  { tag: "watch, last workout yesterday", conn: 1, watch: 1, want: 1, was: 1 },
  { tag: "watch, last workout 10 days ago", conn: 1, watch: 10, want: 0.7, was: 0.7 },
  { tag: "watch, last workout 20 days ago", conn: 1, watch: 20, want: 0.5, was: 0.5 },
  { tag: "watch connected, nothing since a race 28 days ago", conn: 1, race: 28, want: 0.5, was: 0.5 },
  { tag: "watch, last workout 20 days ago, Done yesterday", conn: 1, watch: 20, done: 1, want: 1, was: 0.5 },
];
async function run(file) {
  const t = { profiles: [], plans: [], sessions: [], workouts: [], session_done: [], checkins: [], plan_batches: [], flags: [], admins: [], intervals_tokens: [], session_feedback: [], busy_blocks: [], fitness_results: [], clearances: [], ramadan_dates: [] };
  let pid = 1, sid = 1;
  C.forEach((c, i) => {
    const a = { ...base, user_id: U(i + 1), ...(c.race ? { last_race_date: add(T, -c.race), last_race_distance: "half_marathon" } : {}), intervals_connected_at: c.conn ? "2026-11-01T00:00:00Z" : null };
    t.profiles.push(a);
    for (let w = 0; w < 6; w++) { const ws = add("2026-11-20", 7 * w); t.plans.push({ id: pid, user_id: a.user_id, week_start: ws, status: "approved", is_recovery: false, is_taper: false, created_at: ws });
      for (let d = 0; d < 5; d++) { const day = add(ws, d); t.sessions.push({ id: sid, plan_id: pid, user_id: a.user_id, day, sport: "run", kind: "easy", intensity: "easy", minutes: 45, steps: [] });
        if (c.watch && day <= add(T, -c.watch)) t.workouts.push({ id: sid, user_id: a.user_id, started_at: day + "T03:00:00Z", sport: "run", duration_s: 2700, distance_m: 8000 }); sid++; }
      pid++; }
    if (c.watch) t.workouts.push({ id: 9000 + i, user_id: a.user_id, started_at: add(T, -c.watch) + "T03:00:00Z", sport: "run", duration_s: 2700, distance_m: 8000 });
    if (c.done) t.session_done.push({ id: i, user_id: a.user_id, session_id: 1, day: add(T, -c.done), source: "tap" });
  });
  globalThis.fetch = async () => new Response("{}", { status: 200 });
  setNow(NOW);
  const f = await load(file, makeDb(t)), o = await f("?dry=1"), list = o.dry ?? o.out ?? Object.values(o).find(Array.isArray);
  return C.map((c, i) => { const x = list.find((y) => y.user === U(i + 1).slice(0, 8) && !y.__u) && list[i]; return x.ctx; });
}
const pct = (x) => { const n = x.notes.find((y) => y.startsWith("Return after a break")); return n ? Number(/at (\d+)%/.exec(n)[1]) / 100 : 1; };
const o = await run(OLD), n = await run(NEW); let bad = 0;
C.forEach((c, i) => { const a = pct(o[i]), b = pct(n[i]), okNew = b === c.want, okOld = a === c.was, full = o[i].caps_minutes.run / a;
  const cap = Math.abs(n[i].caps_minutes.run - full * b) <= 2; if (!okNew || !okOld || !cap) bad++;
  console.log(`${okNew && okOld && cap ? "PASS" : "FAIL"} ${c.tag}: old ${a * 100}% ${o[i].caps_minutes.run} min hard ${o[i].hard_sessions_max}, new ${b * 100}% ${n[i].caps_minutes.run} min hard ${n[i].hard_sessions_max}`); });
console.log(`${C.length - bad} of ${C.length}`); process.exit(bad ? 1 : 0);
