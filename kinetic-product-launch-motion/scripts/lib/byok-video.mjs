// Multi-provider BYOK video generation adapter for Factory D video skills.
// Supports gemini-veo, openai-sora, fal-kling, heygen, and openai-compatible (user-supplied /v1/videos endpoint),
// plus local --clip passthrough and --dry-run preview.
// Strictly reads whitelisted environment variables and never leaks API keys in logs, errors, or return payloads.
// Pure Node ESM with zero external dependencies.

import { copyFile, lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, resolve } from 'node:path';

export const ALLOWED_VIDEO_ENV_KEYS = Object.freeze([
  'GEMINI_API_KEY',
  'OPENAI_API_KEY',
  'FAL_KEY',
  'HEYGEN_API_KEY',
  'VIDEO_API_KEY',
  'VIDEO_API_BASE_URL',
  'VISUAL_VIDEO_PROVIDER',
  'VISUAL_VIDEO_MODEL',
]);

export const VIDEO_PROVIDERS = Object.freeze({
  'gemini-veo': Object.freeze({
    id: 'gemini-veo',
    label: 'Google Gemini Veo',
    envKey: 'GEMINI_API_KEY',
    defaultModel: 'veo-2.0-generate-001',
    apiBase: 'https://generativelanguage.googleapis.com/v1beta',
    authHeader: 'x-goog-api-key',
  }),
  'openai-sora': Object.freeze({
    id: 'openai-sora',
    label: 'OpenAI Sora',
    envKey: 'OPENAI_API_KEY',
    defaultModel: 'sora-2',
    endpoint: 'https://api.openai.com/v1/videos',
    authHeader: 'authorization',
  }),
  'fal-kling': Object.freeze({
    id: 'fal-kling',
    label: 'FAL Kling Video',
    envKey: 'FAL_KEY',
    defaultModel: 'fal-ai/kling-video/v2.1/master/image-to-video',
    queueBase: 'https://queue.fal.run',
    authHeader: 'authorization',
  }),
  heygen: Object.freeze({
    id: 'heygen',
    label: 'HeyGen Avatar Video',
    envKey: 'HEYGEN_API_KEY',
    defaultModel: 'heygen-avatar-v2',
    generateEndpoint: 'https://api.heygen.com/v2/video/generate',
    statusEndpoint: 'https://api.heygen.com/v1/video_status.get',
    authHeader: 'x-api-key',
  }),
  'openai-compatible': Object.freeze({
    id: 'openai-compatible',
    label: 'Custom OpenAI-Compatible Video Endpoint',
    envKey: 'VIDEO_API_KEY',
    baseUrlEnvKey: 'VIDEO_API_BASE_URL',
    defaultModel: 'sora-2',
    authHeader: 'authorization',
  }),
});

export const SUPPORTED_VIDEO_PROVIDERS = Object.freeze(Object.keys(VIDEO_PROVIDERS));

const PROVIDER_ALIASES = Object.freeze({
  gemini: 'gemini-veo',
  veo: 'gemini-veo',
  'gemini-veo': 'gemini-veo',
  openai: 'openai-sora',
  sora: 'openai-sora',
  'openai-sora': 'openai-sora',
  fal: 'fal-kling',
  kling: 'fal-kling',
  'fal-kling': 'fal-kling',
  heygen: 'heygen',
  'openai-compatible': 'openai-compatible',
  compatible: 'openai-compatible',
  custom: 'openai-compatible',
  gateway: 'openai-compatible',
  'video-gateway': 'openai-compatible',
});

const PROVIDER_PRIORITY = Object.freeze([
  'gemini-veo',
  'openai-sora',
  'fal-kling',
  'heygen',
  'openai-compatible',
]);

const OPENAI_COMPAT_COMPLETED_STATUSES = Object.freeze(new Set(['completed', 'succeeded', 'success', 'done']));
const OPENAI_COMPAT_FAILED_STATUSES = Object.freeze(new Set(['failed', 'cancelled', 'canceled', 'error']));

const MIME_BY_EXT = Object.freeze({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
});

function readWhitelistedEnv(env = process.env) {
  const source = env && typeof env === 'object' ? env : {};
  return {
    GEMINI_API_KEY: String(source.GEMINI_API_KEY || '').trim(),
    OPENAI_API_KEY: String(source.OPENAI_API_KEY || '').trim(),
    FAL_KEY: String(source.FAL_KEY || '').trim(),
    HEYGEN_API_KEY: String(source.HEYGEN_API_KEY || '').trim(),
    VIDEO_API_KEY: String(source.VIDEO_API_KEY || '').trim(),
    VIDEO_API_BASE_URL: String(source.VIDEO_API_BASE_URL || '').trim(),
    VISUAL_VIDEO_PROVIDER: String(source.VISUAL_VIDEO_PROVIDER || '').trim(),
    VISUAL_VIDEO_MODEL: String(source.VISUAL_VIDEO_MODEL || '').trim(),
  };
}

function collectSecretValues(safeEnv) {
  return [
    safeEnv.GEMINI_API_KEY,
    safeEnv.OPENAI_API_KEY,
    safeEnv.FAL_KEY,
    safeEnv.HEYGEN_API_KEY,
    safeEnv.VIDEO_API_KEY,
  ].filter(v => v.length >= 4);
}

function resolveProviderKeyInfo(providerId, safeEnv) {
  const cfg = VIDEO_PROVIDERS[providerId];
  if (!cfg) return { apiKey: '', envKey: null };
  if (safeEnv[cfg.envKey]) {
    return { apiKey: safeEnv[cfg.envKey], envKey: cfg.envKey };
  }
  if (cfg.fallbackEnvKey && safeEnv[cfg.fallbackEnvKey]) {
    return { apiKey: safeEnv[cfg.fallbackEnvKey], envKey: cfg.fallbackEnvKey };
  }
  return { apiKey: '', envKey: cfg.envKey };
}

function resolveOpenAiCompatibleBaseUrl(safeEnv, explicitBaseUrl = '') {
  const raw = String(explicitBaseUrl || safeEnv?.VIDEO_API_BASE_URL || '').trim();
  return raw.replace(/\/+$/, '');
}

function redactSecrets(text, secrets = []) {
  let output = String(text ?? '');
  const ordered = [...secrets]
    .map(s => String(s || ''))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const secret of ordered) {
    output = output.split(secret).join('[REDACTED]');
  }
  return output;
}

export function normalizeVideoProvider(rawProvider) {
  const cleaned = String(rawProvider || '').trim().toLowerCase();
  if (!cleaned) return '';
  return PROVIDER_ALIASES[cleaned] || cleaned;
}

export function detectVideoProvider(env = process.env) {
  const safeEnv = readWhitelistedEnv(env);
  const configuredProviders = PROVIDER_PRIORITY.filter(id => Boolean(resolveProviderKeyInfo(id, safeEnv).apiKey));

  const explicitRaw = safeEnv.VISUAL_VIDEO_PROVIDER;
  if (explicitRaw) {
    const normalized = normalizeVideoProvider(explicitRaw);
    const cfg = VIDEO_PROVIDERS[normalized];
    if (!cfg) {
      throw new Error(
        `Unsupported VISUAL_VIDEO_PROVIDER "${explicitRaw}". Supported providers: ${SUPPORTED_VIDEO_PROVIDERS.join(', ')}`,
      );
    }
    const keyInfo = resolveProviderKeyInfo(cfg.id, safeEnv);
    return {
      provider: cfg.id,
      model: safeEnv.VISUAL_VIDEO_MODEL || cfg.defaultModel,
      envKey: keyInfo.envKey,
      hasKey: Boolean(keyInfo.apiKey),
      configuredProviders,
      ...(cfg.id === 'openai-compatible' ? { baseUrl: resolveOpenAiCompatibleBaseUrl(safeEnv) } : {}),
    };
  }

  for (const id of PROVIDER_PRIORITY) {
    const cfg = VIDEO_PROVIDERS[id];
    const keyInfo = resolveProviderKeyInfo(id, safeEnv);
    if (keyInfo.apiKey) {
      return {
        provider: cfg.id,
        model: safeEnv.VISUAL_VIDEO_MODEL || cfg.defaultModel,
        envKey: keyInfo.envKey,
        hasKey: true,
        configuredProviders,
        ...(cfg.id === 'openai-compatible' ? { baseUrl: resolveOpenAiCompatibleBaseUrl(safeEnv) } : {}),
      };
    }
  }

  return {
    provider: null,
    model: safeEnv.VISUAL_VIDEO_MODEL || null,
    envKey: null,
    hasKey: false,
    configuredProviders,
  };
}

function sleep(ms) {
  return new Promise(resolvePromise => setTimeout(resolvePromise, Math.max(0, ms)));
}

function mapSoraSize(aspectRatio) {
  if (aspectRatio === '16:9') return '1280x720';
  if (aspectRatio === '1:1') return '1024x1024';
  return '720x1280';
}

function mapGatewaySize(aspectRatio, resolution = '720p') {
  const normalizedRes = String(resolution || '720p').trim().toLowerCase();
  if (normalizedRes === '1080p') {
    if (aspectRatio === '16:9') return '1920x1080';
    if (aspectRatio === '1:1') return '1080x1080';
    return '1080x1920';
  }
  if (normalizedRes === '480p') {
    if (aspectRatio === '16:9') return '854x480';
    if (aspectRatio === '1:1') return '480x480';
    return '480x854';
  }
  return mapSoraSize(aspectRatio);
}

function mapHeyGenDimension(aspectRatio) {
  if (aspectRatio === '16:9') return { width: 1920, height: 1080 };
  if (aspectRatio === '1:1') return { width: 1080, height: 1080 };
  return { width: 1080, height: 1920 };
}

function buildProviderSubmission({
  provider,
  model,
  apiKey,
  prompt,
  durationSec,
  aspectRatio,
  resolution = '720p',
  baseUrl = '',
  referenceBase64,
  referenceBuffer,
  referenceFileName,
  referenceMime,
  referenceBytes,
  avatarId,
  voiceId,
}) {
  const cfg = VIDEO_PROVIDERS[provider];
  if (!cfg) {
    throw new Error(`Unsupported video provider "${provider}". Available: ${SUPPORTED_VIDEO_PROVIDERS.join(', ')}`);
  }

  if (provider === 'openai-compatible') {
    const normalizedBaseUrl = String(baseUrl || '').trim().replace(/\/+$/, '');
    if (!normalizedBaseUrl) {
      throw new Error(
        'Missing VIDEO_API_BASE_URL for video provider "openai-compatible". Set VIDEO_API_BASE_URL to your OpenAI-compatible /v1 base URL or pass --base-url, or choose a tier-1 provider (gemini-veo, openai-sora, fal-kling, heygen).',
      );
    }
    const endpoint = `${normalizedBaseUrl}/videos`;
    const effectiveResolution = String(resolution || '720p').trim() || '720p';
    const effectiveAspectRatio = String(aspectRatio || '9:16').trim() || '9:16';
    const size = mapGatewaySize(effectiveAspectRatio, effectiveResolution);
    const seconds = String(Number(durationSec) || 10);

    const form = new FormData();
    form.append('model', model);
    form.append('prompt', prompt);
    form.append('resolution', effectiveResolution);
    form.append('aspect_ratio', effectiveAspectRatio);
    form.append('size', size);
    form.append('seconds', seconds);
    if (referenceBuffer && referenceBuffer.length > 0) {
      const fileName = referenceFileName || 'reference.png';
      form.append('input_reference', new Blob([referenceBuffer], { type: referenceMime }), fileName);
    }

    return {
      baseUrl: normalizedBaseUrl,
      endpoint,
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
      },
      body: form,
      requestPreview: {
        method: 'POST',
        contentType: 'multipart/form-data',
        headers: {
          authorization: 'Bearer [REDACTED]',
        },
        body: {
          model,
          prompt,
          resolution: effectiveResolution,
          aspect_ratio: effectiveAspectRatio,
          size,
          seconds,
          ...(referenceBuffer && referenceBuffer.length > 0
            ? {
                input_reference: {
                  filename: referenceFileName || 'reference.png',
                  mimeType: referenceMime,
                  bytes: referenceBytes,
                },
              }
            : {}),
        },
      },
    };
  }

  if (provider === 'gemini-veo') {
    const endpoint = `${cfg.apiBase}/models/${encodeURIComponent(model)}:predictLongRunning`;
    const instance = { prompt };
    if (referenceBase64) {
      instance.image = {
        bytesBase64Encoded: referenceBase64,
        mimeType: referenceMime,
      };
    }
    const payload = {
      instances: [instance],
      parameters: {
        aspectRatio,
        durationSeconds: Number(durationSec) || 8,
      },
    };
    const previewInstance = {
      prompt,
      ...(referenceBase64
        ? {
            image: {
              mimeType: referenceMime,
              inlineDataBytes: referenceBytes,
            },
          }
        : {}),
    };
    return {
      endpoint,
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(payload),
      requestPreview: {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': '[REDACTED]',
        },
        body: {
          instances: [previewInstance],
          parameters: payload.parameters,
        },
      },
    };
  }

  if (provider === 'fal-kling') {
    const cleanModel = String(model || cfg.defaultModel).replace(/^\/+/, '');
    const endpoint = `${cfg.queueBase}/${cleanModel}`;
    const payload = {
      prompt,
      duration: String(Number(durationSec) || 8),
      aspect_ratio: aspectRatio,
    };
    if (referenceBase64) {
      payload.image_url = `data:${referenceMime};base64,${referenceBase64}`;
    }
    return {
      endpoint,
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Key ${apiKey}`,
      },
      body: JSON.stringify(payload),
      requestPreview: {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: 'Key [REDACTED]',
        },
        body: {
          prompt,
          duration: payload.duration,
          aspect_ratio: aspectRatio,
          ...(referenceBase64 ? { image_url: `data:${referenceMime};base64,[${referenceBytes} bytes]` } : {}),
        },
      },
    };
  }

  if (provider === 'heygen') {
    const endpoint = cfg.generateEndpoint;
    const dimension = mapHeyGenDimension(aspectRatio);
    const payload = {
      video_inputs: [
        {
          character: {
            type: 'avatar',
            avatar_id: avatarId || 'default_avatar',
            avatar_style: 'normal',
          },
          voice: {
            type: 'text',
            input_text: prompt,
            voice_id: voiceId || 'default_voice',
          },
        },
      ],
      dimension,
      aspect_ratio: aspectRatio,
    };
    return {
      endpoint,
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify(payload),
      requestPreview: {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': '[REDACTED]',
        },
        body: payload,
      },
    };
  }

  // openai-sora
  const endpoint = cfg.endpoint;
  const payload = {
    model,
    prompt,
    seconds: String(Number(durationSec) || 8),
    size: mapSoraSize(aspectRatio),
  };
  if (referenceBase64) {
    payload.input_reference = {
      mime_type: referenceMime,
      data: referenceBase64,
    };
  }
  return {
    endpoint,
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
    requestPreview: {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer [REDACTED]',
      },
      body: {
        model,
        prompt,
        seconds: payload.seconds,
        size: payload.size,
        ...(referenceBase64
          ? { input_reference: { mime_type: referenceMime, dataBytes: referenceBytes } }
          : {}),
      },
    },
  };
}

async function fetchJsonSafe(fetchImpl, url, init, secrets, contextLabel) {
  const res = await fetchImpl(url, init);
  if (!res.ok) {
    const rawText = await res.text().catch(() => '');
    const detail = redactSecrets(rawText, secrets).slice(0, 300);
    throw new Error(`${contextLabel} failed (${res.status}): ${detail}`);
  }
  return res.json();
}

async function downloadVideoBytes(fetchImpl, url, headers, secrets, providerLabel) {
  const res = await fetchImpl(url, { method: 'GET', headers });
  if (!res.ok) {
    const rawText = await res.text().catch(() => '');
    const detail = redactSecrets(rawText, secrets).slice(0, 240);
    throw new Error(`${providerLabel} video download failed (${res.status}): ${detail}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) {
    throw new Error(`${providerLabel} video download returned empty payload`);
  }
  return buf;
}

async function runOpenAiCompatible({ submission, apiKey, fetchImpl, pollIntervalMs, timeoutMs, secrets }) {
  const authHeaders = { authorization: `Bearer ${apiKey}` };
  const submitJson = await fetchJsonSafe(
    fetchImpl,
    submission.endpoint,
    { method: submission.method, headers: submission.headers, body: submission.body },
    secrets,
    'openai-compatible submit',
  );

  const videoId = submitJson?.id || submitJson?.video_id || submitJson?.data?.id || submitJson?.task_id;
  if (!videoId) {
    throw new Error('openai-compatible create response missing video id');
  }

  const statusUrl = `${submission.endpoint.replace(/\/+$/, '')}/${encodeURIComponent(String(videoId))}`;
  const deadline = Date.now() + timeoutMs;
  let pollCount = 0;
  let jobJson = submitJson;

  const readStatus = payload => String(payload?.status || payload?.state || payload?.data?.status || '').trim().toLowerCase();

  while (!OPENAI_COMPAT_COMPLETED_STATUSES.has(readStatus(jobJson))) {
    const st = readStatus(jobJson);
    if (OPENAI_COMPAT_FAILED_STATUSES.has(st)) {
      const detail = redactSecrets(
        jobJson?.error?.message || jobJson?.error || jobJson?.message || st,
        secrets,
      );
      throw new Error(`openai-compatible generation failed: ${detail}`);
    }
    if (Date.now() > deadline) {
      throw new Error(`openai-compatible generation timed out after ${timeoutMs}ms`);
    }
    if (pollCount > 0 && pollIntervalMs > 0) await sleep(pollIntervalMs);
    pollCount += 1;
    jobJson = await fetchJsonSafe(
      fetchImpl,
      statusUrl,
      { method: 'GET', headers: authHeaders },
      secrets,
      'openai-compatible status',
    );
  }

  const directUrl =
    jobJson?.video_url ||
    jobJson?.url ||
    jobJson?.data?.video_url ||
    jobJson?.data?.url ||
    jobJson?.output?.video_url ||
    jobJson?.output?.url ||
    '';
  const contentUrl = directUrl || `${statusUrl}/content`;
  const downloadHeaders = !directUrl || contentUrl.startsWith(submission.baseUrl) ? authHeaders : {};
  const videoBuffer = await downloadVideoBytes(fetchImpl, contentUrl, downloadHeaders, secrets, 'openai-compatible');
  return { videoBuffer, operationId: String(videoId), pollCount };
}

async function runGeminiVeo({ submission, apiKey, fetchImpl, pollIntervalMs, timeoutMs, secrets }) {
  const cfg = VIDEO_PROVIDERS['gemini-veo'];
  const authHeaders = { 'x-goog-api-key': apiKey };
  const startJson = await fetchJsonSafe(
    fetchImpl,
    submission.endpoint,
    { method: submission.method, headers: submission.headers, body: submission.body },
    secrets,
    'gemini-veo submit',
  );

  const operationName = startJson?.name;
  if (!operationName) {
    throw new Error('gemini-veo submit response missing operation name');
  }

  const opUrl = operationName.startsWith('http')
    ? operationName
    : `${cfg.apiBase}/${String(operationName).replace(/^\/+/, '')}`;

  const deadline = Date.now() + timeoutMs;
  let pollCount = 0;
  let opJson = startJson;

  while (!opJson?.done) {
    if (Date.now() > deadline) {
      throw new Error(`gemini-veo operation timed out after ${timeoutMs}ms`);
    }
    if (pollCount > 0 && pollIntervalMs > 0) await sleep(pollIntervalMs);
    pollCount += 1;
    opJson = await fetchJsonSafe(fetchImpl, opUrl, { method: 'GET', headers: authHeaders }, secrets, 'gemini-veo poll');
  }

  if (opJson.error) {
    const msg = redactSecrets(opJson.error.message || JSON.stringify(opJson.error), secrets);
    throw new Error(`gemini-veo generation failed: ${msg}`);
  }

  const videoSample =
    opJson?.response?.generateVideoResponse?.generatedSamples?.[0]?.video ||
    opJson?.response?.generatedVideos?.[0]?.video ||
    opJson?.response?.videos?.[0];

  if (videoSample?.bytesBase64Encoded) {
    return {
      videoBuffer: Buffer.from(videoSample.bytesBase64Encoded, 'base64'),
      operationId: operationName,
      pollCount,
    };
  }

  const videoUri = videoSample?.uri || videoSample?.url;
  if (!videoUri) {
    throw new Error('gemini-veo completed operation did not include a video URI or payload');
  }

  const downloadHeaders = videoUri.includes('generativelanguage.googleapis.com') ? authHeaders : {};
  const videoBuffer = await downloadVideoBytes(fetchImpl, videoUri, downloadHeaders, secrets, 'gemini-veo');
  return { videoBuffer, operationId: operationName, pollCount };
}

async function runFalKling({ submission, model, apiKey, fetchImpl, pollIntervalMs, timeoutMs, secrets }) {
  const cfg = VIDEO_PROVIDERS['fal-kling'];
  const authHeaders = { authorization: `Key ${apiKey}` };
  const submitJson = await fetchJsonSafe(
    fetchImpl,
    submission.endpoint,
    { method: submission.method, headers: submission.headers, body: submission.body },
    secrets,
    'fal-kling submit',
  );

  const requestId = submitJson?.request_id;
  if (!requestId) {
    throw new Error('fal-kling queue response missing request_id');
  }

  const cleanModel = String(model || cfg.defaultModel).replace(/^\/+/, '');
  const statusUrl = submitJson.status_url || `${cfg.queueBase}/${cleanModel}/requests/${encodeURIComponent(requestId)}/status`;
  const responseUrl = submitJson.response_url || `${cfg.queueBase}/${cleanModel}/requests/${encodeURIComponent(requestId)}`;

  const deadline = Date.now() + timeoutMs;
  let pollCount = 0;
  let statusJson = submitJson;

  while (String(statusJson?.status || '').toUpperCase() !== 'COMPLETED') {
    const currentStatus = String(statusJson?.status || '').toUpperCase();
    if (currentStatus === 'FAILED' || currentStatus === 'CANCELLED' || currentStatus === 'ERROR') {
      const detail = redactSecrets(statusJson?.error || JSON.stringify(statusJson), secrets);
      throw new Error(`fal-kling job failed (${currentStatus}): ${detail}`);
    }
    if (Date.now() > deadline) {
      throw new Error(`fal-kling queue timed out after ${timeoutMs}ms`);
    }
    if (pollCount > 0 && pollIntervalMs > 0) await sleep(pollIntervalMs);
    pollCount += 1;
    statusJson = await fetchJsonSafe(fetchImpl, statusUrl, { method: 'GET', headers: authHeaders }, secrets, 'fal-kling status');
  }

  const resultJson = await fetchJsonSafe(
    fetchImpl,
    responseUrl,
    { method: 'GET', headers: authHeaders },
    secrets,
    'fal-kling result',
  );
  const videoUrl = resultJson?.video?.url || resultJson?.video_url || resultJson?.output?.video?.url;
  if (!videoUrl) {
    throw new Error('fal-kling result did not include a video URL');
  }

  const videoBuffer = await downloadVideoBytes(fetchImpl, videoUrl, {}, secrets, 'fal-kling');
  return { videoBuffer, operationId: requestId, pollCount };
}

async function runHeyGen({ submission, apiKey, fetchImpl, pollIntervalMs, timeoutMs, secrets }) {
  const cfg = VIDEO_PROVIDERS.heygen;
  const authHeaders = { 'x-api-key': apiKey };
  const submitJson = await fetchJsonSafe(
    fetchImpl,
    submission.endpoint,
    { method: submission.method, headers: submission.headers, body: submission.body },
    secrets,
    'heygen submit',
  );

  const videoId = submitJson?.data?.video_id || submitJson?.video_id;
  if (!videoId) {
    throw new Error('heygen generate response missing video_id');
  }

  const statusUrl = `${cfg.statusEndpoint}?video_id=${encodeURIComponent(videoId)}`;
  const deadline = Date.now() + timeoutMs;
  let pollCount = 0;
  let statusJson = null;

  while (true) {
    if (Date.now() > deadline) {
      throw new Error(`heygen video generation timed out after ${timeoutMs}ms`);
    }
    if (pollCount > 0 && pollIntervalMs > 0) await sleep(pollIntervalMs);
    pollCount += 1;
    statusJson = await fetchJsonSafe(fetchImpl, statusUrl, { method: 'GET', headers: authHeaders }, secrets, 'heygen status');
    const st = String(statusJson?.data?.status || statusJson?.status || '').toLowerCase();
    if (st === 'completed') break;
    if (st === 'failed' || st === 'error') {
      const detail = redactSecrets(statusJson?.data?.error || statusJson?.error || 'unknown error', secrets);
      throw new Error(`heygen generation failed: ${detail}`);
    }
  }

  const videoUrl = statusJson?.data?.video_url || statusJson?.video_url;
  if (!videoUrl) {
    throw new Error('heygen completed status missing video_url');
  }

  const videoBuffer = await downloadVideoBytes(fetchImpl, videoUrl, {}, secrets, 'heygen');
  return { videoBuffer, operationId: videoId, pollCount };
}

async function runOpenAiSora({ submission, apiKey, fetchImpl, pollIntervalMs, timeoutMs, secrets }) {
  const cfg = VIDEO_PROVIDERS['openai-sora'];
  const authHeaders = { authorization: `Bearer ${apiKey}` };
  const submitJson = await fetchJsonSafe(
    fetchImpl,
    submission.endpoint,
    { method: submission.method, headers: submission.headers, body: submission.body },
    secrets,
    'openai-sora submit',
  );

  const videoId = submitJson?.id;
  if (!videoId) {
    throw new Error('openai-sora create response missing video id');
  }

  const statusUrl = `${cfg.endpoint}/${encodeURIComponent(videoId)}`;
  const deadline = Date.now() + timeoutMs;
  let pollCount = 0;
  let jobJson = submitJson;

  while (String(jobJson?.status || '').toLowerCase() !== 'completed') {
    const st = String(jobJson?.status || '').toLowerCase();
    if (st === 'failed' || st === 'cancelled' || st === 'error') {
      const detail = redactSecrets(jobJson?.error?.message || jobJson?.error || st, secrets);
      throw new Error(`openai-sora generation failed: ${detail}`);
    }
    if (Date.now() > deadline) {
      throw new Error(`openai-sora generation timed out after ${timeoutMs}ms`);
    }
    if (pollCount > 0 && pollIntervalMs > 0) await sleep(pollIntervalMs);
    pollCount += 1;
    jobJson = await fetchJsonSafe(fetchImpl, statusUrl, { method: 'GET', headers: authHeaders }, secrets, 'openai-sora status');
  }

  const contentUrl = jobJson?.video_url || jobJson?.url || `${statusUrl}/content`;
  const downloadHeaders = contentUrl.startsWith('https://api.openai.com/') ? authHeaders : {};
  const videoBuffer = await downloadVideoBytes(fetchImpl, contentUrl, downloadHeaders, secrets, 'openai-sora');
  return { videoBuffer, operationId: videoId, pollCount };
}

export async function generateByokVideo({
  prompt = '',
  referenceImagePath = '',
  provider = '',
  model = '',
  durationSec = 8,
  aspectRatio = '9:16',
  resolution = '720p',
  baseUrl = '',
  outPath = '',
  clipPath = '',
  dryRun = false,
  fetchImpl = globalThis.fetch,
  pollIntervalMs = 3000,
  timeoutMs = 180000,
  env = process.env,
  cwd = process.cwd(),
  avatarId = '',
  voiceId = '',
} = {}) {
  // Local clip passthrough: zero cloud cost, deterministic offline workflow.
  if (clipPath) {
    const resolvedClip = resolve(cwd, clipPath);
    let clipInfo;
    try {
      clipInfo = await lstat(resolvedClip);
    } catch {
      throw new Error(`Local clip not found: ${resolvedClip}`);
    }
    if (!clipInfo.isFile() || clipInfo.size <= 0) {
      throw new Error(`Local clip is missing or empty: ${resolvedClip}`);
    }
    const resolvedOut = outPath ? resolve(cwd, outPath) : resolvedClip;
    if (resolvedOut !== resolvedClip) {
      await mkdir(dirname(resolvedOut), { recursive: true });
      await copyFile(resolvedClip, resolvedOut);
    }
    return {
      mode: 'local-clip',
      provider: 'local',
      outPath: resolvedOut,
      sourceClipPath: resolvedClip,
      bytes: clipInfo.size,
    };
  }

  const safeEnv = readWhitelistedEnv(env);
  const secrets = collectSecretValues(safeEnv);
  const detected = detectVideoProvider(safeEnv);

  const requestedProvider = normalizeVideoProvider(provider);
  const resolvedProvider = requestedProvider || detected.provider || (dryRun ? 'gemini-veo' : '');

  if (!resolvedProvider) {
    throw new Error(
      'No BYOK video API key configured. Set GEMINI_API_KEY, OPENAI_API_KEY, FAL_KEY, HEYGEN_API_KEY, or VIDEO_API_KEY (+ VIDEO_API_BASE_URL) in your environment, or pass --clip <mp4> to use a local clip.',
    );
  }

  const cfg = VIDEO_PROVIDERS[resolvedProvider];
  if (!cfg) {
    throw new Error(
      `Unsupported video provider "${provider || resolvedProvider}". Available: ${SUPPORTED_VIDEO_PROVIDERS.join(', ')}`,
    );
  }

  const cleanPrompt = String(prompt || '').trim();
  if (!cleanPrompt) {
    throw new Error('A non-empty prompt is required for BYOK video generation.');
  }

  const effectiveModel = String(model || safeEnv.VISUAL_VIDEO_MODEL || cfg.defaultModel).trim();
  const effectiveBaseUrl =
    resolvedProvider === 'openai-compatible' ? resolveOpenAiCompatibleBaseUrl(safeEnv, baseUrl) : '';

  let referenceBase64 = '';
  let referenceBuffer = null;
  let referenceFileName = '';
  let referenceMime = 'image/png';
  let referenceBytes = 0;
  if (referenceImagePath) {
    const resolvedRef = resolve(cwd, referenceImagePath);
    const buf = await readFile(resolvedRef);
    if (!buf.length) {
      throw new Error(`Reference image is empty: ${resolvedRef}`);
    }
    referenceBuffer = buf;
    referenceFileName = basename(resolvedRef) || 'reference.png';
    referenceBytes = buf.length;
    referenceBase64 = buf.toString('base64');
    referenceMime = MIME_BY_EXT[extname(resolvedRef).toLowerCase()] || 'image/png';
  }

  const keyInfo = resolveProviderKeyInfo(resolvedProvider, safeEnv);
  const apiKey = keyInfo.apiKey;
  const submission = buildProviderSubmission({
    provider: resolvedProvider,
    model: effectiveModel,
    apiKey: apiKey || 'DRY_RUN_PLACEHOLDER',
    prompt: cleanPrompt,
    durationSec,
    aspectRatio,
    resolution,
    baseUrl: effectiveBaseUrl,
    referenceBase64,
    referenceBuffer,
    referenceFileName,
    referenceMime,
    referenceBytes,
    avatarId,
    voiceId,
  });

  if (dryRun) {
    return {
      mode: 'dry-run',
      provider: resolvedProvider,
      model: effectiveModel,
      endpoint: submission.endpoint,
      requestPreview: submission.requestPreview,
      outPath: outPath ? resolve(cwd, outPath) : null,
    };
  }

  if (!apiKey) {
    const missingHint = cfg.fallbackEnvKey ? `${cfg.envKey} (or ${cfg.fallbackEnvKey})` : cfg.envKey;
    throw new Error(
      `Missing ${missingHint} for video provider "${resolvedProvider}". Set GEMINI_API_KEY, OPENAI_API_KEY, FAL_KEY, HEYGEN_API_KEY, or VIDEO_API_KEY (+ VIDEO_API_BASE_URL) in your environment, or pass --clip <mp4> to use a local video clip.`,
    );
  }

  if (typeof fetchImpl !== 'function') {
    throw new Error('Fetch implementation is unavailable in this Node runtime.');
  }

  const resolvedOut = resolve(cwd, outPath || './out/raw-clip.mp4');
  await mkdir(dirname(resolvedOut), { recursive: true });

  let result;
  try {
    if (resolvedProvider === 'openai-compatible') {
      result = await runOpenAiCompatible({ submission, apiKey, fetchImpl, pollIntervalMs, timeoutMs, secrets });
    } else if (resolvedProvider === 'gemini-veo') {
      result = await runGeminiVeo({ submission, apiKey, fetchImpl, pollIntervalMs, timeoutMs, secrets });
    } else if (resolvedProvider === 'fal-kling') {
      result = await runFalKling({ submission, model: effectiveModel, apiKey, fetchImpl, pollIntervalMs, timeoutMs, secrets });
    } else if (resolvedProvider === 'heygen') {
      result = await runHeyGen({ submission, apiKey, fetchImpl, pollIntervalMs, timeoutMs, secrets });
    } else {
      result = await runOpenAiSora({ submission, apiKey, fetchImpl, pollIntervalMs, timeoutMs, secrets });
    }
  } catch (error) {
    throw new Error(redactSecrets(error?.message || String(error), secrets));
  }

  await writeFile(resolvedOut, result.videoBuffer);
  return {
    mode: 'live',
    provider: resolvedProvider,
    model: effectiveModel,
    outPath: resolvedOut,
    bytes: result.videoBuffer.length,
    operationId: result.operationId,
    pollCount: result.pollCount,
  };
}
