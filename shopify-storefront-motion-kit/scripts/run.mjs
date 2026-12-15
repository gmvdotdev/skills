#!/usr/bin/env node
// Shopify Storefront Motion Kit & 0-CLS / Accessibility Auditor
// 100% offline, zero external dependencies, Node.js >= 20 ESM.
// Exact BigInt integer-cent threshold math, prototype-safe config loading,
// 4 GPU-composited Shopify OS 2.0 motion modules, static CSS/JS auditor, and studio preview.

import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const MAX_INPUT_BYTES = 2 * 1024 * 1024;
const MAX_AUDIT_CSS_BYTES = 2 * 1024 * 1024;
const MAX_JS_BUDGET_BYTES = 3072;
const MAX_CSS_BUDGET_BYTES = 12288;
const MICRO_DURATION_GUARDRAIL_MS = 450;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const ASPECT_RATIO_RE = /^\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?$/;
const SAFE_SELECTOR_RE = /^[\[\]A-Za-z0-9_.:=#-]+$/;
const REDUCED_MOTION_STRATEGIES = new Set([
  'disable-transforms-keep-opacity',
  'disable-all-motion',
  'instant-state-swap',
]);

// Layout-thrashing CSS properties that trigger Reflow / Cumulative Layout Shift when animated.
const LAYOUT_THRASHING_PROPS = new Set([
  'all',
  'width',
  'min-width',
  'max-width',
  'height',
  'min-height',
  'max-height',
  'top',
  'right',
  'bottom',
  'left',
  'inset',
  'inset-block',
  'inset-inline',
  'margin',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'font-size',
  'line-height',
  'letter-spacing',
  'border-width',
  'border-top-width',
  'border-right-width',
  'border-bottom-width',
  'border-left-width',
  'gap',
  'row-gap',
  'column-gap',
  'flex-basis',
  'grid-template-columns',
  'grid-template-rows',
]);

const USAGE = `Usage: node scripts/run.mjs --input <config.json> [--out ./out] [--audit-css <extra.css>] [--help]

Options:
  --input <config.json>      Path to storefront motion JSON config (required)
  --out <dir>                Fresh output directory (default: ./out)
  --audit-css <extra.css>    Optional external theme CSS file to audit alongside generated CSS (repeatable)
  --help                     Show this help message
`;

// ============================================================================
// Prototype-Safe Helpers & Argument Parsing
// ============================================================================

function createSafeMap(entries = []) {
  const map = Object.create(null);
  for (const [k, v] of entries) {
    if (!FORBIDDEN_KEYS.has(k)) map[k] = v;
  }
  return map;
}

function assertNoForbiddenKeys(value, path = 'root') {
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoForbiddenKeys(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new Error(`Disallowed prototype key "${key}" at ${path}`);
    }
    assertNoForbiddenKeys(value[key], `${path}.${key}`);
  }
}

function parseJsonSafe(rawText, label) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (error) {
    throw new Error(`Invalid JSON in ${label}: ${error.message}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${label} must contain a top-level JSON object`);
  }
  assertNoForbiddenKeys(parsed, label);
  return parsed;
}

function parseArgs(argv) {
  const opts = {
    input: '',
    out: './out',
    auditCss: [],
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      opts.help = true;
      continue;
    }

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
      if (val === undefined || val.startsWith('--')) {
        throw new Error(`Missing value for ${flag}`);
      }
      return val;
    };

    switch (flag) {
      case '--input':
        opts.input = next();
        break;
      case '--out':
        opts.out = next();
        break;
      case '--audit-css':
        opts.auditCss.push(next());
        break;
      default:
        throw new Error(`Unknown argument: ${token}\n${USAGE}`);
    }
  }

  if (!opts.help && !opts.input) {
    throw new Error(USAGE.trim());
  }
  return opts;
}

// ============================================================================
// Exact BigInt Integer-Cent Monetary Math & Validators
// ============================================================================

function parseMoneyToCents(raw, fieldName) {
  if (typeof raw !== 'number' && typeof raw !== 'string') {
    throw new Error(`Invalid monetary value for ${fieldName}`);
  }
  const cleaned = String(raw).trim().replace(/,/g, '');
  const match = cleaned.match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) {
    throw new Error(`Invalid non-negative monetary amount for ${fieldName}: "${raw}"`);
  }
  const whole = BigInt(match[1]);
  const fracRaw = match[2] ?? '';
  if (fracRaw.length <= 2) {
    return whole * 100n + BigInt(fracRaw.padEnd(2, '0'));
  }
  const firstTwo = BigInt(fracRaw.slice(0, 2));
  const roundUp = Number(fracRaw[2]) >= 5 ? 1n : 0n;
  return whole * 100n + firstTwo + roundUp;
}

function centsToNumber(centsBig, fieldName) {
  if (centsBig < 0n || centsBig > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`Monetary value out of safe integer range for ${fieldName}`);
  }
  return Number(centsBig);
}

function formatMoney(centsInt, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(centsInt / 100);
}

function requireNonEmptyString(value, fieldName, maxLen = 180) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLen) {
    throw new Error(`Expected non-empty string (<= ${maxLen} chars) for ${fieldName}`);
  }
  return value.trim();
}

function requireHexColor(value, fieldName) {
  if (typeof value !== 'string' || !HEX_COLOR_RE.test(value.trim())) {
    throw new Error(`Invalid hex color for ${fieldName}: "${value}"`);
  }
  return value.trim();
}

function requireBoundedNumber(value, fieldName, { min, max, integer = false }) {
  const num = Number(value);
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw new Error(`Invalid number for ${fieldName}`);
  }
  if (!Number.isFinite(num) || num < min || num > max || (integer && !Number.isInteger(num))) {
    throw new Error(`Value for ${fieldName} must be ${integer ? 'an integer' : 'a number'} between ${min} and ${max}`);
  }
  return num;
}

function normalizeConfig(raw) {
  const brand = requireNonEmptyString(raw.brand, 'brand', 80);
  const storeDomain = raw.storeDomain ? requireNonEmptyString(raw.storeDomain, 'storeDomain', 120) : '';
  const market = requireNonEmptyString(raw.market, 'market', 80);

  const currency = typeof raw.currency === 'string' ? raw.currency.trim().toUpperCase() : '';
  if (!/^[A-Z]{3}$/.test(currency) || !Intl.supportedValuesOf('currency').includes(currency)) {
    throw new Error(`Invalid ISO-4217 currency code: "${raw.currency}"`);
  }

  const countryCode = typeof raw.countryCode === 'string' ? raw.countryCode.trim().toUpperCase() : '';
  if (!/^[A-Z]{2}$/.test(countryCode)) {
    throw new Error(`countryCode must be a 2-letter ISO code, got "${raw.countryCode}"`);
  }

  const themeRaw = raw.theme ?? {};
  if (typeof themeRaw !== 'object' || Array.isArray(themeRaw)) {
    throw new Error('theme must be an object');
  }
  const theme = {
    accentColor: requireHexColor(themeRaw.accentColor ?? '#1E4D3B', 'theme.accentColor'),
    accentSoftColor: requireHexColor(themeRaw.accentSoftColor ?? '#EBF3EF', 'theme.accentSoftColor'),
    surfaceColor: requireHexColor(themeRaw.surfaceColor ?? '#FFFFFF', 'theme.surfaceColor'),
    canvasColor: requireHexColor(themeRaw.canvasColor ?? '#F7F6F2', 'theme.canvasColor'),
    inkColor: requireHexColor(themeRaw.inkColor ?? '#18211D', 'theme.inkColor'),
    mutedColor: requireHexColor(themeRaw.mutedColor ?? '#5A6660', 'theme.mutedColor'),
    borderColor: requireHexColor(themeRaw.borderColor ?? '#E2E0D8', 'theme.borderColor'),
    borderRadiusPx: requireBoundedNumber(themeRaw.borderRadiusPx ?? 14, 'theme.borderRadiusPx', { min: 0, max: 32, integer: true }),
  };

  const policyRaw = raw.motionPolicy ?? {};
  const reducedMotionStrategy = typeof policyRaw.reducedMotionStrategy === 'string'
    ? policyRaw.reducedMotionStrategy.trim()
    : 'disable-transforms-keep-opacity';
  if (!REDUCED_MOTION_STRATEGIES.has(reducedMotionStrategy)) {
    throw new Error(`Unsupported motionPolicy.reducedMotionStrategy: "${reducedMotionStrategy}"`);
  }
  const cardAspectRatio = typeof policyRaw.cardAspectRatio === 'string' ? policyRaw.cardAspectRatio.trim() : '4 / 5';
  if (!ASPECT_RATIO_RE.test(cardAspectRatio)) {
    throw new Error(`Invalid motionPolicy.cardAspectRatio: "${cardAspectRatio}"`);
  }
  const motionPolicy = {
    reducedMotionStrategy,
    maxMicroDurationMs: requireBoundedNumber(policyRaw.maxMicroDurationMs ?? 320, 'motionPolicy.maxMicroDurationMs', { min: 80, max: 450, integer: true }),
    cardAspectRatio,
    enableTouchTilt: Boolean(policyRaw.enableTouchTilt === true),
    marqueeSpeedSec: requireBoundedNumber(policyRaw.marqueeSpeedSec ?? 26, 'motionPolicy.marqueeSpeedSec', { min: 6, max: 120 }),
    revealStaggerMs: requireBoundedNumber(policyRaw.revealStaggerMs ?? 70, 'motionPolicy.revealStaggerMs', { min: 0, max: 250, integer: true }),
  };

  const modsRaw = raw.modules ?? {};
  if (typeof modsRaw !== 'object' || Array.isArray(modsRaw)) {
    throw new Error('modules must be an object');
  }

  const atcRaw = modsRaw.atcPulse ?? {};
  const atcSelector = requireNonEmptyString(atcRaw.selector ?? '[data-gmv-motion-atc]', 'modules.atcPulse.selector', 80);
  if (!SAFE_SELECTOR_RE.test(atcSelector)) {
    throw new Error(`Unsafe CSS selector for modules.atcPulse.selector: "${atcSelector}"`);
  }

  const shipRaw = modsRaw.shippingMilestone ?? {};
  const thresholdBig = parseMoneyToCents(shipRaw.threshold ?? 75, 'modules.shippingMilestone.threshold');
  if (thresholdBig <= 0n) {
    throw new Error('modules.shippingMilestone.threshold must be greater than 0');
  }
  const activeCartBig = parseMoneyToCents(shipRaw.activeCartSubtotal ?? 0, 'modules.shippingMilestone.activeCartSubtotal');

  const cardRaw = modsRaw.productCardTilt ?? {};
  const cardModuleAspect = typeof cardRaw.aspectRatio === 'string' ? cardRaw.aspectRatio.trim() : motionPolicy.cardAspectRatio;
  if (!ASPECT_RATIO_RE.test(cardModuleAspect)) {
    throw new Error(`Invalid modules.productCardTilt.aspectRatio: "${cardModuleAspect}"`);
  }

  const marqueeRaw = modsRaw.trustMarqueeReveal ?? {};

  const modules = {
    atcPulse: {
      enabled: atcRaw.enabled !== false,
      selector: atcSelector,
      ctaLabel: requireNonEmptyString(atcRaw.ctaLabel ?? 'Add to bag', 'modules.atcPulse.ctaLabel', 48),
      stickyCueLabel: requireNonEmptyString(atcRaw.stickyCueLabel ?? 'Ready to ship · Free returns', 'modules.atcPulse.stickyCueLabel', 96),
      durationMs: requireBoundedNumber(atcRaw.durationMs ?? 260, 'modules.atcPulse.durationMs', { min: 60, max: 1000, integer: true }),
    },
    shippingMilestone: {
      enabled: shipRaw.enabled !== false,
      thresholdCentsBig: thresholdBig,
      thresholdCents: centsToNumber(thresholdBig, 'thresholdCents'),
      activeCartCentsBig: activeCartBig,
      activeCartCents: centsToNumber(activeCartBig, 'activeCartCents'),
      unlockHeadline: requireNonEmptyString(shipRaw.unlockHeadline ?? 'Free Shipping Unlocked', 'modules.shippingMilestone.unlockHeadline', 96),
      progressTemplate: requireNonEmptyString(shipRaw.progressTemplate ?? 'Add {{remaining}} for Free Shipping', 'modules.shippingMilestone.progressTemplate', 120),
      durationMs: requireBoundedNumber(shipRaw.durationMs ?? 320, 'modules.shippingMilestone.durationMs', { min: 60, max: 1000, integer: true }),
    },
    productCardTilt: {
      enabled: cardRaw.enabled !== false,
      aspectRatio: cardModuleAspect,
      maxTiltDeg: requireBoundedNumber(cardRaw.maxTiltDeg ?? 5, 'modules.productCardTilt.maxTiltDeg', { min: 1, max: 14 }),
      hoverScale: requireBoundedNumber(cardRaw.hoverScale ?? 1.03, 'modules.productCardTilt.hoverScale', { min: 1, max: 1.12 }),
      durationMs: requireBoundedNumber(cardRaw.durationMs ?? 280, 'modules.productCardTilt.durationMs', { min: 60, max: 1000, integer: true }),
    },
    trustMarqueeReveal: {
      enabled: marqueeRaw.enabled !== false,
      speedSec: requireBoundedNumber(marqueeRaw.speedSec ?? motionPolicy.marqueeSpeedSec, 'modules.trustMarqueeReveal.speedSec', { min: 6, max: 120 }),
      pauseOnHover: marqueeRaw.pauseOnHover !== false,
      pauseOnFocusWithin: marqueeRaw.pauseOnFocusWithin !== false,
      revealDistancePx: requireBoundedNumber(marqueeRaw.revealDistancePx ?? 18, 'modules.trustMarqueeReveal.revealDistancePx', { min: 0, max: 48, integer: true }),
      durationMs: requireBoundedNumber(marqueeRaw.durationMs ?? 360, 'modules.trustMarqueeReveal.durationMs', { min: 60, max: 1000, integer: true }),
    },
  };

  if (!Array.isArray(raw.featuredProducts) || raw.featuredProducts.length < 1 || raw.featuredProducts.length > 12) {
    throw new Error('featuredProducts must contain 1 to 12 product objects');
  }
  const featuredProducts = raw.featuredProducts.map((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`featuredProducts[${idx}] must be an object`);
    }
    const priceBig = parseMoneyToCents(item.price, `featuredProducts[${idx}].price`);
    const compareBig = item.compareAtPrice !== null && item.compareAtPrice !== undefined
      ? parseMoneyToCents(item.compareAtPrice, `featuredProducts[${idx}].compareAtPrice`)
      : null;
    const ratio = typeof item.aspectRatio === 'string' ? item.aspectRatio.trim() : modules.productCardTilt.aspectRatio;
    if (!ASPECT_RATIO_RE.test(ratio)) {
      throw new Error(`Invalid featuredProducts[${idx}].aspectRatio: "${ratio}"`);
    }
    const palette = Array.isArray(item.palette) && item.palette.length >= 3
      ? item.palette.slice(0, 3).map((c, ci) => requireHexColor(c, `featuredProducts[${idx}].palette[${ci}]`))
      : [theme.accentSoftColor, theme.inkColor, theme.accentColor];
    return {
      sku: requireNonEmptyString(item.sku, `featuredProducts[${idx}].sku`, 40),
      title: requireNonEmptyString(item.title, `featuredProducts[${idx}].title`, 80),
      subtitle: requireNonEmptyString(item.subtitle ?? '', `featuredProducts[${idx}].subtitle`, 100),
      priceCents: centsToNumber(priceBig, `featuredProducts[${idx}].priceCents`),
      compareAtCents: compareBig !== null ? centsToNumber(compareBig, `featuredProducts[${idx}].compareAtCents`) : null,
      badge: item.badge ? requireNonEmptyString(item.badge, `featuredProducts[${idx}].badge`, 32) : '',
      aspectRatio: ratio,
      primaryFinish: requireNonEmptyString(item.primaryFinish ?? 'Primary view', `featuredProducts[${idx}].primaryFinish`, 48),
      hoverFinish: requireNonEmptyString(item.hoverFinish ?? 'Detail view', `featuredProducts[${idx}].hoverFinish`, 48),
      palette,
      art: typeof item.art === 'string' ? item.art.trim().toLowerCase() : 'dripper',
    };
  });

  if (!Array.isArray(raw.trustBadges) || raw.trustBadges.length < 1 || raw.trustBadges.length > 12) {
    throw new Error('trustBadges must contain 1 to 12 badge objects');
  }
  const trustBadges = raw.trustBadges.map((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`trustBadges[${idx}] must be an object`);
    }
    return {
      icon: typeof item.icon === 'string' ? item.icon.trim().toLowerCase() : 'shield',
      label: requireNonEmptyString(item.label, `trustBadges[${idx}].label`, 80),
      detail: requireNonEmptyString(item.detail ?? '', `trustBadges[${idx}].detail`, 100),
    };
  });

  if (!Array.isArray(raw.shippingScenarios) || raw.shippingScenarios.length < 1 || raw.shippingScenarios.length > 500) {
    throw new Error('shippingScenarios must contain 1 to 500 scenario objects');
  }
  const shippingScenarios = raw.shippingScenarios.map((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`shippingScenarios[${idx}] must be an object`);
    }
    const subtotalBig = parseMoneyToCents(item.cartSubtotal, `shippingScenarios[${idx}].cartSubtotal`);
    return {
      id: requireNonEmptyString(item.id ?? `scenario-${idx + 1}`, `shippingScenarios[${idx}].id`, 48),
      label: requireNonEmptyString(item.label ?? `Scenario ${idx + 1}`, `shippingScenarios[${idx}].label`, 80),
      market: requireNonEmptyString(item.market ?? market, `shippingScenarios[${idx}].market`, 80),
      subtotalCentsBig: subtotalBig,
      subtotalCents: centsToNumber(subtotalBig, `shippingScenarios[${idx}].subtotalCents`),
      featured: Boolean(item.featured === true),
    };
  });

  return {
    brand,
    storeDomain,
    currency,
    countryCode,
    market,
    theme,
    motionPolicy,
    modules,
    featuredProducts,
    trustBadges,
    shippingScenarios,
  };
}

function evaluateShippingMilestone(subtotalBig, thresholdBig, eligibleMarket = true) {
  const subtotalCents = centsToNumber(subtotalBig, 'subtotalCents');
  if (!eligibleMarket) {
    return {
      subtotalCents,
      remainingCents: null,
      progressPct: null,
      scaleX: null,
      status: 'outside-market',
      eligible: false,
    };
  }
  const eligible = subtotalBig >= thresholdBig;
  const remainingBig = eligible ? 0n : thresholdBig - subtotalBig;
  // Exact BigInt basis points (0..10000) rounded half-up to 2 decimal percent / 4 decimal scaleX
  const bpsBig = eligible
    ? 10000n
    : (subtotalBig * 10000n + thresholdBig / 2n) / thresholdBig;
  const bps = Number(bpsBig);
  const progressPct = Number((bps / 100).toFixed(2));
  const scaleX = Number((bps / 10000).toFixed(4));
  let status = 'in-progress';
  if (eligible) status = 'unlocked';
  else if (subtotalBig === 0n) status = 'empty';
  else if (bpsBig >= 7500n) status = 'almost-there';

  return {
    subtotalCents,
    remainingCents: centsToNumber(remainingBig, 'remainingCents'),
    progressPct,
    scaleX,
    status,
    eligible,
  };
}

// ============================================================================
// Shopify OS 2.0 Liquid, Scoped CSS & <3KB Progressive Enhancement JS Builder
// ============================================================================

function buildKitCss(config) {
  const { theme, motionPolicy, modules } = config;
  const atcMs = modules.atcPulse.durationMs;
  const shipMs = modules.shippingMilestone.durationMs;
  const cardMs = modules.productCardTilt.durationMs;
  const revealMs = modules.trustMarqueeReveal.durationMs;
  const marqueeSpeed = modules.trustMarqueeReveal.speedSec;
  const hoverScale = modules.productCardTilt.hoverScale;
  const revealDist = modules.trustMarqueeReveal.revealDistancePx;

  const lines = [
    `.gmv-motion-kit {`,
    `  --gmv-accent: ${theme.accentColor};`,
    `  --gmv-accent-soft: ${theme.accentSoftColor};`,
    `  --gmv-surface: ${theme.surfaceColor};`,
    `  --gmv-canvas: ${theme.canvasColor};`,
    `  --gmv-ink: ${theme.inkColor};`,
    `  --gmv-muted: ${theme.mutedColor};`,
    `  --gmv-border: ${theme.borderColor};`,
    `  --gmv-radius: ${theme.borderRadiusPx}px;`,
    `  --gmv-aspect: ${modules.productCardTilt.aspectRatio};`,
    `  --gmv-marquee-speed: ${marqueeSpeed}s;`,
    `  color: var(--gmv-ink);`,
    `  contain: layout style;`,
    `}`,
  ];

  if (modules.atcPulse.enabled) {
    lines.push(
      `/* Module 1: Tactile Add-to-Cart Pulse & Sticky Visibility Cue */`,
      `.gmv-motion-atc-btn,`,
      `${modules.atcPulse.selector} {`,
      `  position: relative;`,
      `  isolation: isolate;`,
      `  transform: translate3d(0, 0, 0) scale(1);`,
      `  transition: transform ${atcMs}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${atcMs}ms ease;`,
      `}`,
      `.gmv-motion-atc-btn::after,`,
      `${modules.atcPulse.selector}::after {`,
      `  content: "";`,
      `  position: absolute;`,
      `  inset: -4px;`,
      `  border-radius: inherit;`,
      `  box-shadow: 0 0 0 3px var(--gmv-accent-soft), 0 10px 24px -10px var(--gmv-accent);`,
      `  opacity: 0;`,
      `  pointer-events: none;`,
      `  transform: scale(0.96);`,
      `  transition: transform ${atcMs}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${atcMs}ms ease;`,
      `}`,
      `.gmv-motion-atc-btn:hover,`,
      `${modules.atcPulse.selector}:hover {`,
      `  transform: translate3d(0, -1px, 0) scale(1.01);`,
      `}`,
      `.gmv-motion-atc-btn:active,`,
      `${modules.atcPulse.selector}:active {`,
      `  transform: translate3d(0, 0, 0) scale(0.985);`,
      `}`,
      `.gmv-motion-atc-btn.is-pulsing::after,`,
      `${modules.atcPulse.selector}.is-pulsing::after {`,
      `  opacity: 1;`,
      `  transform: scale(1.03);`,
      `}`,
      `@keyframes gmv-motion-atc-ripple {`,
      `  0% { opacity: 0.75; transform: scale(0.96); }`,
      `  100% { opacity: 0; transform: scale(1.08); }`,
      `}`,
      `.gmv-motion-atc-btn.is-pulsing::after,`,
      `${modules.atcPulse.selector}.is-pulsing::after {`,
      `  animation: gmv-motion-atc-ripple ${atcMs}ms cubic-bezier(0.22, 1, 0.36, 1) 1;`,
      `}`,
      `.gmv-motion-sticky-cue {`,
      `  display: flex;`,
      `  align-items: center;`,
      `  justify-content: space-between;`,
      `  gap: 12px;`,
      `  padding: 10px 14px;`,
      `  border-radius: var(--gmv-radius);`,
      `  border: 1px solid var(--gmv-border);`,
      `  background: var(--gmv-surface);`,
      `  opacity: 0;`,
      `  transform: translate3d(0, 12px, 0);`,
      `  transition: transform ${atcMs}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${atcMs}ms ease;`,
      `}`,
      `.gmv-motion-sticky-cue.is-visible {`,
      `  opacity: 1;`,
      `  transform: translate3d(0, 0, 0);`,
      `}`,
    );
  }

  if (modules.shippingMilestone.enabled) {
    lines.push(
      `/* Module 2: GPU-Composited Free-Shipping Milestone Progress Bar (0-CLS scaleX) */`,
      `.gmv-motion-meter {`,
      `  display: grid;`,
      `  gap: 8px;`,
      `}`,
      `.gmv-motion-meter-track {`,
      `  position: relative;`,
      `  width: 100%;`,
      `  height: 8px;`,
      `  border-radius: 999px;`,
      `  background: var(--gmv-accent-soft);`,
      `  overflow: hidden;`,
      `  contain: strict;`,
      `}`,
      `.gmv-motion-meter-fill {`,
      `  position: absolute;`,
      `  inset: 0;`,
      `  border-radius: inherit;`,
      `  background: var(--gmv-accent);`,
      `  transform-origin: left center;`,
      `  transform: scaleX(var(--gmv-progress-scale, 0));`,
      `  transition: transform ${shipMs}ms cubic-bezier(0.22, 1, 0.36, 1);`,
      `}`,
    );
  }

  if (modules.productCardTilt.enabled) {
    lines.push(
      `/* Module 3: Aspect-Locked 3D Tilt & Hover Media Swap Product Card */`,
      `.gmv-motion-card {`,
      `  position: relative;`,
      `  border-radius: var(--gmv-radius);`,
      `  border: 1px solid var(--gmv-border);`,
      `  background: var(--gmv-surface);`,
      `  transform: translate3d(0, 0, 0);`,
      `  transition: transform ${cardMs}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${cardMs}ms ease;`,
      `}`,
      `.gmv-motion-card-media {`,
      `  position: relative;`,
      `  aspect-ratio: var(--gmv-aspect, 4 / 5);`,
      `  border-radius: calc(var(--gmv-radius) - 4px);`,
      `  overflow: hidden;`,
      `  contain: layout paint;`,
      `}`,
      `.gmv-motion-card-media-primary,`,
      `.gmv-motion-card-media-alt {`,
      `  position: absolute;`,
      `  inset: 0;`,
      `  width: 100%;`,
      `  height: 100%;`,
      `  transition: transform ${cardMs}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${cardMs}ms ease;`,
      `}`,
      `.gmv-motion-card-media-primary {`,
      `  opacity: 1;`,
      `  transform: scale(1);`,
      `}`,
      `.gmv-motion-card-media-alt {`,
      `  opacity: 0;`,
      `  transform: scale(1);`,
      `}`,
      `@media (hover: hover) and (pointer: fine) {`,
      `  .gmv-motion-card:hover {`,
      `    transform: perspective(900px) rotateX(var(--gmv-tilt-x, 0deg)) rotateY(var(--gmv-tilt-y, 0deg)) translate3d(0, -2px, 0);`,
      `  }`,
      `  .gmv-motion-card:hover .gmv-motion-card-media-primary {`,
      `    opacity: 0;`,
      `    transform: scale(${hoverScale});`,
      `  }`,
      `  .gmv-motion-card:hover .gmv-motion-card-media-alt {`,
      `    opacity: 1;`,
      `    transform: scale(${hoverScale});`,
      `  }`,
      `}`,
      `@media (hover: none) {`,
      `  .gmv-motion-card {`,
      `    transform: none;`,
      `  }`,
      `}`,
    );
  }

  if (modules.trustMarqueeReveal.enabled) {
    lines.push(
      `/* Module 4: Hardware-Composited Trust Marquee & Scroll Reveal */`,
      `.gmv-motion-marquee {`,
      `  position: relative;`,
      `  overflow: hidden;`,
      `  max-width: 100%;`,
      `  contain: layout style;`,
      `}`,
      `@keyframes gmv-motion-marquee-scroll {`,
      `  from { transform: translate3d(0, 0, 0); }`,
      `  to { transform: translate3d(-50%, 0, 0); }`,
      `}`,
      `.gmv-motion-marquee-track {`,
      `  display: flex;`,
      `  width: max-content;`,
      `  gap: 12px;`,
      `  animation: gmv-motion-marquee-scroll var(--gmv-marquee-speed, ${marqueeSpeed}s) linear infinite;`,
      `}`,
    );
    if (modules.trustMarqueeReveal.pauseOnHover || modules.trustMarqueeReveal.pauseOnFocusWithin) {
      const pauseSelectors = [];
      if (modules.trustMarqueeReveal.pauseOnHover) {
        pauseSelectors.push(`.gmv-motion-marquee:hover .gmv-motion-marquee-track`);
      }
      if (modules.trustMarqueeReveal.pauseOnFocusWithin) {
        pauseSelectors.push(`.gmv-motion-marquee:focus-within .gmv-motion-marquee-track`);
      }
      lines.push(
        `${pauseSelectors.join(',\n')} {`,
        `  animation-play-state: paused;`,
        `}`,
      );
    }
    lines.push(
      `[data-gmv-motion-reveal] {`,
      `  opacity: 0;`,
      `  transform: translate3d(0, ${revealDist}px, 0);`,
      `  transition: transform ${revealMs}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${revealMs}ms ease;`,
      `}`,
      `[data-gmv-motion-reveal="visible"] {`,
      `  opacity: 1;`,
      `  transform: translate3d(0, 0, 0);`,
      `}`,
    );
  }

  // Mandatory accessibility reduced-motion fallback covering all animated selectors.
  lines.push(
    `/* Mandatory Accessibility Fallback (WCAG 2.3.3 Motion from Interactions) */`,
    `@media (prefers-reduced-motion: reduce) {`,
    `  .gmv-motion-marquee-track {`,
    `    animation: none;`,
    `    transform: none;`,
    `    flex-wrap: wrap;`,
    `    width: auto;`,
    `  }`,
    `  .gmv-motion-card,`,
    `  .gmv-motion-card:hover,`,
    `  .gmv-motion-card-media-primary,`,
    `  .gmv-motion-card-media-alt,`,
    `  .gmv-motion-atc-btn,`,
    `  .gmv-motion-atc-btn::after,`,
    `  .gmv-motion-sticky-cue,`,
    `  .gmv-motion-meter-fill,`,
    `  [data-gmv-motion-reveal] {`,
    `    animation: none;`,
    `    transform: none;`,
    `    transition-duration: 0.01ms;`,
    `  }`,
    `  [data-gmv-motion-reveal] {`,
    `    opacity: 1;`,
    `  }`,
    `  .gmv-motion-marquee-dup {`,
    `    display: none;`,
    `  }`,
    `}`,
  );

  void motionPolicy;
  return lines.join('\n');
}

function buildKitJs(config) {
  const maxTilt = config.modules.productCardTilt.maxTiltDeg;
  const pulseMs = config.modules.atcPulse.durationMs;
  const staggerMs = config.motionPolicy.revealStaggerMs;
  const atcSelector = config.modules.atcPulse.selector;

  return `(() => {
  const w = window;
  const d = document;
  const mq = q => Boolean(w.matchMedia && w.matchMedia(q).matches);
  const reduce = mq('(prefers-reduced-motion: reduce)');
  const fine = mq('(hover: hover) and (pointer: fine)');

  function mount(root) {
    const scope = root || d;

    scope.querySelectorAll(${JSON.stringify(atcSelector)}).forEach(btn => {
      if (btn.dataset.gmvBound) return;
      btn.dataset.gmvBound = '1';
      btn.addEventListener('click', () => {
        if (reduce) return;
        btn.classList.remove('is-pulsing');
        void btn.offsetWidth;
        btn.classList.add('is-pulsing');
        w.setTimeout(() => btn.classList.remove('is-pulsing'), ${pulseMs});
      });
    });

    const cue = scope.querySelector('[data-gmv-motion-sticky-cue]');
    const anchor = scope.querySelector('[data-gmv-motion-sticky-anchor]');
    if (cue && anchor && 'IntersectionObserver' in w) {
      new IntersectionObserver(entries => {
        entries.forEach(e => cue.classList.toggle('is-visible', !e.isIntersecting));
      }, { threshold: 0.1 }).observe(anchor);
    }

    if (!reduce && fine) {
      scope.querySelectorAll('[data-gmv-motion-card]').forEach(card => {
        if (card.dataset.gmvTiltBound) return;
        card.dataset.gmvTiltBound = '1';
        let raf = 0;
        card.addEventListener('pointermove', ev => {
          if (raf) return;
          raf = w.requestAnimationFrame(() => {
            raf = 0;
            const r = card.getBoundingClientRect();
            if (!r.width || !r.height) return;
            const px = (ev.clientX - r.left) / r.width - 0.5;
            const py = (ev.clientY - r.top) / r.height - 0.5;
            card.style.setProperty('--gmv-tilt-y', (px * ${maxTilt * 2}).toFixed(2) + 'deg');
            card.style.setProperty('--gmv-tilt-x', (-py * ${maxTilt * 2}).toFixed(2) + 'deg');
          });
        });
        card.addEventListener('pointerleave', () => {
          card.style.setProperty('--gmv-tilt-x', '0deg');
          card.style.setProperty('--gmv-tilt-y', '0deg');
        });
      });
    }

    const reveals = scope.querySelectorAll('[data-gmv-motion-reveal]');
    if (reveals.length) {
      if (reduce || !('IntersectionObserver' in w)) {
        reveals.forEach(el => el.setAttribute('data-gmv-motion-reveal', 'visible'));
      } else {
        const io = new IntersectionObserver(entries => {
          entries.forEach(e => {
            if (!e.isIntersecting) return;
            const idx = Number(e.target.getAttribute('data-gmv-stagger') || 0);
            e.target.style.transitionDelay = Math.min(idx * ${staggerMs}, 280) + 'ms';
            e.target.setAttribute('data-gmv-motion-reveal', 'visible');
            io.unobserve(e.target);
          });
        }, { threshold: 0.08 });
        reveals.forEach(el => io.observe(el));
      }
    }
  }

  mount(d);
  d.addEventListener('shopify:section:load', ev => mount(ev.target));
})();`;
}

function buildLiquidSection(config, kitCss, kitJs) {
  const { modules, theme, currency, countryCode, market, trustBadges } = config;
  const thresholdDollars = Number((modules.shippingMilestone.thresholdCents / 100).toFixed(2));

  const schema = {
    name: 'GMV Storefront Motion Kit',
    tag: 'section',
    class: 'gmv-motion-section',
    enabled_on: {
      templates: ['index', 'collection', 'product', 'cart'],
    },
    settings: [
      {
        type: 'color',
        id: 'accent_color',
        label: 'Brand accent color',
        default: theme.accentColor,
      },
      {
        type: 'checkbox',
        id: 'enable_atc_pulse',
        label: 'Enable tactile Add-to-Cart pulse & sticky cue',
        default: modules.atcPulse.enabled,
      },
      {
        type: 'text',
        id: 'sticky_cue_label',
        label: 'Sticky readiness cue message',
        default: modules.atcPulse.stickyCueLabel,
      },
      {
        type: 'checkbox',
        id: 'enable_shipping_milestone',
        label: 'Enable 0-CLS free-shipping milestone bar',
        default: modules.shippingMilestone.enabled,
      },
      {
        type: 'number',
        id: 'shipping_threshold',
        label: `Free shipping threshold (${currency})`,
        default: thresholdDollars,
      },
      {
        type: 'text',
        id: 'shipping_market_label',
        label: 'Eligible shipping market label',
        default: market,
      },
      {
        type: 'text',
        id: 'shipping_unlock_headline',
        label: 'Unlocked milestone headline',
        default: modules.shippingMilestone.unlockHeadline,
      },
      {
        type: 'checkbox',
        id: 'enable_card_tilt',
        label: 'Enable aspect-locked 3D tilt & hover swap cards',
        default: modules.productCardTilt.enabled,
      },
      {
        type: 'select',
        id: 'card_aspect_ratio',
        label: 'Product card media aspect ratio lock',
        default: modules.productCardTilt.aspectRatio,
        options: [
          { value: '4 / 5', label: '4:5 Portrait (Recommended)' },
          { value: '1 / 1', label: '1:1 Square' },
          { value: '3 / 4', label: '3:4 Editorial' },
        ],
      },
      {
        type: 'checkbox',
        id: 'enable_trust_marquee',
        label: 'Enable GPU trust marquee & scroll reveal',
        default: modules.trustMarqueeReveal.enabled,
      },
      {
        type: 'range',
        id: 'marquee_speed_sec',
        label: 'Trust marquee cycle duration (seconds)',
        min: 12,
        max: 60,
        step: 2,
        default: Math.min(60, Math.max(12, Math.round(modules.trustMarqueeReveal.speedSec / 2) * 2)),
      },
    ],
    blocks: [
      {
        type: 'trust_item',
        name: 'Trust promise',
        limit: 8,
        settings: [
          {
            type: 'text',
            id: 'label',
            label: 'Promise headline',
            default: 'Free shipping over threshold',
          },
          {
            type: 'text',
            id: 'detail',
            label: 'Supporting detail',
            default: 'Verified dispatch guarantee',
          },
        ],
      },
    ],
    presets: [
      {
        name: 'GMV Storefront Motion Kit',
        blocks: trustBadges.slice(0, 4).map(badge => ({
          type: 'trust_item',
          settings: {
            label: badge.label,
            detail: badge.detail,
          },
        })),
      },
    ],
  };

  const schemaJson = JSON.stringify(schema, null, 2)
    .replaceAll('{%', '\\u007b%')
    .replaceAll('{{', '\\u007b{');

  return `{% comment %}
  GMV Storefront Motion Kit — Generated for ${config.brand}
  100% read-only Shopify OS 2.0 visual enhancement section (zero cart API mutations).
  GPU-composited properties only (transform & opacity) with mandatory prefers-reduced-motion fallback.
{% endcomment %}

<div
  class="gmv-motion-kit"
  style="--gmv-accent: {{ section.settings.accent_color | default: '${theme.accentColor}' }}; --gmv-aspect: {{ section.settings.card_aspect_ratio | default: '${modules.productCardTilt.aspectRatio}' }}; --gmv-marquee-speed: {{ section.settings.marquee_speed_sec | default: ${modules.trustMarqueeReveal.speedSec} }}s;"
  data-gmv-motion-root="{{ section.id }}"
>
  {% if section.settings.enable_shipping_milestone and cart.currency.iso_code == '${currency}' and localization.country.iso_code == '${countryCode}' and section.settings.shipping_threshold > 0 %}
    {% assign gmv_threshold_cents = section.settings.shipping_threshold | times: 100 | round %}
    {% assign gmv_cart_cents = cart.total_price | default: 0 %}
    {% assign gmv_remaining_cents = gmv_threshold_cents | minus: gmv_cart_cents | at_least: 0 %}
    {% assign gmv_ratio = gmv_cart_cents | times: 1.0 | divided_by: gmv_threshold_cents | at_most: 1.0 | at_least: 0.0 %}
    {% assign gmv_pct = gmv_ratio | times: 100 | round %}
    <div class="gmv-motion-meter" data-gmv-motion-meter data-gmv-motion-reveal="pending" data-gmv-stagger="0">
      <div class="gmv-motion-meter-head">
        <p class="gmv-motion-meter-copy">
          {% if gmv_remaining_cents > 0 %}
            Add <strong>{{ gmv_remaining_cents | money }}</strong> for Free {{ section.settings.shipping_market_label | escape }} Shipping
          {% else %}
            <strong>{{ section.settings.shipping_unlock_headline | escape }}</strong>
          {% endif %}
        </p>
        <span class="gmv-motion-meter-pct">{{ gmv_pct }}%</span>
      </div>
      <div
        class="gmv-motion-meter-track"
        role="progressbar"
        aria-label="Free shipping milestone progress"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow="{{ gmv_pct }}"
      >
        <div class="gmv-motion-meter-fill" style="--gmv-progress-scale: {{ gmv_ratio }};"></div>
      </div>
    </div>
  {% endif %}

  {% if section.settings.enable_atc_pulse %}
    <div class="gmv-motion-atc-anchor" data-gmv-motion-sticky-anchor>
      <button type="button" class="gmv-motion-atc-btn" data-gmv-motion-atc aria-label="{{ section.settings.sticky_cue_label | escape }}">
        ${escapeHtml(modules.atcPulse.ctaLabel)}
      </button>
    </div>
    <div class="gmv-motion-sticky-cue" data-gmv-motion-sticky-cue role="status" aria-live="polite">
      <span>{{ section.settings.sticky_cue_label | escape }}</span>
      <span class="gmv-motion-cue-badge">0-CLS</span>
    </div>
  {% endif %}

  {% if section.settings.enable_card_tilt and collections.all.products.size > 0 %}
    <div class="gmv-motion-card-grid">
      {% for item in collections.all.products limit: 4 %}
        <article class="gmv-motion-card" data-gmv-motion-card data-gmv-motion-reveal="pending" data-gmv-stagger="{{ forloop.index }}">
          <a href="{{ item.url }}" class="gmv-motion-card-link">
            <div class="gmv-motion-card-media">
              {% if item.featured_media %}
                {{ item.featured_media | image_url: width: 720 | image_tag: class: 'gmv-motion-card-media-primary', loading: 'lazy', alt: item.featured_media.alt | default: item.title | escape }}
              {% endif %}
              {% if item.media.size > 1 %}
                {{ item.media[1] | image_url: width: 720 | image_tag: class: 'gmv-motion-card-media-alt', loading: 'lazy', alt: item.title | escape }}
              {% endif %}
            </div>
            <div class="gmv-motion-card-meta">
              <h3>{{ item.title | escape }}</h3>
              <span>{{ item.price | money }}</span>
            </div>
          </a>
        </article>
      {% endfor %}
    </div>
  {% endif %}

  {% if section.settings.enable_trust_marquee and section.blocks.size > 0 %}
    <div class="gmv-motion-marquee" data-gmv-motion-marquee aria-label="Storefront guarantees">
      <div class="gmv-motion-marquee-track">
        {% for block in section.blocks %}
          <span class="gmv-motion-marquee-item" tabindex="0" {{ block.shopify_attributes }}>
            <strong>{{ block.settings.label | escape }}</strong>
            {% if block.settings.detail != blank %} · {{ block.settings.detail | escape }}{% endif %}
          </span>
        {% endfor %}
        {% for block in section.blocks %}
          <span class="gmv-motion-marquee-item gmv-motion-marquee-dup" aria-hidden="true">
            <strong>{{ block.settings.label | escape }}</strong>
            {% if block.settings.detail != blank %} · {{ block.settings.detail | escape }}{% endif %}
          </span>
        {% endfor %}
      </div>
    </div>
  {% endif %}
</div>

{% stylesheet %}
${kitCss}
{% endstylesheet %}

{% javascript %}
${kitJs}
{% endjavascript %}

{% schema %}
${schemaJson}
{% endschema %}
`;
}

// ============================================================================
// Static 0-CLS & Motion Accessibility Auditor (Brace-Aware CSS Parser)
// ============================================================================

function stripCssCommentsPreserveLines(cssText) {
  return cssText.replace(/\/\*[\s\S]*?\*\//g, match => match.replace(/[^\n]/g, ' '));
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

function parseCssBlocks(cssText) {
  const clean = stripCssCommentsPreserveLines(cssText);
  const blocks = [];
  let cursor = 0;

  function parseRange(start, end, contextMedia = '') {
    let i = start;
    while (i < end) {
      while (i < end && /\s/.test(clean[i])) i++;
      if (i >= end) break;

      const headerStart = i;
      let braceIndex = -1;
      let semiIndex = -1;
      for (let j = i; j < end; j++) {
        if (clean[j] === '{') { braceIndex = j; break; }
        if (clean[j] === ';') { semiIndex = j; break; }
      }

      if (semiIndex !== -1 && (braceIndex === -1 || semiIndex < braceIndex)) {
        i = semiIndex + 1;
        continue;
      }
      if (braceIndex === -1) break;

      const header = clean.slice(headerStart, braceIndex).trim();
      let depth = 1;
      let j = braceIndex + 1;
      while (j < end && depth > 0) {
        if (clean[j] === '{') depth++;
        else if (clean[j] === '}') depth--;
        j++;
      }
      const bodyStart = braceIndex + 1;
      const bodyEnd = j - 1;
      const line = lineNumberAt(clean, headerStart);

      if (/^@(?:-\w+-)?keyframes\b/i.test(header)) {
        blocks.push({
          kind: 'keyframes',
          header,
          media: contextMedia,
          body: clean.slice(bodyStart, bodyEnd),
          bodyOffset: bodyStart,
          line,
        });
      } else if (/^@media\b/i.test(header)) {
        const nextMedia = contextMedia ? `${contextMedia} AND ${header}` : header;
        blocks.push({
          kind: 'media',
          header,
          media: nextMedia,
          body: clean.slice(bodyStart, bodyEnd),
          bodyOffset: bodyStart,
          line,
        });
        parseRange(bodyStart, bodyEnd, nextMedia);
      } else if (header.startsWith('@')) {
        parseRange(bodyStart, bodyEnd, contextMedia);
      } else {
        blocks.push({
          kind: 'rule',
          selector: header,
          media: contextMedia,
          body: clean.slice(bodyStart, bodyEnd),
          bodyOffset: bodyStart,
          line,
        });
      }

      i = j;
    }
  }

  parseRange(cursor, clean.length, '');
  return { clean, blocks };
}

function parseDeclarations(bodyText, baseOffset, fullClean) {
  const decls = [];
  let start = 0;
  let parenDepth = 0;
  for (let i = 0; i <= bodyText.length; i++) {
    const ch = i < bodyText.length ? bodyText[i] : ';';
    if (ch === '(') parenDepth++;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === ';' && parenDepth === 0) {
      const segment = bodyText.slice(start, i);
      const leadingWs = segment.length - segment.trimStart().length;
      const colon = segment.indexOf(':');
      if (colon > 0) {
        const prop = segment.slice(0, colon).trim().toLowerCase();
        const val = segment.slice(colon + 1).trim();
        if (prop && val) {
          decls.push({
            property: prop,
            value: val,
            line: lineNumberAt(fullClean, baseOffset + start + leadingWs),
          });
        }
      }
      start = i + 1;
    }
  }
  return decls;
}

function parseDurationMs(token) {
  const match = token.match(/^(\d+(?:\.\d+)?)(ms|s)$/i);
  if (!match) return null;
  const val = Number(match[1]);
  if (!Number.isFinite(val)) return null;
  return match[2].toLowerCase() === 's' ? Math.round(val * 1000) : Math.round(val);
}

function splitTopLevelCommas(value) {
  const parts = [];
  let start = 0;
  let depth = 0;
  for (let i = 0; i <= value.length; i++) {
    const ch = i < value.length ? value[i] : ',';
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      const part = value.slice(start, i).trim();
      if (part) parts.push(part);
      start = i + 1;
    }
  }
  return parts;
}

function auditSingleStylesheet(sourceName, cssText, { isGenerated = false, cardModuleEnabled = true } = {}) {
  const { clean, blocks } = parseCssBlocks(cssText);
  const violations = [];
  let layoutThrashingCount = 0;
  let maxMicroDurationMs = 0;
  let hasAnyMotion = false;
  let hasReducedMotionBlock = false;
  let reducedMotionNeutralizesMotion = false;
  let hasTouchHoverGuard = false;
  let hasCardAspectLock = false;
  let hasCardMediaRule = false;
  const animatedCardSelectors = [];

  for (const block of blocks) {
    if (block.kind === 'media') {
      if (/prefers-reduced-motion\s*:\s*reduce/i.test(block.header)) {
        hasReducedMotionBlock = true;
        if (/\b(?:animation|animation-duration|animation-name)\s*:/i.test(block.body)
            && /\b(?:transition|transition-duration|transform)\s*:/i.test(block.body)) {
          reducedMotionNeutralizesMotion = true;
        }
      }
      if (/hover\s*:\s*hover/i.test(block.header) || /hover\s*:\s*none/i.test(block.header)) {
        hasTouchHoverGuard = true;
      }
      continue;
    }

    if (block.kind === 'keyframes') {
      hasAnyMotion = true;
      // Extract nested frame declarations inside @keyframes { from { ... } to { ... } }
      const frameRe = /([^{}]+)\{([^{}]*)\}/g;
      let match;
      while ((match = frameRe.exec(block.body)) !== null) {
        const frameBody = match[2];
        const frameOffset = block.bodyOffset + match.index + match[1].length + 1;
        const decls = parseDeclarations(frameBody, frameOffset, clean);
        for (const decl of decls) {
          if (LAYOUT_THRASHING_PROPS.has(decl.property)) {
            layoutThrashingCount++;
            violations.push({
              code: 'layout-thrashing-keyframe',
              severity: 'high',
              source: sourceName,
              line: decl.line,
              selector: block.header,
              property: decl.property,
              detail: `Keyframe "${block.header}" animates layout-affecting property "${decl.property}", which causes layout reflow and CLS.`,
              fix: 'Animate only GPU-composited properties (transform and opacity).',
            });
          }
        }
      }
      continue;
    }

    if (block.kind === 'rule') {
      const inReducedMotion = /prefers-reduced-motion\s*:\s*reduce/i.test(block.media);
      const decls = parseDeclarations(block.body, block.bodyOffset, clean);

      const isCardMediaSel = /(?:card[-_]?media|product[-_]?media|card[-_]?image)/i.test(block.selector);
      if (isCardMediaSel) {
        hasCardMediaRule = true;
        const declaresAspect = decls.some(d => d.property === 'aspect-ratio');
        const declaresFixedDims = decls.some(d => d.property === 'width') && decls.some(d => d.property === 'height');
        if (declaresAspect || declaresFixedDims) {
          hasCardAspectLock = true;
        } else {
          animatedCardSelectors.push({ selector: block.selector, line: block.line });
        }
      }

      for (const decl of decls) {
        if (decl.property === 'transition' && !inReducedMotion && !/^none$/i.test(decl.value)) {
          hasAnyMotion = true;
          for (const clause of splitTopLevelCommas(decl.value)) {
            const tokens = clause.split(/\s+/).filter(Boolean);
            let explicitProp = 'all';
            for (const tok of tokens) {
              const ms = parseDurationMs(tok);
              if (ms !== null) {
                if (ms > maxMicroDurationMs) maxMicroDurationMs = ms;
                if (ms > MICRO_DURATION_GUARDRAIL_MS) {
                  violations.push({
                    code: 'excessive-micro-duration',
                    severity: 'medium',
                    source: sourceName,
                    line: decl.line,
                    selector: block.selector,
                    property: decl.property,
                    detail: `Transition duration ${ms}ms exceeds the ${MICRO_DURATION_GUARDRAIL_MS}ms micro-interaction responsiveness guardrail.`,
                    fix: `Shorten transition duration to <= ${MICRO_DURATION_GUARDRAIL_MS}ms (recommended 180–360ms).`,
                  });
                }
                continue;
              }
              if (/^(?:ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end|cubic-bezier|steps)/i.test(tok)) {
                continue;
              }
              if (/^[a-z-]+$/i.test(tok)) {
                explicitProp = tok.toLowerCase();
              }
            }
            if (LAYOUT_THRASHING_PROPS.has(explicitProp)) {
              layoutThrashingCount++;
              violations.push({
                code: 'layout-thrashing-transition',
                severity: 'high',
                source: sourceName,
                line: decl.line,
                selector: block.selector,
                property: explicitProp,
                detail: `Selector "${block.selector}" transitions layout property "${explicitProp}" ("${clause}"), triggering layout reflow and potential CLS.`,
                fix: 'Replace width/height/top/left/margin/padding transitions with transform (translate3d/scaleX) and opacity.',
              });
            }
          }
        } else if (decl.property === 'transition-property' && !inReducedMotion) {
          hasAnyMotion = true;
          for (const prop of splitTopLevelCommas(decl.value).map(v => v.toLowerCase())) {
            if (LAYOUT_THRASHING_PROPS.has(prop)) {
              layoutThrashingCount++;
              violations.push({
                code: 'layout-thrashing-transition',
                severity: 'high',
                source: sourceName,
                line: decl.line,
                selector: block.selector,
                property: prop,
                detail: `transition-property "${prop}" on "${block.selector}" triggers layout recalculation.`,
                fix: 'Limit transition-property to transform and opacity.',
              });
            }
          }
        } else if (decl.property === 'transition-duration' && !inReducedMotion) {
          hasAnyMotion = true;
          for (const part of splitTopLevelCommas(decl.value)) {
            const ms = parseDurationMs(part);
            if (ms !== null) {
              if (ms > maxMicroDurationMs) maxMicroDurationMs = ms;
              if (ms > MICRO_DURATION_GUARDRAIL_MS) {
                violations.push({
                  code: 'excessive-micro-duration',
                  severity: 'medium',
                  source: sourceName,
                  line: decl.line,
                  selector: block.selector,
                  property: decl.property,
                  detail: `transition-duration ${ms}ms exceeds the ${MICRO_DURATION_GUARDRAIL_MS}ms guardrail.`,
                  fix: `Keep micro-interaction transitions <= ${MICRO_DURATION_GUARDRAIL_MS}ms.`,
                });
              }
            }
          }
        } else if (decl.property === 'animation' && !inReducedMotion && !/^none$/i.test(decl.value)) {
          hasAnyMotion = true;
          const isInfinite = /\binfinite\b/i.test(decl.value);
          if (!isInfinite) {
            for (const tok of decl.value.split(/\s+/)) {
              const ms = parseDurationMs(tok);
              if (ms !== null) {
                if (ms > maxMicroDurationMs) maxMicroDurationMs = ms;
                if (ms > MICRO_DURATION_GUARDRAIL_MS) {
                  violations.push({
                    code: 'excessive-micro-duration',
                    severity: 'medium',
                    source: sourceName,
                    line: decl.line,
                    selector: block.selector,
                    property: decl.property,
                    detail: `Interactive animation duration ${ms}ms exceeds the ${MICRO_DURATION_GUARDRAIL_MS}ms guardrail.`,
                    fix: `Use <= ${MICRO_DURATION_GUARDRAIL_MS}ms for discrete UI feedback animations.`,
                  });
                }
                break;
              }
            }
          }
        } else if (decl.property === 'will-change') {
          for (const prop of splitTopLevelCommas(decl.value).map(v => v.toLowerCase())) {
            if (LAYOUT_THRASHING_PROPS.has(prop)) {
              layoutThrashingCount++;
              violations.push({
                code: 'layout-thrashing-will-change',
                severity: 'medium',
                source: sourceName,
                line: decl.line,
                selector: block.selector,
                property: prop,
                detail: `will-change promotes layout property "${prop}" on "${block.selector}".`,
                fix: 'Only hint transform or opacity when needed.',
              });
            }
          }
        }
      }
    }
  }

  const reducedMotionOk = !hasAnyMotion || (hasReducedMotionBlock && reducedMotionNeutralizesMotion);
  if (hasAnyMotion && !reducedMotionOk) {
    violations.push({
      code: 'missing-reduced-motion-fallback',
      severity: 'high',
      source: sourceName,
      line: 1,
      selector: '@media (prefers-reduced-motion: reduce)',
      property: 'prefers-reduced-motion',
      detail: `${sourceName} defines CSS motion rules without a matching @media (prefers-reduced-motion: reduce) fallback disabling animations and transforms.`,
      fix: 'Add @media (prefers-reduced-motion: reduce) neutralizing animation, transform, and transition-duration.',
    });
  }

  if (isGenerated && cardModuleEnabled && (!hasCardMediaRule || !hasCardAspectLock)) {
    violations.push({
      code: 'missing-aspect-lock',
      severity: 'high',
      source: sourceName,
      line: 1,
      selector: '.gmv-motion-card-media',
      property: 'aspect-ratio',
      detail: 'Animated product card media container is missing an explicit aspect-ratio lock.',
      fix: 'Set explicit aspect-ratio (e.g. 4 / 5) and contain: layout paint on card media frames.',
    });
  } else if (!isGenerated && hasCardMediaRule && !hasCardAspectLock) {
    const first = animatedCardSelectors[0];
    violations.push({
      code: 'missing-aspect-lock',
      severity: 'medium',
      source: sourceName,
      line: first?.line ?? 1,
      selector: first?.selector ?? '.card-media',
      property: 'aspect-ratio',
      detail: `Product card media selector "${first?.selector ?? '.card-media'}" in ${sourceName} lacks an explicit aspect-ratio or fixed width/height lock.`,
      fix: 'Add explicit aspect-ratio to prevent image load layout shift (CLS).',
    });
  }

  return {
    sourceName,
    hasAnyMotion,
    reducedMotionOk,
    hasCardAspectLock: isGenerated ? (!cardModuleEnabled || hasCardAspectLock) : (!hasCardMediaRule || hasCardAspectLock),
    hasTouchHoverGuard,
    layoutThrashingCount,
    maxMicroDurationMs,
    violations,
  };
}

function auditMotionBundle({ config, kitCss, kitJs, liquidOutput, externalStylesheets }) {
  const generatedResult = auditSingleStylesheet('gmv-storefront-motion.liquid', kitCss, {
    isGenerated: true,
    cardModuleEnabled: config.modules.productCardTilt.enabled,
  });

  const externalResults = externalStylesheets.map(sheet =>
    auditSingleStylesheet(sheet.name, sheet.css, { isGenerated: false }),
  );

  const allResults = [generatedResult, ...externalResults];
  const violations = allResults.flatMap(res => res.violations);

  const generatedCssBytes = Buffer.byteLength(kitCss, 'utf8');
  const externalCssBytes = externalStylesheets.reduce((acc, s) => acc + Buffer.byteLength(s.css, 'utf8'), 0);
  const totalCssBytes = generatedCssBytes + externalCssBytes;
  const totalJsBytes = Buffer.byteLength(kitJs, 'utf8');
  const totalLiquidBytes = Buffer.byteLength(liquidOutput, 'utf8');
  const estimatedGzipBytes = gzipSync(Buffer.from(kitCss + '\n' + kitJs, 'utf8')).length;
  const jsWithinBudget = totalJsBytes <= MAX_JS_BUDGET_BYTES;
  const cssWithinBudget = generatedCssBytes <= MAX_CSS_BUDGET_BYTES;

  if (!jsWithinBudget) {
    violations.push({
      code: 'js-budget-exceeded',
      severity: 'medium',
      source: 'gmv-storefront-motion.liquid',
      line: 1,
      selector: '{% javascript %}',
      property: 'byte-budget',
      detail: `Inline progressive enhancement JS is ${totalJsBytes} bytes, exceeding the ${MAX_JS_BUDGET_BYTES}-byte budget.`,
      fix: 'Trim non-essential runtime logic to stay under 3 KB uncompressed.',
    });
  }

  const layoutThrashingViolations = allResults.reduce((acc, r) => acc + r.layoutThrashingCount, 0);
  const reducedMotionCovered = allResults.every(r => r.reducedMotionOk);
  const aspectLockVerified = allResults.every(r => r.hasCardAspectLock);
  const touchTiltDisabled = !config.modules.productCardTilt.enabled
    || (!config.motionPolicy.enableTouchTilt && generatedResult.hasTouchHoverGuard);
  const maxDetectedMicroDurationMs = Math.max(0, ...allResults.map(r => r.maxMicroDurationMs));
  const durationWithinGuardrail = maxDetectedMicroDurationMs <= MICRO_DURATION_GUARDRAIL_MS;

  let penalty = 0;
  let estimatedCls = 0;
  for (const v of violations) {
    if (v.code === 'layout-thrashing-keyframe') {
      penalty += 18;
      estimatedCls += 0.08;
    } else if (v.code === 'layout-thrashing-transition') {
      penalty += 15;
      estimatedCls += 0.06;
    } else if (v.code === 'layout-thrashing-will-change') {
      penalty += 8;
      estimatedCls += 0.02;
    } else if (v.code === 'missing-reduced-motion-fallback') {
      penalty += 20;
    } else if (v.code === 'missing-aspect-lock') {
      penalty += 12;
      estimatedCls += 0.05;
    } else if (v.code === 'excessive-micro-duration') {
      penalty += 8;
    } else if (v.code === 'js-budget-exceeded') {
      penalty += 10;
    } else {
      penalty += 5;
    }
  }

  const score = Math.max(0, 100 - penalty);
  estimatedCls = Number(Math.min(1, estimatedCls).toFixed(3));

  let grade = 'F';
  if (score >= 95) grade = 'A+';
  else if (score >= 90) grade = 'A';
  else if (score >= 80) grade = 'B';
  else if (score >= 70) grade = 'C';
  else if (score >= 60) grade = 'D';

  const checks = [
    {
      id: 'composited-only',
      label: 'GPU-composited properties only',
      passed: layoutThrashingViolations === 0,
      detail: layoutThrashingViolations === 0
        ? '0 layout-thrashing animations (transform & opacity only)'
        : `${layoutThrashingViolations} layout-thrashing property violation(s) detected`,
    },
    {
      id: 'reduced-motion',
      label: 'Reduced-motion accessibility',
      passed: reducedMotionCovered,
      detail: reducedMotionCovered
        ? '@media (prefers-reduced-motion: reduce) covers every animated stylesheet'
        : 'Missing @media (prefers-reduced-motion: reduce) fallback in audited CSS',
    },
    {
      id: 'aspect-lock',
      label: 'Card aspect-ratio dimension lock',
      passed: aspectLockVerified,
      detail: aspectLockVerified
        ? `Explicit aspect-ratio (${config.modules.productCardTilt.aspectRatio}) prevents image CLS`
        : 'Product card media container missing explicit aspect-ratio lock',
    },
    {
      id: 'micro-duration',
      label: `Micro-interaction timing <= ${MICRO_DURATION_GUARDRAIL_MS}ms`,
      passed: durationWithinGuardrail,
      detail: durationWithinGuardrail
        ? `Max detected micro-interaction is ${maxDetectedMicroDurationMs}ms (limit ${MICRO_DURATION_GUARDRAIL_MS}ms)`
        : `Detected ${maxDetectedMicroDurationMs}ms transition exceeding ${MICRO_DURATION_GUARDRAIL_MS}ms guardrail`,
    },
    {
      id: 'byte-budget',
      label: 'Lightweight < 3 KB JS bundle',
      passed: jsWithinBudget && cssWithinBudget,
      detail: `JS ${(totalJsBytes / 1024).toFixed(2)} KB / 3.00 KB · ${(estimatedGzipBytes / 1024).toFixed(2)} KB gzipped`,
    },
  ];

  return {
    score,
    grade,
    scoreLabel: `${score} / 100`,
    estimatedCls,
    clsLabel: `${estimatedCls.toFixed(3)} CLS`,
    compositedOnly: layoutThrashingViolations === 0,
    reducedMotionCovered,
    aspectLockVerified,
    touchTiltDisabled,
    microDurationGuardrailMs: MICRO_DURATION_GUARDRAIL_MS,
    maxDetectedMicroDurationMs,
    layoutThrashingViolations,
    violationCount: violations.length,
    violations,
    checks,
    auditedSources: allResults.map(r => r.sourceName),
    byteBudget: {
      generatedCssBytes,
      externalCssBytes,
      totalCssBytes,
      totalJsBytes,
      totalLiquidBytes,
      estimatedGzipBytes,
      gzipLabel: `${(estimatedGzipBytes / 1024).toFixed(1)} KB gzip`,
      jsBudgetBytes: MAX_JS_BUDGET_BYTES,
      cssBudgetBytes: MAX_CSS_BUDGET_BYTES,
      jsWithinBudget,
      cssWithinBudget,
    },
  };
}

// ============================================================================
// Offline Studio Preview HTML Generator (Zero External Deps, 0-Overflow)
// ============================================================================

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);
}

function safeInlineJson(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e');
}

function renderTrustIcon(iconName) {
  const icons = createSafeMap([
    ['truck', '<path d="M2 7h11v8H2zM13 10h4l3 3v2h-7z"/><circle cx="6.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/>'],
    ['shield', '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>'],
    ['rotate', '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'],
    ['leaf', '<path d="M18 4C11 4 6 9 6 16c0 1.4.4 2.7 1 4 4.5-1.2 9-4.5 11-10.5C18.6 7.6 18.6 5.6 18 4z"/><path d="M6 19c2-4 5-7 9-9"/>'],
  ]);
  const path = icons[iconName] ?? icons.shield;
  return `<svg class="trust-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

function renderProductArtwork(product, variant = 'primary') {
  const [bg, dark, accent] = product.palette;
  const art = product.art;
  if (variant === 'hover') {
    return `<svg class="art-svg" viewBox="0 0 160 200" role="img" aria-label="${escapeHtml(product.hoverFinish)}">
      <rect width="160" height="200" fill="${escapeHtml(dark)}"/>
      <circle cx="80" cy="86" r="52" fill="${escapeHtml(bg)}" fill-opacity="0.14"/>
      <circle cx="80" cy="86" r="34" fill="none" stroke="${escapeHtml(bg)}" stroke-width="1.5" stroke-dasharray="4 4"/>
      <path d="M52 86h56M80 58v56" stroke="${escapeHtml(bg)}" stroke-width="1.2" stroke-opacity="0.55"/>
      <rect x="20" y="148" width="120" height="32" rx="8" fill="${escapeHtml(bg)}" fill-opacity="0.14"/>
      <text x="80" y="168" text-anchor="middle" fill="#FFFFFF" font-size="9.5" font-weight="600" font-family="system-ui, sans-serif">${escapeHtml(product.hoverFinish)}</text>
    </svg>`;
  }

  let silhouette = '';
  if (art === 'kettle') {
    silhouette = `<path d="M54 66h46l8 58H46l8-58z" fill="${escapeHtml(dark)}"/>
      <path d="M58 60h38v6H58z" fill="${escapeHtml(accent)}"/>
      <path d="M101 80c14 0 21 8 21 20s-7 20-16 20" fill="none" stroke="${escapeHtml(dark)}" stroke-width="5" stroke-linecap="round"/>
      <path d="M50 112c-12-2-18-18-17-36l-6-4" fill="none" stroke="${escapeHtml(dark)}" stroke-width="4.5" stroke-linecap="round"/>
      <rect x="40" y="128" width="76" height="8" rx="4" fill="${escapeHtml(accent)}"/>`;
  } else if (art === 'scale') {
    silhouette = `<rect x="30" y="72" width="100" height="62" rx="12" fill="${escapeHtml(dark)}"/>
      <rect x="40" y="82" width="80" height="28" rx="6" fill="${escapeHtml(bg)}" fill-opacity="0.18"/>
      <text x="80" y="100" text-anchor="middle" fill="#FFFFFF" font-size="14" font-weight="600" font-family="ui-monospace, monospace">18.4g</text>
      <circle cx="52" cy="122" r="4" fill="${escapeHtml(accent)}"/>
      <circle cx="108" cy="122" r="4" fill="#FFFFFF" fill-opacity="0.65"/>`;
  } else if (art === 'tumbler') {
    silhouette = `<path d="M52 54h56l-6 82H58l-6-82z" fill="${escapeHtml(dark)}"/>
      <rect x="48" y="44" width="64" height="12" rx="6" fill="${escapeHtml(accent)}"/>
      <path d="M62 72h36" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="2" stroke-linecap="round"/>
      <path d="M64 84h32" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="2" stroke-linecap="round"/>`;
  } else {
    silhouette = `<path d="M42 54h76l-24 54H66L42 54z" fill="${escapeHtml(dark)}"/>
      <path d="M56 64l16 36M80 60v42M104 64l-16 36" stroke="${escapeHtml(bg)}" stroke-width="2" stroke-opacity="0.45" stroke-linecap="round"/>
      <rect x="50" y="108" width="60" height="8" rx="4" fill="${escapeHtml(accent)}"/>
      <path d="M60 116h40l-4 22H64l-4-22z" fill="${escapeHtml(dark)}" fill-opacity="0.3"/>`;
  }

  return `<svg class="art-svg" viewBox="0 0 160 200" role="img" aria-label="${escapeHtml(product.title)}">
    <defs>
      <radialGradient id="glow-${escapeHtml(product.sku)}" cx="50%" cy="38%" r="60%">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.7"/>
        <stop offset="100%" stop-color="${escapeHtml(bg)}" stop-opacity="1"/>
      </radialGradient>
    </defs>
    <rect width="160" height="200" fill="url(#glow-${escapeHtml(product.sku)})"/>
    <ellipse cx="80" cy="144" rx="42" ry="8" fill="${escapeHtml(dark)}" fill-opacity="0.1"/>
    ${silhouette}
    <text x="80" y="176" text-anchor="middle" fill="#18211D" font-size="9.5" font-weight="600" font-family="system-ui, sans-serif" opacity="0.78">${escapeHtml(product.primaryFinish)}</text>
  </svg>`;
}

function buildPreviewHtml(config, audit, report, kitCss, kitJs) {
  const { theme, currency, market, featuredProducts, trustBadges } = config;
  const featuredScenarios = report.featuredScenarios;
  const activeCart = report.activeCart;

  const activeHeadline = activeCart.eligible
    ? config.modules.shippingMilestone.unlockHeadline
    : config.modules.shippingMilestone.progressTemplate.replace('{{remaining}}', formatMoney(activeCart.remainingCents, currency));

  const scenarioLabelMap = createSafeMap([
    ['in-progress', 'In progress'],
    ['almost-there', 'Almost there'],
    ['unlocked', 'Unlocked'],
    ['empty', 'Empty cart'],
    ['outside-market', 'Outside market'],
  ]);

  const scenarioButtonsHtml = featuredScenarios.map(sc => {
    const isCurrent = sc.subtotalCents === activeCart.subtotalCents;
    const statusText = sc.eligible
      ? 'Free shipping unlocked'
      : `${formatMoney(sc.remainingCents, currency)} to unlock`;
    const toneClass = sc.eligible ? ' tone-good' : sc.status === 'almost-there' ? ' tone-warm' : '';
    return `<button type="button" class="sc-tab${isCurrent ? ' is-active' : ''}${toneClass}" data-scenario-btn="${escapeHtml(sc.id)}" aria-pressed="${isCurrent ? 'true' : 'false'}">
      <span class="sc-tab-top"><strong>${escapeHtml(formatMoney(sc.subtotalCents, currency))}</strong><em>${escapeHtml(sc.progressPct)}%</em></span>
      <span class="sc-tab-state">${escapeHtml(scenarioLabelMap[sc.status] ?? sc.status)}</span>
      <small>${escapeHtml(statusText)}</small>
    </button>`;
  }).join('');

  const productCardsHtml = featuredProducts.map((item, idx) => {
    const compareHtml = item.compareAtCents
      ? `<s class="prod-compare">${escapeHtml(formatMoney(item.compareAtCents, currency))}</s>`
      : '';
    return `<article class="gmv-motion-card prod-card" data-gmv-motion-card data-gmv-motion-reveal="visible" data-gmv-stagger="${idx + 1}">
      <div class="prod-stage" style="background: ${escapeHtml(item.palette[0])};">
        <div class="gmv-motion-card-media prod-media">
          <div class="gmv-motion-card-media-primary">${renderProductArtwork(item, 'primary')}</div>
          <div class="gmv-motion-card-media-alt">${renderProductArtwork(item, 'hover')}</div>
        </div>
        ${item.badge ? `<span class="prod-badge">${escapeHtml(item.badge)}</span>` : ''}
        <span class="prod-ratio">${escapeHtml(item.aspectRatio.replace(/\s+/g, ''))}</span>
      </div>
      <div class="prod-info">
        <div class="prod-title-row">
          <h3>${escapeHtml(item.title)}</h3>
          <span class="prod-price">${escapeHtml(formatMoney(item.priceCents, currency))}${compareHtml}</span>
        </div>
        <p class="prod-sub">${escapeHtml(item.subtitle)}</p>
      </div>
    </article>`;
  }).join('');

  const marqueeItemsPrimary = trustBadges.map(badge =>
    `<span class="gmv-motion-marquee-item mq-pill" tabindex="0">${renderTrustIcon(badge.icon)}<strong>${escapeHtml(badge.label)}</strong><em>${escapeHtml(badge.detail)}</em></span>`,
  ).join('');
  const marqueeItemsDup = trustBadges.map(badge =>
    `<span class="gmv-motion-marquee-item gmv-motion-marquee-dup mq-pill" aria-hidden="true">${renderTrustIcon(badge.icon)}<strong>${escapeHtml(badge.label)}</strong><em>${escapeHtml(badge.detail)}</em></span>`,
  ).join('');

  const auditChecksHtml = audit.checks.map(chk => `<div class="check-row">
    <span class="check-pill ${chk.passed ? 'is-pass' : 'is-fail'}">${chk.passed ? 'PASS' : 'FAIL'}</span>
    <div class="check-copy"><strong>${escapeHtml(chk.label)}</strong><small>${escapeHtml(chk.detail)}</small></div>
  </div>`).join('');

  const allScenarioRowsHtml = report.shippingScenarios.map(sc => {
    const rem = sc.remainingCents === null ? '—' : formatMoney(sc.remainingCents, currency);
    const pctStr = sc.progressPct === null ? '—' : `${sc.progressPct}%`;
    const scaleStr = sc.scaleX === null ? '—' : `scaleX(${sc.scaleX})`;
    return `<tr>
      <td>${escapeHtml(sc.label)}</td>
      <td>${escapeHtml(sc.market)}</td>
      <td class="mono">${escapeHtml(formatMoney(sc.subtotalCents, currency))}</td>
      <td class="mono">${escapeHtml(rem)}</td>
      <td class="mono">${escapeHtml(pctStr)}</td>
      <td class="mono">${escapeHtml(scaleStr)}</td>
      <td><span class="status-chip status-${escapeHtml(sc.status)}">${escapeHtml(scenarioLabelMap[sc.status] ?? sc.status)}</span></td>
    </tr>`;
  }).join('');

  const interactiveScript = `
${kitJs}
(function () {
  var scenarios = ${safeInlineJson(featuredScenarios)};
  var currency = ${safeInlineJson(currency)};
  var unlockHeadline = ${safeInlineJson(config.modules.shippingMilestone.unlockHeadline)};
  var progressTpl = ${safeInlineJson(config.modules.shippingMilestone.progressTemplate)};
  var fmt = function (cents) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency }).format(cents / 100);
  };
  var fill = document.querySelector('[data-preview-meter-fill]');
  var headline = document.querySelector('[data-preview-meter-headline]');
  var pctEl = document.querySelector('[data-preview-meter-pct]');
  var bar = document.querySelector('[data-preview-progressbar]');
  var buttons = document.querySelectorAll('[data-scenario-btn]');
  buttons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-scenario-btn');
      var sc = scenarios.find(function (item) { return item.id === id; });
      if (!sc || !fill || !headline || !pctEl || !bar) return;
      buttons.forEach(function (other) {
        var active = other === btn;
        other.classList.toggle('is-active', active);
        other.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      fill.style.setProperty('--gmv-progress-scale', String(sc.scaleX));
      pctEl.textContent = sc.progressPct + '%';
      bar.setAttribute('aria-valuenow', String(Math.round(sc.progressPct)));
      headline.textContent = sc.eligible
        ? unlockHeadline
        : progressTpl.replace('{{remaining}}', fmt(sc.remainingCents));
    });
  });

  var atcBtn = document.querySelector('[data-gmv-motion-atc]');
  var pulseLog = document.querySelector('[data-preview-pulse-log]');
  var pulseCount = 0;
  if (atcBtn && pulseLog) {
    atcBtn.addEventListener('click', function () {
      pulseCount += 1;
      pulseLog.textContent = 'GPU pulse #' + pulseCount + ' · transform/opacity only (0 cart API writes)';
    });
  }
})();
`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(config.brand)} — Zero-CLS Storefront Motion Kit</title>
<style>
:root {
  --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", system-ui, sans-serif;
  --font-serif: "Iowan Old Style", "Palatino Linotype", Georgia, serif;
  --font-mono: "SF Mono", ui-monospace, Menlo, Monaco, Consolas, monospace;
  --bg: ${theme.canvasColor};
  --surface: ${theme.surfaceColor};
  --ink: ${theme.inkColor};
  --muted: ${theme.mutedColor};
  --line: ${theme.borderColor};
  --accent: ${theme.accentColor};
  --soft: ${theme.accentSoftColor};
  --radius: ${theme.borderRadiusPx}px;
}
*, ::before, ::after { box-sizing: border-box; }
html { -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font: 13.5px/1.45 var(--font-sans);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
button { font: inherit; color: inherit; }
:focus-visible { outline: 2.5px solid var(--accent); outline-offset: 2px; }
.mono { font-family: var(--font-mono); }

.shell {
  max-width: 1240px;
  margin: 0 auto;
  padding: 0 28px 34px;
}
.mast {
  min-height: 46px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid var(--line);
}
.brand-mark {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.brand-mark i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
  display: inline-block;
}
.mast-meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--muted);
}
.verified-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--accent);
  font-size: 11px;
  font-weight: 600;
}

.hero-bar {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  align-items: end;
  gap: 16px;
  padding: 20px 0 18px;
}
.hero-copy h1 {
  margin: 0 0 4px;
  font: 500 30px/1.08 var(--font-serif);
  letter-spacing: -0.025em;
}
.hero-copy p {
  margin: 0;
  font-size: 12.5px;
  color: var(--muted);
}
.audit-kpis {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.audit-kpi {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 8px 10px;
  min-width: 0;
}
.audit-kpi span {
  display: block;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.audit-kpi strong {
  display: block;
  margin-top: 2px;
  font: 600 16px/1.15 var(--font-mono);
  color: var(--ink);
}
.audit-kpi small {
  display: block;
  margin-top: 2px;
  font-size: 10.5px;
  color: var(--accent);
}

.top-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.22fr) minmax(0, 0.78fr);
  gap: 16px;
  margin-bottom: 16px;
}
.panel {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 16px 18px;
  min-width: 0;
}
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}
.panel-head h2 {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.mod-tag {
  font: 600 10px/1 var(--font-mono);
  letter-spacing: 0.04em;
  padding: 3px 7px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--accent);
  white-space: nowrap;
}

.meter-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}
.meter-row strong { font-size: 14px; font-weight: 600; }
.meter-row span { font: 600 12px/1 var(--font-mono); color: var(--accent); }
.sc-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 11px;
}
.sc-tab {
  display: grid;
  gap: 2px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: #FAF9F6;
  cursor: pointer;
  text-align: left;
  transition: transform 180ms ease, opacity 180ms ease;
}
.sc-tab.is-active {
  background: var(--soft);
  border-color: var(--accent);
}
.sc-tab.tone-good { border-color: #B7D8C8; background: #F2F9F5; }
.sc-tab.tone-good.is-active { border-color: var(--accent); background: var(--soft); }
.sc-tab-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px;
}
.sc-tab-top strong { font: 600 13px/1.2 var(--font-mono); }
.sc-tab-top em { font: 600 10.5px/1 var(--font-mono); font-style: normal; color: var(--accent); }
.sc-tab-state { font-size: 11px; font-weight: 600; color: var(--ink); }
.sc-tab small { font-size: 10.5px; color: var(--muted); }
.sc-tab.tone-good small { color: var(--accent); font-weight: 600; }

.atc-stage {
  display: grid;
  gap: 8px;
}
.atc-demo-btn {
  width: 100%;
  border: 0;
  border-radius: 10px;
  padding: 11px 16px;
  background: var(--accent);
  color: #FFFFFF;
  font-weight: 600;
  font-size: 13.5px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.atc-demo-btn small {
  font-family: var(--font-mono);
  font-size: 11px;
  opacity: 0.9;
}
.pulse-note {
  margin: 0;
  font: 500 11px/1.35 var(--font-mono);
  color: var(--muted);
}
.sticky-preview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 11px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: #FAF9F6;
  font-size: 11.5px;
}
.sticky-preview strong { display: block; font-size: 12px; }
.sticky-preview small { color: var(--muted); font-size: 10.5px; }
.cue-chip {
  padding: 3px 7px;
  border-radius: 6px;
  background: var(--soft);
  color: var(--accent);
  font: 600 10.5px/1 var(--font-mono);
  white-space: nowrap;
}

.cards-panel { margin-bottom: 16px; }
.prod-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.prod-card {
  padding: 9px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.prod-stage {
  position: relative;
  border-radius: calc(var(--radius) - 4px);
  padding: 8px;
  display: grid;
  place-items: center;
  overflow: hidden;
}
.prod-media {
  width: min(100%, 126px);
  margin: 0 auto;
  background: transparent;
}
.art-svg {
  width: 100%;
  height: 100%;
  display: block;
}
.prod-badge,
.prod-ratio {
  position: absolute;
  top: 6px;
  padding: 2px 6px;
  border-radius: 999px;
  font-size: 9.5px;
  font-weight: 600;
  pointer-events: none;
}
.prod-badge {
  left: 6px;
  background: rgba(255, 255, 255, 0.92);
  color: var(--ink);
  border: 1px solid rgba(24, 33, 29, 0.08);
}
.prod-ratio {
  right: 6px;
  background: rgba(24, 33, 29, 0.78);
  color: #FFFFFF;
  font-family: var(--font-mono);
}
.prod-info { display: grid; gap: 2px; }
.prod-title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}
.prod-title-row h3 {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.25;
}
.prod-price {
  font: 600 11.5px/1 var(--font-mono);
  white-space: nowrap;
}
.prod-compare {
  color: var(--muted);
  font-weight: 400;
  margin-left: 4px;
  font-size: 10px;
}
.prod-sub {
  margin: 0;
  font-size: 10.5px;
  color: var(--muted);
  line-height: 1.3;
}

.marquee-panel {
  margin-bottom: 28px;
  padding: 13px 16px;
}
.mq-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #FAF9F6;
  white-space: nowrap;
  font-size: 11.5px;
}
.mq-pill strong { font-weight: 600; }
.mq-pill em { font-style: normal; color: var(--muted); font-size: 11px; }
.trust-ico { width: 14px; height: 14px; color: var(--accent); flex-shrink: 0; }

.audit-panel {
  display: grid;
  gap: 12px;
}
.check-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.check-row {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 9px 11px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: #FAF9F6;
}
.check-pill {
  font: 700 9.5px/1 var(--font-mono);
  padding: 4px 6px;
  border-radius: 6px;
  flex-shrink: 0;
  margin-top: 1px;
}
.check-pill.is-pass { background: var(--soft); color: var(--accent); }
.check-pill.is-fail { background: #FDECEC; color: #A61B1B; }
.check-copy strong { display: block; font-size: 12px; }
.check-copy small { display: block; font-size: 11px; color: var(--muted); margin-top: 1px; }

.scenarios-details summary {
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  color: var(--accent);
}
.table-wrap {
  overflow-x: auto;
  margin-top: 10px;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  text-align: left;
}
th, td {
  padding: 7px 8px;
  border-bottom: 1px solid var(--line);
}
th { color: var(--muted); font-weight: 600; font-size: 11px; }
.status-chip {
  display: inline-block;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  background: var(--soft);
  color: var(--accent);
}
.status-chip.status-outside-market { background: #EFECE6; color: var(--muted); }
.status-chip.status-almost-there { background: #FEF3E2; color: #9A5511; }

${kitCss}

@media (max-width: 900px) {
  .hero-bar { grid-template-columns: 1fr; }
  .top-grid { grid-template-columns: 1fr; }
  .prod-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .check-grid { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .shell { padding: 0 14px 24px; }
  .mast { min-height: 40px; }
  .mast-meta { font-size: 10px; }
  .brand-mark { font-size: 10px; letter-spacing: 0.1em; }
  .verified-pill { padding: 2px 7px; font-size: 10px; }
  .hero-bar { padding: 12px 0 10px; gap: 10px; }
  .hero-copy h1 { font-size: 23px; }
  .hero-copy p { font-size: 11.5px; }
  .audit-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .audit-kpi { padding: 7px 8px; }
  .audit-kpi strong { font-size: 14px; }
  .panel { padding: 11px 12px; }
  .sc-tabs { gap: 5px; }
  .sc-tab { padding: 6px 7px; }
  .sc-tab-top strong { font-size: 11px; }
  .sc-tab-top em { font-size: 9.5px; }
  .sc-tab-state { font-size: 10px; }
  .sc-tab small { font-size: 9.5px; }
  .prod-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .prod-card { padding: 6px; gap: 5px; }
  .prod-stage { padding: 4px; }
  .prod-media { width: min(100%, 92px); }
  .prod-title-row { flex-direction: column; gap: 2px; }
  .prod-title-row h3 { font-size: 11px; }
  .prod-sub { font-size: 9.5px; }
  .marquee-panel { padding: 9px 10px; }
  .mq-pill { padding: 5px 9px; font-size: 10.5px; }
  .mq-pill em { display: none; }
}
</style>
</head>
<body>
<main class="shell gmv-motion-kit">
  <div class="mast">
    <div class="brand-mark"><i></i>${escapeHtml(config.brand)} · Motion Kit</div>
    <div class="mast-meta">
      <span class="verified-pill">${escapeHtml(audit.scoreLabel)} · ${escapeHtml(audit.clsLabel)}</span>
    </div>
  </div>

  <header class="hero-bar">
    <div class="hero-copy">
      <h1>Zero-CLS Storefront Motion Kit</h1>
      <p>4 GPU-composited Shopify OS 2.0 micro-interactions audited for layout stability and reduced-motion safety (${escapeHtml(market)} · ${escapeHtml(currency)}).</p>
    </div>
    <div class="audit-kpis" aria-label="Audit telemetry">
      <div class="audit-kpi"><span>Audit Score</span><strong>${escapeHtml(audit.scoreLabel)}</strong><small>Grade ${escapeHtml(audit.grade)} · ${report.moduleCount}/4</small></div>
      <div class="audit-kpi"><span>Est. CLS</span><strong>${escapeHtml(audit.estimatedCls.toFixed(3))}</strong><small>${audit.compositedOnly ? 'Composited only' : `${audit.layoutThrashingViolations} CLS flags`}</small></div>
      <div class="audit-kpi"><span>Reduced Motion</span><strong>${audit.reducedMotionCovered ? 'Covered' : 'Gap'}</strong><small>Media + JS guard</small></div>
      <div class="audit-kpi"><span>Payload</span><strong>${escapeHtml(audit.byteBudget.gzipLabel)}</strong><small>JS ${(audit.byteBudget.totalJsBytes / 1024).toFixed(1)} KB &lt; 3 KB</small></div>
    </div>
  </header>

  <section class="top-grid">
    <article class="panel">
      <div class="panel-head">
        <h2>Free-Shipping Milestone Bar</h2>
        <span class="mod-tag">scaleX · 0 CLS</span>
      </div>
      <div class="gmv-motion-meter" data-gmv-motion-meter>
        <div class="meter-row">
          <strong data-preview-meter-headline>${escapeHtml(activeHeadline)}</strong>
          <span data-preview-meter-pct>${escapeHtml(activeCart.progressPct)}%</span>
        </div>
        <div class="gmv-motion-meter-track" data-preview-progressbar role="progressbar" aria-label="Free shipping progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(activeCart.progressPct)}">
          <div class="gmv-motion-meter-fill" data-preview-meter-fill style="--gmv-progress-scale: ${activeCart.scaleX};"></div>
        </div>
      </div>
      <div class="sc-tabs" role="group" aria-label="Preview cart states">${scenarioButtonsHtml}</div>
    </article>

    <article class="panel">
      <div class="panel-head">
        <h2>Tactile Add-to-Cart &amp; Sticky Cue</h2>
        <span class="mod-tag">${config.modules.atcPulse.durationMs}ms · Read-Only</span>
      </div>
      <div class="atc-stage">
        <button type="button" class="gmv-motion-atc-btn atc-demo-btn" data-gmv-motion-atc>
          <span>${escapeHtml(config.modules.atcPulse.ctaLabel)}</span>
          <small>${escapeHtml(formatMoney(activeCart.subtotalCents, currency))}</small>
        </button>
        <p class="pulse-note" data-preview-pulse-log>Click to trigger GPU pulse · zero cart writes</p>
        <div class="sticky-preview" role="status">
          <div>
            <strong>Sticky Visibility Cue</strong>
            <small>${escapeHtml(config.modules.atcPulse.stickyCueLabel)}</small>
          </div>
          <span class="cue-chip">IO Guard</span>
        </div>
      </div>
    </article>
  </section>

  <section class="panel cards-panel">
    <div class="panel-head">
      <h2>Aspect-Locked 3D Tilt &amp; Hover Swap Product Cards</h2>
      <span class="mod-tag">${escapeHtml(config.modules.productCardTilt.aspectRatio)} Lock · Touch-Safe</span>
    </div>
    <div class="prod-grid">${productCardsHtml}</div>
  </section>

  <section class="panel marquee-panel">
    <div class="panel-head" style="margin-bottom:8px;">
      <h2>Hardware-Composited Trust &amp; Benefit Marquee</h2>
      <span class="mod-tag">translate3d · Pause on Hover/Focus</span>
    </div>
    <div class="gmv-motion-marquee" data-gmv-motion-marquee aria-label="Storefront guarantees">
      <div class="gmv-motion-marquee-track">${marqueeItemsPrimary}${marqueeItemsDup}</div>
    </div>
  </section>

  <section class="panel audit-panel">
    <div class="panel-head" style="margin-bottom:0;">
      <h2>Static 0-CLS &amp; Accessibility Audit Scorecard</h2>
      <span class="mod-tag">${audit.violationCount} Violations · ${escapeHtml(audit.grade)}</span>
    </div>
    <div class="check-grid">${auditChecksHtml}</div>
    <details class="scenarios-details">
      <summary>Inspect all ${report.shippingScenarios.length} verified integer-cent shipping threshold scenarios</summary>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Scenario</th>
              <th scope="col">Market</th>
              <th scope="col">Subtotal</th>
              <th scope="col">Remaining</th>
              <th scope="col">Progress</th>
              <th scope="col">GPU Transform</th>
              <th scope="col">State</th>
            </tr>
          </thead>
          <tbody>${allScenarioRowsHtml}</tbody>
        </table>
      </div>
    </details>
  </section>
</main>
<script>${interactiveScript}</script>
</body>
</html>
`;
}

// ============================================================================
// Main CLI Entrypoint
// ============================================================================

async function readRegularFileBounded(filePath, maxBytes, label) {
  const info = await lstat(filePath);
  if (info.isSymbolicLink() || !info.isFile()) {
    throw new Error(`${label} must be a regular file: ${filePath}`);
  }
  if (info.size === 0) {
    throw new Error(`${label} is empty: ${filePath}`);
  }
  if (info.size > maxBytes) {
    throw new Error(`${label} exceeds ${(maxBytes / (1024 * 1024)).toFixed(1)} MB limit`);
  }
  return readFile(filePath, 'utf8');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE.trim());
    return;
  }

  const inputPath = resolve(opts.input);
  const outDir = resolve(opts.out);
  const rawInput = await readRegularFileBounded(inputPath, MAX_INPUT_BYTES, 'Input config');
  const parsed = parseJsonSafe(rawInput, basename(inputPath));
  const config = normalizeConfig(parsed);

  const externalStylesheets = [];
  const auditCssPaths = [];
  for (const cssArg of opts.auditCss) {
    const cssPath = resolve(cssArg);
    auditCssPaths.push(cssPath);
    const cssText = await readRegularFileBounded(cssPath, MAX_AUDIT_CSS_BYTES, 'Audit CSS');
    externalStylesheets.push({ name: basename(cssPath), css: cssText });
  }

  const kitCss = buildKitCss(config);
  const kitJs = buildKitJs(config);
  const liquidOutput = buildLiquidSection(config, kitCss, kitJs);
  const audit = auditMotionBundle({
    config,
    kitCss,
    kitJs,
    liquidOutput,
    externalStylesheets,
  });

  const enabledModules = Object.entries(config.modules)
    .filter(([, mod]) => mod.enabled)
    .map(([name]) => name);

  const activeCart = evaluateShippingMilestone(
    config.modules.shippingMilestone.activeCartCentsBig,
    config.modules.shippingMilestone.thresholdCentsBig,
    true,
  );

  const evaluatedScenarios = config.shippingScenarios.map(sc => {
    const res = evaluateShippingMilestone(
      sc.subtotalCentsBig,
      config.modules.shippingMilestone.thresholdCentsBig,
      sc.market === config.market,
    );
    return {
      id: sc.id,
      label: sc.label,
      market: sc.market,
      featured: sc.featured,
      ...res,
    };
  });

  const featuredScenarios = evaluatedScenarios.filter(sc => sc.featured).length
    ? evaluatedScenarios.filter(sc => sc.featured)
    : evaluatedScenarios.slice(0, 3);

  const motionAuditReport = {
    brand: config.brand,
    storeDomain: config.storeDomain || null,
    currency: config.currency,
    countryCode: config.countryCode,
    market: config.market,
    score: audit.score,
    grade: audit.grade,
    scoreLabel: audit.scoreLabel,
    estimatedCls: audit.estimatedCls,
    clsLabel: audit.clsLabel,
    compositedOnly: audit.compositedOnly,
    reducedMotionCovered: audit.reducedMotionCovered,
    aspectLockVerified: audit.aspectLockVerified,
    touchTiltDisabled: audit.touchTiltDisabled,
    microDurationGuardrailMs: audit.microDurationGuardrailMs,
    maxDetectedMicroDurationMs: audit.maxDetectedMicroDurationMs,
    layoutThrashingViolations: audit.layoutThrashingViolations,
    violationCount: audit.violationCount,
    violations: audit.violations,
    checks: audit.checks,
    moduleCount: enabledModules.length,
    enabledModules,
    shippingThresholdCents: config.modules.shippingMilestone.thresholdCents,
    activeCart,
    featuredScenarios,
    shippingScenarios: evaluatedScenarios,
    byteBudget: audit.byteBudget,
    auditedSources: audit.auditedSources,
  };

  const previewHtml = buildPreviewHtml(config, audit, motionAuditReport, kitCss, kitJs);

  const deliverables = createSafeMap([
    ['gmv-storefront-motion.liquid', liquidOutput],
    ['motion-audit.json', JSON.stringify(motionAuditReport, null, 2) + '\n'],
    ['preview.html', previewHtml],
  ]);

  for (const name of Object.keys(deliverables)) {
    const dest = resolve(outDir, name);
    if (name !== basename(name) || dest === inputPath || auditCssPaths.includes(dest)) {
      throw new Error(`Unsafe output path "${name}" — outputs must stay inside --out and preserve source files.`);
    }
  }

  await mkdir(outDir, { recursive: true, mode: 0o700 });

  for (const name of Object.keys(deliverables)) {
    const dest = resolve(outDir, name);
    const existing = await lstat(dest).catch(err => {
      if (err.code === 'ENOENT') return null;
      throw err;
    });
    if (existing) {
      throw new Error(`Output already exists: ${name}. Choose a fresh output directory.`);
    }
  }

  await Promise.all(
    Object.keys(deliverables).map(name =>
      writeFile(resolve(outDir, name), deliverables[name], { flag: 'wx', mode: 0o600 }),
    ),
  );
}

main().catch(error => {
  console.error('Error:', error.message);
  process.exitCode = 1;
});
