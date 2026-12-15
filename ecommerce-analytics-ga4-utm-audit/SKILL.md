---
name: ecommerce-analytics-ga4-utm-audit
description: "Compare GA4 purchases with store orders, find double-counted sales, spot campaign links that hide where shoppers came from, and check consent settings. Get a prioritized list of fixes from a local export."
license: MIT
---

# GA4 purchase and campaign audit

See how much your sales reports disagree, which orders were counted twice, and which links may be hiding your best channels. Review consent gaps and hand your team a ranked list of fixes. The local audit costs $0 and leaves your store unchanged.

## Choose your input

Use Node.js 20 or newer from this skill’s directory. No packages, subscriptions or API keys are needed for the local run.

### Path 1 · Connected store or analytics account

Use an already authorized Shopify, GA4 or analytics MCP connection or plugin in read-only mode. Request paid order IDs and sales, session totals by source and medium, and available event records for the same dates, time zone and currency. Match anonymous IDs across exports. Add campaign links, captured dataLayer events, consent defaults and tag settings from approved records. If an export lacks event details, ask for a redacted capture. Never invent missing evidence.

Follow the [host instructions](references/hosts.md) and save the [snapshot format](references/analytics-input-contract.md) locally. Then run

```sh
node scripts/run.mjs --input ./snapshot.json --out ./out
```

### Path 2 · Local file or sample

Use the same command for an existing JSON snapshot. To preview the audit with a fictional sportswear store, run

```sh
node scripts/run.mjs --input assets/sample-analytics-snapshot.json --out ./sample-out
```

Use a new or empty output folder each time. The default is `./out`. Use `--help` for syntax.

## Read the results

- **dashboard.html** shows the tracking score, raw and deduplicated sales, five score breakdowns, four consent defaults and expandable fixes. Open locally in a browser.
- **tracking-fix-backlog.csv** lists urgent blockers first, followed by corrections and quick wins. Each row identifies the affected order, event, link or setting and a recommended fix.
- **analytics-audit.json** includes purchase calculations, campaign violations, consent checks by region and the complete scorecard.

Start with personal data exposure, missing consent defaults and duplicate sales. Check the reporting window, tax basis and any assumed currency before relying on the revenue gap. Repeat with a fresh snapshot after your team verifies changes.

## Read-only boundaries

The runner reads one local file up to 5 MiB and writes only the three reports. It never connects to a store, loads campaign links, changes tags, places orders or sends events. Use synthetic replacements for personal details and restrict access to reports containing order references. The checks cover supplied evidence only. A high score cannot certify legal compliance or prove that all events reached GA4.

## Shopify Sidekick Prompt Edition

For a read-only review inside Shopify Admin, use the [copy-ready Sidekick prompt](references/sidekick-prompt.md). It identifies missing evidence and returns an in-chat checklist. The offline runner produces the files and exact calculations.
