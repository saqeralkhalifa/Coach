# Makes weekly-plans v30 and starter-plans v8 (1 January 2027). Each edit must match exactly once. Run from the repository folder.
W = """How sessions reach the athlete's watch (rule set section 25, 1 January 2027). The steps are sent to the watch as you write them, so write them this way:
- Time or distance, never both. A session is set by time: leave distance_km empty and write no kilometers in the title or the step labels. Only when preferences_told_to_coach asks for that session, or for sessions of that sport, by distance, set distance_km and give every step its own km; the km of the steps, repeats included, add up to distance_km, and the minutes are your estimate, so name no minutes in its title or step labels. Never use distance_km as an estimate beside a time session.
- Every step is a whole number of minutes, and the minutes of all steps, repeats included, add up to the minutes of the session. Check the sum before you answer.
- Rounds: write the work and the recovery as two steps, one directly after the other, with the same repeat. 8 rounds of 2 minutes running and 1 minute walking is {min 2, repeat 8, run} then {min 1, repeat 8, walk}. Never put a recovery inside the label of the work step, never write "repeat 8 times" or "with the walk below" in a label, and never write 8 separate pairs.
- Run and walk parts that are not whole minutes: keep the share of walking and use the nearest whole minutes, so 30 seconds and 30 seconds becomes 1 and 1, 1 minute and 90 seconds becomes 2 and 3, and 4 minutes and 30 seconds becomes 8 and 1.
- Strides: one step of 1 minute in zone 4 with the repeat, labeled "Stride: 20 seconds quick and relaxed, then easy jog or walk for the rest of the minute". No other recovery step for strides.
- A swim set with rests in seconds is one step that holds the whole set, rests included, with the set in the label, for example "8 x 100 m easy, 15 seconds rest". Meters in swim labels are fine.
- Pace: when a run step has its own target pace, such as marathon pace, write it in the label as a range in minutes per kilometer, "5:00 to 5:05 per km", and use zone 3 or above for it. The watch then holds that pace in place of the pace of the zone. Use a pace only from the athlete's measured zones or their own stated target, never one you worked out yourself, and never write "slower than" or "faster than" a pace.
- Brick: start every label with "bike" or "run", with the bike steps first.
- Start a label with what the athlete does, in a few words. The watch shows about 48 characters."""

def build(src, out, edits):
    s = open(src, encoding='utf-8').read()
    for a, b in edits:
        assert s.count(a) == 1, (src, s.count(a), a[:90])
        s = s.replace(a, b)
    open(out, 'w', encoding='utf-8').write(s)

KM = ('                  repeat: { type: "integer" }', '                  repeat: { type: "integer", description: "Rounds. The work step and its recovery step carry the same number." },\n                  km: { type: ["number", "null"], description: "Only in a session the athlete asked for by distance." }')
DK = ('            distance_km: { type: ["number", "null"] },', '            distance_km: { type: ["number", "null"], description: "Empty unless the athlete asked for this session by distance." },')
TAIL = 'Strength steps use zone 1.`;'

build('fn-applied/weekly-plans-v27.ts', 'fn-pending/weekly-plans-v30.ts', [
    ('// 31 Dec 2026 (v27): the return', """// 1 Jan 2027 (v28 to v30): the planner is told how sessions reach the watch (rule set section 25): time or distance and never both, rounds as two
//   steps with the same repeat, whole minutes, strides, a stated pace, bricks. New ?dry=1&sample=1&user=<id> asks the model for one week and
//   returns it, with an optional made-up request in &say=; nothing is saved or sent. Rules version 2027-01-01-watch. Built by tests/watch-rules/build.py.
// 31 Dec 2026 (v27): the return"""),
    ('  version: "2026-12-31-gap",\n  previous_version: "2026-12-22-friday",', """  version: "2027-01-01-watch",
  previous_version: "2026-12-31-gap",
  watch: {
    source: "Dr. Saqer AlKhalifa's instruction of 1 January 2027 after a run he chose by distance ended by time on his watch; rule set section 25",
    evidence: "how Intervals.icu and watches read a workout, tested on 1 January 2027; strides of about 20 seconds follow Jack Daniels, Running Formula (practitioner)",
    time_or_distance_never_both: true,
    default_by: "time",
    distance_only_when_athlete_asks: true,
    stride_seconds: 20,
    steps_in_whole_minutes: true
  },"""),
    (TAIL, 'Strength steps use zone 1.\n' + W + '`;'),
    KM, DK,
    ('  const dry = url.searchParams.get("dry") === "1";', '  const dry = url.searchParams.get("dry") === "1";\n  // One real answer from the model for one athlete, returned and never saved, to read a week before members get one.\n  const sample = dry && url.searchParams.get("sample") === "1" && !!url.searchParams.get("user");'),
    ('    races.push(await pushRace(db, p)', '    if (sample && url.searchParams.get("say")) p.coach_notes = [...(p.coach_notes ?? []), { text: url.searchParams.get("say").slice(0, 200) }];\n    if (!sample) races.push(await pushRace(db, p)'),
    ('    if (dry) {\n      dryOut.push(', '    if (dry && !sample) {\n      dryOut.push('),
    ('  if (dry || racesOnly) return json({ dry: dryOut, races });', """  if (sample) {
    if (!requests.length) return json({ sample: null, reason: "no week to write for this athlete" });
    const r = await fetch(`${API2}/messages`, { method: "POST", headers: headers(), body: JSON.stringify(requests[0].params) });
    const a = await r.json();
    return json({ sample: a.content?.find((c) => c.type === "tool_use" && c.name === "submit_week")?.input ?? null, stop: a.stop_reason ?? a.error, usage: a.usage, week: weekStart, saved: false });
  }
  if (dry || racesOnly) return json({ dry: dryOut, races });"""),
])
build('fn-applied/starter-plans-v7.ts', 'fn-pending/starter-plans-v8.ts', [
    ('// 22 Dec 2026, Friday plan cycle (AI Coach project): weeks run', """// 1 Jan 2027 (v8): the writer is told how sessions reach the watch (rule set section 25), the same text as weekly-plans v30.
//   Rules version 2027-01-01-watch. Built by tests/watch-rules/build.py.
// 22 Dec 2026, Friday plan cycle (AI Coach project): weeks run"""),
    ('const RULES_VERSION = "2026-12-10-t1fix";', 'const RULES_VERSION = "2027-01-01-watch";'),
    (TAIL, 'Strength steps use zone 1.\n' + W + '`;'),
    (KM[0] + ',', KM[1] + ','), DK,
])
