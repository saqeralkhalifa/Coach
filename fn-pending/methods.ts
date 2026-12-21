// _shared/methods.ts (21 December 2026, coach-preview, not deployed)
// The twelve published training methods an athlete may choose, approved by Dr. Saqer AlKhalifa on 21 December 2026
// (AI Coach doc "Training methods catalog draft"). Each method only shapes the week: it may lower a limit, never raise one,
// and every limit in "Limits for this week" and the checker in collect-plans still applies. Keep methodAllowed in step
// with the database function method_block_reason and methodWhy in coach.js.
export const METHODS: Record<string, { name: string; coach: string; sports: "run" | "tri" | "both"; note: string; tighten?: (ctx: any) => void }> = {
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
    tighten: (ctx: any) => {
      const late = ctx.phase === "peak" || ctx.phase === "taper" || ctx.phase === "race";
      ctx.hard_sessions_max = late ? Math.min(ctx.hard_sessions_max, 1) : 0;
      if (!late) ctx.intervals_allowed = false;
    }
  },
  galloway: {
    name: "Run Walk Run", coach: "Jeff Galloway", sports: "run",
    note: "Write every run as run and walk intervals from the start. Choose the ratio from the athlete's easy pace: slower than 7:30 per km, 30 seconds run and 30 seconds walk to 1 minute run and 1 minute walk; 6:15 to 7:30 per km, 2 minutes run and 1 minute walk; faster than 6:15 per km, 3 to 4 minutes run and 30 seconds walk. Put the ratio in each step label. Long runs build slowly and stay easy.",
    tighten: (ctx: any) => { ctx.hard_sessions_max = Math.min(ctx.hard_sessions_max, 1); ctx.intervals_allowed = false; }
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
  }
};

const M_RUN = ["3k", "5k", "10k", "15k", "half_marathon", "marathon", "ultra"];
const M_TRI = ["sprint", "olympic", "70.3", "ironman"];
export function methodAllowed(m: string, p: any): boolean {
  if (!METHODS[m]) return false;
  const d = p.race_distance, y = p.years_training, days = (p.train_days ?? []).length;
  if (!d) return false;
  if (["daniels", "lydiard", "galloway", "norwegian_dt"].includes(m) && !M_RUN.includes(d)) return false;
  if (["pfitzinger", "hansons"].includes(m) && !["half_marathon", "marathon"].includes(d)) return false;
  if (m === "canova" && d !== "marathon") return false;
  if (["friel", "trisutto", "norwegian_tri"].includes(m) && !M_TRI.includes(d)) return false;
  if (m === "norwegian_dt" && d === "ultra") return false;
  if (["norwegian_dt", "canova", "norwegian_tri"].includes(m) && !["3to5", "gt5"].includes(y)) return false;
  if (m === "hansons" && days < 5) return false;
  return true;
}

// Adds the method to the week. Called after every limit is set, so tighten() can only lower them.
export function applyMethod(p: any, ctx: any): string | null {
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
