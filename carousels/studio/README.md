# Capstone carousel studio

Social carousels for Instagram, Facebook, LinkedIn and WhatsApp (WATI), built as HTML and rendered to PNG.
Every carousel comes out in **English and Arabic**, in **portrait 1080×1350** and **square 1080×1080**.

> **Heads-up:** this repository is public and published on GitHub Pages. Anything committed here can be seen online, so do not commit client data, contracts or unapproved pricing.

## Brand rules (apply to every carousel)

- **Colours:** Navy `#003850`, Teal `#45828C`. No red anywhere.
- **Type:** Playfair Display for English headlines, Tajawal for Arabic, Proxima Nova for body text and **all numbers**.
- **Arabic headlines** use a kashida stretch of 10 tatweels (`ـــــــــــ`), e.g. `البحـ` + 10 tatweels + `ـر`.
- **Capstone logo stays in English on Arabic slides.** Logos are plain white or navy, with no white box behind them.
- **Swipe cue:** an arrow only, never the word "Swipe". The arrow points left on Arabic slides. The last slide has no arrow.
- **No duplicate scenes** inside one carousel.
- **Numbers and English names inside Arabic text** are wrapped in `bdi()`, so they read correctly right to left.
- **Images:** AI-generated photos are illustrations; say so in the delivery message. Mockups of real websites are labelled "Illustrative".

## Folder layout

```
engine/            shared building blocks
  cb.py            brand helpers: page(), h1(), p(), eyebrow(), caplogo(), arrow(), icons, render()
  head.html        font set-up (Playfair, Tajawal from engine/fonts, Proxima from brand/assets/fonts)
  shoot.js         renders HTML slides to PNG with Playwright
  sheet.py         makes a contact-sheet preview (EN row over AR row)
  build.sh         one command: build portrait + square, EN + AR, preview and zip
  fonts/, logos/
projects/
  rent-vs-own/             7 slides   gen.py (+ hook_gen.py: two refreshed English cover options)
  offplan-checks/          7 slides   5-step developer check (Aqarat screens are illustrative mockups)
  property-management/     6 slides   landlord responsibilities, then Capstone PM
  thirty-five-waterfront/  6 slides   listing carousel, v2 design (gen.py builds on tf_gen.py)
```

Each project folder has `img/` (its photos), `gen.py` (the slides) and `preview.jpg` (the latest approved-for-review look).

## Build a carousel

You need Python 3 with Pillow, Node with Playwright, and `zip`. A Claude Code cloud session already has them.

```bash
cd carousels/studio
bash engine/build.sh projects/rent-vs-own
```

The output goes to `projects/<name>/out/`: `portrait/`, `square/`, `preview.jpg` and `<name>.zip`. The `out/` folder is not committed; rebuild it any time.

The two rent-vs-own cover options:

```bash
python3 projects/rent-vs-own/hook_gen.py 1350 && node engine/shoot.js projects/rent-vs-own/render-hooks 1350
```

## Make a new carousel

1. Copy the closest project: `cp -r projects/property-management projects/<new-name>`.
2. Put the new photos in `img/` (JPG, about 900–1100 px wide is plenty).
3. In `gen.py`, edit one function per slide: `s1(ar)` … `sN(ar)`. Each one returns HTML. `J('Arabic', 'English', ar)` picks the language, and `S_(portrait, square)` picks a size per format.
4. Update the list in `render([s1, s2, …], OUT)` at the bottom.
5. Run `bash engine/build.sh projects/<new-name>` and check `out/preview.jpg`. Look at every slide in both languages and both sizes before sending.

### Working with Claude on it

Open a Claude Code session on this repository and say, for example:

> Read carousels/studio/README.md. Here is a brief for a new carousel: [paste brief]. Check the brief first, then build it in carousels/studio/projects/<name> following the brand rules, and show me the preview.

Claude should also follow the `capstone-listing-carousel` skill: brief, then copy approval, then design.

## Status (handover)

| Project | Status | Open items |
|---|---|---|
| Rent vs own | Draft, Hook A on cover | Team choosing between cover options 1 and 2 (`hook-option-*.jpg`); Arabic not built for the refreshed cover yet; Arabic copy needs native review |
| Off-plan checks | Draft | Aqarat screens are mockups. A separate version with real Aqarat screenshots already exists in `carousels/offplan-developer-check/`; agree which one goes ahead |
| Property management | Draft | Owner photo on slide 5 has a non-Doha background; no QR code (no confirmed link); Arabic review |
| Thirty Five Waterfront | v2 delivered | Check WhatsApp number (slides use 3047 3333; developer deck shows +974 3037 3333), the 60% post-handover figure, and Arabic copy |

Marina 09 Residences and Bliss Gardens Muraikh 2 were made in an earlier session with older scripts that are not in this folder. Their finished files were delivered as zips and online viewers.
