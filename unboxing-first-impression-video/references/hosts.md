# Local setup

Use a terminal or a coding assistant with permission to run local commands. Open the skill directory and use Node.js 20 or newer. Check that `ffmpeg` with H.264 and AAC support, `ffprobe` and `cwebp` are on your path for media export. A script-only preview needs just Node.js.

Try `node scripts/create.mjs --dry-run --no-sample --out ./plan` first. Open the storyboard and captions. Run `node scripts/create.mjs --offline-sample --out ./example` to check local video export. To review a filmed take, give your assistant the local path and ask it to use `--clip`.

Keep keys in your terminal environment. Never paste them into chat or the script. Select a provider explicitly when you want a paid generation.
