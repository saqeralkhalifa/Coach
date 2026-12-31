"""Country, city and event pages of the Gulf sports calendar, and the member tabs. Serve the site root on port 8099 first."""
from playwright.sync_api import sync_playwright
import re, sys, os
B = "http://localhost:8099"; ok = bad = 0
def chk(c, m):
    global ok, bad
    if c: ok += 1
    else: bad += 1; print("FAIL", m)
ev = sorted(os.listdir("calendar/events"))
paths = ["/calendar/kuwait/", "/calendar/united-arab-emirates/", "/calendar/united-arab-emirates/dubai/", "/calendar/saudi-arabia/riyadh/", "/calendar/oman/"] + [f"/calendar/events/{s}/" for s in (ev[0], ev[len(ev) // 2], ev[-1], "doha-marathon-by-ooredoo-2027", "challenge-al-mugheirah-2027")]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for lang, pre in (("en", ""), ("ar", "/ar")):
        for w, h in ((360, 740), (390, 844), (1280, 900)):
            c = b.new_context(viewport={"width": w, "height": h}); g = c.new_page(); errs = []
            g.route("**/*", lambda r: r.continue_() if "localhost" in r.request.url else r.abort())
            g.on("pageerror", lambda e: errs.append(str(e)))
            for path in paths:
                t = f"{lang} {w} {path}"; r = g.goto(B + pre + path)
                chk(r.status == 200, t + " loads")
                chk(g.evaluate("document.documentElement.scrollWidth<=innerWidth"), t + " no sideways scroll")
                small = g.evaluate("""()=>[...document.querySelectorAll('main a.go,main .act,main .btnn,main .places a,main a.evd,.tnav a')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height<43.5}).length""")
                chk(small == 0, t + f" touch targets ({small})")
                txt = g.inner_text("main"); chk(not re.search("[\u2013\u2014]", txt), t + " no dashes")
                if "/events/" in path:
                    chk(g.locator(".facts div").count() >= 4 and g.locator("[data-ics]").count() == 1 and g.locator('a[href^="https://calendar.google.com"]').count() == 1 and g.locator("a[data-share]").count() == 1, t + " facts and actions")
                    with g.expect_download() as dl: g.click("[data-ics]")
                    ics = open(dl.value.path()).read(); chk("BEGIN:VEVENT" in ics and "arabianmethod.com/" in ics, t + " calendar file")
                else:
                    chk(g.locator(".ev").count() >= 3 or g.locator(".gc").count() >= 2, t + " lists events or groups")
                    chk(g.locator('a.btnn[href*="/calendar/?country="]').count() == 1, t + " link to the filtered calendar")
            # the event name on a country page opens its event page
            g.goto(B + pre + "/calendar/kuwait/"); g.locator("a.evd").first.click(); g.wait_for_selector(".facts"); chk("/calendar/events/" in g.url, f"{lang} {w} event row opens the event page")
            # link from a country page keeps the country on the full calendar
            g.goto(B + pre + "/calendar/united-arab-emirates/dubai/"); g.click(".cta2 a.btnn"); g.wait_for_selector(".ev")
            chk(g.input_value("#city") == "Dubai" and g.get_attribute('[data-c="United Arab Emirates"]', "aria-pressed") == "true", f"{lang} {w} city page opens the calendar on that city")
            # member tabs on phones
            chk(not g.is_visible(".mtabs"), f"{lang} {w} no member tabs for a visitor")
            g.evaluate("localStorage.setItem('sb-test-auth-token', JSON.stringify({access_token:'x'}))"); g.reload(); g.wait_for_selector(".ev")
            chk(g.is_visible(".mtabs") == (w < 1024) and g.locator(".mtabs a").count() == 5, f"{lang} {w} member tabs")
            if w < 1024:
                over = g.evaluate("""()=>{scrollTo(0,document.body.scrollHeight);const f=document.querySelector('footer').getBoundingClientRect(),m=document.querySelector('.mtabs').getBoundingClientRect();return f.bottom>m.top+1}""")
                chk(not over, f"{lang} {w} tabs do not cover the end of the page")
            chk(not errs, f"{lang} {w} no script errors {errs}")
            c.close()
    b.close()
print(f"{ok} of {ok+bad}"); sys.exit(1 if bad else 0)
