import { pillars } from './audit.mjs';

// Keep pasted JSON safe inside an HTML script element, including closing tags.
export const patchJson = (value) => JSON.stringify(value, null, 2).replaceAll('<', '\\u003c');
const escape = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const csvCell = (value) => {
  const str = String(value);
  return '"' + (/^(?:[\t\r\n]|\s*[=+@-])/.test(str) ? "'" : '') + str.replaceAll('"', '""') + '"';
};
const priority = { spam: 0, error: 1, warning: 2 };
const impact = (issue) =>
  issue.severity === 'spam'
    ? 'Review integrity'
    : issue.severity === 'warning'
      ? 'Enhancement or completeness'
      : ['AVAILABILITY', 'CURRENCY', 'IMAGE'].includes(issue.code)
        ? 'Merchant listing'
        : 'Check both results';

export function backlog(pages) {
  const issues = pages.flatMap((p) =>
    [...p.errors, ...p.warnings].map((issue) => ({ url: p.url, ...issue })),
  );
  issues.sort((a, b) => priority[a.severity] - priority[b.severity]);
  return (
    [
      'url,sku,severity,schema_type,issue_code,recommended_fix,rich_result_impact',
      ...issues.map((i) =>
        [i.url, i.sku, i.severity, i.schemaType, i.code, i.fix, impact(i)].map(csvCell).join(','),
      ),
    ].join('\r\n') + '\r\n'
  );
}

const styles = `
*{box-sizing:border-box}
:root{--ink:#182c27;--muted:#5d6e68;--green:#087758;--purple:#6649af;--line:#dfe5df}
body{margin:0;background:#f5f6f2;color:var(--ink);font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
main{width:min(1100px,92%);margin:auto;padding:26px 0 60px}
header,.between,.brand,.mast,.alert,.hero,.nums{display:flex;align-items:center;justify-content:space-between;gap:12px}
header{padding-bottom:17px;border-bottom:1px solid #cdd7d0}
.brand{font-weight:750;letter-spacing:.14em;font-size:13px}
.logo{flex:none;width:32px;height:32px;border-radius:50%;background:#11483b;color:#b8eed5;display:grid;place-items:center}
small,.caps{font-size:11px;font-weight:650;letter-spacing:.11em;text-transform:uppercase}
.offline{color:var(--green);display:flex;align-items:center;gap:7px;flex:none}
.offline:before{content:"";width:7px;height:7px;background:#159468;border-radius:50%}
.mast{margin:21px 0 23px;align-items:end}
h1,h2,p{margin:0}
h1{font:normal 52px/1.08 Georgia,serif;letter-spacing:-.045em}
h2{font-size:19px;letter-spacing:-.025em}
.muted,.mast p,.mast time{color:var(--muted);font-size:13px}
.mast p{margin-top:6px}
.grid{display:grid;grid-template-columns: .95fr 1.15fr;gap:18px}
.panel,details,.matrix{background:white;border:1px solid var(--line);border-radius:18px}
.panel{padding:24px 28px}
.hero{background:#103c33;color:white;border:0;display:grid;grid-template-columns:42% 1fr;gap:16px 24px}
.ring{width:min(100%,154px);aspect-ratio:1;border-radius:50%;padding:10px;margin:auto;background:conic-gradient(#82e1b8 var(--pct),#31574e 0)}
.ring div{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:50%;background:#103c33}
.ring strong{font:normal 44px/1.2 Georgia,serif;letter-spacing:-.04em}
.ring small,.hero p{color:#c1dbd2}
.rate{font:normal 46px/1.1 Georgia,serif;letter-spacing:-.04em;color:#9aedc8}
.hero h2{font-size:17px;margin:5px 0}
.hero p{font-size:13px}
.nums{grid-column:1/-1;border-top:1px solid #ffffff36;padding-top:15px;justify-content:space-around;text-align:center}
.nums b{display:block;color:white;font-size:20px}
.pillar{display:grid;grid-template-columns:132px 1fr 74px;gap:14px;align-items:center;margin-top:14px;font-size:13px}
.pillar b{text-align:right;font-weight:600}
.track{background:#eef1ed;border-radius:5px}
.track i{height:8px;display:block;border-radius:5px;background:#1a9573}
.track i.low{background:#8967d3}
.alert{background:#ede9f9;color:#493479;border:1px solid #ded5f7;border-radius:14px;padding:17px 22px;margin:17px 0 24px;flex-wrap:wrap}
.alert b{font-size:15px}
.alert p{font-size:13px;margin-top:2px}
.alert a{display:inline-block;color:#503593;background:white;border-radius:7px;margin:3px;padding:6px 10px;text-decoration:none;font-weight:600;font-size:12px}
.alert a:hover{text-decoration:underline}
.section{margin:23px 0 12px}
.matrix{border-radius:14px}
details{border:none;border-top:1px solid var(--line);border-radius:0 0 14px 14px}
details:target{outline:2px solid var(--purple)}
summary,.labels{display:grid;grid-template-columns:minmax(0,2fr) .58fr .82fr .82fr .66fr 20px;align-items:center;gap:14px;padding:13px 22px}
.labels{color:var(--muted);font-size:12px}
summary{cursor:pointer;list-style:none}
summary::-webkit-details-marker{display:none}
summary:hover{background:#f4faf6}
summary:after{content:"+";font-size:20px;color:var(--green)}
details[open] summary:after{content:"−"}
summary b span{font-size:12px;display:block;font-weight:400;color:var(--muted)}
.pass,.fail{justify-self:start;font-size:12px;padding:4px 10px;border-radius:20px;font-weight:600}
.pass{color:#08664b;background:#def6eb}
.fail{color:#8d451e;background:#fff0df}
.body{padding:0 22px 20px;font-size:13px}
.body p{color:var(--muted);margin:8px 0}
ul{padding-left:20px}
pre{font:12px/1.6 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere;background:#f2f5f2;padding:14px;border-radius:10px}
footer{margin-top:18px}
@media(max-width:900px){.grid{grid-template-columns:1fr}.hero{grid-template-columns:1fr 1fr}.panel{padding:20px}}
@media(max-width:640px){
main{padding-top:15px;width:calc(100% - 32px)}
header{padding-bottom:12px}.brand{font-size:11px;gap:8px}.logo{width:28px;height:28px}
small,.caps{font-size:9px}.mast{margin:16px 0}.mast time{display:none}h1{font-size:39px}
.mast p{font-size:12px}.panel{padding:17px}.grid{gap:12px}.hero{grid-template-columns:38% 1fr;gap:14px 18px}
.ring{padding:8px;max-width:124px}.ring strong{font-size:32px}.rate{font-size:36px}
.hero h2{font-size:15px;margin:3px 0}.hero p{font-size:11px}.nums{padding-top:10px;gap:5px}.nums b{font-size:17px}
.pillar{grid-template-columns:108px 1fr 62px;font-size:12px;gap:8px;margin-top:11px}.track i{height:6px}
h2{font-size:17px}.alert{padding:14px 16px;margin:12px 0 18px;gap:7px}.alert p{font-size:12px}
.alert a{margin:2px 4px 0 0;font-size:11px}.section{margin-top:15px}.section span{font-size:11px}
.labels{display:none}details:first-of-type{border-top:0;border-radius:14px}
summary{grid-template-columns:1fr 1fr auto 14px;gap:9px;padding:14px}
summary b{grid-column:1/3}summary:after{grid-column:4;grid-row:1}
.pass,.fail{font-size:10px;padding:4px 6px;white-space:nowrap}
.pass:before,.fail:before{content:attr(data-label) " "}
.body{padding:0 14px 14px}
}
`;

function row(p, i, patch) {
  const badge = (label, ok) =>
    `<span data-label="${label}" class="${ok ? 'pass' : 'fail'}">${ok ? 'Pass' : 'Fail'}</span>`;
  const issues = [...p.errors, ...p.warnings];
  return `<details id="p${i}"><summary><b>${escape(p.name)}<span>${escape(p.sku)}</span></b>
    <strong>${p.score} · ${p.grade}</strong>
    ${badge('Listing', p.richResultEligibility.merchantListing)}${badge('Snippet', p.richResultEligibility.productSnippet)}
    <span>${issues.length} fixes</span></summary>
    <div class="body"><p>${escape(p.url)}</p>
    ${issues.length ? '<ul>' + issues.map((issue) => `<li><b>${escape(issue.sku)} · ${issue.code}</b> — ${escape(issue.fix)}</li>`).join('') + '</ul>' : 'All checks passed.'}
    ${
      patch
        ? `<b>JSON-LD patch preview</b><p>Check the facts and replace every TODO before merging into the existing product. Review ratings separately.</p>
      <pre>${escape(patchJson(patch))}</pre>`
        : ''
    }</div></details>`;
}

export function dashboard({ summary: s, richResultEligibility: r, pages, pillarAverages, asOf }, patches) {
  const byUrl = new Map(patches.map((p) => [p.url, p.patch]));
  const links = pages
    .map((p, i) => (p.duplicateBlocks.length ? `<a href="#p${i}">${escape(p.name)} ↓</a>` : ''))
    .join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Schema audit · ${escape(s.store)}</title><style>${styles}</style></head>
<body><main>
<header><div class="brand"><span class="logo"><svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21C10 10 14 5 22 3Q23 16 12 21M10 21Q-1 17 2 6Q12 8 10 21"/></svg></span>${escape(s.store)}</div>
<small class="offline">Offline audit</small></header>
<div class="mast"><div><h1>Product schema audit</h1><p>${s.totalPages} product pages · Google rich results · JSON-LD</p></div><time>${asOf} UTC</time></div>
<div class="grid"><section class="panel hero">
<div class="ring" style="--pct:${s.score}%"><div><strong>${s.score}</strong><small>Score / 100</small></div></div>
<div><div class="rate">${r.rate}%</div><h2>Rich result eligibility</h2><p>${r.both} of ${s.totalPages} pages pass both checks</p></div>
<div class="nums"><p><b>${r.merchantListing}</b>Merchant listings</p><p><b>${r.productSnippet}</b>Product snippets</p><p><b>${s.patchCount}</b>Draft patches</p></div>
</section>
<section class="panel"><div class="between"><h2>Schema pillars</h2><small class="muted caps">Avg. points</small></div>
${Object.entries(pillars)
  .map(([key, [name, max]]) => {
    const points = pillarAverages[key];
    return `<div class="pillar"><span>${name}</span><div class="track"><i class="${points < max * 0.75 ? 'low' : ''}" style="width:${(100 * points) / max}%"></i></div><b>${points} / ${max}</b></div>`;
  })
  .join('')}
</section></div>
${links ? `<aside class="alert"><div><b>Duplicate product blocks on ${s.duplicatePages} ${s.duplicatePages === 1 ? 'page' : 'pages'}</b><p>Compare theme and app markup before merging any fixes.</p></div><div>${links}</div></aside>` : ''}
<div class="between section"><h2>Page results</h2><span class="muted">Expand a row to review fixes</span></div>
<section class="matrix"><div class="labels"><span>Product / SKU</span><span>Score</span><span>Merchant listing</span><span>Product snippet</span><span>Backlog</span></div>
${pages.map((p, i) => row(p, i, byUrl.get(p.url))).join('')}</section>
<footer class="muted">Offline estimates as of ${asOf} UTC. Google decides which results appear. Check policy terms and review evidence before use.</footer>
</main></body></html>`;
}
