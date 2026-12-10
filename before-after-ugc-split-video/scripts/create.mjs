#!/usr/bin/env node
// Factory D real-video skill runner.
// Compiles 4-beat director storyboard + product anchor prompt + SRT captions,
// generates video via user-supplied provider (Google Gemini Veo / OpenAI Sora / FAL Kling / HeyGen / OpenAI-Compatible)
// or local clip / built-in sample preview, and post-produces hover.mp4, poster.webp, and 16:10 cover.webp.

import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectVideoProvider, generateByokVideo } from './lib/byok-video.mjs';
import { buildSrtSubtitles, compileDirectorStoryboard } from './lib/director-script.mjs';
import { extractLandscapeCoverFromVideo, postProduceVideo } from './lib/post-produce.mjs';

const SKILL_ROOT = fileURLToPath(new URL('../', import.meta.url));
const DEFAULTS_PATH = join(SKILL_ROOT, 'references/defaults.json');
const STORYBOARD_PATH = join(SKILL_ROOT, 'references/storyboard.json');
const SAMPLE_CLIP_PATH = join(SKILL_ROOT, 'assets/sample-preview.mp4');

function parseArgs(argv) {
  const opts = {
    outDir: './out',
    reference: '',
    clip: '',
    provider: '',
    model: '',
    durationSec: null,
    aspect: '',
    resolution: '',
    coverTimeSec: null,
    dryRun: false,
    offlineSample: false,
    noSample: false,
    overrides: {},
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') { opts.help = true; continue; }
    if (token === '--dry-run') { opts.dryRun = true; continue; }
    if (token === '--offline-sample') { opts.offlineSample = true; continue; }
    if (token === '--no-sample') { opts.noSample = true; continue; }

    let flag = token;
    let inline;
    const eq = token.indexOf('=');
    if (token.startsWith('--') && eq > 2) {
      flag = token.slice(0, eq);
      inline = token.slice(eq + 1);
    }
    const next = () => {
      if (inline !== undefined) return inline;
      const val = argv[++i];
      if (val === undefined) throw new Error(`Missing value for ${flag}`);
      return val;
    };

    switch (flag) {
      case '--out':
        opts.outDir = next();
        break;
      case '--reference':
      case '--product':
        opts.reference = next();
        break;
      case '--media': {
        const pair = next();
        const sep = pair.indexOf('=');
        const key = sep > 0 ? pair.slice(0, sep).trim() : 'product';
        const val = sep > 0 ? pair.slice(sep + 1).trim() : pair.trim();
        if (key === 'product' || !opts.reference) opts.reference = val;
        break;
      }
      case '--clip':
        opts.clip = next();
        break;
      case '--provider':
        opts.provider = next();
        break;
      case '--model':
        opts.model = next();
        break;
      case '--duration':
        opts.durationSec = Number(next());
        break;
      case '--aspect':
        opts.aspect = next();
        break;
      case '--resolution':
        opts.resolution = next();
        break;
      case '--cover-time':
        opts.coverTimeSec = Number(next());
        break;
      case '--set': {
        const pair = next();
        const sep = pair.indexOf('=');
        if (sep <= 0) throw new Error(`Invalid --set value "${pair}". Expected key=value.`);
        const k = pair.slice(0, sep).trim();
        const v = pair.slice(sep + 1).trim();
        opts.overrides[k] = v;
        break;
      }
      default:
        throw new Error(`Unknown argument: ${token}`);
    }
  }

  return opts;
}

async function fileExists(path) {
  const st = await lstat(path).catch(() => null);
  return Boolean(st && st.isFile() && st.size > 0);
}

function buildCinemaMasterPrompt(storyboard, { brand, productName, presetShots, hasCustomCopyOverrides, defaults }) {
  const fullProduct = [brand, productName].map(s => String(s || '').trim()).filter(Boolean).join(' ') || 'the featured product';
  const productAnchor =
    (!hasCustomCopyOverrides && String(defaults.productVisualAnchor || '').trim()) ||
    `Keep the exact shape, proportions, finish, color, and crisp front branding of ${fullProduct} verbatim from the uploaded reference image; zero warped or garbled text.`;

  const beatLines = storyboard.shots.map((shot, idx) => {
    const presetVisual = !hasCustomCopyOverrides ? presetShots?.[idx]?.visual : '';
    const sceneAction = presetVisual || shot.videoPrompt || `Authentic handheld shot featuring ${fullProduct}.`;
    const spoken = shot.voiceover ? ` Spoken English dialogue by the on-camera creator: "${shot.voiceover}"` : '';
    return `[${shot.startSec}s-${shot.endSec}s ${shot.role}] ${sceneAction} Camera: ${shot.camera}. Lighting: ${shot.lighting}. Mood: ${shot.emotion}.${spoken}`;
  });

  return [
    `Realistic ${storyboard.durationSec}-second vertical ${storyboard.aspect} smartphone-shot DTC before-and-after transformation commercial featuring ${fullProduct}.`,
    `Use the uploaded reference image strictly as the exact physical product prop reference (NOT as a literal starting frame or white cutout).`,
    productAnchor,
    `Natural live-action transformation with synchronized lip movement, crisp stereo English voiceover spoken by the on-camera creator, and realistic ambient desk foley (soft power-switch tap, natural room tone); no overpowering music.`,
    `Visual cleanliness: frame subject and product inside the upper-middle TikTok safe zone with bottom and right edges clear; NO burned-in on-screen text, NO subtitles, NO artificial split-screen graphic bars, NO watermarks.`,
    ...beatLines,
  ].join(' ');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const defaults = JSON.parse(await readFile(DEFAULTS_PATH, 'utf8'));
  const storyboardPreset = JSON.parse(await readFile(STORYBOARD_PATH, 'utf8'));

  if (opts.help) {
    console.log(
      `Usage: node scripts/create.mjs [--reference <product.png>] [--clip <raw.mp4>] [--provider <gemini-veo|openai-sora|fal-kling|heygen|openai-compatible>] [--model <model>] [--set key=value] [--dry-run] [--out ./out]`,
    );
    return;
  }

  const outDir = resolve(process.cwd(), opts.outDir);
  await mkdir(outDir, { recursive: true });

  const brand = opts.overrides.brand ?? defaults.brand;
  const productName = opts.overrides.productName ?? defaults.productName;
  const hook = opts.overrides.hook ?? defaults.hook;
  const benefit = opts.overrides.benefit ?? defaults.benefit;
  const cta = opts.overrides.cta ?? defaults.cta;
  const price = opts.overrides.price ?? defaults.price;
  const emotionArc = opts.overrides.emotionArc ?? defaults.emotionArc;
  const durationSec = Number.isFinite(opts.durationSec) && opts.durationSec > 0
    ? opts.durationSec
    : Number(defaults.durationSec) || 10;
  const aspect = opts.aspect || defaults.aspect || '9:16';
  const resolution = opts.resolution || defaults.resolution || '720p';
  const fps = Number(defaults.fps) || 24;
  const coverTimeSec = Number.isFinite(opts.coverTimeSec) && opts.coverTimeSec >= 0
    ? opts.coverTimeSec
    : Number(defaults.coverTimeSec) || 4.5;

  const hasCustomCopyOverrides = Object.keys(opts.overrides).length > 0;
  const storyboard = compileDirectorStoryboard({
    style: defaults.style,
    brand,
    productName,
    hook,
    benefit,
    cta,
    price,
    emotionArc,
    durationSec,
    aspect,
    shots: hasCustomCopyOverrides ? null : storyboardPreset.shots,
  });

  const cinemaMasterPrompt = buildCinemaMasterPrompt(storyboard, {
    brand,
    productName,
    presetShots: storyboardPreset.shots,
    hasCustomCopyOverrides,
    defaults,
  });
  storyboard.masterPrompt = cinemaMasterPrompt;

  const srtContent = buildSrtSubtitles(storyboard.captionCues);
  const detected = detectVideoProvider();
  const resolvedProvider = opts.provider || detected.provider || defaults.defaultProvider || 'gemini-veo';
  const resolvedModel = opts.model || detected.model || defaults.defaultModel || 'veo-2.0-generate-001';

  const promptPack = {
    slug: defaults.slug,
    style: storyboard.style,
    brand,
    productName,
    aspect,
    resolution,
    durationSec,
    fps,
    coverTimeSec,
    provider: resolvedProvider,
    model: resolvedModel,
    masterPrompt: storyboard.masterPrompt,
    shots: storyboard.shots,
    safeZone: storyboard.safeZone,
  };

  await Promise.all([
    writeFile(join(outDir, 'storyboard.json'), JSON.stringify(storyboard, null, 2) + '\n', 'utf8'),
    writeFile(join(outDir, 'captions.srt'), srtContent, 'utf8'),
    writeFile(join(outDir, 'prompt-pack.json'), JSON.stringify(promptPack, null, 2) + '\n', 'utf8'),
  ]);

  let generationResult;
  let sourceClipForPost = '';
  let executionMode = 'dry-run';

  if (opts.clip) {
    executionMode = 'local-clip';
    generationResult = await generateByokVideo({
      clipPath: opts.clip,
      outPath: join(outDir, 'raw-clip.mp4'),
      cwd: process.cwd(),
    });
    sourceClipForPost = generationResult.outPath;
  } else if (!opts.dryRun && !opts.offlineSample && detected.hasKey) {
    executionMode = 'live';
    generationResult = await generateByokVideo({
      prompt: storyboard.masterPrompt,
      referenceImagePath: opts.reference,
      provider: resolvedProvider,
      model: resolvedModel,
      durationSec,
      aspectRatio: aspect,
      resolution,
      outPath: join(outDir, 'raw-clip.mp4'),
      dryRun: false,
      cwd: process.cwd(),
    });
    sourceClipForPost = generationResult.outPath;
  } else {
    generationResult = await generateByokVideo({
      prompt: storyboard.masterPrompt,
      referenceImagePath: opts.reference,
      provider: resolvedProvider,
      model: resolvedModel,
      durationSec,
      aspectRatio: aspect,
      resolution,
      outPath: join(outDir, 'raw-clip.mp4'),
      dryRun: true,
      cwd: process.cwd(),
    });
    if (!opts.noSample && (await fileExists(SAMPLE_CLIP_PATH))) {
      executionMode = 'offline-sample';
      sourceClipForPost = SAMPLE_CLIP_PATH;
    }
  }

  let postResult = null;
  let coverResult = null;
  if (sourceClipForPost) {
    postResult = await postProduceVideo({
      rawClipPath: sourceClipForPost,
      outDir,
      masterWidth: 720,
      masterHeight: 1280,
      previewWidth: 720,
      previewHeight: 1280,
      fps,
      masterCrf: 20,
      previewCrf: 23,
      maxPreviewBytes: 2400 * 1024,
      maxPosterBytes: 120 * 1024,
    });
    coverResult = await extractLandscapeCoverFromVideo(
      postResult.hoverPath,
      join(outDir, 'cover.webp'),
      {
        timeSec: coverTimeSec,
        width: 1200,
        height: 750,
        quality: 86,
        maxBytes: 120 * 1024,
      },
    );
  }

  const receipt = {
    slug: defaults.slug,
    mode: executionMode,
    provider: generationResult.provider,
    model: generationResult.model || resolvedModel,
    referenceImage: opts.reference || null,
    requestPreview: generationResult.requestPreview || null,
    durationSec,
    aspect,
    fps,
    coverTimeSec,
    ...(postResult
      ? {
          hover: postResult.hover,
          poster: {
            bytes: postResult.poster.bytes,
            quality: postResult.poster.quality,
            encoder: postResult.poster.encoder,
          },
        }
      : {}),
    ...(coverResult
      ? {
          cover: {
            width: coverResult.width,
            height: coverResult.height,
            bytes: coverResult.bytes,
            timeSec: coverResult.timeSec,
            mode: coverResult.mode,
          },
        }
      : {}),
  };

  await writeFile(join(outDir, 'video-receipt.json'), JSON.stringify(receipt, null, 2) + '\n', 'utf8');
  console.log(
    `OK ${defaults.slug} [${executionMode}] · storyboard=${storyboard.shots.length} shots` +
      (postResult
        ? ` · hover=${(postResult.hover.bytes / 1024).toFixed(1)}KB (${postResult.hover.hasAudio ? postResult.hover.audioCodec : 'no-audio'}) · cover=${(coverResult.bytes / 1024).toFixed(1)}KB`
        : ''),
  );
}

main().catch((err) => {
  console.error('FAIL create:', err.message);
  process.exitCode = 1;
});
