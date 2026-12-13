import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'engine'))
from cb import *

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = 'file://' + HERE + '/img/'
OUT = HERE + '/render/'
ICS.update({
    'coin': '<circle cx="12" cy="12" r="9"/><path d="M14.8 9.2c-.6-.8-1.6-1.2-2.8-1.2-1.7 0-2.8.8-2.8 2s1.1 1.7 2.8 2 2.8.8 2.8 2-1.1 2-2.8 2c-1.2 0-2.3-.5-2.9-1.3M12 6v2M12 16v2"/>',
    'wrench': '<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5a4 4 0 0 1-2-2z"/><path d="M14.5 6.5L17 4l3 3-2.5 2.5"/>',
    'bill': '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    'eye': '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    'chat': '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    'x': '<path d="M7 7l10 10M17 7L7 17"/>',
})

PTS = [(0.0, 0.04), (0.1, 0.12), (0.2, 0.1), (0.3, 0.24), (0.4, 0.3), (0.5, 0.28), (0.6, 0.45), (0.7, 0.55), (0.8, 0.6), (0.9, 0.78), (1.0, 0.96)]


def curve(w, h, pad=20):
    P = [(pad + x * (w - 2 * pad), h - pad - y * (h - 2 * pad)) for x, y in PTS]
    d = f'M{P[0][0]:.1f},{P[0][1]:.1f}'
    for i in range(len(P) - 1):
        p0 = P[i - 1] if i else P[i]
        p1, p2 = P[i], P[i + 1]
        p3 = P[i + 2] if i + 2 < len(P) else p2
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f' C{c1[0]:.1f},{c1[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}'
    return d, P


def graph(w, h, labels=None, ar=False, dark=False):
    d, P = curve(w, h)
    lc = TL if dark else TEAL
    svg = (f'<svg width="{w}" height="{h}" viewBox="0 0 {w} {h}" aria-hidden="true" style="position:absolute;left:0;top:0;overflow:visible">'
           f'<defs><linearGradient id="gf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{lc}" stop-opacity="0.35"/><stop offset="1" stop-color="{lc}" stop-opacity="0"/></linearGradient></defs>'
           f'<path d="{d} L{P[-1][0]:.1f},{h} L{P[0][0]:.1f},{h} Z" fill="url(#gf)"/>'
           f'<path d="{d}" fill="none" stroke="{lc}" stroke-width="7" stroke-linecap="round"/>'
           f'<circle cx="{P[-1][0]:.1f}" cy="{P[-1][1]:.1f}" r="14" fill="{NAVY if not dark else "#FFF"}" stroke="{lc}" stroke-width="6"/></svg>')
    lab = ''
    if labels:
        for i, t in enumerate(labels):
            x, y = P[i + 1]
            lab += (f'<span style="position:absolute;left:{x-19:.0f}px;top:{y-19:.0f}px;width:38px;height:38px;border-radius:50%;background:{NAVY};border:3px solid #FFF;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-family:{NUM};font-weight:700;font-size:17px;color:#FFF">{i+1}</span>')
    return f'<div style="position:relative;width:{w}px;height:{h}px;direction:ltr">{svg}{lab}</div>'


def tagline(t, ar, col='#8A979C'):
    return f'<span style="font-size:{S_(16,14)}px;font-weight:600;{"" if ar else "letter-spacing:2px;text-transform:uppercase;"}color:{col}">{t}</span>'


# ---------- 1: hook ----------
def s1(ar):
    gh = S_(620, 440)
    return ((caplogo(False, S_(60, 44))
             + f'<div style="position:absolute;left:76px;right:76px;top:{S_(190,140)}px;text-align:center">'
             + h1(J('ماذا تعتقد أن هذا', 'What do you think', ar), J('الرسم البيـ' + K + 'ـاني يمثّل؟', 'this graph represents?', ar), ar, S_(80, 64), NAVY, TEAL, 'center')
             + '</div>'
             + f'<div style="position:absolute;left:72px;bottom:{S_(150,110)}px">{graph(936, gh)}</div>'
             + f'<p style="position:absolute;left:0;right:0;bottom:{S_(48,38)}px;margin:0;text-align:center;font-size:{S_(22,19)}px;font-weight:600;color:{TEAL}">{J("اسحب لتعرف الإجابة", "Find out on the next slide", ar)}</p>'
             + arrow(NAVY, ar)), SAND)


# ---------- 2: reveal ----------
LAB9 = [('التسويق', 'Marketing'), ('المعاينات', 'Viewings'), ('فحص المستأجر', 'Screening'), ('العقود', 'Contracts'),
        ('تحصيل الإيجار', 'Rent collection'), ('الصيانة', 'Maintenance'), ('الفواتير', 'Bills'), ('التفتيش', 'Inspections'), ('طلبات المستأجر', 'Requests')]


def s2(ar):
    gh = S_(470, 300)
    leg = ''.join(f'<p style="margin:0;display:flex;align-items:center;gap:10px;padding:{S_(12,8)}px 14px;border-radius:14px;background:#FFF;font-size:{S_(21,18)}px;font-weight:700;color:{NAVY}">'
                  f'<span style="width:{S_(30,26)}px;height:{S_(30,26)}px;flex:none;border-radius:50%;background:{NAVY if i < 4 else TEAL};display:flex;align-items:center;justify-content:center;font-family:{NUM};font-size:{S_(15,13)}px;color:#FFF">{i+1}</span>{J(a_, e, ar)}</p>'
                  for i, (a_, e) in enumerate(LAB9))
    return ((caplogo(False, S_(60, 44))
             + f'<div style="position:absolute;left:76px;right:76px;top:{S_(160,116)}px;text-align:{"right" if ar else "left"}">'
             + h1(J('المسؤوليات التي تأتي مع', 'The responsibilities that come', ar), J('تملّك عقار مؤجّـ' + K + 'ـر.', 'with owning a rental property.', ar), ar, S_(64, 52))
             + p(J('ولا تنتهي عند إيجاد مستأجر.', 'And they don’t end when you find a tenant.', ar), S_(30, 25), INK, S_(16, 10), 600)
             + '</div>'
             + f'<div style="position:absolute;left:72px;top:{S_(420,300)}px">{graph(936, gh, [1]*9, ar)}</div>'
             + f'<div style="position:absolute;left:72px;right:72px;bottom:{S_(110,84)}px;display:grid;grid-template-columns:repeat(3,1fr);gap:10px">{leg}</div>'
             + f'<p style="position:absolute;{"right" if ar else "left"}:76px;bottom:{S_(52,40)}px;margin:0">{tagline(J("رسم توضيحي وليس إحصائياً", "Illustrative, not statistical", ar), ar)}</p>'
             + arrow(NAVY, ar)), SAND)


# ---------- 3: finding tenants ----------
def s3(ar):
    items = [('listing.jpg', 'Photographer shooting a furnished apartment for a listing', J('التسويق', 'Marketing', ar)),
             ('viewing.jpg', 'Agent showing a couple around an apartment', J('المعاينات', 'Viewings', ar)),
             ('screening.jpg', 'Tenant screening documents on a desk', J('فحص المستأجرين', 'Tenant screening', ar)),
             ('sign.jpg', 'Tenancy contract being signed with keys beside it', J('العقود', 'Contracts', ar))]
    sz = S_(400, 255)
    tiles = ''.join(
        f'<div style="position:relative;height:{sz}px;border-radius:22px;overflow:hidden">'
        + img(IMG + f, alt, f'position:absolute;inset:0;width:100%;height:100%')
        + f'<div style="position:absolute;inset:auto 0 0 0;height:50%;background:linear-gradient(rgba(0,30,45,0),rgba(0,30,45,0.85))"></div>'
        + f'<p style="position:absolute;{"right" if ar else "left"}:20px;bottom:18px;margin:0;display:flex;align-items:center;gap:12px;font-size:{S_(26,22)}px;font-weight:700;color:#FFF">'
          f'<span style="width:{S_(40,34)}px;height:{S_(40,34)}px;border-radius:50%;background:#FFF;color:{NAVY};display:flex;align-items:center;justify-content:center;font-family:{NUM};font-size:{S_(20,17)}px">{i}</span>{t}</p></div>'
        for i, (f, alt, t) in enumerate(items, 1))
    return (caplogo(False, S_(56, 40))
            + f'<div style="position:absolute;left:76px;right:76px;top:{S_(160,116)}px;text-align:{"right" if ar else "left"}">'
            + h1(J('إيجاد المستأجر', 'Finding tenants is', ar), J('مجرد البـ' + K + 'ـداية.', 'just the beginning.', ar), ar, S_(70, 56))
            + p(J('التسويق، والمعاينات، وفحص المستأجرين، والعقود.', 'Marketing, viewings, tenant screening and contracts.', ar), S_(29, 24), INK, S_(16, 10), 500)
            + '</div>'
            + f'<div style="position:absolute;left:72px;right:72px;bottom:{S_(110,90)}px;display:grid;grid-template-columns:1fr 1fr;gap:16px">{tiles}</div>'
            + arrow(NAVY, ar))


# ---------- 4: ongoing management ----------
def s4(ar):
    cx, cy, R = 468, S_(375, 250), S_(320, 210)
    pr = S_(175, 110)
    items = [('coin', J('تحصيل الإيجار', 'Rent collection', ar)), ('wrench', J('الصيانة', 'Maintenance', ar)), ('bill', J('الفواتير', 'Bills', ar)),
             ('eye', J('المعاينات الدورية', 'Inspections', ar)), ('chat', J('طلبات المستأجرين', 'Tenant requests', ar))]
    import math
    nodes, lines = '', ''
    for i, (k, t) in enumerate(items):
        a = math.radians(-90 + i * 72)
        x, y = cx + R * math.cos(a), cy + R * math.sin(a) * (1 if not SQ else 0.95)
        lines += f'<line x1="{cx}" y1="{cy}" x2="{x:.0f}" y2="{y:.0f}" stroke="{TEAL}" stroke-width="2" stroke-dasharray="6 8"/>'
        nodes += (f'<div style="position:absolute;left:{x:.0f}px;top:{y:.0f}px;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:8px;z-index:2">'
                  f'<span style="width:{S_(92,74)}px;height:{S_(92,74)}px;border-radius:50%;background:#FFF;border:3px solid {TEAL};display:flex;align-items:center;justify-content:center;{SH}">{ic(k, S_(44,36), NAVY)}</span>'
                  f'<span style="padding:6px 14px;border-radius:999px;background:{NAVY};color:#FFF;font-size:{S_(20,17)}px;font-weight:700;white-space:nowrap;direction:{"rtl" if ar else "ltr"}">{t}</span></div>')
    W, Hh = 936, cy * 2
    dia = (f'<div style="position:relative;width:{W}px;height:{Hh}px;direction:ltr">'
           f'<svg width="{W}" height="{Hh}" style="position:absolute;left:0;top:0" aria-hidden="true">'
           f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="#D3DCDF" stroke-width="2"/>{lines}</svg>'
           + img(IMG + 'bldg.jpg', 'Residential apartment building', f'position:absolute;left:{cx-pr}px;top:{cy-pr}px;width:{pr*2}px;height:{pr*2}px;border-radius:50%;object-position:50% 40%;border:8px solid #FFF;box-sizing:border-box;{SH}')
           + nodes + '</div>')
    return (caplogo(False, S_(56, 40))
            + f'<div style="position:absolute;left:76px;right:76px;top:{S_(160,116)}px;text-align:{"right" if ar else "left"}">'
            + h1(J('ثم تأتي', 'Then comes the', ar), J('الإدارة المستمـ' + K + 'ـرة.', 'ongoing management.', ar), ar, S_(70, 56))
            + p(J('تحصيل الإيجار، والصيانة، والفواتير، والمعاينات الدورية، وطلبات المستأجرين.', 'Rent collection, maintenance, bills, inspections and tenant requests.', ar), S_(29, 24), INK, S_(16, 10), 500)
            + '</div>'
            + f'<div style="position:absolute;left:72px;bottom:{S_(100,70)}px">{dia}</div>'
            + arrow(NAVY, ar))


# ---------- 5: Capstone solution ----------
def s5(ar):
    bh = S_(800, 520)
    tasks = [J('الرد على المستأجرين', 'Answer tenant calls', ar), J('متابعة الإيجار المتأخر', 'Chase late rent', ar), J('تنسيق الصيانة', 'Book maintenance', ar),
             J('دفع الفواتير', 'Pay the bills', ar), J('جدولة المعاينات', 'Schedule inspections', ar), J('تجديد العقود', 'Renew contracts', ar), J('حالات الطوارئ', 'Handle emergencies', ar), J('تتبّع المصاريف', 'Track expenses', ar)]
    tl = ''.join(f'<p style="margin:{0 if i == 0 else S_(26,6)}px 0 0;display:flex;align-items:center;gap:12px;font-size:{S_(24,17)}px;font-weight:600;color:#5B6770">'
                 f'<span style="width:{S_(26,22)}px;height:{S_(26,22)}px;flex:none;border-radius:6px;border:2px solid #B9C5C9"></span>{t}</p>' for i, t in enumerate(tasks))
    left = (f'<div style="flex:0.85;min-width:0;padding:{S_(30,20)}px 26px;border-radius:24px;background:#FFF;border:1px solid #E1E8EA">'
            f'<p style="margin:0 0 {S_(20,12)}px;font-size:{S_(18,15)}px;font-weight:700;{"" if ar else "letter-spacing:2px;text-transform:uppercase;"}color:#8A979C">{J("بدون إدارة", "Doing it yourself", ar)}</p>{tl}'
            f'<p style="margin:{S_(18,10)}px 0 0;font-family:{NUM};font-size:{S_(22,18)}px;font-weight:700;color:#8A979C">+ 24/7</p></div>')
    rows = [(J('الإيجار المحصّل', 'Rent collected', ar), True), (J('الصيانة', 'Maintenance', ar), True), (J('الفواتير', 'Bills', ar), True)]
    st = (f'<div style="position:absolute;left:18px;right:18px;bottom:18px;padding:{S_(22,14)}px 22px;border-radius:20px;background:#FFF;{SH}">'
          f'<div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:{S_(20,17)}px;font-weight:700;color:{NAVY}">{J("الكشف الشهري", "Monthly statement", ar)}</span>{ic("doc", S_(28,24))}</div>'
          + ''.join(f'<div style="display:flex;align-items:center;gap:10px;margin-top:{S_(12,8)}px"><span style="width:22px;height:22px;flex:none;border-radius:50%;background:{TEAL};display:flex;align-items:center;justify-content:center">{ic("check", 14, "#FFF", 3.5)}</span>'
                    f'<span style="flex:1;font-size:{S_(18,15)}px;font-weight:600;color:{INK}">{t}</span>{skel("70px", "#D7E1E4", 10)}</div>' for t, _ in rows)
          + f'<div style="margin-top:{S_(14,8)}px;padding-top:{S_(12,8)}px;border-top:1px solid #E4EAEC;display:flex;justify-content:space-between;align-items:center"><span style="font-size:{S_(18,15)}px;font-weight:700;color:{NAVY}">{J("صافي الدخل", "Net income", ar)}</span>{skel("110px", TEAL, 12)}</div>'
          + '</div>')
    right = (f'<div style="flex:1.15;min-width:0;position:relative;border-radius:24px;overflow:hidden">'
             + img(IMG + 'owner.jpg', 'Relaxed property owner on a terrace with a coffee and a tablet', 'position:absolute;inset:0;width:100%;height:100%;object-position:40% 25%')
             + st + '</div>')
    return (caplogo(False, S_(56, 40))
            + f'<div style="position:absolute;left:76px;right:76px;top:{S_(150,110)}px;text-align:{"right" if ar else "left"}">'
            + h1(J('لا ينبغي أن يصبح استثمارك', 'Your investment shouldn’t', ar), J('وظيفتك الثـ' + K + 'ـانية.', 'become your second job.', ar), ar, S_(64, 52))
            + p(J('تتولى كابستون الإدارة اليومية، مع كشوفات مالية شهرية لتبقى على اطلاع.', 'Capstone manages the day-to-day, with monthly financial statements to keep you informed.', ar), S_(28, 23), INK, S_(16, 10), 500)
            + '</div>'
            + f'<div style="position:absolute;left:72px;right:72px;bottom:{S_(110,86)}px;height:{bh}px;display:flex;gap:18px">{left}{right}</div>'
            + f'<p style="position:absolute;{"right" if ar else "left"}:76px;bottom:{S_(52,40)}px;margin:0">{tagline(J("كشف توضيحي", "Illustrative statement", ar), ar)}</p>'
            + arrow(NAVY, ar))


# ---------- 6: closing ----------
def s6(ar):
    return (img(IMG + 'interior.jpg', 'Refined apartment living room overlooking the sea and skyline at golden hour', f'position:absolute;inset:0;width:1080px;height:{H}px;object-position:50% 50%')
            + f'<div style="position:absolute;inset:0;background:linear-gradient(rgba(0,32,48,0.6) 0%,rgba(0,32,48,0.1) 30%,rgba(0,32,48,0.2) 45%,rgba(0,32,48,0.9) 72%,rgba(0,32,48,0.95) 100%)"></div>'
            + caplogo(True, S_(64, 46), S_(66, 56))
            + f'<div style="position:absolute;left:76px;right:76px;bottom:{S_(110,80)}px;text-align:center">'
            + h1(J('أنت تملك العقار.', 'You own the property.', ar), J('ونحن نتـ' + K + 'ـولى الإدارة.', 'We handle the management.', ar), ar, S_(78, 64), '#FFFFFF', TL, 'center')
            + p(J('اكتشف خدمات إدارة العقارات من كابستون.', 'Discover Capstone’s Property Management services.', ar), S_(30, 26), '#FFFFFF', S_(22, 14), 500)
            + f'<p style="margin:{S_(34,22)}px 0 0;display:inline-flex;align-items:center;gap:14px;padding:18px 46px;border-radius:999px;background:#FFF;font-size:{S_(30,27)}px;font-weight:700;color:{NAVY}">{J("تواصل معنا", "Contact us", ar)}'
              f'<svg width="30" height="14" viewBox="0 0 40 16" aria-hidden="true"><path d="{"M40 8H4M11 1L4 8l7 7" if ar else "M0 8h36M29 1l7 7-7 7"}" fill="none" stroke="{NAVY}" stroke-width="3"/></svg></p>'
            + f'<p style="margin:{S_(16,10)}px 0 0;direction:ltr;font-family:{NUM};font-size:{S_(24,21)}px;font-weight:600;letter-spacing:1px;color:{TL}">capstoneproperty.com</p>'
            + '</div>')


if __name__ == '__main__':
    render([s1, s2, s3, s4, s5, s6], OUT)
