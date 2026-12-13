import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'engine'))
import cb
IMG = 'file://' + HERE + '/img/'
OUT = HERE + '/render/'
os.makedirs(OUT, exist_ok=True)
LW, LN = cb.LW, cb.LN
NAVY, TEAL, INK = '#003850', '#45828C', '#26323B'
K = 'ـ' * 10
H = int(sys.argv[1]) if len(sys.argv) > 1 else 1350   # canvas height (1350 portrait, 1080 square)
head = cb.head
SH = 'box-shadow:0 14px 36px rgba(0,30,45,0.16),0 2px 6px rgba(0,30,45,0.06)'
J = lambda a, e, ar: a if ar else e
NUM = 'PX,Arial,sans-serif'


def page(body, ar):
    ff = 'PXN, TJ, Arial, sans-serif' if ar else 'PX, Arial, sans-serif'
    return head + (f'<div style="position:relative;width:1080px;height:{H}px;overflow:hidden;background:#FFFFFF;'
                   f'font-family:{ff};color:{NAVY};direction:{"rtl" if ar else "ltr"}">' + body + '</div></body></html>')


def arrow(col, ar):
    d = 'M40 8H4M11 1L4 8l7 7' if ar else 'M0 8h36M29 1l7 7-7 7'
    return (f'<p style="position:absolute;{"left" if ar else "right"}:72px;bottom:48px;margin:0">'
            f'<svg width="40" height="16" viewBox="0 0 40 16" aria-hidden="true"><path d="{d}" fill="none" stroke="{col}" stroke-width="2.5"/></svg></p>')


def h1(a, b, ar, size=76, col=NAVY, col2=TEAL, align=None):
    al = f'text-align:{align};' if align else ''
    if ar:
        return f'<h1 style="margin:0;{al}font-family:TJ,sans-serif;font-weight:700;font-size:{int(size*0.86)}px;line-height:1.3;color:{col}">{a}<span style="display:block;color:{col2}">{b}</span></h1>'
    return f'<h1 style="margin:0;{al}font-family:PF,Georgia,serif;font-weight:400;font-size:{size}px;line-height:1.08;letter-spacing:-1px;color:{col}">{a}<span style="display:block;font-style:italic;color:{col2}">{b}</span></h1>'


def p(t, size=30, col=INK, mt=22, w=600, extra=''):
    return f'<p style="margin:{mt}px 0 0;font-size:{size}px;font-weight:{w};line-height:1.4;color:{col};{extra}">{t}</p>'


IC = {
    'bed': '<path d="M3 18V7M3 13h18v5M21 18v-3a3 3 0 0 0-3-3h-7v1"/><circle cx="7" cy="10.5" r="1.8"/>',
    'area': '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 9h3M9 4v3M20 15h-3M15 20v-3"/>',
    'sofa': '<path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3 18v-5a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5z"/><path d="M5 18v2M19 18v2"/>',
    'wave': '<path d="M3 15c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0M3 19c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0"/><circle cx="16" cy="7" r="3"/>',
    'pin': '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
}


def icon(k, s=50, col=TEAL):
    return f'<svg width="{s}" height="{s}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="{col}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">{IC[k]}</svg>'


def bdi(t):
    return f'<bdi dir="ltr">{t}</bdi>'


def tflogo(kind, w, style=''):
    alt = 'Thirty Five Lusail Waterfront'
    return f'<img src="{IMG}logo_{kind}.png" alt="{alt}" style="width:{w}px;height:auto;{style}">'


SQ = H == 1080
S_ = lambda a, b: b if SQ else a      # pick portrait/square value


# ---------- slide 1: hook ----------
def s1(ar):
    hl = h1(J('ليست كل العقارات', 'Not all waterfront', ar), J('على البحر متشـ' + K + 'ـابهة.', 'homes are created equal.', ar), ar,
            S_(82, 70), '#FFFFFF', '#CFEAEE', 'center')
    sub = J(f'إليك لماذا يستحق {bdi("Thirty Five Waterfront")} نظرة أقرب.', 'Here’s why Thirty Five Waterfront<br>is worth a closer look.', ar)
    return (f'<img src="{IMG}{S_("cover.jpg","cover_sq.jpg")}" alt="Thirty Five Waterfront twin towers on the Lusail beachfront" style="position:absolute;inset:0;width:1080px;height:{H}px;object-fit:cover">'
            f'<div style="position:absolute;inset:0;background:linear-gradient(rgba(0,32,48,0.72) 0%,rgba(0,32,48,0.4) 28%,rgba(0,32,48,0) 42%,rgba(0,32,48,0) 76%,rgba(0,32,48,0.6) 100%)"></div>'
            f'<div style="position:absolute;left:0;right:0;top:{S_(68,48)}px;padding:0 72px;text-align:center;text-shadow:0 2px 14px rgba(0,30,50,0.4)">'
            f'<img src="{LW}" alt="Capstone Property" style="height:{S_(62,54)}px;width:auto">'
            f'<div style="margin-top:{S_(40,26)}px">{hl}</div>'
            + p(sub, S_(31, 28), '#FFFFFF', 20, 500) + '</div>'
            f'<div style="position:absolute;left:0;right:0;bottom:{S_(64,52)}px;text-align:center">{tflogo("w", S_(330,290))}</div>'
            + arrow('#FFFFFF', ar))


def panel(photo, pos, alt, ph, inner, ar):
    return (f'<img src="{IMG}{photo}" alt="{alt}" style="position:absolute;left:0;top:0;width:1080px;height:{ph}px;object-fit:cover;object-position:{pos}">'
            f'<div style="position:absolute;left:0;top:0;width:1080px;height:240px;background:linear-gradient(rgba(0,30,45,0.55),rgba(0,30,45,0))"></div>'
            f'<img src="{LW}" alt="Capstone Property" style="position:absolute;left:50%;top:{S_(60,40)}px;transform:translateX(-50%);height:{S_(60,52)}px;width:auto">'
            f'<div style="position:absolute;left:0;right:0;top:{ph-50}px;bottom:0;background:#FFF;border-radius:40px 40px 0 0;padding:{S_(58,42)}px 76px 0;text-align:{"right" if ar else "left"}">{inner}</div>'
            f'<div style="position:absolute;{"right" if ar else "left"}:72px;bottom:{S_(36,30)}px">{tflogo("c", S_(190,160))}</div>'
            + arrow(NAVY, ar))


# ---------- slide 2: location ----------
def s2(ar):
    D = [('1', J('دقيقة سيراً', 'min walk', ar), J('شاطئ لوسيل', 'Lusail Beach', ar)),
         ('5', J('دقائق', 'min', ar), J('ميريال ووتربارك', 'Meryal Waterpark', ar)),
         ('5', J('دقائق', 'min', ar), J('بوليفارد لوسيل', 'Lusail Boulevard', ar)),
         ('11', J('دقيقة سيراً', 'min walk', ar), J('بلاس فاندوم', 'Place Vendôme', ar)),
         ('15', J('دقيقة', 'min', ar), J('اللؤلؤة', 'The Pearl', ar)),
         ('30', J('دقيقة', 'min', ar), J('مطار حمد الدولي', 'Hamad Int’l Airport', ar))]
    rows = ''.join(
        f'<div style="display:flex;align-items:center;gap:18px;padding:{S_(18,12)}px 22px;border-radius:20px;background:#FFF;{SH}">'
        f'<p style="margin:0;min-width:{S_(92,80)}px;text-align:center;direction:ltr"><span style="display:block;font-family:{NUM};font-weight:700;font-size:{S_(46,38)}px;line-height:1;color:{NAVY}">{n}</span>'
        f'<span style="display:block;margin-top:4px;font-size:{S_(19,17)}px;font-weight:600;color:{TEAL}">{u}</span></p>'
        f'<p style="margin:0;font-size:{S_(25,22)}px;font-weight:700;line-height:1.2;color:{NAVY}">{t}</p></div>' for n, u, t in D)
    inner = (h1(J('عنوانك على البحـ' + K + 'ـر', 'A waterfront address', ar), J('في لوسيل.', 'in Lusail.', ar), ar, S_(70, 60))
             + p(J('وصول مباشر إلى الشاطئ، إطلالات بحرية، وأبرز وجهات المدينة على مقربة منك.', 'Direct beach access, sea views and the city’s key destinations within reach.', ar), S_(27, 24), INK, 16, 500)
             + f'<div style="margin-top:{S_(30,20)}px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:{S_(16,12)}px">{rows}</div>')
    return panel('f01.jpg', '62% 40%', 'Thirty Five Waterfront towers with palm-lined landscaping', S_(610, 330), inner, ar)


# ---------- slide 3: residences ----------
def s3(ar):
    C = [('bed', J('غرفتا نوم', '2 bedrooms', ar), J('شقق بتصميم عصري', 'Contemporary layouts', ar)),
         ('area', bdi('107–134') + J(' م²', ' sqm', ar), J('شاملة الشرفة', 'Including balcony', ar)),
         ('sofa', J('مفروشة بالكامل', 'Fully furnished', ar), J('الأثاث مشمول', 'Furniture included', ar)),
         ('wave', J('إطلالات بحرية', 'Sea views', ar), J('حسب الوحدة', 'Depending on unit', ar))]
    cards = ''.join(
        f'<div style="display:flex;align-items:center;gap:18px;padding:{S_(24,16)}px 22px;border-radius:22px;background:#FFF;{SH}">{icon(k, S_(50,44))}'
        f'<div><p style="margin:0;font-size:{S_(28,25)}px;font-weight:700;line-height:1.2;color:{NAVY}">{t}</p>'
        f'<p style="margin:4px 0 0;font-size:{S_(22,20)}px;line-height:1.3;color:{INK}">{s}</p></div></div>' for k, t, s in C)
    inner = (h1(J('مفروشة بالكــ' + K + 'ـامل.', 'Fully furnished.', ar), J('مصممة للحياة على البحر.', 'Designed for the waterfront.', ar), ar, S_(70, 60))
             + p(J('شقق بغرفتي نوم مصممة لأسلوب حياة عصري على الواجهة البحرية.', 'Two-bedroom residences designed for contemporary waterfront living.', ar), S_(27, 24), INK, 16, 500)
             + f'<div style="margin-top:{S_(30,20)}px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:{S_(18,12)}px">{cards}</div>')
    return panel('liv02.jpg', '20% 60%', 'Furnished living room with a sea view at dusk', S_(700, 400), inner, ar)


# ---------- slide 4: entry point ----------
def s4(ar):
    return (f'<img src="{IMG}bal01.jpg" alt="Private balcony overlooking the sea" style="position:absolute;inset:0;width:1080px;height:{H}px;object-fit:cover;object-position:30% 50%">'
            f'<div style="position:absolute;inset:0;background:linear-gradient(rgba(0,40,58,0.86),rgba(0,40,58,0.72) 55%,rgba(0,40,58,0.9))"></div>'
            f'<img src="{LW}" alt="Capstone Property" style="position:absolute;left:50%;top:{S_(60,44)}px;transform:translateX(-50%);height:{S_(60,52)}px;width:auto">'
            f'<div style="position:absolute;left:0;right:0;top:{S_(250,160)}px;text-align:center;padding:0 80px">'
            f'<p style="margin:0;direction:ltr;font-family:{NUM};font-weight:700;font-size:{S_(330,270)}px;line-height:0.95;letter-spacing:-8px;color:#FFFFFF">5%</p>'
            f'<p style="margin:{S_(18,10)}px 0 0;font-family:{"TJ,sans-serif" if ar else "PF,Georgia,serif"};{"font-weight:700;" if ar else "font-style:italic;"}font-size:{S_(64,54)}px;line-height:1.15;color:#CFEAEE">{J("دفعــ" + K + "ـة أولى", "down payment.", ar)}</p>'
            + p(J('نقطة انطلاق أسهل لتملّك عقار على الواجهة البحرية.', 'A more accessible starting point<br>for waterfront property ownership.', ar), S_(31, 28), '#FFFFFF', S_(28, 18), 500)
            + '</div>'
            f'<div style="position:absolute;left:50%;bottom:{S_(150,120)}px;transform:translateX(-50%);display:flex;align-items:center;gap:18px;padding:18px 40px;border-radius:999px;background:#FFFFFF;white-space:nowrap;{SH}">'
            f'<span style="font-size:{S_(24,22)}px;font-weight:700;{"" if ar else "letter-spacing:2px;text-transform:uppercase;"}color:{TEAL}">{J("تبدأ من", "Starting from", ar)}</span>'
            f'<span style="font-family:{NUM if not ar else "PXN,TJ,sans-serif"};font-weight:700;font-size:{S_(46,40)}px;color:{NAVY}">{J(bdi("1.79") + " مليون ر.ق", "QAR 1.79M", ar)}</span></div>'
            f'<div style="position:absolute;{"right" if ar else "left"}:72px;bottom:{S_(36,30)}px">{tflogo("w", S_(190,160))}</div>'
            + arrow('#FFFFFF', ar))


# ---------- slide 5: payment plan ----------
def s5(ar):
    steps = [(J('الحجز', 'Booking', ar), '5%', False),
             (J('فترة البناء', 'Construction', ar), '', False),
             (J('التسليم', 'Handover', ar), J('يونيو ' + bdi('2027'), 'June 2027', ar), False),
             (J('بعد التسليم', 'Post-handover', ar), '60%', True)]
    nodes = ''
    for i, (t, v, hi) in enumerate(steps):
        bg = NAVY if hi else '#FFFFFF'
        tc = '#FFFFFF' if hi else NAVY
        sc = '#CFEAEE' if hi else TEAL
        val = f'<p style="margin:8px 0 0;direction:ltr;font-family:{NUM};font-weight:700;font-size:{S_(44,36) if "%" in v else S_(26,23)}px;line-height:1.1;color:{tc}">{v}</p>' if v else f'<p style="margin:8px 0 0;font-size:{S_(26,23)}px;font-weight:700;color:{tc}">—</p>'
        extra = f'<p style="margin:6px 0 0;font-size:{S_(19,17)}px;font-weight:600;color:{sc}">{J("على " + bdi("4") + " سنوات", "over 4 years", ar)}</p>' if hi else ''
        nodes += (f'<div style="flex:1;min-width:0;text-align:center;padding:{S_(26,18)}px 10px;border-radius:22px;background:{bg};{SH}">'
                  f'<p style="margin:0;font-size:{S_(21,19)}px;font-weight:700;{"" if ar else "letter-spacing:1px;text-transform:uppercase;"}color:{sc}">{t}</p>{val}{extra}</div>')
    line = f'<div style="position:relative;margin-top:{S_(34,22)}px;display:flex;gap:14px;align-items:stretch">{nodes}</div>'
    inner = (h1(J('خطة سداد تمتد', 'The payment plan', ar), J('لما بعد التسلـ' + K + 'ـيم.', 'extends beyond handover.', ar), ar, S_(68, 58))
             + line
             + p(J(f'{bdi("60%")} تُسدَّد على أربع سنوات بعد التسليم، لمرونة أكبر في السداد.', '60% payable over four years after handover, offering greater payment flexibility.', ar), S_(27, 24), INK, S_(28, 18), 500)
             + p(J('*تخضع شروط السداد للتغيير.', '*Payment terms subject to change.', ar), S_(19, 17), '#5B6770', 10, 400))
    return panel('f03.jpg', '45% 60%', 'Infinity pool and landscaped podium terrace at sunset', S_(660, 380), inner, ar)


# ---------- slide 6: closing ----------
def s6(ar):
    wa = ('<svg width="40" height="40" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#FFFFFF" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'
          '<path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.6z"/><path d="M9 8.6c.2-.5.6-.6 1-.6.3 0 .5.4.7.9l.4 1c.1.3 0 .6-.2.8l-.5.5c.5 1 1.4 1.9 2.4 2.4l.5-.5c.2-.2.5-.3.8-.2l1 .4c.5.2.9.4.9.7 0 .4-.1.8-.6 1-.7.4-1.6.5-2.6 0a9 9 0 0 1-4-4c-.5-1-.4-1.9 0-2.6z"/></svg>')
    return (f'<div style="position:absolute;left:0;right:0;top:{S_(64,40)}px;padding:0 76px;text-align:center;display:flex;flex-direction:column;align-items:center">'
            + tflogo('c', S_(300, 250))
            + f'<div style="margin-top:{S_(36,22)}px">' + h1(J('الموقع. أسلوب الحياة.', 'The location. The lifestyle.', ar), J('خطة السـ' + K + 'ـداد.', 'The payment plan.', ar), ar, S_(64, 54), NAVY, TEAL, 'center') + '</div>'
            + p(J(f'اكتشف الوحدات المتاحة في {bdi("Thirty Five Waterfront")} مع كابستون.', 'Explore available units at<br>Thirty Five Waterfront with Capstone.', ar), S_(27, 24), INK, S_(18, 12), 500, 'text-align:center')
            + f'<p style="margin:{S_(24,14)}px 0 0;font-size:{S_(22,20)}px;font-weight:700;{"" if ar else "letter-spacing:2px;text-transform:uppercase;"}color:{TEAL}">{J("تبدأ من", "Starting from", ar)}</p>'
            + f'<p style="margin:2px 0 0;font-family:{NUM if not ar else "PXN,TJ,sans-serif"};font-weight:700;font-size:{S_(70,58)}px;line-height:1.1;white-space:nowrap;color:{NAVY}">{J(bdi("1.79") + " مليون ر.ق", "QAR 1.79M", ar)}</p>'
            + f'<p style="margin:{S_(20,12)}px 0 0;direction:ltr;display:inline-flex;align-items:center;gap:14px;padding:14px 36px 14px 26px;border-radius:999px;background:{NAVY};font-family:{NUM};font-size:{S_(44,38)}px;font-weight:700;letter-spacing:1px;color:#FFFFFF">{wa}3047 3333</p>'
            + f'<p style="margin:{S_(12,8)}px 0 0;direction:ltr;font-family:{NUM};font-size:{S_(22,20)}px;font-weight:600;letter-spacing:1px;color:{TEAL}">capstoneproperty.com</p>'
            + '</div>'
            f'<img src="{IMG}f04.jpg" alt="Thirty Five Waterfront arrival and lobby entrance" style="position:absolute;left:76px;right:76px;bottom:{S_(120,104)}px;width:928px;height:{S_(440,0) or 230}px;object-fit:cover;object-position:50% 60%;border-radius:24px;{SH}">'
            f'<div style="position:absolute;left:76px;right:76px;bottom:{S_(40,32)}px;display:flex;align-items:center;justify-content:space-between;direction:ltr">'
            f'<p style="margin:0;font-size:{S_(17,15)}px;color:#6B7780;direction:{"rtl" if ar else "ltr"}">{J("الصور تصاميم توضيحية. تطبق الشروط والأحكام.", "Images are renders for illustration. T&amp;Cs apply.", ar)}</p>'
            f'<p style="margin:0;display:flex;align-items:center;gap:10px;font-size:{S_(16,14)}px;font-weight:600;color:#6B7780">{J("المبيعات عبر", "SALES BY", ar)}<img src="{LN}" alt="Capstone Property" style="height:{S_(40,34)}px;width:auto"></p></div>')


SL = [s1, s2, s3, s4, s5, s6]
if __name__ == '__main__':
    names = []
    for i, f in enumerate(SL, 1):
        for ar in (False, True):
            n = f'{"AR" if ar else "EN"}-0{i}'
            names.append(n)
            open(OUT + n + '.html', 'w').write(page(f(ar), ar))
    print(' '.join(names))
