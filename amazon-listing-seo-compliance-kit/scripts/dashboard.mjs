const riskLabels = { high: 'High', medium: 'Medium', low: 'Low' };
const escapeCharacters = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const number = new Intl.NumberFormat('en-US');
const esc = value => String(value).replace(/[&<>"']/g, character => escapeCharacters[character]);

function listingRow(item, limit) {
  const items = item.issues.map(({ field, message, fix }) => `<li><strong>${esc(field)}</strong> ${esc(message)} <span>${esc(fix)}</span></li>`).join('');
  return `<tr role="row">
    <th scope="row" role="rowheader"><strong class="listing-id">${esc(item.asin)}</strong><small>${esc(item.sku)}</small></th>
    <td role="cell"><span class="mobile-label">Category</span>${esc(item.category || '—')}</td>
    <td role="cell"><span class="mobile-label">Score</span><strong>${item.score}</strong><span class="quiet"> / 100 · ${item.grade}</span></td>
    <td role="cell"><span class="mobile-label">Risk</span><span class="badge ${item.suppressionRisk}">${riskLabels[item.suppressionRisk]}</span></td>
    <td role="cell" class="bytes"><span class="mobile-label">Bytes</span><span class="${item.originalBackendBytes > limit ? 'over' : ''}">${number.format(item.originalBackendBytes)}</span> <span class="quiet">→</span> ${item.optimizedBackendBytes}</td>
    <td role="cell" class="listing-action">
      <details>
        <summary>${esc(item.topComplianceFix)}</summary>
        <p class="listing-title">${esc(item.title || 'Title missing')}</p>
        <dl class="detail-scores">
          <div><dt>Title</dt><dd>${item.scores.title} / 25</dd></div>
          <div><dt>Bullets</dt><dd>${item.scores.bullets} / 25</dd></div>
          <div><dt>Search terms</dt><dd>${item.scores.backend} / 25</dd></div>
          <div><dt>Compliance</dt><dd>${item.scores.compliance} / 25</dd></div>
        </dl>
        ${items ? '<ul class="issue-list">' + items + '</ul>' : ''}
        <p><strong>Suggested search terms</strong><br>${esc(item.optimizedBackendKeywords || 'None')}</p>
      </details>
    </td>
  </tr>`;
}

export function renderDashboard(report) {
  const { backendByteLimit: limit, asins, summary, suppressionRiskCounts: riskCounts } = report;
  const overflow = asins.filter(item => item.originalBackendBytes > limit)
    .sort((a, b) => b.originalBackendBytes - a.originalBackendBytes);
  const riskItems = Object.entries(riskLabels).map(([risk, label]) => `
    <li><span><i class="${risk}"></i> ${label}</span><strong>${number.format(riskCounts[risk])}</strong></li>`).join('');
  const riskSegments = Object.keys(riskLabels).filter(risk => riskCounts[risk] > 0)
    .map(risk => `<span class="${risk}" style="flex-grow:${riskCounts[risk]}"></span>`).join('');
  const overflowItems = overflow.slice(0, 3).map(item => `
    <li><strong>${esc(item.asin)}</strong><span><b class="over">${number.format(item.originalBackendBytes)}</b> <span class="quiet">→</span> ${item.optimizedBackendBytes} bytes</span></li>`).join('');
  const priority = { high: 0, medium: 1, low: 2 };
  const rows = [...asins].sort((a, b) => priority[a.suppressionRisk] - priority[b.suppressionRisk] || a.score - b.score)
    .map(item => listingRow(item, limit)).join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <title>Amazon listing audit</title>
  <style>
    :root {
      color-scheme: light;
      --canvas: #f7f5ef;
      --paper: #fffefa;
      --ink: #242622;
      --muted: #565a52;
      --line: #e2ddd1;
      --amber: #f4b044;
      --amber-soft: #fae8c8;
      --high: #9c3828;
      --medium: #865005;
      --low: #34634a;
    }
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--canvas);
      color: var(--ink);
      font: 15px/1.5 system-ui, sans-serif;
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    h1, h2, p, ul, dl, dd { margin: 0; }
    a { color: inherit; }
    a:focus-visible, summary:focus-visible { outline: 2px solid var(--medium); outline-offset: 4px; }
    .wrap { width: min(100% - 80px, 1152px); margin-inline: auto; }
    .masthead { background: var(--paper); border-bottom: 1px solid var(--line); }
    .masthead .wrap { min-height: 58px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .masthead strong { display: flex; align-items: center; gap: 10px; font-size: 14px; }
    .mark { display: inline-block; width: 15px; height: 15px; border: 3px solid var(--ink); border-radius: 50%; box-shadow: inset 0 0 0 5px var(--amber); }
    .quiet { color: var(--muted); }
    .masthead .quiet { font-size: 12px; }
    main { padding-block: 35px 52px; }
    .intro { display: flex; justify-content: space-between; align-items: end; gap: 18px; margin-bottom: 24px; }
    .intro h1 { font: 500 clamp(2.75rem, 5vw, 4rem)/.99 Georgia, serif; letter-spacing: -.055em; }
    .intro p { margin-top: 12px; max-width: 58ch; color: var(--muted); }
    .jump { flex-shrink: 0; padding: 8px 13px; border: 1px solid #c7b996; border-radius: 6px; font-size: 13px; font-weight: 650; text-decoration: none; }
    .jump:hover { background: var(--amber-soft); }
    .metrics, .overview { display: grid; gap: 12px; }
    .metrics { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .metric, .panel { border: 1px solid var(--line); border-radius: 8px; background: var(--paper); }
    .metric { display: grid; gap: 3px; padding: 14px 17px; }
    .metric.featured { background: var(--amber-soft); border-color: #e7c68e; }
    .metric dt { font-size: 13px; font-weight: 650; }
    .metric dd strong { font: 500 clamp(1.95rem, 4vw, 2.85rem)/1.05 Georgia, serif; letter-spacing: -.05em; }
    .metric small { display: block; margin-top: 3px; font-size: 12px; color: var(--muted); }
    .overview { grid-template-columns: minmax(0, .85fr) minmax(0, 1.15fr); margin-top: 12px; }
    .panel { padding: 17px; }
    .panel h2, .listings h2 { font: 500 1.55rem/1.12 Georgia, serif; letter-spacing: -.025em; }
    .panel p { color: var(--muted); font-size: 13px; margin-top: 4px; }
    .risk-bar { display: flex; gap: 3px; height: 13px; margin: 14px 0 7px; border-radius: 3px; }
    .risk-bar span { min-width: 0; border-radius: 2px; }
    .risk-bar .high, .risk-key .high { background: #b24735; }
    .risk-bar .medium, .risk-key .medium { background: var(--amber); }
    .risk-bar .low, .risk-key .low { background: #74a485; }
    .risk-key, .overflow-list { padding: 0; list-style: none; font-size: 13px; }
    .risk-key li, .overflow-list li { display: flex; justify-content: space-between; gap: 10px; padding-top: 6px; }
    .risk-key i { display: inline-block; vertical-align: 1px; width: 8px; height: 8px; margin-right: 5px; border-radius: 2px; }
    .overflow-list { margin-top: 10px; }
    .overflow-list li { padding: 5px 0; border-top: 1px solid var(--line); }
    .over { color: var(--high); font-weight: 650; }
    .listings { margin-top: 24px; }
    .section-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; margin-bottom: 9px; }
    .section-head p { color: var(--muted); font-size: 12px; }
    table { width: 100%; table-layout: fixed; border-collapse: collapse; background: var(--paper); text-align: left; font-size: 13px; }
    thead { background: #eeeae0; }
    th, td { padding: 9px 11px; border-bottom: 1px solid var(--line); vertical-align: top; }
    thead th { font-size: 12px; color: var(--muted); }
    thead th:nth-child(1) { width: 15%; }
    thead th:nth-child(2) { width: 13%; }
    thead th:nth-child(3) { width: 10%; }
    thead th:nth-child(4) { width: 9%; }
    thead th:nth-child(5) { width: 10%; }
    .listing-id, td strong { font-weight: 680; }
    th small { display: block; color: var(--muted); font-weight: 400; white-space: pre-wrap; }
    .badge { display: inline-block; padding: 2px 7px; border-radius: 4px; font-size: 11px; font-weight: 700; }
    .badge.high { background: #f7e3dd; color: var(--high); }
    .badge.medium { background: #f9ebd0; color: var(--medium); }
    .badge.low { background: #e6f0e6; color: var(--low); }
    summary { cursor: pointer; }
    details p, .detail-scores, .issue-list { margin-top: 9px; }
    .listing-title { white-space: pre-wrap; }
    .detail-scores { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 12px; }
    .detail-scores div { display: flex; flex-wrap: wrap; gap: 4px; }
    .issue-list { padding-left: 18px; }
    .issue-list li { margin-bottom: 5px; }
    .issue-list span { color: var(--muted); }
    .mobile-label { display: none; }
    footer { margin-top: 16px; color: var(--muted); font-size: 12px; }
    @media (max-width: 780px) {
      .wrap { width: calc(100% - 34px); }
      .intro { align-items: start; }
      .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .overview { grid-template-columns: minmax(0, 1fr); }
      table, tbody { display: block; background: transparent; }
      thead { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
      tr { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px 8px; padding: 12px; margin-bottom: 8px; background: var(--paper); border: 1px solid var(--line); border-radius: 6px; }
      th, td { display: block; padding: 0; border: 0; }
      tbody th { grid-column: span 2; }
      tbody th small { font-size: 11px; }
      .listing-action { grid-column: 1 / -1; padding-top: 7px; border-top: 1px solid var(--line); }
      .mobile-label { display: block; font-size: 11px; color: var(--muted); }
    }
    @media (max-width: 520px) {
      main { padding-top: 25px; }
      .intro { display: block; margin-bottom: 16px; }
      .intro p { margin-top: 9px; font-size: 14px; }
      .jump { display: inline-block; margin-top: 11px; padding-block: 5px; }
      .metrics, .overview { gap: 8px; }
      .overview { margin-top: 8px; }
      .metric { padding: 11px 13px; }
      .metric dt { font-size: 12px; }
      .panel { padding: 13px; }
      .section-head { align-items: start; flex-direction: column; gap: 3px; }
    }
  </style>
</head>
<body>
  <header class="masthead">
    <div class="wrap"><strong><span class="mark" aria-hidden="true"></span> Catalog review</strong><span class="quiet">Local · Read-only</span></div>
  </header>
  <main class="wrap">
    <header class="intro">
      <div><h1>Amazon listing audit</h1><p>See which listings need attention and find search terms that fit Amazon’s ${limit}-byte limit.</p></div>
      <a class="jump" href="#listings">Review listings ↓</a>
    </header>
    <dl class="metrics" aria-label="Catalog overview">
      <div class="metric featured"><dt>Average score</dt><dd><strong>${number.format(summary.averageScore)}</strong> / 100<small>Across four checks</small></dd></div>
      <div class="metric"><dt>Listings reviewed</dt><dd><strong>${number.format(summary.listingCount)}</strong><small>${number.format(summary.cleanListingCount)} with no flags</small></dd></div>
      <div class="metric"><dt>High suppression risk</dt><dd><strong>${number.format(riskCounts.high)}</strong><small>Medical or pesticide claims</small></dd></div>
      <div class="metric"><dt>Search-term overflow</dt><dd><strong>${number.format(summary.backendOverflowCount)}</strong><small>Listings over ${limit} bytes</small></dd></div>
    </dl>
    <div class="overview">
      <section class="panel" aria-labelledby="risk-heading">
        <h2 id="risk-heading">Suppression risk</h2>
        <p>Listings grouped by their most serious flag.</p>
        <div class="risk-bar" aria-hidden="true">${riskSegments}</div>
        <ul class="risk-key">${riskItems}</ul>
      </section>
      <section class="panel" aria-labelledby="overflow-heading">
        <h2 id="overflow-heading">Backend byte overflow</h2>
        <p>${number.format(summary.originalBackendBytes)} → ${number.format(summary.optimizedBackendBytes)} total UTF-8 bytes after the rewrite.</p>
        ${overflowItems ? '<ul class="overflow-list" aria-label="Up to three largest overflows">' + overflowItems + '</ul>' : '<p>No listings exceed the byte limit.</p>'}
      </section>
    </div>
    <section class="listings" id="listings" aria-labelledby="listings-heading">
      <header class="section-head"><h2 id="listings-heading">Listing compliance</h2><p>Open a finding to see the details and suggested search terms.</p></header>
      <table role="table" aria-labelledby="listings-heading">
        <thead role="rowgroup"><tr role="row">
          <th scope="col" role="columnheader">ASIN / SKU</th><th scope="col" role="columnheader">Category</th>
          <th scope="col" role="columnheader">Score</th><th scope="col" role="columnheader">Risk</th>
          <th scope="col" role="columnheader">Bytes</th><th scope="col" role="columnheader">First action</th>
        </tr></thead>
        <tbody role="rowgroup">${rows}</tbody>
      </table>
    </section>
    <footer>Review suggested changes against your marketplace and product category before publishing.</footer>
  </main>
</body>
</html>
`;
}
