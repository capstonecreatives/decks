"""Aqarat weekly indicators (sales, mortgages, rentals) from Qatar News Agency releases.

Aqarat (Real Estate Regulatory Authority) publishes its weekly figures through QNA, since week 37 of 2026.
This finds the articles through QNA's public sitemap (published for search engines), reads the article
text and pulls out only the figures it states. Nothing is estimated. A week already in
aqarat_weekly.json is never overwritten; new weeks are added with their source link.
Usage:  python tools/market/aqarat_weekly.py [--dry-run]
"""
from __future__ import annotations

import html
import json
import re
import sys
import time
from datetime import date, timedelta
from pathlib import Path

import requests

HERE = Path(__file__).resolve().parent
OUT = HERE / "aqarat_weekly.json"
UA = "CapstoneMarketReport/1.0 (Capstone Property marketing; Aqarat weekly indicators)"
SITEMAP = "https://qna.org.qa/CuiNormalNews?Language=en&Page={}&PageSize=5000"
W37 = date(2026, 9, 6)  # Aqarat week 37 of 2026 = Sun 6 Sep – Sat 12 Sep


def get(url: str) -> str | None:
    for i in range(3):
        try:
            r = requests.get(url, headers={"User-Agent": UA}, timeout=60)
            time.sleep(1.5)
            if r.status_code == 200:
                return r.text
        except requests.RequestException:
            pass
        time.sleep(3 * 2 ** i)
    return None


def text_of(page: str) -> str:
    x = re.sub(r"<script.*?</script>|<style.*?</style>", " ", page, flags=re.S)
    x = html.unescape(re.sub(r"<[^>]+>", " ", x))
    x = re.sub(r"\s+", " ", x)
    i = x.find("(QNA)")
    return x[i:x.find("(QNA)", i + 5) + 5] if i >= 0 else ""


def qar(n: str, unit: str) -> int:
    v = float(n.replace(",", ""))
    u = (unit or "").lower()
    return round(v * (1e9 if u.startswith("b") else 1e6 if u.startswith("m") else 1))


MONEY = re.compile(r"(?:QAR|QR)\s*(\d[\d,]*(?:\.\d+)?)\s*(billion|million|bn|m)?\b")
COUNT = re.compile(r"(?<![\d.,])(\d[\d,]*)(?![\d.,]*\s*(?:percent|%|million|billion|m\b))\s+(?:[a-z]+\s+){0,2}?(?:contracts|transactions|deals)")
TYPES = re.compile(r"(vacant land|land|villas?|apartment buildings|residential buildings|commercial buildings|buildings|residential units|apartments|residential complex(?:es)?|towers?|commercial showrooms|shops|other property types|others)", re.I)
DOWN = re.compile(r"down|decline|decrease|fell|fall|drop|lower", re.I)
UP = re.compile(r"\bup\b|increase|rise|rose|climb|higher|gain", re.I)


def changes(seg: str) -> dict:
    """Week-on-week and year-on-year % in a sentence run; a bare 'and 3.7 percent' inherits the direction."""
    out, last = {}, None
    for m in re.finditer(r"(\d+(?:\.\d+)?)\s*(?:percent|%)", seg):
        before, after = seg[max(0, m.start() - 30):m.start()], seg[m.end():m.end() + 60]
        ctx = re.split(r"\band\b|\bbut\b|\bthough\b|,|;|\. ", after)[0]
        d = DOWN.search(ctx) or (DOWN.search(before.split(",")[-1].split(" and ")[-1]) and not UP.search(before.split(",")[-1].split(" and ")[-1]))
        u = UP.search(ctx) or UP.search(before.split(",")[-1].split(" and ")[-1])
        sign = -1 if d and not (u and not DOWN.search(ctx) and UP.search(ctx)) else 1 if u else last
        if sign is None:
            continue
        last = sign
        k = "change_year_pct" if re.search(r"year|annual", ctx, re.I) else "change_week_pct" if re.search(r"week|previous", ctx, re.I) else None
        if k and k not in out:
            out[k] = sign * float(m.group(1))
    return out


def parse(t: str) -> dict | None:
    m = re.search(r"(\d{1,2})(?:st|nd|rd|th)\s+week", t)
    if not m or "Aqarat" not in t or "Ministry of Justice" in t[:300]:
        return None
    wk = int(m.group(1))
    frm = W37 + timedelta(days=7 * (wk - 37))
    rec = {"week": wk, "from": frm.isoformat(), "to": (frm + timedelta(days=6)).isoformat()}
    low = t.lower()
    mi = low.find("mortgage")
    ri = min([i for i in (low.find("rental", mi if mi > 0 else 0), low.find("lease contract", mi if mi > 0 else 0)) if i > 0] or [len(t)])
    sales = t[:max(0, mi - 40)] if mi > 0 else t[:ri]
    mort = t[max(0, mi - 40):ri] if mi > 0 else ""
    rent = t[max(0, ri - 40):]
    v = MONEY.search(sales)
    if not v:
        return None
    rec["sales_qar"] = qar(v.group(1), v.group(2))
    if (v.group(2) or "").lower().startswith("b") and len(v.group(1).split(".")[-1] if "." in v.group(1) else "") <= 1:
        rec["approx"] = True
    c = COUNT.search(sales, v.end())
    end = c.start() if c else v.end() + 250
    if c:
        rec["transactions"] = int(c.group(1).replace(",", ""))
    rec.update(changes(sales[:end]))
    # by property type: money amounts after the deal count, up to the municipality ranking
    mun = sales.find("Municipality", c.end() if c else v.end())
    seg = sales[(c.end() if c else v.end()):(mun if mun > 0 else len(sales))]
    bd, prev = [], 0
    for mm in MONEY.finditer(seg):
        tt = list(TYPES.finditer(seg[prev:mm.start()]))
        if tt:
            name = tt[-1].group(1)
            name = {"villa": "villas", "land": "vacant land"}.get(name.lower(), name)
            bd.append([name[:1].upper() + name[1:].lower(), qar(mm.group(1), mm.group(2))])
        prev = mm.end()
    if bd:
        rec["breakdown"] = bd
    tm = re.search(r"((?:Al |Umm )?[A-Z][\w']+(?: and (?:Al )?[A-Z][\w']+)?) Municipality[^.]{0,90}?(?:QAR|QR)\s*(\d[\d,]*(?:\.\d+)?)\s*(billion|million|m)?\b", sales)
    if tm:
        rec["top_municipality"] = [tm.group(1), qar(tm.group(2), tm.group(3))]
    mv, mc = MONEY.search(mort, 40 if mi > 0 else 0), (re.search(r"(?<![\d.,])(\d[\d,]*)\s+mortgage", mort) or re.search(r"(?:stood at|reached|totaled|totalled|were|was)\s+(\d[\d,]*)(?![\d.,]*\s*(?:percent|%|million|billion))\b", mort))
    if mv and mc:
        rec["mortgages"] = {"count": int(mc.group(1).replace(",", "")), "value_qar": qar(mv.group(1), mv.group(2))}
    rv, rc = MONEY.search(rent, 40), COUNT.search(rent, 25)
    if rv and rc:
        rec["rentals"] = {"contracts": int(rc.group(1).replace(",", "")), "value_qar": qar(rv.group(1), rv.group(2))}
    return rec


def candidates() -> list[str]:
    urls = []
    for page in (1, 2):
        sm = get(SITEMAP.format(page))
        if not sm:
            break
        for u in re.findall(r"<loc>([^<]+)</loc>", sm):
            slug = u.rsplit("/", 1)[-1].lower()
            if "/News-Area/News/20" in u and ("aqarat" in slug or "week" in slug) and ("sale" in slug or "week-of" in slug or "real-estate" in slug):
                if not re.search(r"trading-volume|gold|cabinet|league|stock|oil|dollar", slug):
                    urls.append(u)
    return urls


def main() -> int:
    dry = "--dry-run" in sys.argv
    have = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else []
    known = {w["week"]: w for w in have}
    found = 0
    try:
        urls = candidates()
    except Exception as e:  # keep what we have
        print("aqarat weekly: sitemap failed:", e)
        return 0
    for u in urls:
        page = get(u)
        rec = parse(text_of(page)) if page else None
        if not rec:
            continue
        rec["sources"] = [u]
        old = known.get(rec["week"])
        if not old or "sales_qar" not in old or old.get("qrep"):  # a published release replaces a week filled from QREP
            known[rec["week"]] = rec if old and old.get("qrep") else {**(old or {}), **rec}
            known[rec["week"]].pop("note", None) if old and old.get("note", "").startswith("Not published") else None
            print("new week", rec["week"], rec["sales_qar"])
            found += 1
            continue
        # a week we already have: never overwrite a figure, only fill the gaps
        added = []
        for k, v in rec.items():
            if k == "sources":
                if u not in old.setdefault("sources", []):
                    old["sources"].append(u); added.append("source")
            elif k == "breakdown" and old.get(k) and len(v) > len(old[k]) and {x[1] for x in old[k]} <= {x[1] for x in v}:
                old[k] = v; added.append("fuller breakdown")  # same figures, plus the ones that were missing
            elif old.get(k) is None or (isinstance(v, dict) and isinstance(old.get(k), dict) and any(old[k].get(x) is None for x in v)):
                old[k] = {**v, **{x: y for x, y in old[k].items() if y is not None}} if isinstance(v, dict) and isinstance(old.get(k), dict) else v
                added.append(k)
        if added:
            print("week", rec["week"], "filled:", ", ".join(added))
            found += 1
    if found and not dry:
        OUT.write_text(json.dumps(sorted(known.values(), key=lambda w: w["week"]), ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"aqarat weekly: {found} week(s) added or filled in{' (dry run)' if dry else ''}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
