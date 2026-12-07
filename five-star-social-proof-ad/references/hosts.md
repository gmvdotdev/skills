# Run Five-Star Social Proof Ad on a local agent

Install with `npx skills add gmvdotdev/skills --skill five-star-social-proof-ad` or copy the `five-star-social-proof-ad/` directory. Requires Node.js 20+ and a local Playwright runtime for PNG/WebP rendering.

| Host | Use |
| --- | --- |
| Claude Code | Open your project, reference `SKILL.md`, and run `node scripts/create.mjs` and `node scripts/render.mjs`. |
| Codex CLI | Select the installed skill or reference `SKILL.md`, supply `--media product=...`, and render locally. |
| Cursor | Open the skill directory in Agent mode and run the build and render scripts in the terminal. |
| Gemini CLI | Reference `SKILL.md` in your workspace and execute the scripts locally. |
| OpenClaw | Add the folder to your workspace skills directory and run `scripts/create.mjs` and `scripts/render.mjs`. |

## Local asset workflow

- Pass any transparent product PNG cutout via `--media product=/path/to/product.png`.
- Rendering runs locally in headless Chromium with offline route blocking.
