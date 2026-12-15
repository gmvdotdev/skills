# Run the Shopify MCP storefront audit

Copy the entire skill folder into a local workspace with Node.js 20 or later. In Codex, Claude Code, Cursor, Gemini CLI, or OpenClaw, open or reference `SKILL.md` and run the command from the skill folder. Open the generated `dashboard.html` locally and hand the CSV backlog to the people responsible for the fixes.

## With a Shopify connection

Use your existing Shopify connector’s read-only access to products, variants, prices, Markets, media, and published policies. Match those facts to the public storefront in the same market and on the same date. Save one JSON snapshot locally using the [input contract](audit-input-contract.md).

A Shopify Admin connector and the public storefront’s tool list are separate sources of evidence. Where your host already supports read-only Shopify commerce tools, use the current store-scoped endpoint’s tool listing for the intended agent profile. Record only verified tool names. The older `/api/mcp` tool list is useful for migration history, and the current store-scoped catalog and policy tools use `/api/ucp/mcp`. [Shopify migration guide](https://shopify.dev/docs/apps/build/storefront-mcp) · [Storefront Catalog MCP](https://shopify.dev/docs/agents/catalog/storefront-catalog) · [Ask MCP](https://shopify.dev/docs/agents/ask)

## With saved files

Use a saved JSON export or a bundle of public storefront captures. Select the public product and variant fields, add the product markup and discovery documents you have, and write the normalized snapshot. Use `null` for unavailable evidence. The included sample works offline without a Shopify account.

## In Shopify Admin

Use the [Shopify Sidekick Prompt Edition](sidekick-prompt.md) for a written review and a list of facts to verify. You can carry those verified facts into a local snapshot later.
