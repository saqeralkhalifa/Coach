// 25 Dec 2026: the coach sees when each message was written, whether the plan is paused now, and one effort recorded by several devices once.
const PATCH=(s,h)=>{
const re=(a,b)=>{const m=s.match(new RegExp(a.source,'g')); if(!m||m.length!==1) throw new Error((m?m.length:0)+' x '+a.source.slice(0,50)); s=s.replace(a,b);};
re(/select\("role, body"\)\.eq\("user_id", userId\)/,()=>'select("role, body, created_at").eq("user_id", userId)');
re(/`\(The Arabian Method team wrote:\) \$\{m\.body\}` : m\.body/,()=>'`(The Arabian Method team wrote:) ${m.body}` : m.role === "athlete" ? `[${new Date(Date.parse(m.created_at) + 108e5).toISOString().slice(0, 16).replace("T", " ")}] ${m.body}` : m.body');
re(/\nasync function buildContext\(/,()=>`
// One effort often arrives from two devices, or as a whole and its parts: the longest record counts and what overlaps it by half is left out.
function onceEach(ws) {
  const kept = [];
  for (const w of [...ws].filter((x) => !x.duplicate_of).sort((a, b) => b.duration_s - a.duration_s)) {
    const s = Date.parse(w.started_at), e = s + w.duration_s * 1e3;
    if (!kept.some((k) => Math.min(e, k.e) - Math.max(s, k.s) > (e - s) / 2)) kept.push({ w, s, e });
  }
  return kept.sort((a, b) => a.s - b.s).map((k) => k.w);
}
async function pauseLine(db, p) {
  const { data } = await db.from("profile_pauses").select("started, ended, reason").eq("user_id", p.user_id).order("id", { ascending: false }).limit(1);
  const l = data?.[0];
  if (p.status === "paused") return \`Plan status right now: PAUSED\${l && !l.ended ? \` since \${l.started} (\${l.reason ?? "no reason on file"})\` : ""}.\`;
  if (p.status !== "active") return "";
  return \`Plan status right now: ACTIVE, not paused.\${l?.ended ? \` The last pause ran from \${l.started} to \${l.ended} (\${l.reason ?? "no reason on file"}) and is over.\` : ""} This line is always right. Any message in the conversation that says the plan is paused, or that a doctor must clear the athlete first, is older than this and no longer true, so never repeat it. If you said so by mistake, say plainly that the plan is running and that you were wrong.\`;
}
async function buildContext(`);
re(/select\("started_at, sport, duration_s, distance_m"\)/,()=>'select("started_at, sport, duration_s, distance_m, duplicate_of")');
re(/\(wk \?\? \[\]\)\.map\(\(w\) => \(\{ day: w\.started_at\.slice\(0, 10\)/,()=>'onceEach(wk ?? []).map((w) => ({ day: loc(w.started_at).slice(0, 10)');
re(/const whatsNewLine = await whatsNewContext\(\);/,()=>'const whatsNewLine = await whatsNewContext();\n  const statusLine = await pauseLine(db, p);');
re(/`Today is \$\{t\} \(\$\{dow\(t\)\}\)\.`,/,()=>'`Today is ${t} (${dow(t)}). Each athlete message in the conversation starts with the date and time it was written, in Bahrain time, for example [2026-12-22 14:48]. Use it to say when something was told to you: a message from an earlier date was not written today. Never write such a stamp yourself.`,\n    statusLine,');
re(/text: (finished \? )?nodash\(text, ar\)/,(m,f)=>'text: '+(f||'')+'nodash(text.replace(/^(\\[\\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d\\]\\s*)+/, ""), ar)');
return h+s;};
