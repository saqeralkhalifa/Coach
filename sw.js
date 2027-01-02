// Arabian Method service worker: keeps a copy of the pages so the Home Screen app opens without a connection,
// always asking the network first, and shows coach notifications, opening the Coach page when one is tapped.
var CACHE = "am-shell-20270102a";
self.addEventListener("install", function(e){
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(["/", "/manifest.webmanifest", "/icon-192.png"]); }).catch(function(){}));
});
self.addEventListener("activate", function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k.indexOf("am-shell-") === 0 && k !== CACHE; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener("fetch", function(e){
  var r = e.request;
  if(r.method !== "GET") return;
  var u = new URL(r.url);
  if(u.origin !== self.location.origin || u.pathname === "/sw.js") return;
  // The version check must always reach the network and is never stored, so the cache does not fill with copies of it.
  if(u.pathname === "/version.json") return;
  // A film is asked for in pieces, which the cache cannot hold, so the browser fetches it by itself.
  if(/\.mp4$/.test(u.pathname)) return;
  e.respondWith(fetch(r).then(function(res){
    if(res && res.ok && res.type === "basic"){ var copy = res.clone(); caches.open(CACHE).then(function(c){ c.put(r, copy); }); }
    return res;
  }).catch(function(){
    return caches.match(r, { ignoreSearch: r.mode === "navigate" }).then(function(m){
      return m || (r.mode === "navigate" ? caches.match("/") : Response.error());
    });
  }));
});
// 2 January 2027: the phone shows only the first lines of a long notification, so the whole text is kept on the device, the last one
// received ("last") and the one tapped ("tapped"), and the page shows it when it opens (readNotice in coach.js).
function keepNote(k, o){ return caches.open("am-notice").then(function(c){ return c.put("/am-notice/" + k, new Response(JSON.stringify(o), { headers: { "Content-Type": "application/json" } })); }).catch(function(){}); }
self.addEventListener("push", function(e){
  var d = {};
  try{ d = e.data ? e.data.json() : {}; }catch(err){ d = {}; }
  var note = { id: Date.now(), title: d.title || "Arabian Method", body: d.body || "", url: d.url || "/#coach" };
  e.waitUntil(Promise.all([self.registration.showNotification(note.title, {
    body: note.body, icon: "/icon-192.png", badge: "/icon-192.png", data: note
  }), keepNote("last", note)]));
});
self.addEventListener("notificationclick", function(e){
  e.notification.close();
  var data = e.notification.data || {}, url = data.url || "/#coach";
  var note = { id: data.id || Date.now(), title: e.notification.title || data.title || "", body: e.notification.body || data.body || "", url: url };
  // 24 December 2026: a notification about a session kept today opens that session on My week. If the open page cannot be
  // moved by the service worker, the page is asked to move itself.
  if(/#week$/.test(url)) url += "?open=today";
  // The text is stored beside the move and never before it, because a phone only lets the app open right after the tap.
  var kept = note.body ? keepNote("tapped", note) : Promise.resolve();
  e.waitUntil(Promise.all([kept, self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function(list){
    for(var i = 0; i < list.length; i++){ if("focus" in list[i]){
      var c = list[i], tell = function(){ try{ c.postMessage({ amOpen: url }); }catch(err){} };
      kept.then(function(){ try{ c.postMessage({ amNotice: true }); }catch(err){} });
      try{ var n = c.navigate(url); if(n && n.catch) n.catch(tell); }catch(err){ tell(); }
      return c.focus();
    } }
    return self.clients.openWindow(url);
  })]));
});
