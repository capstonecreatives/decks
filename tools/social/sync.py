"""Merge an Instagram export (Windsor.ai rows for capstone.property) into social/posts.json.
Originals already attached to a post ("versions", "cover") are kept.
Usage: python3 tools/social/sync.py export.json"""
import json, re, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[2]; OUT = ROOT/"social/posts.json"
rows = json.load(open(sys.argv[1]))["data"]
old = {p["code"]: p for p in json.load(open(OUT))["posts"]} if OUT.exists() else {}
KIND = {"REELS": "reel", "VIDEO": "reel", "CAROUSEL_ALBUM": "carousel", "IMAGE": "photo"}
for r in rows:
    code = r["media_shortcode"]; p = old.get(code, {})
    cap = re.sub(r"[\u2066-\u2069\u200b\t]", "", r["media_caption"] or "").strip()
    p.update(code=code, date=r["timestamp"][:10], at=r["timestamp"], type=KIND[r["media_type"]], caption=cap, link=r["media_permalink"],
             preview=r["media_thumbnail_url"] or (r["media_url"] if r["media_type"] != "REELS" else "") or "")
    p.setdefault("versions", []); old[code] = p
posts = sorted(old.values(), key=lambda p: p["at"], reverse=True)
OUT.write_text(json.dumps({"posts": posts}, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
print(len(posts), "posts")
