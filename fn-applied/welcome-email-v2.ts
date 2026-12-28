// welcome-email v2, 28 December 2026, AI Coach project, at Dr. Saqer AlKhalifa's request of 08:02 Bahrain.
// RULE: every new athlete gets one welcome email, sent about ten minutes after the email address is confirmed. It says to
// contact the team for help or for a customized training program, and how to see training on the watch and read the analysis.
// Service role only, called every five minutes by the job coach-welcome-email. ?dry=1 lists who would get it;
// ?preview=1&lang=en|ar (&done=1 for a finished setup) returns the email and sends nothing; a call with no parameter sends.
// backlog=1 (v2, his yes of 08:11 Bahrain) covers athletes who joined before 27 December 2026, once each. An athlete who got the
// setup invitation of 14 December was told it was the last email about setup, so the setup part is left out for them.
// An unknown parameter is refused, so a mistyped test call never sends. The table welcome_emails holds one row per athlete,
// written before the send and removed when the send fails, so nobody gets it twice. Replies go to contact@arabianmethod.com.
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string, f?: string) => {
  const v = Deno.env.get(k) ?? f;
  if (v === undefined) throw new Error(`Missing secret ${k}`);
  return v;
};
const admin = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
function isServer(req: Request) {
  const a = req.headers.get("Authorization") ?? "";
  const t = a.startsWith("Bearer ") ? a.slice(7) : "";
  if (!t) return false;
  if (t === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return true;
  try {
    const p = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return p.role === "service_role";
  } catch { return false; }
}
async function sendEmail(to: string, subject: string, html: string, text: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("MAIL_FROM", "Arabian Method <coach@arabianmethod.com>"), to: [to], reply_to: "contact@arabianmethod.com", subject, html, text }),
  });
  if (!r.ok) console.error("Email failed", r.status, await r.text());
  return r.ok;
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type Block = { p: string } | { h: string } | { ul: string[] } | { ol: string[] };

function mail(ar: boolean, first: string, done: boolean) {
  const blocks: Block[] = ar
    ? [
      { p: first ? `مرحبا ${first}،` : "مرحبا،" },
      { p: "أهلا بك في المنهج العربي. يسعدنا انضمامك، وعضويتك مجانية." },
      ...(done ? [] : [{ h: "ابدأ من هنا" }, { p: "أجب عن بضعة أسئلة في محادثة قصيرة مع مدربك، وبعدها تُكتب خطة أسبوعك الأول. يستغرق ذلك نحو دقيقتين." }]),
      { h: "شاهد تدريبك كل يوم على ساعتك" },
      { ol: [
        "سجّل الدخول في arabianmethod.com وافتح صفحة التسجيل اليومي والساعة.",
        "اختر ساعتك واتبع الخطوات. يتم الربط عبر Intervals.icu، وحسابه مجاني.",
        "مع ساعة Garmin، فعّل رفع التمارين المخططة في Intervals.icu. تصل كل حصة إلى ساعتك في صباح يومها.",
        "مع ساعة Apple، تظهر الحصة على ساعتك إذا كان تطبيق الربط على الآيفون يدعم التمارين المخططة.",
      ] },
      { p: "مع الساعات الأخرى، أو من دون ساعة، تجد كل حصة في صفحة أسبوعي." },
      { h: "اقرأ تحليل تمارينك" },
      { ol: [
        "بعد التمرين افتح صفحة التقدم.",
        "اختر التمرين من قائمة التمارين الأخيرة لترى النبض والسرعة وملاحظة مدربك حين تكون جاهزة.",
        "إن لم يتضح لك رقم ما، فاسأل مدربك في صفحة المدرب.",
      ] },
      { h: "هل تحتاج إلى مساعدة أو إلى برنامج تدريب مخصص لك؟" },
      { p: "رد على هذه الرسالة أو راسلنا على contact@arabianmethod.com. إذا أردت برنامجا مخصصا لك، فأخبرنا بسباقك أو هدفك، والأيام التي تستطيع التدرب فيها، وأي أمر تحتاج أن نراعيه. ويسعدنا أيضا أن نساعدك في ربط ساعتك أو قراءة تحليلك." },
    ]
    : [
      { p: first ? `Hi ${first},` : "Hi," },
      { p: "Welcome to Arabian Method. We are glad you joined, and your membership is free." },
      ...(done ? [] : [{ h: "Start here" }, { p: "Answer a few questions in a short conversation with your coach, and your first week is then written. It takes about two minutes." }]),
      { h: "See your training on your watch every day" },
      { ol: [
        "Sign in at arabianmethod.com and open Check-in and watch.",
        "Find your watch and follow the steps. The connection goes through Intervals.icu, which has a free account.",
        "With a Garmin, turn on upload of planned workouts in Intervals.icu. Each session then reaches your watch on the morning of that day.",
        "With an Apple Watch, the session shows on your watch if the linking app on your iPhone offers planned workouts.",
      ] },
      { p: "With any other watch, or with no watch, you can read every session on My week." },
      { h: "Read the analysis of your workouts" },
      { ol: [
        "After a workout, open Progress.",
        "Choose the workout under Recent workouts to see your heart rate, your pace and your coach's note once it is ready.",
        "If a number is not clear to you, ask your coach about it on the Coach page.",
      ] },
      { h: "Do you need help or a customized training program?" },
      { p: "Reply to this email or write to us at contact@arabianmethod.com. If you would like a customized program, tell us your race or goal, the days you can train and anything we should plan around. We can also help you connect your watch or read your analysis." },
    ];
  const sign = ar ? ["فريق المنهج العربي", ""] : ["The Arabian Method team", ""];
  const hash = done ? "#week" : "#setup";
  const href = ar ? `https://arabianmethod.com/?lang=ar${hash}` : `https://arabianmethod.com/${hash}`;
  const label = done ? (ar ? "افتح أسبوعي" : "Open My week") : (ar ? "أكمل إعداد خطتك" : "Set up my plan");
  const subject = ar ? "أهلا بك في المنهج العربي" : "Welcome to Arabian Method";
  const dir = ar ? "rtl" : "ltr", align = ar ? "right" : "left";
  const font = "'Readex Pro',Arial,Helvetica,sans-serif";
  const lst = (tag: string, items: string[]) => `<${tag} style="margin:0 0 16px;padding-${ar ? "right" : "left"}:22px">${items.map((i) => `<li style="margin:0 0 8px">${esc(i)}</li>`).join("")}</${tag}>`;
  const body = blocks.map((b) => "p" in b ? `<p style="margin:0 0 16px">${esc(b.p)}</p>`
    : "h" in b ? `<p style="margin:8px 0 8px;font-weight:600;color:#0F1B2D">${esc(b.h)}</p>`
    : "ul" in b ? lst("ul", b.ul) : lst("ol", b.ol)).join("\n");
  const html = `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${dir}"><body style="margin:0;padding:0;background:#F6F2EB">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F2EB"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E5DED2;border-radius:12px;overflow:hidden">
<tr><td dir="${dir}" style="background:#0F1B2D;padding:18px 24px;font-family:${font};font-size:18px;font-weight:600;color:#E2A93B;text-align:${align}">${ar ? "المنهج العربي" : "Arabian Method"}</td></tr>
<tr><td dir="${dir}" style="padding:24px;font-family:${font};font-size:16px;line-height:${ar ? "1.8" : "1.65"};color:#374151;text-align:${align}">
${body}
<p style="margin:24px 0"><a href="${href}" style="display:inline-block;background:#0F1B2D;color:#FFFFFF;text-decoration:none;font-family:${font};font-weight:600;font-size:16px;padding:12px 22px;border-radius:8px">${esc(label)}</a></p>
<p style="margin:16px 0 0;color:#374151;font-size:15px;font-weight:600">${esc(sign[0])}</p>
</td></tr>
<tr><td dir="${dir}" style="background:#0F1B2D;padding:14px 24px;font-family:${font};font-size:13px;text-align:${align}"><a href="https://arabianmethod.com" style="color:#E2A93B;text-decoration:none">arabianmethod.com</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = blocks.map((b) => "p" in b ? b.p : "h" in b ? b.h : "ul" in b ? b.ul.map((i) => "- " + i).join("\n") : b.ol.map((i, n) => `${n + 1}. ${i}`).join("\n")).join("\n\n")
    + `\n\n${label}: ${href}\n\n${sign[0]}`;
  return { subject, html, text };
}

async function run(db: any, only: string | null, send: boolean, backlog = false) {
  const now = Date.now();
  const since = new Date(Math.max(Date.parse("2026-12-27T00:00:00Z"), now - 7 * 864e5)).toISOString();
  const [adm, done, co] = await Promise.all([
    db.from("admins").select("user_id"), db.from("welcome_emails").select("user_id"), db.from("coaches").select("user_id"),
  ]);
  if (adm.error || done.error || co.error) return { error: "lookup", sent: 0 };
  const set = (r: any) => new Set((r.data ?? []).map((x: any) => x.user_id));
  const admins = set(adm), already = set(done), coaches = set(co);
  let q = db.from("profiles").select("user_id, lang, full_name, race_distance, years_training, setup_invited_at").eq("status", "active");
  q = backlog ? q.lt("created_at", "2026-12-27T00:00:00Z") : q.gte("created_at", since);
  if (only) q = q.eq("user_id", only);
  const { data, error } = await q;
  if (error) return { error: "profiles", sent: 0 };
  const users: any[] = [];
  let sent = 0, failed = 0;
  for (const p of data ?? []) {
    const fin = (!!p.race_distance && !!p.years_training) || !!p.setup_invited_at;
    if (admins.has(p.user_id) || already.has(p.user_id) || (coaches.has(p.user_id) && !p.race_distance)) continue;
    const { data: u } = await db.auth.admin.getUserById(p.user_id);
    const user = u?.user;
    if (!user?.email || !user.email_confirmed_at || now - Date.parse(user.email_confirmed_at) < 10 * 60e3) continue;
    const ar = p.lang === "ar";
    const row = { user: p.user_id.slice(0, 8), lang: ar ? "ar" : "en", setup_done: fin };
    if (!send) { users.push(row); continue; }
    const { error: taken } = await db.from("welcome_emails").insert({ user_id: p.user_id });
    if (taken) continue;
    const m = mail(ar, String(p.full_name || "").trim().split(/\s+/)[0] || "", fin);
    let ok = false;
    try { ok = await sendEmail(user.email, m.subject, m.html, m.text); } catch (e) { console.error("welcome", String(e)); }
    if (ok) { sent++; users.push(row); }
    else { failed++; await db.from("welcome_emails").delete().eq("user_id", p.user_id); }
    await new Promise((r) => setTimeout(r, 600));
  }
  return { sent, failed, users, dry: !send };
}

Deno.serve(async (req) => {
  if (!isServer(req)) return new Response("Forbidden", { status: 403 });
  const q = new URL(req.url).searchParams;
  for (const k of q.keys()) if (!["preview", "lang", "done", "dry", "user", "backlog"].includes(k)) return json({ error: `Unknown parameter ${k}` }, 400);
  if (q.has("preview")) {
    const ar = q.get("lang") === "ar";
    const m = mail(ar, ar ? "سارة" : "Sara", q.get("done") === "1");
    return new Response(m.html, { headers: { "Content-Type": "text/html; charset=utf-8", "X-Subject": encodeURIComponent(m.subject) } });
  }
  return json(await run(admin(), q.get("user"), !q.has("dry"), q.get("backlog") === "1"));
});
