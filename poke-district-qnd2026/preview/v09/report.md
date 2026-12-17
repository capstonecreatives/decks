# Preview v09: video 0.00–15.00 s

- 450 frames @ 30 fps, scale 0.5; render 3.5 s, total 19.4 s
- Audio: **NO — motion previews without sound mislead; add the mix (negative: vorschau-ohne-sound-design)**
- Seams checked: 0.033, 0.433, 0.467, 1.867, 1.967, 3.000, 3.067, 3.467, 5.267, 5.933, 6.000, 6.100, 8.700, 11.133 (auto: cuts + move starts)
- Cuts detected: 0.433

Files: `sheet.jpg` (overview), `seam_01.jpg` (seam 0.033s ), `seam_02.jpg` (seam 0.433s ), `seam_03.jpg` (seam 0.467s ), `seam_04.jpg` (seam 1.867s ), `seam_05.jpg` (seam 1.967s ), `seam_06.jpg` (seam 3.000s ), `seam_07.jpg` (seam 3.067s ), `seam_08.jpg` (seam 3.467s ), `seam_09.jpg` (seam 5.267s ), `seam_10.jpg` (seam 5.933s ), `seam_11.jpg` (seam 6.000s ), `seam_12.jpg` (seam 6.100s ), `seam_13.jpg` (seam 8.700s ), `seam_14.jpg` (seam 11.133s ), `profile.png`, `preview.mp4`.

## Smooth check on the rendered pixels

| t (s) | kind | value | at seam | library negative | note |
|---|---|---|---|---|---|
| 0.933 | camera-overshoot | 6.6 |  | `landung-ohne-nachfedern` | whole-frame y move overshoots 6.6% (camera never overshoots; changes span 60% of the frame) |

## Measured vs needs eyes

- **Measured:** speed per frame (global motion), visible change per frame, cuts, curve fit of camera-like moves, audio presence.
- **Not measured:** small objects moving inside a still frame are only seen as 'visible change', not as a speed curve; taste, readability and whether a still is an intended pause need a human look at the seam strips.
- Thresholds: still = p99.9 |diff| < 2/255 for > 0.2 s; jump = speed change > 60 % of the move's peak in one frame; end-snap = from > 25 % of peak to rest in one frame; camera overshoot > 1.5 %.
