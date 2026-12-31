// Add your group's training (31 December 2026): /calendar/add/ and /ar/calendar/add/. A group describes itself and up to eight
// sessions. public.submit_group_training checks the request and stores it, and nothing reaches the calendar before it is
// approved on the Admin page (renderAdminGroups in coach.js). TYPES repeats group_training_label in db-applied/group_trainings.sql.
import { SPORT } from "./calendar.mjs";
export const TYPES = {
  run: { easy: ["Easy run", "جري خفيف"], long: ["Long run", "جري طويل"], speed: ["Speed session", "تمارين سرعة"], tempo: ["Tempo run", "جري بإيقاع ثابت"], hills: ["Hill session", "تمارين مرتفعات"], social: ["Social run", "جري اجتماعي"] },
  trail: { easy: ["Easy trail run", "جري خفيف في الطبيعة"], long: ["Long trail run", "جري طويل في الطبيعة"], hills: ["Trail hill session", "مرتفعات في الطبيعة"] },
  run_walk: { social: ["Run and walk", "جري ومشي"], walk: ["Walk", "مشي"] },
  ride: { social: ["Social ride", "جولة دراجات اجتماعية"], long: ["Long ride", "جولة دراجات طويلة"], speed: ["Fast ride", "جولة دراجات سريعة"] },
  swim: { open: ["Open water swim", "سباحة في المياه المفتوحة"], pool: ["Pool swim", "سباحة في المسبح"] },
  triathlon: { brick: ["Ride then run", "دراجة ثم جري"], mixed: ["Triathlon training", "تدريب ترايثلون"] },
  multi: { mixed: ["Mixed training", "تدريب متنوع"] },
};
const CITIES = {
  Bahrain: [["Manama", "المنامة"], ["Muharraq", "المحرق"], ["Riffa", "الرفاع"], ["Isa Town", "مدينة عيسى"], ["Hamad Town", "مدينة حمد"], ["Sakhir", "الصخير"]],
  "Saudi Arabia": [["Riyadh", "الرياض"], ["Jeddah", "جدة"], ["Khobar", "الخبر"], ["Dammam", "الدمام"], ["Dhahran", "الظهران"], ["Makkah", "مكة المكرمة"], ["Madinah", "المدينة المنورة"], ["Abha", "أبها"], ["AlUla", "العلا"]],
  "United Arab Emirates": [["Dubai", "دبي"], ["Abu Dhabi", "أبوظبي"], ["Sharjah", "الشارقة"], ["Ras Al Khaimah", "رأس الخيمة"], ["Al Ain", "العين"], ["Ajman", "عجمان"], ["Fujairah", "الفجيرة"]],
  Qatar: [["Doha", "الدوحة"], ["Lusail", "لوسيل"], ["Al Wakrah", "الوكرة"], ["Al Khor", "الخور"]],
  Kuwait: [["Kuwait City", "مدينة الكويت"], ["Salmiya", "السالمية"], ["Hawalli", "حولي"], ["Jahra", "الجهراء"]],
  Oman: [["Muscat", "مسقط"], ["Salalah", "صلالة"], ["Sohar", "صحار"], ["Nizwa", "نزوى"]],
};
const VER = "20261231a";
export function calendarAddPage({ items, lang, today, h }) {
  const { esc, arD, pick, frame, faqBlock, faqLd, crumbsLd, serviceLd, urlOf, homeOf, COUNTRY, SITE, SB } = h;
  const T = pick(lang), ar = lang === "ar", pre = ar ? "/ar" : "", N = (v) => (ar ? arD(String(v)) : String(v)), pathEn = "/calendar/add/";
  const cName = (c) => (ar ? (c === "United Arab Emirates" ? "الإمارات" : COUNTRY[c][1]) : c), i = ar ? 1 : 0;
  // The cities people usually mean, plus every city that is already on the calendar.
  const cities = {}; for (const c of Object.keys(CITIES)) { const m = new Map(CITIES[c]); for (const x of items) if (x.country === c && x.city && !m.has(x.city)) m.set(x.city, x.city_ar || x.city); cities[c] = [...m].map(([en, a]) => [en, ar ? a : en]); }
  const year = +today.slice(0, 4), years = []; for (let y = year; y >= 1980; y--) years.push(y);
  const o = (v, t) => `<option value="${v}">${t}</option>`, opt = `<span class="op">${T("optional", "اختياري")}</span>`;
  const seg = (name, list, on) => `<div class="seg">${list.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}"${v === on ? " checked" : ""}><span>${t}</span></label>`).join("")}</div>`;
  const D = { today, year, url: SB.url, key: SB.key, cities, country: Object.fromEntries(Object.keys(CITIES).map((c) => [c, cName(c)])),
    sport: Object.fromEntries(Object.keys(TYPES).map((k) => [k, SPORT[k][i]])), types: Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [k, Object.entries(v).map(([a, b]) => [a, b[i]])])) };
  const faq = [
    [T("When does our training appear on the calendar?", "متى يظهر تدريبنا في التقويم؟"), T("After Dr. Saqer AlKhalifa has read the request and approved it. Nothing you send here is published before that.", "بعد أن يقرأ د. صقر بن سلمان آل خليفة الطلب ويوافق عليه. لا يُنشر شيء مما ترسله هنا قبل ذلك.")],
    [T("How long does it stay there?", "كم يبقى في التقويم؟"), T("A single date stays until the day has passed. A weekly session stays for 30 days after we last confirmed it, and we look at the groups' own pages every week. Keep your times up to date on your group's account.", "التدريب في تاريخ واحد يبقى حتى ينتهي يومه. والتدريب الأسبوعي يبقى 30 يوما بعد آخر مرة تأكدنا منه، ونراجع صفحات المجموعات كل أسبوع. حدّث أوقاتك في حساب مجموعتك.")],
    [T("How do we change or remove a session?", "كيف نغير حصة أو نزيلها؟"), T("For a new time, send this form again with all your sessions, and the old ones are replaced when it is approved. To remove a session, write to contact@arabianmethod.com and include your reference number.", "إذا تغير الوقت فأرسل هذا النموذج مرة أخرى بكل حصصكم، وتُستبدل الحصص القديمة عند الموافقة. ولإزالة حصة اكتب إلى contact@arabianmethod.com مع رقم الطلب.")],
    [T("Does it cost anything?", "هل هناك رسوم؟"), T("No. Groups are listed on the calendar free of charge.", "لا. تُدرج المجموعات في التقويم مجانا.")],
  ];
  const body = `<div class="addw"><form id="addform" novalidate>
<noscript><p class="box">${T("This form needs JavaScript. You can also write to contact@arabianmethod.com.", "يحتاج هذا النموذج إلى جافاسكربت. ويمكنك أيضا الكتابة إلى contact@arabianmethod.com.")}</p></noscript>
<section class="box" aria-labelledby="h1g"><h2 id="h1g"><i>${N(1)}</i>${T("Your group", "مجموعتك")}</h2>
<div class="f2"><div class="fl" data-f="group_name"><label for="a-name">${T("Group name", "اسم المجموعة")}</label><input id="a-name" name="group_name" maxlength="80" autocomplete="organization" dir="auto"></div>
<div class="fl" data-f="group_name_ar"><label for="a-namear">${T("Name in Arabic", "الاسم بالعربية")} ${opt}</label><input id="a-namear" name="group_name_ar" maxlength="80" dir="rtl" lang="ar"></div></div>
<div class="f2 soc"><div class="fl"><label for="a-st">${T("Social media account", "حساب التواصل الاجتماعي")}</label><select id="a-st" name="social_type">${o("instagram", T("Instagram", "إنستغرام"))}${o("facebook", T("Facebook", "فيسبوك"))}${o("strava", T("Strava", "سترافا"))}${o("x", T("X", "إكس"))}${o("tiktok", T("TikTok", "تيك توك"))}${o("website", T("Website", "موقع إلكتروني"))}</select></div>
<div class="fl" data-f="social"><label for="a-soc" id="a-socl">${T("Account name", "اسم الحساب")}</label><input id="a-soc" name="social" maxlength="200" dir="ltr" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="@yourgroup"></div></div>
<div class="f2"><div class="fl" data-f="country"><label for="a-c">${T("Country", "الدولة")}</label><select id="a-c" name="country"><option value="">${T("Choose", "اختر")}</option>${Object.keys(CITIES).map((c) => o(c, cName(c))).join("")}</select></div>
<div class="fl" data-f="since_year"><label for="a-y">${T("Training together since", "تتدربون معا منذ عام")}</label><select id="a-y" name="since_year"><option value="">${T("Choose the year", "اختر العام")}</option>${years.map((y) => o(y, N(y))).join("")}</select></div></div>
<div class="fl"><span class="lb" id="l-who">${T("Who can join?", "من يستطيع الانضمام؟")}</span><div role="radiogroup" aria-labelledby="l-who">${seg("who", [["all", T("Everyone", "الجميع")], ["women", T("Women only", "للسيدات فقط")], ["men", T("Men only", "للرجال فقط")]], "all")}</div></div>
<div class="fl"><label for="a-size">${T("People at a usual session", "عدد الحضور في الحصة المعتادة")} ${opt}</label><select id="a-size" name="size"><option value="">${T("Choose", "اختر")}</option>${o("s", T("Up to 10", "حتى ١٠"))}${o("m", T("11 to 30", "من ١١ إلى ٣٠"))}${o("l", T("31 to 100", "من ٣١ إلى ١٠٠"))}${o("xl", T("More than 100", "أكثر من ١٠٠"))}</select></div>
</section>
<section class="box" aria-labelledby="h2g"><h2 id="h2g"><i>${N(2)}</i>${T("Your training", "تدريبكم")}</h2>
<p class="hint">${T("Add one entry for each kind of session. The same session on several days needs only one entry.", "أضف خانة لكل نوع من الحصص. والحصة نفسها في عدة أيام تكفيها خانة واحدة.")}</p>
<div id="sess"></div><button type="button" class="plain full" id="addsess">${T("Add another session", "أضف حصة أخرى")}</button></section>
<section class="box" aria-labelledby="h3g"><h2 id="h3g"><i>${N(3)}</i>${T("Check and send", "راجع وأرسل")}</h2>
<div class="pvw" id="pvslot"></div>
<div class="fl" data-f="speak"><label class="ck"><input type="checkbox" name="speak"><span>${T("I help run this group, or it has asked me to send this.", "أشارك في إدارة هذه المجموعة، أو طلبت مني إرسال هذا.")}</span></label></div>
<div class="fl" data-f="open"><label class="ck"><input type="checkbox" name="open"><span>${T("These sessions are open to the public, and they are not children's classes.", "هذه الحصص مفتوحة للجمهور، وليست حصصا للأطفال.")}</span></label></div>
<label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
<button type="submit" class="btnn send">${T("Send for approval", "أرسل للموافقة")}</button><p class="sugmsg" id="addmsg" role="alert"></p>
<p class="hint">${T("We ask for no personal name, phone number or email. Please leave them out of the note as well.", "لا نطلب اسما شخصيا ولا رقم هاتف ولا بريدا إلكترونيا. لا تكتبها في الملاحظة أيضا.")}</p></section>
</form>
<aside class="pv" id="pv" aria-label="${T("Preview", "معاينة")}"><h2>${T("How it will look on the calendar", "كيف سيظهر في التقويم")}</h2><div id="pvl"></div></aside>
<section class="box done" id="done" tabindex="-1" hidden><h2>${T("Your request has been received", "وصل طلبكم")}</h2><p>${T("Your reference number is", "رقم الطلب هو")}</p><p class="ref" id="ref" dir="ltr"></p>
<p>${T("Keep this number. We may send your group's account a message to confirm the request, and we would ask for it there.", "احتفظ بهذا الرقم. قد نرسل رسالة إلى حساب مجموعتكم للتأكد من الطلب، وسنسألكم عنه فيها.")}</p><p>${T("Your training appears on the calendar once it has been approved.", "يظهر تدريبكم في التقويم بعد الموافقة عليه.")}</p>
<p class="cta2"><a class="btnn" href="${pre}/calendar/?show=t">${T("Back to the calendar", "العودة إلى التقويم")}</a> <button type="button" class="plain" id="again">${T("Add another group", "أضف مجموعة أخرى")}</button></p></section></div>
${faqBlock(faq, lang)}`;
  const crumbs = [[T("Arabian Method", "المنهج العربي"), SITE + homeOf(lang)], [T("Gulf sports calendar", "تقويم الخليج الرياضي"), urlOf("/calendar/", lang)], [T("Add your group's training", "أضف تدريب مجموعتك"), urlOf(pathEn, lang)]];
  return frame({ lang, pathEn, wide: true, view: "calendar_add", crumbs, lds: [serviceLd(lang), faqLd(faq), crumbsLd(crumbs)],
    title: T("Add your group's training to the Gulf sports calendar | Arabian Method", "أضف تدريب مجموعتك إلى تقويم الخليج الرياضي | المنهج العربي"),
    desc: T("Run clubs, cycling, swimming and triathlon groups in the Gulf can list their public training free of charge. Each request is approved before it appears.", "يمكن لمجموعات الجري والدراجات والسباحة والترايثلون في الخليج إدراج تدريباتها المفتوحة للجمهور مجانا. يُراجع كل طلب قبل أن يظهر."),
    h1: T("Add your group's training", "أضف تدريب مجموعتك"), lead: T("For groups that train with the public. We read every request and approve it before it goes on the calendar.", "للمجموعات التي تتدرب مع الجمهور. نقرأ كل طلب ونوافق عليه قبل أن يظهر في التقويم."),
    css: `\n<link rel="stylesheet" href="/calendar/calendar.css?v=${VER}">\n<link rel="stylesheet" href="/calendar/add.css?v=${VER}">`,
    body: body + `\n<script type="application/json" id="add-data">${JSON.stringify(D).replace(/</g, "\\u003c")}</script>`, script: `\n<script src="/calendar/calendar.js?v=${VER}"></script>\n<script src="/calendar/add.js?v=${VER}"></script>` });
}
