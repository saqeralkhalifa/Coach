// The Gulf sports calendar (30 December 2026): /calendar/ and /ar/calendar/, built by build.mjs from public.calendar_items.
// Events are orange and square, training is blue and round, so the two differ in shape and lightness as well as color.
// The page holds its data as JSON and calendar.js draws the month and the list; without scripts the plain list of events stays.
// Second build of the same day (after the audit): three tabs (Events, Train this week, Groups), time chips, a city filter,
// group cards, a suggestion form, and pages of their own for every country, the larger cities and every event.
export const SPORT = { run: ["Run", "جري"], trail: ["Trail run", "جري في الطبيعة"], run_walk: ["Run and walk", "جري ومشي"], ride: ["Cycling", "دراجات"], swim: ["Swimming", "سباحة"], triathlon: ["Triathlon", "ترايثلون"], obstacle: ["Obstacle race", "سباق حواجز"], multi: ["Several sports", "رياضات متعددة"] };
const ORDER = ["Bahrain", "Saudi Arabia", "United Arab Emirates", "Qatar", "Kuwait", "Oman"];
const SHORT_AR = { "United Arab Emirates": "الإمارات" };
const SHORT_EN = { "United Arab Emirates": "the UAE" };
const OFFSET = { "United Arab Emirates": "+04:00", Oman: "+04:00" };
const DOW = [["Sunday", "الأحد"], ["Monday", "الاثنين"], ["Tuesday", "الثلاثاء"], ["Wednesday", "الأربعاء"], ["Thursday", "الخميس"], ["Friday", "الجمعة"], ["Saturday", "السبت"]];
const CITY_MIN = 4; // a city gets a page of its own from this many entries
const slugify = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70);
export const countrySlug = (c) => slugify(c);

// Every event gets a page address from its name and year. The address is set once for both languages.
export function eventSlugs(items) {
  const seen = new Set();
  for (const x of items) if (x.kind === "event" && x.day) {
    let s = slugify(x.name) || "event"; const y = x.day.slice(0, 4);
    if (!s.includes(y)) s += "-" + y;
    if (seen.has(s)) s = slugify(x.item_key);
    seen.add(s); x.slug = s;
  }
}
// The training group a session belongs to: "Khobar Running Crew, easy run" and "New Year Run, Happy Team Bahrain" both name their group in one part.
function groupName(x, all) {
  const parts = x.name.split(", "); if (parts.length === 1) return [x.name, x.name_ar];
  const bases = new Set(all.filter((y) => y !== x && y.kind === "training").flatMap((y) => y.name.split(", ")));
  const i = Math.max(0, parts.findIndex((p) => bases.has(p))), pa = (x.name_ar || "").split("، ");
  return [parts[i], pa.length === parts.length ? pa[i] : null];
}
// Group cards: the groups without a confirmed time, and one card for each group that has sessions on the calendar.
function groupCards(items) {
  const cards = [], byName = new Map();
  for (const x of items) {
    if (x.kind === "group") cards.push({ name: x.name, name_ar: x.name_ar, sport: x.sport, country: x.country, city: x.city, city_ar: x.city_ar, women: !!x.women_only, link: x.link_url, lt: x.link_type, checked: x.checked_at, days: [], has: false, since: x.group_since });
    else if (x.kind === "training") {
      const [n, na] = groupName(x, items), k = x.country + "|" + n;
      let c = byName.get(k);
      if (!c) { c = { name: n, name_ar: na, sport: x.sport, country: x.country, city: x.city, city_ar: x.city_ar, women: true, link: x.link_url, lt: x.link_type, checked: x.checked_at, days: [], has: true, since: x.group_since, cities: new Set() }; byName.set(k, c); cards.push(c); }
      if (!x.women_only) c.women = false; if (x.group_since) c.since = x.group_since;
      if (x.city) c.cities.add(x.city);
      if (x.weekday != null && !c.days.some((d) => d[0] === x.weekday && d[1] === (x.start_time || "").slice(0, 5))) c.days.push([x.weekday, (x.start_time || "").slice(0, 5)]);
      if (x.link_url && !c.link) { c.link = x.link_url; c.lt = x.link_type; }
      if ((x.checked_at || "") > (c.checked || "")) c.checked = x.checked_at;
    }
  }
  for (const c of cards) { if (c.cities && c.cities.size > 1) { c.city = null; c.city_ar = null; } c.days.sort((a, b) => a[0] - b[0]); }
  return cards.sort((a, b) => (b.has - a.has) || a.name.localeCompare(b.name));
}

function kit({ lang, h }) {
  const { esc, arD, pick, dateText, COUNTRY } = h;
  const T = pick(lang), ar = lang === "ar", pre = ar ? "/ar" : "", sep = ar ? "، " : ", ";
  const country = (c) => (ar ? SHORT_AR[c] || COUNTRY[c][1] : c);
  const inCountry = (c) => (ar ? country(c) : SHORT_EN[c] || c);
  // Latin names inside Arabic text stay left to right and keep their own digits.
  const nm = (en, a) => { if (!ar) return esc(en); if (!a) return `<bdi dir="ltr">${esc(en)}</bdi>`;
    return a.split(/([A-Za-z][A-Za-z0-9.']*)/).map((p, i) => (i % 2 ? `<bdi dir="ltr">${esc(p)}</bdi>` : esc(arD(p)))).join(""); };
  const plain = (en, a) => (ar ? arD(a || en) : en);
  const cityOf = (x) => (ar ? x.city_ar || x.city : x.city) || "";
  const time = (t) => { const hh = +t.slice(0, 2), m = t.slice(3, 5), s = `${hh % 12 || 12}:${m}`; return ar ? arD(s) + (hh < 12 ? " صباحا" : " مساء") : s + (hh < 12 ? " AM" : " PM"); };
  const placeText = (x) => [ar ? x.venue_ar || x.venue : x.venue, cityOf(x), country(x.country)].filter(Boolean).join(sep);
  const mapOf = (x) => (x.venue || x.map_url ? x.map_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([x.venue, x.city, x.country].filter(Boolean).join(", "))}` : "");
  const evUrl = (x) => `${pre}/calendar/events/${x.slug}/`;
  const span = (x) => (x.end_day && x.end_day !== x.day ? T(`${dateText(x.day, "en")} to ${dateText(x.end_day, "en")}`, `من ${dateText(x.day, "ar")} إلى ${dateText(x.end_day, "ar")}`) : dateText(x.day, lang));
  const dayBadge = (d) => { const dt = new Date(d + "T00:00:00Z"); return `<span class="dt2"><b>${ar ? arD(String(dt.getUTCDate())) : dt.getUTCDate()}</b><span>${ar ? DOW[dt.getUTCDay()][1].replace("ال", "") : DOW[dt.getUTCDay()][0].slice(0, 3)}</span></span>`; };
  const go = (x) => (x.sold_out ? `<span class="so">${T("Sold out", "نفدت التذاكر")}</span>` : "") + (x.link_url ? `<a class="go${x.link_type === "register" && !x.sold_out ? " r" : ""}" href="${esc(x.link_url)}" target="_blank" rel="noopener nofollow">${x.link_type === "register" ? T("Register", "سجل") : T("Event page", "صفحة الفعالية")}</a>` : "");
  // A static event row for the country, city and event pages: the name opens the event page.
  const evRow = (x) => `<article class="ev"><a class="evd" href="${evUrl(x)}">${dayBadge(x.day)}<span class="evt"><span class="evn">${nm(x.name, x.name_ar)}</span><span class="evp">${esc(ar ? arD([cityOf(x), country(x.country)].filter(Boolean).join(sep)) : [cityOf(x), country(x.country)].filter(Boolean).join(sep))}${x.start_time ? `<br>${time(x.start_time)}` : ""}</span></span></a><div class="eva">${go(x)}</div></article>`;
  const monthRows = (list) => { let m = "", out = ""; for (const x of list) { const k = x.day.slice(0, 7); if (k !== m) { m = k; out += `<h3 class="mt">${esc(h.monthText(k + "-01", lang))}</h3>`; } out += evRow(x); } return out; };
  const card = (c) => {
    const days = c.days.map(([w, t]) => T(DOW[w][0], DOW[w][1]) + (t ? " " + time(t) : "")).join(sep);
    const lbl = c.lt === "instagram" ? "Instagram" : c.has ? T("How to join", "كيف تنضم") : T("Ask the group", "اسأل المجموعة");
    const where = [cityOf(c), country(c.country)].filter(Boolean).join(sep);
    return `<li class="gc" data-c="${esc(c.country)}" data-cy="${esc(c.city || "")}" data-s="${c.sport}" data-wo="${c.women ? 1 : 0}" data-a="${esc([c.name, c.name_ar, c.city, c.city_ar, c.country, country(c.country), T(...SPORT[c.sport])].filter(Boolean).join(" "))}"><b class="gn">${nm(c.name, c.name_ar)}</b><span class="gm">${T(...SPORT[c.sport])}${sep}${esc(ar ? arD(where) : where)}${c.women ? sep + T("women only", "للسيدات فقط") : ""}</span>` + (c.since ? `<span class="gm">${T(`Training together since ${c.since}`, arD(`تتدرب معا منذ عام ${c.since}`))}</span>` : "") +
      `<span class="gd${c.has ? " y" : ""}">${c.has ? (days ? T("Usually ", "عادة ") + esc(days) : T("Posts its sessions week by week", "تعلن حصصها أسبوعا بأسبوع")) : T("Ask the group for this week's time and place", "اسأل المجموعة عن وقت هذا الأسبوع ومكانه")}</span>` +
      `<span class="gk">${T(c.has ? "Times confirmed on " : "Group seen active on ", c.has ? "تأكدنا من الأوقات يوم " : "شوهدت المجموعة نشطة يوم ")}${esc(dateText(new Date(Date.parse(c.checked) + 3 * 3600e3).toISOString().slice(0, 10), lang))}</span>` +
      (c.link ? `<a class="go" href="${esc(c.link)}" target="_blank" rel="noopener nofollow">${lbl}</a>` : "") + `</li>`;
  };
  const cardsBy = (cards) => ORDER.map((c) => [c, cards.filter((g) => g.country === c)]).filter(([, g]) => g.length).map(([c, g]) => `<div class="gcountry" data-c="${c}"><h3>${country(c)}</h3><ul class="gcs">${g.map(card).join("")}</ul></div>`).join("");
  const eventLd = (x) => ({ "@type": "SportsEvent", name: ar ? x.name_ar || x.name : x.name, startDate: x.start_time ? `${x.day}T${x.start_time.slice(0, 5)}${OFFSET[x.country] || "+03:00"}` : x.day, endDate: x.end_day || x.day, eventStatus: "https://schema.org/EventScheduled", eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: { "@type": "Place", name: placeText(x), address: { "@type": "PostalAddress", ...(x.city ? { addressLocality: x.city } : {}), addressCountry: COUNTRY[x.country][0] } }, url: h.SITE + evUrl(x), ...(x.organizer ? { organizer: { "@type": "Organization", name: x.organizer } } : {}) });
  return { T, ar, pre, sep, country, inCountry, nm, plain, cityOf, time, placeText, mapOf, evUrl, span, dayBadge, go, evRow, monthRows, card, cardsBy, eventLd };
}
// A city page that is on the site stays while the city has at least one entry (tools/pages/passed.mjs).
export const KEEP_CITIES = new Set();
export const bigCities = (items) => { const n = new Map(); for (const x of items) if (x.city) { const k = x.country + "|" + x.city; n.set(k, (n.get(k) || 0) + 1); } return [...n].filter(([k, v]) => v >= CITY_MIN || KEEP_CITIES.has(k)).map(([k]) => k.split("|")); };

// The way in to the page where a group adds its own training.
const addBar = (T, pre, c) => `<div class="addbar"><p>${T("Do you run a group that trains with the public?", "هل تدير مجموعة تتدرب مع الجمهور؟")}</p><a class="btnn" href="${pre}/calendar/add/${c ? "?country=" + encodeURIComponent(c) : ""}">${T("Add your group's training", "أضف تدريب مجموعتك")}</a></div>`;
export function calendarPage({ items, races, lang, today, h }) {
  const { esc, arD, frame, faqBlock, faqLd, crumbsLd, serviceLd, urlOf, homeOf, dateText, SITE, SB } = h;
  const K = kit({ lang, h }), { T, ar, pre, country, nm, plain, cityOf } = K, pathEn = "/calendar/";
  const LONG = ["ironman", "ultra", "70.3", "marathon", "olympic", "half_marathon", "15k", "sprint", "10k", "5k", "3k"];
  const plan = {};
  for (const r of races) if (r.calendar_key) { const b = plan[r.calendar_key]; if (!b || LONG.indexOf(r.distance) < LONG.indexOf(b.distance)) plan[r.calendar_key] = r; }
  const data = items.filter((x) => x.kind !== "group").map((x) => {
    const place = [ar ? x.venue_ar || x.venue : x.venue, cityOf(x)].filter(Boolean);
    return { k: x.kind[0], n: nm(x.name, x.name_ar), nt: plain(x.name, x.name_ar), s: x.sport, d: ar ? nm(x.details || "", x.details_ar || (x.details ? null : "")) : esc(x.details || ""), c: x.country,
      p: esc(ar ? arD(place.join("، ")) : place.join(", ")), m: K.mapOf(x),
      day: x.day, end: x.end_day, w: x.weekday, t: x.start_time ? x.start_time.slice(0, 5) : "", f: x.valid_from, u: x.valid_until, x: x.skip_days || [], l: x.link_url || "", lt: x.link_type, so: !!x.sold_out, wo: !!x.women_only, cy: x.city || "", ct: esc(cityOf(x)), a: [x.name, x.name_ar, x.city, x.city_ar, x.venue, x.venue_ar, x.country, x.organizer].filter(Boolean).join(" "), fr: x.free === true, ...(x.item_key.startsWith("sub-") ? { sub: 1 } : {}),
      tz: OFFSET[x.country] ? 4 : 3, ep: x.slug ? K.evUrl(x) : "", tp: plan[x.item_key] ? `${pre}/races/${plan[x.item_key].slug}/` : "" };
  });
  const events = items.filter((x) => x.kind === "event"), cards = groupCards(items);
  const checked = items.map((x) => x.checked_at).filter(Boolean).sort().pop();
  const upd = checked ? new Date(Date.parse(checked) + 3 * 3600e3).toISOString().slice(0, 10) : today;
  const plainList = events.map((x) => `<li><a href="${K.evUrl(x)}">${nm(x.name, x.name_ar)}</a>, ${esc(dateText(x.day, lang))}, ${esc(ar ? arD(K.placeText(x)) : K.placeText(x))}</li>`).join("\n");
  const kinds = `<div class="kinds" role="group" aria-label="${T("Show", "عرض")}"><button type="button" data-kind="e" aria-pressed="true"><i class="mk e"></i>${T("Events", "فعاليات")}</button><button type="button" data-kind="t" aria-pressed="false"><i class="mk t"></i>${T("Train this week", "تدريب هذا الأسبوع")}</button><button type="button" data-kind="g" aria-pressed="false">${T("Groups", "مجموعات")}</button></div>`;
  // Cities per country for the city filter, with every kind of entry counted.
  const cities = {}; for (const x of items) if (x.city) { (cities[x.country] ||= {})[x.city] = cityOf(x); }
  const filters = `<div class="filters"><div class="chips" role="group" aria-label="${T("Country", "الدولة")}"><button type="button" data-c="" aria-pressed="true">${T("All countries", "كل الدول")}</button>${ORDER.map((c) => `<button type="button" data-c="${c}" aria-pressed="false">${country(c)}</button>`).join("")}</div>
<div class="more"><label class="find"><span class="vh">${T("Find a race, a group or a city", "ابحث عن سباق أو مجموعة أو مدينة")}</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="search" id="q" autocomplete="off" placeholder="${T("Find a race, a group or a city", "ابحث عن سباق أو مجموعة أو مدينة")}"></label><label><span class="vh">${T("City", "المدينة")}</span><select id="city"><option value="">${T("All cities", "كل المدن")}</option></select></label><label><span class="vh">${T("Sport", "الرياضة")}</span><select id="sport"><option value="">${T("All sports", "كل الرياضات")}</option>${Object.entries(SPORT).filter(([k]) => items.some((x) => x.sport === k)).map(([k, v]) => `<option value="${k}">${T(...v)}</option>`).join("")}</select></label>
<label class="chk"><input type="checkbox" id="women"> ${T("Women only", "للسيدات فقط")}</label></div>
<div class="when" role="group" aria-label="${T("When", "متى")}"><button type="button" class="mv" data-mv aria-expanded="false">${T("Month", "الشهر")}</button><button type="button" data-when="today" aria-pressed="false">${T("Today", "اليوم")}</button><button type="button" data-when="weekend" aria-pressed="false">${T("This weekend", "نهاية هذا الأسبوع")}</button><button type="button" data-when="30" aria-pressed="false">${T("Next 30 days", "الثلاثون يوما القادمة")}</button></div></div>`;
  const groups = `<section class="groups" id="groups" aria-label="${T("Groups", "مجموعات")}"><div class="lhead"><h2>${T("Groups that train with the public", "مجموعات تتدرب مع الجمهور")} <span class="ct" id="gcount">${ar ? arD(String(cards.length)) : cards.length}</span></h2></div><p class="small">${T("A group with usual days has sessions on this calendar. Ask the others for this week's time and place, because we have not confirmed them yet.", "المجموعة التي تظهر لها أيام معتادة لها حصص في هذا التقويم. اسأل بقية المجموعات عن وقت هذا الأسبوع ومكانه، لأننا لم نتحقق منهما بعد.")}</p>${addBar(T, pre)}${K.cardsBy(cards)}<p class="none" id="gnone" hidden>${T("No group matches this choice yet. Try all countries or all sports, or suggest one below.", "لا توجد مجموعة تطابق هذا الاختيار بعد. جرب كل الدول أو كل الرياضات، أو اقترح مجموعة في الأسفل.")}</p></section>`;
  const opt = (v, t) => `<option value="${v}">${t}</option>`;
  const suggest = `<section class="sug" id="suggest"><details><summary>${T("Suggest an event or a group, or correct a time", "اقترح فعالية أو مجموعة، أو صحح وقتا")}</summary>
<p>${T("We check every suggestion on the organizer's or the group's own page before it appears. Please leave out personal details such as phone numbers.", "نتحقق من كل اقتراح في صفحة المنظم أو المجموعة نفسها قبل أن يظهر. لا تكتب بيانات شخصية مثل أرقام الهواتف.")}</p>
<p>${T("If you run the group yourself,", "إذا كنت تدير المجموعة بنفسك،")} <a href="${pre}/calendar/add/">${T("add its training here", "أضف تدريبها هنا")}</a>.</p>
<form id="sugform" data-url="${esc(SB.url)}" data-key="${esc(SB.key)}" novalidate>
<label>${T("What is it?", "ما نوعه؟")}<select name="kind">${opt("event", T("An event or a race", "فعالية أو سباق"))}${opt("group", T("A group that trains with the public", "مجموعة تتدرب مع الجمهور"))}${opt("fix", T("A correction to something listed", "تصحيح لشيء منشور"))}</select></label>
<label>${T("Name of the event or the group", "اسم الفعالية أو المجموعة")}<input name="name" maxlength="120" required></label>
<label>${T("Country", "الدولة")}<select name="country"><option value="">${T("Choose", "اختر")}</option>${ORDER.map((c) => opt(c, country(c))).join("")}</select></label>
<label>${T("City", "المدينة")}<input name="city" maxlength="60"></label>
<label>${T("Day and time", "اليوم والوقت")}<input name="when_text" maxlength="160" placeholder="${T("For example: every Monday 6:30 PM", "مثال: كل اثنين الساعة 6:30 مساء")}"></label>
<label>${T("Place", "المكان")}<input name="place" maxlength="160"></label>
<label>${T("Link to its own page or Instagram account", "رابط صفحتها أو حسابها في إنستغرام")}<input name="link" type="url" maxlength="300" required placeholder="https://"></label>
<label>${T("Anything else we should know", "أي شيء آخر نحتاج إلى معرفته")}<textarea name="note" maxlength="400" rows="2"></textarea></label>
<label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
<button type="submit" class="btnn">${T("Send the suggestion", "أرسل الاقتراح")}</button><p class="sugmsg" id="sugmsg" role="status"></p></form></details></section>`;
  const faq = [
    [T("How often is the calendar updated?", "كم مرة يُحدّث التقويم؟"), T("Every week. A training session that has not been confirmed for 30 days is taken off the page.", "كل أسبوع. والتدريب الذي لم نتحقق منه خلال 30 يوما يُزال من الصفحة.")],
    [T("Does Arabian Method run these events and training sessions?", "هل ينظم المنهج العربي هذه الفعاليات والتدريبات؟"), T("No. Each one is run by its organizer or group. Check the time and place with them before you go, because both can change.", "لا. ينظم كل فعالية أو تدريب الجهة أو المجموعة المذكورة. تأكد منها من الوقت والمكان قبل أن تذهب، لأنهما قد يتغيران.")],
    [T("How do I add an event or a group, or correct a time?", "كيف أضيف فعالية أو مجموعة أو أصحح وقتا؟"), T("A group can add its own training on the page Add your group's training. For everything else, use the suggestion form on this page, or write to contact@arabianmethod.com with the name, the day, the time, the place and a link.", "تستطيع المجموعة إضافة تدريبها من صفحة «أضف تدريب مجموعتك». ولغير ذلك استخدم نموذج الاقتراح في هذه الصفحة، أو اكتب إلى contact@arabianmethod.com واذكر الاسم واليوم والوقت والمكان والرابط.")],
  ];
  const places = `<nav class="places" aria-label="${T("Calendar by country", "التقويم حسب الدولة")}"><h2>${T("By country and city", "حسب الدولة والمدينة")}</h2><ul>${ORDER.filter((c) => items.some((x) => x.country === c)).map((c) => `<li><a href="${pre}/calendar/${countrySlug(c)}/">${country(c)}</a></li>`).join("")}${bigCities(items).map(([c, ci]) => `<li><a href="${pre}/calendar/${countrySlug(c)}/${slugify(ci)}/">${esc(cities[c][ci])}</a></li>`).join("")}</ul></nav>`;
  const body = `<h2 class="vh">${T("Calendar", "التقويم")}</h2>${filters}
<div class="cal"><section class="month" aria-label="${T("Month", "الشهر")}"><div id="month"></div><p class="small">${T("Tap a day or an event to see its details. Times are local to each country. Training is shown four weeks ahead.", "اضغط على يوم أو فعالية لعرض التفاصيل. الأوقات بالتوقيت المحلي لكل دولة. يُعرض التدريب لأربعة أسابيع قادمة.")}</p></section>
<section class="list" aria-label="${T("List", "القائمة")}"><div id="list" aria-live="polite"><h2>${T("Coming events", "الفعاليات القادمة")}</h2><ul>${plainList}</ul></div></section></div>
${groups}
${suggest}
<p class="small upd">${T(`Last checked on ${dateText(upd, "en")}. Confirm the details with the organizer or the group before you go.`, `آخر تحقق يوم ${dateText(upd, "ar")}. تأكد من التفاصيل مع المنظم أو المجموعة قبل أن تذهب.`)}</p>
${places}
${faqBlock(faq, lang)}
<section class="close"><h2>${T("Train for one of these events", "تدرب لإحدى هذه الفعاليات")}</h2><p>${T("Arabian Method writes a free running or triathlon plan for your race date, and adjusts it every day.", "يكتب المنهج العربي خطة مجانية للجري أو الترايثلون لموعد سباقك، ويعدلها كل يوم.")}</p><p class="cta"><a class="btn" href="${homeOf(lang)}#register">${T("Start free", "ابدأ مجانا")}</a><a class="btn ghost" href="${pre}/plans/">${T("Training plans", "خطط التدريب")}</a></p></section>`;
  const crumbs = [[T("Arabian Method", "المنهج العربي"), SITE + homeOf(lang)], [T("Gulf sports calendar", "تقويم الخليج الرياضي"), urlOf(pathEn, lang)]];
  const list = { "@context": "https://schema.org", "@type": "ItemList", name: T("Sports events in the Gulf", "الفعاليات الرياضية في الخليج"), itemListElement: events.map((x, i) => ({ "@type": "ListItem", position: i + 1, item: K.eventLd(x) })) };
  const json = JSON.stringify({ today, sport: Object.fromEntries(Object.entries(SPORT).map(([k, v]) => [k, T(...v)])), country: Object.fromEntries(ORDER.map((c) => [c, country(c)])), cities, items: data }).replace(/</g, "\\u003c");
  return frame({ lang, pathEn, wide: true, view: "calendar", crumbs, lds: [serviceLd(lang), list, faqLd(faq), crumbsLd(crumbs)],
    title: T("Gulf sports calendar: races, events and group training | Arabian Method", "تقويم الخليج الرياضي: سباقات وفعاليات وتدريبات جماعية | المنهج العربي"),
    desc: T("Running, cycling, swimming and triathlon events with registration links, and group training open to the public, in Bahrain, Saudi Arabia, the UAE, Qatar, Kuwait and Oman.", "فعاليات الجري والدراجات والسباحة والترايثلون مع روابط التسجيل، وتدريبات جماعية مفتوحة للجمهور في البحرين والسعودية والإمارات وقطر والكويت وعُمان."),
    h1: T("Gulf sports calendar", "تقويم الخليج الرياضي"), lead: T("Events you can enter and group training you can join, in six Gulf countries.", "فعاليات يمكنك المشاركة فيها وتدريبات جماعية يمكنك الانضمام إليها في ست دول خليجية."),
    css: CSS, heroExtra: kinds, body: body + `\n<script type="application/json" id="cal-data">${json}</script>`, script: JS });
}
const VER = "20261231a";
const CSS = `\n<link rel="stylesheet" href="/calendar/calendar.css?v=${VER}">`, JS = `\n<script src="/calendar/calendar.js?v=${VER}"></script>`;

// Pages of their own: one for each country, one for each larger city and one for each event. Returns [{ pathEn, html }].
export function calendarExtraPages({ items, races, lang, today, h }) {
  const { esc, arD, frame, faqBlock, faqLd, crumbsLd, serviceLd, urlOf, homeOf, dateText, SITE } = h;
  const K = kit({ lang, h }), { T, ar, pre, sep, country, inCountry, nm, plain, cityOf, time } = K, out = [];
  const N = (v) => (ar ? arD(String(v)) : String(v));
  const events = items.filter((x) => x.kind === "event" && x.slug), cards = groupCards(items);
  const home = [T("Arabian Method", "المنهج العربي"), SITE + homeOf(lang)], calc = [T("Gulf sports calendar", "تقويم الخليج الرياضي"), urlOf("/calendar/", lang)];
  const closeBlock = `<section class="close"><h2>${T("Train for one of these events", "تدرب لإحدى هذه الفعاليات")}</h2><p>${T("Arabian Method writes a free running or triathlon plan for your race date, and adjusts it every day.", "يكتب المنهج العربي خطة مجانية للجري أو الترايثلون لموعد سباقك، ويعدلها كل يوم.")}</p><p class="cta"><a class="btn" href="${homeOf(lang)}#register">${T("Start free", "ابدأ مجانا")}</a><a class="btn ghost" href="${pre}/plans/">${T("Training plans", "خطط التدريب")}</a></p></section>`;
  const weekly = (list) => { // sessions with a weekday, Sunday to Saturday
    const rows = list.filter((x) => x.kind === "training" && x.weekday != null).sort((a, b) => a.weekday - b.weekday || (a.start_time || "99").localeCompare(b.start_time || "99"));
    if (!rows.length) return "";
    return `<section class="wk"><h2>${T("Group training each week", "التدريبات الجماعية كل أسبوع")}</h2><ul class="wkl">${rows.map((x) => `<li><b>${T(DOW[x.weekday][0], DOW[x.weekday][1])}${x.start_time ? " " + time(x.start_time) : ""}</b> <span>${nm(x.name, x.name_ar)}${sep}${esc(ar ? arD(K.placeText(x)) : K.placeText(x))}${x.women_only ? sep + T("women only", "للسيدات فقط") : ""}</span>${x.link_url ? ` <a href="${esc(x.link_url)}" target="_blank" rel="noopener nofollow">${T("How to join", "كيف تنضم")}</a>` : ""}</li>`).join("")}</ul><p class="small">${T("Times are local. Confirm with the group before you go.", "الأوقات بالتوقيت المحلي. تأكد من المجموعة قبل أن تذهب.")}</p></section>`;
  };
  const cityMap = {}; for (const x of items) if (x.city) (cityMap[x.country] ||= {})[x.city] = cityOf(x);
  const big = bigCities(items);
  // country and city pages
  const place = (c, ci) => {
    const inC = (x) => x.country === c && (!ci || x.city === ci);
    const ev = events.filter(inC), gs = cards.filter((g) => g.country === c && (!ci || g.city === ci)), tr = items.filter(inC);
    const nameEn = ci || (SHORT_EN[c] || c), nameAr = ci ? cityMap[c][ci] : country(c), name = ar ? nameAr : nameEn;
    const pathEn = `/calendar/${countrySlug(c)}/${ci ? slugify(ci) + "/" : ""}`;
    const others = ci ? [] : big.filter(([cc]) => cc === c);
    const faq = [
      [T(`How often is the ${ci || c} list updated?`, `كم مرة تُحدّث قائمة ${nameAr}؟`), T("Every week. A training session that has not been confirmed for 30 days is taken off the page.", "كل أسبوع. والتدريب الذي لم نتحقق منه خلال 30 يوما يُزال من الصفحة.")],
      [T(`How do I add an event or a group in ${nameEn}?`, `كيف أضيف فعالية أو مجموعة في ${nameAr}؟`), T("Use the suggestion form on the Gulf sports calendar page. We check each suggestion on the organizer's or the group's own page before it appears.", "استخدم نموذج الاقتراح في صفحة تقويم الخليج الرياضي. نتحقق من كل اقتراح في صفحة المنظم أو المجموعة نفسها قبل أن يظهر.")],
    ];
    const crumbs = [home, calc, ...(ci ? [[country(c), urlOf(`/calendar/${countrySlug(c)}/`, lang)]] : []), [name, urlOf(pathEn, lang)]];
    const body = `${others.length ? `<nav class="places"><ul>${others.map(([cc, x]) => `<li><a href="${pre}/calendar/${countrySlug(cc)}/${slugify(x)}/">${esc(cityMap[cc][x])}</a></li>`).join("")}</ul></nav>` : ""}
<section class="list"><div class="lhead"><h2>${T("Coming events", "الفعاليات القادمة")} <span class="ct">${N(ev.length)}</span></h2></div>${ev.length ? K.monthRows(ev) : `<p class="none">${T("No event is listed here yet.", "لا توجد فعالية مدرجة هنا بعد.")}</p>`}</section>
${weekly(tr)}
${gs.length ? `<section class="groups"><div class="lhead"><h2>${T("Groups that train with the public", "مجموعات تتدرب مع الجمهور")} <span class="ct">${N(gs.length)}</span></h2></div><ul class="gcs">${gs.map(K.card).join("")}</ul></section>` : ""}
${addBar(T, pre, c)}
<p class="cta2"><a class="btnn" href="${pre}/calendar/?country=${encodeURIComponent(c)}${ci ? "&amp;city=" + encodeURIComponent(ci) : ""}">${T("Search and filter the full calendar", "ابحث وصف في التقويم الكامل")}</a> <a class="plainlink" href="${pre}/calendar/#suggest">${T("Suggest an event or a group", "اقترح فعالية أو مجموعة")}</a></p>
<nav class="places"><h2>${T("Other countries", "دول أخرى")}</h2><ul>${ORDER.filter((x) => x !== c && items.some((y) => y.country === x)).map((x) => `<li><a href="${pre}/calendar/${countrySlug(x)}/">${country(x)}</a></li>`).join("")}</ul></nav>
${faqBlock(faq, lang)}
${closeBlock}`;
    const list = { "@context": "https://schema.org", "@type": "ItemList", name: T(`Sports events in ${nameEn}`, `الفعاليات الرياضية في ${nameAr}`), itemListElement: ev.map((x, i) => ({ "@type": "ListItem", position: i + 1, item: K.eventLd(x) })) };
    out.push({ pathEn, html: frame({ lang, pathEn, wide: true, view: ci ? "calendar_city" : "calendar_country", crumbs, lds: [serviceLd(lang), list, faqLd(faq), crumbsLd(crumbs)],
      title: T(`Sports events and training groups in ${nameEn}: races, rides and run clubs | Arabian Method`, `الفعاليات الرياضية ومجموعات التدريب في ${nameAr}: سباقات ودراجات وأندية جري | المنهج العربي`),
      desc: T(`Coming running, cycling, swimming and triathlon events in ${nameEn} with registration links, weekly group training with times, and ${gs.length} groups that train with the public.`, `الفعاليات القادمة للجري والدراجات والسباحة والترايثلون في ${nameAr} مع روابط التسجيل، والتدريبات الجماعية الأسبوعية بأوقاتها، و${N(gs.length)} من المجموعات التي تتدرب مع الجمهور.`),
      h1: T(`Sports events and training groups in ${nameEn}`, `الفعاليات الرياضية ومجموعات التدريب في ${nameAr}`), lead: T(`Events you can enter and groups you can train with in ${nameEn}, checked every week.`, `فعاليات يمكنك المشاركة فيها ومجموعات يمكنك التدرب معها في ${nameAr}، نتحقق منها كل أسبوع.`),
      css: CSS, body, script: JS }) });
  };
  for (const c of ORDER) if (items.some((x) => x.country === c)) place(c, null);
  for (const [c, ci] of big) place(c, ci);
  // event pages
  const byKey = {}; for (const r of races) if (r.calendar_key) (byKey[r.calendar_key] ||= []).push(r);
  for (const x of events) {
    const pathEn = `/calendar/events/${x.slug}/`, name = plain(x.name, x.name_ar), where = ar ? arD(K.placeText(x)) : K.placeText(x), when = K.span(x), map = K.mapOf(x);
    const sport = T(...SPORT[x.sport]), more = events.filter((y) => y !== x && y.country === x.country && y.day >= x.day).slice(0, 6), plans = byKey[x.item_key] || [];
    const d0 = x.day.replace(/-/g, ""), d1 = new Date(Date.parse((x.end_day || x.day) + "T00:00:00Z") + 864e5).toISOString().slice(0, 10).replace(/-/g, "");
    const page = SITE + K.evUrl(x), enName = x.name, placeEn = [x.venue, x.city, x.country].filter(Boolean).join(", ");
    const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(enName)}&dates=${d0}/${d1}&location=${encodeURIComponent(placeEn)}&details=${encodeURIComponent(page)}`;
    const wa = `https://wa.me/?text=${encodeURIComponent(`${ar ? x.name_ar || x.name : x.name}\n${ar ? dateText(x.day, "ar") : dateText(x.day, "en")}, ${ar ? K.placeText(x) : K.placeText(x)}\n${page}`)}`;
    const row = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : "");
    const details = ar ? nm(x.details || "", x.details_ar || (x.details ? null : "")) : esc(x.details || "");
    const body = `<section class="evpage"><dl class="facts">${row(T("Date", "التاريخ"), esc(when))}${row(T("Start time", "وقت البداية"), x.start_time ? time(x.start_time) + T(", local time", "، بالتوقيت المحلي") : T("Not announced yet", "لم يُعلن بعد"))}${row(T("Place", "المكان"), map ? `<a href="${esc(map)}" target="_blank" rel="noopener nofollow">${esc(where)}</a>` : esc(where))}${row(T("Sport", "الرياضة"), sport + (x.women_only ? sep + T("women only", "للسيدات فقط") : ""))}${row(T("Details", "التفاصيل"), details)}${row(T("Organizer", "المنظم"), x.organizer ? `<bdi dir="ltr">${esc(x.organizer)}</bdi>` : "")}</dl>
<p class="acts">${K.go(x)}<button type="button" class="act" data-ics data-n="${esc(name)}" data-day="${x.day}" data-end="${x.end_day || ""}" data-t="${x.start_time ? x.start_time.slice(0, 5) : ""}" data-tz="${OFFSET[x.country] ? 4 : 3}" data-p="${esc(where)}" data-u="${page}" data-f="${x.slug}">${T("Add to my calendar", "أضف إلى تقويمي")}</button><a class="act" href="${esc(gcal)}" target="_blank" rel="noopener nofollow">Google Calendar</a><a class="act" href="${esc(wa)}" target="_blank" rel="noopener nofollow" data-share data-n="${esc(name)}" data-u="${page}">${T("Share", "شارك")}</a></p>
<p class="small">${T("Arabian Method does not run this event. Confirm the date, the time and the place with the organizer before you go, because they can change.", "لا ينظم المنهج العربي هذه الفعالية. تأكد من التاريخ والوقت والمكان مع المنظم قبل أن تذهب، لأنها قد تتغير.")}</p></section>
${plans.length ? `<section class="rel"><h2>${T("Training plans for this event", "خطط تدريب لهذه الفعالية")}</h2><ul>${plans.map((r) => `<li><a href="${pre}/races/${r.slug}/">${nm(r.name, r.name_ar)}</a></li>`).join("")}</ul></section>` : ""}
${more.length ? `<section class="list"><div class="lhead"><h2>${T(`More events in ${inCountry(x.country)}`, `فعاليات أخرى في ${country(x.country)}`)}</h2></div>${more.map(K.evRow).join("")}</section>` : ""}
<p class="cta2"><a class="btnn" href="${pre}/calendar/${countrySlug(x.country)}/">${T(`Everything in ${inCountry(x.country)}`, `كل ما في ${country(x.country)}`)}</a> <a class="plainlink" href="${pre}/calendar/">${T("The full Gulf sports calendar", "تقويم الخليج الرياضي الكامل")}</a></p>
${closeBlock}`;
    const crumbs = [home, calc, [country(x.country), urlOf(`/calendar/${countrySlug(x.country)}/`, lang)], [name, urlOf(pathEn, lang)]];
    out.push({ pathEn, html: frame({ lang, pathEn, wide: true, view: "calendar_event", crumbs, lds: [serviceLd(lang), { "@context": "https://schema.org", ...K.eventLd(x), description: T(`${sport} event in ${placeEn}.`, `فعالية ${sport} في ${K.placeText(x)}.`) }, crumbsLd(crumbs)],
      title: T(`${x.name}, ${dateText(x.day, "en")}: date, place and entry | Arabian Method`, `${name}، ${dateText(x.day, "ar")}: التاريخ والمكان والتسجيل | المنهج العربي`),
      desc: T(`${x.name} is on ${when} in ${K.placeText(x)}. See the start time, the place on the map and the organizer's page, and add the event to your calendar.`, `${name} يوم ${when} في ${K.placeText(x)}. اعرف وقت البداية والمكان على الخريطة وصفحة المنظم، وأضف الفعالية إلى تقويمك.`),
      h1: name, lead: `${when}${sep}${where}`, css: CSS, body, script: JS }) });
  }
  return out;
}
