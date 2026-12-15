import { weights } from './audit.mjs';

const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const names = {
  funnel: 'GA4 funnel events', transactions: 'Transaction integrity', utm: 'UTM & attribution',
  consent: 'Consent & privacy', tags: 'Tag hygiene',
};

function decimal(cents) {
  const number = BigInt(cents);
  const absolute = number < 0n ? -number : number;
  return (absolute / 100n).toLocaleString('en-US') + '.' + String(absolute % 100n).padStart(2, '0');
}

export function dashboard(report) {
  const { revenueReconciliation: r, counts, overallScore, findings, consentModeMatrix, duplicateTransactions, sessions } = report;
  const money = amount => (amount < 0 ? '−' : '') + (r.currency === 'USD' ? '$' : r.currency + ' ') + decimal(amount);
  const delta = r.ga4DiscrepancyBps === null ? 'No baseline' :
    (r.differenceCents < 0 ? '−' : r.differenceCents > 0 ? '+' : '') + decimal(r.ga4DiscrepancyBps) + '%';
  const matched = r.storeRevenueCents && r.deduplicatedDifferenceCents === 0;
  const flags = Object.entries(consentModeMatrix);
  const denied = flags.filter(([, flag]) => flag.status === 'Denied').length;
  const links = new Set(report.utmViolations.filter(f => f.affected_scope.startsWith('Link ')).map(f => f.affected_scope));
  const duplicate = duplicateTransactions[0];
  const note = [
    r.inferredCurrencyPurchases && `${r.currency} assumed for ${r.inferredCurrencyPurchases} purchase${r.inferredCurrencyPurchases === 1 ? '' : 's'}`,
    r.excludedPurchases && `${r.excludedPurchases} purchase${r.excludedPurchases === 1 ? '' : 's'} excluded`,
  ].filter(Boolean).join(' · ');
  const pillars = Object.entries(report.pillarScores).map(([key, points]) => {
    const pct = points / weights[key] * 100;
    return `<div class="pillar"><span>${names[key]}</span><b>${points} <small>/ ${weights[key]}</small></b>
      <div class="track"><div style="width:${pct}%;background:${pct === 100 ? 'var(--green)' : pct < 50 ? 'var(--amber)' : 'var(--blue)'}"></div></div></div>`;
  }).join('');
  const fixes = findings.map(f => `<details>
    <summary><b class="badge ${f.priority}">${f.priority}</b><strong>${escape(f.issue)}</strong><span>${escape(f.affected_scope)}</span></summary>
    <p>${escape(f.recommended_fix)} <span>Impact · ${escape(f.revenue_accuracy_impact)}</span></p>
  </details>`).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Measurement audit · ${escape(report.store)}</title>
<style>
:root{--ink:#13243e;--muted:#566981;--line:#dce4ee;--green:#088269;--blue:#356aea;--amber:#e69c39}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:#f3f6fa;color:var(--ink);font:14px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
main{width:min(1140px,94%);margin:auto;padding:24px 0 48px}
header,.row,.title,.pillar,.score,.brand,.offline,summary{display:flex;align-items:center;gap:12px}
header,.row,.title,.pillar{justify-content:space-between}
.brand,.offline,.eyebrow{font-size:11px;font-weight:700;letter-spacing:1.3px}
.logo{display:flex;align-items:end;gap:3px;background:var(--blue);padding:7px;border-radius:8px}
.logo i{width:4px;background:white;border-radius:1px;height:8px}
.logo i:nth-child(2){height:13px}.logo i:last-child{height:17px}
.offline{color:var(--green);letter-spacing:.2px;gap:7px;font-size:12px;flex:none}
.offline:before,.flag b:before{content:"";display:inline-block;background:currentColor;width:7px;height:7px;border-radius:50%}
.title{margin:16px 0 20px}
h1,h2,p{margin:0}
h1{font-size:34px;letter-spacing:-1.3px;line-height:1.15}
h2{font-size:17px;letter-spacing:-.35px}
small,.meta,summary span,details p span{font-weight:500;color:var(--muted);font-size:13px}
.grid,.alerts,.flags,.totals{display:grid;gap:16px}
.grid{grid-template-columns: .8fr 1.2fr}
section,.alert{padding:22px 24px;border:1px solid var(--line);border-radius:18px;background:white;box-shadow:0 3px 6px #15365905}
.score{background:radial-gradient(ellipse at 90% 0%,#254c88,transparent 78%),#10223f;color:white;border:none;gap:26px;justify-content:center}
.ring{width:144px;aspect-ratio:1;border-radius:50%;flex:none;padding:10px;background:conic-gradient(#64e7cb ${overallScore}%,#ffffff20 0)}
.ring div{height:100%;border-radius:50%;background:#142b50;display:grid;place-content:center;text-align:center}
.ring strong{font-size:48px;letter-spacing:-2px;line-height:1.05}
.ring span,.score p,.eyebrow{color:#c4d7f0}
.score h2{font-size:25px;margin:6px 0 14px;line-height:1.15}
.score p{font-size:13px}
.badge{display:inline-block;padding:4px 9px;border-radius:7px;color:#1762cb;background:#ecf3ff;font-weight:650;font-size:12px}
.P0{background:#fff0ec;color:#b03922}.P1,.warn{background:#fff4de;color:#94540c}
.ok{color:#08765d;background:#e5f8f1}
.totals{grid-template-columns:repeat(3,1fr);margin:17px 0;gap:10px}
.totals strong{display:block;font-size:27px;letter-spacing:-.8px}
.totals div+div{border-left:1px solid var(--line);padding-left:20px}
.reconciled{font-weight:600;color:#116c5b;font-size:13px}
.note{font-size:12px;color:var(--muted);margin-top:4px}
.pillar{margin-top:15px;flex-wrap:wrap;gap:6px;font-weight:550}
.track{flex-basis:100%;height:7px;background:#edf1f7;border-radius:8px}
.track div{height:100%;border-radius:inherit}
.side{display:grid;gap:16px}
.flags{grid-template-columns:repeat(4,1fr);gap:6px;margin:16px 0 12px}
.flag{border:1px solid var(--line);border-radius:10px;padding:10px 8px;font-size:12px;font-weight:550}
.flag b{display:flex;align-items:center;gap:6px;margin-top:5px;color:var(--green);font-size:13px}
.flag .missing{color:#af5615}
.alerts{grid-template-columns:1fr 1fr}
.alert{padding:16px 20px}
.alert strong{display:block;font-size:17px;letter-spacing:-.4px;margin:7px 0 4px}
.alert p{font-size:13px;color:var(--muted)}
.fixes{margin-top:16px}
.fixes .row{margin-bottom:12px}
details{border-top:1px solid var(--line)}
summary{padding:12px 0;cursor:pointer;list-style:none}
summary::-webkit-details-marker{display:none}
summary span{margin-left:auto}
summary:after{content:"+";font-size:18px;color:var(--blue)}
details[open] summary:after{content:"−"}
details p{padding:0 0 14px}
details p span{display:block;margin-top:4px}
@media(max-width:1000px){
.flags{grid-template-columns:1fr 1fr}
.score{gap:15px}.ring{width:115px}
.totals strong{font-size:21px}.totals div+div{padding-left:10px}
section,.alert{padding:18px}
}
@media(max-width:800px){
main{width:100%;padding:18px 15px 32px}
.grid{grid-template-columns:1fr}
.title{display:block;margin:18px 0 14px}
h1{font-size:29px;margin-bottom:5px}
.meta{font-size:12px}.brand{gap:8px;letter-spacing:.8px}.offline{font-size:11px}
.grid,.side,.alerts{gap:12px}
.score{gap:22px}.score h2{font-size:22px;margin-bottom:9px}
.ring{width:108px;padding:8px}.ring strong{font-size:38px}
.totals{margin:14px 0;gap:6px;grid-template-columns:1.1fr 1.1fr 1fr}
.totals strong{font-size:clamp(16px,4.75vw,23px);letter-spacing:-.6px}
.totals small{font-size:12px}
.pillar{margin-top:12px}.track{height:6px}
.alerts{grid-template-columns:1fr}
summary{gap:8px}summary span{max-width:32%}
}
@media print{body{background:white}section,.alert{break-inside:avoid}*{print-color-adjust:exact}}
</style></head><body><main>
<header><div class="brand"><span class="logo" aria-hidden="true"><i></i><i></i><i></i></span>${escape(report.store)}</div>
<div class="offline">Offline snapshot</div></header>
<div class="title"><h1>Measurement audit</h1><span class="meta">${counts.events} events &nbsp; / &nbsp; ${counts.orders} orders &nbsp; / &nbsp; ${counts.campaigns} campaign links</span></div>
<div class="grid">
<section class="score"><div class="ring"><div><strong>${overallScore}</strong><span>out of 100</span></div></div>
<div><div class="eyebrow">TRACKING SCORE</div><h2>${report.measurementTier}</h2>
<p>Grade ${report.grade} &nbsp;·&nbsp; ${report.criticalBlockers.length} blockers</p></div></section>
<section class="revenue"><div class="row"><h2>GA4 vs store revenue</h2><span class="badge delta ${r.variance === 'within tolerance' ? 'ok' : 'warn'}">${delta}</span></div>
<div class="totals"><div><small>GA4 purchases</small><strong>${money(r.ga4RevenueCents)}</strong></div>
<div><small>Store orders</small><strong>${money(r.storeRevenueCents)}</strong></div>
<div><small>Difference</small><strong>${r.differenceCents > 0 ? '+' : ''}${money(r.differenceCents)}</strong></div></div>
<p class="${matched ? 'reconciled' : 'meta'}">${matched ? '✓ ' : ''}Without repeats · ${money(r.deduplicatedRevenueCents)}${matched ? ' matches the store' : ''}</p>
${note ? `<p class="note">${note}</p>` : ''}</section>
<section><div class="row"><h2>Score breakdown</h2><small>Points</small></div>${pillars}</section>
<div class="side"><section>
<div class="row"><h2>Consent Mode v2</h2><span class="badge ${denied === 4 ? 'ok' : 'warn'}">${denied} of 4 denied</span></div>
<div class="flags">${flags.map(([key, f]) => `<div class="flag">${key}<b class="${f.status === 'Denied' ? '' : 'missing'}">${f.status}</b></div>`).join('')}</div>
<p class="meta">EEA &amp; UK defaults &nbsp;·&nbsp; ${report.defaultBeforeConfig ? 'Set before config' : 'Check configuration order'}</p></section>
<div class="alerts">
<article class="alert"><span class="badge ${duplicate ? 'P0' : 'ok'}">Duplicates</span>
<strong>${duplicate ? money(r.duplicateRevenueCents) + ' in repeats' : 'No repeats found'}</strong>
<p>${duplicate ? `${escape(duplicate.transactionId)} recorded ${duplicate.fires} times${duplicateTransactions.length > 1 ? ' · More in backlog' : ''}` : 'No duplicate purchase IDs'}</p></article>
<article class="alert"><span class="badge">UTM &amp; sources</span>
<strong>${links.size} link${links.size === 1 ? '' : 's'} to review</strong>
<p>${sessions.darkSocialBps === null ? 'No session data' : decimal(sessions.darkSocialBps) + '% direct or unassigned'}</p></article>
</div></div></div>
<section class="fixes"><div class="row"><h2>Recommended fixes</h2><small>${findings.length} findings</small></div>
${fixes || '<p>No issues detected in this snapshot.</p>'}</section>
</main></body></html>`;
}
