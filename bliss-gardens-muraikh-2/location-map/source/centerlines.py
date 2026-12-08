"""Rasterize road right-of-way polygons, skeletonize, and trace centerline polylines (lon/lat)."""
import json, math, sys
import numpy as np
from PIL import Image, ImageDraw
from skimage.morphology import skeletonize, closing, disk

X0, X1, Y0, Y1 = 51.405, 51.49, 25.245, 25.327
RES = 2.5  # metres per pixel
K = math.cos(math.radians(25.285))
Wm = (X1 - X0) * 111320 * K; Hm = (Y1 - Y0) * 110700
W, H = int(Wm / RES), int(Hm / RES)
toP = lambda x, y: ((x - X0) / (X1 - X0) * W, (Y1 - y) / (Y1 - Y0) * H)
toG = lambda c, r: (X0 + c / W * (X1 - X0), Y1 - r / H * (Y1 - Y0))

feats = json.load(open("allroads.json"))
MAIN = json.load(open("main_names.json"))

def raster(fs):
    im = Image.new("1", (W, H), 0); d = ImageDraw.Draw(im)
    for f in fs:
        for ring in f["geometry"]["rings"]:
            if len(ring) > 2: d.polygon([toP(*p) for p in ring], fill=1)
    return np.array(im)

NB = [(-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)]

def trace(mask, min_spur=12):
    m = np.ascontiguousarray(closing(np.pad(mask.astype(np.uint8), 2), disk(2))[2:-2, 2:-2].astype(bool)); m[[0, -1], :] = 0; m[:, [0, -1]] = 0
    sk = skeletonize(m)
    pts = set(zip(*np.nonzero(sk)))
    nbrs = lambda p: [(p[0]+a, p[1]+b) for a, b in NB if (p[0]+a, p[1]+b) in pts]
    deg = {p: len(nbrs(p)) for p in pts}
    nodes = {p for p in pts if deg[p] != 2}
    seen = set(); lines = []
    for n in nodes:
        for q in nbrs(n):
            if (n, q) in seen: continue
            path = [n, q]; seen.add((n, q)); prev, cur = n, q
            while cur not in nodes:
                nxt = [r for r in nbrs(cur) if r != prev and r not in path[-3:]]
                if not nxt: break
                prev, cur = cur, nxt[0]; path.append(cur)
            seen.add((cur, prev))
            lines.append(path)
    # loops with no nodes
    left = pts - {p for l in lines for p in l}
    out = []
    for l in lines:
        L = sum(math.dist(a, b) for a, b in zip(l, l[1:]))
        spur = deg[l[0]] == 1 or deg[l[-1]] == 1
        if spur and L < min_spur: continue
        if L < 3: continue
        out.append(l)
    return out

def rdp(pts, eps):
    if len(pts) < 3: return pts
    a, b = np.array(pts[0], float), np.array(pts[-1], float)
    ab = b - a; n = np.hypot(*ab)
    P = np.array(pts, float)
    d = np.abs(ab[0]*(P[:,1]-a[1]) - ab[1]*(P[:,0]-a[0])) / n if n else np.hypot(*(P - a).T)
    i = int(np.argmax(d))
    if d[i] > eps: return rdp(pts[:i+1], eps)[:-1] + rdp(pts[i:], eps)
    return [pts[0], pts[-1]]

def to_geo(lines, eps=1.2):
    res = []
    for l in lines:
        s = rdp([(c, r) for r, c in l], eps)
        res.append([toG(c, r) for c, r in s])
    return res

main = [f for f in feats if f["attributes"]["ENAME"] in MAIN]
minor = [f for f in feats if f["attributes"]["ENAME"] not in MAIN]
out = {"minor": to_geo(trace(raster(minor), 10))}
out["main"] = {}
for name in MAIN:
    fs = [f for f in main if f["attributes"]["ENAME"] == name]
    out["main"][name] = to_geo(trace(raster(fs), 40), 2.0)
json.dump(out, open("centerlines.json", "w"))
print(W, H, len(out["minor"]), {k: len(v) for k, v in out["main"].items()})

SEL = ["Sabah Al - Ahmad Corridor","Khalifa Boulevard","Al Rayyan Al Jadeed","Al Furousiya","Al Waab","Salwa Road",
       "22 February","Al Amir","Al Rayyan Road","Sports City"]
out["mainnet"] = to_geo(trace(raster([f for f in feats if f["attributes"]["ENAME"] in SEL]), 60), 2.0)
json.dump(out, open("centerlines.json", "w"))
print("mainnet", len(out["mainnet"]))
