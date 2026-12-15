---
name: shopify-mcp-storefront-audit
description: "See how easily AI shopping assistants can find your Shopify products, quote the right prices, and answer shipping and returns questions. Get a free report and a prioritized fix list."
license: MIT
---

# Shopify MCP storefront audit

Find what could keep ChatGPT, Claude, or Perplexity from finding your Shopify products and giving shoppers accurate answers. Use a saved copy of your storefront data to see what to fix first.

## Path 1 · Use a connected Shopify account

Use your host’s connected Shopify plugin or MCP tools with read-only access. Gather product and variant facts for one storefront market, then match them to what shoppers see on the public pages. Use the read-only tool list for the store’s current Shopify commerce endpoint when the host exposes it. Keep any older Storefront MCP evidence in the legacy fields.

Map the captured facts to the [input contract](references/audit-input-contract.md) and save them as JSON in a private local folder. Leave unavailable fields empty as described in the contract. From the skill folder, run the audit with Node.js 20 or later.

```sh
node scripts/run.mjs --input /path/to/storefront-snapshot.json --out ./out
```

## Path 2 · Use an export or try the sample

Map your saved storefront JSON and any supporting public page captures to the [input contract](references/audit-input-contract.md). Run the same command with your export’s path and a fresh output folder. Try the free audit with the included 12-item sample.

```sh
node scripts/run.mjs --input assets/sample-storefront-snapshot.json --out ./out
```

## Deliverables

- `dashboard.html` shows the overall score, five readiness areas, crawler permissions, critical blockers, quick wins, and product gaps.
- `agent-fix-backlog.csv` gives each fix a priority, the items it affects, a suggested owner, and the points it can recover.
- `mcp-readiness-report.json` contains the complete scorecard and evidence for follow-up audits.

The included sample scores 75.92/100. Verified policy and FAQ coverage, a reviewed search rule, published shipping terms, reconciled prices, complete catalog details, and accurate return markup would bring that same sample to 95.25/100.

## Read-only boundaries

The local audit costs $0 and reads only the supplied file. It writes its reports to the chosen output folder and leaves the source file and store records untouched. Keep credentials, customer data, order details, and private product information out of inputs. A saved snapshot covers one market at one point in time. Review the suggested fixes before making any store changes.

[Input contract](references/audit-input-contract.md) · [Host setup](references/hosts.md) · [Shopify Sidekick Prompt Edition](references/sidekick-prompt.md)
