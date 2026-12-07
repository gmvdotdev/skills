# Marble Sunlight Studio Shot — Photography & Visual System

## 1. Camera & Lens Geometry

- **Focal length**: 85mm commercial tabletop macro lens (subtle compression, zero wide-angle vertical distortion).
- **Aperture & Depth of Field**: `f/4.0` — razor-sharp across the product front label, cap knurling, and foreground travertine lip; creamy progressive falloff across the rear limewash plaster wall and architectural shadow slats.
- **Camera angle**: Eye-level with `+6°` downward pitch so the travertine stone plane reads clearly beneath the bottle base while keeping vertical product walls parallel.
- **Subject scale**: Hero occupies `68%–74%` of vertical frame height, grounded cleanly on the central travertine surface (`y = 83%` baseline).

## 2. Lighting Architecture (3800K Golden Afternoon)

| Light Source | Position | Color Temp | Quality & Purpose |
| --- | --- | --- | --- |
| Primary Sun Key | Upper-left, 10 o'clock azimuth, 38° elevation | `3800K` warm golden sun | Hard-to-semi-hard directional sunlight through wooden venetian blinds casting crisp diagonal light bands and elongated shadows toward 4 o'clock |
| Gobo Modifiers | Architectural blind slats + soft botanical leaf silhouette | Neutral warm shadow (`#6E5840`) | Breaks up flat backdrop planes and adds editorial storytelling without crossing over the front brand wordmark |
| Warm Fill Bounce | Right-side matte ivory V-flat (`-1.5 EV`) | `4400K` soft warm fill | Lifts deep bottle shadows while preserving natural sculptural modeling |
| Amber Glass Caustics | Transmitted through translucent glass base | `3200K` honey-amber glow | Projects a luminous golden refraction pool inside the cast shadow on the honed marble surface |

## 3. Surface & Material Palette

- **Primary Countertop**: Honed Roman beige travertine (`#DFD2BE` / `#CFC0A8`) with horizontal sedimentary mineral veining, subtle open stone pores, and a softly beveled front edge catching warm specular sheen (`#FFF7E8`).
- **Architectural Prop**: Low stepped travertine riser slab offset subtly behind-left to create depth layering without competing with the silhouette.
- **Wall Backdrop**: Hand-troweled Mediterranean limewash plaster (`#EDE4D6` → `#D8C9B4`), matte and organic.

## 4. Label Fidelity Lock Rules (BYOK Critical)

When invoking Gemini, OpenAI, or FAL image APIs with `--reference`:
1. Preserve 100% of the exact product shape, cap/dropper silhouette, glass hue, and front label typography verbatim.
2. Never invent extra badges, watermarks, floating text, or altered brand spellings.
3. Keep venetian-blind shadow bars positioned cleanly behind and around the subject — never obscure the primary brand name or active ingredient callouts with dark shadow stripes.

## 5. Canonical BYOK Prompt Blueprint

- **Positive Prompt**:
  > High-end commercial tabletop product photograph of the exact product from the reference image standing upright on a honed Roman beige travertine marble countertop with subtle horizontal mineral veins and a low stepped limestone plinth behind it. Warm 3800K late-afternoon sunlight enters from the upper left at 38 degrees through architectural wooden venetian blinds, casting crisp diagonal sunbeams and soft louvered shadow bands across a matte warm cream limewash plaster wall and across the stone surface. Realistic directional cast shadow extending down-right with subtle warm honey-amber light caustics near the base. Shot on 85mm f/4 macro lens, eye-level slight downward pitch, ultra-clean studio optics, preserve 100% of the original product packaging, proportions, colors, and front label text with razor-sharp legibility.
- **Negative Prompt**:
  > distorted text, misspelled label, altered bottle shape, floating product, cartoon illustration, plastic CGI sheen, cluttered props, hands, watermark, harsh neon tint, overexposed highlights.
