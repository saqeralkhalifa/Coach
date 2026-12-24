/* Search pages (step T3): on a race page, says how many weeks remain from today and whether that is enough for a full build.
   It reads only the race date and the minimum build length written into the page, and stores nothing. */
(function(){
  var e = document.getElementById("wk"); if(!e) return;
  var ar = document.documentElement.lang === "ar", d = e.getAttribute("data-day"), m = Number(e.getAttribute("data-min"));
  var today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10); // the Bahrain date, as the rest of the site
  var n = Math.round((Date.parse(d + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 864e5);
  var D = function(s){ return ar ? String(s).replace(/[0-9]/g, function(x){ return "٠١٢٣٤٥٦٧٨٩"[x]; }) : String(s); };
  var wAr = function(k){ return k === 1 ? "أسبوع واحد" : k === 2 ? "أسبوعان" : k <= 10 ? D(k) + " أسابيع" : D(k) + " أسبوعا"; };
  if(n < 0){ e.textContent = ar ? "انقضى موعد هذا السباق." : "This race date has passed."; e.hidden = false; return; }
  var w = Math.floor(n / 7), wt = w < 1 ? (ar ? "أقل من أسبوع" : "less than a week") : ar ? wAr(w) : w + (w === 1 ? " week" : " weeks");
  e.textContent = w >= m
    ? (ar ? "يبقى على السباق من اليوم " + wt + " تقريبا، وهذا يكفي لبناء كامل يحتاج " + wAr(m) + " على الأقل." : "From today, about " + wt + " remain before race day, which is enough for a full build of at least " + m + " weeks.")
    : (ar ? "يبقى على السباق من اليوم " + wt + " تقريبا، وهو أقل من " + wAr(m) + " يحتاجها البناء الكامل، لذلك تهدف خطة تبدأ الآن إلى إيصالك إلى خط النهاية بأمان بدلا من البناء نحو زمن محدد." : "From today, about " + wt + " remain before race day. That is less than the " + m + " weeks a full build takes, so a plan started now would aim to bring you to the finish safely rather than build toward a time.");
  e.hidden = false;
})();
