// 1 Jan 2027 (v23): audit of what reaches the watch. Intervals alternate with their recoveries, a pace named in a step is its target, strides are 20 seconds, units in labels are written so that Intervals.icu leaves them alone, and a bike and run session made easy is shared between its two parts.
// 1 Jan 2027 (v21): a session with distance_km reaches the watch in kilometers and every other session in minutes (amKm, amLabel, amLen).
// Version 20, 22 Dec 2026 (Friday plan cycle, AI Coach project): a session the next plan replaced is taken off the member's Intervals.icu calendar
//   (table sessions_replaced, PUT /athlete/0/events/bulk-delete by external id), and the week recap reads the week before from the shared week block.
// Build in progress 26 Nov 2026 to 1 Apr 2027: change this function only from the Training project (claude/arabian-method-coaching-spec.md, claude/ai-coach-build-log.md).
// Changed on 8 Dec 2026 from the AI Coach project at Dr. Saqer's direct request (quick fixes audit, AI Coach doc claude/Arabian_Method_Quick_Fixes_Done_2026-12-08.md):
//   the three emails use the site's Night and sand theme, Arabic emails use Arabic-Indic digits and the Arabic comma and sign as فريق المنهج العربي,
//   and ?preview=1&lang=en|ar returns a sample email as HTML without reading athletes or sending anything.
//   Later on 8 Dec 2026 the Intervals.icu disconnect email in the shared block below took the same Night and sand design.
//   Later still on 8 Dec 2026, to keep daily sending under the free limit of 100 emails a day: the morning email goes only when a
//   session for today changed that morning or was not in an evening or week email (sessions.eve_emailed_day), and the notes on
//   recent workouts go in whichever daily email goes out first.
//   In the re-audit the same day: the AI note in the evening email had never appeared, because its limit of 200 output tokens ran
//   out before the model wrote anything. The limit is now 2,000, a reply that did not finish is left out, and the calls go in ai_usage.
// Version 17, 10 December 2026 (Training project, step G2 of the game layer): the week email gains three short lines about the week
//   just ended (sessions kept, the longest session kept, weeks in a row with the level), only while the database row feature_flags g2
//   is on and the athlete shows progress marks. No new email. Without the flag or its table the email is exactly as in version 16.
// Version 18, 10 December 2026 (final audit of the game layer): weekRecap returns Arabic lines with Arabic-Indic digits itself, so the
//   ?recap test aid and any caller show the same digits as the email. Nothing else changed.
// _shared/util.ts
import { createClient } from "npm:@supabase/supabase-js@2";
var env = (k, fallback) => {
  const v = Deno.env.get(k) ?? fallback;
  if (v === void 0) throw new Error(`Missing secret ${k}`);
  return v;
};
function admin() {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
}
var cors = {
  "Access-Control-Allow-Origin": env("SITE_URL", "https://arabianmethod.com"),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
};
function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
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
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(/* @__PURE__ */ new Date());
}
async function sendEmail(to, subject, html, text) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) {
    console.log("RESEND_API_KEY not set; email skipped:", subject);
    return false;
  }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("MAIL_FROM", "Arabian Method <coach@arabianmethod.com>"), to: [to], subject, html, text })
  });
  if (!r.ok) console.error("Email failed", r.status, await r.text());
  return r.ok;
}
function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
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

// _shared/intervals.ts
var API = "https://intervals.icu/api/v1";
async function tokenFor(db, userId) {
  if (__ic.ended.has(userId)) return null;
  const { data } = await db.from("intervals_tokens").select("access_token, athlete_id").eq("user_id", userId).maybeSingle();
  if (data) __ic.tok.set(data.access_token, { db, userId });
  return data ? { token: data.access_token, athlete: data.athlete_id } : null;
}
async function call(token, path, init = {}) {
  if (__ic.stop) throw new Error(`Intervals ${path} skipped: calls are stopped for this run after HTTP 429`);
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init.headers || {} } });
  if (!r.ok) {
    const body = await r.text();
    await __icOnError(r.status, r.headers, token, sendEmail);
    throw new Error(`Intervals ${path} ${r.status}: ${body}`);
  }
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
var SPORT = {
  Run: "run",
  VirtualRun: "run",
  TrailRun: "run",
  Ride: "bike",
  VirtualRide: "bike",
  GravelRide: "bike",
  MountainBikeRide: "bike",
  Swim: "swim",
  OpenWaterSwim: "swim",
  WeightTraining: "strength"
};
async function sync(db, userId, oldest, newest) {
  const t = await tokenFor(db, userId);
  if (!t) return;
  const acts = await call(t.token, `/athlete/0/activities?oldest=${oldest}&newest=${newest}`);
  const rows = (acts || []).filter((a) => a && a.start_date).map((a) => {
    const z = Array.isArray(a.icu_hr_zone_times) ? a.icu_hr_zone_times : [];
    const m = (i) => typeof z[i] === "number" ? z[i] / 60 : null;
    return {
      user_id: userId,
      source: "intervals",
      external_id: String(a.id),
      started_at: a.start_date,
      sport: SPORT[a.type] ?? "other",
      duration_s: Math.round(a.moving_time ?? a.elapsed_time ?? 0),
      distance_m: a.distance ?? null,
      avg_hr: a.average_heartrate ? Math.round(a.average_heartrate) : null,
      minutes_z1: m(0) !== null ? m(0) + (m(1) ?? 0) : null,
      minutes_z2: m(2),
      minutes_z3: z.length > 3 ? z.slice(3).reduce((p, x) => p + x / 60, 0) : null,
      load: a.icu_training_load ?? null,
      device_name: a.device_name ?? null
    };
  });
  if (rows.length) await db.from("workouts").upsert(rows, { onConflict: "user_id,source,external_id" });
  const well = await call(t.token, `/athlete/0/wellness?oldest=${oldest}&newest=${newest}`);
  const cks = (well || []).filter((w) => w && w.id).map((w) => ({
    user_id: userId,
    day: w.id,
    source: "intervals",
    sleep_hours: typeof w.sleepSecs === "number" ? Math.round(w.sleepSecs / 3600 * 10) / 10 : null,
    resting_hr: typeof w.restingHR === "number" ? Math.round(w.restingHR) : null
  })).filter((c) => c.sleep_hours !== null || c.resting_hr !== null);
  if (cks.length) await db.from("checkins").upsert(cks, { onConflict: "user_id,day,source" });
}
var TYPE = { run: "Run", bike: "Ride", swim: "Swim", strength: "WeightTraining" };
// The text of a session for the watch (audit of 1 January 2027). This block is the same in daily, resend-week, evening-check, coach-chat
// and coach-nudge: change it in all five together (tests/time-or-distance).
// - A session with distance_km goes out in kilometers and every other session in minutes, never both on one line.
// - Steps that follow each other with the same repeat alternate: 8 x 2 minutes running and 8 x 1 minute walking is one block of 8 rounds.
// - A pace named in a step ("5:00 to 5:05 per km") is the target of that step, not the pace of its zone.
// - A stride of about 20 seconds is sent as 20 seconds quick and the rest of its minute easy.
// - Numbers with units in a label are written in words, because Intervals.icu reads "9 km" or "5:00 per km" in a label as part of the step.
var mmssT = (x) => `${Math.floor(Math.round(x) / 60)}:${String(Math.round(x) % 60).padStart(2, "0")}`;
var AM_PACE = /,?\s*(?:\b(?:at|about|around|slower than|faster than|under|over)\s+)*(\d{1,2}):(\d{2})(?:\s*(?:to|-)\s*(\d{1,2}):(\d{2}))?\s*(?:per|\/|a)\s*(?:km|kilometers?)\b(?:\s+or slower)?/i;
function amPace(label) {
  const m = String(label ?? "").match(AM_PACE);
  if (!m || /slower than|faster than|under|over/i.test(m[0])) return null;
  const a = +m[1] * 60 + +m[2], b = m[3] ? +m[3] * 60 + +m[4] : null;
  const fast = b ? Math.min(a, b) : a - 5, slow = b ? Math.max(a, b) : a + 5;
  return fast >= 120 && slow <= 900 ? { text: `${mmssT(slow)}-${mmssT(fast)}/km Pace`, range: !!b } : null;
}
function amTarget(sport, st, z, heat) {
  // Absolute targets from the athlete's own zones (rule set section 13), so the watch follows our zones whatever Intervals.icu has stored.
  const i = Math.min(Math.max(Number(st.zone) || 2, 1), 5) - 1;
  const hrBand = (sport === "bike" ? z?.bike?.hr : z?.run?.hr)?.[i];
  const hrLabel = !hrBand ? "" : !hrBand[0] ? ` (up to ${hrBand[1]} bpm)` : hrBand[1] ? ` (${hrBand[0]}-${hrBand[1]} bpm)` : ` (${hrBand[0]} bpm and above)`;
  const pace = (band, unit) => {
    if (!band) return null;
    const [fast, slow] = band;
    if (slow && fast) return `${mmssT(slow)}-${mmssT(fast)}${unit} Pace`;
    const one = slow || fast;
    return one ? `${mmssT(one)}${unit} Pace` : null;
  };
  if (sport === "bike" && z?.bike?.power) {
    const [lo, hi] = z.bike.power[i];
    if (lo || hi) return { target: hi ? `${lo || Math.round(hi * 0.75)}-${hi}w` : `${lo}w`, label: "" };
  }
  if (sport === "swim" && z?.swim?.pace) {
    const p = pace(z.swim.pace[i], "/100m");
    if (p) return { target: p, label: "" };
  }
  if (sport === "run" && !heat) {
    const said = amPace(st.label_en);
    if (said && (i >= 2 || (said.range && !hrBand))) return { target: said.text, label: "" };
    const p = z?.run?.pace && i >= 2 ? pace(z.run.pace[i], "/km") : null;
    if (p) return { target: p, label: "" };
  }
  return { target: `Z${i + 1} HR`, label: hrLabel };
}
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
function amLabel(x) {
  let t = String(x ?? "").replace(/[\n\r]/g, " ").replace(/\s*\([^)]*\btimes?\b[^)]*\)?|,?\s*repeat(?:ed)? \d+ times\b[^,]*/gi, "").replace(AM_PACE, "").replace(/(\d{1,2}):(\d{2})/g, "$1 min $2");
  // Checked against Intervals.icu on 1 January 2027: in a label it reads "50 meters", "3 miles", "200 watts", "90 rpm", "1%" and "50m" as part
  // of the step. "50 m", "5 kilometers", "15 seconds", "5 minutes", "1 percent", "200-watt" and "3-mile" stay plain words.
  const unit = (n, u) => {
    u = u.toLowerCase();
    if (/^(km|kms|kilomet(er|re)s?)$/.test(u)) return `${n} kilometers`;
    if (/^(m|mtr|met(er|re)s?)$/.test(u)) return `${n} m`;
    if (/^(mi|miles?)$/.test(u)) return `${n}-mile`;
    if (/^(yd|yds|yards?)$/.test(u)) return `${n}-yard`;
    if (/^(w|watts?)$/.test(u)) return `${n}-watt`;
    if (u === "rpm") return `${n}-rpm`;
    return `${n} ${/^s/.test(u) ? "seconds" : /^h/.test(u) ? "hours" : "minutes"}`;
  };
  t = t.replace(/(\d)[\s-]*(kms?|kilomet(?:er|re)s?|mtr|met(?:er|re)s?|miles?|mins?|minutes?|mi|yds?|yards?|watts?|rpm|secs?|hrs?|m|s|h|w)\b/gi, (_, n, u) => unit(n, u)).replace(/(\d)\s*%/g, "$1 percent");
  t = t.replace(/\bZ([1-5])\b/g, "zone $1").replace(/\s{2,}/g, " ").replace(/,\s*pace(?=,|$)/i, "").replace(/^[\s,.:;-]+|[\s,:;-]+$/g, "");
  if (t.length > 48) {
    const cut = t.slice(0, 49), comma = Math.max(cut.lastIndexOf(","), cut.lastIndexOf(". "));
    t = comma >= 12 ? cut.slice(0, comma) : cut.slice(0, Math.max(cut.lastIndexOf(" "), 12));
    for (let p = ""; p !== t; ) { p = t; t = t.replace(/[\s,.:;(-]+$/, "").replace(/\s(?:out|of|to|at|about|with|and|or|the|a|an|for|per|in|on|is|from|under|over|effort|heart rate|heart|then|\d+)$/i, ""); }
  }
  return t;
}
var amLen = (km, min) => (km ? `${km}km` : `${min}m`);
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
function amStride(st) {
  const l = String(st.label_en ?? ""), sec = Number((l.match(/(\d+)\s*-?\s*(?:seconds?|secs?)\b/i) ?? [])[1]);
  if (!/\bstrides?\b/i.test(l) || !(sec >= 5 && sec <= 45) || st.zone < 2) return null;
  const n = st.repeat > 1 ? st.repeat : Number((l.match(/(\d+)\s*(?:x\s*)?(?:[a-z]+\s+){0,2}strides\b/i) ?? [])[1] ?? 0);
  const rest = Math.round((st.min * 60) / (st.repeat > 1 ? 1 : n || 1)) - sec;
  return n >= 1 && rest >= 15 && rest <= 180 ? { n, sec, rest } : null;
}
function workoutText(s, z, sportOverride) {
  const sport = sportOverride || s.sport, heat = !!s.downgraded_reason, km = amKm(s), steps = s.steps ?? [];
  const line = (st, label, len) => {
    const t = amTarget(sport, st, z, heat), l = (label + t.label).trim();
    return `- ${l ? l + " " : ""}${len} ${t.target}`;
  };
  // Heart rate does not follow 20 seconds of running, so a stride has a pace target or none.
  const strideLine = (st, sec) => `- Stride, quick and relaxed ${sec}s ${amTarget(sport, st, z, heat).target}`.replace(/ Z\d HR$/, "");
  if (!steps.length) return line({ zone: 2 }, "", amLen(km?.[0], s.minutes));
  const lines = [];
  for (const b of amBlocks(steps)) {
    const one = b.idx.length === 1 ? steps[b.idx[0]] : null, sd = one && !km ? amStride(one) : null;
    if (sd) {
      lines.push("", `${sd.n}x`, strideLine(one, sd.sec), line({ zone: 1 }, "Easy jog or walk", `${sd.rest}s`), "");
      continue;
    }
    const body = b.idx.map((i) => line(steps[i], amLabel(steps[i].label_en), amLen(km?.[i], steps[i].min)));
    if (b.rep > 1) lines.push("", `${b.rep}x`, ...body, "");
    else lines.push(...body);
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
function amEvents(s, z) {
  const at = (id, type, hour, name, description) => ({ external_id: id, category: "WORKOUT", type, start_date_local: `${s.day}T${hour}:00:00`, name, description });
  if (s.sport === "rest" || s.minutes <= 0) return [{ external_id: `coach-${s.id}`, category: "NOTE", start_date_local: `${s.day}T00:00:00`, name: "Rest day", description: "Rest day from Arabian Method." }];
  if (s.sport === "brick") {
    const steps = s.steps ?? [], isRun = (x) => /^\s*run\b/i.test(x.label_en ?? "");
    let bike = steps.filter((x) => !isRun(x)), run = steps.filter(isRun);
    if (!bike.length || !run.length) {
      // No step says which part is the run (a session made easy, for example), so the time is shared 3 to 1, as the weekly limits count it.
      const r = Math.round(s.minutes * 0.25), easy = { zone: 2, label_en: "Easy, conversational effort" };
      bike = [{ ...easy, min: s.minutes - r }], run = [{ ...easy, min: r }];
    }
    return [
      at(`coach-${s.id}-bike`, "Ride", "06", `${s.title_en} (bike)`, workoutText({ ...s, steps: bike }, z, "bike")),
      at(`coach-${s.id}-run`, "Run", "07", `${s.title_en} (run)`, workoutText({ ...s, steps: run }, z, "run")),
    ];
  }
  return [at(`coach-${s.id}`, TYPE[s.sport] ?? "Run", "06", s.title_en, workoutText(s, z))];
}
async function pushSessions(db, userId, sessions) {
  const t = await tokenFor(db, userId);
  if (!t) return;
  const z = (await db.from("profiles").select("zones").eq("user_id", userId).maybeSingle()).data?.zones ?? null;
  try {
    const { data: gone } = await db.from("sessions_replaced").select("session_id").eq("user_id", userId).is("removed_at", null).limit(50);
    if (gone?.length) {
      await call(t.token, `/athlete/0/events/bulk-delete`, { method: "PUT", body: JSON.stringify(gone.flatMap((g) => [`coach-${g.session_id}`, `coach-${g.session_id}-bike`, `coach-${g.session_id}-run`].map((external_id) => ({ external_id })))) });
      await db.from("sessions_replaced").update({ removed_at: (/* @__PURE__ */ new Date()).toISOString() }).in("session_id", gone.map((g) => g.session_id));
    }
  } catch (e) {
    console.error("replaced", String(e));
  }
  const events = sessions.flatMap((s) => amEvents(s, z));
  await call(t.token, `/athlete/0/events/bulk?upsert=true`, { method: "POST", body: JSON.stringify(events) });
  const ids = sessions.map((s) => s.id);
  await db.from("sessions").update({ sent_at: (/* @__PURE__ */ new Date()).toISOString() }).in("id", ids);
}

// _shared/rules.ts
var DAY = 864e5;
function d(s) {
  return /* @__PURE__ */ new Date(s + "T00:00:00Z");
}
function iso(t) {
  return t.toISOString().slice(0, 10);
}
// Friday plan cycle, shared week block.
// Friday plan cycle (Dr. Saqer's decision of 19 Dec 2026, rule section 22; schedule approved 22 Dec 2026).
// Until Thursday 31 Dec 2026 a week runs Friday to Thursday. The changeover week starts Friday 1 Jan 2027 and also holds
// Friday 8 Jan 2027. From Saturday 9 Jan 2027 a week runs Saturday to Friday. A plan also holds the days in tailDays:
// the first day of the next week, which the next plan rewrites (for the changeover plan Friday 8 and Saturday 9 Jan).
// Weeks counted before the change keep their Friday start. Keep this block the same in every function, in coach.js
// (amWeek) and in the database (am_week_start, am_week_end, am_plan_end).
var CYCLE_CHANGE = "2027-01-01", CYCLE_START = "2027-01-09";
function cycAdd(s, n) {
  return new Date(Date.parse(s + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
}
function weekStartOf(s) {
  const day = new Date(s + "T00:00:00Z").getUTCDay();
  if (s >= CYCLE_START) return cycAdd(s, -((day + 1) % 7));
  if (s > cycAdd(CYCLE_CHANGE, 6)) return CYCLE_CHANGE;
  return cycAdd(s, -((day + 2) % 7));
}
function weekEndOf(ws) {
  return cycAdd(ws, ws === CYCLE_CHANGE ? 7 : 6);
}
function nextWeekStart(ws) {
  return cycAdd(weekEndOf(ws), 1);
}
function prevWeekStart(ws) {
  return weekStartOf(cycAdd(ws, -1));
}
function tailDays(ws) {
  if (ws === CYCLE_CHANGE) return [cycAdd(ws, 7), cycAdd(ws, 8)];
  return ws >= CYCLE_START ? [cycAdd(ws, 7)] : [];
}
function planEndOf(ws) {
  const tl = tailDays(ws);
  return tl.length ? tl[tl.length - 1] : cycAdd(ws, 6);
}
function addDays(s, n) {
  return iso(new Date(d(s).getTime() + n * DAY));
}
function avg(xs) {
  return xs.length ? xs.reduce((p, c) => p + c, 0) / xs.length : null;
}
function dailyState(rules2, today2, checkins) {
  const st = { pause: null, flag: null, downgradeHardUntil: null, reasons: [] };
  const byDay = /* @__PURE__ */ new Map();
  for (const c of checkins) {
    const prev = byDay.get(c.day);
    byDay.set(c.day, { ...prev, ...Object.fromEntries(Object.entries(c).filter(([, v]) => v !== null && v !== void 0)) });
  }
  const last = (n) => Array.from({ length: n }, (_, i) => byDay.get(addDays(today2, -i))).filter(Boolean);
  const recent = last(1)[0];
  if (recent?.warning_symptom) st.pause = "warning_symptom";
  else if (recent?.pain) st.pause = "pain";
  else if (recent?.ill || recent?.fever) st.pause = "illness";
  if (st.pause) {
    st.reasons.push(st.pause);
    return st;
  }
  const downgradeFor = (hours, why) => {
    const until = addDays(today2, Math.max(0, Math.ceil(hours / 24) - 1));
    if (!st.downgradeHardUntil || until > st.downgradeHardUntil) st.downgradeHardUntil = until;
    st.reasons.push(why);
  };
  const s3 = last(3).map((c) => c.sleep_hours).filter((x) => typeof x === "number");
  const s30 = last(30).map((c) => c.sleep_hours).filter((x) => typeof x === "number");
  const a3 = s3.length === 3 ? avg(s3) : null;
  if (a3 !== null) {
    if (a3 < rules2.sleep.three_night_avg_hours_min) downgradeFor(rules2.sleep.action_hours, "sleep_floor");
    else if (s30.length >= rules2.sleep.personal_baseline_min_days) {
      const a30 = avg(s30);
      if (a3 < a30 - rules2.sleep.below_personal_30d_avg_hours) downgradeFor(rules2.sleep.action_hours, "sleep_personal");
    }
  }
  const lastNight = last(1)[0]?.sleep_hours;
  if (typeof lastNight === "number" && lastNight < rules2.sleep.single_night_hours_min) downgradeFor(24, "sleep_single_night");
  const w = rules2.safety.resting_hr_window_days, b = rules2.safety.resting_hr_baseline_days;
  const hrW = last(w).map((c) => c.resting_hr).filter((x) => typeof x === "number");
  const hrB = Array.from({ length: b }, (_, i) => byDay.get(addDays(today2, -(i + w)))).map((c) => c?.resting_hr).filter((x) => typeof x === "number");
  if (hrW.length === w && hrB.length >= Math.floor(b / 2)) {
    if (avg(hrW) - avg(hrB) >= rules2.safety.resting_hr_rise_bpm) {
      const heavy = last(w).some((c) => c.feel === "very_tired" || c.ill);
      if (heavy) {
        st.pause = "resting_hr_with_fatigue";
        st.reasons.push(st.pause);
      } else downgradeFor(24, "resting_hr_rise");
    }
  }
  return st;
}
function applyDailyState(sessions, st) {
  if (st.pause) return sessions.map((s) => ({ ...s, sport: "rest", kind: "rest", intensity: "rest", minutes: 0, steps: [], downgraded_reason: st.pause }));
  if (!st.downgradeHardUntil) return sessions;
  return sessions.map((s) => s.day <= st.downgradeHardUntil && (s.intensity === "hard" || s.intensity === "moderate") ? toEasy(s, st.reasons.join(",")) : s);
}
function toEasy(s, why) {
  return {
    ...s,
    intensity: "easy",
    kind: s.sport === "run" || s.sport === "bike" || s.sport === "swim" ? "easy" : s.kind,
    title_en: `Easy ${s.sport === "run" ? "run" : s.sport === "bike" ? "ride" : s.sport === "swim" ? "swim" : "session"}`,
    title_ar: s.sport === "run" ? "جري سهل" : s.sport === "bike" ? "دراجة بإيقاع سهل" : s.sport === "swim" ? "سباحة سهلة" : "حصة سهلة",
    steps: [{ min: s.minutes, zone: 2, label_en: "Easy, conversational effort", label_ar: "جهد سهل يسمح بالكلام" }],
    downgraded_reason: why
  };
}

// _shared/claude.ts
var NOTE_MODEL = "claude-haiku-5-5";
var API2 = "https://api.anthropic.com/v1";
var headers = () => ({ "x-api-key": env("ANTHROPIC_API_KEY"), "anthropic-version": "2023-06-01", "content-type": "application/json" });
async function dailyNote(db, userId, lang, summary) {
  // The model uses several hundred output tokens before it writes, so the old limit of 200 left the note empty and
  // evening emails went out without it (found 8 Dec 2026). The text is used only when the reply finished.
  try {
    const r = await fetch(`${API2}/messages`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        model: NOTE_MODEL,
        max_tokens: 2e3,
        system: "Write one or two plain sentences to an endurance athlete about the training listed, using the day it names (today, tomorrow or the coming week). No medical advice, no exclamation marks, no em or en dashes, no slogans, no short clipped sentences for effect." + (lang === "ar" ? " Write in Modern Standard Arabic." : " Write in American English."),
        messages: [{ role: "user", content: summary }]
      })
    });
    if (!r.ok) {
      console.error("dailyNote http", r.status, (await r.text()).slice(0, 300));
      return "";
    }
    const j = await r.json();
    await recordUsage(db, userId, "daily_note", NOTE_MODEL, j.usage);
    if (j.stop_reason !== "end_turn") {
      console.error("dailyNote stop", j.stop_reason, j.usage?.output_tokens);
      return "";
    }
    return ((j.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join(" ")).replace(/[*_#`]/g, "").replace(/\s*[–—]\s*/g, lang === "ar" ? "، " : ", ").trim();
  } catch (e) {
    console.error("dailyNote", String(e));
    return "";
  }
}
// Same ledger as the coach chat and insights, so these calls count toward the monthly AI budget.
var NOTE_PRICES = { "claude-haiku-5-5": { input: 0.1, output: 0.5 }, "claude-sonnet-5-5": { input: 2, output: 10 } };
async function recordUsage(db, userId, feature, model, usage) {
  try {
    const i = usage?.input_tokens ?? 0, o = usage?.output_tokens ?? 0, pr = NOTE_PRICES[model] ?? NOTE_PRICES["claude-sonnet-5-5"];
    await db.from("ai_usage").insert({ user_id: userId, feature, model, input_tokens: i, output_tokens: o, cost_usd: (i * pr.input + o * pr.output) / 1e6 });
  } catch (e) {
    console.error("recordUsage", String(e));
  }
}

// _shared/rules.json
var rules_default = {
  version: "draft-2",
  status: "decisions made 2026-11-02; heat limits and source checks outstanding",
  progression: {
    start_weeks_at_baseline: 2,
    baseline_window_weeks: 4,
    reported_floor_share: 0.5,
    min_session_minutes: { run: 20, bike: 30, swim: 20 },
    weekly_increase_max: {
      run: 0.1,
      bike: 0.15,
      swim: 0.15
    },
    single_run_max_vs_longest_30d: 1.1,
    long_run_share_max: {
      under_64km_week: 0.3,
      "64km_week_or_more": 0.25
    },
    long_run_minutes_max: {
      marathon_or_ironman: 180,
      other: 150
    }
  },
  intensity: {
    low_share_min: 0.75,
    low_share_target: 0.8,
    threshold_share_max: 0.4,
    hard_sessions_max: 2,
    third_hard_session_requires: {
      years_training_over: 5,
      weekly_hours_min: 8,
      age_under: 50
    },
    hours_between_hard: {
      under_50: 48,
      "50_and_over": 72
    },
    run_session_caps: {
      threshold_share_of_weekly_distance: 0.1,
      interval_share_of_weekly_distance: 0.08,
      interval_km_max: 10,
      repetition_share_of_weekly_distance: 0.05,
      repetition_km_max: 8
    },
    no_intervals_first_weeks_if_under_1_year: 4
  },
  recovery: {
    load_weeks_before_recovery: {
      under_50: 3,
      "50_and_over": 2
    },
    recovery_volume_share: [
      0.5,
      0.6
    ],
    recovery_hard_sessions_max: 1
  },
  taper: {
    days: {
      short: [
        7,
        10
      ],
      half: [
        10,
        14
      ],
      long: [
        14,
        21
      ]
    },
    volume_cut_from_peak: [
      0.41,
      0.6
    ],
    frequency_cut_max: 0.2,
    keep_intensity: true
  },
  sleep: {
    three_night_avg_hours_min: 6,
    below_personal_30d_avg_hours: 1,
    personal_baseline_min_days: 30,
    single_night_hours_min: 5,
    action_hours: 48
  },
  safety: {
    pause_on: [
      "pain",
      "chest_pain",
      "fainting",
      "dizziness",
      "palpitations",
      "unusual_breathlessness",
      "illness"
    ],
    illness_return_first_week_load_max: 0.5,
    resting_hr_rise_bpm: 7,
    resting_hr_window_days: 3,
    resting_hr_baseline_days: 30
  },
  heat: {
    acclimatization_days: [
      10,
      14
    ],
    wbgt_limits: "not yet set"
  },
  feasibility: {
    min_weeks: {
      "5k": 8,
      "10k": 8,
      sprint: 8,
      olympic: 12,
      half_marathon: 12,
      "70.3": 16,
      marathon: 16,
      ironman: 24
    },
    rest_days_min: 1,
    training_days_min: 3
  },
  excluded: [
    "acwr"
  ]
};

// daily/index.ts
var rules = rules_default;
// Three emails, so an athlete always knows a session the day before:
//   ?week=1  hourly: the whole week as soon as it is approved and before it starts (06:00 to 21:00 Bahrain only)
//   ?eve=1   18:30 Bahrain: tomorrow's sessions in full, after the evening weather check
//   default  03:30 Bahrain: today's sessions, adjusted for last night's sleep and resting heart rate, sent only when they changed
//            that morning or were not in an evening or week email (since 8 Dec 2026)
// &user=<id> limits a run to one athlete; &force=1 ignores the quiet hours of the week email.
var SIGN = (ar) => ar ? "فريق المنهج العربي" : "Arabian Method Team";
function bahrainHour() {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bahrain", hour: "2-digit", hour12: false }).format(new Date()));
}
function sessionLines(list, ar) {
  // Steps with the same repeat are one block of rounds, and a distance session shows its kilometers (1 January 2027).
  return list.map((s) => {
    if (s.sport === "rest") return ar ? "راحة" : "Rest day";
    const steps = s.steps ?? [], km = amKm(s), pur = ar ? s.purpose_ar : s.purpose_en;
    const one = (i) => `${km ? `${km[i]} ${ar ? "كم" : "km"}` : `${steps[i].min} ${ar ? "د" : "min"}`} ${ar ? "منطقة" : "zone"} ${steps[i].zone}: ${ar ? steps[i].label_ar : steps[i].label_en}`;
    const rows = amBlocks(steps).flatMap((b) => b.idx.length === 1 ? [`  ${b.rep > 1 ? b.rep + " x " : ""}${one(b.idx[0])}`] : [ar ? `  ${b.rep === 2 ? "جولتان" : b.rep > 10 ? b.rep + " جولة" : b.rep + " جولات"}، في كل جولة:` : `  ${b.rep} rounds of:`, ...b.idx.map((i) => `    ${one(i)}`)]);
    return `${ar ? s.title_ar : s.title_en}${ar ? "،" : ","} ${s.distance_km ? (ar ? "نحو " : "about ") : ""}${s.minutes} ${ar ? "دقيقة" : "minutes"}` + (pur ? "\n" + pur : "") + (rows.length ? "\n" + rows.join("\n") : "");
  });
}
// Arabic emails use Arabic-Indic digits, as the Arabic pages of the site do. Links keep their own characters.
function arDigits(s) {
  return String(s).replace(/https?:\/\/\S+|\d/g, (m) => m.length > 1 ? m : "٠١٢٣٤٥٦٧٨٩"[Number(m)]);
}
// The Night and sand email: dark blue header and footer, white reading card on sand, gold only on dark blue, Readex Pro.
function mailHtml(ar, body) {
  const dir = ar ? "rtl" : "ltr", align = ar ? "right" : "left";
  const font = "'Readex Pro',Arial,Helvetica,sans-serif";
  const link = (pp) => esc(pp).replace(/https:\/\/arabianmethod\.com\/#[a-z]+/g, (u) => `<a href="${u}" style="color:#0F1B2D;font-weight:600">${u.replace("https://", "")}</a>`).replace(/\n/g, "<br>");
  return `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${dir}"><body style="margin:0;padding:0;background:#F6F2EB">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F2EB"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E5DED2;border-radius:12px;overflow:hidden">
<tr><td dir="${dir}" style="background:#0F1B2D;padding:18px 24px;font-family:${font};font-size:18px;font-weight:600;color:#E2A93B;text-align:${align}">${ar ? "المنهج العربي" : "Arabian Method"}</td></tr>
<tr><td dir="${dir}" style="padding:24px;font-family:${font};font-size:16px;line-height:1.65;color:#374151;text-align:${align}">
${body.map((pp) => `<p style="margin:0 0 16px">${link(pp)}</p>`).join("")}
<p style="margin:24px 0"><a href="https://arabianmethod.com/#week" style="display:inline-block;background:#0F1B2D;color:#FFFFFF;text-decoration:none;font-family:${font};font-weight:600;font-size:16px;padding:12px 22px;border-radius:8px">${ar ? "افتح خطتي" : "Open my plan"}</a></p>
<p style="margin:16px 0 0;color:#5B6472;font-size:14px">${esc(SIGN(ar))}</p></td></tr>
<tr><td dir="${dir}" style="background:#0F1B2D;padding:14px 24px;font-family:${font};font-size:13px;text-align:${align}"><a href="https://arabianmethod.com" style="color:#E2A93B;text-decoration:none">arabianmethod.com</a></td></tr>
</table></td></tr></table></body></html>`;
}
async function mail(db, userId, ar, subject, parts) {
  const { data: u } = await db.auth.admin.getUserById(userId);
  const email = u?.user?.email;
  if (!email) return false;
  const body = parts.filter(Boolean).map((pp) => ar ? arDigits(pp) : pp);
  const text = body.join("\n\n") + "\n\n" + SIGN(ar) + "\nhttps://arabianmethod.com/#week";
  return await sendEmail(email, subject, mailHtml(ar, body), text);
}
// Step G2 (10 December 2026): Arabic counted nouns follow the number (one, two, three to ten, eleven and more).
function arCount(n, one, two, few, many) {
  if (n === 1) return one;
  if (n === 2) return two;
  return `${n} ${n >= 3 && n <= 10 ? few : many}`;
}
// Step G2: three short lines about the week just ended for the week email, or "" when the flag is off, its table is missing,
// the athlete switched progress marks off, or there was no plan. Weeks in a row comes from progress_summary (complete weeks only),
// and a count of zero is never shown.
async function weekRecap(db, userId, weekStart, ar) {
  try {
    const { data: fl, error: fe } = await db.from("feature_flags").select("enabled").eq("name", "g2").maybeSingle();
    if (fe || !fl?.enabled) return "";
    const { data: pf } = await db.from("profiles").select("progress_marks").eq("user_id", userId).maybeSingle();
    if (pf?.progress_marks === false) return "";
    const prevStart = prevWeekStart(weekStart), prevEnd = addDays(weekStart, -1);
    const lines = [];
    const { data: pls } = await db.from("plans").select("id").eq("user_id", userId).in("status", ["approved", "sent"]).eq("week_start", prevStart).order("id", { ascending: false }).limit(1);
    if (pls?.length) {
      const { data: ss } = await db.from("sessions").select("id, day, sport, minutes").eq("plan_id", pls[0].id);
      const work = (ss ?? []).filter((s) => s.sport !== "rest" && (s.minutes ?? 0) > 0);
      if (work.length) {
        const { data: dn } = await db.from("session_done").select("session_id").in("session_id", work.map((s) => s.id));
        const { data: wo } = await db.from("workouts").select("started_at, sport").eq("user_id", userId).gte("started_at", `${prevStart}T00:00:00+03:00`).lte("started_at", `${prevEnd}T23:59:59+03:00`);
        const bday = (ts) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bahrain", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ts));
        const done = new Set((dn ?? []).map((x) => x.session_id));
        const kept = work.filter((s) => done.has(s.id) || (wo ?? []).some((w) => bday(w.started_at) === s.day && (w.sport === s.sport || (s.sport === "brick" && (w.sport === "bike" || w.sport === "run")))));
        const ended = today() > prevEnd, n = work.length, k = kept.length;
        if (ar) lines.push(ended ? `في الأسبوع الماضي أكملت ${k} من ${arCount(n, "حصة واحدة", "حصتين", "حصص", "حصة")} مخطط لها.` : `في أسبوعك الحالي، الذي ينتهي اليوم، أكملت حتى الآن ${k} من ${arCount(n, "حصة واحدة", "حصتين", "حصص", "حصة")} مخطط لها.`);
        else lines.push(ended ? `Last week you kept ${k} of ${n} planned sessions.` : `In the week that ends today, you have kept ${k} of ${n} planned sessions so far.`);
        if (k) {
          const m = Math.max(...kept.map((s) => s.minutes ?? 0));
          lines.push(ar ? `كانت أطول حصة أكملتها ${arCount(m, "دقيقة واحدة", "دقيقتين", "دقائق", "دقيقة")}.` : `Your longest session kept was ${m} minutes.`);
        }
      }
    }
    const { data: pr } = await db.rpc("progress_summary", { p_user: userId });
    const streak = pr?.weeks_in_row ?? 0, lvl = pr?.level ?? 0;
    if (streak > 0) lines.push(ar ? `أسابيع متتالية: ${streak}${lvl ? `، وأنت في المستوى ${lvl}` : ""}.` : `Weeks in a row: ${streak}${lvl ? `, and you are at Level ${lvl}` : ""}.`);
    else if (lvl) lines.push(ar ? `أنت في المستوى ${lvl}.` : `You are at Level ${lvl}.`);
    return ar ? arDigits(lines.join("\n")) : lines.join("\n");
  } catch (e) {
    console.error("weekRecap", String(e));
    return "";
  }
}
Deno.serve(async (req) => {
  try {
    requireServer(req);
  } catch (r) {
    return r;
  }
  __icReset();
  const q = new URL(req.url).searchParams;
  const t = today(), tomorrow = addDays(t, 1);
  // A sample email for checking the design; it reads no athlete and sends nothing.
  if (q.get("preview") === "1") {
    const ar = q.get("lang") === "ar";
    const sample = [{ sport: "run", day: t, minutes: 45, title_en: "Easy run", title_ar: "جري سهل", purpose_en: "Builds your aerobic base without adding fatigue.", purpose_ar: "يبني قاعدتك الهوائية دون أن يضيف إرهاقا.", steps: [{ min: 10, zone: 1, label_en: "Warm up", label_ar: "إحماء" }, { min: 35, zone: 2, label_en: "Easy, conversational effort", label_ar: "جهد سهل يسمح بالكلام" }] }];
    const parts = [ar ? "تذكير بحصص اليوم." : "A reminder of today's training.", sessionLines(sample, ar).join("\n\n"), ar ? "لإرسال الحصص إلى ساعتك، اربط Intervals.icu من هنا: https://arabianmethod.com/#connect" : "To have the sessions sent to your watch, connect Intervals.icu here: https://arabianmethod.com/#connect"].map((pp) => ar ? arDigits(pp) : pp);
    return new Response(mailHtml(ar, parts), { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  const db = admin();
  // ?recap=<user id>&week=<Friday> returns the G2 recap lines for one athlete without sending anything (test aid, 10 Dec 2026).
  if (q.get("recap")) {
    const ws = q.get("ws") || addDays(t, 1);
    return json({ en: await weekRecap(db, q.get("recap"), ws, false), ar: await weekRecap(db, q.get("recap"), ws, true) });
  }
  const mode = q.get("week") === "1" ? "week" : q.get("eve") === "1" ? "eve" : "morning";
  const onlyUser = q.get("user");
  const dayName = (d2, ar) => (/* @__PURE__ */ new Date(d2 + "T00:00:00Z")).toLocaleDateString(ar ? "ar" : "en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
  let aq = db.from("profiles").select("user_id, full_name, lang, status, paid_until").in("status", ["active"]);
  if (onlyUser) aq = aq.eq("user_id", onlyUser);
  const { data: athletes } = await aq;
  let sent = 0, skipped = 0;

  if (mode === "week") {
    const h = bahrainHour();
    if (!q.get("force") && (h < 6 || h >= 21)) return json({ week: 0, quiet: true });
    for (const p of athletes || []) {
      try {
        const { data: plans } = await db.from("plans").select("id, week_start").eq("user_id", p.user_id).in("status", ["approved", "sent"]).is("week_emailed_at", null).gte("week_start", t).lte("week_start", addDays(t, 7)).order("week_start");
        for (const pl of plans || []) {
          const { data: rows } = await db.from("sessions").select("*").eq("plan_id", pl.id).order("day");
          const list = (rows || []).filter((s) => s.day >= t && s.sport !== "rest" && s.minutes > 0);
          if (!list.length) { await db.from("plans").update({ week_emailed_at: new Date().toISOString() }).eq("id", pl.id); continue; }
          await pushSessions(db, p.user_id, rows).catch((e) => console.error("push", e));
          const ar = p.lang === "ar";
          const lines = sessionLines(list.map((s) => ({ ...s, title_en: `${dayName(s.day, false)}: ${s.title_en}`, title_ar: `${dayName(s.day, true)}: ${s.title_ar}` })), ar);
          const hasWatch = !!await tokenFor(db, p.user_id);
          const intro = ar ? `هذه خطتك للأسبوع الذي يبدأ ${dayName(pl.week_start, true)}، حتى تستعد مسبقا. ستصلك تفاصيل كل يوم مساء اليوم الذي قبله، ورسالة قصيرة في صباحه إذا تغير شيء.` : `Here is your plan for the week starting ${dayName(pl.week_start, false)}, so you can get ready in advance. You will also get each day's sessions the evening before, and a short note that morning if anything changes.`;
          const watch = hasWatch ? (ar ? "ستظهر الحصص في ساعتك بعد المزامنة التالية." : "The sessions will be on your watch after its next sync.") : (ar ? "لإرسال الحصص إلى ساعتك، اربط Intervals.icu من هنا: https://arabianmethod.com/#connect" : "To have the sessions sent to your watch, connect Intervals.icu here: https://arabianmethod.com/#connect");
          const recap3 = await weekRecap(db, p.user_id, pl.week_start, ar);
          const ok = await mail(db, p.user_id, ar, ar ? "أسبوع تدريبك من المنهج العربي" : "Your training week from Arabian Method", [intro, lines.join("\n\n"), watch, recap3]);
          if (ok) { sent++; await db.from("plans").update({ week_emailed_at: new Date().toISOString() }).eq("id", pl.id); }
        }
      } catch (e) {
        console.error("week", p.user_id, e);
      }
    }
    return json({ week: sent });
  }

  const target = mode === "eve" ? tomorrow : t;
  for (const p of athletes || []) {
    try {
      if (mode === "morning" && p.paid_until && p.paid_until < t) {
        await db.from("profiles").update({ status: "paused", pause_reason: "payment_due" }).eq("user_id", p.user_id);
        continue;
      }
      await sync(db, p.user_id, addDays(t, -3), t).catch((e) => console.error("sync", e));
      const { data: cks } = await db.from("checkins").select("day, sleep_hours, resting_hr, feel, pain, ill, fever, warning_symptom").eq("user_id", p.user_id).gte("day", addDays(t, -40));
      const st = dailyState(rules, t, cks || []);
      if (st.pause) {
        await db.from("profiles").update({ status: "paused", pause_reason: st.pause }).eq("user_id", p.user_id);
        if (st.pause === "resting_hr_with_fatigue") await db.from("flags").insert({ user_id: p.user_id, reason: st.pause, detail: "Resting heart rate raised with heavy tiredness or illness." });
        continue;
      }
      const { data: rows } = await db.from("sessions").select("*, plans!inner(status, week_emailed_at)").eq("user_id", p.user_id).in("day", [t, tomorrow]).in("plans.status", ["approved", "sent"]);
      if (!rows?.length) continue;
      const adjusted = mode === "morning" ? applyDailyState(rows, st) : rows;
      for (const s of adjusted) {
        const orig = rows.find((r) => r.id === s.id);
        if (s.intensity !== orig.intensity) await db.from("sessions").update({ intensity: s.intensity, kind: s.kind, title_en: s.title_en, title_ar: s.title_ar, steps: s.steps, downgraded_reason: s.downgraded_reason }).eq("id", s.id);
      }
      await pushSessions(db, p.user_id, adjusted).catch((e) => console.error("push", e));
      const list = adjusted.filter((s) => s.day === target);
      if (!list.length) continue;
      // The evening email is skipped when the week email went out in the last 14 hours, since it already listed tomorrow.
      if (mode === "eve" && list.every((s) => s.plans?.week_emailed_at && Date.now() - Date.parse(s.plans.week_emailed_at) < 14 * 3600e3)) continue;
      const ar = p.lang === "ar";
      // The morning email goes only when a session for today changed this morning (sleep or resting heart rate), or was not
      // listed in an evening email for today or a week email of the last 30 hours (8 Dec 2026, to stay under the free limit).
      const changedNow = mode === "morning" && list.some((s) => { const o = rows.find((r) => r.id === s.id); return !!o && s.intensity !== o.intensity; });
      const covered = list.every((s) => s.eve_emailed_day === t || (s.plans?.week_emailed_at && Date.now() - Date.parse(s.plans.week_emailed_at) < 30 * 3600e3));
      if (mode === "morning" && !changedNow && covered) { skipped++; continue; }
      const lines = sessionLines(list, ar);
      const hasWatch = !!await tokenFor(db, p.user_id);
      // Notes on recent workouts go in whichever daily email goes out first, and are marked only once it is sent.
      const { data: wn } = await db.from("workout_notes").select("workout_id, text_en, text_ar").eq("user_id", p.user_id).eq("emailed", false).gte("day", addDays(t, -2));
      const recap = (wn ?? []).map((x) => ar ? x.text_ar : x.text_en).filter(Boolean);
      const recapText = recap.length ? (ar ? "عن تمارينك الأخيرة:\n" : "About your recent workouts:\n") + recap.join("\n") : "";
      let ok = false;
      if (mode === "eve") {
        const note = await dailyNote(db, p.user_id, ar ? "ar" : "en", "Tomorrow:\n" + lines.join("\n"));
        const intro = ar ? `حصص الغد، ${dayName(tomorrow, true)}، حتى تجهز أدواتك الليلة.` : `Tomorrow's training, ${dayName(tomorrow, false)}, so you can get your kit ready tonight.`;
        const watch = hasWatch ? (ar ? "الحصة في ساعتك بعد المزامنة التالية." : "The session is on your watch after its next sync.") : "";
        ok = await mail(db, p.user_id, ar, ar ? "حصص الغد من المنهج العربي" : "Tomorrow's training from Arabian Method", [intro, note, lines.join("\n\n"), watch, recapText]);
        if (ok) await db.from("sessions").update({ eve_emailed_day: tomorrow }).in("id", list.map((s) => s.id));
      } else if (changedNow) {
        const intro = ar ? "خُففت حصة اليوم بسبب بيانات النوم أو نبض الراحة." : "Today's session was made easier because of your sleep or resting heart rate data.";
        ok = await mail(db, p.user_id, ar, ar ? "تغيير في حصص اليوم" : "A change to today's training", [intro, lines.join("\n\n"), recapText]);
      } else {
        const intro = ar ? "تذكير بحصص اليوم." : "A reminder of today's training.";
        ok = await mail(db, p.user_id, ar, ar ? "تذكير: حصص اليوم" : "Reminder: today's training", [intro, lines.join("\n\n"), recapText]);
      }
      if (ok) {
        sent++;
        if (wn?.length) await db.from("workout_notes").update({ emailed: true }).in("workout_id", wn.map((x) => x.workout_id));
      }
    } catch (e) {
      console.error("athlete", p.user_id, e);
    }
  }
  return json({ mode, emailed: sent, skipped });
});
