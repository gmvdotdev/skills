const currencyCodes = new Set(Intl.supportedValuesOf('currency'));
const stockStates = new Set(['in_stock', 'out_of_stock', 'preorder', 'backorder']);
const dangerousKeys = new Set(['__proto__', 'constructor', 'prototype']);

export const policyNames = ['shipping', 'returns', 'faq', 'contact'];

function invalid(path, expected) {
  throw new Error(`${path}: expected ${expected}`);
}

function record(value, path, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(path, 'an object');
  if (keys) {
    for (const key of Object.keys(value)) {
      if (!keys.includes(key)) invalid(`${path}.${key}`, 'a field listed in the input contract');
    }
  }
  return value;
}

function optional(value, path, parse) {
  return value == null ? null : parse(value, path);
}

function list(value, path, limit, parse) {
  if (!Array.isArray(value) || value.length > limit) invalid(path, `an array of up to ${limit} entries`);
  return value.map((entry, index) => parse(entry, `${path}[${index}]`));
}

function string(value, path, limit = 1000) {
  if (typeof value !== 'string' || value.length > limit || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(value)) {
    invalid(path, `text of up to ${limit} characters with no unsupported control characters`);
  }
  return value;
}

function requiredText(value, path) {
  const result = string(value, path).trim();
  if (!result) invalid(path, 'nonempty text');
  return result;
}

function link(value, path) {
  const raw = string(value, path, 2048);
  const url = /^https?:\/\/[^/\\\s]+/i.test(raw) && !/[\s\\]/u.test(raw) && URL.canParse(raw) && new URL(raw);
  if (!url || url.username || url.password) invalid(path, 'an absolute HTTP(S) URL without credentials');
  return url;
}

function currency(value, path) {
  if (!currencyCodes.has(value)) invalid(path, 'a supported uppercase ISO currency code');
  return value;
}

function date(value, path) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) invalid(path, 'a date in YYYY-MM-DD format');
  const asDate = new Date(value);
  if (!Number.isFinite(+asDate) || asDate.toISOString().slice(0, 10) !== value) invalid(path, 'a real calendar date');
  return value;
}

function cents(value, path) {
  const match = typeof value === 'string' && /^(\d{1,24})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match || match[0] !== value) invalid(path, 'a decimal string with up to 24 whole digits and two decimal places');
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
}

function boolean(value, path) {
  if (typeof value !== 'boolean') invalid(path, 'true or false');
  return value;
}

function stock(value, path) {
  if (!stockStates.has(value)) invalid(path, 'in_stock, out_of_stock, preorder or backorder');
  return value;
}

export function schemaTerm(value) {
  return value.replace(/^https?:\/\/schema\.org\//, '').replace(/^schema:/, '');
}

function types(value, path) {
  if (value == null) return [];
  const raw = Array.isArray(value) ? list(value, path, 20, requiredText) : [requiredText(value, path)];
  return raw.map(schemaTerm);
}

function specMap(value, path) {
  if (value == null) return null;
  const result = Object.create(null);
  for (const [key, entry] of Object.entries(record(value, path))) {
    const normalized = requiredText(key, path).toLowerCase().replace(/^colour$/, 'color');
    if (Object.hasOwn(result, normalized)) invalid(path, 'distinct field names');
    result[normalized] = string(entry, `${path}.${key}`).trim();
  }
  return result;
}

function offer(value, path) {
  const node = record(value, path);
  return {
    types: types(node['@type'], `${path}.@type`),
    price: optional(node.price, `${path}.price`, cents),
    currency: optional(node.priceCurrency, `${path}.priceCurrency`, currency),
    availability: optional(node.availability, `${path}.availability`, requiredText),
    priceValidUntil: optional(node.priceValidUntil, `${path}.priceValidUntil`, date),
    returnPolicy: node.hasMerchantReturnPolicy,
    shippingDetails: node.shippingDetails,
  };
}

function schema(value, path) {
  const node = record(value, path);
  const gtins = ['gtin', 'gtin8', 'gtin12', 'gtin13', 'gtin14'].flatMap(key => (
    node[key] == null ? [] : [{ key, value: string(node[key], `${path}.${key}`) }]
  ));
  const brand = typeof node.brand === 'string' ? node.brand : node.brand?.name;
  return {
    types: types(node['@type'], `${path}.@type`),
    offer: optional(node.offers, `${path}.offers`, offer),
    gtins,
    sku: optional(node.sku, `${path}.sku`, string),
    brand: optional(brand, `${path}.brand.name`, string),
    rating: node.aggregateRating,
  };
}

function product(value, path) {
  const node = record(value, path, [
    'productId', 'sku', 'title', 'canonicalUrl', 'market', 'currency', 'price', 'displayCurrency',
    'displayPrice', 'compareAtPrice', 'availability', 'inventoryStatus', 'variantAxes', 'variantOptions',
    'specifications', 'images', 'productJsonLd',
  ]);
  const axes = optional(node.variantAxes, `${path}.variantAxes`, (value, path) =>
    list(value, path, 20, (axis, field) => requiredText(axis, field).toLowerCase().replace(/^colour$/, 'color')));
  if (axes && new Set(axes).size !== axes.length) invalid(`${path}.variantAxes`, 'distinct option names');
  return {
    productId: requiredText(node.productId, `${path}.productId`),
    sku: optional(node.sku, `${path}.sku`, string)?.trim() || null,
    title: optional(node.title, `${path}.title`, string),
    canonicalUrl: optional(node.canonicalUrl, `${path}.canonicalUrl`, link),
    market: optional(node.market, `${path}.market`, requiredText),
    currency: optional(node.currency, `${path}.currency`, currency),
    price: optional(node.price, `${path}.price`, cents),
    displayCurrency: optional(node.displayCurrency, `${path}.displayCurrency`, currency),
    displayPrice: optional(node.displayPrice, `${path}.displayPrice`, cents),
    compareAtPrice: optional(node.compareAtPrice, `${path}.compareAtPrice`, cents),
    availability: optional(node.availability, `${path}.availability`, stock),
    inventoryStatus: optional(node.inventoryStatus, `${path}.inventoryStatus`, stock),
    axes,
    options: specMap(node.variantOptions, `${path}.variantOptions`),
    specs: specMap(node.specifications, `${path}.specifications`),
    images: optional(node.images, `${path}.images`, (value, path) => list(value, path, 100, (entry, field) => {
      const image = record(entry, field, ['alt']);
      return optional(image.alt, `${field}.alt`, string);
    })),
    schema: optional(node.productJsonLd, `${path}.productJsonLd`, schema),
  };
}

function capabilities(value, path) {
  return optional(value, path, (value, path) => list(value, path, 100, requiredText));
}

export function parseSnapshot(raw) {
  let input;
  try {
    input = JSON.parse(raw.replace(/^\uFEFF/, ''), (key, value) => {
      if (dangerousKeys.has(key)) throw new Error('Unsafe object key: ' + key);
      return value;
    });
  } catch (error) {
    throw new Error('Invalid snapshot JSON: ' + error.message);
  }
  record(input, 'snapshot', [
    'store', 'capturedOn', 'storefrontMcpEndpoint', 'protocolCapabilities', 'commerceMcp', 'policies',
    'robotsTxt', 'sitemapUrl', 'llmsTxt', 'shipping', 'returns', 'products',
  ]);
  const store = record(input.store, 'store', ['name', 'domain', 'canonicalUrl', 'market', 'currency', 'shopifyDomain']);
  const domain = requiredText(store.domain, 'store.domain').toLowerCase();
  if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(domain)) {
    invalid('store.domain', 'a storefront hostname without a scheme, port or path');
  }
  const shopifyDomain = optional(store.shopifyDomain, 'store.shopifyDomain', requiredText)?.toLowerCase() ?? null;
  if (shopifyDomain && !/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shopifyDomain)) {
    invalid('store.shopifyDomain', 'the store’s hostname ending in .myshopify.com');
  }
  const policies = input.policies == null ? {} : record(input.policies, 'policies', policyNames);
  const policyUrls = Object.create(null);
  for (const key of policyNames) policyUrls[key] = optional(policies[key], `policies.${key}`, link);
  const commerce = optional(input.commerceMcp, 'commerceMcp', (value, path) =>
    record(value, path, ['endpoint', 'capabilities']));
  const shipping = input.shipping == null ? {} : record(input.shipping, 'shipping', ['freeShippingThreshold', 'freeShippingAvailable', 'currency', 'disclosure']);
  const returns = input.returns == null ? {} : record(input.returns, 'returns', ['windowDays', 'unlimited', 'disclosure']);
  const returnDays = returns.windowDays ?? null;
  if (returnDays !== null && (!Number.isSafeInteger(returnDays) || returnDays < 0)) {
    invalid('returns.windowDays', 'a nonnegative whole number');
  }
  const products = list(input.products, 'products', 500, product);
  if (!products.length) invalid('products', 'at least one sampled item');
  return {
    store: {
      name: requiredText(store.name, 'store.name'),
      domain,
      shopifyDomain,
      origin: `https://${domain}`,
      canonicalUrl: optional(store.canonicalUrl, 'store.canonicalUrl', link),
      market: requiredText(store.market, 'store.market'),
      currency: currency(store.currency, 'store.currency'),
    },
    capturedOn: date(input.capturedOn, 'capturedOn'),
    storefrontMcpEndpoint: optional(input.storefrontMcpEndpoint, 'storefrontMcpEndpoint', link),
    protocolCapabilities: capabilities(input.protocolCapabilities, 'protocolCapabilities'),
    commerceEndpoint: optional(commerce?.endpoint, 'commerceMcp.endpoint', link),
    commerceCapabilities: capabilities(commerce?.capabilities, 'commerceMcp.capabilities'),
    policies: policyUrls,
    robotsTxt: optional(input.robotsTxt, 'robotsTxt', (value, path) => string(value, path, 512_000)),
    sitemapUrl: optional(input.sitemapUrl, 'sitemapUrl', link),
    llmsTxt: optional(input.llmsTxt, 'llmsTxt', (value, path) => string(value, path, 128_000)),
    shipping: {
      available: optional(shipping.freeShippingAvailable, 'shipping.freeShippingAvailable', boolean),
      threshold: optional(shipping.freeShippingThreshold, 'shipping.freeShippingThreshold', cents),
      currency: optional(shipping.currency, 'shipping.currency', currency),
      disclosure: optional(shipping.disclosure, 'shipping.disclosure', string),
    },
    returns: {
      windowDays: returnDays,
      unlimited: optional(returns.unlimited, 'returns.unlimited', boolean),
      disclosure: optional(returns.disclosure, 'returns.disclosure', string),
    },
    products,
  };
}
