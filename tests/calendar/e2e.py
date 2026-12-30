"""Gulf sports calendar: serve the site root on port 8099, then run this file. Checks both languages at phone and computer width."""
from playwright.sync_api import sync_playwright
import json, re, sys
B = "http://localhost:8099"; ok = bad = 0
def chk(c, m):
    global ok, bad
    if c: ok += 1
    else: bad += 1; print("FAIL", m)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for lang, path in (("en", "/calendar/"), ("ar", "/ar/calendar/")):
        for w, h in ((360, 740), (390, 844), (768, 1000), (1280, 900)):
            t = f"{lang} {w}"; errs = []
            c = b.new_context(viewport={"width": w, "height": h}); g = c.new_page()
            g.route("**/*", lambda r: r.continue_() if "localhost" in r.request.url else r.abort())
            g.on("pageerror", lambda e: errs.append(str(e)))
            # A fixed day keeps the test the same whenever it runs: Wednesday 30 December 2026, 12:00 in Bahrain.
            g.clock.set_fixed_time("2026-12-30T09:00:00Z")
            g.goto(B + path); g.wait_for_selector(".dayg")
            n = lambda s: g.locator(s).count()
            chk(g.evaluate("document.documentElement.scrollWidth<=innerWidth"), t + " no sideways scroll")
            chk(n(".dayg") == 7, t + " seven days first")
            chk(("January 2027" if lang == "en" else "يناير") in g.inner_text(".mhead h2"), t + " opens on January")
            g.click("[data-more]"); chk(n(".dayg") == 14, t + " more days")
            g.click('[data-kind="e"]'); chk(n(".tag.t") == 0 and n(".tag.e") > 3, t + " events only")
            chk("show=e" in g.url, t + " choice kept in the address")
            g.click('[data-kind="t"]'); chk(n(".tag.e") == 0 and n(".tag.t") > 3, t + " training only")
            g.click('[data-kind=""]'); g.click('[data-c="Bahrain"]')
            g.click('[data-d="2027-01-08"]'); chk(n(".dayg") == 1, t + " one day shown")
            chk(g.locator('.it a[href="https://www.tathaker.co/EventDetail/AHM2027"]').count() == 1, t + " registration link")
            chk(g.locator('.it a.tp').count() >= 1, t + " training plan link")
            chk(g.locator('.it .pl a[href*="google.com/maps"]').count() >= 1, t + " map link")
            chk(("7:00 AM" if lang == "en" else "٧:٠٠ صباحا") in g.inner_text("#list"), t + " start time")
            g.click("[data-clear]"); chk(n(".dayg") > 1, t + " back to all days")
            g.click('[data-c="Kuwait"]'); g.click('[data-kind="t"]')
            days = g.inner_text("#list"); first = g.locator(".dayg h3").first.inner_text()
            chk("30" not in first and "٣٠" not in first, t + " cancelled runs hidden")
            g.click('[data-kind=""]'); g.click('[data-c="Qatar"]'); g.click('[data-d="2027-01-15"]')
            chk(n(".so") == 1 and n(".go.r") == 0, t + " sold out shown")
            g.click('[data-c=""]'); g.check("#women"); chk(n(".it") > 0 and n(".it") == g.locator(".it", has_text="Women only" if lang == "en" else "للسيدات فقط").count(), t + " women only")
            g.uncheck("#women"); g.select_option("#sport", "swim"); chk(n(".it") >= 2, t + " swimming"); g.select_option("#sport", "")
            g.click('[data-go="1"]'); chk(("February" if lang == "en" else "فبراير") in g.inner_text(".mhead h2"), t + " next month")
            small = g.evaluate("""()=>[...document.querySelectorAll('main button,.kinds button,.it .go,.tnav a')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.height<43.5||r.width<38)}).length""")
            chk(small == 0, t + f" touch targets ({small} small)")
            wrap = g.evaluate("""()=>[...document.querySelectorAll('.it .go')].filter(e=>e.getBoundingClientRect().height>50).length"""); chk(wrap == 0, t + " buttons on one line")
            head = g.evaluate("""()=>new Set([...document.querySelectorAll('.tnav a')].map(a=>Math.round(a.getBoundingClientRect().top+a.getBoundingClientRect().height/2))).size"""); chk(head == 1, t + " header links on one row")
            if lang == "ar":
                g.goto(B + path); g.wait_for_selector(".dayg")
                txt = g.evaluate("""()=>{const c=document.querySelector('main').cloneNode(true);c.querySelectorAll('bdi,script').forEach(e=>e.remove());return c.textContent}""")
                m = re.search(r"\S*[0-9]\S*", txt.replace("contact@arabianmethod.com", "")); chk(not m, t + f" Arabic digits {m and m.group(0)}")
            txt = g.inner_text("body"); chk(not re.search("[\u2013\u2014]", txt), t + " no dashes")
            chk(not errs, t + f" no script errors {errs}")
            c.close()
    b.close()
print(f"{ok} of {ok+bad}"); sys.exit(1 if bad else 0)
