import { money, reportCss, bars, cards, cents, csv, currencyCode, day, delimited, esc, groups, label, page, panel, pct, requireRows, run, safeUrl, table } from './runtime.mjs';

const fields = ['id', 'title', 'description', 'price', 'availability', 'gtin', 'mpn', 'brand', 'link', 'image_link', 'google_product_category', 'condition', 'availability_date'];
const allowed = ['in_stock', 'out_of_stock', 'preorder', 'backorder'];
const editorial = /\b(?:free shipping|buy now|best price|limited time offer|sale ends today)\b/gi;
const width = text => [...text].length;
const compact = text => text.replace(/\s+/g, ' ').trim();
const numberAndCurrency = /^([A-Za-z]{3})\s+(\d+(?:[.,]\d{1,2})?)$|^(\d+(?:[.,]\d{1,2})?)\s*([A-Za-z]{3})$/;

function validGtin(value) {
  if (!/^(?:\d{8}|\d{12,14})$/.test(value) || /^0+$/.test(value)) return false;
  const check = [...value.slice(0, -1)].reverse().reduce((total, char, index) => total + Number(char) * (index % 2 ? 1 : 3), 0);
  return (10 - check % 10) % 10 === Number(value.at(-1));
}

function offerPrice(value) {
  const candidate = value.match(numberAndCurrency);
  if (!candidate) return null;
  const currency = (candidate[1] ?? candidate[4]).toUpperCase();
  const amount = (candidate[2] ?? candidate[3]).replace(',', '.');
  try {
    return currencyCode(currency) && cents(amount) > 0 ? (cents(amount) / 100).toFixed(2) + ' ' + currency : null;
  } catch { return null; }
}

await run(input => {
  const source = requireRows(csv(input, fields)).map(row => Object.fromEntries(fields.map(key => [key, row[key].trim()])));
  const ids = groups(source, row => row.id);
  const findings = [], clean = [];
  let initiallyPassing = 0, autoFixedItems = 0;
  for (const [index, row] of source.entries()) {
    const current = [];
    const finding = (field, action, after, note) => current.push({ record: index + 2, id: row.id, field, action, before: row[field], after, note });
    const adjusted = { ...row };
    const change = (field, value, note) => {
      adjusted[field] = value;
      if (value !== row[field]) finding(field, 'Normalized', value, note);
    };
    const hold = (field, note) => finding(field, 'Held', '', note);
    if (!row.id || width(row.id) > 50 || ids.get(row.id).length !== 1 || /[\s\x00-\x1f]/.test(row.id)) hold('id', 'Provide a unique and stable ID up to 50 characters');
    let title = compact(row.title.replace(editorial, '').replace(/^[-:·|\s]+|[-:·|\s]+$/g, ''));
    if (/\p{Lu}/u.test(title) && !/\p{Ll}/u.test(title)) title = title.split(' ').map((word, index) => {
      if (/\d/.test(word)) return word;
      return index === 0 ? word[0] + word.slice(1).toLowerCase() : word.toLowerCase();
    }).join(' ');
    if (width(title) > 150) title = [...title].slice(0, 151).join('').replace(/\s+\S*$/, '').trim();
    if (!title || width(title) > 150) hold('title', 'Provide an accurate product title up to 150 characters');
    else change('title', title, 'Normalize editorial formatting and strip promotional claims');
    const description = compact(row.description);
    if (!description || width(description) > 5000) hold('description', 'Provide a product description up to 5,000 characters');
    else change('description', description, 'Normalize line breaks and spacing');
    const price = offerPrice(row.price);
    if (!price) hold('price', 'Provide a positive price and explicit ISO currency');
    else change('price', price, 'Format amount and currency');
    const stock = row.availability.toLowerCase().replace(/[\s-]+/g, '_');
    if (!allowed.includes(stock)) hold('availability', 'Confirm availability against the landing page');
    else change('availability', stock, 'Use the canonical Google availability spelling');
    if (['preorder', 'backorder'].includes(stock)) {
      try { day(row.availability_date, 'availability_date'); }
      catch { hold('availability_date', 'Provide the customer-facing availability date in YYYY-MM-DD'); }
    }
    const gtin = row.gtin.replace(/[ -]/g, '');
    if (gtin && !validGtin(gtin)) hold('gtin', 'Verify the manufacturer-issued GTIN and check digit');
    else change('gtin', gtin, 'Remove GTIN separators without changing digits');
    if (row.mpn && (width(row.mpn) > 70 || /[\x00-\x1f]/.test(row.mpn))) hold('mpn', 'Verify the manufacturer part number, up to 70 characters');
    if (!gtin && (!row.mpn || !row.brand)) hold('mpn', 'Supply assigned brand and MPN, or verify product-specific exemption');
    if (!row.brand || width(row.brand) > 70) hold('brand', 'Confirm the assigned brand, up to 70 characters');
    if (!safeUrl(row.link)) hold('link', 'Provide the canonical HTTPS landing page');
    if (!safeUrl(row.image_link)) hold('image_link', 'Confirm a verified HTTPS image URL');
    if (!/^(?:[1-9]\d{0,8}|[^>]+(?:\s>\s[^>]+)+)$/.test(row.google_product_category)) hold('google_product_category', 'Confirm the Google taxonomy path or ID');
    const condition = row.condition.toLowerCase();
    if (!['new', 'refurbished', 'used'].includes(condition)) hold('condition', 'Confirm new, refurbished or used condition');
    else change('condition', condition, 'Normalize condition spelling');
    if (!current.some(item => item.action === 'Held')) {
      clean.push(adjusted);
      if (current.length) autoFixedItems++;
      else initiallyPassing++;
    }
    findings.push(...current);
  }
  const meta = clean.filter(row => ['in_stock', 'out_of_stock'].includes(row.availability)).map(row => ({ ...row, availability: row.availability.replaceAll('_', ' ') }));
  const held = source.length - clean.length;
  const report = { inputRows: source.length, initiallyPassing, passRate: pct(initiallyPassing, source.length), cleanRows: clean.length,
    metaRows: meta.length, heldRows: held, autoFixedItems, findings };
  const priorities = [...groups(findings.filter(item => item.action === 'Held'), item => item.field)]
    .map(([field, items]) => [field.replaceAll('_', ' '), items.length]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en'));
  const title = 'Shopping feed QA';
  const product = clean[0];
  const [amount, currency] = product ? product.price.split(' ') : [];
  const normalized = findings.filter(item => item.action === 'Normalized');
  const repaired = normalized.filter(item => ['title', 'price'].includes(item.field) && clean.some(row => row.id === item.id));
  const changes = (repaired.length ? repaired : normalized).slice(0, 5);
  const stages = [['passed', initiallyPassing], ['auto-fixed', autoFixedItems], ['held', held]];
  const topBlockers = [...priorities].sort(([a, countA], [b, countB]) =>
    countB - countA || Number(b === 'gtin') - Number(a === 'gtin')).slice(0, 4);
  const body = `<div class="first-screen">
    <header class="heading">
      <div><span class="eyebrow">Channel operations · Feed quality gate</span><h1>${esc(title)}</h1></div>
      <div class="channels">${label('Google Merchant Center')} ${label('Meta Commerce (' + meta.length + ' in export)')}</div>
    </header>
    <section class="qa-summary" aria-label="Feed QA results">
      <div class="qa-status">
        <div class="status-track" aria-hidden="true">${stages.filter(([, count]) => count).map(([stage, count]) => `<i class="${stage}" style="flex:${count}"></i>`).join('')}</div>
        <div class="status-legend">${stages.map(([stage, count]) => `<span class="${stage}">${count} ${stage}</span>`).join('')}</div>
      </div>
      ${cards([
        { label: 'Offers checked', value: source.length },
        { label: 'Initial pass rate', value: report.passRate + '%', note: initiallyPassing + ' untouched' },
        { label: 'Ready for review', value: clean.length, note: autoFixedItems + ' auto-repaired · ' + pct(clean.length, source.length) + '% of offers' },
        { label: 'Held for correction', value: held, note: 'Excluded from TSV' },
      ])}
    </section>
    <div class="qa-grid">
      <section class="ad-stage">
        <header class="lineup"><h2 class="eyebrow">Cleaned Google Shopping ad preview</h2>${product ? '<small class="passed">✓ Checked format</small>' : ''}</header>
        ${product ? `<article class="shopping-ad">
          <div class="ad-image">
            <svg viewBox="0 0 220 150" role="img" aria-label="Illustrative catalog product image">
              <ellipse cx="110" cy="132" rx="73" ry="11" fill="#DCE2D7"/>
              <g stroke="#354B3E" stroke-width="2" stroke-linejoin="round" fill="none">
                <path d="M68 55 C45 65 48 109 66 116 M151 55 C174 65 173 109 153 116" stroke-width="5"/>
                <path d="M96 38 V31 Q110 16 124 31 V38"/>
                <path d="M71 43 Q73 37 83 37 H136 Q147 37 149 44 L155 117 Q155 131 143 132 H76 Q64 132 65 117Z" fill="#BCCBB6"/>
                <path d="M70 43 H150 L145 72 Q143 80 135 80 H84 Q76 80 74 72Z" fill="#D9E3D4"/>
                <path d="M94 56 V87 M126 56 V87" stroke-width="5"/><path d="M81 97 H138 V120 H81Z" fill="#CAD7C5"/>
                <path d="M84 103 H135 M67 117 H153" stroke-width="1"/>
              </g>
            </svg>
            <code>${esc(product.id)}</code>${product.gtin ? label('✓ GTIN valid', 'good') : ''}
          </div>
          <div class="ad-copy">
            <small class="muted">Sponsored · Google Shopping</small>
            <h3>${esc(product.title)}</h3>
            <div class="price"><strong>${esc(money(cents(amount), currency))}</strong> <code>${esc(product.price)}</code></div>
            <p>${esc(product.brand)} · <span class="passed">${esc(product.availability)}</span> · ${esc(product.condition)}</p>
            <div class="attribute-checks">${label('Title ✓', 'good')} ${label('Price ISO ✓', 'good')} ${product.gtin ? label('GTIN-' + product.gtin.length + ' ✓', 'good') : label('Brand & MPN ✓', 'good')}</div>
          </div>
        </article>` : '<p>No offers passed the checks for an ad preview.</p>'}
        <footer><code>cleaned-feed.tsv · ${clean.length} rows</code><code>cleaned-meta-feed.tsv · ${meta.length} rows</code></footer>
      </section>
      <section class="diff">
        <header class="lineup"><h2 class="eyebrow">Auto-repaired attribute diff</h2>${label(autoFixedItems + ' offers repaired automatically', 'blue')}</header>
        <div class="diff-labels"><span>Before</span><span>After</span></div>
        <div class="changes">${changes.map(item => `<div class="diff-row">
          <div class="diff-id mono"><b>${esc(item.id)}</b> · ${esc(item.field)}</div>
          <div class="diff-pair"><del>${esc(item.before) || 'Empty'}</del><span aria-hidden="true">→</span><ins>${esc(item.after)}</ins></div>
        </div>`).join('') || '<p>No automatic changes to review.</p>'}</div>
        <div class="blockers"><h2 class="eyebrow">Top rejection blockers (${held} held)</h2>
          <div>${topBlockers.map(([name, count]) => label(name.replaceAll(' ', '_') + ' · ' + count, 'bad')).join('')}</div>
        </div>
      </section>
    </div>
  </div>` + panel('Rejection risk', 'Unresolved checks by attribute', bars(priorities))
    + panel('Hold queue', 'Verify and correct these fields in your source catalog', table(['Offer', 'Attribute', 'Original', 'Next action'],
      findings.filter(item => item.action === 'Held').map(item => [item.id, item.field, item.before || 'Empty', item.note])));
  const css = reportCss + `
body { background: #F7F7F8; color: #111827; --surface: #fff; --line: #E4E4E7; --muted: #62626C; --soft: #F1F2F5; --accent: #2563EB; --pass: #059669; --fix: #2563EB; --hold: #DC2626; }
.first-screen { padding-top: 22px; }
.heading { min-height: 50px; margin-bottom: 14px; }
.channels { display: flex; gap: 7px; flex-wrap: wrap; }
.channels .pill { color: #4B5563; background: white; border: 1px solid var(--line); }
.qa-summary, .diff { background: white; border: 1px solid var(--line); border-radius: 12px; }
.qa-summary { min-height: 112px; padding: 12px 20px; }
.qa-status { display: flex; align-items: center; gap: 20px; margin-bottom: 9px; min-height: 19px; }
.status-track { flex: 1; display: flex; overflow: hidden; gap: 2px; height: 10px; border-radius: 99px; }
.passed { --stage: var(--pass); color: #047857; }
.auto-fixed { --stage: var(--fix); color: #1D4ED8; }
.held { --stage: var(--hold); color: #B91C1C; }
.status-track i, .status-legend span::before { background: var(--stage); }
.status-legend { display: flex; flex-wrap: wrap; gap: 11px; font: 11px var(--font-mono); }
.status-legend span::before { content: ''; display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin: 0 4px 1px 0; }
.metrics { grid-template-columns: repeat(4,minmax(0,1fr)); }
.metric { padding-left: 15px; }
.metric:first-child { padding-left: 0; }
.metric + .metric { border-left: 1px solid var(--line); }
.metric > span { font-size: 11px; color: var(--muted); }
.metric > strong { font-size: 24px; }
.metric:nth-child(3) strong { color: #047857; } .metric:nth-child(4) strong { color: #B91C1C; }
.qa-grid { display: grid; grid-template-columns: minmax(0,.72fr) minmax(0,1.28fr); gap: 20px; margin-top: 18px; }
.ad-stage, .diff { min-height: 548px; padding: 19px 20px; border: 1px solid var(--line); border-radius: 14px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; }
.ad-stage { background: #F1F2F5; }
.ad-stage header small { font: 10px var(--font-mono); white-space: nowrap; }
.shopping-ad { background: white; border-radius: 12px; border: 1px solid #E5E7EB; overflow: hidden; box-shadow: 0 14px 32px -16px rgb(17 24 39 / .14); }
.ad-image { height: 186px; display: grid; place-items: center; background: #F3F4F0; position: relative; }
.ad-image svg { height: 143px; }
.ad-image code { position: absolute; left: 12px; bottom: 9px; color: #4B5563; font-size: 11px; }
.ad-image .pill { position: absolute; right: 10px; top: 10px; }
.ad-copy { padding: 15px 18px; }
.ad-copy h3 { margin: 4px 0; font-size: 17px; font-weight: 600; }
.price strong { font-size: 22px; }
.price code { color: var(--muted); font-size: 11px; margin-left: 4px; }
.ad-copy p { color: #4B5563; font-size: 12px; }
.attribute-checks { border-top: 1px solid var(--line); padding-top: 10px; margin-top: 11px; }
.pill.good { background: #ECFDF5; color: #047857; border: 1px solid #A7F3D0; }
.pill.blue { background: #EFF6FF; color: #1D4ED8; }
.ad-stage footer { display: flex; flex-wrap: wrap; gap: 7px; }
.ad-stage footer code { padding: 3px 6px; border: 1px solid var(--line); border-radius: 4px; background: white; font-size: 10px; }
.diff-labels { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; font: 11px var(--font-mono); color: var(--muted); text-transform: uppercase; margin-top: 5px; }
.changes { flex: 1; display: grid; align-content: start; gap: 7px; }
.diff-row { border: 1px solid var(--line); border-radius: 8px; padding: 5px 8px 7px; min-height: 64px; }
.diff-id { font-size: 10.5px; color: var(--muted); margin-bottom: 4px; }
.diff-id b { color: #111827; }
.diff-pair { display: grid; grid-template-columns: minmax(0,1fr) 20px minmax(0,1fr); align-items: stretch; gap: 5px; }
.diff-pair > span { color: var(--muted); text-align: center; align-self: center; }
.diff-pair del, .diff-pair ins { padding: 5px 7px; border-radius: 4px; font: 12px/1.35 var(--font-mono); }
.diff-pair del { background: #FEF2F2; color: #A31D1D; }
.diff-pair ins { background: #ECFDF5; color: #065F46; font-weight: 600; text-decoration: none; }
.blockers { border: 1px solid #FECACA; background: #FEF2F2; border-radius: 7px; padding: 9px 11px; }
.blockers h2 { color: #991B1B; margin-bottom: 6px; }
.blockers > div { display: flex; gap: 5px; flex-wrap: wrap; }
.pill.bad { background: #FEE2E2; color: #991B1B; font-family: var(--font-mono); }
@media (max-width: 900px) { .qa-grid { grid-template-columns: 1fr; } .qa-status { flex-wrap: wrap; gap: 8px; } .status-track { flex-basis: 100%; } }
@media (max-width: 560px) { .metrics { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 6px; } .metric:nth-child(3) { border: 0; padding-left: 0; } .diff header, .ad-stage header { flex-wrap: wrap; } }
`;
  const feed = rows => delimited(fields, rows.map(row => fields.map(key => row[key])), '\t', false);
  return {
    'cleaned-feed.tsv': feed(clean), 'cleaned-meta-feed.tsv': feed(meta), 'report.json': report,
    'report.html': page({ title, mode: 'canvas', body, css }),
  };
});
