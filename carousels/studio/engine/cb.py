"""Shared Capstone carousel helpers (brand system)."""
import sys, os
ENG = os.path.dirname(os.path.abspath(__file__))            # carousels/studio/engine
REPO = os.path.abspath(os.path.join(ENG, '..', '..', '..'))  # repo root
LW = 'file://' + ENG + '/logos/logo-white.png'
LN = 'file://' + ENG + '/logos/logo-navy.png'
NAVY, TEAL, INK = '#003850', '#45828C', '#26323B'
TL = '#CFEAEE'      # light teal for dark backgrounds
SAND = '#F4EFE8'    # warm off-white
K = 'ـ' * 10
H = int(sys.argv[1]) if len(sys.argv) > 1 else 1350
SQ = H == 1080
S_ = lambda a, b: b if SQ else a
J = lambda a, e, ar: a if ar else e
NUM = 'PX,Arial,sans-serif'
SH = 'box-shadow:0 14px 36px rgba(0,30,45,0.16),0 2px 6px rgba(0,30,45,0.06)'
head = open(ENG + '/head.html').read().replace('{FONTS}', 'file://' + ENG + '/fonts').replace('{PROXIMA}', 'file://' + REPO + '/brand/assets/fonts/ProximaNova') + '<body>'


def page(body, ar, bg='#FFFFFF'):
    ff = 'PXN, TJ, Arial, sans-serif' if ar else 'PX, Arial, sans-serif'
    return head + (f'<div style="position:relative;width:1080px;height:{H}px;overflow:hidden;background:{bg};'
                   f'font-family:{ff};color:{NAVY};direction:{"rtl" if ar else "ltr"}">' + body + '</div></body></html>')


def arrow(col, ar):
    d = 'M40 8H4M11 1L4 8l7 7' if ar else 'M0 8h36M29 1l7 7-7 7'
    return (f'<p style="position:absolute;{"left" if ar else "right"}:72px;bottom:{S_(48,40)}px;margin:0">'
            f'<svg width="40" height="16" viewBox="0 0 40 16" aria-hidden="true"><path d="{d}" fill="none" stroke="{col}" stroke-width="2.5"/></svg></p>')


def h1(a, b, ar, size=76, col=NAVY, col2=TEAL, align=None):
    al = f'text-align:{align};' if align else ''
    if ar:
        return f'<h1 style="margin:0;{al}font-family:TJ,sans-serif;font-weight:700;font-size:{int(size*0.86)}px;line-height:1.3;color:{col}">{a}<span style="display:block;color:{col2}">{b}</span></h1>'
    return f'<h1 style="margin:0;{al}font-family:PF,Georgia,serif;font-weight:400;font-size:{size}px;line-height:1.08;letter-spacing:-1px;color:{col}">{a}<span style="display:block;font-style:italic;color:{col2}">{b}</span></h1>'


def p(t, size=30, col=INK, mt=22, w=500, extra=''):
    return f'<p style="margin:{mt}px 0 0;font-size:{size}px;font-weight:{w};line-height:1.4;color:{col};{extra}">{t}</p>'


def bdi(t):
    return f'<bdi dir="ltr">{t}</bdi>'


def eyebrow(t, ar, col=TEAL, mt=0, size=None):
    tt = '' if ar else 'letter-spacing:4px;text-transform:uppercase;'
    return (f'<p style="margin:{mt}px 0 0;display:flex;align-items:center;gap:14px;font-size:{size or S_(21,19)}px;font-weight:700;{tt}color:{col}">'
            f'<span style="display:inline-block;width:44px;height:2px;background:{col}"></span>{t}</p>')


def caplogo(white=True, top=None, h=None, pos='center', ar=False):
    top = top if top is not None else S_(60, 42)
    h = h or S_(58, 50)
    if pos == 'center':
        st = 'left:50%;transform:translateX(-50%);'
    else:
        st = f'{"right" if ar else "left"}:72px;'
    return f'<img src="{LW if white else LN}" alt="Capstone Property" style="position:absolute;{st}top:{top}px;height:{h}px;width:auto">'


def img(src, alt, style):
    return f'<img src="{src}" alt="{alt}" style="object-fit:cover;{style}">'


ICS = {
    'check': '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    'globe': '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
    'phone': '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
    'search': '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
    'lock': '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    'doc': '<path d="M6 2.5h8l4 4v15H6z"/><path d="M14 2.5v4h4M9 12h6M9 15.5h6"/>',
    'cal': '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    'shield': '<path d="M12 2.5l8 3v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    'file': '<path d="M4 6.5h6l2 2h8v11H4z"/>',
    'book': '<path d="M6 3h12v18l-6-4-6 4z"/>',
    'build': '<path d="M4 21V8l6-4v17M10 21V9h10v12M3 21h18M13 12.5h4M13 16h4"/>',
}


def ic(k, s=36, col=TEAL, sw=1.8):
    return f'<svg width="{s}" height="{s}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="{col}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">{ICS[k]}</svg>'


def skel(w, c='#E4EAEC', h=10):
    return f'<span style="display:block;width:{w};height:{h}px;border-radius:{h//2}px;background:{c}"></span>'



def render(SL, OUT, sfx=''):
    os.makedirs(OUT, exist_ok=True)
    names = []
    for i, f in enumerate(SL, 1):
        for ar in (False, True):
            n = f'{"AR" if ar else "EN"}-0{i}'
            names.append(n)
            res = f(ar)
            body, bg = res if isinstance(res, tuple) else (res, '#FFFFFF')
            open(OUT + n + '.html', 'w').write(page(body, ar, bg))
    print(' '.join(names))
