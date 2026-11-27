# GMV Unified E-Commerce Data Schema (`v1.0`)

All GMV Open Agent Skills normalize store data—whether fetched through an official host connector or exported as platform CSV files—into three canonical, platform-agnostic tables: **`products`**, **`orders`**, and **`inventory`**.

Writing analysis logic once against these unified fields allows the same skill to serve merchants on **Shopify**, **Amazon Seller Central**, **Etsy**, **TikTok Shop**, and **WooCommerce** without platform lock-in or custom store authentication.

---

## General Conventions

- **Read-only contract**: Every field in this schema is strictly for analytical reads. GMV read-only skills never generate API write payloads or mutate live store records.
- **Privacy by default**: Personally identifiable customer information (full names, emails, phone numbers, street addresses) is never required. If present in a source export, ignore or hash (`customer_id_hash`) it before analysis.
- **Dates & timestamps**: Normalize all dates to ISO-8601 (`YYYY-MM-DD` or `YYYY-MM-DDTHH:MM:SSZ`) in the store's primary reporting timezone.
- **Monetary values**: Strip currency symbols and thousands separators; parse as decimal numbers (e.g., `49.99`). Store the 3-letter ISO-4217 currency code in `currency` (e.g., `USD`, `GBP`, `EUR`).
- **Missing vs. zero**: Distinguish explicitly between `null`/empty (not provided by platform or blank in store) and `0` (verified numeric zero). Never silently coerce missing `unit_cost` to `0` when computing margins or tied-up capital.
- **Platform tag**: Every normalized record carries `platform` (`shopify` | `amazon` | `etsy` | `tiktok_shop` | `woocommerce` | `other`) so multi-channel sellers can segment or combine datasets cleanly.

---

## 1. `products` — Catalog & Listing Schema

This repository-level normalization guide complements the per-Skill contracts in each `references/` directory. Use the Wave 1 contract when preparing a CLI input.

| Field | Type | Required | Description |
|---|---|---|---|
| `product_id` | string | Recommended | Platform-native product identifier (or `handle` when absent). |
| `handle` | string | Yes | URL slug / listing grouping key (e.g., Shopify `Handle`, WooCommerce `Slug`, Amazon `ASIN`, Etsy `Listing ID`). |
| `title` | string | Yes | Public product listing title. |
| `description_html` | string | Optional | Raw HTML description from the store export. |
| `description_text` | string | Yes | Plain-text description with HTML tags stripped for word-count and readability checks. |
| `status` | enum | Yes | Normalized listing state: `active`, `draft`, `archived`, or `inactive`. |
| `vendor` | string | Optional | Brand, manufacturer, or vendor name. |
| `product_type` | string | Optional | Store category or product type. |
| `tags` | string[] | Optional | Comma-separated tags or keywords normalized to a list. |
| `sku` | string | Recommended | Variant-level Stock Keeping Unit. Empty SKUs on active variants are flagged in audits. |
| `variant_title` | string | Optional | Variant option label (e.g., `Medium / Olive`). |
| `price` | number | Recommended | Current selling price. |
| `compare_at_price` | number | Optional | Original / MSRP price before discount (`null` if unset). |
| `currency` | string | Optional | ISO-4217 currency code (defaults to store currency if omitted in CSV). |
| `image_url` | string | Recommended | Primary product or variant image URL. |
| `image_alt_text` | string | Recommended | Alt text for the primary image (`""` or `null` triggers accessibility/SEO audit flags). |
| `image_count` | integer | Optional | Total number of images attached to the product listing. |
| `seo_title` | string | Optional | Meta `<title>` / SEO title override. |
| `seo_description` | string | Optional | Meta description override. |
| `url` | string | Optional | Public storefront or marketplace listing URL. |
| `updated_at` | string | Optional | ISO-8601 timestamp of last listing update. |
| `platform` | enum | Yes | Source platform (`shopify`, `amazon`, `etsy`, `tiktok_shop`, `woocommerce`, `other`). |

### Normalization Rules (`products`)
- **Multi-row exports (e.g., Shopify)**: Multiple rows can share the same `handle` for variants or additional gallery images. Group rows by `handle` to compute `image_count`, preserve each variant's `sku` and `price`, and avoid counting secondary image-only rows as missing-title products.
- **Word count**: Compute `description_word_count` from `description_text` after stripping HTML tags and collapsing whitespace.

---

## 2. `orders` — Sales & Refund Schema

For Wave 1, use the Sales & Profit Health Audit contract for itemized sales and the Inventory ABC Reorder Planner contract for trailing demand.

| Field | Type | Required | Description |
|---|---|---|---|
| `order_id` | string | Yes | Unique platform order identifier. |
| `order_number` | string | Optional | Human-readable order number (e.g., `#1042`). |
| `created_at` | string | Yes | ISO-8601 order creation timestamp. |
| `financial_status` | enum | Yes | Normalized payment state: `paid`, `partially_refunded`, `refunded`, `pending`, `voided`, `cancelled`. |
| `fulfillment_status` | enum | Optional | Normalized fulfillment state: `fulfilled`, `partial`, `unfulfilled`, `cancelled`. |
| `currency` | string | Yes | ISO-4217 currency code. |
| `gross_sales` | number | Yes | Line-item merchandise value before discounts and returns (`line_price * line_quantity` summed per order). |
| `discounts` | number | Optional | Total discount amount applied to the order (positive number, default `0`). |
| `returns_amount` | number | Optional | Total refunded/returned merchandise amount (positive number, default `0`). |
| `net_sales` | number | Yes | `gross_sales - discounts - returns_amount` (excluding shipping and taxes when itemized). |
| `shipping_amount` | number | Optional | Shipping charged to the buyer (default `0`). |
| `tax_amount` | number | Optional | Sales tax / VAT collected (default `0`). |
| `total_amount` | number | Yes | Final order total paid by the buyer (`net_sales + shipping_amount + tax_amount` before refunds, or platform total). |
| `refunded_amount` | number | Yes | Total dollars refunded on this order (positive number, default `0`). |
| `is_refunded` | boolean | Yes | `true` if `refunded_amount > 0` or `financial_status` is `refunded` / `partially_refunded`. |
| `line_sku` | string | Recommended | SKU of the purchased line item. |
| `line_title` | string | Recommended | Product/variant title of the purchased line item. |
| `line_quantity` | integer | Yes | Quantity ordered on this line item. |
| `line_price` | number | Yes | Unit price of this line item before order-level discounts. |
| `line_refunded_qty` | integer | Optional | Units refunded on this line item (if itemized by platform). |
| `customer_id_hash` | string | Optional | Anonymized customer identifier for repeat-buyer rate checks (no PII). |
| `channel` | string | Optional | Sales channel (e.g., `Online Store`, `POS`, `FBA`, `FBM`, `TikTok Shop`). |
| `platform` | enum | Yes | Source platform (`shopify`, `amazon`, `etsy`, `tiktok_shop`, `woocommerce`, `other`). |

### Normalization Rules (`orders`)
- **Multi-line order deduplication (CRITICAL)**: Platforms like Shopify export one row per line item and populate order-level columns (`Subtotal`, `Shipping`, `Taxes`, `Total`, `Discount Amount`, `Refunded Amount`) **only on the first row** of each `order_id` (or repeat them across rows depending on the tool). Always deduplicate order-level totals by `order_id` before calculating Gross Sales, Net Sales, Order Count, and AOV.
- **Excluded orders**: Exclude `voided` and unpaid test orders from Gross/Net Sales, and report cancelled orders transparently in the summary.

---

## 3. `inventory` — Stock & Sales Velocity Schema

For Wave 1, use the Inventory ABC Reorder Planner contract for snapshot fields and planning assumptions.

| Field | Type | Required | Description |
|---|---|---|---|
| `sku` | string | Yes | Unique Stock Keeping Unit (fallback to `product_id` + `variant_title` if SKU is blank). |
| `product_id` | string | Optional | Platform product ID. |
| `handle` | string | Optional | Product handle / slug / ASIN. |
| `title` | string | Yes | Product name. |
| `variant_title` | string | Optional | Variant option label (e.g., `Large / Black`). |
| `status` | enum | Recommended | Listing state (`active`, `draft`, `archived`, `inactive`). |
| `location` | string | Optional | Warehouse, fulfillment center, or FBA region name. |
| `available_qty` | integer | Yes | Sellable units currently available for purchase. |
| `on_hand_qty` | integer | Optional | Total physical units on hand (including committed/reserved). |
| `incoming_qty` | integer | Optional | Units currently on open purchase orders or inbound shipments (default `0`). |
| `committed_qty` | integer | Optional | Units allocated to unfulfilled orders (default `0`). |
| `unit_cost` | number | Optional | Landed cost per unit (`null` if unavailable). |
| `unit_price` | number | Recommended | Retail selling price per unit. |
| `currency` | string | Optional | ISO-4217 currency code. |
| `units_sold_7d` | integer | Optional | Trailing 7-day units sold. |
| `units_sold_30d` | integer | Recommended | Trailing 30-day units sold (derived from `orders` if not present in inventory export). |
| `units_sold_90d` | integer | Optional | Trailing 90-day units sold (helps distinguish true dead stock from seasonal lulls). |
| `last_sold_at` | string | Optional | ISO-8601 date of most recent sale. |
| `lead_time_days` | integer | Optional | Supplier replenishment lead time in days (default assumption: `14` days if omitted). |
| `safety_stock_days` | integer | Optional | Buffer days above lead time (default assumption: `7` days if omitted). |
| `platform` | enum | Yes | Source platform (`shopify`, `amazon`, `etsy`, `tiktok_shop`, `woocommerce`, `other`). |

---

## 4. Shared Computed Metrics

All GMV skills use the same metric formulas so numbers reconcile cleanly across reports:

- **Average Order Value (AOV)**: `gross_sales_total / completed_order_count` (and also report `net_sales_total / completed_order_count` when discounts or refunds are material).
- **Refund Rate (Revenue)**: `total_refunded_amount / gross_sales_total * 100`.
- **Refund Rate (Orders)**: `refunded_order_count / completed_order_count * 100`.
- **Trailing Daily Velocity**:
  - Primary: `units_sold_30d / 30`
  - Fallback 1: `units_sold_7d / 7` (when 30-day data is missing)
  - Fallback 2: `units_sold_90d / 90` (when both 30-day and 7-day data are missing)
- **Days of Inventory (DOI)**:
  - If `daily_velocity > 0`: `available_qty / daily_velocity`
  - If `daily_velocity == 0` and `available_qty > 0`: `Infinity` (classify as slow mover or dead stock)
  - If `available_qty == 0`: `0` (classify as Out of Stock if `daily_velocity > 0` or `units_sold_90d > 0`)
- **Effective Coverage Days (with Inbound)**: `(available_qty + incoming_qty) / daily_velocity`.
- **Tied-Up Inventory Value**: `available_qty * unit_cost` (when `unit_cost` is available; otherwise report retail value `available_qty * unit_price` and label it clearly as retail value, not cost).
