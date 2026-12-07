# Run Product Anatomy Callout Ad on a local agent

Install with `npx skills add gmvdotdev/skills --skill product-anatomy-callout-ad` or copy the `product-anatomy-callout-ad/` directory. Requires Node.js 20+ and a local Playwright runtime for PNG/WebP rendering.

| Host | Use |
| --- | --- |
| Claude Code | Open your project, reference `SKILL.md`, and run `node scripts/create.mjs` and `node scripts/render.mjs`. |
| Codex CLI | Select the installed skill or reference `SKILL.md`, supply `--media product=...`, and render locally. |
| Cursor | Open the skill directory in Agent mode and invoke the scripts in the workspace terminal. |
| Gemini CLI | Reference `SKILL.md` in your workspace and execute the scripts locally. |
| OpenClaw | Add the folder to your workspace skills path and invoke `scripts/create.mjs` and `scripts/render.mjs`. |

## Local asset workflow

- Supply any transparent PNG or WebP cutout via `--media product=/path/to/product.png`.
- All rendering executes locally in headless Chromium with offline route blocking.
