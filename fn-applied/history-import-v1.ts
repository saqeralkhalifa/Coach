// history-import v1, written 18 December 2026 from the AI Coach project at Dr. Saqer AlKhalifa's direct request.
// A signed in member brings their older training into Arabian Method: POST { years } (1 to 5, default 3) with the member's token
// reads the member's activities from Intervals.icu back to that many years, 90 days at a time, and writes them to workouts with
// the same fields as sync in _shared/intervals.ts (daily v18), so a workout already there is updated and never doubled.
// It reads only what Intervals.icu holds; the member first brings the Garmin history into Intervals.icu there.
// A new function of its own, so no existing function changed.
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
const SPORT: Record<string, string> = { Run: "run", VirtualRun: "run", TrailRun: "run", Ride: "bike", VirtualRide: "bike", GravelRide: "bike", MountainBikeRide: "bike", Swim: "swim", OpenWaterSwim: "swim", WeightTraining: "strength" };
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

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
    const body = await req.json().catch(() => ({}));
    const years = Math.min(5, Math.max(1, Math.round(Number(body?.years) || 3)));
    const { data: tk } = await db.from("intervals_tokens").select("access_token").eq("user_id", uid).maybeSingle();
    if (!tk?.access_token) return json({ none: "not_connected" });
    const now = Date.now(), start = now - years * 365 * 86400000, STEP = 90 * 86400000;
    let read = 0, saved = 0, earliest: string | null = null;
    const bySport: Record<string, number> = {};
    for (let to = now + 86400000; to > start; to -= STEP) {
      const from = Math.max(start, to - STEP);
      const r = await fetch(`https://intervals.icu/api/v1/athlete/0/activities?oldest=${day(from)}&newest=${day(to)}`, { headers: { Authorization: `Bearer ${tk.access_token}` } });
      if (r.status === 429) return json({ none: "busy", read, saved, earliest });
      if (!r.ok) { await r.text(); return json({ none: "unavailable", status: r.status, read, saved, earliest }); }
      const acts: any[] = (await r.json().catch(() => [])) || [];
      const rows = acts.filter((a) => a && a.start_date && a.id != null && (a.moving_time ?? a.elapsed_time ?? 0) > 0).map((a) => {
        const z = Array.isArray(a.icu_hr_zone_times) ? a.icu_hr_zone_times : [];
        const m = (i: number) => (typeof z[i] === "number" ? z[i] / 60 : null);
        return {
          user_id: uid, source: "intervals", external_id: String(a.id), started_at: a.start_date,
          sport: SPORT[a.type] ?? "other",
          duration_s: Math.round(a.moving_time ?? a.elapsed_time ?? 0),
          distance_m: a.distance ?? null,
          avg_hr: a.average_heartrate ? Math.round(a.average_heartrate) : null,
          minutes_z1: m(0) !== null ? (m(0) as number) + (m(1) ?? 0) : null,
          minutes_z2: m(2),
          minutes_z3: z.length > 3 ? z.slice(3).reduce((p: number, x: number) => p + x / 60, 0) : null,
          load: a.icu_training_load ?? null,
          device_name: a.device_name ?? null,
        };
      });
      read += rows.length;
      for (let i = 0; i < rows.length; i += 200) {
        const part = rows.slice(i, i + 200);
        const { error } = await db.from("workouts").upsert(part, { onConflict: "user_id,source,external_id" });
        if (error) return json({ error: "save_failed", read, saved, earliest });
        saved += part.length;
      }
      for (const w of rows) { bySport[w.sport] = (bySport[w.sport] ?? 0) + 1; const d = String(w.started_at).slice(0, 10); if (!earliest || d < earliest) earliest = d; }
    }
    return json({ years, read, saved, earliest, bySport });
  } catch (e) {
    console.error("history-import", (e as Error)?.message);
    return json({ error: "failed" }, 500);
  }
});
