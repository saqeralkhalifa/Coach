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
            g.goto(B + path); g.wait_for_selector(".ev")
            n = lambda s: g.locator(s).count()
            chk(g.evaluate("document.documentElement.scrollWidth<=innerWidth"), t + " no sideways scroll")
            sub = lambda k: g.locator(".ev", has_text=k)
            D, J = ("Doha Marathon", "Burj2Burj") if lang == "en" else ("ماراثون الدوحة", "برج إلى برج")
            chk(sub(D).count() == 1 and sub(J).count() == 1, t + " Doha and Burj2Burj in January at once")
            chk(n(".ev") > 25, t + f" every January event listed ({n('.ev')})")
            chk(n("details.tr:not([open])") == 1, t + " training folded under the events")
            g.fill("#q", "ooredoo doha"); chk(n(".ev") == 1 and "Ooredoo" in g.inner_text(".ev"), t + " search by name")
            g.fill("#q", "burj"); chk(n(".ev") == 1, t + " search by part of a name"); chk("q=burj" in g.url, t + " search kept in the address")
            g.fill("#q", "الدوحه"); chk(n(".ev") >= 1, t + " Arabic search on both pages"); g.fill("#q", "zzzz"); chk(n(".ev") == 0 and n(".none") == 1, t + " nothing found is said")
            g.click("[data-clearq]"); chk(n(".ev") > 25, t + " search cleared")
            sub(J).locator("button").click(); chk(n(".dayg") == 1 and g.locator('.it a[href="https://burj2burj.com"]').count() == 1, t + " name opens the day"); g.click("[data-clear]")
            chk(("January 2027" if lang == "en" else "يناير") in g.inner_text(".mhead h2"), t + " opens on January")
            g.click("[data-m]"); chk(("February 2027" if lang == "en" else "فبراير") in g.inner_text(".mhead h2") and n(".ev") >= 6, t + " next month's events"); g.click('[data-go="-1"]')
            g.click('.kinds [data-kind="e"]'); chk(n(".tag.t") == 0 and n(".ev") > 25, t + " events only")
            chk("show=e" in g.url, t + " choice kept in the address")
            g.click('.kinds [data-kind="t"]'); chk(n(".tag.e") == 0 and n(".ev") == 0 and n(".dayg") == 7, t + " training only")
            g.click("[data-more]"); chk(n(".dayg") == 14, t + " more days")
            g.click('.kinds [data-kind=""]'); g.click('[data-c="Bahrain"]')
            g.click('.grid [data-d="2027-01-08"]'); chk(n(".dayg") == 1, t + " one day shown")
            chk(g.locator('.it a[href="https://www.tathaker.co/EventDetail/AHM2027"]').count() == 1, t + " registration link")
            chk(g.locator('.it a.tp').count() >= 1, t + " training plan link")
            chk(g.locator('.it .pl a[href*="google.com/maps"]').count() >= 1, t + " map link")
            chk(("7:00 AM" if lang == "en" else "٧:٠٠ صباحا") in g.inner_text("#list"), t + " start time")
            g.click("[data-clear]"); chk(n(".ev") > 3, t + " back to the list")
            g.click('[data-c="Kuwait"]'); g.click('.kinds [data-kind="t"]')
            days = g.inner_text("#list"); first = g.locator(".dayg h3").first.inner_text()
            chk("30" not in first and "٣٠" not in first, t + " cancelled runs hidden")
            g.click('.kinds [data-kind=""]'); g.click('[data-c="Qatar"]'); g.click('.grid [data-d="2027-01-15"]')
            chk(n(".so") == 1 and n(".go.r") == 0, t + " sold out shown")
            g.click('[data-c=""]'); g.check("#women"); chk(n(".it") > 0 and n(".it") == g.locator(".it", has_text="Women only" if lang == "en" else "للسيدات فقط").count(), t + " women only")
            g.uncheck("#women"); g.select_option("#sport", "swim"); chk(n(".ev") >= 2, t + " swimming"); g.select_option("#sport", "")
            g.evaluate("scrollTo(0,0)"); g.click('[data-go="1"]'); chk(("February" if lang == "en" else "فبراير") in g.inner_text(".mhead h2"), t + " next month")
            small = g.evaluate("""()=>[...document.querySelectorAll('main button,.kinds button,.it .go,.eva .go,.evd,#q,.tnav a')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.height<43.5||r.width<38)}).length""")
            chk(small == 0, t + f" touch targets ({small} small)")
            wrap = g.evaluate("""()=>[...document.querySelectorAll('.it .go,.eva .go')].filter(e=>e.getBoundingClientRect().height>50).length"""); chk(wrap == 0, t + " buttons on one line")
            head = g.evaluate("""()=>new Set([...document.querySelectorAll('.tnav a')].map(a=>Math.round(a.getBoundingClientRect().top+a.getBoundingClientRect().height/2))).size"""); chk(head == 1, t + " header links on one row")
            if lang == "ar":
                g.goto(B + path); g.wait_for_selector(".ev")
                txt = g.evaluate("""()=>{const c=document.querySelector('main').cloneNode(true);c.querySelectorAll('bdi,script').forEach(e=>e.remove());return c.textContent}""")
                m = re.search(r"\S*[0-9]\S*", txt.replace("contact@arabianmethod.com", "")); chk(not m, t + f" Arabic digits {m and m.group(0)}")
            g.goto(B + path); g.wait_for_selector(".ev"); g.screenshot(path=f"/tmp/cal_{lang}_{w}.png", full_page=True)
            chk(g.evaluate("document.documentElement.scrollWidth<=innerWidth"), t + " still no sideways scroll")
            cut = g.evaluate("""()=>[...document.querySelectorAll('.ev')].filter(e=>{const a=e.querySelector('.evt').getBoundingClientRect(),b=e.querySelector('.eva').getBoundingClientRect();return Math.min(a.right,b.right)-Math.max(a.left,b.left)>1||e.querySelector('.evd').getBoundingClientRect().width<170}).length"""); chk(cut == 0, t + f" rows do not collide ({cut})")
            txt = g.inner_text("body"); chk(not re.search("[\u2013\u2014]", txt), t + " no dashes")
            chk(not errs, t + f" no script errors {errs}")
            c.close()
    b.close()
print(f"{ok} of {ok+bad}"); sys.exit(1 if bad else 0)
