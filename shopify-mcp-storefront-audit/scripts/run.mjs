#!/usr/bin/env node
import { constants } from 'node:fs';
import { lstat, mkdir, open, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { audit } from './audit.mjs';
import { buildCsv, buildDashboard } from './presentation.mjs';
import { parseSnapshot } from './snapshot.mjs';

const maxBytes = 5 * 1024 * 1024;
const usage = `Usage: node scripts/run.mjs --input <snapshot.json> [--out ./out]
       node scripts/run.mjs --help

Audit a saved Shopify storefront snapshot with Node.js 20+. The runner reads
one local file and writes a JSON scorecard, CSV backlog, and HTML dashboard.
Choose an output folder without files of those names.`;

function options(argv) {
  const flags = new Map();
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!['--input', '--out'].includes(flag) || flags.has(flag) || !value?.trim() || value.startsWith('--')) {
      throw new Error('Invalid or repeated argument: ' + flag);
    }
    flags.set(flag, value);
  }
  if (!flags.has('--input')) throw new Error('Required argument: --input <snapshot.json>');
  return { input: resolve(flags.get('--input')), out: resolve(flags.get('--out') ?? './out') };
}

async function readSnapshot(path) {
  const info = await lstat(path);
  if (!info.isFile() || info.size === 0 || info.size > maxBytes) {
    throw new Error('Input must be a nonempty regular JSON file of at most 5 MiB.');
  }
  const input = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    if (!(await input.stat()).isFile()) throw new Error('Input must be a regular file.');
    const buffer = Buffer.alloc(maxBytes + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await input.read(buffer, length, buffer.length - length, length);
      if (bytesRead === 0) break;
      length += bytesRead;
    }
    if (length > maxBytes) throw new Error('Input exceeds 5 MiB.');
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, length));
  } finally {
    await input.close();
  }
}

async function publish(out, report) {
  const files = [
    ['agent-fix-backlog.csv', buildCsv(report)],
    ['dashboard.html', buildDashboard(report)],
    ['mcp-readiness-report.json', JSON.stringify(report, null, 2) + '\n'],
  ];
  await mkdir(out, { recursive: true, mode: 0o700 });
  if (!(await lstat(out)).isDirectory()) throw new Error('Output must be a directory.');
  for (const [name] of files) {
    const existing = await lstat(resolve(out, name)).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (existing) throw new Error('Output already exists: ' + name + '. Choose a fresh output directory.');
  }
  for (const [name, content] of files) {
    await writeFile(resolve(out, name), content, { flag: 'wx', mode: 0o600 });
  }
}

async function main(argv) {
  if (argv.length === 1 && argv[0] === '--help') {
    console.log(usage);
    return;
  }
  const { input, out } = options(argv);
  const report = audit(parseSnapshot(await readSnapshot(input)));
  await publish(out, report);
  console.log(`Readiness: ${report.overallScore}/100 (grade ${report.grade}). Reports written to ${out}`);
}

main(process.argv.slice(2)).catch(error => {
  console.error('Audit failed: ' + error.message);
  console.error(usage.split('\n', 1)[0]);
  process.exitCode = 1;
});
