#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildVisualArtifacts, parseVisualArgs } from './lib/slot-builder.mjs';

const SKILL_DIR = dirname(dirname(fileURLToPath(import.meta.url)));

const USAGE = `Usage: node scripts/create.mjs --out <dir> [options]

Options:
  --out <dir>              Output directory (default: ./out)
  --theme <preset>         Theme preset (default: amazon-clean)
  --accent <hex>           Accent hex color (default: #C99649)
  --ratios <list>          Comma-separated ratios (default: 970x600,1464x600)
  --media product=<path>   Transparent product PNG/WebP
  --data <json>            JSON file overriding slot defaults
  --set key=value          Override individual slot values
  --auto-fit               Enable bounded headline auto-fit scaling
  --help                   Show this message
`;

async function main() {
  const defaults = JSON.parse(await readFile(join(SKILL_DIR, 'references/defaults.json'), 'utf8'));
  const opts = parseVisualArgs(process.argv.slice(2), {
    out: './out',
    theme: 'amazon-clean',
    accent: '#C99649',
    ratios: ['970x600', '1464x600'],
    set: defaults,
  });

  if (opts.help) {
    console.log(USAGE);
    return;
  }

  const templateHtml = await readFile(join(SKILL_DIR, 'references/template.html'), 'utf8');
  const result = await buildVisualArtifacts({
    templateHtml,
    outDir: opts.out,
    theme: opts.theme,
    accent: opts.accent,
    ratios: opts.ratios,
    dataPath: opts.data,
    set: opts.set,
    media: opts.media,
    autoFit: opts.autoFit,
    ratioMode: opts.ratioMode,
  });

  console.log(`Built ${result.outputs.length} Amazon A+ module(s) in ${result.outDir}`);
  for (const out of result.outputs) {
    console.log(`  - ${out.file} (${out.width}x${out.height}${out.safeZone ? ' · ' + out.safeZone : ''})`);
  }
}

main().catch((error) => {
  console.error('FAIL create:', error.message);
  process.exitCode = 1;
});
