import re
BLOCK='''// Distance or time on the watch (1 January 2027, Dr. Saqer's request). A session with distance_km is sent in kilometers and every other
// session in minutes, never both on one line: Intervals.icu reads "9 km" inside a label as a distance, so labels say "kilometers".
// The kilometers of a step are steps[].km, else the distance named in its label, else distance_km for a single step. When they do not add
// up to distance_km the session goes out by time. Keep this block the same in daily, resend-week, evening-check, coach-chat and coach-nudge.
function amKm(s) {
  const total = Number(s.distance_km), st = s.steps ?? [];
  if (!(total > 0) || !["run", "bike", "swim"].includes(s.sport)) return null;
  const rep = (x) => (x.repeat > 1 ? x.repeat : 1);
  const r2 = (x) => Math.round(x * 100) / 100;
  if (!st.length) return [r2(total)];
  if (st.length === 1) return [r2(total / rep(st[0]))];
  const own = st.every((x) => Number(x.km) > 0);
  const km = st.map((x) => own ? Number(x.km) : Number((String(x.label_en ?? "").match(/(\\d+(?:\\.\\d+)?)\\s*km\\b/i) ?? [])[1] ?? 0));
  if (km.some((x) => !(x > 0))) return null;
  const sum = km.reduce((p, x, i) => p + x * rep(st[i]), 0);
  if (own) return km.map((x) => r2(x * total / sum));
  return Math.abs(sum - total) <= total * 0.03 ? km : null;
}
var amLabel = (x) => String(x ?? "").replace(/[\\n\\r]/g, " ").replace(/(\\d)\\s*km\\b/gi, "$1 kilometers").slice(0, 40);
var amLen = (km, min) => (km ? `${km}km` : `${min}m`);
'''
TS=BLOCK.replace('function amKm(s)','function amKm(s: any): number[] | null').replace('(x) =>','(x: any) =>').replace('(x, i) =>','(x: any, i: number) =>').replace('(p, x, i) =>','(p: number, x: any, i: number) =>').replace('(km, min) =>','(km: any, min: any) =>')
def sub(t,a,b,n=1):
    assert t.count(a)==n,(t.count(a),a[:90]); return t.replace(a,b)
def simple(t):  # chat, nudge, evening
    i=t.index('function workoutText(s) {'); j=t.index('async function pushSessions',i)
    return t[:i]+BLOCK+'''function workoutText(s) {
  const km = amKm(s);
  if (!s.steps?.length) return `- ${amLen(km?.[0], s.minutes)} Z2 HR`;
  const lines = [];
  s.steps.forEach((st, i) => {
    const label = amLabel(st.label_en);
    const line = `- ${label ? label.trim() + " " : ""}${amLen(km?.[i], st.min)} Z${st.zone} HR`;
    if (st.repeat && st.repeat > 1) lines.push("", `${st.repeat}x`, line, "");
    else lines.push(line);
  });
  return lines.join("\\n").replace(/\\n{3,}/g, "\\n\\n").trim();
}
'''+t[j:]
def zoned(t,ts):
    sig='function workoutText(s: any, z: any, sportOverride?: any) {' if ts else 'function workoutText(s, z, sportOverride) {'
    t=sub(t,sig,(TS if ts else BLOCK)+sig)
    t=sub(t,'  if (!s.steps?.length) return `- ${s.minutes}m Z2 HR`;','  const km = amKm(s);\n  if (!s.steps?.length) return `- ${amLen(km?.[0], s.minutes)} Z2 HR`;')
    t=sub(t,'  for (const st of s.steps) {\n    const t = stepTarget','  for (const [i, st] of s.steps.entries()) {\n    const t = stepTarget')
    t=sub(t,'(st.label_en ? st.label_en.replace(/[\\n\\r]/g, " ").slice(0, 40) : "")','amLabel(st.label_en)')
    return sub(t,'${st.min}m ${typeof t','${amLen(km?.[i], st.min)} ${typeof t')
R=lambda n:open(f'live-{n}.ts').read()
W=lambda n,t:open(n,'w').write(t)
d='// 1 Jan 2027 (%s): a session with distance_km reaches the watch in kilometers and every other session in minutes (amKm, amLabel, amLen).%s\n'
W('daily-v21.ts',d%('v21','')+zoned(R('daily'),False))
t=zoned(R('resend'),True); t=sub(t,'sport, minutes, title_en, steps','sport, minutes, distance_km, title_en, steps')
W('resend-week-v2.ts',d%('v2','')+t)
e=simple(open('/home/claude/coach/fn-applied/evening-check-v6.ts').read())
e=sub(e,'next = { ...s, minutes: m, steps: (s.steps ?? [])','next = { ...s, minutes: m, distance_km: null, steps: (s.steps ?? [])')
e=sub(e,'.map((x) => ({ ...x, min: Math.max(1, Math.round(x.min * f)) })), downgraded_reason: "heat"','.map(({ km, ...x }) => ({ ...x, min: Math.max(1, Math.round(x.min * f)) })), downgraded_reason: "heat"')
W('evening-check-v7.ts',d%('v7',' A session shortened for heat goes out by time. Holds the v6 wording fix too.')+e)
REP_OLD='...scale(x, m),\n                sport: input.sport,'
c=simple(R('chat'))
c=sub(c,'next = week.rows.map((x) => (x.id === r.id ? scale(x, m) : x))','next = week.rows.map((x) => (x.id === r.id ? byTime(scale(x, m)) : x))')
c=sub(c,REP_OLD,'...(input.sport === r.sport && !input.minutes ? scale(x, m) : byTime(scale(x, m))),\n                sport: input.sport,')
n=simple(R('nudge'))
n=sub(n,'next = week.rows.map((x) => x.id === r.id ? scale(x, m) : x);','next = week.rows.map((x) => x.id === r.id ? byTime(scale(x, m)) : x);')
n=sub(n,'{ ...scale(x, m), sport: input.sport,','{ ...(input.sport === r.sport && !input.minutes ? scale(x, m) : byTime(scale(x, m))), sport: input.sport,')
BY='''// The athlete chose a time, so the session stops being a distance session and its title no longer names kilometers.
function byTime(r) {
  const named = /\\d\\s*(km|kilomet|كم)/i, [en, arT] = EASY_TITLE[r.sport] ?? [];
  const swap = en && r.distance_km && (named.test(r.title_en ?? "") || named.test(r.title_ar ?? ""));
  return { ...r, distance_km: null, ...(swap ? { title_en: r.intensity === "easy" ? en : r.sport === "bike" ? "Ride" : r.sport === "swim" ? "Swim" : "Run", title_ar: r.intensity === "easy" ? arT : r.sport === "bike" ? "ركوب دراجة" : r.sport === "swim" ? "سباحة" : "جري" } : {}), steps: (r.steps ?? []).map(({ km, ...x }) => r.distance_km && named.test(x.label_en ?? "") ? { ...x, label_en: x.zone <= 2 ? "Easy, conversational effort" : "Steady, controlled effort", label_ar: x.zone <= 2 ? "جهد سهل يسمح بالحديث" : "جهد ثابت ومضبوط" } : x) };
}
'''
SET='''// The athlete chose a distance. Minutes are only an estimate for the weekly limits; the watch gets the kilometers.
function byDistance(r, km, zones) {
  const st = (r.steps ?? []).length ? r.steps : [{ min: r.minutes, zone: 2, label_en: "Easy, conversational effort", label_ar: "جهد سهل يسمح بالحديث" }],
    rep = (x) => (x.repeat > 1 ? x.repeat : 1),
    pace = (zone) => {
      const i = Math.min(Math.max(Number(zone) || 2, 1), 5) - 1;
      if (r.sport === "bike") return [160, 144, 128, 120, 112][i];
      if (r.sport === "swim") return [1620, 1500, 1320, 1200, 1140][i];
      const b = zones?.run?.pace?.[i];
      if (b && b[0] && b[1]) return (b[0] + b[1]) / 2;
      if (b && (b[0] || b[1])) return b[0] ? b[0] * 1.06 : b[1] * 0.97;
      return [420, 390, 345, 320, 300][i];
    },
    easy = st.every((x) => (Number(x.zone) || 2) <= 2 && rep(x) === 1);
  let steps;
  if (easy) {
    const main = st.reduce((p, x) => (x.min > p.min ? x : p));
    steps = [{ zone: main.zone, km, min: Math.max(1, Math.round((km * pace(main.zone)) / 60)), label_en: "Easy, conversational effort", label_ar: "جهد سهل يسمح بالحديث" }];
  } else {
    const raw = st.map((x) => (x.min * 60) / pace(x.zone)), sum = raw.reduce((p, x, i) => p + x * rep(st[i]), 0), f = km / sum;
    steps = st.map((x, i) => ({ ...x, km: Math.round(raw[i] * f * 100) / 100, min: Math.max(1, Math.round(x.min * f)) }));
  }
  const names = { run: ["Run", "جري"], bike: ["Ride", "ركوب دراجة"], swim: ["Swim", "سباحة"] }[r.sport],
    strip = (x, w) => String(x ?? "").replace(w, "").replace(/\\s{2,}/g, " ").replace(/[\\s,،:]+$/, "").trim(),
    en = strip(r.title_en, /,?\\s*\\d+(\\.\\d+)?\\s*(km|kilometers?)\\b/gi) || names[0],
    ar = strip(r.title_ar, /،?\\s*[\\d٠-٩]+([.٫][\\d٠-٩]+)?\\s*(كم|كيلومترا?)/g) || names[1];
  return { ...r, distance_km: km, minutes: steps.reduce((p, x) => p + x.min * rep(x), 0), steps, title_en: `${en}, ${km} km`.slice(0, 80), title_ar: `${ar}، ${km} كم`.slice(0, 80) };
}
'''
c=sub(c,'async function updateProfile(st, input) {',BY+SET+'async function updateProfile(st, input) {')
i=n.index('function scale(r, minutes) {'); n=n[:i]+BY+n[i:]
c=sub(c,'"change_minutes", "make_easier"','"change_minutes", "set_distance", "make_easier"')
c=sub(c,'''      name: "change_minutes",
      description: "Shorten or lengthen one session. Steps are scaled to fit.",''','''      name: "set_distance",
      description: "Make one run, ride or swim a distance session, for example 9 km. The watch then counts kilometers and ends at that distance, whatever the time. Use it whenever the athlete names a distance.",
      input_schema: { type: "object", required: ["session_id", "km"], properties: { session_id: { type: "integer" }, km: { type: "number", description: "Total distance in kilometers." } } },
    },
    {
      name: "change_minutes",
      description: "Shorten or lengthen one session to a time. Steps are scaled to fit and the watch counts minutes. When the athlete names a distance, use set_distance instead.",''')
c=sub(c,'''      } else if (name === "make_easier") {''','''      } else if (name === "set_distance") {
        const km = Math.round(Number(input.km) * 100) / 100;
        if (!["run", "bike", "swim"].includes(r.sport)) return "Refused: only a run, a ride or a swim can have a distance.";
        if (!(km > 0) || km > (r.sport === "run" ? 100 : r.sport === "swim" ? 10 : 300)) return "Refused: that distance is not possible for this session.";
        const nr = byDistance(r, km, p.zones);
        ((next = week.rows.map((x) => (x.id === r.id ? nr : x))), (summary = `set "${r.title_en}" on ${r.day} to ${km} km, estimated at ${nr.minutes} min`));
      } else if (name === "make_easier") {''')
c=sub(c,'''- When the athlete tells you facts that belong in their profile''','''- Distance or time: when the athlete asks for a distance (kilometers), use set_distance, and the watch counts kilometers and ends at that distance. When they ask for a time, use change_minutes, and the watch counts minutes. Never turn a distance they chose into minutes. The minutes of a distance session are only an estimate for the weekly limits, so call them about that long.
- When the athlete tells you facts that belong in their profile''')
# an easier session keeps the chosen distance only when it is one step: fine, amKm uses distance_km.
W('coach-chat-v23.ts',d%('v23',' New tool set_distance; change_minutes makes a session a time session again.')+c)
W('coach-nudge-v18.ts',d%('v18',' change_minutes makes a session a time session again.')+n)
