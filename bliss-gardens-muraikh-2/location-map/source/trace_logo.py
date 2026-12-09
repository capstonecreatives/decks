import numpy as np, potrace, sys
from PIL import Image
im = Image.open("../../../logos/card-bliss-gardens-muraikh-white.png").crop((0, 0, 1511, 830))
a = np.pad(np.array(im)[:, :, 3] > 127, 10)
bm = potrace.Bitmap(~a)
path = bm.trace(turdsize=4, alphamax=1.0, opticurve=True, opttolerance=0.2)
parts = []
for curve in path:
    s = curve.start_point
    d = [f"M{s.x:.1f},{s.y:.1f}"]
    for seg in curve.segments:
        if seg.is_corner:
            d.append(f"L{seg.c.x:.1f},{seg.c.y:.1f}L{seg.end_point.x:.1f},{seg.end_point.y:.1f}")
        else:
            d.append(f"C{seg.c1.x:.1f},{seg.c1.y:.1f} {seg.c2.x:.1f},{seg.c2.y:.1f} {seg.end_point.x:.1f},{seg.end_point.y:.1f}")
    parts.append("".join(d) + "Z")
open("bg_mark_path.txt", "w").write("".join(parts))
svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 10 1511 830"><rect x="10" y="10" width="1511" height="830" fill="#003850"/><path d="{"".join(parts)}" fill="#fff" fill-rule="evenodd"/></svg>'
open("bg_mark_test.svg", "w").write(svg)
print(len(parts), sum(map(len, parts)) // 1024, "KB")
