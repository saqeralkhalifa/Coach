# Names every training zone for the coach and the planner (1 January 2027): the coach read a list by position and gave zone 3 as zone 2.
NZ = '''// Zones by name (1 Jan 2027): sent as a plain list, the coach once read the third entry as zone 2. Every range now carries its zone.
function namedZones(z) {
  const mmss = (x) => `${Math.floor(Math.round(x) / 60)}:${String(Math.round(x) % 60).padStart(2, "0")}`, out = {};
  const name = (bands, say) => Object.fromEntries((bands ?? []).map((b, i) => [`zone ${i + 1}`, b ? say(b[0], b[1]) : "not set"]));
  const num = (u) => (lo, hi) => (!lo ? `up to ${hi} ${u}` : hi ? `${lo} to ${hi} ${u}` : `${lo} ${u} and above`);
  const pace = (u) => (fast, slow) => (fast && slow ? `${mmss(fast)} to ${mmss(slow)} per ${u}` : fast ? `slower than ${mmss(fast)} per ${u}` : `faster than ${mmss(slow)} per ${u}`);
  for (const sp of ["run", "bike", "swim"]) {
    const s = z?.[sp];
    if (!s) continue;
    const o = {};
    if (s.hr) o.heart_rate = name(s.hr, num("beats a minute"));
    if (s.pace) o.pace = name(s.pace, pace(sp === "swim" ? "100 m" : "km"));
    if (s.power) o.power = name(s.power, num("watts"));
    if (s.lthr) o.threshold_heart_rate = `${s.lthr} beats a minute`;
    if (s.threshold_pace_s_km) o.threshold_pace = `${mmss(s.threshold_pace_s_km)} per km`;
    if (Object.keys(o).length) out[sp] = o;
  }
  return out;
}
'''
def build(src, out, edits, head):
    s = open(src, encoding='utf-8').read()
    for a, b in edits:
        assert s.count(a) == 1, (src, s.count(a), a[:90])
        s = s.replace(a, b)
    open(out, 'w', encoding='utf-8').write(head + s.rstrip('\n') + '\n' + NZ)
TZ = ('training_zones: p.zones && Object.keys(p.zones).length ? p.zones : void 0', 'training_zones: p.zones && Object.keys(p.zones).length ? namedZones(p.zones) : void 0')
SAY = ("training_zones holds the athlete's own zones (heart rate in beats a minute, pace in seconds a km, zone 1 to 5). When the athlete asks for a target heart rate or pace, give the range of the session's zone from training_zones, in beats a minute and minutes:seconds a km.",
       "training_zones holds the athlete's own zones, each range under the name of its zone. Easy sessions are zone 2. When the athlete asks for a target heart rate or pace, copy the range written beside the session's zone in training_zones.")
H = '// 1 Jan 2027 (v%s): training zones reach the %s by name (namedZones), because a plain list was once read one zone too high.\n'
build('fn-applied/coach-chat-v25.ts', 'fn-pending/coach-chat-v26.ts', [TZ, SAY], H % ('26', 'coach'))
build('fn-applied/coach-nudge-v20.ts', 'fn-pending/coach-nudge-v21.ts', [TZ, SAY], H % ('21', 'coach'))
build('fn-applied/weekly-plans-v30.ts', 'fn-pending/weekly-plans-v31.ts', [('Measured zones: ${JSON.stringify(p.zones)}.', 'Measured zones: ${JSON.stringify(namedZones(p.zones))}.')], H % ('31', 'planner'))
