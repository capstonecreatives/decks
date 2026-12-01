"""Capstone Market Report data: Ministry of Justice weekly real estate bulletin + Aqarat updates.

Run by .github/workflows/market-data.yml (twice a week and on demand from the Market Report page),
or locally:  python tools/market/update.py
- Downloads new MoJ bulletin CSVs (open data) into tools/market/moj/ (incremental; --days N to look back further)
- Reads Aqarat news / announcements (public WordPress REST API; the media library is never touched)
- Leasing: aqarat_home.js reads the quarterly rental figures from Aqarat's homepage (the MoJ has no rent data)
- Writes market/data.json for /decks/market/

Polite: identifying User-Agent, 1.5 s between requests. TLS verification stays on; moj.gov.qa omits its
DigiCert intermediate certificate, so certs/ adds that public intermediate to the trust store.
"""
from __future__ import annotations

import argparse
import csv
import html
import io
import json
import os
import re
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import unquote

import certifi
import requests

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
RAW = HERE / "moj"
OUT = ROOT / "market" / "data.json"
UA = "CapstoneMarketReport/1.0 (Capstone Property marketing; public MoJ bulletin)"
BASE = "https://www.moj.gov.qa"
LIST_URL = BASE + "/en/real-estate-bulletin"
AQARAT = "https://www.aqarat.gov.qa/wp-json/wp/v2"
T0 = date(2026, 1, 1)
GROUPS = ["Land", "Apartments", "Houses", "Villas", "Residential buildings", "Commercial & other"]


# ---------------------------------------------------------------- http
def ca_bundle() -> str:
    base = os.environ.get("REQUESTS_CA_BUNDLE") or os.environ.get("SSL_CERT_FILE") or certifi.where()
    out = HERE / ".ca-bundle.pem"
    out.write_text(Path(base).read_text() + "\n" + "\n".join(p.read_text() for p in sorted((HERE / "certs").glob("*.pem"))))
    return str(out)


class Http:
    def __init__(self):
        self.s = requests.Session()
        self.s.headers["User-Agent"] = UA
        self.verify = ca_bundle()

    def get(self, url, params=None):
        for attempt in range(4):
            try:
                r = self.s.get(url, params=params, timeout=45, verify=self.verify)
            except (requests.ConnectionError, requests.Timeout) as e:
                if attempt == 3:
                    raise
                time.sleep(3 * 2 ** attempt)
                continue
            if r.status_code in (429, 500, 502, 503, 504) and attempt < 3:
                time.sleep(3 * 2 ** attempt)
                continue
            time.sleep(1.5)
            return r if r.status_code == 200 else None
        return None


# ---------------------------------------------------------------- MoJ
DATE_IN_NAME = r"(?<!\d)(\d{1,2})[-_.](\d{1,2})[-_.](\d{4})(?!\d)"
LINK_RE = re.compile(r'href="((?:https?://www\.moj\.gov\.qa)?/sites/default/files/[^"]+\.csv)"', re.I)
DATE_FORMATS = ("%m/%d/%Y", "%d/%m/%Y", "%Y/%b/%d", "%Y-%m-%d", "%d-%m-%Y", "%Y/%m/%d", "%d-%b-%Y")
AR_MONTHS = {"يناير": "Jan", "فبراير": "Feb", "مارس": "Mar", "أبريل": "Apr", "ابريل": "Apr", "مايو": "May",
             "يونيو": "Jun", "يوليو": "Jul", "أغسطس": "Aug", "اغسطس": "Aug", "سبتمبر": "Sep", "أكتوبر": "Oct",
             "اكتوبر": "Oct", "نوفمبر": "Nov", "ديسمبر": "Dec"}


def sync_moj(http: Http, days: int) -> int:
    RAW.mkdir(parents=True, exist_ok=True)
    cutoff, new = date.today() - timedelta(days=days), 0
    for page in range(0, 80):
        r = http.get(LIST_URL, {"page": page})
        if r is None:
            break
        links = sorted({m.group(1) for m in LINK_RE.finditer(r.text)})
        if not links:
            break
        oldest = date.today()
        for link in links:
            ds = re.findall(DATE_IN_NAME, unquote(link))
            if ds:
                try:
                    oldest = min(oldest, date(int(ds[0][2]), int(ds[0][1]), int(ds[0][0])))
                except ValueError:
                    pass
            target = RAW / re.sub(r"[^A-Za-z0-9_.-]+", "_", unquote(link.rsplit("/", 1)[1]))
            if target.exists():
                continue
            f = http.get(link if link.startswith("http") else BASE + link)
            if f is not None:
                target.write_bytes(f.content)
                new += 1
        if oldest < cutoff:
            break
    print(f"moj: {new} new file(s), {len(list(RAW.glob('*.csv')))} stored")
    return new


def _num(s) -> float:
    try:
        return float(str(s).replace(",", "").strip())
    except ValueError:
        return 0.0


def _try(s: str, fmt: str):
    s = s.strip()
    for ar, en in AR_MONTHS.items():
        if ar in s:
            s = s.replace(ar, en)
            break
    try:
        return datetime.strptime(s, fmt).date()
    except ValueError:
        return None


def _period(name: str):
    found = re.findall(DATE_IN_NAME, name)
    try:
        ds = [date(int(y), int(m), int(d)) for d, m, y in found]
    except ValueError:
        return None
    return (min(ds) - timedelta(days=10), max(ds) + timedelta(days=10)) if ds else None


def _parse(value, fmt, period):
    d = _try(value, fmt) if fmt else None
    if d and (not period or period[0] <= d <= period[1]):
        return d
    for f in DATE_FORMATS:
        x = _try(value, f)
        if x and period and period[0] <= x <= period[1]:
            return x
    return d


def load_moj() -> list:
    rows, seen = [], set()
    for path in sorted(RAW.glob("*.csv")):
        text = path.read_bytes().decode("utf-8-sig", errors="replace")
        head = text.split("\n", 1)[0]
        delim = ";" if head.count(";") > head.count(",") else ","
        recs = [{k.strip().strip(",").strip(): (v or "").strip() for k, v in r.items() if k}
                for r in csv.DictReader(io.StringIO(text), delimiter=delim)]
        recs = [r for r in recs if r.get("Registration Date")]
        period = _period(path.name)
        best, hits = None, -1
        for f in DATE_FORMATS:
            ok = [d for d in (_try(r["Registration Date"], f) for r in recs[:200]) if d]
            h = sum(1 for d in ok if period and period[0] <= d <= period[1]) if period else len(ok)
            if ok and h > hits:
                best, hits = f, h
        for r in recs:
            tn = r.get("Reference Transaction Number") or r.get("Encrypted Transaction Number")
            pn = r.get("Reference Parcel Number") or r.get("Encrypted Parcel Number")
            if not tn or (tn, pn) in seen:
                continue
            d = _parse(r["Registration Date"], best, period)
            if not d:
                continue
            seen.add((tn, pn))
            sqm, psqm, raw = _num(r.get("Area Square Meters")), _num(r.get("Price Per Square Meter")), r.get("Property Value", "")
            value, est = _num(raw), 0
            if re.fullmatch(r"\d{1,3}(,\d{3})*,\d{1,2}", raw.strip()) and sqm > 0 and psqm > 0:  # cut off at source: "1,365,0"
                value, est = round(sqm * psqm), 1
            if value > 0 and d >= T0:
                rows.append((d, r.get("Municipality Name", ""), r.get("District Name", ""), r.get("Property Type", ""),
                             sqm, psqm, value, est))
    return sorted(rows)


def group(t: str) -> str:
    x = t.lower()
    if x in ("empty land", "residential plot"):
        return "Land"
    if x == "residential unit":
        return "Apartments"
    if x in ("house", "2 residential houses", "residence"):  # same Arabic type (مسكن), translated both ways
        return "Houses"
    if any(k in x for k in ("villa", "palace", "majlis", "annex")) and "commercial" not in x:
        return "Villas"
    if (x.startswith("residential building") and "shop" not in x) or x == "residential complex":
        return "Residential buildings"
    return "Commercial & other"


# ---------------------------------------------------------------- Aqarat
def aqarat(http: Http, n: int = 10) -> list:
    out = []
    for endpoint, kind in (("posts", "news"), ("ads", "announcement")):
        r = http.get(f"{AQARAT}/{endpoint}", {"per_page": n, "orderby": "date", "order": "desc",
                                               "_fields": "date_gmt,link,title"})
        for p in (r.json() if r is not None else []):
            title = html.unescape(re.sub("<[^>]+>", "", p["title"]["rendered"])).strip()
            out.append({"date": p["date_gmt"][:10], "kind": kind, "lang": "en" if "/en/" in p["link"] else "ar",
                        "title": title, "url": p["link"]})
    return sorted(out, key=lambda x: x["date"], reverse=True)[:n]


# ---------------------------------------------------------------- build
def build(rows: list, aq: list) -> dict:
    munis = sorted({r[1] for r in rows})
    dists = sorted({r[2] for r in rows})
    types = sorted({r[3] for r in rows})
    return {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "groups": GROUPS, "munis": munis, "dists": dists, "types": types,
        "type_group": [GROUPS.index(group(t)) for t in types],
        "rows": [[(r[0] - T0).days, munis.index(r[1]), dists.index(r[2]), types.index(r[3]), round(r[4]), round(r[5]),
                  round(r[6]), r[7]] for r in rows],
        "first": rows[0][0].isoformat(), "last": rows[-1][0].isoformat(),
        "no_bulletin": [{"from": "2026-03-01", "to": "2026-03-05", "note": "No bulletin published for this week"}],
        "aqarat": aq, "source_url": LIST_URL,
        # Aqarat's weekly indicators (Sun–Sat weeks, sale contracts excluding residential units, summary only).
        # Published within a day or two, before the MoJ bulletin; entered from Aqarat's release as carried by QNA/press.
        "aqarat_weekly": _json("aqarat_weekly.json"),
        # Quarterly figures shown on Aqarat's homepage (rental contracts from the Ministry of Municipality, sales,
        # building permits). Collected by aqarat_home.js; the page only shows the latest period, so history builds up.
        # The MoJ bulletin has no rent data: leases are registered with the Ministry of Municipality.
        "aqarat_quarterly": _json("aqarat_quarterly.json"),
    }


def _json(name: str) -> list:
    f = HERE / name
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else []


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=45, help="how far back to look for new bulletin files")
    ap.add_argument("--offline", action="store_true", help="rebuild data.json from stored files only")
    a = ap.parse_args()
    http = None if a.offline else Http()
    if http:
        try:
            sync_moj(http, a.days)
        except Exception as e:  # keep the last good data if the MoJ site is down
            print("moj sync failed:", e)
    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    aq = old.get("aqarat", [])
    if http:
        try:
            aq = aqarat(http)
        except Exception as e:
            print("aqarat failed:", e)
    rows = load_moj()
    if not rows:
        print("no MoJ rows; data.json left unchanged")
        return 1
    data = build(rows, aq)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(f"data.json: {len(rows)} transactions, {data['first']} to {data['last']}, {len(aq)} Aqarat items")
    return 0


if __name__ == "__main__":
    sys.exit(main())
