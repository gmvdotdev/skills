# Shopify Sidekick Prompt Edition

**Prompt-only · No local scripts · Read-only**

Replace the placeholders with your storefront hostname, market and sample description, then paste the prompt into Shopify Sidekick. You can paste public storefront evidence into the conversation when Sidekick cannot see it directly.

> Review the Shopify storefront at {{storefront_domain}} for {{target_market}}. Use {{sample_description}} to choose up to 12 published variants. Prefer a mix of bestsellers, variants with different options, out-of-stock items, and discounted products. Inspect only the storefront, products, variants, market settings, and policies that are available to you in read-only mode.
>
> For Shopify MCP and policies, list any verified current Shopify commerce endpoint and catalog search, product details, and policy answer tools. Check the preferred HTTPS storefront hostname and the public shipping, returns, FAQ, and contact pages. Record older Storefront MCP tool listings as historical evidence if supplied.
>
> For product and offer markup, use only observed public page evidence. Compare each sampled variant’s price, currency and availability with its Product and Offer markup. Look for the variant SKU or assigned GTIN, brand, visible aggregate rating, return policy and shipping details. Flag mismatches, gaps and any markup you cannot see.
>
> For catalog clarity, review title wording, options such as color and size where sold, distinct variant SKUs, visible stock status, specifications shoppers use to compare products, and image alt text.
>
> For discovery, use the saved robots.txt, sitemap, or optional llms.txt content that I supply or you can verify. Summarize the stated permissions of OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, PerplexityBot and Google-Extended on the public product and policy pages. Distinguish search access, training preferences and user-requested visits. Respect the store’s stated training choices.
>
> For storefront trust, check whether shoppers see the correct shipping threshold and return window for the chosen market. Compare the sampled variant’s published price and currency with the storefront display and any Offer markup. Flag stale prices, expired offers, conflicting currencies and compare-at amounts that are at or below the current price.
>
> Return five sections in that order, followed by a prioritized fix list. For each finding, include the affected SKU or page, the evidence date and source, whether the finding is verified or unverified, a proposed fix, and the part of Shopify or the storefront where someone can review it. Put broken discovery and conflicting price claims first. Use the labels Verified, Gap and Unverified. For any evidence you cannot see, tell me exactly what public capture or saved export would let me verify it. Leave any unsupported score blank.
>
> Keep this review read-only. Leave all products, inventory, policies, themes, settings, customer records and checkout state untouched. Use no customer records or private credentials. Present a draft for review in this conversation.
