// Unit test of fn-pending/methods.ts: a method may lower a limit and never raise one, and an unfitting method falls back.
import { METHODS, applyMethod, methodAllowed } from "../../fn-pending/methods.ts";
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : (fail++, console.log("FAIL " + n)); };
const base = (o) => ({ phase: "build", hard_sessions_max: 2, intervals_allowed: true, notes: [], ...o });
const run = { race_distance: "marathon", years_training: "gt5", train_days: ["sat","sun","mon","tue","wed","thu"] };
const tri = { race_distance: "70.3", years_training: "gt5", train_days: ["sat","sun","mon","tue","wed"], has_power: true };
const special = { koop: { race_distance: "ultra" }, c25k: { race_distance: "5k", years_training: "lt1" } };
ok("29 methods", Object.keys(METHODS).length === 29);
for (const k of Object.keys(METHODS)) {
  const p = { ...(METHODS[k].sports === "tri" ? tri : run), ...(special[k] || {}), training_method: k };
  ok(`${k} fits its test athlete`, methodAllowed(k, p));
  for (const start of [{ hard_sessions_max: 0, intervals_allowed: false }, { hard_sessions_max: 1, intervals_allowed: true }, { hard_sessions_max: 2, intervals_allowed: true }]) {
    for (const phase of ["base", "build", "peak", "taper", "recovery"]) {
      const ctx = base({ ...start, phase });
      applyMethod(p, ctx);
      ok(`${k} ${phase} never raises hard sessions`, ctx.hard_sessions_max <= start.hard_sessions_max);
      ok(`${k} ${phase} never re-allows intervals`, start.intervals_allowed || !ctx.intervals_allowed);
    }
  }
  const ctx = base({}); applyMethod(p, ctx);
  const note = ctx.notes.join(" ");
  ok(`${k} note names the coach and says not endorsed`, note.includes(METHODS[k].coach) && note.includes("not endorsed"));
  ok(`${k} note says the limits win`, note.includes("follow the limit"));
  ok(`${k} note has no dash punctuation`, !/[\u2013\u2014]/.test(note));
}
{ const ctx = base({}); applyMethod({ ...run, race_distance: "70.3", training_method: "canova" }, ctx); ok("unfitting method falls back with a note", !ctx.method && ctx.notes[0].includes("follows the Arabian Method")); }
{ const ctx = base({}); applyMethod({ ...run, training_method: "am" }, ctx); ok("Arabian Method adds nothing", ctx.notes.length === 0 && ctx.hard_sessions_max === 2); }
{ const ctx = base({ phase: "build" }); applyMethod({ ...run, training_method: "maf" }, ctx); ok("MAF in build has no hard session", ctx.hard_sessions_max === 0 && !ctx.intervals_allowed); }
{ const ctx = base({ phase: "peak" }); applyMethod({ ...run, training_method: "maf" }, ctx); ok("MAF in peak allows one hard session", ctx.hard_sessions_max === 1); }
ok("Hansons needs five days", !methodAllowed("hansons", { ...run, train_days: ["sat","sun","mon","tue"] }));
ok("Norwegian triathlon needs three years", !methodAllowed("norwegian_tri", { ...tri, years_training: "1to2" }));
ok("Power meter method needs a power meter", !methodAllowed("power_meter", { ...tri, has_power: false }));
ok("Koop is for an ultramarathon only", !methodAllowed("koop", run));
ok("Couch to 5K is for a 3 or 5 km race", !methodAllowed("c25k", { ...run, years_training: "lt1" }));
ok("Couch to 5K is for newer runners", !methodAllowed("c25k", { ...run, race_distance: "5k" }));
ok("Time-Crunched is not for a full Ironman", !methodAllowed("time_crunched", { ...tri, race_distance: "ironman" }));
ok("Be Iron Fit needs a 70.3 or Ironman", !methodAllowed("iron_fit", { ...tri, race_distance: "olympic" }));
ok("Uphill Athlete is not for a 10 km", !methodAllowed("uphill", { ...run, race_distance: "10k" }));
ok("A running method is not open to a triathlete", !methodAllowed("first", tri));
{ const ctx = base({}); applyMethod({ ...run, race_distance: "5k", years_training: "lt1", training_method: "c25k" }, ctx); ok("Couch to 5K has no hard session", ctx.hard_sessions_max === 0 && !ctx.intervals_allowed); }
console.log(`${pass} of ${pass + fail} passed`); process.exit(fail ? 1 : 0);
