// zones-invite v1, 20 December 2026, AI Coach project, at Dr. Saqer AlKhalifa's request and yes of 19:16 Bahrain.
// One time email to athletes who finished setup but have no training zones yet, showing how to add a race result,
// a 30 minute run test or a watch workout so the plan, the watch and the coach use their own numbers.
// Service role only. ?dry=1 lists who would get it; ?preview=1&lang=en|ar returns the email; ?send=1 sends.
// A send writes a row in flags (reason zones_invite_sent) per athlete, and an athlete with that row is never sent again.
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
    body: JSON.stringify({ from: env("MAIL_FROM", "Arabian Method <coach@arabianmethod.com>"), to: [to], subject, html, text }),
  });
  if (!r.ok) console.error("Email failed", r.status, await r.text());
  return r.ok;
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type Block = { p: string } | { h: string } | { ul: string[] } | { ol: string[] };

function mail(ar: boolean, first: string) {
  const blocks: Block[] = ar
    ? [
      { p: first ? `مرحبا ${first}،` : "مرحبا،" },
      { p: "شكرا لأنك تتدرب مع المنهج العربي. خطتك مكتوبة بالفعل حول سباقك وأسبوعك وحرارة المكان الذي تعيش فيه، وبقيت خطوة واحدة تجعلها أكثر خصوصية لك بكثير: مناطق تدريبك الخاصة." },
      { p: "عندما تُحفظ مناطقك، يصبح تدريبك مفصلا لك بالكامل:" },
      { ul: [
        "تخبرك كل حصة بالنبض أو السرعة الدقيقة التي تحافظ عليها، مضبوطة على جسمك لا على عدّاء متوسط.",
        "تعرض ساعتك هذه الأهداف أثناء الحصة، فتعرف متى تخفف ومتى تزيد.",
        "يستطيع مدربك أن يجيب عن سؤال «ما الجهد المناسب لي اليوم؟» بأرقامك الحقيقية.",
        "تُبنى خططك الأسبوعية وتوقع زمن سباقك على لياقتك أنت.",
      ] },
      { p: "يكفي ذلك نتيجة واحدة، واختر الطريقة التي تناسبك." },
      { h: "إذا شاركت في سباق خلال الأشهر القليلة الماضية" },
      { ol: [
        "سجّل الدخول في arabianmethod.com.",
        "افتح إعدادات التدريب.",
        "تحت اختبارات اللياقة ومناطق التدريب، اضغط أضف نتيجة اختبار.",
        "اختر نتيجة سباق، وأدخل المسافة وزمن وصولك، ثم اضغط حفظ.",
      ] },
      { h: "إذا لم تشارك في سباق مؤخرا" },
      { ol: [
        "اختر يوما تشعر فيه بأنك بخير ولا تعاني من إصابة.",
        "قم بالإحماء، ثم اجرِ بأقصى جهد تستطيع المحافظة عليه مدة ٣٠ دقيقة على أرض مستوية.",
        "سجّل المسافة التي قطعتها، وإذا كنت ترتدي جهاز قياس النبض، فسجّل متوسط نبضك في آخر ٢٠ دقيقة.",
        "في إعدادات التدريب، اضغط أضف نتيجة اختبار، واختر اختبار الجري ٣٠ دقيقة، وأدخل أرقامك ثم اضغط حفظ.",
      ] },
      { p: "تظهر مناطقك خلال ساعة، وتُبنى خطتك الأسبوعية التالية عليها." },
      { p: "إذا كانت لديك ساعة Garmin أو Coros أو Polar أو Suunto، فاربطها أيضا من صفحة التسجيل اليومي والساعة. عندها تصل حصصك إلى ساعتك مباشرة، ويمكن أن يصبح أي جري قوي مدته ٣٠ دقيقة أو أكثر اختبارك: افتحه في صفحة التقدم واضغط «استخدم هذا التمرين كاختبار لياقة»." },
      { p: "أتطلع إلى أن أرى تدريبك يخطو هذه الخطوة التالية." },
    ]
    : [
      { p: first ? `Hi ${first},` : "Hi," },
      { p: "Thank you for training with Arabian Method. Your plan is already written around your race, your week and the heat where you live. There is one more thing you can add that makes it much more personal: your own training zones." },
      { p: "Once your zones are on file, your coaching becomes fully customized to you:" },
      { ul: [
        "Every session tells you the exact heart rate or pace to hold, set for your body and not for an average runner.",
        "Your watch shows those targets during the session, so you know whether to ease off or push.",
        "Your coach can answer \"how hard should I go today?\" with your real numbers.",
        "Your weekly plans and your race estimate are built from your own fitness.",
      ] },
      { p: "It takes one result, and you can choose whichever way suits you." },
      { h: "If you ran a race in the last few months" },
      { ol: [
        "Sign in at arabianmethod.com.",
        "Open Training settings.",
        "Under Fitness tests and training zones, tap Add a test result.",
        "Choose Race result, enter the distance and your finish time, and tap Save.",
      ] },
      { h: "If you have no recent race" },
      { ol: [
        "Pick a day when you feel well and have no injury.",
        "Warm up, then run as hard as you can hold for 30 minutes on flat ground.",
        "Note the distance you covered and, if you wear a heart rate monitor, your average heart rate for the last 20 minutes.",
        "In Training settings, tap Add a test result, choose Running 30 minute test, enter your numbers and tap Save.",
      ] },
      { p: "Your zones appear within an hour, and your next weekly plan is built around them." },
      { p: "If you have a Garmin, Coros, Polar or Suunto watch, connect it on the Check-in and watch page as well. Your sessions then go straight to your watch, and any hard run of 30 minutes or more can become your test: open it under Progress and tap \"Use this workout as my fitness test\"." },
      { p: "I look forward to seeing your training take this next step." },
    ];
  const sign = ar ? ["د. صقر آل خليفة", "فريق المنهج العربي"] : ["Dr. Saqer AlKhalifa", "The Arabian Method team"];
  const href = ar ? "https://arabianmethod.com/?lang=ar#training" : "https://arabianmethod.com/#training";
  const label = ar ? "أضف نتيجتي" : "Add my result";
  const subject = ar ? "خطوة واحدة سريعة إلى خطة مبنية على أرقامك أنت" : "One quick step to a plan built on your own numbers";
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
<p style="margin:2px 0 0;color:#5B6472;font-size:14px">${esc(sign[1])}</p></td></tr>
<tr><td dir="${dir}" style="background:#0F1B2D;padding:14px 24px;font-family:${font};font-size:13px;text-align:${align}"><a href="https://arabianmethod.com" style="color:#E2A93B;text-decoration:none">arabianmethod.com</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = blocks.map((b) => "p" in b ? b.p : "h" in b ? b.h : "ul" in b ? b.ul.map((i) => "- " + i).join("\n") : b.ol.map((i, n) => `${n + 1}. ${i}`).join("\n")).join("\n\n")
    + `\n\n${label}: ${href}\n\n${sign[0]}\n${sign[1]}`;
  return { subject, html, text };
}

async function run(db: any, only: string | null, send: boolean) {
  const { data: adm } = await db.from("admins").select("user_id");
  const admins = new Set((adm ?? []).map((x: any) => x.user_id));
  const { data: done } = await db.from("flags").select("user_id").eq("reason", "zones_invite_sent");
  const already = new Set((done ?? []).map((x: any) => x.user_id));
  let q = db.from("profiles").select("user_id, lang, full_name, race_distance, years_training, zones").eq("status", "active")
    .not("race_distance", "is", null).not("years_training", "is", null);
  if (only) q = q.eq("user_id", only);
  const { data } = await q;
  const cands = (data ?? []).filter((p: any) => (!p.zones || Object.keys(p.zones).length === 0) && !admins.has(p.user_id) && !already.has(p.user_id));
  const out: any[] = [];
  let sent = 0, failed = 0;
  for (const p of cands) {
    const { data: u } = await db.auth.admin.getUserById(p.user_id);
    const user = u?.user;
    if (!user?.email || !user.email_confirmed_at) continue;
    const ar = p.lang === "ar";
    const row = { user: p.user_id.slice(0, 8), lang: ar ? "ar" : "en" };
    if (!send) { out.push(row); continue; }
    const first = String(p.full_name || "").trim().split(/\s+/)[0] || "";
    const m = mail(ar, first);
    if (await sendEmail(user.email, m.subject, m.html, m.text)) {
      sent++; out.push(row);
      await db.from("flags").insert({ user_id: p.user_id, reason: "zones_invite_sent", detail: "One time email of 20 December 2026 on adding training zones.", urgent: false, resolved_at: new Date().toISOString(), resolution: "Record only, nothing to review." });
    } else failed++;
    await new Promise((r) => setTimeout(r, 600));
  }
  return { sent, failed, would_send: send ? undefined : out.length, users: out, dry: !send };
}

Deno.serve(async (req) => {
  if (!isServer(req)) return new Response("Forbidden", { status: 403 });
  const q = new URL(req.url).searchParams;
  if (q.get("preview") === "1") {
    const ar = q.get("lang") === "ar";
    const m = mail(ar, ar ? "سارة" : "Sara");
    return new Response(m.html, { headers: { "Content-Type": "text/html; charset=utf-8", "X-Subject": encodeURIComponent(m.subject) } });
  }
  const db = admin();
  if (q.get("dry") === "1") return json(await run(db, q.get("user"), false));
  if (q.get("send") === "1") return json(await run(db, q.get("user"), true));
  return json({ error: "Add dry=1 to list, preview=1&lang=en|ar to see the email, or send=1 to send." }, 400);
});
