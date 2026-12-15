import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { audit } from './audit.mjs';
import { dashboardHtml } from './dashboard.mjs';
import { experimentCapacity, hundredths, modeledGmv } from './experiment-math.mjs';
import { extractHtml } from './html-signals.mjs';
import { encodeCsvCell } from './run.mjs';

const sample = JSON.parse(await readFile(new URL('../assets/sample-pdp-teardown.json', import.meta.url), 'utf8'));
const total = numbers => numbers.reduce((sum, number) => sum + number, 0);

function signal(report, id) {
  return report.pillarScores.flatMap(pillar => pillar.signals).find(item => item.id === id);
}

test('the seven pillar rubrics account for every point and rank the sample gaps by ICE', () => {
  const result = audit(sample, 'json');
  assert.deepEqual(result.pillarScores.map(pillar => pillar.maxPoints), [18, 16, 15, 15, 14, 12, 10]);
  for (const pillar of result.pillarScores) {
    assert.equal(total(pillar.signals.map(check => check.maxPoints)), pillar.maxPoints);
    assert.equal(total(pillar.signals.map(check => check.earnedPoints)), pillar.earnedPoints);
  }
  assert.equal(result.overallScore, 64);
  assert.equal(total(result.pillarScores.map(pillar => pillar.earnedPoints)), result.overallScore);
  const tests = result.abTestRoadmap;
  assert.equal(tests.length, 10);
  assert.deepEqual(tests.slice(0, 3).map(item => item.hypothesisId), ['sticky-mobile-cta', 'delivery-near-cta', 'returns-near-cta']);
  for (const [index, item] of tests.entries()) {
    assert.equal(item.rank, index + 1);
    assert.equal(item.iceScore, item.impact * item.confidence * item.ease / 10);
    assert.ok(index === 0 || tests[index - 1].iceScore >= item.iceScore);
    assert.ok(item.modeledMonthlyGmv.lowCents <= item.modeledMonthlyGmv.baseCents);
  }
});

test('sample sizing matches the independent two-proportion reference calculation', () => {
  const p0 = 0.0235;
  const p1 = 0.0282;
  const pooled = (p0 + p1) / 2;
  const reference = (1.96 * Math.sqrt(2 * pooled * (1 - pooled)) + 0.84 * Math.sqrt(p0 * (1 - p0) + p1 * (1 - p1))) ** 2 / (p1 - p0) ** 2;
  assert.ok(reference > 17873 && reference < 17874);
  const capacity = experimentCapacity(42000, 235n);
  assert.equal(capacity.sessionsPerVariant, Math.ceil(reference));
  assert.equal(capacity.estimatedRuntimeDays, 26);
  assert.equal(capacity.recommendedMethod, 'ab-test');
  assert.equal(experimentCapacity(25535, 235n).estimatedRuntimeDays, 42);
  assert.equal(experimentCapacity(25534, 235n).recommendedMethod, 'sequential-ship-and-measure');
  assert.equal(experimentCapacity(0, 235n).estimatedRuntimeDays, null);
  assert.equal(experimentCapacity(300, 235n).estimatedRuntimeDays, 3575);
  assert.equal(experimentCapacity(42000, 0n).recommendedMethod, 'measure-baseline');
  assert.equal(experimentCapacity(42000, 8500n).sessionsPerVariant, null);
});

test('revenue rounds exact fractions of a cent and preserves amounts above safe integer range', () => {
  assert.equal(modeledGmv(42000, 235n, 7650n), 7550550);
  assert.equal(modeledGmv(42000, 235n, 7650n, 150), 113258);
  assert.equal(modeledGmv(42000, 235n, 7650n, 350), 264269);
  assert.equal(modeledGmv(1, 5000n, 1n), 1);
  assert.equal(modeledGmv(1, 4900n, 1n), 0);
  assert.equal(modeledGmv(100, 9900n, 100n, 350), 100);
  assert.equal(modeledGmv(1_000_000_000, 5000n, hundredths('123456789012345.67', 'AOV')), '6172839450617283500000000');
  assert.equal(modeledGmv(null, 235n, 7650n, 150), null);
});

test('HTML recognizes static evidence, ignores inactive markup and leaves unknowns ungraded', () => {
  const html = `<!doctype html><link href="/hero.webp" as=image rel=preload>
    <link href="https://shop.example/p" rel=canonical><meta itemprop=price content=68.00>
    <!-- <meta itemprop=price content=900.00> -->
    <script src="//widgets.external.example/reviews.js"></script><script src=/theme.js></script>
    <script>const ignored = '<h1>Fake</h1>';</script>
    <template><button data-pdp-cta=buy>Wrong</button></template>
    <h1>Light &amp; <em>Calm</em></h1><button><span>Add to basket</span></button>
    <img data-pdp-gallery=hero src="/hero.webp"><img data-pdp-gallery=scale data-pdp-below-fold loading=lazy>
    <div data-pdp-signal=verified-review-count data-pdp-value=12></div>`;
  const result = audit({ html }, 'html');
  assert.equal(result.inputMode, 'html');
  assert.equal(result.product.name, 'Light & Calm');
  assert.equal(result.product.ctaLabel, 'Add to basket');
  assert.equal(result.product.priceCents, 6800);
  assert.equal(result.grade, null);
  assert.equal(result.experimentCapacity.recommendedMethod, 'measure-baseline');
  assert.equal(signal(result, 'third-party-scripts').value, 1);
  assert.equal(signal(result, 'hero-preload').status, 'pass');
  assert.equal(signal(result, 'gallery-lazy').status, 'pass');
  assert.equal(signal(result, 'verified-review-count').value, 12);
  assert.equal(signal(result, 'lcp-seconds').status, 'unknown');
  assert.equal(result.abTestRoadmap.length, 0);
});

test('structured evidence overrides HTML, threshold boundaries are inclusive, and hostile keys stay inert', () => {
  const html = `<div data-pdp-signal=__proto__></div><div data-pdp-signal=constructor></div>
    <div data-pdp-signal=hero-preload></div><div data-pdp-signal=sticky-mobile-cta></div>`;
  const parsed = extractHtml(html);
  assert.equal(Object.getPrototypeOf(parsed.signals), null);
  assert.equal(parsed.signals.__proto__, true);
  const result = audit({ html, signals: [
    { id: 'hero-preload', value: null }, { id: 'sticky-mobile-cta', value: false },
    { id: 'tap-target-px', value: 44 }, { id: 'lcp-seconds', value: 2.5 },
    { id: 'cls', value: 0.10 }, { id: 'third-party-scripts', value: 12 },
  ] }, 'json');
  assert.equal(signal(result, 'hero-preload').status, 'unknown');
  assert.equal(signal(result, 'sticky-mobile-cta').status, 'gap');
  for (const id of ['tap-target-px', 'lcp-seconds', 'cls', 'third-party-scripts']) assert.equal(signal(result, id).status, 'pass');
  assert.throws(() => audit({ signals: [{ id: '__proto__', value: true }] }, 'json'), /known id/);
  assert.throws(() => audit({ signals: [{ id: 'cls', value: 0 }, { id: 'cls', value: 0 }] }, 'json'), /Duplicate signal/);
});

test('malformed and repetitive markup terminates without treating raw text as evidence', () => {
  const noise = '<x a="'.repeat(100_000);
  const result = extractHtml(`<script>${'</scripted>'.repeat(100_000)}</script><h1>Actual</h1>${noise}`);
  assert.equal(result.product.name, 'Actual');
  assert.equal(Object.keys(result.signals).length, 0);
});

test('spreadsheet cells neutralize formula prefixes and preserve quoted fields', () => {
  assert.equal(encodeCsvCell('=SUM(1,2)'), `"'=SUM(1,2)"`);
  for (const prefix of ['=', '+', '-', '@', '\t', '\r', '  =']) {
    const encoded = encodeCsvCell(prefix + 'payload');
    assert.ok(encoded.startsWith("'") || encoded.startsWith(`"'`), encoded);
  }
  assert.equal(encodeCsvCell('quote, "inside"'), '"quote, ""inside"""');
  assert.equal(encodeCsvCell('12.40'), '12.40');
});

test('dashboard content escapes merchant text and never embeds the supplied page', () => {
  const result = audit({ product: { name: '<img src=x onerror=alert(1)>' }, html: '<h1>Original content</h1>', signals: [
    { id: 'sticky-mobile-cta', value: false, hypothesis: '<em>Merchant wording</em>' },
  ] }, 'json');
  const page = dashboardHtml(result);
  assert.ok(page.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(page.includes('&lt;em&gt;Merchant wording&lt;/em&gt;'));
  assert.ok(!page.includes('<img src=x onerror=alert(1)>'));
  assert.ok(!page.includes('<h1>Original content</h1>'));
});
