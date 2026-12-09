# Run Clinical Ingredient & 3-Reasons-Why Ad on a local agent

Install with `npx skills add gmvdotdev/skills --skill clinical-ingredient-carousel-ad` or copy the entire `clinical-ingredient-carousel-ad/` directory. Requires Node.js 20+ and a local headless Chromium runtime for crisp 2x PNG and WebP export.

| Host | Use |
| --- | --- |
| Claude Code | Open your project, reference `SKILL.md`, and run `node scripts/create.mjs` followed by `node scripts/render.mjs`. |
| Codex CLI | Select the installed skill or reference `SKILL.md`, pass your transparent product photo via `--media product=...`, and render locally. |
| Cursor | Open the skill folder in Agent mode and invoke the scripts in the workspace terminal. |
| Gemini CLI | Reference `SKILL.md` in your workspace and execute the Node scripts locally. |
| OpenClaw | Add the folder to your workspace skills directory and run `scripts/create.mjs` and `scripts/render.mjs`. |

## Fast SKU & angle testing workflow

- Pass any transparent product PNG via `--media product=/path/to/product.png`.
- Match your store's palette with `--accent "#RRGGBB"` and choose from `clinical-white`, `warm-editorial`, `bold-dtc`, `obsidian-luxury`, or `amazon-clean`.
- Export `1:1`, `4:5`, and `9:16` placements simultaneously at zero image-generation API cost.
