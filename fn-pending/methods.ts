// _shared/methods.ts (21 December 2026, coach-preview, not deployed)
// The 29 published training methods an athlete may choose: twelve approved by Dr. Saqer AlKhalifa on 21 December 2026 at 08:57 Bahrain
// and seventeen more added at his instruction the same day at 09:30 ("add them all").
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
    tighten: (ctx: any) => { ctx.hard_sessions_max = 0; ctx.intervals_allowed = false; }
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
export function methodAllowed(m: string, p: any): boolean {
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
