/* Gulf sports calendar: draws the month and the list from the JSON in the page. It stores nothing; the choices are kept in the address so a filtered view can be shared.
   The same file runs on the country, city and event pages, where it only handles the member bar, Add to my calendar and Share. */
(function(){
  var ar = document.documentElement.lang === "ar";
  var T = function(e, a){ return ar ? a : e; };
  // A member who comes from the app sees My week in place of Start free, and on phones the same five tabs as in the app (30 December 2026).
  try{ for(var li = 0; li < localStorage.length; li++){ var lk = localStorage.key(li); if(/^sb-.*-auth-token$/.test(lk) && /access_token/.test(localStorage.getItem(lk) || "")){
    var st = document.querySelector(".tnav .start"), base = "/?lang=" + (ar ? "ar" : "en"); if(st){ st.textContent = T("My week", "أسبوعي"); st.href = base + "#week"; }
    var ic = function(p){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"; };
    var nav = document.createElement("nav"); nav.className = "mtabs"; nav.setAttribute("aria-label", T("Your training", "تدريبك"));
    nav.innerHTML = '<a href="' + base + '#week">' + ic('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>') + "<span>" + T("My week", "أسبوعي") + "</span></a>" +
      '<a href="' + base + '#coach">' + ic('<path d="M5.5 5h13A2.5 2.5 0 0 1 21 7.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 3.5V17h-1A2.5 2.5 0 0 1 3 14.5v-7A2.5 2.5 0 0 1 5.5 5z"/>') + "<span>" + T("Coach", "المدرب") + "</span></a>" +
      '<a href="' + base + '#raceplan">' + ic('<path d="M4 20.5h16M7 17v-4.5M12 17V9M17 17V5"/>') + "<span>" + T("Progress", "التقدم") + "</span></a>" +
      '<a href="' + (ar ? "/ar/calendar/" : "/calendar/") + '" aria-current="page">' + ic('<path d="M5.5 21V4M5.5 4.5c4.5-2.2 7.5 2.2 13 0v9.5c-5.5 2.2-8.5-2.2-13 0"/>') + "<span>" + T("Calendar", "التقويم") + "</span></a>" +
      '<a href="' + base + '#profile">' + ic('<circle cx="12" cy="8.5" r="3.75"/><path d="M4.75 20.5c1.3-3.7 4.1-5.6 7.25-5.6s5.95 1.9 7.25 5.6"/>') + "<span>" + T("Profile", "الملف") + "</span></a>";
    document.body.appendChild(nav); document.documentElement.classList.add("member");
    break; } } }catch(e){}

  // Add to my calendar: one .ics file made in the browser. Share: the phone's share sheet, or WhatsApp where there is none.
  var pad = function(n){ return (n < 10 ? "0" : "") + n; };
  function ics(b){
    var day = b.getAttribute("data-day"), end = b.getAttribute("data-end") || day, t = b.getAttribute("data-t"), tz = +b.getAttribute("data-tz") || 3, name = b.getAttribute("data-n"), place = b.getAttribute("data-p") || "", url = b.getAttribute("data-u") || location.href;
    // A UID of its own for each entry, so two sessions on one day do not replace each other in a calendar app; lines folded at 75 bytes (RFC 5545).
    var uid = function(v){ var h = 5381; for(var i = 0; i < v.length; i++) h = ((h << 5) + h + v.charCodeAt(i)) >>> 0; return h.toString(36); };
    var bytes = function(ch){ var c = ch.codePointAt(0); return c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4; };
    var fold = function(line){ if(line.indexOf("\r\n") > -1) return line.split("\r\n").map(fold).join("\r\n"); var out = "", n = 0; Array.from(line).forEach(function(ch){ var w = bytes(ch); if(n + w > 74){ out += "\r\n "; n = 1; } out += ch; n += w; }); return out; };
    var txt = function(s){ return String(s).replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n"); }, compact = function(d){ return d.replace(/-/g, ""); }, when;
    if(t && end === day){ var s = new Date(Date.parse(day + "T" + t + ":00Z") - tz * 3600e3), e = new Date(+s + 3600e3), f = function(d){ return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + "T" + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + "00Z"; }; when = "DTSTART:" + f(s) + "\r\nDTEND:" + f(e); }
    else when = "DTSTART;VALUE=DATE:" + compact(day) + "\r\nDTEND;VALUE=DATE:" + compact(new Date(Date.parse(end + "T00:00:00Z") + 864e5).toISOString().slice(0, 10));
    var body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Arabian Method//Gulf sports calendar//EN", "BEGIN:VEVENT", "UID:" + uid(name + "|" + day + "|" + (t || "") + "|" + place) + "-" + day + "@arabianmethod.com", "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z", when, "SUMMARY:" + txt(name), "LOCATION:" + txt(place), "DESCRIPTION:" + txt(T("Check the time and place with the organizer before you go. ", "تأكد من الوقت والمكان مع المنظم قبل أن تذهب. ") + url), "URL:" + url, "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([body], { type: "text/calendar;charset=utf-8" })); a.download = ((b.getAttribute("data-f") || "event") === "training" ? (String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "training") : (b.getAttribute("data-f") || "event")) + ".ics"; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  function share(b, ev){
    var name = b.getAttribute("data-n"), url = b.getAttribute("data-u") || location.href, text = b.getAttribute("data-x") || name;
    if(navigator.share){ if(ev) ev.preventDefault(); navigator.share({ title: name, text: text, url: url }).catch(function(){}); return; }
    if(b.tagName !== "A"){ window.open("https://wa.me/?text=" + encodeURIComponent(text + "\n" + url), "_blank", "noopener"); }
  }
  document.addEventListener("click", function(ev){
    var b = ev.target.closest("[data-ics],[data-share]"); if(!b) return;
    if(b.hasAttribute("data-ics")) ics(b); else share(b, ev);
  });

  // The suggestion form: one row added to the review list. It asks for no contact details.
  var sf = document.getElementById("sugform");
  if(sf) sf.addEventListener("submit", function(ev){
    ev.preventDefault();
    var f = sf.elements, msg = document.getElementById("sugmsg"), say = function(t, okay){ msg.textContent = t; msg.className = "sugmsg " + (okay ? "ok" : "bad"); };
    var v = function(n){ return (f[n].value || "").trim(); }, link = v("link");
    if(v("website")) { say(T("Thank you. We will check it.", "شكرا لك. سنتحقق منه."), true); return; }
    if(v("name").length < 2){ say(T("Please write the name of the event or the group.", "اكتب اسم الفعالية أو المجموعة."), false); f.name.focus(); return; }
    if(!/^https:\/\/\S+\.\S+/.test(link)){ say(T("Please add a link that starts with https://, so we can check it.", "أضف رابطا يبدأ بـ https:// حتى نتحقق منه."), false); f.link.focus(); return; }
    var row = { kind: v("kind"), name: v("name"), link: link, lang: ar ? "ar" : "en" };
    ["country", "city", "when_text", "place", "note"].forEach(function(k){ if(v(k)) row[k] = v(k); });
    var btn = sf.querySelector("button[type=submit]"); btn.disabled = true;
    fetch(sf.getAttribute("data-url") + "/rest/v1/calendar_suggestions", { method: "POST", headers: { apikey: sf.getAttribute("data-key"), Authorization: "Bearer " + sf.getAttribute("data-key"), "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(row) })
      .then(function(r){ if(!r.ok) throw new Error(String(r.status)); sf.reset(); say(T("Thank you. We check each suggestion on its own page before it appears on the calendar.", "شكرا لك. نتحقق من كل اقتراح في صفحته قبل أن يظهر في التقويم."), true); })
      .catch(function(){ say(T("That did not go through. Please try again in a while, or write to contact@arabianmethod.com.", "لم يصل الاقتراح. حاول مرة أخرى بعد قليل، أو اكتب إلى contact@arabianmethod.com."), false); })
      .then(function(){ btn.disabled = false; });
  });
  // Changing the language keeps the chosen filters.
  document.querySelectorAll(".tnav .lang").forEach(function(a){ a.addEventListener("click", function(){ a.href = a.getAttribute("href").split("?")[0] + location.search; }); });

  var el = document.getElementById("cal-data"); if(!el) return;
  var D = JSON.parse(el.textContent);
  var MON = ar ? ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"] : ["January","February","March","April","May","June","July","August","September","October","November","December"];
  var DOW = ar ? ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"] : ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  var N = function(s){ return ar ? String(s).replace(/[0-9]/g, function(x){ return "٠١٢٣٤٥٦٧٨٩"[x]; }) : String(s); };
  var iso = function(t){ return new Date(t).toISOString().slice(0, 10); }, ms = function(d){ return Date.parse(d + "T00:00:00Z"); }, DAY = 864e5;
  var today = iso(Date.now() + 3 * 3600e3), lastTraining = iso(ms(today) + 28 * DAY);
  var lastEvent = D.items.reduce(function(m, x){ return x.k === "e" && (x.end || x.day) > m ? (x.end || x.day) : m; }, today);
  var esc = function(s){ return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); };
  var $ = function(id){ return document.getElementById(id); };
  var q = new URLSearchParams(location.search);
  var S = { kind: /^[etg]$/.test(q.get("show") || "") ? q.get("show") : "e", c: D.country[q.get("country")] ? q.get("country") : "", city: q.get("city") || "", sport: D.sport[q.get("sport")] ? q.get("sport") : "", women: q.get("women") === "1", q: q.get("q") || "", when: /^(today|weekend|30)$/.test(q.get("when") || "") ? q.get("when") : "", day: "", n: 7, m: today.slice(0, 7), mv: false };
  if(location.hash === "#groups") S.kind = "g";
  // In the last days of a month the page opens on the next one, where the coming days are.
  if(new Date(ms(today) + 5 * DAY).getUTCMonth() !== new Date(ms(today)).getUTCMonth()) S.m = iso(ms(today) + 5 * DAY).slice(0, 7);
  var OPEN = S.m;
  var norm = function(v){ return String(v).toLowerCase().replace(/[\u064B-\u0652]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[٠-٩]/g, function(c){ return "٠١٢٣٤٥٦٧٨٩".indexOf(c); }); };
  // Filters that hold for every kind of entry.
  function ok(x){ return (!S.c || x.c === S.c) && (!S.city || x.cy === S.city) && (!S.sport || x.s === S.sport) && (!S.women || x.wo); }
  function on(x, d){
    if(d < today) return false;
    if(x.k === "e") return d >= x.day && d <= (x.end || x.day);
    if(d > lastTraining || x.x.indexOf(d) > -1) return false;
    if(x.day) return x.day === d;
    return new Date(ms(d)).getUTCDay() === x.w && (!x.f || d >= x.f) && (!x.u || d <= x.u);
  }
  function at(d){ return D.items.filter(function(x){ return ok(x) && on(x, d); }).sort(function(a, b){ return (a.t || "99") < (b.t || "99") ? -1 : (a.t || "99") > (b.t || "99") ? 1 : 0; }); }
  function long(d){ var p = d.split("-"); return DOW[new Date(ms(d)).getUTCDay()] + " " + N(+p[2]) + " " + MON[p[1] - 1] + (p[0] !== today.slice(0, 4) ? " " + N(p[0]) : ""); }
  function time(t){ var h = +t.slice(0, 2), m = t.slice(3); return N((h % 12 || 12) + ":" + m) + (ar ? (h < 12 ? " صباحا" : " مساء") : (h < 12 ? " AM" : " PM")); }
  function range(x){ var a = x.day.split("-"), b = x.end.split("-"); return a[1] === b[1] ? T(+a[2] + " to " + +b[2] + " " + MON[a[1] - 1], "من " + N(+a[2]) + " إلى " + N(+b[2]) + " " + MON[a[1] - 1]) : T(+a[2] + " " + MON[a[1] - 1] + " to " + +b[2] + " " + MON[b[1] - 1], "من " + N(+a[2]) + " " + MON[a[1] - 1] + " إلى " + N(+b[2]) + " " + MON[b[1] - 1]); }
  // The window of the time chips: today, the coming Friday to Sunday, or 30 days.
  function win(){
    if(S.when === "today") return [today, today];
    if(S.when === "30") return [today, iso(ms(today) + 30 * DAY)];
    if(S.when === "weekend"){ var w = new Date(ms(today)).getUTCDay(); if(w === 0) return [today, today]; var fri = w >= 5 ? ms(today) : ms(today) + (5 - w) * DAY, sun = ms(today) + ((7 - w) % 7) * DAY; return [iso(fri), iso(sun)]; }
    return null;
  }
  var absUrl = function(p){ return location.origin + p; };
  function acts(x, d){ // Add to my calendar and Share for one entry on one day
    var day = x.k === "e" ? x.day : d; if(!day) return "";
    var place = (x.p ? x.p + (ar ? "، " : ", ") : "") + D.country[x.c], url = x.ep ? absUrl(x.ep) : absUrl(location.pathname + "?show=t&country=" + encodeURIComponent(x.c));
    var a = ' data-n="' + esc(x.nt) + '" data-u="' + esc(url) + '"';
    return '<button type="button" class="lk" data-ics' + a + ' data-day="' + day + '" data-end="' + (x.k === "e" && x.end ? x.end : "") + '" data-t="' + x.t + '" data-tz="' + x.tz + '" data-p="' + place + '" data-f="' + (x.ep ? x.ep.split("/").slice(-2)[0] : "training") + '">' + T("Add to my calendar", "أضف إلى تقويمي") + '</button><button type="button" class="lk" data-share' + a + ' data-x="' + esc(x.nt + (ar ? "، " : ", ") + long(day) + (x.t ? " " + time(x.t) : "")) + '">' + T("Share", "شارك") + "</button>";
  }
  function item(x, d){
    var e = x.k === "e", sep = ar ? "، " : ", ", place = (x.p ? x.p + sep : "") + D.country[x.c], det = [x.d, x.end ? range(x) : ""].filter(Boolean).join(sep);
    var lbl = e ? (x.lt === "register" ? T("Register", "سجل") : T("Event page", "صفحة الفعالية")) : T("How to join", "كيف تنضم");
    return '<article class="it"><div class="tm' + (x.t ? "" : " no") + '">' + (x.t ? time(x.t) : e ? T("Time to be announced", "يُعلن الوقت لاحقا") : T("Ask the group", "اسأل المجموعة")) + '</div><div><div class="tg"><span class="tag ' + x.k + '">' + (e ? T("Event", "فعالية") : T("Training", "تدريب")) + "</span><span>" + D.sport[x.s] + "</span>" + (x.wo ? "<span>" + T("Women only", "للسيدات فقط") + "</span>" : "") + (x.fr ? "<span>" + T("Free", "مجاني") + "</span>" : "") + "</div><h4>" + (x.ep ? '<a href="' + x.ep + '">' + x.n + "</a>" : x.n) + "</h4>" + (det ? '<div class="dt">' + det + "</div>" : "") +
      '<div class="pl">' + (x.m ? '<a href="' + esc(x.m) + '" target="_blank" rel="noopener nofollow">' + place + "</a>" : place) + '</div><div class="lks">' + acts(x, d) + "</div></div>" +
      '<div class="ac">' + (x.so ? '<span class="so">' + T("Sold out", "نفدت التذاكر") + "</span>" : "") + (x.l ? '<a class="go' + (e && x.lt === "register" && !x.so ? " r" : "") + '" href="' + esc(x.l) + '" target="_blank" rel="noopener nofollow" data-k="' + x.k + '">' + lbl + "</a>" : "") + (x.tp ? '<a class="tp" href="' + x.tp + '">' + T("Training plan", "خطة تدريب") + "</a>" : "") + "</div></article>";
  }
  function group(d, list){ return '<div class="dayg"><h3>' + (d === today ? T("Today, ", "اليوم، ") : "") + long(d) + "</h3>" + list.map(function(x){ return item(x, d); }).join("") + "</div>"; }
  function month(){
    var y = +S.m.slice(0, 4), m = +S.m.slice(5) - 1, first = Date.UTC(y, m, 1), len = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), h = "";
    for(var i = 0; i < 7; i++) h += '<div class="dow">' + (ar ? DOW[i].replace("ال", "") : DOW[i].slice(0, 3)) + "</div>";
    for(i = 0; i < new Date(first).getUTCDay(); i++) h += "<span></span>";
    for(i = 0; i < len; i++){
      var d = iso(first + i * DAY), a = at(d), e = a.filter(function(x){ return x.k === "e"; }).length, t = a.length - e;
      h += '<button type="button" data-d="' + d + '" class="' + (a.length ? "has" : "") + (d === today ? " today" : "") + '"' + (a.length ? "" : " disabled") + ' aria-pressed="' + (S.day === d) + '" aria-label="' + long(d) + (e ? T(", events: ", "، فعاليات: ") + N(e) : "") + (t ? T(", training: ", "، تدريبات: ") + N(t) : "") + '"><span>' + N(i + 1) + '</span><span class="dots">' + (e ? '<i class="e"></i>' : "") + (t ? '<i class="t"></i>' : "") + "</span></button>";
    }
    var arrow = function(p){ return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + p + '"/></svg>'; };
    $("month").innerHTML = '<div class="mhead"><h2>' + MON[m] + " " + N(y) + '</h2><div><button type="button" data-go="-1" aria-label="' + T("Previous month", "الشهر السابق") + '"' + (S.m <= today.slice(0, 7) ? " disabled" : "") + ">" + arrow("M15 5l-7 7 7 7") + '</button><button type="button" data-go="1" aria-label="' + T("Next month", "الشهر التالي") + '"' + (S.m >= lastEvent.slice(0, 7) ? " disabled" : "") + ">" + arrow("M9 5l7 7-7 7") + '</button></div></div><div class="grid">' + h + '</div><p class="key"><i class="mk e"></i>' + T("Event", "فعالية") + ' <i class="mk t"></i>' + T("Training", "تدريب") + "</p>";
  }
  // Events as short rows, so every race of the period is in view. Tapping the name opens that day with all its details.
  function row(x){
    var p = x.day.split("-"), place = (x.ct ? x.ct + (ar ? "، " : ", ") : "") + D.country[x.c], sub = [x.end ? range(x) : "", x.t ? time(x.t) : ""].filter(Boolean).join(ar ? "، " : ", "), reg = x.lt === "register" && !x.so;
    return '<article class="ev"><button type="button" class="evd" data-d="' + (x.day < today ? today : x.day) + '" data-top><span class="dt2"><b>' + N(+p[2]) + "</b><span>" + (ar ? DOW[new Date(ms(x.day)).getUTCDay()].replace("ال", "") : DOW[new Date(ms(x.day)).getUTCDay()].slice(0, 3)) + '</span></span><span class="evt"><span class="evn">' + x.n + '</span><span class="evp">' + place + (sub ? "<br>" + sub : "") + "</span></span></button>" +
      '<div class="eva">' + (x.so ? '<span class="so">' + T("Sold out", "نفدت التذاكر") + "</span>" : "") + (x.l ? '<a class="go' + (reg ? " r" : "") + '" href="' + esc(x.l) + '" target="_blank" rel="noopener nofollow" data-k="e">' + (x.lt === "register" ? T("Register", "سجل") : T("Event page", "صفحة الفعالية")) + "</a>" : "") + "</div></article>";
  }
  var byDay = function(a, b){ return a.day + (a.t || "99") < b.day + (b.t || "99") ? -1 : 1; };
  function rows(list){ // a small month title wherever the month changes
    var m = "", h = ""; list.forEach(function(x){ var k = x.day.slice(0, 7); if(k !== m){ m = k; h += '<h3 class="mt">' + MON[+k.slice(5) - 1] + " " + N(k.slice(0, 4)) + "</h3>"; } h += row(x); }); return h;
  }
  var events = function(){ return D.items.filter(function(x){ return x.k === "e" && (x.end || x.day) >= today && ok(x); }).sort(byDay); };
  var mname = function(k){ return MON[+k.slice(5) - 1] + " " + N(k.slice(0, 4)); };
  function days(from, to, n){ // training day by day
    var h = "", shown = 0, more = false, count = 0;
    for(var t = ms(from); t <= Math.min(ms(to), ms(lastTraining)); t += DAY){
      var d = iso(t), a = at(d).filter(function(x){ return x.k === "t"; });
      if(!a.length) continue;
      if(shown >= n){ more = true; break; }
      shown++; count += a.length; h += group(d, a);
    }
    return { h: h, more: more, count: count };
  }
  function find(){
    var words = norm(S.q).split(/\s+/).filter(Boolean), hit = function(x){ var hay = norm(x.a + " " + D.country[x.c] + " " + D.sport[x.s]); return words.every(function(w){ return hay.indexOf(w) > -1; }); };
    var e = events().filter(hit), t = D.items.filter(function(x){ return x.k === "t" && ok(x) && hit(x) && (!x.day || x.day >= today); });
    return rows(e) + (t.length ? '<h3 class="mt">' + T("Group training", "تدريبات جماعية") + "</h3>" + t.map(function(x){ return '<p class="wd">' + (x.day ? long(x.day) : T("Every ", "كل ") + DOW[x.w].replace(/^ال/, "")) + "</p>" + item(x, x.day); }).join("") : "");
  }
  var NONE = function(){ return '<p class="none">' + T("Nothing matches this choice yet. Try another day, all countries or all sports.", "لا يوجد ما يطابق هذا الاختيار بعد. جرب يوما آخر أو كل الدول أو كل الرياضات.") + "</p>"; };
  var whenName = function(){ return S.when === "today" ? T("today", "اليوم") : S.when === "weekend" ? T("this weekend", "نهاية هذا الأسبوع") : T("in the next 30 days", "في الثلاثين يوما القادمة"); };
  function list(){
    var h = "", head, back = "", w = win();
    if(S.day){ head = T("On this day", "في هذا اليوم"); h = group(S.day, at(S.day)); back = '<button type="button" class="plain" data-clear>' + T("Back to the list", "العودة إلى القائمة") + "</button>"; }
    else if(norm(S.q).trim().length > 1){ head = T("Results", "النتائج"); h = find() || '<p class="none">' + T("Nothing found. Try another name or a city.", "لا توجد نتائج. جرب اسما آخر أو مدينة.") + "</p>"; back = '<button type="button" class="plain" data-clearq>' + T("Clear the search", "امسح البحث") + "</button>"; }
    else if(S.kind === "t"){
      var r = w ? days(w[0], w[1], 99) : days(today, lastTraining, S.n);
      head = (w ? T("Group training ", "التدريبات الجماعية ") + whenName() : T("Group training, coming days", "التدريبات الجماعية في الأيام القادمة")) + ' <span class="ct">' + N(r.count) + "</span>";
      h = r.h || NONE();
      if(r.more) h += '<button type="button" class="plain full" data-more>' + T("Show more days", "اعرض أياما أخرى") + "</button>";
      h += '<button type="button" class="plain full alt" data-kind="g">' + T("See every group, with or without a time", "اعرض كل المجموعات، بوقت أو من دونه") + '</button><p class="cta2"><a class="plainlink" href="' + (ar ? "/ar" : "") + '/calendar/add/">' + T("Add your group's training", "أضف تدريب مجموعتك") + "</a></p>";
    }
    else {
      var all = events(), now, next = null;
      if(w){ now = all.filter(function(x){ return x.day <= w[1] && (x.end || x.day) >= w[0]; }); head = T("Events ", "فعاليات ") + whenName() + ' <span class="ct">' + N(now.length) + "</span>"; h = (S.when === "30" ? rows(now) : now.map(row).join("")) || NONE(); }
      else {
        var from = S.m === OPEN ? today : S.m + "-01"; now = all.filter(function(x){ return (x.end || x.day) >= from && x.day.slice(0, 7) <= S.m; }); next = all.filter(function(x){ return x.day.slice(0, 7) > S.m; })[0];
        head = T("Events in ", "فعاليات ") + mname(S.m) + ' <span class="ct">' + N(now.length) + "</span>";
        h = now.map(row).join("") || '<p class="none">' + T("No events in this month match your choice.", "لا توجد فعاليات في هذا الشهر تطابق اختيارك.") + "</p>";
        if(next) h += '<button type="button" class="plain full" data-m="' + next.day.slice(0, 7) + '">' + T("Show events in ", "اعرض فعاليات ") + mname(next.day.slice(0, 7)) + "</button>";
      }
    }
    $("list").innerHTML = '<div class="lhead"><h2>' + head + "</h2>" + back + "</div>" + h;
  }
  // The Groups tab: the cards are in the page, and the filters show or hide them.
  function groups(){
    var words = norm(S.q).trim().length > 1 ? norm(S.q).split(/\s+/).filter(Boolean) : [], n = 0;
    document.querySelectorAll("#groups .gc").forEach(function(li){
      var hay = norm(li.getAttribute("data-a")), show = (!S.c || li.getAttribute("data-c") === S.c) && (!S.city || li.getAttribute("data-cy") === S.city) && (!S.sport || li.getAttribute("data-s") === S.sport) && (!S.women || li.getAttribute("data-wo") === "1") && words.every(function(w){ return hay.indexOf(w) > -1; });
      li.hidden = !show; if(show) n++;
    });
    document.querySelectorAll("#groups .gcountry").forEach(function(g){ g.hidden = !g.querySelector(".gc:not([hidden])"); });
    $("gcount").textContent = N(n); $("gnone").hidden = n > 0;
  }
  function cityList(){
    var sel = $("city"), opts = [], seen = {};
    Object.keys(D.cities).forEach(function(c){ if(S.c && c !== S.c) return; Object.keys(D.cities[c]).forEach(function(k){ if(!seen[k]){ seen[k] = 1; opts.push([k, D.cities[c][k]]); } }); });
    opts.sort(function(a, b){ return a[1].localeCompare(b[1], ar ? "ar" : "en"); });
    if(S.city && !seen[S.city]) S.city = "";
    sel.innerHTML = '<option value="">' + T("All cities", "كل المدن") + "</option>" + opts.map(function(o){ return '<option value="' + esc(o[0]) + '">' + o[1] + "</option>"; }).join("");
    sel.value = S.city;
  }
  function press(sel, attr, v){ document.querySelectorAll(sel).forEach(function(b){ b.setAttribute("aria-pressed", String(b.getAttribute(attr) === v)); }); }
  function draw(){
    press(".kinds button", "data-kind", S.kind); press(".chips button", "data-c", S.c); press(".when [data-when]", "data-when", S.when);
    cityList(); $("sport").value = S.sport; $("women").checked = S.women; if($("q").value !== S.q) $("q").value = S.q;
    var g = S.kind === "g", cal = document.querySelector(".cal");
    cal.hidden = g; $("groups").hidden = !g; document.querySelector(".when").hidden = g;
    cal.classList.toggle("showm", S.mv); document.querySelector("[data-mv]").setAttribute("aria-expanded", String(S.mv));
    if(g) groups(); else { month(); list(); }
    var p = new URLSearchParams(location.search); [["show", S.kind === "e" ? "" : S.kind], ["country", S.c], ["city", S.city], ["sport", S.sport], ["women", S.women ? "1" : ""], ["when", S.when], ["q", S.q.trim()]].forEach(function(k){ if(k[1]) p.set(k[0], k[1]); else p.delete(k[0]); });
    try { history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p : "") + (location.hash === "#groups" ? "" : location.hash)); } catch(e){}
  }
  function reset(){ S.day = ""; S.n = 7; }
  function top(){ var l = S.kind === "g" ? $("groups") : $("list"); if(l.getBoundingClientRect().top < 0 || window.innerWidth < 900) l.scrollIntoView({ block: "start" }); }
  document.addEventListener("click", function(ev){
    var b = ev.target.closest("button"); if(!b) return;
    if(b.hasAttribute("data-kind")){ S.kind = b.getAttribute("data-kind"); S.q = ""; reset(); draw(); if(b.closest("#list")) top(); }
    else if(b.hasAttribute("data-c")){ S.c = b.getAttribute("data-c"); S.city = ""; reset(); draw(); }
    else if(b.hasAttribute("data-when")){ var w = b.getAttribute("data-when"); S.when = S.when === w ? "" : w; S.q = ""; reset(); draw(); }
    else if(b.hasAttribute("data-mv")){ S.mv = !S.mv; draw(); }
    else if(b.hasAttribute("data-d")){ var d = b.getAttribute("data-d"); S.day = S.day === d ? "" : d; S.n = 7; S.m = S.day ? d.slice(0, 7) : S.m; month(); list(); var f = document.querySelector('.grid [data-d="' + d + '"]'); if(f) f.focus({ preventScroll: true }); if(S.day && (window.innerWidth < 900 || b.hasAttribute("data-top"))) top(); }
    else if(b.hasAttribute("data-go")){ var g = +b.getAttribute("data-go"); S.m = iso(Date.UTC(+S.m.slice(0, 4), +S.m.slice(5) - 1 + g, 1)).slice(0, 7); S.day = ""; S.q = ""; S.when = ""; draw(); var n = document.querySelector('[data-go="' + g + '"]'); if(n && !n.disabled) n.focus({ preventScroll: true }); }
    else if(b.hasAttribute("data-m")){ S.m = b.getAttribute("data-m"); reset(); draw(); top(); }
    else if(b.hasAttribute("data-clearq")){ S.q = ""; draw(); $("q").focus(); }
    else if(b.hasAttribute("data-clear")){ S.day = ""; month(); list(); }
    else if(b.hasAttribute("data-more")){ S.n += 7; list(); }
  });
  $("sport").addEventListener("change", function(){ S.sport = this.value; reset(); draw(); });
  $("city").addEventListener("change", function(){ S.city = this.value; reset(); draw(); });
  $("women").addEventListener("change", function(){ S.women = this.checked; reset(); draw(); });
  $("q").addEventListener("input", function(){ S.q = this.value; reset(); draw(); });
  draw();
  // Sessions that groups sent and that were approved today: the page is built once a night, so they are read here at once.
  if(sf) fetch(sf.getAttribute("data-url") + "/rest/v1/calendar_items?kind=eq.training&item_key=like.sub-*&select=name,name_ar,sport,details,details_ar,country,city,city_ar,venue,venue_ar,day,weekday,start_time,valid_from,valid_until,skip_days,map_url,link_url,link_type,women_only,free", { headers: { apikey: sf.getAttribute("data-key") } })
    .then(function(r){ if(!r.ok) throw 0; return r.json(); }).then(function(list){
      var old = D.items.filter(function(x){ return x.sub; }).length; if(!list.length && !old) return;
      var nm = function(en, a){ return !ar ? esc(en) : a ? a.split(/([A-Za-z][A-Za-z0-9.']*)/).map(function(p, i){ return i % 2 ? '<bdi dir="ltr">' + esc(p) + "</bdi>" : esc(N(p)); }).join("") : '<bdi dir="ltr">' + esc(en) + "</bdi>"; };
      D.items = D.items.filter(function(x){ return !x.sub; }).concat(list.map(function(x){
        var city = (ar ? x.city_ar || x.city : x.city) || "", place = [ar ? x.venue_ar || x.venue : x.venue, city].filter(Boolean);
        if(x.city){ D.cities[x.country] = D.cities[x.country] || {}; if(!D.cities[x.country][x.city]) D.cities[x.country][x.city] = city; }
        return { k: "t", sub: 1, n: nm(x.name, x.name_ar), nt: ar ? N(x.name_ar || x.name) : x.name, s: x.sport, d: ar ? nm(x.details || "", x.details_ar) : esc(x.details || ""), c: x.country, p: esc(ar ? N(place.join("، ")) : place.join(", ")), m: x.map_url || (x.venue ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([x.venue, x.city, x.country].filter(Boolean).join(", ")) : ""),
          day: x.day, end: null, w: x.weekday, t: (x.start_time || "").slice(0, 5), f: x.valid_from, u: x.valid_until, x: x.skip_days || [], l: x.link_url || "", lt: x.link_type, so: false, wo: !!x.women_only, cy: x.city || "", ct: esc(city), a: [x.name, x.name_ar, x.city, x.city_ar, x.venue, x.venue_ar, x.country].filter(Boolean).join(" "), fr: x.free === true, tz: /Emirates|Oman/.test(x.country) ? 4 : 3, ep: "", tp: "" };
      }));
      draw();
    }).catch(function(){});
})();
