# Run Amazon A+ Comparison Kit on a local agent

Install with `npx skills add gmvdotdev/skills --skill amazon-aplus-comparison-kit` or copy the `amazon-aplus-comparison-kit/` directory. Requires Node.js 20+ and a local Playwright runtime for PNG/WebP rendering.

| Host | Use |
| --- | --- |
| Claude Code | Open your project, reference `SKILL.md`, and run `node scripts/create.mjs` and `node scripts/render.mjs`. |
| Codex CLI | Select the installed skill or reference `SKILL.md`, pass your product PNG via `--media product=...`, and render locally. |
| Cursor | Open the skill directory in Agent mode and run the build and render commands in the workspace terminal. |
| Gemini CLI | Reference `SKILL.md` in your workspace and execute the Node scripts locally. |
| OpenClaw | Add the folder to your workspace skills directory and run `scripts/create.mjs` and `scripts/render.mjs`. |

## Local asset workflow

- Pass your transparent product PNG via `--media product=/path/to/product.png`.
- Exports exact `970×600` (Standard A+) and `1464×600` (Premium A+) modules offline.
