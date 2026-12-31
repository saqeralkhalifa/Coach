/* Add your group's training: the session entries, the live preview, the checks and the sending. The draft stays in this browser tab only, until it is sent. */
(function(){
  var el = document.getElementById("add-data"), form = document.getElementById("addform"); if(!el || !form) return;
  var D = JSON.parse(el.textContent), ar = document.documentElement.lang === "ar", MAX = 8;
  var T = function(e, a){ return ar ? a : e; }, $ = function(id){ return document.getElementById(id); };
  var DOW = ar ? ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"] : ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  var MON = ar ? ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"] : ["January","February","March","April","May","June","July","August","September","October","November","December"];
  var N = function(s){ return ar ? String(s).replace(/(\d)\.(\d)/g, "$1٫$2").replace(/[0-9]/g, function(x){ return "٠١٢٣٤٥٦٧٨٩"[x]; }) : String(s); };
  var west = function(s){ return String(s).replace(/[٠-٩]/g, function(c){ return "٠١٢٣٤٥٦٧٨٩".indexOf(c); }).replace(/[٫,]/g, ".").trim(); };
  var esc = function(s){ return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); };
  var sep = ar ? "، " : ", ", f = form.elements, S = [], KEY = "am-add-" + (ar ? "ar" : "en"), tried = false;
  var blank = function(){ var l = S[S.length - 1]; return { sport: l ? l.sport : "run", type: "", repeat: "weekly", days: [], day: "", time: "", km: "", km_to: "", km_varies: false, level: "all", free: l ? l.free : "true", city: l ? l.city : "", city2: l ? l.city2 : "", venue: "", map: "", note: "" }; };
  var o = function(v, t, on){ return '<option value="' + esc(v) + '"' + (v === on ? " selected" : "") + ">" + esc(t) + "</option>"; };
  var OPT = ' <span class="op">' + T("optional", "اختياري") + "</span>";
  var field = function(i, k, label, html, forId){ return '<div class="fl" data-f="s' + i + "-" + k + '">' + (forId ? '<label for="' + forId + '">' + label + "</label>" : '<span class="lb">' + label + "</span>") + html + "</div>"; };
  function seg(i, k, list, v){ return '<div class="seg" role="radiogroup">' + list.map(function(x){ return '<label><input type="radio" name="s' + i + "-" + k + '" data-i="' + i + '" data-k="' + k + '" value="' + x[0] + '"' + (x[0] === v ? " checked" : "") + "><span>" + x[1] + "</span></label>"; }).join("") + "</div>"; }
  function one(s, i){
    var id = function(k){ return "s" + i + "k" + k; }, at = function(k){ return ' id="' + id(k) + '" data-i="' + i + '" data-k="' + k + '"'; };
    var inp = function(k, extra){ return "<input" + at(k) + ' value="' + esc(s[k]) + '" ' + (extra || "") + ">"; };
    var cities = D.cities[f.country.value] || [];
    return '<fieldset class="ss" data-s="' + i + '"><legend class="vh">' + T("Session ", "الحصة ") + N(i + 1) + '</legend><div class="ssh"><h3>' + T("Session ", "الحصة ") + N(i + 1) + "</h3>" + (S.length > 1 ? '<button type="button" class="lk" data-del="' + i + '" aria-label="' + T("Remove session ", "احذف الحصة ") + N(i + 1) + '">' + T("Remove", "احذف") + "</button>" : "") + "</div>" +
      '<div class="f2">' + field(i, "sport", T("Sport", "الرياضة"), "<select" + at("sport") + ">" + Object.keys(D.sport).map(function(k){ return o(k, D.sport[k], s.sport); }).join("") + "</select>", id("sport")) +
      field(i, "type", T("What training is it?", "ما نوع التدريب؟"), "<select" + at("type") + ">" + o("", T("Choose", "اختر"), s.type) + D.types[s.sport].map(function(x){ return o(x[0], x[1], s.type); }).join("") + "</select>", id("type")) + "</div>" +
      field(i, "repeat", T("When is it?", "متى؟"), seg(i, "repeat", [["weekly", T("Every week", "كل أسبوع")], ["once", T("One date", "تاريخ واحد")]], s.repeat)) +
      (s.repeat === "weekly" ? field(i, "days", T("On which days?", "في أي أيام؟"), '<div class="seg days" role="group">' + DOW.map(function(d, n){ return '<label><input type="checkbox" data-i="' + i + '" data-k="days" value="' + n + '"' + (s.days.indexOf(n) > -1 ? " checked" : "") + ' aria-label="' + d + '"><span aria-hidden="true">' + (ar ? d.replace(/^ال/, "") : d.slice(0, 3)) + "</span></label>"; }).join("") + "</div>") : "") +
      '<div class="f2">' + (s.repeat === "once" ? field(i, "day", T("Date", "التاريخ"), inp("day", 'type="date" min="' + D.today + '" max="' + (+D.today.slice(0, 4) + 1) + D.today.slice(4) + '"'), id("day")) : "") +
      field(i, "time", T("Start time, local", "وقت البدء بالتوقيت المحلي"), inp("time", 'type="time"'), id("time")) + (s.repeat === "once" ? "</div><div class=\"f2\">" : "") +
      field(i, "km", T("Distance", "المسافة"), '<div class="km">' + inp("km", 'type="text" inputmode="decimal" maxlength="6" placeholder="' + (s.sport === "swim" ? N("1.5") : s.sport === "ride" ? N(40) : N(5)) + '"' + (s.km_varies ? " disabled" : "")) + "<span>" + T("to", "إلى") + '</span><input' + at("km_to") + ' value="' + esc(s.km_to) + '" type="text" inputmode="decimal" maxlength="6" aria-label="' + T("Longest distance in km, optional", "أطول مسافة بالكيلومتر، اختياري") + '"' + (s.km_varies ? " disabled" : "") + "><span>" + T("km", "كم") + "</span></div>" +
        '<label class="ck"><input type="checkbox" data-i="' + i + '" data-k="km_varies"' + (s.km_varies ? " checked" : "") + "><span>" + T("The distance changes", "المسافة تتغير") + "</span></label>", id("km")) + "</div>" +
      '<div class="f2">' + field(i, "city", T("City", "المدينة"), cities.length ? "<select" + at("city") + ">" + o("", T("Choose", "اختر"), s.city) + cities.map(function(c){ return o(c[0], c[1], s.city); }).join("") + o("*", T("Another city", "مدينة أخرى"), s.city) + "</select>" + (s.city === "*" ? "<input" + at("city2") + ' value="' + esc(s.city2) + '" maxlength="60" dir="auto" aria-label="' + T("Name of the city", "اسم المدينة") + '" placeholder="' + T("Name of the city", "اسم المدينة") + '">' : "") : '<select disabled id="' + id("city") + '"><option>' + T("Choose the country first", "اختر الدولة أولا") + "</option></select>", id("city")) +
      field(i, "venue", T("Meeting place", "مكان اللقاء"), inp("venue", 'maxlength="120" dir="auto" placeholder="' + T("For example: the main gate of the park", "مثال: البوابة الرئيسية للحديقة") + '"'), id("venue")) + "</div>" +
      field(i, "map", T("Map link", "رابط الخريطة") + OPT, inp("map", 'type="url" inputmode="url" maxlength="400" dir="ltr" placeholder="https://maps.app.goo.gl/..."'), id("map")) +
      '<div class="f2">' + field(i, "level", T("Who is it for?", "لأي مستوى؟"), "<select" + at("level") + ">" + [["all", T("All levels", "كل المستويات")], ["beginner", T("Beginners", "المبتدئون")], ["intermediate", T("Intermediate", "المستوى المتوسط")], ["advanced", T("Advanced", "المستوى المتقدم")]].map(function(x){ return o(x[0], x[1], s.level); }).join("") + "</select>", id("level")) +
      field(i, "free", T("Is it free?", "هل هو مجاني؟"), seg(i, "free", [["true", T("Free", "مجاني")], ["false", T("There is a fee", "برسوم")]], s.free)) + "</div>" +
      field(i, "note", T("Anything people should know", "ما يحتاج المشاركون إلى معرفته") + OPT, inp("note", 'maxlength="160" dir="auto" placeholder="' + T("For example: bring a headlamp", "مثال: أحضر مصباح رأس") + '"'), id("note")) + "</fieldset>";
  }
  function draw(){ $("sess").innerHTML = S.map(one).join(""); $("addsess").hidden = S.length >= MAX; if(tried) marks(false); preview(); }
  var typeName = function(s){ var x = D.types[s.sport].filter(function(y){ return y[0] === s.type; })[0]; return x ? x[1] : ""; };
  var cityName = function(s){ if(s.city === "*") return s.city2; var x = (D.cities[f.country.value] || []).filter(function(c){ return c[0] === s.city; })[0]; return x ? x[1] : ""; };
  function time(t){ var h = +t.slice(0, 2); return N((h % 12 || 12) + ":" + t.slice(3, 5)) + (ar ? (h < 12 ? " صباحا" : " مساء") : (h < 12 ? " AM" : " PM")); }
  function when(s){ if(s.repeat === "weekly") return s.days.length ? T("Every ", "كل ") + s.days.slice().sort().map(function(d){ return DOW[d].replace(/^ال/, ""); }).join(ar ? " و" : ", ").replace(/, ([^,]*)$/, " and $1") : ""; if(!/^\d{4}-\d\d-\d\d$/.test(s.day)) return ""; var p = s.day.split("-"); return DOW[new Date(s.day + "T00:00:00Z").getUTCDay()] + " " + N(+p[2]) + " " + MON[p[1] - 1] + " " + N(p[0]); }
  function preview(){
    var nameEn = f.group_name.value.trim(), nameAr = f.group_name_ar.value.trim(), name = ar ? nameAr || nameEn : nameEn, who = form.querySelector("[name=who]:checked").value, c = D.country[f.country.value] || "";
    var h = S.filter(function(s){ return s.type || s.days.length || s.day || s.time || s.venue; }).map(function(s){
      var ty = typeName(s); if(!ar && ty) ty = ty.charAt(0).toLowerCase() + ty.slice(1);
      var km = s.km_varies ? T("Distance changes", "المسافة تتغير") : west(s.km) ? N(west(s.km)) + (west(s.km_to) && west(s.km_to) !== west(s.km) ? T(" to ", " إلى ") + N(west(s.km_to)) : "") + T(" km", " كم") : "";
      var lv = { all: T("all levels", "لكل المستويات"), beginner: T("for beginners", "للمبتدئين"), intermediate: T("intermediate level", "للمستوى المتوسط"), advanced: T("advanced level", "للمستوى المتقدم") }[s.level];
      return '<div class="dayg"><h3>' + (when(s) || T("Day", "اليوم")) + '</h3><article class="it"><div class="tm' + (s.time ? "" : " no") + '">' + (s.time ? time(s.time) : T("Time", "الوقت")) + '</div><div><div class="tg"><span class="tag t">' + T("Training", "تدريب") + "</span><span>" + D.sport[s.sport] + "</span>" + (who === "women" ? "<span>" + T("Women only", "للسيدات فقط") + "</span>" : "") + (s.free === "true" ? "<span>" + T("Free", "مجاني") + "</span>" : "") + "</div><h4><bdi>" + esc(name || T("Your group", "مجموعتك")) + "</bdi>" + (ty ? sep + ty : "") + "</h4><div class=\"dt\">" + [km, lv, who === "men" ? T("men only", "للرجال فقط") : ""].filter(Boolean).join(sep) + (s.note.trim() ? ". <bdi>" + esc(s.note.trim()) + "</bdi>" : "") + '</div><div class="pl">' + [s.venue.trim(), cityName(s), c].filter(Boolean).map(function(x){ return "<bdi>" + esc(x) + "</bdi>"; }).join(sep) + "</div></div></article></div>";
    }).join("");
    $("pvl").innerHTML = h || '<p class="emp">' + T("Your sessions appear here as you fill in the form.", "تظهر حصصكم هنا أثناء ملء النموذج.") + "</p>";
  }
  // The preview sits beside the form on a computer and inside the last part on a phone.
  var wide = window.matchMedia("(min-width:1000px)"); function seat(){ var p = $("pv"); if(wide.matches) form.parentNode.insertBefore(p, $("done")); else $("pvslot").appendChild(p); } seat(); if(wide.addEventListener) wide.addEventListener("change", seat);

  function check(){
    var e = [], add = function(k, t){ e.push([k, t]); }, v = function(n){ return f[n].value.trim(); }, need = T("Please choose one.", "اختر واحدا.");
    if(v("group_name").length < 2) add("group_name", T("Write the name of your group.", "اكتب اسم مجموعتك."));
    var soc = v("social"), st = f.social_type.value;
    if(!soc) add("social", T("Add the account, so we can check the request with your group.", "أضف الحساب حتى نتحقق من الطلب مع مجموعتك."));
    else if(st === "instagram" ? !/^[A-Za-z0-9._]{1,30}$/.test(soc.replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/^@|[/?].*$/g, "")) : !/^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(soc)) add("social", st === "instagram" ? T("Write the Instagram name only, for example @yourgroup.", "اكتب اسم حساب إنستغرام فقط، مثل ‎@yourgroup.") : T("Paste the full link to the page.", "الصق الرابط الكامل للصفحة."));
    if(!v("country")) add("country", T("Choose the country.", "اختر الدولة."));
    if(!v("since_year")) add("since_year", T("Choose the year.", "اختر العام."));
    S.forEach(function(s, i){
      var a = function(k, t){ add("s" + i + "-" + k, t); }, km = west(s.km), k2 = west(s.km_to), num = /^\d{1,3}(\.\d{1,2})?$/;
      if(!s.type) a("type", T("Choose the kind of training.", "اختر نوع التدريب."));
      if(s.repeat === "weekly" && !s.days.length) a("days", T("Choose at least one day.", "اختر يوما واحدا على الأقل."));
      if(s.repeat === "once" && (!s.day || s.day < D.today)) a("day", T("Choose a date from today on.", "اختر تاريخا من اليوم فصاعدا."));
      if(!s.time) a("time", T("Add the start time.", "أضف وقت البدء."));
      if(!s.km_varies){ if(!num.test(km) || +km <= 0 || +km > 400) a("km", T("Add the distance in km, or tick the box below.", "أضف المسافة بالكيلومتر، أو ضع علامة في المربع أدناه.")); else if(k2 && (!num.test(k2) || +k2 < +km || +k2 > 400)) a("km", T("The second distance must be the longer one.", "يجب أن تكون المسافة الثانية هي الأطول.")); }
      if(!s.city || (s.city === "*" && s.city2.trim().length < 2)) a("city", f.country.value ? T("Choose or write the city.", "اختر المدينة أو اكتبها.") : T("Choose the country first.", "اختر الدولة أولا."));
      if(s.venue.trim().length < 2) a("venue", T("Write where people meet.", "اكتب مكان اللقاء."));
      if(s.map.trim() && !/^https:\/\/([a-z0-9-]+\.)*(google\.[a-z.]{2,6}|goo\.gl|g\.co|apple\.com|waze\.com)\/\S*$/i.test(s.map.trim())) a("map", T("Paste a link from Google Maps, Apple Maps or Waze.", "الصق رابطا من خرائط جوجل أو خرائط أبل أو ويز."));
      if(/(\+|00)?\d[\d\s-]{6,}\d/.test(west(s.note)) || /@\S+\.\S/.test(s.note)) a("note", T("Please leave out phone numbers and email addresses.", "لا تكتب أرقام الهواتف أو عناوين البريد الإلكتروني."));
    });
    if(!f.speak.checked) add("speak", T("Please confirm this before sending.", "أكد هذا قبل الإرسال."));
    if(!f.open.checked) add("open", T("Please confirm this before sending.", "أكد هذا قبل الإرسال."));
    return e;
  }
  function marks(focus){
    var e = check();
    form.querySelectorAll(".fl.bad").forEach(function(x){ x.classList.remove("bad"); }); form.querySelectorAll(".er").forEach(function(x){ x.remove(); });
    form.querySelectorAll("[aria-invalid]").forEach(function(x){ x.removeAttribute("aria-invalid"); x.removeAttribute("aria-describedby"); });
    e.forEach(function(x, n){ var b = form.querySelector('[data-f="' + x[0] + '"]'); if(!b) return; b.classList.add("bad"); var p = document.createElement("p"); p.className = "er"; p.id = "er" + n; p.textContent = x[1]; b.appendChild(p); b.querySelectorAll("input,select").forEach(function(c){ c.setAttribute("aria-invalid", "true"); c.setAttribute("aria-describedby", p.id); }); });
    if(focus && e.length){ var c = form.querySelector(".fl.bad input:not([disabled]),.fl.bad select:not([disabled])"); if(c){ c.focus({ preventScroll: true }); c.closest(".fl").scrollIntoView({ block: "center" }); } }
    return e;
  }
  var say = function(t){ $("addmsg").textContent = t; $("addmsg").className = "sugmsg bad"; };
  function save(){ try{ var g = {}; ["group_name", "group_name_ar", "social_type", "social", "country", "since_year", "size"].forEach(function(k){ g[k] = f[k].value; }); g.who = form.querySelector("[name=who]:checked").value; sessionStorage.setItem(KEY, JSON.stringify({ g: g, s: S })); }catch(e){} }
  function social(){ var ig = f.social_type.value === "instagram"; $("a-socl").textContent = ig ? T("Account name", "اسم الحساب") : T("Link to the page", "رابط الصفحة"); f.social.placeholder = ig ? "@yourgroup" : "https://"; }

  form.addEventListener("input", function(ev){
    var t = ev.target, i = t.getAttribute("data-i"), k = t.getAttribute("data-k");
    if(k){ var s = S[+i];
      if(k === "days"){ s.days = s.days.filter(function(d){ return d !== +t.value; }); if(t.checked) s.days.push(+t.value); }
      else if(k === "km_varies"){ s.km_varies = t.checked; form.querySelectorAll('[data-i="' + i + '"][data-k=km],[data-i="' + i + '"][data-k=km_to]').forEach(function(x){ x.disabled = t.checked; }); }
      else s[k] = t.value;
      if(k === "sport" || k === "repeat" || k === "city"){ if(k === "sport") s.type = D.types[s.sport].length === 1 ? D.types[s.sport][0][0] : ""; var v = t.value; draw(); var b = form.querySelector('[data-i="' + i + '"][data-k="' + k + '"]' + (t.type === "radio" ? '[value="' + v + '"]' : "")); if(k === "city" && v === "*") b = $("s" + i + "kcity2"); if(b) b.focus({ preventScroll: true }); }
    }
    else if(t.name === "country"){ S.forEach(function(s){ s.city = ""; s.city2 = ""; }); draw(); }
    else if(t.name === "social_type") social();
    if(tried) { marks(false); if(!check().length) $("addmsg").textContent = ""; }
    preview(); save();
  });
  form.addEventListener("click", function(ev){
    var b = ev.target.closest("[data-del]"); if(b){ S.splice(+b.getAttribute("data-del"), 1); draw(); save(); $("addsess").focus(); }
    if(ev.target.id === "addsess"){ S.push(blank()); tried = false; draw(); save(); var x = $("s" + (S.length - 1) + "ksport"); x.focus({ preventScroll: true }); x.closest(".ss").scrollIntoView({ block: "start" }); }
  });
  form.addEventListener("submit", function(ev){
    ev.preventDefault(); $("addmsg").textContent = ""; tried = true;
    var e = marks(true); if(e.length){ say(e.length === 1 ? T("One answer needs your attention. It is marked in red.", "هناك إجابة واحدة تحتاج إلى مراجعة، وهي معلمة بالأحمر.") : T(e.length + " answers need your attention. They are marked in red.", "هناك إجابات تحتاج إلى مراجعة (" + N(e.length) + ")، وهي معلمة بالأحمر.")); return; }
    if(f.website.value) return;
    var p = { lang: ar ? "ar" : "en", who: form.querySelector("[name=who]:checked").value }; ["group_name", "group_name_ar", "social_type", "social", "country", "since_year", "size"].forEach(function(k){ p[k] = f[k].value.trim(); });
    p.sessions = S.map(function(s){ return { sport: s.sport, type: s.type, repeat: s.repeat, days: s.days, day: s.day, time: s.time.slice(0, 5), km: s.km_varies ? "" : west(s.km), km_to: s.km_varies ? "" : west(s.km_to), km_varies: s.km_varies, level: s.level, free: s.free, city: s.city === "*" ? s.city2.trim() : s.city, venue: s.venue.trim(), map: s.map.trim(), note: s.note.trim() }; });
    var btn = form.querySelector(".send"); btn.disabled = true;
    fetch(D.url + "/rest/v1/rpc/submit_group_training", { method: "POST", headers: { apikey: D.key, Authorization: "Bearer " + D.key, "Content-Type": "application/json" }, body: JSON.stringify({ p: p }) })
      .then(function(r){ return r.json().then(function(j){ if(!r.ok) throw new Error((j && j.message) || String(r.status)); return j; }); })
      .then(function(ref){ try{ sessionStorage.removeItem(KEY); }catch(x){} $("ref").textContent = ref; form.hidden = true; $("pv").hidden = true; $("done").hidden = false; $("done").focus({ preventScroll: true }); $("done").scrollIntoView({ block: "center" }); })
      .catch(function(x){ var m = x.message; say(/already_sent/.test(m) ? T("We already have this request, and it is waiting for approval.", "وصلنا هذا الطلب من قبل، وهو بانتظار الموافقة.") : /bad_social/.test(m) ? T("We could not read the social media account. Please check it.", "لم نتمكن من قراءة حساب التواصل الاجتماعي. راجعه من فضلك.") : /bad_sessions/.test(m) ? T("That is too many days for one request. Please send it in two parts.", "عدد الأيام أكبر من أن يُرسل في طلب واحد. أرسله على جزأين.") : /^bad_/.test(m) ? T("One of the answers could not be read. Please check the form and try again.", "تعذرت قراءة إحدى الإجابات. راجع النموذج وحاول مرة أخرى.") : T("That did not go through. Your answers are still here, so please try again in a while, or write to contact@arabianmethod.com.", "لم يصل الطلب. إجاباتك ما زالت هنا، فحاول مرة أخرى بعد قليل، أو اكتب إلى contact@arabianmethod.com.")); })
      .then(function(){ btn.disabled = false; });
  });
  $("again").addEventListener("click", function(){ location.href = location.pathname; });

  try{ var d = JSON.parse(sessionStorage.getItem(KEY) || "null"); if(d){ Object.keys(d.g).forEach(function(k){ if(k === "who"){ var r = form.querySelector('[name=who][value="' + d.g.who + '"]'); if(r) r.checked = true; } else f[k].value = d.g[k]; }); S = d.s; } }catch(e){}
  var qc = new URLSearchParams(location.search).get("country"); if(!f.country.value && D.country[qc]) f.country.value = qc;
  if(!S.length) S = [blank()];
  social(); draw();
})();
