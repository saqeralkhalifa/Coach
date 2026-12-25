# Page test for steps T3 and T4 (24 December 2026). Made-up members and a stand-in database (fakesb.js); nothing live is read.
# T3: the generated distance, race and hub pages in both languages at 390 and 1440 pixels, and a search page link opening the
#     preview of the home page set to its distance and race date.
# T4: the invitation code and the group code travel with a registration; a kept code is claimed once after sign-in; the
#     invitation card on Profile; the share buttons on the race estimate and the race plan; the group invitation reaching
#     a member whose confirmation link opened in another browser, through to Join.
import asyncio, json, sys, os, datetime as dt, http.server, threading, functools
from playwright.async_api import async_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else "/tmp/t3t4-shots"; os.makedirs(SHOTS, exist_ok=True)
FAKE = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "fakesb.js")).read()
UID = "00000000-0000-0000-0000-0000000000aa"
NOW = "2026-12-24T07:00:00Z"
DATE_JS = "(function(){var R=Date,N=%d;function F(){if(arguments.length===0)return new R(N);return new (Function.prototype.bind.apply(R,[null].concat([].slice.call(arguments))))();}F.prototype=R.prototype;F.now=function(){return N};F.parse=R.parse;F.UTC=R.UTC;window.Date=F;})();"
WEEK = {"week": [{"day": "2026-12-25", "sessions": [{"sport": "run", "minutes": 40, "intensity": "easy", "title_en": "Easy run", "title_ar": "جري سهل", "purpose_en": "Builds the base.", "purpose_ar": "تبني الأساس."}]},
                 {"day": "2026-12-26", "sessions": []}, {"day": "2026-12-27", "sessions": [{"sport": "run", "minutes": 45, "intensity": "hard", "title_en": "Threshold run", "title_ar": "جري العتبة", "purpose_en": "Raises the pace you can hold.", "purpose_ar": "ترفع السرعة التي تحتفظ بها."}]},
                 {"day": "2026-12-28", "sessions": []}, {"day": "2026-12-29", "sessions": [{"sport": "run", "minutes": 70, "intensity": "easy", "title_en": "Long run", "title_ar": "جري طويل", "purpose_en": "Builds endurance.", "purpose_ar": "تبني التحمل."}]},
                 {"day": "2026-12-30", "sessions": []}, {"day": "2026-12-31", "sessions": []}], "notes": []}
def seed(lang, signed=True, meta=None, prof_extra=None, rpc=None, flags=("g1", "g2", "g3", "g4")):
    prof = dict(user_id=UID, full_name="Test Member", status="active", lang=lang, country="Bahrain", birth_year=1990, race_distance="marathon", race_name="Doha Marathon by Ooredoo", race_date="2027-01-15",
                years_training="3to5", weekly_hours=7, train_days=["Sat", "Sun", "Mon", "Wed", "Thu", "Fri"], swim_days=[], long_day="Fri", progress_marks=True, first_plan_approved=True, paid_until="2099-01-01",
                other_races=[], consent_version="x", founding_no=7, training_method="am", invite_code="k7m2p9x4", invited_by=None)
    prof.update(prof_extra or {})
    P = [dict(id=7, user_id=UID, week_start="2026-12-18", status="approved", phase="peak", week_index=7, weeks_to_race=4, is_recovery=False, is_taper=False, coach_note_en="A steady week.", coach_note_ar="أسبوع ثابت.", approved_at="2026-12-17T05:00:00Z", created_at="2026-12-17T04:00:00Z")]
    S = [dict(id=700 + i, plan_id=7, user_id=UID, day=d, sport="run", kind="easy", intensity="easy", minutes=40, title_en="Easy run", title_ar="جري سهل", steps=[]) for i, d in enumerate(["2026-12-18", "2026-12-20", "2026-12-22", "2026-12-24"])]
    tables = dict(profiles=[prof], plans=P, sessions=S, workouts=[], session_done=[], feature_flags=[dict(name=n, enabled=True) for n in flags], consents=[dict(id=1, user_id=UID, kind="terms", version="2026-12-22", lang="en", given_at="2026-12-23T00:00:00Z", created_at="2026-12-23T00:00:00Z", withdrawn_at=None)], admins=[],
                  predictions=[dict(user_id=UID, race_distance="marathon", low_s=12600, mid_s=13200, high_s=13800, history=[])],
                  race_plans=[dict(id=1, user_id=UID, race_date="2027-01-15", created_at="2026-12-23T00:00:00Z", content=dict(en=["Start at an easy pace for the first 5 km."], ar=["ابدأ بإيقاع سهل في أول ٥ كم."]))],
                  fitness_results=[], race_results=[], badges=[])
    user = dict(id=UID, email="member@example.invalid", email_confirmed_at="2026-12-24T06:00:00Z", user_metadata=meta or {}, app_metadata={}, created_at="2026-12-24T06:00:00Z") if signed else None
    base_rpc = {"progress_summary": dict(weeks_in_row=0, total_kept=0, spares=1, level=0, badges=[], medals=[]), "my_invites": dict(code="k7m2p9x4", joined=2, finished=1),
                "group_view": [], "challenge_view": [], "challenge_open": [], "group_preview": dict(name="Riffa Runners", members=4, joined=False, full=False), "invite_claim": True, "group_join": True,
                "founding_places_left": 80, "my_plan_waiting": None}
    base_rpc.update(rpc or {})
    return dict(user=user, tables=tables, rpc=base_rpc)

async def run():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8095), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    B = "http://127.0.0.1:8095"
    ok = bad = 0
    def chk(name, cond, extra=""):
        nonlocal ok, bad
        ok += 1 if cond else 0; bad += 0 if cond else 1
        print(("PASS " if cond else "FAIL ") + name + ("  " + str(extra) if extra != "" else ""))
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        async def page(width, lang, sd, preview_hits=None):
            ctx = await br.new_context(viewport=dict(width=width, height=844), locale="en-GB", timezone_id="Asia/Bahrain")
            ms = int(dt.datetime.fromisoformat(NOW.replace("Z", "+00:00")).timestamp() * 1000)
            await ctx.add_init_script(DATE_JS % ms)
            if sd is not None: await ctx.add_init_script("window.__SEED=" + json.dumps(sd) + ";try{localStorage.setItem('am-lang','%s');}catch(e){}" % lang)
            async def route(r):
                u = r.request.url
                if "supabase-js" in u: return await r.fulfill(status=200, body=FAKE, content_type="application/javascript")
                if "/functions/v1/plan-preview" in u:
                    if preview_hits is not None: preview_hits.append(json.loads(r.request.post_data or "{}"))
                    return await r.fulfill(status=200, body=json.dumps(WEEK), content_type="application/json", headers={"Access-Control-Allow-Origin": "*"})
                if u.startswith(B): return await r.continue_()
                return await r.fulfill(status=204, body="")
            await ctx.route("**/*", route)
            pg = await ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            return ctx, pg, errs
        over = "() => document.documentElement.scrollWidth > window.innerWidth + 1"
        # the section menu of the app pages: choose the entry that shows the whole page, as a member would
        WHOLE = "() => { document.querySelectorAll('.tochide').forEach(x => x.classList.remove('tochide')); const b = [...document.querySelectorAll('button, a')].find(x => /^(Show the whole page|Whole page|اعرض الصفحة كاملة|الصفحة كاملة)$/.test((x.textContent||'').trim())); if(b) b.click(); }"

        # T3: generated pages
        for width in (390, 1440):
            for path in ("/plans/", "/ar/plans/", "/plans/marathon/", "/ar/plans/70-3-triathlon/", "/races/doha-marathon-by-ooredoo-2027/", "/ar/races/doha-marathon-by-ooredoo-2027/", "/races/alula-trail-race-100-km-2027/"):
                ctx, pg, errs = await page(width, "en", None)
                await pg.goto(B + path)
                await pg.wait_for_selector("main")
                chk(f"{path} at {width}: no script error and no sideways scroll", not errs and not await pg.evaluate(over), errs)
                if "/races/" in path:
                    t = await pg.text_content("#wk")
                    chk(f"{path} at {width}: weeks line shown", bool(t and t.strip()) and await pg.is_visible("#wk"), t)
                if width == 390 and path in ("/plans/marathon/", "/ar/races/doha-marathon-by-ooredoo-2027/", "/ar/plans/"):
                    await pg.screenshot(path=os.path.join(SHOTS, "t3" + path.replace("/", "_") + ".png"), full_page=False)
                await ctx.close()

        # T3: a search page link opens the preview set to its distance and date
        for lang in ("en", "ar"):
            hits = []
            ctx, pg, errs = await page(390, lang, seed(lang, signed=False), hits)
            await pg.goto(B + "/races/doha-marathon-by-ooredoo-2027/" if lang == "en" else B + "/ar/races/doha-marathon-by-ooredoo-2027/")
            href = await pg.get_attribute(".close a.btn", "href")
            await pg.goto(B + href.replace("/?", "/index.html?"))
            await pg.wait_for_function("() => { const r = document.getElementById('pvLine'); return r && r.children.length && !r.querySelector('.pvtag.sample') && document.querySelector('#pvDist [aria-pressed=true]'); }", timeout=15000)
            pressed = await pg.get_attribute("#pvDist [aria-pressed=true]", "data-v")
            chk(f"preview preset ({lang}): the week loads for the marathon on 15 January 2027", hits and hits[0].get("distance") == "marathon" and hits[0].get("date") == "2027-01-15" and pressed == "marathon", hits)
            chk(f"preview preset ({lang}): no script error", not errs, errs)
            await ctx.close()

        # T4: registration carries the invitation code and the group code
        for lang in ("en", "ar"):
            ctx, pg, errs = await page(390, lang, seed(lang, signed=False))
            await pg.goto(B + f"/index.html?lang={lang}&ref=ab3de5fg#overview")
            await pg.goto(B + f"/index.html?lang={lang}&group=k7m2p9x4qa#register")
            await pg.wait_for_selector("#regForm", state="visible")
            await pg.fill("#r-name", "Sara Test"); await pg.fill("#r-email", "sara@example.invalid"); await pg.fill("#r-pass", "a-long-pass-2026x"); await pg.fill("#r-pass2", "a-long-pass-2026x"); await pg.fill("#r-year", "1990")
            for c in ("c-age", "c-terms", "c-health", "c-transfer", "c-ai"): await pg.check("#" + c)
            await pg.click("#regForm button[type=submit]")
            await pg.wait_for_function("() => !!window.__SIGNUP", timeout=10000)
            d = await pg.evaluate("() => window.__SIGNUP.options.data")
            chk(f"registration ({lang}) sends ref and group in the account metadata", d.get("ref") == "ab3de5fg" and d.get("group") == "k7m2p9x4qa", {k: d.get(k) for k in ("ref", "group")})
            await ctx.close()

        # T4: a kept code is claimed once after sign-in; not when the inviter was already recorded
        for case in ("claim", "recorded", "own"):
            meta = {"ref": "ab3de5fg"} if case != "own" else {"ref": "k7m2p9x4"}
            extra = {"invited_by": "00000000-0000-0000-0000-0000000000bb"} if case == "recorded" else {}
            ctx, pg, errs = await page(390, "en", seed("en", meta=meta, prof_extra=extra))
            await pg.goto(B + "/index.html?lang=en#week")
            await pg.wait_for_timeout(2500)
            calls = await pg.evaluate("() => (window.__RPC || []).filter(x => x[0] === 'invite_claim')")
            upd = await pg.evaluate("() => window.__UPD || []")
            cleared = any((u.get("data") or {}).get("ref", "x") is None for u in upd)
            if case == "claim": chk("signed in with a kept code: invite_claim called once with it, then the code is cleared", len(calls) == 1 and calls[0][1].get("p_code") == "ab3de5fg" and cleared, calls)
            elif case == "recorded": chk("inviter already recorded at registration: no claim, the code is cleared", not calls and cleared, calls)
            else: chk("a member's own code is never claimed", not calls and cleared, calls)
            await ctx.close()
        # an error from the database keeps the code for the next visit (before the migration is applied)
        ctx, pg, errs = await page(390, "en", seed("en", meta={"ref": "ab3de5fg"}, rpc={"invite_claim": {"__error": "function does not exist"}, "my_invites": {"__error": "function does not exist"}}))
        await pg.goto(B + "/index.html?lang=en#profile")
        await pg.wait_for_timeout(2500)
        upd = await pg.evaluate("() => window.__UPD || []")
        chk("database error: the code is kept, and Profile shows no invitation card", not any((u.get("data") or {}).get("ref", "x") is None for u in upd) and not await pg.is_visible("#inviteCard"), upd)
        chk("database error: no script error", not errs, errs)
        await ctx.close()

        # T4: the invitation card on Profile, and the share buttons on Progress
        for width in (390, 1440):
            for lang in ("en", "ar"):
                ctx, pg, errs = await page(width, lang, seed(lang, rpc={"progress_summary": dict(weeks_in_row=2, total_kept=4, spares=1, level=1, badges=[dict(kind="first_week", earned_at="2026-12-20")], medals=[])}))
                await pg.goto(B + f"/index.html?lang={lang}#profile")
                await pg.wait_for_selector("#inviteCard:not([hidden])", state="attached", timeout=10000)
                await pg.wait_for_timeout(600)
                await pg.evaluate(WHOLE)
                link = await pg.input_value("#invLink"); cnt = await pg.text_content("#invCount")
                chk(f"Profile invitation card ({lang}, {width})", link.startswith("https://arabianmethod.com/?ref=k7m2p9x4") and ("2 athletes" in cnt or "رياضيان" in cnt), [link, cnt])
                chk(f"Profile ({lang}, {width}): no script error, no sideways scroll", not errs and not await pg.evaluate(over), errs)
                if width == 390:
                    el = await pg.query_selector("#inviteCard"); await el.scroll_into_view_if_needed(); await el.screenshot(path=os.path.join(SHOTS, f"t4_invite_{lang}.png"))
                await pg.goto(B + f"/index.html?lang={lang}#raceplan")
                await pg.wait_for_timeout(2000)
                await pg.evaluate(WHOLE)
                n = await pg.evaluate("() => document.querySelectorAll('#predCard button, #rpBody button').length")
                shown = await pg.evaluate("() => document.querySelector('#predCard .predv') && document.querySelector('#rpBody .card') ? 1 : 0")
                chk(f"Progress ({lang}, {width}): estimate and race plan show, with no share buttons", n == 0 and shown == 1, [n, shown])
                fold = await pg.query_selector("#shareFold")
                chk(f"Progress ({lang}, {width}): sharing an earned mark is closed until tapped", fold is not None and not await pg.is_visible("#pgShareSel"))
                await pg.click("#shareFold > summary"); names = await pg.evaluate("() => [...document.querySelectorAll('#shareFold button')].map(b => b.textContent)")
                chk(f"Progress ({lang}, {width}): share button names", names == (["Share to a story", "Share as a post"] if lang == "en" else ["شارك في القصص", "شارك في منشور"]) and await pg.is_visible("#pgShareSel"), names)
                if width == 390:
                    await (await pg.query_selector("#pgShare")).screenshot(path=os.path.join(SHOTS, f"share_{lang}.png"))
                    await (await pg.query_selector("#predCard")).screenshot(path=os.path.join(SHOTS, f"pred_{lang}.png"))
                    await pg.evaluate("() => { window.__shots = []; const o = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function(cb, t){ window.__shots.push(this.width + 'x' + this.height); }; }")
                    for b in await pg.query_selector_all("#shareFold button"): await b.click()
                    await pg.wait_for_function("() => window.__shots.length === 2", timeout=10000)
                    sz = await pg.evaluate("() => window.__shots"); chk(f"share images drawn ({lang})", sorted(sz) == ["1080x1080", "1080x1920"], sz)
                chk(f"Progress ({lang}, {width}): no script error, no sideways scroll", not errs and not await pg.evaluate(over), errs)
                await ctx.close()

        # T4: a registration through a group link, confirmed in another browser (no localStorage), reaches the invitation and joins
        for lang in ("en", "ar"):
            ctx, pg, errs = await page(390, lang, seed(lang, meta={"group": "k7m2p9x4qa"}))
            await pg.goto(B + f"/index.html?lang={lang}#week")
            await pg.wait_for_selector("#groupInvCard", state="visible", timeout=10000)
            chk(f"group invitation notice on My week ({lang})", True)
            await pg.click("#groupInvCard a.btn")
            await pg.wait_for_selector("#gJoinOk", timeout=10000)
            await pg.evaluate(WHOLE)
            await pg.check("#gJoinOk")
            await pg.click("text=" + ("Join the group" if lang == "en" else "انضم إلى المجموعة"))
            await pg.wait_for_timeout(800)
            calls = await pg.evaluate("() => (window.__RPC || []).filter(x => x[0] === 'group_join')")
            upd = await pg.evaluate("() => window.__UPD || []")
            chk(f"group join after confirmation in another browser ({lang})", len(calls) == 1 and calls[0][1].get("p_code") == "k7m2p9x4qa" and any((u.get("data") or {}).get("group", "x") is None for u in upd), calls)
            chk(f"group flow ({lang}): no script error", not errs, errs)
            await ctx.close()
        await br.close()
    print(f"{ok} of {ok + bad} passed")
    return bad
sys.exit(1 if asyncio.run(run()) else 0)
