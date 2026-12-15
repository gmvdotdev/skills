# Local setup

Use Node.js 20 or later and Chrome or Chromium. The renderer uses a local Playwright installation for Node.js or Python 3. Install these tools before going offline. The renderer can use cwebp, a local FFmpeg build with WebP support or the browser’s own encoder.

Open the skill folder in Codex, Claude Code, Cursor, Gemini CLI or OpenClaw. Give the agent the photo path and your three milestones, or follow the command in [the guide](../SKILL.md). Keep the scripts and references together.

In the full repository, run `node scripts/create.mjs --out ./out/nord` from this folder to try the shared NORD photo. When using a standalone copy, supply your own photo with `--product`. The equivalent form is `--media product=./photo.png`.

To export an existing set of previews again, run `node scripts/render.mjs --dir ./out/nord` with your output folder. The export uses local fonts, blocks web requests and writes images in the folder’s `renders` directory.
