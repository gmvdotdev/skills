# Run Shopify Storefront Motion Kit on a local agent

Install with `npx skills add gmvdotdev/skills --skill shopify-storefront-motion-kit` or copy the entire `shopify-storefront-motion-kit/` directory. Requires Node.js 20 or newer. Host discovery and terminal permissions depend on the host and workspace configuration.

| Host | Use |
| --- | --- |
| Claude Code | Open your project and select the installed skill, or open this folder and reference `SKILL.md`. Run `scripts/run.mjs` in the local shell tool. |
| Codex CLI | Open the workspace, select the installed skill or reference `SKILL.md`, then run the generator through the local shell. |
| Cursor | Open the skill folder or installed skill in Agent mode and run the generator command in the workspace terminal. |
| Gemini CLI | Reference `SKILL.md` in the workspace and run the command through the local shell. |
| OpenClaw | Add the folder to your workspace skills path and invoke `scripts/run.mjs` locally through the configured shell. |

## Connected store settings without manual JSON editing

In Claude Code, Codex CLI, Cursor, or Gemini CLI, check for an authenticated read-only Shopify plugin, connector, or MCP already connected to the target store. Read brand theme colors, market currency, country code, free-shipping threshold, featured products, and shipping or warranty promises using read-only calls only.

Reuse the host’s existing authentication—never ask for or embed API keys, access tokens, or passwords in skill files. Write the mapped JSON configuration to a private local temporary directory and pass a fresh output folder to `scripts/run.mjs`. Live theme edits and publishing stay outside this workflow.

## Local files and theme CSS audits

When no store connector is active, start from `assets/sample-storefront-motion.json` or customize a local copy with your store’s colors, threshold, products, and trust badges. Pass `--audit-css /path/to/your-theme.css` to inspect existing theme animations for layout-shift hazards and missing reduced-motion fallbacks. Open `preview.html` in a browser to inspect desktop and mobile behavior before adding `gmv-storefront-motion.liquid` to a draft theme.

Shopify merchants can also run the linked [Shopify Sidekick Prompt Edition](sidekick-prompt.md) directly inside Shopify Admin.
