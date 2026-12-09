import numpy as np, potrace
from PIL import Image
im = Image.open("../../../logos/card-bliss-gardens-muraikh-white.png")
a = np.array(im)[:, :, 3][:600] > 127
cols = np.nonzero(a.any(0))[0]; rows = np.nonzero(a.any(1))[0]
a = a[rows[0]:rows[-1]+1, cols[0]:cols[-1]+1]
h, w = a.shape
a = np.pad(a, 10)
path = potrace.Bitmap(~a).trace(turdsize=4, alphamax=1.0, opticurve=True, opttolerance=0.2)
parts = []
for c in path:
    s = c.start_point; d = [f"M{s.x-10:.1f},{s.y-10:.1f}"]
    for g in c.segments:
        if g.is_corner: d.append(f"L{g.c.x-10:.1f},{g.c.y-10:.1f}L{g.end_point.x-10:.1f},{g.end_point.y-10:.1f}")
        else: d.append(f"C{g.c1.x-10:.1f},{g.c1.y-10:.1f} {g.c2.x-10:.1f},{g.c2.y-10:.1f} {g.end_point.x-10:.1f},{g.end_point.y-10:.1f}")
    parts.append("".join(d) + "Z")
open("bg_emblem_path.txt", "w").write("".join(parts))
open("bg_emblem_size.txt", "w").write(f"{w} {h}")
print(w, h, len(parts))
