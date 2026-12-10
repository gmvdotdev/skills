#!/usr/bin/env node
// Factory D 3-Stage AI Creator Reaction Hook runner.
// Stage 1: Generates (or reuses via --sheet) a consistent 3x2 6-panel studio creator turnaround sheet (character-sheet.png).
// Stage 2: Generates (or ingests via --clip) a 5s authentic smartphone selfie reaction hook (reaction-hook-5s.mp4).
// Stage 3: Generates (or ingests via --broll-clip) a 5s sunlit POV product continuation (product-broll-5s.mp4),
//          stitches into full-ad-10s.mp4 (720x1280 24fps yuv420p + 48kHz stereo AAC + loudness normalization),
//          and exports hover.mp4 (<= 2.4 MB), cover.webp (1200x750 <= 120 KB), poster.webp (<= 120 KB),
//          captions.srt, video-receipt.json, and auditable cost-receipt.json (zero secrets).

import { copyFile, lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUPPORTED_PROVIDERS, detectImageProvider, runByokImage } from './lib/byok-image.mjs';
import { detectVideoProvider, generateByokVideo } from './lib/byok-video.mjs';
import { buildSrtSubtitles, compileDirectorStoryboard } from './lib/director-script.mjs';
import {
  extractLandscapeCoverFromVideo,
  postProduceVideo,
  probeVideoMetadata,
  stitchVideoClips,
} from './lib/post-produce.mjs';

const SKILL_ROOT = fileURLToPath(new URL('../', import.meta.url));
const DEFAULTS_PATH = join(SKILL_ROOT, 'references/defaults.json');
const STORYBOARD_PATH = join(SKILL_ROOT, 'references/storyboard.json');
const ARCHETYPES_PATH = join(SKILL_ROOT, 'references/reaction-archetypes.json');

const SAMPLE_SHEET_PATH = join(SKILL_ROOT, 'assets/character-sheet.png');
const SAMPLE_REACTION_PATH = join(SKILL_ROOT, 'assets/reaction-hook-5s.mp4');
const SAMPLE_FULL_AD_PATH = join(SKILL_ROOT, 'assets/full-ad-10s.mp4');
const SAMPLE_PREVIEW_PATH = join(SKILL_ROOT, 'assets/sample-preview.mp4');
const SAMPLE_COST_RECEIPT_PATH = join(SKILL_ROOT, 'assets/cost-receipt.json');

function parseArgs(argv) {
  const opts = {
    outDir: './out',
    persona: '',
    archetype: '',
    sheet: '',
    reference: '',
    clip: '',
    brollClip: '',
    generateSheet: false,
    hookOnly: false,
    provider: '',
    imageProvider: '',
    imageModel: '',
    videoModel: '',
    aspect: '',
    resolution: '',
    coverTimeSec: null,
    dryRun: false,
    offlineSample: false,
    noSample: false,
    force: false,
    overrides: {},
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') { opts.help = true; continue; }
    if (token === '--dry-run') { opts.dryRun = true; continue; }
    if (token === '--offline-sample') { opts.offlineSample = true; continue; }
    if (token === '--no-sample') { opts.noSample = true; continue; }
    if (token === '--generate-sheet') { opts.generateSheet = true; continue; }
    if (token === '--hook-only') { opts.hookOnly = true; continue; }
    if (token === '--force') { opts.force = true; continue; }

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
      case '--persona':
        opts.persona = next();
        break;
      case '--archetype':
        opts.archetype = next().trim().toLowerCase();
        break;
      case '--sheet':
        opts.sheet = next();
        break;
      case '--product':
      case '--reference':
        opts.reference = next();
        break;
      case '--media': {
        const pair = next();
        const sep = pair.indexOf('=');
        const key = sep > 0 ? pair.slice(0, sep).trim() : 'product';
        const val = sep > 0 ? pair.slice(sep + 1).trim() : pair.trim();
        if (key === 'sheet') opts.sheet = val;
        else if (key === 'product' || !opts.reference) opts.reference = val;
        break;
      }
      case '--clip':
        opts.clip = next();
        break;
      case '--broll-clip':
        opts.brollClip = next();
        break;
      case '--provider':
        opts.provider = next().trim().toLowerCase();
        break;
      case '--image-provider':
        opts.imageProvider = next().trim().toLowerCase();
        break;
      case '--image-model':
        opts.imageModel = next().trim();
        break;
      case '--video-model':
      case '--model':
        opts.videoModel = next().trim();
        break;
      case '--aspect':
        opts.aspect = next().trim();
        break;
      case '--resolution':
        opts.resolution = next().trim();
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

export function buildCharacterSheetPrompt({ persona }) {
  return [
    'Photorealistic 3x2 six-panel character turnaround reference sheet on a completely flat, uniform neutral studio mid-gray backdrop (#D8D8D8), cleanly separated into 3 columns by 2 rows with ultra-thin neutral dividing lines.',
    'ZERO text labels, ZERO numbers, ZERO watermarks, ZERO logos, ZERO decorative UI.',
    `Subject across all six panels (100% identical person, identical facial bone structure, exact freckle pattern, identical eyebrow shape, identical hair parting and loose wave length, identical outfit): ${persona}.`,
    'Top row (3 full-body head-to-toe standing neutral reference views with clean floor margin and sneakers fully visible): [Top-Left] Full-body Front view facing directly toward camera, arms relaxed at sides, neutral friendly expression; [Top-Center] Full-body exact 90-degree Right Side Profile view, natural upright posture; [Top-Right] Full-body Back view facing directly away from camera showing natural hair fall and back of outfit.',
    'Bottom row (3 matched head-and-shoulders close-up portrait views framed identically from mid-chest up): [Bottom-Left] Close-up Front portrait facing lens directly with authentic relaxed expression; [Bottom-Center] Close-up exact 90-degree Right Side Profile portrait showing nose bridge, jawline, ear, and hairline; [Bottom-Right] Close-up Back of head and shoulders showing natural brunette waves and heather-gray crewneck collar.',
    'Photography & realism standard: neutral 85mm DSLR studio reference photography, even diffused 5500K daylight, genuine human skin texture with real pores and subtle freckles, matte natural skin finish, ZERO airbrushing, ZERO plastic CGI gloss, ZERO dramatic shadows or colored studio gels.',
  ].join(' ');
}

export function buildReactionHookPrompt({ persona, setting, archetype, reactionLine, aspect = '9:16' }) {
  return [
    `Authentic 5-second vertical ${aspect} iPhone front-facing handheld selfie reaction video filmed in a ${setting}.`,
    'Use the uploaded 6-panel character turnaround sheet strictly as the exact visual identity reference for the on-camera creator (NEVER show a grid, split-screen, or neutral studio gray backdrop as a starting frame).',
    `Maintain 100% consistent identity with the turnaround sheet: ${persona}.`,
    'Camera & realism: genuine eye-level iPhone front-facing wide-angle selfie perspective with natural slight handheld micro-shake, soft everyday window daylight, real visible skin pores and subtle freckles, ZERO glossy CGI sheen, ZERO beauty-filter smoothing, ZERO studio lighting.',
    `Reaction archetype (${archetype.label}): ${archetype.gestureCue}`,
    `[0.0s-2.0s Instant Hook] ${archetype.openingBeat0to2s}`,
    `[2.0s-5.0s Peak Reaction] ${archetype.peakBeat2to5s}`,
    `Native 48kHz stereo audio & lip sync: ${archetype.audioCue} Spoken English dialogue by the on-camera creator directly into the smartphone microphone with exact synchronized lip movement: "${reactionLine}" No overpowering background music.`,
    'Visual cleanliness: frame creator face, eyes, and hand gesture cleanly inside the upper-middle TikTok safe zone with bottom 20% and right edge unobstructed; NO burned-in text, NO subtitles, NO UI overlays, NO watermarks.',
  ].join(' ');
}

export function buildProductBrollPrompt({
  brand,
  productName,
  productVisualAnchor,
  setting,
  brollLine,
  aspect = '9:16',
  hasCustomProduct,
}) {
  const fullProduct = [brand, productName].map(s => String(s || '').trim()).filter(Boolean).join(' ') || 'the featured product';
  const anchor =
    (!hasCustomProduct && String(productVisualAnchor || '').trim()) ||
    `Keep the exact bottle/product shape, proportions, finish, colors, and crisp printed front label of ${fullProduct} verbatim from the uploaded reference image; zero warped or garbled text, zero spelling errors.`;

  return [
    `Seamless 5-second vertical ${aspect} handheld smartphone POV product continuation clip filmed in the exact same ${setting} with a sunlit white linen vanity countertop and soft natural side window daylight.`,
    'Use the uploaded product photo strictly as the exact physical product prop (NOT as a static white cutout or literal starting frame).',
    anchor,
    `[0.0s-2.5s Tactile Reveal] A natural woman's hand (subtle edge of a relaxed heather-gray cotton t-shirt sleeve in frame for visual continuity) lifts ${fullProduct} cleanly into warm morning sunlight right in the upper-middle TikTok safe zone, gently opening or presenting the product while keeping the front brand label razor sharp toward the lens.`,
    `[2.5s-5.0s Hero Label Lock] Steady authentic handheld POV close-up holding ${fullProduct} upright beside a sunlit morning vanity mirror with soft natural bokeh behind, highlighting the luminous texture and crystal-clear glare-free front label.`,
    `Native 48kHz stereo voiceover & foley: warm, intimate natural female creator voice matching a 27-year-old woman speaking close to an iPhone mic in the same quiet sunlit bedroom with soft realistic tactile foley and zero overpowering music: "${brollLine}"`,
    'Visual cleanliness: keep the product and front label squarely inside the upper-middle TikTok safe zone with bottom 20% and right edge completely unobstructed; NO burned-in text, NO captions, NO watermarks, NO glossy CGI look.',
  ].join(' ');
}

function buildShotsForRun({ archetype, reactionLine, brollLine, brand, productName, hookOnly, presetShots, hasCustomOverrides }) {
  if (!hookOnly && !hasCustomOverrides && Array.isArray(presetShots) && presetShots.length > 0) {
    return presetShots;
  }

  const fullProduct = [brand, productName].map(s => String(s || '').trim()).filter(Boolean).join(' ') || 'the featured product';
  const hookWords = String(reactionLine || archetype.defaultHookLine).trim().split(/\s+/);
  const hookMid = Math.max(1, Math.ceil(hookWords.length * 0.55));
  const hookPart1 = hookWords.slice(0, hookMid).join(' ');
  const hookPart2 = hookWords.slice(hookMid).join(' ') || hookPart1;

  const reactionShots = [
    {
      id: 'shot-1',
      role: 'hook',
      startSec: 0,
      endSec: 2.4,
      camera: 'Vertical 9:16 handheld iPhone front-facing selfie close-up at eye level with authentic micro-shake',
      lighting: 'Soft natural morning window daylight inside a sunlit everyday bedroom, matte natural skin texture',
      emotion: archetype.openingBeat0to2s,
      voiceover: hookPart1,
      visual: `Creator delivers instant ${archetype.label} smartphone selfie hook directly into the front camera.`,
    },
    {
      id: 'shot-2',
      role: 'emotion_peak',
      startSec: 2.4,
      endSec: 5.0,
      camera: 'Handheld front-facing smartphone selfie slight lean-in, upper-middle TikTok safe zone framing',
      lighting: 'Warm everyday bedroom window light with natural catchlights and zero studio gloss',
      emotion: archetype.peakBeat2to5s,
      voiceover: hookPart2,
      visual: `Creator completes the 5-second ${archetype.label} emotional peak reaction facing the phone lens.`,
    },
  ];

  if (hookOnly) return reactionShots;

  const brollWords = String(brollLine || archetype.defaultBrollLine).trim().split(/\s+/);
  const brollMid = Math.max(1, Math.ceil(brollWords.length * 0.55));
  const brollPart1 = brollWords.slice(0, brollMid).join(' ');
  const brollPart2 = brollWords.slice(brollMid).join(' ') || brollPart1;

  return [
    ...reactionShots,
    {
      id: 'shot-3',
      role: 'product_hero',
      startSec: 5.0,
      endSec: 7.6,
      camera: 'Seamless handheld 9:16 smartphone POV shot at the same sunlit morning vanity countertop',
      lighting: 'Crisp angled morning window daylight illuminating the product silhouette and label without glare',
      emotion: 'Tactile morning ritual proof',
      voiceover: brollPart1,
      visual: `Natural hand lifts ${fullProduct} into warm morning daylight inside the upper-middle TikTok safe zone with front label razor sharp.`,
    },
    {
      id: 'shot-4',
      role: 'cta',
      startSec: 7.6,
      endSec: 10.0,
      camera: 'Steady close-up handheld POV locking onto the crisp front label and hero texture',
      lighting: 'Balanced bright morning daylight across warm vanity surface with soft natural bokeh',
      emotion: 'Effortless daily glow conviction',
      voiceover: brollPart2,
      visual: `Upright ${fullProduct} held cleanly in the upper-middle safe zone with front branding sharp and bottom/right UI zones unobstructed.`,
    },
  ];
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const [defaults, storyboardPreset, archetypesDoc] = await Promise.all([
    readFile(DEFAULTS_PATH, 'utf8').then(JSON.parse),
    readFile(STORYBOARD_PATH, 'utf8').then(JSON.parse),
    readFile(ARCHETYPES_PATH, 'utf8').then(JSON.parse),
  ]);

  const availableArchetypes = Object.keys(archetypesDoc.archetypes || {});

  if (opts.help) {
    console.log(
      [
        'Usage: node scripts/create.mjs [options]',
        '  --persona "<description>"                 Creator persona description for 6-panel turnaround sheet',
        `  --archetype <${availableArchetypes.join('|')}>`,
        '  --sheet <character-sheet.png>             Reuse an existing 6-panel character turnaround sheet ($0 Stage 1)',
        '  --generate-sheet                          Force live Stage 1 turnaround sheet generation even when --clip is provided',
        '  --product / --reference <product.png>     DTC product reference image for Stage 3 B-roll continuation',
        '  --clip <raw-reaction.mp4>                 Use a local 5s reaction clip (skips Stage 2 cloud video call)',
        '  --broll-clip <raw-product.mp4>            Use a local 5s product B-roll clip (skips Stage 3 cloud video call)',
        '  --hook-only                               Export standalone 5s reaction hook without Stage 3 10s stitch',
        '  --provider <gemini-veo|openai-sora|fal-kling|heygen|openai-compatible>',
        '  --image-provider <gemini|openai|fal|openai-compatible>',
        '  --image-model <model>                     Default: gemini-2.5-flash-image',
        '  --video-model <model>                     Default: veo-2.0-generate-001',
        '  --set key=value                           Override brand, productName, hook, benefit, price, setting, etc.',
        '  --dry-run / --offline-sample              Preview offline using bundled verified sample assets at $0',
        '  --out ./out                               Output directory',
      ].join('\n'),
    );
    return;
  }

  const outDir = resolve(process.cwd(), opts.outDir);
  await mkdir(outDir, { recursive: true });

  const archetypeId = opts.archetype || opts.overrides.archetype || defaults.defaultArchetype || 'jaw-drop-discovery';
  const archetype = archetypesDoc.archetypes?.[archetypeId];
  if (!archetype) {
    throw new Error(`Unsupported --archetype "${archetypeId}". Available: ${availableArchetypes.join(', ')}`);
  }

  const brand = opts.overrides.brand ?? defaults.brand;
  const productName = opts.overrides.productName ?? defaults.productName;
  const price = opts.overrides.price ?? defaults.price;
  const persona = opts.persona || opts.overrides.persona || defaults.persona;
  const setting = opts.overrides.setting ?? defaults.setting;
  const reactionLine = opts.overrides.reactionLine ?? opts.overrides.hook ?? archetype.defaultHookLine ?? defaults.hook;
  const brollLine = opts.overrides.brollLine ?? opts.overrides.benefit ?? archetype.defaultBrollLine ?? defaults.benefit;
  const aspect = opts.aspect || defaults.aspect || '9:16';
  const resolution = opts.resolution || defaults.resolution || '720p';
  const fps = Number(defaults.fps) || 24;
  const durationSec = opts.hookOnly ? Number(defaults.reactionDurationSec) || 5 : Number(defaults.durationSec) || 10;
  const coverTimeSec = Number.isFinite(opts.coverTimeSec) && opts.coverTimeSec >= 0
    ? opts.coverTimeSec
    : Number(archetype.recommendedCoverTimeSec ?? defaults.coverTimeSec ?? 1.6);

  const hasCustomOverrides = Boolean(
    opts.persona ||
    opts.archetype ||
    Object.keys(opts.overrides).length > 0,
  );
  const hasCustomProduct = Boolean(opts.overrides.brand || opts.overrides.productName);

  const shots = buildShotsForRun({
    archetype,
    reactionLine,
    brollLine,
    brand,
    productName,
    hookOnly: opts.hookOnly,
    presetShots: storyboardPreset.shots,
    hasCustomOverrides,
  });

  const storyboard = compileDirectorStoryboard({
    style: defaults.style,
    brand,
    productName,
    hook: reactionLine,
    benefit: brollLine,
    cta: brollLine,
    price,
    emotionArc: archetype.emotionArc,
    durationSec,
    aspect,
    shots,
  });

  const characterSheetPrompt = buildCharacterSheetPrompt({ persona });
  const reactionHookPrompt = buildReactionHookPrompt({
    persona,
    setting,
    archetype,
    reactionLine,
    aspect,
  });
  const productBrollPrompt = buildProductBrollPrompt({
    brand,
    productName,
    productVisualAnchor: defaults.productVisualAnchor,
    setting,
    brollLine,
    aspect,
    hasCustomProduct,
  });

  storyboard.masterPrompt = reactionHookPrompt;
  const srtContent = buildSrtSubtitles(storyboard.captionCues);

  const detectedImg = detectImageProvider();
  const detectedVid = detectVideoProvider();

  const providerSupportsImage = opts.provider && SUPPORTED_PROVIDERS.includes(opts.provider);
  const resolvedImageProvider =
    opts.imageProvider ||
    (providerSupportsImage ? opts.provider : '') ||
    detectedImg.provider ||
    defaults.defaultImageProvider ||
    'gemini';
  const resolvedImageModel = opts.imageModel || defaults.defaultImageModel || 'gemini-2.5-flash-image';

  const resolvedVideoProvider =
    opts.provider ||
    detectedVid.provider ||
    defaults.defaultVideoProvider ||
    'gemini-veo';
  const resolvedVideoModel =
    opts.videoModel ||
    detectedVid.model ||
    defaults.defaultVideoModel ||
    'veo-2.0-generate-001';

  const promptPack = {
    slug: defaults.slug,
    archetype: archetype.id,
    archetypeLabel: archetype.label,
    brand,
    productName,
    persona,
    setting,
    aspect,
    resolution,
    durationSec,
    hookOnly: opts.hookOnly,
    fps,
    coverTimeSec,
    imageProvider: resolvedImageProvider,
    imageModel: resolvedImageModel,
    videoProvider: resolvedVideoProvider,
    videoModel: resolvedVideoModel,
    stage1CharacterSheetPrompt: characterSheetPrompt,
    stage2ReactionHookPrompt: reactionHookPrompt,
    stage3ProductBrollPrompt: opts.hookOnly ? null : productBrollPrompt,
    shots: storyboard.shots,
    safeZone: storyboard.safeZone,
  };

  await Promise.all([
    writeFile(join(outDir, 'storyboard.json'), JSON.stringify(storyboard, null, 2) + '\n', 'utf8'),
    writeFile(join(outDir, 'captions.srt'), srtContent, 'utf8'),
    writeFile(join(outDir, 'prompt-pack.json'), JSON.stringify(promptPack, null, 2) + '\n', 'utf8'),
  ]);

  const isOfflineRequested = Boolean(opts.dryRun || opts.offlineSample);
  const useOfflineSampleMode = Boolean(opts.offlineSample && !opts.dryRun);
  let bundledSamplesCopied = false;
  const stageCosts = [];

  // =========================================================================
  // STAGE 1: 6-Panel Studio Creator Turnaround Sheet (character-sheet.png)
  // =========================================================================
  const sheetOutPath = join(outDir, 'character-sheet.png');
  const sheetReceiptPath = join(outDir, 'character-sheet.receipt.json');
  let stage1Mode = 'dry-run';
  let stage1Meta = null;

  const stage1Start = new Date().toISOString();
  const stage1T0 = Date.now();
  if (opts.sheet) {
    const resolvedSheet = resolve(process.cwd(), opts.sheet);
    if (!(await fileExists(resolvedSheet))) {
      throw new Error(`Character sheet not found or empty: ${resolvedSheet}`);
    }
    if (resolvedSheet !== sheetOutPath) {
      await copyFile(resolvedSheet, sheetOutPath);
    }
    stage1Mode = 'reused-sheet';
    const stat = await lstat(sheetOutPath);
    stageCosts.push({
      stage: 'stage1_character_sheet',
      artifact: 'character-sheet.png',
      mode: stage1Mode,
      provider: 'local',
      model: null,
      requestId: null,
      outputBytes: stat.size,
      startedAt: stage1Start,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - stage1T0,
      pricingMethod: 'reused_asset',
      costUsd: 0,
    });
  } else if (!isOfflineRequested && detectedImg.hasKey && (!opts.clip || opts.generateSheet)) {
    stage1Mode = 'live';
    const imgRes = await runByokImage({
      provider: resolvedImageProvider,
      model: resolvedImageModel,
      prompt: characterSheetPrompt,
      aspectRatio: defaults.sheetAspectRatio || '3:2',
      imageSize: defaults.sheetImageSize || '2K',
      size: '1536x1024',
      out: sheetOutPath,
      receipt: sheetReceiptPath,
      force: opts.force,
    });
    stage1Meta = imgRes.gatewayMeta || imgRes.receipt?.gatewayMeta || null;
    stageCosts.push({
      stage: 'stage1_character_sheet',
      artifact: 'character-sheet.png',
      mode: imgRes.cached ? 'cached-live' : 'live',
      provider: imgRes.provider,
      model: imgRes.model,
      requestId: stage1Meta?.responseId || null,
      usageMetadata: stage1Meta?.usage || null,
      outputBytes: imgRes.receipt?.outputBytes || 0,
      startedAt: stage1Start,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - stage1T0,
      pricingMethod: imgRes.cached ? 'cached_zero_cost' : 'gateway_unmetered_by_runner',
      costUsd: imgRes.cached ? 0 : null,
    });
  } else if (opts.clip && !opts.generateSheet && !isOfflineRequested) {
    // Local reaction clip supplied without --sheet or --generate-sheet: never invoke paid Stage 1 image API.
    const hasBundledSheet = !opts.noSample && (await fileExists(SAMPLE_SHEET_PATH));
    if (hasBundledSheet) {
      await copyFile(SAMPLE_SHEET_PATH, sheetOutPath);
      bundledSamplesCopied = true;
    }
    stage1Mode = 'skipped-local-clip';
    const sheetBytes = hasBundledSheet ? (await lstat(sheetOutPath)).size : 0;
    stageCosts.push({
      stage: 'stage1_character_sheet',
      artifact: 'character-sheet.png',
      mode: stage1Mode,
      provider: 'local',
      model: null,
      requestId: null,
      outputBytes: sheetBytes,
      bundledSampleCopied: hasBundledSheet,
      startedAt: stage1Start,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - stage1T0,
      pricingMethod: 'skipped_local_clip_zero_cost',
      costUsd: 0,
    });
  } else {
    const hasBundledSheet = !opts.noSample && (await fileExists(SAMPLE_SHEET_PATH));
    if (hasBundledSheet) bundledSamplesCopied = true;
    stage1Mode = useOfflineSampleMode && hasBundledSheet ? 'offline-sample' : 'dry-run';
    const imgRes = await runByokImage({
      provider: resolvedImageProvider,
      model: resolvedImageModel,
      prompt: characterSheetPrompt,
      aspectRatio: defaults.sheetAspectRatio || '3:2',
      imageSize: defaults.sheetImageSize || '2K',
      size: '1536x1024',
      out: sheetOutPath,
      receipt: sheetReceiptPath,
      dryRun: !hasBundledSheet,
      offlineSample: hasBundledSheet ? SAMPLE_SHEET_PATH : '',
      force: true,
    });
    stageCosts.push({
      stage: 'stage1_character_sheet',
      artifact: 'character-sheet.png',
      mode: stage1Mode,
      provider: imgRes.provider,
      model: imgRes.model,
      requestId: null,
      outputBytes: imgRes.receipt?.outputBytes || 0,
      bundledSampleCopied: hasBundledSheet,
      startedAt: stage1Start,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - stage1T0,
      pricingMethod: 'offline_zero_cost',
      costUsd: 0,
    });
  }

  // =========================================================================
  // STAGE 2: 5s Authentic Smartphone Selfie Reaction Hook (reaction-hook-5s.mp4)
  // =========================================================================
  const rawReactionPath = join(outDir, 'raw-reaction-hook-5s.mp4');
  const reactionHookPath = join(outDir, 'reaction-hook-5s.mp4');
  let stage2Result = null;
  let stage2Mode = 'dry-run';
  let hasReactionClip = false;

  const stage2Start = new Date().toISOString();
  const stage2T0 = Date.now();
  if (opts.clip) {
    stage2Mode = 'local-clip';
    stage2Result = await generateByokVideo({
      clipPath: opts.clip,
      outPath: rawReactionPath,
      cwd: process.cwd(),
    });
    await stitchVideoClips({
      clipPaths: [stage2Result.outPath],
      outPath: reactionHookPath,
      width: 720,
      height: 1280,
      fps,
      crf: 20,
      audioBitrate: '128k',
      normalizeLoudness: true,
      maxBytes: 4.8 * 1024 * 1024,
    });
    hasReactionClip = true;
    const st = await lstat(reactionHookPath);
    stageCosts.push({
      stage: 'stage2_reaction_hook_5s',
      artifact: 'reaction-hook-5s.mp4',
      mode: stage2Mode,
      provider: 'local',
      model: null,
      operationId: null,
      outputBytes: st.size,
      startedAt: stage2Start,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - stage2T0,
      pricingMethod: 'local_clip_zero_cost',
      costUsd: 0,
    });
  } else if (!isOfflineRequested && detectedVid.hasKey) {
    stage2Mode = 'live';
    stage2Result = await generateByokVideo({
      prompt: reactionHookPrompt,
      referenceImagePath: sheetOutPath,
      provider: resolvedVideoProvider,
      model: resolvedVideoModel,
      durationSec: Number(defaults.reactionDurationSec) || 5,
      aspectRatio: aspect,
      resolution,
      outPath: rawReactionPath,
      dryRun: false,
      cwd: process.cwd(),
    });
    await stitchVideoClips({
      clipPaths: [stage2Result.outPath],
      outPath: reactionHookPath,
      width: 720,
      height: 1280,
      fps,
      crf: 20,
      audioBitrate: '128k',
      normalizeLoudness: true,
      maxBytes: 4.8 * 1024 * 1024,
    });
    hasReactionClip = true;
    const st = await lstat(reactionHookPath);
    stageCosts.push({
      stage: 'stage2_reaction_hook_5s',
      artifact: 'reaction-hook-5s.mp4',
      mode: 'live',
      provider: stage2Result.provider,
      model: stage2Result.model,
      operationId: stage2Result.operationId || null,
      pollCount: stage2Result.pollCount ?? null,
      outputBytes: st.size,
      startedAt: stage2Start,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - stage2T0,
      pricingMethod: 'gateway_unmetered_by_runner',
      costUsd: null,
    });
  } else {
    stage2Result = await generateByokVideo({
      prompt: reactionHookPrompt,
      referenceImagePath: sheetOutPath,
      provider: resolvedVideoProvider,
      model: resolvedVideoModel,
      durationSec: Number(defaults.reactionDurationSec) || 5,
      aspectRatio: aspect,
      resolution,
      outPath: rawReactionPath,
      dryRun: true,
      cwd: process.cwd(),
    });
    let stage2BundledSampleCopied = false;
    if (!opts.noSample && (await fileExists(SAMPLE_REACTION_PATH))) {
      stage2BundledSampleCopied = true;
      bundledSamplesCopied = true;
      stage2Mode = useOfflineSampleMode ? 'offline-sample' : 'dry-run';
      await copyFile(SAMPLE_REACTION_PATH, reactionHookPath);
      hasReactionClip = true;
    }
    const reactionBytes = hasReactionClip ? (await lstat(reactionHookPath)).size : 0;
    stageCosts.push({
      stage: 'stage2_reaction_hook_5s',
      artifact: 'reaction-hook-5s.mp4',
      mode: stage2Mode,
      provider: stage2Result.provider,
      model: stage2Result.model,
      operationId: null,
      outputBytes: reactionBytes,
      bundledSampleCopied: stage2BundledSampleCopied,
      startedAt: stage2Start,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - stage2T0,
      pricingMethod: 'offline_zero_cost',
      costUsd: 0,
    });
  }

  // =========================================================================
  // STAGE 3: 5s Product POV Continuation + 10s Stitch + Web/Storefront Packaging
  // =========================================================================
  const rawBrollPath = join(outDir, 'raw-product-broll-5s.mp4');
  const productBrollPath = join(outDir, 'product-broll-5s.mp4');
  const fullAdPath = join(outDir, 'full-ad-10s.mp4');
  let stage3Result = null;
  let stage3Mode = opts.hookOnly ? 'skipped-hook-only' : 'dry-run';
  let sourceClipForPost = '';

  if (opts.hookOnly) {
    sourceClipForPost = hasReactionClip ? reactionHookPath : '';
  } else {
    const stage3Start = new Date().toISOString();
    const stage3T0 = Date.now();

    if (opts.brollClip) {
      stage3Mode = 'local-clip';
      stage3Result = await generateByokVideo({
        clipPath: opts.brollClip,
        outPath: rawBrollPath,
        cwd: process.cwd(),
      });
      await stitchVideoClips({
        clipPaths: [stage3Result.outPath],
        outPath: productBrollPath,
        width: 720,
        height: 1280,
        fps,
        crf: 20,
        audioBitrate: '128k',
        normalizeLoudness: true,
        maxBytes: 4.8 * 1024 * 1024,
      });
      if (hasReactionClip) {
        await stitchVideoClips({
          clipPaths: [reactionHookPath, productBrollPath],
          outPath: fullAdPath,
          width: 720,
          height: 1280,
          fps,
          crf: 20,
          audioBitrate: '128k',
          normalizeLoudness: true,
          maxBytes: 4.8 * 1024 * 1024,
        });
        sourceClipForPost = fullAdPath;
      } else {
        sourceClipForPost = productBrollPath;
      }
      const st = await lstat(productBrollPath);
      stageCosts.push({
        stage: 'stage3_product_broll_5s',
        artifact: 'product-broll-5s.mp4',
        mode: stage3Mode,
        provider: 'local',
        model: null,
        operationId: null,
        outputBytes: st.size,
        startedAt: stage3Start,
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - stage3T0,
        pricingMethod: 'local_clip_zero_cost',
        costUsd: 0,
      });
    } else if (!isOfflineRequested && detectedVid.hasKey) {
      stage3Mode = 'live';
      stage3Result = await generateByokVideo({
        prompt: productBrollPrompt,
        referenceImagePath: opts.reference,
        provider: resolvedVideoProvider,
        model: resolvedVideoModel,
        durationSec: Number(defaults.brollDurationSec) || 5,
        aspectRatio: aspect,
        resolution,
        outPath: rawBrollPath,
        dryRun: false,
        cwd: process.cwd(),
      });
      await stitchVideoClips({
        clipPaths: [stage3Result.outPath],
        outPath: productBrollPath,
        width: 720,
        height: 1280,
        fps,
        crf: 20,
        audioBitrate: '128k',
        normalizeLoudness: true,
        maxBytes: 4.8 * 1024 * 1024,
      });
      await stitchVideoClips({
        clipPaths: [reactionHookPath, productBrollPath],
        outPath: fullAdPath,
        width: 720,
        height: 1280,
        fps,
        crf: 20,
        audioBitrate: '128k',
        normalizeLoudness: true,
        maxBytes: 4.8 * 1024 * 1024,
      });
      sourceClipForPost = fullAdPath;
      const st = await lstat(productBrollPath);
      stageCosts.push({
        stage: 'stage3_product_broll_5s',
        artifact: 'product-broll-5s.mp4',
        mode: 'live',
        provider: stage3Result.provider,
        model: stage3Result.model,
        operationId: stage3Result.operationId || null,
        pollCount: stage3Result.pollCount ?? null,
        outputBytes: st.size,
        startedAt: stage3Start,
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - stage3T0,
        pricingMethod: 'gateway_unmetered_by_runner',
        costUsd: null,
      });
    } else {
      stage3Result = await generateByokVideo({
        prompt: productBrollPrompt,
        referenceImagePath: opts.reference,
        provider: resolvedVideoProvider,
        model: resolvedVideoModel,
        durationSec: Number(defaults.brollDurationSec) || 5,
        aspectRatio: aspect,
        resolution,
        outPath: rawBrollPath,
        dryRun: true,
        cwd: process.cwd(),
      });
      let stage3BundledSampleCopied = false;
      if (!opts.noSample) {
        if (await fileExists(SAMPLE_FULL_AD_PATH)) {
          stage3BundledSampleCopied = true;
          bundledSamplesCopied = true;
          stage3Mode = useOfflineSampleMode ? 'offline-sample' : 'dry-run';
          await copyFile(SAMPLE_FULL_AD_PATH, fullAdPath);
          sourceClipForPost = fullAdPath;
        } else if (await fileExists(SAMPLE_PREVIEW_PATH)) {
          stage3BundledSampleCopied = true;
          bundledSamplesCopied = true;
          stage3Mode = useOfflineSampleMode ? 'offline-sample' : 'dry-run';
          await copyFile(SAMPLE_PREVIEW_PATH, fullAdPath);
          sourceClipForPost = fullAdPath;
        } else if (hasReactionClip) {
          stage3Mode = useOfflineSampleMode ? 'offline-sample' : 'dry-run';
          sourceClipForPost = reactionHookPath;
        }
      }
      stageCosts.push({
        stage: 'stage3_product_broll_5s',
        artifact: 'full-ad-10s.mp4',
        mode: stage3Mode,
        provider: stage3Result.provider,
        model: stage3Result.model,
        operationId: null,
        outputBytes: (await fileExists(fullAdPath)) ? (await lstat(fullAdPath)).size : 0,
        bundledSampleCopied: stage3BundledSampleCopied,
        startedAt: stage3Start,
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - stage3T0,
        pricingMethod: 'offline_zero_cost',
        costUsd: 0,
      });
    }
  }

  let postResult = null;
  let coverResult = null;
  let reactionMeta = null;
  let fullAdMeta = null;

  if (hasReactionClip) {
    reactionMeta = await probeVideoMetadata(reactionHookPath);
  }
  if (await fileExists(fullAdPath)) {
    fullAdMeta = await probeVideoMetadata(fullAdPath);
  }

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

  const executionMode = opts.dryRun
    ? 'dry-run'
    : stage1Mode === 'live' || stage2Mode === 'live' || stage3Mode === 'live'
      ? 'live'
      : stage2Mode === 'local-clip' || stage3Mode === 'local-clip'
        ? 'local-clip'
        : useOfflineSampleMode &&
            (stage1Mode === 'offline-sample' ||
              stage2Mode === 'offline-sample' ||
              stage3Mode === 'offline-sample')
          ? 'offline-sample'
          : 'dry-run';

  const hasSheetFile = await fileExists(sheetOutPath);
  const videoReceipt = {
    slug: defaults.slug,
    mode: executionMode,
    bundledSamplesCopied,
    archetype: archetype.id,
    hookOnly: opts.hookOnly,
    imageProvider: resolvedImageProvider,
    imageModel: resolvedImageModel,
    videoProvider: stage2Result?.provider || resolvedVideoProvider,
    videoModel: stage2Result?.model || resolvedVideoModel,
    sheetImage: hasSheetFile ? sheetOutPath : null,
    referenceImage: opts.reference || null,
    requestPreviews: {
      stage2ReactionHook: stage2Result?.requestPreview || null,
      stage3ProductBroll: stage3Result?.requestPreview || null,
    },
    durationSec,
    aspect,
    fps,
    coverTimeSec,
    ...(reactionMeta ? { reactionHook5s: reactionMeta } : {}),
    ...(fullAdMeta ? { fullAd10s: fullAdMeta } : {}),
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

  let verifiedSampleReference = null;
  if (
    (executionMode === 'offline-sample' || (executionMode === 'dry-run' && bundledSamplesCopied)) &&
    (await fileExists(SAMPLE_COST_RECEIPT_PATH))
  ) {
    verifiedSampleReference = JSON.parse(await readFile(SAMPLE_COST_RECEIPT_PATH, 'utf8'));
  }

  const hasUnmeteredLive = stageCosts.some(s => s.costUsd === null);
  const summedCostUsd = hasUnmeteredLive
    ? null
    : Math.round(stageCosts.reduce((acc, s) => acc + (Number(s.costUsd) || 0), 0) * 100000) / 100000;

  const costReceipt = {
    schemaVersion: 1,
    slug: defaults.slug,
    skillLicense: 'MIT',
    skillLicenseFeeUsd: 0,
    mode: executionMode,
    bundledSamplesCopied,
    archetype: archetype.id,
    hookOnly: opts.hookOnly,
    generatedAt: new Date().toISOString(),
    stages: stageCosts,
    totals: {
      totalRunCostUsd: summedCostUsd,
      currency: 'USD',
      pricingNote: hasUnmeteredLive
        ? 'Live API calls completed without gateway balance polling inside create.mjs; inspect your provider billing dashboard or pass a metered runner wrapper to record penny-exact measured_balance_delta.'
        : 'All stages ran locally or from bundled offline assets at $0.00 API cost.',
    },
    ...(verifiedSampleReference
      ? {
          verifiedReferenceBenchmark: {
            source: 'assets/cost-receipt.json',
            measuredAt: verifiedSampleReference.generatedAt || null,
            totalUsd: verifiedSampleReference.totals?.totalRunCostUsd ?? null,
            pricingMethod: verifiedSampleReference.totals?.pricingMethod || null,
          },
        }
      : {}),
  };

  await Promise.all([
    writeFile(join(outDir, 'video-receipt.json'), JSON.stringify(videoReceipt, null, 2) + '\n', 'utf8'),
    writeFile(join(outDir, 'cost-receipt.json'), JSON.stringify(costReceipt, null, 2) + '\n', 'utf8'),
  ]);

  console.log(
    `OK ${defaults.slug} [${executionMode}] · archetype=${archetype.id} · stages=${stageCosts.length}` +
      (postResult
        ? ` · hover=${(postResult.hover.bytes / 1024).toFixed(1)}KB (${postResult.hover.hasAudio ? postResult.hover.audioCodec : 'no-audio'}) · cover=${(coverResult.bytes / 1024).toFixed(1)}KB`
        : ''),
  );
}

main().catch((err) => {
  console.error('FAIL create:', err.message);
  process.exitCode = 1;
});
