// The Gulf sports calendar (30 December 2026): /calendar/ and /ar/calendar/, built by build.mjs from public.calendar_items.
// Events are orange and square, training is blue and round, so the two differ in shape and lightness as well as color.
// The page holds its data as JSON and calendar.js draws the month and the list; without scripts the plain list of events stays.
export const SPORT = { run: ["Run", "جري"], trail: ["Trail run", "جري في الطبيعة"], run_walk: ["Run and walk", "جري ومشي"], ride: ["Cycling", "دراجات"], swim: ["Swimming", "سباحة"], triathlon: ["Triathlon", "ترايثلون"], obstacle: ["Obstacle race", "سباق حواجز"], multi: ["Several sports", "رياضات متعددة"] };
const ORDER = ["Bahrain", "Saudi Arabia", "United Arab Emirates", "Qatar", "Kuwait", "Oman"];
const SHORT_AR = { "United Arab Emirates": "الإمارات" };
const OFFSET = { "United Arab Emirates": "+04:00", Oman: "+04:00" };

export function calendarPage({ items, races, lang, today, h }) {
  const { esc, arD, pick, frame, faqBlock, faqLd, crumbsLd, serviceLd, urlOf, homeOf, dateText, SITE, COUNTRY } = h;
  const T = pick(lang), ar = lang === "ar", pre = ar ? "/ar" : "", pathEn = "/calendar/";
  const country = (c) => (ar ? SHORT_AR[c] || COUNTRY[c][1] : c);
  // Latin names inside Arabic text stay left to right and keep their own digits.
  const nm = (en, a) => { if (!ar) return esc(en); if (!a) return `<bdi dir="ltr">${esc(en)}</bdi>`;
    return a.split(/([A-Za-z][A-Za-z0-9.]*)/).map((p, i) => (i % 2 ? `<bdi dir="ltr">${esc(p)}</bdi>` : esc(arD(p)))).join(""); };
  const LONG = ["ironman", "ultra", "70.3", "marathon", "olympic", "half_marathon", "15k", "sprint", "10k", "5k", "3k"];
  const plan = {};
  for (const r of races) if (r.calendar_key) { const b = plan[r.calendar_key]; if (!b || LONG.indexOf(r.distance) < LONG.indexOf(b.distance)) plan[r.calendar_key] = r; }
  const data = items.map((x) => {
    const place = [ar ? x.venue_ar || x.venue : x.venue, ar ? x.city_ar || x.city : x.city].filter(Boolean);
    const q = [x.venue, x.city, x.country].filter(Boolean).join(", ");
    return { k: x.kind[0], n: nm(x.name, x.name_ar), s: x.sport, d: ar ? nm(x.details || "", x.details_ar || (x.details ? null : "")) : esc(x.details || ""), c: x.country,
      p: esc(ar ? arD(place.join("، ")) : place.join(", ")), m: x.venue || x.map_url ? x.map_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : "",
      day: x.day, end: x.end_day, w: x.weekday, t: x.start_time ? x.start_time.slice(0, 5) : "", f: x.valid_from, u: x.valid_until, x: x.skip_days || [], l: x.link_url || "", lt: x.link_type, so: !!x.sold_out, wo: !!x.women_only, ct: esc((ar ? x.city_ar || x.city : x.city) || ""), a: [x.name, x.name_ar, x.city, x.city_ar, x.venue, x.venue_ar, x.country, x.organizer].filter(Boolean).join(" "), fr: x.free === true,
      tp: plan[x.item_key] ? `${pre}/races/${plan[x.item_key].slug}/` : "" };
  });
  const events = items.filter((x) => x.kind === "event");
  const checked = items.map((x) => x.checked_at).filter(Boolean).sort().pop();
  const upd = checked ? new Date(Date.parse(checked) + 3 * 3600e3).toISOString().slice(0, 10) : today;
  const placeText = (x) => [ar ? x.venue_ar || x.venue : x.venue, ar ? x.city_ar || x.city : x.city, country(x.country)].filter(Boolean).join(ar ? "، " : ", ");
  const plainList = events.map((x) => `<li>${x.link_url ? `<a href="${esc(x.link_url)}" rel="nofollow noopener">${nm(x.name, x.name_ar)}</a>` : nm(x.name, x.name_ar)}, ${esc(dateText(x.day, lang))}, ${esc(ar ? arD(placeText(x)) : placeText(x))}</li>`).join("\n");
  const kinds = `<div class="kinds" role="group" aria-label="${T("Show", "عرض")}"><button type="button" data-kind="" aria-pressed="true">${T("All", "الكل")}</button><button type="button" data-kind="e" aria-pressed="false"><i class="mk e"></i>${T("Events", "فعاليات")}</button><button type="button" data-kind="t" aria-pressed="false"><i class="mk t"></i>${T("Training", "تدريب")}</button></div>`;
  const filters = `<div class="filters"><div class="chips" role="group" aria-label="${T("Country", "الدولة")}"><button type="button" data-c="" aria-pressed="true">${T("All countries", "كل الدول")}</button>${ORDER.map((c) => `<button type="button" data-c="${c}" aria-pressed="false">${country(c)}</button>`).join("")}</div>
<div class="more"><label class="find"><span class="vh">${T("Find a race, a group or a city", "ابحث عن سباق أو مجموعة أو مدينة")}</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="search" id="q" autocomplete="off" placeholder="${T("Find a race or a city", "ابحث عن سباق أو مدينة")}"></label><label>${T("Sport", "الرياضة")} <select id="sport"><option value="">${T("All sports", "كل الرياضات")}</option>${Object.entries(SPORT).filter(([k]) => items.some((x) => x.sport === k)).map(([k, v]) => `<option value="${k}">${T(...v)}</option>`).join("")}</select></label>
<label class="chk"><input type="checkbox" id="women"> ${T("Women only", "للسيدات فقط")}</label></div></div>`;
  const byC = ORDER.map((c) => [c, items.filter((x) => x.kind === "group" && x.country === c)]).filter(([, g]) => g.length);
  const groups = `<section class="ask"><details><summary>${T("More groups that train with the public", "مجموعات أخرى تتدرب مع الجمهور")}</summary><p>${T("Ask these groups for this week's time and place, because we have not confirmed them yet.", "اسأل هذه المجموعات عن وقت هذا الأسبوع ومكانه، لأننا لم نتحقق منهما بعد.")}</p>${byC.map(([c, g]) => `<h3>${country(c)}</h3><ul>${g.map((x) => `<li><a href="${esc(x.link_url)}" rel="nofollow noopener" target="_blank">${nm(x.name, x.name_ar)}</a> <span>${T(...SPORT[x.sport])}${x.city ? `${ar ? "، " : ", "}${esc(ar ? x.city_ar || x.city : x.city)}` : ""}${x.women_only ? T(", women only", "، للسيدات فقط") : ""}</span></li>`).join("")}</ul>`).join("")}</details></section>`;
  const faq = [
    [T("How often is the calendar updated?", "كم مرة يُحدّث التقويم؟"), T("Every week. A training session that has not been confirmed for 30 days is taken off the page.", "كل أسبوع. والتدريب الذي لم نتحقق منه خلال 30 يوما يُزال من الصفحة.")],
    [T("Does Arabian Method run these events and training sessions?", "هل ينظم المنهج العربي هذه الفعاليات والتدريبات؟"), T("No. Each one is run by its organizer or group. Check the time and place with them before you go, because both can change.", "لا. ينظم كل فعالية أو تدريب الجهة أو المجموعة المذكورة. تأكد منها من الوقت والمكان قبل أن تذهب، لأنهما قد يتغيران.")],
    [T("How do I add an event or a group, or correct a time?", "كيف أضيف فعالية أو مجموعة أو أصحح وقتا؟"), T("Write to contact@arabianmethod.com with the name, the day, the time, the place and a link.", "اكتب إلى contact@arabianmethod.com واذكر الاسم واليوم والوقت والمكان والرابط.")],
  ];
  const body = `<h2 class="vh">${T("Calendar", "التقويم")}</h2>${filters}
<div class="cal"><section class="month" aria-label="${T("Month", "الشهر")}"><div id="month"></div><p class="small">${T("Tap a day or an event to see its details. Times are local to each country. Training is shown four weeks ahead.", "اضغط على يوم أو فعالية لعرض التفاصيل. الأوقات بالتوقيت المحلي لكل دولة. يُعرض التدريب لأربعة أسابيع قادمة.")}</p></section>
<section class="list" aria-label="${T("List", "القائمة")}"><div id="list" aria-live="polite"><h2>${T("Coming events", "الفعاليات القادمة")}</h2><ul>${plainList}</ul></div></section></div>
${groups}
<p class="small upd">${T(`Last checked on ${dateText(upd, "en")}. Confirm the details with the organizer or the group before you go.`, `آخر تحقق يوم ${dateText(upd, "ar")}. تأكد من التفاصيل مع المنظم أو المجموعة قبل أن تذهب.`)}</p>
${faqBlock(faq, lang)}
<section class="close"><h2>${T("Train for one of these events", "تدرب لإحدى هذه الفعاليات")}</h2><p>${T("Arabian Method writes a free running or triathlon plan for your race date, and adjusts it every day.", "يكتب المنهج العربي خطة مجانية للجري أو الترايثلون لموعد سباقك، ويعدلها كل يوم.")}</p><p class="cta"><a class="btn" href="${homeOf(lang)}#register">${T("Start free", "ابدأ مجانا")}</a><a class="btn ghost" href="${pre}/plans/">${T("Training plans", "خطط التدريب")}</a></p></section>`;
  const crumbs = [[T("Arabian Method", "المنهج العربي"), SITE + homeOf(lang)], [T("Gulf sports calendar", "تقويم الخليج الرياضي"), urlOf(pathEn, lang)]];
  const list = { "@context": "https://schema.org", "@type": "ItemList", name: T("Sports events in the Gulf", "الفعاليات الرياضية في الخليج"), itemListElement: events.map((x, i) => ({ "@type": "ListItem", position: i + 1, item: { "@type": "SportsEvent", name: ar ? x.name_ar || x.name : x.name, startDate: x.start_time ? `${x.day}T${x.start_time.slice(0, 5)}${OFFSET[x.country] || "+03:00"}` : x.day, endDate: x.end_day || x.day, eventStatus: "https://schema.org/EventScheduled", eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: { "@type": "Place", name: placeText(x), address: { "@type": "PostalAddress", ...(x.city ? { addressLocality: x.city } : {}), addressCountry: COUNTRY[x.country][0] } }, ...(x.link_url ? { url: x.link_url } : {}), ...(x.organizer ? { organizer: { "@type": "Organization", name: x.organizer } } : {}) } })) };
  const json = JSON.stringify({ today, sport: Object.fromEntries(Object.entries(SPORT).map(([k, v]) => [k, T(...v)])), country: Object.fromEntries(ORDER.map((c) => [c, country(c)])), items: data.filter((x) => x.k !== "g") }).replace(/</g, "\\u003c");
  return frame({ lang, pathEn, wide: true, view: "calendar", crumbs, lds: [serviceLd(lang), list, faqLd(faq), crumbsLd(crumbs)],
    title: T("Gulf sports calendar: races, events and group training | Arabian Method", "تقويم الخليج الرياضي: سباقات وفعاليات وتدريبات جماعية | المنهج العربي"),
    desc: T("Running, cycling, swimming and triathlon events with registration links, and group training open to the public, in Bahrain, Saudi Arabia, the UAE, Qatar, Kuwait and Oman.", "فعاليات الجري والدراجات والسباحة والترايثلون مع روابط التسجيل، وتدريبات جماعية مفتوحة للجمهور في البحرين والسعودية والإمارات وقطر والكويت وعُمان."),
    h1: T("Gulf sports calendar", "تقويم الخليج الرياضي"), lead: T("Events you can enter and group training you can join, in six Gulf countries.", "فعاليات يمكنك المشاركة فيها وتدريبات جماعية يمكنك الانضمام إليها في ست دول خليجية."),
    css: `\n<link rel="stylesheet" href="/calendar/calendar.css?v=20261230g">`, heroExtra: kinds, body: body + `\n<script type="application/json" id="cal-data">${json}</script>`, script: `\n<script src="/calendar/calendar.js?v=20261230g"></script>` });
}
