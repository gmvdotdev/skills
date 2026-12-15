#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatGuardReport } from './lib/layout-guard.mjs';
import { convertPngToWebp, renderStillBatch } from './lib/render-media.mjs';

export async function renderAds(dir, manifest) {
  const jobs = manifest.outputs.map(item => {
    const id = item.ratio === '1200x750' ? 'cover' : 'variant-' + item.ratio.replace(':', 'x');
    const base = join(dir, 'renders', id);
    return {
      id,
      htmlPath: join(dir, item.file),
      outPng: base + '.png',
      outWebp: base + '.webp',
      width: item.width,
      height: item.height,
      dpr: 1,
      offline: true,
      guard: true,
      autoFit: manifest.autoFit,
      safeZone: item.safeZone,
      failOnGuard: true,
      webpQuality: 84,
    };
  });

  for (const result of await renderStillBatch(jobs)) {
    const limit = result.id === 'cover' ? 120_000 : 350 * 1024;
    let bytes = result.webpBytes;
    for (const quality of [76, 66, 56, 46]) {
      if (bytes && bytes <= limit) break;
      const encoded = await convertPngToWebp(result.pngPath, result.webpPath, { quality });
      bytes = encoded?.bytes;
    }
    if (!bytes || bytes > limit) throw new Error(`Cannot encode ${result.id}.webp within ${limit} bytes`);
    console.log(`${result.id}: ${formatGuardReport(result.guardReport)} · ${bytes} bytes`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--help') {
    console.log('Usage: node scripts/render.mjs --dir <build-directory>');
  } else {
    const dir = resolve(process.argv[2] === '--dir' ? process.argv[3] : './out');
    const manifest = JSON.parse(await readFile(join(dir, 'build-manifest.json'), 'utf8'));
    await renderAds(dir, manifest);
  }
}
