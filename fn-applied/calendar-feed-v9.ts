// 1 Jan 2027 (v9): steps with the same repeat are one block of rounds, and a distance session shows its kilometers.
// calendar-feed/index.ts
import { createClient } from "npm:@supabase/supabase-js@2";

// Steps as rounds and kilometers: amKm and amBlocks are the same as in daily (tests/time-or-distance).
function amKm(s) {
  // The kilometers of a step are steps[].km, else the distance named in its label, else distance_km for a single step. When they do not
  // add up to distance_km the session goes out by time.
  const total = Number(s.distance_km), st = s.steps ?? [];
  if (!(total > 0) || !["run", "bike", "swim"].includes(s.sport)) return null;
  const rep = (x) => (x.repeat > 1 ? x.repeat : 1);
  const r2 = (x) => Math.round(x * 100) / 100;
  if (!st.length) return [r2(total)];
  if (st.length === 1) return [r2(total / rep(st[0]))];
  const own = st.every((x) => Number(x.km) > 0);
  const km = st.map((x) => own ? Number(x.km) : Number((String(x.label_en ?? "").match(/(\d+(?:\.\d+)?)\s*km\b/i) ?? [])[1] ?? 0));
  if (km.some((x) => !(x > 0))) return null;
  const sum = km.reduce((p, x, i) => p + x * rep(st[i]), 0);
  if (own) return km.map((x) => r2(x * total / sum));
  return Math.abs(sum - total) <= total * 0.03 ? km : null;
}
function amBlocks(st) {
  // Neighbours with the same repeat form one block of rounds; a long run of hard and easy pairs is split into its pairs.
  const rep = (x) => (x.repeat > 1 ? x.repeat : 1), out = [];
  for (let i = 0; i < st.length; ) {
    let j = i + 1;
    while (rep(st[i]) > 1 && j < st.length && rep(st[j]) === rep(st[i])) j++;
    const idx = Array.from({ length: j - i }, (_, k) => i + k);
    const pairs = idx.length >= 4 && idx.length % 2 === 0 && idx.every((k, n) => n % 2 || st[k].zone > st[k + 1].zone);
    if (pairs) for (let n = 0; n < idx.length; n += 2) out.push({ rep: rep(st[i]), idx: [idx[n], idx[n + 1]] });
    else out.push({ rep: rep(st[i]), idx });
    i = j;
  }
  return out;
}
function stepRows(s, ar) {
  const steps = s.steps ?? [], km = amKm(s);
  const one = (i) => `${km ? `${km[i]} ${ar ? "كم" : "km"}` : `${steps[i].min} ${ar ? "د" : "min"}`} ${ar ? "منطقة" : "zone"} ${steps[i].zone}: ${ar ? steps[i].label_ar : steps[i].label_en}`;
  return amBlocks(steps).flatMap((b) => b.idx.length === 1 ? [`${b.rep > 1 ? b.rep + " x " : ""}${one(b.idx[0])}`] : [ar ? `${b.rep === 2 ? "جولتان" : b.rep > 10 ? b.rep + " جولة" : b.rep + " جولات"}، في كل جولة:` : `${b.rep} rounds of:`, ...b.idx.map((i) => `  ${one(i)}`)]);
}
// _shared/rules.ts
var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function d(s) {
  return /* @__PURE__ */ new Date(s + "T00:00:00Z");
}
function dow(s) {
  return DOW[d(s).getUTCDay()];
}

// _shared/sun.ts
var CITY = {
  "Bahrain": { lat: 26.2235, lon: 50.5876, tz: 3, name: "Manama" },
  "Saudi Arabia": { lat: 24.7136, lon: 46.6753, tz: 3, name: "Riyadh" },
  "United Arab Emirates": { lat: 25.2048, lon: 55.2708, tz: 4, name: "Dubai" },
  "Kuwait": { lat: 29.3759, lon: 47.9774, tz: 3, name: "Kuwait City" },
  "Qatar": { lat: 25.2854, lon: 51.531, tz: 3, name: "Doha" },
  "Oman": { lat: 23.588, lon: 58.3829, tz: 4, name: "Muscat" }
};
var cityOf = (country) => CITY[country] ?? CITY["Bahrain"];
var rad = Math.PI / 180;
function sunEvent(day, lat, lon, tz, altitude, rising) {
  const [y, m, d2] = day.split("-").map(Number);
  const jd = Date.UTC(y, m - 1, d2, 12) / 864e5 + 24405875e-1;
  const t = (jd - 2451545) / 36525;
  const L0 = (280.46646 + t * (36000.76983 + t * 3032e-7)) % 360;
  const M = 357.52911 + t * (35999.05029 - 1537e-7 * t);
  const e = 0.016708634 - t * (42037e-9 + 1267e-10 * t);
  const C = Math.sin(M * rad) * (1.914602 - t * (4817e-6 + 14e-6 * t)) + Math.sin(2 * M * rad) * (0.019993 - 101e-6 * t) + Math.sin(3 * M * rad) * 289e-6;
  const lam = L0 + C - 569e-5 - 478e-5 * Math.sin((125.04 - 1934.136 * t) * rad);
  const eps = 23 + (26 + (21.448 - t * (46.815 + t * (59e-5 - t * 1813e-6))) / 60) / 60 + 256e-5 * Math.cos((125.04 - 1934.136 * t) * rad);
  const decl = Math.asin(Math.sin(eps * rad) * Math.sin(lam * rad));
  const yv = Math.tan(eps / 2 * rad) ** 2;
  const eqt = 4 / rad * (yv * Math.sin(2 * L0 * rad) - 2 * e * Math.sin(M * rad) + 4 * e * yv * Math.sin(M * rad) * Math.cos(2 * L0 * rad) - 0.5 * yv * yv * Math.sin(4 * L0 * rad) - 1.25 * e * e * Math.sin(2 * M * rad));
  const cosH = (Math.sin(altitude * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
  if (cosH < -1 || cosH > 1) return null;
  const H = Math.acos(cosH) / rad;
  const noon = 720 - 4 * lon - eqt + tz * 60;
  return rising ? noon - 4 * H : noon + 4 * H;
}
function sunTimes(day, country) {
  const c = cityOf(country);
  return {
    sunset: Math.round(sunEvent(day, c.lat, c.lon, c.tz, -0.833, false) ?? 1050),
    sunrise: Math.round(sunEvent(day, c.lat, c.lon, c.tz, -0.833, true) ?? 380),
    dawn: Math.round(sunEvent(day, c.lat, c.lon, c.tz, -18.5, true) ?? 290)
  };
}

// _shared/ramadan.ts
async function ramadanWindow(db, p, around) {
  if (!p.ramadan_mode || p.ramadan_mode === "not_fasting") return null;
  const { data } = await db.from("ramadan_dates").select("country, starts, ends").in("country", [p.country, "Other"]).gte("ends", around).order("starts").limit(4);
  const row = (data ?? []).find((r) => r.country === p.country) ?? (data ?? [])[0];
  if (!row) return null;
  const length = (Date.parse(row.ends) - Date.parse(row.starts)) / 864e5;
  const starts = p.ramadan_start && Math.abs(Date.parse(p.ramadan_start) - Date.parse(row.starts)) < 5 * 864e5 ? p.ramadan_start : row.starts;
  const ends = new Date(Date.parse(starts) + length * 864e5).toISOString().slice(0, 10);
  return { starts, ends };
}
function isFastingDay(p, w, day) {
  if (!w || day < w.starts || day > w.ends) return false;
  if (p.ramadan_mode === "fasting") return true;
  return p.ramadan_mode === "partly" && (p.ramadan_days ?? []).includes(dow(day));
}
var USUAL = { early: 330, midday: 720, evening: 1080 };
function plannedStart(p, s, fasting, nth = 0) {
  if (fasting) {
    const { sunset } = sunTimes(s.day, p.country);
    const easyShort = s.intensity === "easy" && s.kind !== "long" && s.minutes <= 60;
    return easyShort && nth === 0 ? sunset - s.minutes : sunset + 120 + (nth > 0 ? 90 : 0);
  }
  const base = USUAL[p.train_time] ?? 360;
  if (nth === 0) return base;
  return p.train_time === "evening" ? 330 : 1080;
}

// calendar-feed/index.ts
var TZ_OFFSET = {
  "Bahrain": 3,
  "Saudi Arabia": 3,
  "Kuwait": 3,
  "Qatar": 3,
  "United Arab Emirates": 4,
  "Oman": 4
};
var START_HOUR = {
  early: [5, 30],
  midday: [12, 0],
  evening: [18, 0]
};
var RACE_LABEL = {
  en: { "3k": "3 km", "5k": "5 km", "10k": "10 km", "15k": "15 km", half_marathon: "half marathon", marathon: "marathon", sprint: "sprint triathlon", olympic: "Olympic triathlon", "70.3": "70.3 triathlon", ironman: "Ironman triathlon" },
  ar: { "3k": "3 كم", "5k": "5 كم", "10k": "10 كم", "15k": "15 كم", half_marathon: "نصف ماراثون", marathon: "ماراثون", sprint: "ترايثلون سبرنت", olympic: "ترايثلون أولمبي", "70.3": "ترايثلون 70.3", ironman: "آيرونمان" }
};
var esc = (s) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
function fold(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out = [];
  let cur = "";
  for (const ch of line) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
    }
    cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}
var pad = (n) => String(n).padStart(2, "0");
var utcStamp = (d2) => `${d2.getUTCFullYear()}${pad(d2.getUTCMonth() + 1)}${pad(d2.getUTCDate())}T${pad(d2.getUTCHours())}${pad(d2.getUTCMinutes())}00Z`;
Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get("t") ?? "";
  if (!/^[a-f0-9]{36}$/.test(token)) return new Response("Not found", { status: 404 });
  const db = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const { data: prof } = await db.from("profiles").select("user_id, lang, country, train_time, ramadan_mode, ramadan_start, ramadan_days, race_name, race_date, race_distance, other_races").eq("calendar_token", token).maybeSingle();
  if (!prof) return new Response("Not found", { status: 404 });
  const ar = prof.lang === "ar";
  const offset = TZ_OFFSET[prof.country] ?? 3;
  const from = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const { data: plans } = await db.from("plans").select("id, week_start, created_at").eq("user_id", prof.user_id).in("status", ["approved", "sent"]).gte("week_start", new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10)).order("created_at", { ascending: false });
  const latest = /* @__PURE__ */ new Map();
  for (const p of plans ?? []) if (!latest.has(p.week_start)) latest.set(p.week_start, p.id);
  const ids = [...latest.values()];
  const { data: sessions } = ids.length ? await db.from("sessions").select("id, day, sport, kind, intensity, title_en, title_ar, minutes, distance_km, steps, purpose_en, purpose_ar").in("plan_id", ids).gte("day", from).neq("sport", "rest").order("day") : { data: [] };
  const now = utcStamp(/* @__PURE__ */ new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Arabian Method//Coach//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${ar ? "\u062A\u062F\u0631\u064A\u0628 \u0627\u0644\u0645\u0646\u0647\u062C \u0627\u0644\u0639\u0631\u0628\u064A" : "Arabian Method training"}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT3H",
    "X-PUBLISHED-TTL:PT3H"
  ];
  const seen = /* @__PURE__ */ new Map();
  const win = await ramadanWindow(db, prof, (/* @__PURE__ */ new Date()).toISOString().slice(0, 10));
  for (const s of sessions ?? []) {
    const title = ar ? s.title_ar : s.title_en;
    const mins = s.minutes || 0;
    const summary = `${title}, ${s.distance_km ? ar ? "نحو " : "about " : ""}${mins} ${ar ? "\u062F\u0642\u064A\u0642\u0629" : "min"}`;
    const desc = [
      title,
      (ar ? s.purpose_ar : s.purpose_en) ?? "",
      s.distance_km ? `${s.distance_km} ${ar ? "كم" : "km"}` : "",
      ...stepRows(s, ar),
      "",
      "arabianmethod.com"
    ].filter((l, i) => l !== "" || i > 0).join("\n");
    lines.push("BEGIN:VEVENT", `UID:session-${s.id}@arabianmethod.com`, `DTSTAMP:${now}`);
    const nth = seen.get(s.day) ?? 0;
    seen.set(s.day, nth + 1);
    const timed = !!START_HOUR[prof.train_time ?? ""] || isFastingDay(prof, win, s.day);
    const sm = timed ? plannedStart(prof, s, isFastingDay(prof, win, s.day), nth) : 0;
    const start = timed ? [Math.floor(sm / 60), sm % 60] : null;
    if (start && mins > 0) {
      const [y, m, d2] = s.day.split("-").map(Number);
      const t0 = new Date(Date.UTC(y, m - 1, d2, start[0] - offset, start[1]));
      const t1 = new Date(t0.getTime() + mins * 6e4);
      lines.push(`DTSTART:${utcStamp(t0)}`, `DTEND:${utcStamp(t1)}`);
    } else {
      const d0 = s.day.replace(/-/g, "");
      const next = /* @__PURE__ */ new Date(s.day + "T00:00:00Z");
      next.setUTCDate(next.getUTCDate() + 1);
      lines.push(`DTSTART;VALUE=DATE:${d0}`, `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, "")}`, "TRANSP:TRANSPARENT");
    }
    lines.push(`SUMMARY:${esc(summary)}`, `DESCRIPTION:${esc(desc)}`, "END:VEVENT");
  }
  const { data: rps } = await db.from("race_plans").select("id, race_date, stage, content").eq("user_id", prof.user_id).gte("race_date", from).order("created_at", { ascending: false });
  const planBy = /* @__PURE__ */ new Map();
  for (const rp of rps ?? []) if (!planBy.has(rp.race_date)) planBy.set(rp.race_date, rp);
  const L = RACE_LABEL[ar ? "ar" : "en"];
  const races = [];
  if (prof.race_date && prof.race_date >= from) races.push({ day: prof.race_date, distance: prof.race_distance, name: prof.race_name, main: true });
  for (const r of Array.isArray(prof.other_races) ? prof.other_races : []) {
    if (r && typeof r.day === "string" && r.day >= from && r.day !== prof.race_date && L[r.distance]) races.push({ day: r.day, distance: r.distance, name: r.name, main: false });
  }
  const seenRace = /* @__PURE__ */ new Set();
  for (const rp of planBy.values()) if (!races.some((r) => r.day === rp.race_date)) races.push({ day: rp.race_date, distance: null, name: null, main: true });
  for (const r of races) {
    if (seenRace.has(r.day)) continue;
    seenRace.add(r.day);
    const rp = planBy.get(r.day);
    const label = r.distance ? L[r.distance] : "";
    const title = (r.name && String(r.name).trim()) || (ar ? `\u064A\u0648\u0645 \u0627\u0644\u0633\u0628\u0627\u0642${label ? ": " + label : ""}` : `Race day${label ? ": " + label : ""}`);
    const kind = r.main ? ar ? "\u0627\u0644\u0633\u0628\u0627\u0642 \u0627\u0644\u0645\u0633\u062A\u0647\u062F\u0641" : "Target race" : ar ? "\u0633\u0628\u0627\u0642 \u0625\u0636\u0627\u0641\u064A" : "Secondary race";
    const body = rp ? (ar ? rp.content?.ar : rp.content?.en) ?? [] : [];
    const desc = [`${kind}${label ? " (" + label + ")" : ""}`, ...body, "", rp ? "arabianmethod.com/#raceplan" : "arabianmethod.com"].join("\n");
    const d0 = r.day.replace(/-/g, "");
    const next = new Date(r.day + "T00:00:00Z");
    next.setUTCDate(next.getUTCDate() + 1);
    lines.push("BEGIN:VEVENT", `UID:raceplan-${r.day}@arabianmethod.com`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${d0}`, `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, "")}`, "TRANSP:TRANSPARENT", `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(desc)}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.map(fold).join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="arabian-method.ics"',
      "Cache-Control": "no-cache",
      "Access-Control-Allow-Origin": "*"
    }
  });
});
