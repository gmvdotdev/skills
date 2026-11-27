# Run Catalog SEO & Rich Snippets Audit on a local agent

Install with `npx skills add gmvdotdev/skills --skill catalog-seo-rich-snippets-audit` or copy the entire `catalog-seo-rich-snippets-audit/` directory. Use Node.js 20 or newer. Host discovery and terminal permissions depend on the host and workspace configuration.

| Host | Use |
| --- | --- |
| Claude Code | Open the project and discover the installed skill, or open this folder and reference its `SKILL.md`. Run the command in its shell tool. |
| Codex CLI | Open the workspace, select the installed skill or reference `SKILL.md`, then run the command through the local shell. |
| Cursor | Open the Skill folder or installed Skill in Agent mode and run the shell command in the workspace terminal. |
| Gemini CLI | Reference `SKILL.md` in the workspace and run the command through the local shell. |
| OpenClaw | Add the full folder to the workspace skills path and invoke the local executable through the configured shell. |

## Connected data without a CSV upload

In Claude Code, Codex CLI, Cursor or Gemini CLI, check for an installed Shopify plugin, connector or MCP already authenticated for the intended store. Use the relevant connected payment, marketing or helpdesk tools when the Skill needs their data. Verify that the connection exposes read access to the required store records. A documentation tool alone cannot supply live store data.

Use read-only calls for the requested records and follow pagination for lists. Reuse the host’s authentication. Never request or hard-code API keys, access tokens or passwords. If a connection lacks a required field, use verified supplemental values or a local export for the gap. Keep missing values explicit where the input contract allows them.

Write the normalized input to a private local temporary directory and give the runner a fresh local output directory. The agent prepares the file without asking the merchant to export or upload a CSV. Store changes, imports, publication and sending are outside this workflow.

## Local files

Use a local export or the bundled sample when the required connection is unavailable. Normalize exports from Amazon, Etsy, TikTok Shop or WooCommerce using the Skill’s input contract. Open the generated HTML in a browser. The suite evaluation covers the local Node.js CLI. Host-specific invocation remains untested.

Sidekick uses the linked Prompt Edition directly in the Shopify admin.
