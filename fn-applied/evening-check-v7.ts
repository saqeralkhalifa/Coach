// 1 Jan 2027 (v7): a session with distance_km reaches the watch in kilometers and every other session in minutes (amKm, amLabel, amLen). A session shortened for heat goes out by time. Holds the v6 wording fix too.
// Build in progress until 1 April 2027: change this function only from the Training project (see CLAUDE.md in the Coach repository).
// Version 4, 10 December 2026 (audit 2, point 2): the forecast is read for the athlete's own city when the profile holds its coordinates
// (profiles.city_lat and city_lon, filled once by the site from the Open-Meteo geocoding service). In a country larger than about one
// million square kilometers with no city stored, no weather change is made, because the capital can be far from the athlete. Both rules
// apply only once the city columns exist (migration g2_progress_and_city); until then the function behaves as version 3.
// Version 5, 10 December 2026 (final audit of the game layer): ?dry=1 reads the forecast and works out every change as a real run
// would, then reports it and writes nothing: no session_conditions row, no session change, nothing sent to Intervals.icu, no coach
// message and no push. Without dry=1 the function is exactly as version 4.
// _shared/util.ts
import { createClient } from "npm:@supabase/supabase-js@2";
var env = (k, fallback) => {
  const v = Deno.env.get(k) ?? fallback;
  if (v === void 0) throw new Error(`Missing secret ${k}`);
  return v;
};
function admin() {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
}
var cors = {
  "Access-Control-Allow-Origin": env("SITE_URL", "https://coach.saqeralkhalifa.com"),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
};
function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
function requireServer(req) {
  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  let ok = !!token && token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!ok && token) {
    try {
      const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      ok = p.role === "service_role" && p.ref === new URL(env("SUPABASE_URL")).hostname.split(".")[0];
    } catch {
      ok = false;
    }
  }
  if (!ok) throw new Response("Forbidden", { status: 403 });
}
function today(tz = "Asia/Bahrain") {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(/* @__PURE__ */ new Date());
}

// _shared/intervals.ts
var API = "https://intervals.icu/api/v1";
async function tokenFor(db, userId) {
  const { data } = await db.from("intervals_tokens").select("access_token, athlete_id").eq("user_id", userId).maybeSingle();
  return data ? { token: data.access_token, athlete: data.athlete_id } : null;
}
async function call(token, path, init = {}) {
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init.headers || {} } });
  if (!r.ok) throw new Error(`Intervals ${path} ${r.status}: ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
var TYPE = { run: "Run", bike: "Ride", swim: "Swim", strength: "WeightTraining" };
// Distance or time on the watch (1 January 2027, Dr. Saqer's request). A session with distance_km is sent in kilometers and every other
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
  const km = st.map((x) => own ? Number(x.km) : Number((String(x.label_en ?? "").match(/(\d+(?:\.\d+)?)\s*km\b/i) ?? [])[1] ?? 0));
  if (km.some((x) => !(x > 0))) return null;
  const sum = km.reduce((p, x, i) => p + x * rep(st[i]), 0);
  if (own) return km.map((x) => r2(x * total / sum));
  return Math.abs(sum - total) <= total * 0.03 ? km : null;
}
var amLabel = (x) => String(x ?? "").replace(/[\n\r]/g, " ").replace(/(\d)\s*km\b/gi, "$1 kilometers").slice(0, 40);
var amLen = (km, min) => (km ? `${km}km` : `${min}m`);
function workoutText(s) {
  const km = amKm(s);
  if (!s.steps?.length) return `- ${amLen(km?.[0], s.minutes)} Z2 HR`;
  const lines = [];
  s.steps.forEach((st, i) => {
    const label = amLabel(st.label_en);
    const line = `- ${label ? label.trim() + " " : ""}${amLen(km?.[i], st.min)} Z${st.zone} HR`;
    if (st.repeat && st.repeat > 1) lines.push("", `${st.repeat}x`, line, "");
    else lines.push(line);
  });
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
async function pushSessions(db, userId, sessions) {
  const t = await tokenFor(db, userId);
  if (!t) return;
  const events = sessions.flatMap((s) => {
    if (s.sport === "rest" || s.minutes <= 0) return [{ external_id: `coach-${s.id}`, category: "NOTE", start_date_local: `${s.day}T00:00:00`, name: "Rest day", description: "Rest day from AI Coach." }];
    if (s.sport === "brick") {
      const bike = s.steps.filter((x) => !x.label_en.toLowerCase().startsWith("run"));
      const run = s.steps.filter((x) => x.label_en.toLowerCase().startsWith("run"));
      return [
        { external_id: `coach-${s.id}-bike`, category: "WORKOUT", type: "Ride", start_date_local: `${s.day}T06:00:00`, name: `${s.title_en} (bike)`, description: workoutText({ ...s, steps: bike }) },
        { external_id: `coach-${s.id}-run`, category: "WORKOUT", type: "Run", start_date_local: `${s.day}T07:00:00`, name: `${s.title_en} (run)`, description: workoutText({ ...s, steps: run }) }
      ];
    }
    return [{ external_id: `coach-${s.id}`, category: "WORKOUT", type: TYPE[s.sport] ?? "Run", start_date_local: `${s.day}T06:00:00`, name: s.title_en, description: workoutText(s) }];
  });
  await call(t.token, `/athlete/0/events/bulk?upsert=true`, { method: "POST", body: JSON.stringify(events) });
  const ids = sessions.map((s) => s.id);
  await db.from("sessions").update({ sent_at: (/* @__PURE__ */ new Date()).toISOString() }).in("id", ids);
}

// _shared/rules.ts
var DAY = 864e5;
var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function d(s) {
  return /* @__PURE__ */ new Date(s + "T00:00:00Z");
}
function iso(t) {
  return t.toISOString().slice(0, 10);
}
function addDays(s, n) {
  return iso(new Date(d(s).getTime() + n * DAY));
}
function dow(s) {
  return DOW[d(s).getUTCDay()];
}

// _shared/sun.ts
var CITY = {
  "Bahrain": { lat: 26.2235, lon: 50.5876, tz: 3, name: "Manama" },
  "Saudi Arabia": { lat: 24.7136, lon: 46.6753, tz: 3, name: "Riyadh" },
  "United Arab Emirates": { lat: 25.2048, lon: 55.2708, tz: 4, name: "Dubai" },
  "Kuwait": { lat: 29.3759, lon: 47.9774, tz: 3, name: "Kuwait City" },
  "Qatar": { lat: 25.2854, lon: 51.531, tz: 3, name: "Doha" },
  "Oman": { lat: 23.588, lon: 58.3829, tz: 4, name: "Muscat" }
};
// 10 December 2026: the capital of every other country in the registration list (tz is the standard offset in hours,
// used only for sunset in Ramadan). The forecast is read for the athlete's own country and never for another one.
var WORLD = Object.fromEntries("Algeria|36.7538|3.0588|1|Algiers;Egypt|30.0444|31.2357|2|Cairo;Iran|35.6892|51.389|3.5|Tehran;Iraq|33.3152|44.3661|3|Baghdad;Jordan|31.9454|35.9284|3|Amman;Lebanon|33.8938|35.5018|2|Beirut;Libya|32.8872|13.1913|2|Tripoli;Mauritania|18.0735|-15.9582|0|Nouakchott;Morocco|34.0209|-6.8416|1|Rabat;Palestine|31.9038|35.2034|2|Ramallah;Sudan|15.5007|32.5599|2|Khartoum;Syria|33.5138|36.2765|3|Damascus;Tunisia|36.8065|10.1815|1|Tunis;Turkey|39.9334|32.8597|3|Ankara;Yemen|15.3694|44.191|3|Sanaa;Afghanistan|34.5553|69.2075|4.5|Kabul;Albania|41.3275|19.8187|1|Tirana;Andorra|42.5063|1.5218|1|Andorra la Vella;Antigua and Barbuda|17.1274|-61.8468|-4|Saint John's;Argentina|-34.6037|-58.3816|-3|Buenos Aires;Armenia|40.1792|44.4991|4|Yerevan;Austria|48.2082|16.3738|1|Vienna;Azerbaijan|40.4093|49.8671|4|Baku;Bahamas|25.0443|-77.3504|-5|Nassau;Bangladesh|23.8103|90.4125|6|Dhaka;Barbados|13.0975|-59.6167|-4|Bridgetown;Belarus|53.9006|27.559|3|Minsk;Belgium|50.8503|4.3517|1|Brussels;Belize|17.251|-88.759|-6|Belmopan;Bhutan|27.4728|89.639|6|Thimphu;Bolivia|-16.4897|-68.1193|-4|La Paz;Bosnia and Herzegovina|43.8563|18.4131|1|Sarajevo;Brazil|-15.7975|-47.8919|-3|Brasilia;Brunei|4.9031|114.9398|8|Bandar Seri Begawan;Bulgaria|42.6977|23.3219|2|Sofia;Cambodia|11.5564|104.9282|7|Phnom Penh;Canada|45.4215|-75.6972|-5|Ottawa;Chile|-33.4489|-70.6693|-4|Santiago;China|39.9042|116.4074|8|Beijing;Colombia|4.711|-74.0721|-5|Bogota;Costa Rica|9.9281|-84.0907|-6|San Jose;Croatia|45.815|15.9819|1|Zagreb;Cuba|23.1136|-82.3666|-5|Havana;Cyprus|35.1856|33.3823|2|Nicosia;Czech Republic|50.0755|14.4378|1|Prague;Denmark|55.6761|12.5683|1|Copenhagen;Dominica|15.301|-61.3881|-4|Roseau;Dominican Republic|18.4861|-69.9312|-4|Santo Domingo;Ecuador|-0.1807|-78.4678|-5|Quito;El Salvador|13.6929|-89.2182|-6|San Salvador;Estonia|59.437|24.7536|2|Tallinn;Finland|60.1699|24.9384|2|Helsinki;France|48.8566|2.3522|1|Paris;Georgia|41.7151|44.8271|4|Tbilisi;Germany|52.52|13.405|1|Berlin;Greece|37.9838|23.7275|2|Athens;Grenada|12.0561|-61.7488|-4|Saint George's;Guatemala|14.6349|-90.5069|-6|Guatemala City;Guyana|6.8013|-58.1551|-4|Georgetown;Haiti|18.5944|-72.3074|-5|Port-au-Prince;Honduras|14.0723|-87.1921|-6|Tegucigalpa;Hungary|47.4979|19.0402|1|Budapest;Iceland|64.1466|-21.9426|0|Reykjavik;India|28.6139|77.209|5.5|New Delhi;Indonesia|-6.2088|106.8456|7|Jakarta;Ireland|53.3498|-6.2603|0|Dublin;Italy|41.9028|12.4964|1|Rome;Jamaica|17.9712|-76.7936|-5|Kingston;Japan|35.6762|139.6503|9|Tokyo;Kazakhstan|51.1694|71.4491|5|Astana;Kosovo|42.6629|21.1655|1|Pristina;Kyrgyzstan|42.8746|74.5698|6|Bishkek;Laos|17.9757|102.6331|7|Vientiane;Latvia|56.9496|24.1052|2|Riga;Liechtenstein|47.141|9.5209|1|Vaduz;Lithuania|54.6872|25.2797|2|Vilnius;Luxembourg|49.6116|6.1319|1|Luxembourg;Malaysia|3.139|101.6869|8|Kuala Lumpur;Maldives|4.1755|73.5093|5|Male;Malta|35.8989|14.5146|1|Valletta;Mexico|19.4326|-99.1332|-6|Mexico City;Moldova|47.0105|28.8638|2|Chisinau;Monaco|43.7384|7.4246|1|Monaco;Mongolia|47.8864|106.9057|8|Ulaanbaatar;Montenegro|42.4304|19.2594|1|Podgorica;Myanmar|19.7633|96.0785|6.5|Naypyidaw;Nepal|27.7172|85.324|5.75|Kathmandu;Netherlands|52.3676|4.9041|1|Amsterdam;Nicaragua|12.1149|-86.2362|-6|Managua;North Korea|39.0392|125.7625|9|Pyongyang;North Macedonia|41.9981|21.4254|1|Skopje;Norway|59.9139|10.7522|1|Oslo;Pakistan|33.6844|73.0479|5|Islamabad;Panama|8.9824|-79.5199|-5|Panama City;Paraguay|-25.2637|-57.5759|-3|Asuncion;Peru|-12.0464|-77.0428|-5|Lima;Philippines|14.5995|120.9842|8|Manila;Poland|52.2297|21.0122|1|Warsaw;Portugal|38.7223|-9.1393|0|Lisbon;Romania|44.4268|26.1025|2|Bucharest;Russia|55.7558|37.6173|3|Moscow;Saint Kitts and Nevis|17.3026|-62.7177|-4|Basseterre;Saint Lucia|14.0101|-60.9875|-4|Castries;Saint Vincent and the Grenadines|13.1600|-61.2248|-4|Kingstown;San Marino|43.9424|12.4578|1|San Marino;Serbia|44.7866|20.4489|1|Belgrade;Singapore|1.3521|103.8198|8|Singapore;Slovakia|48.1486|17.1077|1|Bratislava;Slovenia|46.0569|14.5058|1|Ljubljana;South Korea|37.5665|126.978|9|Seoul;Spain|40.4168|-3.7038|1|Madrid;Sri Lanka|6.9271|79.8612|5.5|Colombo;Suriname|5.852|-55.2038|-3|Paramaribo;Sweden|59.3293|18.0686|1|Stockholm;Switzerland|46.948|7.4474|1|Bern;Tajikistan|38.5598|68.787|5|Dushanbe;Thailand|13.7563|100.5018|7|Bangkok;Timor-Leste|-8.5569|125.5603|9|Dili;Trinidad and Tobago|10.6549|-61.5019|-4|Port of Spain;Turkmenistan|37.9601|58.3261|5|Ashgabat;Ukraine|50.4501|30.5234|2|Kyiv;United Kingdom|51.5074|-0.1278|0|London;United States|38.9072|-77.0369|-5|Washington;Uruguay|-34.9011|-56.1645|-3|Montevideo;Uzbekistan|41.2995|69.2401|5|Tashkent;Vatican City|41.9029|12.4534|1|Vatican City;Venezuela|10.4806|-66.9036|-4|Caracas;Vietnam|21.0278|105.8342|7|Hanoi".split(";").map((r) => {
  const [c, lat, lon, tz, name] = r.split("|");
  return [c, { lat: +lat, lon: +lon, tz: +tz, name }];
}));
var placeOf = (country) => CITY[country] ?? WORLD[country] ?? null;
var cityOf = (country) => placeOf(country) ?? CITY["Bahrain"];
// Countries larger than about one million square kilometers (audit 2, 10 December 2026). The same list is in coach.js (LARGE_COUNTRIES).
var LARGE = new Set(["Russia", "Canada", "China", "United States", "Brazil", "Australia", "India", "Argentina", "Kazakhstan", "Algeria", "Saudi Arabia", "Mexico", "Indonesia", "Sudan", "Libya", "Iran", "Mongolia", "Peru", "Egypt", "Bolivia", "Mauritania", "Colombia"]);
// The place whose forecast is read for an athlete: their city when stored, nothing in a large country without a city once the city
// columns exist, otherwise the capital of their country (or nothing for Other).
function forecastPlace(p) {
  const cols = Object.prototype.hasOwnProperty.call(p, "city_lat");
  if (cols && p.city_lat != null && p.city_lon != null) return { key: `${Number(p.city_lat).toFixed(2)},${Number(p.city_lon).toFixed(2)}`, lat: Number(p.city_lat), lon: Number(p.city_lon), name: p.city || "city" };
  if (cols && LARGE.has(p.country)) return { key: `large:${p.country}`, none: "large country without a city" };
  const c = placeOf(p.country);
  return c ? { key: p.country, lat: c.lat, lon: c.lon, name: c.name } : { key: `none:${p.country}`, none: "no forecast" };
}
var rad = Math.PI / 180;
function sunEvent(day, lat, lon, tz, altitude, rising) {
  const [y, m, d2] = day.split("-").map(Number);
  const jd = Date.UTC(y, m - 1, d2, 12) / 864e5 + 24405875e-1;
  const t = (jd - 2451545) / 36525;
  const L0 = (280.46646 + t * (36000.76983 + t * 3032e-7)) % 360;
  const M = 357.52911 + t * (35999.05029 - 1537e-7 * t);
  const e = 0.016708634 - t * (42037e-9 + 1267e-10 * t);
  const C = Math.sin(M * rad) * (1.914602 - t * (4817e-6 + 14e-6 * t)) + Math.sin(2 * M * rad) * (0.019993 - 101e-6 * t) + Math.sin(3 * M * rad) * 289e-6;
  const lam = L0 + C - 569e-5 - 478e-5 * Math.sin((125.04 - 1934.136 * t) * rad);
  const eps = 23 + (26 + (21.448 - t * (46.815 + t * (59e-5 - t * 1813e-6))) / 60) / 60 + 256e-5 * Math.cos((125.04 - 1934.136 * t) * rad);
  const decl = Math.asin(Math.sin(eps * rad) * Math.sin(lam * rad));
  const yv = Math.tan(eps / 2 * rad) ** 2;
  const eqt = 4 / rad * (yv * Math.sin(2 * L0 * rad) - 2 * e * Math.sin(M * rad) + 4 * e * yv * Math.sin(M * rad) * Math.cos(2 * L0 * rad) - 0.5 * yv * yv * Math.sin(4 * L0 * rad) - 1.25 * e * e * Math.sin(2 * M * rad));
  const cosH = (Math.sin(altitude * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
  if (cosH < -1 || cosH > 1) return null;
  const H = Math.acos(cosH) / rad;
  const noon = 720 - 4 * lon - eqt + tz * 60;
  return rising ? noon - 4 * H : noon + 4 * H;
}
function sunTimes(day, country) {
  const c = cityOf(country);
  return {
    sunset: Math.round(sunEvent(day, c.lat, c.lon, c.tz, -0.833, false) ?? 1050),
    sunrise: Math.round(sunEvent(day, c.lat, c.lon, c.tz, -0.833, true) ?? 380),
    dawn: Math.round(sunEvent(day, c.lat, c.lon, c.tz, -18.5, true) ?? 290)
  };
}
var hhmm = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(Math.round(min % 60)).padStart(2, "0")}`;
function wbgtEstimate(tempC, rh) {
  const e = rh / 100 * 6.105 * Math.exp(17.27 * tempC / (237.7 + tempC));
  return 0.567 * tempC + 0.393 * e + 3.94;
}
function heatBand(wbgt) {
  if (wbgt < 27.8) return 1;
  if (wbgt <= 30) return 2;
  if (wbgt <= 32.2) return 3;
  return 4;
}
function pm10Category(pm10) {
  if (pm10 <= 54) return 0;
  if (pm10 <= 154) return 1;
  if (pm10 <= 254) return 2;
  if (pm10 <= 354) return 3;
  if (pm10 <= 424) return 4;
  return 5;
}

// _shared/ramadan.ts
async function ramadanWindow(db, p, around) {
  if (!p.ramadan_mode || p.ramadan_mode === "not_fasting") return null;
  const { data } = await db.from("ramadan_dates").select("country, starts, ends").in("country", [p.country, "Other"]).gte("ends", around).order("starts").limit(4);
  const row = (data ?? []).find((r) => r.country === p.country) ?? (data ?? [])[0];
  if (!row) return null;
  const length = (Date.parse(row.ends) - Date.parse(row.starts)) / 864e5;
  const starts = p.ramadan_start && Math.abs(Date.parse(p.ramadan_start) - Date.parse(row.starts)) < 5 * 864e5 ? p.ramadan_start : row.starts;
  const ends = new Date(Date.parse(starts) + length * 864e5).toISOString().slice(0, 10);
  return { starts, ends };
}
function isFastingDay(p, w, day) {
  if (!w || day < w.starts || day > w.ends) return false;
  if (p.ramadan_mode === "fasting") return true;
  return p.ramadan_mode === "partly" && (p.ramadan_days ?? []).includes(dow(day));
}
var USUAL = { early: 330, midday: 720, evening: 1080 };
function plannedStart(p, s, fasting, nth = 0) {
  if (fasting) {
    const { sunset } = sunTimes(s.day, p.country);
    const easyShort = s.intensity === "easy" && s.kind !== "long" && s.minutes <= 60;
    return easyShort && nth === 0 ? sunset - s.minutes : sunset + 120 + (nth > 0 ? 90 : 0);
  }
  const base = USUAL[p.train_time] ?? 360;
  if (nth === 0) return base;
  return p.train_time === "evening" ? 330 : 1080;
}

// _shared/push.ts
var te = new TextEncoder();
var enc = { encode: (s) => te.encode(s) };
var b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
var unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
var concat = (...a) => {
  const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of a) {
    o.set(x, i);
    i += x.length;
  }
  return o;
};
async function ensureKeys(db) {
  const { data } = await db.from("push_keys").select("public_key, private_jwk").eq("id", 1).maybeSingle();
  if (data) return { publicKey: data.public_key, privateJwk: data.private_jwk };
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publicKey = b64u(await crypto.subtle.exportKey("raw", kp.publicKey));
  const privateJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  await db.from("push_keys").insert({ id: 1, public_key: publicKey, private_jwk: privateJwk });
  return { publicKey, privateJwk };
}
async function vapidHeader(endpoint, keys) {
  const aud = new URL(endpoint).origin;
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1e3) + 12 * 3600, sub: "mailto:coach@arabianmethod.com" })));
  const key = await crypto.subtle.importKey("jwk", keys.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${keys.publicKey}`;
}
async function hkdf(salt, ikm, info, bytes) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, bytes * 8));
}
async function encrypt(payload, p256dh, auth) {
  const ua = unb64u(p256dh), secret = unb64u(auth);
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(secret, shared, concat(enc.encode("WebPush: info\0"), ua, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(enc.encode(payload), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}
async function pushTo(db, userId, msg) {
  const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", userId);
  if (!subs?.length) return 0;
  const keys = await ensureKeys(db);
  let ok = 0;
  for (const s of subs) {
    try {
      if (!s.p256dh || !s.auth) continue;
      const body = await encrypt(JSON.stringify(msg), s.p256dh, s.auth);
      const r = await fetch(s.endpoint, {
        method: "POST",
        headers: { Authorization: await vapidHeader(s.endpoint, keys), TTL: "86400", Urgency: "normal", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream" },
        body
      });
      if (r.status === 404 || r.status === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
      else if (r.ok) ok++;
      else console.error("push", r.status, await r.text());
    } catch (e) {
      console.error("push", e);
    }
  }
  return ok;
}

// Version 6, 20 December 2026 (AI Coach project, at Dr. Saqer's request): the indoor note no longer nests brackets,
// "Easy ride moves indoors because of the forecast dust: Indoor ride (trainer or Rouvy)." Nothing else changed.
// evening-check/index.ts
var INDOOR = {
  run: ["Treadmill run", "جري على جهاز المشي"],
  bike: ["Indoor ride (trainer or Rouvy)", "ركوب داخلي (جهاز التدريب أو Rouvy)"],
  brick: ["Indoor brick", "تمرين مزدوج داخلي"]
};
var EASY = { run: ["Easy run", "جري سهل"], bike: ["Easy ride", "ركوب دراجة سهل"], brick: ["Easy brick", "تمرين مزدوج سهل"] };
// 10 December 2026: no forecast for a country outside the list (Other), and none when the forecast cannot be read.
// Then the conditions check is skipped and the session is not changed for weather. Until this date every such athlete got Manama's forecast.
// Version 4: the place comes from forecastPlace (the athlete's city when stored).
async function weather(p, cache) {
  const c = forecastPlace(p);
  if (cache.has(c.key)) return cache.get(c.key);
  if (c.none) {
    cache.set(c.key, null);
    return null;
  }
  try {
    const [f, a] = await Promise.all([
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&hourly=temperature_2m,relative_humidity_2m&timezone=auto&forecast_days=3`).then((r) => r.json()),
      fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${c.lat}&longitude=${c.lon}&hourly=pm10&timezone=auto&forecast_days=3`).then((r) => r.json()).catch(() => null)
    ]);
    if (!f?.hourly?.time?.length) {
      cache.set(c.key, null);
      return null;
    }
    const wx = { temp: /* @__PURE__ */ new Map(), rh: /* @__PURE__ */ new Map(), pm10: /* @__PURE__ */ new Map() };
    (f.hourly?.time ?? []).forEach((t, i) => {
      wx.temp.set(t, f.hourly.temperature_2m[i]);
      wx.rh.set(t, f.hourly.relative_humidity_2m[i]);
    });
    (a?.hourly?.time ?? []).forEach((t, i) => {
      if (a.hourly.pm10[i] != null) wx.pm10.set(t, a.hourly.pm10[i]);
    });
    cache.set(c.key, wx);
    return wx;
  } catch (e) {
    console.error("weather", c.key, e);
    cache.set(c.key, null);
    return null;
  }
}
Deno.serve(async (req) => {
  try {
    requireServer(req);
  } catch (r) {
    return r;
  }
  const db = admin();
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  const report = [];
  // ?places=1 lists, for each active athlete, the place whose forecast is read (or none), and changes nothing.
  if (new URL(req.url).searchParams.get("places") === "1") {
    const { data: ps } = await db.from("profiles").select("*").eq("status", "active");
    const out = {};
    let cityCols = false, withCity = 0;
    for (const p of ps ?? []) {
      if (Object.prototype.hasOwnProperty.call(p, "city_lat")) cityCols = true;
      const c = forecastPlace(p);
      if (p.city_lat != null && p.city_lon != null) withCity++;
      else out[p.country ?? "(none)"] = c.none ? c.none : c.name;
    }
    const probe = await weather({ country: "Germany" }, /* @__PURE__ */ new Map());
    return json({ places: out, athletes_with_city: withCity, city_columns: cityCols, countries: Object.keys(CITY).length + Object.keys(WORLD).length, berlin_hours: probe ? probe.temp.size : 0 });
  }
  const t = today(), tomorrow = addDays(t, 1);
  const cache = /* @__PURE__ */ new Map();
  let changedAthletes = 0, checked = 0, noForecast = 0;
  const { data: athletes } = await db.from("profiles").select("*").eq("status", "active");
  for (const p of athletes ?? []) {
    try {
      const { data: rows } = await db.from("sessions").select("*, plans!inner(status)").eq("user_id", p.user_id).eq("day", tomorrow).in("plans.status", ["approved", "sent"]).order("id");
      const sessions = (rows ?? []).filter((r) => r.sport !== "rest" && r.minutes > 0);
      if (!sessions.length) continue;
      const wx = await weather(p, cache);
      if (!wx) noForecast++;
      const win = await ramadanWindow(db, p, t);
      const fasting = isFastingDay(p, win, tomorrow);
      const newToHeat = p.heat_new_until && p.heat_new_until >= tomorrow;
      let shortSleep = false;
      if (fasting || isFastingDay(p, win, t)) {
        const { data: cks } = await db.from("checkins").select("day, sleep_hours").eq("user_id", p.user_id).gte("day", addDays(t, -1)).order("day");
        shortSleep = (cks ?? []).filter((c) => c.sleep_hours != null && c.sleep_hours < 6).length >= 2;
      }
      const changes = [];
      const updated = [];
      let nth = 0;
      for (const s of sessions) {
        const outdoor = s.sport === "run" || s.sport === "bike" || s.sport === "brick";
        const start = plannedStart(p, s, fasting, nth++);
        let wbgt = null, temp = null, rh = null, pm = null;
        if (wx && outdoor) {
          const vals = [];
          for (let m = Math.floor(start / 60) * 60; m < start + s.minutes; m += 60) {
            const key = `${tomorrow}T${hhmm(m)}`;
            const T = wx.temp.get(key), H = wx.rh.get(key);
            if (T != null && H != null) {
              const w = wbgtEstimate(T, H);
              vals.push(w);
              if (wbgt == null || w > wbgt) {
                wbgt = w;
                temp = T;
                rh = H;
              }
            }
          }
          const pms = [...wx.pm10.entries()].filter(([k]) => k.startsWith(tomorrow)).map(([, v]) => v);
          if (pms.length) pm = pms.reduce((a, b) => a + b, 0) / pms.length;
        }
        let band = wbgt != null ? heatBand(wbgt) : 1;
        if (newToHeat && band < 4 && wbgt != null) band = band + 1;
        const dust = pm != null ? pm10Category(pm) : 0;
        const hard = s.intensity === "hard" || s.intensity === "moderate";
        const long = s.kind === "long";
        let action = "none";
        let next = { ...s };
        const L = (en, ar) => changes.push({ en, ar });
        if (outdoor && (band >= 4 || dust >= 3)) {
          const [en, ar] = INDOOR[s.sport];
          next = { ...s, title_en: en, title_ar: ar, downgraded_reason: band >= 4 ? "heat_indoors" : "dust_indoors" };
          action = "indoors";
          L(
            `${s.title_en} moves indoors${band >= 4 ? " because of the forecast heat" : " because of the forecast dust"}: ${en}. If you have no indoor option, make it a rest day.`,
            `تنتقل حصة ${s.title_ar} إلى الداخل ${band >= 4 ? "بسبب الحرارة المتوقعة" : "بسبب الغبار المتوقع"}: ${ar}. وإذا لم يتوفر لك خيار داخلي فاجعل اليوم يوم راحة.`
          );
        } else if (outdoor && band === 3) {
          if (hard) {
            const [en, ar] = EASY[s.sport];
            next = { ...s, kind: "easy", intensity: "easy", title_en: en, title_ar: ar, steps: [{ min: s.minutes, zone: 2, label_en: "Easy, conversational effort", label_ar: "جهد سهل يسمح بالحديث" }], downgraded_reason: "heat" };
            action = "easy";
            L(`${s.title_en} becomes an easy session because of the forecast heat. You can keep the original session if you do it indoors.`, `تصبح حصة ${s.title_ar} سهلة بسبب الحرارة المتوقعة، ويمكنك أداء الحصة الأصلية إذا كانت في مكان داخلي.`);
          } else if (long) {
            const m = Math.round(s.minutes * 0.75);
            const f = m / s.minutes;
            next = { ...s, minutes: m, distance_km: null, steps: (s.steps ?? []).map(({ km, ...x }) => ({ ...x, min: Math.max(1, Math.round(x.min * f)) })), downgraded_reason: "heat" };
            action = "shorter";
            L(`${s.title_en} is shortened from ${s.minutes} to ${m} minutes because of the forecast heat, or do the full session indoors.`, `تُقصَّر حصة ${s.title_ar} من ${s.minutes} إلى ${m} دقيقة بسبب الحرارة المتوقعة، أو أدِّ الحصة كاملة في مكان داخلي.`);
          } else action = "watch";
        } else if (outdoor && dust === 2 && hard) {
          const [en, ar] = EASY[s.sport];
          next = { ...s, kind: "easy", intensity: "easy", title_en: en, title_ar: ar, steps: [{ min: s.minutes, zone: 2, label_en: "Easy, conversational effort", label_ar: "جهد سهل يسمح بالحديث" }], downgraded_reason: "dust" };
          action = "easy";
          L(`${s.title_en} becomes an easy session because of the forecast dust.`, `تصبح حصة ${s.title_ar} سهلة بسبب الغبار المتوقع.`);
        } else if (outdoor && band === 2) {
          action = "coolest_hour";
          if (long) L(`${s.title_en} is a long session in warm weather: start well hydrated and drink during it.`, `حصة ${s.title_ar} طويلة في جو دافئ: ابدأها وأنت مرتوٍ واشرب أثناءها.`);
          if (p.train_time === "midday" || p.train_time === "evening") L(`Tomorrow is warm. If you can, do ${s.title_en} before sunrise and drink well before and during it.`, `الجو دافئ غدا. إن استطعت فأدِّ حصة ${s.title_ar} قبل شروق الشمس، واشرب جيدا قبلها وأثناءها.`);
        }
        if (action === "none" && shortSleep && hard) {
          const [en, ar] = EASY[s.sport] ?? ["Easy session", "حصة سهلة"];
          next = { ...s, kind: "easy", intensity: "easy", title_en: en, title_ar: ar, steps: [{ min: s.minutes, zone: 2, label_en: "Easy, conversational effort", label_ar: "جهد سهل يسمح بالحديث" }], downgraded_reason: "ramadan_sleep" };
          action = "easy";
          L(`${s.title_en} becomes easy because your last two nights were short.`, `تصبح حصة ${s.title_ar} سهلة لأن نومك كان قليلا في الليلتين الماضيتين.`);
        }
        if (!dry) await db.from("session_conditions").upsert({
          session_id: s.id,
          user_id: p.user_id,
          day: tomorrow,
          start_local: hhmm(start),
          wbgt: wbgt != null ? Math.round(wbgt * 10) / 10 : null,
          temp_c: temp,
          humidity: rh,
          pm10: pm != null ? Math.round(pm) : null,
          band: outdoor && wx ? band : null,
          dust: outdoor && wx ? dust : null,
          action,
          checked_at: (/* @__PURE__ */ new Date()).toISOString()
        }, { onConflict: "session_id" });
        const willChange = next !== s && JSON.stringify(next) !== JSON.stringify(s);
        if (dry) report.push({ user: p.user_id.slice(0, 8), session: s.id, day: tomorrow, start: hhmm(start), band: outdoor && wx ? band : null, dust: outdoor && wx ? dust : null, action, change: willChange });
        if (willChange) {
          if (!dry) await db.from("sessions").update({ kind: next.kind, intensity: next.intensity, title_en: next.title_en, title_ar: next.title_ar, minutes: next.minutes, steps: next.steps, downgraded_reason: next.downgraded_reason }).eq("id", s.id);
          updated.push(next);
        }
        checked++;
      }
      if (updated.length && !dry) await pushSessions(db, p.user_id, updated).catch((e) => console.error("push", e));
      if (changes.length) {
        const ar = p.lang === "ar";
        const body = (ar ? "ملاحظة لحصص الغد: " : "A note on tomorrow's training: ") + changes.map((c) => ar ? c.ar : c.en).join(" ");
        if (dry) report.push({ user: p.user_id.slice(0, 8), message: body });
        else await db.from("coach_messages").insert({ user_id: p.user_id, role: "coach", body, source: "nudge", meta: { trigger: "evening_check" } });
        if (!dry) await pushTo(db, p.user_id, { title: ar ? "رسالة من مدربك" : "A message from your coach", body: ar ? "تغيير في حصص الغد بسبب الطقس." : "A change to tomorrow's training because of the weather.", url: "https://arabianmethod.com/#coach" });
        changedAthletes++;
      }
    } catch (e) {
      console.error("evening", p.user_id, e);
    }
  }
  return json(dry ? { dry: true, checked, changedAthletes, noForecast, report } : { checked, changedAthletes, noForecast });
});

