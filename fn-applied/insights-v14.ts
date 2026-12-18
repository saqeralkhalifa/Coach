// Build in progress 26 Nov 2026 to 21 Jan 2027: change this function only from the Training project (claude/arabian-method-coaching-spec.md, claude/ai-coach-build-log.md).
// insights/index.ts
// Hourly job for Arabian Method: training zones from test results, race time estimates,
// summer indoor mode, race-day plans, open water checks and a note after each completed workout.
// Rules: claude/AI_Coach_Rule_Proposals_Nov2026.md sections A, B, C, G and H (approved 11 November 2026).
// Changed on 18 Dec 2026 from the AI Coach project at Dr. Saqer's direct request (v14): the marathon estimate starts from the runner's own
// marathon when one is on record (ownMarathon), the range of the population model is its published error, and a marathon saved by
// threshold-auto never sets zones. Nothing else changed.
// Changed on 8 Dec 2026 from the AI Coach project at Dr. Saqer's direct request: every email from this function (race plan, watch
// connection check, Intervals.icu disconnect) uses the Night and sand design, and Arabic emails use Arabic-Indic digits.
// Later on 8 Dec 2026: race plans for an ultramarathon target, with pacing by effort, fuel and fluid lines and no finish time
//   estimate (rules 14.3 and 15.1 to 15.4 of claude/AI_Coach_Training_Rules.md), and the watch check also emails an athlete whose
//   sleep data still arrives while no workout has come in for 7 days (connection_alerts kind no_workouts). The sign that the athlete
//   has been training is two planned sessions in the last 7 days or a race the athlete reported after the last workout we have.
// In the re-audit the same day: the workout note allows 4,000 output tokens (about a third were cut off at 1,000 and fell back to
//   the template) and is used only when the reply finished, and an open water change clears sessions.eve_emailed_day.
import { createClient } from "npm:@supabase/supabase-js@2";

var env = (k, fallback) => {
  const v = Deno.env.get(k) ?? fallback;
  if (v === void 0) throw new Error(`Missing secret ${k}`);
  return v;
};
function admin() {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
}
function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function requireServer(req) {
  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  let ok = !!token && token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!ok && token) {
    try {
      const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      ok = p.role === "service_role" && p.ref === new URL(env("SUPABASE_URL")).hostname.split(".")[0];
    } catch {
      ok = false;
    }
  }
  if (!ok) throw new Response("Forbidden", { status: 403 });
}
function today(tz = "Asia/Bahrain") {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
var DAY = 864e5;
var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dd = (s) => new Date(s + "T00:00:00Z");
const addDays = (s, n) => new Date(dd(s).getTime() + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((dd(b).getTime() - dd(a).getTime()) / DAY);
const dow = (s) => DOW[dd(s).getUTCDay()];
const r1 = (x) => Math.round(x * 10) / 10;

// _shared/sun.ts (capitals used for weather)
var CITY = {
  "Bahrain": { lat: 26.2235, lon: 50.5876, tz: 3, name: "Manama" },
  "Saudi Arabia": { lat: 24.7136, lon: 46.6753, tz: 3, name: "Riyadh", coast: { lat: 26.4207, lon: 50.0888 } },
  "United Arab Emirates": { lat: 25.2048, lon: 55.2708, tz: 4, name: "Dubai" },
  "Kuwait": { lat: 29.3759, lon: 47.9774, tz: 3, name: "Kuwait City" },
  "Qatar": { lat: 25.2854, lon: 51.531, tz: 3, name: "Doha" },
  "Oman": { lat: 23.588, lon: 58.3829, tz: 4, name: "Muscat" }
};
const cityOf = (country) => CITY[country] ?? CITY["Bahrain"];
var USUAL = { early: 330, midday: 720, evening: 1080 };
function wbgtEstimate(tempC, rh) {
  const e = rh / 100 * 6.105 * Math.exp(17.27 * tempC / (237.7 + tempC));
  return 0.567 * tempC + 0.393 * e + 3.94;
}

// _shared/usage.ts (same ledger and cap as the coach chat)
var NOTE_MODEL = "claude-haiku-5-5";
var PRICES = { "claude-haiku-5-5": { input: 0.1, output: 0.5 }, "claude-sonnet-5-5": { input: 2, output: 10 } };
var MONTHLY_BUDGET_USD = 20;
var CALL_HEADROOM_USD = 0.05;
const costOf = (model, i, o) => {
  const p = PRICES[model] ?? PRICES["claude-sonnet-5-5"];
  return (i * p.input + o * p.output) / 1e6;
};
function monthStart() {
  const now = new Date(Date.now() + 3 * 36e5);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 3 * 36e5).toISOString();
}
async function canSpend(db) {
  const { data } = await db.from("ai_usage").select("cost_usd").gte("created_at", monthStart());
  const spent = (data ?? []).reduce((s, r) => s + Number(r.cost_usd), 0);
  return spent + CALL_HEADROOM_USD <= MONTHLY_BUDGET_USD;
}
async function record(db, userId, feature, model, usage) {
  const i = usage?.input_tokens ?? 0, o = usage?.output_tokens ?? 0;
  await db.from("ai_usage").insert({ user_id: userId, feature, model, input_tokens: i, output_tokens: o, cost_usd: costOf(model, i, o) });
}

// _shared/email.ts
async function sendEmail(to, subject, html, text) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("MAIL_FROM", "Arabian Method <coach@arabianmethod.com>"), to: [to], subject, html, text })
  });
  if (!r.ok) console.error("Email failed", r.status, await r.text());
  return r.ok;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const noDash = (s) => String(s ?? "").replace(/\s*[–—]\s*/g, ", ");
// Arabic emails use Arabic-Indic digits, as the Arabic pages do; web addresses keep their own characters.
const arDigits = (s) => String(s).replace(/https?:\/\/\S+|\d/g, (m) => m.length > 1 ? m : "٠١٢٣٤٥٦٧٨٩"[Number(m)]);
// The Night and sand email: dark blue header and footer, a white reading card on sand, gold only on dark blue, Readex Pro.
function nsMail(ar, lines, btn) {
  const dir = ar ? "rtl" : "ltr", align = ar ? "right" : "left";
  const font = "'Readex Pro',Arial,Helvetica,sans-serif";
  const sign = ar ? "فريق المنهج العربي" : "Arabian Method Team";
  return `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${dir}"><body style="margin:0;padding:0;background:#F6F2EB">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F2EB"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E5DED2;border-radius:12px;overflow:hidden">
<tr><td dir="${dir}" style="background:#0F1B2D;padding:18px 24px;font-family:${font};font-size:18px;font-weight:600;color:#E2A93B;text-align:${align}">${ar ? "المنهج العربي" : "Arabian Method"}</td></tr>
<tr><td dir="${dir}" style="padding:24px;font-family:${font};font-size:16px;line-height:1.65;color:#374151;text-align:${align}">
${lines.map((l) => `<p style="margin:0 0 16px">${esc(l)}</p>`).join("")}
${btn ? `<p style="margin:24px 0"><a href="${btn.href}" style="display:inline-block;background:#0F1B2D;color:#FFFFFF;text-decoration:none;font-family:${font};font-weight:600;font-size:16px;padding:12px 22px;border-radius:8px">${esc(btn.label)}</a></p>` : ""}
<p style="margin:16px 0 0;color:#5B6472;font-size:14px">${sign}</p></td></tr>
<tr><td dir="${dir}" style="background:#0F1B2D;padding:14px 24px;font-family:${font};font-size:13px;text-align:${align}"><a href="https://arabianmethod.com" style="color:#E2A93B;text-decoration:none">arabianmethod.com</a></td></tr>
</table></td></tr></table></body></html>`;
}

// This block ends an Intervals.icu connection when the athlete revokes access, as the Intervals.icu API Terms effective 31 Dec 2026 require. The same block is repeated in daily, insights, intervals-webhook and account.
// A call that returns 401 ends the connection. A 403 ends it only when a second call to the wellness endpoint for today also returns 401 or 403.
// When the connection ends, the token row is deleted, the two profile fields are cleared and the athlete gets one email.
// A 429 stops all Intervals.icu calls for the rest of the run.
var __ic = { stop: false, ended: new Set(), tok: new Map() };
function __icReset() {
  __ic.stop = false;
  __ic.ended = new Set();
  __ic.tok = new Map();
}
function __icRate(retryAfter) {
  __ic.stop = true;
  console.log("Intervals.icu returned 429, no more Intervals.icu calls in this run. Retry-After:", retryAfter ?? "not given");
}
function __icToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bahrain", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
// This returns "ended", "keep" or "rate". It only makes the second wellness call and changes no database row.
async function __icDecide(status, token, retryAfter) {
  if (status === 429) {
    __icRate(retryAfter);
    return "rate";
  }
  if (status === 401) return "ended";
  if (status !== 403) return "keep";
  if (__ic.stop) return "keep";
  const r2 = await fetch(`https://intervals.icu/api/v1/athlete/0/wellness/${__icToday()}`, { headers: { Authorization: `Bearer ${token}` } });
  await r2.text().catch(() => "");
  if (r2.status === 401 || r2.status === 403) return "ended";
  if (r2.status === 429) {
    __icRate(r2.headers.get("Retry-After"));
    return "rate";
  }
  return "keep";
}
async function __icEnd(db, userId, send) {
  __ic.ended.add(userId);
  const { data: row } = await db.from("intervals_tokens").select("created_at").eq("user_id", userId).maybeSingle();
  await db.from("intervals_tokens").delete().eq("user_id", userId);
  await db.from("profiles").update({ intervals_athlete_id: null, intervals_connected_at: null }).eq("user_id", userId);
  console.log("Intervals.icu connection ended", userId.slice(0, 8));
  if (!send) return;
  const after = row?.created_at ?? new Date(Date.now() - 30 * 864e5).toISOString();
  const { data: sent } = await db.from("connection_alerts").select("id").eq("user_id", userId).eq("kind", "auth").gt("sent_at", after).limit(1);
  if (sent?.length) return;
  const { data: u } = await db.auth.admin.getUserById(userId);
  const email = u?.user?.email;
  if (!email) return;
  const { data: p } = await db.from("profiles").select("full_name, lang").eq("user_id", userId).maybeSingle();
  const ar = p?.lang === "ar";
  const first = String(p?.full_name || "").trim().split(/\s+/)[0] || "";
  const link = "https://arabianmethod.com/#connect";
  const subject = ar ? "انتهى ربط حسابك في Intervals.icu بالمنهج العربي" : "Your Intervals.icu connection to Arabian Method has ended";
  const lines = ar ? [
    first ? `مرحبا ${first}،` : "مرحبا،",
    "انتهى ربط حسابك في Intervals.icu بالمنهج العربي، لذلك لن تصل الحصص الجديدة إلى ساعتك تلقائيا بعد الآن.",
    `إذا لم تكن تقصد إلغاء الربط، يمكنك الربط من جديد من صفحة التسجيل اليومي والساعة: ${link}`
  ] : [
    first ? `Hello ${first},` : "Hello,",
    "Your Intervals.icu connection to Arabian Method has ended, so new sessions will no longer reach your watch automatically.",
    `If you did not mean to disconnect, you can connect again from the Check-in and watch page: ${link}`
  ];
  const sign = ar ? "فريق المنهج العربي" : "Arabian Method Team";
  const escH = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const text = lines.join("\n\n") + `\n\n${sign}`;
  // The email uses the Night and sand design: dark blue header and footer, a white reading card on sand, gold only on dark blue, Readex Pro.
  const font = "'Readex Pro',Arial,Helvetica,sans-serif", dir = ar ? "rtl" : "ltr", align = ar ? "right" : "left";
  const html = `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${dir}"><body style="margin:0;padding:0;background:#F6F2EB">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F2EB"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E5DED2;border-radius:12px;overflow:hidden">
<tr><td dir="${dir}" style="background:#0F1B2D;padding:18px 24px;font-family:${font};font-size:18px;font-weight:600;color:#E2A93B;text-align:${align}">${ar ? "المنهج العربي" : "Arabian Method"}</td></tr>
<tr><td dir="${dir}" style="padding:24px;font-family:${font};font-size:16px;line-height:1.65;color:#374151;text-align:${align}">
${lines.map((l) => `<p style="margin:0 0 16px">${escH(l).replace(link, `<a href="${link}" style="color:#0F1B2D;font-weight:600">${link.replace("https://", "")}</a>`)}</p>`).join("")}
<p style="margin:24px 0"><a href="${link}" style="display:inline-block;background:#0F1B2D;color:#FFFFFF;text-decoration:none;font-family:${font};font-weight:600;font-size:16px;padding:12px 22px;border-radius:8px">${ar ? "اربط من جديد" : "Connect again"}</a></p>
<p style="margin:16px 0 0;color:#5B6472;font-size:14px">${sign}</p></td></tr>
<tr><td dir="${dir}" style="background:#0F1B2D;padding:14px 24px;font-family:${font};font-size:13px;text-align:${align}"><a href="https://arabianmethod.com" style="color:#E2A93B;text-decoration:none">arabianmethod.com</a></td></tr>
</table></td></tr></table></body></html>`;
  if (await send(email, subject, html, text)) await db.from("connection_alerts").insert({ user_id: userId, kind: "auth", sent_at: new Date().toISOString() });
}
// This handles a failed Intervals.icu call made with a token that tokenFor registered.
async function __icOnError(status, headers, token, send) {
  const ctx = __ic.tok.get(token);
  const decision = await __icDecide(status, token, headers?.get?.("Retry-After"));
  if (decision === "ended" && ctx && !__ic.ended.has(ctx.userId)) await __icEnd(ctx.db, ctx.userId, send).catch((e) => console.error("intervals end", e));
  return decision;
}

// time formatting
function hms(s) {
  s = Math.round(s);
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
}
const pace = (sPerKm) => `${Math.floor(sPerKm / 60)}:${String(Math.round(sPerKm % 60)).padStart(2, "0")}`;

// ---------- A. zones ----------
// Plan zones 1 to 5 map onto Friel and Coggan zones: 1 and 2 are easy, 3 is tempo to threshold, 4 and 5 are hard intervals.
function zonesFrom(results) {
  const latest = (k) => results.filter((r) => r.kind === k).sort((a, b) => b.day.localeCompare(a.day))[0];
  const z = {};
  const run = latest("run_test");
  if (run?.data?.hr_last20 && run?.data?.distance_m) {
    const lthr = Number(run.data.hr_last20), tp = 1800 / (Number(run.data.distance_m) / 1e3);
    z.run = {
      day: run.day, lthr, threshold_pace_s_km: Math.round(tp),
      hr: [[0, Math.round(lthr * 0.84)], [Math.round(lthr * 0.85), Math.round(lthr * 0.89)], [Math.round(lthr * 0.9), Math.round(lthr * 0.99)], [lthr, Math.round(lthr * 1.02)], [Math.round(lthr * 1.03), null]],
      pace: [[Math.round(tp * 1.29), null], [Math.round(tp * 1.14), Math.round(tp * 1.29)], [Math.round(tp * 1.01), Math.round(tp * 1.13)], [Math.round(tp * 0.9), tp > 0 ? Math.round(tp * 1.0) : null], [null, Math.round(tp * 0.9)]]
    };
  }
  const races = results.filter((r) => r.kind === "race" && r.data?.distance_m && r.data?.time_s && r.data?.source !== "auto_marathon").sort((a, b) => b.day.localeCompare(a.day));
  if (!z.run && races[0]) {
    // threshold pace from a recent race: Riegel to a one hour effort, which approximates threshold pace
    const r = races[0], v = Number(r.data.distance_m) / Number(r.data.time_s);
    const d60 = Number(r.data.distance_m) * Math.pow(3600 / Number(r.data.time_s), 1 / 1.06);
    const tp = 3600 / (d60 / 1e3);
    if (v > 1) z.run = { day: r.day, lthr: null, threshold_pace_s_km: Math.round(tp), hr: null, pace: [[Math.round(tp * 1.29), null], [Math.round(tp * 1.14), Math.round(tp * 1.29)], [Math.round(tp * 1.01), Math.round(tp * 1.13)], [Math.round(tp * 0.9), Math.round(tp)], [null, Math.round(tp * 0.9)]], from_race: true };
  }
  const bp = latest("bike_power_test");
  if (bp?.data?.avg_power_20) {
    const ftp = Math.round(Number(bp.data.avg_power_20) * 0.95);
    z.bike = { day: bp.day, ftp, power: [[0, Math.round(ftp * 0.55)], [Math.round(ftp * 0.56), Math.round(ftp * 0.75)], [Math.round(ftp * 0.76), Math.round(ftp * 1.05)], [Math.round(ftp * 1.06), Math.round(ftp * 1.2)], [Math.round(ftp * 1.21), null]] };
  }
  const bh = latest("bike_hr_test");
  if (bh?.data?.hr_last20) {
    const l = Number(bh.data.hr_last20);
    z.bike = { ...z.bike ?? {}, day_hr: bh.day, lthr: l, hr: [[0, Math.round(l * 0.8)], [Math.round(l * 0.81), Math.round(l * 0.89)], [Math.round(l * 0.9), Math.round(l * 0.99)], [l, Math.round(l * 1.06)], [Math.round(l * 1.07), null]] };
  }
  const sw = latest("swim_css");
  if (sw?.data?.t400_s && sw?.data?.t200_s && Number(sw.data.t400_s) > Number(sw.data.t200_s)) {
    const css = 200 / (Number(sw.data.t400_s) - Number(sw.data.t200_s)), p100 = 100 / css;
    z.swim = { day: sw.day, css_s_100m: Math.round(p100), pace: [[Math.round(p100 + 12), null], [Math.round(p100 + 6), Math.round(p100 + 12)], [Math.round(p100 - 2), Math.round(p100 + 5)], [Math.round(p100 - 6), Math.round(p100 - 3)], [null, Math.round(p100 - 7)]], open_water_note: "5 to 15% slower in open water" };
  }
  return Object.keys(z).length ? z : null;
}

// ---------- B. race time estimate ----------
var RUN_DIST = { "5k": 5e3, "10k": 1e4, "half_marathon": 21097.5, "marathon": 42195 };
function riegel(t1, d1, d2, k = 1.06) {
  return t1 * Math.pow(d2 / d1, k);
}
function heatSlope(marathonEquivS) {
  // Ely and colleagues (2007): about 0.2% slower per degree WBGT for elite men, about 0.6% for 3 hour runners, more for slower runners.
  const a = 7800, b = 10800;
  if (marathonEquivS <= a) return 0.002;
  if (marathonEquivS >= b) return 0.006;
  return 0.002 + (marathonEquivS - a) / (b - a) * 0.004;
}
var HEAT_DISTANCE_FACTOR = { "5k": 0.4, "10k": 0.5, "half_marathon": 0.75, "marathon": 1 };
var VV_RMSE_S = Math.round(Math.sqrt(228) * 60);
// The runner's own marathons of the last 12 months (fitness_results kind race, 42 km, written by threshold-auto).
// Each time is first brought to neutral weather: Ely and colleagues 2007 slope per degree WBGT (heatSlope) above 15 degrees, the
// top of the best band in Mantzios and colleagues 2022. The newest marathon is the base. It is scaled by critical speed then
// against critical speed now when both are known, held within 5 percent (safety limit). The range is half the spread of the
// runner's own marathons, never below 2 percent (the typical error of critical speed, Galbraith and colleagues 2011) and never
// above 5 percent; with one marathon it is 3 percent.
function ownMarathon(results, t) {
  const from = addDays(t, -365);
  const ms = results.filter((r) => r.kind === "race" && r.day >= from && Number(r.data?.distance_m) >= 42e3 && Number(r.data?.time_s) > 7e3 && !r.data?.excluded).map((r) => {
    const raw = Number(r.data.time_s), w = r.data.wbgt;
    const neutral = typeof w === "number" && w > 15 ? raw / (1 + heatSlope(raw) * (w - 15)) : raw;
    return { day: r.day, neutral, cs: Number(r.data.cs_then_ms) || null };
  }).sort((a, b) => b.day.localeCompare(a.day));
  if (!ms.length) return null;
  const base = ms[0];
  const tests = results.filter((r) => r.kind === "run_test" && Number(r.data?.critical_speed_ms) > 0).sort((a, b) => b.day.localeCompare(a.day));
  const csNow = tests.length ? Number(tests[0].data.critical_speed_ms) : null;
  let f = base.cs && csNow ? base.cs / csNow : 1;
  f = Math.max(0.95, Math.min(1.05, f));
  const times = ms.map((m) => m.neutral);
  const spread = ms.length > 1 ? (Math.max(...times) - Math.min(...times)) / 2 / base.neutral : 0.03;
  const band = ms.length > 1 ? Math.max(0.02, Math.min(0.05, spread)) : 0.03;
  return { mid: base.neutral * f, band, day: base.day };
}
function estimate(p, results, workouts, t, raceWbgt) {
  // No tested method predicts an ultramarathon finish from training data (rule 14.3), so none is shown.
  if (p.race_distance === "ultra") return { missing: "ultra" };
  if (!RUN_DIST[p.race_distance]) return { missing: "triathlon" };
  const target = RUN_DIST[p.race_distance];
  // Own marathon first (18 December 2026, AI Coach doc claude/Arabian_Method_Threshold_Algorithm_AM-CS1.md, part "Marathon estimate"):
  // a marathon of the last 12 months, saved by threshold-auto with the weather of its day and the critical speed of the 16 weeks
  // before it, predicts the next marathon without stretching a shorter result to 42 km.
  if (p.race_distance === "marathon") {
    const own = ownMarathon(results, t);
    if (own) {
      const out = { mid_s: Math.round(own.mid), low_s: Math.round(own.mid * (1 - own.band)), high_s: Math.round(own.mid * (1 + own.band)), method: "own_marathon", missing: null, basis_day: own.day };
      if (raceWbgt != null && raceWbgt > 15) {
        const pen = heatSlope(own.mid) * (raceWbgt - 10);
        out.heat_low_s = Math.round(out.low_s * (1 + pen));
        out.heat_high_s = Math.round(out.high_s * (1 + pen));
        out.heat_wbgt = r1(raceWbgt);
      }
      return out;
    }
  }
  const from = addDays(t, -56);
  const cands = [];
  for (const r of results.filter((x) => x.day >= from)) {
    if (r.kind === "race" && r.data?.distance_m && r.data?.time_s && r.data.distance_m >= 3e3 && r.data.distance_m < 42e3) cands.push({ d: Number(r.data.distance_m), t: Number(r.data.time_s), day: r.day, src: "race" });
    if (r.kind === "run_test" && r.data?.distance_m) cands.push({ d: Number(r.data.distance_m), t: 1800, day: r.day, src: "test" });
  }
  if (!cands.length) return { missing: "result" };
  cands.sort((a, b) => b.d - a.d || b.day.localeCompare(a.day));
  const base = cands[0];
  let mid, method;
  if (p.race_distance === "marathon") {
    const first = workouts.map((w) => w.started_at.slice(0, 10)).sort()[0];
    if (!first || daysBetween(first, t) < 28) return { missing: "four_weeks" };
    const km4 = workouts.filter((w) => w.sport === "run" && w.started_at.slice(0, 10) >= addDays(t, -28)).reduce((s, w) => s + (Number(w.distance_m) || 0), 0) / 1e3;
    const milesWeek = km4 / 4 / 1.60934;
    const vR = target / riegel(base.t, base.d, target, 1.07);
    const v = 0.16018617 + 0.83076202 * vR + 0.06423826 * (milesWeek / 10);
    mid = target / v;
    method = "vickers_vertosick_model_1";
  } else {
    mid = riegel(base.t, base.d, target, 1.06);
    method = "riegel_1_06";
  }
  // Marathon from a shorter result: the model's own published error, mean squared error 228 minutes squared, so about 15 minutes
  // either side (Vickers and Vertosick 2016). Other distances keep 3 percent.
  const band = p.race_distance === "marathon" ? VV_RMSE_S / mid : 0.03;
  const out = { mid_s: Math.round(mid), low_s: Math.round(mid * (1 - band)), high_s: Math.round(mid * (1 + band)), method, missing: null, basis_day: base.day };
  if (raceWbgt != null && raceWbgt > 15) {
    const mEq = p.race_distance === "marathon" ? mid : riegel(mid, target, 42195, 1.07);
    const pen = heatSlope(mEq) * HEAT_DISTANCE_FACTOR[p.race_distance] * (raceWbgt - 10);
    out.heat_low_s = Math.round(out.low_s * (1 + pen));
    out.heat_high_s = Math.round(out.high_s * (1 + pen));
    out.heat_wbgt = r1(raceWbgt);
  }
  return out;
}

// ---------- weather ----------
async function forecastHourly(lat, lon, days = 16) {
  try {
    const f = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,relative_humidity_2m&timezone=auto&forecast_days=${days}`).then((r) => r.json());
    const m = new Map();
    (f.hourly?.time ?? []).forEach((t, i) => {
      const T = f.hourly.temperature_2m[i], H = f.hourly.relative_humidity_2m[i];
      if (T != null && H != null) m.set(t, wbgtEstimate(T, H));
    });
    return m;
  } catch {
    return new Map();
  }
}
async function seaTemps(lat, lon) {
  try {
    const f = await fetch(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&hourly=sea_surface_temperature&timezone=auto&forecast_days=8`).then((r) => r.json());
    const byDay = new Map();
    (f.hourly?.time ?? []).forEach((t, i) => {
      const v = f.hourly.sea_surface_temperature[i];
      if (v == null) return;
      const day = t.slice(0, 10);
      byDay.set(day, Math.max(byDay.get(day) ?? -99, v));
    });
    return byDay;
  } catch {
    return new Map();
  }
}
const wbgtAt = (m, day, minutes) => {
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  return m.get(`${day}T${h}:00`) ?? null;
};

// ---------- H. wetsuit rules (World Triathlon 2026, rule 4.2, age groups) ----------
var SWIM_M = { sprint: 750, olympic: 1500, "70.3": 1900, ironman: 3800 };
function wetsuit(distance, sst, age) {
  if (sst == null) return null;
  const forbidAt = SWIM_M[distance] > 1500 || age != null && age >= 60 ? 24.6 : 22;
  if (sst <= 15.9) return "mandatory";
  if (sst >= forbidAt) return "forbidden";
  return "allowed";
}

// ---------- C. race plan text ----------
function carbBand(hours) {
  if (hours == null) return null;
  if (hours < 1) return { en: "Under an hour you do not need to eat during the race.", ar: "في سباق أقل من ساعة لا تحتاج إلى الأكل أثناء السباق." };
  if (hours < 2) return { en: "Up to 30 grams of carbohydrate an hour, only in forms you have used in training.", ar: "حتى 30 غراما من الكربوهيدرات في الساعة، وبالأشكال التي جربتها في التدريب فقط." };
  if (hours < 2.5) return { en: "Up to 60 grams of carbohydrate an hour, only in forms you have used in training.", ar: "حتى 60 غراما من الكربوهيدرات في الساعة، وبالأشكال التي جربتها في التدريب فقط." };
  return { en: "Up to 90 grams of carbohydrate an hour from products that mix glucose and fructose, and only the amount you have practiced in training.", ar: "حتى 90 غراما من الكربوهيدرات في الساعة من منتجات تجمع الغلوكوز والفركتوز، وبالكمية التي تدربت عليها فقط." };
}
var TRI_HOURS = { sprint: 1.5, olympic: 3, "70.3": 6, ironman: 12 };
var DIST_NAME = { "5k": ["5 km", "5 كم"], "10k": ["10 km", "10 كم"], half_marathon: ["half marathon", "نصف الماراثون"], marathon: ["marathon", "الماراثون"], sprint: ["sprint triathlon", "الترايثلون السريع"], olympic: ["Olympic triathlon", "الترايثلون الأولمبي"], "70.3": ["70.3", "70.3"], ironman: ["Ironman", "الآيرونمان"], ultra: ["ultramarathon", "الألترا ماراثون"] };
function hrRange(z, i) {
  if (!z?.hr?.[i]) return "";
  const [a, b] = z.hr[i];
  return b ? `${a} to ${b}` : `${a}+`;
}
function racePlan(p, est, zones, raceWbgt, sst, stage) {
  const en = [], ar = [];
  const tri = !!TRI_HOURS[p.race_distance];
  const ultra = p.race_distance === "ultra";
  const km = ultra && Number(p.race_km) > 42.2 ? Math.round(Number(p.race_km) * 10) / 10 : null;
  const [nEn, nAr] = ultra ? [km ? `${km} km ultramarathon` : "ultramarathon", km ? `الألترا ماراثون (${km} كم)` : "الألترا ماراثون"] : DIST_NAME[p.race_distance] ?? [p.race_distance, p.race_distance];
  const age = p.birth_year ? Number(p.race_date.slice(0, 4)) - p.birth_year : null;
  const hours = tri ? TRI_HOURS[p.race_distance] : est?.mid_s ? est.mid_s / 3600 : null;
  en.push(`Race plan for your ${nEn} on ${p.race_date}${stage === "t3" ? ", updated with the latest forecast" : ""}.`);
  ar.push(`خطة سباق ${nAr} يوم ${p.race_date}${stage === "t3" ? "، محدثة بآخر توقعات الطقس" : ""}.`);
  // estimate and pacing
  if (!tri && est?.mid_s) {
    const dist = RUN_DIST[p.race_distance] / 1e3, tp = est.mid_s / dist;
    en.push(`Estimated finish: ${hms(est.low_s)} to ${hms(est.high_s)}. This is an estimate from your recent results, not a target.`);
    ar.push(`الزمن المتوقع: من ${hms(est.low_s)} إلى ${hms(est.high_s)}. هذا تقدير مبني على نتائجك الأخيرة وليس هدفا.`);
    en.push(`Pacing: run the first quarter at ${pace(tp * 1.02)} to ${pace(tp)} per km, then settle at about ${pace(tp)} per km and keep the effort even.`);
    ar.push(`توزيع الجهد: اجرِ الربع الأول بسرعة ${pace(tp * 1.02)} إلى ${pace(tp)} لكل كيلومتر، ثم استقر عند ${pace(tp)} تقريبا وحافظ على جهد ثابت.`);
  } else if (ultra) {
    // Rule 15.1 for the ultramarathon: pacing by effort, since there is no estimate to pace from. Heart rate is only a ceiling for the
    // first hours, because it drifts over a long race and leading ultra coaches (Koop) pace by perceived effort.
    const rz = zones?.run;
    en.push(`Pacing: start slower than feels necessary, at an effort that lets you talk in full sentences, and in the first hours keep your heart rate in zone 2 or below${rz?.hr ? ` (run zone 2 is ${hrRange(rz, 1)} beats)` : ""}. Later in the race, go by effort rather than heart rate, because over many hours heart rate drifts even at a steady effort. Walk the steep climbs from the start. Studies of 100 km and longer races found that the fastest runners changed pace least and slowed down least.`);
    ar.push(`توزيع الجهد: ابدأ أبطأ مما تظنه لازما، بجهد يسمح لك بالكلام بجمل كاملة، وفي الساعات الأولى أبقِ نبضك في المنطقة الثانية أو أقل${rz?.hr ? ` (المنطقة الثانية للجري من ${hrRange(rz, 1).replace(" to ", " إلى ")} نبضة)` : ""}. وفي المراحل اللاحقة من السباق اعتمد على الإحساس بالجهد لا على النبض، لأن النبض يتغير تدريجيا على مدى الساعات الطويلة حتى مع ثبات الجهد. وامشِ في الصعود الحاد منذ البداية. وقد وجدت دراسات سباقات المئة كيلومتر وما فوقها أن أسرع العدائين كانوا الأقل تغييرا لسرعتهم والأقل تباطؤا.`);
    en.push("There is no finish time estimate for ultramarathons, because no tested method predicts one well from training data.");
    ar.push("لا نقدم زمنا متوقعا لسباقات الألترا ماراثون، لعدم وجود طريقة مجربة تتنبأ به بدقة من بيانات التدريب.");
  } else if (tri) {
    const bz = zones?.bike, rz = zones?.run;
    const bike = { sprint: [2, 3], olympic: [2, 3], "70.3": [1, 2], ironman: [1, 1] }[p.race_distance];
    const zoneTxt = (z, [a, b]) => a === b ? `zone ${a + 1}` : `zone ${a + 1} to zone ${b + 1}`;
    const zoneAr = (z, [a, b]) => a === b ? `المنطقة ${a + 1}` : `المنطقة ${a + 1} إلى ${b + 1}`;
    const bHr = bz?.hr ? ` (heart rate ${hrRange(bz, bike[0])}${bike[1] !== bike[0] ? ` to ${hrRange(bz, bike[1])}` : ""})` : "";
    const bPw = bz?.power ? `, power ${bz.power[bike[0]][0]} to ${bz.power[bike[1]][1] ?? bz.power[bike[1]][0]} W` : "";
    en.push(`Bike: hold ${zoneTxt(bz, bike)}${bHr}${bPw}, with the first 20 minutes at the low end. Run: start in the same zone and only lift the effort in the last third if you feel strong${rz?.hr ? ` (run zone 2 is ${hrRange(rz, 1)} beats)` : ""}.`);
    ar.push(`الدراجة: حافظ على ${zoneAr(bz, bike)}${bz?.hr ? ` (نبض ${hrRange(bz, bike[0])})` : ""}، مع أول 20 دقيقة في الحد الأدنى. الجري: ابدأ في المنطقة نفسها ولا ترفع الجهد إلا في الثلث الأخير إن شعرت بالقوة.`);
    en.push("There is no finish time estimate for triathlon, because no tested method predicts it well.");
    ar.push("لا نقدم زمنا متوقعا للترايثلون، لعدم وجود طريقة مجربة تتنبأ به بدقة.");
  } else {
    en.push("Add a recent race or a 30 minute test result in your profile to get pace targets.");
    ar.push("أضف نتيجة سباق حديث أو اختبار 30 دقيقة في ملفك للحصول على سرعات مستهدفة.");
  }
  // heat
  if (raceWbgt != null) {
    if (raceWbgt >= 27.8) {
      en.push(`Heat: the forecast WBGT at an early start is about ${r1(raceWbgt)} degrees. Race by heart rate and effort, not pace${est?.heat_low_s ? `, and expect about ${hms(est.heat_low_s)} to ${hms(est.heat_high_s)}` : ""}. Start fully hydrated and use every chance to cool down.`);
      ar.push(`الحرارة: مؤشر الحرارة الرطبة المتوقع عند الانطلاق المبكر حوالي ${r1(raceWbgt)} درجة. اعتمد على النبض والجهد لا على السرعة${est?.heat_low_s ? `، وتوقع زمنا بين ${hms(est.heat_low_s)} و${hms(est.heat_high_s)}` : ""}. ابدأ وأنت مرتوٍ تماما واستغل كل فرصة للتبريد.`);
    } else if (est?.heat_low_s) {
      en.push(`Weather: the forecast WBGT is about ${r1(raceWbgt)} degrees, which usually costs a little time: about ${hms(est.heat_low_s)} to ${hms(est.heat_high_s)}.`);
      ar.push(`الطقس: مؤشر الحرارة الرطبة المتوقع حوالي ${r1(raceWbgt)} درجة، وهو ما يضيف عادة بعض الوقت: من ${hms(est.heat_low_s)} إلى ${hms(est.heat_high_s)}.`);
    }
  } else {
    en.push("The weather forecast for race day is not available yet. Your plan will be updated three days before the race.");
    ar.push("توقعات طقس يوم السباق غير متاحة بعد، وستُحدث خطتك قبل السباق بثلاثة أيام.");
  }
  // fuel (rule 15.3; for the ultramarathon the ISSN position stand of 2019 gives 30 to 50 grams an hour)
  const cb = ultra ? { en: "Start eating within the first hour and keep a steady intake of about 30 to 50 grams of carbohydrate an hour from foods and products you have used in training. If you have trained your gut to take more, you can go up to 90 grams an hour from products that mix glucose and fructose. Savory food often sits better later in a long race.", ar: "ابدأ الأكل خلال الساعة الأولى، وحافظ على تناول منتظم بنحو 30 إلى 50 غراما من الكربوهيدرات في الساعة من أطعمة ومنتجات جربتها في التدريب. وإن كنت قد دربت معدتك على كمية أكبر، فيمكنك الوصول إلى 90 غراما في الساعة من منتجات تجمع الغلوكوز والفركتوز. وغالبا ما يكون الطعام المالح أسهل على المعدة في المراحل المتأخرة من السباق الطويل." } : carbBand(hours);
  if (cb) {
    en.push(`Fuel: ${cb.en}`);
    ar.push(`الوقود: ${cb.ar}`);
  }
  // fluid
  if (ultra) {
    // Rule 15.4: drink to thirst and never more than the sweat rate; the finish time, and so the 2% allowance, is not known.
    const sweat = Number(p.sweat_rate_lph) || null;
    en.push(`Fluid: drink to thirst${sweat ? `, and never more than your sweat rate of ${r1(sweat)} liters an hour from your sweat test` : ""}. In races this long, drinking more than you sweat is the main cause of dangerously low blood sodium.${sweat ? "" : " A sweat rate test in your profile gives you a personal upper limit."}`);
    ar.push(`السوائل: اشرب حسب العطش${sweat ? `، ولا تتجاوز معدل تعرقك البالغ ${r1(sweat)} لتر في الساعة حسب اختبار التعرق` : ""}. ففي السباقات بهذا الطول يكون الشرب بأكثر مما تتعرق السبب الرئيسي لانخفاض الصوديوم الخطير في الدم.${sweat ? "" : " واختبار التعرق في ملفك يعطيك حدا أعلى خاصا بك."}`);
  } else if (p.sweat_rate_lph && p.sweat_mass_kg && hours) {
    const sweat = Number(p.sweat_rate_lph), allow = 0.02 * Number(p.sweat_mass_kg) / hours;
    const f = Math.max(0, Math.min(sweat, sweat - allow));
    const ml = Math.round(f * 1e3 / 50) * 50;
    en.push(`Fluid: about ${ml} ml an hour, from your sweat test (${r1(sweat)} liters an hour). This keeps your loss under 2% of body weight. Never drink more than you sweat, and do not force fluid if you are not thirsty.`);
    ar.push(`السوائل: حوالي ${ml} مل في الساعة، بناء على اختبار التعرق (${r1(sweat)} لتر في الساعة). هذا يبقي فقدانك دون 2% من وزنك. لا تشرب أكثر مما تتعرق، ولا تجبر نفسك على الشرب إن لم تكن عطشانا.`);
  } else {
    en.push("Fluid: drink to thirst. A sweat rate test in your profile gives you a personal target.");
    ar.push("السوائل: اشرب حسب العطش. اختبار التعرق في ملفك يعطيك هدفا خاصا بك.");
  }
  if (ultra || hours != null && hours > 2) {
    en.push("Sodium: use a sports drink or electrolyte product that contains sodium.");
    ar.push("الصوديوم: استخدم مشروبا رياضيا أو منتجا للأملاح يحتوي على الصوديوم.");
  }
  // open water
  if (tri) {
    const w = wetsuit(p.race_distance, sst, age);
    if (sst != null) {
      const wEn = { mandatory: "a wetsuit is mandatory", forbidden: "wetsuits are not allowed", allowed: "a wetsuit is allowed" }[w];
      const wAr = { mandatory: "بدلة الغوص إلزامية", forbidden: "بدلة الغوص غير مسموحة", allowed: "بدلة الغوص مسموحة" }[w];
      en.push(`Swim: the sea is forecast near ${r1(sst)} degrees, so under World Triathlon age group rules ${wEn}. This is an estimate; the head referee's reading one hour before the start decides.`);
      ar.push(`السباحة: حرارة البحر المتوقعة حوالي ${r1(sst)} درجة، لذلك وفق قواعد الاتحاد الدولي للترايثلون لفئات الأعمار ${wAr}. هذا تقدير، والقرار لقراءة الحكم الرئيسي قبل الانطلاق بساعة.`);
    } else {
      en.push("Swim: the sea temperature forecast is not available yet; the head referee announces wetsuit rules one hour before the start.");
      ar.push("السباحة: توقعات حرارة البحر غير متاحة بعد، ويعلن الحكم الرئيسي قواعد بدلة الغوص قبل الانطلاق بساعة.");
    }
  }
  if (p.race_conditions === "altitude") {
    en.push("Altitude: arrive one to two weeks early if you can, or the evening before if not, and race by heart rate and effort.");
    ar.push("الارتفاع: احضر قبل السباق بأسبوع إلى أسبوعين إن أمكن، أو في المساء السابق للسباق، واعتمد على النبض والجهد.");
  } else if (p.race_conditions === "cool") {
    en.push("Cool race: you will likely run faster than your hot weather training suggests. Bring warm clothes for the start.");
    ar.push("سباق في جو بارد: ستكون غالبا أسرع مما يوحي به تدريبك في الحر. أحضر ملابس دافئة للانطلاق.");
  }
  en.push("If you have a medical condition or take medication, check these fuel and fluid targets with your doctor.");
  ar.push("إن كانت لديك حالة صحية أو تتناول دواء، فراجع أهداف الوقود والسوائل هذه مع طبيبك.");
  return { en: en.map(noDash), ar: ar.map((s) => s.replace(/[–—]/g, "،")) };
}

// ---------- note after each workout ----------
const SPORT_AR = { run: "الجري", bike: "الدراجة", swim: "السباحة", strength: "تمرين القوة" };
function templateNote(w, s) {
  const mins = Math.round(w.duration_s / 60);
  const hi = Number(w.minutes_z3 || 0), mid = Number(w.minutes_z2 || 0);
  if (!s) return {
    en: `Unplanned ${w.sport}, ${mins} minutes. It counts toward this week's load.`,
    ar: `حصة ${SPORT_AR[w.sport] ?? w.sport} غير مخططة، ${mins} دقيقة، وتُحتسب ضمن حمل هذا الأسبوع.`
  };
  const en = [`Planned ${s.minutes} minutes, done ${mins}.`], ar = [`المخطط ${s.minutes} دقيقة، والمنجز ${mins}.`];
  if (s.intensity === "easy" && hi + mid > 0.2 * mins && mins >= 20) {
    en.push(`About ${Math.round(hi + mid)} minutes were above easy effort. Keeping easy days easy helps the hard sessions work.`);
    ar.push(`حوالي ${Math.round(hi + mid)} دقيقة كانت فوق الجهد السهل. إبقاء الأيام السهلة سهلة يساعد الحصص الصعبة على تحقيق فائدتها.`);
  } else if (s.intensity === "hard" && hi < 5 && mins >= 20) {
    en.push("Little of it reached hard effort. That is fine if you felt tired, and the coach can move the hard work to another day.");
    ar.push("لم يصل جزء كبير منها إلى الجهد الصعب، ولا بأس إن كنت متعبا، ويمكن للمدرب نقل العمل الصعب إلى يوم آخر.");
  } else if (mins >= 0.8 * s.minutes && mins <= 1.2 * s.minutes) {
    en.push("It matches the plan well.");
    ar.push("تتوافق مع الخطة بشكل جيد.");
  }
  if (mins > 1.3 * s.minutes) {
    en.push("It was much longer than planned, so take the next easy day as written and tell the coach if you feel tired.");
    ar.push("كانت أطول بكثير من المخطط، فالتزم باليوم السهل التالي كما هو وأخبر المدرب إن شعرت بالتعب.");
  }
  if (mins < 0.7 * s.minutes) {
    en.push("It was shorter than planned; the next days stay as written unless you tell the coach otherwise.");
    ar.push("كانت أقصر من المخطط، وتبقى الأيام القادمة كما هي ما لم تخبر المدرب بغير ذلك.");
  }
  return { en: en.join(" "), ar: ar.join(" ") };
}
async function aiNote(db, userId, w, s) {
  const facts = {
    sport: w.sport,
    minutes_done: Math.round(w.duration_s / 60),
    distance_km: w.distance_m ? r1(w.distance_m / 1e3) : null,
    avg_hr: w.avg_hr,
    minutes_easy: Math.round(w.minutes_z1 || 0), minutes_moderate: Math.round(w.minutes_z2 || 0), minutes_hard: Math.round(w.minutes_z3 || 0),
    planned: s ? { title: s.title_en, kind: s.kind, intensity: s.intensity, minutes: s.minutes } : null
  };
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env("ANTHROPIC_API_KEY"), "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: NOTE_MODEL,
      max_tokens: 4e3,
      system: "You write a short note to an endurance athlete about one completed workout, compared with what was planned. Two or three plain sentences: what went to plan, what did not, and what it means for the next few days. No medical advice, no praise words, no exclamation marks, no slogans, no em or en dashes, no short clipped sentences for effect. Never encourage training through pain. Reply only with JSON {\"en\": \"American English text\", \"ar\": \"Modern Standard Arabic text\"}.",
      messages: [{ role: "user", content: JSON.stringify(facts) }]
    })
  });
  if (!r.ok) { console.error("aiNote http", r.status, (await r.text()).slice(0, 300)); return null; }
  const j = await r.json();
  await record(db, userId, "feedback", NOTE_MODEL, j.usage);
  // The model uses several hundred output tokens before it writes, and with a limit of 1,000 about a third of the notes
  // were cut off and fell back to the template (found 8 Dec 2026). A note is used only when the reply finished.
  if (j.stop_reason !== "end_turn") {
    console.error("aiNote stop", j.stop_reason, j.usage?.output_tokens);
    return null;
  }
  try {
    const txt = (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("");
    if (!txt.includes("{")) console.error("aiNote empty", j.stop_reason, JSON.stringify((j.content ?? []).map((c) => c.type)));
    const o = JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1));
    if (o.en && o.ar) return { en: noDash(o.en), ar: String(o.ar).replace(/\s*[–—]\s*/g, "، ") };
  } catch (e) { console.error("aiNote parse", String(e)); }
  return null;
}

// ---------- main ----------
Deno.serve(async (req) => {
  try {
    requireServer(req);
  } catch (r) {
    return r;
  }
  __icReset();
  const db = admin();
  const t = today();
  const hourUtc = new Date().getUTCHours();
  const out = { zones: 0, estimates: 0, summer: 0, race_plans: 0, notes: 0, open_water: 0 };
  const { data: athletes } = await db.from("profiles").select("*").eq("status", "active");
  const wx = new Map(), sea = new Map();
  const wxFor = async (country) => {
    if (!wx.has(country)) { const c = cityOf(country); wx.set(country, await forecastHourly(c.lat, c.lon)); }
    return wx.get(country);
  };
  const seaFor = async (country) => {
    if (!sea.has(country)) { const c = cityOf(country); const s = c.coast ?? c; sea.set(country, await seaTemps(s.lat, s.lon)); }
    return sea.get(country);
  };
  let aiBudget = 40;
  for (const p of athletes ?? []) {
    try {
      const [{ data: results }, { data: workouts }] = await Promise.all([
        db.from("fitness_results").select("day, kind, data").eq("user_id", p.user_id).gte("day", addDays(t, -365)),
        db.from("workouts").select("id, started_at, sport, duration_s, distance_m, avg_hr, minutes_z1, minutes_z2, minutes_z3").eq("user_id", p.user_id).gte("started_at", addDays(t, -60))
      ]);
      // A. zones
      const z = zonesFrom(results ?? []);
      if (JSON.stringify(z) !== JSON.stringify(p.zones ?? null)) {
        await db.from("profiles").update({ zones: z }).eq("user_id", p.user_id);
        p.zones = z;
        out.zones++;
      }
      const w = await wxFor(p.country);
      const startMin = USUAL[p.train_time] ?? 360;
      // B. estimate (refreshed every run, history kept once a day)
      let raceWbgt = null;
      if (p.race_date && p.race_date >= t && daysBetween(t, p.race_date) <= 15) raceWbgt = wbgtAt(w, p.race_date, 360);
      if (p.race_distance && p.race_date && p.race_date >= t) {
        const est = estimate(p, results ?? [], workouts ?? [], t, raceWbgt);
        const { data: prev } = await db.from("predictions").select("history").eq("user_id", p.user_id).maybeSingle();
        let history = prev?.history ?? [];
        if (est.mid_s && !history.some((h) => h.day === t)) history = [...history, { day: t, mid_s: est.mid_s }].slice(-60);
        await db.from("predictions").upsert({ user_id: p.user_id, updated_at: new Date().toISOString(), race_distance: p.race_distance, low_s: est.low_s ?? null, mid_s: est.mid_s ?? null, high_s: est.high_s ?? null, heat_low_s: est.heat_low_s ?? null, heat_high_s: est.heat_high_s ?? null, heat_wbgt: est.heat_wbgt ?? null, method: est.method ?? null, missing: est.missing ?? null, history });
        out.estimates++;
        // C. race plans at 14 and 3 days
        const dtr = daysBetween(t, p.race_date);
        const stage = dtr <= 3 ? "t3" : dtr <= 14 ? "t14" : null;
        if (stage) {
          const { data: have } = await db.from("race_plans").select("id").eq("user_id", p.user_id).eq("race_date", p.race_date).eq("stage", stage).maybeSingle();
          if (!have) {
            const sst = TRI_HOURS[p.race_distance] ? (await seaFor(p.country)).get(p.race_date) ?? null : null;
            const content = racePlan(p, est, p.zones, raceWbgt, sst, stage);
            await db.from("race_plans").insert({ user_id: p.user_id, race_date: p.race_date, stage, content: { ...content, wbgt: raceWbgt, sst } });
            out.race_plans++;
            const { data: u } = await db.auth.admin.getUserById(p.user_id);
            const email = u?.user?.email, ar = p.lang === "ar";
            if (email) {
              const lines = (ar ? content.ar : content.en).map((l) => ar ? arDigits(l) : l);
              const sign = ar ? "فريق المنهج العربي" : "Arabian Method Team";
              const text = lines.join("\n\n") + `\n\n${sign}\nhttps://arabianmethod.com/#raceplan`;
              const html = nsMail(ar, lines, { href: "https://arabianmethod.com/#raceplan", label: ar ? "افتح خطة السباق" : "Open my race plan" });
              await sendEmail(email, ar ? "خطة سباقك من المنهج العربي" : "Your race plan from Arabian Method", html, text);
            }
          }
        }
      }
      // G. summer indoor mode, once a day at 12:00 UTC
      if (hourUtc === 12) {
        let on = p.summer_active;
        if (p.summer_mode === "never") on = false;
        else if (p.summer_mode === "always") on = true;
        else {
          const days = [1, 2, 3, 4, 5, 6, 7].map((k) => addDays(t, k));
          const vals = days.map((d2) => wbgtAt(w, d2, startMin)).filter((x) => x != null);
          const trainDays = days.filter((d2) => (p.train_days ?? []).includes(dow(d2)));
          const hot = trainDays.filter((d2) => (wbgtAt(w, d2, startMin) ?? 0) >= 30.1).length;
          if (!on && hot >= 3) on = true;
          else if (on && vals.length >= 7 && vals.every((x) => x < 27.8)) on = false;
        }
        if (on !== p.summer_active) {
          await db.from("profiles").update({ summer_active: on }).eq("user_id", p.user_id);
          out.summer++;
        }
      }
      // H and G4. open water sessions in the next two days
      const { data: ows } = await db.from("sessions").select("id, day, title_en, title_ar, minutes, intensity, kind, steps, downgraded_reason, plans!inner(status)").eq("user_id", p.user_id).eq("sport", "swim").in("day", [addDays(t, 1), addDays(t, 2)]).in("plans.status", ["approved", "sent"]);
      for (const s of (ows ?? []).filter((x) => /open water|المياه المفتوحة/i.test(`${x.title_en} ${x.title_ar}`) && !x.downgraded_reason)) {
        const sst = (await seaFor(p.country)).get(s.day);
        if (sst == null) continue;
        let upd = null;
        if (sst >= 32 || sst < 12) upd = { title_en: "Pool swim instead of open water", title_ar: "سباحة في المسبح بدل المياه المفتوحة", downgraded_reason: sst >= 32 ? "sea_too_warm" : "sea_too_cold" };
        else if (sst >= 31) upd = { intensity: "easy", kind: "easy", minutes: Math.min(s.minutes, 20), title_en: "Easy open water swim, 20 min at most", title_ar: "سباحة سهلة في المياه المفتوحة، 20 دقيقة كحد أقصى", steps: [{ min: Math.min(s.minutes, 20), zone: 1, label_en: "easy", label_ar: "سهل" }], downgraded_reason: "sea_warm" };
        else if (sst < 16) upd = { downgraded_reason: "wetsuit_needed", title_en: `${s.title_en} (wetsuit only)`, title_ar: `${s.title_ar} (ببدلة الغوص فقط)` };
        if (upd) {
          // A changed session counts as not yet emailed, so the morning email shows the change (daily, 8 Dec 2026).
          await db.from("sessions").update({ ...upd, eve_emailed_day: null }).eq("id", s.id);
          out.open_water++;
        }
      }
      // note after each completed workout (last 48 hours)
      const recent = (workouts ?? []).filter((x) => Date.parse(x.started_at) >= Date.now() - 48 * 36e5 && x.duration_s >= 600);
      if (recent.length) {
        const { data: done } = await db.from("workout_notes").select("workout_id").in("workout_id", recent.map((x) => x.id));
        const doneIds = new Set((done ?? []).map((x) => x.workout_id));
        const off = cityOf(p.country).tz;
        for (const wk of recent.filter((x) => !doneIds.has(x.id))) {
          const day = new Date(Date.parse(wk.started_at) + off * 36e5).toISOString().slice(0, 10);
          const { data: ss } = await db.from("sessions").select("id, sport, kind, intensity, minutes, title_en, plans!inner(status)").eq("user_id", p.user_id).eq("day", day).in("plans.status", ["approved", "sent"]);
          const s = (ss ?? []).find((x) => x.sport === wk.sport || x.sport === "brick" && (wk.sport === "bike" || wk.sport === "run")) ?? null;
          let note = null, source = "template";
          if (aiBudget > 0 && await canSpend(db)) {
            aiBudget--;
            note = await aiNote(db, p.user_id, wk, s).catch((e) => { console.error("aiNote", String(e)); return null; });
            if (note) source = "ai";
          }
          note = note ?? templateNote(wk, s);
          await db.from("workout_notes").insert({ workout_id: wk.id, user_id: p.user_id, day, session_id: s?.id ?? null, text_en: note.en, text_ar: note.ar, source });
          out.notes++;
        }
      }
    } catch (e) {
      console.error("athlete", p.user_id, e);
    }
  }
  // ---------- watch connection check, once a day at 07:40 Bahrain (rule: reconnect email, at most one a week) ----------
  const connParam = new URL(req.url).searchParams.get("conn");
  if (hourUtc === 4 || connParam === "1" || connParam === "dry") {
    out.conn_alerts = 0;
    if (connParam === "dry") out.conn_dry = [];
    const { data: toks } = await db.from("intervals_tokens").select("user_id, access_token");
    const tokMap = new Map((toks ?? []).map((x) => [x.user_id, x.access_token]));
    for (const p of athletes ?? []) {
      try {
        const tok = tokMap.get(p.user_id);
        if (!tok) continue;
        if (__ic.stop) break;
        let kind = null, since = null, raceDay = null;
        const r = await fetch(`https://intervals.icu/api/v1/athlete/0/wellness?oldest=${addDays(t, -1)}&newest=${t}`, { headers: { Authorization: `Bearer ${tok}` } });
        if (r.status === 401 || r.status === 403 || r.status === 429) {
          // A 401 ends the connection. A 403 ends it only when the second wellness call also fails. A 429 stops all calls for this run.
          const decision = await __icDecide(r.status, tok, r.headers.get("Retry-After"));
          if (decision === "rate") break;
          if (decision !== "ended") continue;
          if (connParam === "dry") { out.conn_dry.push({ user: p.user_id.slice(0, 8), kind: "ended", since: null }); continue; }
          await __icEnd(db, p.user_id, sendEmail);
          out.conn_ended = (out.conn_ended ?? 0) + 1;
          continue;
        }
        const { data: recent } = await db.from("connection_alerts").select("id").eq("user_id", p.user_id).gte("sent_at", new Date(Date.now() - 7 * 864e5).toISOString()).limit(1);
        if (recent?.length) continue;
        if (r.ok) {
          const [{ data: w }, { data: c }, { data: planned }, { data: wAny }] = await Promise.all([
            db.from("workouts").select("started_at").eq("user_id", p.user_id).eq("source", "intervals").order("started_at", { ascending: false }).limit(1),
            db.from("checkins").select("day").eq("user_id", p.user_id).eq("source", "intervals").order("day", { ascending: false }).limit(1),
            db.from("sessions").select("id, day, sport, minutes, plans!inner(status)").eq("user_id", p.user_id).gte("day", addDays(t, -7)).lt("day", t).in("plans.status", ["approved", "sent"]),
            db.from("workouts").select("started_at").eq("user_id", p.user_id).order("started_at", { ascending: false }).limit(1)
          ]);
          const last = [w?.[0]?.started_at?.slice(0, 10), c?.[0]?.day].filter(Boolean).sort().pop() ?? null;
          const real = (planned ?? []).filter((s) => s.sport !== "rest" && Number(s.minutes) > 0);
          const due = real.filter((s) => s.day >= addDays(t, -5)).length;
          if (due >= 2 && (!last || last < addDays(t, -5))) { kind = "stale"; since = last; }
          else {
            // Sleep data still arrives but workouts have stopped (added 8 Dec 2026): usually the Garmin link in Intervals.icu passes
            // wellness data and no activities. Workouts of any source count, and a new connection gets 7 days before this applies.
            // The sign that the athlete has been training is two planned sessions in the last 7 days, or a race the athlete reported
            // (last_race_date) in the last 30 days, at least 2 days ago, that came after the last workout we have.
            const lastW = wAny?.[0]?.started_at?.slice(0, 10) ?? null, lastC = c?.[0]?.day ?? null;
            const linkedAt = p.intervals_connected_at ? String(p.intervals_connected_at).slice(0, 10) : null;
            const old = lastW ? lastW < addDays(t, -7) : !!linkedAt && linkedAt < addDays(t, -7);
            const lr = p.last_race_date ? String(p.last_race_date).slice(0, 10) : null;
            const race = lr && lr <= addDays(t, -2) && lr >= addDays(t, -30) && (!lastW || lr > lastW) ? lr : null;
            if (lastC && lastC >= addDays(t, -3) && old && (real.length >= 2 || race)) { kind = "no_workouts"; since = lastW; raceDay = race; }
          }
        }
        if (!kind) continue;
        if (connParam === "dry") { out.conn_dry.push({ user: p.user_id.slice(0, 8), kind, since, race: raceDay }); continue; }
        const { data: u } = await db.auth.admin.getUserById(p.user_id);
        const email = u?.user?.email;
        if (!email) continue;
        const ar = p.lang === "ar";
        const first = String(p.full_name || "").trim().split(/\s+/)[0] || "";
        const fmt = (d) => new Intl.DateTimeFormat(ar ? "ar-u-nu-latn" : "en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"));
        const link = "https://arabianmethod.com/#connect";
        let subject, lines;
        if (kind === "auth") {
          subject = ar ? "يرجى إعادة ربط ساعتك بالمنهج العربي" : "Please reconnect your watch to Arabian Method";
          lines = ar ? [
            first ? `مرحبا ${first}،` : "مرحبا،",
            "توقف ربط حسابك في Intervals.icu بالمنهج العربي، لذلك لا تصل تمارينك إلى مدربك ولا يمكن إرسال الحصص الجديدة إلى ساعتك.",
            "لإصلاح ذلك، افتح صفحة التسجيل اليومي والساعة واضغط زر Intervals.icu لإعادة الربط، فتعود خطتك إلى متابعة تدريبك."
          ] : [
            first ? `Hello ${first},` : "Hello,",
            "Your Intervals.icu connection to Arabian Method has stopped working, so your workouts are not reaching your coach and new sessions cannot reach your watch.",
            "To fix it, open the Check-in and watch page and press the Intervals.icu button to connect again, so your plan keeps following your training."
          ];
        } else if (kind === "stale") {
          subject = ar ? "لم تصلنا تمارينك مؤخرا" : "We have not received your workouts recently";
          const when = since ? (ar ? `منذ ${fmt(since)}` : `since ${fmt(since)}`) : (ar ? "خلال الأيام الماضية" : "over the past few days");
          lines = ar ? [
            first ? `مرحبا ${first}،` : "مرحبا،",
            `لم تصلنا أي تمارين أو بيانات نوم من ساعتك ${when}، مع أن خطتك كانت تتضمن حصصا في تلك الأيام.`,
            "إن كنت تتدرب، فقد يكون الربط بين ساعتك وIntervals.icu قد توقف. افتح تطبيق Intervals.icu أو موقعه وتأكد أن ساعة Garmin أو Apple أو غيرها ما زالت مربوطة هناك، ثم راجع صفحة التسجيل اليومي والساعة.",
            "وإن كنت في راحة أو سفر فيمكنك تجاهل هذه الرسالة، ويمكنك إخبار مدربك في صفحة المدرب لتتكيف خطتك."
          ] : [
            first ? `Hello ${first},` : "Hello,",
            `We have not received any workouts or sleep data from your watch ${when}, although your plan had sessions on those days.`,
            "If you have been training, the link between your watch and Intervals.icu may have stopped. Open the Intervals.icu app or website and check that your Garmin, Apple Watch or other device is still connected there, then check the Check-in and watch page.",
            "If you have been resting or traveling, you can ignore this email, and you can tell your coach on the Coach page so the plan can adjust."
          ];
        } else {
          subject = ar ? "تمارينك لا تصل إلى المنهج العربي" : "Your workouts are not reaching Arabian Method";
          const when = since ? (ar ? `منذ ${fmt(since)}` : `since ${fmt(since)}`) : (ar ? "منذ ربط ساعتك" : "since you connected your watch");
          lines = ar ? [
            first ? `مرحبا ${first}،` : "مرحبا،",
            `ما زالت بيانات نومك ونبض الراحة تصلنا من ساعتك، لكن لم يصلنا أي تمرين ${when}، ${raceDay ? `بما في ذلك سباقك يوم ${fmt(raceDay)}` : "مع أن خطتك كانت تتضمن حصصا في هذه الأيام"}، لذلك يخطط مدربك دون أن يرى تدريبك الأخير.`,
            "يحدث هذا عادة عندما ينقل ربط Garmin في Intervals.icu بيانات النوم والصحة دون التمارين. افتح الإعدادات (Settings) في Intervals.icu، ثم قسم Garmin ضمن الاتصالات (Connections)، وتأكد أن خيار Download activities مفعل دون تحديد أنواع معينة من التمارين.",
            "وإن كان مفعلا، فافصل Garmin هناك، واحذف Intervals.icu من التطبيقات المتصلة (Connected Apps) في Garmin Connect، ثم اربطه من جديد مع تفعيل جميع الأذونات، واستخدم Download old data لاستعادة التمارين الناقصة.",
            "وإلى أن يعود الربط، يمكنك رفع ملفات تمارينك (.fit أو .tcx أو .gpx) في صفحة التسجيل اليومي والساعة. وإن لم تكن تتدرب في هذه الفترة فيمكنك تجاهل هذه الرسالة."
          ] : [
            first ? `Hello ${first},` : "Hello,",
            `Your sleep and resting heart rate still reach us from your watch, but no workouts have arrived ${when}, ${raceDay ? `including your race on ${fmt(raceDay)}` : "although your plan had sessions on those days"}. Your coach is planning without seeing your recent training.`,
            "This usually means the Garmin link in Intervals.icu is passing your health data but not your activities. In Intervals.icu, open Settings, then the Garmin section under Connections, and check that Download activities is switched on with no activity type filter.",
            "If it already is, disconnect Garmin there, remove Intervals.icu from Connected Apps in Garmin Connect, connect again with every permission switched on, and use Download old data to bring back the missing workouts.",
            "Until the link works again, you can upload your workout files (.fit, .tcx or .gpx) on the Check-in and watch page. If you have not been training, you can ignore this email."
          ];
        }
        const sign = ar ? "فريق المنهج العربي" : "Arabian Method Team";
        if (ar) lines = lines.map(arDigits);
        const text = lines.join("\n\n") + `\n\n${link}\n\n${sign}`;
        const html = nsMail(ar, lines, { href: link, label: ar ? "افتح صفحة التسجيل اليومي والساعة" : "Open the Check-in and watch page" });
        if (await sendEmail(email, subject, html, text)) {
          await db.from("connection_alerts").insert({ user_id: p.user_id, kind, last_data_day: since });
          out.conn_alerts++;
        }
      } catch (e) {
        console.error("conn", p.user_id, e);
      }
    }
  }
  return json(out);
});

