"""Convert QREP "full report" Excel files (from qrep.js) into compact JSON for the Market Report.

  market/qrep-sell.json : every 2026 sale on QREP (one row per property), from the MoJ registration database
  market/qrep-rent.json : every 2026 lease contract on QREP, from the Ministry of Municipality lease register

Works with the English or Arabic download (columns are read by position and checked by header).
Records that cannot be real market sales are kept but flagged, never silently dropped:
  - sale price of QAR 1 billion or more (the largest MoJ-bulletin sale of 2026 is QAR 330 million)
Usage: python tools/market/qrep_build.py <download-dir>
"""
from __future__ import annotations

import json
import sys
from datetime import date, datetime, timezone
from pathlib import Path

from openpyxl import load_workbook

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
T0 = date(2026, 1, 1)
FLAG_PRICE = 1_000_000_000

AR = {  # Arabic -> English, for the Arabic download
    "الدوحة": "Doha", "الريان": "Al Rayyan", "الوكرة": "Al Wakra", "الظعاين": "Al Daayen", "أم صلال": "Umm Slal",
    "الخور والذخيرة": "Al Khor", "الشمال": "Madinat Al Shamal", "الشيحانية": "Al Shahaniya",
    "أرض فضاء": "Land", "فلل": "Villa", "شقق سكنية": "Apartment", "عمارات": "Building", "مجمعات سكنية": "Residential Complex",
    "اخرى": "Other", "أخرى": "Other", "محلات تجارية": "Commercial Shop", "أبراج": "Tower",
    "سكني خاص": "Private Residential", "سكني استثماري": "Residential Investment", "تجاري": "Commercial", "اداري": "Administrative",
    "شقة": "Apartment", "فيلا": "Villa", "معرض تجاري / محل": "Showroom / shop", "مكتب": "Office", "عمارة": "Building",
    "مجمع سكني": "Residential complex", "برج": "Tower", "مجمع تجاري": "Commercial complex", "مبنى إداري": "Administrative building",
    "أرض": "Land", "جديد": "New", "تجديد": "Renewal",
}
FIX = {"Resedential Complex": "Residential Complex", "The pearl": "The Pearl"}


def en(v):
    v = str(v).strip() if v is not None else ""
    return FIX.get(AR.get(v, v), AR.get(v, v))


def rows_of(path: Path):
    ws = load_workbook(path, read_only=True).worksheets[0]
    it = ws.iter_rows(values_only=True)
    next(it)  # title
    head = [str(h or "").strip() for h in next(it)]
    return head, [r for r in it if r and r[0]]


def day(s) -> int | None:
    try:
        return (date.fromisoformat(str(s)[:10]) - T0).days
    except ValueError:
        return None


def num(v) -> float:
    try:
        return float(str(v).replace(",", ""))
    except ValueError:
        return 0.0


class Index:
    def __init__(self):
        self.items, self.pos = [], {}

    def __call__(self, v):
        if v not in self.pos:
            self.pos[v] = len(self.items)
            self.items.append(v)
        return self.pos[v]


def sell(path: Path) -> dict:
    head, data = rows_of(path)
    assert len(head) >= 8, head
    mu, di, ty, us = Index(), Index(), Index(), Index()
    out, flagged = [], 0
    for r in data:
        d = day(r[7])
        if d is None or d < 0:
            continue
        price, sqft = num(r[2]), num(r[3])
        flag = 1 if price >= FLAG_PRICE else 0
        flagged += flag
        out.append([d, mu(en(r[0])), di(en(r[1])), ty(en(r[5])), us(en(r[4])), round(sqft), round(price), flag])
    out.sort()
    return {"munis": mu.items, "dists": di.items, "types": ty.items, "uses": us.items, "rows": out, "flagged": flagged,
            "flag_rule": f"Sale price of QAR {FLAG_PRICE:,} or more: not a market sale (a land registration or a data error)",
            "columns": ["day", "muni", "district", "type", "use", "sqft", "price", "flagged"]}


def rent(path: Path) -> dict:
    head, data = rows_of(path)
    assert len(head) >= 8, head
    mu, ty = Index(), Index()
    out = []
    for r in data:
        d = day(r[5])
        if d is None or d < 0:
            continue
        rooms = r[1] if isinstance(r[1], (int, float)) and r[1] > 0 else 0  # 0 = not given ("---")
        s, e = day(r[6]), day(r[7])
        months = round((e - s + 1) / 30.4) if s is not None and e is not None else 0
        out.append([d, mu(en(r[0])), int(rooms), ty(en(r[2])), round(num(r[3])), 1 if en(r[4]) == "Renewal" else 0, months])
    out.sort()
    return {"munis": mu.items, "types": ty.items, "rows": out,
            "columns": ["day_registered", "muni", "rooms", "type", "monthly_rent", "renewal", "months"]}


def main() -> int:
    src = Path(sys.argv[1] if len(sys.argv) > 1 else HERE / "qrep-download")
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    done = 0
    for name, fn, url in (("sell", sell, "https://qrep.aqarat.gov.qa/sell-indicators"),
                          ("rent", rent, "https://qrep.aqarat.gov.qa/rental-indicators")):
        f = src / f"{name}.xlsx"
        if not f.exists():
            print(f"qrep {name}: no download; keeping the last good data")
            continue
        try:
            d = fn(f)
        except Exception as e:  # a changed layout must not break the report
            print(f"qrep {name}: could not read the file ({e}); keeping the last good data")
            continue
        if len(d["rows"]) < 100:
            print(f"qrep {name}: only {len(d['rows'])} rows; keeping the last good data")
            continue
        d.update({"generated": now, "source_url": url, "t0": T0.isoformat(),
                  "first": (T0.fromordinal(T0.toordinal() + d["rows"][0][0])).isoformat(),
                  "last": (T0.fromordinal(T0.toordinal() + d["rows"][-1][0])).isoformat()})
        (ROOT / "market" / f"qrep-{name}.json").write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"qrep {name}: {len(d['rows'])} rows, {d['first']} to {d['last']}")
        done += 1
        # keep monthly counts per download, so late registrations (recent months filling in later) can be measured
        snap = HERE / "qrep_snapshots.json"
        hist = json.loads(snap.read_text(encoding="utf-8")) if snap.exists() else {}
        months = {}
        for r in d["rows"]:
            if name == "sell" and r[7]:
                continue
            m = T0.fromordinal(T0.toordinal() + r[0]).strftime("%Y-%m")
            months[m] = months.get(m, 0) + 1
        hist.setdefault(name, {})[now[:10]] = months
        snap.write_text(json.dumps(hist, indent=1), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
