// Unified BYOK image generation client for Mother A studio-staging visual skills.
// Supports --provider gemini|openai|fal, --reference image upload, idempotent SHA-256 task receipts,
// and zero-cost --dry-run / --offline-sample modes for CI and sandbox testing.
// Pure Node ESM with zero external dependencies.

import { createHash } from 'node:crypto';
import { copyFile, lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';

export const BYOK_PROVIDERS = Object.freeze({
  gemini: Object.freeze({
    id: 'gemini',
    envKey: 'GEMINI_API_KEY',
    defaultModel: 'gemini-2.5-flash-image',
    endpointTemplate: 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
  }),
  openai: Object.freeze({
    id: 'openai',
    envKey: 'OPENAI_API_KEY',
    defaultModel: 'gpt-image-1',
    endpoint: 'https://api.openai.com/v1/images/generations',
    editEndpoint: 'https://api.openai.com/v1/images/edits',
  }),
  fal: Object.freeze({
    id: 'fal',
    envKey: 'FAL_KEY',
    defaultModel: 'fal-ai/flux-pro/kontext',
    endpointTemplate: 'https://fal.run/{model}',
  }),
});

export const SUPPORTED_PROVIDERS = Object.freeze(Object.keys(BYOK_PROVIDERS));

// Minimal valid 1x1 transparent PNG used only when --dry-run runs without --reference or --offline-sample.
const FALLBACK_1X1_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const MIME_BY_EXT = Object.freeze({
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
});

export function parseByokArgs(argv, defaults = {}) {
  const opts = {
    provider: defaults.provider || 'gemini',
    model: defaults.model || '',
    prompt: defaults.prompt || '',
    negativePrompt: defaults.negativePrompt || '',
    reference: defaults.reference || '',
    out: defaults.out || './out/studio-shot.png',
    receipt: defaults.receipt || '',
    aspectRatio: defaults.aspectRatio || '1:1',
    size: defaults.size || '1024x1024',
    dryRun: Boolean(defaults.dryRun ?? false),
    offlineSample: defaults.offlineSample || '',
    force: Boolean(defaults.force ?? false),
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') { opts.help = true; continue; }
    if (token === '--dry-run') { opts.dryRun = true; continue; }
    if (token === '--force') { opts.force = true; continue; }

    let flag = token;
    let inlineValue;
    const eqIdx = token.indexOf('=');
    if (token.startsWith('--') && eqIdx > 2) {
      flag = token.slice(0, eqIdx);
      inlineValue = token.slice(eqIdx + 1);
    }
    const nextValue = () => {
      if (inlineValue !== undefined) return inlineValue;
      const val = argv[++i];
      if (val === undefined || val.startsWith('--')) throw new Error(`Missing value for ${flag}`);
      return val;
    };

    switch (flag) {
      case '--provider': opts.provider = nextValue().toLowerCase(); break;
      case '--model': opts.model = nextValue(); break;
      case '--prompt': opts.prompt = nextValue(); break;
      case '--negative':
      case '--negative-prompt': opts.negativePrompt = nextValue(); break;
      case '--reference': opts.reference = nextValue(); break;
      case '--out': opts.out = nextValue(); break;
      case '--receipt': opts.receipt = nextValue(); break;
      case '--aspect':
      case '--aspect-ratio': opts.aspectRatio = nextValue(); break;
      case '--size': opts.size = nextValue(); break;
      case '--offline-sample': opts.offlineSample = nextValue(); break;
      default:
        throw new Error(`Unknown BYOK option: ${token}`);
    }
  }

  if (!SUPPORTED_PROVIDERS.includes(opts.provider)) {
    throw new Error(`Unsupported --provider "${opts.provider}". Available: ${SUPPORTED_PROVIDERS.join(', ')}`);
  }
  return opts;
}

export function sha256Buffer(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

export function computeTaskFingerprint({
  provider,
  model,
  prompt,
  negativePrompt = '',
  referenceSha256 = '',
  aspectRatio = '1:1',
  size = '1024x1024',
}) {
  const canonical = JSON.stringify({
    provider,
    model,
    prompt: String(prompt).trim(),
    negativePrompt: String(negativePrompt || '').trim(),
    referenceSha256,
    aspectRatio,
    size,
  });
  return createHash('sha256').update(canonical).digest('hex');
}

export async function readReceipt(receiptPath) {
  try {
    const raw = await readFile(receiptPath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function fileNonEmpty(path) {
  try {
    const info = await lstat(path);
    return info.isFile() && info.size > 0;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export function buildProviderRequest({
  provider,
  model,
  apiKey,
  prompt,
  negativePrompt = '',
  referenceBuffer = null,
  referenceMime = 'image/png',
  aspectRatio = '1:1',
  size = '1024x1024',
}) {
  const cfg = BYOK_PROVIDERS[provider];
  if (!cfg) throw new Error(`Unsupported provider: ${provider}`);
  const effectiveModel = model || cfg.defaultModel;
  const fullPrompt = negativePrompt ? `${prompt}\n\nAvoid: ${negativePrompt}` : prompt;

  if (provider === 'gemini') {
    const parts = [{ text: fullPrompt }];
    if (referenceBuffer) {
      parts.push({
        inline_data: {
          mime_type: referenceMime,
          data: referenceBuffer.toString('base64'),
        },
      });
    }
    return {
      url: cfg.endpointTemplate.replace('{model}', encodeURIComponent(effectiveModel)),
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio },
        },
      }),
    };
  }

  if (provider === 'openai') {
    if (referenceBuffer) {
      const form = new FormData();
      form.append('model', effectiveModel);
      form.append('prompt', fullPrompt);
      form.append('size', size);
      form.append('image', new Blob([referenceBuffer], { type: referenceMime }), 'reference.png');
      return {
        url: cfg.editEndpoint,
        method: 'POST',
        headers: {
          authorization: `Bearer ${apiKey}`,
        },
        body: form,
      };
    }
    return {
      url: cfg.endpoint,
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: effectiveModel,
        prompt: fullPrompt,
        size,
        response_format: 'b64_json',
      }),
    };
  }

  // fal
  const payload = {
    prompt: fullPrompt,
    aspect_ratio: aspectRatio,
  };
  if (referenceBuffer) {
    payload.image_url = `data:${referenceMime};base64,${referenceBuffer.toString('base64')}`;
  }
  return {
    url: cfg.endpointTemplate.replace('{model}', effectiveModel),
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Key ${apiKey}`,
    },
    body: JSON.stringify(payload),
  };
}

async function extractImageBuffer(provider, responseJson, fetchImpl) {
  if (provider === 'gemini') {
    const parts = responseJson?.candidates?.[0]?.content?.parts || [];
    const imgPart = parts.find(p => p.inlineData?.data || p.inline_data?.data);
    const b64 = imgPart?.inlineData?.data || imgPart?.inline_data?.data;
    if (!b64) throw new Error('Gemini response did not include an image payload');
    return Buffer.from(b64, 'base64');
  }

  if (provider === 'openai') {
    const item = responseJson?.data?.[0];
    if (item?.b64_json) return Buffer.from(item.b64_json, 'base64');
    if (item?.url) {
      const res = await fetchImpl(item.url);
      if (!res.ok) throw new Error(`Failed to download OpenAI image URL (${res.status})`);
      return Buffer.from(await res.arrayBuffer());
    }
    throw new Error('OpenAI response did not include b64_json or url');
  }

  // fal
  const imgObj = responseJson?.images?.[0] || responseJson?.image;
  const imgUrl = typeof imgObj === 'string' ? imgObj : imgObj?.url;
  if (!imgUrl) throw new Error('FAL response did not include an output image URL');
  if (imgUrl.startsWith('data:')) {
    const b64 = imgUrl.split(',')[1] || '';
    return Buffer.from(b64, 'base64');
  }
  const res = await fetchImpl(imgUrl);
  if (!res.ok) throw new Error(`Failed to download FAL image URL (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

export async function runByokImage(options, runtime = {}) {
  const provider = String(options.provider || 'gemini').toLowerCase();
  const cfg = BYOK_PROVIDERS[provider];
  if (!cfg) {
    throw new Error(`Unsupported provider "${provider}". Available: ${SUPPORTED_PROVIDERS.join(', ')}`);
  }
  const prompt = String(options.prompt || '').trim();
  if (!prompt) throw new Error('A non-empty prompt is required for BYOK image generation');

  const model = options.model || cfg.defaultModel;
  const cwd = runtime.cwd || process.cwd();
  const env = runtime.env || process.env;
  const fetchImpl = runtime.fetchImpl || globalThis.fetch;

  const outPath = resolve(cwd, options.out || './out/studio-shot.png');
  const receiptPath = resolve(cwd, options.receipt || `${outPath}.receipt.json`);

  let referenceBuffer = null;
  let referenceSha256 = '';
  let referenceMime = 'image/png';
  let resolvedRefPath = '';
  if (options.reference) {
    resolvedRefPath = resolve(cwd, options.reference);
    referenceBuffer = await readFile(resolvedRefPath);
    if (!referenceBuffer.length) throw new Error(`Reference image is empty: ${resolvedRefPath}`);
    referenceSha256 = sha256Buffer(referenceBuffer);
    referenceMime = MIME_BY_EXT[extname(resolvedRefPath).toLowerCase()] || 'image/png';
  }

  const fingerprint = computeTaskFingerprint({
    provider,
    model,
    prompt,
    negativePrompt: options.negativePrompt || '',
    referenceSha256,
    aspectRatio: options.aspectRatio || '1:1',
    size: options.size || '1024x1024',
  });

  // Prevent duplicate paid API calls when an identical completed receipt + output already exists.
  if (!options.force) {
    const existing = await readReceipt(receiptPath);
    if (existing && existing.status === 'completed' && existing.fingerprint === fingerprint && await fileNonEmpty(outPath)) {
      return {
        skipped: true,
        cached: true,
        mode: existing.mode,
        provider,
        model,
        outputPath: outPath,
        receiptPath,
        receipt: existing,
      };
    }
  }

  await mkdir(dirname(outPath), { recursive: true });
  await mkdir(dirname(receiptPath), { recursive: true });

  const isOffline = Boolean(options.dryRun || options.offlineSample);
  if (isOffline) {
    const mode = options.offlineSample ? 'offline-sample' : 'dry-run';
    if (options.offlineSample) {
      const samplePath = resolve(cwd, options.offlineSample);
      await copyFile(samplePath, outPath);
    } else if (resolvedRefPath) {
      await copyFile(resolvedRefPath, outPath);
    } else {
      await writeFile(outPath, FALLBACK_1X1_PNG);
    }
    const outBytes = (await lstat(outPath)).size;
    const receipt = {
      schemaVersion: 1,
      status: 'completed',
      mode,
      provider,
      model,
      envKeyRequired: cfg.envKey,
      fingerprint,
      aspectRatio: options.aspectRatio || '1:1',
      size: options.size || '1024x1024',
      hasReference: Boolean(referenceBuffer),
      referenceSha256: referenceSha256 || null,
      outputPath: outPath,
      outputBytes: outBytes,
      createdAt: new Date().toISOString(),
    };
    await writeFile(receiptPath, JSON.stringify(receipt, null, 2) + '\n', 'utf8');
    return {
      skipped: false,
      cached: false,
      mode,
      provider,
      model,
      outputPath: outPath,
      receiptPath,
      receipt,
    };
  }

  const apiKey = String(env[cfg.envKey] || '').trim();
  if (!apiKey) {
    throw new Error(
      `Missing ${cfg.envKey} for provider "${provider}". Set ${cfg.envKey} in your local environment, or pass --dry-run / --offline-sample for offline testing.`,
    );
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('Global fetch is unavailable in this Node runtime');
  }

  const req = buildProviderRequest({
    provider,
    model,
    apiKey,
    prompt,
    negativePrompt: options.negativePrompt || '',
    referenceBuffer,
    referenceMime,
    aspectRatio: options.aspectRatio || '1:1',
    size: options.size || '1024x1024',
  });

  const response = await fetchImpl(req.url, {
    method: req.method,
    headers: req.headers,
    body: req.body,
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 300);
    throw new Error(`${provider} image API failed (${response.status}): ${detail}`);
  }
  const json = await response.json();
  const imageBuffer = await extractImageBuffer(provider, json, fetchImpl);
  await writeFile(outPath, imageBuffer);

  const receipt = {
    schemaVersion: 1,
    status: 'completed',
    mode: 'live',
    provider,
    model,
    envKeyRequired: cfg.envKey,
    fingerprint,
    aspectRatio: options.aspectRatio || '1:1',
    size: options.size || '1024x1024',
    hasReference: Boolean(referenceBuffer),
    referenceSha256: referenceSha256 || null,
    outputPath: outPath,
    outputBytes: imageBuffer.length,
    createdAt: new Date().toISOString(),
  };
  await writeFile(receiptPath, JSON.stringify(receipt, null, 2) + '\n', 'utf8');

  return {
    skipped: false,
    cached: false,
    mode: 'live',
    provider,
    model,
    outputPath: outPath,
    receiptPath,
    receipt,
  };
}
