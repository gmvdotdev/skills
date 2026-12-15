// AI Director Storyboard & TikTok/Reels Safe-Zone Caption Compiler for Factory D video skills.
// Supports built-in presets (talking-head-pitch, emotional-unboxing, fake-podcast-hook,
// asmr-unboxing, pov-problem-magic), custom shot lists, product label anti-hallucination
// prompt anchoring, SRT export, and transparent safe-zone HTML caption overlays.
// Pure Node ESM with zero external dependencies.

import { THEME_PRESETS } from './theme-engine.mjs';

export const PRODUCT_ANCHOR_DIRECTIVE =
  'Keep the exact product bottle shape, proportions, color, and crisp printed front label verbatim from the reference product image; zero warped or garbled text; genuine handheld natural lighting, no CGI sheen.';

export const SHOT_ROLES = Object.freeze([
  'hook',
  'emotion_peak',
  'product_hero',
  'cta',
]);

export const TIKTOK_SAFE_ZONE = Object.freeze({
  referenceWidth: 1080,
  referenceHeight: 1920,
  topMinPx: 180,
  bottomMinPx: 360,
  rightMinPx: 160,
  leftMinPx: 64,
});

export const DIRECTOR_STYLES = Object.freeze({
  'talking-head-pitch': Object.freeze({
    id: 'talking-head-pitch',
    label: 'Talking-Head Pitch',
    captionStyle: 'glass-pill',
    defaultEmotionArc: 'curious skepticism -> genuine surprise -> confident recommendation',
    weights: Object.freeze([0.22, 0.28, 0.30, 0.20]),
    shots: Object.freeze([
      Object.freeze({
        role: 'hook',
        camera: 'Close-up vertical handheld 9:16, eye-level direct-to-lens, subtle natural micro-shake',
        lighting: 'Soft north-facing window key light, warm living-room bounce fill, crisp catchlights',
        emotion: 'Candid urgency, leaning slightly toward camera',
        visualTemplate:
          'Creator in casual modern wardrobe leans into frame holding {product} near cheek height, speaking directly into the lens with expressive eyebrow raise and natural skin texture.',
      }),
      Object.freeze({
        role: 'emotion_peak',
        camera: 'Medium close-up punch-in, slight 10-degree handheld orbit as product is demonstrated',
        lighting: 'Natural daylight streaming across vanity countertop, authentic specular highlights',
        emotion: 'Relatable aha moment turning into visible relief and excitement',
        visualTemplate:
          'Creator demonstrates {product} in real time with authentic tactile motion, reacting genuinely as the texture and immediate result appear on camera.',
      }),
      Object.freeze({
        role: 'product_hero',
        camera: 'Tight macro hero hold-up at chest height, shallow depth of field locking focus onto front label',
        lighting: 'Clean angled window key light revealing crisp label typography and material finish',
        emotion: 'Pride and unmistakable product trust',
        visualTemplate:
          'Steady two-finger hero presentation of {product} centered in upper-middle safe frame with natural soft background bokeh.',
      }),
      Object.freeze({
        role: 'cta',
        camera: 'Medium close-up direct-to-lens nod with product held comfortably beside shoulder',
        lighting: 'Warm bright natural daylight, clear skin tones, unobstructed background',
        emotion: 'Warm friend-to-friend endorsement',
        visualTemplate:
          'Creator smiles warmly while subtly gesturing downward toward link area, keeping {product} clearly legible in frame.',
      }),
    ]),
  }),

  'emotional-unboxing': Object.freeze({
    id: 'emotional-unboxing',
    label: 'Emotional Unboxing',
    captionStyle: 'cinema-stroke',
    defaultEmotionArc: 'quiet anticipation -> overwhelmed with tears of joy -> heartfelt gratitude',
    weights: Object.freeze([0.24, 0.32, 0.26, 0.18]),
    shots: Object.freeze([
      Object.freeze({
        role: 'hook',
        camera: 'Intimate handheld medium close-up at dining table, gentle natural breathing motion',
        lighting: 'Golden late-afternoon window glow, cozy warm shadows, organic film grain',
        emotion: 'Tender anticipation and trembling hands opening ribboned box',
        visualTemplate:
          'Recipient opens a gift parcel at a sunlit wooden table, fingers lifting tissue paper slowly as genuine anticipation builds.',
      }),
      Object.freeze({
        role: 'emotion_peak',
        camera: 'Tight emotional reaction shot focusing on glistening eyes, hand over mouth, natural camera drift',
        lighting: 'Soft directional window light catching tears and warm skin tones',
        emotion: 'Overwhelming joy and moved-to-tears realization',
        visualTemplate:
          'Recipient gasps softly with watery eyes and an unscripted heartfelt smile upon lifting {product} out of the box and cradling it close.',
      }),
      Object.freeze({
        role: 'product_hero',
        camera: 'Warm over-the-shoulder close-up of hands gently turning {product} toward soft daylight',
        lighting: 'Warm ambient room light with crisp specular highlight across packaging and front label',
        emotion: 'Cherished keepsake reverence',
        visualTemplate:
          'Close-up of both hands holding {product} above open gift box with soft folded ribbon in foreground bokeh.',
      }),
      Object.freeze({
        role: 'cta',
        camera: 'Gentle pull-back embracing smile with {product} held near heart',
        lighting: 'Golden hour soft backlit halo, intimate documentary realism',
        emotion: 'Sincere gratitude and shareable warmth',
        visualTemplate:
          'Recipient wipes a happy tear and looks up with a radiant grateful smile while {product} remains sharply focused in hand.',
      }),
    ]),
  }),

  'fake-podcast-hook': Object.freeze({
    id: 'fake-podcast-hook',
    label: 'Fake Podcast Hook',
    captionStyle: 'glass-pill',
    defaultEmotionArc: 'conspiratorial curiosity -> insider confession -> must-try conviction',
    weights: Object.freeze([0.25, 0.28, 0.27, 0.20]),
    shots: Object.freeze([
      Object.freeze({
        role: 'hook',
        camera: 'Off-axis 35-degree podcast studio framing, dynamic broadcast mic on boom arm in foreground',
        lighting: 'Moody warm studio key light with subtle practical neon rim glow on acoustic panels',
        emotion: 'Leaning into the mic with an eyebrow-raising insider hook',
        visualTemplate:
          'Host wearing studio headphones leans toward a broadcast microphone on a dark walnut table, delivering a candid unscripted take to an off-camera co-host.',
      }),
      Object.freeze({
        role: 'emotion_peak',
        camera: 'Tight cut-in reaction shot across the podcast table as guest interrupts with genuine disbelief',
        lighting: 'Cinematic tungsten key light, soft moody depth of field, authentic microphone grille detail',
        emotion: 'Unfiltered honesty and surprised laughter',
        visualTemplate:
          'Speaker laughs in genuine disbelief and taps the desk while explaining why {product} outperformed every hyped alternative they tested.',
      }),
      Object.freeze({
        role: 'product_hero',
        camera: 'Quick natural rack-focus down to {product} resting beside the podcast mic and iced coffee',
        lighting: 'Focused overhead studio practical highlighting crisp printed label and silhouette',
        emotion: 'Matter-of-fact receipts and proof',
        visualTemplate:
          'Hand slides {product} forward into sharp focus on the dark studio table right beside the broadcast mic boom.',
      }),
      Object.freeze({
        role: 'cta',
        camera: 'Return to host 35-degree framing nodding knowingly while tapping {product} lightly',
        lighting: 'Warm conversational podcast studio lighting, high legibility',
        emotion: 'Casual insider tip between friends',
        visualTemplate:
          'Host shrugs with a knowing smile while holding {product} cleanly facing camera, keeping lower and right zones clear.',
      }),
    ]),
  }),

  'asmr-unboxing': Object.freeze({
    id: 'asmr-unboxing',
    label: 'ASMR Unboxing',
    captionStyle: 'editorial-card',
    defaultEmotionArc: 'crisp sensory intrigue -> hypnotic tactile calm -> satisfied delight',
    weights: Object.freeze([0.24, 0.28, 0.30, 0.18]),
    shots: Object.freeze([
      Object.freeze({
        role: 'hook',
        camera: 'Overhead macro close-up, locked tripod stillness with crisp shallow focus plane',
        lighting: 'Diffused softbox daylight across matte linen surface, subtle tactile shadows',
        emotion: 'Crisp sensory intrigue',
        visualTemplate:
          'Manicured fingertips slowly peel the tamper seal and tap the crisp matte outer box of {product} on a clean neutral linen surface.',
      }),
      Object.freeze({
        role: 'emotion_peak',
        camera: 'Ultra-close macro side angle following slow lid lift and magnetic cap click',
        lighting: 'Silky grazing window light emphasizing rich material grain, glass reflections, and micro-details',
        emotion: 'Deep tactile satisfaction and calm focus',
        visualTemplate:
          'Slow deliberate unsealing and gentle twist of {product} revealing smooth texture and gleaming finish with zero frantic cuts.',
      }),
      Object.freeze({
        role: 'product_hero',
        camera: 'Slow 15-degree turntable-like hand rotation macro shot centered cleanly in frame',
        lighting: 'Sculpted studio daylight with clean rim highlight and razor-sharp label clarity',
        emotion: 'Pure minimalist admiration',
        visualTemplate:
          'Fingertips set {product} gently onto natural travertine coaster with crisp contact shadow and crystal-clear front label.',
      }),
      Object.freeze({
        role: 'cta',
        camera: 'Calm centered hero stillness with subtle natural light shimmer',
        lighting: 'Balanced luminous editorial daylight, clutter-free framing',
        emotion: 'Quiet luxury invitation',
        visualTemplate:
          'Clean minimalist composition of {product} beside its open box with soft sunlit leaf shadow drifting across the background.',
      }),
    ]),
  }),

  'pov-problem-magic': Object.freeze({
    id: 'pov-problem-magic',
    label: 'POV Problem-to-Magic',
    captionStyle: 'glass-pill',
    defaultEmotionArc: 'relatable frustration -> instant magic turnaround -> effortless joy',
    weights: Object.freeze([0.24, 0.28, 0.28, 0.20]),
    shots: Object.freeze([
      Object.freeze({
        role: 'hook',
        camera: 'First-person POV handheld 9:16 looking down at everyday messy pain point',
        lighting: 'Unfiltered realistic morning apartment daylight, raw authentic UGC look',
        emotion: 'Instant relatable frustration',
        visualTemplate:
          'First-person POV hand hesitates over an everyday frustrating problem scene in natural home lighting before reaching for a solution.',
      }),
      Object.freeze({
        role: 'emotion_peak',
        camera: 'Snappy whip-match cut into smooth first-person action showing instant transformation',
        lighting: 'Bright crisp daylight lifting the scene as the effortless fix takes effect',
        emotion: 'Instant relief and wow-factor surprise',
        visualTemplate:
          'First-person hand applies or activates {product} in one fluid motion, triggering a clean unmistakable before-to-after turnaround.',
      }),
      Object.freeze({
        role: 'product_hero',
        camera: 'First-person hand lifts {product} upright into bright natural light, front label centered',
        lighting: 'Crisp sunlit window highlight with authentic hand shadows and vivid color accuracy',
        emotion: 'Effortless everyday win',
        visualTemplate:
          'POV hand holds {product} steadily in front of the freshly resolved scene with natural shallow depth of field.',
      }),
      Object.freeze({
        role: 'cta',
        camera: 'Clean confident POV set-down next to finished result, slight natural camera settle',
        lighting: 'Fresh clean daylight, high contrast and tidy framing',
        emotion: 'Smart-buy urgency',
        visualTemplate:
          'POV hand places {product} cleanly into frame with a quick thumbs-up gesture, keeping the label sharp and unobstructed.',
      }),
    ]),
  }),
});

export const SUPPORTED_DIRECTOR_STYLES = Object.freeze(Object.keys(DIRECTOR_STYLES));

function round2(num) {
  return Math.round(num * 100) / 100;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function computeSafeZoneBox({ width = 1080, height = 1920 } = {}) {
  const w = Math.max(320, Math.round(Number(width) || 1080));
  const h = Math.max(320, Math.round(Number(height) || 1920));
  const scaleX = w / TIKTOK_SAFE_ZONE.referenceWidth;
  const scaleY = h / TIKTOK_SAFE_ZONE.referenceHeight;

  const top = w === 1080 && h === 1920
    ? TIKTOK_SAFE_ZONE.topMinPx
    : Math.max(Math.round(TIKTOK_SAFE_ZONE.topMinPx * scaleY), Math.round(h * 0.09375));
  const bottom = w === 1080 && h === 1920
    ? TIKTOK_SAFE_ZONE.bottomMinPx
    : Math.max(Math.round(TIKTOK_SAFE_ZONE.bottomMinPx * scaleY), Math.round(h * 0.1875));
  const right = w === 1080 && h === 1920
    ? TIKTOK_SAFE_ZONE.rightMinPx
    : Math.max(Math.round(TIKTOK_SAFE_ZONE.rightMinPx * scaleX), Math.round(w * 0.1482));
  const left = w === 1080 && h === 1920
    ? TIKTOK_SAFE_ZONE.leftMinPx
    : Math.max(Math.round(TIKTOK_SAFE_ZONE.leftMinPx * scaleX), Math.round(w * 0.059));

  return {
    width: w,
    height: h,
    top,
    bottom,
    right,
    left,
    safeWidth: Math.max(120, w - left - right),
    safeHeight: Math.max(120, h - top - bottom),
  };
}

export function injectProductAnchorPrompt(basePrompt, { productName = '', brand = '' } = {}) {
  const cleanBase = String(basePrompt || '').trim();
  const productRef = [brand, productName].map(s => String(s || '').trim()).filter(Boolean).join(' ');
  const alreadyAnchored = cleanBase.includes('Keep the exact product bottle shape');
  if (alreadyAnchored) return cleanBase;
  const subjectPrefix = productRef ? `Subject reference: ${productRef}. ` : '';
  return [cleanBase, `${subjectPrefix}${PRODUCT_ANCHOR_DIRECTIVE}`].filter(Boolean).join(' ');
}

function measureVisualLength(text) {
  let len = 0;
  for (const ch of String(text || '')) {
    len += /[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 1.85 : 1;
  }
  return len;
}

export function wrapCaptionLines(rawText, { maxLines = 2, maxUnitsPerLine = 26 } = {}) {
  const normalized = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return [''];
  if (measureVisualLength(normalized) <= maxUnitsPerLine) return [normalized];

  // Tokenize keeping words for Latin text and individual chars for CJK text.
  const hasSpaces = /\s/.test(normalized);
  const tokens = hasSpaces
    ? normalized.split(' ')
    : Array.from(normalized);

  const lines = [];
  let current = '';
  for (const token of tokens) {
    const candidate = current ? (hasSpaces ? `${current} ${token}` : `${current}${token}`) : token;
    if (!current || measureVisualLength(candidate) <= maxUnitsPerLine) {
      current = candidate;
    } else {
      lines.push(current);
      current = token;
      if (lines.length === maxLines - 1) {
        // Gather the remaining tokens onto the final line, truncating cleanly if very long.
        const idx = tokens.indexOf(token);
        break;
      }
    }
  }
  if (current) lines.push(current);

  // Re-run balanced 2-line split so lines look visually balanced and never lose words prematurely.
  if (maxLines === 2) {
    const totalUnits = measureVisualLength(normalized);
    const targetHalf = Math.min(maxUnitsPerLine, Math.ceil(totalUnits / 2) + 2);
    let line1 = '';
    let splitIdx = 0;
    for (let i = 0; i < tokens.length; i++) {
      const candidate = line1 ? (hasSpaces ? `${line1} ${tokens[i]}` : `${line1}${tokens[i]}`) : tokens[i];
      if (!line1 || measureVisualLength(candidate) <= targetHalf) {
        line1 = candidate;
        splitIdx = i + 1;
      } else {
        break;
      }
    }
    let line2 = tokens.slice(splitIdx).join(hasSpaces ? ' ' : '').trim();
    if (!line2) return [line1];
    if (measureVisualLength(line2) > maxUnitsPerLine + 4) {
      // Trim gracefully with ellipsis while respecting safe-zone width
      let trimmed = '';
      for (const ch of Array.from(line2)) {
        if (measureVisualLength(trimmed + ch) > maxUnitsPerLine + 1) break;
        trimmed += ch;
      }
      line2 = `${trimmed.trimEnd()}…`;
    }
    return [line1, line2];
  }

  return lines.slice(0, maxLines);
}

function pickEmphasis(text, candidates = []) {
  const haystack = String(text || '');
  const lower = haystack.toLowerCase();
  for (const candidate of candidates) {
    const clean = String(candidate || '').trim();
    if (!clean) continue;
    const idx = lower.indexOf(clean.toLowerCase());
    if (idx !== -1) {
      return haystack.slice(idx, idx + clean.length);
    }
  }
  // Fallback: match price token ($29, 30%, 3x, etc.) or short high-impact token.
  const numericMatch = haystack.match(/(?:[$¥€£]\s?\d[\d.,]*|\d+%|\d+x)/i);
  if (numericMatch) return numericMatch[0];
  return null;
}

function buildDefaultVoiceovers({ style, brand, productName, hook, benefit, cta, price }) {
  const fullProduct = [brand, productName].map(s => String(s || '').trim()).filter(Boolean).join(' ') || 'this bottle';
  const cleanHook = String(hook || '').trim();
  const cleanBenefit = String(benefit || '').trim();
  const cleanCta = String(cta || '').trim();
  const cleanPrice = String(price || '').trim();

  const styleDefaults = {
    'talking-head-pitch': {
      hook: cleanHook || `Stop scrolling — ${fullProduct} just replaced half my shelf.`,
      emotion_peak: cleanBenefit || `One try and you immediately feel why everyone keeps restocking it.`,
      product_hero: cleanPrice ? `Meet ${fullProduct} — only ${cleanPrice} right now.` : `This is ${fullProduct}, straight out of the studio.`,
      cta: cleanCta || (cleanPrice ? `Grab yours at ${cleanPrice} before it sells out.` : `Tap below before this batch sells out.`),
    },
    'emotional-unboxing': {
      hook: cleanHook || `I didn't expect an unboxing to actually make me tear up.`,
      emotion_peak: cleanBenefit || `Opening ${fullProduct} felt like the most thoughtful gift ever.`,
      product_hero: cleanPrice ? `${fullProduct} — every detail is unreal for ${cleanPrice}.` : `Look at the craftsmanship on ${fullProduct}.`,
      cta: cleanCta || `Send this to someone who deserves ${fullProduct} today.`,
    },
    'fake-podcast-hook': {
      hook: cleanHook || `Wait — nobody on the feed is talking about ${fullProduct} yet.`,
      emotion_peak: cleanBenefit || `We tested five rivals and ${fullProduct} won in ten seconds flat.`,
      product_hero: cleanPrice ? `Here it is on the table: ${fullProduct}, ${cleanPrice}.` : `Look right here — ${fullProduct} does all the heavy lifting.`,
      cta: cleanCta || `Link is right below if you want the exact one we use.`,
    },
    'asmr-unboxing': {
      hook: cleanHook || `Listen to that crisp seal on ${fullProduct}.`,
      emotion_peak: cleanBenefit || `Pure calm, zero clutter — just effortless sensory perfection.`,
      product_hero: cleanPrice ? `${fullProduct}. Crafted to keep. ${cleanPrice}.` : `${fullProduct}. Pure everyday ritual.`,
      cta: cleanCta || `Tap to unbox ${fullProduct} for yourself.`,
    },
    'pov-problem-magic': {
      hook: cleanHook || `POV: you are finally done dealing with this every morning.`,
      emotion_peak: cleanBenefit || `One quick switch to ${fullProduct} and the whole routine clicks.`,
      product_hero: cleanPrice ? `${fullProduct} fixes it in seconds — ${cleanPrice}.` : `All it took was ${fullProduct}.`,
      cta: cleanCta || `Save yourself the headache — grab ${fullProduct} below.`,
    },
  };

  return styleDefaults[style] || styleDefaults['talking-head-pitch'];
}

function normalizeCustomShots(rawShots, durationSec, { productName, brand, emotionArc }) {
  const count = rawShots.length;
  const fallbackSpan = durationSec / count;
  const normalized = [];
  let cursor = 0;

  for (let i = 0; i < count; i++) {
    const raw = rawShots[i] || {};
    const role = SHOT_ROLES.includes(raw.role) ? raw.role : SHOT_ROLES[Math.min(i, SHOT_ROLES.length - 1)];
    const startSec = Number.isFinite(Number(raw.startSec))
      ? Math.max(cursor, Math.min(durationSec, Number(raw.startSec)))
      : cursor;
    let endSec;
    if (i === count - 1) {
      endSec = Number.isFinite(Number(raw.endSec))
        ? Math.min(durationSec, Math.max(startSec + 0.1, Number(raw.endSec)))
        : durationSec;
    } else if (Number.isFinite(Number(raw.endSec))) {
      endSec = Math.min(durationSec, Math.max(startSec + 0.1, Number(raw.endSec)));
    } else {
      endSec = Math.min(durationSec, round2(startSec + fallbackSpan));
    }
    const rStart = round2(startSec);
    const rEnd = round2(Math.min(durationSec, Math.max(rStart + 0.1, endSec)));
    cursor = rEnd;

    const baseVisual = raw.videoPrompt || raw.visual || `Authentic handheld shot featuring ${productName || 'the product'}.`;
    normalized.push({
      id: raw.id || `shot-${i + 1}`,
      role,
      startSec: rStart,
      endSec: rEnd,
      camera: raw.camera || 'Vertical 9:16 handheld close-up, natural motion',
      lighting: raw.lighting || 'Natural window daylight with soft realistic fill',
      emotion: raw.emotion || emotionArc || 'Authentic engaging delivery',
      voiceover: String(raw.voiceover || raw.caption || '').trim(),
      videoPrompt: injectProductAnchorPrompt(baseVisual, { productName, brand }),
    });
  }

  return normalized;
}

export function compileDirectorStoryboard(options = {}) {
  const {
    style = 'talking-head-pitch',
    brand = '',
    productName = 'Featured Product',
    hook = '',
    benefit = '',
    cta = '',
    price = '',
    emotionArc = '',
    durationSec = 8,
    aspect = '9:16',
    shots: customShots = null,
  } = options;

  const totalDuration = Number(durationSec);
  if (!Number.isFinite(totalDuration) || totalDuration <= 0) {
    throw new Error(`Invalid durationSec "${durationSec}". Must be a positive finite number.`);
  }

  const preset = DIRECTOR_STYLES[style];
  if (!preset && (!Array.isArray(customShots) || customShots.length === 0)) {
    throw new Error(
      `Unsupported director style "${style}". Available styles: ${SUPPORTED_DIRECTOR_STYLES.join(', ')}`,
    );
  }

  const resolvedEmotionArc = String(emotionArc || preset?.defaultEmotionArc || 'curiosity -> proof -> action').trim();
  const fullProduct = [brand, productName].map(s => String(s || '').trim()).filter(Boolean).join(' ') || 'the product';
  const voiceovers = buildDefaultVoiceovers({
    style: preset ? preset.id : 'talking-head-pitch',
    brand,
    productName,
    hook,
    benefit,
    cta,
    price,
  });

  let shots;
  if (Array.isArray(customShots) && customShots.length > 0) {
    shots = normalizeCustomShots(customShots, totalDuration, {
      productName,
      brand,
      emotionArc: resolvedEmotionArc,
    });
  } else {
    shots = [];
    let cursor = 0;
    for (let i = 0; i < preset.shots.length; i++) {
      const tpl = preset.shots[i];
      const weight = preset.weights[i] ?? 1 / preset.shots.length;
      const startSec = round2(cursor);
      const endSec = i === preset.shots.length - 1
        ? round2(totalDuration)
        : round2(Math.min(totalDuration, cursor + totalDuration * weight));
      cursor = endSec;

      const sceneVisual = tpl.visualTemplate.replaceAll('{product}', fullProduct);
      const basePrompt = [
        `${aspect} vertical commercial video shot (${tpl.role}).`,
        sceneVisual,
        `Camera: ${tpl.camera}.`,
        `Lighting: ${tpl.lighting}.`,
        `Emotion: ${tpl.emotion} (arc: ${resolvedEmotionArc}).`,
      ].join(' ');

      shots.push({
        id: `shot-${i + 1}`,
        role: tpl.role,
        startSec,
        endSec,
        camera: tpl.camera,
        lighting: tpl.lighting,
        emotion: tpl.emotion,
        voiceover: voiceovers[tpl.role] || '',
        videoPrompt: injectProductAnchorPrompt(basePrompt, { productName, brand }),
      });
    }
  }

  const safeZone = computeSafeZoneBox({
    width: aspect === '16:9' ? 1920 : aspect === '1:1' ? 1080 : 1080,
    height: aspect === '16:9' ? 1080 : aspect === '1:1' ? 1080 : 1920,
  });

  const emphasisCandidates = [price, productName, brand].filter(Boolean);
  const captionCues = [];
  let prevEnd = 0;

  for (const shot of shots) {
    const rawLine = String(shot.voiceover || '').trim();
    if (!rawLine) continue;

    const startSec = round2(Math.max(prevEnd, shot.startSec));
    const endSec = round2(Math.min(totalDuration, shot.endSec));
    if (endSec <= startSec) continue;

    const lines = wrapCaptionLines(rawLine, { maxLines: 2, maxUnitsPerLine: 26 });
    const text = lines.join('\n');
    const emphasis = pickEmphasis(text, emphasisCandidates);

    captionCues.push({
      shotId: shot.id,
      role: shot.role,
      startSec,
      endSec,
      text,
      lines,
      emphasis,
      safeZone: {
        topMinPx: safeZone.top,
        bottomMinPx: safeZone.bottom,
        rightMinPx: safeZone.right,
        leftMinPx: safeZone.left,
      },
    });
    prevEnd = endSec;
  }

  const masterPrompt = injectProductAnchorPrompt(
    [
      `Directed ${totalDuration}s ${aspect} ${preset ? preset.label : style} UGC commercial for ${fullProduct}.`,
      `Emotion arc: ${resolvedEmotionArc}.`,
      ...shots.map(s => `[${s.startSec}s-${s.endSec}s ${s.role}] ${s.camera}. ${s.emotion}.`),
    ].join(' '),
    { productName, brand },
  );

  return {
    style: preset ? preset.id : style,
    styleLabel: preset ? preset.label : style,
    captionStyle: preset ? preset.captionStyle : 'glass-pill',
    brand: String(brand || '').trim(),
    productName: String(productName || '').trim(),
    aspect,
    durationSec: totalDuration,
    emotionArc: resolvedEmotionArc,
    safeZone,
    shots,
    captionCues,
    masterPrompt,
  };
}

function formatSrtTimestamp(sec) {
  const clamped = Math.max(0, Number(sec) || 0);
  const totalMs = Math.round(clamped * 1000);
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  const seconds = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function buildSrtSubtitles(captionCues = []) {
  if (!Array.isArray(captionCues) || captionCues.length === 0) return '';
  const blocks = [];
  let seq = 1;
  for (const cue of captionCues) {
    if (!cue) continue;
    const text = String(cue.text || '').trim();
    if (!text) continue;
    const startSec = Number(cue.startSec ?? 0);
    const endSec = Number(cue.endSec ?? startSec + 1);
    if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec <= startSec) continue;
    blocks.push(
      `${seq}\n${formatSrtTimestamp(startSec)} --> ${formatSrtTimestamp(endSec)}\n${text}`,
    );
    seq += 1;
  }
  return blocks.length ? `${blocks.join('\n\n')}\n` : '';
}

function resolveCaptionTheme(theme) {
  if (typeof theme === 'string' && THEME_PRESETS[theme]) {
    return THEME_PRESETS[theme];
  }
  if (theme && typeof theme === 'object') {
    return {
      accent: theme.accent || '#FACC15',
      ink: theme.ink || '#FFFFFF',
      fontDisplay: theme.fontDisplay || '"SF Pro Display", -apple-system, BlinkMacSystemFont, "Inter", "PingFang SC", "Helvetica Neue", sans-serif',
    };
  }
  return {
    accent: '#FACC15',
    ink: '#FFFFFF',
    fontDisplay: '"SF Pro Display", -apple-system, BlinkMacSystemFont, "Inter", "PingFang SC", "Helvetica Neue", sans-serif',
  };
}

function formatCueHtml(text, emphasis) {
  const lines = wrapCaptionLines(text, { maxLines: 2, maxUnitsPerLine: 26 });
  const em = String(emphasis || '').trim();
  const re = em ? new RegExp(`(${escapeRegExp(em)})`, 'gi') : null;

  return lines
    .map(line => {
      if (!re) return `<span class="caption-line">${escapeHtml(line)}</span>`;
      const parts = line.split(re);
      const rendered = parts
        .map((part, idx) =>
          idx % 2 === 1
            ? `<mark class="caption-emphasis">${escapeHtml(part)}</mark>`
            : escapeHtml(part),
        )
        .join('');
      return `<span class="caption-line">${rendered}</span>`;
    })
    .join('');
}

export function renderCaptionOverlayHtml(
  cue,
  { width = 1080, height = 1920, theme = null, style = 'glass-pill' } = {},
) {
  const cueObj = typeof cue === 'string' ? { text: cue, emphasis: null } : (cue || {});
  const text = String(cueObj.text || '').trim();
  const emphasis = cueObj.emphasis || null;
  const safe = computeSafeZoneBox({ width, height });
  const resolvedTheme = resolveCaptionTheme(theme);
  const accent = resolvedTheme.accent || '#FACC15';
  const fontStack = resolvedTheme.fontDisplay || '"SF Pro Display", -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const fontSizePx = Math.round(Math.max(30, Math.min(62, safe.width * 0.052)));
  const variant = ['glass-pill', 'cinema-stroke', 'editorial-card'].includes(style)
    ? style
    : 'glass-pill';

  const variantCss =
    variant === 'cinema-stroke'
      ? `
      .caption-box {
        background: transparent;
        padding: 12px 18px;
        text-shadow:
          0 3px 16px rgba(0, 0, 0, 0.92),
          0 1px 4px rgba(0, 0, 0, 0.96),
          -2px -2px 0 rgba(10, 10, 12, 0.88),
          2px -2px 0 rgba(10, 10, 12, 0.88),
          -2px 2px 0 rgba(10, 10, 12, 0.88),
          2px 2px 0 rgba(10, 10, 12, 0.88);
      }
      .caption-emphasis {
        background: transparent;
        color: ${accent};
        padding: 0 2px;
      }`
      : variant === 'editorial-card'
        ? `
      .caption-box {
        background: rgba(14, 15, 18, 0.82);
        border: 1.5px solid rgba(255, 255, 255, 0.22);
        border-radius: 22px;
        padding: 20px 30px;
        box-shadow: 0 18px 42px rgba(0, 0, 0, 0.42);
      }
      .caption-emphasis {
        background: ${accent};
        color: #0B0C0E;
        border-radius: 10px;
        padding: 2px 10px;
      }`
        : `
      .caption-box {
        background: rgba(12, 13, 18, 0.72);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        border: 1.5px solid rgba(255, 255, 255, 0.18);
        border-radius: 28px;
        padding: 20px 32px;
        box-shadow: 0 16px 40px rgba(0, 0, 0, 0.36);
      }
      .caption-emphasis {
        background: ${accent};
        color: #0B0C0E;
        border-radius: 10px;
        padding: 1px 10px;
      }`;

  const bodyContent = formatCueHtml(text, emphasis);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=${safe.width}, initial-scale=1" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: ${safe.width}px;
      height: ${safe.height}px;
      overflow: hidden;
      background: transparent !important;
      font-family: ${fontStack};
      -webkit-font-smoothing: antialiased;
    }
    .tiktok-safe-zone {
      position: fixed;
      inset: 0;
      padding-top: ${safe.top}px;
      padding-bottom: ${safe.bottom}px;
      padding-right: ${safe.right}px;
      padding-left: ${safe.left}px;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      align-items: flex-start;
      pointer-events: none;
    }
    .caption-box {
      max-width: ${safe.safeWidth}px;
      color: #FFFFFF;
      font-size: ${fontSizePx}px;
      font-weight: 800;
      line-height: 1.24;
      letter-spacing: -0.015em;
      text-align: left;
      overflow: hidden;
    }
    .caption-line {
      display: block;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .caption-emphasis {
      font-weight: 900;
      display: inline-block;
      line-height: 1.15;
    }
    ${variantCss}
  </style>
</head>
<body>
  <div
    class="tiktok-safe-zone"
    data-caption-style="${variant}"
    data-safe-top="${safe.top}"
    data-safe-bottom="${safe.bottom}"
    data-safe-right="${safe.right}"
    data-safe-left="${safe.left}"
  >
    <div class="caption-box" role="note">${bodyContent}</div>
  </div>
</body>
</html>
`;
}
