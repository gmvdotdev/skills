# Clean Packshot Shadow Kit — Studio & Compliance Specification

## 1. Marketplace Compliance Rules

| Requirement | Amazon Main Image Spec | Shopify / Google Shopping Spec | Kit Implementation |
| --- | --- | --- | --- |
| Background color | Pure white `RGB(255, 255, 255)` (`#FFFFFF`) | `#FFFFFF` or neutral seamless sweep | Edge-to-edge `#FFFFFF` canvas verified to all 4 borders |
| Product frame occupancy | ≥ 85% of longest dimension | 80%–85% optically centered | Default `--fill 85` centers subject with ~7.5% top/bottom margin |
| Zoom resolution | ≥ 1600 px (2000×2000 px recommended) | ≥ 1080 px (`1:1` & `4:5`) | Outputs `2000×2000` master + `1080×1350` (`4:5`) portrait |
| Overlays / badges | Strictly prohibited on main image | Prohibited on primary catalog image | Zero text, icons, borders, or badges on export canvases |
| Label fidelity | Exact physical product representation | Exact physical product representation | Native PNG compositing; 0% generative alteration |

## 2. Three-Layer Physical Contact Shadow Model

Floating cutouts immediately signal amateur listing photography. This kit constructs a physically plausible overhead softbox shadow stack beneath the product base while guaranteeing full falloff to `#FFFFFF` well inside the frame edges:

1. **Layer 1 · Ambient Occlusion (AO) Contact Slit**
   - Directly kisses the lowest tangent of the product footprint.
   - Tight vertical profile (`1.9%` height), crisp blur (`4px`), high core density (`rgba(15, 19, 28, 0.54)`).
   - Eliminates the "hovering sticker" gap.

2. **Layer 2 · Near-Field Directional Umbra**
   - Simulates a diffused overhead-left (`10 o'clock`, 55° elevation) studio softbox casting a short grounded shadow slightly down-right (`+1.2%` X offset).
   - Medium feather (`15px` blur), balanced opacity (`rgba(18, 24, 34, 0.25)`).

3. **Layer 3 · Cyclorama Floor Bounce Penumbra**
   - Soft ambient floor falloff (`38px` blur, `rgba(22, 28, 40, 0.11)`), fading to `0%` opacity well within the central 58% width so every perimeter pixel stays pure `#FFFFFF`.

## 3. Optical Grounding & Edge Hygiene

- **No clipping**: The `[data-guard-box="media-product"]` stage remains strictly within canvas bounds (`0px` out-of-canvas clipping).
- **Subtle studio polish**: Optional gentle micro-contrast (`contrast(1.035) saturate(1.03)`) lifts matte plastics and brushed metals without shifting brand hex colors.
- **Before vs After Baseline**: `before.html` renders the raw cutout on an uncalibrated cool-gray studio sheet (`#E7EAEE`) with zero contact shadow and slightly undersized framing, making QA verification unmistakable.
