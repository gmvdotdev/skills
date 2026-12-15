import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { audit } from '../scripts/audit.mjs';
import { catalog, extract } from '../scripts/input.mjs';
import { backlog, dashboard } from '../scripts/render.mjs';

const sample = JSON.parse(await readFile(new URL('../assets/sample-schema-catalog.json', import.meta.url)));
const copy = () => structuredClone(sample.records[0].jsonLd);
const run = (input) => audit(catalog(input), '2026-12-12');
const page = (input) => run(input).report.pages[0];
const codes = (input) => [...page(input).errors, ...page(input).warnings].map((i) => i.code);

test('numeric and string shipping, including zero', () => {
  for (const value of [0, 5.95, '0', '5.95']) {
    const n = copy();
    n.offers.shippingDetails.shippingRate.value = value;
    assert.equal(page(n).score, 100);
  }
  for (const value of [null, '', '5.95x', '-1', false, []]) {
    const n = copy();
    n.offers.shippingDetails.shippingRate.value = value;
    assert.ok(codes(n).includes('SHIPPING_RATE'));
  }
});

test('HTML scanner skips unrelated scripts, comments and attributes and retains bad JSON evidence', () => {
  const html = `<!-- <script type="application/ld+json">bad</script> -->
    <script data-type="application/ld+json">no</script>
    <SCRIPT data-x="a > b" TYPE = 'Application/LD+JSON'>${JSON.stringify(copy())}</SCRIPT>
    <script type=application/ld+json>{</script>`;
  assert.equal(extract(html).length, 2);
  assert.deepEqual(codes({ html }), ['INVALID_JSON_LD']);
  assert.equal(page({ html }).richResultEligibility.both, false);
  assert.deepEqual(extract('<script type="application/ld+json">'.repeat(10000)), ['']);
});

test('resolves @graph references without treating variant nodes as competing blocks', () => {
  const n = copy();
  const offer = { ...n.offers, '@id': '__proto__' };
  n.offers = { '@id': '__proto__' };
  n['@id'] = 'constructor';
  const group = {
    ...n,
    '@type': 'ProductGroup',
    variesBy: 'https://schema.org/size',
    hasVariant: [{ '@id': 'constructor' }],
  };
  delete group['@id'];
  delete group.offers;
  const graph = JSON.parse(JSON.stringify({ '@context': 'https://schema.org', '@graph': [group, n, offer] }));
  assert.equal(page(graph).score, 100);
  assert.deepEqual(page(graph).duplicateBlocks, []);
  assert.equal({}.price, undefined);
});

test('whole catalog, per-URL collisions and patch round trip', () => {
  const { report, patches } = run(sample);
  assert.equal(report.pages.length, 10);
  assert.equal(report.summary.duplicatePages, 2);
  assert.ok(report.pages[5].duplicateBlocks[0].conflicting);
  assert.equal(page(patches[0].patch).score, 100);
  assert.equal(patches.at(-1).patch.hasVariant[1].offers.price, '54.00');
  assert.equal(patches.at(-1).patch.hasVariant[1].size, '300 ml');
  assert.ok(!JSON.stringify(patches).includes('aggregateRating'));
});

test('no invented price or ratings, policy defaults do not change the score', () => {
  const node = copy();
  delete node.offers;
  const { patches, report } = run({ pages: [node], defaults: sample.defaults });
  assert.equal(report.summary.score, page(node).score);
  assert.equal(patches[0].patch.offers.price, 'TODO_REPLACE_PRICE');
  assert.equal(patches[0].patch.offers.shippingDetails.shippingRate.value, '5.95');
  assert.equal(
    run(node).patches[0].patch.offers.shippingDetails.shippingRate.value,
    'TODO_REPLACE_SHIPPING_RATE',
  );
  assert.ok(!('review' in patches[0].patch));
});

test('different markets cannot silently borrow policy defaults', () => {
  const n = copy();
  n.offers.priceCurrency = 'CAD';
  n.offers.hasMerchantReturnPolicy = { applicableCountry: 'CA' };
  delete n.offers.shippingDetails;
  const patched = run({ pages: [n], defaults: sample.defaults }).patches[0].patch.offers;
  assert.equal(patched.shippingDetails.shippingRate.value, 'TODO_REPLACE_SHIPPING_RATE');
  assert.equal(patched.hasMerchantReturnPolicy.returnPolicyCategory, 'TODO_REPLACE_RETURN_CATEGORY');
});

test('ratings are optional, organization ratings are flagged, valid custom scales are respected', () => {
  const node = copy();
  node.aggregateRating = {
    '@type': 'AggregateRating',
    ratingCount: '2',
    ratingValue: 8,
    bestRating: 10,
    worstRating: 0,
  };
  assert.equal(page(node).score, 100);
  const org = { '@type': 'Organization', aggregateRating: node.aggregateRating };
  assert.ok(page({ jsonLd: [org, node] }).antiSpamFlags.includes('SELF_SERVING_ORGANIZATION'));
  delete node.review;
  delete node.aggregateRating;
  assert.equal(page(node).score, 100);
});

test('ISO currency, expiry, GTIN checksum, exact prices and bounded ratings', () => {
  const n = copy();
  assert.equal(page({ jsonLd: n, visiblePrice: 68 }).score, 100);
  n.gtin12 = '111111111111';
  n.offers.priceCurrency = 'ZZZ';
  n.offers.priceValidUntil = '2027-02-29';
  n.aggregateRating.ratingValue = 5.1;
  n.aggregateRating.ratingCount = 1.2;
  const issues = codes({ jsonLd: n, visiblePrice: '68.00000000000001' });
  for (const code of [
    'RATING_RANGE',
    'RATING_COUNT',
    'IDENTIFIER',
    'VALID_UNTIL',
    'CURRENCY',
    'PRICE_MISMATCH',
  ])
    assert.ok(issues.includes(code), code);
});

test('finite, unlimited and no returns have distinct requirements', () => {
  const node = copy(),
    policy = node.offers.hasMerchantReturnPolicy;
  delete policy.merchantReturnDays;
  assert.ok(codes(node).includes('RETURN_DAYS'));
  policy.returnPolicyCategory = 'https://schema.org/MerchantReturnUnlimitedWindow';
  assert.equal(page(node).score, 100);
  policy.returnPolicyCategory = 'https://schema.org/MerchantReturnNotPermitted';
  delete policy.returnFees;
  delete policy.returnMethod;
  assert.equal(page(node).score, 100);
});

test('untrusted HTML and spreadsheet text remain data', () => {
  for (const prefix of ['=', '+', '-', '@', '\t', '\r']) {
    const node = copy();
    node.name = '</pre><script>alert(1)</script>';
    node.sku = prefix + 'CMD("hello")';
    delete node.offers;
    const { report, patches } = run({ url: node.sku, jsonLd: node });
    assert.ok(backlog(report.pages).split('\r\n')[1].startsWith(`"'${prefix}CMD(""hello"")","'${prefix}`));
    assert.ok(!dashboard(report, patches).includes('<script>'));
  }
});

test('an Organization alone cannot earn product points or a fabricated product draft', () => {
  const input = { '@type': 'Organization', aggregateRating: copy().aggregateRating };
  const { report, patches } = run(input);
  assert.equal(report.summary.score, 0);
  assert.ok(report.pages[0].antiSpamFlags.includes('SELF_SERVING_ORGANIZATION'));
  assert.deepEqual(patches, []);
});

test('a missing group can use supplied variants without inventing a price or accepting placeholder axes', () => {
  const { hasVariant } = sample.records.at(-1).jsonLd;
  const n = copy();
  const { patches } = run({ jsonLd: n, variants: hasVariant });
  const patch = patches[0].patch;
  assert.equal(patch['@type'], 'ProductGroup');
  assert.equal(patch.hasVariant[0].offers.price, '38.00');
  assert.ok(codes(patch).includes('VARIES_BY'));
});

test('script-safe draft serialization preserves names and local identifiers', async () => {
  const { patchJson } = await import('../scripts/render.mjs');
  const node = copy();
  node.name = 'Jar </script><script>';
  node['@id'] = '#jar';
  delete node.offers;
  const raw = patchJson(run(node).patches[0].patch);
  assert.ok(!raw.includes('<'));
  assert.equal(JSON.parse(raw).name, node.name);
  assert.equal(JSON.parse(raw)['@id'], '#jar');
});
