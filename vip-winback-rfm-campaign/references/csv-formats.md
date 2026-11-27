# Customer snapshot contract

Export one row per identified customer. Required columns are `customer_id, email, recency_days, orders, lifetime_value, market, accepts_marketing`. Use nonnegative integers for elapsed days and order counts, USD lifetime value, and explicit lowercase `true` or `false` for a marketing permission you have verified.

| Source | Preparation |
| --- | --- |
| Shopify | Use customer ID, email, orders, amount spent and email subscription state. Compute days since latest completed order. |
| Amazon | Compute aggregate RFM locally using only authorized owned-channel customer identifiers and permissioned contact data. |
| Etsy | Aggregate completed sales to a permitted customer identifier and join separately verified marketing consent. |
| TikTok Shop | Use authorized business exports for order history. Keep marketplace contact restrictions and marketing permissions in effect. |
| WooCommerce | Join customer IDs, billed order totals, latest completed purchase and verified marketing permission. |

Recency starts at 5 and loses one point past each 30, 60, 90 and 180-day cutoff. Frequency starts at 1 and adds a point at 2, 4, 6 and 10 orders. Monetary score adds a point at $75, $200, $450 and $800. Champions need scores of at least 4 on each axis. Other customers with recency at least 3 and at least 2 orders are Loyal. Remaining customers with recency at most 3 and at least 3 orders are At-Risk. The rest are Hibernating.

Import the Klaviyo draft with existing consent preserved. Before mapping Shopify tags, merge the proposed tag with the existing tags. Never infer consent from segment membership. Set the brand details and approved destination URLs in the optional `campaign-brand.json` next to your CSV before preparing production copy.
