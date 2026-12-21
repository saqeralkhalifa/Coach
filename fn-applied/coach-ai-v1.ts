// coach-ai version 1, 21 December 2026, AI Coach project (coach-preview, deployed with coach mode).
// Three helpers for a checked coach, each answered by claude-haiku-5-5 and recorded in ai_usage as coach_ai, inside the same
// monthly limit as the coach chat. Nothing is stored here: the coach reviews every answer and saves it through the database functions.
//   { kind: "method", text }            -> up to 10 short lines that describe how this coach plans, from the coach's own past plans
//   { kind: "history", text }           -> a short summary of an athlete's past training for coach_file_add (the athlete then accepts it)
//   { kind: "draft", link_id, intent }  -> a message to one athlete in the coach's own voice, which the coach edits and sends
// The text sent to the model never holds an athlete's surname, email, health note or anything the consent does not cover.
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string) => { const v = Deno.env.get(k); if (v === undefined) throw new Error(`Missing setting ${k}`); return v; };
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const MODEL = "claude-haiku-5-5";
const DAILY_LIMIT = 40;

async function spendOk(db: any) {
  const now = new Date(Date.now() + 3 * 36e5), from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 3 * 36e5).toISOString();
  const { data, error } = await db.from("ai_usage").select("cost_usd").gte("created_at", from);
  return !error && (data ?? []).reduce((a: number, r: any) => a + Number(r.cost_usd), 0) + 0.05 <= 20;
}
async function ask(db: any, uid: string, system: string, user: string, maxTokens: number) {
  for (const max of [maxTokens, maxTokens * 2]) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": env("ANTHROPIC_API_KEY"), "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODEL, max_tokens: max, system, messages: [{ role: "user", content: user }] }),
    });
    if (!r.ok) { console.error("model", r.status, await r.text()); return null; }
    const j = await r.json();
    const i = j.usage?.input_tokens ?? 0, o = j.usage?.output_tokens ?? 0;
    await db.from("ai_usage").insert({ user_id: uid, feature: "coach_ai", model: MODEL, input_tokens: i, output_tokens: o, cost_usd: (i * 0.1 + o * 0.5) / 1e6 });
    if (j.stop_reason === "max_tokens") continue;
    const t = (j.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("").trim();
    return t || null;
  }
  return null;
}
const clean = (s: string) => s.replace(/[\u2013\u2014]/g, ",").replace(/\s+,/g, ",").trim();
const cut = (s: unknown, n: number) => String(s ?? "").slice(0, n);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "post_only" }, 405);
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  const { data: u } = await db.auth.getUser(token);
  const uid = u?.user?.id;
  if (!uid) return json({ error: "sign_in" }, 401);
  const { data: flag } = await db.from("feature_flags").select("enabled").eq("name", "coach_mode").maybeSingle();
  if (!flag?.enabled) return json({ error: "coach_mode_off" }, 403);
  const { data: coach } = await db.from("coaches").select("user_id, status, display_name, languages").eq("user_id", uid).maybeSingle();
  if (!coach || coach.status !== "approved") return json({ error: "not_a_checked_coach" }, 403);
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count } = await db.from("ai_usage").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("feature", "coach_ai").gte("created_at", since);
  if ((count ?? 0) >= DAILY_LIMIT) return json({ error: "too_many" }, 429);
  if (!await spendOk(db)) return json({ error: "busy" }, 503);
  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const kind = body.kind;
  const rules = "Write in plain language with no dashes used as punctuation, no slogans and no promises. Never invent facts that are not in the material.";

  if (kind === "method") {
    const text = cut(body.text, 40000);
    if (text.length < 200) return json({ error: "too_short" }, 400);
    const sys = `You help an endurance coach describe their own coaching method so that weekly plans for their athletes can follow it. Read the coach's past plans and write between 4 and 10 short lines, each one rule of how this coach plans a week (for example how many hard sessions, where the long session sits, how they build and taper, how they use strength or bricks). Each line must be something the plans clearly show. ${rules} Answer with the lines only, one per line, no numbering, in English.`;
    const t = await ask(db, uid, sys, `The coach's past plans:\n\n${text}`, 1500);
    if (!t) return json({ error: "no_answer" }, 502);
    const lines = t.split("\n").map((x) => clean(x.replace(/^[-*\d.)\s]+/, ""))).filter((x) => x.length >= 3).slice(0, 10).map((x) => x.slice(0, 300));
    return json({ lines });
  }

  if (kind === "history") {
    const text = cut(body.text, 40000);
    if (text.length < 100) return json({ error: "too_short" }, 400);
    const sys = `Summarise an athlete's past training for the planner of a coaching service, in at most 900 characters of plain English: the period covered, typical weekly hours or distance per sport, the biggest weeks, the longest sessions, the races and results, and any pattern around races. Use only what the material shows. Leave out names, places of work and anything about health or injury. ${rules}`;
    const t = await ask(db, uid, sys, `Training records:\n\n${text}`, 1200);
    if (!t) return json({ error: "no_answer" }, 502);
    return json({ summary: clean(t).slice(0, 1800) });
  }

  if (kind === "draft") {
    const linkId = Number(body.link_id), intent = cut(body.intent, 800).trim();
    if (!linkId || intent.length < 3) return json({ error: "bad_request" }, 400);
    const { data: link } = await db.from("coach_links").select("id, athlete_id, coach_id, status").eq("id", linkId).maybeSingle();
    if (!link || link.coach_id !== uid || link.status !== "active") return json({ error: "not_your_athlete" }, 403);
    const { data: p } = await db.from("profiles").select("full_name, lang, race_name, race_date").eq("user_id", link.athlete_id).maybeSingle();
    const first = String(p?.full_name ?? "").trim().split(/\s+/)[0] || "";
    const lang = p?.lang === "ar" ? "ar" : "en";
    const { data: mine } = await db.from("coach_dm").select("body").eq("coach_id", uid).eq("sender", "coach").order("created_at", { ascending: false }).limit(15);
    const samples = (mine ?? []).map((m: any) => cut(m.body, 400)).filter(Boolean);
    const t0 = new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);
    const t7 = new Date(Date.now() + 3 * 36e5 + 7 * 864e5).toISOString().slice(0, 10);
    const { data: ss } = await db.rpc("coach_day_sessions", { p_athlete: link.athlete_id, p_from: t0, p_to: t7 });
    const week = (ss ?? []).filter((s: any) => s.sport !== "rest").map((s: any) => `${s.day} ${s.title_en} (${s.minutes} min)`).join("; ");
    const sys = `You draft a short message from a coach to one of their athletes. Match the coach's own way of writing from the examples: their length, their greeting, how warm or direct they are. If there are no examples, write warmly and briefly. Write it in ${lang === "ar" ? "Arabic, with Arabic-Indic digits" : "English"}. ${rules} Do not change the training plan in the message; the coach changes sessions separately. Answer with the message only.`;
    const user = `Coach's earlier messages (examples of their voice):\n${samples.length ? samples.map((s) => "- " + s).join("\n") : "(none yet)"}\n\nAthlete's first name: ${first}\nTarget race: ${p?.race_name ?? "none"}${p?.race_date ? " on " + p.race_date : ""}\nThe coming week: ${week || "no sessions written yet"}\n\nWhat the coach wants to say: ${intent}`;
    const t = await ask(db, uid, sys, user, 800);
    if (!t) return json({ error: "no_answer" }, 502);
    return json({ draft: clean(t).slice(0, 1900), lang });
  }
  return json({ error: "bad_request" }, 400);
});
