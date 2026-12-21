// Unit test of fn-pending/methods.ts: a method may lower a limit and never raise one, and an unfitting method falls back.
import { METHODS, applyMethod, methodAllowed } from "../../fn-pending/methods.ts";
let pass = 0, fail = 0; const ok = (n, c) => { c ? pass++ : (fail++, console.log("FAIL " + n)); };
const base = (o) => ({ phase: "build", hard_sessions_max: 2, intervals_allowed: true, notes: [], ...o });
const run = { race_distance: "marathon", years_training: "gt5", train_days: ["sat","sun","mon","tue","wed","thu"] };
const tri = { race_distance: "70.3", years_training: "gt5", train_days: ["sat","sun","mon","tue","wed"] };
ok("twelve methods", Object.keys(METHODS).length === 12);
for (const k of Object.keys(METHODS)) {
  const p = { ...(METHODS[k].sports === "tri" ? tri : run), training_method: k };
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
console.log(`${pass} of ${pass + fail} passed`); process.exit(fail ? 1 : 0);
