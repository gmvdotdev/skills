#!/usr/bin/env node
import { copyFile, mkdir, open, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { generateByokVideo, SUPPORTED_VIDEO_PROVIDERS } from './lib/byok-video.mjs';
import { buildSrtSubtitles } from './lib/director-script.mjs';
import { extractLandscapeCoverFromVideo, postProduceVideo, probeVideoMetadata } from './lib/post-produce.mjs';
import { buildStoryboard, copyKeys, defaults } from './storyboard.mjs';
import { captionOverlays } from './captions.mjs';

const sample = fileURLToPath(new URL('../assets/sample-preview.mp4', import.meta.url));
const string = { type: 'string' };
const flag = { type: 'boolean' };

function parseCopy(pairs) {
  const overrides = {};
  for (const pair of pairs) {
    const split = pair.indexOf('=');
    const key = pair.slice(0, split).trim();
    const value = pair.slice(split + 1).trim();
    if (split < 1 || !copyKeys.includes(key) || !value) throw new Error('Use --set with a supported key and nonempty value.');
    overrides[key] = value;
  }
  return overrides;
}

async function localClip(path) {
  if (!path.trim()) throw new Error('Provide a local MP4 file.');
  const source = resolve(path);
  // Reject playlists and URL inputs before handing any local clip to the media tools.
  const file = await open(source, 'r');
  try {
    const { buffer } = await file.read(Buffer.alloc(8));
    if (buffer.toString('ascii', 4) !== 'ftyp') throw new Error('Expected a local MP4 file.');
  } finally {
    await file.close();
  }
  return source;
}

function executionMode(opts) {
  if (opts['dry-run']) return 'dry-run';
  if (opts.clip) return 'local-clip';
  if (opts['offline-sample']) return 'offline-sample';
  return opts.provider ? 'live' : 'dry-run';
}

export async function create(argv, { env } = {}) {
  const { values: opts, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    reference: string, media: string, clip: string, provider: string, model: string,
    duration: string, 'cover-time': string, 'avatar-id': string, 'voice-id': string,
    set: { ...string, multiple: true }, 'dry-run': flag, 'offline-sample': flag, 'no-sample': flag,
    'burn-captions': flag, out: string, help: { ...flag, short: 'h' },
  } });
  if (opts.help) {
    console.log(`Usage: node scripts/create.mjs [--out ./out] [--set key=value]...
  --dry-run [--no-sample] | --offline-sample | --clip local.mp4
  --reference photo.png --provider ${SUPPORTED_VIDEO_PROVIDERS.join('|')} [--model name]
  HeyGen requires --avatar-id and --voice-id
  --duration seconds --cover-time seconds --burn-captions (requires local sharp)
  Copy fields: ${copyKeys.join(', ')}
  Only an explicit provider without an offline flag or clip starts a paid generation.`);
    return;
  }
  if (positionals.length && !opts.set) throw new Error('Use --set before the copy fields.');
  const overrides = parseCopy([...(opts.set ?? []), ...positionals]);
  const reference = opts.reference ?? opts.media?.replace(/^product=/, '');
  const clip = opts.clip !== undefined ? await localClip(opts.clip) : null;
  if (opts['offline-sample'] && (clip || opts['no-sample'])) throw new Error('Choose one preview source.');
  const mode = executionMode(opts);
  const demo = !clip && !opts.set && (!reference || basename(reference) === 'mora-drink.png');
  const { slug, aspect, resolution, fps } = defaults;
  const clipDuration = clip ? (await probeVideoMetadata(clip)).videoDurationSec : null;
  const durationSec = Number(opts.duration ?? clipDuration ?? defaults.durationSec);
  const useSample = mode === 'offline-sample' ||
    (mode === 'dry-run' && demo && !opts['no-sample'] && durationSec === defaults.durationSec);
  const coverTimeSec = Number(opts['cover-time'] ?? defaults.coverTimeSec * durationSec / defaults.durationSec);
  if (!Number.isFinite(durationSec) || durationSec < 1) throw new Error('Duration must be at least one second.');
  if (clip && Math.abs(clipDuration - durationSec) > 1 / fps) throw new Error('Omit --duration to match the local footage.');
  if (!(coverTimeSec >= 0 && coverTimeSec < durationSec)) throw new Error('Choose a cover time inside the clip.');
  if (useSample && (!demo || durationSec !== defaults.durationSec)) throw new Error('The sample is only available with the original demo settings.');
  const avatar = opts.provider === 'heygen';
  if (mode === 'live') {
    if (!SUPPORTED_VIDEO_PROVIDERS.includes(opts.provider)) throw new Error('Choose a provider listed in --help.');
    if (avatar && (!opts['avatar-id'] || !opts['voice-id'])) throw new Error('HeyGen requires --avatar-id and --voice-id.');
    if (!avatar && !reference?.trim()) throw new Error('Provide a product photo with --reference.');
  }

  const board = buildStoryboard({ demo, overrides, durationSec });
  const plan = { slug, durationSec, aspect, resolution, fps, coverTimeSec };
  const out = resolve(opts.out || './out');
  await mkdir(out, { recursive: true });
  const save = (name, data) => writeFile(join(out, name), JSON.stringify(data, null, 2) + '\n');
  await Promise.all([
    save('storyboard.json', board),
    save('prompt-pack.json', { ...plan, ...board, provider: opts.provider ?? null, model: opts.model ?? null }),
    writeFile(join(out, 'captions.srt'), buildSrtSubtitles(board.captionCues)),
  ]);

  let source = clip ?? (useSample ? sample : null);
  // Prepare optional artwork before submitting a paid job. The demo already has open captions.
  const captionOverlayPngs = opts['burn-captions'] && !useSample ? await captionOverlays(board, out) : [];
  const receipt = {
    ...plan, mode, source: clip ? 'local-clip' : useSample ? 'sample' : null,
    captionsBurned: useSample || (Boolean(clip || mode === 'live') && captionOverlayPngs.length > 0),
  };
  if (mode === 'live') {
    const result = await generateByokVideo({
      env, provider: opts.provider, model: opts.model, durationSec, aspectRatio: aspect, resolution,
      prompt: avatar ? board.shots.map(shot => shot.voiceover).join(' ') : board.masterPrompt,
      avatarId: opts['avatar-id'], voiceId: opts['voice-id'], referenceImagePath: avatar ? '' : reference,
      outPath: join(out, 'raw-clip.mp4'), timeoutMs: 600000,
    }).catch(() => { throw new Error('Video generation failed. Check your credentials and provider job status before retrying.'); });
    source = result.outPath;
    Object.assign(receipt, { source: 'live', provider: result.provider, model: result.model });
  }
  if (source) {
    const post = await postProduceVideo({
      rawClipPath: source, outDir: out, captionOverlayPngs, masterWidth: 720, masterHeight: 1280, fps,
      previewWidth: 720, previewHeight: 1280, masterCrf: 18, previewCrf: 23,
      maxPreviewBytes: 2500000, maxPosterBytes: 120000,
    });
    // Use the reviewed file without another lossy encode for the public preview.
    if (useSample) await copyFile(sample, post.hoverPath);
    const cover = await extractLandscapeCoverFromVideo(post.hoverPath, join(out, 'cover.webp'), {
      timeSec: coverTimeSec, quality: 86, maxBytes: 120000,
    });
    receipt.hover = useSample ? await probeVideoMetadata(post.hoverPath) : post.hover;
    receipt.poster = { bytes: post.poster.bytes, width: 720, height: 1280 };
    receipt.cover = { bytes: cover.bytes, width: cover.width, height: cover.height, timeSec: cover.timeSec };
  }
  await Promise.all([save('manifest.json', receipt), save('video-receipt.json', receipt)]);
  console.log(`OK ${slug} · ${mode} · footage: ${receipt.source ?? 'none'}`);
  return receipt;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  create(process.argv.slice(2)).catch(error => {
    console.error('Cannot create ad:', error.message);
    process.exitCode = 1;
  });
}
