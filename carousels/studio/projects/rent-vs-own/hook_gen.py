"""Refreshed rent-vs-own cover, EN only. Usage: python3 hook_gen.py <H> -> writes Hook1/Hook2 html."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'engine'))
from cb import *

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = 'file://' + HERE + '/img/'
OUT = HERE + '/render-hooks/'
SEG = [(36, NAVY), (36, TEAL), (48, '#8FB9BF')]
PX10 = '<span style="font-family:PX,Arial,sans-serif;font-style:normal;font-size:0.88em">10</span>'

HOOKS = {
    'Hook1': ('Let’s say Qatar has been', 'home for ' + PX10 + ' years.', 'Have you ever added up what that home has cost you?'),
    'Hook2': ('Been renting in Qatar', 'for a decade?', 'Why not explore ownership?'),
}


def months_grid(cell):
    cols = []
    for v, c in SEG:
        cols += [c] * v
    g = 4
    sq = ''.join(f'<span style="width:{cell}px;height:{cell}px;border-radius:{max(3, cell//4)}px;background:{c}"></span>' for c in cols)
    return f'<div style="display:grid;grid-template-columns:repeat(12,{cell}px);gap:{g}px;direction:ltr">{sq}</div>'


def cover(key):
    l1, l2, sub = HOOKS[key]
    cell = S_(34, 30)
    ah, aw = S_(620, 470), S_(440, 340)
    legend = ''.join(f'<p style="margin:0;display:flex;align-items:center;gap:10px;font-size:{S_(19,16)}px;font-weight:600;color:{INK}">'
                     f'<span style="width:14px;height:14px;border-radius:4px;background:{c}"></span>{t}</p>'
                     for i, ((_, c), t) in enumerate(zip(SEG, ['Years 1–3', 'Years 4–6', 'Years 7–10'])))
    right = (f'<div style="display:flex;flex-direction:column;justify-content:flex-end;gap:{S_(22,14)}px">'
             f'<p style="margin:0;font-size:{S_(18,15)}px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:{TEAL}">120 months of rent</p>'
             + months_grid(cell)
             + f'<div style="display:flex;gap:{S_(22,16)}px">{legend}</div>'
             + f'<p style="margin:{S_(6,0)}px 0 0;align-self:flex-start;padding:16px 30px;border-radius:999px;background:{NAVY};font-size:{S_(26,22)}px;font-weight:700;color:#FFF">Let’s do the maths.</p>'
             + '</div>')
    arch = img(IMG + 'home.jpg', 'Cosy balcony with a coffee cup overlooking the Doha skyline at golden hour',
               f'width:{aw}px;height:{ah}px;flex:none;border-radius:{aw//2}px {aw//2}px 24px 24px;object-position:50% 80%;{SH}')
    return ((caplogo(False, S_(64, 46), pos='side')
             + f'<p style="position:absolute;right:72px;top:{S_(78,58)}px;margin:0;font-family:{NUM};font-size:{S_(20,17)}px;font-weight:700;letter-spacing:4px;color:{TEAL}">10 YEARS</p>'
             + f'<div style="position:absolute;left:72px;right:72px;top:{S_(200,140)}px">'
             + h1(l1, l2, False, S_(84, 72), NAVY, TEAL)
             + f'<div style="margin-top:{S_(26,16)}px;width:80px;height:3px;background:{TEAL}"></div>'
             + p(sub, S_(34, 28), INK, S_(24, 14), 600)
             + '</div>'
             + f'<div style="position:absolute;left:72px;right:72px;bottom:{S_(110,86)}px;display:flex;align-items:flex-end;gap:{S_(44,36)}px">{arch}{right}</div>'
             + arrow(NAVY, False)), SAND)


if __name__ == '__main__':
    import os
    os.makedirs(OUT, exist_ok=True)
    for k in HOOKS:
        body, bg = cover(k)
        open(OUT + k + '.html', 'w').write(page(body, False, bg))
    print(' '.join(HOOKS))
