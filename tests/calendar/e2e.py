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
            chk(n(".kinds button") == 3 and g.get_attribute('.kinds [data-kind="e"]', "aria-pressed") == "true", t + " three tabs, opening on events")
            if w < 900:
                chk(not g.is_visible("#month"), t + " month behind a button on phones")
                if h == 844: chk(g.evaluate("document.querySelector('.ev').getBoundingClientRect().top") < h - 60, t + " first event on the first screen")
                g.click("[data-mv]"); chk(g.is_visible("#month"), t + " month view opens")
            else: chk(g.is_visible("#month") and not g.is_visible("[data-mv]"), t + " month always shown on a computer")
            g.fill("#q", "ooredoo doha"); chk(n(".ev") == 1 and "Ooredoo" in g.inner_text(".ev"), t + " search by name")
            g.fill("#q", "burj"); chk(n(".ev") == 1, t + " search by part of a name"); chk("q=burj" in g.url, t + " search kept in the address")
            g.fill("#q", "الدوحه"); chk(n(".ev") >= 1, t + " Arabic search on both pages"); g.fill("#q", "zzzz"); chk(n(".ev") == 0 and g.locator(".none:visible").count() == 1, t + " nothing found is said")
            g.click("[data-clearq]"); chk(n(".ev") > 25, t + " search cleared")
            sub(J).locator("button").click(); chk(n(".dayg") == 1 and g.locator('.it a[href="https://burj2burj.com"]').count() == 1, t + " name opens the day"); g.click("[data-clear]")
            chk(("January 2027" if lang == "en" else "يناير") in g.inner_text(".mhead h2"), t + " opens on January")
            g.click("[data-m]"); chk(("February 2027" if lang == "en" else "فبراير") in g.inner_text(".mhead h2") and n(".ev") >= 6, t + " next month's events"); g.click('[data-go="-1"]')
            g.click('.kinds [data-kind="e"]'); chk(n(".tag.t") == 0 and n(".ev") > 25, t + " events only")
            g.click('.kinds [data-kind="t"]'); chk(n(".tag.e") == 0 and n(".ev") == 0 and n(".dayg") == 7, t + " training only")
            chk("show=t" in g.url, t + " choice kept in the address")
            g.click("[data-more]"); chk(n(".dayg") == 14, t + " more days")
            g.click('.kinds [data-kind="e"]'); g.click('[data-c="Bahrain"]')
            g.click('.grid [data-d="2027-01-08"]'); chk(n(".dayg") == 1, t + " one day shown")
            chk(g.locator('.it a[href="https://www.tathaker.co/EventDetail/AHM2027"]').count() == 1, t + " registration link")
            chk(g.locator('.it a.tp').count() >= 1, t + " training plan link")
            chk(g.locator('.it .pl a[href*="google.com/maps"]').count() >= 1, t + " map link")
            chk(("7:00 AM" if lang == "en" else "٧:٠٠ صباحا") in g.inner_text("#list"), t + " start time")
            g.click("[data-clear]"); chk(n(".ev") > 3, t + " back to the list")
            g.click('[data-c="Kuwait"]'); g.click('.kinds [data-kind="t"]')
            days = g.inner_text("#list"); first = g.locator(".dayg h3").first.inner_text()
            chk("30" not in first and "٣٠" not in first, t + " cancelled runs hidden")
            g.click('.kinds [data-kind="e"]'); g.click('[data-c="Qatar"]'); g.click('.grid [data-d="2027-01-15"]')
            chk(n(".so") == 1 and n(".go.r") == 0, t + " sold out shown")
            g.click("[data-clear]"); g.click('[data-c=""]'); g.click('.kinds [data-kind="t"]'); g.check("#women"); chk(n(".it") > 0 and n(".it") == g.locator(".it", has_text="Women only" if lang == "en" else "للسيدات فقط").count(), t + " women only")
            g.uncheck("#women"); g.click('.kinds [data-kind="e"]'); g.select_option("#sport", "swim"); chk(n(".ev") >= 2, t + " swimming"); g.select_option("#sport", "")
            g.evaluate("scrollTo(0,0)"); g.click('[data-go="1"]'); chk(("February" if lang == "en" else "فبراير") in g.inner_text(".mhead h2"), t + " next month")
            g.click('[data-go="-1"]')
            # time chips
            g.click('[data-when="30"]'); a30 = n(".ev"); chk(a30 > 20 and "when=30" in g.url, t + f" next 30 days ({a30})")
            g.click('[data-when="weekend"]'); chk(n(".ev") >= 3 and n(".ev") < a30, t + f" this weekend ({n('.ev')})")
            g.click('[data-when="today"]'); chk(n(".ev") <= 2, t + " today"); g.click('[data-when="today"]'); chk(n(".ev") > 25, t + " chip pressed again clears it")
            # city filter follows the country
            g.click('[data-c="United Arab Emirates"]'); cities = g.locator("#city option").all_inner_texts(); chk(len(cities) > 5 and not any("Doha" in c or "الدوحة" in c for c in cities), t + " cities of the chosen country")
            g.select_option("#city", "Abu Dhabi"); chk(n(".ev") >= 1 and all(("Abu Dhabi" in x or "أبوظبي" in x) for x in g.locator(".ev .evp").all_inner_texts()) and "city=Abu" in g.url, t + " city filter")
            g.click('[data-c=""]'); chk(g.input_value("#city") == "", t + " city cleared with the country")
            # day details: add to calendar and share
            sub(D).locator("button").click()
            with g.expect_download() as dl: g.locator(".it [data-ics]").first.click()
            ics = open(dl.value.path()).read(); chk("BEGIN:VEVENT" in ics and "DTSTART" in ics and "SUMMARY:" in ics, t + " calendar file")
            chk(g.locator(".it [data-share]").count() >= 1 and g.locator('.it h4 a[href*="/calendar/events/"]').count() >= 1, t + " share and event page link"); g.click("[data-clear]")
            # groups tab
            g.click('.kinds [data-kind="g"]'); vis = lambda: g.locator(".gc:visible").count()
            chk(vis() > 35 and not g.is_visible(".cal") and not g.is_visible(".when"), t + f" groups tab ({vis()})")
            g.click('[data-c="Kuwait"]'); chk(vis() == 4 and g.inner_text("#gcount").strip() in ("4", "٤"), t + f" groups by country ({vis()})"); g.click('[data-c=""]')
            g.fill("#q", "riyadh"); chk(4 <= vis() <= 12, t + f" groups search ({vis()})"); g.fill("#q", "")
            g.check("#women"); chk(1 <= vis() <= 8, t + " women's groups"); g.uncheck("#women")
            chk(g.locator(".gc .gd.y:visible").count() >= 5, t + " usual days on group cards")
            g.click('.kinds [data-kind="t"]'); g.click('#list [data-kind="g"]'); chk(vis() > 35, t + " link from training to groups"); g.click('.kinds [data-kind="e"]')
            # suggestion form
            sent = []
            g.route("**/rest/v1/calendar_suggestions", lambda r: (sent.append(r.request.post_data_json), r.fulfill(status=201, body="", headers={"access-control-allow-origin": "*"}))[1])
            g.click(".sug summary"); g.click("#sugform button[type=submit]"); chk("bad" in g.get_attribute("#sugmsg", "class") and not sent, t + " empty suggestion refused")
            g.fill('#sugform [name="name"]', "Test Runners"); g.fill('#sugform [name="link"]', "http://x.test"); g.click("#sugform button[type=submit]"); chk(not sent, t + " link must be https")
            g.fill('#sugform [name="link"]', "https://www.instagram.com/testrunners/"); g.select_option('#sugform [name="country"]', "Oman"); g.click("#sugform button[type=submit]"); g.wait_for_selector("#sugmsg.ok")
            chk(len(sent) == 1 and sent[0]["name"] == "Test Runners" and sent[0]["country"] == "Oman" and sent[0]["kind"] == "event" and "status" not in sent[0] and "website" not in sent[0], t + " suggestion sent")
            g.click(".sug summary"); g.evaluate("scrollTo(0,0)")
            small = g.evaluate("""()=>[...document.querySelectorAll('main button,.kinds button,.it .go,.eva .go,.evd,#q,.tnav a')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.height<43.5||r.width<38)}).length""")
            chk(small == 0, t + f" touch targets ({small} small)")
            wrap = g.evaluate("""()=>[...document.querySelectorAll('.it .go,.eva .go')].filter(e=>e.getBoundingClientRect().height>50).length"""); chk(wrap == 0, t + " buttons on one line")
            head = g.evaluate("""()=>new Set([...document.querySelectorAll('.tnav a')].filter(a=>a.getBoundingClientRect().width).map(a=>Math.round(a.getBoundingClientRect().top+a.getBoundingClientRect().height/2))).size"""); chk(head == 1, t + " header links on one row")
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
