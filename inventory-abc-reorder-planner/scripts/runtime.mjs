// Canonical runtime. Run node scripts/sync-skill-runtime.mjs after editing.
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, basename } from 'node:path';

export async function run(build) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') {
    console.log('Usage: node scripts/run.mjs --input <path> --out <dir>');
    return;
  }
  const inputIndex = args.indexOf('--input');
  const outIndex = args.indexOf('--out');
  if (args.length !== 4 || ![0, 2].includes(inputIndex) || ![0, 2].includes(outIndex)
      || [args[1], args[3]].some(value => !value || value.startsWith('--'))) {
    throw new Error('Usage: node scripts/run.mjs --input <path> --out <dir>');
  }
  const input = resolve(args[inputIndex + 1]);
  const out = resolve(args[outIndex + 1]);
  const files = await build(await readFile(input, 'utf8'), input);
  for (const name of Object.keys(files)) {
    if (name !== basename(name) || resolve(out, name) === input) {
      throw new Error('Output paths must stay in the output directory and preserve the input.');
    }
  }
  await mkdir(out, { recursive: true, mode: 0o700 });
  for (const name of Object.keys(files)) {
    const existing = await lstat(resolve(out, name)).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (existing) throw new Error('Output already exists: ' + name + '. Choose a fresh output directory.');
  }
  await Promise.all(Object.entries(files).map(([name, data]) => (
    writeFile(resolve(out, name), typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  )));
}

export function csv(text, required = [], separator = ',') {
  const rows = [];
  let row = [], value = '', state = 'field';
  const input = text.replace(/^\uFEFF/, '');
  const field = () => { row.push(value); value = ''; state = 'field'; };
  const end = () => {
    field();
    if (row.length !== 1 || row[0] !== '') rows.push(row);
    row = [];
  };
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (state === 'quoted') {
      if (char !== '"') value += char;
      else if (input[i + 1] === '"') { value += '"'; i++; }
      else state = 'closed';
    } else if (char === separator) field();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i++;
      end();
    } else if (char === '"' && state === 'field' && value === '') state = 'quoted';
    else if (state === 'closed' || char === '"') throw new Error('Malformed delimited field near record ' + (rows.length + 1));
    else value += char;
  }
  if (state === 'quoted') throw new Error('Unclosed delimited field');
  end();
  const headers = rows.shift();
  if (!headers?.length || new Set(headers).size !== headers.length
      || headers.some(header => !header.trim()) || required.some(header => !headers.includes(header))) {
    throw new Error('Missing or duplicate headers. Required: ' + required.join(', '));
  }
  return rows.map((cells, index) => {
    if (cells.length !== headers.length) throw new Error('Wrong field count on record ' + (index + 2));
    return Object.fromEntries(headers.map((key, i) => [key, cells[i]]));
  });
}

export function delimited(headers, rows, separator = ',', spreadsheet = true) {
  const encode = value => {
    let text = String(value ?? '');
    if (spreadsheet && typeof value === 'string' && /^[\s]*[=+\-@\t\r]/.test(text)) text = "'" + text;
    return text.includes(separator) || /["\n\r]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
  };
  return [headers, ...rows].map(row => row.map(encode).join(separator)).join('\r\n') + '\r\n';
}

export const sum = (rows, get) => rows.reduce((total, row) => total + get(row), 0);
export const round = (value, digits = 2) => Number(value.toFixed(digits));
export const pct = (part, total) => total ? round(part * 100 / total) : null;
export const dayMs = 86_400_000;
export const isoDay = value => new Date(value).toISOString().slice(0, 10);
export const money = (cents, currency = 'USD') => new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
export const percent = value => value === null ? '—' : value + '%';

export function day(value, field = 'date') {
  const parsed = Date.parse(value);
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(parsed) || isoDay(parsed) !== value) {
    throw new Error('Invalid calendar date for ' + field);
  }
  return parsed;
}

export function number(value, field, { integer = false, max = 1e9 } = {}) {
  const parsed = Number(value);
  if (!['string', 'number'].includes(typeof value) || !String(value).trim() || !Number.isFinite(parsed)
      || parsed < 0 || parsed > max || (integer && !Number.isSafeInteger(parsed))) throw new Error('Invalid ' + field);
  return parsed;
}

export function cents(value, field = 'amount') {
  if (!/^\d+(\.\d{1,2})?$/.test(String(value))) throw new Error('Invalid ' + field);
  return Math.round(number(value, field) * 100);
}

export function requireRows(rows) {
  if (!rows.length) throw new Error('At least one data record is required');
  return rows;
}

export const currencyCode = value => /^[A-Z]{3}$/.test(value ?? '') && Intl.supportedValuesOf('currency').includes(value);
export const safeUrl = (value, protocol = 'https:') => {
  if (typeof value !== 'string' || !value.startsWith(protocol + '//') || /\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === protocol && Boolean(url.hostname) && !url.username && !url.password;
  } catch { return false; }
};

export function groups(items, by) {
  const result = new Map();
  for (const item of items) {
    const key = by(item);
    if (!result.has(key)) result.set(key, []);
    result.get(key).push(item);
  }
  return result;
}

export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const js = value => JSON.stringify(value).replaceAll('<', '\\u003c');
export const label = (value, tone = '') => '<span class="pill ' + esc(tone) + '">' + esc(value) + '</span>';
export const metric = (label, value) => ({ label, value });
export const cards = items => '<div class="metrics">' + items.map(({ label, value, note }) =>
  '<section class="metric"><span>' + esc(label) + '</span><strong>' + esc(value) + '</strong>'
  + (note ? '<small>' + esc(note) + '</small>' : '') + '</section>').join('') + '</div>';

export const panel = (title, subtitle, body) => '<section class="panel"><header><h2>' + esc(title)
  + '</h2>' + (subtitle ? '<p>' + esc(subtitle) + '</p>' : '') + '</header>' + body + '</section>';

export function table(headers, rows) {
  return '<div class="table-wrap"><table><thead><tr>' + headers.map(item => '<th scope="col">' + esc(item) + '</th>').join('')
    + '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map(cell => '<td>' + (typeof cell === 'object' && cell?.html ? cell.html : esc(cell)) + '</td>').join('')
    + '</tr>').join('') + '</tbody></table></div>';
}

export function bars(rows, { format = value => value, color = 'var(--accent)' } = {}) {
  const max = Math.max(1, ...rows.map(([, value]) => value));
  return '<div class="bars">' + rows.map(([name, value]) => '<div class="bar-row"><div><span>' + esc(name)
    + '</span><strong>' + esc(format(value)) + '</strong></div><svg viewBox="0 0 400 8" preserveAspectRatio="none" aria-hidden="true">'
    + '<rect width="400" height="8" fill="var(--soft)" rx="4"/><rect width="' + (Math.max(0, value) / max * 400)
    + '" height="8" fill="' + esc(color) + '" rx="4"/></svg></div>').join('') + '</div>';
}

export function trend(series, labels, format) {
  const all = series.flatMap(({ values }) => values);
  const low = Math.min(0, ...all), high = Math.max(1, ...all);
  const height = 167, left = 57, width = 590, top = 16;
  const x = index => left + index * width / Math.max(1, labels.length - 1);
  const y = value => top + height * (high - value) / (high - low);
  const grid = Array.from({ length: 4 }, (_, i) => low + (high - low) * i / 3);
  const lines = series.map(({ name, values, color }, index) => {
    const path = values.map((value, i) => (i ? 'L' : 'M') + x(i) + ',' + y(value)).join(' ');
    const fill = index ? '' : '<path d="' + path + ' L' + x(values.length - 1) + ',' + y(0) + ' L' + x(0) + ',' + y(0) + ' Z" fill="url(#area)"/>';
    const markers = values.map((value, i) => '<circle cx="' + x(i) + '" cy="' + y(value) + '" r="3.5" fill="' + esc(color)
      + '"><title>' + esc(name + ' · ' + labels[i] + ' · ' + format(value)) + '</title></circle>').join('');
    return fill + '<path d="' + path + '" fill="none" stroke="' + esc(color) + '" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>' + markers;
  }).join('');
  return '<div class="trend"><div class="legend">' + series.map(({ name, color }) => '<span><i style="background:' + esc(color) + '"></i>' + esc(name) + '</span>').join('')
    + '</div><svg viewBox="0 0 675 218" role="img" aria-label="Daily trend"><defs><linearGradient id="area" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="var(--accent)" stop-opacity=".2"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".015"/></linearGradient></defs>'
    + grid.map(value => '<path d="M' + left + ',' + y(value) + 'h' + width + '" stroke="var(--line)"/><text x="2" y="' + (y(value) + 4) + '">' + esc(format(value)) + '</text>').join('')
    + labels.map((name, i) => '<text x="' + x(i) + '" y="207" text-anchor="middle">' + esc(name) + '</text>').join('')
    + lines + '</svg></div>';
}

export const fontCss = `
:root {
  --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", "Helvetica Neue", system-ui, sans-serif;
  --font-serif: "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, "Times New Roman", serif;
  --font-mono: "SF Mono", ui-monospace, "JetBrains Mono", Menlo, Monaco, Consolas, monospace;
}
`;

const baseCss = fontCss + `
*, ::before, ::after { box-sizing: border-box; }
html { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; text-rendering: optimizeLegibility; }
body { margin: 0; font: 14px/1.5 var(--font-sans); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
code, pre, .mono { font-family: var(--font-mono); }
button, input { font: inherit; }
:focus-visible { outline: 3px solid var(--accent, #2563eb); outline-offset: 3px; }
@media print {
  body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  h1, h2 { break-after: avoid; }
  tr { break-inside: avoid; }
}
`;

const tableCss = `
.table-wrap { overflow: auto; }
table { width: 100%; border-collapse: collapse; font-size: 13px; text-align: left; }
th, td { padding: 9px 10px; border-bottom: 1px solid var(--line); }
th { color: var(--muted); font-weight: 600; }
tr:last-child td { border-bottom: 0; }
`;

// Report components are opt-in so each canvas controls its own layout.
export const reportCss = tableCss + `
.canvas { max-width: 1280px; padding: 0 36px 36px; margin: auto; }
h1, h2, p { margin: 0; }
h1 { font-size: 26px; line-height: 1.15; font-weight: 600; letter-spacing: -.03em; }
h2 { font-size: 16px; line-height: 1.25; font-weight: 600; }
.eyebrow { display: block; font: 11px/1.4 var(--font-mono); letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
.heading, .lineup { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.heading { flex-wrap: wrap; }
.heading h1 { margin-top: 4px; }
.eyebrow, .heading small, .metric small, .panel header p, .muted { color: var(--muted); }
.small, .heading small, .metric small, .panel header p { font-size: 12px; }
.metrics { display: grid; }
.metric { min-width: 0; }
.metric > span, .metric > small, .metric > strong { display: block; }
.metric > strong { line-height: 1.12; font-weight: 500; letter-spacing: -.035em; }
.pill { display: inline-block; border-radius: 999px; padding: 2px 8px; background: var(--soft); color: var(--accent); font-size: 11px; }
.panel { min-width: 0; padding: 20px; background: var(--surface); border: 1px solid var(--line); border-radius: 10px; margin-bottom: 16px; }
.panel header { margin-bottom: 12px; }
.panel header p { margin-top: 4px; }
.bars { display: grid; gap: 10px; }
.bar-row > div { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; }
.bar-row svg { height: 6px; width: 100%; display: block; margin-top: 4px; }
@media screen and (min-width: 901px) { .first-screen { min-height: 820px; } }
@media (max-width: 900px) { .canvas { padding-inline: 20px; } .first-screen { margin-bottom: 28px; } }
@media print {
  .canvas { max-width: none; padding: 0; }
  .panel { box-shadow: none; }
}
`;

const editorialCss = tableCss + `
body { color: #1d2b24; background: #f8f8f2; --accent: #254936; --soft: #edf2ec; --line: #e1e5de; --muted: #56645a; }
.shell { max-width: 1260px; padding: 0 35px 42px; margin: auto; }
.mast { min-height: 62px; display: flex; align-items: center; justify-content: space-between; gap: 10px; border-bottom: 1px solid var(--line); }
.mark { display: flex; align-items: center; gap: 9px; font-size: 12px; font-weight: 600; letter-spacing: .16em; text-transform: uppercase; }
.mark::before { content: ''; flex: 0 0 7px; height: 7px; border-radius: 50%; background: var(--accent); }
.meta { font-size: 12px; color: var(--muted); text-align: right; }
.intro { padding: 29px 0 23px; }
.intro h1 { font: 400 clamp(32px, 3.2vw, 42px)/1.08 var(--font-serif); letter-spacing: -.025em; margin: 0 0 9px; }
.intro p { margin: 0; color: var(--muted); }
.muted { color: var(--muted); }
@media (max-width: 700px) {
  .shell { padding: 0 16px 28px; }
  .mast { min-height: 49px; }
  .intro { padding: 18px 0 14px; }
  .meta { font-size: 10px; }
}
@media print { .shell { max-width: none; padding: 0; } }
`;

export function page({ title, description, workspace, source, body, css = '', script = '', mode = 'editorial' }) {
  const editorial = mode === 'editorial';
  const header = editorial
    ? '<div class="mast"><div class="mark">' + esc(workspace) + '</div><div class="meta">' + esc(source)
      + '</div></div><header class="intro"><h1>' + esc(title) + '</h1><p>' + esc(description) + '</p></header>'
    : '';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<title>' + esc(title) + '</title><style>' + baseCss + (editorial ? editorialCss : '') + css + '</style></head><body>'
    + '<main class="' + (editorial ? 'shell' : 'canvas') + '">' + header + body + '</main>'
    + (script ? '<script>' + script + '</script>' : '') + '</body></html>';
}
