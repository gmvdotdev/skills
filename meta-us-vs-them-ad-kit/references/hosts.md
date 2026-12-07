# Run Meta Us vs Them Ad Kit on a local agent

Install with `npx skills add gmvdotdev/skills --skill meta-us-vs-them-ad-kit` or copy the full `meta-us-vs-them-ad-kit/` directory. Requires Node.js 20+ and a local Playwright runtime (`playwright` in Node or Python) for PNG/WebP rendering.

| Host | Use |
| --- | --- |
| Claude Code | Open your project, reference `SKILL.md`, and run `node scripts/create.mjs` followed by `node scripts/render.mjs` in the local shell. |
| Codex CLI | Select the installed skill or reference `SKILL.md`, pass your product PNG via `--media product=...`, and render locally. |
| Cursor | Open the skill folder in Agent mode and run the build and render commands in the workspace terminal. |
| Gemini CLI | Reference `SKILL.md` in your workspace and execute the Node scripts locally to generate multi-ratio HTML, PNG, and WebP creatives. |
| OpenClaw | Add the folder to your workspace skills directory and invoke `scripts/create.mjs` and `scripts/render.mjs`. |

## Local asset workflow

- Pass any transparent PNG or WebP cutout with `--media product=/path/to/sku.png`.
- All assets are copied into `<out>/assets/user/` and rendered offline in headless Chromium.
- No remote image API keys, cloud uploads, or store mutations are performed.
