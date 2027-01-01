// 1 Jan 2027 (v4): audit of what reaches the watch. Intervals alternate with their recoveries, a pace named in a step is its target, strides are 20 seconds, units in labels are written so that Intervals.icu leaves them alone, and a bike and run session made easy is shared between its two parts.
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
// The text of a session for the watch (audit of 1 January 2027). This block is the same in daily, resend-week, evening-check, coach-chat
// and coach-nudge: change it in all five together (tests/time-or-distance).
// - A session with distance_km goes out in kilometers and every other session in minutes, never both on one line.
// - Steps that follow each other with the same repeat alternate: 8 x 2 minutes running and 8 x 1 minute walking is one block of 8 rounds.
// - A pace named in a step ("5:00 to 5:05 per km") is the target of that step, not the pace of its zone.
// - A stride of about 20 seconds is sent as 20 seconds quick and the rest of its minute easy.
// - Numbers with units in a label are written in words, because Intervals.icu reads "9 km" or "5:00 per km" in a label as part of the step.
var mmssT = (x) => `${Math.floor(Math.round(x) / 60)}:${String(Math.round(x) % 60).padStart(2, "0")}`;
var AM_PACE = /,?\s*(?:\b(?:at|about|around|slower than|faster than|under|over)\s+)*(\d{1,2}):(\d{2})(?:\s*(?:to|-)\s*(\d{1,2}):(\d{2}))?\s*(?:per|\/|a)\s*(?:km|kilometers?)\b(?:\s+or slower)?/i;
function amPace(label) {
  const m = String(label ?? "").match(AM_PACE);
  if (!m || /slower than|faster than|under|over/i.test(m[0])) return null;
  const a = +m[1] * 60 + +m[2], b = m[3] ? +m[3] * 60 + +m[4] : null;
  const fast = b ? Math.min(a, b) : a - 5, slow = b ? Math.max(a, b) : a + 5;
  return fast >= 120 && slow <= 900 ? { text: `${mmssT(slow)}-${mmssT(fast)}/km Pace`, range: !!b } : null;
}
function amTarget(sport, st, z, heat) {
  // Absolute targets from the athlete's own zones (rule set section 13), so the watch follows our zones whatever Intervals.icu has stored.
  const i = Math.min(Math.max(Number(st.zone) || 2, 1), 5) - 1;
  const hrBand = (sport === "bike" ? z?.bike?.hr : z?.run?.hr)?.[i];
  const hrLabel = !hrBand ? "" : !hrBand[0] ? ` (up to ${hrBand[1]} bpm)` : hrBand[1] ? ` (${hrBand[0]}-${hrBand[1]} bpm)` : ` (${hrBand[0]} bpm and above)`;
  const pace = (band, unit) => {
    if (!band) return null;
    const [fast, slow] = band;
    if (slow && fast) return `${mmssT(slow)}-${mmssT(fast)}${unit} Pace`;
    const one = slow || fast;
    return one ? `${mmssT(one)}${unit} Pace` : null;
  };
  if (sport === "bike" && z?.bike?.power) {
    const [lo, hi] = z.bike.power[i];
    if (lo || hi) return { target: hi ? `${lo || Math.round(hi * 0.75)}-${hi}w` : `${lo}w`, label: "" };
  }
  if (sport === "swim" && z?.swim?.pace) {
    const p = pace(z.swim.pace[i], "/100m");
    if (p) return { target: p, label: "" };
  }
  if (sport === "run" && !heat) {
    const said = amPace(st.label_en);
    if (said && (i >= 2 || (said.range && !hrBand))) return { target: said.text, label: "" };
    const p = z?.run?.pace && i >= 2 ? pace(z.run.pace[i], "/km") : null;
    if (p) return { target: p, label: "" };
  }
  return { target: `Z${i + 1} HR`, label: hrLabel };
}
function amKm(s) {
  // The kilometers of a step are steps[].km, else the distance named in its label, else distance_km for a single step. When they do not
  // add up to distance_km the session goes out by time.
  const total = Number(s.distance_km), st = s.steps ?? [];
  if (!(total > 0) || !["run", "bike", "swim"].includes(s.sport)) return null;
  const rep = (x) => (x.repeat > 1 ? x.repeat : 1);
  const r2 = (x) => Math.round(x * 100) / 100;
  if (!st.length) return [r2(total)];
  if (st.length === 1) return [r2(total / rep(st[0]))];
  const own = st.every((x) => Number(x.km) > 0);
  const km = st.map((x) => own ? Number(x.km) : Number((String(x.label_en ?? "").match(/(\d+(?:\.\d+)?)\s*km\b/i) ?? [])[1] ?? 0));
  if (km.some((x) => !(x > 0))) return null;
  const sum = km.reduce((p, x, i) => p + x * rep(st[i]), 0);
  if (own) return km.map((x) => r2(x * total / sum));
  return Math.abs(sum - total) <= total * 0.03 ? km : null;
}
function amLabel(x) {
  let t = String(x ?? "").replace(/[\n\r]/g, " ").replace(/\s*\([^)]*\btimes?\b[^)]*\)?|,?\s*repeat(?:ed)? \d+ times\b[^,]*/gi, "").replace(AM_PACE, "").replace(/(\d{1,2}):(\d{2})/g, "$1 min $2");
  // Checked against Intervals.icu on 1 January 2027: in a label it reads "50 meters", "3 miles", "200 watts", "90 rpm", "1%" and "50m" as part
  // of the step. "50 m", "5 kilometers", "15 seconds", "5 minutes", "1 percent", "200-watt" and "3-mile" stay plain words.
  const unit = (n, u) => {
    u = u.toLowerCase();
    if (/^(km|kms|kilomet(er|re)s?)$/.test(u)) return `${n} kilometers`;
    if (/^(m|mtr|met(er|re)s?)$/.test(u)) return `${n} m`;
    if (/^(mi|miles?)$/.test(u)) return `${n}-mile`;
    if (/^(yd|yds|yards?)$/.test(u)) return `${n}-yard`;
    if (/^(w|watts?)$/.test(u)) return `${n}-watt`;
    if (u === "rpm") return `${n}-rpm`;
    return `${n} ${/^s/.test(u) ? "seconds" : /^h/.test(u) ? "hours" : "minutes"}`;
  };
  t = t.replace(/(\d)[\s-]*(kms?|kilomet(?:er|re)s?|mtr|met(?:er|re)s?|miles?|mins?|minutes?|mi|yds?|yards?|watts?|rpm|secs?|hrs?|m|s|h|w)\b/gi, (_, n, u) => unit(n, u)).replace(/(\d)\s*%/g, "$1 percent");
  t = t.replace(/\bZ([1-5])\b/g, "zone $1").replace(/\s{2,}/g, " ").replace(/,\s*pace(?=,|$)/i, "").replace(/^[\s,.:;-]+|[\s,:;-]+$/g, "");
  if (t.length > 48) {
    const cut = t.slice(0, 49), comma = Math.max(cut.lastIndexOf(","), cut.lastIndexOf(". "));
    t = comma >= 12 ? cut.slice(0, comma) : cut.slice(0, Math.max(cut.lastIndexOf(" "), 12));
    for (let p = ""; p !== t; ) { p = t; t = t.replace(/[\s,.:;(-]+$/, "").replace(/\s(?:out|of|to|at|about|with|and|or|the|a|an|for|per|in|on|is|from|under|over|effort|heart rate|heart|then|\d+)$/i, ""); }
  }
  return t;
}
var amLen = (km, min) => (km ? `${km}km` : `${min}m`);
function amBlocks(st) {
  // Neighbours with the same repeat form one block of rounds; a long run of hard and easy pairs is split into its pairs.
  const rep = (x) => (x.repeat > 1 ? x.repeat : 1), out = [];
  for (let i = 0; i < st.length; ) {
    let j = i + 1;
    while (rep(st[i]) > 1 && j < st.length && rep(st[j]) === rep(st[i])) j++;
    const idx = Array.from({ length: j - i }, (_, k) => i + k);
    const pairs = idx.length >= 4 && idx.length % 2 === 0 && idx.every((k, n) => n % 2 || st[k].zone > st[k + 1].zone);
    if (pairs) for (let n = 0; n < idx.length; n += 2) out.push({ rep: rep(st[i]), idx: [idx[n], idx[n + 1]] });
    else out.push({ rep: rep(st[i]), idx });
    i = j;
  }
  return out;
}
function amStride(st) {
  const l = String(st.label_en ?? ""), sec = Number((l.match(/(\d+)\s*-?\s*(?:seconds?|secs?)\b/i) ?? [])[1]);
  if (!/\bstrides?\b/i.test(l) || !(sec >= 5 && sec <= 45) || st.zone < 2) return null;
  const n = st.repeat > 1 ? st.repeat : Number((l.match(/(\d+)\s*(?:x\s*)?(?:[a-z]+\s+){0,2}strides\b/i) ?? [])[1] ?? 0);
  const rest = Math.round((st.min * 60) / (st.repeat > 1 ? 1 : n || 1)) - sec;
  return n >= 1 && rest >= 15 && rest <= 180 ? { n, sec, rest } : null;
}
function workoutText(s, z, sportOverride) {
  const sport = sportOverride || s.sport, heat = !!s.downgraded_reason, km = amKm(s), steps = s.steps ?? [];
  const line = (st, label, len) => {
    const t = amTarget(sport, st, z, heat), l = (label + t.label).trim();
    return `- ${l ? l + " " : ""}${len} ${t.target}`;
  };
  // Heart rate does not follow 20 seconds of running, so a stride has a pace target or none.
  const strideLine = (st, sec) => `- Stride, quick and relaxed ${sec}s ${amTarget(sport, st, z, heat).target}`.replace(/ Z\d HR$/, "");
  if (!steps.length) return line({ zone: 2 }, "", amLen(km?.[0], s.minutes));
  const lines = [];
  for (const b of amBlocks(steps)) {
    const one = b.idx.length === 1 ? steps[b.idx[0]] : null, sd = one && !km ? amStride(one) : null;
    if (sd) {
      lines.push("", `${sd.n}x`, strideLine(one, sd.sec), line({ zone: 1 }, "Easy jog or walk", `${sd.rest}s`), "");
      continue;
    }
    const body = b.idx.map((i) => line(steps[i], amLabel(steps[i].label_en), amLen(km?.[i], steps[i].min)));
    if (b.rep > 1) lines.push("", `${b.rep}x`, ...body, "");
    else lines.push(...body);
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
function amEvents(s, z) {
  const at = (id, type, hour, name, description) => ({ external_id: id, category: "WORKOUT", type, start_date_local: `${s.day}T${hour}:00:00`, name, description });
  if (s.sport === "rest" || s.minutes <= 0) return [{ external_id: `coach-${s.id}`, category: "NOTE", start_date_local: `${s.day}T00:00:00`, name: "Rest day", description: "Rest day from Arabian Method." }];
  if (s.sport === "brick") {
    const steps = s.steps ?? [], isRun = (x) => /^\s*run\b/i.test(x.label_en ?? "");
    let bike = steps.filter((x) => !isRun(x)), run = steps.filter(isRun);
    if (!bike.length || !run.length) {
      // No step says which part is the run (a session made easy, for example), so the time is shared 3 to 1, as the weekly limits count it.
      const r = Math.round(s.minutes * 0.25), easy = { zone: 2, label_en: "Easy, conversational effort" };
      bike = [{ ...easy, min: s.minutes - r }], run = [{ ...easy, min: r }];
    }
    return [
      at(`coach-${s.id}-bike`, "Ride", "06", `${s.title_en} (bike)`, workoutText({ ...s, steps: bike }, z, "bike")),
      at(`coach-${s.id}-run`, "Run", "07", `${s.title_en} (run)`, workoutText({ ...s, steps: run }, z, "run")),
    ];
  }
  return [at(`coach-${s.id}`, TYPE[s.sport] ?? "Run", "06", s.title_en, workoutText(s, z))];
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
    const events = sessions.flatMap((s: any) => amEvents(s, z));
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
