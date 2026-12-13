import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'engine'))
from cb import *

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = 'file://' + HERE + '/img/'
OUT = HERE + '/render/'
SEG = [(360000, NAVY), (414000, TEAL), (624000, '#8FB9BF')]
TOT = 1398000


def qar(n, ar, size, col=NAVY, w=700):
    fam = 'PXN,TJ,sans-serif' if ar else NUM
    v = f'{n:,}'
    t = J(bdi(v) + ' ر.ق', 'QAR ' + v, ar)
    return f'<span style="font-family:{fam};font-weight:{w};font-size:{size}px;line-height:1;white-space:nowrap;color:{col}">{t}</span>'


def years_bar(a, b, ar, dark=False):
    """10 segments (years); a..b highlighted, earlier ones filled softer."""
    segs = ''
    for y in range(1, 11):
        if a <= y <= b:
            c = TEAL if not dark else TL
        elif y < a:
            c = '#B9CED2' if not dark else 'rgba(207,234,238,0.45)'
        else:
            c = '#E4EAEC' if not dark else 'rgba(255,255,255,0.15)'
        segs += f'<span style="flex:1;height:10px;border-radius:5px;background:{c}"></span>'
    return f'<div style="display:flex;gap:6px;margin-top:14px">{segs}</div>'


def tally(upto, ar, dark=False):
    """Stacked running-total bar; segments up to `upto` filled."""
    bar = ''
    for i, (v, c) in enumerate(SEG):
        on = i < upto
        st = f'background:{c};' if on else f'border:2px dashed {"#C3CDD1" if not dark else "rgba(255,255,255,0.3)"};'
        bar += f'<span style="flex:{v};height:{S_(48,38)}px;border-radius:8px;{st}box-sizing:border-box"></span>'
    run = sum(v for v, _ in SEG[:upto])
    lab = J('إجمالي الإيجار حتى الآن', 'Running total', ar)
    lc = '#5B6770' if not dark else TL
    return (f'<div style="margin-top:{S_(34,20)}px">'
            f'<div style="display:flex;justify-content:space-between;align-items:baseline">'
            f'<p style="margin:0;font-size:{S_(21,19)}px;font-weight:700;{"" if ar else "letter-spacing:2px;text-transform:uppercase;"}color:{lc}">{lab}</p>'
            f'<p style="margin:0">{qar(run, ar, S_(34,30), NAVY if not dark else "#FFF")}</p></div>'
            f'<div style="display:flex;gap:6px;margin-top:12px">{bar}</div></div>')


import os
HOOK = os.environ.get('HOOK', 'A')
P10 = '<span style="font-family:PX,Arial,sans-serif;font-style:normal;font-size:0.9em">10</span>'


def big10(ar):
    return (f'<p style="margin:0;direction:ltr;text-align:{"right" if ar else "left"};font-family:{NUM};font-weight:700;font-size:{S_(250,200)}px;line-height:0.85;letter-spacing:-6px;color:#FFFFFF">10'
            + f'<span style="font-size:{S_(84,68)}px;letter-spacing:4px;color:{TL};{"font-family:TJ,sans-serif;letter-spacing:0;" if ar else ""}"> {J("سنوات", "YEARS", ar)}</span></p>')


def subl(t, ar, mt=None):
    return f'<p style="margin:{mt if mt is not None else S_(24,14)}px 0 0;max-width:{S_(900,860)}px;font-size:{S_(32,28)}px;font-weight:600;line-height:1.35;color:#FFFFFF;{"margin-left:auto;" if ar else ""}">{t}</p>'


def hook_block(ar):
    if HOOK == 'B':
        return (big10(ar)
                + f'<div style="margin-top:{S_(34,22)}px">' + h1(J('قطر بيتك منذ ' + bdi('10') + ' سنوات.', 'Qatar has been home for ' + P10 + ' years.', ar),
                                                                 J('لكن على الورق، البيت ليس لـ' + K + 'ـك.', 'But on paper, it’s still someone else’s.', ar), ar, S_(70, 58), '#FFFFFF', TL) + '</div>'
                + subl(J('لنرَ كم كلّفك هذا البيت.', 'Let’s see what that home has cost you.', ar), ar))
    if HOOK == 'C':
        rows = [('10', J('سنوات في قطر', 'years in Qatar', ar), '#FFFFFF'), ('3', J('منازل', 'homes', ar), '#FFFFFF'), ('0', J('منها ملكك', 'owned', ar), TL)]
        sb = ''.join(f'<div style="display:flex;align-items:baseline;gap:{S_(28,22)}px;padding:{S_(6,2)}px 0;{"border-top:1px solid rgba(207,234,238,0.3);" if i else ""}">'
                     f'<span style="min-width:{S_(150,120)}px;direction:ltr;text-align:{"left" if ar else "right"};font-family:{NUM};font-weight:700;font-size:{S_(150,116)}px;line-height:1;letter-spacing:-4px;color:{c}">{n}</span>'
                     f'<span style="font-family:{"TJ,sans-serif" if ar else "PF,Georgia,serif"};{"font-weight:700;" if ar else "font-style:italic;"}font-size:{S_(58,48)}px;color:{c if i == 2 else "#FFFFFF"}">{t}</span></div>'
                     for i, (n, t, c) in enumerate(rows))
        return sb + subl(J('إذن، كم كلّفتك هذه السنوات العشر؟', 'So what did a decade of home cost you?', ar), ar, S_(30, 16))
    return (big10(ar)
            + f'<div style="margin-top:{S_(34,22)}px">' + h1(J('لنفترض أن قطر كانت', 'Let’s say Qatar has been', ar), J('بيتك لعشر سـ' + K + 'ـنوات.', 'home for ' + P10 + ' years.', ar), ar, S_(74, 62), '#FFFFFF', TL) + '</div>'
            + subl(J('هل حسبت يوماً كم كلّفك هذا البيت؟', 'Have you ever added up what that home has cost you?', ar), ar))


# ---------- 1: hook ----------
def s1(ar):
    rc = (f'<div style="position:absolute;{"left" if ar else "right"}:72px;bottom:{S_(130,104)}px;width:{S_(300,260)}px;padding:22px 26px 26px;background:#FFF;border-radius:6px;{SH};transform:rotate({"3" if ar else "-3"}deg)">'
          f'<p style="margin:0;font-size:{S_(17,15)}px;font-weight:700;{"" if ar else "letter-spacing:3px;"}color:{TEAL}">{J("إجمالي الإيجار", "TOTAL RENT PAID", ar)}</p>'
          + ''.join(f'<div style="display:flex;justify-content:space-between;margin-top:12px"><span style="width:{w}px;height:8px;border-radius:4px;background:#E4EAEC"></span><span style="width:60px;height:8px;border-radius:4px;background:#E4EAEC"></span></div>' for w in (110, 140, 90))
          + f'<div style="margin-top:16px;padding-top:14px;border-top:2px dashed #C3CDD1;display:flex;justify-content:space-between;align-items:center;direction:ltr">'
            f'<span style="font-family:{NUM};font-weight:700;font-size:{S_(24,21)}px;color:{NAVY}">QAR</span>'
            f'<span style="font-family:{NUM};font-weight:700;font-size:{S_(30,26)}px;color:{NAVY};filter:blur(7px)">1,398,000</span></div></div>')
    return (img(IMG + 'home.jpg', 'Cosy balcony with a coffee cup overlooking the Doha skyline at golden hour', f'position:absolute;inset:0;width:1080px;height:{H}px;object-position:50% 70%')
            + f'<div style="position:absolute;inset:0;background:linear-gradient(rgba(0,32,48,0.9) 0%,rgba(0,32,48,0.7) 40%,rgba(0,32,48,0.15) 70%,rgba(0,32,48,0.35) 100%)"></div>'
            + caplogo(True, S_(60, 44), pos='side', ar=ar)
            + f'<div style="position:absolute;left:72px;right:72px;top:{S_(170,128)}px;text-align:{"right" if ar else "left"}">'
            + hook_block(ar)
            + '</div>'
            + f'<p style="position:absolute;{"right" if ar else "left"}:72px;bottom:{S_(140,112)}px;margin:0;padding:16px 30px;border-radius:999px;background:#FFFFFF;font-size:{S_(28,25)}px;font-weight:700;color:{NAVY}">{J("لنحسبها معاً.", "Let’s do the maths.", ar)}</p>'
            + rc + arrow('#FFFFFF', ar))


# ---------- 2-4: chapters ----------
def chapter(ar, n, photo, pos, alt, yrs, a, b, l1, l2, rate, months, total):
    ph = S_(690, 450)
    eb = J(f'السنوات {bdi(f"{a}–{b}")}', f'Years {a}–{b}', ar)
    calc = (f'<p style="margin:{S_(26,16)}px 0 0;display:flex;align-items:center;flex-wrap:wrap;gap:12px;font-size:{S_(28,25)}px;font-weight:600;color:{INK}">'
            f'{qar(rate, ar, S_(32,28), NAVY)}<span>{J("شهرياً", "/ month", ar)}</span>'
            f'<span style="font-family:{NUM};color:{TEAL};font-size:{S_(32,28)}px">×</span>'
            f'<span style="font-family:{NUM};font-weight:700;font-size:{S_(32,28)}px;color:{NAVY}">{months}</span><span>{J("شهراً", "months", ar)}</span></p>')
    big = (f'<p style="margin:{S_(14,8)}px 0 0;display:flex;align-items:baseline;gap:18px">'
           f'<span style="font-family:{NUM};font-weight:300;font-size:{S_(70,58)}px;color:{TEAL}">=</span>{qar(total, ar, S_(112,92), NAVY)}</p>')
    inner = (eyebrow(eb, ar) + years_bar(a, b, ar)
             + f'<div style="margin-top:{S_(30,18)}px">' + h1(l1, l2, ar, S_(72, 60)) + '</div>'
             + calc + big + tally(n, ar))
    return (img(IMG + photo, alt, f'position:absolute;left:0;top:0;width:1080px;height:{ph}px;object-position:{pos}')
            + f'<div style="position:absolute;left:0;top:0;width:1080px;height:220px;background:linear-gradient(rgba(0,30,45,0.55),rgba(0,30,45,0))"></div>'
            + caplogo(True, S_(56, 40))
            + f'<p style="position:absolute;{"right" if ar else "left"}:72px;top:{ph-130}px;margin:0;padding:10px 22px;border-radius:999px;background:rgba(0,40,58,0.82);direction:ltr;font-family:{NUM};font-size:{S_(22,20)}px;font-weight:700;letter-spacing:2px;color:#FFF">0{n} / 03</p>'
            + f'<div style="position:absolute;left:0;right:0;top:{ph-50}px;bottom:0;background:#FFF;border-radius:40px 40px 0 0;padding:{S_(54,36)}px 76px 0;text-align:{"right" if ar else "left"}">{inner}</div>'
            + arrow(NAVY, ar))


def s2(ar):
    return chapter(ar, 1, 'br1.jpg', '50% 55%', 'Bright one-bedroom apartment with a marina view', '', 1, 3,
                   J('أولاً، شقة بغرفة نوم', 'First, a <span style="font-family:PX,Arial,sans-serif;font-style:normal">1</span>-bedroom', ar), J('في اللؤلـ' + K + 'ـؤة.', 'in The Pearl.', ar), 10000, 36, 360000)


def s3(ar):
    return chapter(ar, 2, 'br2.jpg', '50% 50%', 'Spacious two-bedroom living and dining area', '', 4, 6,
                   J('ثم احتجت إلى', 'Then, you needed', ar), J('مساحة أكـ' + K + 'ـبر.', 'more space.', ar), 11500, 36, 414000)


def s4(ar):
    return chapter(ar, 3, 'villa.jpg', '50% 60%', 'Contemporary family villa with palm trees', '', 7, 10,
                   J('ثم جاءت', 'Next came', ar), J('الفيـ' + K + 'ـلا.', 'the villa.', ar), 13000, 48, 624000)


# ---------- 5: reveal ----------
def s5(ar):
    parts = ''
    labs = [J('شقة بغرفة نوم', '1-bedroom', ar), J('شقة بغرفتي نوم', '2-bedroom', ar), J('فيلا', 'Villa', ar)]
    for i, ((v, c), l) in enumerate(zip(SEG, labs)):
        op = ('<span style="font-family:PX,Arial,sans-serif;font-size:%dpx;color:%s;padding:0 6px">+</span>' % (S_(36, 30), TL)) if i else ''
        parts += (op + f'<div style="text-align:center"><p style="margin:0;font-family:{NUM};font-weight:700;font-size:{S_(36,30)}px;color:#FFF">{v:,}</p>'
                  f'<p style="margin:6px 0 0;display:flex;align-items:center;justify-content:center;gap:8px;font-size:{S_(19,17)}px;font-weight:600;color:{TL}"><span style="width:12px;height:12px;border-radius:3px;background:{c if i else "#5E8FA6"}"></span>{l}</p></div>')
    bar = ''.join(f'<span style="flex:{v};height:{S_(22,18)}px;border-radius:6px;background:{c if i else "#5E8FA6"}"></span>' for i, (v, c) in enumerate(SEG))
    fam = 'PXN,TJ,sans-serif' if ar else NUM
    return ((caplogo(True, S_(60, 44))
             + f'<div style="position:absolute;left:72px;right:72px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center">'
             + f'<p style="margin:0;font-size:{S_(34,30)}px;font-weight:600;color:{TL}">{J(bdi("10") + " سنوات. ثلاثة منازل.", "10 years. Three homes.", ar)}</p>'
             + f'<p style="margin:{S_(40,24)}px 0 0;font-family:{NUM};font-weight:700;font-size:{S_(44,38)}px;letter-spacing:6px;color:{TL}">{J("ر.ق", "QAR", ar)}</p>'
             + f'<p style="margin:4px 0 0;direction:ltr;font-family:{NUM};font-weight:700;font-size:{S_(190,150)}px;line-height:1;letter-spacing:-5px;color:#FFFFFF">1,398,000</p>'
             + f'<p style="margin:{S_(18,10)}px 0 0;font-family:{"TJ,sans-serif" if ar else "PF,Georgia,serif"};{"font-weight:700;" if ar else "font-style:italic;"}font-size:{S_(58,50)}px;color:{TL}">{J("دُفعت إيجـ" + K + "ـاراً.", "paid in rent.", ar)}</p>'
             + f'<div style="margin:{S_(56,30)}px auto 0;width:860px;display:flex;gap:6px">{bar}</div>'
             + f'<div style="margin-top:{S_(26,18)}px;display:flex;justify-content:center;align-items:flex-start;gap:14px;direction:ltr">{parts}</div>'
             + f'<p style="margin:{S_(64,32)}px auto 0;display:inline-block;padding:18px 40px;border-radius:999px;background:#FFFFFF;font-size:{S_(30,27)}px;font-weight:700;color:{NAVY}">{J("أي ما يقارب " + bdi("1.4") + " مليون ر.ق.", "That’s almost QAR 1.4 million.", ar)}</p>'
             + '</div>' + arrow('#FFFFFF', ar)), NAVY)


# ---------- 6: rethink ----------
def s6(ar):
    return (img(IMG + 'keys.jpg', 'Hand holding house keys at an elegant front door', f'position:absolute;inset:0;width:1080px;height:{H}px;object-position:50% 40%')
            + f'<div style="position:absolute;inset:0;background:linear-gradient(rgba(0,32,48,0.55) 0%,rgba(0,32,48,0) 25%,rgba(0,32,48,0) 40%,rgba(0,32,48,0.88) 66%,rgba(0,32,48,0.95) 100%)"></div>'
            + caplogo(True, S_(60, 44))
            + f'<div style="position:absolute;left:72px;right:72px;bottom:{S_(130,100)}px;text-align:{"right" if ar else "left"}">'
            + f'<p style="margin:0;direction:ltr;text-align:{"right" if ar else "left"};font-family:PF,Georgia,serif;font-size:{S_(200,150)}px;line-height:0.7;color:{TL}">?</p>'
            + f'<div style="margin-top:{S_(30,20)}px">' + h1(J('ماذا كان بإمكان ' + bdi('1.4') + ' مليون ر.ق', 'What could <span style="font-family:PX,Arial,sans-serif;font-size:0.86em">QAR 1.4</span> million', ar), J('أن تشتـ' + K + 'ـري لك؟', 'have bought you?', ar), ar, S_(76, 64), '#FFFFFF', TL) + '</div>'
            + f'<div style="margin-top:{S_(30,20)}px;width:80px;height:3px;background:{TL}"></div>'
            + p(J('ربما حان الوقت لاستكشاف التملّك.', 'Maybe it’s time to explore ownership.', ar), S_(34, 30), '#FFFFFF', S_(26, 18), 600)
            + '</div>' + arrow('#FFFFFF', ar))


# ---------- 7: CTA ----------
def s7(ar):
    ph = S_(760, 530)
    return (img(IMG + 'cta.jpg', 'Premium residential building in Doha at dusk', f'position:absolute;left:0;top:0;width:1080px;height:{ph}px;object-position:50% 45%')
            + f'<div style="position:absolute;left:0;top:0;width:1080px;height:220px;background:linear-gradient(rgba(0,30,45,0.5),rgba(0,30,45,0))"></div>'
            + caplogo(True, S_(56, 40))
            + f'<div style="position:absolute;left:0;right:0;top:{ph-50}px;bottom:0;background:#FFF;border-radius:40px 40px 0 0;padding:{S_(60,38)}px 76px 0;text-align:center">'
            + eyebrow(J('تخطط للبقاء في قطر؟', 'Planning to stay in Qatar?', ar), ar, TEAL).replace('display:flex;', 'display:flex;justify-content:center;')
            + f'<div style="margin-top:{S_(22,14)}px">' + h1(J('ربما حان وقت', 'It may be time to', ar), J('التفكير في الشـ' + K + 'ـراء.', 'think about buying.', ar), ar, S_(80, 66), NAVY, TEAL, 'center') + '</div>'
            + p(J('تواصل مع كابستون لاستكشاف العقارات المتاحة.', 'Contact Capstone to explore available properties.', ar), S_(28, 25), INK, S_(20, 12), 500)
            + f'<p style="margin:{S_(34,20)}px 0 0;display:inline-flex;align-items:center;gap:14px;padding:18px 46px;border-radius:999px;background:{NAVY};font-size:{S_(32,28)}px;font-weight:700;color:#FFF">{J("تواصل معنا", "Contact us", ar)}'
              f'<svg width="30" height="14" viewBox="0 0 40 16" aria-hidden="true"><path d="{"M40 8H4M11 1L4 8l7 7" if ar else "M0 8h36M29 1l7 7-7 7"}" fill="none" stroke="#FFF" stroke-width="3"/></svg></p>'
            + f'<p style="margin:{S_(16,10)}px 0 0;direction:ltr;font-family:{NUM};font-size:{S_(24,21)}px;font-weight:600;letter-spacing:1px;color:{TEAL}">capstoneproperty.com</p>'
            + '</div>'
            + f'<p style="position:absolute;left:76px;right:76px;bottom:{S_(40,28)}px;margin:0;text-align:center;font-size:{S_(18,16)}px;color:#6B7780">{J("أرقام الإيجار توضيحية. يترتب على تملّك العقار تكاليف إضافية.", "Rent figures are illustrative. Property ownership also involves additional costs.", ar)}</p>')


if __name__ == '__main__':
    render([s1, s2, s3, s4, s5, s6, s7], OUT)
