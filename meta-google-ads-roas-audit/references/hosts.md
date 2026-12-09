# Run Meta & Google Ads ROAS Audit on a local agent

Install with `npx skills add gmvdotdev/skills --skill meta-google-ads-roas-audit` or copy the entire `meta-google-ads-roas-audit/` directory. Requires Node.js 20 or newer. Host discovery and terminal permissions depend on your local workspace configuration.

| Host | Use |
| --- | --- |
| Claude Code | Open your project and select the installed skill, or open this folder and reference `SKILL.md`. Run the audit command in its shell tool. |
| Codex CLI | Open the workspace, select the installed skill or reference `SKILL.md`, then run the audit command locally. |
| Cursor | Open the skill folder or installed skill in Agent mode and run the command in the workspace terminal. |
| Gemini CLI | Reference `SKILL.md` in the workspace and run the command through the local shell. |
| OpenClaw | Add the folder to your workspace skills path and invoke `scripts/run.mjs` locally. |

## Connected ad & store data without manual CSV upload

If your workspace already has read-only connectors for Meta Ads, Google Ads, TikTok Ads, or Shopify Analytics, fetch campaign-level or ad-level spend, impressions, reach, clicks, purchases, purchase conversion value, and frequency for the same date window.

Map the records to [the input contract](csv-formats.md) and write a temporary CSV file inside a private local folder. Reuse your host's existing authentication and never store or share API tokens in skill files.

## Local CSV exports

Export CSV files directly from Meta Ads Manager, Google Ads, or TikTok Ads Manager and pass the combined or single-channel file to `scripts/run.mjs`. Open `dashboard.html` in any browser to inspect or print the executive report, and load `budget-reallocation.csv` into Excel or Google Sheets for team sign-off.

Shopify merchants can also run the linked [Shopify Sidekick Prompt Edition](sidekick-prompt.md) directly inside Shopify Admin.
