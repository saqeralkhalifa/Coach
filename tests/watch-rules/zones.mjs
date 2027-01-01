// namedZones gives each range its own zone. Usage: node zones.mjs
import fs from "node:fs";
const src = fs.readFileSync(new URL("./zones.py", import.meta.url), "utf8").split("NZ = '''")[1].split("'''")[0];
const f = new Function(src + "; return namedZones")();
const hr = f({ run: { hr: [[0,138],[139,146],[148,162],[164,167],[169,null]], lthr: 164, pace: [[319,null],[282,319],[250,280],[223,247],[null,223]], threshold_pace_s_km: 247 } });
const pw = f({ bike: { power: [[0,110],[112,150],[152,210],[212,240],[242,null]] }, swim: { pace: [[112,null],[106,112],[98,105],[94,97],[null,93]] }, run: { hr: null, pace: [[394,null],[348,394],[308,345],[275,305],[null,275]] } });
let bad = 0; const is = (n, a, b) => { const ok = a === b; bad += !ok; console.log(ok ? "ok  " : "FAIL", n, a); };
is("easy heart rate", hr.run.heart_rate["zone 2"], "139 to 146 beats a minute"); is("zone 1", hr.run.heart_rate["zone 1"], "up to 138 beats a minute");
is("zone 5", hr.run.heart_rate["zone 5"], "169 beats a minute and above"); is("easy pace", hr.run.pace["zone 2"], "4:42 to 5:19 per km");
is("zone 1 pace", hr.run.pace["zone 1"], "slower than 5:19 per km"); is("zone 5 pace", hr.run.pace["zone 5"], "faster than 3:43 per km");
is("threshold", hr.run.threshold_pace, "4:07 per km"); is("no heart rate", pw.run.heart_rate, undefined); is("power", pw.bike.power["zone 2"], "112 to 150 watts");
is("swim", pw.swim.pace["zone 2"], "1:46 to 1:52 per 100 m"); is("none", JSON.stringify(f(null)), "{}");
process.exit(bad ? 1 : 0);
