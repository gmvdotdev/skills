#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { readSnapshot } from './input.mjs';
import { audit } from './audit.mjs';
import { backlog, dashboard, patchJson } from './render.mjs';

const usage = 'Usage: node scripts/run.mjs --input <snapshot.json-or-html> [--out ./out] [--help]';
async function main() {
  const {
    values: { input, out, help },
  } = parseArgs({
    options: {
      input: { type: 'string' },
      out: { type: 'string', default: './out' },
      help: { type: 'boolean' },
    },
  });
  if (help) return console.log(usage + '\nNode 20+ · Local files up to 5 MiB. Use a fresh output directory.');
  if (!input || !out) throw new Error(usage);
  const { report, patches } = audit(await readSnapshot(input));
  const files = {
    'schema-audit.json': JSON.stringify(report, null, 2) + '\n',
    'schema-patches.json': patchJson({ patches }) + '\n',
    'schema-fix-backlog.csv': backlog(report.pages),
    'dashboard.html': dashboard(report, patches),
  };
  await mkdir(out, { recursive: true });
  for (const [name, body] of Object.entries(files)) {
    await writeFile(join(out, name), body, { flag: 'wx', mode: 0o600 });
  }
  console.log(
    report.summary.totalPages +
      ' pages audited · ' +
      report.summary.score +
      '/100 · ' +
      patches.length +
      ' drafts',
  );
}
main().catch((error) => {
  console.error(error.code === 'EEXIST' ? 'Output exists. Choose a fresh directory.' : error.message);
  process.exitCode = 1;
});
