# Support and returns snapshot

Provide `ticket_id, opened_at, order_id, sku, market, channel, tag, subject, fulfillment_status, ticket_status, response_hours`. Ticket IDs are unique. Use YYYY-MM-DD and nonnegative hours. Leave missing response hours blank. Use a redacted summary in `subject` and a normalized tag when available.

| Source | Preparation |
| --- | --- |
| Shopify | Join helpdesk tickets or returns to Shopify order reference, destination market, SKU and fulfillment state. |
| Amazon | Normalize approved return or support exports by marketplace order and SKU. |
| Etsy | Join case or return summaries to permitted order identifiers and listing SKUs. |
| TikTok Shop | Join after-sales or refund records to Seller SKU, order and market. |
| WooCommerce | Join helpdesk or RMA exports to order/line SKU and fulfillment status. |

Known tags win. Otherwise ordered text rules classify refund delay, damage, missing item, fit, customs, order status or manual triage. An explicit order-location question takes priority over incidental customs or tracking vocabulary. Reply-time statistics exclude missing times. Review each SKU rank with order volume before drawing causal conclusions.

The Gorgias and Zendesk arrays contain per-macro draft payloads. Configure the macro in the provider review workflow, preserve its draft state where available, and adapt internal steps to your delivery and return terms.

[Gorgias macro object](https://developers.gorgias.com/reference/the-macro-object) · [Zendesk macro fields](https://developer.zendesk.com/api-reference/ticketing/business-rules/macros/)
