# LedView v1.7 Scene Export Report (Camera Solver v2)

| Scene | Camera Confidence | Reprojection Error | Worst-Corner Residual | Recovered Aspect | Buildable Aspect | Focal (35 mm eq.) | Lens Source | Scale Source | Buildable Size | Resolution | Cabinets | Power (Max) | Weight | Ports | Warnings |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `auditorium-stage` | high | 1.66 px | TR: 1.95 px | 2.91:1 | 3.00:1 | 26.0 mm | assumed | Scale: not set | 7500 × 2500 mm | 3000 × 1000 px | 75 (15×5) | 12.75 kW | 618.8 kg | 5 | None |
| `brown-facade-convex` | high | 5.51 px | BL: 7.76 px | 2.61:1 | 2.67:1 | 26.0 mm | assumed | Scale: not set | 7680 × 2880 mm | 1920 × 720 px | 24 (8×3) | 13.20 kW | 792.0 kg | 3 | None |
| `brown-facade-flat` | high | 5.51 px | BL: 7.76 px | 2.61:1 | 2.67:1 | 26.0 mm | assumed | Scale: not set | 7680 × 2880 mm | 1920 × 720 px | 24 (8×3) | 13.20 kW | 792.0 kg | 3 | None |
| `feroze-storefront` | high | 4.61 px | TR: 5.42 px | 3.97:1 | 4.00:1 | 36.4 mm | estimated | Scale: not set | 7680 × 1920 mm | 1920 × 480 px | 16 (8×2) | 8.80 kW | 528.0 kg | 2 | Outdoor High-Brite 960 (P4) (5,500 nits) is below the recommended 6,000–8,000 nits for Direct Sun. Screen will wash out. |
| `ksfe-corner` | medium | 2.55 px (spine 1.91 px, 90.6°) | TL: 2.89 px | 5.26:1 | 3.00:1 | 32.6 mm | from vanishing lines | Scale: not set | 8640 × 2880 mm | 1440 × 480 px | 27 (9×3) | 16.20 kW | 950.4 kg | 2 | None |
| `window-opening` | high | 0.95 px | TL: 1.06 px | 4.01:1 | 4.00:1 | 26.0 mm | assumed | Scale: not set | 8000 × 2000 mm | 2048 × 512 px | 32 (8×4) | 4.80 kW | 211.2 kg | 2 | Transparent Glass 1000×500 (P3.91) (4,500 nits) is below the recommended 6,000–8,000 nits for Direct Sun. Screen will wash out.; Outdoor environment selected with IP40 rated product. Minimum IP65 weatherproofing is required outdoors. |

## Notes
- `ksfe-corner` (`medium` confidence, 2.55 px RMS / 1.91 px shared spine): Adding an explicit measurement from `measurements.json` + slightly tighter mullion clicks reaches `high`; camera angle solves cleanly at 90.6° using `vanishing_lines` (32.6 mm eq.).
- `window-opening`: Intentional daylight-honesty warning (`Transparent P3.91`, 4,500 nits / IP40 in `direct_sun` backlit opening).
- `feroze-storefront`: Intentional washout warning preserved (`Outdoor High-Brite P4`, 5,500 nits in `direct_sun` exposure).
- `bench-interior` and `monarch-glass` remain deferred per spec.