// Checks the generated search pages (step T3): each page has its own title, description and canonical link, both language
// alternates, structured data that parses and holds the fields search engines require, an entry in the sitemap, and a preview
// link preset to its distance. It also applies the writing rules to the visible text.
// Usage: node tests/pages/check.mjs [root]
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(process.argv[2] || ".");
const SITE = "https://arabianmethod.com";
const fails = [];
const bad = (p, m) => fails.push(`${p}: ${m}`);
const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name === "index.html" ? [path.join(d, e.name)] : [])) : []);
const files = ["calendar", "ar/calendar", "plans", "ar/plans", "races", "ar/races"].flatMap((d) => walk(path.join(ROOT, d)));
const sitemap = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
const titles = new Map(), descs = new Map();
const BANNED = /\b(delve|leverage|robust|seamless|crucial|pivotal|landscape|journey|comprehensive|moreover|furthermore|harness|unlock|foster|elevate|showcase)\b/i;
const PV = { "5k": "5k", "10k": "10k", half_marathon: "half_marathon", marathon: "marathon", sprint: "sprint", olympic: "olympic", "70.3": "70.3", ironman: "ironman", "3k": "5k", "15k": "10k", ultra: "marathon" };
const SLUG2KEY = { "5k": "5k", "10k": "10k", "half-marathon": "half_marathon", marathon: "marathon", "sprint-triathlon": "sprint", "olympic-triathlon": "olympic", "70-3-triathlon": "70.3", "full-distance-triathlon": "ironman" };
let events = 0, faqs = 0;
for (const f of files) {
  const rel = "/" + path.relative(ROOT, path.dirname(f)).split(path.sep).join("/") + "/";
  const html = fs.readFileSync(f, "utf8");
  const fwd = html.match(/http-equiv="refresh" content="0; url=([^"]+)"/);
  if (fwd) { // an old address that forwards: its target must exist, and it stays out of the sitemap
    if (!fs.existsSync(path.join(ROOT, fwd[1].replace(SITE, ""), "index.html"))) bad(rel, `forwards to a missing page ${fwd[1]}`);
    if (!html.includes(`rel="canonical" href="${fwd[1]}"`)) bad(rel, "forwards without the matching canonical link");
    if (sitemap.includes(`<loc>${SITE}${rel}</loc>`)) bad(rel, "forwards but is in the sitemap");
    continue;
  }
  const ar = rel.startsWith("/ar/"), pathEn = ar ? rel.slice(3) : rel;
  const get = (re) => (html.match(re) || [])[1];
  const title = get(/<title>([^<]+)<\/title>/), desc = get(/<meta name="description" content="([^"]+)"/), canon = get(/<link rel="canonical" href="([^"]+)"/);
  if (!title) bad(rel, "no title"); else { if (titles.has(title)) bad(rel, `title also used by ${titles.get(title)}`); titles.set(title, rel); }
  if (!desc || desc.length < 50) bad(rel, "description missing or short"); else { if (descs.has(desc)) bad(rel, `description also used by ${descs.get(desc)}`); descs.set(desc, rel); }
  if (canon !== SITE + rel) bad(rel, `canonical ${canon}`);
  if (!html.includes(`hreflang="en" href="${SITE}${pathEn}"`) || !html.includes(`hreflang="ar" href="${SITE}/ar${pathEn}"`)) bad(rel, "language alternates missing");
  if (!html.includes(`<html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}">`)) bad(rel, "lang or dir wrong");
  if (!sitemap.includes(`<loc>${SITE}${rel}</loc>`)) bad(rel, "not in the sitemap");
  // structured data
  const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch (e) { bad(rel, "JSON-LD does not parse"); return {}; } });
  const types = lds.map((o) => o["@type"]);
  if (!types.includes("Service")) bad(rel, "no Service");
  const svc = lds.find((o) => o["@type"] === "Service"); if (svc && (!svc.provider || !svc.provider.name || !svc.name)) bad(rel, "Service incomplete");
  const faq = lds.find((o) => o["@type"] === "FAQPage");
  const calSub = pathEn.startsWith("/calendar/events/"), passed = html.includes("data-passed");
  if (calSub && !faq) { /* an event page carries the event itself and no questions */ } else if (!faq || !faq.mainEntity?.length || faq.mainEntity.some((q) => q["@type"] !== "Question" || !q.name || q.acceptedAnswer?.["@type"] !== "Answer" || !q.acceptedAnswer.text)) bad(rel, "FAQPage missing or incomplete"); else faqs++;
  // every FAQ answer in the data is also on the page
  if (faq) for (const q of faq.mainEntity) if (!html.includes(q.name.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"))) bad(rel, "FAQ question not visible on the page");
  const bc = lds.find((o) => o["@type"] === "BreadcrumbList"); if (!bc || bc.itemListElement.some((x, i) => x.position !== i + 1 || !x.item || !x.name)) bad(rel, "BreadcrumbList missing or incomplete");
  let key = null;
  if (passed) {
    if (types.includes("SportsEvent")) bad(rel, "a page of a past date still announces the event");
  } else if (pathEn.startsWith("/races/")) {
    const ev = lds.find((o) => o["@type"] === "SportsEvent");
    if (!ev) bad(rel, "no SportsEvent");
    else {
      events++;
      if (!ev.name || !/^\d{4}-\d{2}-\d{2}$/.test(ev.startDate) || !ev.location?.address?.addressCountry || !ev.location?.name || !ev.eventStatus || !ev.eventAttendanceMode) bad(rel, "SportsEvent incomplete");
      if (/training plan|خطة تدريب/i.test(ev.description || "training plan")) bad(rel, "SportsEvent description is about the plan and not the race");
    }
    const m = html.match(/[?&]pv=([^&"#]+)/); key = m && decodeURIComponent(m[1]);
    if (!key || !html.includes("pvdate=" + ev?.startDate)) bad(rel, "preview link without the race date");
  } else if (pathEn.startsWith("/calendar/events/")) {
    const ev = lds.find((o) => o["@type"] === "SportsEvent");
    if (!ev || !ev.name || !/^\d{4}-\d{2}-\d{2}/.test(ev.startDate) || !ev.location?.address?.addressCountry || !ev.location?.name) bad(rel, "event page without a complete SportsEvent"); else events++;
  } else if (pathEn !== "/plans/" && !pathEn.startsWith("/calendar/")) {
    const slug = pathEn.split("/")[2], want = SLUG2KEY[slug];
    const m = html.match(/[?&]pv=([^&"#]+)/); key = m && decodeURIComponent(m[1]);
    if (key !== PV[want]) bad(rel, `preview preset ${key}, expected ${PV[want]}`);
  }
  // writing rules on the visible text
  const text = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ");
  if (/[\u2013\u2014]/.test(text) || / - /.test(text)) bad(rel, "dash in the text");
  if (/!/.test(text)) bad(rel, "exclamation mark");
  const bw = text.match(BANNED); if (bw) bad(rel, `banned word ${bw[0]}`);
  if (ar) {
    // Arabic pages use Arabic-Indic digits, except inside left to right names (bdi dir=ltr) and the site address.
    const vis = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<head>[\s\S]*?<\/head>/, " ").replace(/<bdi dir="ltr">[\s\S]*?<\/bdi>/g, " ").replace(/<[^>]+>/g, " ");
    const w = vis.match(/[^\s]*[0-9][^\s]*/); if (w) bad(rel, `Western digit in Arabic text: ${w[0]}`);
  }
}
// An address that was published stays on the site (tools/pages/published.json), so Google never meets a missing page.
const recFile = path.join(ROOT, "tools/pages/published.json");
if (!fs.existsSync(recFile)) bad("published.json", "missing");
else { const rec = JSON.parse(fs.readFileSync(recFile, "utf8")); for (const [k, d] of [["races", "races"], ["events", "calendar/events"]]) for (const x of Object.values(rec[k])) for (const l of ["", "ar/"]) if (!fs.existsSync(path.join(ROOT, l + d, x.slug, "index.html"))) bad(`/${l}${d}/${x.slug}/`, "published before and now missing");
  for (const from of Object.keys(rec.moved || {})) for (const l of ["", "ar"]) if (!fs.existsSync(path.join(ROOT, l + from, "index.html"))) bad(l + from, "moved address does not forward"); }
for (const m of sitemap.matchAll(/<loc>https:\/\/arabianmethod\.com(\/(?:ar\/)?(?:calendar|plans|races)\/[^<]*)<\/loc>/g)) if (!fs.existsSync(path.join(ROOT, m[1], "index.html"))) bad(m[1], "in the sitemap with no page");
const sm = (sitemap.match(/<url>/g) || []).length;
console.log(JSON.stringify({ pages: files.length, sitemap_urls: sm, events, faqs, fails: fails.length }));
if (fails.length) { console.log(fails.slice(0, 40).join("\n")); process.exit(1); }
