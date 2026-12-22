"""Attach original creatives to an Instagram post. Files are copied byte for byte.
Usage: python3 tools/social/add.py <shortcode> "<version label>" file1 [file2 ...]
Run once per version (e.g. "Post 4:5 · English", "Story 9:16 · Arabic"); same label replaces that version."""
import json, sys, re, shutil, filecmp, subprocess, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[2]; J = ROOT/"social/posts.json"
code, label, files = sys.argv[1], sys.argv[2], sys.argv[3:]
data = json.load(open(J)); post = next(p for p in data["posts"] if p["code"] == code)
slug = re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-") or "version"
d = ROOT/"social/files"/code/slug; shutil.rmtree(d, ignore_errors=True); d.mkdir(parents=True)
VID = {".mp4", ".mov", ".m4v", ".webm"}; out = []
for f in map(pathlib.Path, files):
    size = f.stat().st_size
    if size > 100*1024*1024: sys.exit(f"{f.name}: over GitHub's 100 MB limit")
    name = re.sub(r"[^\w.\-]+", "-", f.name); dst = d/name
    if dst.exists(): sys.exit(f"two files would be named {name}")
    shutil.copyfile(f, dst); assert filecmp.cmp(f, dst, shallow=False)
    e = dict(src=str(dst.relative_to(ROOT/"social")), name=name, bytes=size, kind="file")
    ext = f.suffix.lower()
    if ext in VID or ext in {".jpg", ".jpeg", ".png", ".webp", ".gif"}:
        s = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_streams", "-of", "json", str(f)], capture_output=True, text=True, check=True).stdout)["streams"][0]
        w, h = s["width"], s["height"]
        if any(abs(x.get("rotation", 0)) == 90 for x in s.get("side_data_list", [])): w, h = h, w
        e.update(w=w, h=h, kind="video" if ext in VID else "image")
        if e["kind"] == "video":
            t = dst.with_name(dst.stem + ".poster.jpg")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "1", "-i", str(f), "-frames:v", "1", "-vf", "scale=720:-2", "-q:v", "3", str(t)], check=True, stdin=subprocess.DEVNULL)
            if t.exists(): e["poster"] = str(t.relative_to(ROOT/"social"))
    out.append(e)
post["versions"] = [v for v in post["versions"] if v["label"] != label] + [dict(label=label, files=out)]
first = next((x for v in post["versions"] for x in v["files"] if x["kind"] != "file"), None)
if first: post["cover"] = first.get("poster") or first["src"]
J.write_text(json.dumps(data, ensure_ascii=False, indent=0) + "\n", encoding="utf-8"); print(code, [(v["label"], len(v["files"])) for v in post["versions"]])
