# Run Before & After UGC Split Video in Your AI Agent

Install with `npx skills add gmvdotdev/skills --skill before-after-ugc-split-video` or copy the `before-after-ugc-split-video/` folder into your workspace. Requires Node.js 20+ and local video encoding tools on your machine.

| Host | How to Use |
| --- | --- |
| Claude Code | Open your workspace, attach your product photo, and ask Claude to run `scripts/create.mjs` with your video API key or in preview mode. |
| Cursor | Open the skill folder in Agent mode, share your product photo and before/after hook, and run `node scripts/create.mjs`. |
| Codex CLI | Reference `SKILL.md`, pass `--reference /path/to/product.png`, and set `LAOZHANG_API_KEY`, `GEMINI_API_KEY`, or `FAL_KEY`. |
| Antigravity | Drop your product image in the workspace and let the agent compile the 4-beat storyboard and render your vertical MP4. |
| Gemini CLI | Reference `SKILL.md` in your workspace and execute `scripts/create.mjs` locally. |
| OpenClaw | Add the skill folder to your workspace skills directory and run `scripts/create.mjs` on your product catalog. |

## Quick Tips

- Set `LAOZHANG_API_KEY` to use `gemini-omni-1.2-flash` by default, or pass `--model dreamina-seedance-2-5-260628`.
- Pass `--dry-run` first to inspect your storyboard, prompt pack, `.srt` captions, and built-in sample preview at zero API cost.
