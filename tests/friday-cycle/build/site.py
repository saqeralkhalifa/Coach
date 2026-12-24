import sys,re; sys.path.insert(0,'/home/claude/work/build')
from apply import apply
C='/home/claude/coach/coach.js'
HELP='''// Friday plan cycle (Dr. Saqer AlKhalifa's decision of 19 December 2026, schedule approved 22 December 2026). Until Thursday
// 31 December 2026 a training week runs Friday to Thursday. The changeover week starts Friday 1 January 2027 and also holds
// Friday 8 January. From Saturday 9 January 2027 a week runs Saturday to Friday. A plan also holds the first day of the next
// week (the changeover plan holds Friday 8 and Saturday 9 January), which the next plan rewrites. Weeks counted before the
// change keep their Friday start. The same rules are in the edge functions (week block) and the database (am_week_start).
var CYCLE_CHANGE = "2027-01-01", CYCLE_START = "2027-01-09";
function weekStartOf(s){
  var day = new Date(s + "T00:00:00Z").getUTCDay();
  if(s >= CYCLE_START) return addDays(s, -((day + 1) % 7));
  if(s > addDays(CYCLE_CHANGE, 6)) return CYCLE_CHANGE;
  return addDays(s, -((day + 2) % 7));
}
function weekEndOf(ws){ return addDays(ws, ws === CYCLE_CHANGE ? 7 : 6); }
function nextWeekStart(ws){ return addDays(weekEndOf(ws), 1); }
function prevWeekStart(ws){ return weekStartOf(addDays(ws, -1)); }
function planEndOf(ws){ return ws === CYCLE_CHANGE ? addDays(ws, 8) : ws >= CYCLE_START ? addDays(ws, 7) : addDays(ws, 6); }'''
NEW_EN='''  "id": "2026-12-24-friday",
  "date": "2026-12-24",
  "title_en": "From January your plan arrives every Friday",
  "title_ar": "ابتداء من يناير تصل خطتك كل يوم جمعة",
  "en": [
   "From 8 January 2027 your plan arrives every Friday and covers Saturday to the following Saturday, so My week always shows the whole coming week, the Friday long session included.",
   "The training week for the week star and your weeks in a row runs Saturday to Friday from 9 January. Weeks you already kept stay as they are.",
   "The plan sent on Thursday 31 December covers nine days, Friday 1 to Saturday 9 January, so no day is left without a plan."
  ],
  "ar": [
   "ابتداء من 8 يناير 2027 تصل خطتك كل يوم جمعة وتغطي من السبت إلى السبت الذي يليه، فتعرض صفحة أسبوعي دائما الأسبوع القادم كاملا، ومنه الحصة الطويلة يوم الجمعة.",
   "الأسبوع التدريبي لنجمة الأسبوع وللأسابيع المتتالية يبدأ يوم السبت وينتهي يوم الجمعة ابتداء من 9 يناير. والأسابيع التي أكملتها تبقى كما هي.",
   "الخطة المرسلة يوم الخميس 31 ديسمبر تغطي تسعة أيام، من الجمعة 1 يناير إلى السبت 9 يناير، فلا يبقى يوم بلا خطة."
  ]
 },
 {
  "id": "2026-12-24-plans",'''
E_=[
 ('function weekStartOf(s){ var day = new Date(s + "T00:00:00Z").getUTCDay(); return addDays(s, -((day + 2) % 7)); }',HELP,1),
 ('var WHATSNEW = /*WHATSNEW-START*/[\n {\n  "id": "2026-12-24-plans",','var WHATSNEW = /*WHATSNEW-START*/[\n {\n'+NEW_EN,1),
 ('wkNoneP:"Plans are written each Wednesday evening for the week starting Friday. ','wkNoneP:"Your plan arrives every Friday and covers Saturday to the following Saturday. ',1),
 ('wkNoneP:"تُكتب الخطط مساء كل أربعاء للأسبوع الذي يبدأ يوم الجمعة. ','wkNoneP:"تصل خطتك كل يوم جمعة وتغطي من السبت إلى السبت الذي يليه. ',1),
 ('in each training week, Friday to Thursday."','in each training week, Saturday to Friday (Friday to Thursday before 9 January 2027)."',1),
 ('in each training week, Friday to Thursday, and the line','in each training week, Saturday to Friday (Friday to Thursday before 9 January 2027), and the line',1),
 ('في كل أسبوع تدريبي، من الجمعة إلى الخميس."','في كل أسبوع تدريبي، من السبت إلى الجمعة (ومن الجمعة إلى الخميس قبل 9 يناير 2027)."',1),
 ('في كل أسبوع تدريبي، من الجمعة إلى الخميس، والخط','في كل أسبوع تدريبي، من السبت إلى الجمعة (ومن الجمعة إلى الخميس قبل 9 يناير 2027)، والخط',1),
 ('L("Next week\'s plan arrives on Wednesday night", "تصل خطة الأسبوع القادم مساء الأربعاء")','(todayStr() < "2026-12-31" ? L("Next week\'s plan arrives on Thursday 31 December", "تصل خطة الأسبوع القادم يوم الخميس 31 ديسمبر") : L("Next week\'s plan arrives on Friday", "تصل خطة الأسبوع القادم يوم الجمعة"))',1),
 ('L("There are no sessions to send yet. Next week\'s plan arrives on Wednesday night.", "لا توجد حصص لإرسالها بعد. خطة الأسبوع القادم تصل ليلة الأربعاء.")','L("There are no sessions to send yet. Next week\'s plan arrives on Friday.", "لا توجد حصص لإرسالها بعد. خطة الأسبوع القادم تصل يوم الجمعة.")',1),
 ('var p = STATE.profile || {}, end = addDays(plan.week_start, 6), days = [];','var p = STATE.profile || {}, end = weekEndOf(plan.week_start), days = [];',1),
 ('/* The week star: the site\'s eight pointed star. Seven points are the days Friday to Thursday, the eighth is the week. */','/* The week star: the site\'s eight pointed star. Seven points are the days of the training week, the eighth is the week.\n   The changeover week of 1 to 8 January 2027 has eight days, so its seventh point stands for Thursday 7 and Friday 8 together. */',1),
 ('  for(var i = 0; i < 7; i++) lit.push(dayKept(ss, addDays(WEEKCTX.ws, i), WEEKCTX.today));','  for(var i = 0; i < 7; i++) lit.push(dayKept(ss, addDays(WEEKCTX.ws, i), WEEKCTX.today));\n  if(weekEndOf(WEEKCTX.ws) > addDays(WEEKCTX.ws, 6)) lit[6] = lit[6] && dayKept(ss, addDays(WEEKCTX.ws, 7), WEEKCTX.today);',1),
 ('// days of next week\'s plan, which is written on Wednesday night','// days of next week\'s plan, which is written on Friday',1),
 ('''  // Show the plan that covers today; if there is none yet (plans are written on Wednesday night for the week
  // starting Friday), show the coming week so athletes can see tomorrow's session. The range also finds
  // plans from before the change to Friday weeks, which started on a Saturday.''','''  // Show the plan whose training week covers today; if there is none yet, show the coming week so athletes can see
  // tomorrow's session; and on the extra day of a plan, before the next plan is approved, show that plan.''',1),
 ('.gte("week_start", addDays(ws, -6)).lte("week_start", addDays(ws, 7)).in("status",["approved","sent"]).order("week_start",{ascending:true}).order("created_at",{ascending:false})).data || [];\n  var plan = plans.filter(function(x){ return x.week_start <= today && addDays(x.week_start, 6) >= today; })[0] || plans.filter(function(x){ return x.week_start > today; })[0];',
  '.gte("week_start", addDays(today, -9)).lte("week_start", nextWeekStart(ws)).in("status",["approved","sent"]).order("week_start",{ascending:true}).order("created_at",{ascending:false})).data || [];\n  var plan = plans.filter(function(x){ return x.week_start <= today && weekEndOf(x.week_start) >= today; })[0] || plans.filter(function(x){ return x.week_start > today; })[0] || plans.filter(function(x){ return x.week_start <= today && planEndOf(x.week_start) >= today; }).pop();',1),
 ('    var sessions = (await sb.from("sessions").select("*").eq("plan_id", plan.id).order("day")).data || [];\n    FEEDBACK = {}; DONE = {};',
  '    var sessions = (await sb.from("sessions").select("*").eq("plan_id", plan.id).order("day")).data || [];\n    // The star and the tally count the days of the training week. The extra day of the plan belongs to the next week,\n    // so it is left out here unless today is that day and the next plan is not approved yet. The list below shows every day.\n    var wkEnd = today > weekEndOf(plan.week_start) ? planEndOf(plan.week_start) : weekEndOf(plan.week_start);\n    sessions = sessions.filter(function(s){ return s.day <= wkEnd; });\n    FEEDBACK = {}; DONE = {};',1),
 ('// tally still follow the Friday to Thursday training week, so the list reads','// tally still follow the training week of the plan, so the list reads',1),
 ('coveredTo: plans.reduce(function(m, x){ var e = addDays(x.week_start, 6); return e > m ? e : m; }, addDays(pws, 6)) };','coveredTo: plans.reduce(function(m, x){ var e = planEndOf(x.week_start); return e > m ? e : m; }, planEndOf(pws)) };',1),
 ('wTo = addDays(vs, 6) > addDays(pws, 6) ? addDays(vs, 6) : addDays(pws, 6);','wTo = addDays(vs, 6) > planEndOf(pws) ? addDays(vs, 6) : planEndOf(pws);',1),
 ('  for(var i = 7; i >= 0; i--) weeks.push({week_start:addDays(cur, -7 * i), swim:0, bike:0, run:0, other:0, z1:0, z2:0, z3:0});','  var wsl = [cur]; while(wsl.length < 8) wsl.unshift(prevWeekStart(wsl[0]));\n  wsl.forEach(function(w0){ weeks.push({week_start:w0, swim:0, bike:0, run:0, other:0, z1:0, z2:0, z3:0}); });',1),
 ('var ses = cur[0] && cur[0].week_start >= addDays(ws, -6) ?','var ses = cur[0] && planEndOf(cur[0].week_start) >= todayStr() ?',1),
 ('    var ws = s.week_start, we = addDays(ws, 6);\n    wk.appendChild(el("div",{cls:"cmtotal"','    var ws = s.week_start, we = addDays(ws, 6); // the coach\'s limit is checked on the seven days of the week (coach_plan_cap)\n    wk.appendChild(el("div",{cls:"cmtotal"',1),
 ('// Weeks to the race, the way weekly-plans sets weeks_to_race: whole weeks from the Friday that starts the current training week to','// Weeks to the race, the way weekly-plans sets weeks_to_race: whole weeks from the day that starts the current training week to',1),
]
apply(C,C,E_)
G='/home/claude/coach/guide.html'
apply(G,G,[
 ('Plans are written every Wednesday evening for the week that starts on Friday.','Your plan arrives every Friday and covers Saturday to the following Saturday.',1),
 ('تُكتب الخطط مساء كل أربعاء للأسبوع الذي يبدأ يوم الجمعة.','تصل خطتك كل يوم جمعة وتغطي من السبت إلى السبت الذي يليه.',1),
])
