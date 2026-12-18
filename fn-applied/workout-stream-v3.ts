// workout-stream v3 (v1 returned heart rate and distance, v2 added speed, power and elevation, v3 adds the route), written 18 December 2026 from the AI Coach project at Dr. Saqer AlKhalifa's direct request.
// A signed in member asks for the record of one of their own workouts: POST { id } with the member's token. It returns
// time, heart rate, distance, speed, power, elevation and the route (lat, lng), each only when the workout has it.
// The record is read from Intervals.icu at that moment and returned; nothing is stored and nothing is logged about it.
// A new function of its own, so no existing function changed. Change it only together with drawHrChart in coach.js.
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
const MAX_POINTS = 10800; // one point a second up to three hours; longer workouts are thinned evenly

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
    const id = Number(body?.id);
    if (!Number.isFinite(id) || id <= 0) return json({ error: "bad_id" }, 400);
    const { data: w } = await db.from("workouts").select("id, user_id, source, external_id").eq("id", id).eq("user_id", uid).maybeSingle();
    if (!w) return json({ error: "not_found" }, 404);
    if (w.source !== "intervals" || !w.external_id) return json({ none: "no_record" });
    const { data: tk } = await db.from("intervals_tokens").select("access_token").eq("user_id", uid).maybeSingle();
    if (!tk?.access_token) return json({ none: "not_connected" });
    const r = await fetch(`https://intervals.icu/api/v1/activity/${encodeURIComponent(w.external_id)}/streams.json?types=time,heartrate,distance,velocity_smooth,watts,altitude,latlng`, { headers: { Authorization: `Bearer ${tk.access_token}` } });
    const text = await r.text();
    if (r.status === 429) return json({ none: "busy" });
    if (!r.ok) return json({ none: "unavailable", status: r.status });
    let raw: any = null;
    try { raw = text ? JSON.parse(text) : null; } catch { raw = null; }
    const pick = (name: string): number[] | null => {
      if (Array.isArray(raw)) { const s = raw.find((x: any) => x && x.type === name); return s && Array.isArray(s.data) ? s.data : null; }
      if (raw && typeof raw === "object" && raw[name]) { const s = raw[name]; return Array.isArray(s) ? s : Array.isArray(s?.data) ? s.data : null; }
      return null;
    };
    const hr = pick("heartrate");
    const time = pick("time"), dist = pick("distance"), vel = pick("velocity_smooth"), pw = pick("watts"), alt = pick("altitude");
    let lats: number[] | null = null, lngs: number[] | null = null;
    const ll: any = Array.isArray(raw) ? raw.find((x: any) => x && x.type === "latlng") : raw && typeof raw === "object" ? raw["latlng"] : null;
    if (ll && Array.isArray(ll.data) && Array.isArray(ll.data2)) { lats = ll.data; lngs = ll.data2; }
    else if (ll && Array.isArray(ll.data) && Array.isArray(ll.data[0])) { lats = ll.data.map((q: any) => (q ? q[0] : null)); lngs = ll.data.map((q: any) => (q ? q[1] : null)); }
    const has = (a: number[] | null) => !!a && a.some((x) => Number.isFinite(Number(x)) && Number(x) !== 0);
    const base = hr ?? vel ?? pw ?? alt;
    if (!base || base.length < 30) return json({ none: "no_record" });
    const n = base.length, step = Math.max(1, Math.ceil(n / MAX_POINTS));
    const t: number[] = [], h: (number | null)[] = [], d: (number | null)[] = [], v: (number | null)[] = [], p: (number | null)[] = [], a: (number | null)[] = [];
    const hasV = has(vel), hasP = has(pw), hasA = has(alt), hasL = has(lats) && has(lngs);
    const la: (number | null)[] = [], lo: (number | null)[] = [];
    for (let i = 0; i < n; i += step) {
      const hv = hr ? Number(hr[i]) : NaN;
      t.push(time && Number.isFinite(Number(time[i])) ? Math.round(Number(time[i])) : i);
      h.push(Number.isFinite(hv) && hv > 20 && hv < 260 ? Math.round(hv) : null);
      if (dist) { const m = Number(dist[i]); d.push(Number.isFinite(m) ? Math.round(m) : null); }
      if (hasV) { const x = Number(vel![i]); v.push(vel![i] != null && Number.isFinite(x) && x >= 0 && x < 40 ? Math.round(x * 100) / 100 : null); }
      if (hasP) { const x = Number(pw![i]); p.push(pw![i] != null && Number.isFinite(x) && x >= 0 && x < 3000 ? Math.round(x) : null); }
      if (hasL) { const y = Number(lats![i]), x = Number(lngs![i]); const ok = lats![i] != null && lngs![i] != null && Number.isFinite(y) && Number.isFinite(x) && (y !== 0 || x !== 0); la.push(ok ? Math.round(y * 1e5) / 1e5 : null); lo.push(ok ? Math.round(x * 1e5) / 1e5 : null); }
      if (hasA) { const x = Number(alt![i]); a.push(alt![i] != null && Number.isFinite(x) ? Math.round(x * 10) / 10 : null); }
    }
    return json({ t, hr: hr ? h : null, d: dist ? d : null, v: hasV ? v : null, w: hasP ? p : null, alt: hasA ? a : null, lat: hasL ? la : null, lng: hasL ? lo : null, step });
  } catch (e) {
    console.error("workout-stream", (e as Error)?.message);
    return json({ error: "failed" }, 500);
  }
});
