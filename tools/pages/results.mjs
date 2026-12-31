// Results (31 December 2026): /results/ and /ar/results/. One place for the results of running and triathlon events in the six
// Gulf countries, read from public.result_events (db-applied/results.sql). Every held event is listed with a button to its
// official results. A full list of names is shown on this page only for an event whose organizer or timing company agreed
// (permission granted), from public.results through the function search_results. results/results.css and results/results.js
// are written by hand. The weekly scheduled tasks fill result_events; this file never writes to the database.
// On the Arabic page an event keeps the name its organizer wrote, in English, unless name_ar is filled (Dr. Saqer's decision of
// 31 December 2026, so that no name is translated wrongly); places, sports, dates and every other text are in Arabic.
// The form "Is your result missing?" (#missing) adds one row to public.result_requests (db-applied/result_requests.sql).
export const RVER = "20261231e";
export const PLATFORM = { sporthive: "MYLAPS Sporthive", raceresult: "RACE RESULT", mika: "Mika Timing", hopasports: "Hopasports", ironman: "IRONMAN", worldtriathlon: "World Triathlon", premieronline: "Premier Online", own: ["the organizer's website", "موقع المنظم"], other: ["the organizer's website", "موقع المنظم"] };
const SPORTS = { run: ["Running", "جري"], trail: ["Trail running", "جري في الطبيعة"], triathlon: ["Triathlon", "ترايثلون"], duathlon: ["Duathlon", "دواثلون"], aquathlon: ["Aquathlon", "أكواثلون"] };
const ORDER = ["Bahrain", "Saudi Arabia", "United Arab Emirates", "Qatar", "Kuwait", "Oman"];
const SHORT_AR = { "United Arab Emirates": "الإمارات" }, SHORT_EN = { "United Arab Emirates": "UAE" };
const DOW = [["Sun", "أحد"], ["Mon", "اثنين"], ["Tue", "ثلاثاء"], ["Wed", "أربعاء"], ["Thu", "خميس"], ["Fri", "جمعة"], ["Sat", "سبت"]];
// The distance drop down: a label and the pattern that finds it in an event's distances and name.
export const DISTS = [["5k", "5 km", "٥ كم", /\b5 ?k(m)?\b/i], ["10k", "10 km", "١٠ كم", /\b10 ?k(m)?\b/i], ["half", "Half marathon", "نصف ماراثون", /half|21(\.1)? ?k/i], ["marathon", "Marathon", "ماراثون", /(^|[^a-z])marathon(?! relay)|42(\.2)? ?k/i], ["ultra", "Ultramarathon", "ألترا ماراثون", /ultra|50 ?k|100 ?k|165/i], ["sprint", "Sprint triathlon", "ترايثلون سبرنت", /sprint/i], ["olympic", "Olympic triathlon", "ترايثلون أولمبي", /olympic|standard distance/i], ["703", "70.3 triathlon", "ترايثلون ٧٠٫٣", /70\.3|113/], ["full", "Full distance triathlon", "ترايثلون بالمسافة الكاملة", /full distance|ironman (?!70)/i]];
const distKeys = (x) => { const t = `${x.distances || ""} ${x.name}`.replace(/half marathon/gi, "half"); const full = `${x.distances || ""} ${x.name}`;
  return DISTS.filter(([k, , , re]) => (k === "marathon" ? re.test(t) : re.test(full))).map(([k]) => k).join(" "); };

export function resultsPage({ rows, lang, today, h }) {
  const { esc, arD, pick, frame, faqBlock, faqLd, crumbsLd, serviceLd, urlOf, homeOf, monthText, COUNTRY, SITE, SB } = h;
  const T = pick(lang), ar = lang === "ar", pre = ar ? "/ar" : "", sep = ar ? "، " : ", ", pathEn = "/results/", N = (v) => (ar ? arD(String(v)) : String(v));
  const country = (c) => (ar ? SHORT_AR[c] || COUNTRY[c][1] : SHORT_EN[c] || c);
  const nm = (en, a) => (!ar ? esc(en) : a ? esc(arD(a)) : `<bdi dir="ltr">${esc(en)}</bdi>`);
  const plat = (p) => { const v = PLATFORM[p]; return !v ? "" : Array.isArray(v) ? v[ar ? 1 : 0] : `<bdi dir="ltr">${v}</bdi>`; };
  const badge = (d) => { const dt = new Date(d + "T00:00:00Z"); return `<span class="dt2"><b>${N(dt.getUTCDate())}</b><span>${DOW[dt.getUTCDay()][ar ? 1 : 0]}</span></span>`; };
  const where = (x) => { const s = [ar ? x.city_ar || x.city : x.city, country(x.country)].filter(Boolean).join(sep); return ar ? `<bdi>${esc(s)}</bdi>` : esc(s); };
  const dist = (x) => (x.distances ? `<bdi dir="ltr">${esc(x.distances)}</bdi>` : "");
  const past = rows.filter((x) => x.day <= today && x.status !== "expected" || (x.day < today)).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.name.localeCompare(b.name)));
  const coming = rows.filter((x) => x.day >= today && x.status === "expected").sort((a, b) => (a.day < b.day ? -1 : 1)).slice(0, 12);
  const row = (x) => {
    const state = x.status === "imported" ? "i" : x.results_url ? "l" : x.status === "none" ? "n" : "d";
    const line = state === "i" ? T("Full results on this page", "النتائج الكاملة في هذه الصفحة") : state === "l" ? T("Results on ", "النتائج على ") + plat(x.platform) : state === "n" ? T("No results were published", "لم تُنشر نتائج") : T("We are still looking for these results", "ما زلنا نبحث عن هذه النتائج");
    const btn = state === "i" ? `<button type="button" class="go r" data-ev="${x.id}">${T("See results", "اعرض النتائج")}</button>` : state === "l" ? `<a class="go r" href="${esc(x.results_url)}" target="_blank" rel="noopener nofollow">${T("Official results", "النتائج الرسمية")}</a>` : "";
    const search = [x.name, x.name_ar, x.city, x.city_ar, x.country, country(x.country), x.organizer, SPORTS[x.sport][0], SPORTS[x.sport][1]].filter(Boolean).join(" ").toLowerCase();
    return `<article class="ev rv" id="e-${esc(x.slug)}" data-id="${x.id}" data-c="${esc(x.country)}" data-cy="${esc(x.city || "")}" data-sp="${x.sport}" data-m="${x.day.slice(0, 7)}" data-ds="${distKeys(x)}" data-st="${state}" data-a="${esc(search)}"><div class="evd">${badge(x.day)}<span class="evt"><span class="evn">${nm(x.name, x.name_ar)}</span><span class="evp">${where(x)}${sep}${SPORTS[x.sport][ar ? 1 : 0]}${x.distances ? sep + dist(x) : ""}</span><span class="rp s-${state}">${line}</span></span></div><div class="eva">${btn}</div></article>`;
  };
  let m = "", list = "";
  for (const x of past) { const k = x.day.slice(0, 7); if (k !== m) { m = k; list += `<h3 class="mt" data-m="${k}">${esc(monthText(k + "-01", lang))}</h3>`; } list += row(x); }
  const months = [...new Set(past.map((x) => x.day.slice(0, 7)))];
  const cities = {}; for (const x of past) if (x.city) (cities[x.country] = cities[x.country] || new Map()).set(x.city, ar ? x.city_ar || x.city : x.city);
  const o = (v, t) => `<option value="${esc(v)}">${t}</option>`;
  const nLinked = past.filter((x) => x.results_url || x.status === "imported").length;
  const D = { today, url: SB.url, key: SB.key, ar, cities: Object.fromEntries(Object.entries(cities).map(([c, mm]) => [c, [...mm].sort((a, b) => a[1].localeCompare(b[1]))])),
    t: { all: T("All cities", "كل المدن"), none: T("No event fits these choices.", "لا توجد فعالية تطابق هذه الاختيارات."), count: T("{n} events", "{n} فعالية"), one: T("1 event", "فعالية واحدة"),
      searching: T("Searching the full lists", "جار البحث في القوائم الكاملة"), found: T("{n} results in the full lists on this page", "{n} نتيجة في القوائم الكاملة في هذه الصفحة"),
      nofound: T("No one with that name is in the full lists on this page yet. Most races keep their results with their timing company: open the race below with Official results and search your name there.", "لا يوجد هذا الاسم في القوائم الكاملة في هذه الصفحة حتى الآن. معظم السباقات تحفظ نتائجها لدى شركة التوقيت: افتح السباق أدناه من زر النتائج الرسمية وابحث عن اسمك هناك."),
      fail: T("The search could not be reached. Please try again.", "تعذر الوصول إلى البحث. حاول مرة أخرى."), more: T("Show more", "اعرض المزيد"), back: T("Back to all events", "العودة إلى كل الفعاليات"),
      th: [T("Place", "المركز"), T("Name", "الاسم"), T("Race", "السباق"), T("Category", "الفئة"), T("Time", "الزمن"), T("Event", "الفعالية")], allr: T("All races", "كل السباقات"), allc: T("All categories", "كل الفئات"), allg: T("Men and women", "رجال وسيدات"), men: T("Men", "رجال"), women: T("Women", "سيدات"),
      msent: T("Thank you. We will look for the official results of this race and add it to this page when we find them.", "شكرا لك. سنبحث عن النتائج الرسمية لهذا السباق ونضيفه إلى هذه الصفحة عندما نجدها."),
      mneed: T("Please write the name of the race, its date and its country.", "اكتب اسم السباق وتاريخه ودولته."), mlink: T("The link must start with https://", "يجب أن يبدأ الرابط بـ https://"),
      mfail: T("This could not be sent. Please try again later.", "تعذر الإرسال. حاول مرة أخرى لاحقا."), mhere: T("This race looks like one already listed here:", "يبدو أن هذا السباق مدرج هنا:"),
      dnf: T("Did not finish", "لم يكمل"), dns: T("Did not start", "لم يبدأ"), dq: T("Disqualified", "مستبعد"), bib: T("Bib", "رقم الصدر") } };
  const faq = [
    [T("Why do some races open another website?", "لماذا تفتح بعض السباقات موقعا آخر؟"), T("Each organizer publishes its results with its own timing company. We list every race here with the official results, and we copy a full list of names onto this page only when the organizer or the timing company has agreed.", "ينشر كل منظم نتائجه لدى شركة التوقيت التي يتعامل معها. نُدرج هنا كل سباق مع نتائجه الرسمية، ولا ننقل قائمة الأسماء الكاملة إلى هذه الصفحة إلا بموافقة المنظم أو شركة التوقيت.")],
    [T("How soon do results appear after a race?", "متى تظهر النتائج بعد السباق؟"), T("We look for the results of every listed race in the week after it is held, and again each week until they are found.", "نبحث عن نتائج كل سباق مدرج في الأسبوع الذي يلي إقامته، ثم كل أسبوع حتى نجدها.")],
    [T("I organize or time a race. Can the full results be searched here?", "أنظم سباقا أو أتولى توقيته. هل يمكن البحث في نتائجه الكاملة هنا؟"), T("Yes, free of charge. Write to contact@arabianmethod.com with the results file or a results link from your timing software, and your race becomes searchable by name, category and distance.", "نعم، ومجانا. اكتب إلى contact@arabianmethod.com وأرفق ملف النتائج أو رابط النتائج من برنامج التوقيت، ليصبح سباقك قابلا للبحث بالاسم والفئة والمسافة.")],
    [T("How do I have my name taken off this page?", "كيف أطلب حذف اسمي من هذه الصفحة؟"), T("Write to contact@arabianmethod.com with the race and your name, and we remove it from the lists kept on this page. For a list on a timing company's website, ask the race organizer.", "اكتب إلى contact@arabianmethod.com واذكر السباق واسمك، وسنحذفه من القوائم المحفوظة في هذه الصفحة. أما القائمة الموجودة في موقع شركة التوقيت فاطلب حذفها من منظم السباق.")],
    [T("A race is missing. What can I do?", "هناك سباق ناقص. ماذا أفعل؟"), T("Fill in the form \"Is your result missing?\" on this page with the race, its date and its place. We look for the official results and add the race here when we find them.", "املأ نموذج «هل نتيجتك ناقصة؟» في هذه الصفحة باسم السباق وتاريخه ومكانه. نبحث عن النتائج الرسمية ونضيف السباق هنا عندما نجدها.")],
  ];
  const body = `<div class="filters rfil" id="rfil">
<div class="find big"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="rq" type="search" autocomplete="off" enterkeyhint="search" placeholder="${T("Your name, a race or a city", "اسمك أو اسم سباق أو مدينة")}" aria-label="${T("Search by first name, last name, race or city", "ابحث بالاسم الأول أو اسم العائلة أو السباق أو المدينة")}"></div>
<div class="chips" role="group" aria-label="${T("Country", "الدولة")}"><button type="button" data-c="" aria-pressed="true">${T("All countries", "كل الدول")}</button>${ORDER.map((c) => `<button type="button" data-c="${c}" aria-pressed="false">${country(c)}</button>`).join("")}</div>
<div class="more"><label>${T("Sport", "الرياضة")} <select id="rsp">${o("", T("All sports", "كل الرياضات"))}${Object.entries(SPORTS).map(([k, v]) => o(k, v[ar ? 1 : 0])).join("")}</select></label>
<label>${T("Distance", "المسافة")} <select id="rds">${o("", T("All distances", "كل المسافات"))}${DISTS.map(([k, en, a]) => o(k, ar ? a : en)).join("")}</select></label>
<label>${T("Month", "الشهر")} <select id="rm">${o("", T("All months", "كل الشهور"))}${months.map((k) => o(k, esc(monthText(k + "-01", lang)))).join("")}</select></label>
<label>${T("City", "المدينة")} <select id="rcy" disabled>${o("", T("All cities", "كل المدن"))}</select></label></div></div>
<section id="people" class="people" aria-live="polite" hidden></section>
<section id="evfull" class="people" hidden></section>
<section id="evs" aria-labelledby="evh"><div class="lhead"><h2 id="evh">${T("Races and their results", "السباقات ونتائجها")}</h2><span id="rcount" class="small"></span></div>
<p class="small">${T(`${past.length} running and triathlon events since January ${months.length ? months[months.length - 1].slice(0, 4) : today.slice(0, 4)}, ${nLinked} with their results.`, `${past.length} فعالية جري وترايثلون منذ يناير ${months.length ? months[months.length - 1].slice(0, 4) : today.slice(0, 4)}، منها ${nLinked} مع نتائجها.`)}</p>
<p class="small"><a class="plainlink" href="#missing">${T("Is your result missing? Tell us which race.", "هل نتيجتك ناقصة؟ أخبرنا أي سباق.")}</a></p>
<div id="rlist">${list}</div><p id="rnone" class="none" hidden></p></section>
<section class="miss" id="missing" aria-labelledby="missh"><h2 id="missh">${T("Is your result missing?", "هل نتيجتك ناقصة؟")}</h2>
<p>${T("If you cannot find a race you took part in, tell us which race it was. We look for its official results, and when we find them the race appears on this page.", "إذا لم تجد سباقا شاركت فيه، أخبرنا أي سباق كان. نبحث عن نتائجه الرسمية، وعندما نجدها يظهر السباق في هذه الصفحة.")}</p>
<form id="missform" novalidate>
<label class="w2">${T("Name of the race or event", "اسم السباق أو الفعالية")}<input name="event" maxlength="120" required autocomplete="off"></label>
<label>${T("Date of the race", "تاريخ السباق")}<input name="day" type="date" min="2015-01-01" max="${today}" required></label>
<label>${T("Country", "الدولة")}<select name="country" required><option value="">${T("Choose", "اختر")}</option>${ORDER.map((c) => o(c, country(c))).join("")}</select></label>
<label>${T("City or place (optional)", "المدينة أو المكان (اختياري)")}<input name="place" maxlength="80" autocomplete="off"></label>
<label>${T("Link to the results, if you have one (optional)", "رابط النتائج إن وجد (اختياري)")}<input name="link" type="url" maxlength="300" inputmode="url" placeholder="https://" dir="ltr" autocomplete="off"></label>
<label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
<p class="small w2">${T("The form asks for the race only. Please do not write your name or any personal details.", "النموذج يسأل عن السباق فقط. لا تكتب اسمك أو أي بيانات شخصية.")}</p>
<button type="submit" class="go r">${T("Send", "أرسل")}</button><p id="missmsg" class="missmsg w2" role="status" aria-live="polite"></p></form></section>
${coming.length ? `<section class="soon" aria-labelledby="soonh"><h2 id="soonh">${T("Next races", "السباقات القادمة")}</h2><p class="small">${T("Once a race is over we look for its results and add them here.", "بعد انتهاء السباق نبحث عن نتائجه ونضيفها هنا.")}</p>${coming.map((x) => `<article class="ev"><div class="evd">${badge(x.day)}<span class="evt"><span class="evn">${nm(x.name, x.name_ar)}</span><span class="evp">${esc(monthText(x.day, lang))}${sep}${where(x)}</span>${x.expected_platform && plat(x.expected_platform) ? `<span class="rp">${T("Results expected on ", "النتائج متوقعة على ")}${plat(x.expected_platform)}</span>` : ""}</span></div>${x.calendar_slug ? `<div class="eva"><a class="go" href="${pre}/calendar/events/${esc(x.calendar_slug)}/">${T("Event page", "صفحة الفعالية")}</a></div>` : ""}</article>`).join("")}<p class="cta2"><a class="plainlink" href="${pre}/calendar/">${T("See the whole calendar", "اعرض التقويم كاملا")}</a></p></section>` : ""}
${faqBlock(faq, lang)}`;
  const crumbs = [[T("Arabian Method", "المنهج العربي"), SITE + homeOf(lang)], [T("Results", "النتائج"), urlOf(pathEn, lang)]];
  return frame({ lang, pathEn, wide: true, view: "results", crumbs, lds: [serviceLd(lang), faqLd(faq), crumbsLd(crumbs)],
    title: T("Race results in the Gulf: running and triathlon | Arabian Method", "نتائج السباقات في الخليج: الجري والترايثلون | المنهج العربي"),
    desc: T("Results of marathons, running races and triathlons in Bahrain, Saudi Arabia, the UAE, Qatar, Kuwait and Oman, in one place. Search by name, race, city, sport, distance and month.", "نتائج الماراثونات وسباقات الجري والترايثلون في البحرين والسعودية والإمارات وقطر والكويت وعُمان في مكان واحد. ابحث بالاسم أو السباق أو المدينة أو الرياضة أو المسافة أو الشهر."),
    h1: T("Race results in the Gulf", "نتائج السباقات في الخليج"), lead: T("Running races and triathlons in the six Gulf countries, from 5 km races to marathons and full distance triathlons, with the results of each.", "سباقات الجري والترايثلون في دول الخليج الست، من سباقات ٥ كم إلى الماراثون والترايثلون بالمسافة الكاملة، مع نتائج كل سباق."),
    css: `\n<link rel="stylesheet" href="/calendar/calendar.css?v=20261231a">\n<link rel="stylesheet" href="/results/results.css?v=${RVER}">`,
    body: body + `\n<script type="application/json" id="res-data">${JSON.stringify(D).replace(/</g, "\\u003c")}</script>`, script: `\n<script src="/results/results.js?v=${RVER}"></script>` });
}
