// Pages of races and events that have taken place keep their address (31 December 2026). Before this, the daily run deleted
// the page once the day had passed, and Google Search Console reported it as "Not found (404)".
// The record tools/pages/published.json holds the public fields of every race and event whose page is on the site:
//   moved  { "<old address>": "<current address>" }, addresses from before a race was renamed, which forward to its page now
//   races  { "<race_events.id>": row with slug }     events { "<calendar_items.item_key>": row with slug }     cities [ "<country>|<city>" ]
// Each run gives a known row the address it already has, so a changed name does not move a page, and turns a row that left the
// public list because its day has passed into the short page below. A row that leaves the list before its day (removed or
// entered by mistake) loses its page, which is what a 404 is for.
import fs from "node:fs";
import path from "node:path";

const REL = "tools/pages/published.json";
export const lastDay = (x) => (x.end_day && x.end_day > x.day ? x.end_day : x.day);
export function readPublished(out, root) {
  const p = [path.join(out, REL), path.join(root, REL)].find((f) => fs.existsSync(f));
  const o = p ? JSON.parse(fs.readFileSync(p, "utf8")) : {};
  return { races: o.races || {}, events: o.events || {}, cities: o.cities || [], moved: o.moved || {} };
}
export function writePublished(out, rec) {
  const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  const p = path.join(out, REL); fs.mkdirSync(path.dirname(p), { recursive: true });
  const lines = (o) => "{\n" + Object.entries(sorted(o)).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n") + "\n }";
  fs.writeFileSync(p, `{\n "races": ${lines(rec.races)},\n "events": ${lines(rec.events)},\n "cities": ${JSON.stringify([...rec.cities].sort())},
 "moved": ${lines(rec.moved)}\n}\n`);
}
const pickKeys = (x, keys) => Object.fromEntries(keys.filter((k) => x[k] != null).map((k) => [k, x[k]]));
const KEYS = ["id", "item_key", "name", "name_ar", "sport", "day", "end_day", "country", "city", "city_ar", "venue", "venue_ar", "distance", "km", "organizer", "slug"];

// Gives each row its published address, or a free one, records it, and returns the rows that have taken place.
export function settle(known, rows, key, today) {
  const live = new Set(rows.map((x) => String(x[key])));
  const passed = Object.entries(known).filter(([k, x]) => !live.has(k) && lastDay(x) < today).map(([, x]) => x);
  const taken = new Set(passed.map((x) => x.slug));
  for (const x of rows) { const k = known[x[key]]; if (k) { x.slug = k.slug; taken.add(k.slug); } }
  for (const x of rows) if (!known[x[key]]) { let s = x.slug; if (taken.has(s)) s = `${x.slug}-${x.day.slice(5)}`; if (taken.has(s)) s = `${x.slug}-${String(x[key]).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`; x.slug = s; taken.add(s); }
  for (const k of Object.keys(known)) if (!live.has(k) && lastDay(known[k]) >= today) delete known[k];
  for (const x of rows) known[x[key]] = pickKeys(x, KEYS);
  return passed.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

// An old address forwards at once to the page that replaced it. GitHub Pages has no server redirects, and Google reads an
// instant refresh as a permanent one. The page is not in the sitemap.
export function movedPage(to, lang, h) {
  const u = h.urlOf(to, lang), T = h.pick(lang);
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${T("This page has moved | Arabian Method", "انتقلت هذه الصفحة | المنهج العربي")}</title>
<meta http-equiv="refresh" content="0; url=${u}">
<link rel="canonical" href="${u}">
</head>
<body><p><a href="${u}">${T("This page has moved. Open the new page.", "انتقلت هذه الصفحة. افتح الصفحة الجديدة.")}</a></p></body>
</html>
`;
}

// The page of a race (kind "races") or a calendar event (kind "events") that has taken place.
export function passedPage(x, lang, kind, next, h) {
  const { esc, arD, pick, frame, faqBlock, faqLd, crumbsLd, serviceLd, urlOf, homeOf, dateText, SITE, COUNTRY, nameOf, distOf, planOf, recoveryOf, previewBlock } = h;
  const T = pick(lang), ar = lang === "ar", pre = ar ? "/ar" : "", race = kind === "races", nm = nameOf(x, lang);
  const base = race ? "/races/" : "/calendar/events/", pathEn = `${base}${x.slug}/`;
  const country = ar ? COUNTRY[x.country]?.[1] || x.country : x.country;
  const at = (y) => [ar ? y.venue_ar || y.venue : y.venue, ar ? y.city_ar || h.cityAr(y.city) : y.city, ar ? COUNTRY[y.country]?.[1] || y.country : y.country].filter(Boolean).join(ar ? "، " : ", ");
  const place = ar ? arD(at(x)) : at(x);
  const when = x.end_day && x.end_day !== x.day ? T(`${dateText(x.day, "en")} to ${dateText(x.end_day, "en")}`, `من ${dateText(x.day, "ar")} إلى ${dateText(x.end_day, "ar")}`) : dateText(x.day, lang);
  const dist = race ? distOf(x, lang) : "", plan = race ? planOf(x) : null, rec = race ? recoveryOf(x, lang) : null;
  const what = race ? T("race", "السباق") : T("event", "الفعالية");
  const facts = `<section class="facts" data-passed><h2>${T(`The ${what}`, what)}</h2>
<p>${esc(race ? T(`This race was listed for ${when}, and that date has passed. For the results, see the organizer's page.`, `كان موعد هذا السباق ${when}، وقد انقضى. للاطلاع على النتائج، راجع صفحة المنظم.`) : T(`This event was listed for ${when}, and that date has passed.`, `كان موعد هذه الفعالية ${when}، وقد انقضى.`))}</p>
<dl class="kv"><dt>${T("Date", "التاريخ")}</dt><dd>${esc(when)}</dd><dt>${T("Place", "المكان")}</dt><dd>${esc(place)}</dd>${dist ? `<dt>${T("Distance", "المسافة")}</dt><dd>${esc(ar ? dist : dist.charAt(0).toUpperCase() + dist.slice(1))}</dd>` : ""}${x.organizer ? `<dt>${T("Organizer", "المنظم")}</dt><dd><bdi dir="ltr">${esc(x.organizer)}</bdi></dd>` : ""}</dl></section>`;
  const list = next.length ? `<section class="rel"><h2>${race ? T("Next races of this distance", "السباقات القادمة بهذه المسافة") : T(`Coming events in ${/^United/.test(x.country) ? "the " : ""}${x.country}`, `الفعاليات القادمة في ${country}`)}</h2><ul>${next.map((y) => `<li><a href="${pre}${base}${y.slug}/">${esc(nameOf(y, lang))}</a>${ar ? "، " : ", "}${esc(dateText(y.day, lang))}${ar ? "، " : ", "}${esc(ar ? arD(at(y)) : at(y))}</li>`).join("")}</ul></section>` : "";
  const links = `<section class="rel"><h2>${T("Related", "صفحات ذات صلة")}</h2><ul>${plan ? `<li><a href="${pre}/plans/${plan.slug}/">${esc(T(`Training plan: ${plan.en}`, `خطة تدريب: ${plan.ar}`))}</a></li>` : ""}<li><a href="${pre}/calendar/">${T("Gulf sports calendar", "تقويم الخليج الرياضي")}</a></li><li><a href="${pre}/plans/">${T("Training plans", "خطط التدريب")}</a></li></ul></section>`;
  const faq = rec ? [rec] : [];
  const crumbs = [[T("Arabian Method", "المنهج العربي"), SITE + homeOf(lang)], race ? [T("Training plans", "خطط التدريب"), urlOf("/plans/", lang)] : [T("Gulf sports calendar", "تقويم الخليج الرياضي"), urlOf("/calendar/", lang)], [nm, urlOf(pathEn, lang)]];
  return { pathEn, html: frame({ lang, pathEn, crumbs, view: race ? "race_page" : "calendar_event",
    title: T(`${x.name}, ${dateText(x.day, "en")}: ${race ? "past race" : "past event"} | Arabian Method`, `${nm}، ${dateText(x.day, "ar")}: ${race ? "سباق سابق" : "فعالية سابقة"} | المنهج العربي`),
    desc: race ? T(`${x.name} (${dist}) was listed for ${when} in ${place}. See how to recover after it and the next races of this distance in the Gulf.`, `كان موعد ${nm} (${dist}) ${when} في ${place}. تعرف على الاستشفاء بعده والسباقات القادمة بهذه المسافة في الخليج.`)
      : T(`${x.name} was listed for ${when} in ${place}. That date has passed. See the coming events in the Gulf sports calendar.`, `كان موعد ${nm} ${when} في ${place}، وقد انقضى. اطلع على الفعاليات القادمة في تقويم الخليج الرياضي.`),
    h1: nm, lead: `${when}${ar ? "، " : ", "}${place}`,
    body: [facts, faq.length ? faqBlock(faq, lang) : "", list, race ? previewBlock(x.distance, "", lang, !!h.PREVIEW_OF[x.distance]) : "", links].join("\n"),
    lds: [serviceLd(lang), ...(faq.length ? [faqLd(faq)] : []), crumbsLd(crumbs)] }) };
}
