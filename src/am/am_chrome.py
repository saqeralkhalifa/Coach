"""Shared header, footer, logo and Arabic-Indic digit helper for Triathlon Notables on arabianmethod.com.
Generated on 25 November 2026 from the refresh build tools (refresh-2026/build-tools/am_parts.py and ardigits.py),
so this tab uses the same header and footer markup as the coaching app, the legal pages and the 404 page.
Edit those two files and copy them here again rather than editing this file by hand."""

import re

AR_DIG = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")
MONEY = r"(?:US\$|\$)\s?\d[\d.,]*|\d[\d.,]*\s?(?:US\$|USD|BHD|دولار\w*|د\.ب)"
NUM = re.compile(r"(&#?[0-9A-Za-z]+;)|(" + MONEY + r")|(\d+(?:[.,]\d+)*%?)")

LATIN = re.compile(r"[A-Za-z]")
SKIP = " \u00a0\u2066\u2067\u2068\u2069\u200e\u200f"

def _latin_side(s, start, end):
    """True when the number sits inside a Latin name: the nearest letter before or after it is Latin."""
    i = start - 1
    while i >= 0 and s[i] in SKIP:
        i -= 1
    j = end
    while j < len(s) and s[j] in SKIP:
        j += 1
    return (i >= 0 and LATIN.match(s[i]) is not None) or (j < len(s) and LATIN.match(s[j]) is not None)

def _conv(m):
    if m.group(1) or m.group(2):
        return m.group(0)
    if _latin_side(m.string, m.start(3), m.end(3)):
        return m.group(0)
    out = m.group(3).translate(AR_DIG)
    out = re.sub(r"(?<=[٠-٩])\.(?=[٠-٩])", "٫", out)
    out = re.sub(r"(?<=[٠-٩]),(?=[٠-٩])", "٬", out)
    return out.replace("%", "٪")

def arabize_text(s):
    return NUM.sub(_conv, s)

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
TOK = re.compile(r"<!--.*?-->|<script\b.*?</script>|<style\b.*?</style>|<textarea\b.*?</textarea>|<[^>]*>", re.S | re.I)
ATTR = re.compile(r'([\w:-]+)\s*=\s*("([^"]*)"|\'([^\']*)\')')

def _attrs(tag):
    return {m.group(1).lower(): (m.group(3) if m.group(3) is not None else m.group(4)) for m in ATTR.finditer(tag)}

def arabize_html(html, root_arabic=False):
    out = []; pos = 0
    stack = [("#root", root_arabic, False)]   # (tag, arabic, frozen)
    for m in TOK.finditer(html):
        text = html[pos:m.start()]
        if text:
            tag, arabic, frozen = stack[-1]
            out.append(arabize_text(text) if arabic and not frozen else text)
        tok = m.group(0); out.append(tok); pos = m.end()
        if tok.startswith("<!--") or tok[:2].lower() in ("<!", "<?"):
            continue
        low = tok.lower()
        if low.startswith(("<script", "<style", "<textarea")):
            continue
        if tok.startswith("</"):
            name = re.match(r"</\s*([\w:-]+)", tok)
            if not name:
                continue
            name = name.group(1).lower()
            for k in range(len(stack) - 1, 0, -1):
                if stack[k][0] == name:
                    del stack[k:]
                    break
            continue
        nm = re.match(r"<\s*([\w:-]+)", tok)
        if not nm:
            continue
        name = nm.group(1).lower()
        if name in VOID or tok.rstrip().endswith("/>"):
            continue
        a = _attrs(tok)
        _, arabic, frozen = stack[-1]
        lang = a.get("lang") or a.get("data-lang")
        if lang == "ar":
            arabic = True
        elif lang == "en":
            arabic = False
        # dir="ltr" on an inner element marks text to leave as written; on <html> it is only the page default
        if (a.get("dir") == "ltr" and name != "html") or "money" in (a.get("class") or "").split():
            frozen = True
        stack.append((name, arabic, frozen))
    tail = html[pos:]
    tag, arabic, frozen = stack[-1]
    out.append(arabize_text(tail) if arabic and not frozen else tail)
    return "".join(out)




AR_DIG = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")
def ar(s):
    return s.translate(AR_DIG)

C = dict(night="#0F1B2D", night2="#16253B", nightLine="#2C3E5A", onNight="#EEE7DB", onNightMuted="#A7B3C6",
         gold="#E2A93B", acc="#8A5A00", line="#E5DED2", muted="#5B6472",
         disc_n={"swim": "#6FB7E9", "bike": "#8BD3A0", "run": "#E2A93B"},
         disc_l={"swim": "#2A6F9E", "bike": "#3A7A50", "run": "#8A5A00"},
         zones_n=["#6B7A90", "#9AA8BC", "#C9A45E", "#E2A93B", "#F7D58A"],
         zones_l=["#858E9B", "#5B6472", "#A8740F", "#8A5A00", "#5E3D00"])

def star(cls="plogo-star", color=C["gold"], size=None):
    sz = f' width="{size}" height="{size}"' if size else ""
    return (f'<svg class="{cls}" viewBox="0 0 32 32"{sz} aria-hidden="true"><g transform="translate(16 16)" fill="none" stroke="{color}" '
            f'stroke-width="2" stroke-linejoin="round"><rect x="-10" y="-10" width="20" height="20"/>'
            f'<rect x="-10" y="-10" width="20" height="20" transform="rotate(45)"/></g></svg>')

_ICON = {
 "run": '<circle cx="15.5" cy="4.5" r="2"/><path d="M14 8 L11.5 13.5 M14 8 L10.5 9.8 L8.6 12.4 M14 8 L16.6 10.6 L19.6 10.2 M11.5 13.5 L15 16.2 L14 21 M11.5 13.5 L8.8 17.6 L4.8 18.4"/>',
 "bike": '<circle cx="5.5" cy="16.5" r="3.5"/><circle cx="18.5" cy="16.5" r="3.5"/><path d="M5.5 16.5 L9.5 10 L11.5 16.5 Z M9.5 10 L16 10 L11.5 16.5 M16 10 L18.5 16.5 M9.5 10 L9 8 M7.5 8 H10.5 M16 10 L15.4 7.5 H18"/>',
 "swim": '<circle cx="17.5" cy="6.5" r="2"/><path d="M3.5 12.5 C 7 8.5, 11 8, 14.5 10.5 L 17 9"/><path d="M2 16.5 q 2.5 -2 5 0 t 5 0 t 5 0 t 5 0"/><path d="M2 20.5 q 2.5 -2 5 0 t 5 0 t 5 0 t 5 0"/>',
 "heart": '<path d="M12 20 C 6 15.5, 3 12.5, 3 8.8 A 4.4 4.4 0 0 1 12 6.6 A 4.4 4.4 0 0 1 21 8.8 C 21 12.5, 18 15.5, 12 20 Z"/><path d="M6.5 12 H9.5 L11 9.5 L13 14 L14.5 12 H17.5"/>',
 "watch": '<rect x="6" y="6" width="12" height="12" rx="3"/><path d="M9 6 L9.6 2.5 H14.4 L15 6 M9 18 L9.6 21.5 H14.4 L15 18 M12 9.5 V12 L13.8 13.2"/>',
 "sun": '<circle cx="12" cy="12" r="4"/><path d="M12 2.5 V5 M12 19 V21.5 M2.5 12 H5 M19 12 H21.5 M5.3 5.3 L7 7 M17 17 L18.7 18.7 M5.3 18.7 L7 17 M17 7 L18.7 5.3"/>',
 "menu": '<path d="M4 7h16M4 12h16M4 17h16"/>',
}
def icon(name, color, size=20, sw=1.8):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="{color}" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{_ICON[name]}</svg>')

def zone_chart(blocks, ramp, h=44, rtl=False, base=None, label="Session structure", w=600, cls="zones"):
    total = sum(m for m, z in blocks)
    x = 0.0; rects = []
    for m, z in blocks:
        bw = m / total * w
        bh = h * z / 5
        rx = x if not rtl else w - x - bw
        rects.append(f'<rect x="{rx + 0.5:.1f}" y="{h - bh:.1f}" width="{max(bw - 1.2, 0.8):.1f}" height="{bh:.1f}" rx="1.5" fill="{ramp[z - 1]}"/>')
        x += bw
    bl = f'<line x1="0" y1="{h + 0.5}" x2="{w}" y2="{h + 0.5}" stroke="{base}" stroke-width="1"/>' if base else ""
    return (f'<svg class="{cls}" viewBox="0 0 {w} {h + 1}" preserveAspectRatio="none" role="img" aria-label="{label}" '
            f'height="{h + 1}">{"".join(rects)}{bl}</svg>')

def route_svg(label):
    path = "M30 118 C 18 82, 52 40, 104 44 S 178 18, 226 46 S 292 104, 246 122 S 158 116, 112 126 S 42 142, 30 118 Z"
    return (f'<svg class="route" viewBox="0 0 300 150" role="img" aria-label="{label}">'
            f'<path d="{path}" fill="none" stroke="{C["nightLine"]}" stroke-width="8" stroke-linejoin="round"/>'
            f'<path class="draw" d="{path}" fill="none" stroke="{C["gold"]}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="0"/>'
            f'<circle cx="30" cy="118" r="7" fill="{C["night2"]}" stroke="{C["gold"]}" stroke-width="3"/></svg>')

HR = [108, 114, 119, 124, 127, 129, 130, 131, 132, 131, 133, 132, 134, 133, 131, 132, 134, 135, 133, 132, 131, 133, 134, 132, 130, 131, 133, 132, 130, 128, 126, 123, 120]
def hr_svg(label, rtl=False, w=300, h=64):
    y = lambda v: h - 6 - (v - 104) * (h - 14) / (139 - 104)
    n = len(HR) - 1
    pts = " ".join(f"{(n - i if rtl else i) * w / n:.1f},{y(v):.1f}" for i, v in enumerate(HR))
    cap = y(139)
    return (f'<svg class="hr" viewBox="0 0 {w} {h}" preserveAspectRatio="none" height="{h}" role="img" aria-label="{label}">'
            f'<line x1="0" y1="{cap:.1f}" x2="{w}" y2="{cap:.1f}" stroke="{C["onNightMuted"]}" stroke-width="1.2" stroke-dasharray="5 5"/>'
            f'<polyline points="{pts}" fill="none" stroke="{C["gold"]}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></svg>')

def L(en, a):
    """A bilingual pair inside the app page, shown by the html lang switch."""
    return f'<span data-lang="en">{en}</span><span data-lang="ar">{a}</span>'

# ---------------------------------------------------------------- app header and footer (index.html)
PRELOAD_SCRIPT = r"""<script>
/* First paint only: show the header for the sign-in kept in this browser, and keep the overview hidden when the link
   opens another page, until coach.js has checked the session and taken over. */
(function(){
  var s = false;
  try{ for(var i = 0; i < localStorage.length; i++){ var k = localStorage.key(i); if(/^sb-.*-auth-token$/.test(k)){ var v = JSON.parse(localStorage.getItem(k) || "null"); if(v && (v.access_token || (v.currentSession && v.currentSession.access_token))) s = true; } } }catch(e){}
  document.querySelectorAll("#tabs a[data-when], #apptabs a[data-when]").forEach(function(a){ var w = a.getAttribute("data-when"); a.hidden = w === "in" ? !s : w === "admin" ? true : s; });
  var at = document.getElementById("apptabs"); if(at) at.hidden = !s;
  var c = document.getElementById("navCta"); if(c) c.hidden = s;
  var h = (location.hash || "").slice(1).split(/[#&?]/)[0];
  if(/^(register|signin|week|raceplan|coach|connect|profile|membership|sponsor|admin|privacy|terms)$/.test(h)) document.documentElement.classList.add("pre");
})();
</script>"""

def app_header():
    rp = L("Race plan", "خطة السباق")
    notab = '<a href="/notables/" data-lang="en">Triathlon Notables</a><a href="/notables/ar" data-lang="ar">أعلام الترايثلون</a>'
    return f'''<header class="pnav" id="pnav"><div class="pnav-in">
  <a class="pbrand" href="#overview" data-go="overview">{star()}<span class="plock" data-lang="en">Arabian Method</span><span class="plock" data-lang="ar">المنهج العربي</span></a>
  <div class="ck-tabs" id="tabs">
    <nav class="hnav" aria-label="Main" data-aria-ar="الصفحات الرئيسية">
      <a href="#overview" data-go="overview" data-t="tabOverview" data-when="out"></a>
      <a href="#membership" data-go="membership" data-t="tabMembership" data-when="out"></a>
      <a href="/notables/" data-lang="en" data-when="out">Triathlon Notables</a><a href="/notables/ar" data-lang="ar" data-when="out">أعلام الترايثلون</a>
      <a href="#signin" data-go="signin" data-t="signin" data-when="out"></a>
      <a href="#week" data-go="week" data-t="tabWeek" data-when="in"></a>
      <a href="#coach" data-go="coach" data-t="tabCoach" data-when="in"></a>
      <a href="#raceplan" data-go="raceplan" data-when="in" id="rpTab">{rp}</a>
      <a href="#profile" data-go="profile" data-t="tabProfile" data-when="in"></a>
    </nav>
    <div class="hpanel" id="hpanel" hidden>
      <nav aria-label="All pages" data-aria-ar="كل الصفحات">
        <a class="btn gold" href="#register" data-go="register" data-when="out">{L("Start free", "ابدأ مجانا")}</a>
        <a href="#week" data-go="week" data-t="tabWeek" data-when="in"></a>
        <a href="#coach" data-go="coach" data-t="tabCoach" data-when="in"></a>
        <a href="#raceplan" data-go="raceplan" data-when="in">{rp}</a>
        <a href="#connect" data-go="connect" data-t="tabConnect" data-when="in"></a>
        <a href="#profile" data-go="profile" data-t="tabProfile" data-when="in"></a>
        <a href="#admin" data-go="admin" data-t="tabAdmin" data-when="admin"></a>
        <a href="#overview" data-go="overview" data-t="tabOverview"></a>
        <a href="#signin" data-go="signin" data-t="signin" data-when="out"></a>
        <a href="#membership" data-go="membership" data-t="tabMembership"></a>
        {notab}
        <a href="mailto:contact@arabianmethod.com">{L("Contact", "تواصل معنا")}</a>
      </nav>
    </div>
  </div>
  <div class="pnav-r">
    <a class="hlang" id="langToggle2" href="?lang=ar#overview" hreflang="ar"><span data-lang="en" lang="ar">العربية</span><span data-lang="ar" lang="en">English</span></a>
    <a class="btn gold" id="navCta" href="#register" data-go="register">{L("Start free", "ابدأ مجانا")}</a>
    <button class="hmenu" id="menuBtn" type="button" aria-expanded="false" aria-controls="hpanel">{icon("menu", "currentColor", 20, 1.8)}<span class="vh">{L("Menu", "القائمة")}</span></button>
  </div>
</div></header>
<nav class="apptabs" id="apptabs" aria-label="Your training" data-aria-ar="تدريبك" hidden>
  <a href="#week" data-go="week" data-t="tabWeek" data-when="in"></a>
  <a href="#coach" data-go="coach" data-t="tabCoach" data-when="in"></a>
  <a href="#raceplan" data-go="raceplan" data-when="in">{rp}</a>
  <a href="#profile" data-go="profile" data-t="tabProfile" data-when="in"></a>
</nav>
''' + PRELOAD_SCRIPT

def app_footer():
    return f'''<footer class="site"><div class="ck-wrap">
  <div class="foot">
    <div class="fbrand">
      <span class="fname">{star("", C["gold"], 28)}{L("Arabian Method", "المنهج العربي")}</span>
      <p class="contact-line">{L("Questions or inquiries:", "للأسئلة والاستفسارات:")} <a class="fmail" href="mailto:contact@arabianmethod.com" dir="ltr">contact@arabianmethod.com</a></p>
    </div>
    <nav class="fnav" aria-label="Footer" data-aria-ar="روابط أسفل الصفحة">
      <a href="#overview" data-go="overview" data-t="tabOverview"></a>
      <a href="#membership" data-go="membership" data-t="tabMembership"></a>
      <a href="/notables/" data-lang="en">Triathlon Notables</a><a href="/notables/ar" data-lang="ar">أعلام الترايثلون</a>
      <a href="#privacy" data-go="privacy">{L("Privacy notice", "إشعار الخصوصية")}</a>
      <a href="#terms" data-go="terms">{L("Terms and medical disclaimer", "الشروط وإخلاء المسؤولية الطبية")}</a>
    </nav>
  </div>
  <p class="copy">{L("© 2026 Arabian Method", ar("© 2026 المنهج العربي"))}</p>
</div></footer>'''

# ---------------------------------------------------------------- static header and footer (legal, 404, Notables)
NAV = {
 "en": dict(overview="Overview", membership="Membership", notables="Triathlon Notables", signin="Sign in", week="My week",
            coach="Coach", raceplan="Race plan", connect="Check-in and watch", profile="Profile", contact="Contact",
            start="Start free", menu="Menu", main="Main", all="All pages", foot="Footer", privacy="Privacy notice",
            terms="Terms and medical disclaimer", name="Arabian Method", ask="Questions or inquiries:", other="العربية",
            copy="© 2026 Arabian Method"),
 "ar": dict(overview="نظرة عامة", membership="الاشتراك", notables="أعلام الترايثلون", signin="تسجيل الدخول", week="أسبوعي",
            coach="المدرب", raceplan="خطة السباق", connect="التسجيل اليومي والساعة", profile="الملف", contact="تواصل معنا",
            start="ابدأ مجانا", menu="القائمة", main="الصفحات الرئيسية", all="كل الصفحات", foot="روابط أسفل الصفحة",
            privacy="إشعار الخصوصية", terms="الشروط وإخلاء المسؤولية الطبية", name="المنهج العربي", ask="للأسئلة والاستفسارات:",
            other="English", copy=ar("© 2026 المنهج العربي")),
}
def notables_href(lang):
    return "/notables/" if lang == "en" else "/notables/ar"
def legal_href(lang, kind):
    return f"/legal_{lang}.html#{'privacy' if kind == 'privacy' else 'terms'}-{lang}"

def static_header(lang, other_href, current=None):
    """current: 'notables' or None. other_href: the same page in the other language."""
    n = NAV[lang]; o = "ar" if lang == "en" else "en"
    app = lambda v: f"/?lang={lang}#{v}"
    cur = lambda k: ' aria-current="page"' if current == k else ""
    return f'''<header class="pnav" id="pnav"><div class="pnav-in">
  <a class="pbrand" href="{app("overview")}">{star()}<span class="plock">{n["name"]}</span></a>
  <div class="ck-tabs" id="tabs">
    <nav class="hnav" aria-label="{n["main"]}">
      <a href="{app("overview")}" data-when="out">{n["overview"]}</a>
      <a href="{app("membership")}" data-when="out">{n["membership"]}</a>
      <a href="{notables_href(lang)}" data-when="out"{cur("notables")}>{n["notables"]}</a>
      <a href="{app("signin")}" data-when="out">{n["signin"]}</a>
      <a href="{app("week")}" data-when="in" hidden>{n["week"]}</a>
      <a href="{app("coach")}" data-when="in" hidden>{n["coach"]}</a>
      <a href="{app("raceplan")}" data-when="in" hidden>{n["raceplan"]}</a>
      <a href="{app("profile")}" data-when="in" hidden>{n["profile"]}</a>
    </nav>
    <div class="hpanel" id="hpanel" hidden>
      <nav aria-label="{n["all"]}">
        <a class="btn gold" href="{app("register")}" data-when="out">{n["start"]}</a>
        <a href="{app("week")}" data-when="in" hidden>{n["week"]}</a>
        <a href="{app("coach")}" data-when="in" hidden>{n["coach"]}</a>
        <a href="{app("raceplan")}" data-when="in" hidden>{n["raceplan"]}</a>
        <a href="{app("connect")}" data-when="in" hidden>{n["connect"]}</a>
        <a href="{app("profile")}" data-when="in" hidden>{n["profile"]}</a>
        <a href="{app("overview")}">{n["overview"]}</a>
        <a href="{app("signin")}" data-when="out">{n["signin"]}</a>
        <a href="{app("membership")}">{n["membership"]}</a>
        <a href="{notables_href(lang)}"{cur("notables")}>{n["notables"]}</a>
        <a href="mailto:contact@arabianmethod.com">{n["contact"]}</a>
      </nav>
    </div>
  </div>
  <div class="pnav-r">
    <a class="hlang" href="{other_href}" hreflang="{o}" lang="{o}">{n["other"]}</a>
    <a class="btn gold" id="navCta" href="{app("register")}" data-when="out">{n["start"]}</a>
    <button class="hmenu" id="menuBtn" type="button" aria-expanded="false" aria-controls="hpanel" aria-label="{n["menu"]}">{icon("menu", "currentColor", 20, 1.8)}</button>
  </div>
</div></header>'''

def static_footer(lang):
    n = NAV[lang]
    return f'''<footer class="site"><div class="ck-wrap">
  <div class="foot">
    <div class="fbrand">
      <span class="fname">{star("", C["gold"], 28)}{n["name"]}</span>
      <p class="contact-line">{n["ask"]} <a class="fmail" href="mailto:contact@arabianmethod.com" dir="ltr">contact@arabianmethod.com</a></p>
    </div>
    <nav class="fnav" aria-label="{n["foot"]}">
      <a href="/?lang={lang}#overview">{n["overview"]}</a>
      <a href="/?lang={lang}#membership">{n["membership"]}</a>
      <a href="{notables_href(lang)}">{n["notables"]}</a>
      <a href="{legal_href(lang, 'privacy')}">{n["privacy"]}</a>
      <a href="{legal_href(lang, 'terms')}">{n["terms"]}</a>
    </nav>
  </div>
  <p class="copy">{n["copy"]}</p>
</div></footer>'''

# The small script for static pages: the menu panel, and signed in or out from the stored Supabase session.
STATIC_SCRIPT = r'''<script>
(function(){
  var signed = false;
  try{ for(var i = 0; i < localStorage.length; i++){ var k = localStorage.key(i); if(/^sb-.*-auth-token$/.test(k)){ var v = JSON.parse(localStorage.getItem(k) || "null"); if(v && (v.access_token || (v.currentSession && v.currentSession.access_token))) signed = true; } } }catch(e){}
  document.querySelectorAll("[data-when]").forEach(function(a){ a.hidden = a.getAttribute("data-when") === "in" ? !signed : signed; });
  var btn = document.getElementById("menuBtn"), panel = document.getElementById("hpanel");
  if(!btn || !panel) return;
  function setOpen(o){ panel.hidden = !o; btn.setAttribute("aria-expanded", o ? "true" : "false"); }
  btn.addEventListener("click", function(e){ e.stopPropagation(); setOpen(panel.hidden); if(!panel.hidden){ var f = panel.querySelector("a:not([hidden])"); if(f) f.focus(); } });
  document.addEventListener("click", function(e){ if(!panel.hidden && !panel.contains(e.target)) setOpen(false); });
  document.addEventListener("keydown", function(e){ if(e.key === "Escape" && !panel.hidden){ setOpen(false); btn.focus(); } });
})();
</script>'''

# ---------------------------------------------------------------- landing hero
def sports_chips(lang):
    run = icon("run", C["acc"], 18)
    tri = f'<span class="icons">{icon("swim", C["acc"], 18)}{icon("bike", C["acc"], 18)}{icon("run", C["acc"], 18)}</span>'
    a, b = ("Running", "Triathlon") if lang == "en" else ("الجري", "الترايثلون")
    return f'<p class="sports"><span class="sp">{run}{a}</span><span class="sp">{tri}{b}</span></p>'

PLANNED_BLOCKS = [(12, 1), (3, 2)] + [(4, 4), (2, 1)] * 5 + [(13, 1)]
MC = {
 "en": dict(lab="Today, on your Garmin", group="Show the session", planned="Planned", after="After your check-in",
            a_title="Easy run, 40 min", chip1="Heart rate up to 139", chip2="Start before 6:30 am",
            route="Route of the morning run", hr="Heart rate during the run, under the 139 cap",
            cap1="Heart rate stayed under the 139 cap", cap2="Average 131",
            steps=[("5:40", "Daily check-in", "Slept badly again and my legs feel heavy."),
                   ("5:42", "Plan adjusted", "Three short nights in a row, so today's intervals become an easy 40 minute run."),
                   ("6:45", "After your run", "Easy all the way, average heart rate 131. Thursday stays as planned.")],
            p_title="Run intervals, 5 x 1 km", p_meta="58 min, with five hard kilometers",
            p_chart="Run intervals with five hard blocks",
            p_note="This was the plan before the check-in. Choose After your check-in to see what changed."),
 "ar": dict(lab="اليوم، على ساعة Garmin", group="اعرض الحصة", planned="المخطط لها", after="بعد تسجيلك اليومي",
            a_title=ar("جري سهل، 40 دقيقة"), chip1=ar("النبض حتى 139"), chip2=ar("ابدأ قبل 6:30 صباحا"),
            route="مسار الجري الصباحي", hr=ar("النبض أثناء الجري، تحت حد 139"),
            cap1=ar("بقي النبض تحت حد 139"), cap2=ar("المتوسط 131"),
            steps=[(ar("5:40"), "التسجيل اليومي", "نمت بشكل سيئ مرة أخرى وساقاي ثقيلتان."),
                   (ar("5:42"), "تعديل الخطة", ar("ثلاث ليال متتالية بنوم قليل، لذلك تتحول حصة الفترات اليوم إلى جري سهل لمدة 40 دقيقة.")),
                   (ar("6:45"), "بعد الجري", ar("سهل من البداية إلى النهاية، بمتوسط نبض 131. يبقى الخميس كما هو مخطط."))],
            p_title=ar("فترات جري 5 × 1 كم"), p_meta=ar("58 دقيقة، منها خمسة كيلومترات شاقة"),
            p_chart="فترات جري بخمس كتل شاقة",
            p_note="هذه هي الخطة قبل التسجيل اليومي. اختر «بعد تسجيلك اليومي» لترى ما تغير."),
}
def morning_card(lang):
    m = MC[lang]; rtl = lang == "ar"
    attrs = 'data-lang="en"' if lang == "en" else 'data-lang="ar" dir="rtl" lang="ar"'
    steps = "".join(f'<li><span class="tm">{tm}</span><span><span class="what">{w}</span><span class="say">{s}</span></span></li>' for tm, w, s in m["steps"])
    g = C["gold"]
    return f'''<div class="mcard" {attrs}>
      <div class="mc-top">
        <span class="mc-lab">{icon("watch", C["onNightMuted"], 18)}{m["lab"]}</span>
        <div class="mc-switch" role="group" aria-label="{m["group"]}"><button class="mc-btn" type="button" data-show="planned" aria-pressed="false">{m["planned"]}</button><button class="mc-btn" type="button" data-show="after" aria-pressed="true">{m["after"]}</button></div>
      </div>
      <div class="mc-pane" data-pane="after">
        <div class="mc-head"><p class="mc-title">{m["a_title"]}</p><span class="mc-chips"><span class="mc-chip">{icon("heart", g, 16)}{m["chip1"]}</span><span class="mc-chip">{icon("sun", g, 16)}{m["chip2"]}</span></span></div>
        {route_svg(m["route"])}
        <div>{hr_svg(m["hr"], rtl)}<p class="mc-cap"><span>{m["cap1"]}</span><b>{m["cap2"]}</b></p></div>
        <ol class="mc-steps">{steps}</ol>
      </div>
      <div class="mc-pane" data-pane="planned" hidden>
        <p class="mc-title">{m["p_title"]}</p>
        <span class="mc-meta">{icon("run", g, 18)}{m["p_meta"]}</span>
        {zone_chart(PLANNED_BLOCKS, C["zones_n"], 56, rtl, C["nightLine"], m["p_chart"])}
        <p class="mc-p">{m["p_note"]}</p>
      </div>
    </div>'''

HERO = {
 "en": dict(h1="Running and triathlon training that changes with your sleep, your sessions, the heat and your week.",
            lede="A training plan for your race that adjusts every day to your sleep, your workouts, the heat and your calendar, and goes straight to your watch."),
 "ar": dict(h1="تدريب للجري والترايثلون يتغير مع نومك وحصصك والحرارة وأسبوعك.",
            lede="خطة تدريب لسباقك تتكيف كل يوم مع نومك وتمارينك والحرارة وجدولك، وتصل مباشرة إلى ساعتك."),
}
FREE = ("Membership is free, and no payment details are needed.", "الاشتراك مجاني، ولا حاجة إلى أي بيانات دفع.")

def hero():
    e, a = HERO["en"], HERO["ar"]
    return f'''<header class="ck-hero" id="hero"><div class="hero-grid">
    <div>
      <div data-lang="en">
        {sports_chips("en")}
        <h1>{e["h1"]}</h1>
        <p class="lede">{e["lede"]}</p>
      </div>
      <div data-lang="ar" dir="rtl" lang="ar">
        {sports_chips("ar")}
        <h1>{a["h1"]}</h1>
        <p class="lede">{a["lede"]}</p>
      </div>
      <div class="ck-cta" id="heroCta"><a class="btn" href="#register" data-go="register">{L("Start free", "ابدأ مجانا")}</a><a class="btn ghost" href="#signin" data-go="signin" data-t="signin"></a></div>
      <p class="free">{L(*FREE)}</p>
      <a class="hero-link" href="#sponsor" data-go="sponsor">{L("Apply for sponsored training", "قدّم على التدريب المموَّل")}</a>
    </div>
    {morning_card("en")}
    {morning_card("ar")}
  </div></header>'''

# ---------------------------------------------------------------- the three sports
SWIM_BLOCKS = [(12, 1), (8, 2)] + [(3.4, 4), (0.6, 1)] * 10 + [(10, 1)]
BIKE_BLOCKS = [(15, 2), (20, 4), (5, 1), (20, 4), (10, 1)]
RUN_BLOCKS = PLANNED_BLOCKS
SPORTS = {
 "en": dict(eyebrow="Swim, bike and run", h2="How the plan treats each sport", cards=[
     ("swim", "Swim", "Swim sessions fall on your preferred swim days, and open water sessions are checked against the forecast sea temperature for that day.", SWIM_BLOCKS, "Threshold repeats, 10 x 200 m"),
     ("bike", "Bike", "Threshold intervals on the bike stay within two blocks of 20 minutes, and when the heat stays high the rides move onto an indoor trainer.", BIKE_BLOCKS, "Threshold, 2 x 20 min"),
     ("run", "Run", "Your weekly running time rises by no more than 10%, and athletes with less than a year of training get no intervals in their first four weeks.", RUN_BLOCKS, "Intervals, 5 x 1 km")]),
 "ar": dict(eyebrow="السباحة والدراجة والجري", h2="كيف تتعامل الخطة مع كل رياضة", cards=[
     ("swim", "السباحة", "تأتي حصص السباحة في أيام السباحة التي تفضلها، وتُراجع حصص المياه المفتوحة وفق توقعات حرارة البحر لذلك اليوم.", SWIM_BLOCKS, ar("تكرارات عتبة 10 × 200 م")),
     ("bike", "الدراجة", ar("لا تتجاوز فترات العتبة على الدراجة كتلتين مدة كل منهما 20 دقيقة، وعندما تبقى الحرارة مرتفعة تنتقل حصص الدراجة إلى جهاز التدريب الداخلي."), BIKE_BLOCKS, ar("عتبة 2 × 20 دقيقة")),
     ("run", "الجري", "لا يزيد وقت جريك الأسبوعي بأكثر من ١٠٪، ولا يحصل من تقل خبرته التدريبية عن سنة على حصص فترات في أسابيعه الأربعة الأولى.", RUN_BLOCKS, ar("فترات 5 × 1 كم"))]),
}
def sports_section():
    out = []
    for lang in ("en", "ar"):
        s = SPORTS[lang]; rtl = lang == "ar"
        attrs = 'data-lang="en"' if lang == "en" else 'data-lang="ar" dir="rtl" lang="ar"'
        cards = "".join(
            f'<div class="sportcard"><div class="sh"><span class="si">{icon(d, C["disc_n"][d], 22)}</span><h3>{name}</h3></div>'
            f'<p>{copy}</p><div class="sz">{zone_chart(blocks, C["zones_l"], 44, rtl, C["line"], cap)}<span>{cap}</span></div></div>'
            for d, name, copy, blocks, cap in s["cards"])
        out.append(f'<div {attrs}><p class="eyebrow">{s["eyebrow"]}</p><h2>{s["h2"]}</h2><div class="sportgrid">{cards}</div></div>')
    return f'<div class="section tight" id="sports"><div class="ck-wrap">\n    {out[0]}\n    {out[1]}\n  </div></div>'
