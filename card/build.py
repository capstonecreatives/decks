#!/usr/bin/env python3
"""Build Capstone agent cards.

Reads card/agents.json and writes, for every agent:
  card/<slug>/index.html   self-contained page (the NFC / QR target)
  card/<slug>/contact.vcf  vCard 3.0 for "Save contact"
  card/<slug>/qr.svg       QR code for print / sharing
Photos are referenced as the original file placed in card/<slug>/ (never re-encoded).
Run from anywhere:  python3 card/build.py
"""
import json, os, html, base64, re, urllib.parse, io
from pathlib import Path
import segno, sys

# Cards follow the Capstone brand (Style Guide v5) and are deliberately NOT given the site-wide Aura style.
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True  # keep tools/aura free of __pycache__
sys.path.insert(0, os.path.join(REPO, "tools", "aura"))
import apply as aura
AURA_MAP = open(os.path.join(REPO, "tools", "aura", "maps", "cards.css"), encoding="utf-8").read()

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = json.load(open(os.path.join(HERE, "agents.json"), encoding="utf-8"))
LOGO = base64.b64encode(open(os.path.join(HERE, "_logo.png"), "rb").read()).decode()
E = lambda s: html.escape(s or "", quote=True)

ICONS = {
 "save": '<path d="M15 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 3 17.5V19"/><circle cx="9" cy="7.5" r="3.5"/><path d="M19 8v6M16 11h6"/>',
 "phone": '<path d="M5 3.5h3l1.6 4-2 1.3a11 11 0 0 0 5.6 5.6l1.3-2 4 1.6v3A2 2 0 0 1 16.4 19 14.5 14.5 0 0 1 3 5.6 2 2 0 0 1 5 3.5Z"/>',
 "whatsapp": '<path d="M4 20l1.2-4.1A8.5 8.5 0 1 1 8.4 19Z"/><path d="M9 8.6c0 3.3 2.9 6.4 6.4 6.4l1.2-1.4-2-1.1-.9.8a4.3 4.3 0 0 1-2.9-2.9l.8-.9L10.4 7.5Z" stroke-width="1.3"/>',
 "mail": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6 8.5 7 8.5-7"/>',
 "instagram": '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6" fill="currentColor"/>',
 "tiktok": '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.4 2.8 2.2 4.6 5 5"/>',
 "linkedin": '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 10.5V16M8 7.6v.1M11.5 16v-5.5M11.5 13c0-1.6 1-2.6 2.3-2.6s2.2.9 2.2 2.6V16"/>',
 "snapchat": '<path d="M12 3.5c-3 0-4.8 2.2-4.8 5v2.3l-1.9.4c.4 1 1.2 1.3 2 1.6-.6 1.6-1.8 2.8-3.3 3.3.7.7 1.8.7 2.5 1 .2.8.4 1.3 1 1.3.9 0 1.7-.5 2.8-.5 1.4 0 1.9 1.1 3.7 1.1s2.3-1.1 3.7-1.1c1.1 0 1.9.5 2.8.5.6 0 .8-.5 1-1.3.7-.3 1.8-.3 2.5-1-1.5-.5-2.7-1.7-3.3-3.3.8-.3 1.6-.6 2-1.6l-1.9-.4V8.5c0-2.8-1.8-5-4.8-5Z"/>',
 "x": '<path d="M4 4l16 16M20 4 4 20" /><path d="M4 4h4.5L20 20h-4.5Z" stroke-width="1.2"/>',
 "facebook": '<path d="M14.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.5V4.4a19 19 0 0 0-2.3-.1c-2.3 0-3.8 1.4-3.8 3.9v2.3H9v3h2.5V21"/>',
 "youtube": '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="m10 9.2 5 2.8-5 2.8Z"/>',
 "globe": '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5S9.7 5.9 12 3.5Z"/>',
 "pin": '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.4"/>',
 "headset": '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/><path d="M19 19c0 1.2-1.5 2-4 2h-2"/>',
 "qr": '<rect x="3.5" y="3.5" width="6" height="6" rx="1"/><rect x="14.5" y="3.5" width="6" height="6" rx="1"/><rect x="3.5" y="14.5" width="6" height="6" rx="1"/><path d="M14.5 14.5h2.5v2.5M20.5 14.5v.01M14.5 20.5h6v-3"/>',
 "share": '<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12"/>',
 "close": '<path d="M6 6l12 12M18 6 6 18"/>',
}
def icon(n, cls="ic"):
    return f'<svg class="{cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[n]}</svg>'

SOCIAL = {  # key: (label, label_ar, url builder, display builder)
 "instagram": ("Instagram", "إنستغرام", lambda h: f"https://www.instagram.com/{h}", lambda h: "@" + h),
 "tiktok":    ("TikTok", "تيك توك", lambda h: f"https://www.tiktok.com/@{h}", lambda h: "@" + h),
 "snapchat":  ("Snapchat", "سناب شات", lambda h: f"https://www.snapchat.com/add/{h}", lambda h: h),
 "x":         ("X", "إكس", lambda h: f"https://x.com/{h}", lambda h: "@" + h),
 "linkedin":  ("LinkedIn", "لينكدإن", lambda h: h if h.startswith("http") else f"https://www.linkedin.com/in/{h}", lambda h: "View profile"),
 "facebook":  ("Facebook", "فيسبوك", lambda h: h if h.startswith("http") else f"https://www.facebook.com/{h}", lambda h: "View page"),
 "youtube":   ("YouTube", "يوتيوب", lambda h: h if h.startswith("http") else f"https://www.youtube.com/@{h}", lambda h: "Watch videos"),
}
SOC_AR_DISPLAY = {"View profile": "عرض الملف", "View page": "عرض الصفحة", "Watch videos": "مشاهدة الفيديوهات"}

def clean_handle(v):
    v = (v or "").strip()
    if v.startswith("http"): return v
    return v.lstrip("@").strip("/")

def fmt_qa(num):
    d = re.sub(r"\D", "", num or "")
    if d.startswith("974") and len(d) == 11:
        return f"+974 {d[3:7]} {d[7:]}"
    return num

def vcard(a, c, url):
    def esc(s): return (s or "").replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;").replace("\n", "\\n")
    parts = a["name"].split()
    first, last = (parts[0], " ".join(parts[1:])) if len(parts) > 1 else (a["name"], "")
    personal = bool(a.get("personal"))
    if personal:
        L = ["BEGIN:VCARD", "VERSION:3.0", f"N:{esc(last)};{esc(first)};;;", f"FN:{esc(a['name'])}"]
    else:
        L = ["BEGIN:VCARD", "VERSION:3.0",
             f"N:{esc((last + ' - Capstone').strip(' -') if last else 'Capstone')};{esc(first)};;;", f"FN:{esc(a['name'])} - Capstone",
             f"ORG:{esc(c['name'])}"]
    if a.get("title"): L.append(f"TITLE:{esc(a['title'])}")
    if a.get("phone"): L.append(f"TEL;TYPE=CELL,VOICE:{a['phone']}")
    wa = a.get("whatsapp") or a.get("phone")
    if wa and wa != a.get("phone"): L.append(f"TEL;TYPE=CELL:{wa}")
    if c.get("sales_phone") and not personal: L.append(f"TEL;TYPE=WORK,VOICE:{c['sales_phone']}")
    if a.get("email"): L.append(f"EMAIL;TYPE=INTERNET,WORK:{a['email']}")
    if not personal: L.append(f"URL:{a.get('website') or c.get('website') or 'https://www.capstoneproperty.com'}")
    elif a.get("website"): L.append(f"URL:{a['website']}")
    if c.get("address") and not personal: L.append(f"ADR;TYPE=WORK:;;{esc(c['address'])};;;;")
    for k, v in (a.get("socials") or {}).items():
        if v and k in SOCIAL:
            L.append(f"X-SOCIALPROFILE;TYPE={k}:{SOCIAL[k][2](clean_handle(v))}")
    L.append("END:VCARD")
    return "\r\n".join(L) + "\r\n"

def row(href, ic, label, label_ar, value, value_ar=None, ext=True):
    tgt = ' target="_blank" rel="noopener"' if ext else ""
    va = value_ar if value_ar is not None else value
    dirattr = ' dir="ltr"' if va == value else ""
    return (f'<a class="row" href="{E(href)}"{tgt}>{icon(ic)}'
            f'<span class="rl"><span data-en="{E(label)}" data-ar="{E(label_ar)}">{E(label)}</span></span>'
            f'<span class="rv"{dirattr} data-en="{E(value)}" data-ar="{E(va)}">{E(value)}</span></a>')

def page(a, c, url, qr_svg):
    slug = a["slug"]
    wa = re.sub(r"\D", "", a.get("whatsapp") or a.get("phone") or "")
    first = a["name"].split()[0]
    personal = bool(a.get("personal"))  # personal card: no Capstone branding at all
    wa_msg = urllib.parse.quote(f"Hi {first}, I got your details from your digital card." if personal else f"Hi {first}, I got your details from your Capstone Property card.")
    initials = "".join(p[0] for p in a["name"].split()[:2]).upper()
    photo = (f'<img src="{E(a["photo"])}" alt="{E(a["name"])}">' if a.get("photo")
             else f'<span class="mono" aria-hidden="true">{E(initials)}</span>')
    langs, langs_ar = ", ".join(a.get("languages") or []), "، ".join(a.get("languages_ar") or a.get("languages") or [])

    meta = []
    if langs: meta.append(f'<span data-en="Speaks {E(langs)}" data-ar="يتحدث {E(langs_ar)}">Speaks {E(langs)}</span>')
    if a.get("license"): meta.append(f'<span data-en="Broker licence {E(a["license"])}" data-ar="رخصة وسيط {E(a["license"])}">Broker licence {E(a["license"])}</span>')
    meta_html = f'<p class="meta">{"".join(meta)}</p>' if meta else ""

    actions = []
    if a.get("phone"): actions.append(f'<a class="btn" href="tel:{E(a["phone"])}">{icon("phone")}<span data-en="Call" data-ar="اتصال">Call</span></a>')
    if a.get("email"): actions.append(f'<a class="btn" href="mailto:{E(a["email"])}">{icon("mail")}<span data-en="Email" data-ar="بريد">Email</span></a>')

    wa_btn = (f'<a class="btn wa" href="https://wa.me/{wa}?text={wa_msg}" target="_blank" rel="noopener">{icon("whatsapp")}<span data-en="Message on WhatsApp" data-ar="راسلني على واتساب">Message on WhatsApp</span></a>' if wa else "")
    soc = []
    for k, v in (a.get("socials") or {}).items():
        v = clean_handle(v)
        if not v or k not in SOCIAL: continue
        lab, lab_ar, u, d = SOCIAL[k]
        disp = d(v); soc.append(row(u(v), k, lab, lab_ar, disp, SOC_AR_DISPLAY.get(disp, disp)))
    soc_html = (f'<section class="grp"><h2 data-en="Follow {E(first)}" data-ar="تابع {E(a.get("name_ar","").split()[0] if a.get("name_ar") else first)}">Follow {E(first)}</h2>{"".join(soc)}</section>'
                if soc else "")

    comp = []
    if c.get("sales_phone"): comp.append(row(f"tel:{c['sales_phone']}", "headset", "Sales line", "خط المبيعات", fmt_qa(c["sales_phone"]), ext=False))
    if c.get("website"): comp.append(row(c["website"], "globe", "Website", "الموقع الإلكتروني", re.sub(r"^https?://", "", c["website"]).rstrip("/")))
    if c.get("address"): comp.append(row(c.get("maps_url") or f"https://maps.google.com/?q={urllib.parse.quote(c['address'])}", "pin", "Office", "المكتب", c["address"], c.get("address_ar") or c["address"]))
    for k, v in (c.get("socials") or {}).items():
        v = clean_handle(v)
        if not v or k not in SOCIAL: continue
        lab, lab_ar, u, d = SOCIAL[k]
        disp = d(v); comp.append(row(u(v), k, lab, lab_ar, disp, SOC_AR_DISPLAY.get(disp, disp)))
    comp_html = (f'<section class="grp"><h2 data-en="{E(c["name"])}" data-ar="{E(c.get("name_ar") or c["name"])}">{E(c["name"])}</h2>{"".join(comp)}</section>'
                 if comp else "")

    save_btn = f'<a class="btn" href="contact.vcf">{icon("save")}<span data-en="Save contact" data-ar="حفظ جهة الاتصال">Save contact</span></a>'
    links = []
    for k, v in (a.get("socials") or {}).items():
        v = clean_handle(v)
        if v and k in SOCIAL:
            links.append((SOCIAL[k][2](v), k, SOCIAL[k][0]))
    site = a.get("website") or (None if personal else c.get("website"))
    if site: links.append((site, "globe", "Website"))
    for k, v in ({} if personal else (c.get("socials") or {})).items():
        v = clean_handle(v)
        if v and k in SOCIAL:
            links.append((SOCIAL[k][2](v), "co_" + k, c["name"] + " on " + SOCIAL[k][0]))
    def link_icon(i):
        if i.startswith("co_"):  # company account: Capstone emblem with a small platform badge
            return f'<span class="emb" aria-hidden="true"></span><span class="badge">{icon(i[3:])}</span>'
        return icon(i)
    icons_html = ('<nav class="icons">' + "".join(
        f'<a class="icb" href="{E(h)}" target="_blank" rel="noopener" aria-label="{E(l)}" title="{E(l)}">{link_icon(i)}</a>' for h, i, l in links)
        + ('<span class="sep" aria-hidden="true"></span>' if links else '')
        + f'<button class="icb" type="button" id="qrb" aria-label="QR code" title="QR code">{icon("qr")}</button>'
        + f'<button class="icb" type="button" id="shb" aria-label="Share card" title="Share card">{icon("share")}</button>'
        + '</nav>')
    desc = f"{a['name']} · {a.get('title','')}" + ("" if personal else f" at {c['name']}")
    org = "" if personal else f" · {E(c['name'])}"
    nm_inner = (f'<span class="rule"></span><h1 data-en="{E(a["name"])}" data-ar="{E(a.get("name_ar") or a["name"])}">{E(a["name"])}</h1>'
                f'<p class="ttl" data-en="{E(a.get("title",""))}" data-ar="{E(a.get("title_ar") or a.get("title",""))}">{E(a.get("title",""))}</p><span class="rule"></span>')
    name_block = f'<div class="nm">{nm_inner}</div>'
    bars = "" if personal else ('<svg class="bars" viewBox="0 0 200 230" aria-hidden="true">'
        + "".join(f'<polygon points="{x},0 {x+30},0 {x+30-h*.36:.1f},{h} {x-h*.36:.1f},{h-22}" fill="#45828C" fill-opacity="{o}"/>'
                  for x, h, o in ((78, 150, .95), (116, 214, .82), (154, 196, .95), (192, 128, .82)))
        + '</svg>')
    fr = a.get("photo_frame")
    if a.get("photo") and fr:
        st = f'--z:{fr["zoom"]};--fx:{fr["fx"]};--fy:{fr["fy"]};--t:{fr["top"]};--ar:{fr.get("ar",1)}'
        photo_hero = (f'<img class="hb" src="{E(a["photo"])}" alt="" aria-hidden="true">'
                      f'<img class="hp fr" src="{E(a["photo"])}" alt="{E(a["name"])}" style="{st}">')
    elif a.get("photo"):
        pos = f' style="object-position:{E(a["photo_pos"])}"' if a.get("photo_pos") else ""
        photo_hero = f'<img class="hp" src="{E(a["photo"])}" alt="{E(a["name"])}"{pos}>'
    else:
        # no photo: no initials, the name and position sit centred in the hero instead
        photo_hero = f'<div class="hn"><div class="nm">{nm_inner}</div></div>'
    return f'''<!doctype html>
<html lang="en" dir="ltr"{' class="personal"' if personal else ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{E(a["name"])}{org}</title>
<meta name="description" content="{E(desc)}">
<meta name="theme-color" content="{"#1E2124" if personal else "#003850"}">{'<meta name="robots" content="noindex, nofollow">' if a.get("unlisted") else ""}
<meta property="og:title" content="{E(a["name"])}">
<meta property="og:description" content="{E(a.get("title",""))}{org}">
<meta property="og:url" content="{E(url)}">
{f'<meta property="og:image" content="{E(DATA["base_url"] + a["slug"] + "/" + a["photo"])}">' if a.get("photo") else ""}
{"" if personal else '<link rel="icon" href="../../favicon.ico">'}
<style>
/* Capstone brand (Style Guide v5): Navy #003850, Light Teal #45828C, Earthly Gray #212721, Gray #C0C2CB;
   Proxima Nova for English, Tajawal for Arabic. Layout follows the printed business card. */
@font-face{{font-family:"Proxima Nova";font-weight:400;font-display:swap;src:url(/decks/brand/assets/fonts/ProximaNova/ProximaNova-Regular.otf) format("opentype")}}
@font-face{{font-family:"Proxima Nova";font-weight:600;font-display:swap;src:url(/decks/brand/assets/fonts/ProximaNova/ProximaNova-Semibold.otf) format("opentype")}}
@font-face{{font-family:"Proxima Nova";font-weight:700;font-display:swap;src:url(/decks/brand/assets/fonts/ProximaNova/ProximaNova-Bold.otf) format("opentype")}}
@font-face{{font-family:"Tajawal";font-weight:500;font-display:swap;src:url(/decks/brand/assets/fonts/Tajawal/Tajawal-Medium.ttf) format("truetype")}}
@font-face{{font-family:"Tajawal";font-weight:700;font-display:swap;src:url(/decks/brand/assets/fonts/Tajawal/Tajawal-Bold.ttf) format("truetype")}}
:root{{--navy:#003850;--teal:#45828C;--earth:#212721;--gray:#C0C2CB;--bg:var(--navy);--deep:#002A3C;--line:rgba(255,255,255,.26);--txt:#fff;--sub:rgba(255,255,255,.72);--acc:var(--teal);
 --f:"Proxima Nova","Helvetica Neue",Arial,system-ui,sans-serif;--fa:"Tajawal","Geeza Pro","Segoe UI",Tahoma,sans-serif}}
html.personal{{--navy:#1E2124;--bg:#1E2124;--deep:#141618;--acc:#3A3F45;--line:rgba(255,255,255,.22);--f:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}}
*{{box-sizing:border-box;margin:0}}
html{{background:var(--deep);-webkit-text-size-adjust:100%}}
body{{min-height:100svh;font-family:var(--f);color:var(--txt);background:var(--deep);display:flex;justify-content:center;padding-bottom:env(safe-area-inset-bottom,0);-webkit-font-smoothing:antialiased}}
[dir=rtl] body,[dir=rtl] button{{font-family:var(--fa)}}
.card{{width:100%;max-width:440px;height:100vh;height:100svh;background:var(--bg);position:relative;overflow:hidden;display:flex;flex-direction:column}}
@media (min-width:560px) and (min-height:700px){{body{{align-items:center}}.card{{height:min(900px,calc(100svh - 64px));border-radius:24px;box-shadow:0 40px 100px rgba(0,0,0,.45)}}}}
.hero{{position:relative;flex:1 1 0;min-height:110px;background:var(--navy);overflow:hidden;container-type:inline-size}}
.hp{{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:var(--pos,50% 12%)}}
.hp.fr{{object-fit:fill;max-width:none;inset:auto;width:calc(var(--z) * 100cqw);height:calc(var(--z) * var(--ar,1) * 100cqw);left:calc(50cqw - var(--fx) * var(--z) * 100cqw);top:calc(var(--t) * 100% - var(--fy) * var(--z) * var(--ar,1) * 100cqw)}}
.hb{{position:absolute;inset:-60px;width:calc(100% + 120px);height:calc(100% + 120px);object-fit:cover;filter:blur(30px) brightness(.7)}}
.hero::after{{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,56,80,.6) 0,rgba(0,56,80,0) 24%,rgba(0,56,80,0) 52%,var(--bg) 100%)}}
.hero.lt::after{{background:linear-gradient(180deg,rgba(0,56,80,.88) 0,rgba(0,56,80,.4) 15%,rgba(0,56,80,0) 32%,rgba(0,56,80,0) 50%,var(--bg) 100%)}}
html.personal .hero::after{{background:linear-gradient(180deg,rgba(30,33,36,.35) 0,rgba(30,33,36,0) 20%,rgba(30,33,36,0) 52%,var(--bg) 100%)}}
/* the emblem's slanted bars, as on the printed card */
.bars{{position:absolute;z-index:1;top:0;right:0;width:clamp(120px,40%,180px);height:auto;pointer-events:none}}
.nophoto .bars{{width:clamp(170px,58%,250px)}}
@media (max-height:720px){{.nophoto .bars{{width:clamp(110px,36%,150px)}}}}
[dir=rtl] .bars{{right:auto;left:0;transform:scaleX(-1)}}
.nophoto .hero{{background:var(--navy)}}
.nophoto .hero::after{{display:none}}
.nophoto .body{{margin-top:0}}
.hn{{position:absolute;inset:0;z-index:1;display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-end;padding:0 clamp(22px,7vw,30px) clamp(14px,3svh,30px)}}
.top{{position:absolute;z-index:2;inset:0 0 auto;display:flex;justify-content:space-between;align-items:center;padding:calc(20px + env(safe-area-inset-top,0px)) 22px 0}}
.logo{{width:118px;aspect-ratio:640/171;background:#fff;-webkit-mask:url(data:image/png;base64,{LOGO}) left center/contain no-repeat;mask:url(data:image/png;base64,{LOGO}) left center/contain no-repeat}}
[dir=rtl] .logo{{-webkit-mask-position:right center;mask-position:right center}}
.nophoto .top{{align-items:flex-start}}
.lang{{font:500 13px/1 var(--fa);color:#fff;background:rgba(0,40,58,.45);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.35);border-radius:6px;padding:8px 13px;cursor:pointer}}
[dir=rtl] .lang{{font-family:var(--f)}}
.body{{position:relative;z-index:2;flex:none;margin-top:calc(-1 * clamp(52px,9svh,84px));padding:0 clamp(22px,7vw,30px) clamp(12px,2.2svh,24px);display:flex;flex-direction:column}}
.nm{{display:flex;flex-direction:column;align-items:flex-start}}
.rule{{display:block;width:min(62%,230px);height:1.5px;background:rgba(255,255,255,.9)}}
.nm .rule:first-child{{margin-bottom:clamp(10px,1.8svh,16px)}}
.nm .rule:last-child{{margin-top:clamp(10px,1.8svh,16px)}}
html.personal .rule{{display:none}}
h1{{font-weight:700;font-size:clamp(22px,min(7.6vw,3.9svh),32px);line-height:1.08;letter-spacing:.01em;text-transform:uppercase}}
html.personal h1{{text-transform:none;letter-spacing:-.01em;font-weight:600;font-size:clamp(26px,min(8.6vw,4.4svh),36px)}}
[dir=rtl] h1{{letter-spacing:0;line-height:1.3;text-transform:none}}
.hn h1{{font-size:clamp(26px,min(8.8vw,4.8svh),36px)}}
.ttl{{margin-top:clamp(4px,.9svh,8px);font-size:clamp(12px,1.65svh,14px);font-weight:600;color:#fff;letter-spacing:.06em;text-transform:uppercase}}
html.personal .ttl{{text-transform:none;letter-spacing:.01em;font-weight:400;color:var(--sub);font-size:clamp(14px,1.9svh,16px)}}
[dir=rtl] .ttl{{letter-spacing:0;text-transform:none}}
.meta{{margin-top:10px;display:flex;flex-wrap:wrap;gap:4px 14px;font-size:13px;color:var(--sub)}}
.cta{{margin-top:clamp(14px,2.8svh,28px);display:grid;gap:clamp(6px,1.1svh,10px)}}
.btn{{display:flex;align-items:center;justify-content:center;gap:10px;height:clamp(42px,6.2svh,54px);border-radius:8px;font:600 clamp(14px,1.9svh,16px)/1 inherit;font-family:inherit;letter-spacing:.01em;text-decoration:none;color:#fff;border:1px solid var(--line);background:transparent;transition:background .2s,transform .15s}}
.btn:active{{transform:scale(.985)}}
.btn .ic{{width:20px;height:20px}}
.btn.wa{{background:var(--teal);border-color:var(--teal);color:#fff}}
html.personal .btn.wa{{background:#fff;border-color:#fff;color:#1E2124}}
html.personal .btn.wa .ic{{color:#1DAA53}}
@media (hover:hover){{.btn:hover{{background:rgba(255,255,255,.08)}}.btn.wa:hover{{background:#3B737C}}html.personal .btn.wa:hover{{background:#EDEEF0}}}}
.pair{{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:clamp(6px,1.1svh,10px)}}
.icons{{margin-top:clamp(14px,2.8svh,28px);display:flex;justify-content:center;gap:12px}}
.icons .sep{{width:1px;align-self:center;height:24px;background:var(--line);margin:0 4px}}
.icb{{position:relative;background:transparent;cursor:pointer;padding:0;width:clamp(44px,6.2svh,52px);height:clamp(44px,6.2svh,52px);border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;color:#fff;transition:background .2s}}
.icb .ic{{width:21px;height:21px}}
.emb{{width:13px;height:24px;background:currentColor;-webkit-mask:url(data:image/png;base64,{LOGO}) left center/auto 100% no-repeat;mask:url(data:image/png;base64,{LOGO}) left center/auto 100% no-repeat}}
.badge{{position:absolute;right:-3px;bottom:-3px;width:20px;height:20px;border-radius:50%;background:var(--teal);border:2px solid var(--bg);display:grid;place-items:center;color:#fff}}
.badge .ic{{width:11px;height:11px}}
@media (hover:hover){{.icb:hover{{background:rgba(255,255,255,.08)}}}}
.foot{{text-align:center;font-size:11px;color:rgba(255,255,255,.45);letter-spacing:.04em;padding-top:clamp(4px,1svh,12px)}}
@media (max-height:620px){{.foot{{display:none}}}}
/* landscape phones: too short for one screen, fall back to scrolling */
@media (max-height:480px){{.card{{height:auto;min-height:100svh}}.hero{{flex:none;height:260px}}.foot{{display:block}}}}
a:focus-visible,button:focus-visible{{outline:2px solid #fff;outline-offset:3px}}
.qr{{position:fixed;inset:0;z-index:10;background:rgba(0,30,44,.8);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);display:grid;place-items:center;padding:24px;opacity:0;visibility:hidden;transition:opacity .2s,visibility 0s .2s}}
.qr.on{{opacity:1;visibility:visible;transition:opacity .2s}}
.qrbox{{position:relative;background:#fff;color:var(--navy);border-radius:16px;padding:52px 28px 24px;width:min(330px,100%);text-align:center;transform:translateY(12px);transition:transform .25s}}
.qr.on .qrbox{{transform:none}}
.qrbox svg.code{{width:100%;height:auto;display:block}}
.qrbox b{{display:block;margin-top:16px;font-size:18px;font-weight:700}}
.qrbox small{{display:block;margin-top:4px;color:#5B6770;font-size:13px}}
.x{{position:absolute;top:12px;inset-inline-end:12px;width:36px;height:36px;border-radius:50%;border:0;background:#EEF1F3;color:var(--navy);display:grid;place-items:center;cursor:pointer}}
.x .ic{{width:18px;height:18px}}
.toast{{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom,0px));transform:translate(-50%,20px);background:#fff;color:var(--navy);padding:11px 18px;border-radius:8px;font-size:14px;font-weight:600;opacity:0;transition:.2s;pointer-events:none;z-index:11}}
.toast.on{{opacity:1;transform:translate(-50%,0)}}
@media (prefers-reduced-motion:reduce){{*{{transition:none!important}}}}
</style>
</head>
<body>
<main class="card{"" if a.get("photo") else " nophoto"}">
 <div class="hero{" lt" if a.get("light_bg") else ""}">{photo_hero}{bars}
  <div class="top">{"<span></span>" if personal else f'<span class="logo" role="img" aria-label="{E(c["name"])}"></span>'}<button class="lang" id="lang" type="button" lang="ar">عربي</button></div>
 </div>
 <div class="body">
  {"" if not a.get("photo") else name_block}
  {meta_html}
  <div class="cta">
   {wa_btn}
   {"" if a.get("no_contact") else save_btn}
   <div class="pair">{"".join(actions)}</div>
  </div>
  {icons_html}
  {"" if personal else f'<p class="foot" data-en="© {E(c["name"])}" data-ar="© {E(c.get("name_ar") or c["name"])}">© {E(c["name"])}</p>'}
 </div>
</main>
<div class="qr" id="qr" role="dialog" aria-modal="true" aria-label="QR code">
 <div class="qrbox"><button class="x" type="button" id="qrx" aria-label="Close">{icon("close")}</button>
  {qr_svg}
  <b data-en="{E(a["name"])}" data-ar="{E(a.get("name_ar") or a["name"])}">{E(a["name"])}</b>
  <small data-en="Scan to open this card" data-ar="امسح لفتح البطاقة">Scan to open this card</small></div>
</div>
<div class="toast" id="toast" role="status"></div>
<script>
(function(){{
 var root=document.documentElement,btn=document.getElementById('lang'),L='en';
 function set(l){{L=l;root.lang=l;root.dir=l==='ar'?'rtl':'ltr';
  document.querySelectorAll('[data-en]').forEach(function(n){{n.textContent=n.getAttribute('data-'+l)}});
  btn.textContent=l==='ar'?'English':'عربي';btn.lang=l==='ar'?'en':'ar';
  try{{localStorage.setItem('cardLang',l)}}catch(e){{}}}}
 btn.onclick=function(){{set(L==='ar'?'en':'ar')}};
 var saved=null;try{{saved=localStorage.getItem('cardLang')}}catch(e){{}}
 if(saved==='ar'||(!saved&&/^ar/i.test(navigator.language||'')))set('ar');
 var qr=document.getElementById('qr');
 function tog(o){{qr.classList.toggle('on',o)}}
 document.getElementById('qrb').onclick=function(){{tog(true)}};
 document.getElementById('qrx').onclick=function(){{tog(false)}};
 qr.onclick=function(e){{if(e.target===qr)tog(false)}};
 document.addEventListener('keydown',function(e){{if(e.key==='Escape')tog(false)}});
 var t=document.getElementById('toast'),tt;
 function toast(m){{t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(function(){{t.classList.remove('on')}},2200)}}
 var URL_={json.dumps(url)},NAME={json.dumps(a["name"])};
 document.getElementById('shb').onclick=function(){{
  if(navigator.share){{navigator.share({{title:NAME,text:NAME+'{org}',url:URL_}}).catch(function(){{}});return}}
  (navigator.clipboard?navigator.clipboard.writeText(URL_):Promise.reject()).then(function(){{toast(L==='ar'?'تم نسخ الرابط':'Link copied')}},function(){{prompt('Copy link',URL_)}});
 }};
}})();
</script>
</body>
</html>
'''


def qr_svg(url):
    q = segno.make(url, error="m")
    buf = io.BytesIO(); q.save(buf, kind="svg", scale=1, border=0, dark="#0A1F3C", xmldecl=False, svgns=True, svgclass="code", nl=False)
    v = buf.getvalue().decode()
    n = q.symbol_size(scale=1, border=0)[0]
    return re.sub(r'width="\d+" height="\d+"', f'viewBox="0 0 {n} {n}" shape-rendering="crispEdges"', v, count=1)

def qr_print(url):
    q = segno.make(url, error="q")
    buf = io.BytesIO(); q.save(buf, kind="svg", scale=10, border=4, dark="#0A1F3C", xmldecl=True)
    return buf.getvalue().decode()

def main():
    c = DATA["company"]
    for a in DATA["agents"]:
        slug = a["slug"]; url = DATA["base_url"] + slug + "/"
        d = os.path.join(HERE, slug); os.makedirs(d, exist_ok=True)
        if a.get("photo") and not os.path.exists(os.path.join(d, a["photo"])):
            raise SystemExit(f"{slug}: photo {a['photo']} missing in card/{slug}/")
        share = a.get("bitly") or url  # Bitly link (tracked) when set, else the card URL
        open(os.path.join(d, "index.html"), "w", encoding="utf-8").write(page(a, c, share, qr_svg(share)))
        open(os.path.join(d, "contact.vcf"), "w", encoding="utf-8", newline="").write(vcard(a, c, url))
        open(os.path.join(d, "qr.svg"), "w", encoding="utf-8").write(qr_print(share))
        print("built", url)

if __name__ == "__main__":
    main()
