// Arabian Method search pages (step T3, 24 December 2026).
// Builds static pages in English and Arabic: one per distance (/plans/<slug>/ and /ar/plans/<slug>/), one per active race in
// public.race_events (/races/<slug>/ and /ar/races/<slug>/), and a hub (/plans/ and /ar/plans/). It rewrites the generated part
// of sitemap.xml between its two markers. Every training statement comes from the Arabian Method rule set (the rules record in
// weekly-plans and the rules view at /#rules) and names its source and standing. Race data is read with the public key, which
// sees only active races from today on (row level security of race_events), so a race added to the table appears as a page at
// the next run, and the page of a race that has passed becomes a short page at the same address. The GitHub workflow .github/workflows/search-pages.yml runs this daily.
//
// Usage: node tools/pages/build.mjs            read race_events from Supabase
//        node tools/pages/build.mjs --races f  read the races from a JSON file instead (tests)
//        node tools/pages/build.mjs --out dir  write into another folder (tests)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { calendarAddPage } from "./calendar-add.mjs";
import { calendarPage, calendarExtraPages, eventSlugs, countrySlug, bigCities, KEEP_CITIES } from "./calendar.mjs";
import { resultsPage } from "./results.mjs";
import { readPublished, writePublished, settle, passedPage, movedPage } from "./passed.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i > -1 ? args[i + 1] : null; };
const OUT = path.resolve(opt("--out") || ROOT);
const SITE = "https://arabianmethod.com";
const TODAY = opt("--today") || new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10); // Bahrain date

// ---------- text helpers ----------
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const arD = (s) => String(s ?? "").replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);
const MON_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MON_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const DOW_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DOW_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
function dateText(d, lang) {
  const [y, m, dd] = d.split("-").map(Number), w = new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
  return lang === "ar" ? arD(`${DOW_AR[w]} ${dd} ${MON_AR[m - 1]} ${y}`) : `${DOW_EN[w]} ${dd} ${MON_EN[m - 1]} ${y}`;
}
const monthText = (d, lang) => { const [y, m] = d.split("-").map(Number); return lang === "ar" ? arD(`${MON_AR[m - 1]} ${y}`) : `${MON_EN[m - 1]} ${y}`; };
// T(en, ar) picks the language; Arabic text gets Arabic-Indic digits, as everywhere on the site.
const pick = (lang) => (en, ar) => (lang === "ar" ? arD(ar).replace(/([٠-٩])\.([٠-٩])/g, "$1٫$2") : en);
function daysAr(n) { return n === 1 ? "يوم واحد" : n === 2 ? "يومان" : n <= 10 ? `${n} أيام` : `${n} يوما`; }
const days = (n, lang) => (lang === "ar" ? daysAr(n) : `${n} day${n === 1 ? "" : "s"}`);
function weeksAr(n) { return n === 1 ? "أسبوع واحد" : n === 2 ? "أسبوعان" : n <= 10 ? `${n} أسابيع` : `${n} أسبوعا`; }
const weeks = (n, lang) => (lang === "ar" ? weeksAr(n) : `${n} week${n === 1 ? "" : "s"}`);

// ---------- the rule set (values copied from the rules record of weekly-plans, rules version 2026-12-22-audit) ----------
// feasibility.min_weeks, taper.days by class, and raceRecovery (rule 17.1). Change them here when the planner changes.
const MIN_WEEKS = { "3k": 6, "5k": 8, "10k": 8, "15k": 10, sprint: 8, olympic: 12, half_marathon: 12, "70.3": 16, marathon: 16, ultra: 24, ironman: 24 };
const TAPER_CLASS = (d) => (d === "marathon" || d === "ironman" || d === "ultra" ? "long" : d === "half_marathon" || d === "70.3" ? "half" : "short");
const TAPER_DAYS = { short: [7, 10], half: [10, 14], long: [14, 21] };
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

// The eight distance pages.
const DIST = [
  { key: "5k", slug: "5k", en: "5 km", ar: "سباق ٥ كم", short_ar: "٥ كم", tri: false, legs: ["5 km of running", "٥ كم من الجري"] },
  { key: "10k", slug: "10k", en: "10 km", ar: "سباق ١٠ كم", short_ar: "١٠ كم", tri: false, legs: ["10 km of running", "١٠ كم من الجري"] },
  { key: "half_marathon", slug: "half-marathon", en: "half marathon", ar: "نصف الماراثون", short_ar: "نصف ماراثون", tri: false, legs: ["21.1 km of running", "٢١٫١ كم من الجري"] },
  { key: "marathon", slug: "marathon", en: "marathon", ar: "الماراثون", short_ar: "ماراثون", tri: false, legs: ["42.2 km of running", "٤٢٫٢ كم من الجري"] },
  { key: "sprint", slug: "sprint-triathlon", en: "sprint triathlon", ar: "ترايثلون السبرنت", short_ar: "ترايثلون سبرنت", tri: true, legs: ["750 m of swimming, 20 km of cycling and 5 km of running", "٧٥٠ م سباحة و٢٠ كم دراجة و٥ كم جري"] },
  { key: "olympic", slug: "olympic-triathlon", en: "Olympic triathlon", ar: "الترايثلون الأولمبي", short_ar: "ترايثلون أولمبي", tri: true, legs: ["1.5 km of swimming, 40 km of cycling and 10 km of running", "١٫٥ كم سباحة و٤٠ كم دراجة و١٠ كم جري"] },
  { key: "70.3", slug: "70-3-triathlon", en: "70.3 triathlon", ar: "ترايثلون ٧٠٫٣", short_ar: "ترايثلون ٧٠٫٣", tri: true, legs: ["1.9 km of swimming, 90 km of cycling and 21.1 km of running", "١٫٩ كم سباحة و٩٠ كم دراجة و٢١٫١ كم جري"] },
  { key: "ironman", slug: "full-distance-triathlon", en: "full distance triathlon", ar: "الترايثلون بالمسافة الكاملة", short_ar: "ترايثلون بالمسافة الكاملة", tri: true, legs: ["3.8 km of swimming, 180 km of cycling and 42.2 km of running", "٣٫٨ كم سباحة و١٨٠ كم دراجة و٤٢٫٢ كم جري"] },
];
const DIST_BY_KEY = Object.fromEntries(DIST.map((d) => [d.key, d]));
const FUEL = new Set(["half_marathon", "marathon", "olympic", "70.3", "ironman", "ultra"]);
// Distances the plan preview does not offer open it at the nearest one it has, and the page says so.
const PREVIEW_OF = { "3k": "5k", "15k": "10k", ultra: "marathon" };
const RACE_DIST = { "3k": ["3 km", "٣ كم"], "5k": ["5 km", "٥ كم"], "10k": ["10 km", "١٠ كم"], "15k": ["15 km", "١٥ كم"], half_marathon: ["half marathon", "نصف ماراثون"], marathon: ["marathon", "ماراثون"], ultra: ["ultramarathon", "ألترا ماراثون"], sprint: ["sprint triathlon", "ترايثلون سبرنت"], olympic: ["Olympic triathlon", "ترايثلون أولمبي"], "70.3": ["70.3 triathlon", "ترايثلون ٧٠٫٣"], ironman: ["full distance triathlon", "ترايثلون بالمسافة الكاملة"] };
const COUNTRY = { Bahrain: ["BH", "البحرين"], "United Arab Emirates": ["AE", "الإمارات العربية المتحدة"], Oman: ["OM", "عُمان"], Qatar: ["QA", "قطر"], "Saudi Arabia": ["SA", "السعودية"], Kuwait: ["KW", "الكويت"], Egypt: ["EG", "مصر"], Jordan: ["JO", "الأردن"] };
const CITY_AR = { Manama: "المنامة", Ajman: "عجمان", Dubai: "دبي", Seef: "السيف", Muscat: "مسقط", "Umm Al Quwain": "أم القيوين", Doha: "الدوحة", "Ras Al Khaimah": "رأس الخيمة", AlUla: "العلا", "Kuwait City": "مدينة الكويت", "Abu Dhabi": "أبوظبي", Lusail: "لوسيل", "Sir Bani Yas Island": "جزيرة صير بني ياس", "Isa Town": "مدينة عيسى", Zallaq: "الزلاق", Riyadh: "الرياض", Khorfakkan: "خورفكان", Mishref: "مشرف", "Jebel Sifah": "جبل السيفة", Jeddah: "جدة", Sharjah: "الشارقة", "Al Ain": "العين", Salalah: "صلالة" };

// A rule with its source and standing, in both languages. Each block of a page is built from these.
const RULE = {
  build: (d, w) => ({
    h: ["How long to prepare", "مدة الاستعداد"],
    p: [`A full build for ${an(d.en)} takes at least ${w} weeks in an Arabian Method plan. With less time before the race, the plan aims to bring you to the finish safely rather than build toward a time.`,
        `يستغرق البناء الكامل لـ${d.ar} ${weeksAr(w)} على الأقل في خطة المنهج العربي. وإذا كان الوقت قبل السباق أقل من ذلك، تهدف الخطة إلى إيصالك إلى خط النهاية بأمان بدلا من البناء نحو زمن محدد.`],
    src: ["Arabian Method rule set, minimum build lengths by distance taken from published coach plans (Joe Friel, Jack Daniels, Pete Pfitzinger).", "مجموعة قواعد المنهج العربي، الحد الأدنى لمدة البناء لكل مسافة مأخوذ من الخطط المنشورة للمدربين (Joe Friel وJack Daniels وPete Pfitzinger)."],
    std: ["Coach practice.", "ممارسة تدريبية."] }),
  intensity: {
    h: ["How hard, and how often", "مدى الشدة وعدد المرات"],
    p: ["At least 75% of your training time is at low intensity. A week holds no more than two hard sessions, at least 48 hours apart.", "لا يقل التدريب منخفض الشدة عن 75٪ من وقت تدريبك، ولا يزيد الأسبوع على حصتين شاقتين بينهما 48 ساعة على الأقل."],
    src: ["Seiler (2010); Stöggl and Sperlich (2014, 2015); Rosenblat and colleagues (2019).", "Seiler (2010)؛ Stöggl وSperlich (2014، 2015)؛ Rosenblat وزملاؤه (2019)."],
    std: ["Widely accepted. Researchers still debate a polarized against a pyramidal split, so plans allow either within limits.", "مقبول على نطاق واسع. وما زال الباحثون يناقشون التوزيع المستقطب مقابل التوزيع الهرمي، لذلك تسمح الخطط بأي منهما ضمن حدود."] },
  first: {
    h: ["Your first week", "أسبوعك الأول"],
    p: ["Your first full week holds at most one hard session, whatever day it starts. With under one year of training, there are no intervals in the first four weeks.", "يتضمن أسبوعك الكامل الأول حصة شاقة واحدة على الأكثر، أيا كان اليوم الذي يبدأ فيه. وإذا كان تدريبك أقل من سنة، فلا تمارين فترية في الأسابيع الأربعة الأولى."],
    src: ["Arabian Method rule for first weeks (30 November 2026).", "قاعدة المنهج العربي للأسابيع الأولى (30 نوفمبر 2026)."],
    std: ["Coach practice.", "ممارسة تدريبية."] },
  progression: (tri) => ({
    h: ["How the load rises", "كيف يزيد الحمل"],
    p: [`${tri ? "Your running time" : "Weekly running time"} rises by no more than 10% a week, and no single run is more than 10% longer than your longest run of the past 30 days.`,
        `لا يزيد ${tri ? "وقت جريك" : "وقت الجري الأسبوعي"} بأكثر من 10٪ في الأسبوع، ولا تزيد أي حصة جري بأكثر من 10٪ على أطول جري لك خلال الثلاثين يوما الماضية.`],
    src: ["Frandsen and colleagues (2025), a study of 5,205 runners; Nielsen and colleagues (2014); Buist and colleagues (2008).", "Frandsen وزملاؤه (2025)، دراسة شملت 5٬205 عدائين؛ Nielsen وزملاؤه (2014)؛ Buist وزملاؤه (2008)."],
    std: ["One large cohort study for the single run limit. The weekly limit is more cautious than the research requires.", "دراسة أترابية كبيرة واحدة لحد الحصة الواحدة، والحد الأسبوعي أكثر تحفظا مما تتطلبه الأبحاث."] }),
  taper: (cls) => {
    const [a, b] = TAPER_DAYS[cls];
    return {
      h: ["The taper", "التخفيف قبل السباق"],
      p: [`The last ${a} to ${b} days before the race are a taper: training volume comes down by 41 to 60% from the peak, while the intensity and most sessions stay.`,
          `الأيام الأخيرة قبل السباق، من ${a} إلى ${b} يوما، فترة تخفيف: ينخفض حجم التدريب بنسبة 41 إلى 60٪ عن الذروة، مع الإبقاء على الشدة ومعظم الحصص.`],
      src: ["Wang and colleagues (2023, PLOS ONE), a meta-analysis of tapering studies; Bosquet and colleagues (2007).", "Wang وزملاؤه (2023، PLOS ONE)، تحليل تجميعي لدراسات التخفيف؛ Bosquet وزملاؤه (2007)."],
      std: [cls === "long" ? "Meta-analysis for 8 to 14 days. The longer taper for the longest races is coach practice." : "Meta-analysis.", cls === "long" ? "تحليل تجميعي لفترة من 8 إلى 14 يوما. أما التخفيف الأطول لأطول السباقات فممارسة تدريبية." : "تحليل تجميعي."] };
  },
  fuel: {
    h: ["Fueling on long sessions", "التغذية في الحصص الطويلة"],
    p: ["Every session over 90 minutes carries fueling guidance: from 1 to 2 hours, up to 30 g of carbohydrate an hour; from 2 to 2.5 hours, up to 60 g; longer, up to 90 g from mixed glucose and fructose products, only in amounts you have practiced. Drink to thirst.",
        "تتضمن كل حصة تزيد على 90 دقيقة إرشادات للتغذية: من ساعة إلى ساعتين حتى 30 غراما من الكربوهيدرات في الساعة، ومن ساعتين إلى ساعتين ونصف حتى 60 غراما، وما هو أطول حتى 90 غراما من منتجات تجمع الجلوكوز والفركتوز، وبالكميات التي تدربت عليها فقط. واشرب بحسب العطش."],
    src: ["Studies of carbohydrate oxidation during exercise, including one showing more glycogen use at 112.5 g an hour, which is why 120 g an hour is not advised.", "دراسات أكسدة الكربوهيدرات أثناء التمرين، ومنها دراسة أظهرت استهلاكا أكبر للجليكوجين عند 112٫5 غراما في الساعة، ولهذا لا يُنصح بـ120 غراما في الساعة."],
    std: ["Trial level.", "مستوى التجارب."] },
  daily: {
    h: ["It changes with your sleep", "تتغير بحسب نومك"],
    p: ["Short sleep over several nights, or a resting heart rate well above your usual level, turns the next hard sessions into easy ones.", "قلة النوم لعدة ليال، أو ارتفاع نبض الراحة بوضوح عن مستواك المعتاد، يحول الحصص الشاقة التالية إلى حصص سهلة."],
    src: ["Walsh and colleagues (2021), expert consensus in the British Journal of Sports Medicine; Buchheit (2014).", "Walsh وزملاؤه (2021)، إجماع خبراء منشور في المجلة البريطانية للطب الرياضي؛ Buchheit (2014)."],
    std: ["Expert consensus for sleep. The thresholds are set by the service, because the research gives no single number.", "إجماع خبراء بالنسبة للنوم. وتحدد الخدمة العتبات بنفسها، لأن الأبحاث لا تحدد رقما واحدا."] },
  heat: {
    h: ["Training in the heat", "التدريب في الحرارة"],
    p: ["Sessions are planned for the coolest part of the day, and intensity is held down during the first two weeks of hot weather training, the 10 to 14 days the body takes to adapt.", "تُخطط الحصص لأبرد أوقات اليوم، وتبقى الشدة منخفضة خلال أول أسبوعين من التدريب في الطقس الحار، وهي الأيام العشرة إلى الأربعة عشر التي يحتاجها الجسم ليتأقلم."],
    src: ["Racinais and colleagues (2015, 2023), consensus statements on training in the heat; American College of Sports Medicine (2021).", "Racinais وزملاؤه (2015، 2023)، بيانا إجماع حول التدريب في الحرارة؛ الكلية الأمريكية للطب الرياضي (2021)."],
    std: ["Expert consensus.", "إجماع خبراء."] },
  masters: {
    h: ["From age 45", "من سن الخامسة والأربعين"],
    p: ["From age 45, hard sessions are at least 72 hours apart and a recovery week comes after every two load weeks instead of three.", "من سن الخامسة والأربعين، يفصل بين الحصص الشاقة 72 ساعة على الأقل، ويأتي أسبوع الاستشفاء بعد كل أسبوعي حمل بدلا من ثلاثة."],
    src: ["Borges and colleagues (2015, Journal of Aging and Physical Activity); the masters literature (Reaburn).", "Borges وزملاؤه (2015، Journal of Aging and Physical Activity)؛ أبحاث الرياضيين الأكبر سنا (Reaburn)."],
    std: ["Narrative review. The age of 45 is set by the service, because the research gives no single age.", "مراجعة سردية. وسن الخامسة والأربعين تحددها الخدمة، لأن الأبحاث لا تحدد سنا واحدة."] },
  after: (dist, km) => {
    const r = raceRecovery(dist, km), long = r.noRun > 0;
    const en = (long ? `After the race come ${r.rest} days of rest and no running for the first ${r.noRun} days. ` : "") + `Sessions stay easy for the first ${r.easy} days, and the first hard session comes after day ${r.noHard}.`;
    const ar = (long ? `بعد السباق يأتي ${daysAr(r.rest)} من الراحة، ولا جري في أول ${daysAr(r.noRun)}. ` : "") + `تبقى الحصص سهلة في أول ${daysAr(r.easy)}، ولا تأتي أول حصة شاقة إلا بعد اليوم ${r.noHard}.`;
    return {
      h: ["After the race", "بعد السباق"], p: [en, ar],
      src: long ? ["Arabian Method rule 17.1, from published coach protocols for long races (Lance Watson and Gale Bernhardt for the full distance).", "القاعدة 17.1 في المنهج العربي، مأخوذة من بروتوكولات منشورة للمدربين في السباقات الطويلة (Lance Watson وGale Bernhardt للمسافة الكاملة)."] : ["Arabian Method rule 17.1.", "القاعدة 17.1 في المنهج العربي."],
      std: long ? ["Coach protocols.", "بروتوكولات مدربين."] : ["Coach practice, set by the service because the research gives no single number.", "ممارسة تدريبية تحددها الخدمة، لأن الأبحاث لا تحدد رقما واحدا."] };
  },
  pause: {
    h: ["When something is wrong", "عندما يكون هناك خطب ما"],
    p: ["Illness, fever, chest pain, fainting or another warning symptom pauses the plan, and the Arabian Method team reviews it before training starts again.", "المرض أو الحمى أو ألم الصدر أو الإغماء أو أي عرض تحذيري آخر يوقف الخطة مؤقتا، ويراجعها فريق المنهج العربي قبل استئناف التدريب."],
    src: ["IOC consensus on acute respiratory illness in athletes (Schwellnus and colleagues, British Journal of Sports Medicine, 2022).", "إجماع اللجنة الأولمبية الدولية حول أمراض الجهاز التنفسي الحادة لدى الرياضيين (Schwellnus وزملاؤه، المجلة البريطانية للطب الرياضي، 2022)."],
    std: ["Consensus.", "إجماع."] },
  design: (tri) => ({
    h: ["How the sessions are written", "كيف تُكتب الحصص"],
    p: [tri ? "Session design follows Joe Friel for triathlon and Jack Daniels for the running part. Swims go only on the swim days you choose." : "Session design follows Jack Daniels for running.",
        tri ? "يتبع تصميم الحصص منهج Joe Friel في الترايثلون ومنهج Jack Daniels في جزء الجري، ولا تأتي السباحة إلا في أيام السباحة التي تختارها." : "يتبع تصميم الحصص منهج Jack Daniels في الجري."],
    src: [tri ? "Joe Friel, The Triathlete's Training Bible; Jack Daniels, Daniels' Running Formula." : "Jack Daniels, Daniels' Running Formula.", tri ? "Joe Friel، The Triathlete's Training Bible؛ Jack Daniels، Daniels' Running Formula." : "Jack Daniels، Daniels' Running Formula."],
    std: ["Established practitioner methods used by coaches worldwide.", "مناهج تطبيقية معتمدة يستخدمها المدربون حول العالم."] }),
};

function rulesFor(key, km, opts = {}) {
  const d = DIST_BY_KEY[key] || { en: RACE_DIST[key][0], ar: RACE_DIST[key][1], tri: false };
  const tri = ["sprint", "olympic", "70.3", "ironman"].includes(key);
  const list = [RULE.build(d, MIN_WEEKS[key] ?? 8), RULE.intensity, RULE.progression(tri), RULE.taper(TAPER_CLASS(key))];
  if (FUEL.has(key)) list.push(RULE.fuel);
  list.push(RULE.first, RULE.daily, RULE.heat, RULE.masters, RULE.design(tri), RULE.after(key, km), RULE.pause);
  return opts.short ? list.filter((r) => r !== RULE.masters && r !== RULE.first) : list;
}

// ---------- page frame ----------
const ICONS = `<link rel="icon" type="image/svg+xml" href="/favicon.svg?v=20261126">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png?v=20261126">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png?v=20261126">
<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png?v=20261126">
<link rel="shortcut icon" href="/favicon.ico?v=20261126">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=20261126">`;
const STAR = `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><g transform="translate(16 16)" fill="none" stroke="#E2A93B" stroke-width="2" stroke-linejoin="round"><rect x="-10" y="-10" width="20" height="20"/><rect x="-10" y="-10" width="20" height="20" transform="rotate(45)"/></g></svg>`;
const urlOf = (p, lang) => `${SITE}${lang === "ar" ? "/ar" : ""}${p}`;
const homeOf = (lang) => (lang === "ar" ? "/?lang=ar" : "/?lang=en");
const ORG = { "@type": "Organization", "@id": `${SITE}/#org`, name: "Arabian Method", url: `${SITE}/`, logo: `${SITE}/icon-512.png`, email: "contact@arabianmethod.com" };
function serviceLd(lang) {
  const T = pick(lang);
  return { "@context": "https://schema.org", "@type": "Service", "@id": `${SITE}/#service`, name: T("Arabian Method running and triathlon coaching", "تدريب الجري والترايثلون في المنهج العربي"),
    serviceType: T("Running and triathlon training plans", "خطط تدريب الجري والترايثلون"), provider: ORG, areaServed: "Worldwide", availableLanguage: ["en", "ar"],
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD", description: T("Membership is free.", "العضوية مجانية.") }, url: `${SITE}/` };
}
function faqLd(faq) {
  return { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) };
}
function crumbsLd(items) {
  return { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items.map(([name, url], i) => ({ "@type": "ListItem", position: i + 1, name, item: url })) };
}
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;

function frame({ lang, pathEn, title, desc, h1, lead, body, lds, crumbs, view, wide = false, css = "", heroExtra = "", script = "" }) {
  const T = pick(lang), ar = lang === "ar", self = urlOf(pathEn, lang);
  const other = ar ? urlOf(pathEn, "en") : urlOf(pathEn, "ar");
  const crumbHtml = crumbs.map(([n, u], i) => (i === crumbs.length - 1 ? `<span aria-current="page">${esc(n)}</span>` : `<a href="${esc(u.replace(SITE, ""))}">${esc(n)}</a>`)).join(`<span aria-hidden="true"> / </span>`);
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${ar ? "rtl" : "ltr"}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${self}">
<link rel="alternate" hreflang="en" href="${urlOf(pathEn, "en")}">
<link rel="alternate" hreflang="ar" href="${urlOf(pathEn, "ar")}">
<link rel="alternate" hreflang="x-default" href="${urlOf(pathEn, "en")}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${ar ? "المنهج العربي" : "Arabian Method"}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${self}">
<meta property="og:image" content="${SITE}/og-arabian-method.jpg">
<meta property="og:locale" content="${ar ? "ar_BH" : "en_US"}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0F1B2D">
${ICONS}
<link rel="stylesheet" href="/fonts/fonts.css?v=20261125">
<link rel="stylesheet" href="/plans/pages.css?v=20270101b">${css}
${lds.map(ld).join("\n")}
</head>
<body${wide ? ` class="wide"` : ""}>
<a class="skip" href="#main">${T("Skip to the content", "انتقل إلى المحتوى")}</a>
<header class="top"><div class="in">
  <a class="brand" href="${homeOf(lang)}">${STAR}<span>${T("Arabian Method", "المنهج العربي")}</span></a>
  <nav class="tnav" aria-label="${T("Site", "الموقع")}"><a href="${ar ? "/ar/calendar/" : "/calendar/"}">${T("Calendar", "التقويم")}</a><a class="res" href="${ar ? "/ar/results/" : "/results/"}">${T("Results", "النتائج")}</a><a class="tp" href="${ar ? "/ar/plans/" : "/plans/"}">${T("Training plans", "خطط التدريب")}</a><a class="lang" href="${other.replace(SITE, "")}" hreflang="${ar ? "en" : "ar"}" lang="${ar ? "en" : "ar"}">${ar ? "English" : "العربية"}</a><a class="start" href="${homeOf(lang)}#register">${T("Start free", "ابدأ مجانا")}</a></nav>
</div></header>
<section class="hero" aria-labelledby="pgh1"><div class="in">
  <nav class="crumbs" aria-label="${T("Breadcrumb", "مسار الصفحة")}">${crumbHtml}</nav>
  <h1 id="pgh1">${esc(h1)}</h1>
  <p class="lead">${esc(lead)}</p>${heroExtra}
</div></section>
<main class="in" id="main" tabindex="-1">
${body}
</main>
<footer class="foot"><div class="in">
  <p><a href="${homeOf(lang)}">${T("Arabian Method", "المنهج العربي")}</a> <a href="${ar ? "/ar/results/" : "/results/"}">${T("Race results", "نتائج السباقات")}</a> <a href="${ar ? "/ar/plans/" : "/plans/"}">${T("Training plans", "خطط التدريب")}</a> <a href="${ar ? "/ar/calendar/" : "/calendar/"}">${T("Gulf sports calendar", "تقويم الخليج الرياضي")}</a> <a href="${homeOf(lang)}#rules">${T("Rules and sources", "القواعد ومصادرها")}</a> <a href="/guide.html?lang=${lang}#start">${T("Start here", "ابدأ من هنا")}</a> <a href="${homeOf(lang)}#privacy">${T("Privacy notice", "إشعار الخصوصية")}</a> <a href="${homeOf(lang)}#terms">${T("Terms and medical disclaimer", "الشروط وإخلاء المسؤولية الطبية")}</a></p>
  <p class="small">${T("These pages give general training guidance and are not medical advice. See a doctor before you start if you have a health condition.", "تقدم هذه الصفحات إرشادات تدريبية عامة وليست نصيحة طبية. راجع طبيبا قبل أن تبدأ إذا كانت لديك حالة صحية.")}</p>
</div></footer>
<script src="/plans/pages.js?v=20261224"></script>${script}
<script defer src="https://cdn.jsdelivr.net/npm/posthog-js@1.200.0/dist/array.full.no-external.js" integrity="sha384-pNcc7DurjH2K/xGBRDZSi4xjOlKFFpbcUZF4PPrkQA7oa/m7laKSqy6fT6WSSYG9" crossorigin="anonymous"></script>
<script defer src="/am-analytics.js?v=20261210" data-view="${view}"></script>
</body>
</html>
`;
}

function ruleBlock(r, lang) {
  const T = pick(lang);
  return `<section class="rule"><h2>${esc(T(...r.h))}</h2><p>${esc(T(...r.p))}</p><dl><dt>${T("Source", "المصدر")}</dt><dd>${esc(T(...r.src))}</dd><dt>${T("How strong the evidence is", "مستوى الدليل")}</dt><dd>${esc(T(...r.std))}</dd></dl></section>`;
}
function faqBlock(faq, lang) {
  const T = pick(lang);
  return `<section class="faq"><h2>${T("Questions", "أسئلة")}</h2>${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}</section>`;
}
// The closing block: the plan preview of the home page, opened already set to this distance (and race date).
function previewBlock(key, date, lang, nearNote) {
  const T = pick(lang), pv = PREVIEW_OF[key] || key, q = new URLSearchParams();
  if (lang === "ar") q.set("lang", "ar");
  q.set("pv", pv); if (date) q.set("pvdate", date);
  const pvName = DIST_BY_KEY[pv];
  return `<section class="close"><h2>${T("See your first week", "شاهد أسبوعك الأول")}</h2>
<p>${esc(T(`The plan preview opens set to ${date ? "this race" : `the ${pvName.en}`} and shows a first week built by the same rules, before you register. No account is needed, and nothing you enter there is stored.`,
  `تفتح معاينة الخطة مضبوطة على ${date ? "هذا السباق" : pvName.ar} وتعرض أسبوعا أول مبنيا وفق القواعد نفسها قبل أن تسجل. لا تحتاج إلى حساب، ولا يُحفظ شيء مما تدخله فيها.`))}</p>
${nearNote ? `<p>${esc(T(`The preview offers no ${RACE_DIST[key][0]}, so it opens at the nearest distance it has, the ${pvName.en}. The plan you get after registering is written for the ${RACE_DIST[key][0]}.`, `لا تعرض المعاينة ${RACE_DIST[key][1]}، لذلك تفتح على أقرب مسافة لديها، ${pvName.ar}. أما الخطة التي تحصل عليها بعد التسجيل فتُكتب لـ${RACE_DIST[key][1]}.`))}</p>` : ""}
<p class="cta"><a class="btn" href="/?${q.toString()}#try">${T("Show my first week", "اعرض أسبوعي الأول")}</a><a class="btn ghost" href="${homeOf(lang)}#register">${T("Start free", "ابدأ مجانا")}</a></p>
<p class="small">${T("Membership is free, and no payment details are needed.", "العضوية مجانية، ولا حاجة إلى بيانات دفع.")}</p></section>`;
}

// ---------- races ----------
function slugify(s) { return String(s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80); }
function raceSlugs(races) {
  const seen = new Map();
  for (const r of races) { const s = `${slugify(r.name) || "race"}-${r.day.slice(0, 4)}`; seen.set(s, (seen.get(s) || 0) + 1); }
  for (const r of races) { const s = `${slugify(r.name) || "race"}-${r.day.slice(0, 4)}`; r.slug = seen.get(s) > 1 ? `${s}-${r.id}` : s; }
}
// An Arabic name that holds Latin letters (Ooredoo, IRONMAN) is isolated, so its order holds next to Arabic text and punctuation.
const raceName = (r, lang) => { if (lang !== "ar") return r.name; const n = arD(r.name_ar || r.name).replace(/([٠-٩])\.([٠-٩])/g, "$1٫$2"); return /[A-Za-z]/.test(n) ? `\u2068${n}\u2069` : n; };
const distName = (r, lang) => { const d = RACE_DIST[r.distance] || [r.distance, r.distance]; const km = r.distance === "ultra" && r.km ? Number(r.km) : null; return lang === "ar" ? arD(d[1] + (km ? ` ${km} كم` : "")) : d[0] + (km ? ` of ${km} km` : ""); };
const placeOf = (r, lang) => {
  const c = COUNTRY[r.country], city = r.city ? (lang === "ar" ? CITY_AR[r.city] || r.city : r.city) : "";
  const country = lang === "ar" ? (c ? c[1] : r.country) : r.country;
  return [city, country].filter(Boolean).join(lang === "ar" ? "، " : ", ");
};
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

function racePage(r, lang, all) {
  const T = pick(lang), ar = lang === "ar", nm = raceName(r, lang), pathEn = `/races/${r.slug}/`;
  const dn = distName(r, lang), place = placeOf(r, lang), when = dateText(r.day, lang), minW = MIN_WEEKS[r.distance] ?? 8;
  const dpage = DIST_BY_KEY[r.distance], [tA, tB] = TAPER_DAYS[TAPER_CLASS(r.distance)];
  const title = T(`${r.name}: training plan for ${when} | Arabian Method`, `${nm}: خطة تدريب ليوم ${when} | المنهج العربي`);
  const desc = T(`A free training plan for ${r.name} (${dn}) on ${when} in ${place}: how many weeks to prepare, the taper and recovery, from published research.`,
    `خطة تدريب مجانية لـ${nm} (${dn}) يوم ${when} في ${place}: عدد أسابيع الاستعداد والتخفيف والاستشفاء، وفق الأبحاث المنشورة.`);
  const host = hostOf(r.source_url);
  const facts = `<section class="facts"><h2>${T("The race", "السباق")}</h2><dl class="kv">
<dt>${T("Date", "التاريخ")}</dt><dd>${esc(when)}</dd>
<dt>${T("Place", "المكان")}</dt><dd>${esc(place)}</dd>
<dt>${T("Distance", "المسافة")}</dt><dd>${esc(ar ? dn : dn.charAt(0).toUpperCase() + dn.slice(1))}</dd>
${r.organizer ? `<dt>${T("Organizer", "المنظم")}</dt><dd><bdi>${esc(r.organizer)}</bdi></dd>` : ""}
</dl>
${r.source_url ? `<p class="small">${esc(T("We list this race from a public announcement. Check the date and the entry details with the organizer, because race details can change.", "نعرض هذا السباق من إعلان منشور. تحقق من التاريخ وتفاصيل التسجيل مع المنظم، لأن تفاصيل السباقات قد تتغير."))} <a href="${esc(r.source_url)}" rel="nofollow noopener" target="_blank">${T("Announcement", "الإعلان")}: <bdi dir="ltr">${esc(host)}</bdi></a></p>` : ""}
<p class="weeks" id="wk" data-day="${r.day}" data-min="${minW}" hidden></p>
</section>`;
  const plan = `<section class="rule"><h2>${T("Key dates for this race", "مواعيد مهمة لهذا السباق")}</h2>
<p>${esc(T(`A full build for ${an(RACE_DIST[r.distance][0])} takes at least ${minW} weeks, which counts back from race day to ${dateText(addDays(r.day, -minW * 7), "en")}. The taper covers the last ${tA} to ${tB} days, from about ${dateText(addDays(r.day, -tB), "en")}.`,
  `يستغرق البناء الكامل لـ${RACE_DIST[r.distance][1]} ${weeksAr(minW)} على الأقل، وهي مدة تعود من يوم السباق إلى ${dateText(addDays(r.day, -minW * 7), "ar")}. ويغطي التخفيف الأيام الأخيرة من ${tA} إلى ${tB} يوما، بدءا من نحو ${dateText(addDays(r.day, -tB), "ar")}.`))}</p>
<dl><dt>${T("Source", "المصدر")}</dt><dd>${esc(T("Arabian Method rule set (minimum build lengths from published coach plans); Wang and colleagues (2023, PLOS ONE) for the taper.", "مجموعة قواعد المنهج العربي (الحد الأدنى لمدة البناء من الخطط المنشورة للمدربين)؛ Wang وزملاؤه (2023، PLOS ONE) للتخفيف."))}</dd><dt>${T("How strong the evidence is", "مستوى الدليل")}</dt><dd>${esc(T("Coach practice for the build length; meta-analysis for the taper.", "ممارسة تدريبية لمدة البناء، وتحليل تجميعي للتخفيف."))}</dd></dl></section>`;
  const rules = rulesFor(r.distance, r.km, { short: true }).slice(1).map((x) => ruleBlock(x, lang)).join("\n");
  const same = all.filter((x) => x.distance === r.distance && x.id !== r.id).slice(0, 8);
  const rel = `<section class="rel"><h2>${T("Related", "صفحات ذات صلة")}</h2><ul>
${dpage ? `<li><a href="${ar ? "/ar" : ""}/plans/${dpage.slug}/">${esc(T(`Training plan for ${an(dpage.en)}`, `خطة تدريب لـ${dpage.ar}`))}</a></li>` : ""}
${same.map((x) => `<li><a href="${ar ? "/ar" : ""}/races/${x.slug}/">${esc(raceName(x, lang))}</a>, ${esc(dateText(x.day, lang))}</li>`).join("\n")}
<li><a href="${homeOf(lang)}#rules">${T("All rules and their sources", "كل القواعد ومصادرها")}</a></li></ul></section>`;
  const rr = raceRecovery(r.distance, r.km);
  const faq = [
    [T(`When is ${r.name}?`, `متى يقام ${nm}؟`), T(`${when}, in ${place}${host ? `, according to the announcement on ${host}` : ""}. Check the details with the organizer.`, `يوم ${when} في ${place}${host ? `، بحسب الإعلان المنشور في ${host}` : ""}. تحقق من التفاصيل مع المنظم.`)],
    [T(`How many weeks do I need to prepare for ${r.name}?`, `كم أسبوعا أحتاج للاستعداد لـ${nm}؟`), T(`An Arabian Method plan builds ${an(RACE_DIST[r.distance][0])} over at least ${minW} weeks (coach practice from published plans). With less time, the plan aims to bring you to the finish safely.`, `تبني خطة المنهج العربي الاستعداد لـ${RACE_DIST[r.distance][1]} على مدى ${weeksAr(minW)} على الأقل (ممارسة تدريبية مأخوذة من خطط منشورة). وإذا كان الوقت أقل، تهدف الخطة إلى إيصالك إلى خط النهاية بأمان.`)],
    [T(`When can I train hard again after ${r.name}?`, `متى أستطيع التدريب بقوة بعد ${nm}؟`), recoveryText(T, r, rr)],
    [T(`Can Arabian Method write my plan for ${r.name}?`, `هل يكتب المنهج العربي خطتي لـ${nm}؟`), T("Yes. Choose the race from the list when you set up your plan. Membership is free, and no payment details are needed.", "نعم. اختر السباق من القائمة عند إعداد خطتك. العضوية مجانية، ولا حاجة إلى بيانات دفع.")],
  ];
  const crumbs = [[T("Arabian Method", "المنهج العربي"), SITE + homeOf(lang)], [T("Training plans", "خطط التدريب"), urlOf("/plans/", lang)], [nm, urlOf(pathEn, lang)]];
  const c = COUNTRY[r.country];
  // The event label describes the race itself, never the plan: Google does not allow a product or service to be marked as an event.
  const evDesc = T(`${r.name} is ${an(dn)}${/^\d+ km$/.test(dn) ? " race" : ""} on ${when} in ${place}${r.organizer ? `, organized by ${r.organizer}` : ""}.`,
    `${nm}: ${dn} يوم ${when} في ${place}${r.organizer ? `، من تنظيم ${r.organizer}` : ""}.`);
  const ev = { "@context": "https://schema.org", "@type": "SportsEvent", name: nm, description: evDesc, startDate: r.day, endDate: r.day, sport: RACE_DIST[r.distance][0],
    eventStatus: "https://schema.org/EventScheduled", eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode", url: urlOf(pathEn, lang), inLanguage: lang,
    location: { "@type": "Place", name: place, address: { "@type": "PostalAddress", ...(r.city ? { addressLocality: r.city } : {}), addressCountry: c ? c[0] : r.country } },
    ...(r.organizer ? { organizer: { "@type": "Organization", name: r.organizer, ...(r.source_url ? { url: r.source_url } : {}) } } : {}), image: `${SITE}/og-arabian-method.jpg` };
  const body = [facts, plan, rules, faqBlock(faq, lang), previewBlock(r.distance, r.day, lang, !!PREVIEW_OF[r.distance]), rel].join("\n");
  return frame({ lang, pathEn, title, desc, h1: T(`${r.name}: training plan`, `خطة تدريب ${nm}`),
    lead: T(`${when}, ${place}. ${An(dn)}. What a plan for this race looks like, with each rule and its source.`, `${when}، ${place}. ${dn}. كيف تبدو خطة التدريب لهذا السباق، مع كل قاعدة ومصدرها.`),
    body, lds: [ev, faqLd(faq), crumbsLd(crumbs), serviceLd(lang)], crumbs, view: "race_page" });
}
const recoveryText = (T, r, rr) => T(`Under rule 17.1, sessions stay easy for the first ${rr.easy} days after ${an(RACE_DIST[r.distance][0])}, and the first hard session comes after day ${rr.noHard}.${rr.noRun ? ` There is no running for the first ${rr.noRun} days.` : ""}`, `وفق القاعدة 17.1، تبقى الحصص سهلة في أول ${daysAr(rr.easy)} بعد ${RACE_DIST[r.distance][1]}، ولا تأتي أول حصة شاقة إلا بعد اليوم ${rr.noHard}.${rr.noRun ? ` ولا جري في أول ${daysAr(rr.noRun)}.` : ""}`);
const an = (w) => (/^(8|11|18|[aeiou])/i.test(w) ? "an " : "a ") + w;
const An = (w) => an(w).replace(/^a/, "A");
function addDays(d, n) { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }

// ---------- distance pages ----------
function distPage(d, lang, races) {
  const T = pick(lang), ar = lang === "ar", pathEn = `/plans/${d.slug}/`, minW = MIN_WEEKS[d.key], [tA, tB] = TAPER_DAYS[TAPER_CLASS(d.key)], rr = raceRecovery(d.key);
  const Name = d.en.charAt(0).toUpperCase() + d.en.slice(1);
  const title = T(`${Name} training plan, free and adjusted every day | Arabian Method`, `خطة تدريب مجانية لـ${d.ar} تتعدل كل يوم | المنهج العربي`);
  const desc = T(`A free ${d.en} training plan built on published research: at least ${minW} weeks to prepare, at most two hard sessions a week, a ${tA} to ${tB} day taper. See your first week.`,
    `خطة تدريب مجانية لـ${d.ar} مبنية على الأبحاث المنشورة: ${weeksAr(minW)} على الأقل للاستعداد، وحصتان شاقتان على الأكثر في الأسبوع، وتخفيف من ${tA} إلى ${tB} يوما. شاهد أسبوعك الأول.`);
  const intro = `<section class="intro"><p>${esc(T(`${An(d.en)} is ${d.legs[0]}. An Arabian Method plan for it is built from your race date, the days you can train and the hours you train now, and it changes every day with your sleep, your resting heart rate and the heat where you train. Each rule below names its source and how strong the evidence is.`,
  `${d.ar} يعني ${d.legs[1]}. تُبنى خطة المنهج العربي له من تاريخ سباقك والأيام التي تستطيع التدريب فيها وساعات تدريبك الحالية، وتتغير كل يوم بحسب نومك ونبض راحتك والحرارة حيث تتدرب. تذكر كل قاعدة أدناه مصدرها ومدى قوة الدليل عليها.`))}</p></section>`;
  const rules = rulesFor(d.key).map((x) => ruleBlock(x, lang)).join("\n");
  const mine = races.filter((x) => x.distance === d.key);
  const raceList = mine.length ? `<section class="rel"><h2>${T(`Upcoming ${d.en} races`, `سباقات ${d.short_ar} القادمة`)}</h2><ul>${mine.map((x) => `<li><a href="${ar ? "/ar" : ""}/races/${x.slug}/">${esc(raceName(x, lang))}</a>, ${esc(dateText(x.day, lang))}, ${esc(placeOf(x, lang))}</li>`).join("")}</ul></section>` : "";
  const others = `<section class="rel"><h2>${T("Other distances", "مسافات أخرى")}</h2><ul class="chips">${DIST.filter((x) => x !== d).map((x) => `<li><a href="${ar ? "/ar" : ""}/plans/${x.slug}/">${esc(T(x.en.charAt(0).toUpperCase() + x.en.slice(1), x.ar))}</a></li>`).join("")}</ul><p><a href="${homeOf(lang)}#rules">${T("All rules and their sources", "كل القواعد ومصادرها")}</a></p></section>`;
  const faq = [
    [T(`How many weeks do I need to train for ${an(d.en)}?`, `كم أسبوعا أحتاج للتدريب لـ${d.ar}؟`), T(`An Arabian Method plan builds ${an(d.en)} over at least ${minW} weeks, a length taken from published coach plans (coach practice). With less time, the plan aims to bring you to the finish safely.`, `تبني خطة المنهج العربي الاستعداد لـ${d.ar} على مدى ${weeksAr(minW)} على الأقل، وهي مدة مأخوذة من الخطط المنشورة للمدربين (ممارسة تدريبية). وإذا كان الوقت أقل، تهدف الخطة إلى إيصالك إلى خط النهاية بأمان.`)],
    [T("How many hard sessions a week?", "كم حصة شاقة في الأسبوع؟"), T("At most two, at least 48 hours apart, with at least 75% of training time at low intensity (Seiler 2010 and later work, widely accepted). From age 45 they are at least 72 hours apart, and a first week holds at most one.", "حصتان على الأكثر بينهما 48 ساعة على الأقل، مع ما لا يقل عن 75٪ من وقت التدريب بشدة منخفضة (Seiler 2010 وأعمال لاحقة، مقبول على نطاق واسع). ومن سن الخامسة والأربعين يفصل بينهما 72 ساعة على الأقل، ولا يتضمن الأسبوع الأول إلا حصة واحدة على الأكثر.")],
    [T(`How long is the taper before ${an(d.en)}?`, `كم تستمر فترة التخفيف قبل ${d.ar}؟`), T(`${tA} to ${tB} days, with volume down 41 to 60% and the intensity kept (Wang and colleagues 2023, a meta-analysis${TAPER_CLASS(d.key) === "long" ? "; the longer taper is coach practice" : ""}).`, `من ${tA} إلى ${tB} يوما، مع خفض الحجم بنسبة 41 إلى 60٪ والإبقاء على الشدة (Wang وزملاؤه 2023، تحليل تجميعي${TAPER_CLASS(d.key) === "long" ? "، أما التخفيف الأطول فممارسة تدريبية" : ""}).`)],
    [T(`When can I train hard again after ${an(d.en)}?`, `متى أستطيع التدريب بقوة بعد ${d.ar}؟`), T(`Sessions stay easy for the first ${rr.easy} days and the first hard session comes after day ${rr.noHard}${rr.noRun ? `, with no running for the first ${rr.noRun} days` : ""} (Arabian Method rule 17.1).`, `تبقى الحصص سهلة في أول ${daysAr(rr.easy)}، ولا تأتي أول حصة شاقة إلا بعد اليوم ${rr.noHard}${rr.noRun ? `، ولا جري في أول ${daysAr(rr.noRun)}` : ""} (القاعدة 17.1 في المنهج العربي).`)],
    [T("Is the plan free?", "هل الخطة مجانية؟"), T("Yes. Membership is free, and no payment details are needed.", "نعم. العضوية مجانية، ولا حاجة إلى بيانات دفع.")],
  ];
  const crumbs = [[T("Arabian Method", "المنهج العربي"), SITE + homeOf(lang)], [T("Training plans", "خطط التدريب"), urlOf("/plans/", lang)], [T(Name, d.ar), urlOf(pathEn, lang)]];
  const body = [intro, rules, faqBlock(faq, lang), previewBlock(d.key, "", lang, false), raceList, others].join("\n");
  return frame({ lang, pathEn, title, desc, h1: T(`${Name} training plan`, `خطة تدريب ${d.ar}`),
    lead: T(`Free, written for your days and your hours, and checked against fixed rules from published research before it reaches you.`, `مجانية، ومكتوبة لأيامك وساعاتك، وتُفحص وفق قواعد ثابتة من الأبحاث المنشورة قبل أن تصلك.`),
    body, lds: [serviceLd(lang), faqLd(faq), crumbsLd(crumbs)], crumbs, view: "plan_page" });
}

function hubPage(lang, races) {
  const T = pick(lang), ar = lang === "ar", pre = ar ? "/ar" : "";
  const byMonth = new Map(); for (const r of races) { const m = r.day.slice(0, 7); if (!byMonth.has(m)) byMonth.set(m, []); byMonth.get(m).push(r); }
  const dl = `<section class="rel"><h2>${T("Plans by distance", "الخطط حسب المسافة")}</h2><ul class="cards">${DIST.map((d) => `<li><a href="${pre}/plans/${d.slug}/"><b>${esc(T(d.en.charAt(0).toUpperCase() + d.en.slice(1), d.ar))}</b><span>${esc(T(`At least ${MIN_WEEKS[d.key]} weeks to prepare`, `${weeksAr(MIN_WEEKS[d.key])} على الأقل للاستعداد`))}</span></a></li>`).join("")}</ul></section>`;
  const rl = races.length ? `<section class="rel"><h2>${T("Upcoming races", "السباقات القادمة")}</h2><p class="small">${esc(T("Races from public announcements, from today on. Check each race with its organizer.", "سباقات من إعلانات منشورة، من اليوم فصاعدا. تحقق من كل سباق مع منظمه."))}</p>${[...byMonth].map(([m, rs]) => `<h3>${esc(monthText(m + "-01", lang))}</h3><ul>${rs.map((x) => `<li><a href="${pre}/races/${x.slug}/">${esc(raceName(x, lang))}</a>, ${esc(dateText(x.day, lang))}, ${esc(placeOf(x, lang))}</li>`).join("")}</ul>`).join("")}</section>` : "";
  const crumbs = [[T("Arabian Method", "المنهج العربي"), SITE + homeOf(lang)], [T("Training plans", "خطط التدريب"), urlOf("/plans/", lang)]];
  const list = { "@context": "https://schema.org", "@type": "ItemList", name: T("Arabian Method training plans", "خطط التدريب في المنهج العربي"), itemListElement: DIST.map((d, i) => ({ "@type": "ListItem", position: i + 1, url: urlOf(`/plans/${d.slug}/`, lang), name: T(d.en, d.ar) })) };
  const faq = [[T("Is the plan free?", "هل الخطة مجانية؟"), T("Yes. Membership is free, and no payment details are needed.", "نعم. العضوية مجانية، ولا حاجة إلى بيانات دفع.")],
    [T("Where do the rules come from?", "من أين تأتي القواعد؟"), T("From peer reviewed studies and the published methods of established coaches. Each rule on these pages names its source and how strong the evidence is.", "من دراسات محكّمة ومن المناهج المنشورة لمدربين معتمدين. تذكر كل قاعدة في هذه الصفحات مصدرها ومدى قوة الدليل عليها.")]];
  const cal = `<section class="rel"><h2>${T("Gulf sports calendar", "تقويم الخليج الرياضي")}</h2><p>${T("Events with their registration links and group training open to the public, in six Gulf countries.", "فعاليات مع روابط التسجيل، وتدريبات جماعية مفتوحة للجمهور، في ست دول خليجية.")}</p><p><a href="${pre}/calendar/">${T("Open the calendar", "افتح التقويم")}</a></p></section>`;
  const body = [dl, cal, rl, faqBlock(faq, lang), previewBlock("half_marathon", "", lang, false)].join("\n");
  return frame({ lang, pathEn: "/plans/", title: T("Free running and triathlon training plans | Arabian Method", "خطط تدريب مجانية للجري والترايثلون | المنهج العربي"),
    desc: T("Free training plans for 5 km to the full distance triathlon, and for upcoming races in the Gulf, built on published research and adjusted every day.", "خطط تدريب مجانية من ٥ كم حتى الترايثلون بالمسافة الكاملة، وللسباقات القادمة في الخليج، مبنية على الأبحاث المنشورة وتتعدل كل يوم."),
    h1: T("Training plans", "خطط التدريب"), lead: T("Choose a distance or a race to see what its plan looks like, with each rule and its source.", "اختر مسافة أو سباقا لترى كيف تبدو خطته، مع كل قاعدة ومصدرها."),
    body, lds: [serviceLd(lang), list, faqLd(faq), crumbsLd(crumbs)], crumbs, view: "plans_hub" });
}

// ---------- read, write ----------
async function readRaces() {
  const f = opt("--races");
  let rows;
  if (f) rows = JSON.parse(fs.readFileSync(f, "utf8"));
  else {
    const js = fs.readFileSync(path.join(ROOT, "coach.js"), "utf8");
    const url = (js.match(/supabaseUrl:\s*"([^"]+)"/) || [])[1], key = (js.match(/supabaseKey:\s*"([^"]+)"/) || [])[1];
    if (!url || !key) throw new Error("public Supabase settings not found in coach.js");
    const q = `${url}/rest/v1/race_events?select=id,name,name_ar,day,country,city,distance,km,organizer,source_url,calendar_key&active=eq.true&day=gte.${TODAY}&order=day.asc,id.asc`;
    const r = await fetch(q, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!r.ok) throw new Error(`race_events ${r.status} ${await r.text()}`);
    rows = await r.json();
  }
  return rows.filter((r) => r && r.name && /^\d{4}-\d{2}-\d{2}$/.test(r.day) && r.day >= TODAY && RACE_DIST[r.distance]).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.id - b.id));
}
async function readCalendar() {
  const f = opt("--calendar");
  if (f) return JSON.parse(fs.readFileSync(f, "utf8"));
  if (opt("--races")) return [];
  const js = fs.readFileSync(path.join(ROOT, "coach.js"), "utf8");
  const url = (js.match(/supabaseUrl:\s*"([^"]+)"/) || [])[1], key = (js.match(/supabaseKey:\s*"([^"]+)"/) || [])[1];
  const cols = "item_key,kind,name,name_ar,sport,details,details_ar,country,city,city_ar,venue,venue_ar,day,end_day,weekday,start_time,valid_from,valid_until,skip_days,map_url,link_url,link_type,sold_out,women_only,free,organizer,group_since,checked_at";
  const r = await fetch(`${url}/rest/v1/calendar_items?select=${cols}&order=day.asc,start_time.asc,name.asc`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!r.ok) throw new Error(`calendar_items ${r.status} ${await r.text()}`);
  return await r.json();
}
// The results section: every active row of public.result_events (tools/pages/results.mjs).
async function readResults() {
  const f = opt("--results");
  if (f) return JSON.parse(fs.readFileSync(f, "utf8"));
  if (opt("--races") || opt("--calendar")) return [];
  const js = fs.readFileSync(path.join(ROOT, "coach.js"), "utf8");
  const url = (js.match(/supabaseUrl:\s*"([^"]+)"/) || [])[1], key = (js.match(/supabaseKey:\s*"([^"]+)"/) || [])[1];
  const cols = "id,slug,calendar_key,name,name_ar,day,country,city,city_ar,sport,distances,organizer,platform,results_url,expected_platform,status,finishers";
  const out = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${url}/rest/v1/result_events?select=${cols}&active=eq.true&order=day.desc,id.asc`, { headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + 999}` } });
    if (!r.ok) throw new Error(`result_events ${r.status} ${await r.text()}`);
    const part = await r.json(); out.push(...part); if (part.length < 1000) break;
  }
  return out;
}
function write(rel, html) { const p = path.join(OUT, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, html); }
function clean(dir) { const p = path.join(OUT, dir); if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true }); }

const races = await readRaces();
raceSlugs(races);
// The race folders belong to this script and are written again below, the pages of passed races included.
clean("races"); clean("ar/races");
const items = await readCalendar();
eventSlugs(items);
// Addresses stay as published, and a race or an event that has taken place keeps a short page (tools/pages/passed.mjs).
const REC = readPublished(OUT, ROOT);
const events = items.filter((x) => x.kind === "event" && x.slug);
const passedRaces = settle(REC.races, races, "id", TODAY);
const passedEvents = items.length ? settle(REC.events, events, "item_key", TODAY) : [];
for (const k of REC.cities) KEEP_CITIES.add(k);
if (items.length) REC.cities = [...new Set([...REC.cities, ...bigCities(items).map((x) => x.join("|"))])];
const PH = { esc, arD, pick, frame, faqBlock, faqLd, crumbsLd, serviceLd, urlOf, homeOf, dateText, SITE, COUNTRY, previewBlock, PREVIEW_OF, nameOf: raceName, distOf: distName, cityAr: (c) => CITY_AR[c] || c, planOf: (r) => DIST_BY_KEY[r.distance],
  recoveryOf: (r, lang) => { const T = pick(lang), rr = raceRecovery(r.distance, r.km); return [T("When can I train hard again after this race?", "متى أستطيع التدريب بقوة بعد هذا السباق؟"), recoveryText(T, r, rr)]; } };
// The public Supabase address and key, for the suggestion form on the calendar page.
const SB = (() => { const js = fs.readFileSync(path.join(ROOT, "coach.js"), "utf8"); return { url: (js.match(/supabaseUrl:\s*"([^"]+)"/) || [])[1] || "", key: (js.match(/supabaseKey:\s*"([^"]+)"/) || [])[1] || "" }; })();
// The generated calendar folders belong to this script: the Arabic calendar, the event pages and one folder for each country.
if (items.length) { clean("ar/calendar"); clean("calendar/events"); for (const c of Object.keys(COUNTRY)) clean(`calendar/${countrySlug(c)}`); }
const resultRows = await readResults();
const calSlug = Object.fromEntries(events.map((x) => [x.item_key, x.slug]));
for (const x of resultRows) x.calendar_slug = calSlug[x.calendar_key] || null;
const pages = [], calPaths = [];
for (const lang of ["en", "ar"]) {
  const pre = lang === "ar" ? "ar/" : "";
  const ch = { esc, arD, pick, frame, faqBlock, faqLd, crumbsLd, serviceLd, urlOf, homeOf, dateText, monthText, SITE, COUNTRY, SB };
  if (resultRows.length) write(`${pre}results/index.html`, resultsPage({ rows: resultRows, lang, today: TODAY, h: ch }));
  if (items.length) {
    write(`${pre}calendar/index.html`, calendarPage({ items, races, lang, today: TODAY, h: ch }));
    write(`${pre}calendar/add/index.html`, calendarAddPage({ items, lang, today: TODAY, h: ch }));
    for (const pg of calendarExtraPages({ items, races, lang, today: TODAY, h: ch })) { write(`${pre}${pg.pathEn.slice(1)}index.html`, pg.html); if (lang === "en") calPaths.push(pg.pathEn); }
  }
  write(`${pre}plans/index.html`, hubPage(lang, races));
  for (const d of DIST) write(`${pre}plans/${d.slug}/index.html`, distPage(d, lang, races));
  for (const r of races) write(`${pre}races/${r.slug}/index.html`, racePage(r, lang, races));
  for (const [from, to] of Object.entries(REC.moved)) write(`${pre}${from.slice(1)}index.html`, movedPage(to, lang, PH));
  for (const r of passedRaces) write(`${pre}races/${r.slug}/index.html`, passedPage(r, lang, "races", races.filter((x) => x.distance === r.distance).slice(0, 8), PH).html);
  for (const x of passedEvents) write(`${pre}calendar/events/${x.slug}/index.html`, passedPage(x, lang, "events", events.filter((y) => y.country === x.country).slice(0, 8), PH).html);
}
pages.push(...(resultRows.length ? ["/results/"] : []), ...(items.length ? ["/calendar/", "/calendar/add/", ...calPaths] : []), "/plans/", ...DIST.map((d) => `/plans/${d.slug}/`), ...races.map((r) => `/races/${r.slug}/`), ...passedRaces.map((r) => `/races/${r.slug}/`), ...passedEvents.map((x) => `/calendar/events/${x.slug}/`));
writePublished(OUT, REC);

// The sitemap: everything between the two markers is rewritten; the rest of the file is kept.
const smPath = path.join(OUT, "sitemap.xml");
let sm = fs.existsSync(smPath) ? fs.readFileSync(smPath, "utf8") : fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
const START = "<!-- GENERATED-PAGES-START (tools/pages/build.mjs) -->", END = "<!-- GENERATED-PAGES-END -->";
const entry = (p) => ["en", "ar"].map((l) => `  <url><loc>${urlOf(p, l)}</loc><xhtml:link rel="alternate" hreflang="en" href="${urlOf(p, "en")}"/><xhtml:link rel="alternate" hreflang="ar" href="${urlOf(p, "ar")}"/></url>`).join("\n");
const block = `${START}\n${pages.map(entry).join("\n")}\n  ${END}`;
if (sm.includes(START)) sm = sm.replace(new RegExp(`${START.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[\\s\\S]*?${END}`), block);
else sm = sm.replace("</urlset>", `  ${block}\n</urlset>`);
fs.writeFileSync(smPath, sm);
console.log(JSON.stringify({ today: TODAY, calendar: items.length, races: races.length, passed_races: passedRaces.length, passed_events: passedEvents.length, distance_pages: DIST.length, pages: pages.length * 2 }));
