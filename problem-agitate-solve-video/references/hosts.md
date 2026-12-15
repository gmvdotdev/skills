# Host setup

Use a terminal or a local coding agent with access to this folder. Run `node scripts/create.mjs --help` from the skill root.

- Use Node.js 20 or newer. Planning with `--dry-run --no-sample` needs only Node.
- For media output install FFmpeg with H.264 and AAC encoding, ffprobe and a WebP encoder such as cwebp. Keep the tools on the local path.
- For optional `--burn-captions` install the Node package `sharp` locally before running. The renderer writes four transparent caption PNGs. It uses local fonts and does not download assets.
- Set provider credentials in the calling environment only. The runner defaults to a dry run even when keys are set. A local clip or dry run always takes precedence over provider selection.
- Use the folder containing the original footage as a source and a fresh directory for output. Keep the entire skill folder together when copying it to another machine.
