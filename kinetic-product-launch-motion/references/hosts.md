# Run Kinetic Product Launch Motion Video in Your AI Agent

Install with `npx skills add gmvdotdev/skills --skill kinetic-product-launch-motion` or copy the `kinetic-product-launch-motion/` folder into your workspace. Requires Node.js 20+ and local media encoding tools on your machine.

| Host | How to Use |
| --- | --- |
| Claude Code | Open your workspace, attach your product photo (or raw studio clip), and ask Claude to run `scripts/create.mjs` with your custom specs and pricing. |
| Cursor | Open the skill folder in Agent mode, customize your `--set` launch metrics and price offer, and run `node scripts/create.mjs`. |
| Codex CLI | Reference `SKILL.md`, pass `--reference /path/to/product.png` or `--clip /path/to/raw.mp4`, and set `GEMINI_API_KEY`, `OPENAI_API_KEY`, or `FAL_KEY` for live generation. |
| Antigravity | Drop your product photo or filmed studio clip in the workspace and let the agent render beat-synced kinetic typography overlays onto your 10-second vertical launch MP4. |
| Gemini CLI | Reference `SKILL.md` in your workspace and execute `scripts/create.mjs` locally. |
| OpenClaw | Add the skill folder to your workspace skills directory and batch-render zero-typo kinetic product launch videos across your SKU catalog. |

## Quick Tips

- **Mode A (Live Video + Overlays)**: Set `GEMINI_API_KEY` (`--provider gemini-veo`), `OPENAI_API_KEY` (`--provider openai-sora`), `FAL_KEY` (`--provider fal-kling`), `HEYGEN_API_KEY`, or a custom OpenAI-compatible endpoint (`VIDEO_API_KEY` + `VIDEO_API_BASE_URL`).
- **Mode B ($0 Offline Compositing)**: Pass `--clip /path/to/your-raw-video.mp4` with custom `--set` copy to burn razor-sharp beat-synced kinetic overlays onto your own studio footage with zero API spend.
- **Zero-Cost Preview**: Run `--dry-run` or `--offline-sample` first to inspect all 4 custom transparent kinetic PNG overlays, synced `.srt` captions, and bundled sample preview before spending a cent.
