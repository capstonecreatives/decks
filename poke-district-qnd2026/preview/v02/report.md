# Preview v02: video 0.00–12.00 s

- 360 frames @ 30 fps, scale 0.5; render 2.5 s, total 18.1 s
- Audio: **NO — motion previews without sound mislead; add the mix (negative: vorschau-ohne-sound-design)**
- Seams checked: 0.033, 2.200, 4.467, 7.000 (auto: cuts + move starts)
- Cuts detected: none

Files: `sheet.jpg` (overview), `seam_01.jpg` (seam 0.033s ), `seam_02.jpg` (seam 2.200s ), `seam_03.jpg` (seam 4.467s ), `seam_04.jpg` (seam 7.000s ), `profile.png`, `preview.mp4`.

## Smooth check on the rendered pixels

| t (s) | kind | value | at seam | library negative | note |
|---|---|---|---|---|---|
| 0.133 | object-overshoot | 8.6 | yes | `landung-ohne-nachfedern` | object y move overshoots 8.6% (objects: 3-8 % is the library target; changes span only 28% of the frame) |
| 7.1 | object-overshoot | 1.9 | yes | `landung-ohne-nachfedern` | object scale move overshoots 1.9% (objects: 3-8 % is the library target; changes span only 24% of the frame) |

## Measured vs needs eyes

- **Measured:** speed per frame (global motion), visible change per frame, cuts, curve fit of camera-like moves, audio presence.
- **Not measured:** small objects moving inside a still frame are only seen as 'visible change', not as a speed curve; taste, readability and whether a still is an intended pause need a human look at the seam strips.
- Thresholds: still = p99.9 |diff| < 2/255 for > 0.2 s; jump = speed change > 60 % of the move's peak in one frame; end-snap = from > 25 % of peak to rest in one frame; camera overshoot > 1.5 %.
