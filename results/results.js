/* Results page (31 December 2026). The event rows are in the page; this script filters them, keeps the choices in the
   address, and searches the full lists kept in public.results through the function search_results. */
(function () {
  var el = document.getElementById("res-data"); if (!el) return;
  var D = JSON.parse(el.textContent), ar = D.ar, $ = function (id) { return document.getElementById(id); };
  var rows = [].slice.call(document.querySelectorAll("#rlist .rv")), heads = [].slice.call(document.querySelectorAll("#rlist .mt"));
  var S = { c: "", sp: "", ds: "", m: "", cy: "", q: "", ev: "" }, P = new URLSearchParams(location.search);
  ["c", "sp", "ds", "m", "cy", "q", "ev"].forEach(function (k) { if (P.get(k)) S[k] = P.get(k); });
  var N = function (v) { v = String(v); return ar ? v.replace(/[0-9]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; }) : v; };
  var esc = function (s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var norm = function (s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f\u064b-\u0652\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim(); };
  var chips = [].slice.call(document.querySelectorAll("#rfil .chips button"));
  function cityList() {
    var sel = $("rcy"), list = S.c && D.cities[S.c] ? D.cities[S.c] : [];
    sel.innerHTML = '<option value="">' + esc(D.t.all) + "</option>" + list.map(function (x) { return '<option value="' + esc(x[0]) + '">' + esc(x[1]) + "</option>"; }).join("");
    sel.disabled = !list.length; if (!list.some(function (x) { return x[0] === S.cy; })) S.cy = ""; sel.value = S.cy;
  }
  function address() {
    var q = new URLSearchParams(); Object.keys(S).forEach(function (k) { if (S[k]) q.set(k, S[k]); });
    var s = q.toString(); history.replaceState(null, "", location.pathname + (s ? "?" + s : "") + location.hash);
  }
  function fits(r, toks) {
    if (S.c && r.dataset.c !== S.c) return false; if (S.sp && r.dataset.sp !== S.sp) return false; if (S.m && r.dataset.m !== S.m) return false;
    if (S.cy && r.dataset.cy !== S.cy) return false; if (S.ds && (" " + r.dataset.ds + " ").indexOf(" " + S.ds + " ") < 0) return false;
    if (toks) { var a = r._a || (r._a = norm(r.dataset.a)); for (var i = 0; i < toks.length; i++) if (a.indexOf(toks[i]) < 0) return false; }
    return true;
  }
  function apply() {
    var toks = S.q ? norm(S.q).split(" ").filter(Boolean) : null, n = 0, seen = {};
    // A name typed in the box is a person more often than a race: when no race matches the words, the list keeps to the other choices.
    if (toks && !rows.some(function (r) { return fits(r, toks); })) toks = null;
    rows.forEach(function (r) { var ok = fits(r, toks); r.hidden = !ok; if (ok) { n++; seen[r.dataset.m] = 1; } });
    heads.forEach(function (h) { h.hidden = !seen[h.dataset.m]; });
    $("rcount").textContent = n === 1 ? D.t.one : D.t.count.replace("{n}", N(n));
    var none = $("rnone"); none.hidden = n > 0; none.textContent = D.t.none;
    chips.forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.c === S.c)); });
    address();
  }
  function rpc(fn, body) {
    return fetch(D.url + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: D.key, Authorization: "Bearer " + D.key, "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function timeOf(x) { return x.state !== "finished" ? D.t[x.state] : N(x.chip_time || x.gun_time || ""); }
  function table(list, withEvent) {
    var th = D.t.th, h = "<table class='ptab'><thead><tr><th>" + th[0] + "</th><th>" + th[1] + "</th><th>" + th[2] + "</th><th>" + th[3] + "</th><th>" + th[4] + "</th>" + (withEvent ? "<th>" + th[5] + "</th>" : "") + "</tr></thead><tbody>";
    list.forEach(function (x) {
      h += "<tr><td class='pl'>" + (x.place ? N(x.place) : "") + "</td><td class='n'><b><bdi>" + esc(x.name) + "</bdi></b>" + (x.bib ? "<span>" + D.t.bib + " <bdi dir='ltr'>" + esc(x.bib) + "</bdi>" + (x.club ? " · <bdi>" + esc(x.club) + "</bdi>" : "") + "</span>" : "") + "</td><td class='prc'><bdi>" + esc(x.race) + "</bdi></td><td class='pct'><bdi>" + esc(x.category || "") + "</bdi></td><td class='tm'>" + esc(timeOf(x)) + "</td>" +
        (withEvent ? "<td class='evn2'><a href='#e-" + esc(x.slug) + "' data-ev='" + x.event_id + "'><bdi>" + esc(ar && x.event_ar ? x.event_ar : x.event) + "</bdi></a><br>" + N(x.day) + "</td>" : "") + "</tr>";
    });
    return h + "</tbody></table>";
  }
  var seq = 0, timer = 0;
  function people() {
    var box = $("people"), q = S.q.trim();
    if (S.ev || norm(q).length < 3) { box.hidden = true; return; }
    var my = ++seq; box.hidden = false; box.innerHTML = "<p class='small'>" + D.t.searching + "</p>";
    rpc("search_results", { q: q, p_country: S.c || null, p_sport: S.sp || null, p_year: S.m ? +S.m.slice(0, 4) : null, p_limit: 50 }).then(function (list) {
      if (my !== seq) return;
      if (!list.length) { box.innerHTML = "<p class='small'>" + D.t.nofound + "</p>"; return; }
      box.innerHTML = "<h2>" + D.t.found.replace("{n}", N(list[0].total)) + "</h2>" + table(list, true);
    }).catch(function () { if (my === seq) box.innerHTML = "<p class='small'>" + D.t.fail + "</p>"; });
  }
  var EV = { race: "", cat: "", g: "", off: 0 };
  function eventView(reset) {
    var box = $("evfull"), id = +S.ev; if (!id) { box.hidden = true; $("evs").hidden = false; return; }
    var r = rows.filter(function (x) { return +x.dataset.id === id; })[0]; if (reset) EV = { race: "", cat: "", g: "", off: 0 };
    box.hidden = false; $("evs").hidden = true; $("people").hidden = true;
    var title = r ? r.querySelector(".evn").innerHTML : "";
    Promise.all([rpc("result_filters", { p_event: id }), rpc("search_results", { q: S.q.trim() || null, p_event: id, p_race: EV.race || null, p_category: EV.cat || null, p_gender: EV.g || null, p_limit: 100, p_offset: EV.off })]).then(function (a) {
      var f = a[0], list = a[1], o = function (v, t, on) { return '<option value="' + esc(v) + '"' + (v === on ? " selected" : "") + ">" + esc(t) + "</option>"; };
      box.innerHTML = "<button type='button' class='plainbtn' id='evback' style='margin:0 0 10px'>" + D.t.back + "</button><h2>" + title + "</h2><div class='pfil'><select id='er' aria-label='" + D.t.th[2] + "'>" + o("", D.t.allr, EV.race) + f.races.map(function (x) { return o(x, x, EV.race); }).join("") +
        "</select><select id='ec' aria-label='" + D.t.th[3] + "'>" + o("", D.t.allc, EV.cat) + f.categories.map(function (x) { return o(x, x, EV.cat); }).join("") + "</select><select id='eg'>" + o("", D.t.allg, EV.g) + o("M", D.t.men, EV.g) + o("F", D.t.women, EV.g) + "</select></div>" +
        (list.length ? table(list, false) : "<p class='small'>" + D.t.none + "</p>") + (list.length && list[0].total > EV.off + list.length ? "<button type='button' class='plainbtn' id='emore'>" + D.t.more + "</button>" : "");
      $("evback").onclick = function () { S.ev = ""; address(); eventView(); apply(); people(); };
      $("er").onchange = function () { EV.race = this.value; EV.off = 0; eventView(); }; $("ec").onchange = function () { EV.cat = this.value; EV.off = 0; eventView(); }; $("eg").onchange = function () { EV.g = this.value; EV.off = 0; eventView(); };
      if ($("emore")) $("emore").onclick = function () { EV.off += 100; eventView(); };
    }).catch(function () { box.innerHTML = "<p class='small'>" + D.t.fail + "</p>"; });
  }
  chips.forEach(function (b) { b.addEventListener("click", function () { S.c = b.dataset.c; S.cy = ""; cityList(); apply(); people(); }); });
  [["rsp", "sp"], ["rds", "ds"], ["rm", "m"], ["rcy", "cy"]].forEach(function (p) { var s = $(p[0]); s.value = S[p[1]]; s.addEventListener("change", function () { S[p[1]] = s.value; apply(); people(); }); });
  var rq = $("rq"); rq.value = S.q;
  rq.addEventListener("input", function () { S.q = rq.value; apply(); clearTimeout(timer); timer = setTimeout(function () { if (S.ev) eventView(); else people(); }, 350); });
  document.addEventListener("click", function (e) { var b = e.target.closest("[data-ev]"); if (!b) return; e.preventDefault(); S.ev = b.dataset.ev; address(); eventView(true); window.scrollTo({ top: $("rfil").offsetTop - 10 }); });
  // "Is your result missing?": one row for the review list. It asks for the race only, never for a person.
  var mf = $("missform");
  if (mf) mf.addEventListener("submit", function (e) {
    e.preventDefault(); var f = mf.elements, msg = $("missmsg"), btn = mf.querySelector("button");
    var say = function (t, ok, html) { msg.className = "missmsg w2 " + (ok ? "ok" : "bad"); if (html) msg.innerHTML = t; else msg.textContent = t; };
    if (f.website.value) return;
    var ev = f.event.value.trim(), day = f.day.value, c = f.country.value, link = f.link.value.trim();
    if (ev.length < 2 || !day || !c || day > D.today) { say(D.t.mneed); return; }
    if (link && !/^https:\/\/\S+$/.test(link)) { say(D.t.mlink); return; }
    // A race that is already in the list: point to it instead of adding a request.
    var toks = norm(ev).split(" ").filter(function (w) { return w.length > 2 && !/^20\d\d$/.test(w); });
    var hit = toks.length ? rows.filter(function (r) { if (r.dataset.c !== c || r.dataset.m !== day.slice(0, 7)) return false; var a = r._a || (r._a = norm(r.dataset.a)); return toks.every(function (w) { return a.indexOf(w) >= 0; }); })[0] : null;
    if (hit) { say(esc(D.t.mhere) + " <a href='#" + hit.id + "'>" + hit.querySelector(".evn").innerHTML + "</a>", true, true); hit.hidden = false; return; }
    btn.disabled = true;
    fetch(D.url + "/rest/v1/result_requests", { method: "POST", headers: { apikey: D.key, Authorization: "Bearer " + D.key, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ event: ev.slice(0, 120), day: day, country: c, place: f.place.value.trim().slice(0, 80) || null, link: link || null, lang: ar ? "ar" : "en" }) })
      .then(function (r) { if (!r.ok) throw new Error(String(r.status)); mf.reset(); say(D.t.msent, true); })
      .catch(function () { say(D.t.mfail); }).then(function () { btn.disabled = false; });
  });
  cityList(); $("rcy").value = S.cy; apply(); if (S.ev) eventView(true); else people();
})();
