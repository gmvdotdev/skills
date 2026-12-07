# Brutalist Concrete Studio Shot — Photography & Visual System

## 1. Camera & Lens Geometry

- **Focal length**: 85mm architectural tabletop macro lens (parallel vertical glass walls with zero perspective keystone distortion).
- **Aperture & Depth of Field**: `f/4.0` — razor-sharp across the matte cap, cotton-paper label grain, crystal corners, and beveled concrete plinth edge; restrained architectural softening across the rear plaster concrete wall.
- **Camera angle**: Eye-level with `+5°` downward pitch so the geometric corner of the brutalist plinth anchors the lower third while the bottle stands monumentally centered.
- **Subject scale**: Hero bottle occupies `52%–64%` of vertical frame height, standing flush on the monolithic plinth plane with clean architectural negative space around it for `1:1`, `4:5`, and `16:10` covers.

## 2. Lighting Architecture (5200K Crisp Gallery Daylight)

| Light Source | Position | Color Temp | Quality & Purpose |
| --- | --- | --- | --- |
| Architectural Window Key | Upper-left, 10 o'clock azimuth, 36° elevation | `5200K` crisp gallery daylight | Hard-edged sunlight passing through steel window mullions, carving bold diagonal shadow geometry across the rear concrete wall |
| Cool Neutral Fill | Front-left soft white flag (`-1.8 EV`) | `5500K` clean daylight fill | Retains subtle sheen along matte-black caps and keeps textured cotton-paper labels bright and color-true |
| Warm Amber Caustics | Refracted through translucent glass & liquid | `3400K` liquid-gold glow | Projects luminous amber light ribbons inside the bottle's right-hand shadow on the cool gray concrete top |
| Edge Separation | Subtle cool wall highlight behind dark cap | `5600K` soft daylight spill | Keeps dark matte caps and silhouettes crisp against the cool concrete background |

## 3. Surface & Material Palette

- **Primary Plinth**: Raw cast architectural concrete (`#C5C8CB` lit face → `#8A8F94` shadow bevel) featuring authentic micro air-bubble pitting, fine aggregate pores, and a sharp chamfered 90-degree architectural corner.
- **Gallery Backdrop Wall**: Matte cool-gray troweled concrete plaster (`#B4BBC2` sunlit zones → `#59616A` window-mullion shadows).
- **Warm Accent Contrast**: Cool mineral concrete amplifies warm golden-amber liquids, ivory cotton labels, brass caps, and ceramic finishes.

## 4. Label Fidelity Lock Rules

When calling Gemini, OpenAI, or FAL image APIs with `--reference`:
1. Preserve 100% of the exact bottle shape, cap geometry, glass base thickness, liquid hue, and front label text verbatim.
2. Keep diagonal window-mullion shadow bars exclusively on the rear wall and outer concrete slab—never cast a hard shadow bar across the front brand name.
3. Preserve authentic material contrast: crisp matte paper label, smooth glass speculars, and tactile porous concrete beneath.

## 5. Canonical Generation Prompt Blueprint

- **Positive Prompt**:
  > Architectural quiet-luxury still-life product photograph in the aesthetic of Aesop, Le Labo, and Byredo flagship campaigns, featuring the exact product from the reference image standing upright on the crisp beveled corner of a monolithic raw cast-concrete gallery plinth with authentic micro air-bubble pitting and fine aggregate texture. Crisp 5200K directional daylight enters from an architectural steel-framed window at the upper left (36 degrees elevation), casting bold diagonal window-mullion shadow geometry across a matte cool-gray raw concrete backdrop wall behind the subject. Realistic dark cast shadow extends across the top of the concrete slab toward the right, illuminated inside by delicate shimmering warm amber glass light caustics refracted through the bottle. Shot on 85mm f/4 commercial architectural macro lens, eye-level slight +5 degree downward pitch, crisp vertical bottle geometry, zero clutter, preserve 100% of original bottle silhouette, cap finish, liquid tone, textured paper label, and front label typography verbatim.
- **Negative Prompt**:
  > distorted typography, misspelled brand name, altered bottle proportions, warped cap, floating product, dark shadow bar across front label, busy props, plants, hands, watermark, glossy CGI plastic, warm yellow color cast on concrete wall.
