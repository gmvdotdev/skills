import { dollars } from './experiment-math.mjs';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const integer = value => value === null ? '—' : BigInt(value).toLocaleString('en-US');
const percent = value => value === null ? '—' : `${value.toFixed(2)}%`;
const currency = cents => {
  if (cents === null) return '—';
  const [whole, fraction] = dollars(cents).split('.');
  return `$${BigInt(whole).toLocaleString('en-US')}.${fraction}`;
};
const methodLabels = {
  'ab-test': 'A/B split',
  'sequential-ship-and-measure': 'Ship and measure',
  'measure-baseline': 'Measure the baseline',
};

const styles = `
:root{color-scheme:light;--paper:#f4f4ef;--card:#fff;--ink:#192021;--muted:#52605d;--line:#dce2dc;--indigo:#4634a7;--lavender:#ebe8fe;--green:#005943;--mint:#dff2e8}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:14px/1.45 system-ui,sans-serif;overflow-wrap:anywhere}
a{color:inherit;text-underline-offset:3px}
header{border-bottom:1px solid var(--line);background:#f9f9f6}
nav,main{width:min(1160px,calc(100% - 64px));margin-inline:auto}
nav{min-height:55px;display:flex;align-items:center;justify-content:space-between;gap:10px}
.brand,.eyebrow{font-size:11px;font-weight:780;letter-spacing:.105em;text-transform:uppercase}
.brand{display:flex;align-items:center;gap:10px}
.brand-mark{display:grid;place-items:center;background:var(--indigo);color:white;border-radius:7px;width:24px;height:24px;font-size:17px;letter-spacing:0}
nav div:last-child{display:flex;align-items:center;flex-wrap:wrap;gap:16px;color:var(--muted);font-size:12px;font-weight:650}
main{padding:27px 0 48px}
h1,h2,h3,p{margin:0}
h1{font:500 clamp(33px,4vw,51px)/1.02 Georgia,serif;letter-spacing:-.045em;margin:7px 0 8px}
h2{font:500 27px/1.12 Georgia,serif;letter-spacing:-.025em}
h3{font-size:15px;line-height:1.25}
.eyebrow{color:var(--indigo)}
.hero{display:grid;grid-template-columns:minmax(0,1.8fr) minmax(0,1fr);gap:19px;align-items:stretch;margin-bottom:16px}
.intro{align-self:center;min-width:0}
.subtitle{font-size:14px;color:var(--muted)}
.panel{min-width:0;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:17px 19px}
.score-panel{display:flex;align-items:center;gap:17px;background:#211946;color:#fff;border-color:#211946}
.score-ring{width:92px;aspect-ratio:1;flex:0 0 92px;border-radius:50%;background:conic-gradient(#a6e7cc calc(var(--score) * 1%),#4a4167 0);display:grid;place-items:center}
.score-ring div{width:78px;aspect-ratio:1;border-radius:50%;background:#211946;display:grid;place-content:center;text-align:center;font-variant-numeric:tabular-nums}
.score-ring strong{font:500 39px/.95 Georgia,serif}
.score-ring small{font-size:10px;color:#d5cee9}
.score-panel .eyebrow{color:#c7bae9}
.score-panel h2{margin:3px 0}
.score-panel p:last-child{font-size:12px;color:#e0dbf0}
.snapshot{display:grid;grid-template-columns:minmax(0,1.85fr) minmax(0,1fr);gap:14px;margin-bottom:14px}
.funnel{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin-top:10px}
.stage{display:grid;gap:0;padding-inline-start:9px;border-left:2px solid var(--lavender);min-width:0}
.stage:nth-child(4){border-color:#71bda0}
.stage strong,.runtime{font-size:23px;line-height:1.1;letter-spacing:-.04em;font-variant-numeric:tabular-nums}
.stage span,.meta,.note{font-size:12px;color:var(--muted)}
.funnel-foot{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:8px;color:var(--muted);font-size:11px}
.runway-label{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 8px;margin-bottom:6px}
.method{background:var(--mint);color:var(--green);border-radius:5px;padding:2px 7px;font-size:11px;font-weight:750}
progress{appearance:none;display:block;width:100%;height:6px;border:0;border-radius:8px;background:var(--lavender);overflow:hidden;color:var(--indigo)}
progress::-webkit-progress-bar{background:var(--lavender)}
progress::-webkit-progress-value{background:var(--indigo);border-radius:8px}
progress::-moz-progress-bar{background:var(--indigo);border-radius:8px}
.runway progress{margin:6px 0 5px}
.analysis{display:grid;grid-template-columns:minmax(0,1.85fr) minmax(0,1fr);gap:14px;align-items:stretch}
.section-head{margin-bottom:11px;display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap}
.pillars details+details{border-top:1px solid #edf0eb}
.pillar-row{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) 49px;gap:11px;align-items:center;cursor:pointer;min-height:29px;list-style:none}
.pillar-row::-webkit-details-marker{display:none}
.pillar-label{font-size:12px;font-weight:650}
.pillar-label::before{content:'+';color:var(--indigo);margin-right:7px}
details[open] .pillar-label::before{content:'−'}
.pillar-row b{text-align:right;white-space:nowrap;font-size:12px;font-variant-numeric:tabular-nums}
.evidence{margin:1px 0 8px;padding:0 0 0 18px;color:var(--muted);font-size:12px}
.evidence li{margin-top:4px}
.leaks{background:#f0f2ea}
.leaks ol{list-style:none;padding:0;margin:0}
.leaks li{border-top:1px solid #d9dfd4;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px;padding:7px 0;font-size:12px;align-items:baseline}
.leaks li b{color:var(--green);white-space:nowrap;font-weight:750;font-variant-numeric:tabular-nums}
.roadmap{margin-top:23px}
.roadmap .section-head{margin-bottom:6px}
.roadmap .note{margin-bottom:12px;max-width:80ch}
.roadmap-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.test-card{display:grid;gap:7px;align-content:start}
.test-meta{display:flex;justify-content:space-between;align-items:baseline;gap:8px;color:var(--indigo);font-size:11px;font-weight:750}
.test-score{white-space:nowrap}
.test-card p,.test-card dl{font-size:12px}
.test-card dl{border-top:1px solid var(--line);margin:3px 0 0;padding-top:7px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:3px 9px}
.test-card dt{color:var(--muted)}
.test-card dd{margin:0;font-weight:650}
.quick{margin-top:17px}
.quick ul{margin:8px 0 0;padding-left:19px;color:var(--muted)}
.quick li{margin-top:5px}
@media(max-width:780px){nav,main{width:calc(100% - 34px)}.roadmap-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.hero,.snapshot,.analysis{grid-template-columns:minmax(0,1fr);gap:11px}}
@media(max-width:480px){nav,main{width:calc(100% - 30px)}nav{min-height:48px}nav div:last-child{gap:6px 10px;font-size:11px;justify-content:flex-end}nav a{white-space:nowrap}main{padding-top:18px}.hero{margin-bottom:11px}.snapshot{margin-bottom:11px}.panel{padding:13px 14px;border-radius:12px}.score-ring{width:75px;flex-basis:75px}.score-ring div{width:64px}.score-ring strong{font-size:32px}.score-panel h2,h2{font-size:23px}.stage{padding-inline-start:5px}.stage strong{font-size:18px}.stage span{font-size:10px}.funnel{gap:4px}.pillar-row{gap:7px;grid-template-columns:minmax(0,1.75fr) minmax(0,1fr) 49px}.roadmap-grid{grid-template-columns:minmax(0,1fr)}}
@media print{body{background:#fff}nav,main{width:100%}.test-card,.panel{break-inside:avoid}a{text-decoration:none}}
`;

function renderPillars(pillars) {
  return pillars.map(pillar => `<details class="pillar">
    <summary class="pillar-row"><span class="pillar-label">${escapeHtml(pillar.label)}</span>
      <progress aria-label="${escapeHtml(pillar.label)} points" value="${pillar.earnedPoints}" max="${pillar.maxPoints}"></progress><b>${pillar.earnedPoints} / ${pillar.maxPoints}</b></summary>
    <ul class="evidence">${pillar.signals.map(signal => `<li>${escapeHtml(signal.label)} · ${signal.status === 'pass' ? 'Met' : signal.status === 'gap' ? 'Gap' : 'Unmeasured'}${typeof signal.value === 'number' ? ` (${signal.value})` : ''}</li>`).join('')}</ul>
  </details>`).join('');
}

function renderTests(tests) {
  return tests.map(test => {
    const model = test.modeledMonthlyGmv;
    const upside = model.lowCents === null ? 'Traffic, purchase rate and order value required' : `${currency(model.lowCents)}–${currency(model.baseCents)}`;
    return `<article class="panel test-card" id="test-${escapeHtml(test.hypothesisId)}">
      <div class="test-meta"><span>${escapeHtml(test.pillar)}</span><span class="test-score">ICE ${test.iceScore.toFixed(1)}</span></div>
      <h3>${test.rank}. ${escapeHtml(test.title)}</h3>
      <p>${escapeHtml(test.hypothesis)}</p>
      <dl><dt>Primary</dt><dd>${escapeHtml(test.primaryMetric)}</dd><dt>Guardrail</dt><dd>${escapeHtml(test.guardrailMetric)}</dd>
        <dt>Method</dt><dd>${methodLabels[test.recommendedMethod]}</dd><dt>Modeled upside</dt><dd>${upside}${model.lowCents === null ? '' : ' / month'}</dd></dl>
    </article>`;
  }).join('');
}

export function dashboardHtml(report) {
  const { product, funnelMetrics: metrics, experimentCapacity: capacity } = report;
  const runtime = capacity.estimatedRuntimeDays;
  const gauge = runtime === null ? '' : `<progress aria-label="Estimated test days out of ${capacity.maxSplitRuntimeDays}" value="${Math.min(Number(runtime), capacity.maxSplitRuntimeDays)}" max="${capacity.maxSplitRuntimeDays}"></progress>`;
  const grade = report.grade ? `Grade ${report.grade} · ${report.assessedPoints} points assessed` : `${report.assessedPoints}/100 points assessed`;
  const leaks = report.criticalLeaks.length ? `<ol>${report.criticalLeaks.map(leak => `<li><a href="#test-${escapeHtml(leak.hypothesisId)}">${escapeHtml(leak.title)}</a><b>−${leak.pointsAtRisk} pts</b></li>`).join('')}</ol>` : '<p class="note">No high-priority gaps were confirmed from the supplied evidence.</p>';
  const stages = [
    ['Monthly sessions', integer(metrics.monthlyPdpSessions)],
    ['Added to basket', percent(metrics.addToCartRatePct)],
    ['Reached checkout', percent(metrics.checkoutRatePct)],
    ['Purchased', percent(metrics.conversionRatePct)],
  ];
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Product page teardown · ${escapeHtml(product.name)}</title><style>${styles}</style></head><body>
<header><nav aria-label="Report sections"><div class="brand"><span class="brand-mark" aria-hidden="true">↗</span> Product page teardown</div><div><a href="#scorecard">Scorecard</a><a href="#roadmap">Test roadmap</a></div></nav></header>
<main>
  <section class="hero" aria-labelledby="product-title"><div class="intro">
    <p class="eyebrow">Conversion review</p><h1 id="product-title">${escapeHtml(product.name)}</h1>
    <p class="subtitle">${product.priceCents === null ? '' : `${currency(product.priceCents)} product price · `}Read-only product page snapshot</p>
  </div><div class="panel score-panel">
    <div class="score-ring" style="--score:${report.overallScore}" aria-label="${report.overallScore} out of 100 points"><div><strong>${report.overallScore}</strong><small>out of 100</small></div></div>
    <div><p class="eyebrow">Conversion score</p><h2>${escapeHtml(report.conversionTier)}</h2><p>${grade}</p></div>
  </div></section>
  <section class="snapshot" aria-label="Traffic and testing">
    <div class="panel"><h2>Purchase funnel</h2><div class="funnel">${stages.map(([label, value]) => `<div class="stage"><strong>${value}</strong><span>${label}</span></div>`).join('')}</div>
    <p class="funnel-foot"><span>Average order ${currency(metrics.averageOrderValueCents)}</span><span>Estimated baseline sales ${currency(metrics.monthlyBaselineGmvCents)} / month</span></p></div>
    <div class="panel runway"><div class="runway-label"><h2>Test runway</h2><span class="method">${methodLabels[capacity.recommendedMethod]}</span></div>
    <p class="runtime">${runtime === null ? 'Unmeasured' : `${integer(runtime)} days`}</p>${gauge}
    <p class="meta">${capacity.relativeMdePct}% relative change · ${capacity.trafficSplit} split${capacity.sessionsPerVariant === null ? '' : ` · ${integer(capacity.sessionsPerVariant)} sessions per variant`}</p>
    ${capacity.recommendedMethod === 'ab-test' ? '' : `<p class="meta">${escapeHtml(capacity.reason)}</p>`}</div>
  </section>
  <section class="analysis" id="scorecard" aria-label="Conversion evidence">
    <div class="panel pillars"><div class="section-head"><h2>Seven conversion pillars</h2><span class="meta">Points earned / available</span></div>${renderPillars(report.pillarScores)}</div>
    <aside class="panel leaks"><div class="section-head"><h2>Critical leaks</h2></div>${leaks}</aside>
  </section>
  <section class="roadmap" id="roadmap"><div class="section-head"><h2>Prioritized test roadmap</h2><span class="meta">Impact × confidence × ease ÷ 10</span></div>
    <p class="note">${escapeHtml(report.modelingNote)}</p>
    ${report.abTestRoadmap.length ? `<div class="roadmap-grid">${renderTests(report.abTestRoadmap)}</div>` : '<p class="panel">No tests are ranked until a gap is confirmed.</p>'}
  </section>
  ${report.quickWins.length ? `<section class="panel quick"><h2>Quick wins</h2><ul>${report.quickWins.map(win => `<li>${escapeHtml(win.title)}</li>`).join('')}</ul></section>` : ''}
</main></body></html>\n`;
}
