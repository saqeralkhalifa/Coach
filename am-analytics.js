/* Arabian Method measurement with PostHog, EU region. It counts page views and a few steps of signing up and using the site.
   Each event carries only the view and the page language, plus PostHog's own technical properties with the address cut back
   to the page path. It never sends a name, an email address, a user id or anything about health, sleep, injuries or check-ins,
   it never calls identify, and it stores nothing in the browser. Any error here is caught, so the page keeps working.
   A page that is not the coach app names its view on the script tag, for example data-view="guide". */
(function(){
  "use strict";
  var KEY = "phc_oWM6BdwGEsZiUqgdxBxW9VGPGZCymstiaDX2LhyNakTV";
  var me = document.currentScript, ready = false;
  function lang(){ return /^ar/i.test(document.documentElement.getAttribute("lang") || "") ? "ar" : "en"; }
  // Addresses can hold sign-in tokens after an email link, so only the origin and path are kept.
  function cut(v){
    if(typeof v === "string") return /^https?:\/\//i.test(v) ? v.split(/[?#]/)[0] : v;
    if(v && typeof v === "object") Object.keys(v).forEach(function(k){ v[k] = cut(v[k]); });
    return v;
  }
  function clean(ev){
    if(!ev || !ev.properties) return ev;
    var p = ev.properties;
    delete p.$set; delete p.$set_once; delete p.$initial_person_info; delete ev.$set; delete ev.$set_once;
    cut(p);
    return ev;
  }
  try{
    if(window.posthog && typeof window.posthog.init === "function"){
      window.posthog.init(KEY, {
        api_host: "https://eu.i.posthog.com",
        persistence: "memory",
        disable_persistence: true,
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        disable_session_recording: true,
        disable_surveys: true,
        person_profiles: "never",
        mask_all_text: true,
        mask_all_element_attributes: true,
        ip: false,
        save_referrer: false,
        advanced_disable_decide: true,
        before_send: clean
      });
      ready = true;
    }
  }catch(e){ ready = false; }
  window.amTrack = function(event, view){
    try{ if(!ready) return; var props = { lang: lang() }; if(view) props.view = String(view); window.posthog.capture(String(event), props); /* session_done and week_kept carry the language only */ }catch(e){}
  };
  // Events from coach.js that came before this file loaded wait in window.amQ.
  try{ (window.amQ || []).forEach(function(x){ window.amTrack(x[0], x[1]); }); window.amQ = []; }catch(e){}
  try{ var v = me && me.getAttribute("data-view"); if(v) window.amTrack("page_view", v); }catch(e){}
})();
