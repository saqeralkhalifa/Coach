// 1 Jan 2027 (v4): a recording of a few seconds no longer marks a session as done, and two sessions of one sport on a day need two workouts.
// Build in progress 26 Nov 2026 to 1 Apr 2027: change this function only from the Training project (claude/arabian-method-coaching-spec.md, claude/ai-coach-build-log.md).
// progress-marks, step G1 of the game layer (10 December 2026). Run hourly by the database job coach-progress-marks.
// It marks a planned session of the current week as kept when a workout of the same sport arrived from a device for that day
// (session_done, source 'device'), so the week star on My week and the weekly counts of step G2 agree with the site.
// When the session is today's, the athlete allowed push notifications and kept "Show my progress marks" on, it sends the
// coach's line for that session as one push notification, at most one a day from this function. It never sends an email
// and never writes about a missed session. ?dry=1 lists what it would do without writing or sending.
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
var bahrainDay = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bahrain", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
function addDays(s, n) {
  const d = new Date(s + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
// 22 Dec 2026 (v3, Friday plan cycle, AI Coach project): the week comes from the shared week block, as in coach.js.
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
// _shared/push.ts, the same Web Push code as evening-check.
var te = new TextEncoder();
var enc = { encode: (s) => te.encode(s) };
var b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
var unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
var concat = (...a) => {
  const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of a) {
    o.set(x, i);
    i += x.length;
  }
  return o;
};
async function ensureKeys(db) {
  const { data } = await db.from("push_keys").select("public_key, private_jwk").eq("id", 1).maybeSingle();
  if (data) return { publicKey: data.public_key, privateJwk: data.private_jwk };
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publicKey = b64u(await crypto.subtle.exportKey("raw", kp.publicKey));
  const privateJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  await db.from("push_keys").insert({ id: 1, public_key: publicKey, private_jwk: privateJwk });
  return { publicKey, privateJwk };
}
async function vapidHeader(endpoint, keys) {
  const aud = new URL(endpoint).origin;
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1e3) + 12 * 3600, sub: "mailto:coach@arabianmethod.com" })));
  const key = await crypto.subtle.importKey("jwk", keys.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${keys.publicKey}`;
}
async function hkdf(salt, ikm, info, bytes) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, bytes * 8));
}
async function encrypt(payload, p256dh, auth) {
  const ua = unb64u(p256dh), secret = unb64u(auth);
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(secret, shared, concat(enc.encode("WebPush: info\0"), ua, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(enc.encode(payload), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}
async function pushTo(db, userId, msg) {
  const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", userId);
  if (!subs?.length) return 0;
  const keys = await ensureKeys(db);
  let ok = 0;
  for (const s of subs) {
    try {
      if (!s.p256dh || !s.auth) continue;
      const body = await encrypt(JSON.stringify(msg), s.p256dh, s.auth);
      const r = await fetch(s.endpoint, {
        method: "POST",
        headers: { Authorization: await vapidHeader(s.endpoint, keys), TTL: "86400", Urgency: "normal", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream" },
        body
      });
      if (r.status === 404 || r.status === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
      else if (r.ok) ok++;
      else console.error("push", r.status, await r.text());
    } catch (e) {
      console.error("push", e);
    }
  }
  return ok;
}
// The coach's line after a kept session. The same twelve lines per language are in coach.js (COACH_LINES), so the site
// and the push notification say the same thing. The line is chosen by session id, so it does not change on a reload.
var LINES = {
  en: [
    "That session added another steady layer to your aerobic base.",
    "Your heart and muscles adapt in the hours after a session like this one.",
    "That session moved your plan forward exactly as it was written.",
    "Doing the session as planned is what lets next week build on this one.",
    "That work now becomes fitness while you rest and sleep tonight.",
    "Your body has a little more practice at the effort your race will ask for.",
    "That session kept your training consistent, which matters more than any single day.",
    "You gave your body the stimulus it needed today and nothing more.",
    "Sessions like this one are how endurance is built over the weeks of a plan.",
    "That session counts in full, whether it felt easy or hard.",
    "Your plan can now set the coming days using what you did today.",
    "That session strengthened the habits your race preparation depends on."
  ],
  ar: [
    "أضافت هذه الحصة طبقة ثابتة أخرى إلى قاعدتك الهوائية.",
    "يتكيف قلبك وعضلاتك في الساعات التي تلي حصة كهذه.",
    "تقدمت خطتك بهذه الحصة كما كُتبت تماما.",
    "أداء الحصة كما خُطط لها هو ما يتيح للأسبوع القادم أن يبني على هذا الأسبوع.",
    "يتحول هذا الجهد إلى لياقة وأنت ترتاح وتنام الليلة.",
    "صار لجسمك قدر أكبر من التمرس على الجهد الذي سيطلبه منك سباقك.",
    "حافظت هذه الحصة على انتظام تدريبك، وهو أهم من أي يوم بمفرده.",
    "منحت جسمك اليوم الحافز الذي يحتاجه دون زيادة.",
    "بحصص كهذه تُبنى قدرة التحمل على مدى أسابيع الخطة.",
    "تُحسب هذه الحصة كاملة، سواء بدت سهلة أو صعبة.",
    "يمكن لخطتك الآن أن تضبط الأيام القادمة بناء على ما أنجزته اليوم.",
    "عززت هذه الحصة العادات التي يعتمد عليها استعدادك للسباق."
  ]
};
function coachLine(s, ar) {
  const base = LINES[ar ? "ar" : "en"][Number(s.id) % 12];
  const pur = ar ? s.purpose_ar : s.purpose_en;
  return pur ? `${base} ${String(pur).trim()}` : base;
}
// A workout counts for a session of the same sport; a brick counts a ride or a run.
function sportMatch(sessionSport, workoutSport) {
  if (sessionSport === "brick") return workoutSport === "bike" || workoutSport === "run";
  return sessionSport === workoutSport;
}
// A recording of a few seconds does not mark a session: a workout needs five minutes, or a quarter of a shorter session. With two sessions
// of one sport on a day, the second one needs a second workout. The page uses the same rule (deviceWorkout in coach.js).
function sessionDone(s, sessions, workouts) {
  const need = Math.min(300, (s.minutes ?? 0) * 15);
  const mine = workouts.filter((w) => w.user_id === s.user_id && w.day === s.day && sportMatch(s.sport, w.sport) && w.secs >= need);
  const peers = sessions.filter((x) => x.user_id === s.user_id && x.day === s.day && x.sport === s.sport).sort((a, b) => a.id - b.id);
  return mine.length > peers.findIndex((x) => x.id === s.id);
}
Deno.serve(async (req) => {
  try {
    requireServer(req);
  } catch (r) {
    return r;
  }
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  const db = admin();
  const t = bahrainDay(new Date()), ws = weekStartOf(t);
  const { data: athletes } = await db.from("profiles").select("user_id, lang, progress_marks").eq("status", "active");
  const ids = (athletes ?? []).map((a) => a.user_id);
  if (!ids.length) return json({ marked: 0, pushed: 0 });
  const { data: sess } = await db.from("sessions").select("id, user_id, day, sport, minutes, purpose_en, purpose_ar, plans!inner(status)").in("user_id", ids).gte("day", ws).lte("day", t).in("plans.status", ["approved", "sent"]);
  const work = (sess ?? []).filter((s) => s.sport !== "rest" && (s.minutes ?? 0) > 0);
  if (!work.length) return json({ marked: 0, pushed: 0 });
  const { data: done } = await db.from("session_done").select("session_id, user_id, pushed_at").in("session_id", work.map((s) => s.id));
  const have = new Set((done ?? []).map((d) => d.session_id));
  const pushedToday = new Set((done ?? []).filter((d) => d.pushed_at && bahrainDay(new Date(d.pushed_at)) === t).map((d) => d.user_id));
  const { data: wk } = await db.from("workouts").select("user_id, started_at, sport, duration_s, duplicate_of").in("user_id", ids).gte("started_at", addDays(ws, -1) + "T00:00:00Z");
  // One effort counts once, also when two devices recorded it or the member left a copy out (1 January 2027).
  const workouts = [];
  for (const w of (wk ?? []).filter((w) => !w.duplicate_of).sort((a, b) => (b.duration_s ?? 0) - (a.duration_s ?? 0))) {
    const from = Date.parse(w.started_at), to = from + (w.duration_s ?? 0) * 1e3;
    if (workouts.some((o) => o.user_id === w.user_id && o.sport === w.sport && Math.min(o.to, to) - Math.max(o.from, from) > (to - from) / 2)) continue;
    workouts.push({ user_id: w.user_id, sport: w.sport, day: bahrainDay(new Date(w.started_at)), from, to, secs: w.duration_s ?? 0 });
  }
  const { data: subs } = await db.from("push_subscriptions").select("user_id").in("user_id", ids);
  const hasPush = new Set((subs ?? []).map((s) => s.user_id));
  const prof = new Map((athletes ?? []).map((a) => [a.user_id, a]));
  const marked = [], pushes = [];
  for (const s of work) {
    if (have.has(s.id)) continue;
    if (!sessionDone(s, work, workouts)) continue;
    marked.push(s);
    const p = prof.get(s.user_id);
    if (s.day === t && hasPush.has(s.user_id) && p?.progress_marks !== false && !pushedToday.has(s.user_id)) {
      pushes.push(s);
      pushedToday.add(s.user_id);
    }
  }
  if (dry) return json({ dry: true, today: t, week_start: ws, would_mark: marked.map((s) => ({ session: s.id, user: String(s.user_id).slice(0, 8), day: s.day, sport: s.sport })), would_push: pushes.map((s) => ({ session: s.id, user: String(s.user_id).slice(0, 8) })) });
  let pushed = 0;
  for (const s of marked) {
    const { error } = await db.from("session_done").insert({ user_id: s.user_id, session_id: s.id, day: s.day, source: "device" });
    if (error) {
      console.error("session_done", s.id, error.message);
      continue;
    }
    if (pushes.includes(s)) {
      const ar = prof.get(s.user_id)?.lang === "ar";
      const n = await pushTo(db, s.user_id, { title: ar ? "رسالة من مدربك" : "A message from your coach", body: coachLine(s, ar), url: "https://arabianmethod.com/#week" });
      if (n > 0) {
        pushed++;
        await db.from("session_done").update({ pushed_at: new Date().toISOString() }).eq("session_id", s.id);
      }
    }
  }
  return json({ marked: marked.length, pushed });
});
