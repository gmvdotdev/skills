# Run ASMR Sensory Unboxing Video in Your AI Agent

Install with `npx skills add gmvdotdev/skills --skill asmr-sensory-unboxing-video` or copy the `asmr-sensory-unboxing-video/` folder into your workspace. Requires Node.js 20+ and local video encoding tools on your machine.

| Host | How to Use |
| --- | --- |
| Claude Code | Open your workspace, attach your product photo, and ask Claude to run `scripts/create.mjs` with your video API key or in preview mode. |
| Cursor | Open the skill folder in Agent mode, share your product photo and formula details, and run `node scripts/create.mjs`. |
| Codex CLI | Reference `SKILL.md`, pass `--reference /path/to/product.png`, and set `LAOZHANG_API_KEY`, `GEMINI_API_KEY`, or `FAL_KEY`. |
| Antigravity | Drop your product image in the workspace and let the agent compile the storyboard and render your vertical MP4. |
| Gemini CLI | Reference `SKILL.md` in your workspace and execute `scripts/create.mjs` locally. |
| OpenClaw | Add the skill folder to your workspace skills directory and run `scripts/create.mjs` on your skincare or lifestyle SKUs. |

## Quick Tips

- Set `LAOZHANG_API_KEY` to use `gemini-omni-1.2-flash` by default, or pass `--model dreamina-seedance-2-5-260628`.
- Pass `--dry-run` first to inspect your storyboard, prompt pack, `.srt` captions, and sample preview at zero API cost.
