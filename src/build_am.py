"""Triathlon Notables for arabianmethod.com (moved from saqeralkhalifa.com on 25 Nov 2026).

Reads the same data as build.py (people.py, photos.json, feature.json, summary.json) and writes
three files for the saqeralkhalifa/coach repository, which GitHub Pages serves at arabianmethod.com:

  am/notables/index.html    English page, https://arabianmethod.com/notables/
  am/notables/ar.html       Arabic page,  https://arabianmethod.com/notables/ar
  am/notables/notables.css  the site stylesheet (am/site.css, copied from the style block with
                            id coach-css in the live index.html) followed by the Notables rules

The header and footer are the shared markup in am/am_chrome.py, the same as the app header, and
am/site.css is the site theme (Night and sand, 25 November 2026), the same file the site serves as
/site.css. If the theme changes, copy the new site.css over am/site.css and run this again.
Photos stay in the media library they were uploaded to; only the page lives on arabianmethod.com.
No em or en dashes anywhere, in copy or in comments.
"""
import hashlib, html, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from people import BAHRAIN, GCC, EXPATS

E = html.escape
OUT = os.path.join(HERE, "am", "notables")
SITE = "https://arabianmethod.com"
URL = {"en": SITE + "/notables/", "ar": SITE + "/notables/ar"}
PATH = {"en": "/notables/", "ar": "/notables/ar"}


def load(name):
    p = os.path.join(HERE, name)
    return json.load(open(p, encoding="utf-8")) if os.path.exists(p) else None


PHOTOS = load("photos.json") or {}
SUMMARY = load("summary.json")
FEATURE = load("feature.json")
UPLOADS = "https://saqeralkhalifa.com/wp-content/uploads/2026/10/"
UPLOADS_ROOT = "https://saqeralkhalifa.com/wp-content/uploads/"


def up(name):
    # a bare file name lives in 2026/10; a value like 2026/11/file.jpg is taken from the uploads root
    return (UPLOADS_ROOT if "/" in name else UPLOADS) + name


def slug(s):
    s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return "p-" + s


IG = "https://www.instagram.com/"

# ---------------------------------------------------------------- site chrome
# The header, footer and their script are the same markup as the app header (refresh of 25 November 2026),
# kept in am/am_chrome.py so the legal pages, the 404 page and this tab share one copy.

sys.path.insert(0, os.path.join(HERE, "am"))
from am_chrome import static_header, static_footer, STATIC_SCRIPT, arabize_html


def app(lang, view):
    return f"/?lang={lang}#{view}"


def header(lang):
    return static_header(lang, PATH["en" if lang == "ar" else "ar"], current="notables")


def footer(lang):
    return static_footer(lang)


SCRIPT = STATIC_SCRIPT + """
<script>
(function(){
  /* the language link remembers the choice under the key the app reads, and a link to a person opens their card */
  document.querySelectorAll(".hlang, [data-setlang]").forEach(function(a){
    a.addEventListener("click", function(){ try{ localStorage.setItem("mc-lang", a.getAttribute("data-setlang") || a.getAttribute("hreflang")); }catch(e){} });
  });
  if(location.hash && location.hash.indexOf("#p-") === 0){
    var d = document.getElementById(location.hash.slice(1)); if(d && d.tagName === "DETAILS") d.open = true;
  }
})();
</script>"""

# ---------------------------------------------------------------- Notables rules (on top of site.css)

NOTABLES_CSS = """
/* Triathlon Notables, arabianmethod.com/notables/ (built by triathlon-notables/build_am.py), Night and sand theme. */
html{scroll-padding-top:80px;}
.tn main{display:block;}
.tn .ck-wrap{position:relative;}
.tn-hero{padding:36px 0 40px;}
@media (min-width:1024px){.tn-hero{padding:64px 0 64px;}}
.tn-hero .hero-grid{align-items:center;}
.tn-hero h1{font-weight:700;font-size:34px;line-height:1.12;letter-spacing:-.015em;color:var(--ink);margin:18px 0 0;}
@media (min-width:768px){.tn-hero h1{font-size:44px;}}
@media (min-width:1280px){.tn-hero h1{font-size:48px;}}
.tn-stand{font-size:18px;line-height:1.65;color:var(--text);max-width:620px;margin:20px 0 0;}
.tn-logo{display:flex;align-items:center;justify-content:center;min-height:200px;border-radius:var(--r-l);padding:28px;background:var(--night);border:1px solid var(--night-line);}
.tn-logo img{display:block;width:100%;max-width:220px;height:auto;}
@media (min-width:768px){.tn-logo{min-height:260px;}.tn-logo img{max-width:280px;}}
@media (min-width:1024px){.tn-logo{min-height:340px;}}
.tn-marks{margin-top:4px;padding-bottom:40px;}
@media (min-width:768px){.tn-marks{padding-bottom:56px;}}
.tn-marks .micro{display:block;font-size:14px;line-height:1.5;margin:0 0 14px;}
.tn-flags{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:0 0 18px;}
.tn-flags img{display:block;height:32px;width:auto;border-radius:4px;border:1px solid var(--line);}
.tn-badges{display:flex;flex-wrap:wrap;gap:8px;}
.tn-badge{display:inline-flex;align-items:center;gap:10px;min-height:44px;padding:5px 16px 5px 5px;border:1px solid var(--line-strong);border-radius:999px;background:var(--surface);color:var(--ink);font-size:14px;font-weight:600;line-height:1.3;text-decoration:none;}
.tn-badge:hover{border-color:var(--ink);color:var(--ink);}
.tn-badge img{display:block;width:34px;height:34px;border-radius:50%;object-fit:cover;flex:0 0 auto;background:var(--sand2);}
html[lang="ar"] .tn-badge{padding:5px 5px 5px 16px;}
.tn-sec{padding:56px 0;border-top:1px solid var(--line);}
@media (min-width:768px){.tn-sec{padding:72px 0;}}
.tn-sec.first{border-top:0;}
.tn-sec h2{max-width:24ch;}
.tn-prose p{font-size:17px;line-height:1.7;color:var(--text);max-width:68ch;margin:16px 0 0;}
.tn-sec .eyebrow,.tn-hero .eyebrow,.tn-label{color:var(--acc);}
/* the person or team in the spotlight: the one night card on the page */
.tn-spot{padding:8px 0 56px;}
@media (min-width:768px){.tn-spot{padding:8px 0 72px;}}
.tn-spot-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;align-items:start;background:var(--night);border:1px solid var(--night-line);border-radius:var(--r-l);padding:20px;color:var(--on-night);}
@media (min-width:768px){.tn-spot-grid{padding:32px;}}
@media (min-width:900px){.tn-spot-grid{grid-template-columns:minmax(0,360px) minmax(0,1fr);gap:48px;padding:40px;}}
.tn-spot figure{margin:0;}
.tn-spot figure img{display:block;width:100%;height:auto;aspect-ratio:4/5;object-fit:cover;border-radius:var(--r-m);background:var(--night2);}
.tn-spot figcaption{font-size:14px;line-height:1.55;color:var(--on-night-muted);margin-top:10px;}
.tn-spot a{color:var(--gold);}
.tn-spot a:hover{color:var(--gold-hover);}
.tn-spot :focus-visible{outline-color:var(--gold);}
.tn-spot .eyebrow{color:var(--gold);}
.tn-spot h2{color:var(--on-night);margin-top:8px;}
.tn-spot .tn-role{font-size:17px;line-height:1.55;color:var(--on-night-muted);margin:12px 0 0;max-width:60ch;}
.tn-spot .tn-text p{font-size:17px;line-height:1.7;color:var(--on-night);margin:16px 0 0;max-width:64ch;}
.tn-spot .ck-cta{margin-top:24px;}
.tn-spot .btn{background:var(--gold);border-color:var(--gold);color:var(--night);text-decoration:none;}
.tn-spot .btn:hover{background:var(--gold-hover);border-color:var(--gold-hover);color:var(--night);}
.tn-spot .tn-note{font-size:14px;line-height:1.55;color:var(--on-night-muted);margin:20px 0 0;}
.tn-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;margin-top:28px;align-items:start;}
@media (min-width:900px){.tn-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;}}
.tn-country{font-weight:600;font-size:21px;line-height:1.3;color:var(--ink);margin:36px 0 0;}
.tn-country + .tn-grid{margin-top:14px;}
.tn-card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r-m);min-width:0;transition:border-color 120ms,box-shadow 120ms;}
.tn-card:hover{border-color:var(--line-strong);}
.tn-card[open]{border-color:var(--line-strong);box-shadow:0 10px 28px rgba(15,27,45,.06);}
.tn-card summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:14px;min-height:76px;padding:12px 18px 12px 12px;}
html[lang="ar"] .tn-card summary{padding:12px 12px 12px 18px;}
.tn-card summary::-webkit-details-marker{display:none;}
.tn-card summary::after{content:"+";margin-inline-start:auto;font-size:26px;line-height:1;color:var(--acc);flex:0 0 auto;}
.tn-card[open] summary::after{content:"\\2212";}
.tn-card summary:focus-visible{outline:2px solid var(--night);outline-offset:-2px;border-radius:var(--r-m);}
.tn-thumb{display:block;width:56px;height:56px;border-radius:50%;object-fit:cover;flex:0 0 auto;background:var(--sand2);}
.tn-thumb.none{display:flex;align-items:center;justify-content:center;background:var(--sand2);}
.tn-thumb.none svg{width:26px;height:26px;}
.tn-id{display:flex;flex-direction:column;min-width:0;}
.tn-name{font-weight:600;font-size:18px;line-height:1.3;color:var(--ink);}
.tn-roleline{font-size:14px;line-height:1.5;color:var(--muted);margin-top:3px;}
.tn-body{margin:0 18px;padding:12px 0 20px;border-top:1px solid var(--line);overflow:hidden;}
.tn-fig{float:right;width:min(42%,240px);margin:6px 0 12px 20px;}
html[lang="ar"] .tn-fig{float:left;margin:6px 20px 12px 0;}
.tn-fig img{display:block;width:100%;height:auto;aspect-ratio:4/5;object-fit:cover;border-radius:var(--r-s);background:var(--sand2);}
.tn-fig figcaption{font-size:14px;line-height:1.5;color:var(--muted);margin-top:6px;}
.tn-label{font-size:14px;font-weight:600;margin:14px 0 4px;}
.tn-body p,.tn-body li{font-size:16px;line-height:1.65;color:var(--text);}
.tn-body ul{margin:0;padding-inline-start:20px;}
.tn-body li{margin:0 0 6px;}
.tn-body p.tn-label{font-size:14px;line-height:1.4;font-weight:600;color:var(--acc);margin:16px 0 4px;}
@media (max-width:599px){
  .tn-fig,html[lang="ar"] .tn-fig{float:none;width:100%;margin:6px 0 4px;}
  .tn-fig img{aspect-ratio:4/3;object-position:50% 30%;}
}
.tn-cap{font-size:15px;line-height:1.6;color:var(--muted);max-width:68ch;margin:20px 0 0;}
.tn-cross{font-size:17px;line-height:1.7;}
html[lang="ar"] .tn-hero h1{font-size:30px;line-height:1.4;letter-spacing:0;}
@media (min-width:768px){html[lang="ar"] .tn-hero h1{font-size:40px;}}
@media (min-width:1280px){html[lang="ar"] .tn-hero h1{font-size:44px;}}
html[lang="ar"] .tn-name,html[lang="ar"] .tn-country{line-height:1.5;}
html[lang="ar"] .tn-stand,html[lang="ar"] .tn-prose p,html[lang="ar"] .tn-spot .tn-text p{line-height:1.9;}
html[lang="ar"] .tn-body p,html[lang="ar"] .tn-body li{font-size:17px;line-height:1.9;}
html[lang="ar"] .tn-label{font-size:15px;}
html[lang="ar"] .tn-cross[dir="ltr"]{text-align:left;}
@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth;}}
"""

# ---------------------------------------------------------------- content

T = {
 "en": dict(
   title="Triathlon Notables in Bahrain and the Gulf | Arabian Method",
   desc="The people who built and carry triathlon in Bahrain and the Gulf, with their background, races, latest news and Instagram, and a new person or team in the spotlight every day.",
   chip="Triathlon in Bahrain and the Gulf", h1a="Triathlon", h1b="Notables",
   stand="The people who built and carry triathlon in Bahrain and the Gulf: founders, national team athletes, pioneers and the age groupers who line up every season. Open a name to read the background, the races and the latest news, and follow them on Instagram.",
   b1="Bahrain", b2="The Gulf", b3="Based in the Gulf",
   about_eyebrow="About this page", about_h2="Who is here, and why",
   about_p1="Each person on this page is known to the triathlon community in Bahrain and the Gulf for what they have done in the sport over the years. Bahrainis come first, then citizens of the other Gulf states, then expatriates who have made the Gulf their racing home.",
   about_p2='Instagram handles are shown where they have been confirmed, and more are added as they come in. If a detail is wrong or a name is missing, write to <a href="mailto:contact@arabianmethod.com">contact@arabianmethod.com</a>.',
   sec1_eyebrow="Bahrain", sec1_h2="Bahrainis in the sport",
   sec2_eyebrow="The Gulf", sec2_h2="Citizens of the other Gulf states",
   sec3_eyebrow="Based in the Gulf", sec3_h2="Expatriates who race from here",
   caption="Results and dates come from race results, federation records and press reports. Where only a place on a start list could be confirmed, the card says so.",
   cross='هذه الصفحة متاحة بالعربية أيضا: <a href="/notables/ar" hreflang="ar" data-setlang="ar">أعلام الترايثلون في البحرين والخليج</a>',
   marks="The Gulf states, teams and federations the people on this page race for",
   logo="Team Bahrain Triathlon", nophoto="No photo yet"),
 "ar": dict(
   title="أعلام الترايثلون في البحرين والخليج | المنهج العربي",
   desc="الأشخاص الذين بنوا الترايثلون في البحرين والخليج ويحملونه اليوم، مع خلفياتهم وسباقاتهم وآخر أخبارهم وحساباتهم على إنستغرام، وشخص أو فريق جديد في دائرة الضوء كل يوم.",
   chip="الترايثلون في البحرين والخليج", h1a="أعلام", h1b="الترايثلون",
   stand="الأشخاص الذين بنوا الترايثلون في البحرين والخليج ويحملونه اليوم: المؤسسون ولاعبو المنتخبات والرواد ولاعبو الفئات العمرية الذين يقفون على خط البداية كل موسم. افتح أي اسم لتقرأ الخلفية والسباقات وآخر الأخبار، وتابعهم على إنستغرام.",
   b1="البحرين", b2="الخليج", b3="المقيمون في الخليج",
   about_eyebrow="عن هذه الصفحة", about_h2="من هنا، ولماذا",
   about_p1="كل شخص في هذه الصفحة معروف لدى مجتمع الترايثلون في البحرين والخليج بما قدمه في هذه الرياضة على مدى السنوات. يأتي البحرينيون أولا، ثم مواطنو دول الخليج الأخرى، ثم المقيمون الذين اتخذوا الخليج موطنا لسباقاتهم.",
   about_p2='تظهر حسابات إنستغرام حيث تم التأكد منها، وتضاف حسابات أخرى كلما وردت. إذا كانت هناك معلومة غير صحيحة أو اسم مفقود، فاكتب إلى <a href="mailto:contact@arabianmethod.com" dir="ltr">contact@arabianmethod.com</a>.',
   sec1_eyebrow="البحرين", sec1_h2="بحرينيون في الرياضة",
   sec2_eyebrow="الخليج", sec2_h2="مواطنو دول الخليج الأخرى",
   sec3_eyebrow="المقيمون في الخليج", sec3_h2="مقيمون يسابقون من هنا",
   caption="النتائج والتواريخ مأخوذة من نتائج السباقات وسجلات الاتحادات والتقارير الصحفية. وحيث لم يتأكد سوى الاسم في قائمة المنطلقين، تقول البطاقة ذلك.",
   cross='This page is also available in English: <a href="/notables/" hreflang="en" data-setlang="en">Triathlon Notables</a>',
   marks="دول الخليج والفرق والاتحادات التي ينتمي إليها من في هذه الصفحة",
   logo="فريق البحرين للترايثلون", nophoto="لا توجد صورة بعد"),
}

FLAGS = [  # (file, English, Arabic), Bahrain first, then the order the Gulf section uses
    ("bh.png", "Bahrain", "البحرين"),
    ("ae.png", "United Arab Emirates", "الإمارات"),
    ("sa.png", "Saudi Arabia", "السعودية"),
    ("qa.png", "Qatar", "قطر"),
    ("kw.png", "Kuwait", "الكويت"),
    ("om.png", "Oman", "عُمان"),
]
TEAM_LOGO = "team-bahrain-gold.png"
AFFILIATIONS = [  # (English, Arabic, Instagram handle, uploaded profile picture)
    ("Bahrain Victorious 13", "البحرين فيكتوريوس 13", "bahrainvictorious13", "293421404_343288741298890_4383461589554845169_n.jpg"),
    ("Bahrain Triathlon Association", "الاتحاد البحريني للترايثلون", "triathlonbh", "621995457_18545027113021461_7241418643786327499_n.jpg"),
    ("No Limits Triathlon Team", "فريق No Limits للترايثلون", "nolimits.tri", "312344102_643865797297313_8182047422289594799_n.jpg"),
    ("UAE Triathlon Federation", "اتحاد الإمارات للترايثلون", "triathlon_uae", "293593987_588508939327015_6282477800341821445_n.jpg"),
    ("Saudi Triathlon Federation", "الاتحاد السعودي للترايثلون", "triathlonksa", "552635918_18058100645610665_5786966211116637671_n.jpg"),
    ("Qatar Pro Team", "فريق قطر للمحترفين", "qatarproteam", "434179083_426425956427053_3923627626333318626_n.jpg"),
    ("MK Endurance Team", "فريق MK للتحمل", "mk_enduranceteam", "635377701_17946804354102365_8933416259087222698_n.jpg"),
]

PERSON = ('<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#8A5A00" stroke-width="1.8" stroke-linecap="round">'
          '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c1.2-3.6 3.8-5.4 7-5.4s5.8 1.8 7 5.4"/></svg>')


def card(p, lang):
    d = p[lang]
    ar = lang == "ar"
    t = T[lang]
    photo = PHOTOS.get(p["en"]["name"])
    h = p.get("ig")
    labels = dict(bg="الخلفية" if ar else "Background", races="السباقات" if ar else "Races",
                  latest="آخر الأخبار" if ar else "Latest", follow="للمتابعة" if ar else "Follow")
    if photo:
        thumb = f'<img class="tn-thumb" src="{up(photo)}?resize=120,120" alt="" width="56" height="56" loading="lazy" decoding="async">'
        credit = ""
        if h:
            link = f'<a href="{IG}{h}/" rel="noopener" dir="ltr">@{E(h)}</a>'
            credit = f"الصورة: {link} على إنستغرام" if ar else f"Photo: {link} on Instagram"
        fig = (f'<figure class="tn-fig"><img src="{up(photo)}?w=640" alt="{E(d["name"])}" width="480" height="600" loading="lazy" decoding="async">'
               f'<figcaption>{credit}</figcaption></figure>')
    else:
        thumb = f'<span class="tn-thumb none" role="img" aria-label="{E(t["nophoto"])}">{PERSON}</span>'
        fig = ""
    races = "".join(f"<li>{E(r)}</li>" for r in d["races"])
    follow = ""
    if h:
        txt = (f'<span dir="ltr">@{E(h)}</span> على إنستغرام' if ar else f"@{E(h)} on Instagram")
        follow = (f'<p class="tn-label">{labels["follow"]}</p>'
                  f'<p><a href="{IG}{h}/" rel="noopener">{txt}</a></p>')
    return (f'<details class="tn-card" id="{slug(p["en"]["name"])}">'
            f'<summary>{thumb}<span class="tn-id"><span class="tn-name">{E(d["name"])}</span>'
            f'<span class="tn-roleline">{E(d["role"])}</span></span></summary>'
            f'<div class="tn-body">{fig}'
            f'<p class="tn-label">{labels["bg"]}</p><p>{E(d["bg"])}</p>'
            f'<p class="tn-label">{labels["races"]}</p><ul>{races}</ul>'
            f'<p class="tn-label">{labels["latest"]}</p><p>{E(d["latest"])}</p>'
            f'{follow}</div></details>')


def grid(items, lang):
    return '<div class="tn-grid">' + "".join(card(p, lang) for p in items) + "</div>"


def grouped(items, lang):
    out, cur, buf = [], None, []
    for p in items:
        c = p["country"][1 if lang == "ar" else 0]
        if c != cur:
            if buf:
                out.append(grid(buf, lang))
            out.append(f'<h3 class="tn-country">{E(c)}</h3>')
            cur, buf = c, []
        buf.append(p)
    if buf:
        out.append(grid(buf, lang))
    return "".join(out)


def marks(lang):
    ar = lang == "ar"
    flags = "".join(f'<img src="{up(f)}?h=80" alt="{E(a if ar else e)}" title="{E(a if ar else e)}" height="32" loading="lazy">'
                    for f, e, a in FLAGS)
    badges = "".join(f'<a class="tn-badge" href="{IG}{h}/" rel="noopener">'
                     f'<img src="{up(pic)}?resize=96,96" alt="" width="34" height="34" loading="lazy">'
                     f'<span>{E(a if ar else e)}</span></a>'
                     for e, a, h, pic in AFFILIATIONS)
    return (f'<div class="ck-wrap tn-marks"><div class="card">'
            f'<span class="micro">{E(T[lang]["marks"])}</span>'
            f'<div class="tn-flags">{flags}</div><div class="tn-badges">{badges}</div></div></div>')


def featured(lang):
    if not FEATURE:
        return ""
    ar = lang == "ar"
    f = FEATURE
    d = f[lang]
    h = f.get("handle")
    eyebrow = "في دائرة الضوء" if ar else "In the spotlight"
    if f.get("kind") == "team":
        eyebrow = "فريق في دائرة الضوء" if ar else "Team in the spotlight"
    note = (f"نُشر في {f['date']['ar']}. نسلط الضوء على شخص أو فريق جديد من البحرين كل يوم." if ar
            else f"Featured on {f['date']['en']}. A new person or team from Bahrain is featured every day.")
    link = f'<a href="{IG}{h}/" rel="noopener" dir="ltr">@{E(h)}</a>' if h else ""
    if h:
        credit = (f"الصورة: {link} على إنستغرام، {E(d['caption'])}" if ar else f"Photo: {link} on Instagram, {E(d['caption'])}")
    else:
        credit = E(d.get("caption", ""))
    follow = ""
    if h:
        label = (f'تابع <span dir="ltr">@{E(h)}</span> على إنستغرام' if ar else f"Follow @{E(h)} on Instagram")
        follow = f'<div class="ck-cta"><a class="btn" href="{IG}{h}/" rel="noopener">{label}</a></div>'
    pos = f' style="object-position:{E(f["pos"])}"' if f.get("pos") else ""
    paras = "".join(f"<p>{E(x)}</p>" for x in d["body"])
    return (f'<section class="band tn-spot" id="spotlight"><div class="ck-wrap"><div class="tn-spot-grid">'
            f'<figure><img src="{up(f["photo"])}?w=760" alt="{E(d["name"])}" width="570" height="712"{pos}>'
            f'<figcaption>{credit}</figcaption></figure>'
            f'<div><p class="eyebrow">{E(eyebrow)}</p><h2>{E(d["name"])}</h2>'
            f'<p class="tn-role">{E(d["role"])}</p><div class="tn-text">{paras}</div>{follow}'
            f'<p class="tn-note">{E(note)}</p></div></div></div></section>\n')


def this_week(lang):
    # Weekly news digest: a few short paragraphs of prose, news only, selected people.
    # summary.json shape: {"asof": {"en", "ar"}, "paragraphs": {"en": [...], "ar": [...]}}
    # No paragraphs means no section at all. Never list people one by one.
    if not SUMMARY:
        return ""
    paras = (SUMMARY.get("paragraphs") or {}).get(lang) or []
    if not paras:
        return ""
    ar = lang == "ar"
    eyebrow = "هذا الأسبوع" if ar else "This week"
    h2 = ("أخبار الأسبوع حتى " if ar else "News from the week to ") + SUMMARY["asof"][lang]
    body = "".join(f"<p>{E(x)}</p>" for x in paras)
    return (f'<section class="tn-sec first" id="this-week"><div class="ck-wrap tn-prose">'
            f'<p class="eyebrow">{E(eyebrow)}</p><h2>{E(h2)}</h2>{body}</div></section>\n')


def head(lang, css_ver):
    t = T[lang]
    ar = lang == "ar"
    other = "en" if ar else "ar"
    pre = '<link rel="preload" href="/fonts/ReadexPro-latin.woff2" as="font" type="font/woff2" crossorigin>\n'
    og_img = SITE + "/notables/og-notables.png"
    return f'''<!DOCTYPE html>
<html lang="{lang}" dir="{"rtl" if ar else "ltr"}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{E(t["title"])}</title>
<meta name="description" content="{E(t["desc"])}">
<link rel="canonical" href="{URL[lang]}">
<link rel="alternate" hreflang="en" href="{URL["en"]}">
<link rel="alternate" hreflang="ar" href="{URL["ar"]}">
<link rel="alternate" hreflang="x-default" href="{URL["en"]}">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" type="image/svg+xml" href="/favicon.svg?v=20261126">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png?v=20261126">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png?v=20261126">
<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png?v=20261126">
<link rel="shortcut icon" href="/favicon.ico?v=20261126">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=20261126">
<meta name="theme-color" content="#0F1B2D">
{pre}<link rel="stylesheet" href="/fonts/fonts.css?v=20261125">
<link rel="stylesheet" href="/notables/notables.css?v={css_ver}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{"المنهج العربي" if ar else "Arabian Method"}">
<meta property="og:url" content="{URL[lang]}">
<meta property="og:title" content="{E(t["title"])}">
<meta property="og:description" content="{E(t["desc"])}">
<meta property="og:image" content="{og_img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{E(t["h1a"] + " " + t["h1b"])}">
<meta property="og:locale" content="{"ar_AR" if ar else "en_US"}">
<meta property="og:locale:alternate" content="{"en_US" if ar else "ar_AR"}">
<meta name="twitter:card" content="summary_large_image">
</head>'''


def page(lang, css_ver):
    t = T[lang]
    ar = lang == "ar"
    main_dir = ' dir="rtl"' if ar else ""
    cross_dir = ' dir="ltr" lang="en"' if ar else ' dir="rtl" lang="ar"'
    logo = (f'<a class="tn-logo" href="{IG}teambahraintri/" rel="noopener" title="{E(t["logo"])}">'
            f'<img src="{up(TEAM_LOGO)}?w=640" alt="{E(t["logo"])}" width="299" height="216"></a>')
    return f'''{head(lang, css_ver)}
<body class="tn">
{header(lang)}

<main>
<section class="tn-hero"><div class="ck-wrap"><div class="hero-grid">
<div>
<p class="chip">{E(t["chip"])}</p>
<h1>{E(t["h1a"])} <span class="acc">{E(t["h1b"])}</span></h1>
<p class="tn-stand">{E(t["stand"])}</p>
<div class="ck-cta"><a class="btn" href="#bahrain">{E(t["b1"])}</a><a class="btn ghost" href="#gulf">{E(t["b2"])}</a><a class="btn ghost" href="#expats">{E(t["b3"])}</a></div>
</div>
{logo}
</div></div></section>

{marks(lang)}

{featured(lang)}{this_week(lang)}<section class="tn-sec{"" if this_week(lang) else " first"}"><div class="ck-wrap tn-prose">
<p class="eyebrow">{E(t["about_eyebrow"])}</p>
<h2>{E(t["about_h2"])}</h2>
<p>{E(t["about_p1"])}</p>
<p>{t["about_p2"]}</p>
</div></section>

<section class="tn-sec" id="bahrain"><div class="ck-wrap">
<p class="eyebrow">{E(t["sec1_eyebrow"])}</p>
<h2>{E(t["sec1_h2"])}</h2>
{grid(BAHRAIN, lang)}
</div></section>

<section class="tn-sec" id="gulf"><div class="ck-wrap">
<p class="eyebrow">{E(t["sec2_eyebrow"])}</p>
<h2>{E(t["sec2_h2"])}</h2>
{grouped(GCC, lang)}
</div></section>

<section class="tn-sec" id="expats"><div class="ck-wrap">
<p class="eyebrow">{E(t["sec3_eyebrow"])}</p>
<h2>{E(t["sec3_h2"])}</h2>
{grouped(EXPATS, lang)}
<p class="tn-cap">{E(t["caption"])}</p>
</div></section>

<section class="tn-sec"><div class="ck-wrap">
<p class="tn-cross"{cross_dir}>{t["cross"]}</p>
</div></section>

</main>
{footer(lang)}
{SCRIPT}
</body>
</html>
'''


def main():
    os.makedirs(OUT, exist_ok=True)
    site = open(os.path.join(HERE, "am", "site.css"), encoding="utf-8").read().strip()
    css = ("/* Site stylesheet of arabianmethod.com, copied from the style block coach-css in index.html. */\n"
           + site + "\n" + NOTABLES_CSS.lstrip("\n"))
    ver = hashlib.sha256(css.encode("utf-8")).hexdigest()[:10]
    files = {"notables.css": css}
    for lang in ("en", "ar"):
        files["index.html" if lang == "en" else "ar.html"] = page(lang, ver) if lang == "en" else arabize_html(page(lang, ver))
    for name, s in files.items():
        assert "\u2014" not in s and "\u2013" not in s, f"dash found in {name}"
        with open(os.path.join(OUT, name), "w", encoding="utf-8") as fh:
            fh.write(s)
        print(name, len(s), hashlib.sha256(s.encode("utf-8")).hexdigest()[:16])


if __name__ == "__main__":
    main()
