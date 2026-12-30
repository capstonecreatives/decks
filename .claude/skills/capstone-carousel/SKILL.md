---
name: capstone-carousel
description: Create a ready-to-post Capstone Property Instagram carousel (1080x1350, Arabic and English) from a topic, such as tips, mistakes to avoid, steps, before/after or market explainers. Writes the copy, renders branded PNG slides and saves the set to the Carousel Creator page. For a carousel that sells one specific listing, use capstone-listing-carousel for the brief first.
---

# Capstone carousel

Input: topic, and optionally audience, slide count (default 7), closing action (default WhatsApp 3047 3333), facts, photos. Use the defaults rather than asking, but never fill a missing fact with an invented one.

1. Read `carousel/prompt.txt`. It holds the text rules, slide types and JSON shape, shared with the web page. Follow it as the writer.
2. Look at two or three real carousels for tone: captions with `"type": "carousel"` in `social/posts.json`, covers in `social/previews/`.
3. Write `carousel/sets/<short-name>.json` and add it to the top of `carousel/sets/index.json`. A slide may have `"photo"` (a path from the repo root, with no text or logo baked into the picture) and `"focus"` (0 top to 1 bottom). A photo of a named project implies that project: use one only when it fits the topic.
4. Render: `node tools/carousel/render.js carousel/sets/<short-name>.json <output folder>` (add `ar` or `en` for one language).
5. Look at every slide in both languages: line breaks, Arabic order and spelling, text over photos, numbers. Fix the text, not the renderer, when a slide is crowded.
6. Send the PNGs and both captions. List anything the user must confirm. The page opens the set at `/decks/carousel/?set=<short-name>` once it is on the main branch.

Edits ("shorter title on slide 3"): change only that, render again. Design changes go in `carousel/draw.js`, which the page and the render script share.
