# Run AI Creator Reaction Hook Video in Your AI Agent

Install with `npx skills add gmvdotdev/skills --skill ai-creator-reaction-hook-video` or copy the `ai-creator-reaction-hook-video/` folder into your workspace. Requires Node.js 20+ and standard local video encoding tools on your machine.

| Host | How to Use |
| --- | --- |
| Claude Code | Open your workspace, attach your product photo, and ask Claude to run `scripts/create.mjs` with your preferred reaction archetype and API key or preview mode. |
| Cursor | Open the skill folder in Agent mode, describe your brand persona or pass `--sheet` to reuse an existing creator turnaround sheet, and run `node scripts/create.mjs`. |
| Codex CLI | Reference `SKILL.md`, pass `--product /path/to/product.png --archetype jaw-drop-discovery`, and set `GEMINI_API_KEY` (or `OPENAI_API_KEY` / `FAL_KEY`). |
| Antigravity | Drop your product photo into the workspace and let the agent generate the 6-panel turnaround sheet, 5s smartphone selfie reaction hook, and 10s stitched DTC ad. |
| Gemini CLI | Reference `SKILL.md` in your workspace and execute `scripts/create.mjs` locally. |
| OpenClaw | Add the skill folder to your workspace skills directory and run `scripts/create.mjs` across multiple products reusing the same `--sheet character-sheet.png`. |

## Quick Tips

- Set `GEMINI_API_KEY` to run all three stages (`gemini-2.5-flash-image` for the 6-panel sheet + `veo-2.0-generate-001` for the 5s reaction hook and 5s product continuation) under a single Google Gemini key, or use `OPENAI_API_KEY`, `FAL_KEY`, `HEYGEN_API_KEY`, or a custom `openai-compatible` endpoint (`VIDEO_API_KEY` + `VIDEO_API_BASE_URL`).
- Reuse your generated creator across new SKUs at zero Stage 1 image cost with `--sheet ./out/character-sheet.png`.
- Pass `--dry-run` first to inspect the storyboard, prompt pack, `.srt` captions, cost receipt schema, and built-in sample assets at `$0` API cost.
