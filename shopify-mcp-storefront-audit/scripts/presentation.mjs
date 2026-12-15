const csvHeaders = ['priority', 'pillar', 'affected_scope', 'issue', 'recommended_fix', 'expected_points_gain', 'owner_surface'];

export function encodeCsvCell(value) {
  const raw = String(value ?? '');
  const safe = /^\s*[=+\-@\t\r]/u.test(raw) ? "'" + raw : raw;
  return /[,"\r\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe;
}

export function buildCsv(report) {
  const rows = report.findings.map(finding => [
    finding.priority,
    finding.pillar,
    finding.affectedItems.map(({ title, sku, sampleRow }) => {
      if (sampleRow === null) return title;
      return (title?.trim() ? title : 'Sample row ' + sampleRow) + (sku ? ' · ' + sku : '');
    }).join(' | '),
    finding.issue,
    finding.recommendedFix,
    finding.expectedPointsGain.toFixed(2),
    finding.ownerSurface,
  ]);
  return [csvHeaders, ...rows].map(row => row.map(encodeCsvCell).join(',')).join('\r\n') + '\r\n';
}

const htmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, character => htmlEntities[character]);
const points = value => value.toFixed(2).replace(/\.?0+$/, '');

const styles = `
:root{color-scheme:light;--page:#f4f5f1;--paper:#fff;--ink:#18231e;--muted:#4c5c54;--line:#dce3dc;--green:#226749;--green-wash:#ecf4ee;--amber:#74430e;--amber-wash:#fbefda;--red:#893d36;--red-wash:#fbeeea}
*{box-sizing:border-box}
body{margin:0;background:var(--page);color:var(--ink);font:15px/1.5 system-ui,-apple-system,BlinkMacSystemFont,sans-serif;overflow-wrap:anywhere}
h1,h2,h3,p{margin:0}
h2{font-size:21px;letter-spacing:-.035em}
h3{font-size:15px;line-height:1.4}
.shell{max-width:1224px;margin:0 auto;padding:0 32px}
.top{border-bottom:1px solid var(--line);background:var(--paper)}
.top .shell{min-height:57px;display:flex;justify-content:space-between;align-items:center;gap:12px}
.wordmark{display:flex;align-items:center;gap:9px;font-size:14px;font-weight:750}
.mark{flex:none;display:grid;place-items:center;width:24px;height:24px;color:#fff;background:#234934;border-radius:6px}
.top-note,.eyebrow,.number,th:first-child{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-variant-numeric:tabular-nums}
.top-note,.eyebrow{font-size:11px;font-weight:700;letter-spacing:.065em}
.top-note{color:var(--muted);text-align:right}
main.shell{padding-top:26px;padding-bottom:40px}
.hero{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:20px;padding:26px 30px;border-radius:20px;background:#1c3528;color:#f6fbf6}
.hero .eyebrow{color:#b6d7bf;text-transform:uppercase}
h1{margin:5px 0 7px;font-size:clamp(28px,4vw,47px);letter-spacing:-.063em;line-height:1.04}
.hero-meta{color:#d3e6d8;font-size:13px}
.hero-meta span{display:inline-block;margin-right:12px}
.score-card{display:flex;align-items:center;gap:16px;min-width:0}
.ring{position:relative;display:grid;place-items:center;width:98px;aspect-ratio:1;flex:none;border-radius:50%;background:conic-gradient(#a9dbb8 var(--score),#426151 0)}
.ring::before{content:"";position:absolute;inset:6px;background:#1c3528;border-radius:50%}
.ring-label{position:relative;text-align:center;line-height:1.1}
.ring-label strong{display:block;font-size:25px;letter-spacing:-.06em;font-variant-numeric:tabular-nums}
.ring-label small{font-size:11px;color:#d3e6d8}
.score-caption{font-size:13px;font-weight:750}
.score-caption span{display:block;margin-top:2px;color:#d3e6d8;font-size:12px;font-weight:450}
.panel{background:var(--paper);border:1px solid var(--line);border-radius:16px;min-width:0}
.summary{margin:16px 0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
.stat{padding:13px 18px;min-width:0}
.stat+.stat{border-left:1px solid var(--line)}
.stat strong{display:block;font-size:21px;line-height:1.12;letter-spacing:-.04em;font-variant-numeric:tabular-nums}
.stat span{display:block;margin-top:3px;color:var(--muted);font-size:12px}
.columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}
.panel-body{padding:19px 20px}
.section-sub{color:var(--muted);font-size:13px;margin:3px 0 13px}
.pillar-list,.action-list,.notes{list-style:none;margin:0;padding:0}
.pillar-row{padding:7px 0}
.pillar-line{display:flex;gap:8px;justify-content:space-between;align-items:baseline;margin-bottom:4px}
.pillar-line strong{font-size:13px}
.pillar-line span{font-size:12px;color:var(--muted);white-space:nowrap}
progress{width:100%;height:6px;display:block;border:0;border-radius:999px;background:#e8eee9;color:var(--green)}
progress::-webkit-progress-bar{background:#e8eee9;border-radius:999px}
progress::-webkit-progress-value{background:var(--green);border-radius:999px}
progress::-moz-progress-bar{background:var(--green);border-radius:999px}
.action-list li,.notes li{padding:10px 0;border-top:1px solid var(--line)}
.action-head{display:flex;align-items:start;gap:8px;justify-content:space-between}
.action-head .tag{flex:none;white-space:nowrap;font-variant-numeric:tabular-nums}
.action-list p,.notes li{font-size:13px;color:var(--muted)}
.action-list p{margin-top:3px}
.tag{display:inline-block;border-radius:6px;padding:2px 6px;color:var(--green);background:var(--green-wash);font-size:11px;font-weight:750;line-height:1.5}
.tag.blocked,.tag.critical{color:var(--red);background:var(--red-wash)}
.tag.partial,.tag.unknown{color:var(--amber);background:var(--amber-wash)}
.stack{margin-top:16px}
table{border-collapse:collapse;table-layout:fixed;width:100%;text-align:left}
thead{background:#f3f6f3}
th,td{border-bottom:1px solid var(--line);padding:9px 8px;vertical-align:top;font-size:13px}
thead th{font-size:11px;color:var(--muted);letter-spacing:.03em}
tbody th{text-align:left;font-weight:650}
tbody tr:last-child>*{border-bottom:0}
.crawler-table th:nth-child(1){width:32%}
.crawler-table th:nth-child(2){width:47%}
.sku-table th:nth-child(1){width:29%}
.sku-table th:nth-child(2){width:50%}
.sku-title{display:block;font:12px/1.35 system-ui,sans-serif;color:var(--muted);margin-top:3px}
td small{display:block;color:var(--muted);font-size:11px;margin-top:2px}
.foot{margin-top:18px;color:var(--muted);font-size:12px}
@media(max-width:700px){
  .shell{padding-right:14px;padding-left:14px}
  main.shell{padding-top:13px}
  .top .shell{min-height:49px}
  .top-note{font-size:10px}
  .hero{grid-template-columns:minmax(0,1fr);gap:12px;padding:17px 16px;border-radius:16px}
  .ring{width:72px}
  .ring::before{inset:5px}
  .ring-label strong{font-size:20px}
  .ring-label small{font-size:10px}
  .score-card{gap:10px}
  .summary{margin:11px 0}
  .stat{padding:9px}
  .stat strong{font-size:18px}
  .stat span{font-size:11px}
  .columns{grid-template-columns:minmax(0,1fr);gap:11px}
  .stack{margin-top:11px}
  .panel-body{padding:14px}
  th,td{padding:7px 4px;font-size:12px}
  .crawler-table th:nth-child(1){width:35%}
  .crawler-table th:nth-child(2){width:41%}
  .sku-table th:nth-child(1){width:31%}
  .sku-table th:nth-child(2){width:46%}
}
@media print{
  :root{--page:#fff}
  .panel,.hero{break-inside:avoid}
  body{print-color-adjust:exact}
}
`;

const priceLabels = {
  consistent: 'Consistent', price_mismatch: 'Price mismatch', invalid_compare_at: 'Invalid compare-at',
  expired_offer: 'Expired offer', unverified: 'Unverified',
};
const capital = text => text[0].toUpperCase() + text.slice(1);

function actionCards(findings, empty, displayCount) {
  if (!findings.length) return '<p class="section-sub">' + empty + '</p>';
  const items = findings.slice(0, displayCount).map(item => `<li>
    <div class="action-head"><h3>${esc(item.issue)}</h3><span class="tag ${item.priority === 'P0' ? 'critical' : ''}">+${points(item.expectedPointsGain)}</span></div>
    <p>${esc(item.recommendedFix)}</p>
  </li>`).join('');
  const remainder = findings.length - displayCount;
  return '<ul class="action-list">' + items + '</ul>' + (remainder > 0
    ? '<p class="section-sub">' + remainder + ' more in the fix backlog.</p>' : '');
}

export function buildDashboard(report) {
  const { store, catalogMetrics, crawlerMatrix, mcpEvidence, discoveryEvidence } = report;
  const score = points(report.overallScore);
  const pillarRows = report.pillarScores.map(pillar => `<li class="pillar-row">
    <div class="pillar-line"><strong>${esc(pillar.title)}</strong><span class="number">${points(pillar.score)} / ${pillar.maxPoints}</span></div>
    <progress aria-label="${esc(pillar.title)}" value="${pillar.score}" max="${pillar.maxPoints}"></progress>
  </li>`).join('');
  const crawlerRows = crawlerMatrix.map(row => `<tr>
    <th scope="row">${esc(row.agent)}</th><td>${esc(row.purpose)}<small>${row.source === 'missing' ? 'No saved rules' : capital(row.source) + ' rules'}${row.blockedPaths.length ? ' · ' + row.blockedPaths.length + ' blocked' : ''}</small></td>
    <td><span class="tag ${esc(row.status)}">${capital(row.status)}</span></td>
  </tr>`).join('');
  const skuRows = report.catalogItems.map(item => `<tr>
    <th scope="row">${esc(item.sku ?? 'Sample row ' + item.sampleRow)}<span class="sku-title">${esc(item.title?.trim() || 'Untitled item')}</span></th>
    <td>${item.schemaGaps.length ? esc(item.schemaGaps.join(' · ')) : 'Complete'}</td>
    <td>${esc(priceLabels[item.priceStatus])}</td>
  </tr>`).join('');
  const tools = Object.values(mcpEvidence.current.capabilities).filter(Boolean).length;
  const legacy = Object.values(mcpEvidence.legacy.capabilities).filter(Boolean).length;
  const policies = Object.values(mcpEvidence.policyCoverage).filter(Boolean).length;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
<title>${esc(store.name)} · Shopify MCP storefront audit</title>
<style>${styles}</style>
</head>
<body>
<header class="top"><div class="shell">
  <div class="wordmark"><span class="mark" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M2 12.5h12M4 10V7m4 3V4m4 6V2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg></span> Storefront audit</div>
  <p class="top-note">OFFLINE REPORT · ${esc(report.capturedOn)}</p>
</div></header>
<main class="shell">
<section class="hero" aria-labelledby="audit-title">
  <div><p class="eyebrow">${esc(store.name)}</p><h1 id="audit-title">Shopify MCP storefront audit</h1>
  <p class="hero-meta"><span>${esc(store.domain)}</span><span>${esc(store.market)} · ${esc(store.currency)}</span></p></div>
  <div class="score-card"><div class="ring" style="--score:${score}%"><div class="ring-label"><strong>${score}</strong><small>out of 100</small></div></div>
  <p class="score-caption">${esc(report.readinessTier)}<span>Grade ${esc(report.grade)}</span></p></div>
</section>
<div class="summary panel">
  <div class="stat"><strong>${catalogMetrics.sampledSkus}</strong><span>Sampled SKUs</span></div>
  <div class="stat"><strong>${catalogMetrics.schemaComplete}</strong><span>Complete product markup</span></div>
  <div class="stat"><strong>${report.criticalBlockers.length}</strong><span>Critical blockers</span></div>
</div>
<div class="columns">
  <section class="panel panel-body" aria-labelledby="pillars-title"><h2 id="pillars-title">Readiness by pillar</h2>
  <p class="section-sub">Points earned from the captured storefront.</p>
  <ul class="pillar-list">${pillarRows}</ul></section>
  <section class="panel panel-body" aria-labelledby="blocker-title"><h2 id="blocker-title">Critical blockers</h2>
  <p class="section-sub">Start here to remove barriers to discovery and purchase.</p>
  ${actionCards(report.criticalBlockers, 'No critical blockers in this snapshot.', 3)}</section>
</div>
<div class="columns stack">
  <section class="panel panel-body" aria-labelledby="quick-title"><h2 id="quick-title">Quick wins</h2>
  <p class="section-sub">Focused fixes you can review alongside the backlog.</p>
  ${actionCards(report.quickWins, 'No quick wins flagged in this snapshot.', 4)}</section>
  <section class="panel panel-body" aria-labelledby="evidence-title"><h2 id="evidence-title">Shopify & discovery evidence</h2>
  <p class="section-sub">Captured tool listings and public storefront resources.</p>
  <ul class="notes">
    <li><strong>Current Shopify MCP</strong> · ${tools}/3 tools listed · ${mcpEvidence.current.endpointMatches ? 'endpoint matches' : 'endpoint missing or mismatched'}</li>
    <li><strong>Legacy Storefront MCP</strong> · ${legacy}/3 historical tools listed · ${mcpEvidence.legacy.endpointMatches ? 'endpoint matches' : 'endpoint missing or mismatched'}</li>
    <li><strong>Policy pages</strong> · ${policies}/4 supplied on the storefront hostname</li>
    <li><strong>Sitemap</strong> · ${discoveryEvidence.sitemapPresent ? 'captured' : 'uncaptured'} · ${discoveryEvidence.sitemapDeclared ? 'declared in robots.txt' : 'no declaration captured'}</li>
    <li><strong>Optional llms.txt</strong> · ${discoveryEvidence.llmsReady ? 'usable index captured' : 'no usable index captured'}</li>
  </ul></section>
</div>
<section class="panel panel-body stack" aria-labelledby="crawler-title"><h2 id="crawler-title">AI crawler permissions</h2>
<p class="section-sub">Rules matched to sampled product and policy pages. Search, training and user-directed access have distinct purposes.</p>
<table class="crawler-table" aria-labelledby="crawler-title"><thead><tr><th scope="col">Agent</th><th scope="col">Purpose &amp; evidence</th><th scope="col">Permission</th></tr></thead>
<tbody>${crawlerRows}</tbody></table>
</section>
<section class="panel panel-body stack" aria-labelledby="sku-title"><h2 id="sku-title">SKU schema gaps</h2>
<p class="section-sub">Product markup and price evidence for each sampled item.</p>
<table class="sku-table" aria-labelledby="sku-title"><thead><tr><th scope="col">Sampled item</th><th scope="col">Markup gaps</th><th scope="col">Price evidence</th></tr></thead>
<tbody>${skuRows}</tbody></table>
</section>
<p class="foot">Scores reflect supplied evidence for one market. The tool list is a snapshot, and crawler rules describe stated preferences.</p>
</main>
</body>
</html>
`;
}
