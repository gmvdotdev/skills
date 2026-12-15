import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { audit } from '../scripts/audit.mjs';
import { buildCsv, buildDashboard, encodeCsvCell } from '../scripts/presentation.mjs';
import { parseSnapshot } from '../scripts/snapshot.mjs';

const source = readFileSync(new URL('../assets/sample-storefront-snapshot.json', import.meta.url), 'utf8');
const sample = () => JSON.parse(source);
const run = input => audit(parseSnapshot(JSON.stringify(input)));
const centipoints = points => Math.round(points * 100);

test('pillar scores and remaining fix gains reconcile in exact basis points', () => {
  const report = run(sample());
  const earned = report.pillarScores.reduce((sum, pillar) => sum + centipoints(pillar.score), 0);
  const maximum = report.pillarScores.reduce((sum, pillar) => sum + pillar.maxPoints, 0);
  const remaining = report.findings.reduce((sum, finding) => sum + centipoints(finding.expectedPointsGain), 0);
  assert.equal(earned, centipoints(report.overallScore));
  assert.equal(maximum, 100);
  assert.equal(earned + remaining, 10000);
});

test('fixing the sample’s gaps unlocks a score above 95', () => {
  const input = sample();
  input.commerceMcp.capabilities.push('ask_business');
  input.policies.faq = 'https://nordicbrew.example/pages/faq';
  input.shipping.disclosure = 'US orders ship free at $75.';
  input.robotsTxt = input.robotsTxt.replace('Disallow: /products/*-filters$', 'Allow: /products/*-filters$');
  const title = ['Insulated Travel Tumbler, 16 oz', 'Nordic Brew Starter Set'];
  input.products[3].title = title[0];
  input.products[10].title = title[1];
  input.products[5].variantOptions.color = 'Black';
  input.products[11].variantOptions.size = '3 fl oz';
  for (const item of input.products) {
    item.displayPrice = item.price;
    item.inventoryStatus = item.availability;
    item.productJsonLd.offers.price = item.price;
    item.productJsonLd.offers.priceCurrency = item.currency;
    item.productJsonLd.offers.hasMerchantReturnPolicy = input.products[0].productJsonLd.offers.hasMerchantReturnPolicy;
    item.specifications = { ...item.specifications, brand: 'Nordic Brew Co.', use: 'Coffee preparation' };
    if (!item.images[0].alt) item.images[0].alt = item.title;
    delete item.compareAtPrice;
    delete item.productJsonLd.offers.priceValidUntil;
  }
  assert.equal(run(input).overallScore, 95.25);
});

test('price comparisons preserve a one-cent difference above the safe integer range', () => {
  const input = sample();
  input.products = input.products.slice(0, 1);
  const [item] = input.products;
  item.price = '9007199254740993.10';
  item.displayPrice = '9007199254740993.11';
  item.productJsonLd.offers.price = '9007199254740993.1';
  const report = run(input);
  assert.equal(report.catalogMetrics.schemaGaps.price, 0);
  assert.equal(report.catalogItems[0].priceStatus, 'price_mismatch');
  assert.equal(report.catalogMetrics.priceConflicts, 1);
});

test('legacy evidence is recorded without supplying current MCP credit', () => {
  const input = sample();
  input.protocolCapabilities = ['search_shop_catalog', 'search_shop_policies_and_faqs', 'get_product_details'];
  delete input.commerceMcp;
  const report = run(input);
  assert.ok(Object.values(report.mcpEvidence.legacy.capabilities).every(Boolean));
  assert.equal(report.mcpEvidence.legacy.endpointMatches, true);
  assert.equal(report.mcpEvidence.current.endpointMatches, false);
  assert.equal(report.pillarScores[0].score, 11);
});

test('both MCP endpoints may use the declared Shopify hostname', () => {
  const input = sample();
  input.store.shopifyDomain = 'nordic-brew.myshopify.com';
  input.storefrontMcpEndpoint = 'https://nordic-brew.myshopify.com/api/mcp';
  input.commerceMcp.endpoint = 'https://nordic-brew.myshopify.com/api/ucp/mcp';
  assert.equal(run(input).mcpEvidence.current.endpointMatches, true);
  assert.equal(run(input).mcpEvidence.legacy.endpointMatches, true);
  input.commerceMcp.endpoint += '?unexpected=1';
  assert.equal(run(input).mcpEvidence.current.endpointMatches, false);
});

test('crawler rules combine named groups, match percent escapes, and resolve ties', () => {
  const input = sample();
  input.products[0].canonicalUrl = 'https://nordicbrew.example/products/caf%C3%A9?variant=2';
  input.robotsTxt = [
    'User-agent: *', 'Disallow: /', 'USER-AGENT: OAI-SearchBot', 'Sitemap: https://nordicbrew.example/sitemap.xml',
    'User-agent: ChatGPT-User', 'Disallow: /products/café?variant=*$', 'Allow: /products/caf%C3%A9?variant=2$',
    'Disallow: /products/%67ift-set$', 'User-agent: oai-searchbot', 'Allow: /products/gift-set$',
  ].join('\r\n');
  const { crawlerMatrix } = run(input);
  const giftPath = '/products/gift-set';
  const oai = crawlerMatrix.find(row => row.agent === 'OAI-SearchBot');
  assert.equal(oai.source, 'named');
  assert.equal(oai.status, 'allowed');
  assert.equal(oai.pathChecks.find(row => row.path === giftPath).matchingRule, 'Allow: /products/gift-set$');
  const requested = crawlerMatrix.find(row => row.agent === 'ChatGPT-User');
  assert.equal(requested.pathChecks.find(row => row.path.includes('variant=2')).permission, 'allowed');
  assert.deepEqual(requested.blockedPaths, [giftPath]);
  assert.equal(crawlerMatrix.find(row => row.agent === 'ClaudeBot').status, 'blocked');
});

test('empty robots evidence and missing robots evidence are distinct', () => {
  const input = sample();
  input.robotsTxt = '';
  assert.equal(run(input).crawlerMatrix[0].status, 'allowed');
  input.robotsTxt = null;
  assert.equal(run(input).crawlerMatrix[0].status, 'unknown');
});

test('snapshot rejects prototype keys, malformed prices, invalid dates and unexpected fields', () => {
  assert.throws(() => parseSnapshot(source.replace('"store": {', '"store": {"__proto__": {},')), /Unsafe object key/);
  for (const [edit, expected] of [
    [input => { input.products[0].price = 32.01; }, /decimal string/],
    [input => { input.products[0].price = '32.001'; }, /decimal string/],
    [input => { input.capturedOn = '2026-02-30'; }, /real calendar date/],
    [input => { input.store.extra = true; }, /store.extra/],
    [input => { input.policies.faq = 'https://name:password@nordicbrew.example/faq'; }, /without credentials/],
    [input => { input.products = []; }, /at least one sampled item/],
  ]) {
    const input = sample();
    edit(input);
    assert.throws(() => run(input), expected);
  }
});

test('CSV protects dangerous starting characters and HTML treats supplied text as data', () => {
  for (const first of ['=', '+', '-', '@', '\t', '\r']) {
    const raw = first + 'label';
    assert.equal(encodeCsvCell(raw), first === '\r' ? '"' + "'" + raw + '"' : "'" + raw);
  }
  assert.equal(encodeCsvCell('  =value'), "'  =value");
  assert.equal(encodeCsvCell('one, "two"'), '"one, ""two"""');

  const input = sample();
  input.products[0].title = '=EXAMPLE <img src=x>';
  const report = run(input);
  assert.ok(buildCsv(report).includes("'=EXAMPLE <img src=x>"));
  const dashboard = buildDashboard(report);
  assert.ok(dashboard.includes('=EXAMPLE &lt;img src=x&gt;'));
  assert.ok(!dashboard.includes('<img src=x>'));
});
