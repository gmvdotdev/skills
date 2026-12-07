# Run Unhinged Review Viral Ad on a local agent

Install with `npx skills add gmvdotdev/skills --skill unhinged-review-viral-ad` or copy the entire `unhinged-review-viral-ad/` directory. Requires Node.js 20+ and a local headless Chromium runtime for crisp 2x PNG/WebP export.

| Host | Use |
| --- | --- |
| Claude Code | Open your project, reference `SKILL.md`, and run `node scripts/create.mjs` followed by `node scripts/render.mjs`. |
| Codex CLI | Select the installed skill or reference `SKILL.md`, pass your product cutout PNG via `--media product=...`, and render locally. |
| Cursor | Open the skill folder in Agent mode and invoke the scripts in the workspace terminal. |
| Gemini CLI | Reference `SKILL.md` in your workspace and execute the Node scripts locally. |
| OpenClaw | Add the folder to your workspace skills directory and run `scripts/create.mjs` and `scripts/render.mjs`. |

## Fast hook testing workflow

- Pass your transparent product PNG via `--media product=/path/to/product.png`.
- Test multiple plot-twist review quotes in seconds with `--set quote="..."` and export `1:1`, `4:5`, and `9:16` simultaneously.
