# Run Flash-Sale & Price-Drop Motion Video in your agent

Open the skill folder in Codex CLI, Claude Code, Cursor, Gemini CLI, or another agent that can run local shell commands. Ask it to run `node scripts/create.mjs --help`, then give it your product photo or video and the exact offer text.

Install Node.js 20 or later, FFmpeg with H.264 and WebP support, and Chromium through Node or Python Playwright before rendering. With the tools installed, `--offline-sample`, `--clip`, and `--dry-run` work without a video provider. Start with `--dry-run --no-sample` to check the prompts and offer cards alone.
