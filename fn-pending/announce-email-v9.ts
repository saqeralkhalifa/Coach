// announce-email/index.ts
// Build in progress 26 Nov 2026 to 1 Apr 2027: change this function only from the Training project (claude/arabian-method-coaching-spec.md, claude/ai-coach-build-log.md).
// 10 December 2026: weekly note for build steps G2 and G3 (weeks in a row, levels, badges, medals, the road to the race, the city field), signed by Dr. Saqer AlKhalifa. Sent once on 11 December 2026 at 18:00 Bahrain (after IRONMAN 70.3 Bahrain) by the one time job coach-announce-g2g3.
// Deployed 10 December 2026 at Dr. Saqer's decision of 12:56 Bahrain: the Arabic note opens with مرحبا and the first name, which addresses every athlete alike.
// Version 9, 10 December 2026 (final audit of the game layer): the email takes the Night and sand design of the other emails (dark blue
// header and footer, a white reading card on sand, gold only on dark blue, Readex Pro). The EN and AR text, the recipients and the job are
// unchanged. ?preview=1&lang=en|ar returns the email as HTML without reading athletes or sending. ?only=<address> now also matches an
// admin's address, so a check with ?dry=1&only=<address> can name Dr. Saqer; the run without only still leaves admins out.
import { createClient } from "npm:@supabase/supabase-js@2";
var URL_ = Deno.env.get("SUPABASE_URL");
var db = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
var isServer = (req) => {
  const a = (req.headers.get("Authorization") || "").replace("Bearer ", "");
  try {
    const p = JSON.parse(atob(a.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return p.role === "service_role" && p.ref === new URL(URL_).hostname.split(".")[0];
  } catch {
    return a === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  }
};
var esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
var BCC = "alkhalifa.sager@gmail.com";
var FROM = "Arabian Method <" + ((Deno.env.get("MAIL_FROM") || "").match(/<([^>]+)>/)?.[1] || "coach@saqeralkhalifa.com") + ">";
function render(p, ar) {
  const first = String(p.full_name || "").trim().split(/\s+/)[0] || "";
  const site = ar ? "https://arabianmethod.com/?lang=ar" : "https://arabianmethod.com/";
  const EN = {
    subj: "This week in your coaching: weeks in a row, badges and the road to your race",
    hello: first ? `Dear ${first},` : "Hello,",
    paras: [
      "Your Progress page now counts the weeks you keep. A week is kept when four in five of its planned sessions are done, and the page shows your weeks in a row, the total weeks you have kept and your level, which rises at 4, 12, 26, 52 and 104 weeks kept. You also earn badges for steps such as your first week kept or your first fitness test, and when a race date passes we ask you once whether you finished, so a finished race becomes a medal on the same page.",
      "The top of Progress now shows the road to your race, from base through build, peak and taper to race day, with the number of weeks that remain. The stages follow the calendar, so your place on the road depends only on the date, and when you come back after a break your plan starts you again with an easy session."
    ],
    listIntro: "On your Profile page you can now add your city, so the plan reads the weather forecast where you live rather than in your capital, and you can still switch all of these marks off there. From Progress you can save a kept week, a badge or a medal as an image to share.",
    items: [],
    after: [
      "The next improvement arrives next week."
    ],
    btn: "Open your coaching page",
    sign: "Dr. Saqer AlKhalifa"
  };
  const AR = {
    subj: "هذا الأسبوع في تدريبك: أسابيع متتالية وشارات والطريق إلى سباقك",
    hello: first ? `مرحبا ${first}،` : "مرحبا،",
    paras: [
      "صارت صفحة التقدم تحسب الأسابيع التي تكملها. يكتمل الأسبوع عندما تُنجز أربع من كل خمس حصص مخططة فيه، وتعرض الصفحة أسابيعك المتتالية ومجموع أسابيعك المكتملة ومستواك، الذي يرتفع عند ٤ و١٢ و٢٦ و٥٢ و١٠٤ أسابيع مكتملة. وتحصل أيضا على شارات لخطوات مثل أول أسبوع مكتمل أو أول اختبار لياقة، وعندما يمر موعد سباق نسألك مرة واحدة إن كنت أنهيته، فيصبح السباق الذي أنهيته ميدالية في الصفحة نفسها.",
      "ويعرض أعلى صفحة التقدم الآن الطريق إلى سباقك، من الأساس إلى البناء ثم الذروة والتخفيف حتى يوم السباق، مع عدد الأسابيع المتبقية. وتتبع المراحل التقويم، فمكانك على الطريق يحدده التاريخ وحده، وإذا عدت بعد انقطاع تبدأ خطتك من جديد بحصة سهلة."
    ],
    listIntro: "ويمكنك الآن إضافة مدينتك في صفحة ملفك الشخصي، لتقرأ الخطة توقعات الطقس حيث تعيش بدلا من عاصمة بلدك، ويمكنك من هناك أيضا إخفاء هذه العلامات كلها. ومن صفحة التقدم يمكنك حفظ أسبوع مكتمل أو شارة أو ميدالية في صورة لمشاركتها.",
    items: [],
    after: [
      "يصل التحسين التالي في الأسبوع القادم."
    ],
    btn: "افتح صفحة تدريبك",
    sign: "د. صقر آل خليفة"
  };
  const H = ar ? AR : EN;
  const dir = ar ? "rtl" : "ltr", align = ar ? "right" : "left";
  // The Night and sand email: dark blue header and footer, white reading card on sand, gold only on dark blue, Readex Pro.
  const font = "'Readex Pro',Arial,Helvetica,sans-serif";
  const P = (t) => `<p style="margin:0 0 16px">${esc(t)}</p>`;
  const list = H.items.length ? `<ul style="margin:0 0 16px;padding-${ar ? "right" : "left"}:20px">` + H.items.map((t) => `<li style="margin:6px 0">${esc(t)}</li>`).join("") + "</ul>" : "";
  const html = `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${dir}"><body style="margin:0;padding:0;background:#F6F2EB">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F2EB"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid #E5DED2;border-radius:12px;overflow:hidden">
<tr><td dir="${dir}" style="background:#0F1B2D;padding:18px 24px;font-family:${font};font-size:18px;font-weight:600;color:#E2A93B;text-align:${align}">${ar ? "المنهج العربي" : "Arabian Method"}</td></tr>
<tr><td dir="${dir}" style="padding:24px;font-family:${font};font-size:16px;line-height:${ar ? "1.8" : "1.65"};color:#374151;text-align:${align}">
${P(H.hello)}${H.paras.map(P).join("")}${P(H.listIntro)}${list}${H.after.map(P).join("")}
<p style="margin:24px 0"><a href="${site}" style="display:inline-block;background:#0F1B2D;color:#FFFFFF;text-decoration:none;font-family:${font};font-weight:600;font-size:16px;padding:12px 22px;border-radius:8px">${esc(H.btn)}</a></p>
<p style="margin:16px 0 0;color:#5B6472;font-size:14px">${esc(H.sign)}</p></td></tr>
<tr><td dir="${dir}" style="background:#0F1B2D;padding:14px 24px;font-family:${font};font-size:13px;text-align:${align}"><a href="https://arabianmethod.com" style="color:#E2A93B;text-decoration:none">arabianmethod.com</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = [H.hello, "", ...H.paras.flatMap((t) => [t, ""]), H.listIntro, ...H.items.map((t) => "* " + t), "", ...H.after.flatMap((t) => [t, ""]), `${H.btn}: ${site}`, "", H.sign].join("\n");
  return { subject: H.subj, html, text };
}

Deno.serve(async (req) => {
  if (!isServer(req)) return new Response("Forbidden", { status: 403 });
  const u = new URL(req.url), dry = u.searchParams.get("dry") === "1", only = u.searchParams.get("only");
  if (u.searchParams.get("preview") === "1") {
    const e = render({ full_name: "Sample Athlete" }, u.searchParams.get("lang") === "ar");
    return new Response(e.html, { headers: { "Content-Type": "text/html; charset=utf-8", "X-Subject": encodeURIComponent(e.subject) } });
  }
  const { data: admins } = await db.from("admins").select("user_id");
  const adminIds = new Set((admins || []).map((a) => a.user_id));
  const { data: list } = await db.auth.admin.listUsers({ perPage: 200 });
  const users = (list?.users || []).filter((x) => x.email_confirmed_at && (only ? x.email === only : !adminIds.has(x.id)));
  const out = [];
  let bccDone = false;
  for (const usr of users) {
    const { data: p } = await db.from("profiles").select("*").eq("user_id", usr.id).maybeSingle();
    if (!p || p.status === "closed") continue;
    const e = render(p, p.lang === "ar");
    if (dry) {
      out.push({ to: usr.email, lang: p.lang, status: p.status, subject: e.subject });
      continue;
    }
    const body = { from: FROM, to: [usr.email], subject: e.subject, html: e.html, text: e.text };
    if (!bccDone) body.bcc = [BCC];
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (r.ok && !bccDone) bccDone = true;
    out.push({ to: usr.email, ok: r.ok, status: r.status });
    await new Promise((res) => setTimeout(res, 600));
  }
  return new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } });
});
