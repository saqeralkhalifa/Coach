// coach-brief version 1, 21 December 2026, AI Coach project (coach-preview, deployed with coach mode).
// The Friday brief: every Friday at 06:13 Bahrain the job coach-friday-brief calls this function with the service role. Each checked coach
// with at least one athlete and brief_email on gets one email in the Night and sand design: for each athlete the last 7 days
// (sessions kept of planned, minutes done of planned), the coming week (minutes and hard sessions), weeks to the target race,
// days since the last workout and unread messages, then a short list of who may need a word. It reads coach_insights_for only,
// so it shows nothing the athlete's consent does not cover. ?dry=1 lists who would get it; ?preview=1&coach=<id> returns the email.
// brief_sent stops a second email on the same day.
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string, f?: string) => { const v = Deno.env.get(k) ?? f; if (v === undefined) throw new Error(`Missing setting ${k}`); return v; };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
function isServer(req: Request) {
  const t = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  if (!t) return false;
  if (t === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return true;
  try { const p = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); return p.role === "service_role"; } catch { return false; }
}
const esc = (s: string) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const ar = (s: string | number) => String(s).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bahrain", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const daysTo = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
function hm(m: number, isAr: boolean) { const h = Math.floor(m / 60), r = Math.round(m % 60); const s = h ? `${h} h ${String(r).padStart(2, "0")}` : `${r} min`; return isAr ? ar(s.replace(" h ", " س ").replace(" min", " د")) : s; }

function rowsFor(list: any[], isAr: boolean, t: string) {
  const need: string[] = [];
  const rows = list.map((a) => {
    const kept = Number(a.kept_1w), planned = Number(a.sessions_1w), doneMin = Number(a.done_1w), planMin = Number(a.planned_1w);
    const last = a.last_workout ? daysTo(String(a.last_workout).slice(0, 10), t) : null;
    const wk = a.race_date && a.race_date >= t ? Math.ceil(daysTo(t, a.race_date) / 7) : null;
    if (planned >= 3 && kept / planned < 0.5) need.push(isAr ? `${a.first_name}: أنجز ${ar(kept)} من ${ar(planned)} حصص الأسبوع الماضي.` : `${a.first_name}: kept ${kept} of ${planned} sessions last week.`);
    if (last !== null && last >= 7) need.push(isAr ? `${a.first_name}: لا تمرين مسجل منذ ${ar(last)} أيام.` : `${a.first_name}: no workout recorded for ${last} days.`);
    if (Number(a.unread) > 0) need.push(isAr ? `${a.first_name}: ${ar(a.unread)} رسائل لم تقرأها.` : `${a.first_name}: ${a.unread} unread message${Number(a.unread) > 1 ? "s" : ""}.`);
    if (wk !== null && wk <= 3) need.push(isAr ? `${a.first_name}: السباق بعد ${ar(wk)} أسابيع.` : `${a.first_name}: race in ${wk} week${wk === 1 ? "" : "s"}.`);
    const cells = isAr
      ? [esc(a.first_name), `${ar(kept)} من ${ar(planned)}`, `${hm(doneMin, true)} من ${hm(planMin, true)}`, `${hm(Number(a.next_minutes), true)}، ${ar(a.next_hard)} صعبة`, wk === null ? "" : ar(wk)]
      : [esc(a.first_name), `${kept} of ${planned}`, `${hm(doneMin, false)} of ${hm(planMin, false)}`, `${hm(Number(a.next_minutes), false)}, ${a.next_hard} hard`, wk === null ? "" : String(wk)];
    return `<tr>${cells.map((c) => `<td style="padding:8px 6px;border-bottom:1px solid #E5DED2;font-size:14px;color:#0F1B2D">${c}</td>`).join("")}</tr>`;
  });
  return { rows, need };
}
function mail(name: string, list: any[], isAr: boolean) {
  const t = today();
  const { rows, need } = rowsFor(list, isAr, t);
  const dir = isAr ? "rtl" : "ltr", align = isAr ? "right" : "left";
  const H = isAr ? ["الرياضي", "الحصص المنجزة", "الوقت المنجز", "الأسبوع القادم", "أسابيع للسباق"] : ["Athlete", "Sessions kept", "Time done", "Coming week", "Weeks to race"];
  const subject = isAr ? `موجز الجمعة لرياضييك: ${ar(list.length)}` : `Your Friday brief: ${list.length} athlete${list.length === 1 ? "" : "s"}`;
  const intro = isAr ? `مرحبا ${esc(name)}، هذا ملخص الأيام السبعة الماضية والأسبوع القادم لرياضييك.` : `Hello ${esc(name)}, here is the last 7 days and the coming week for your athletes.`;
  const needH = isAr ? "من قد يحتاج إلى كلمة منك" : "Who may need a word from you";
  const none = isAr ? "لا شيء يحتاج إلى انتباهك هذا الأسبوع." : "Nothing needs your attention this week.";
  const btn = isAr ? "افتح منطقة المدرب" : "Open the coach area";
  const foot = isAr ? "تصلك هذه الرسالة لأنك مدرب في المنهج العربي. يمكنك إيقافها من منطقة المدرب." : "You get this email because you coach on Arabian Method. You can turn it off in the coach area.";
  const html = `<!doctype html><html lang="${isAr ? "ar" : "en"}" dir="${dir}"><body style="margin:0;background:#F6F2EB;font-family:'Readex Pro',Arial,sans-serif">
<div style="max-width:620px;margin:0 auto;background:#F6F2EB">
<div style="background:#0F1B2D;color:#fff;padding:22px 24px;border-radius:0 0 24px 24px;text-align:${align}"><div style="color:#E2A93B;font-size:14px">${isAr ? "المنهج العربي" : "Arabian Method"}</div><div style="font-size:22px;font-weight:600;margin-top:6px">${isAr ? "موجز الجمعة" : "Friday brief"}</div></div>
<div style="padding:20px 24px;text-align:${align};color:#0F1B2D;line-height:${isAr ? 1.8 : 1.55}">
<p style="margin:0 0 14px">${intro}</p>
<table dir="${dir}" style="width:100%;border-collapse:collapse;background:#fff;border-radius:12px"><tr>${H.map((h) => `<th style="text-align:${align};padding:8px 6px;font-size:12px;color:#5B6472;border-bottom:1px solid #E5DED2">${h}</th>`).join("")}</tr>${rows.join("")}</table>
<p style="margin:18px 0 6px;font-weight:600">${needH}</p>
${need.length ? `<ul style="margin:0;padding-${isAr ? "right" : "left"}:20px">${need.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : `<p style="margin:0">${none}</p>`}
<p style="margin:22px 0"><a href="https://arabianmethod.com/${isAr ? "?lang=ar" : ""}#studio" style="background:#0F1B2D;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;display:inline-block">${btn}</a></p>
<p style="font-size:12px;color:#5B6472">${foot}</p></div></div></body></html>`;
  const text = [intro, "", ...list.map((a) => `${a.first_name}: ${a.kept_1w}/${a.sessions_1w} sessions, ${a.done_1w}/${a.planned_1w} min; next week ${a.next_minutes} min`), "", needH + ":", ...(need.length ? need : [none]), "", "https://arabianmethod.com/#studio"].join("\n");
  return { subject, html, text };
}

Deno.serve(async (req) => {
  if (!isServer(req)) return json({ error: "server_only" }, 403);
  const url = new URL(req.url), dry = url.searchParams.get("dry") === "1", preview = url.searchParams.get("preview") === "1";
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const { data: flag } = await db.from("feature_flags").select("enabled").eq("name", "coach_mode").maybeSingle();
  if (!flag?.enabled && !preview && !dry) return json({ skipped: "coach_mode_off" });
  const t = today();
  let q = db.from("coaches").select("user_id, display_name, brief_email, brief_sent").eq("status", "approved");
  if (url.searchParams.get("coach")) q = q.eq("user_id", url.searchParams.get("coach")!);
  const { data: coaches } = await q;
  const out: any[] = [];
  for (const c of coaches ?? []) {
    if (!preview && (!c.brief_email || c.brief_sent === t)) continue;
    const { data: list } = await db.rpc("coach_insights_for", { p_coach: c.user_id });
    if (!list?.length) continue;
    const { data: prof } = await db.from("profiles").select("lang").eq("user_id", c.user_id).maybeSingle();
    const isAr = prof?.lang === "ar";
    const m = mail(c.display_name, list, isAr);
    if (preview) return new Response(m.html, { headers: { "Content-Type": "text/html; charset=utf-8", "X-Subject": encodeURIComponent(m.subject) } });
    if (dry) { out.push({ coach: c.user_id.slice(0, 8), athletes: list.length, lang: isAr ? "ar" : "en", subject: m.subject }); continue; }
    const { data: u } = await db.auth.admin.getUserById(c.user_id);
    const to = u?.user?.email;
    if (!to) continue;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env("MAIL_FROM", "Arabian Method <coach@arabianmethod.com>"), to: [to], subject: m.subject, html: m.html, text: m.text }),
    });
    if (r.ok) await db.from("coaches").update({ brief_sent: t }).eq("user_id", c.user_id);
    out.push({ coach: c.user_id.slice(0, 8), sent: r.ok });
  }
  return json({ day: t, dry, results: out });
});
