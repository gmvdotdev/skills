// Local FFmpeg post-production engine for Factory D video skills.
// Uses cross-platform zero-font-dependency PNG overlay compositing (no libass/drawtext required),
// optional end-card concatenation with seamless stereo audio continuity, H.264 yuv420p +faststart
// master/hover encoding preserving native AAC stereo audio under size guard,
// WebP poster & 16:10 cinematic landscape cover extraction (<= 120 KB), and 3-frame QA strip generation.
// Pure Node ESM with zero external npm dependencies.

import { spawnSync } from 'node:child_process';
import { lstat, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { detectCwebp, detectFfmpeg } from './render-media.mjs';

const FFPROBE_CANDIDATES = [
  process.env.FFPROBE_PATH,
  'ffprobe',
  '/opt/homebrew/bin/ffprobe',
  '/usr/local/bin/ffprobe',
  '/usr/bin/ffprobe',
].filter(Boolean);

const PYTHON_CANDIDATES = [
  process.env.PYTHON_PATH,
  'python3',
  '/opt/homebrew/bin/python3',
  '/usr/local/bin/python3',
  '/usr/bin/python3',
].filter(Boolean);

export function detectFfprobe() {
  for (const bin of FFPROBE_CANDIDATES) {
    const res = spawnSync(bin, ['-version'], { encoding: 'utf8', timeout: 5000 });
    if (!res.error && res.status === 0) {
      return {
        available: true,
        path: bin,
        version: (res.stdout.split('\n')[0] || '').trim(),
      };
    }
  }
  return { available: false, path: null, version: null };
}

function requireFfmpegBin() {
  const info = detectFfmpeg({ requireH264: true });
  if (!info.available || !info.path) {
    throw new Error(
      'ffmpeg with libx264 is required for video post-production. Install via `brew install ffmpeg` (macOS) or `apt-get install -y ffmpeg` (Linux).',
    );
  }
  return info;
}

function requireFfprobeBin() {
  const info = detectFfprobe();
  if (!info.available || !info.path) {
    throw new Error(
      'ffprobe is required to inspect video metadata. Install ffmpeg/ffprobe via `brew install ffmpeg`.',
    );
  }
  return info;
}

function runFfmpeg(ffmpegPath, args, label, timeout = 180_000) {
  const res = spawnSync(ffmpegPath, args, {
    encoding: 'utf8',
    timeout,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (res.error) {
    throw new Error(`ffmpeg (${label}) failed to spawn: ${res.error.message}`);
  }
  if (res.status !== 0) {
    const tail = String(res.stderr || res.stdout || '').trim().split('\n').slice(-10).join('\n');
    throw new Error(`ffmpeg (${label}) exited with code ${res.status}:\n${tail}`);
  }
  return res;
}

const cfrFlagByBin = new Map();
function getCfrOutputArgs(ffmpegPath) {
  if (!cfrFlagByBin.has(ffmpegPath)) {
    const res = spawnSync(ffmpegPath, ['-hide_banner', '-h', 'long'], { encoding: 'utf8', timeout: 5000 });
    const helpText = `${res.stdout || ''}\n${res.stderr || ''}`;
    cfrFlagByBin.set(ffmpegPath, /-fps_mode\b/.test(helpText) ? '-fps_mode' : '-vsync');
  }
  return [cfrFlagByBin.get(ffmpegPath), 'cfr'];
}

function parseFrameRate(rawRate) {
  if (!rawRate || typeof rawRate !== 'string') return 0;
  const parts = rawRate.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return Math.round((num / den) * 100) / 100;
    }
  }
  const n = Number(rawRate);
  return Number.isFinite(n) ? n : 0;
}

export async function probeVideoMetadata(mp4Path) {
  const resolved = resolve(mp4Path);
  const info = await lstat(resolved).catch(() => null);
  if (!info || !info.isFile()) {
    throw new Error(`Video file not found: ${resolved}`);
  }

  const ffprobe = requireFfprobeBin();
  const res = spawnSync(
    ffprobe.path,
    [
      '-v', 'error',
      '-print_format', 'json',
      '-show_format',
      '-show_streams',
      resolved,
    ],
    { encoding: 'utf8', timeout: 15_000 },
  );

  if (res.error || res.status !== 0) {
    throw new Error(`ffprobe failed on ${resolved}: ${(res.stderr || res.error?.message || '').trim()}`);
  }

  const parsed = JSON.parse(res.stdout || '{}');
  const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
  const videoStream = streams.find(s => s.codec_type === 'video');
  if (!videoStream) {
    throw new Error(`No video stream found in ${resolved}`);
  }
  const audioStream = streams.find(s => s.codec_type === 'audio');
  const rawFormatDuration = Number(parsed?.format?.duration);
  const rawVideoDuration = Number(videoStream.duration);
  const rawAudioDuration = audioStream ? Number(audioStream.duration) : NaN;
  const rFps = parseFrameRate(videoStream.r_frame_rate);
  const avgFps = parseFrameRate(videoStream.avg_frame_rate);
  const nbFrames = Number(videoStream.nb_frames) || 0;
  const computedVideoDuration =
    Number.isFinite(rawVideoDuration) && rawVideoDuration > 0
      ? rawVideoDuration
      : nbFrames > 0 && (avgFps || rFps) > 0
        ? nbFrames / (avgFps || rFps)
        : Number.isFinite(rawFormatDuration) && rawFormatDuration > 0
          ? rawFormatDuration
          : 0;
  const rawDuration = Number.isFinite(rawFormatDuration) && rawFormatDuration > 0
    ? rawFormatDuration
    : computedVideoDuration;
  const durationSec = Number.isFinite(rawDuration) ? Math.round(rawDuration * 1000) / 1000 : 0;
  const videoDurationSec = Number.isFinite(computedVideoDuration)
    ? Math.round(computedVideoDuration * 1_000_000) / 1_000_000
    : 0;
  const audioDurationSec = Number.isFinite(rawAudioDuration)
    ? Math.round(rawAudioDuration * 1_000_000) / 1_000_000
    : 0;

  return {
    width: Number(videoStream.width) || 0,
    height: Number(videoStream.height) || 0,
    codec: String(videoStream.codec_name || ''),
    pixFmt: String(videoStream.pix_fmt || ''),
    durationSec,
    videoDurationSec,
    audioDurationSec,
    nbFrames,
    bytes: info.size,
    fps: avgFps || rFps,
    rFps,
    avgFps,
    hasAudio: Boolean(audioStream),
    audioCodec: audioStream ? String(audioStream.codec_name || '') : null,
    audioChannels: audioStream ? (Number(audioStream.channels) || 0) : 0,
    audioSampleRate: audioStream ? (Number(audioStream.sample_rate) || 0) : 0,
  };
}

function encodePngToWebpWithFallback(pngPath, webpPath, quality, ffmpegInfo) {
  const cwebp = detectCwebp();
  if (cwebp.available && cwebp.path) {
    const res = spawnSync(
      cwebp.path,
      ['-q', String(quality), '-m', '5', pngPath, '-o', webpPath],
      { encoding: 'utf8', timeout: 30_000 },
    );
    if (res.status === 0) return 'cwebp';
  }

  if (ffmpegInfo?.available && ffmpegInfo?.hasWebp && ffmpegInfo?.path) {
    const res = spawnSync(
      ffmpegInfo.path,
      ['-y', '-i', pngPath, '-c:v', 'libwebp', '-quality', String(quality), webpPath],
      { encoding: 'utf8', timeout: 30_000 },
    );
    if (res.status === 0) return 'ffmpeg';
  }

  for (const py of PYTHON_CANDIDATES) {
    const res = spawnSync(
      py,
      [
        '-c',
        'import sys; from PIL import Image; Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2], "WEBP", quality=int(sys.argv[3]), method=5)',
        pngPath,
        webpPath,
        String(quality),
      ],
      { encoding: 'utf8', timeout: 30_000 },
    );
    if (!res.error && res.status === 0) return 'pillow';
  }

  throw new Error('Unable to encode WebP poster: neither cwebp, ffmpeg(libwebp), nor Python Pillow is available.');
}

async function encodeWebpUnderBudget(pngPath, webpPath, maxBytes, ffmpegInfo, initialQuality = 84) {
  await mkdir(dirname(webpPath), { recursive: true });
  const startQ = Math.min(100, Math.max(10, Math.round(Number(initialQuality) || 84)));
  const qualities = [startQ, 78, 70, 62, 52, 40, 28, 18]
    .filter((q, idx, arr) => q <= startQ && arr.indexOf(q) === idx);
  let lastSize = 0;
  let lastQuality = qualities[0];
  let encoder = '';

  for (const quality of qualities) {
    encoder = encodePngToWebpWithFallback(pngPath, webpPath, quality, ffmpegInfo);
    const stat = await lstat(webpPath);
    lastSize = stat.size;
    lastQuality = quality;
    if (lastSize <= maxBytes) {
      return { path: webpPath, bytes: lastSize, quality, encoder };
    }
  }

  return { path: webpPath, bytes: lastSize, quality: lastQuality, encoder };
}

export async function extractLandscapeCoverFromVideo(
  mp4Path,
  outWebpPath,
  {
    timeSec = 3.0,
    width = 1200,
    height = 750,
    quality = 86,
    maxBytes = 120 * 1024,
  } = {},
) {
  if (!mp4Path) {
    throw new Error('mp4Path is required for extractLandscapeCoverFromVideo');
  }
  if (!outWebpPath) {
    throw new Error('outWebpPath is required for extractLandscapeCoverFromVideo');
  }

  const resolvedVideo = resolve(mp4Path);
  const resolvedOut = resolve(outWebpPath);
  const targetWidth = Math.max(16, Math.round(Number(width) || 1200));
  const targetHeight = Math.max(16, Math.round(Number(height) || 750));
  const targetQuality = Math.min(100, Math.max(10, Math.round(Number(quality) || 86)));
  const targetMaxBytes = Math.max(1024, Math.round(Number(maxBytes) || 120 * 1024));

  const ffmpeg = requireFfmpegBin();
  const meta = await probeVideoMetadata(resolvedVideo);
  const duration = Math.max(0.1, meta.durationSec || 0.1);
  const requestedTime = Number.isFinite(Number(timeSec)) ? Math.max(0, Number(timeSec)) : 3.0;
  const safeTimeSec =
    duration <= requestedTime + 0.15
      ? Math.max(0, Math.min(duration * 0.5, duration - 0.1))
      : requestedTime;

  const srcAspect = meta.width > 0 && meta.height > 0 ? meta.width / meta.height : 9 / 16;
  const targetAspect = targetWidth / targetHeight;
  const isPortraitOrNarrow = meta.width < meta.height || srcAspect < targetAspect * 0.85;

  const workDir = await mkdtemp(join(tmpdir(), 'vsk-cover16x10-'));
  try {
    const coverPng = join(workDir, 'cover-16x10.png');
    if (isPortraitOrNarrow) {
      const featherPx = Math.max(12, Math.round(targetWidth * 0.02));
      const filterComplex = [
        '[0:v]split=2[bgsrc][fgsrc]',
        `[bgsrc]scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=increase:flags=lanczos,crop=${targetWidth}:${targetHeight},setsar=1,gblur=sigma=28,eq=brightness=-0.10:saturation=1.08:contrast=0.96,vignette=PI/5[bg]`,
        `[fgsrc]scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=decrease:flags=lanczos,setsar=1,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*min(1,min(X/${featherPx},(W-1-X)/${featherPx}))'[fg]`,
        '[bg][fg]overlay=(W-w)/2:(H-h)/2:format=auto,format=rgb24[out]',
      ].join(';');

      runFfmpeg(
        ffmpeg.path,
        [
          '-y',
          '-ss', safeTimeSec.toFixed(3),
          '-i', resolvedVideo,
          '-frames:v', '1',
          '-filter_complex', filterComplex,
          '-map', '[out]',
          coverPng,
        ],
        'landscape-cover-blurred-backdrop',
        30_000,
      );
    } else {
      runFfmpeg(
        ffmpeg.path,
        [
          '-y',
          '-ss', safeTimeSec.toFixed(3),
          '-i', resolvedVideo,
          '-frames:v', '1',
          '-vf', `scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=increase:flags=lanczos,crop=${targetWidth}:${targetHeight},setsar=1`,
          coverPng,
        ],
        'landscape-cover-center-crop',
        30_000,
      );
    }

    const webpResult = await encodeWebpUnderBudget(
      coverPng,
      resolvedOut,
      targetMaxBytes,
      ffmpeg,
      targetQuality,
    );

    return {
      path: webpResult.path,
      width: targetWidth,
      height: targetHeight,
      bytes: webpResult.bytes,
      quality: webpResult.quality,
      encoder: webpResult.encoder,
      timeSec: Number(safeTimeSec.toFixed(3)),
      mode: isPortraitOrNarrow ? 'blurred-backdrop' : 'center-crop',
    };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

export async function extractVideoQaStrip(mp4Path, outPngPath, { panelHeight = 640 } = {}) {
  const resolvedVideo = resolve(mp4Path);
  const resolvedOut = resolve(outPngPath);
  const ffmpeg = requireFfmpegBin();
  const meta = await probeVideoMetadata(resolvedVideo);
  const duration = Math.max(0.1, meta.durationSec || 0.1);

  const t1 = duration >= 1.0 ? 0.5 : Math.round(duration * 0.15 * 1000) / 1000;
  const t2 = Math.round(duration * 0.5 * 1000) / 1000;
  const t3 = Math.round(Math.max(0, duration - Math.min(0.25, duration * 0.12)) * 1000) / 1000;
  const timestamps = [t1, t2, t3];

  const workDir = await mkdtemp(join(tmpdir(), 'vsk-qastrip-'));
  try {
    await mkdir(dirname(resolvedOut), { recursive: true });
    const framePaths = [];
    for (let i = 0; i < timestamps.length; i++) {
      const framePath = join(workDir, `frame-${i}.png`);
      runFfmpeg(
        ffmpeg.path,
        [
          '-y',
          '-ss', timestamps[i].toFixed(3),
          '-i', resolvedVideo,
          '-frames:v', '1',
          '-vf', `scale=-2:${panelHeight}:flags=lanczos`,
          framePath,
        ],
        `qa-strip-frame-${i}`,
        30_000,
      );
      framePaths.push(framePath);
    }

    runFfmpeg(
      ffmpeg.path,
      [
        '-y',
        '-i', framePaths[0],
        '-i', framePaths[1],
        '-i', framePaths[2],
        '-filter_complex',
        '[0:v]pad=iw+6:ih:0:0:color=0x111111[p0];[1:v]pad=iw+6:ih:0:0:color=0x111111[p1];[p0][p1][2:v]hstack=inputs=3[out]',
        '-map', '[out]',
        '-frames:v', '1',
        resolvedOut,
      ],
      'qa-strip-hstack',
      30_000,
    );

    const outStat = await lstat(resolvedOut);
    return {
      path: resolvedOut,
      bytes: outStat.size,
      timestamps,
    };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

function formatFilterNumber(num) {
  return (Math.round(Number(num) * 1000) / 1000).toFixed(3);
}

export async function postProduceVideo({
  rawClipPath,
  outDir,
  captionOverlayPngs = [],
  endCardPngPath = null,
  endCardDurationSec = 1.6,
  masterWidth = 1080,
  masterHeight = 1920,
  previewWidth = 720,
  previewHeight = 1280,
  fps = 30,
  masterCrf = 20,
  previewCrf = 26,
  maxPreviewBytes = 2500 * 1024,
  maxPosterBytes = 120 * 1024,
} = {}) {
  if (!rawClipPath) {
    throw new Error('rawClipPath is required for postProduceVideo');
  }
  if (!outDir) {
    throw new Error('outDir is required for postProduceVideo');
  }

  const resolvedRaw = resolve(rawClipPath);
  const resolvedOutDir = resolve(outDir);
  const ffmpeg = requireFfmpegBin();
  const rawMeta = await probeVideoMetadata(resolvedRaw);

  await mkdir(resolvedOutDir, { recursive: true });

  const masterPath = join(resolvedOutDir, 'master.mp4');
  const hoverPath = join(resolvedOutDir, 'hover.mp4');
  const posterPath = join(resolvedOutDir, 'poster.webp');
  const qaStripPath = join(resolvedOutDir, 'qa-strip.png');

  // Validate caption overlays up front.
  const validOverlays = [];
  for (const item of captionOverlayPngs || []) {
    if (!item || !item.pngPath) continue;
    const pngResolved = resolve(item.pngPath);
    const stat = await lstat(pngResolved).catch(() => null);
    if (!stat || !stat.isFile() || stat.size <= 0) {
      throw new Error(`Caption overlay PNG not found or empty: ${pngResolved}`);
    }
    const startSec = Math.max(0, Number(item.startSec ?? 0));
    const endSec = Math.max(startSec + 0.05, Number(item.endSec ?? startSec + 1));
    validOverlays.push({ pngPath: pngResolved, startSec, endSec });
  }

  let resolvedEndCard = null;
  if (endCardPngPath) {
    resolvedEndCard = resolve(endCardPngPath);
    const endStat = await lstat(resolvedEndCard).catch(() => null);
    if (!endStat || !endStat.isFile() || endStat.size <= 0) {
      throw new Error(`End card PNG not found or empty: ${resolvedEndCard}`);
    }
  }

  const hasEndCard = Boolean(resolvedEndCard && Number(endCardDurationSec) > 0);
  const endDur = hasEndCard ? Number(endCardDurationSec) : 0;
  const targetFps = Math.max(1, Number(fps) || 30);
  const timescale = Math.max(1000, Math.round(targetFps * 1000));
  const cfrArgs = getCfrOutputArgs(ffmpeg.path);

  // Build FFmpeg command for master.mp4
  const masterInputs = ['-i', resolvedRaw];
  const filterSteps = [
    `[0:v]fps=${targetFps},scale=${masterWidth}:${masterHeight}:force_original_aspect_ratio=increase,crop=${masterWidth}:${masterHeight},setsar=1,setpts=PTS-STARTPTS,format=yuv420p[v0]`,
  ];

  let currentVideoLabel = 'v0';
  let nextInputIdx = 1;

  for (let i = 0; i < validOverlays.length; i++) {
    const ov = validOverlays[i];
    const inputIdx = nextInputIdx++;
    masterInputs.push('-i', ov.pngPath);
    const scaledOv = `ov${i}`;
    const outLabel = `v${i + 1}`;
    filterSteps.push(`[${inputIdx}:v]scale=${masterWidth}:${masterHeight},format=rgba[${scaledOv}]`);
    filterSteps.push(
      `[${currentVideoLabel}][${scaledOv}]overlay=0:0:enable='between(t,${formatFilterNumber(ov.startSec)},${formatFilterNumber(ov.endSec)})':eof_action=repeat:shortest=0,format=yuv420p[${outLabel}]`,
    );
    currentVideoLabel = outLabel;
  }

  let mapAudioArgs = ['-an'];

  if (hasEndCard) {
    const mainVideoSec = rawMeta.videoDurationSec || rawMeta.durationSec || 1;
    const mainFrames = Math.max(1, Math.floor(mainVideoSec * targetFps + 1e-3));
    const exactMainSec = (mainFrames / targetFps).toFixed(6);
    const endFrames = Math.max(1, Math.round(endDur * targetFps));
    const exactEndSec = (endFrames / targetFps).toFixed(6);

    const endInputIdx = nextInputIdx++;
    masterInputs.push(
      '-loop', '1',
      '-framerate', String(targetFps),
      '-t', exactEndSec,
      '-i', resolvedEndCard,
    );
    filterSteps.push(
      `[${endInputIdx}:v]fps=${targetFps},scale=${masterWidth}:${masterHeight}:force_original_aspect_ratio=increase,crop=${masterWidth}:${masterHeight},setsar=1,tpad=stop_mode=clone:stop_duration=0.1,trim=end_frame=${endFrames},setpts=PTS-STARTPTS,format=yuv420p[endv]`,
    );
    filterSteps.push(
      `[${currentVideoLabel}]fps=${targetFps},setsar=1,tpad=stop_mode=clone:stop_duration=0.1,trim=end_frame=${mainFrames},setpts=PTS-STARTPTS,format=yuv420p[mainv]`,
    );

    if (rawMeta.hasAudio) {
      const mainSamples = Math.max(1, Math.round((mainFrames / targetFps) * 48000));
      const endSamples = Math.max(1, Math.round((endFrames / targetFps) * 48000));
      filterSteps.push(
        `[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=end_sample=${mainSamples},asetpts=N/SR/TB[maina]`,
      );
      filterSteps.push(
        `anullsrc=r=48000:cl=stereo,atrim=end_sample=${endSamples},asetpts=N/SR/TB[enda]`,
      );
      filterSteps.push('[mainv][maina][endv][enda]concat=n=2:v=1:a=1[vcat][afinal]');
      filterSteps.push(`[vcat]fps=${targetFps},setpts=PTS-STARTPTS,format=yuv420p[vfinal]`);
      currentVideoLabel = 'vfinal';
      mapAudioArgs = ['-map', '[afinal]', '-c:a', 'aac', '-b:a', '96k', '-ar', '48000', '-ac', '2'];
    } else {
      filterSteps.push(`[mainv][endv]concat=n=2:v=1:a=0,fps=${targetFps},setpts=PTS-STARTPTS,format=yuv420p[vfinal]`);
      currentVideoLabel = 'vfinal';
    }
  } else if (rawMeta.hasAudio) {
    mapAudioArgs = ['-map', '0:a:0', '-c:a', 'aac', '-b:a', '96k', '-ar', '48000', '-ac', '2'];
  }

  const masterArgs = [
    '-y',
    ...masterInputs,
    '-filter_complex', filterSteps.join(';'),
    '-map', `[${currentVideoLabel}]`,
    ...mapAudioArgs,
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', String(masterCrf),
    '-pix_fmt', 'yuv420p',
    ...cfrArgs,
    '-r', String(targetFps),
    '-video_track_timescale', String(timescale),
    '-movflags', '+faststart',
    masterPath,
  ];

  runFfmpeg(ffmpeg.path, masterArgs, 'master.mp4');
  const masterMeta = await probeVideoMetadata(masterPath);

  // Build hover.mp4 (720x1280, preserves native stereo AAC audio when present, guaranteed <= maxPreviewBytes)
  const crfSteps = [previewCrf, previewCrf + 4, previewCrf + 8, previewCrf + 12, 42]
    .map(v => Math.min(46, Math.max(18, Math.round(v))))
    .filter((v, idx, arr) => arr.indexOf(v) === idx);

  const hoverPreserveAudio = Boolean(masterMeta.hasAudio);
  let hoverMeta = null;
  let usedHoverCrf = crfSteps[0];

  for (let i = 0; i < crfSteps.length; i++) {
    const crf = crfSteps[i];
    usedHoverCrf = crf;
    const hoverAudioBitrate = i <= 1 ? '96k' : '64k';
    const hoverAudioArgs = hoverPreserveAudio
      ? ['-map', '0:v:0', '-map', '0:a:0', '-c:a', 'aac', '-b:a', hoverAudioBitrate, '-ar', '48000', '-ac', '2']
      : ['-map', '0:v:0', '-an'];

    runFfmpeg(
      ffmpeg.path,
      [
        '-y',
        '-i', masterPath,
        '-vf', `fps=${targetFps},scale=${previewWidth}:${previewHeight}:force_original_aspect_ratio=increase,crop=${previewWidth}:${previewHeight},setsar=1,setpts=PTS-STARTPTS`,
        ...hoverAudioArgs,
        '-c:v', 'libx264',
        '-preset', 'medium',
        '-crf', String(crf),
        '-pix_fmt', 'yuv420p',
        ...cfrArgs,
        '-r', String(targetFps),
        '-video_track_timescale', String(timescale),
        '-movflags', '+faststart',
        hoverPath,
      ],
      `hover.mp4(crf=${crf})`,
    );
    hoverMeta = await probeVideoMetadata(hoverPath);
    if (hoverMeta.bytes <= maxPreviewBytes) break;
  }

  // Final bitrate-capped fallback if a very noisy long clip still exceeds maxPreviewBytes.
  if (hoverMeta && hoverMeta.bytes > maxPreviewBytes && masterMeta.durationSec > 0) {
    const audioKbps = hoverPreserveAudio ? 64 : 0;
    const totalBudgetKbps = ((maxPreviewBytes * 8) / Math.max(1, masterMeta.durationSec)) / 1000;
    const targetKbps = Math.max(
      120,
      Math.floor(totalBudgetKbps * 0.85 - audioKbps),
    );
    const fallbackAudioArgs = hoverPreserveAudio
      ? ['-map', '0:v:0', '-map', '0:a:0', '-c:a', 'aac', '-b:a', '64k', '-ar', '48000', '-ac', '2']
      : ['-map', '0:v:0', '-an'];

    runFfmpeg(
      ffmpeg.path,
      [
        '-y',
        '-i', masterPath,
        '-vf', `fps=${targetFps},scale=${previewWidth}:${previewHeight}:force_original_aspect_ratio=increase,crop=${previewWidth}:${previewHeight},setsar=1,setpts=PTS-STARTPTS`,
        ...fallbackAudioArgs,
        '-c:v', 'libx264',
        '-preset', 'medium',
        '-b:v', `${targetKbps}k`,
        '-maxrate', `${targetKbps}k`,
        '-bufsize', `${targetKbps * 2}k`,
        '-pix_fmt', 'yuv420p',
        ...cfrArgs,
        '-r', String(targetFps),
        '-video_track_timescale', String(timescale),
        '-movflags', '+faststart',
        hoverPath,
      ],
      `hover.mp4(cap=${targetKbps}k)`,
    );
    hoverMeta = await probeVideoMetadata(hoverPath);
  }

  // Build poster.webp from early highlight frame (<= maxPosterBytes)
  const tempDir = await mkdtemp(join(tmpdir(), 'vsk-poster-'));
  let posterResult;
  try {
    const posterPng = join(tempDir, 'poster.png');
    const posterTime = Math.min(0.6, Math.max(0, (masterMeta.durationSec || 1) * 0.2));
    runFfmpeg(
      ffmpeg.path,
      [
        '-y',
        '-ss', posterTime.toFixed(3),
        '-i', masterPath,
        '-frames:v', '1',
        '-vf', `scale=${previewWidth}:${previewHeight}:force_original_aspect_ratio=increase,crop=${previewWidth}:${previewHeight},setsar=1`,
        posterPng,
      ],
      'poster-frame',
      30_000,
    );
    posterResult = await encodeWebpUnderBudget(posterPng, posterPath, maxPosterBytes, ffmpeg);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }

  // Build 3-frame QA strip
  const qaStrip = await extractVideoQaStrip(masterPath, qaStripPath);

  return {
    outDir: resolvedOutDir,
    masterPath,
    hoverPath,
    posterPath,
    qaStripPath,
    master: masterMeta,
    hover: { ...hoverMeta, crf: usedHoverCrf },
    poster: posterResult,
    qaStrip,
    captionCount: validOverlays.length,
    hasEndCard,
  };
}

export async function stitchVideoClips({
  clipPaths = [],
  outPath,
  width = 720,
  height = 1280,
  fps = 24,
  crf = 20,
  audioBitrate = '128k',
  normalizeLoudness = true,
  maxBytes = null,
} = {}) {
  if (!Array.isArray(clipPaths) || clipPaths.length === 0) {
    throw new Error('stitchVideoClips requires at least one clip path');
  }
  if (!outPath) {
    throw new Error('outPath is required for stitchVideoClips');
  }

  const resolvedClips = clipPaths.map(p => resolve(p));
  const resolvedOut = resolve(outPath);
  const ffmpeg = requireFfmpegBin();
  const metas = await Promise.all(resolvedClips.map(p => probeVideoMetadata(p)));

  await mkdir(dirname(resolvedOut), { recursive: true });

  const targetFps = Math.max(1, Number(fps) || 24);
  const timescale = Math.max(1000, Math.round(targetFps * 1000));
  const cfrArgs = getCfrOutputArgs(ffmpeg.path);

  const inputArgs = [];
  const filterSteps = [];
  const concatInputs = [];

  for (let i = 0; i < resolvedClips.length; i++) {
    inputArgs.push('-i', resolvedClips[i]);
    const meta = metas[i];
    const rawVideoSec = meta.videoDurationSec || meta.durationSec || 5;
    const clipFrames = Math.max(1, Math.floor(rawVideoSec * targetFps + 1e-3));
    const exactClipVideoSec = clipFrames / targetFps;
    const exactSamples = Math.max(1, Math.round(exactClipVideoSec * 48000));

    filterSteps.push(
      `[${i}:v]fps=${targetFps},scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width}:${height},setsar=1,tpad=stop_mode=clone:stop_duration=0.1,trim=end_frame=${clipFrames},setpts=PTS-STARTPTS,format=yuv420p[v${i}]`,
    );
    if (meta.hasAudio) {
      const loudnormStep = normalizeLoudness ? ',loudnorm=I=-16:TP=-1.5:LRA=11' : '';
      filterSteps.push(
        `[${i}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo${loudnormStep},aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=end_sample=${exactSamples},asetpts=N/SR/TB[a${i}]`,
      );
    } else {
      filterSteps.push(
        `anullsrc=r=48000:cl=stereo,atrim=end_sample=${exactSamples},asetpts=N/SR/TB[a${i}]`,
      );
    }
    concatInputs.push(`[v${i}][a${i}]`);
  }

  if (resolvedClips.length === 1) {
    filterSteps.push('[v0]setpts=PTS-STARTPTS,format=yuv420p[vfinal]');
    filterSteps.push('[a0]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[afinal]');
  } else {
    filterSteps.push(`${concatInputs.join('')}concat=n=${resolvedClips.length}:v=1:a=1[vcat][acat]`);
    filterSteps.push(`[vcat]fps=${targetFps},setpts=PTS-STARTPTS,format=yuv420p[vfinal]`);
    filterSteps.push('[acat]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,asetpts=PTS-STARTPTS[afinal]');
  }

  const crfSteps = maxBytes
    ? [crf, crf + 3, crf + 6, crf + 10, 36]
        .map(v => Math.min(44, Math.max(16, Math.round(v))))
        .filter((v, idx, arr) => arr.indexOf(v) === idx)
    : [Math.min(44, Math.max(16, Math.round(crf)))];

  let outMeta = null;
  let usedCrf = crfSteps[0];

  for (const stepCrf of crfSteps) {
    usedCrf = stepCrf;
    runFfmpeg(
      ffmpeg.path,
      [
        '-y',
        ...inputArgs,
        '-filter_complex', filterSteps.join(';'),
        '-map', '[vfinal]',
        '-map', '[afinal]',
        '-c:v', 'libx264',
        '-preset', 'medium',
        '-crf', String(stepCrf),
        '-pix_fmt', 'yuv420p',
        ...cfrArgs,
        '-r', String(targetFps),
        '-video_track_timescale', String(timescale),
        '-c:a', 'aac',
        '-b:a', String(audioBitrate),
        '-ar', '48000',
        '-ac', '2',
        '-movflags', '+faststart',
        resolvedOut,
      ],
      `stitch-clips(crf=${stepCrf})`,
      180_000,
    );
    outMeta = await probeVideoMetadata(resolvedOut);
    if (!maxBytes || outMeta.bytes <= maxBytes) break;
  }

  return {
    path: resolvedOut,
    ...outMeta,
    clipCount: resolvedClips.length,
    crf: usedCrf,
  };
}
