#!/usr/bin/env node
import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { audit, backlogCsv } from './audit.mjs';
import { dashboard } from './dashboard.mjs';

const usage = 'Usage: node scripts/run.mjs --input <snapshot.json> [--out ./out] [--help]';

async function main() {
  const { values: { input, out, help } } = parseArgs({ options: {
    input: { type: 'string' }, out: { type: 'string', default: './out' }, help: { type: 'boolean' },
  } });
  if (help) return console.log(usage);
  if (!input || !out) throw new Error(usage);
  const info = await lstat(input);
  if (!info.isFile()) throw new Error('Use a regular JSON file, without symlinks.');
  if (info.size > 5 * 1024 * 1024) throw new Error('Snapshot exceeds the 5 MiB limit.');
  const text = await readFile(input, 'utf8');
  let snapshot;
  try {
    snapshot = JSON.parse(text);
  } catch {
    throw new Error('Invalid snapshot JSON. Check the file before trying again.');
  }
  const report = audit(snapshot);
  const files = {
    'analytics-audit.json': JSON.stringify(report, null, 2) + '\n',
    'tracking-fix-backlog.csv': backlogCsv(report.findings),
    'dashboard.html': dashboard(report),
  };
  await mkdir(out, { recursive: true });
  if (!(await lstat(out)).isDirectory() || (await readdir(out)).length) {
    throw new Error('Choose a new or empty output directory.');
  }
  for (const [name, contents] of Object.entries(files)) {
    await writeFile(join(out, name), contents, { flag: 'wx', mode: 0o600 });
  }
  console.log(`Tracking score ${report.overallScore}/100 · ${report.findings.length} findings · ${out}`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
