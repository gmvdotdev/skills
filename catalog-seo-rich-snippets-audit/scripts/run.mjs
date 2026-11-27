import { money, reportCss, bars, cents, csv, currencyCode, delimited, esc, groups, label, page, panel, pct, requireRows, run, safeUrl, table } from './runtime.mjs';

const fields = ['handle', 'sku', 'title', 'description', 'seo_title', 'meta_description', 'image_alt', 'price', 'currency', 'availability', 'url', 'image_url', 'brand', 'color'];
const labels = { title: 'Product title', handle: 'Unique handle', sku: 'Unique SKU', image_alt: 'Image alt text',
  meta_description: 'Meta description', seo_title: 'SEO title', description: 'Product description', offer: 'Offer and URLs' };
const availability = { in_stock: 'InStock', out_of_stock: 'OutOfStock', preorder: 'PreOrder', backorder: 'BackOrder' };
const length = input => [...input].length;
const clip = (input, max) => length(input) <= max ? input : [...input].slice(0, max + 1).join('').replace(/\s+\S*$/, '').trim().slice(0, max);

function productOffer(row) {
  try {
    if (!currencyCode(row.currency) || !Object.hasOwn(availability, row.availability) || !safeUrl(row.url) || !safeUrl(row.image_url)) return null;
    return { '@type': 'Offer', price: (cents(row.price) / 100).toFixed(2), priceCurrency: row.currency,
      availability: 'https://schema.org/' + availability[row.availability], url: row.url };
  } catch { return null; }
}

await run(input => {
  const rows = requireRows(csv(input, fields)).map(row => Object.fromEntries(fields.map(key => [key, row[key].trim()])));
  const handles = groups(rows, row => row.handle.toLowerCase());
  const skus = groups(rows, row => row.sku.toLowerCase());
  const findings = [], products = [];
  for (const [index, row] of rows.entries()) {
    const issue = (rule, before, suggested, status = 'Review') => findings.push({
      record: index + 2, handle: row.handle, sku: row.sku, rule, before, suggested, status,
    });
    const validHandle = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.handle) && handles.get(row.handle.toLowerCase()).length === 1;
    const validSku = Boolean(row.sku) && skus.get(row.sku.toLowerCase()).length === 1;
    if (length(row.title) < 12 || length(row.title) > 70) issue('title', row.title, row.title.length > 70 ? clip(row.title, 70) : 'Add verified product details');
    if (!validHandle) issue('handle', row.handle, 'Confirm canonical URL and redirects', 'Resolve');
    if (!validSku) issue('sku', row.sku, 'Confirm the unique SKU in the catalog', 'Resolve');
    if (!row.image_alt) issue('image_alt', '', row.title ? 'Describe the actual image for ' + clip(row.title, 60) : 'Describe the actual image');
    if (!row.meta_description || length(row.meta_description) > 160) issue('meta_description', row.meta_description,
      clip(row.meta_description || (row.description.length >= 70 ? row.description : ''), 155) || 'Write a factual 70–160 character summary');
    if (!row.seo_title || length(row.seo_title) > 60) issue('seo_title', row.seo_title, clip(row.seo_title || row.title, 60) || 'Add a product-specific SEO title');
    if (length(row.description.replace(/<[^>]*>/g, '').trim()) < 70) issue('description', row.description, 'Add materials, dimensions and intended use from product records');
    const offer = productOffer(row);
    if (!offer) issue('offer', [row.price, row.currency, row.availability].join(' · '), 'Confirm price, ISO currency, availability and HTTPS URLs', 'Resolve');
    if (validHandle && validSku && row.title && offer) {
      products.push({
        '@type': 'Product', '@id': row.url + '#product', name: row.title, sku: row.sku, image: [row.image_url],
        ...(row.description ? { description: row.description.replace(/<[^>]*>/g, '').trim() } : {}),
        ...(row.brand ? { brand: { '@type': 'Brand', name: row.brand } } : {}), offers: offer,
      });
    }
  }
  const checkCounts = Object.fromEntries(Object.keys(labels).map(rule => [rule, findings.filter(item => item.rule === rule).length]));
  const score = pct(rows.length * 8 - findings.length, rows.length * 8);
  const flaggedRows = new Set(findings.map(item => item.record)).size;
  const schema = { '@context': 'https://schema.org', '@graph': products };
  const keys = ['record', 'handle', 'sku', 'rule', 'before', 'suggested', 'status'];
  const prioritized = [...findings].sort((a, b) => Number(b.status === 'Resolve') - Number(a.status === 'Resolve') || a.record - b.record);
  const preview = products[0];
  const title = 'Catalog SEO & rich snippets';
  const listing = preview && rows.find(row => row.url === preview.offers.url && row.sku === preview.sku);
  const previewBrand = preview?.brand?.name || (preview && new URL(preview.offers.url).hostname);
  const stock = { in_stock: 'In stock', out_of_stock: 'Out of stock', preorder: 'Preorder', backorder: 'Backorder' };
  const codePreview = preview && {
    '@context': schema['@context'], '@type': preview['@type'], name: preview.name, sku: preview.sku,
    ...(preview.brand ? { brand: preview.brand } : {}), offers: preview.offers,
  };
  const highlighted = codePreview && JSON.stringify(codePreview, null, 2)
    .replace(/"brand": \{\s*"@type": "Brand",\s*"name": ("(?:\\.|[^"\\])*")\s*\}/,
      '"brand": { "@type": "Brand", "name": $1 }')
    .split(/("(?:\\.|[^"\\])*"\s*:|"(?:\\.|[^"\\])*")/g)
    .map((part, i) => i % 2 ? `<span class="${part.endsWith(':') ? 'key' : 'string'}">${esc(part)}</span>` : esc(part)).join('');
  const body = `<div class="first-screen">
    <header class="heading">
      <div><span class="eyebrow">Catalog integrity · Schema.org audit</span><h1>${esc(title)}</h1></div>
      <div class="status-pills">${label(rows.length + ' products')} ${label(products.length + ' schema-ready', 'good')} ${label(findings.length + ' findings', 'warn')}</div>
    </header>
    <div class="seo-grid">
      <div class="seo-summary">
        <section class="serp">
          <header class="lineup"><h2 class="eyebrow">Google rich snippet preview</h2>${preview ? label('✓ Offer & Product Eligible', 'good') : ''}</header>
          ${preview ? `<div class="serp-source">
            <span aria-hidden="true" class="favicon">${esc(previewBrand[0].toUpperCase())}</span>
            <div>${esc(previewBrand)}<small>${esc(preview.offers.url.replaceAll('/', ' › ').replace('https: ›  › ', 'https://'))}</small></div>
          </div>
          <div class="serp-title">${esc(listing.seo_title || preview.name)}</div>
          <p class="offer"><strong>${esc(money(cents(preview.offers.price), preview.offers.priceCurrency))}</strong> ·
            <strong class="availability">${esc(stock[listing.availability])}</strong> · SKU: ${esc(preview.sku)}${preview.brand ? ' · Brand: ' + esc(previewBrand) : ''}</p>
          <p class="snippet">${esc(preview.description || listing.meta_description)}</p>` : '<p>No products passed the offer and identifier checks.</p>'}
        </section>
        <section class="health" aria-label="Catalog health score">
          <div class="gauge">
            <svg viewBox="0 0 136 136" aria-hidden="true"><defs><linearGradient id="finish" x1="0" x2="1" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#2563EB"/><stop offset="1" stop-color="#10B981"/></linearGradient></defs>
              <circle cx="68" cy="68" r="59" fill="none" stroke="#E5E7EB" stroke-width="11"/>
              <circle cx="68" cy="68" r="59" fill="none" stroke="url(#finish)" stroke-width="11" stroke-linecap="round" pathLength="100" stroke-dasharray="${score} 100" transform="rotate(-90 68 68)"/>
            </svg><div><strong>${score}%</strong><span class="eyebrow">Health score</span></div>
          </div>
          <dl>
            <div><dt>Schema-ready products</dt><dd>${products.length} / ${rows.length} <span>${pct(products.length, rows.length)}%</span></dd></div>
            <div><dt>Listings needing review</dt><dd>${flaggedRows}</dd></div>
            <div><dt>Field-level fixes queued</dt><dd>${findings.length} <code>seo-fixes.csv</code></dd></div>
          </dl>
        </section>
      </div>
      <section class="schema" aria-label="Product structured data">
        <header class="lineup mono"><span class="schema-file">product-schema.jsonld</span><span>schema.org/Product</span></header>
        <pre><code>${highlighted || 'No Product nodes exported.'}</code></pre>
        <footer class="mono">${products.length} Product nodes exported in @graph · Canonical PDP markup</footer>
      </section>
    </div>
    <section class="audit-rules">
      <header class="lineup"><h2 class="eyebrow">Checks by audit rule (8 checks × ${rows.length} products)</h2><small class="muted">Failed rows per rule</small></header>
      ${bars(Object.entries(checkCounts).map(([rule, count]) => [labels[rule], count]))}
    </section>
  </div>` + panel('Priority fixes', 'Resolve identifier and offer issues before updating copy', table(
    ['SKU', 'Field', 'Before', 'After review'], prioritized.slice(0, 6).map(item => [
      item.sku, labels[item.rule], item.before || 'Empty', item.suggested,
    ])))
    + panel('Review queue', 'Every finding is included in seo-fixes.csv', table(['SKU', 'Field', 'Status'],
      prioritized.map(item => [item.sku, labels[item.rule], { html: label(item.status, item.status === 'Resolve' ? 'bad' : 'warn') }])));
  const css = reportCss + `
body { background: #F8F9FB; color: #111827; --surface: white; --line: #E4E7EC; --muted: #6B7280; --soft: #E9EEFA; --accent: #2563EB; }
.first-screen { padding-top: 24px; }
.heading { min-height: 54px; margin-bottom: 16px; }
.status-pills { display: flex; gap: 7px; flex-wrap: wrap; }
.pill { font-family: var(--font-mono); color: #374151; background: #F1F3F6; border: 1px solid #E4E7EC; }
.pill.good { color: #166534; background: #ECFDF5; border-color: #BBF7D0; }
.pill.warn { color: #92400E; background: #FFFBEB; border-color: #FDE68A; }
.seo-grid { display: grid; grid-template-columns: minmax(0,1.12fr) minmax(0,1fr); gap: 20px; }
.seo-summary { display: grid; gap: 16px; }
.serp, .health, .audit-rules { background: white; border: 1px solid var(--line); border-radius: 12px; }
.serp { min-height: 230px; padding: 17px 20px; box-shadow: 0 12px 24px -20px rgb(15 23 42 / .22); }
.serp header { border-bottom: 1px solid var(--line); padding-bottom: 11px; margin-bottom: 14px; }
.serp-source { display: flex; gap: 9px; align-items: center; color: #202124; font: 14px/1.35 Arial,sans-serif; }
.favicon { width: 30px; height: 30px; flex: 0 0 30px; display: grid; place-items: center; background: #254936; border-radius: 50%; color: white; }
.serp-source small { display: block; color: #4D5156; font-size: 11px; }
.serp-title { color: #1A0DAB; font: 20px/1.25 Arial,sans-serif; margin-top: 14px; }
.offer { margin: 6px 0; color: #4D5156; font-size: 13px; }
.availability { color: #137333; }
.snippet { color: #4D5156; font: 13px/1.5 Arial,sans-serif; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
.health { display: grid; align-items: center; grid-template-columns: 136px 1fr; gap: 24px; min-height: 196px; padding: 20px 24px; }
.gauge { display: grid; place-items: center; }
.gauge > * { grid-area: 1/1; }
.gauge svg { width: 136px; height: 136px; }
.gauge div { text-align: center; }
.gauge strong { font-size: 28px; font-weight: 600; letter-spacing: -.04em; }
.gauge span { font-size: 9.5px; margin-top: -1px; }
.health dl { margin: 0; }
.health dl div { display: flex; justify-content: space-between; gap: 8px; padding: 10px 0; border-bottom: 1px solid var(--line); font-size: 13px; }
.health dl div:last-child { border: 0; }
.health dd { margin: 0; text-align: right; font-weight: 600; }
.health dd span { color: #137333; margin-left: 5px; }
.health code { margin-left: 5px; font-size: 10px; color: var(--muted); }
.schema { min-width: 0; display: flex; flex-direction: column; min-height: 442px; color: #AAB5C7; background: #0F141E; border: 1px solid rgb(255 255 255 / .08); border-radius: 12px; }
.schema header, .schema footer { padding: 11px 17px; font-size: 11px; }
.schema header { border-bottom: 1px solid rgb(255 255 255 / .08); }
.schema header > span:last-child { color: #86EFAC; }
.schema-file::before { content: ''; display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #64748B; box-shadow: 10px 0 #64748B, 20px 0 #64748B; margin: 0 28px 2px 0; }
.schema pre { flex: 1; margin: 0; padding: 18px 20px; white-space: pre-wrap; font-size: 12.5px; line-height: 1.65; color: #94A3B8; }
.key { color: #7DD3FC; } .string { color: #86EFAC; }
.schema footer { border-top: 1px solid rgb(255 255 255 / .08); }
.audit-rules { margin-top: 18px; min-height: 210px; padding: 16px 20px; }
.audit-rules .bars { grid-template-columns: repeat(2,minmax(0,1fr)); grid-auto-flow: column; grid-template-rows: repeat(4,1fr); gap: 12px 32px; margin-top: 11px; }
.audit-rules .bar-row svg { height: 5px; }
@media (max-width: 900px) { .seo-grid { grid-template-columns: 1fr; } }
@media (max-width: 530px) { .health { grid-template-columns: 1fr; gap: 8px; } .schema header { flex-wrap: wrap; } }
`;
  return {
    'seo-fixes.csv': delimited(keys, findings.map(item => keys.map(key => item[key]))),
    'product-schema.jsonld': schema,
    'report.json': { productsAudited: rows.length, checksPerProduct: 8, score, flaggedRows, totalFindings: findings.length,
      schemaReady: products.length, checkCounts, findings },
    'report.html': page({ title, mode: 'canvas', body, css }),
  };
});
