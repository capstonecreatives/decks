import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tf_gen as T
from tf_gen import IMG, OUT, LW, LN, NAVY, TEAL, INK, K, H, SH, J, NUM, S_, h1, p, icon, bdi, tflogo, arrow, page, s1

CU = '#C9A07F'          # copper, sampled from the Thirty Five logo
CUL = '#E3C7AC'         # light copper for dark backgrounds
DK = 'rgba(0,30,45,'    # navy-ink overlay base


def eyebrow(t, ar, col=CU, mt=0):
    tt = '' if ar else 'letter-spacing:4px;text-transform:uppercase;'
    return (f'<p style="margin:{mt}px 0 0;display:flex;align-items:center;gap:14px;font-size:{S_(21,19)}px;font-weight:700;{tt}color:{col}">'
            f'<span style="display:inline-block;width:44px;height:2px;background:{col}"></span>{t}</p>')


def caplogo(top=None, white=True):
    top = top if top is not None else S_(60, 42)
    return f'<img src="{LW if white else LN}" alt="Capstone Property" style="position:absolute;left:50%;top:{top}px;transform:translateX(-50%);height:{S_(58,50)}px;width:auto">'


def foot_logo(ar, kind='w', w=None):
    return f'<div style="position:absolute;{"right" if ar else "left"}:72px;bottom:{S_(38,30)}px">{tflogo(kind, w or S_(190,160))}</div>'


def price_txt(ar, size, col):
    fam = 'PXN,TJ,sans-serif' if ar else NUM
    return f'<span style="font-family:{fam};font-weight:700;font-size:{size}px;line-height:1.1;white-space:nowrap;color:{col}">{J(bdi("1.79") + " مليون ر.ق", "QAR 1.79M", ar)}</span>'


# ---------- slide 2: location (full bleed, list on navy fade) ----------
def s2(ar):
    D = [('1', J('دقيقة سيراً', 'min walk', ar), J('شاطئ لوسيل', 'Lusail Beach', ar)),
         ('5', J('دقائق', 'min', ar), J('بوليفارد لوسيل', 'Lusail Boulevard', ar)),
         ('5', J('دقائق', 'min', ar), J('ميريال ووتربارك', 'Meryal Waterpark', ar)),
         ('11', J('دقيقة سيراً', 'min walk', ar), J('بلاس فاندوم', 'Place Vendôme', ar)),
         ('15', J('دقيقة', 'min', ar), J('اللؤلؤة', 'The Pearl', ar)),
         ('30', J('دقيقة', 'min', ar), J('مطار حمد الدولي', 'Hamad Int’l Airport', ar))]
    rows = ''.join(
        f'<div style="display:flex;align-items:center;gap:20px;padding:{S_(18,12)}px 0;border-top:1px solid rgba(227,199,172,0.35)">'
        f'<p style="margin:0;min-width:{S_(84,74)}px;direction:ltr;text-align:{"right" if ar else "left"}"><span style="font-family:{NUM};font-weight:700;font-size:{S_(50,42)}px;line-height:1;color:{CUL}">{n}</span></p>'
        f'<div><p style="margin:0;font-size:{S_(26,23)}px;font-weight:700;line-height:1.2;color:#FFFFFF">{t}</p>'
        f'<p style="margin:2px 0 0;font-size:{S_(19,17)}px;font-weight:500;color:rgba(255,255,255,0.75)">{u}</p></div></div>' for n, u, t in D)
    return (f'<img src="{IMG}f01.jpg" alt="Thirty Five Waterfront towers with palm-lined landscaping" style="position:absolute;inset:0;width:1080px;height:{H}px;object-fit:cover;object-position:{S_("63% 20%","62% 30%")}">'
            f'<div style="position:absolute;inset:0;background:linear-gradient({DK}0.55) 0%,{DK}0) 22%,{DK}0) {S_(30,22)}%,{DK}0.82) {S_(52,46)}%,{DK}0.94) 100%)"></div>'
            + caplogo()
            + f'<div style="position:absolute;left:76px;right:76px;bottom:{S_(120,96)}px;text-align:{"right" if ar else "left"}">'
            + eyebrow(J('المــوقع', 'Location', ar), ar, CUL)
            + f'<div style="margin-top:{S_(18,12)}px">' + h1(J('عنوانك على البحـ' + K + 'ـر', 'A waterfront address', ar), J('في لوسيل.', 'in Lusail.', ar), ar, S_(72, 60), '#FFFFFF', CUL) + '</div>'
            + p(J('وصول مباشر إلى الشاطئ، إطلالات بحرية، وأبرز وجهات المدينة على مقربة منك.', 'Direct beach access, sea views and the city’s key destinations within reach.', ar), S_(26, 23), 'rgba(255,255,255,0.9)', 14, 500)
            + f'<div style="margin-top:{S_(28,16)}px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:44px">{rows}</div></div>'
            + foot_logo(ar, 'w', S_(170, 140)) + arrow('#FFFFFF', ar))


# ---------- slide 3: residences (full bleed + white spec card) ----------
def s3(ar):
    C = [('bed', J('غرفتا نوم', '2 bedrooms', ar)),
         ('area', bdi('107–134') + J(' م²', ' sqm', ar)),
         ('sofa', J('مفروشة بالكامل', 'Fully furnished', ar)),
         ('wave', J('إطلالات بحرية*', 'Sea views*', ar))]
    specs = ''.join(
        f'<div style="flex:1;min-width:0;text-align:center;padding:0 6px;{"" if i == 0 else ("border-right" if ar else "border-left") + ":1px solid #E3E6EA;"}">'
        f'{icon(k, S_(46,40), CU)}<p style="margin:8px 0 0;font-size:{S_(22,20)}px;font-weight:700;line-height:1.2;color:{NAVY}">{t}</p></div>' for i, (k, t) in enumerate(C))
    card = (f'<div style="position:absolute;left:56px;right:56px;top:{S_(150,120)}px;padding:{S_(44,30)}px {S_(48,40)}px {S_(36,26)}px;border-radius:32px;background:#FFFFFF;'
            f'box-shadow:0 24px 60px rgba(0,20,30,0.35);text-align:{"right" if ar else "left"}">'
            + eyebrow(J('المســاكن', 'Residences', ar), ar)
            + f'<div style="margin-top:{S_(16,10)}px">' + h1(J('مفروشة بالكــ' + K + 'ـامل.', 'Fully furnished.', ar), J('مصممة للحياة على البحر.', 'Designed for the waterfront.', ar), ar, S_(66, 54)) + '</div>'
            + p(J('شقق بغرفتي نوم مصممة لأسلوب حياة عصري على الواجهة البحرية.', 'Two-bedroom residences designed for contemporary waterfront living.', ar), S_(25, 22), INK, 12, 500)
            + f'<div style="margin-top:{S_(28,18)}px;padding-top:{S_(26,16)}px;border-top:1px solid #E3E6EA;display:flex">{specs}</div>'
            + f'<p style="margin:{S_(16,10)}px 0 0;font-size:{S_(16,14)}px;color:#6B7780">{J("*حسب الوحدة.", "*Depending on unit.", ar)}</p></div>')
    return (f'<img src="{IMG}liv02.jpg" alt="Furnished living room with a sea view at dusk" style="position:absolute;inset:0;width:1080px;height:{H}px;object-fit:cover;object-position:{S_("14% 100%","14% 100%")}">'
            f'<div style="position:absolute;inset:0;background:linear-gradient({DK}0.75) 0%,{DK}0.35) 40%,{DK}0) 62%,{DK}0) 80%,{DK}0.6) 100%)"></div>'
            + caplogo() + card + foot_logo(ar, 'w', S_(170, 140)) + arrow('#FFFFFF', ar))


# ---------- slide 4: entry point ----------
def s4(ar):
    return (f'<img src="{IMG}bal01.jpg" alt="Private balcony overlooking the sea" style="position:absolute;inset:0;width:1080px;height:{H}px;object-fit:cover;object-position:30% 50%">'
            f'<div style="position:absolute;inset:0;background:linear-gradient(rgba(0,40,58,0.88),rgba(0,40,58,0.7) 55%,rgba(0,40,58,0.92))"></div>'
            + caplogo()
            + f'<div style="position:absolute;left:0;right:0;top:{S_(230,150)}px;text-align:center;padding:0 80px;display:flex;flex-direction:column;align-items:center">'
            + eyebrow(J('نقطة البداية', 'Entry point', ar), ar, CUL)
            + f'<p style="margin:{S_(26,14)}px 0 0;direction:ltr;font-family:{NUM};font-weight:700;font-size:{S_(330,260)}px;line-height:0.95;letter-spacing:-8px;color:#FFFFFF">5%</p>'
            + f'<p style="margin:{S_(14,8)}px 0 0;font-family:{"TJ,sans-serif" if ar else "PF,Georgia,serif"};{"font-weight:700;" if ar else "font-style:italic;"}font-size:{S_(62,52)}px;line-height:1.15;color:{CUL}">{J("دفعــ" + K + "ـة أولى", "down payment.", ar)}</p>'
            + p(J('نقطة انطلاق أسهل لتملّك عقار على الواجهة البحرية.', 'A more accessible starting point<br>for waterfront property ownership.', ar), S_(30, 27), '#FFFFFF', S_(26, 16), 500)
            + '</div>'
            + f'<div style="position:absolute;left:50%;bottom:{S_(150,112)}px;transform:translateX(-50%);display:flex;align-items:center;gap:18px;padding:16px 38px;border-radius:999px;border:2px solid {CUL};white-space:nowrap">'
            + f'<span style="font-size:{S_(22,20)}px;font-weight:700;{"" if ar else "letter-spacing:2px;text-transform:uppercase;"}color:{CUL}">{J("تبدأ من", "Starting from", ar)}</span>'
            + price_txt(ar, S_(44, 38), '#FFFFFF') + '</div>'
            + foot_logo(ar, 'w', S_(170, 140)) + arrow('#FFFFFF', ar))


# ---------- slide 5: payment plan (true timeline) ----------
def s5(ar):
    steps = [(J('الحجز', 'Booking', ar), '5%', ''),
             (J('فترة البناء', 'Construction', ar), '', J('حتى التسليم', 'Until handover', ar)),
             (J('التسليم', 'Handover', ar), J('يونيو ' + bdi('2027'), 'June 2027', ar), ''),
             (J('بعد التسليم', 'Post-handover', ar), '60%', J('على ' + bdi('4') + ' سنوات', 'over 4 years', ar))]
    cols = ''
    for i, (lab, val, sub) in enumerate(steps):
        last = i == 3
        dot = (f'<span style="display:block;margin:0 auto;width:{30 if last else 22}px;height:{30 if last else 22}px;border-radius:50%;'
               f'background:{CU if last else "#FFFFFF"};border:3px solid {CU if last else NAVY};box-sizing:border-box;position:relative;z-index:1"></span>')
        big = '%' in val
        v = (f'<p style="margin:{S_(18,12)}px 0 0;direction:ltr;font-family:{NUM};font-weight:700;font-size:{(S_(64,52) if big else S_(28,24))}px;line-height:1.05;color:{CU if last else NAVY}">{val}</p>' if val
             else f'<p style="margin:{S_(18,12)}px 0 0;font-size:{S_(28,24)}px;font-weight:700;line-height:1.05;color:#9AA3AA">···</p>')
        s = f'<p style="margin:6px 0 0;font-size:{S_(19,17)}px;font-weight:600;color:{TEAL}">{sub}</p>' if sub else ''
        cols += (f'<div style="text-align:center">'
                 f'<p style="margin:0 0 {S_(16,12)}px;font-size:{S_(19,17)}px;font-weight:700;{"" if ar else "letter-spacing:1.5px;text-transform:uppercase;"}color:{NAVY}">{lab}</p>'
                 f'<div style="height:30px;display:flex;align-items:center">{dot}</div>{v}{s}</div>')
    tl = (f'<div style="position:relative;margin-top:{S_(46,26)}px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px">'
          f'<div style="position:absolute;left:12.5%;right:12.5%;top:{S_(42,37)}px;height:2px;background:linear-gradient(90deg,{NAVY},{NAVY} 60%,{CU})"></div>{cols}</div>')
    if ar:
        tl = tl.replace(f'linear-gradient(90deg,{NAVY},{NAVY} 60%,{CU})', f'linear-gradient(270deg,{NAVY},{NAVY} 60%,{CU})')
    ph = S_(600, 450)
    body = (eyebrow(J('خطة السداد', 'Payment plan', ar), ar)
            + f'<div style="margin-top:{S_(16,10)}px">' + h1(J('خطة سداد تمتد', 'The payment plan', ar), J('لما بعد التسلـ' + K + 'ـيم.', 'extends beyond handover.', ar), ar, S_(66, 56)) + '</div>'
            + tl
            + f'<div style="margin-top:{S_(40,22)}px;padding:{S_(22,14)}px {S_(28,22)}px;border-radius:18px;background:#F4EDE6;{"border-right" if ar else "border-left"}:4px solid {CU}">'
            + p(J(f'{bdi("60%")} تُسدَّد على أربع سنوات بعد التسليم، لمرونة أكبر في السداد.', '60% payable over four years after handover, offering greater payment flexibility.', ar), S_(25, 22), NAVY, 0, 600)
            + '</div>'
            + p(J('*تخضع شروط السداد للتغيير.', '*Payment terms subject to change.', ar), S_(17, 15), '#6B7780', 12, 400))
    return (f'<img src="{IMG}f03.jpg" alt="Infinity pool and landscaped podium terrace at sunset" style="position:absolute;left:0;top:0;width:1080px;height:{ph}px;object-fit:cover;object-position:45% 62%">'
            f'<div style="position:absolute;left:0;top:0;width:1080px;height:220px;background:linear-gradient({DK}0.55),{DK}0))"></div>'
            + caplogo()
            + f'<div style="position:absolute;left:0;right:0;top:{ph-44}px;bottom:0;background:#FFFFFF;border-radius:40px 40px 0 0;padding:{S_(54,36)}px 76px 0;text-align:{"right" if ar else "left"}">{body}</div>'
            + foot_logo(ar, 'c', S_(170, 140)) + arrow(NAVY, ar))


# ---------- slide 6: closing (full bleed hero, CTA on navy fade) ----------
def s6(ar):
    wa = ('<svg width="38" height="38" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#003850" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
          '<path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.6z"/><path d="M9 8.6c.2-.5.6-.6 1-.6.3 0 .5.4.7.9l.4 1c.1.3 0 .6-.2.8l-.5.5c.5 1 1.4 1.9 2.4 2.4l.5-.5c.2-.2.5-.3.8-.2l1 .4c.5.2.9.4.9.7 0 .4-.1.8-.6 1-.7.4-1.6.5-2.6 0a9 9 0 0 1-4-4c-.5-1-.4-1.9 0-2.6z"/></svg>')
    return (f'<img src="{IMG}f04.jpg" alt="Thirty Five Waterfront arrival and podium entrance" style="position:absolute;inset:0;width:1080px;height:{H}px;object-fit:cover;object-position:{S_("42% 50%","42% 50%")}">'
            f'<div style="position:absolute;inset:0;background:linear-gradient({DK}0.6) 0%,{DK}0.1) 20%,{DK}0.15) {S_(34,26)}%,{DK}0.88) {S_(56,50)}%,{DK}0.96) 100%)"></div>'
            + f'<div style="position:absolute;left:0;right:0;top:{S_(64,40)}px;text-align:center">{tflogo("w", S_(300,240))}</div>'
            + f'<div style="position:absolute;left:0;right:0;bottom:{S_(120,92)}px;padding:0 76px;text-align:center;display:flex;flex-direction:column;align-items:center">'
            + h1(J('الموقع. أسلوب الحياة.', 'The location. The lifestyle.', ar), J('خطة السـ' + K + 'ـداد.', 'The payment plan.', ar), ar, S_(64, 52), '#FFFFFF', CUL, 'center')
            + p(J(f'اكتشف الوحدات المتاحة في {bdi("Thirty Five Waterfront")} مع كابستون.', 'Explore available units at<br>Thirty Five Waterfront with Capstone.', ar), S_(26, 23), 'rgba(255,255,255,0.9)', S_(18, 10), 500, 'text-align:center')
            + f'<div style="margin-top:{S_(30,16)}px;width:120px;height:2px;background:{CU}"></div>'
            + f'<p style="margin:{S_(26,14)}px 0 0;font-size:{S_(21,19)}px;font-weight:700;{"" if ar else "letter-spacing:3px;text-transform:uppercase;"}color:{CUL}">{J("تبدأ من", "Starting from", ar)}</p>'
            + f'<p style="margin:4px 0 0">{price_txt(ar, S_(72, 58), "#FFFFFF")}</p>'
            + f'<p style="margin:{S_(24,14)}px 0 0;direction:ltr;display:inline-flex;align-items:center;gap:14px;padding:14px 36px 14px 26px;border-radius:999px;background:#FFFFFF;font-family:{NUM};font-size:{S_(42,36)}px;font-weight:700;letter-spacing:1px;color:{NAVY}">{wa}3047 3333</p>'
            + f'<p style="margin:{S_(14,8)}px 0 0;direction:ltr;font-family:{NUM};font-size:{S_(21,19)}px;font-weight:600;letter-spacing:1.5px;color:rgba(255,255,255,0.85)">capstoneproperty.com</p>'
            + '</div>'
            + f'<div style="position:absolute;left:72px;right:72px;bottom:{S_(40,30)}px;display:flex;align-items:center;justify-content:space-between;direction:ltr">'
            + f'<p style="margin:0;font-size:{S_(16,14)}px;color:rgba(255,255,255,0.7);direction:{"rtl" if ar else "ltr"}">{J("الصور تصاميم توضيحية. تطبق الشروط والأحكام.", "Images are renders for illustration. T&amp;Cs apply.", ar)}</p>'
            + f'<p style="margin:0;display:flex;align-items:center;gap:10px;font-size:{S_(15,13)}px;font-weight:600;letter-spacing:1px;color:rgba(255,255,255,0.75)">{J("المبيعات عبر", "SALES BY", ar)}<img src="{LW}" alt="Capstone Property" style="height:{S_(38,32)}px;width:auto"></p></div>')


SL = [s1, s2, s3, s4, s5, s6]
if __name__ == '__main__':
    names = []
    for i, f in enumerate(SL, 1):
        for ar in (False, True):
            n = f'{"AR" if ar else "EN"}-0{i}'
            names.append(n)
            open(OUT + n + '.html', 'w').write(page(f(ar), ar))
    print(' '.join(names))
