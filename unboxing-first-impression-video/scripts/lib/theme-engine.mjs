// Shared OKLab color engine, 10 e-commerce & V0.6 luxury presets, 8-step accent ramp & WCAG contrast auto-repair.
// Pure Node ESM with zero external dependencies so it can be copied directly into skill scripts/lib/.

const HEX_PATTERN = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export const LUXURY_FONT_STACKS = Object.freeze({
  displaySerif: '"Didot", "Bodoni MT", "Cormorant Garamond", "Iowan Old Style", Georgia, serif',
  displaySans: '"SF Pro Display", -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif',
  sans: '"SF Pro Text", -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif',
  mono: '"SF Mono", ui-monospace, "JetBrains Mono", Menlo, monospace',
});

export const THEME_PRESETS = Object.freeze({
  'clinical-white': Object.freeze({
    name: 'clinical-white',
    label: 'Clinical White',
    isDark: false,
    bg: '#FFFFFF',
    surface: '#F6F8FA',
    surfaceAlt: '#EEF2F6',
    ink: '#0F172A',
    muted: '#475569',
    border: '#DCE3EC',
    accent: '#0F766E',
    shadowColor: 'rgba(15, 23, 42, 0.14)',
    fontDisplay: '"SF Pro Display", -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif',
    fontSans: '"SF Pro Text", -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif',
    fontMono: '"SF Mono", ui-monospace, "JetBrains Mono", Menlo, monospace',
  }),
  'obsidian-luxury': Object.freeze({
    name: 'obsidian-luxury',
    label: 'Obsidian Luxury',
    isDark: true,
    bg: '#0B0C0E',
    surface: '#15171C',
    surfaceAlt: '#1E2129',
    ink: '#F8FAFC',
    muted: '#A1A8B3',
    border: '#2B303B',
    accent: '#D4AF37',
    shadowColor: 'rgba(0, 0, 0, 0.55)',
    fontDisplay: '"Didot", "Bodoni MT", "Iowan Old Style", Georgia, serif',
    fontSans: '"SF Pro Text", -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif',
    fontMono: '"SF Mono", ui-monospace, "JetBrains Mono", Menlo, monospace',
  }),
  'bold-dtc': Object.freeze({
    name: 'bold-dtc',
    label: 'Bold DTC',
    isDark: false,
    bg: '#FFFBF5',
    surface: '#FFFFFF',
    surfaceAlt: '#F7EFE4',
    ink: '#111111',
    muted: '#4D4740',
    border: '#E6DDD0',
    accent: '#E03E1A',
    shadowColor: 'rgba(17, 17, 17, 0.16)',
    fontDisplay: '"SF Pro Display", "Arial Black", "Helvetica Neue", system-ui, sans-serif',
    fontSans: '"SF Pro Text", -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif',
    fontMono: '"SF Mono", ui-monospace, "JetBrains Mono", Menlo, monospace',
  }),
  'warm-editorial': Object.freeze({
    name: 'warm-editorial',
    label: 'Warm Editorial',
    isDark: false,
    bg: '#F5EFE6',
    surface: '#FBF8F3',
    surfaceAlt: '#ECE3D5',
    ink: '#1F1B18',
    muted: '#5F554C',
    border: '#DDD3C4',
    accent: '#9A4E2E',
    shadowColor: 'rgba(31, 27, 24, 0.15)',
    fontDisplay: '"Iowan Old Style", "Palatino Linotype", Georgia, serif',
    fontSans: '"SF Pro Text", -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif',
    fontMono: '"SF Mono", ui-monospace, "JetBrains Mono", Menlo, monospace',
  }),
  'amazon-clean': Object.freeze({
    name: 'amazon-clean',
    label: 'Amazon Clean',
    isDark: false,
    bg: '#FFFFFF',
    surface: '#F3F6F9',
    surfaceAlt: '#E7EEF5',
    ink: '#111827',
    muted: '#4B5563',
    border: '#D5DCE4',
    accent: '#1D4ED8',
    shadowColor: 'rgba(17, 24, 39, 0.13)',
    fontDisplay: '"SF Pro Display", -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif',
    fontSans: '"SF Pro Text", -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", sans-serif',
    fontMono: '"SF Mono", ui-monospace, "JetBrains Mono", Menlo, monospace',
  }),
  'editorial-ecru': Object.freeze({
    name: 'editorial-ecru',
    label: 'Editorial Ecru',
    isDark: false,
    bg: '#F5F2EB',
    surface: '#FAF8F3',
    surfaceAlt: '#ECE7DC',
    ink: '#141413',
    muted: '#545047',
    border: '#DDD6C7',
    accent: '#8C6A4A',
    shadowColor: 'rgba(20, 20, 19, 0.14)',
    fontDisplay: LUXURY_FONT_STACKS.displaySerif,
    fontDisplaySerif: LUXURY_FONT_STACKS.displaySerif,
    fontSans: LUXURY_FONT_STACKS.sans,
    fontMono: LUXURY_FONT_STACKS.mono,
  }),
  'obsidian-keynote': Object.freeze({
    name: 'obsidian-keynote',
    label: 'Obsidian Keynote',
    isDark: true,
    bg: '#0B0B0D',
    surface: '#141418',
    surfaceAlt: '#1D1D23',
    ink: '#F5F4F0',
    muted: '#A4A29C',
    border: '#2A2A32',
    accent: '#C8B08A',
    shadowColor: 'rgba(0, 0, 0, 0.58)',
    fontDisplay: LUXURY_FONT_STACKS.displaySans,
    fontDisplaySerif: LUXURY_FONT_STACKS.displaySerif,
    fontSans: LUXURY_FONT_STACKS.sans,
    fontMono: LUXURY_FONT_STACKS.mono,
  }),
  'brutalist-stone': Object.freeze({
    name: 'brutalist-stone',
    label: 'Brutalist Stone',
    isDark: false,
    bg: '#E6E5E1',
    surface: '#F0EFEA',
    surfaceAlt: '#D9D8D3',
    ink: '#18191B',
    muted: '#4C4E52',
    border: '#C6C5BF',
    accent: '#2F3237',
    shadowColor: 'rgba(24, 25, 27, 0.15)',
    fontDisplay: LUXURY_FONT_STACKS.displaySans,
    fontDisplaySerif: LUXURY_FONT_STACKS.displaySerif,
    fontSans: LUXURY_FONT_STACKS.sans,
    fontMono: LUXURY_FONT_STACKS.mono,
  }),
  'rhode-blush': Object.freeze({
    name: 'rhode-blush',
    label: 'Rhode Blush',
    isDark: false,
    bg: '#F6EFEA',
    surface: '#FCF8F5',
    surfaceAlt: '#ECE1D9',
    ink: '#2A1F1B',
    muted: '#66554E',
    border: '#DFD2C8',
    accent: '#B47B6B',
    shadowColor: 'rgba(42, 31, 27, 0.14)',
    fontDisplay: LUXURY_FONT_STACKS.displaySerif,
    fontDisplaySerif: LUXURY_FONT_STACKS.displaySerif,
    fontSans: LUXURY_FONT_STACKS.sans,
    fontMono: LUXURY_FONT_STACKS.mono,
  }),
  'espresso-linen': Object.freeze({
    name: 'espresso-linen',
    label: 'Espresso Linen',
    isDark: true,
    bg: '#1B1613',
    surface: '#241E1A',
    surfaceAlt: '#2E2621',
    ink: '#F4EFE6',
    muted: '#B5A99C',
    border: '#3C332C',
    accent: '#C78A52',
    shadowColor: 'rgba(10, 7, 5, 0.56)',
    fontDisplay: LUXURY_FONT_STACKS.displaySerif,
    fontDisplaySerif: LUXURY_FONT_STACKS.displaySerif,
    fontSans: LUXURY_FONT_STACKS.sans,
    fontMono: LUXURY_FONT_STACKS.mono,
  }),
});

export const THEME_NAMES = Object.freeze(Object.keys(THEME_PRESETS));

export const RAMP_KEYS = Object.freeze(['50', '100', '200', '300', '400', '500', '600', '700']);

const RAMP_TARGETS = Object.freeze([
  { key: '50', L: 0.965, cScale: 0.20 },
  { key: '100', L: 0.915, cScale: 0.40 },
  { key: '200', L: 0.835, cScale: 0.65 },
  { key: '300', L: 0.740, cScale: 0.85 },
  { key: '400', L: 0.640, cScale: 0.98 },
  { key: '500', L: 0.545, cScale: 1.00 },
  { key: '600', L: 0.435, cScale: 0.90 },
  { key: '700', L: 0.315, cScale: 0.72 },
]);

const clamp01 = value => Math.min(1, Math.max(0, value));

export function normalizeHex(input) {
  if (typeof input !== 'string') throw new Error('Hex color must be a string');
  const match = input.trim().match(HEX_PATTERN);
  if (!match) throw new Error(`Invalid hex color: ${input}`);
  let raw = match[1];
  if (raw.length === 3) {
    raw = raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2];
  }
  return '#' + raw.toUpperCase();
}

export function hexToRgb(hex) {
  const clean = normalizeHex(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }) {
  const byte = value => Math.round(clamp01(value / 255) * 255).toString(16).padStart(2, '0');
  return ('#' + byte(r) + byte(g) + byte(b)).toUpperCase();
}

function srgbChannelToLinear(channel255) {
  const c = clamp01(channel255 / 255);
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgbChannel(linear) {
  const c = clamp01(linear);
  const srgb = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.round(clamp01(srgb) * 255);
}

export function rgbToOklab({ r, g, b }) {
  const lr = srgbChannelToLinear(r);
  const lg = srgbChannelToLinear(g);
  const lb = srgbChannelToLinear(b);

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  return {
    L: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  };
}

function oklabToLinearRgb({ L, a, b }) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return {
    lr: +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    lg: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    lb: -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  };
}

function inSrgbGamut({ lr, lg, lb }) {
  const eps = 1e-6;
  return lr >= -eps && lr <= 1 + eps && lg >= -eps && lg <= 1 + eps && lb >= -eps && lb <= 1 + eps;
}

export function oklabToRgb(lab) {
  const L = clamp01(lab.L);
  const direct = oklabToLinearRgb({ L, a: lab.a, b: lab.b });
  let linear = direct;
  if (!inSrgbGamut(direct)) {
    // Chroma binary-search gamut mapping preserves OKLab hue and lightness cleanly.
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 16; i++) {
      const mid = (lo + hi) / 2;
      const candidate = oklabToLinearRgb({ L, a: lab.a * mid, b: lab.b * mid });
      if (inSrgbGamut(candidate)) {
        lo = mid;
        linear = candidate;
      } else {
        hi = mid;
      }
    }
  }
  return {
    r: linearToSrgbChannel(linear.lr),
    g: linearToSrgbChannel(linear.lg),
    b: linearToSrgbChannel(linear.lb),
  };
}

export function hexToOklab(hex) {
  return rgbToOklab(hexToRgb(hex));
}

export function oklabToHex(lab) {
  return rgbToHex(oklabToRgb(lab));
}

export function oklabToOklch({ L, a, b }) {
  const C = Math.hypot(a, b);
  const H = C < 1e-7 ? 0 : (Math.atan2(b, a) * 180 / Math.PI + 360) % 360;
  return { L, C, H };
}

export function oklchToOklab({ L, C, H }) {
  const rad = (H * Math.PI) / 180;
  return { L, a: C * Math.cos(rad), b: C * Math.sin(rad) };
}

export function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const lr = srgbChannelToLinear(r);
  const lg = srgbChannelToLinear(g);
  const lb = srgbChannelToLinear(b);
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

export function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function pickReadableText(bgHex, { dark = '#0B0C0E', light = '#FFFFFF' } = {}) {
  const darkRatio = contrastRatio(dark, bgHex);
  const lightRatio = contrastRatio(light, bgHex);
  return darkRatio >= lightRatio ? normalizeHex(dark) : normalizeHex(light);
}

export function ensureContrast(fgHex, bgHex, minRatio = 4.5) {
  const normalizedFg = normalizeHex(fgHex);
  const normalizedBg = normalizeHex(bgHex);
  if (contrastRatio(normalizedFg, normalizedBg) >= minRatio) {
    return normalizedFg;
  }

  const fgLab = hexToOklab(normalizedFg);
  const bgLum = relativeLuminance(normalizedBg);
  // Move darker on light backgrounds, lighter on dark backgrounds.
  const goDarker = bgLum > 0.179;
  const searchDirection = (targetDarker) => {
    let lo = targetDarker ? 0 : fgLab.L;
    let hi = targetDarker ? fgLab.L : 1;
    let best = null;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      const candidate = oklabToHex({ L: mid, a: fgLab.a, b: fgLab.b });
      if (contrastRatio(candidate, normalizedBg) >= minRatio) {
        best = candidate;
        if (targetDarker) lo = mid;
        else hi = mid;
      } else {
        if (targetDarker) hi = mid;
        else lo = mid;
      }
    }
    return best;
  };

  const primary = searchDirection(goDarker);
  if (primary) return primary;
  const secondary = searchDirection(!goDarker);
  if (secondary) return secondary;
  return pickReadableText(normalizedBg, { dark: '#000000', light: '#FFFFFF' });
}

export function deriveAccentRamp(accentHex) {
  const baseHex = normalizeHex(accentHex);
  const baseLch = oklabToOklch(hexToOklab(baseHex));
  const ramp = {};
  const steps = [];

  for (const target of RAMP_TARGETS) {
    const hex = target.key === '500'
      ? baseHex
      : oklabToHex(oklchToOklab({
        L: target.L,
        C: Math.min(0.28, baseLch.C * target.cScale),
        H: baseLch.H,
      }));
    ramp[target.key] = hex;
    steps.push(hex);
  }
  return { base: baseHex, ramp, steps };
}

export function resolveTheme({ theme = 'clinical-white', accent } = {}) {
  const preset = THEME_PRESETS[theme];
  if (!preset) {
    throw new Error(`Unknown theme preset "${theme}". Available: ${THEME_NAMES.join(', ')}`);
  }

  const accentBase = normalizeHex(accent || preset.accent);
  const { ramp, steps } = deriveAccentRamp(accentBase);

  const ink = ensureContrast(preset.ink, preset.bg, 7.0);
  const muted = ensureContrast(preset.muted, preset.bg, 4.5);
  const surfaceInk = ensureContrast(ink, preset.surface, 7.0);
  const accentTextOnBg = ensureContrast(accentBase, preset.bg, 4.5);
  const accentTextOnSurface = ensureContrast(accentTextOnBg, preset.surface, 4.5);
  const onAccent = ensureContrast(pickReadableText(accentBase), accentBase, 4.5);

  // Badge styling adapts cleanly to dark vs light themes while preserving high readability.
  const badgeBg = preset.isDark ? ramp['700'] : ramp['100'];
  const badgeFg = ensureContrast(preset.isDark ? ramp['100'] : ramp['700'], badgeBg, 4.5);
  const accentSoft = preset.isDark ? ramp['700'] : ramp['50'];
  const accentBorder = preset.isDark ? ramp['500'] : ramp['200'];

  const palette = {
    bg: preset.bg,
    surface: preset.surface,
    surfaceAlt: preset.surfaceAlt,
    ink,
    surfaceInk,
    muted,
    border: preset.border,
    accent: accentBase,
    accentHover: preset.isDark ? ramp['400'] : ramp['600'],
    accentText: accentTextOnSurface,
    onAccent,
    accentSoft,
    accentBorder,
    badgeBg,
    badgeFg,
    shadowColor: preset.shadowColor,
  };

  const cssVars = {
    '--bg': palette.bg,
    '--surface': palette.surface,
    '--surface-alt': palette.surfaceAlt,
    '--ink': palette.ink,
    '--surface-ink': palette.surfaceInk,
    '--muted': palette.muted,
    '--border': palette.border,
    '--accent': palette.accent,
    '--accent-hover': palette.accentHover,
    '--accent-text': palette.accentText,
    '--on-accent': palette.onAccent,
    '--accent-soft': palette.accentSoft,
    '--accent-border': palette.accentBorder,
    '--badge-bg': palette.badgeBg,
    '--badge-fg': palette.badgeFg,
    '--shadow-color': palette.shadowColor,
    '--font-display': preset.fontDisplay,
    '--font-display-serif': preset.fontDisplaySerif || LUXURY_FONT_STACKS.displaySerif,
    '--font-sans': preset.fontSans,
    '--font-mono': preset.fontMono,
    '--accent-50': ramp['50'],
    '--accent-100': ramp['100'],
    '--accent-200': ramp['200'],
    '--accent-300': ramp['300'],
    '--accent-400': ramp['400'],
    '--accent-500': ramp['500'],
    '--accent-600': ramp['600'],
    '--accent-700': ramp['700'],
  };

  return {
    name: preset.name,
    label: preset.label,
    isDark: preset.isDark,
    palette,
    ramp,
    steps,
    contrast: {
      inkOnBg: Number(contrastRatio(ink, palette.bg).toFixed(2)),
      mutedOnBg: Number(contrastRatio(muted, palette.bg).toFixed(2)),
      accentTextOnBg: Number(contrastRatio(palette.accentText, palette.bg).toFixed(2)),
      onAccent: Number(contrastRatio(palette.onAccent, palette.accent).toFixed(2)),
      badge: Number(contrastRatio(palette.badgeFg, palette.badgeBg).toFixed(2)),
    },
    cssVars,
  };
}

export function themeToCss(resolvedTheme, selector = ':root') {
  const declarations = Object.entries(resolvedTheme.cssVars)
    .map(([key, value]) => `  ${key}: ${value};`)
    .join('\n');
  return `${selector} {\n${declarations}\n}`;
}
