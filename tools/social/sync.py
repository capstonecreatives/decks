"""Merge an Instagram export (Windsor.ai rows for capstone.property) into social/posts.json.
Export with option media_relationship = owned + collaborative, so collab posts on the profile are included.
Originals already attached to a post ("versions", "cover") and saved previews are kept.
Pinned posts always stay; other posts older than 30 days are removed with their files (still in git history).
Usage: python3 tools/social/sync.py export.json [export2.json ...]"""
import json, re, sys, pathlib, datetime, shutil
ROOT = pathlib.Path(__file__).resolve().parents[2]; S = ROOT/"social"; OUT = S/"posts.json"
data = json.load(open(OUT)); pinned = data["pinned"]; old = {p["code"]: p for p in data["posts"]}
KIND = {"REELS": "reel", "VIDEO": "reel", "CAROUSEL_ALBUM": "carousel", "IMAGE": "photo"}
cut = (datetime.date.today() - datetime.timedelta(days=30)).isoformat()
for f in sys.argv[1:]:
    for r in json.load(open(f))["data"]:
        code = r["media_permalink"].rstrip("/").split("/")[-1]
        if r["timestamp"][:10] < cut and code not in pinned: continue
        p = old.get(code, {})
        cap = re.sub(r"[\u2066-\u2069\u200b\t]", "", r["media_caption"] or "").strip()
        p.update(code=code, date=r["timestamp"][:10], at=r["timestamp"], type=KIND[r["media_type"]], caption=cap, link=r["media_permalink"], owner=r["media_owner_username"],
                 preview=r["media_thumbnail_url"] or (r["media_url"] if r["media_type"] != "REELS" else "") or "")
        p.setdefault("versions", []); old[code] = p
for c in [c for c, p in old.items() if p["date"] < cut and c not in pinned]:
    del old[c]; shutil.rmtree(S/"files"/c, ignore_errors=True); (S/"previews"/f"{c}.jpg").unlink(missing_ok=True)
for c, p in old.items():
    if (S/"previews"/f"{c}.jpg").exists(): p["thumb"] = f"previews/{c}.jpg"
missing = [c for c in pinned if c not in old]
if missing: print("WARNING pinned posts not in the export:", missing)
data["posts"] = sorted(old.values(), key=lambda p: p["at"], reverse=True)
OUT.write_text(json.dumps(data, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
print(len(data["posts"]), "posts,", sum("thumb" in p for p in data["posts"]), "saved previews")
