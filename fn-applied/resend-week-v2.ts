// 1 Jan 2027 (v2): a session with distance_km reaches the watch in kilometers and every other session in minutes (amKm, amLabel, amLen).
// resend-week v1, written 18 December 2026 from the AI Coach project at Dr. Saqer AlKhalifa's direct request.
// A signed in member sends their own sessions from today onward to their Intervals.icu calendar again, so the copies on the
// watch carry the member's current zones. POST with the member's token, no body. It writes the same events as pushSessions in
// daily (same external ids, upsert), so nothing is doubled. TYPE, stepTarget and workoutText below are copied unchanged from
// _shared/intervals.ts as it stands in daily v18; change them together. A new function of its own, so no existing function changed.
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string, f?: string) => {
  const v = Deno.env.get(k) ?? f;
  if (v === undefined) throw new Error(`Missing secret ${k}`);
  return v;
};
const CORS = {
  "Access-Control-Allow-Origin": env("SITE_URL", "https://arabianmethod.com"),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const bahrainToday = () => new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);

// deno-lint-ignore-file no-explicit-any
var TYPE = { run: "Run", bike: "Ride", swim: "Swim", strength: "WeightTraining" };
var mmssT = (x: number) => `${Math.floor(x / 60)}:${String(Math.round(x % 60)).padStart(2, "0")}`;
function stepTarget(sport: any, st: any, z: any, heat: any): any {
  // Absolute targets from the athlete's own zones (rule set section 13), so the watch follows our zones whatever Intervals.icu has stored.
  const i = Math.min(Math.max(Number(st.zone) || 2, 1), 5) - 1;
  const hrBand = (sport === "bike" ? z?.bike?.hr : z?.run?.hr)?.[i];
  const hrLabel = !hrBand ? "" : !hrBand[0] ? ` (up to ${hrBand[1]} bpm)` : hrBand[1] ? ` (${hrBand[0]}-${hrBand[1]} bpm)` : ` (${hrBand[0]} bpm and above)`;
  const pace = (band: any, unit: any) => {
    if (!band) return null;
    const [fast, slow] = band;
    if (slow && fast) return `${mmssT(slow)}-${mmssT(fast)}${unit} Pace`;
    const one = slow || fast;
    return one ? `${mmssT(one)}${unit} Pace` : null;
  };
  if (sport === "bike" && z?.bike?.power) {
    const [lo, hi] = z.bike.power[i];
    if (lo || hi) return hi ? `${lo || Math.round(hi * 0.75)}-${hi}w` : `${lo}w`;
  }
  if (sport === "swim" && z?.swim?.pace) {
    const p = pace(z.swim.pace[i], "/100m");
    if (p) return p;
  }
  if (sport === "run" && z?.run?.pace && i >= 2 && !heat) {
    const p = pace(z.run.pace[i], "/km");
    if (p) return p;
  }
  return { hr: `Z${i + 1} HR`, label: hrLabel };
}
// Distance or time on the watch (1 January 2027, Dr. Saqer's request). A session with distance_km is sent in kilometers and every other
// session in minutes, never both on one line: Intervals.icu reads "9 km" inside a label as a distance, so labels say "kilometers".
// The kilometers of a step are steps[].km, else the distance named in its label, else distance_km for a single step. When they do not add
// up to distance_km the session goes out by time. Keep this block the same in daily, resend-week, evening-check, coach-chat and coach-nudge.
function amKm(s: any): number[] | null {
  const total = Number(s.distance_km), st = s.steps ?? [];
  if (!(total > 0) || !["run", "bike", "swim"].includes(s.sport)) return null;
  const rep = (x: any) => (x.repeat > 1 ? x.repeat : 1);
  const r2 = (x: any) => Math.round(x * 100) / 100;
  if (!st.length) return [r2(total)];
  if (st.length === 1) return [r2(total / rep(st[0]))];
  const own = st.every((x: any) => Number(x.km) > 0);
  const km = st.map((x: any) => own ? Number(x.km) : Number((String(x.label_en ?? "").match(/(\d+(?:\.\d+)?)\s*km\b/i) ?? [])[1] ?? 0));
  if (km.some((x: any) => !(x > 0))) return null;
  const sum = km.reduce((p: number, x: any, i: number) => p + x * rep(st[i]), 0);
  if (own) return km.map((x: any) => r2(x * total / sum));
  return Math.abs(sum - total) <= total * 0.03 ? km : null;
}
var amLabel = (x: any) => String(x ?? "").replace(/[\n\r]/g, " ").replace(/(\d)\s*km\b/gi, "$1 kilometers").slice(0, 40);
var amLen = (km: any, min: any) => (km ? `${km}km` : `${min}m`);
function workoutText(s: any, z: any, sportOverride?: any) {
  const sport = sportOverride || s.sport;
  const heat = !!s.downgraded_reason;
  const km = amKm(s);
  if (!s.steps?.length) return `- ${amLen(km?.[0], s.minutes)} Z2 HR`;
  const lines = [];
  for (const [i, st] of s.steps.entries()) {
    const t = stepTarget(sport, st, z, heat);
    const label = amLabel(st.label_en) + (typeof t === "object" ? t.label : "");
    const line = `- ${label ? label.trim() + " " : ""}${amLen(km?.[i], st.min)} ${typeof t === "object" ? t.hr : t}`;
    if (st.repeat && st.repeat > 1) lines.push("", `${st.repeat}x`, line, "");
    else lines.push(line);
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!token) return json({ error: "not_signed_in" }, 401);
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
    const { data: u, error: ue } = await db.auth.getUser(token);
    if (ue || !u?.user) return json({ error: "not_signed_in" }, 401);
    const uid = u.user.id;
    const { data: tk } = await db.from("intervals_tokens").select("access_token").eq("user_id", uid).maybeSingle();
    if (!tk?.access_token) return json({ none: "not_connected" });
    const { data: plans } = await db.from("plans").select("id, week_start").eq("user_id", uid).in("status", ["approved", "sent"]).gte("week_start", new Date(Date.now() - 9 * 86400000).toISOString().slice(0, 10)).order("week_start", { ascending: true });
    if (!plans?.length) return json({ sent: 0 });
    const today = bahrainToday();
    const { data: rows } = await db.from("sessions").select("id, plan_id, day, sport, minutes, distance_km, title_en, steps, downgraded_reason").in("plan_id", plans.map((p: any) => p.id)).gte("day", today).order("day", { ascending: true });
    // one plan a day: the plan with the latest week_start wins, the way My week reads the days
    const rank = new Map(plans.map((p: any, i: number) => [p.id, i]));
    const best = new Map<string, number>();
    for (const s of rows ?? []) { const r = rank.get(s.plan_id) ?? -1; if (r > (best.get(s.day) ?? -1)) best.set(s.day, r); }
    const sessions = (rows ?? []).filter((s: any) => (rank.get(s.plan_id) ?? -1) === best.get(s.day));
    if (!sessions.length) return json({ sent: 0 });
    const z = (await db.from("profiles").select("zones").eq("user_id", uid).maybeSingle()).data?.zones ?? null;
    const events = sessions.flatMap((s: any) => {
      if (s.sport === "rest" || s.minutes <= 0) return [{ external_id: `coach-${s.id}`, category: "NOTE", start_date_local: `${s.day}T00:00:00`, name: "Rest day", description: "Rest day from Arabian Method." }];
      if (s.sport === "brick") {
        const bike = s.steps.filter((x: any) => !x.label_en.toLowerCase().startsWith("run"));
        const run = s.steps.filter((x: any) => x.label_en.toLowerCase().startsWith("run"));
        return [
          { external_id: `coach-${s.id}-bike`, category: "WORKOUT", type: "Ride", start_date_local: `${s.day}T06:00:00`, name: `${s.title_en} (bike)`, description: workoutText({ ...s, steps: bike }, z, "bike") },
          { external_id: `coach-${s.id}-run`, category: "WORKOUT", type: "Run", start_date_local: `${s.day}T07:00:00`, name: `${s.title_en} (run)`, description: workoutText({ ...s, steps: run }, z, "run") },
        ];
      }
      return [{ external_id: `coach-${s.id}`, category: "WORKOUT", type: (TYPE as any)[s.sport] ?? "Run", start_date_local: `${s.day}T06:00:00`, name: s.title_en, description: workoutText(s, z) }];
    });
    const r = await fetch("https://intervals.icu/api/v1/athlete/0/events/bulk?upsert=true", { method: "POST", headers: { Authorization: `Bearer ${tk.access_token}`, "Content-Type": "application/json" }, body: JSON.stringify(events) });
    if (r.status === 429) return json({ none: "busy" });
    if (!r.ok) { await r.text(); return json({ none: "unavailable", status: r.status }); }
    await r.text();
    await db.from("sessions").update({ sent_at: new Date().toISOString() }).in("id", sessions.map((s: any) => s.id));
    const work = sessions.filter((s: any) => s.sport !== "rest" && s.minutes > 0);
    return json({ sent: work.length, from: today, to: sessions[sessions.length - 1].day, zones: !!(z && (z.run || z.bike || z.swim)), sample: work.length ? { day: work[0].day, name: work[0].title_en, text: workoutText(work[0], z) } : null });
  } catch (e) {
    console.error("resend-week", (e as Error)?.message);
    return json({ error: "failed" }, 500);
  }
});
