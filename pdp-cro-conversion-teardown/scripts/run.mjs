#!/usr/bin/env node
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { audit } from './audit.mjs';
import { dashboardHtml } from './dashboard.mjs';
import { dollars } from './experiment-math.mjs';

const USAGE = 'Usage: node scripts/run.mjs --input <pdp.json-or-html> [--out ./out] [--help]';
const MAX_INPUT_BYTES = 5 * 1024 * 1024;
const CSV_COLUMNS = [
  'rank', 'hypothesis_id', 'pillar', 'hypothesis', 'primary_metric', 'guardrail_metric',
  'impact', 'confidence', 'ease', 'ice_score', 'est_runtime_days', 'recommended_method',
  'est_monthly_gmv_low_usd', 'est_monthly_gmv_base_usd',
];

export function encodeCsvCell(value) {
  let text = String(value ?? '');
  if (/^\s*[=+@\-\t\r]/.test(text)) text = "'" + text;
  return /[,"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function roadmapCsv(roadmap) {
  const rows = roadmap.map(test => [
    test.rank, test.hypothesisId, test.pillar, test.hypothesis, test.primaryMetric, test.guardrailMetric,
    test.impact, test.confidence, test.ease, test.iceScore, test.estimatedRuntimeDays, test.recommendedMethod,
    dollars(test.modeledMonthlyGmv.lowCents), dollars(test.modeledMonthlyGmv.baseCents),
  ]);
  return [CSV_COLUMNS, ...rows].map(row => row.map(encodeCsvCell).join(',')).join('\r\n') + '\r\n';
}

function parseArgs(args) {
  const options = new Map();
  for (let index = 0; index < args.length; index += 2) {
    const [flag, value] = [args[index], args[index + 1]];
    if (!['--input', '--out'].includes(flag) || options.has(flag) || !value || value.startsWith('--')) {
      throw new Error(USAGE);
    }
    options.set(flag, value);
  }
  if (!options.has('--input')) throw new Error(USAGE);
  return [resolve(options.get('--input')), resolve(options.get('--out') ?? './out')];
}

async function main(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    console.log(USAGE);
    return;
  }
  const [input, out] = parseArgs(args);
  const extension = extname(input).toLowerCase();
  if (!['.json', '.html', '.htm'].includes(extension)) throw new Error('Input must be a .json, .html or .htm file.');
  const info = await lstat(input);
  if (!info.isFile() || info.size === 0 || info.size > MAX_INPUT_BYTES) {
    throw new Error('Input must be a nonempty regular file of at most 5 MiB.');
  }
  const raw = (await readFile(input, 'utf8')).replace(/^\uFEFF/, '');
  const report = audit(extension === '.json' ? JSON.parse(raw) : { html: raw }, extension === '.json' ? 'json' : 'html');
  const outputs = new Map([
    ['cro-teardown.json', JSON.stringify(report, null, 2) + '\n'],
    ['ab-test-roadmap.csv', roadmapCsv(report.abTestRoadmap)],
    ['dashboard.html', dashboardHtml(report)],
  ]);
  await mkdir(out, { recursive: true, mode: 0o700 });
  const directory = await lstat(out);
  if (!directory.isDirectory()) throw new Error('Output must be a local directory.');
  for (const name of outputs.keys()) {
    const existing = await lstat(join(out, name)).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (existing) throw new Error(`Output already exists: ${name}. Choose a fresh output directory.`);
  }
  // Acquire the report path exclusively before peers create the remaining files.
  for (const [name, content] of outputs) await writeFile(join(out, name), content, { flag: 'wx', mode: 0o600 });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => {
    console.error(`PDP teardown: ${error.message}`);
    process.exitCode = 1;
  });
}
