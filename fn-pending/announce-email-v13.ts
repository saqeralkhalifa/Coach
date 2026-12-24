// announce-email/index.ts
// Build in progress 26 Nov 2026 until the last step is done (planned 25 Feb 2027): change this function only from the Training project (claude/arabian-method-coaching-spec.md, claude/ai-coach-build-log.md).
// Version 13 (file name; deploy as the next version), 24 December 2026: weekly note for step T3 and the rest of T4, signed by the Arabian Method team
// (no person is named to members since 22 December 2026). NOT deployed by the build, because the live function still holds the note of
// 17 December 2026, which waits for Dr. Saqer's yes; deploying this replaces it. Send it only after the migration db-pending/t4_invites.sql
// is applied, because the note describes the invitation link. Only the EN and AR text objects and this header changed from version 11.
// ?dry=1 lists the recipients, ?preview=1&lang=en|ar returns the email as HTML without reading athletes or sending, ?only=<address> limits a run to
// one address. A call without dry or preview SENDS to every athlete.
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
  const news = ar ? "https://arabianmethod.com/?lang=ar#new" : "https://arabianmethod.com/#new";
  const site = ar ? "https://arabianmethod.com/?lang=ar" : "https://arabianmethod.com/";
  const EN = {
    subj: "This week in your coaching: plan pages for every race and your own invitation link",
    hello: first ? `Dear ${first},` : "Hello,",
    paras: [
      "Arabian Method now has a page for each distance, from 5 km to the full distance triathlon, and for each upcoming race in our list, in English and Arabic. Each page shows how a plan for it is built, with every rule and its source, and opens the first week preview already set to that race.",
      "Your Profile page now has your own invitation link. When a friend registers through it, we record that you invited them, and you see how many joined, never who they are."
    ],
    listIntro: "You can also share your race estimate and your race plan as an image from your Progress page.",
    items: [],
    after: [
      "If a friend is training for one of these races, the race page is a good place to send them. The next improvement arrives next week."
    ],
    more: ["You can read what is new and what comes next on the ", "What is new page", "."],
    btn: "Open your coaching page",
    sign: "The Arabian Method team"
  };
  const AR = {
    subj: "هذا الأسبوع في تدريبك: صفحات خطط لكل سباق ورابط دعوة خاص بك",
    hello: first ? `مرحبا ${first}،` : "مرحبا،",
    paras: [
      "صار للمنهج العربي صفحة لكل مسافة، من ٥ كم حتى الترايثلون بالمسافة الكاملة، ولكل سباق قادم في قائمتنا، بالعربية والإنجليزية. تعرض كل صفحة كيف تُبنى خطته، مع كل قاعدة ومصدرها، وتفتح معاينة الأسبوع الأول مضبوطة على ذلك السباق.",
      "وفي صفحة ملفك الآن رابط دعوة خاص بك. عندما يسجل صديق عبره، نسجل أنك دعوته، وترى عدد من انضموا دون أن ترى من هم."
    ],
    listIntro: "ويمكنك أيضا مشاركة تقدير زمن سباقك وخطة سباقك صورة من صفحة التقدم.",
    items: [],
    after: [
      "وإن كان لك صديق يتدرب لأحد هذه السباقات، فصفحة السباق مكان مناسب لترسلها إليه. ويصل التحسين التالي في الأسبوع القادم."
    ],
    more: ["تجد الجديد وما هو قادم في ", "صفحة ما الجديد", "."],
    btn: "افتح صفحة تدريبك",
    sign: "فريق المنهج العربي"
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
<p style="margin:0 0 16px">${esc(H.more[0])}<a href="${news}" style="color:#0F1B2D;font-weight:600">${esc(H.more[1])}</a>${esc(H.more[2])}</p>
<p style="margin:24px 0"><a href="${site}" style="display:inline-block;background:#0F1B2D;color:#FFFFFF;text-decoration:none;font-family:${font};font-weight:600;font-size:16px;padding:12px 22px;border-radius:8px">${esc(H.btn)}</a></p>
<p style="margin:16px 0 0;color:#5B6472;font-size:14px">${esc(H.sign)}</p></td></tr>
<tr><td dir="${dir}" style="background:#0F1B2D;padding:14px 24px;font-family:${font};font-size:13px;text-align:${align}"><a href="https://arabianmethod.com" style="color:#E2A93B;text-decoration:none">arabianmethod.com</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = [H.hello, "", ...H.paras.flatMap((t) => [t, ""]), H.listIntro, ...H.items.map((t) => "* " + t), "", ...H.after.flatMap((t) => [t, ""]), `${H.more[0]}${H.more[1]}${H.more[2]} ${news}`, "", `${H.btn}: ${site}`, "", H.sign].join("\n");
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
