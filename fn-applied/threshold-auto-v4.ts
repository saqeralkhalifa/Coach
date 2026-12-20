// threshold-auto v4 (20 December 2026, AI Coach project): a run whose saved distance differs from its second by second distance record by
// more than 2 percent (a treadmill run corrected at the end, for example 8.76 km saved against 10.56 km in the record) has its record
// scaled to the saved distance before any effort is measured, and a run where the two differ by more than half is skipped. Without this
// a treadmill run read about 20 percent too fast. Nothing else changed from v3.
// threshold-auto v3 (algorithm AM-CS1), written 18 December 2026 from the AI Coach project at Dr. Saqer AlKhalifa's direct request.
// Works out a runner's critical speed and threshold from the runs the watch recorded, and saves it as a fitness result so that
// insights sets the zones from it. The method and the source of every figure are in the AI Coach project doc
// claude/Arabian_Method_Threshold_Algorithm_AM-CS1.md. Change that doc and this file together.
// Modes: service role key: every connected athlete (or ?user=<id>), oldest estimate first, inside a time budget.
//        member token: the member's own account. ?dry=1 works everything out and saves nothing.
//        ?marathons=1 (service role): saves each marathon of the last 12 months as a race result with the weather of its day and
//        the critical speed of the 16 weeks before it, which insights uses for the marathon estimate.
import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string, f?: string) => { const v = Deno.env.get(k) ?? f; if (v === undefined) throw new Error(`Missing secret ${k}`); return v; };
const CORS = { "Access-Control-Allow-Origin": env("SITE_URL", "https://arabianmethod.com"), "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });

// ---- Figures of AM-CS1, each with its source (see the doc) ----
const P = {
  version: "AM-CS1",
  windowDays: 112,            // 16 weeks: Smyth and Muniz-Pumares 2020
  minRuns: 24,                // at least 24 logged runs in the window: Smyth and Muniz-Pumares 2020
  targets: [400, 800, 1000, 1500, 3000, 5000], // Smyth and Muniz-Pumares 2020
  bestModel: [400, 800, 5000],                 // the model with the lowest error in Smyth and Muniz-Pumares 2020
  gradeWindowM: 100,          // grade worked out over 100 m: Smyth and Muniz-Pumares 2020
  testSeconds: 1800, hrSeconds: 1200, // 30 minute effort, heart rate of its last 20 minutes: Friel
  minShareOfCS: 0.93,         // a 30 minute effort below marathon intensity of the fastest runners (93 percent of CS) is not a threshold effort: Smyth and Muniz-Pumares 2020
  wbgtNeutralMax: 15,         // best performance between 7.5 and 15 degrees WBGT: Mantzios and colleagues 2022
  heatPerDegree: 0.003,       // 0.3 to 0.4 percent per degree WBGT; the lower figure is used: Mantzios and colleagues 2022
  heatFromM: 3000,            // the shortest event in Mantzios and colleagues 2022
  minChange: 0.02,            // typical error of critical speed in the field, 2.0 percent: Galbraith and colleagues 2011
  ownTestDays: 42,            // a member's own test or race of the last six weeks stands: rule 13.1
  // Safety limits, not research figures:
  maxStepM: 7, maxHeatDegrees: 10, maxRuns: 70, budgetMs: 100000,
};
// Energy cost of running on a slope, J per kg per m: Minetti and colleagues 2002.
const cost = (i: number) => { i = Math.max(-0.3, Math.min(0.3, i)); return 155.4 * i ** 5 - 30.4 * i ** 4 - 43.3 * i ** 3 + 46.3 * i * i + 19.5 * i + 3.6; };
// Simplified WBGT from air temperature and humidity (Australian Bureau of Meteorology), the formula insights already uses.
const wbgtOf = (tC: number, rh: number) => { const e = rh / 100 * 6.105 * Math.exp(17.27 * tC / (237.7 + tC)); return 0.567 * tC + 0.393 * e + 3.94; };

type Run = { id: number; external_id: string; started_at: string; distance_m?: number };
type Best = { t: number; run: number; day: string; lat?: number; lng?: number; hr?: number; wbgt?: number | null; tAdj?: number };

async function weather(lat: number, lng: number, iso: string): Promise<number | null> {
  try {
    const d = iso.slice(0, 10), hour = Number(iso.slice(11, 13));
    const old = Date.now() - new Date(iso).getTime() > 7 * 86400000;
    const base = old ? "https://archive-api.open-meteo.com/v1/archive" : "https://api.open-meteo.com/v1/forecast";
    const r = await fetch(`${base}?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&start_date=${d}&end_date=${d}&hourly=temperature_2m,relative_humidity_2m&timezone=GMT`);
    if (!r.ok) { await r.text(); return null; }
    const h = (await r.json())?.hourly; const t = h?.temperature_2m?.[hour], rh = h?.relative_humidity_2m?.[hour];
    return typeof t === "number" && typeof rh === "number" ? Math.round(wbgtOf(t, rh) * 10) / 10 : null;
  } catch { return null; }
}

async function analyse(db: any, uid: string, dry: boolean, endMs = Date.now(), csOnly = false) {
  const since = new Date(endMs - P.windowDays * 86400000).toISOString();
  const { data: tk } = await db.from("intervals_tokens").select("access_token").eq("user_id", uid).maybeSingle();
  if (!tk?.access_token) return { user: uid, status: "not_connected" };
  const { data: wk } = await db.from("workouts").select("id,external_id,started_at,duration_s,distance_m").eq("user_id", uid).eq("source", "intervals").eq("sport", "run").is("duplicate_of", null).gte("started_at", since).lt("started_at", new Date(endMs).toISOString()).gte("duration_s", 300).order("started_at", { ascending: false }).limit(200);
  const runs: Run[] = (wk ?? []).filter((w: any) => Number(w.distance_m) >= 1000);
  if (runs.length < P.minRuns) return { user: uid, status: "too_few_runs", runs: runs.length, needed: P.minRuns };
  const best: Record<number, Best[]> = {}; const best30: (Best & { dist: number })[] = [];
  let read = 0;
  for (const run of runs.slice(0, P.maxRuns)) {
    const r = await fetch(`https://intervals.icu/api/v1/activity/${run.external_id}/streams.json?types=time,distance,heartrate,altitude,latlng`, { headers: { Authorization: `Bearer ${tk.access_token}` } });
    if (r.status === 429) return { user: uid, status: "busy" };
    if (!r.ok) { await r.text(); continue; }
    const st: any[] = (await r.json().catch(() => [])) || [];
    const get = (n: string) => st.find((s) => s.type === n);
    const t: number[] = get("time")?.data; let d: number[] = get("distance")?.data;
    if (!Array.isArray(t) || !Array.isArray(d) || t.length < 120) continue;
    { // the saved distance wins over the record (treadmill correction, 20 December 2026)
      let last = 0; for (let i = d.length - 1; i >= 0; i--) if (typeof d[i] === "number" && d[i] > 0) { last = d[i]; break; }
      const saved = Number((run as any).distance_m);
      if (last > 0 && saved > 0) { const f = saved / last; if (f < 0.5 || f > 1.5) continue; if (Math.abs(f - 1) > 0.02) d = d.map((x) => (typeof x === "number" ? x * f : x)); }
    }
    read++;
    const hr: number[] = get("heartrate")?.data ?? [], altRaw: number[] = get("altitude")?.data ?? [];
    const ll = get("latlng"); const lat = ll?.data?.find((x: any) => typeof x === "number"), lng = ll?.data2?.find((x: any) => typeof x === "number");
    const n = t.length;
    // altitude smoothed over 30 samples, grade over the 100 m behind each point, distance turned into its flat equivalent
    const alt: number[] = new Array(n); let hasAlt = altRaw.length === n;
    if (hasAlt) { let s = 0; const q: number[] = []; for (let i = 0; i < n; i++) { const a = typeof altRaw[i] === "number" ? altRaw[i] : (q.length ? q[q.length - 1] : 0); q.push(a); s += a; if (q.length > 30) s -= q.shift()!; alt[i] = s / q.length; } }
    const adj: number[] = new Array(n); adj[0] = 0; let back = 0;
    for (let i = 1; i < n; i++) {
      let step = (d[i] ?? d[i - 1]) - (d[i - 1] ?? 0); const dt = Math.max(1, t[i] - t[i - 1]);
      if (!(step > 0)) step = 0; if (step > P.maxStepM * dt) step = P.maxStepM * dt;
      let ratio = 1;
      if (hasAlt) { while (back < i - 1 && d[i] - d[back + 1] >= P.gradeWindowM) back++; const run100 = d[i] - d[back]; if (run100 >= P.gradeWindowM * 0.8) { const g = (alt[i] - alt[back]) / run100; if (Math.abs(g) >= 0.01) ratio = cost(g) / cost(0); } }
      adj[i] = adj[i - 1] + step * ratio;
    }
    const day = run.started_at.slice(0, 10);
    for (const D of P.targets) {
      let bt = Infinity, bi = -1, bj = -1, i = 0;
      for (let e = 0; e < n; e++) { while (i < e && adj[e] - adj[i + 1] >= D) i++; if (adj[e] - adj[i] >= D) { const tt = (t[e] - t[i]) * D / (adj[e] - adj[i]); if (tt < bt) { bt = tt; bi = i; bj = e; } } }
      if (bi >= 0) (best[D] ??= []).push({ t: bt, run: run.id, day, lat, lng });
    }
    if (t[n - 1] - t[0] >= P.testSeconds) {
      let bd = 0, bi = 0, bj = 0, i = 0;
      for (let e = 0; e < n; e++) { while (t[e] - t[i] > P.testSeconds) i++; if (t[e] - t[i] >= P.testSeconds - 3 && adj[e] - adj[i] > bd) { bd = adj[e] - adj[i]; bi = i; bj = e; } }
      if (bd > 0) { let s = 0, c = 0, all = 0; for (let x = bi; x <= bj; x++) { if (t[x] >= t[bj] - P.hrSeconds) { all++; if (hr[x] > 30) { s += hr[x]; c++; } } } best30.push({ t: P.testSeconds, dist: bd, run: run.id, day, lat, lng, hr: c >= all * 0.9 ? Math.round(s / c) : undefined }); }
    }
  }
  // weather for the three fastest candidates of each long effort, then the heat correction
  const heat = async (b: Best) => { if (b.wbgt === undefined) { const w = runs.find((x) => x.id === b.run)!; b.wbgt = typeof b.lat === "number" && typeof b.lng === "number" ? await weather(b.lat, b.lng!, w.started_at) : null; } const over = b.wbgt == null ? 0 : Math.max(0, Math.min(P.maxHeatDegrees, b.wbgt - P.wbgtNeutralMax)); return 1 - over * P.heatPerDegree; };
  const pick: Record<number, Best> = {};
  for (const D of P.targets) {
    const c = (best[D] ?? []).sort((a, b) => a.t - b.t); if (!c.length) continue;
    if (D >= P.heatFromM) { for (const b of c.slice(0, 3)) b.tAdj = b.t * await heat(b); pick[D] = c.slice(0, 3).sort((a, b) => a.tAdj! - b.tAdj!)[0]; }
    else { c[0].tAdj = c[0].t; pick[D] = c[0]; }
  }
  const have = P.targets.filter((D) => pick[D]);
  const model = P.bestModel.every((D) => pick[D]) ? P.bestModel : have;
  if (model.length < 3) return { user: uid, status: "too_few_distances", runs: runs.length, read };
  const xs = model.map((D) => pick[D].tAdj!), ys = model; const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  let sxy = 0, sxx = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; });
  const cs = sxy / sxx, dprime = my - cs * mx;
  const c30 = best30.sort((a, b) => b.dist - a.dist).slice(0, 3); for (const b of c30) (b as any).distAdj = b.dist / await heat(b);
  const t30: any = c30.sort((a: any, b: any) => b.distAdj - a.distAdj)[0];
  const round = (x: number, k = 3) => Math.round(x * 10 ** k) / 10 ** k;
  const out: any = { user: uid, version: P.version, runs: runs.length, read, model, cs_ms: round(cs), cs_pace_s_km: Math.round(1000 / cs), dprime_m: Math.round(dprime),
    bests: Object.fromEntries(have.map((D) => [D, { s: Math.round(pick[D].t), adj_s: Math.round(pick[D].tAdj!), day: pick[D].day, run: pick[D].run, wbgt: pick[D].wbgt ?? null }])) };
  if (!(cs > 1.5 && cs < 6.5)) return { ...out, status: "implausible" };
  if (csOnly) return { ...out, status: "cs_only" };
  if (!t30) return { ...out, status: "no_30_minute_run" };
  const v30 = t30.distAdj / P.testSeconds;
  out.effort30 = { day: t30.day, run: t30.run, dist_m: Math.round(t30.dist), dist_adj_m: Math.round(t30.distAdj), pace_s_km: Math.round(1000 / v30), hr_last20: t30.hr ?? null, wbgt: t30.wbgt ?? null, share_of_cs: round(v30 / cs) };
  if (v30 < P.minShareOfCS * cs) return { ...out, status: "no_hard_30_minutes" };
  if (pick[5000] && v30 > 5000 / pick[5000].tAdj! * 1.0001) out.note = "30 minute speed above the 5000 m best";
  if (!t30.hr) return { ...out, status: "no_heart_rate" };
  // a member's own test or race of the last six weeks stands
  const cut = new Date(Date.now() - P.ownTestDays * 86400000).toISOString().slice(0, 10);
  const { data: fr } = await db.from("fitness_results").select("id,day,kind,data").eq("user_id", uid).in("kind", ["run_test", "race"]).order("day", { ascending: false }).limit(20);
  const own = (fr ?? []).find((r: any) => r.day >= cut && r.data?.source !== "auto" && r.data?.source !== "auto_marathon");
  if (own) return { ...out, status: "own_result_stands", own_day: own.day };
  const last = (fr ?? []).find((r: any) => r.kind === "run_test");
  if (last?.data?.distance_m && Math.abs(Number(last.data.distance_m) - t30.distAdj) / Number(last.data.distance_m) < P.minChange) return { ...out, status: "unchanged" };
  out.status = dry ? "would_save" : "saved";
  if (!dry) {
    const { error } = await db.from("fitness_results").insert({ user_id: uid, day: new Date().toISOString().slice(0, 10), kind: "run_test",
      data: { source: "auto", algorithm: P.version, distance_m: Math.round(t30.distAdj), hr_last20: t30.hr, effort_day: t30.day, workout_id: t30.run, wbgt: t30.wbgt ?? null, critical_speed_ms: round(cs), dprime_m: Math.round(dprime), model } });
    if (error) out.status = "save_failed";
  }
  return out;
}

// Marathons of the last 12 months, saved once each as a race result (source auto_marathon) for the marathon estimate in insights.
async function marathons(db: any, uid: string, dry: boolean) {
  const { data: tk } = await db.from("intervals_tokens").select("access_token").eq("user_id", uid).maybeSingle();
  if (!tk?.access_token) return { user: uid, status: "not_connected" };
  const since = new Date(Date.now() - 365 * 86400000).toISOString();
  const { data: wk } = await db.from("workouts").select("id,external_id,started_at,duration_s,distance_m").eq("user_id", uid).eq("source", "intervals").eq("sport", "run").is("duplicate_of", null).gte("started_at", since).gte("distance_m", 41000).lte("distance_m", 43500).order("started_at", { ascending: true });
  const { data: fr } = await db.from("fitness_results").select("day,data").eq("user_id", uid).eq("kind", "race");
  const found: any[] = [];
  for (const w of wk ?? []) {
    const day = String(w.started_at).slice(0, 10);
    if ((fr ?? []).some((r: any) => r.day === day && Number(r.data?.distance_m) >= 42000) || found.some((f) => f.day === day)) continue;
    let wbgt: number | null = null;
    try {
      const r = await fetch(`https://intervals.icu/api/v1/activity/${w.external_id}/streams.json?types=latlng`, { headers: { Authorization: `Bearer ${tk.access_token}` } });
      if (r.ok) { const st: any[] = (await r.json().catch(() => [])) || []; const ll = st.find((x) => x.type === "latlng"); const lat = ll?.data?.find((x: any) => typeof x === "number"), lng = ll?.data2?.find((x: any) => typeof x === "number"); if (typeof lat === "number" && typeof lng === "number") wbgt = await weather(lat, lng, new Date(new Date(w.started_at).getTime() + 3600000).toISOString()); } else await r.text();
    } catch { wbgt = null; }
    const cs: any = await analyse(db, uid, true, new Date(w.started_at).getTime(), true);
    const dist = Number(w.distance_m), dur = Number(w.duration_s);
    const row = { day, time_s: dist >= 42195 ? Math.round(dur) : Math.round(dur * 42195 / dist), watch_distance_m: Math.round(dist), workout_id: w.id, wbgt, cs_then_ms: cs?.cs_ms ?? null };
    found.push(row);
    if (!dry) await db.from("fitness_results").insert({ user_id: uid, day, kind: "race", data: { source: "auto_marathon", algorithm: P.version, distance_m: 42195, time_s: row.time_s, watch_distance_m: row.watch_distance_m, workout_id: w.id, wbgt, cs_then_ms: row.cs_then_ms } });
  }
  return { user: uid, status: dry ? "would_save" : "saved", marathons: found };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const url = new URL(req.url); const dry = url.searchParams.get("dry") === "1";
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
    const service = env("SUPABASE_SERVICE_ROLE_KEY");
    const db = createClient(env("SUPABASE_URL"), service, { auth: { persistSession: false } });
    // verify_jwt is on, so the gateway has already checked the signature; the role claim tells a scheduled call from a member's call
    let role = ""; try { role = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")))?.role ?? ""; } catch { role = ""; }
    if (token && (token === service || role === "service_role")) {
      const one = url.searchParams.get("user");
      const { data: tk } = await db.from("intervals_tokens").select("user_id"); let ids: string[] = (tk ?? []).map((x: any) => x.user_id);
      if (one) ids = ids.filter((x) => x === one);
      const start = Date.now(), results: any[] = [];
      for (const id of ids) { if (Date.now() - start > P.budgetMs) { results.push({ user: id, status: "next_run" }); continue; } try { results.push(url.searchParams.get("marathons") === "1" ? await marathons(db, id, dry) : await analyse(db, id, dry)); } catch (e) { results.push({ user: id, status: "failed", why: String((e as Error)?.message).slice(0, 80) }); } }
      console.log("threshold-auto", JSON.stringify(results));
      return json({ dry, results });
    }
    const { data: u, error } = await db.auth.getUser(token);
    if (error || !u?.user) return json({ error: "not_signed_in" }, 401);
    return json(await analyse(db, u.user.id, dry));
  } catch (e) { console.error("threshold-auto", (e as Error)?.message); return json({ error: "failed" }, 500); }
});

