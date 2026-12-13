import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'engine'))
from cb import *

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = 'file://' + HERE + '/img/'
OUT = HERE + '/render/'
STEPS = [('عقارات', 'Aqarat'), ('المطوّر', 'Developer'), ('المشروع', 'Project'), ('السجل', 'Track record'), ('العقد', 'Contract')]

def stepper(cur, ar, dark=False):
    d = S_(56, 46)
    out = ''
    for i, (a, e) in enumerate(STEPS, 1):
        if i == cur:
            st = f'background:{TL if dark else NAVY};color:{NAVY if dark else "#FFF"};border:2px solid {TL if dark else NAVY}'
        elif i < cur:
            st = f'background:{TEAL};color:#FFF;border:2px solid {TEAL}'
        else:
            st = f'background:transparent;color:{"rgba(255,255,255,0.6)" if dark else "#9AA8AE"};border:2px solid {"rgba(255,255,255,0.35)" if dark else "#D3DCDF"}'
        lc = ('#FFF' if dark else NAVY) if i == cur else ('rgba(255,255,255,0.6)' if dark else '#7C8A90')
        out += (f'<div style="position:relative;z-index:1;flex:1;display:flex;flex-direction:column;align-items:center">'
                f'<span style="width:{d}px;height:{d}px;border-radius:50%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-family:{NUM};font-weight:700;font-size:{S_(22,19)}px;{st}">{i if i >= cur else ic("check", S_(24,20), "#FFF", 2.6)}</span>'
                f'<span style="margin-top:8px;font-size:{S_(17,15)}px;font-weight:{700 if i == cur else 500};white-space:nowrap;color:{lc}">{J(a, e, ar)}</span></div>')
    line = f'<span style="position:absolute;left:10%;right:10%;top:{d//2}px;height:2px;background:{"rgba(255,255,255,0.25)" if dark else "#D3DCDF"}"></span>'
    return f'<div style="position:relative;display:flex">{line}{out}</div>'


def tag(t, ar, dark=False):
    return f'<span style="font-size:{S_(16,14)}px;font-weight:600;{"" if ar else "letter-spacing:2px;text-transform:uppercase;"}color:{"rgba(255,255,255,0.6)" if dark else "#8A979C"}">{t}</span>'


def step(ar, n, l1, l2, body, graphic, bg='#FFFFFF', dark=False):
    col, col2, bc = ('#FFFFFF', TL, '#E6EEF0') if dark else (NAVY, TEAL, INK)
    al = 'right' if ar else 'left'
    return ((caplogo(dark, S_(56, 40))
             + f'<div style="position:absolute;left:72px;right:72px;top:{S_(150,112)}px">{stepper(n, ar, dark)}</div>'
             + f'<div style="position:absolute;left:76px;right:76px;top:{S_(300,232)}px;bottom:{S_(110,90)}px;display:flex;flex-direction:column;text-align:{al}">'
             + eyebrow(J(f'الخطوة {bdi("0" + str(n))}', f'Step 0{n}', ar), ar, TL if dark else TEAL)
             + f'<div style="margin-top:{S_(18,12)}px">' + h1(l1, l2, ar, S_(84, 62), col, col2) + '</div>'
             + p(body, S_(31, 25), bc, S_(18, 12), 500)
             + f'<div style="flex:1;min-height:0;margin-top:{S_(36,22)}px;display:flex;flex-direction:column;justify-content:center">{graphic}</div>'
             + '</div>' + arrow('#FFFFFF' if dark else NAVY, ar)), bg)


# ---------- 1: hook ----------
def s1(ar):
    rm = ''
    for i, (a, e) in enumerate(STEPS, 1):
        rm += (f'<div style="flex:1;display:flex;flex-direction:column;align-items:center;position:relative;z-index:1">'
               f'<span style="width:{S_(60,50)}px;height:{S_(60,50)}px;border-radius:50%;background:{NAVY if i == 1 else "#FFF"};border:2px solid {NAVY};display:flex;align-items:center;justify-content:center;font-family:{NUM};font-weight:700;font-size:{S_(24,20)}px;color:{"#FFF" if i == 1 else NAVY}">{i}</span>'
               f'<span style="margin-top:10px;font-size:{S_(18,16)}px;font-weight:600;color:{NAVY};white-space:nowrap">{J(a, e, ar)}</span></div>')
    road = (f'<div style="position:absolute;left:60px;right:60px;bottom:{S_(120,96)}px;padding:{S_(30,22)}px 20px;border-radius:28px;background:rgba(255,255,255,0.94);{SH}">'
            f'<p style="margin:0 0 {S_(18,12)}px;text-align:center;font-size:{S_(18,16)}px;font-weight:700;{"" if ar else "letter-spacing:3px;text-transform:uppercase;"}color:{TEAL}">{J("دليلك في 5 خطوات", "Your 5-step check", ar)}</p>'
            f'<div style="position:relative;display:flex"><span style="position:absolute;left:10%;right:10%;top:{S_(30,25)}px;border-top:2px dashed {TEAL}"></span>{rm}</div></div>')
    return (img(IMG + 'blue.jpg', 'Architectural blueprints and a white scale model of a residential tower', f'position:absolute;inset:0;width:1080px;height:{H}px;object-position:50% 100%')
            + f'<div style="position:absolute;inset:0;background:linear-gradient(rgba(255,255,255,0.97) 0%,rgba(255,255,255,0.9) 38%,rgba(255,255,255,0) 62%)"></div>'
            + caplogo(False, S_(60, 44))
            + f'<div style="position:absolute;left:76px;right:76px;top:{S_(190,140)}px;text-align:center">'
            + eyebrow(J('دليل الشراء على الخارطة', 'Off-plan buyer’s guide', ar), ar).replace('display:flex;', 'display:flex;justify-content:center;')
            + f'<div style="margin-top:{S_(24,16)}px">' + h1(J('تشتري على الخـ' + K + 'ـارطة', 'Buying off-plan', ar), J('في قطر؟', 'in Qatar?', ar), ar, S_(92, 76), NAVY, TEAL, 'center') + '</div>'
            + p(J('إليك كيف تتحقق من المطوّر قبل الالتزام.', 'Here’s how to check a developer<br>before committing.', ar), S_(32, 28), INK, S_(22, 14), 500)
            + '</div>' + road + arrow(NAVY, ar))


# ---------- 2: Aqarat ----------
def s2(ar):
    url = (f'<div style="display:flex;align-items:center;gap:14px;padding:16px 22px;border-radius:14px;background:#FFF;border:3px solid {TEAL};box-shadow:0 0 0 8px rgba(69,130,140,0.18);direction:ltr">'
           f'{ic("lock", S_(30,26), TEAL)}<span style="font-family:{NUM};font-weight:700;font-size:{S_(36,30)}px;color:{NAVY}">aqarat.gov.qa</span></div>')
    browser = (f'<div style="border-radius:24px;background:#F4F7F8;overflow:hidden;{SH}">'
               f'<div style="padding:18px 22px;background:#E9EFF1;direction:ltr"><div style="display:flex;gap:8px;margin-bottom:16px">' + ''.join(f'<span style="width:14px;height:14px;border-radius:50%;background:{c}"></span>' for c in ('#C9D3D7', '#C9D3D7', '#C9D3D7')) + f'</div>{url}</div>'
               f'<div style="padding:{S_(40,18)}px 32px;display:flex;flex-direction:column;gap:{S_(20,12)}px">{skel("55%", "#D7E1E4", 18)}{skel("85%")}{skel("70%")}{skel("78%") if not SQ else ""}</div></div>')
    chips = (f'<div style="display:flex;gap:16px;margin-top:{S_(26,16)}px">'
             + ''.join(f'<div style="flex:1;display:flex;align-items:center;gap:14px;padding:{S_(28,14)}px 22px;border-radius:18px;background:rgba(255,255,255,0.1);border:1px solid rgba(207,234,238,0.35)">{ic(k, S_(36,30), TL)}<span style="font-size:{S_(23,20)}px;font-weight:700;color:#FFF">{t}</span></div>'
                       for k, t in (('globe', J('الموقع الرسمي', 'Official website', ar)), ('phone', J('تطبيق عقارات الرسمي', 'Official Aqarat app', ar))))
             + '</div>')
    g = browser + chips + f'<p style="margin:12px 0 0">{tag(J("صورة توضيحية", "Illustrative", ar), ar, True)}</p>'
    return step(ar, 1, J('ابدأ من', 'Start with', ar), J('منصة عقـ' + K + 'ـارات.', 'Aqarat.', ar),
                J(f'زر {bdi("aqarat.gov.qa")} أو استخدم تطبيق عقارات الرسمي.', 'Visit aqarat.gov.qa or use the official Aqarat app.', ar), g, NAVY, True)


# ---------- 3: developer ----------
def s3(ar):
    field = (f'<div style="display:flex;align-items:center;gap:14px;padding:18px 22px;border-radius:14px;background:#FFF;border:3px solid {TEAL};box-shadow:0 0 0 8px rgba(69,130,140,0.16)">'
             f'{ic("search", S_(32,28), TEAL)}<span style="font-size:{S_(25,22)}px;font-weight:600;color:{NAVY}">{J("المطوّرون العقاريون المرخّصون", "Licensed real estate developers", ar)}</span>'
             f'<span style="width:3px;height:30px;background:{TEAL}"></span></div>')
    rows = ''
    for i in range(3):
        badge = (f'<span style="display:flex;align-items:center;gap:6px;padding:8px 14px;border-radius:999px;background:#E5F1F2;font-size:{S_(18,16)}px;font-weight:700;color:{TEAL}">{ic("check", 18, TEAL, 3)}{J("مرخّص", "Licensed", ar)}</span>' if i == 0 else skel('90px', '#EEF2F3', 14))
        rows += (f'<div style="display:flex;align-items:center;gap:18px;padding:{S_(28,12)}px 0;border-top:1px solid #E4EAEC;{"" if i == 0 else "opacity:0.6"}">'
                 f'<span style="width:{S_(56,44)}px;height:{S_(56,44)}px;border-radius:12px;background:{"#D7E6E8" if i == 0 else "#EEF2F3"};display:flex;align-items:center;justify-content:center">{ic("build", S_(30,24), TEAL if i == 0 else "#B7C3C7")}</span>'
                 f'<div style="flex:1;display:flex;flex-direction:column;gap:10px">{skel("60%", "#CFDADE" if i == 0 else "#E4EAEC", 14)}{skel("38%")}</div>{badge}</div>')
    g = (f'<div style="padding:{S_(36,20)}px 32px {S_(18,6)}px;border-radius:24px;background:#FFF;{SH}">{field}<div style="margin-top:{S_(22,14)}px">{rows}</div></div>'
         f'<p style="margin:12px 0 0">{tag(J("صورة توضيحية", "Illustrative", ar), ar)}</p>')
    return step(ar, 2, J('ابحث عن', 'Look up', ar), J('المطـ' + K + 'ـوّر.', 'the developer.', ar),
                J('ابحث في دليل المطوّرين العقاريين المرخّصين، وتحقق من الشركة التي تقف وراء المشروع.', 'Search the licensed real estate developers directory. Verify the company behind the project.', ar), g, SAND)


# ---------- 4: project ----------
def s4(ar):
    items = [('build', J('تفاصيل المشروع', 'Project', ar), J('الاسم، الموقع والمطوّر', 'Name, location and developer', ar)),
             ('shield', J('المعلومات التنظيمية', 'Regulatory information', ar), J('تسجيل المشروع وحالته', 'Project registration and status', ar)),
             ('doc', J('ترخيص البيع على الخارطة', 'Off-plan sales licence', ar), J('الترخيص ذو الصلة بالمشروع', 'The relevant licence for the project', ar))]
    rows = ''.join(
        f'<div style="display:flex;align-items:center;gap:20px;padding:{S_(36,18)}px 28px;border-radius:22px;background:#FFF;{SH}">'
        f'<span style="width:{S_(78,52)}px;height:{S_(78,52)}px;flex:none;border-radius:18px;background:#E5F1F2;display:flex;align-items:center;justify-content:center">{ic(k, S_(34,28))}</span>'
        f'<div style="flex:1"><p style="margin:0;font-size:{S_(31,23)}px;font-weight:700;color:{NAVY}">{t}</p><p style="margin:6px 0 0;font-size:{S_(24,18)}px;color:#5B6770">{s}</p></div>'
        f'<span style="width:{S_(46,40)}px;height:{S_(46,40)}px;flex:none;border-radius:50%;background:{TEAL};display:flex;align-items:center;justify-content:center">{ic("check", S_(26,22), "#FFF", 3)}</span></div>'
        for k, t, s in items)
    g = f'<div style="display:flex;flex-direction:column;gap:{S_(22,12)}px">{rows}</div>'
    return step(ar, 3, J('تحقق من', 'Check', ar), J('المشـ' + K + 'ـروع.', 'the project.', ar),
                J('ابحث عن المعلومات التنظيمية للمشروع وترخيص البيع على الخارطة ذي الصلة.', 'Look for the project’s regulatory information and relevant off-plan sales licence.', ar), g)


# ---------- 5: track record ----------
def s5(ar):
    ph = S_(540, 270)
    items = [J('المشاريع المسلّمة سابقاً', 'Delivered projects', ar), J('جودة البناء', 'Construction quality', ar), J('سجل التسليم', 'Handover history', ar)]
    card = (f'<div style="position:absolute;{"left" if ar else "right"}:-6px;bottom:-26px;width:{S_(420,380)}px;padding:22px 26px;border-radius:22px;background:#FFF;{SH}">'
            + ''.join(f'<p style="margin:{0 if i == 0 else 12}px 0 0;display:flex;align-items:center;gap:12px;font-size:{S_(23,20)}px;font-weight:700;color:{NAVY}">'
                      f'<span style="width:32px;height:32px;flex:none;border-radius:50%;background:{TEAL};display:flex;align-items:center;justify-content:center">{ic("check", 18, "#FFF", 3)}</span>{t}</p>' for i, t in enumerate(items))
            + '</div>')
    g = (f'<div style="position:relative;height:{ph}px;display:flex;gap:16px">'
         + img(IMG + 'done.jpg', 'A completed residential building', f'flex:1.25;min-width:0;height:{ph}px;border-radius:24px;object-position:50% 40%')
         + img(IMG + 'detail.jpg', 'Close-up of facade finishing and balcony detail', f'flex:1;min-width:0;height:{ph}px;border-radius:24px;object-position:50% 50%')
         + card + '</div><div style="height:26px"></div>')
    return step(ar, 4, J('ما هو أبعد', 'Go beyond', ar), J('من الوثـ' + K + 'ـائق.', 'the paperwork.', ar),
                J('ابحث في المشاريع التي سلّمها المطوّر سابقاً، وجودة البناء، وسجل التسليم.', 'Research previously delivered projects, construction quality and handover history.', ar), g, SAND)


# ---------- 6: contract ----------
def s6(ar):
    ph = S_(420, 200)
    items = [('cal', J('جدول السداد', 'Payment schedule', ar)), ('doc', J('شروط العقد', 'Contract terms', ar)),
             ('file', J('وثائق المشروع', 'Project documentation', ar)), ('shield', J('ترتيبات حساب الضمان', 'Escrow arrangements', ar))]
    chips = ''.join(f'<div style="display:flex;align-items:center;gap:14px;padding:{S_(22,12)}px 20px;border-radius:16px;background:#FFF;border:1px solid #DCE5E8">{ic(k, S_(32,26))}<span style="font-size:{S_(23,20)}px;font-weight:700;color:{NAVY}">{t}</span></div>' for k, t in items)
    g = (img(IMG + 'contract.jpg', 'Sale agreement and payment schedule being reviewed with a pen', f'width:100%;height:{ph}px;border-radius:24px;object-position:50% 45%;{SH}')
         + f'<div style="margin-top:{S_(20,12)}px;display:grid;grid-template-columns:1fr 1fr;gap:12px">{chips}</div>')
    return step(ar, 5, J('راجع كل شيء', 'Review', ar), J('قبل التوقـ' + K + 'ـيع.', 'before you sign.', ar),
                J('تحقق من جدول السداد وشروط العقد ووثائق المشروع وترتيبات حساب الضمان المعمول بها.', 'Check the payment schedule, contract terms, project documentation and applicable escrow arrangements.', ar), g)


# ---------- 7: closing ----------
def s7(ar):
    lst = ''.join(f'<p style="margin:{0 if i == 0 else S_(14,9)}px 0 0;display:flex;align-items:center;gap:14px;font-size:{S_(27,20)}px;font-weight:600;color:{NAVY}">'
                  f'<span style="width:{S_(38,30)}px;height:{S_(34,30)}px;flex:none;border-radius:8px;background:{TEAL};display:flex;align-items:center;justify-content:center">{ic("check", 20, "#FFF", 3)}</span>{t}</p>'
                  for i, t in enumerate([J('ابدأ من منصة عقارات', 'Start with Aqarat', ar), J('ابحث عن المطوّر', 'Look up the developer', ar), J('تحقق من المشروع', 'Check the project', ar),
                                         J('ما هو أبعد من الوثائق', 'Go beyond the paperwork', ar), J('راجع قبل التوقيع', 'Review before you sign', ar)]))
    return ((img(IMG + 'tower.jpg', 'Modern residential tower against a clear sky', f'position:absolute;inset:0;width:1080px;height:{H}px;object-position:70% 50%;{"transform:scaleX(-1);" if ar else ""}')
             + f'<div style="position:absolute;inset:0;background:linear-gradient({"270deg" if ar else "90deg"},rgba(0,40,58,0.75) 0%,rgba(0,40,58,0.35) 55%,rgba(0,40,58,0) 75%)"></div>'
             + caplogo(True, S_(60, 44), pos='side', ar=ar)
             + f'<div style="position:absolute;left:76px;right:76px;top:{S_(190,140)}px;text-align:{"right" if ar else "left"}">'
             + h1(J('بعض التحقق اليوم قد يجنّبك', 'A few checks today', ar), J('مفاجآت مكلفة غـ' + K + 'ـداً.', 'can prevent expensive<br>surprises tomorrow.', ar), ar, S_(66, 54), '#FFFFFF', TL).replace('<h1 style="margin:0;', '<h1 style="margin:0;max-width:640px;')
             + '</div>'
             + f'<div style="position:absolute;{"right" if ar else "left"}:76px;bottom:{S_(80,60)}px;width:{S_(600,540)}px;padding:{S_(36,22)}px 36px;border-radius:26px;background:#FFF;{SH}">'
             + f'<p style="margin:0 0 {S_(18,12)}px;font-size:{S_(18,16)}px;font-weight:700;{"" if ar else "letter-spacing:3px;text-transform:uppercase;"}color:{TEAL}">{J("قائمة التحقق", "Your checklist", ar)}</p>' + lst
             + f'<p style="margin:{S_(24,14)}px 0 0;padding-top:{S_(20,12)}px;border-top:1px solid #E4EAEC;display:flex;align-items:center;gap:12px;font-size:{S_(22,19)}px;font-weight:700;color:{NAVY}">{ic("book", S_(28,24), NAVY, 2)}{J("احفظ هذا الدليل قبل شراء عقارك القادم.", "Save this guide before your next property purchase.", ar)}</p>'
             + '</div>'), '#FFFFFF')


if __name__ == '__main__':
    render([s1, s2, s3, s4, s5, s6, s7], OUT)
