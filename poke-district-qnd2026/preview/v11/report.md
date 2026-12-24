# Preview v11: video 0.00–15.00 s

- 450 frames @ 30 fps, scale 0.5; render 2.7 s, total 16.5 s
- Audio: **NO — motion previews without sound mislead; add the mix (negative: vorschau-ohne-sound-design)**
- Seams checked: 0.033, 1.900, 2.000, 3.067, 8.700, 10.033, 10.100, 11.100 (auto: cuts + move starts)
- Cuts detected: none

Files: `sheet.jpg` (overview), `seam_01.jpg` (seam 0.033s ), `seam_02.jpg` (seam 1.900s ), `seam_03.jpg` (seam 2.000s ), `seam_04.jpg` (seam 3.067s ), `seam_05.jpg` (seam 8.700s ), `seam_06.jpg` (seam 10.033s ), `seam_07.jpg` (seam 10.100s ), `seam_08.jpg` (seam 11.100s ), `profile.png`, `preview.mp4`.

## Smooth check on the rendered pixels

| t (s) | kind | value | at seam | library negative | note |
|---|---|---|---|---|---|
| 1.1 | object-overshoot | 13.5 |  | `landung-ohne-nachfedern` | object y move overshoots 13.5% (objects: 3-8 % is the library target; changes span only 39% of the frame) |
| 1.167 | velocity-jump | 0.72 |  | `geschwindigkeitssprung-an-rampen-naht` | speed changes by 72% of peak between two frames (9.3 -> 47.8 px/f) |
| 1.233 | velocity-jump | 0.87 |  | `geschwindigkeitssprung-an-rampen-naht` | speed changes by 87% of peak between two frames (53.1 -> 7.0 px/f) |
| 8.0 | still | 0.333 |  | `stillstand-und-luecken-an-der-naht` | 10 frames (0.33 s) without visible change |
| 13.633 | still | 0.233 |  | `stillstand-und-luecken-an-der-naht` | 7 frames (0.23 s) without visible change |

## Measured vs needs eyes

- **Measured:** speed per frame (global motion), visible change per frame, cuts, curve fit of camera-like moves, audio presence.
- **Not measured:** small objects moving inside a still frame are only seen as 'visible change', not as a speed curve; taste, readability and whether a still is an intended pause need a human look at the seam strips.
- Thresholds: still = p99.9 |diff| < 2/255 for > 0.2 s; jump = speed change > 60 % of the move's peak in one frame; end-snap = from > 25 % of peak to rest in one frame; camera overshoot > 1.5 %.
