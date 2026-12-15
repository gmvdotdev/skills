# Host setup

## Local agents and terminals

Use Node.js 20+ with access to this folder, the snapshot and a private destination. The skill has no package dependencies. Run `node scripts/run.mjs --help` from the skill folder. The default destination is `./out`. Existing output files are protected. Choose a fresh folder per run.

For a single page, save its HTML with the inline markup included and run `node scripts/run.mjs --input /path/to/product.html --out ./page-review`. The page itself is never run. Open only the generated dashboard in a browser. Run the bundled checks with `node --test eval/audit.test.mjs`.

## Shopify Plus and storefront connectors

The host handles authorization. Use existing read-only tools for products, published variant facts and theme markup. Capture one market at a time. A Liquid template can show where a block comes from, but the final rendered HTML supplies the values. For app-generated content, include the rendered script blocks in the snapshot. Keep access tokens out of files and chat. If access is incomplete, use [a local snapshot](schema-input-contract.md).

For the single-page companion, see `/free-tools/product-schema-checker`. For an in-admin review use the [Sidekick prompt](sidekick-prompt.md) alongside `/sidekick-prompts`. Neither is required for the offline audit.
