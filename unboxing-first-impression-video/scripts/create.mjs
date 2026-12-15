#!/usr/bin/env node
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { generateByokVideo, SUPPORTED_VIDEO_PROVIDERS } from './lib/byok-video.mjs';
import { buildSrtSubtitles } from './lib/director-script.mjs';
import { extractLandscapeCoverFromVideo, postProduceVideo, probeVideoMetadata } from './lib/post-produce.mjs';
import { buildStoryboard, defaults } from './storyboard.mjs';

const sample = fileURLToPath(new URL('../assets/sample-preview.mp4', import.meta.url));
const copyKeys = ['brand', 'productName', 'hook', 'benefit', 'cta', 'price', 'packagingNote', 'emotionArc'];
const sizes = { '9:16': [720, 1280], '16:9': [1280, 720], '1:1': [720, 720] };
const string = { type: 'string' };
const flag = { type: 'boolean' };

function executionMode(opts) {
  if (opts['dry-run']) return 'dry-run';
  if (opts.clip) return 'local-clip';
  if (opts['offline-sample']) return 'offline-sample';
  return opts.provider ? 'live' : 'dry-run';
}

export async function create(argv) {
  const { values: opts } = parseArgs({ args: argv, options: {
    reference: string, media: string, clip: string, provider: string, model: string,
    duration: string, aspect: string, resolution: string, 'cover-time': string,
    'avatar-id': string, 'voice-id': string, set: { ...string, multiple: true },
    'dry-run': flag, 'offline-sample': flag, 'no-sample': flag,
    out: string, help: { ...flag, short: 'h' },
  } });
  if (opts.help) {
    console.log(`Usage: node scripts/create.mjs [--out ./out] [--set key=value]...
  --dry-run [--no-sample] | --offline-sample | --clip file.mp4
  --reference photo.png --provider ${SUPPORTED_VIDEO_PROVIDERS.join('|')} [--model name]
  --duration seconds --aspect 9:16|16:9|1:1 --resolution 480p|720p|1080p --cover-time seconds
  HeyGen: --avatar-id id --voice-id id
  Copy: ${copyKeys.join(', ')}`);
    return;
  }

  const overrides = {};
  for (const pair of opts.set ?? []) {
    const i = pair.indexOf('=');
    const key = pair.slice(0, i).trim();
    const value = pair.slice(i + 1).trim();
    if (i < 1 || !copyKeys.includes(key) || !value) throw new Error('Expected --set with a supported key and a nonempty value.');
    overrides[key] = value;
  }
  const reference = opts.reference || opts.media?.replace(/^product=/, '');
  const durationSec = Number(opts.duration ?? defaults.durationSec);
  const aspect = opts.aspect ?? defaults.aspect;
  const resolution = opts.resolution ?? defaults.resolution;
  const coverTimeSec = Number(opts['cover-time'] ?? defaults.coverTimeSec * durationSec / defaults.durationSec);
  const fps = defaults.fps;
  if (!Number.isFinite(durationSec) || durationSec < 1) throw new Error('Duration must be at least one second.');
  if (!(coverTimeSec >= 0 && coverTimeSec < durationSec)) throw new Error('Pick a cover time within the video.');
  if (!Object.hasOwn(sizes, aspect) || !['480p', '720p', '1080p'].includes(resolution)) throw new Error('Check --aspect and --resolution.');
  if (opts.clip !== undefined && !opts.clip.trim()) throw new Error('Provide a local file with --clip.');
  if (opts['offline-sample'] && (opts.clip || opts['no-sample'])) throw new Error('Choose one source for the preview.');

  // Only an explicit provider can start a paid job. Local paths never build a provider request.
  const mode = executionMode(opts);
  if (mode === 'live') {
    if (!SUPPORTED_VIDEO_PROVIDERS.includes(opts.provider)) throw new Error('Choose a provider listed in --help.');
    if (opts.provider === 'heygen') {
      if (!opts['avatar-id'] || !opts['voice-id']) throw new Error('HeyGen needs --avatar-id and --voice-id.');
    } else if (!reference) throw new Error('Provide a product photo with --reference.');
  }

  const useSample = mode !== 'live' && !opts.clip && !opts['no-sample'];
  const demo = !opts.set && !opts.clip && (!reference || basename(reference) === 'nord-collagen.png');
  const board = buildStoryboard({ overrides, demo, durationSec, aspect, useSample });
  const out = resolve(opts.out || './out');
  await mkdir(out, { recursive: true });
  const save = (file, data) => writeFile(join(out, file), JSON.stringify(data, null, 2) + '\n');
  const plan = { slug: defaults.slug, durationSec, aspect, resolution, fps, coverTimeSec };
  await Promise.all([
    save('storyboard.json', board),
    save('prompt-pack.json', { ...plan, ...board, provider: opts.provider ?? null, model: opts.model ?? null }),
    writeFile(join(out, 'captions.srt'), buildSrtSubtitles(board.captionCues)),
  ]);

  let source = opts.clip ? resolve(opts.clip) : useSample ? sample : null;
  const manifest = { ...plan, mode, source: opts.clip ? 'local-clip' : useSample ? 'sample' : null };
  if (mode === 'live') {
    const avatar = opts.provider === 'heygen';
    const result = await generateByokVideo({
      prompt: avatar ? board.shots.map(shot => shot.voiceover).join(' ') : board.masterPrompt,
      referenceImagePath: avatar ? '' : reference,
      provider: opts.provider, model: opts.model, avatarId: opts['avatar-id'], voiceId: opts['voice-id'],
      durationSec, aspectRatio: aspect, resolution, outPath: join(out, 'raw-clip.mp4'),
      timeoutMs: 600000,
    }).catch(() => { throw new Error('Video generation failed. Check the provider job status and account settings before retrying.'); });
    source = result.outPath;
    Object.assign(manifest, { source: 'live', provider: result.provider, model: result.model });
  }
  if (source) {
    const [width, height] = sizes[aspect];
    const post = await postProduceVideo({
      rawClipPath: source, outDir: out, fps, masterWidth: width, masterHeight: height,
      previewWidth: width, previewHeight: height, masterCrf: 18, previewCrf: 23,
      maxPreviewBytes: 2500000, maxPosterBytes: 120000,
    });
    // Preserve the reviewed encode byte for byte when showing the native sample.
    if (useSample && aspect === defaults.aspect) {
      await copyFile(sample, post.hoverPath);
      post.hover = await probeVideoMetadata(post.hoverPath);
    }
    const cover = await extractLandscapeCoverFromVideo(post.hoverPath, join(out, 'cover.webp'), {
      timeSec: coverTimeSec, maxBytes: 120000, quality: 86,
    });
    manifest.hover = post.hover;
    manifest.poster = { bytes: post.poster.bytes, width, height };
    manifest.cover = { bytes: cover.bytes, width: cover.width, height: cover.height, timeSec: cover.timeSec };
  }
  await Promise.all([save('manifest.json', manifest), save('video-receipt.json', manifest)]);
  console.log(`OK ${defaults.slug} · ${mode} · footage: ${manifest.source ?? 'none'}`);
  return manifest;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  create(process.argv.slice(2)).catch(error => {
    console.error('Cannot create reel:', error.message);
    process.exitCode = 1;
  });
}
