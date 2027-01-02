// Runs the notificationclick handler of sw.js against stand-in pages.
import fs from "fs";
const src = fs.readFileSync(new URL("../../sw.js", import.meta.url), "utf8");
const kept = {}; let ok = 0, bad = 0; const chk = (n, c, x = "") => { c ? ok++ : bad++; console.log((c ? "PASS " : "FAIL ") + n + (x ? "  " + x : "")); };
async function fire(url, clients){
  const h = {}; const opened = [];
  const self = { addEventListener: (k, f) => { h[k] = f; }, skipWaiting(){}, clients: { matchAll: async () => clients, openWindow: async (u) => { opened.push(u); }, claim(){} }, registration: { showNotification: async () => {} } };
  new Function("self", "caches", "fetch", src)(self, { open: async () => ({ put: async (k, r) => { kept[k] = await r.json(); } }) }, () => {});
  let p; h.notificationclick({ notification: { close(){}, title: "T", body: "Whole text", data: url === null ? null : { url } }, waitUntil: (x) => { p = x; } });
  await p; await new Promise(r => setTimeout(r, 5)); return opened;
}
const mk = (mode) => { const c = { nav: [], msg: [], focused: 0, focus(){ c.focused++; }, postMessage(m){ c.msg.push(m); }, navigate(u){ c.nav.push(u); if(mode === "throw") throw new Error("x"); return mode === "reject" ? Promise.reject(new Error("x")) : Promise.resolve(c); } }; return c; };
let c = mk("ok"); await fire("https://arabianmethod.com/#week", [c]);
chk("a session notification moves the open page to today's session", c.nav[0] === "https://arabianmethod.com/#week?open=today" && c.focused === 1 && !c.msg.some(m => m.amOpen), c.nav[0]);
c = mk("ok"); await fire("https://arabianmethod.com/#coach", [c]);
chk("a coach message still opens the Coach page", c.nav[0] === "https://arabianmethod.com/#coach");
c = mk("reject"); await fire("https://arabianmethod.com/#week", [c]);
chk("when the page cannot be moved, it is told to move itself", c.msg.filter(m => m.amOpen).length === 1 && c.msg.find(m => m.amOpen).amOpen === "https://arabianmethod.com/#week?open=today" && c.focused === 1);
c = mk("throw"); await fire("https://arabianmethod.com/#week", [c]);
chk("the same when moving the page throws", c.msg.filter(m => m.amOpen).length === 1 && c.focused === 1);
let o = await fire("https://arabianmethod.com/#week", []);
chk("with no page open, the app opens at today's session", o[0] === "https://arabianmethod.com/#week?open=today", o[0]);
o = await fire(null, []);
chk("a notification with no address opens the Coach page", o[0] === "/#coach", o[0]);
chk("the whole text of a tapped notification is kept for the page", kept["/am-notice/tapped"]?.body === "Whole text" && kept["/am-notice/tapped"].title === "T");
console.log(`\n${ok} passed, ${bad} failed`);
