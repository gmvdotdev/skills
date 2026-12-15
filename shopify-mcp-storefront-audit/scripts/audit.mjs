import { discoveryEvidence } from './discovery.mjs';
import { policyNames, schemaTerm } from './snapshot.mjs';

const pillars = [
  { id: 'mcp', title: 'Shopify MCP & policies', maxPoints: 25, owner: 'Storefront integration' },
  { id: 'schema', title: 'Product & offer markup', maxPoints: 25, owner: 'Online Store theme' },
  { id: 'catalog', title: 'Catalog clarity', maxPoints: 20, owner: 'Shopify Products' },
  { id: 'discovery', title: 'Crawler access & discovery', maxPoints: 15, owner: 'Online Store discovery' },
  { id: 'trust', title: 'Storefront trust', maxPoints: 15, owner: 'Shopify Markets & policies' },
];
const legacyTools = ['search_shop_catalog', 'search_shop_policies_and_faqs', 'get_product_details'];
const currentTools = ['search_catalog', 'ask_business', 'get_product'];
const availabilityTerms = {
  in_stock: 'InStock', out_of_stock: 'OutOfStock', preorder: 'PreOrder', backorder: 'BackOrder',
};

function sameStorePage(url, origin) {
  return url?.origin === origin && !url.hash && url.pathname !== '/';
}

function toolEvidence(url, capabilities, store, path, tools) {
  const origins = store.shopifyDomain ? [store.origin, 'https://' + store.shopifyDomain] : [store.origin];
  const reported = new Set(capabilities);
  return {
    endpoint: url?.href ?? null,
    endpointMatches: origins.some(origin => url?.href === origin + path),
    capabilitiesCaptured: capabilities !== null,
    capabilities: Object.fromEntries(tools.map(tool => [tool, reported.has(tool)])),
  };
}

function validGtin({ key, value }) {
  if (![8, 12, 13, 14].includes(value.length) || /[^0-9]/.test(value) ||
    (key !== 'gtin' && value.length !== Number(key.slice(4)))) return false;
  const sum = [...value].reverse().reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return sum % 10 === 0 && /[1-9]/.test(value);
}

function hasType(node, type) {
  const raw = node?.['@type'];
  return (Array.isArray(raw) ? raw : [raw]).some(value => typeof value === 'string' && schemaTerm(value) === type);
}

function visibleRating(node) {
  const value = node?.ratingValue;
  const rating = typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : value;
  const count = node?.ratingCount ?? node?.reviewCount;
  return hasType(node, 'AggregateRating') && typeof rating === 'number' && rating >= 1 && rating <= 5 &&
    (/^[1-9]\d*$/.test(typeof count === 'string' ? count : '') || (Number.isSafeInteger(count) && count > 0));
}

function schemaReturn(node) {
  if (!hasType(node, 'MerchantReturnPolicy')) return false;
  const category = typeof node.returnPolicyCategory === 'string' && schemaTerm(node.returnPolicyCategory);
  if (category === 'MerchantReturnNotPermitted' || category === 'MerchantReturnUnlimitedWindow') return true;
  const days = node.merchantReturnDays;
  return category === 'MerchantReturnFiniteReturnWindow' &&
    (Number.isSafeInteger(days) && days >= 0 || typeof days === 'string' && /^\d+$/.test(days));
}

function schemaShipping(node, currency) {
  return hasType(node, 'OfferShippingDetails') && hasType(node.shippingRate, 'MonetaryAmount') &&
    typeof node.shippingRate.value === 'string' && /^\d{1,24}(?:\.\d{1,2})?$/.test(node.shippingRate.value) &&
    Boolean(currency) && node.shippingRate.currency === currency &&
    /^[A-Z]{2}$/.test(typeof node.shippingDestination?.addressCountry === 'string' ? node.shippingDestination.addressCountry : '');
}

function clearTitle(title) {
  const text = title?.trim();
  return Boolean(text && [...text].length <= 150 && !/^[=+\-@\t\r]/.test(title.trimStart()) &&
    !(text.toLowerCase() !== text && text.toUpperCase() === text && (text.match(/\p{Lu}/gu)?.length ?? 0) >= 5));
}

function countKeys(keys) {
  const counts = Object.create(null);
  for (const key of keys) counts[key] = (counts[key] ?? 0) + 1;
  return counts;
}

function variants(items) {
  const skuKey = item => item.sku?.toLowerCase();
  const axesKey = item => JSON.stringify(item.axes && [...item.axes].sort());
  const combo = item => JSON.stringify([item.productId, item.axes?.map(axis => [axis, item.options?.[axis]?.toLowerCase()]).sort()]);
  const skus = countKeys(items.filter(item => item.sku).map(skuKey));
  const combinations = countKeys(items.map(combo));
  const axesByProduct = Object.create(null);
  for (const item of items) {
    if (item.axes) (axesByProduct[item.productId] ??= new Set()).add(axesKey(item));
  }
  return items.map(item => Boolean(item.sku && skus[skuKey(item)] === 1 && item.axes && item.options &&
    Object.keys(item.options).length === item.axes.length && item.axes.every(axis => item.options[axis]) &&
    (axesByProduct[item.productId]?.size ?? 0) === 1 && combinations[combo(item)] === 1));
}

function priceEvidence(item, capturedOn) {
  const offer = item.schema?.offer;
  const hasPair = item.price !== null && item.displayPrice !== null;
  if (hasPair && item.price !== item.displayPrice ||
    item.price !== null && offer?.price != null && item.price !== offer.price ||
    item.displayPrice !== null && offer?.price != null && item.displayPrice !== offer.price) return 'price_mismatch';
  if (item.displayPrice !== null && item.compareAtPrice !== null && item.compareAtPrice <= item.displayPrice) return 'invalid_compare_at';
  if (offer?.priceValidUntil && offer.priceValidUntil < capturedOn) return 'expired_offer';
  return hasPair ? 'consistent' : 'unverified';
}

export function audit(snapshot) {
  const { store, products, shipping, returns, capturedOn } = snapshot;
  const states = Object.fromEntries(pillars.map(pillar => [pillar.id, { ...pillar, bps: 0n, checks: [] }]));
  const findings = [];
  const catalogItems = products.map(({ sku, title }, index) => ({
    sampleRow: index + 1, sku, title, schemaGaps: [], catalogGaps: [], priceStatus: priceEvidence(products[index], capturedOn),
  }));
  const scope = { sampleRow: null, sku: null, title: store.name };
  const toPoints = bps => Number(bps) / 100;

  function gradeCheck(pillar, id, points, label, failures, sampleSize, issue, fix, options = {}) {
    const max = BigInt(points) * 100n;
    const denominator = BigInt(sampleSize);
    const earned = (max * (denominator - BigInt(failures.length)) + denominator / 2n) / denominator;
    const state = states[pillar];
    state.bps += earned;
    state.checks.push({ id, label, maxPoints: points, earnedPoints: toPoints(earned), affectedCount: failures.length, checkedCount: sampleSize });
    if (!failures.length) return;
    findings.push({
      id, priority: options.priority ?? 'P1', pillar, issue, recommendedFix: fix,
      expectedPointsGain: toPoints(max - earned), ownerSurface: options.owner ?? state.owner,
      quickWin: options.quickWin ?? false, affectedCount: failures.length,
      affectedItems: failures.map(({ sampleRow, sku, title }) => ({ sampleRow, sku, title })),
    });
  }

  function storeCheck(pillar, id, points, label, pass, issue, fix, options) {
    gradeCheck(pillar, id, points, label, pass ? [] : [scope], 1, issue, fix, options);
  }

  function itemCheck(pillar, id, points, label, test, issue, fix, options) {
    const failures = catalogItems.filter((entry, index) => !test(products[index], index, entry));
    if (pillar === 'schema' || pillar === 'catalog') {
      for (const item of failures) item[pillar + 'Gaps'].push(label);
    }
    gradeCheck(pillar, id, points, label, failures, products.length, issue, fix, options);
    return failures.length;
  }

  const legacy = toolEvidence(snapshot.storefrontMcpEndpoint, snapshot.protocolCapabilities, store, '/api/mcp', legacyTools);
  const current = toolEvidence(snapshot.commerceEndpoint, snapshot.commerceCapabilities, store, '/api/ucp/mcp', currentTools);
  const sameCanonical = store.canonicalUrl?.href === store.origin + '/' &&
    products.every(item => sameStorePage(item.canonicalUrl, store.origin));
  storeCheck('mcp', 'commerce_endpoint', 6, 'Current MCP endpoint', current.endpointMatches,
    'Current Shopify MCP endpoint is missing or differs from the store hostname.',
    'Capture the supported Shopify commerce endpoint on the store or its verified Shopify hostname.', { priority: 'P0' });
  const toolLabels = ['Catalog search', 'Policy and FAQ answers', 'Product details'];
  for (const [index, tool] of currentTools.entries()) {
    storeCheck('mcp', tool, 2, toolLabels[index], current.capabilities[tool],
      toolLabels[index] + ' is missing from the captured current tool list.',
      'Verify ' + tool + ' in the current endpoint’s read-only tool list for the intended agent profile.',
      { priority: tool === 'ask_business' ? 'P1' : 'P0' });
  }
  storeCheck('mcp', 'canonical', 5, 'HTTPS canonical links', sameCanonical,
    'Homepage or sampled product canonical links are missing or point outside the store’s HTTPS origin.',
    'Verify the preferred HTTPS hostname and capture the canonical product links from the storefront.', { priority: 'P0' });
  const policyCoverage = Object.create(null);
  for (const type of policyNames) {
    const label = type === 'faq' ? 'FAQ' : type[0].toUpperCase() + type.slice(1);
    policyCoverage[type] = sameStorePage(snapshot.policies[type], store.origin);
    storeCheck('mcp', 'policy_' + type, 2, label + ' page', policyCoverage[type],
      'No verified same-store HTTPS page was supplied for ' + label.toLowerCase() + '.',
      'Capture a public, machine-readable ' + label + ' page on the preferred HTTPS hostname.', { quickWin: true });
  }

  const schemaGaps = Object.create(null);
  const schemaCheck = (id, points, label, test, issue, fix, options) => {
    schemaGaps[id] = itemCheck('schema', id, points, label, test, issue, fix, options);
  };
  schemaCheck('product', 2, 'Product type', item => item.schema?.types.includes('Product'),
    'Product markup is missing or has the wrong type.', 'Use the Product type for the matching item on its storefront page.');
  schemaCheck('offer', 2, 'Offer type', item => item.schema?.offer?.types.includes('Offer'),
    'Variant-specific Offer markup is missing.', 'Identify the specific Offer for the sampled variant.');
  schemaCheck('price', 4, 'Price & currency', item => item.price !== null && item.currency !== null &&
    item.schema?.offer?.price === item.price && item.schema.offer.currency === item.currency,
    'Offer price or currency is missing or differs from the sampled variant.',
    'Map the Offer to the current variant price and currency in the intended market.');
  schemaCheck('availability', 3, 'Offer availability', item => {
    const value = item.schema?.offer?.availability;
    return Boolean(value && schemaTerm(value) === availabilityTerms[item.availability]);
  }, 'Offer availability is missing or conflicts with the sampled variant.', 'Keep the Offer availability value in sync with published variant availability.');
  schemaCheck('identifier', 2, 'GTIN or matching SKU', item => item.schema?.gtins.some(validGtin) ||
    Boolean(item.sku && item.schema?.sku?.trim() === item.sku),
    'Product markup has neither a valid GTIN nor the matching SKU.', 'Use the assigned GTIN or the exact variant SKU.');
  schemaCheck('gtin', 2, 'Valid GTIN', item => item.schema?.gtins.some(validGtin),
    'The captured markup has a missing or invalid GTIN.', 'Copy the assigned manufacturer GTIN where available. Leave it blank for items without one.',
    { quickWin: true, owner: 'Shopify Products' });
  schemaCheck('brand', 2, 'Brand name', item => Boolean(item.schema?.brand?.trim()),
    'The brand name is missing from Product markup.', 'Use the verified brand shown on the product page.', { quickWin: true });
  schemaCheck('rating', 2, 'Aggregate rating', item => visibleRating(item.schema?.rating),
    'Product markup lacks a usable aggregate rating.', 'Use genuine ratings and counts already visible to shoppers when available.', { priority: 'P2' });
  schemaCheck('returnPolicy', 3, 'Merchant return policy', item => schemaReturn(item.schema?.offer?.returnPolicy),
    'Offer markup lacks a usable merchant return policy.', 'Add the accurate return category and window to the Offer’s merchant return policy.');
  schemaCheck('shippingDetails', 3, 'Shipping details', item => schemaShipping(item.schema?.offer?.shippingDetails, item.currency),
    'Offer markup lacks a shipping rate, currency or destination for the sampled market.',
    'Add the verified destination and shipping rate for the Offer’s market.');

  const validVariants = variants(products);
  const titleGaps = itemCheck('catalog', 'title', 4, 'Clear product title', item => clearTitle(item.title),
    'A sample title is missing, too long, or formatted like spam.', 'Use the product name and its key distinguishing facts in normal case.', { quickWin: true });
  const variantGaps = itemCheck('catalog', 'variants', 4, 'Variant options', (_, index) => validVariants[index],
    'Variant options or SKUs are incomplete, inconsistent or duplicated.',
    'Label each option, including color and size where sold, and assign a distinct SKU to each sampled variant.');
  const inventoryGaps = itemCheck('catalog', 'inventory', 4, 'Visible stock status', item => item.availability !== null &&
    item.inventoryStatus === item.availability, 'Visible stock status is missing or differs from variant availability.',
    'Show the current stock, preorder or backorder status on the product page.');
  const specificationGaps = itemCheck('catalog', 'specifications', 4, 'Published specifications',
    item => Object.values(item.specs ?? {}).filter(Boolean).length >= 2,
    'Fewer than two useful product specifications were captured.', 'Expose at least two verified specs shoppers use to compare the item.', { quickWin: true });
  const altTextGaps = itemCheck('catalog', 'alt', 4, 'Image alt text', item =>
    item.images?.length > 0 && item.images.every(alt => alt?.trim()),
    'Product imagery is missing or has incomplete descriptive alt text.', 'Describe the pictured product or variant on each informative image.', { quickWin: true });

  const discovery = discoveryEvidence(snapshot);
  for (const crawler of discovery.crawlerMatrix.filter(row => row.searchPoints)) {
    storeCheck('discovery', crawler.agent, crawler.searchPoints, crawler.agent, crawler.status === 'allowed',
      crawler.status === 'unknown' ? 'No robots.txt capture for ' + crawler.agent + '.' :
        crawler.agent + ' is restricted on one or more sampled public pages.',
      'Review the rules on the affected public pages against your approved search visibility policy.',
      { priority: crawler.status === 'unknown' ? 'P1' : 'P0' });
  }
  storeCheck('discovery', 'robots_evidence', 3, 'Captured crawler preferences', discovery.robotsCaptured,
    'Crawler preferences cannot be assessed without robots.txt.', 'Save the exact robots.txt text from the storefront hostname.', { quickWin: true });
  storeCheck('discovery', 'sitemap', 3, 'Storefront sitemap', discovery.sitemapPresent,
    'The storefront sitemap was not observed at the preferred HTTPS hostname.',
    'Confirm that /sitemap.xml is public and capture its URL. Record its robots.txt declaration when present.', { quickWin: true });
  storeCheck('discovery', 'llms', 1, 'Optional llms.txt index', discovery.llmsReady,
    'No usable optional llms.txt index was supplied.',
    'If useful for your audience, provide a short index with a title and a verified link to store content.', { priority: 'P2' });

  const shippingDisclosed = Boolean(shipping.disclosure?.trim()) && (shipping.available === false
    ? shipping.threshold === null : shipping.threshold !== null && shipping.currency === store.currency);
  const returnsDisclosed = Boolean(returns.disclosure?.trim()) && (returns.unlimited
    ? returns.windowDays === null : returns.windowDays !== null);
  storeCheck('trust', 'free_shipping', 4, 'Shipping threshold disclosure', shippingDisclosed,
    'The market’s free-shipping threshold, currency or public disclosure is missing.',
    'Capture the matching public shipping terms and threshold for the sampled market.');
  storeCheck('trust', 'return_window', 3, 'Public return window', returnsDisclosed,
    'The return window or customer-facing return terms are missing.',
    'Capture the actual return window and the terms customers see on the storefront.');
  const marketGaps = itemCheck('trust', 'market', 4, 'Market & currency match', item =>
    item.market === store.market && item.currency === store.currency && item.displayCurrency === store.currency &&
    (item.schema?.offer?.currency == null || item.schema.offer.currency === store.currency),
    'The sampled variant, visible price or Offer currency is missing or differs from the chosen market.',
    'Recheck the variant and product page in one market, then align the displayed currency and markup.', { priority: 'P0' });
  const priceConflicts = catalogItems.filter(({ priceStatus }) => !['consistent', 'unverified'].includes(priceStatus)).length;
  const pricingGaps = itemCheck('trust', 'price_integrity', 4, 'Price integrity', (_, __, item) => item.priceStatus === 'consistent',
    'Price evidence is incomplete, mismatched, expired or uses an invalid compare-at amount.',
    'Reconcile the current variant, storefront and Offer prices. Remove expired claims or invalid compare-at amounts.',
    { priority: priceConflicts > 0 ? 'P0' : 'P1', owner: 'Shopify Products & theme' });

  findings.sort((first, second) => first.priority.localeCompare(second.priority) ||
    second.expectedPointsGain - first.expectedPointsGain);
  const criticalBlockers = findings.filter(item => item.priority === 'P0');
  const quickWins = findings.filter(item => item.quickWin).slice(0, 4);
  const pillarScores = Object.values(states).map(({ bps, ...pillar }) => ({ ...pillar, score: toPoints(bps) }));
  const total = Object.values(states).reduce((sum, { bps }) => sum + bps, 0n);
  const overallScore = toPoints(total);
  const grade = total >= 9000n ? 'A' : total >= 8000n ? 'B' : total >= 7000n ? 'C' : total >= 6000n ? 'D' : 'F';
  const readinessTier = criticalBlockers.length ? 'Needs attention' : total >= 9000n ? 'Ready for review' : 'Improvements needed';
  const schemaComplete = catalogItems.filter(item => !item.schemaGaps.length).length;

  return {
    store: { name: store.name, domain: store.domain, market: store.market, currency: store.currency },
    capturedOn, overallScore, grade, readinessTier, pillarScores,
    mcpEvidence: { legacy, current, canonicalConsistent: sameCanonical, policyCoverage },
    discoveryEvidence: {
      robotsCaptured: discovery.robotsCaptured, sitemapPresent: discovery.sitemapPresent,
      sitemapDeclared: discovery.sitemapDeclared, llmsReady: discovery.llmsReady,
    },
    crawlerMatrix: discovery.crawlerMatrix,
    trustEvidence: {
      freeShippingThresholdCents: shipping.threshold?.toString() ?? null,
      freeShippingAvailable: shipping.available ?? (shipping.threshold !== null ? true : null),
      shippingDisclosed,
      returnWindowDays: returns.windowDays,
      unlimitedReturns: returns.unlimited,
      returnsDisclosed,
    },
    catalogMetrics: {
      sampledSkus: products.length, schemaComplete, schemaGaps, titleGaps, variantGaps, inventoryGaps,
      specificationGaps, altTextGaps, marketGaps, pricingGaps, priceConflicts,
    },
    catalogItems, criticalBlockers, findings, quickWins,
  };
}
