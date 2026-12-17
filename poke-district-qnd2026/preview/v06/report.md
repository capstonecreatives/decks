# Preview v06: video 0.00–12.00 s

- 360 frames @ 30 fps, scale 0.5; render 2.9 s, total 18.8 s
- Audio: **NO — motion previews without sound mislead; add the mix (negative: vorschau-ohne-sound-design)**
- Seams checked: 0.033, 0.433, 0.467, 2.033, 2.933, 3.000, 5.333, 5.400, 5.500, 7.267, 8.600, 9.500 (auto: cuts + move starts)
- Cuts detected: 0.433

Files: `sheet.jpg` (overview), `seam_01.jpg` (seam 0.033s ), `seam_02.jpg` (seam 0.433s ), `seam_03.jpg` (seam 0.467s ), `seam_04.jpg` (seam 2.033s ), `seam_05.jpg` (seam 2.933s ), `seam_06.jpg` (seam 3.000s ), `seam_07.jpg` (seam 5.333s ), `seam_08.jpg` (seam 5.400s ), `seam_09.jpg` (seam 5.500s ), `seam_10.jpg` (seam 7.267s ), `seam_11.jpg` (seam 8.600s ), `seam_12.jpg` (seam 9.500s ), `profile.png`, `preview.mp4`.

## Smooth check on the rendered pixels

| t (s) | kind | value | at seam | library negative | note |
|---|---|---|---|---|---|
| 0.933 | camera-overshoot | 11.3 |  | `landung-ohne-nachfedern` | whole-frame y move overshoots 11.3% (camera never overshoots; changes span 59% of the frame) |

## Measured vs needs eyes

- **Measured:** speed per frame (global motion), visible change per frame, cuts, curve fit of camera-like moves, audio presence.
- **Not measured:** small objects moving inside a still frame are only seen as 'visible change', not as a speed curve; taste, readability and whether a still is an intended pause need a human look at the seam strips.
- Thresholds: still = p99.9 |diff| < 2/255 for > 0.2 s; jump = speed change > 60 % of the move's peak in one frame; end-snap = from > 25 % of peak to rest in one frame; camera overshoot > 1.5 %.
