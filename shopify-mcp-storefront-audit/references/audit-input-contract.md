# Storefront snapshot contract

Use UTF-8 JSON, at most 5 MiB. The CLI accepts one nonempty regular file with 1–500 sampled variant rows. Use one market, storefront hostname, and capture date for all evidence. The [sample snapshot](../assets/sample-storefront-snapshot.json) is a complete example using fictional products and a reserved hostname. A native Shopify export needs to be mapped to this shape.

Omit optional fields or use JSON `null` when evidence is unavailable. An empty list or object records a verified empty collection. Malformed values in the normalized fields stop the run. Unknown fields in the snapshot, store, item, and other normalized records also stop the run. The selected Schema.org nodes may carry additional properties. When a structured claim is missing or unusable, it earns zero for that check. The keys `__proto__`, `prototype`, and `constructor` are reserved throughout the file.

## Snapshot fields

| Field | What to supply |
| --- | --- |
| `store` | Required object. Supply `name`, `domain` (hostname only), `market` (a market name or code), and `currency` (an uppercase ISO currency supported by Node). Supply `canonicalUrl` as the observed canonical homepage. Optionally supply the store’s verified `shopifyDomain` ending in `.myshopify.com` for MCP endpoint evidence. |
| `capturedOn` | Required UTC capture date as `YYYY-MM-DD`. Offer expiration is compared with this date. |
| `commerceMcp` | Object with `endpoint` and `capabilities` (an array of observed tool names). Capture from `https://<domain>/api/ucp/mcp` or the verified Shopify hostname. The three scored tools are `search_catalog`, `ask_business`, and `get_product`. Use the same agent profile for the observations. |
| `storefrontMcpEndpoint`, `protocolCapabilities` | Historical endpoint URL and array of tool names. The scorecard checks the old `https://<domain>/api/mcp` endpoint shape and reports evidence for `search_shop_catalog`, `search_shop_policies_and_faqs`, and `get_product_details`. This listing is retained for migration evidence. Shopify removed the legacy catalog tools and scheduled retirement of the legacy policy tool for January 15, 2027. [Shopify migration guide](https://shopify.dev/docs/apps/build/storefront-mcp) · [Policy tool announcement](https://shopify.dev/changelog/posts/storefront-mcp-policies-and-faqs-tool-is-being-deprecated-in-favor-of-ucp-mcp-ask-tool) |
| `policies` | Object with `shipping`, `returns`, `faq`, and `contact` URLs. Use pages with public, readable policy text verified at capture time. The local audit checks URL shape and hostname. |
| `robotsTxt` | Literal robots.txt text from the storefront hostname. Use `""` when the captured file is empty and `null` when no file was captured. |
| `sitemapUrl` | The observed URL of a public XML sitemap. The runner checks the preferred HTTPS `/sitemap.xml` URL and reports separately whether robots.txt declares it. |
| `llmsTxt` | Literal optional index text. A usable capture starts with a Markdown first-level title and has at least one HTTPS Markdown link on the storefront origin. |
| `shipping` | Supply the verified `freeShippingThreshold` as a decimal string, `currency`, and the actual customer-facing `disclosure`. Use a zero threshold for always-free shipping. Where free shipping is explicitly unavailable, set `freeShippingAvailable` to false and leave the threshold empty. |
| `returns` | Supply the published `windowDays` as a nonnegative integer and the actual customer-facing `disclosure`. Use zero for final sale or set `unlimited` to true and leave the number of days empty for unlimited returns. |
| `products` | Required array with one record per sampled variant, described below. |

URL fields use complete HTTP(S) URLs without credentials. A page on HTTP or a different origin is valid evidence of a canonical URL gap. Use public URLs and omit tracking parameters and private preview links.

## Variant fields

| Field | What to supply |
| --- | --- |
| `productId`, `sku`, `title` | `productId` is required and groups variants of the same product. Supply the observed variant SKU and shopper-facing title. The audit flags missing or reused SKUs, titles longer than 150 characters, and all-caps or formula-style titles. |
| `canonicalUrl`, `market`, `currency` | Observed canonical product URL, sampled market, and sampled variant currency. The homepage must match the storefront origin and each captured product canonical must be a same-origin HTTPS page. |
| `price`, `displayPrice`, `displayCurrency`, `compareAtPrice` | `price` comes from the sampled variant record. `displayPrice` and `displayCurrency` come from what shoppers see in the same market. Include `compareAtPrice` when the page shows a reference price. Monetary fields are nonnegative decimal strings with at most 24 whole digits and two fractional digits, for example `"29.90"`. Commas, symbols, and exponent notation are invalid. Use string amounts for precision. |
| `availability`, `inventoryStatus` | The published variant availability and the independently observed shopper-facing stock status. Use `in_stock`, `out_of_stock`, `preorder`, or `backorder`. |
| `variantAxes`, `variantOptions` | Array of all sold option names, such as `["color", "size"]`, and the selected label for each option, such as `{"color":"Pine","size":"12 oz"}`. For a genuine single-optionless item, use `[]` and `{}`. Names ignore case and treat `colour` as `color`. Sampled combinations must be distinct within a product. |
| `specifications`, `images` | Object of descriptive specifications with text values and an array of informative product images as objects with an `alt` field. Supply at least two meaningful specs and the observed alt text for each informative image. |
| `productJsonLd` | The matching Schema.org Product node with the specific variant’s Offer in `offers`. From an array, graph, product group, or multiple offers, select the nodes corresponding to the sampled item. Preserve the observed values. |

The Product checks use `@type`, `sku`, `gtin` or a length-specific GTIN field, `brand` as a string or named object, and `aggregateRating` with an observed rating from 1–5 and a positive count. GTINs are digit strings with their original leading zeros and a valid check digit. Missing GTINs and ratings are opportunities only where legitimate values exist.

The Offer checks use `@type`, `price`, `priceCurrency`, `availability`, and optional `priceValidUntil` as a date. `hasMerchantReturnPolicy` uses a `MerchantReturnPolicy` node with `returnPolicyCategory` and, for a finite window, `merchantReturnDays`. `shippingDetails` uses one applicable `OfferShippingDetails` node with `shippingDestination.addressCountry` and a `MonetaryAmount` shipping rate with `value` and `currency`. Normalize monetary values to decimal strings. If multiple observed policies or shipping details are present, select the one that applies to the sample’s market.

## How scores are calculated

| Pillar | Weight and checks |
| --- | --- |
| Shopify MCP and policies | 25 points. Current endpoint shape (6), current tool listing (2 each), canonical links (5), and same-store policy URLs (2 each). Legacy checks are included in `mcpEvidence.legacy`. |
| Product and offer markup | 25 points. Product type (2), Offer type (2), price and currency (4), availability (3), identifier (2), GTIN (2), brand (2), aggregate rating (2), return policy (3), shipping details (3). |
| Catalog clarity | 20 points. Titles, variant options and distinct SKUs, visible inventory, specifications, and image alt text (4 each). |
| Crawler access and discovery | 15 points. Allowed public paths for OAI-SearchBot (3), PerplexityBot (3), and Claude-SearchBot (2). Captured robots.txt (3), observed sitemap (3), and optional llms.txt (1). |
| Storefront trust | 15 points. Public shipping terms (4), public return terms (3), market and currency alignment (4), and price consistency (4). Price checks compare the sampled variant, the page and the captured Offer where available, and flag expired Offers or reference prices at or below the displayed price. |

Each product check earns its weight multiplied by the fraction of passing sampled variants. The audit rounds each check half-up to an integer basis point and sums those points exactly. The fix backlog shows each check’s remaining points once. A grade of A starts at 90, B at 80, C at 70, and D at 60. Any critical blocker gives the snapshot the `Needs attention` tier.

Crawler permissions are simulated for the homepage and captured same-origin product and policy paths, including queries. With no same-origin product path, the audit also tests `/products/`. Named groups take precedence over the wildcard group. Repeated named groups are combined. Rule paths are case-sensitive and support `*` and terminal `$`. The longest literal match wins, with Allow winning a tie. The matrix shows the saved rules for ChatGPT-User, ClaudeBot, and Google-Extended without docking points for training or user-directed access preferences. These rules describe stated access preferences. Rankings, live availability, bot behavior, and account-specific agent access require separate evidence. [Robots Exclusion Protocol](https://www.rfc-editor.org/rfc/rfc9309.html) · [OpenAI crawler roles](https://developers.openai.com/api/docs/bots) · [Anthropic crawler roles](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) · [Google crawler roles](https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers)
