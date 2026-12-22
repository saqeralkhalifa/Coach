// Friday cycle watch test: when the week email run pushes a new plan, the session the plan replaced is taken off the
// member's Intervals.icu calendar first (PUT events/bulk-delete by external id), then the new sessions are sent. No network.
// Usage: node watch.mjs <daily function file> <calendar-feed function file>
import { makeDb } from "./fakedb.mjs"; import { load, setNow } from "./load.mjs";
const U = "00000000-0000-0000-0000-000000000009";
const ses = (id, plan_id, day, min = 45) => ({ id, plan_id, user_id: U, day, sport: "run", kind: "easy", intensity: "easy", minutes: min, title_en: "Easy run", title_ar: "جري سهل", steps: [{ min, zone: 2, label_en: "easy", label_ar: "سهل" }] });
const t = { profiles: [{ user_id: U, full_name: "Test", lang: "en", status: "active", paid_until: "2099-01-01", zones: null, calendar_token: "a".repeat(36) }], intervals_tokens: [{ user_id: U, access_token: "tk", athlete_id: "i1" }],
  plans: [{ id: 3, user_id: U, week_start: "2027-01-09", status: "approved", week_emailed_at: "2027-01-08T08:00:00Z", created_at: "2027-01-08" }, { id: 4, user_id: U, week_start: "2027-01-16", status: "approved", week_emailed_at: null, created_at: "2027-01-15" }],
  sessions: [...[0, 1, 2, 3, 4, 5, 6].map((i) => ses(300 + i, 3, `2027-01-${String(9 + i).padStart(2, "0")}`)), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ses(400 + i, 4, `2027-01-${String(16 + i).padStart(2, "0")}`))],
  sessions_replaced: [{ session_id: 307, user_id: U, day: "2027-01-16", sport: "run", removed_at: null }], feature_flags: [], connection_alerts: [], email_log: [], checkins: [], workout_notes: [], admins: [] };
const db = makeDb(t), calls = [];
globalThis.fetch = async (url, init) => { calls.push({ url: String(url), method: init?.method ?? "GET", body: init?.body }); return new Response(String(url).includes("resend") ? '{"id":"x"}' : "[]", { status: 200 }); };
let pass = 0, fail = 0; const chk = (n, ok, x = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + n + (x ? "  " + x : "")); };
setNow("2027-01-15T10:50:00Z");
const daily = await load(process.argv[2], db);
const out = await daily(`?week=1&force=1&user=${U}`);
const del = calls.findIndex((c) => c.url.endsWith("/athlete/0/events/bulk-delete") && c.method === "PUT"), up = calls.findIndex((c) => c.url.includes("/events/bulk?upsert=true"));
chk("the replaced Saturday is deleted from the watch calendar by its external id", del >= 0 && JSON.parse(calls[del].body).some((e) => e.external_id === "coach-307"), del >= 0 ? calls[del].body.slice(0, 90) : JSON.stringify(out).slice(0, 120));
chk("the delete comes before the new sessions are sent", del >= 0 && up > del);
const sent = up >= 0 ? JSON.parse(calls[up].body) : [];
chk("the new plan sends 8 days, Saturday 16 to Saturday 23 Jan, each day once", sent.length === 8 && new Set(sent.map((e) => e.start_date_local.slice(0, 10))).size === 8 && sent[0].start_date_local.startsWith("2027-01-16") && sent[7].start_date_local.startsWith("2027-01-23"));
chk("the removal is recorded so it is not repeated", !!t.sessions_replaced[0].removed_at);
if (process.argv[3]) {
  const feed = await load(process.argv[3], db).catch(() => null);
  // calendar-feed answers text, so call its handler through the loader's request and read the days from the events
  try { const h = globalThis.__handlers[Object.keys(globalThis.__handlers).pop()]; const r = await h(new Request("http://local/fn?t=" + "a".repeat(36) + "")); const ics = await r.text();
    const days = [...ics.matchAll(/DTSTART[^:]*:(\d{8})/g)].map((m) => m[1]).filter((d) => d >= "20270109");
    chk("the calendar feed lists each day from 9 to 23 Jan once", days.length === 15 && new Set(days).size === 15, `${days.length} events, ${new Set(days).size} days`);
  } catch (e) { chk("calendar feed could be read", false, String(e).slice(0, 120)); }
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
