// Build in progress 26 Nov 2026 until the last step is done (planned 25 Feb 2027): change this function only from the Training project
// (claude/arabian-method-coaching-spec.md, claude/ai-coach-build-log.md).
// plan-preview version 1, 17 December 2026, step T2: a first week for a visitor of the landing page who has no account.
//   POST { distance, date, days, hours, lang } returns one week built in code from the first week rules of starter-plans (minutes from the hours
//   given, the 30 percent and time caps on runs, at most one harder session, no intervals while the years of training are not known) and checked by the same
//   checker that collect-plans runs on every plan. No AI call. It opens no database connection and writes no log of what it received.
//   Each visitor may ask 20 times in ten minutes. The count is kept only in the memory of the running function, by address, and is gone when
//   the function stops, so nothing about the visitor is stored.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200, h: Record<string, string> = {}) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store", ...h } });
// The checker of collect-plans version 9, copied as it stands (17 December 2026), with its rules record.
var V=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];function D(n){return new Date(n+"T00:00:00Z")}function Z(n){return n.toISOString().slice(0,10)}function A(n,t){return Z(new Date(D(n).getTime()+t*864e5))}function G(n,t){return Math.round((D(t).getTime()-D(n).getTime())/864e5)}function q(n){return V[D(n).getUTCDay()]}function E(n){return n.length?n.reduce((t,r)=>t+r,0)/n.length:null}function I(n,t,r){let s={pause:null,flag:null,downgradeHardUntil:null,reasons:[]},a=new Map;for(let i of r){let m=a.get(i.day);a.set(i.day,{...m,...Object.fromEntries(Object.entries(i).filter(([,e])=>e!=null))})}let _=i=>Array.from({length:i},(m,e)=>a.get(A(t,-e))).filter(Boolean),o=_(1)[0];if(o?.warning_symptom?s.pause="warning_symptom":o?.pain?s.pause="pain":(o?.ill||o?.fever)&&(s.pause="illness"),s.pause)return s.reasons.push(s.pause),s;let g=(i,m)=>{let e=A(t,Math.max(0,Math.ceil(i/24)-1));(!s.downgradeHardUntil||e>s.downgradeHardUntil)&&(s.downgradeHardUntil=e),s.reasons.push(m)},b=_(3).map(i=>i.sleep_hours).filter(i=>typeof i=="number"),u=_(30).map(i=>i.sleep_hours).filter(i=>typeof i=="number"),c=b.length===3?E(b):null;if(c!==null){if(c<n.sleep.three_night_avg_hours_min)g(n.sleep.action_hours,"sleep_floor");else if(u.length>=n.sleep.personal_baseline_min_days){let i=E(u);c<i-n.sleep.below_personal_30d_avg_hours&&g(n.sleep.action_hours,"sleep_personal")}}let p=_(1)[0]?.sleep_hours;typeof p=="number"&&p<n.sleep.single_night_hours_min&&g(24,"sleep_single_night");let d=n.safety.resting_hr_window_days,S=n.safety.resting_hr_baseline_days,w=_(d).map(i=>i.resting_hr).filter(i=>typeof i=="number"),x=Array.from({length:S},(i,m)=>a.get(A(t,-(m+d)))).map(i=>i?.resting_hr).filter(i=>typeof i=="number");return w.length===d&&x.length>=Math.floor(S/2)&&E(w)-E(x)>=n.safety.resting_hr_rise_bpm&&(_(d).some(m=>m.feel==="very_tired"||m.ill)?(s.pause="resting_hr_with_fatigue",s.reasons.push(s.pause)):g(24,"resting_hr_rise")),s}function Q(n,t){return t.pause?n.map(r=>({...r,sport:"rest",kind:"rest",intensity:"rest",minutes:0,steps:[],downgraded_reason:t.pause})):t.downgradeHardUntil?n.map(r=>r.day<=t.downgradeHardUntil&&(r.intensity==="hard"||r.intensity==="moderate")?C(r,t.reasons.join(",")):r):n}function C(n,t){return{...n,intensity:"easy",kind:n.sport==="run"||n.sport==="bike"||n.sport==="swim"?"easy":n.kind,title_en:`Easy ${n.sport==="run"?"run":n.sport==="bike"?"ride":n.sport==="swim"?"swim":"session"}`,title_ar:n.sport==="run"?"\u062C\u0631\u064A \u0633\u0647\u0644":n.sport==="bike"?"\u062F\u0631\u0627\u062C\u0629 \u0628\u0625\u064A\u0642\u0627\u0639 \u0633\u0647\u0644":n.sport==="swim"?"\u0633\u0628\u0627\u062D\u0629 \u0633\u0647\u0644\u0629":"\u062D\u0635\u0629 \u0633\u0647\u0644\u0629",steps:[{min:n.minutes,zone:2,label_en:"Easy, conversational effort",label_ar:"\u062C\u0647\u062F \u0633\u0647\u0644 \u064A\u0633\u0645\u062D \u0628\u0627\u0644\u0643\u0644\u0627\u0645"}],downgraded_reason:t}}var X=n=>{let t={low:0,threshold:0,high:0},r=n.steps?.length?n.steps:[{min:n.minutes,zone:n.intensity==="hard"?4:n.intensity==="moderate"?3:2}];for(let s of r){let a=s.min*(s.repeat||1);s.zone<=2?t.low+=a:s.zone===3?t.threshold+=a:t.high+=a}return t},N=n=>n.intensity==="hard"||n.intensity==="moderate"&&["threshold","tempo","interval","repetition"].includes(n.kind),R=(n,t)=>{if(n.sport===t)return n.minutes;if(n.sport==="brick"){let r=n.steps.filter(s=>s.label_en.toLowerCase().startsWith(t)).reduce((s,a)=>s+a.min*(a.repeat||1),0);return r||(t==="bike"?n.minutes*.75:t==="run"?n.minutes*.25:0)}return 0};function j(n,t){let r=Math.max(0,Math.floor(n.minutes*t)),s=n.steps.map(a=>({...a,min:Math.max(1,Math.floor(a.min*t))}));return{...n,minutes:r,steps:s,distance_km:n.distance_km?Math.round(n.distance_km*t*10)/10:n.distance_km}}function L(n,t,r,s,a){let _=[],o=s.sessions.map(e=>({...e,steps:e.steps||[]})),g=A(t.week_start,6),b=o.filter(e=>e.day<t.week_start||e.day>g||(t.blocked_days||[]).includes(e.day));b.length&&(_.push({code:"outside_week",message:`${b.length} session(s) outside the week were removed.`,fixed:!0}),o=o.filter(e=>!b.includes(e)));for(let e of o)e.sport!=="rest"&&!r.train_days.includes(q(e.day))&&(_.push({code:"unavailable_day",message:`${e.day} is not a training day for this athlete.`,fixed:!0,day:e.day}),e.sport="rest",e.kind="rest",e.intensity="rest",e.minutes=0,e.steps=[],e.title_en="Rest",e.title_ar="\u0631\u0627\u062D\u0629"),e.sport==="swim"&&r.swim_days.length&&!r.swim_days.includes(q(e.day))&&_.push({code:"swim_day",message:`Swim on ${e.day} is not on a preferred swim day.`,fixed:!1,day:e.day});if(!t.intervals_allowed)for(let e of o)["interval","repetition"].includes(e.kind)&&(_.push({code:"no_intervals_new_athlete",message:`Interval session on ${e.day} replaced; athlete is in the first weeks with under one year of training.`,fixed:!0,day:e.day}),Object.assign(e,C(e,"new_athlete")));for(let e of o.filter(l=>l.sport==="run")){let l=e.kind==="long"?t.long_run_max_min:t.single_run_max_min;e.minutes>l&&(_.push({code:e.kind==="long"?"long_run_cap":"single_run_cap",message:`Run on ${e.day} cut from ${e.minutes} to ${l} minutes.`,fixed:!0,day:e.day}),Object.assign(e,j(e,l/e.minutes)))}for(let e of["run","bike","swim"]){let l=o.reduce((f,v)=>f+R(v,e),0),y=t.caps_minutes[e];if(l>y+1){_.push({code:`weekly_cap_${e}`,message:`${e} total ${Math.round(l)} min exceeds the cap of ${y} min; trimmed.`,fixed:!0});let f=l-y,v=o.filter(h=>h.sport===e||h.sport==="brick").sort((h,k)=>(h.intensity==="easy"?0:1)-(k.intensity==="easy"?0:1)||k.minutes-h.minutes);for(let h of v){if(f<=0)break;let k=R(h,e),$=Math.min(f,k*.5);$<=0||(Object.assign(h,j(h,(h.minutes-$)/h.minutes)),f-=$)}if(f>1)for(let h of v.filter(k=>k.intensity==="easy").sort((k,$)=>k.minutes-$.minutes)){if(f<=0)break;f-=R(h,e),Object.assign(h,{sport:"rest",kind:"rest",intensity:"rest",minutes:0,steps:[],title_en:"Rest",title_ar:"\u0631\u0627\u062D\u0629"})}}}let u=o.filter(N).sort((e,l)=>e.day.localeCompare(l.day));if(u.length>t.hard_sessions_max)for(let e of u.slice(t.hard_sessions_max))_.push({code:"hard_count",message:`Hard session on ${e.day} made easy; the week allows ${t.hard_sessions_max}.`,fixed:!0,day:e.day}),Object.assign(e,C(e,"hard_count"));let c=o.filter(N).sort((e,l)=>e.day.localeCompare(l.day));for(let e=1;e<c.length;e++){let l=G(c[e-1].day,c[e].day)*24;l<t.hours_between_hard&&(_.push({code:"hard_spacing",message:`Hard sessions on ${c[e-1].day} and ${c[e].day} are ${l} h apart; the second made easy.`,fixed:!0,day:c[e].day}),Object.assign(c[e],C(c[e],"hard_spacing")))}let p=o.reduce((e,l)=>{let y=X(l);return{low:e.low+y.low,threshold:e.threshold+y.threshold,high:e.high+y.high}},{low:0,threshold:0,high:0}),d=p.low+p.threshold+p.high;d>0&&(p.low/d<n.intensity.low_share_min&&_.push({code:"low_share",message:`Only ${Math.round(p.low/d*100)}% of time is low intensity; the minimum is ${n.intensity.low_share_min*100}%.`,fixed:!1}),p.threshold/d>n.intensity.threshold_share_max&&_.push({code:"threshold_share",message:`Threshold time is ${Math.round(p.threshold/d*100)}%; the maximum is ${n.intensity.threshold_share_max*100}%.`,fixed:!1}));let S=o.reduce((e,l)=>e+R(l,"run"),0),w={threshold:n.intensity.run_session_caps.threshold_share_of_weekly_distance,interval:n.intensity.run_session_caps.interval_share_of_weekly_distance,repetition:n.intensity.run_session_caps.repetition_share_of_weekly_distance};for(let e of o.filter(l=>l.sport==="run"&&w[l.kind]!==void 0)){let l=e.steps.filter(f=>f.zone>=3).reduce((f,v)=>f+v.min*(v.repeat||1),0),y=Math.max(w[e.kind]*S,e.kind==="threshold"?20:6);l>y+.5&&_.push({code:`run_${e.kind}_cap`,message:`${e.kind} work on ${e.day} is ${l} min; the cap is about ${Math.round(y)} min.`,fixed:!1,day:e.day})}let x=o.filter(e=>e.sport!=="rest"&&e.minutes>0);7-new Set(x.map(e=>e.day)).size<n.feasibility.rest_days_min&&_.push({code:"rest_day",message:"The week has no full rest day.",fixed:!1}),a&&(o=Q(o,a));let __ms=n.progression.min_session_minutes??{run:20,bike:30,swim:20},__rest=q=>{q.sport="rest";q.kind="rest";q.intensity="rest";q.minutes=0;q.steps=[];q.title_en="Rest";q.title_ar="راحة"};for(let __sp of["run","bike","swim"]){let __sh=o.filter(q=>q.sport===__sp&&q.minutes>0&&q.minutes<__ms[__sp]);if(!__sh.length)continue;let __all=o.filter(q=>q.sport===__sp&&q.minutes>0);if(__all.length===__sh.length){let __k=__sh.reduce((a2,b2)=>b2.minutes>a2.minutes?b2:a2);Object.assign(__k,j(__k,__ms[__sp]/__k.minutes));for(let q of __sh)q!==__k&&__rest(q)}else for(let q of __sh)__rest(q);_.push({code:"min_session",message:`${__sh.length} ${__sp} session(s) under ${__ms[__sp]} min were removed or lengthened.`,fixed:!0})}let m=_.some(e=>!e.fixed);return{plan:{...s,sessions:o},violations:_,needsReview:m}}
var F={version:"draft-2",status:"decisions made 2026-11-02; heat limits and source checks outstanding",progression:{start_weeks_at_baseline:2,baseline_window_weeks:4,weekly_increase_max:{run:.1,bike:.15,swim:.15},single_run_max_vs_longest_30d:1.1,long_run_share_max:{under_64km_week:.3,"64km_week_or_more":.25},long_run_minutes_max:{marathon_or_ironman:180,other:150}},intensity:{low_share_min:.75,low_share_target:.8,threshold_share_max:.4,hard_sessions_max:2,third_hard_session_requires:{years_training_over:5,weekly_hours_min:8,age_under:50},hours_between_hard:{under_50:48,"50_and_over":72},run_session_caps:{threshold_share_of_weekly_distance:.1,interval_share_of_weekly_distance:.08,interval_km_max:10,repetition_share_of_weekly_distance:.05,repetition_km_max:8},no_intervals_first_weeks_if_under_1_year:4},recovery:{load_weeks_before_recovery:{under_50:3,"50_and_over":2},recovery_volume_share:[.5,.6],recovery_hard_sessions_max:1},taper:{days:{short:[7,10],half:[10,14],long:[14,21]},volume_cut_from_peak:[.41,.6],frequency_cut_max:.2,keep_intensity:!0},sleep:{three_night_avg_hours_min:6,below_personal_30d_avg_hours:1,personal_baseline_min_days:30,single_night_hours_min:5,action_hours:48},safety:{pause_on:["pain","chest_pain","fainting","dizziness","palpitations","unusual_breathlessness","illness"],illness_return_first_week_load_max:.5,resting_hr_rise_bpm:7,resting_hr_window_days:3,resting_hr_baseline_days:30},heat:{acclimatization_days:[10,14],wbgt_limits:"not yet set"},feasibility:{min_weeks:{"5k":8,"10k":8,sprint:8,olympic:12,half_marathon:12,"70.3":16,marathon:16,ironman:24},rest_days_min:1,training_days_min:3},excluded:["acwr"]};
// End of the copy.
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const plus = (s: string, n: number) => new Date(Date.parse(s + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const gap = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
const dowOf = (s: string) => DOW[new Date(s + "T00:00:00Z").getUTCDay()];
const bahrainToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bahrain", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const RULES_VERSION = "2026-12-10-t1fix"; // the first week rules this preview follows
const DISTANCES = ["5k", "10k", "half_marathon", "marathon", "sprint", "olympic", "70.3", "ironman"];
const TRI = ["sprint", "olympic", "70.3", "ironman"];
const HOURS: Record<string, number> = { lt3: 2.5, "3to5": 4, "5to8": 6.5, gt8: 9 };
const MIN_WEEKS: Record<string, number> = { "5k": 8, "10k": 8, sprint: 8, olympic: 12, half_marathon: 12, "70.3": 16, marathon: 16, ironman: 24 };
const TAPER: Record<string, number> = { "5k": 10, "10k": 10, sprint: 10, olympic: 10, half_marathon: 14, "70.3": 14, marathon: 21, ironman: 21 };
const five = (x: number) => Math.floor(x / 5) * 5;
type S = { day: string; sport: string; kind: string; intensity: string; title_en: string; title_ar: string; minutes: number; steps: any[]; purpose_en: string; purpose_ar: string };

// Fuel guidance for sessions over 90 minutes, the same amounts the plan writer is given.
function fuel(min: number) {
  if (min <= 90) return ["", ""];
  if (min <= 120) return [" Take up to 30 g of carbohydrate an hour and drink to thirst.", " تناول حتى ٣٠ غراما من الكربوهيدرات في الساعة، واشرب بحسب العطش."];
  if (min <= 150) return [" Take up to 60 g of carbohydrate an hour, in amounts you have practiced, and drink to thirst.", " تناول حتى ٦٠ غراما من الكربوهيدرات في الساعة بكميات جربتها من قبل، واشرب بحسب العطش."];
  return [" Take up to 90 g of carbohydrate an hour from mixed glucose and fructose, only in amounts you have practiced, and drink to thirst.", " تناول حتى ٩٠ غراما من الكربوهيدرات في الساعة من مزيج الغلوكوز والفركتوز، بكميات جربتها من قبل فقط، واشرب بحسب العطش."];
}
const easyStep = (min: number, lab = "") => [{ min, zone: 2, label_en: `${lab}easy, conversational effort`, label_ar: "جهد سهل يسمح بالكلام" }];
const arMin = (n: number) => ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"].reduce((s, c, i) => s.replaceAll(String(i), c), String(n));
function easyRun(min: number, n: number): Omit<S, "day"> {
  const p = [["An easy run at a pace where you can talk builds the aerobic base the rest of the plan stands on.", "جري سهل بإيقاع تستطيع معه الكلام، وهو يبني القاعدة الهوائية التي تقوم عليها بقية الخطة."],
    ["An easy run keeps your legs used to running and leaves you fresh for the next session.", "جري سهل يبقي ساقيك معتادتين على الجري ويتركك مرتاحا للحصة التالية."]][n % 2];
  return { sport: "run", kind: "easy", intensity: "easy", title_en: "Easy run", title_ar: "جري سهل", minutes: min, steps: easyStep(min), purpose_en: p[0], purpose_ar: p[1] };
}
function longRun(min: number): Omit<S, "day"> {
  const f = fuel(min);
  return { sport: "run", kind: "long", intensity: "easy", title_en: "Long run", title_ar: "جري طويل", minutes: min, steps: easyStep(min), purpose_en: "The longest run of the week, at an easy effort, builds the endurance your race needs." + f[0], purpose_ar: "أطول جري في الأسبوع بجهد سهل، وهو يبني التحمل الذي يحتاجه سباقك." + f[1] };
}
function threshold(sport: "run" | "bike", min: number, work: number): Omit<S, "day"> {
  // Blocks of comfortably hard work with easy minutes between them, inside an easy session. The work stays at 24 minutes or less, because
  // the visitor's experience is not known.
  const opts = sport === "run" ? [[3, 10], [4, 7], [3, 8], [4, 6], [3, 6], [3, 5], [3, 4]] : [[2, 20], [2, 15], [3, 10], [3, 8], [3, 6], [2, 6]];
  const [reps, len] = opts.find(([r, l]) => r * l <= work && r * l + (r - 1) * 2 + 15 <= min) ?? [2, 4];
  const rest = min - reps * len - (reps - 1) * 2, warm = Math.ceil(rest * 0.6), cool = rest - warm;
  const steps = [{ min: warm, zone: 2, label_en: "warm up, easy", label_ar: "إحماء سهل" }, { min: len, zone: 3, repeat: reps, label_en: "comfortably hard, a few words at a time", label_ar: "جهد شاق بشكل مريح، بضع كلمات في كل مرة" }, { min: (reps - 1) * 2, zone: 1, label_en: "easy between blocks, in total", label_ar: "سهل بين الفترات، في المجموع" }, { min: cool, zone: 1, label_en: "cool down, easy", label_ar: "تهدئة سهلة" }];
  const blocks = reps === 2 ? ["Two", "فترتان"] : reps === 3 ? ["Three", "ثلاث فترات"] : ["Four", "أربع فترات"];
  const lenAr = len <= 10 ? `${arMin(len)} دقائق` : `${arMin(len)} دقيقة`;
  return { sport, kind: "threshold", intensity: "hard", title_en: `${sport === "run" ? "Threshold run" : "Threshold ride"}`, title_ar: sport === "run" ? "جري عند العتبة" : "دراجة عند العتبة", minutes: min, steps,
    purpose_en: `${blocks[0]} blocks of ${len} minutes at a comfortably hard effort raise the pace you can hold. This is the one harder session of the week.`,
    purpose_ar: `${blocks[1]} من ${lenAr} بجهد شاق بشكل مريح ${reps === 2 ? "ترفعان" : "ترفع"} السرعة التي تستطيع الحفاظ عليها. وهذه هي الحصة الشاقة الوحيدة في الأسبوع.` };
}
function ride(min: number, long: boolean): Omit<S, "day"> {
  const f = fuel(min);
  return { sport: "bike", kind: long ? "long" : "easy", intensity: "easy", title_en: long ? "Long ride" : "Easy ride", title_ar: long ? "دراجة طويلة" : "دراجة بإيقاع سهل", minutes: min, steps: easyStep(min), purpose_en: (long ? "The longest ride of the week, at an easy effort, builds endurance with little strain on your legs." : "An easy ride adds aerobic time without the impact of running.") + f[0], purpose_ar: (long ? "أطول حصة دراجة في الأسبوع بجهد سهل، وهي تبني التحمل دون إجهاد كبير لساقيك." : "دراجة بجهد سهل تضيف وقتا هوائيا دون صدمات الجري.") + f[1] };
}
function swim(min: number, n: number): Omit<S, "day"> {
  const p = n % 2 ? ["Relaxed swimming at an easy effort builds time in the water.", "سباحة مريحة بجهد سهل تزيد وقتك في الماء."] : ["Easy lengths with attention to breathing and body position, because technique is the quickest gain in the water.", "أشواط سهلة مع الانتباه إلى التنفس ووضعية الجسم، لأن التقنية أسرع ما يتحسن في الماء."];
  return { sport: "swim", kind: n % 2 ? "easy" : "technique", intensity: "easy", title_en: n % 2 ? "Easy swim" : "Technique swim", title_ar: n % 2 ? "سباحة سهلة" : "سباحة للتقنية", minutes: min, steps: easyStep(min), purpose_en: p[0], purpose_ar: p[1] };
}
// The k days, the long day among them, that leave the most space between sessions.
function spread(days: string[], k: number, must: string) {
  if (k >= days.length) return days;
  let best: string[] = [], score = -1;
  for (let m = 1; m < 1 << days.length; m++) {
    const set = days.filter((_, i) => m >> i & 1);
    if (set.length !== k || !set.includes(must)) continue;
    const gs = set.slice(1).map((x, i) => gap(set[i], x)), sc = (gs.length ? Math.min(...gs) : 7) * 100 - gs.reduce((a, g) => a + g * g, 0) + (gs.length ? gap(set[0], set[set.length - 1]) : 0);
    if (sc > score || score === -1) { score = sc; best = set; }
  }
  return best;
}
const far = (pool: string[], from: string[]) => [...pool].sort((a, b) => Math.min(...from.map((x) => Math.abs(gap(x, b)))) - Math.min(...from.map((x) => Math.abs(gap(x, a)))) || a.localeCompare(b));

export function buildWeek(dist: string, date: string | null, days: string[], hoursKey: string, start: string, weekend: string[]) {
  const end = plus(start, 6), all = Array.from({ length: 7 }, (_, i) => plus(start, i)), hours = HOURS[hoursKey], tri = TRI.includes(dist);
  const toRace = date ? gap(start, date) : null, taper = toRace !== null && toRace <= TAPER[dist], raceIn = toRace !== null && toRace <= 6;
  const split = tri ? { run: 0.3, bike: 0.5, swim: 0.2 } : { run: 1, bike: 0, swim: 0 };
  const cut = raceIn ? 0.25 : taper ? 0.5 : 1; // a race this close: half the minutes and nothing hard (the taper cut is 41 to 60 percent), and a quarter in race week
  const caps = { run: Math.round(hours * 60 * split.run * cut), bike: Math.round(hours * 60 * split.bike * cut), swim: Math.round(hours * 60 * split.swim * cut) };
  const single = Math.round(Math.max(30, caps.run * 0.3)), longMax = Math.min(single, dist === "marathon" || dist === "ironman" ? 180 : 150);
  const ctx = { week_start: start, week_index: 1, weeks_to_race: toRace === null ? null : Math.ceil(toRace / 7), days_to_race: toRace, phase: "base", is_recovery: false, is_taper: taper, caps_minutes: caps, single_run_max_min: single, long_run_max_min: longMax, hard_sessions_max: taper ? 0 : 1, hours_between_hard: 48, intervals_allowed: false, blocked_days: [] as string[] };
  let free = all.filter((x) => days.includes(dowOf(x)) && (!raceIn || gap(x, date!) >= 2));
  const out: S[] = [], put = (day: string, s: Omit<S, "day">) => out.push({ day, ...s });
  if (free.length) {
    // The long session goes on a weekend day the visitor can train, and one full day of rest always stays.
    const longDay = free.find((x) => weekend.includes(dowOf(x))) ?? free[free.length - 1];
    if (free.length === 7) free = spread(free, 6, longDay);
    if (!tri) {
      const runs = Math.min(free.length, ({ lt3: 3, "3to5": 4, "5to8": 5, gt8: 6 } as any)[hoursKey], Math.max(1, Math.floor(caps.run / 25)));
      const use = spread(free, runs, longDay), others = far(use.filter((x) => x !== longDay), [longDay]);
      const longMin = Math.max(20, five(longMax));
      let left = caps.run - longMin;
      put(longDay, raceIn ? easyRun(longMin, 1) : longRun(longMin));
      const hard = !taper && others.length > 0 ? others[0] : null, each = Math.max(20, Math.min(75, five(longMin * 0.8), five(left / Math.max(1, others.length))));
      others.forEach((x, i) => {
        if (left < 20) return;
        const m = Math.min(each, five(left)); left -= m;
        put(x, x === hard && m >= 30 ? threshold("run", m, Math.min(24, Math.max(12, Math.floor((longMin + each * others.length) * 0.1)))) : easyRun(m, i));
      });
    } else {
      const longRide = Math.max(30, five(Math.min(180, caps.bike >= 75 ? caps.bike * 0.6 : caps.bike)));
      const ride2 = five(Math.min(90, caps.bike - longRide)), runN = caps.run < 20 ? 0 : Math.max(1, Math.min(3, Math.floor(caps.run / 30))), swimN = Math.min(2, Math.floor(caps.swim / 20));
      const runM = Math.max(20, Math.min(five(single), five(caps.run / Math.max(1, runN)))), swimM = Math.max(20, Math.min(60, five(caps.swim / Math.max(1, swimN))));
      put(longDay, ride(longRide, !raceIn));
      const others = far(free.filter((x) => x !== longDay), [longDay]);
      if (others.length) {
        const hard = ride2 >= 30 && others.length >= 2 ? others[0] : null;
        if (hard) put(hard, taper ? ride(ride2, false) : threshold("bike", ride2, Math.min(24, Math.max(12, Math.floor(ride2 * 0.5)))));
        // Runs first, then swims, each on the emptiest day, never two of one sport on a day and at most two sessions a day.
        const load = (x: string) => out.filter((s) => s.day === x).length, has = (x: string, sp: string) => out.some((s) => s.day === x && s.sport === sp);
        const place = (sp: string, mk: () => Omit<S, "day">) => {
          const c = others.filter((x) => load(x) < 2 && !has(x, sp) && !(x === hard && sp === "run")).sort((a, b) => load(a) - load(b) || Number(out.some((s) => s.sport === sp && Math.abs(gap(s.day, a)) === 1)) - Number(out.some((s) => s.sport === sp && Math.abs(gap(s.day, b)) === 1)) || a.localeCompare(b));
          if (c.length) put(c[0], mk());
        };
        const order = ["run", "swim", "run", "swim", "run"]; let r = 0, w = 0;
        for (const sp of order) {
          if (sp === "run" && r < runN) { const i = r++; place("run", () => easyRun(runM, i)); }
          if (sp === "swim" && w < swimN) { const i = w++; place("swim", () => swim(swimM, i)); }
        }
      }
    }
  }
  const checked = L(F, ctx, { train_days: days, swim_days: [] }, { week_start: start, sessions: out }, undefined);
  let list: S[] = checked.plan.sessions.filter((s: S) => s.sport !== "rest" && s.minutes > 0);
  // A harder session the checker does not clear becomes an easy one; the check then runs once more.
  let open = checked.violations.filter((v: any) => !v.fixed);
  if (open.length) {
    list = L(F, { ...ctx, hard_sessions_max: 0 }, { train_days: days, swim_days: [] }, { week_start: start, sessions: list }, undefined).plan.sessions.filter((s: S) => s.sport !== "rest" && s.minutes > 0);
    open = [];
  }
  list.sort((a, b) => a.day.localeCompare(b.day));
  const order: any[] = all.map((day) => raceIn && day === date ? { day, race: true, sessions: [] } : { day, race: false, sessions: list.filter((s) => s.day === day).map(({ day: _d, steps: _s, ...s }) => s) });
  const weeks = toRace === null ? null : Math.ceil(toRace / 7), notes: { en: string; ar: string }[] = [];
  if (raceIn) notes.push({ en: "Your race falls inside this week, so it stays short and easy to keep you fresh.", ar: "يقع سباقك ضمن هذا الأسبوع، لذلك يبقى قصيرا وسهلا لتصل إلى السباق مرتاحا." });
  else if (taper) notes.push({ en: "Your race is close, so this week has half the usual time and no harder session, to keep you fresh.", ar: "سباقك قريب، لذلك يضم هذا الأسبوع نصف الوقت المعتاد دون حصة شاقة، لتصل إليه مرتاحا." });
  else if (weeks !== null && weeks < MIN_WEEKS[dist]) notes.push({ en: `Your race is ${weeks} weeks away, and the rules ask for at least ${MIN_WEEKS[dist]} weeks for this distance, so your plan would aim to bring you to the finish safely.`, ar: `${weeks <= 10 ? `بقيت ${arMin(weeks)} أسابيع` : `بقي ${arMin(weeks)} أسبوعا`} على سباقك، وتطلب القواعد ${arMin(MIN_WEEKS[dist])} ${MIN_WEEKS[dist] <= 10 ? "أسابيع" : "أسبوعا"} على الأقل لهذه المسافة، لذلك تهدف خطتك إلى إيصالك إلى خط النهاية بسلامة.` });
  return { start, week: order, notes, rules_version: RULES_VERSION, _check: { violations: checked.violations, caps, ctx } };
}

// The visitor limit, in memory only.
const SEEN = new Map<string, number[]>(), WINDOW = 10 * 60e3, LIMIT = 20;
function allowed(who: string) {
  const now = Date.now();
  if (SEEN.size > 5000) for (const [k, v] of SEEN) if (v[v.length - 1] < now - WINDOW) SEEN.delete(k);
  const l = (SEEN.get(who) ?? []).filter((x) => x > now - WINDOW);
  if (l.length >= LIMIT) { SEEN.set(who, l); return Math.ceil((l[0] + WINDOW - now) / 1000); }
  l.push(now); SEEN.set(who, l);
  return 0;
}
if (typeof Deno !== "undefined") Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const wait = allowed((req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown");
  if (wait) return json({ error: "limit", retry_after: wait }, 429, { "Retry-After": String(wait) });
  let b: any;
  try { const raw = await req.text(); if (raw.length > 1000) throw 0; b = JSON.parse(raw); } catch { return json({ error: "input" }, 400); }
  const t = bahrainToday(), start = plus(t, 1);
  const days = Array.isArray(b?.days) ? [...new Set(b.days.filter((x: any) => DOW.includes(x)))] as string[] : [];
  const date = typeof b?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date) && !Number.isNaN(Date.parse(b.date + "T00:00:00Z")) && plus(b.date, 0) === b.date ? b.date : null;
  if (!DISTANCES.includes(b?.distance) || !Object.hasOwn(HOURS, String(b?.hours)) || days.length < 3) return json({ error: "input" }, 400);
  if (b?.date && (!date || date <= t || gap(t, date) > 1100)) return json({ error: "date" }, 400);
  const weekend = b?.weekend === "sun" ? ["Sat", "Sun"] : ["Fri", "Sat"];
  const { _check, ...week } = buildWeek(b.distance, date, days, b.hours, start, weekend);
  return json(week);
});
