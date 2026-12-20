// workout-stream v5 (20 December 2026, AI Coach project): when the saved distance of the activity differs from the last value of the
// distance record by more than 2 percent (a treadmill run corrected at the end), the distance record, the speed and the laps are scaled
// to the saved distance here, so every page that draws the record agrees with Garmin Connect. "corrected" gives the factor used.
// workout-stream v4 (20 December 2026, AI Coach project, at Dr. Saqer AlKhalifa's request for a full workout page like Garmin Connect):
// adds the cadence stream, a summary of the activity (elevation gain, maximum heart rate, cadence, calories, power, load, temperature,
// pool length) and its laps or intervals from Intervals.icu. The two extra reads fail quietly: the record still comes back without them.
// v1 returned heart rate and distance, v2 added speed, power and elevation, v3 added the route, written 18 December 2026.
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
    const r = await fetch(`https://intervals.icu/api/v1/activity/${encodeURIComponent(w.external_id)}/streams.json?types=time,heartrate,distance,velocity_smooth,watts,altitude,latlng,cadence`, { headers: { Authorization: `Bearer ${tk.access_token}` } });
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
    const time = pick("time"), dist = pick("distance"), vel = pick("velocity_smooth"), pw = pick("watts"), alt = pick("altitude"), cad = pick("cadence");
    let lats: number[] | null = null, lngs: number[] | null = null;
    const ll: any = Array.isArray(raw) ? raw.find((x: any) => x && x.type === "latlng") : raw && typeof raw === "object" ? raw["latlng"] : null;
    if (ll && Array.isArray(ll.data) && Array.isArray(ll.data2)) { lats = ll.data; lngs = ll.data2; }
    else if (ll && Array.isArray(ll.data) && Array.isArray(ll.data[0])) { lats = ll.data.map((q: any) => (q ? q[0] : null)); lngs = ll.data.map((q: any) => (q ? q[1] : null)); }
    const has = (a: number[] | null) => !!a && a.some((x) => Number.isFinite(Number(x)) && Number(x) !== 0);
    const base = hr ?? vel ?? pw ?? alt;
    if (!base || base.length < 30) return json({ none: "no_record" });
    const n = base.length, step = Math.max(1, Math.ceil(n / MAX_POINTS));
    const t: number[] = [], h: (number | null)[] = [], d: (number | null)[] = [], v: (number | null)[] = [], p: (number | null)[] = [], a: (number | null)[] = [], c: (number | null)[] = [];
    const hasV = has(vel), hasP = has(pw), hasA = has(alt), hasC = has(cad), hasL = has(lats) && has(lngs);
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
      if (hasC) { const x = Number(cad![i]); c.push(cad![i] != null && Number.isFinite(x) && x > 0 && x < 260 ? Math.round(x) : null); }
    }
    const hdr = { headers: { Authorization: `Bearer ${tk.access_token}` } };
    const num = (x: any, k = 1) => (x != null && Number.isFinite(Number(x)) ? Math.round(Number(x) * k) / k : null);
    let sum: any = null, laps: any[] | null = null;
    try {
      const ar = await fetch(`https://intervals.icu/api/v1/activity/${encodeURIComponent(w.external_id)}`, hdr);
      if (ar.ok) {
        const x: any = await ar.json();
        sum = { name: typeof x?.name === "string" ? x.name.slice(0, 120) : null, distance: num(x?.distance), moving: num(x?.moving_time), elapsed: num(x?.elapsed_time),
          gain: num(x?.total_elevation_gain), loss: num(x?.total_elevation_loss), hr_avg: num(x?.average_heartrate), hr_max: num(x?.max_heartrate),
          cadence: num(x?.average_cadence), calories: num(x?.calories), watts: num(x?.icu_average_watts), np: num(x?.icu_weighted_avg_watts),
          speed_max: num(x?.max_speed, 100), load: num(x?.icu_training_load), temp: num(x?.average_temp, 10), pool: num(x?.pool_length) };
      }
    } catch { sum = null; }
    try {
      const lr = await fetch(`https://intervals.icu/api/v1/activity/${encodeURIComponent(w.external_id)}/intervals`, hdr);
      if (lr.ok) {
        const y: any = await lr.json();
        const list: any[] = Array.isArray(y?.icu_intervals) ? y.icu_intervals : Array.isArray(y) ? y : [];
        laps = list.slice(0, 200).map((q: any) => ({ label: typeof q?.label === "string" ? q.label.slice(0, 60) : null, type: typeof q?.type === "string" ? q.type : null,
          dist: num(q?.distance), time: num(q?.moving_time ?? q?.elapsed_time), hr: num(q?.average_heartrate), hr_max: num(q?.max_heartrate),
          w: num(q?.average_watts), v: num(q?.average_speed, 100), cad: num(q?.average_cadence), gain: num(q?.total_elevation_gain),
          s: Number.isFinite(Number(q?.start_index)) ? Math.floor(Number(q.start_index) / step) : null, e: Number.isFinite(Number(q?.end_index)) ? Math.floor(Number(q.end_index) / step) : null }));
      }
    } catch { laps = null; }
    let corrected: number | null = null;
    if (dist && sum?.distance) {
      let last = 0; for (let i = d.length - 1; i >= 0; i--) { const x = d[i]; if (x != null && x > 0) { last = x; break; } }
      const f = last > 0 ? Number(sum.distance) / last : 1;
      if (last > 0 && Math.abs(f - 1) > 0.02 && f > 0.5 && f < 1.5) {
        corrected = Math.round(f * 10000) / 10000;
        for (let i = 0; i < d.length; i++) if (d[i] != null) d[i] = Math.round((d[i] as number) * f);
        if (hasV) for (let i = 0; i < v.length; i++) if (v[i] != null) v[i] = Math.round((v[i] as number) * f * 100) / 100;
        if (laps) for (const l of laps) { if (l.dist != null) l.dist = Math.round(l.dist * f); if (l.v != null) l.v = Math.round(l.v * f * 100) / 100; }
      }
    }
    return json({ t, hr: hr ? h : null, d: dist ? d : null, v: hasV ? v : null, w: hasP ? p : null, alt: hasA ? a : null, cad: hasC ? c : null, lat: hasL ? la : null, lng: hasL ? lo : null, step, sum, laps, corrected });
  } catch (e) {
    console.error("workout-stream", (e as Error)?.message);
    return json({ error: "failed" }, 500);
  }
});
