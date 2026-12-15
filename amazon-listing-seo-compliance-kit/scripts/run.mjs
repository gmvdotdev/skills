#!/usr/bin/env node
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseListings, rewriteCsv } from './csv.mjs';
import { auditCatalog } from './audit.mjs';
import { renderDashboard } from './dashboard.mjs';

const MAX_INPUT_BYTES = 5 * 1024 * 1024;
const usage = 'Usage: node scripts/run.mjs --input <listings.csv> [--out ./out] [--help]';

function parseArgs(args) {
  const options = new Map();
  for (let index = 0; index < args.length; index += 2) {
    const flag = args[index];
    const value = args[index + 1];
    if (!['--input', '--out'].includes(flag) || options.has(flag) || !value?.trim() || value.startsWith('--')) {
      throw new Error(usage);
    }
    options.set(flag, value);
  }
  if (!options.has('--input')) throw new Error(usage);
  return { input: resolve(options.get('--input')), out: resolve(options.get('--out') ?? './out') };
}

async function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log(usage);
    return;
  }

  const { input, out } = parseArgs(args);
  const inputInfo = await lstat(input);
  if (!inputInfo.isFile()) throw new Error('Input must be a regular CSV file.');
  if (inputInfo.size > MAX_INPUT_BYTES) throw new Error('Input CSV exceeds the 5 MiB limit.');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(await readFile(input));
  const report = auditCatalog(parseListings(text));
  const outputs = [
    ['listing-audit.json', JSON.stringify(report, null, 2) + '\n'],
    ['backend-keywords-rewrite.csv', rewriteCsv(report.asins)],
    ['dashboard.html', renderDashboard(report)],
  ];

  await mkdir(out, { recursive: true, mode: 0o700 });
  if (!(await lstat(out)).isDirectory()) throw new Error('Output path must be a regular directory.');
  for (const [name] of outputs) {
    const existing = await lstat(join(out, name)).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (existing) throw new Error(`Output already exists: ${name}. Choose a fresh output directory.`);
  }
  for (const [name, content] of outputs) {
    await writeFile(join(out, name), content, { flag: 'wx', mode: 0o600 });
  }

  console.log(`Audited ${report.summary.listingCount} listings. Reports saved to ${out}`);
}

main(process.argv.slice(2)).catch(error => {
  console.error('Amazon listing audit: ' + error.message);
  process.exitCode = 1;
});
