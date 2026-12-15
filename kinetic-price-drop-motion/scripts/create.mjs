#!/usr/bin/env node
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCinemaPrompt } from './cinema-prompt.mjs';
import { detectVideoProvider, generateByokVideo, normalizeVideoProvider, VIDEO_PROVIDERS } from './lib/byok-video.mjs';
import { buildSrtSubtitles, compileDirectorStoryboard } from './lib/director-script.mjs';
import { extractLandscapeCoverFromVideo, postProduceVideo, probeVideoMetadata } from './lib/post-produce.mjs';
import { buildOverlayCards, FRAME, renderOverlayCards } from './overlays.mjs';

const SKILL_ROOT = fileURLToPath(new URL('../', import.meta.url));
const SAMPLE_CLIP = join(SKILL_ROOT, 'assets/sample-preview.mp4');
const MAX_PREVIEW_BYTES = 2_500_000;
const MAX_WEBP_BYTES = 120_000;
const COPY_FIELDS = [
  'brand', 'productName', 'eyebrow', 'headline', 'originalPrice', 'salePrice',
  'savingsBadge', 'specHighlight', 'shippingPerks', 'countdownText', 'promoCode',
  'accent', 'hook', 'benefit', 'cta',
];
const VALUE_FLAGS = {
  '--reference': 'reference',
  '--clip': 'clip',
  '--provider': 'provider',
  '--model': 'model',
  '--avatar-id': 'avatarId',
  '--voice-id': 'voiceId',
  '--cover-time': 'coverTime',
  '--out': 'outDir',
};
const BOOLEAN_FLAGS = {
  '--no-overlays': 'noOverlays',
  '--force-overlays': 'forceOverlays',
  '--dry-run': 'dryRun',
  '--offline-sample': 'offlineSample',
  '--no-sample': 'noSample',
  '--help': 'help',
  '-h': 'help',
};

function parseArgs(argv) {
  const options = { outDir: './out', overrides: {} };
  for (let index = 0; index < argv.length; index++) {
    const token = argv[index];
    const separator = token.indexOf('=');
    const flag = separator < 0 ? token : token.slice(0, separator);
    if (Object.hasOwn(BOOLEAN_FLAGS, flag) && separator < 0) {
      options[BOOLEAN_FLAGS[flag]] = true;
      continue;
    }
    if (!Object.hasOwn(VALUE_FLAGS, flag) && flag !== '--set' && flag !== '--media') {
      throw new Error(`Unknown argument: ${flag}`);
    }
    const value = separator < 0 ? argv[++index] : token.slice(separator + 1);
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}`);
    if (flag === '--set') {
      const split = value.indexOf('=');
      const key = value.slice(0, split);
      if (split < 1 || !COPY_FIELDS.includes(key)) throw new Error('Use --set with a supported key=value pair.');
      options.overrides[key] = value.slice(split + 1).trim();
    } else if (flag === '--media') {
      if (!value.startsWith('product=') || !value.slice(8)) throw new Error('Use --media product=<image>.');
      options.reference ??= value.slice(8);
    } else {
      options[VALUE_FLAGS[flag]] = value;
    }
  }
  if (options.coverTime !== undefined && (!Number.isFinite(Number(options.coverTime)) || Number(options.coverTime) < 0)) {
    throw new Error('--cover-time must be a nonnegative number of seconds.');
  }
  return options;
}

function parsePrice(text) {
  const parts = text.match(/^([$£€¥]?)\s*(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/u);
  if (!parts) return null;
  const cents = Number(parts[2].replaceAll(',', '')) * 100 + Number((parts[3] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? { symbol: parts[1], cents } : null;
}

function savingsBadge(originalPrice, salePrice) {
  const original = parsePrice(originalPrice);
  const sale = parsePrice(salePrice);
  if (!original || !sale || (original.symbol && sale.symbol && original.symbol !== sale.symbol) ||
      original.cents <= sale.cents) return '';
  const saved = original.cents - sale.cents;
  const formatted = (saved / 100).toLocaleString('en-US', { minimumFractionDigits: saved % 100 ? 2 : 0 });
  return `SAVE ${sale.symbol || original.symbol}${formatted} · ${Math.round(saved / original.cents * 100)}% OFF`;
}

function buildCopy(defaults, overrides) {
  const copy = Object.fromEntries(COPY_FIELDS.map(key => [key, overrides[key] ?? defaults[key] ?? '']));
  if (!copy.salePrice) throw new Error('Set a nonempty salePrice.');
  const color = copy.accent.match(/^#([\da-f]{3}|[\da-f]{6})$/i)?.[1];
  if (!color) throw new Error('Set accent to a hex color such as #F59E0B.');
  copy.accent = '#' + (color.length === 3 ? Array.from(color, digit => digit.repeat(2)).join('') : color).toUpperCase();
  copy.eyebrow = overrides.eyebrow ?? (copy.brand === defaults.brand
    ? defaults.eyebrow : ['LIMITED FLASH DROP', copy.brand].filter(Boolean).join(' · '));
  const pricesChanged = copy.originalPrice !== defaults.originalPrice || copy.salePrice !== defaults.salePrice;
  copy.savingsBadge = overrides.savingsBadge ?? (pricesChanged ? savingsBadge(copy.originalPrice, copy.salePrice) : defaults.savingsBadge);
  copy.offer = [copy.promoCode && `CODE: ${copy.promoCode}`, copy.cta].filter(Boolean).join(' · ');
  copy.hook = overrides.hook ?? [copy.eyebrow, copy.headline].filter(Boolean).join(' · ');
  copy.benefit = overrides.benefit ?? [copy.specHighlight, copy.shippingPerks].filter(Boolean).join(' · ');
  return copy;
}

async function localFile(path) {
  const resolved = await realpath(path).catch(() => null);
  const info = resolved && await lstat(resolved).catch(() => null);
  return info?.isFile() && info.size > 0 ? resolved : null;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(`Usage: node scripts/create.mjs [options]
  --reference <photo>      Product photo for live footage
  --clip <raw.mp4>         Add cards to your own footage offline
  --offline-sample        View the bundled demo and render any edited cards separately
  --dry-run               Preview prompts and cards offline, with the demo when available
  --no-sample             Omit the demo in offline or dry-run mode
  --provider <id>         ${Object.keys(VIDEO_PROVIDERS).join(', ')}
  --model <id>            Select a model for the chosen provider
  --avatar-id <id>        Avatar for HeyGen
  --voice-id <id>         Voice for HeyGen
  --set key=value         ${COPY_FIELDS.join(', ')}
  --no-overlays           Skip new cards
  --force-overlays        Apply new cards even over a bundled demo
  --cover-time <seconds>  Select a cover frame
  --out <directory>       Output directory (default: ./out)
  --help                  Show this help`);
    return;
  }

  const [defaults, preset] = await Promise.all(['defaults', 'storyboard'].map(async name =>
    JSON.parse(await readFile(join(SKILL_ROOT, 'references', `${name}.json`), 'utf8')),
  ));
  const { aspect, resolution, fps } = defaults;
  const coverTimeSec = Number(options.coverTime ?? defaults.coverTimeSec);
  const copy = buildCopy(defaults, options.overrides);
  const cards = buildOverlayCards(copy);
  const safeZone = preset.safeZonePx720x1280;
  const isDemo = copy.brand === defaults.brand && copy.productName === defaults.productName;
  const prompt = buildCinemaPrompt({ copy, shots: preset.shots, durationSec: defaults.durationSec, aspect, isDemo });

  const requestedProvider = normalizeVideoProvider(options.provider);
  if (requestedProvider && !Object.hasOwn(VIDEO_PROVIDERS, requestedProvider)) {
    throw new Error('Choose a video provider listed in --help.');
  }
  const explicitlyOffline = options.dryRun || options.clip || options.offlineSample;
  const detected = explicitlyOffline ? {} : detectVideoProvider();
  const provider = requestedProvider || detected.provider || 'gemini-veo';
  const model = options.model || (provider === detected.provider && detected.model) || VIDEO_PROVIDERS[provider].defaultModel;
  const useLive = !explicitlyOffline && Boolean(requestedProvider || detected.hasKey);
  if (useLive && !options.reference) throw new Error('Pass --reference <product photo> to generate live footage.');
  if (useLive && provider === 'heygen' && (!options.avatarId || !options.voiceId)) {
    throw new Error('HeyGen requires --avatar-id and --voice-id.');
  }

  await mkdir(resolve(options.outDir), { recursive: true });
  const outDir = await realpath(resolve(options.outDir));
  const sample = await localFile(SAMPLE_CLIP);
  let sourceClip = null;
  let generation = null;
  if (options.clip) {
    sourceClip = await localFile(options.clip);
    if (!sourceClip) throw new Error('Pass a readable, nonempty local file to --clip.');
    if (['master.mp4', 'hover.mp4'].some(name => sourceClip === join(outDir, name))) {
      throw new Error('Choose an output folder that will not overwrite your input clip.');
    }
  } else if (!useLive && !options.noSample) {
    sourceClip = sample;
  }

  const bundledSampleUsed = Boolean(sample && sourceClip === sample);
  const mode = options.dryRun ? 'dry-run'
    : options.clip ? 'local-clip'
      : useLive ? 'live' : bundledSampleUsed ? 'offline-sample' : 'dry-run';
  const antiDoubleOverlayApplied = bundledSampleUsed && !options.forceOverlays && !options.noOverlays;
  const rendered = options.noOverlays ? [] : await renderOverlayCards({
    cards, beats: preset.overlayBeats, outDir, accent: copy.accent, safeZone,
  });
  if (useLive) {
    try {
      const providerPrompt = provider === 'heygen'
        ? [copy.brand, `Now ${copy.salePrice}`, copy.countdownText, copy.cta].filter(Boolean).join('. ') + '.'
        : prompt;
      generation = await generateByokVideo({
        provider,
        model,
        prompt: providerPrompt,
        referenceImagePath: options.reference,
        durationSec: defaults.durationSec,
        aspectRatio: aspect,
        resolution,
        outPath: join(outDir, 'raw-clip.mp4'),
        avatarId: options.avatarId,
        voiceId: options.voiceId,
        timeoutMs: 600_000,
      });
    } catch (error) {
      if (provider !== 'openai-compatible') throw error;
      // Provider error bodies may contain the merchant's configured endpoint.
      const status = error.message.match(/\bfailed \((\d{3})\)/)?.[1];
      throw new Error(status
        ? `OpenAI-compatible video generation failed (HTTP ${status}).`
        : 'OpenAI-compatible video generation failed. Check the video key, endpoint, model, and reference image.');
    }
    sourceClip = generation.outPath;
  }

  const sourceMeta = sourceClip && await probeVideoMetadata(sourceClip);
  const durationSec = sourceMeta?.videoDurationSec || defaults.durationSec;
  const scaleTime = seconds => Number((seconds * durationSec / defaults.durationSec).toFixed(6));
  const overlayBeats = preset.overlayBeats.map(beat => ({
    ...beat,
    startSec: scaleTime(beat.startSec),
    endSec: scaleTime(beat.endSec),
  }));
  const captionCues = overlayBeats.map((beat, index) => ({ ...beat, text: cards[index].caption }));
  const storyboard = compileDirectorStoryboard({
    style: preset.style,
    brand: copy.brand,
    productName: copy.productName,
    hook: copy.hook,
    benefit: copy.benefit,
    cta: copy.cta,
    price: copy.salePrice,
    emotionArc: preset.emotionArc,
    durationSec,
    aspect,
    shots: isDemo ? preset.shots.map(shot => ({
      ...shot,
      startSec: scaleTime(shot.startSec),
      endSec: scaleTime(shot.endSec),
    })) : undefined,
  });
  Object.assign(storyboard, {
    masterPrompt: prompt, overlayBeats, captionCues,
    offerNotes: { hook: copy.hook, benefit: copy.benefit, cta: copy.cta },
  });

  const writeJson = (name, data) => writeFile(join(outDir, name), JSON.stringify(data, null, 2) + '\n');
  await Promise.all([
    writeJson('storyboard.json', storyboard),
    writeJson('prompt-pack.json', { provider, model, aspect, resolution, fps, durationSec, copy, ...storyboard, safeZone }),
    writeFile(join(outDir, 'prompt.txt'), prompt + '\n'),
    writeFile(join(outDir, 'captions.srt'), buildSrtSubtitles(captionCues)),
  ]);

  const timedOverlays = rendered.map((overlay, index) => ({ ...overlay, ...overlayBeats[index] }));
  const overlays = antiDoubleOverlayApplied ? [] : timedOverlays;
  let media = {};
  if (sourceClip) {
    const result = await postProduceVideo({
      rawClipPath: sourceClip,
      outDir,
      captionOverlayPngs: overlays,
      masterWidth: FRAME.width,
      masterHeight: FRAME.height,
      previewWidth: FRAME.width,
      previewHeight: FRAME.height,
      fps,
      previewCrf: 23,
      maxPreviewBytes: MAX_PREVIEW_BYTES,
      maxPosterBytes: MAX_WEBP_BYTES,
    });
    const cover = await extractLandscapeCoverFromVideo(result.hoverPath, join(outDir, 'cover.webp'), {
      timeSec: coverTimeSec, width: 1200, height: 750, maxBytes: MAX_WEBP_BYTES,
    });
    if (result.hover.bytes > MAX_PREVIEW_BYTES || result.poster.bytes > MAX_WEBP_BYTES || cover.bytes > MAX_WEBP_BYTES) {
      throw new Error('The video preview, poster or cover exceeds its size limit.');
    }
    media = {
      master: result.master,
      hover: result.hover,
      cover: { file: 'cover.webp', bytes: cover.bytes, width: cover.width, height: cover.height, timeSec: cover.timeSec },
      poster: { file: 'poster.webp', bytes: result.poster.bytes },
      qaStrip: { file: 'qa-strip.png', bytes: result.qaStrip.bytes, timestamps: result.qaStrip.timestamps },
    };
  }

  const receipt = {
    slug: defaults.slug,
    mode,
    provider: useLive ? provider : sourceClip && !bundledSampleUsed ? 'local' : bundledSampleUsed ? 'sample' : null,
    model: useLive ? model : null,
    generationSubmissions: generation ? 1 : 0,
    bundledSampleUsed,
    overlaysRendered: rendered.length,
    overlaysComposited: Boolean(sourceClip && overlays.length),
    antiDoubleOverlayApplied,
    durationSec: media.hover?.videoDurationSec ?? durationSec,
    aspect,
    fps,
  };
  await Promise.all([
    writeJson('video-receipt.json', receipt),
    writeJson('manifest.json', {
      schemaVersion: 1,
      ...receipt,
      coverTimeSec,
      safeZone,
      copy,
      overlays: timedOverlays.map(({ pngPath, ...overlay }) => overlay),
      ...media,
    }),
  ]);
  console.log(`Created ${mode} output in ${outDir} (${rendered.length} cards, ${receipt.generationSubmissions} video API submissions).`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
