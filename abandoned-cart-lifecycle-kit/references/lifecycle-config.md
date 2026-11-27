# Lifecycle configuration

Supply `brand, accent, tone, returns, proof, address, storeUrl, products, incentive`. An optional ISO `currency` defaults to USD. The first product anchors the reassurance message, and every product needs a SKU and name. The incentive has `percent, code, expiresHours, minSubtotal`. Only enter real terms and use a unique or correctly targeted offer with expiry relative to receipt. If you cannot enforce that expiry, adjust the generated copy before scheduling.

Use an **abandoned checkout** automation on Shopify Messaging, and map `abandoned_checkout.url`. In Klaviyo start from **Started Checkout** and verify `event.extra.checkout_url` against an actual event preview. Exported HTML includes provider-specific unsubscribe fields. Use the JSON as the setup contract for the provider’s trigger, waits, purchase and consent checks, deduplication, and offer filters. Verify the recovery link and merge fields with a real, consented test event before enabling. Suppression state should be checked at each delay. Amazon, Etsy, TikTok Shop and WooCommerce can use the blueprint with a permitted and equivalent owned-channel event feed.

[Shopify Messaging custom Liquid](https://help.shopify.com/en/manual/promoting-marketing/create-marketing/shopify-messaging/email/create-email/custom-liquid)
