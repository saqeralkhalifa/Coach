/* Gulf sports calendar: draws the month and the list from the JSON in the page. It stores nothing; the choices are kept in the address so a filtered view can be shared. */
(function(){
  // A member who comes from the app sees My week in place of Start free, so the way back is in the bar (30 December 2026).
  try{ for(var li = 0; li < localStorage.length; li++){ var lk = localStorage.key(li); if(/^sb-.*-auth-token$/.test(lk) && /access_token/.test(localStorage.getItem(lk) || "")){ var st = document.querySelector(".tnav .start"), isAr = document.documentElement.lang === "ar"; if(st){ st.textContent = isAr ? "أسبوعي" : "My week"; st.href = "/?lang=" + (isAr ? "ar" : "en") + "#week"; } break; } } }catch(e){}
  var el = document.getElementById("cal-data"); if(!el) return;
  var D = JSON.parse(el.textContent), ar = document.documentElement.lang === "ar";
  var MON = ar ? ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"] : ["January","February","March","April","May","June","July","August","September","October","November","December"];
  var DOW = ar ? ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"] : ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  var T = function(e, a){ return ar ? a : e; };
  var N = function(s){ return ar ? String(s).replace(/[0-9]/g, function(x){ return "٠١٢٣٤٥٦٧٨٩"[x]; }) : String(s); };
  var iso = function(t){ return new Date(t).toISOString().slice(0, 10); }, ms = function(d){ return Date.parse(d + "T00:00:00Z"); }, DAY = 864e5;
  var today = iso(Date.now() + 3 * 3600e3), lastTraining = iso(ms(today) + 28 * DAY);
  var lastEvent = D.items.reduce(function(m, x){ return x.k === "e" && (x.end || x.day) > m ? (x.end || x.day) : m; }, today);
  var esc = function(s){ return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); };
  var q = new URLSearchParams(location.search);
  var S = { kind: /^[et]$/.test(q.get("show") || "") ? q.get("show") : "", c: D.country[q.get("country")] ? q.get("country") : "", sport: D.sport[q.get("sport")] ? q.get("sport") : "", women: q.get("women") === "1", q: q.get("q") || "", day: "", n: 7, m: today.slice(0, 7) };
  // In the last days of a month the page opens on the next one, where the coming days are.
  if(new Date(ms(today) + 5 * DAY).getUTCMonth() !== new Date(ms(today)).getUTCMonth()) S.m = iso(ms(today) + 5 * DAY).slice(0, 7);
  var OPEN = S.m;
  var norm = function(v){ return String(v).toLowerCase().replace(/[\u064B-\u0652]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[٠-٩]/g, function(c){ return "٠١٢٣٤٥٦٧٨٩".indexOf(c); }); };
  function ok(x){ return (!S.kind || x.k === S.kind) && (!S.c || x.c === S.c) && (!S.sport || x.s === S.sport) && (!S.women || x.wo); }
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
  function item(x){
    var e = x.k === "e", sep = ar ? "، " : ", ", place = (x.p ? x.p + sep : "") + D.country[x.c], det = [x.d, x.end ? range(x) : ""].filter(Boolean).join(sep);
    var lbl = e ? (x.lt === "register" ? T("Register", "سجل") : T("Event page", "صفحة الفعالية")) : T("How to join", "كيف تنضم");
    return '<article class="it"><div class="tm' + (x.t ? "" : " no") + '">' + (x.t ? time(x.t) : e ? T("Time to be announced", "يُعلن الوقت لاحقا") : T("Ask the group", "اسأل المجموعة")) + '</div><div><div class="tg"><span class="tag ' + x.k + '">' + (e ? T("Event", "فعالية") : T("Training", "تدريب")) + "</span><span>" + D.sport[x.s] + "</span>" + (x.wo ? "<span>" + T("Women only", "للسيدات فقط") + "</span>" : "") + (x.fr ? "<span>" + T("Free", "مجاني") + "</span>" : "") + "</div><h4>" + x.n + "</h4>" + (det ? '<div class="dt">' + det + "</div>" : "") +
      '<div class="pl">' + (x.m ? '<a href="' + esc(x.m) + '" target="_blank" rel="noopener nofollow">' + place + "</a>" : place) + "</div></div>" +
      '<div class="ac">' + (x.so ? '<span class="so">' + T("Sold out", "نفدت التذاكر") + "</span>" : "") + (x.l ? '<a class="go' + (e && x.lt === "register" && !x.so ? " r" : "") + '" href="' + esc(x.l) + '" target="_blank" rel="noopener nofollow" data-k="' + x.k + '">' + lbl + "</a>" : "") + (x.tp ? '<a class="tp" href="' + x.tp + '">' + T("Training plan", "خطة تدريب") + "</a>" : "") + "</div></article>";
  }
  function group(d, list){ return '<div class="dayg"><h3>' + (d === today ? T("Today, ", "اليوم، ") : "") + long(d) + "</h3>" + list.map(item).join("") + "</div>"; }
  function month(){
    var y = +S.m.slice(0, 4), m = +S.m.slice(5) - 1, first = Date.UTC(y, m, 1), len = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), h = "";
    for(var i = 0; i < 7; i++) h += '<div class="dow">' + (ar ? DOW[i].replace("ال", "") : DOW[i].slice(0, 3)) + "</div>";
    for(i = 0; i < new Date(first).getUTCDay(); i++) h += "<span></span>";
    for(i = 0; i < len; i++){
      var d = iso(first + i * DAY), a = at(d), e = a.filter(function(x){ return x.k === "e"; }).length, t = a.length - e;
      h += '<button type="button" data-d="' + d + '" class="' + (a.length ? "has" : "") + (d === today ? " today" : "") + '"' + (a.length ? "" : " disabled") + ' aria-pressed="' + (S.day === d) + '" aria-label="' + long(d) + (e ? T(", events: ", "، فعاليات: ") + N(e) : "") + (t ? T(", training: ", "، تدريبات: ") + N(t) : "") + '"><span>' + N(i + 1) + '</span><span class="dots">' + (e ? '<i class="e"></i>' : "") + (t ? '<i class="t"></i>' : "") + "</span></button>";
    }
    var arrow = function(p){ return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + p + '"/></svg>'; };
    document.getElementById("month").innerHTML = '<div class="mhead"><h2>' + MON[m] + " " + N(y) + '</h2><div><button type="button" data-go="-1" aria-label="' + T("Previous month", "الشهر السابق") + '"' + (S.m <= today.slice(0, 7) ? " disabled" : "") + ">" + arrow("M15 5l-7 7 7 7") + '</button><button type="button" data-go="1" aria-label="' + T("Next month", "الشهر التالي") + '"' + (S.m >= lastEvent.slice(0, 7) ? " disabled" : "") + ">" + arrow("M9 5l7 7-7 7") + '</button></div></div><div class="grid">' + h + "</div>";
  }
  // Events as short rows, one month at a time, so every race of the month is in view. Tapping the name opens that day with all its details.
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
  function days(kind, n){ // the running list by day; kind "" shows both
    var h = "", shown = 0, more = false;
    for(var t = ms(today); t <= ms(lastTraining); t += DAY){
      var d = iso(t), a = at(d).filter(function(x){ return x.k === kind; });
      if(!a.length) continue;
      if(shown >= n){ more = true; break; }
      shown++; h += group(d, a);
    }
    return { h: h, more: more };
  }
  function find(){
    var words = norm(S.q).split(/\s+/).filter(Boolean), hit = function(x){ var hay = norm(x.a + " " + D.country[x.c] + " " + D.sport[x.s]); return words.every(function(w){ return hay.indexOf(w) > -1; }); };
    var e = events().filter(hit), t = D.items.filter(function(x){ return x.k === "t" && ok(x) && hit(x) && (!x.day || x.day >= today); });
    return rows(e) + (t.length ? '<h3 class="mt">' + T("Group training", "تدريبات جماعية") + "</h3>" + t.map(function(x){ return '<p class="wd">' + (x.day ? long(x.day) : T("Every ", "كل ") + DOW[x.w]) + "</p>" + item(x); }).join("") : "");
  }
  function list(){
    var h = "", head, back = "";
    if(S.day){ head = T("On this day", "في هذا اليوم"); h = group(S.day, at(S.day)); back = '<button type="button" class="plain" data-clear>' + T("Back to the list", "العودة إلى القائمة") + "</button>"; }
    else if(norm(S.q).trim().length > 1){ head = T("Results", "النتائج"); h = find() || '<p class="none">' + T("Nothing found. Try another name or a city.", "لا توجد نتائج. جرب اسما آخر أو مدينة.") + "</p>"; back = '<button type="button" class="plain" data-clearq>' + T("Clear the search", "امسح البحث") + "</button>"; }
    else if(S.kind === "t"){
      head = T("Coming up", "القادم"); var r = days("t", S.n);
      h = r.h || '<p class="none">' + T("Nothing matches this choice yet. Try all countries or all sports.", "لا يوجد ما يطابق هذا الاختيار بعد. جرب كل الدول أو كل الرياضات.") + "</p>";
      if(r.more) h += '<button type="button" class="plain full" data-more>' + T("Show more days", "اعرض أياما أخرى") + "</button>";
    }
    else {
      var all = events(), from = S.m === OPEN ? today : S.m + "-01", now = all.filter(function(x){ return (x.end || x.day) >= from && x.day.slice(0, 7) <= S.m; }), next = all.filter(function(x){ return x.day.slice(0, 7) > S.m; })[0];
      head = T("Events in ", "فعاليات ") + mname(S.m) + ' <span class="ct">' + N(now.length) + "</span>";
      h = now.map(row).join("") || '<p class="none">' + T("No events in this month match your choice.", "لا توجد فعاليات في هذا الشهر تطابق اختيارك.") + "</p>";
      if(next) h += '<button type="button" class="plain full" data-m="' + next.day.slice(0, 7) + '">' + T("Show events in ", "اعرض فعاليات ") + mname(next.day.slice(0, 7)) + "</button>";
      if(!S.kind){
        var tr = days("t", 7), c = tr.h.split("<article").length - 1;
        if(c) h += '<details class="tr"' + (now.length ? "" : " open") + '><summary><i class="mk t"></i>' + T("Group training, coming days", "التدريبات الجماعية في الأيام القادمة") + ' <span class="ct">' + N(c) + "</span></summary>" + tr.h + (tr.more ? '<button type="button" class="plain full" data-kind="t">' + T("Show all training", "اعرض كل التدريبات") + "</button>" : "") + "</details>";
      }
    }
    document.getElementById("list").innerHTML = '<div class="lhead"><h2>' + head + "</h2>" + back + "</div>" + h;
  }
  function press(sel, attr, v){ document.querySelectorAll(sel).forEach(function(b){ b.setAttribute("aria-pressed", String(b.getAttribute(attr) === v)); }); }
  function draw(){
    press(".kinds button", "data-kind", S.kind); press(".chips button", "data-c", S.c);
    document.getElementById("sport").value = S.sport; document.getElementById("women").checked = S.women; if(document.getElementById("q").value !== S.q) document.getElementById("q").value = S.q;
    month(); list();
    var p = new URLSearchParams(location.search); [["show", S.kind], ["country", S.c], ["sport", S.sport], ["women", S.women ? "1" : ""], ["q", S.q.trim()]].forEach(function(k){ if(k[1]) p.set(k[0], k[1]); else p.delete(k[0]); });
    try { history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p : "") + location.hash); } catch(e){}
  }
  function reset(){ S.day = ""; S.n = 7; }
  function top(){ var l = document.getElementById("list"); if(l.getBoundingClientRect().top < 0 || window.innerWidth < 900) l.scrollIntoView({ block: "start" }); }
  document.addEventListener("click", function(ev){
    var b = ev.target.closest("button"); if(!b) return;
    if(b.hasAttribute("data-kind")){ S.kind = b.getAttribute("data-kind"); S.q = ""; reset(); draw(); if(b.closest("#list")) top(); }
    else if(b.hasAttribute("data-c")){ S.c = b.getAttribute("data-c"); reset(); draw(); }
    else if(b.hasAttribute("data-d")){ var d = b.getAttribute("data-d"); S.day = S.day === d ? "" : d; S.n = 7; S.m = S.day ? d.slice(0, 7) : S.m; month(); list(); var f = document.querySelector('.grid [data-d="' + d + '"]'); if(f) f.focus({ preventScroll: true }); if(S.day && (window.innerWidth < 900 || b.hasAttribute("data-top"))) top(); }
    else if(b.hasAttribute("data-go")){ var g = +b.getAttribute("data-go"); S.m = iso(Date.UTC(+S.m.slice(0, 4), +S.m.slice(5) - 1 + g, 1)).slice(0, 7); S.day = ""; S.q = ""; draw(); var n = document.querySelector('[data-go="' + g + '"]'); if(n && !n.disabled) n.focus({ preventScroll: true }); }
    else if(b.hasAttribute("data-m")){ S.m = b.getAttribute("data-m"); reset(); draw(); top(); }
    else if(b.hasAttribute("data-clearq")){ S.q = ""; draw(); document.getElementById("q").focus(); }
    else if(b.hasAttribute("data-clear")){ S.day = ""; month(); list(); }
    else if(b.hasAttribute("data-more")){ S.n += 7; list(); }
  });
  document.getElementById("sport").addEventListener("change", function(){ S.sport = this.value; reset(); draw(); });
  document.getElementById("women").addEventListener("change", function(){ S.women = this.checked; reset(); draw(); });
  document.getElementById("q").addEventListener("input", function(){ S.q = this.value; reset(); draw(); });
  // Changing the language keeps the chosen filters.
  document.querySelectorAll(".tnav .lang").forEach(function(a){ a.addEventListener("click", function(){ a.href = a.getAttribute("href").split("?")[0] + location.search; }); });
  draw();
})();
