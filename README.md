# GMV Open Agent Skills

Wave 1 includes ten standalone MIT-licensed Skill packages in [gmvdotdev/skills](https://github.com/gmvdotdev/skills). Each folder bundles a Node.js executable, de-identified examples, input and host documentation, and an evaluation contract.

| Skill | Outputs | Shopify Sidekick |
| --- | --- | --- |
| [Sales & Profit Health Audit](sales-profit-health-audit/SKILL.md) | Weekly sales and margin dashboard, SKU exceptions and JSON | Prompt Edition |
| [Inventory ABC Reorder Planner](inventory-abc-reorder-planner/SKILL.md) | ABC dashboard, stockout watchlist and reorder CSV | Prompt Edition |
| [PDP Bundle Cross-sell Builder](pdp-bundle-cross-sell-builder/SKILL.md) | Shopify Liquid section, bundle prices and interactive product preview | Prompt Edition |
| [Checkout Trust & Urgency Kit](checkout-trust-urgency-kit/SKILL.md) | Shopify cart/PDP section, dispatch clock and shipping progress preview | Prompt Edition |
| [Abandoned Cart Lifecycle Kit](abandoned-cart-lifecycle-kit/SKILL.md) | Three-step flow blueprint and Shopify Messaging/Klaviyo email templates | Prompt Edition |
| [VIP Win-back RFM Campaign](vip-winback-rfm-campaign/SKILL.md) | RFM scores, consent-filtered audience files and email templates | Prompt Edition |
| [Catalog SEO & Rich Snippets Audit](catalog-seo-rich-snippets-audit/SKILL.md) | Eight-check report, fix queue and Product JSON-LD | Prompt Edition |
| [Google & Meta Shopping Feed QA](google-meta-shopping-feed-qa/SKILL.md) | Feed validation, Google/Meta TSV drafts and hold queue | Local Agent only |
| [WISMO & Returns Support Playbook](wismo-returns-support-playbook/SKILL.md) | Root-cause report and Gorgias/Zendesk macro payloads | Prompt Edition |
| [Chargeback & Fraud Evidence Kit](chargeback-fraud-evidence-kit/SKILL.md) | Reason-specific checklist and printable evidence dossier | Local Agent only |

## Full Agent Skill

Use the Full Agent Skill with Claude Code, Codex CLI, Cursor, Gemini CLI or OpenClaw. Install Node.js 20 or newer, then use the installer or copy the complete Skill directory to the host’s discovery folder. See each Skill’s `references/hosts.md` for host setup.

```sh
npx skills add gmvdotdev/skills --skill sales-profit-health-audit
```

### Path 1 · Connected plugin or MCP

In Claude Code, Codex CLI, Cursor or Gemini CLI, start with an already authenticated Shopify plugin, connector or MCP that can read the intended store’s records. Use connected Stripe, Klaviyo, Gorgias or Zendesk tools as needed. Make only read-only calls and reuse the host’s authentication. Never request or hard-code API keys, access tokens or passwords.

The agent maps the live records to the Skill’s input contract, writes a private local temporary CSV or JSON, then passes its path to `node scripts/run.mjs --input <temp-file> --out ./out` from the Skill directory. The merchant can skip manual export and upload. If a connector lacks a required field, supplement that gap with verified data.

### Path 2 · Local export or sample

If a suitable connection is unavailable, or for Amazon, Etsy, TikTok Shop or WooCommerce exports, map a local CSV or JSON export to the Skill’s input contract. To try the sample, run the included example from the installed Skill directory.

```sh
node scripts/run.mjs --input assets/sample-orders.csv --out ./sales-audit
```

The runners work offline and preserve source inputs. Choose a fresh local output directory for each run and review artifacts before using them for any import, publication or sending.

## Shopify Sidekick Prompt Edition

For the eight supported Skills, copy `references/sidekick-prompt.md` into Shopify Sidekick and replace the marked inputs. The Prompt Edition uses Shopify admin context and whatever facts you provide to draft a read-only response in chat. It has no local scripts, calculated file export or browser previews. Google/Meta Shopping Feed QA and Chargeback & Fraud Evidence Kit require the Full Agent Skill.

## Verify the suite

```sh
node skills/validate-skills.mjs
node scripts/run-skill-eval.mjs --all
node scripts/run-skill-eval.mjs --skill pdp-bundle-cross-sell-builder
```

The evaluator needs Python 3 and the local `playwright` package with Chromium. Set `PLAYWRIGHT_PYTHON` to select a Python executable. With a new Playwright setup, install its browser with `python3 -m playwright install chromium`. `--agent codex` is reserved for optional agent review and currently runs the deterministic local evaluation.

The evaluator copies each Skill’s scripts and sample into a fresh temporary workspace, runs the CLI with an isolated environment, checks the output contract and renders the HTML offline in Chromium. Passing runs update the Skill’s `eval/proof.json` and publish its screenshots under `apps/web/public/proofs/`. Runtime and browser versions in each proof describe the actual local run.

The canonical helpers live in `scripts/skill-runtime.mjs` and `scripts/skill-email.mjs`. Run `node scripts/sync-skill-runtime.mjs` after editing them so every installed Skill retains its own bundled copy.
