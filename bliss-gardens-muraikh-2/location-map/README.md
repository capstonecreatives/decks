# Bliss Gardens Muraikh 2 — location map

Brochure location map for the project pin at 25.289835, 51.444392 (Muraikh, zone 54).

- `bliss-gardens-muraikh-2-location-map.svg` — vector master, use for print (Playfair Display + Proxima Nova embedded)
- `bliss-gardens-muraikh-2-location-map.png` — 3200 px raster
- `bliss-gardens-muraikh-2-location-map.jpg` — lighter copy for screens / sharing

Road network and landmark positions: Qatar GIS (services.gisqatar.org.qa). Aspire Zone and road centrelines were derived from that data / World Imagery; they are close but not survey-exact.

## Regenerating

```
cd source
python3 centerlines.py   # only if allroads.json changes; needs numpy, pillow, scikit-image
python3 make_bliss.py    # rewrites ../bliss-gardens-muraikh-2-location-map.svg; needs fonttools (+ brotli)
```

The project is marked by a pin in Bliss Gardens green (#065846, sampled from the Bliss Gardens Muraikh brochure)
carrying the white leaf emblem, traced to vector from `logos/card-bliss-gardens-muraikh-white.png`
(`source/trace_emblem.py` → `source/bg_emblem_path.txt`). `source/trace_logo.py` / `bg_mark_path.txt` hold the full
emblem + wordmark, currently unused.

Landmarks, label offsets and road-label positions are the `LM` and `ROAD_LABELS` lists in `make_bliss.py`.
Fonts are read from `brand/assets/fonts/`.
