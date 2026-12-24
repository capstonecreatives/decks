# Preview v12: video 0.00–15.00 s

- 450 frames @ 30 fps, scale 0.5; render 3.2 s, total 20.9 s
- Audio: **NO — motion previews without sound mislead; add the mix (negative: vorschau-ohne-sound-design)**
- Seams checked: 0.033, 0.433, 0.467, 2.033, 2.100, 3.000, 4.233, 4.333, 8.700, 10.033, 11.100 (auto: cuts + move starts)
- Cuts detected: 0.433

Files: `sheet.jpg` (overview), `seam_01.jpg` (seam 0.033s ), `seam_02.jpg` (seam 0.433s ), `seam_03.jpg` (seam 0.467s ), `seam_04.jpg` (seam 2.033s ), `seam_05.jpg` (seam 2.100s ), `seam_06.jpg` (seam 3.000s ), `seam_07.jpg` (seam 4.233s ), `seam_08.jpg` (seam 4.333s ), `seam_09.jpg` (seam 8.700s ), `seam_10.jpg` (seam 10.033s ), `seam_11.jpg` (seam 11.100s ), `profile.png`, `preview.mp4`.

## Smooth check on the rendered pixels

| t (s) | kind | value | at seam | library negative | note |
|---|---|---|---|---|---|
| 0.933 | object-overshoot | 15.2 |  | `landung-ohne-nachfedern` | object y move overshoots 15.2% (objects: 3-8 % is the library target; changes span only 35% of the frame) |
| 9.133 | velocity-jump | 0.7 |  | `geschwindigkeitssprung-an-rampen-naht` | speed changes by 70% of peak between two frames (11.4 -> 3.4 px/f) |

## Measured vs needs eyes

- **Measured:** speed per frame (global motion), visible change per frame, cuts, curve fit of camera-like moves, audio presence.
- **Not measured:** small objects moving inside a still frame are only seen as 'visible change', not as a speed curve; taste, readability and whether a still is an intended pause need a human look at the seam strips.
- Thresholds: still = p99.9 |diff| < 2/255 for > 0.2 s; jump = speed change > 60 % of the move's peak in one frame; end-snap = from > 25 % of peak to rest in one frame; camera overshoot > 1.5 %.
