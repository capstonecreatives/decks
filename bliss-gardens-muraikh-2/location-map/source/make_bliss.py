import json, math, base64, io
from fontTools.ttLib import TTFont
from fontTools import subset

# ---------- frame ----------
X0, X1, Y0, Y1 = 51.405, 51.49, 25.245, 25.327
K = math.cos(math.radians(25.285))
W = 1600
H = round(W * (Y1 - Y0) * 110700 / ((X1 - X0) * 111320 * K))
P = lambda x, y: ((x - X0) / (X1 - X0) * W, (Y1 - y) / (Y1 - Y0) * H)
PIN = (51.444392, 25.289835)

# ---------- Capstone palette ----------
NAVY, TEAL, EARTH, GRAY = "#003850", "#45828C", "#212721", "#C0C2CB"
PAPER = "#FFFFFF"

# ---------- fonts (subset + embed) ----------
FD = "/home/user/decks/brand/assets/fonts/"
TEXT_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 -'&.,·/()"
def embed(path, family, weight, style="normal"):
    f = TTFont(path)
    s = subset.Subsetter(); s.populate(text=TEXT_CHARS); s.subset(f)
    b = io.BytesIO(); f.flavor = "woff2"
    try: f.save(b)
    except Exception: f.flavor = None; b = io.BytesIO(); f.save(b)
    mime = "font/woff2" if f.flavor else "font/ttf"
    return (f"@font-face{{font-family:'{family}';font-weight:{weight};font-style:{style};"
            f"src:url(data:{mime};base64,{base64.b64encode(b.getvalue()).decode()})}}")
SERIF_SB = FD + "Playfair/PlayfairDisplay-SemiBold.ttf"
CSS = "".join([embed(SERIF_SB, "CapSerif", 600),
               embed(FD + "Playfair/PlayfairDisplay-MediumItalic.ttf", "CapSerif", 500, "italic"),
               embed(FD + "ProximaNova/ProximaNova-Semibold.otf", "CapSans", 600)])

_m = TTFont(SERIF_SB); _cmap = _m.getBestCmap(); _hm = _m["hmtx"]; _upm = _m["head"].unitsPerEm
_ms = TTFont(FD + "ProximaNova/ProximaNova-Semibold.otf"); _cmaps = _ms.getBestCmap(); _hms = _ms["hmtx"]; _upms = _ms["head"].unitsPerEm
def text_w_sans(t, size, ls=0):
    return sum(_hms[_cmaps.get(ord(c), _cmaps[32])][0] for c in t) * size / _upms + ls * (len(t) - 1)
def text_w(t, size, ls=0):
    return sum(_hm[_cmap.get(ord(c), _cmap[32])][0] for c in t) * size / _upm + ls * (len(t) - 1)

# ---------- geometry helpers ----------
def chaikin(pts, n=2):
    for _ in range(n):
        if len(pts) < 3: break
        q = [pts[0]]
        for a, b in zip(pts, pts[1:]):
            q += [(0.75*a[0]+0.25*b[0], 0.75*a[1]+0.25*b[1]), (0.25*a[0]+0.75*b[0], 0.25*a[1]+0.75*b[1])]
        q.append(pts[-1]); pts = q
    return pts
def d_of(pts): return "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts)

cl = json.load(open("centerlines.json"))
minor_d = "".join(d_of([P(*p) for p in l]) for l in cl["minor"])
main_d = "".join(d_of(chaikin([P(*p) for p in l], 3)) for l in cl["mainnet"] if sum(math.dist(P(*a), P(*b)) for a, b in zip(l, l[1:])) > 25)

# ---------- Aspire Zone (traced from World Imagery, 900x780 px over 51.428..51.458 / 25.250..25.276) ----------
AZ_PX = [(117,186),(300,186),(380,180),(470,182),(540,200),(565,226),(600,240),(660,265),(710,295),(745,340),
         (770,400),(783,446),(540,530),(360,597),(180,648),(117,660)]
AZ = [P(51.428 + x/900*0.03, 25.276 - y/780*0.026) for x, y in AZ_PX]
az_d = d_of(chaikin(AZ + [AZ[0]], 2)) + "Z"

# ---------- road labels along lines ----------
ROAD_LABELS = [  # (data name, display, fraction along longest piece)
    ("Al Rayyan Al Jadeed", "Al Rayyan Al Jadeed St", 0.42),
    ("Al Furousiya", "Al Furousiya St", 0.62),
    ("Sabah Al - Ahmad Corridor", "Sabah Al-Ahmad Corridor", (51.4799, 25.2628)),
    ("Al Waab", "Al Waab St", 0.62),
    ("Khalifa Boulevard", "Khalifa Ave", 0.25),
    ("22 February", "22 February St", 0.62),
    ("Salwa Road", "Salwa Rd", 0.70),
    ("Al Amir", "Al Amir St", 0.45),
    ("Sports City", "Sports City St", 0.55),
]
road_defs, road_txt = [], []
for i, (name, disp, t) in enumerate(ROAD_LABELS):
    pieces = cl["main"].get(name, [])
    if not pieces: continue
    if isinstance(t, tuple):
        ax, ay = P(*t)
        seg = min(pieces, key=lambda l: min(math.dist(P(*p), (ax, ay)) for p in l))
    else:
        seg = max(pieces, key=lambda l: sum(math.dist(P(*a), P(*b)) for a, b in zip(l, l[1:])))
    pts = chaikin([P(*p) for p in seg], 3)
    if pts[-1][0] < pts[0][0]: pts = pts[::-1]
    cum = [0]
    for a, b in zip(pts, pts[1:]): cum.append(cum[-1] + math.dist(a, b))
    L = cum[-1]; need = text_w(disp, 22, 1.4) + 40
    if isinstance(t, tuple):
        t = cum[min(range(len(pts)), key=lambda k: math.dist(pts[k], (ax, ay)))] / L
    c = max(need/2, min(L - need/2, t * L))
    sub = [p for p, s in zip(pts, cum) if c - need/2 - 20 <= s <= c + need/2 + 20]
    if len(sub) < 2: continue
    road_defs.append(f'<path id="r{i}" d="{d_of(sub)}"/>')
    road_txt.append(f'<text dy="-13"><textPath href="#r{i}" startOffset="50%" text-anchor="middle">{disp}</textPath></text>')

# ---------- icons (24x24 glyphs centred on 0,0) ----------
ICONS = {
 "health": '<path d="M-2.6,-7h5.2v4.4h4.4v5.2h-4.4v4.4h-5.2v-4.4h-4.4v-5.2h4.4z"/>',
 "mall":   '<path d="M-6,-2.5h12l-1,9.5h-10z"/><path d="M-3,-2.5v-1.8a3,3 0 0 1 6,0v1.8" fill="none" stroke="#fff" stroke-width="1.6"/>',
 "school": '<path d="M0,-6.5 L9,-2.5 L0,1.5 L-9,-2.5Z"/><path d="M-5.5,0v3.6c0,1.5 2.5,2.8 5.5,2.8s5.5,-1.3 5.5,-2.8v-3.6l-5.5,2.4z"/>',
 "park":   '<path d="M0,-7.5 L5.5,0.5h-2.8 L6.2,4.8h-5v2.7h-2.4v-2.7h-5l3.5,-4.3h-2.8z"/>',
 "stadium":'<ellipse rx="7.5" ry="4.6" fill="none" stroke="#fff" stroke-width="1.8"/><ellipse rx="3.2" ry="1.7"/>',
 "uni":    '<path d="M0,-7 L8,-3.5h-16z"/><path d="M-6.5,-2.2h2.2v6.2h-2.2zM-1.1,-2.2h2.2v6.2h-2.2zM4.3,-2.2h2.2v6.2h-2.2zM-8,5h16v2h-16z"/>',
}

# ---------- landmarks: (label lines, lon, lat, icon, dx, dy, anchor) ----------
LM = [
 (["Villaggio Mall"],                    51.44050, 25.25980, "mall",    40,  58, "l"),
 (["Hyatt Plaza"],                       51.43746, 25.25690, "mall",   -40,  50, "r"),
 (["Aspire Park"],                       51.43593, 25.26150, "park",   -50, -10, "r"),
 (["Khalifa International", "Stadium"],  51.44819, 25.26357, "stadium", 55,  10, "l"),
 (["Aspetar Hospital"],                  51.44883, 25.26660, "health",  55, -36, "l"),
 (["Al Rayyan", "Health Center"],        51.43242, 25.28033, "health", -50,  10, "r"),
 (["University of", "Calgary in Qatar"], 51.43265, 25.27757, "uni",    -50,  62, "r"),
 (["Education City"],                    51.43979, 25.31479, "uni",     45,  -8, "l"),
 (["Education City", "Stadium"],         51.42436, 25.31091, "stadium",-45,  26, "r"),
 (["Al Rayyan Park"],                    51.46794, 25.29619, "park",    45, -14, "l"),
 (["Swiss International", "School"],    51.46391, 25.30965, "school", -45,  -6, "r"),
]

def marker(x, y, icon):
    return (f'<g transform="translate({x:.1f},{y:.1f})">'
            f'<circle r="20" fill="{TEAL}" stroke="#fff" stroke-width="3"/>'
            f'<g fill="#fff" transform="scale(1.4)">{ICONS[icon]}</g></g>')

def box(x, y, lines, anchor, fs=21, pad_x=16, pad_y=11, fill=NAVY):
    lh = fs * 1.25
    bw = max(text_w_sans(l.upper(), fs, 2) for l in lines) + 2 * pad_x
    bh = lh * len(lines) + 2 * pad_y - (lh - fs)
    bx = x if anchor == "l" else x - bw
    by = y - bh / 2
    t = "".join(f'<text x="{bx + bw/2:.1f}" y="{by + pad_y + fs*0.82 + i*lh:.1f}" text-anchor="middle">{l.upper()}</text>'
                for i, l in enumerate(lines))
    return (bx, by, bw, bh), (f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bw:.1f}" height="{bh:.1f}" fill="{fill}"/>'
                              f'<rect x="{bx+3:.1f}" y="{by+3:.1f}" width="{bw-6:.1f}" height="{bh-6:.1f}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".8"/>' + t)

lm_svg = []
for lines, lon, lat, icon, dx, dy, anc in LM:
    x, y = P(lon, lat)
    (bx, by, bw, bh), b = box(x + dx, y + dy, lines, anc)
    ex = bx if anc == "l" else bx + bw
    ey = min(max(y, by + 6), by + bh - 6)
    lm_svg.append(f'<line x1="{x:.1f}" y1="{y:.1f}" x2="{ex:.1f}" y2="{ey:.1f}" stroke="{NAVY}" stroke-width="1.8" stroke-opacity=".75"/>')
    lm_svg.append(f'<g filter="url(#sh)">{b}</g>')
    lm_svg.append(f'<g filter="url(#sh)">{marker(x, y, icon)}</g>')

# ---------- project ----------
PIN_S = 1.95                                   # pin scale (head radius = 30 * PIN_S)
EMB_D = open("bg_emblem_path.txt").read()      # Bliss Gardens leaf emblem, traced (source/trace_emblem.py)
_ew, _eh = map(int, open("bg_emblem_size.txt").read().split())
EMB_W = 30 * PIN_S * 1.22; EMB_S = EMB_W / _ew; EMB_H = _eh * EMB_S
px, py = P(*PIN)
LOGO_D = open("bg_mark_path.txt").read()   # Bliss Gardens emblem + wordmark, traced from logos/card-bliss-gardens-muraikh-white.png
LOGO_W = 270; LOGO_S = LOGO_W / 1511; LOGO_H = 830 * LOGO_S
proj_w = LOGO_W + 2 * 52
proj_h = round(30 + LOGO_H + 26 + 18 + 30)
pbx, pby = px + 84, py - 40
project = (
    f'<g filter="url(#sh2)"><rect x="{pbx:.1f}" y="{pby:.1f}" width="{proj_w}" height="{proj_h}" fill="{TEAL}"/>'
    f'<rect x="{pbx+6:.1f}" y="{pby+6:.1f}" width="{proj_w-12}" height="{proj_h-12}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.5"/>'
    f'<path transform="translate({pbx+52:.1f},{pby+30:.1f}) scale({LOGO_S:.5f}) translate(-10,-10)" d="{LOGO_D}" fill="#fff" fill-rule="evenodd"/>'
    f'<text x="{pbx+proj_w/2+5:.1f}" y="{pby+30+LOGO_H+26+14:.1f}" text-anchor="middle" font-family="CapSerif" font-weight="600" font-size="19" letter-spacing="10" fill="#fff">MURAIKH 2</text></g>'
    f'<g filter="url(#sh2)" transform="translate({px:.1f},{py:.1f})">'
    f'<ellipse rx="34" ry="11" fill="{NAVY}" opacity=".16"/><g transform="scale({PIN_S})">'
    f'<path d="M0,0 C-9,-20 -30,-32 -30,-55 A30,30 0 1 1 30,-55 C30,-32 9,-20 0,0Z" fill="{NAVY}" stroke="#fff" stroke-width="1.8"/></g>'
    f'<path transform="translate({-EMB_W/2:.1f},{-55*PIN_S - EMB_H/2 - 2:.1f}) scale({EMB_S:.5f})" d="{EMB_D}" fill="#fff" fill-rule="evenodd"/></g>')

AZL = P(51.4415, 25.2668)
# ---------- compose ----------
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">
<defs>
<style>{CSS}</style>
<filter id="paper" x="0" y="0" width="100%" height="100%">
  <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="7" result="n"/>
  <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.43  0 0 0 0 0.40  0 0 0 .10 0"/>
  <feComposite in2="SourceGraphic" operator="in"/>
</filter>
<filter id="paper2" x="0" y="0" width="100%" height="100%">
  <feTurbulence type="fractalNoise" baseFrequency=".012 .02" numOctaves="2" seed="3" result="n"/>
  <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.5  0 0 0 0 0.48  0 0 0 0 0.44  0 0 0 .08 0"/>
  <feComposite in2="SourceGraphic" operator="in"/>
</filter>
<filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#001a26" flood-opacity=".25"/></filter>
<filter id="sh2" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#001a26" flood-opacity=".3"/></filter>
<radialGradient id="vig" cx="50%" cy="50%" r="75%"><stop offset="60%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#3a3528" stop-opacity=".10"/></radialGradient>
{''.join(road_defs)}
</defs>
<rect width="{W}" height="{H}" fill="{PAPER}"/>
<g id="aspire-zone"><path d="{az_d}" fill="#B9D7A8" fill-opacity=".75" stroke="#6E9E5C" stroke-width="2" stroke-dasharray="7 5" stroke-linejoin="round"/></g>
<g id="streets" fill="none" stroke="#8E929C" stroke-width=".9" stroke-opacity=".55" stroke-linecap="round" stroke-linejoin="round"><path d="{minor_d}"/></g>
<g id="main-roads" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path d="{main_d}" stroke="{PAPER}" stroke-width="13"/>
  <path d="{main_d}" stroke="{TEAL}" stroke-opacity=".78" stroke-width="8.5"/>
</g>
<g id="road-labels" font-family="CapSerif" font-style="italic" font-weight="500" font-size="22" letter-spacing="1.4" fill="{EARTH}" fill-opacity=".9" stroke="{PAPER}" stroke-width="6" stroke-linejoin="round" paint-order="stroke">{''.join(road_txt)}</g>
<text id="aspire-zone-label" x="{AZL[0]:.1f}" y="{AZL[1]:.1f}" text-anchor="middle" font-family="CapSerif" font-style="italic" font-weight="500" font-size="26" letter-spacing="4" fill="#3F6B30" stroke="#DCEBD2" stroke-width="5" paint-order="stroke" stroke-linejoin="round">Aspire Zone</text>
<g id="landmarks" font-family="CapSans" font-weight="600" font-size="21" letter-spacing="2" fill="#fff">{''.join(lm_svg)}</g>
<g id="project">{project}</g>
<g id="north" transform="translate({W-75},{85})"><circle r="38" fill="{PAPER}" stroke="{NAVY}" stroke-width="1.5"/>
<path d="M0,-26 L12,13 L0,5 L-12,13Z" fill="{NAVY}"/><text y="-46" text-anchor="middle" font-family="CapSerif" font-weight="600" font-size="20" fill="{NAVY}">N</text></g>
</svg>'''
open("../bliss-gardens-muraikh-2-location-map.svg", "w").write(svg)
print(W, H, len(svg) // 1024, "KB")
