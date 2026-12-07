// Browser-injectable and pure-Node geometric layout guard for visual e-commerce skills.
// Detects text overflow, element collisions (> 4px^2), TikTok 9:16 safe-zone intrusion,
// and provides bounded auto-fit headline scaling (>= 0.78x).

export const DEFAULT_GUARD_OPTIONS = Object.freeze({
  overflowTolerancePx: 2,
  minCollisionAreaPx2: 4,
  tiktokBottomRatio: 0.18,
  tiktokRightRatio: 0.15,
  safeZoneTolerancePx: 2,
  autoFitMinScale: 0.78,
  autoFitStep: 0.02,
  checkSlotCollisions: true,
});

export function rectIntersection(a, b) {
  const left = Math.max(a.left, b.left);
  const top = Math.max(a.top, b.top);
  const right = Math.min(a.right, b.right);
  const bottom = Math.min(a.bottom, b.bottom);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  return {
    left,
    top,
    right,
    bottom,
    width,
    height,
    area: width * height,
  };
}

export function normalizeRect(raw) {
  const left = Number(raw.left ?? raw.x ?? 0);
  const top = Number(raw.top ?? raw.y ?? 0);
  const width = Number(raw.width ?? Math.max(0, (raw.right ?? left) - left));
  const height = Number(raw.height ?? Math.max(0, (raw.bottom ?? top) - top));
  return {
    left,
    top,
    right: Number(raw.right ?? left + width),
    bottom: Number(raw.bottom ?? top + height),
    width,
    height,
  };
}

export function isBoxVisible(box) {
  if (!box) return false;
  if (box.visible === false) return false;
  const r = normalizeRect(box.rect || box);
  return r.width > 0.5 && r.height > 0.5;
}

export function evaluateLayoutSnapshot(snapshot, userOptions = {}) {
  const opts = { ...DEFAULT_GUARD_OPTIONS, ...userOptions };
  const canvas = normalizeRect(snapshot.canvas || { left: 0, top: 0, width: 1080, height: 1080 });
  const safeZone = userOptions.safeZone ?? snapshot.safeZone ?? '';
  const textElements = Array.isArray(snapshot.textElements) ? snapshot.textElements : [];
  const guardBoxes = Array.isArray(snapshot.guardBoxes) ? snapshot.guardBoxes : [];
  const coreElements = Array.isArray(snapshot.coreElements) ? snapshot.coreElements : [];
  const autoFit = Array.isArray(snapshot.autoFit) ? snapshot.autoFit : [];

  const overflows = [];
  for (const el of textElements) {
    if (!isBoxVisible(el)) continue;
    const scrollW = Number(el.scrollWidth ?? 0);
    const clientW = Number(el.clientWidth ?? 0);
    const scrollH = Number(el.scrollHeight ?? 0);
    const clientH = Number(el.clientHeight ?? 0);
    const overflowX = Math.max(0, scrollW - clientW);
    const overflowY = Math.max(0, scrollH - clientH);
    const rect = normalizeRect(el.rect || el);
    const clippedLeft = Math.max(0, canvas.left - rect.left);
    const clippedTop = Math.max(0, canvas.top - rect.top);
    const clippedRight = Math.max(0, rect.right - canvas.right);
    const clippedBottom = Math.max(0, rect.bottom - canvas.bottom);
    const outOfCanvas = Math.max(clippedLeft, clippedTop, clippedRight, clippedBottom);

    if (overflowX > opts.overflowTolerancePx || overflowY > opts.overflowTolerancePx || outOfCanvas > opts.overflowTolerancePx) {
      overflows.push({
        selector: el.selector,
        text: String(el.text || '').slice(0, 80),
        scrollWidth: scrollW,
        clientWidth: clientW,
        scrollHeight: scrollH,
        clientHeight: clientH,
        overflowX: Number(overflowX.toFixed(1)),
        overflowY: Number(overflowY.toFixed(1)),
        outOfCanvas: Number(outOfCanvas.toFixed(1)),
      });
    }
  }

  const collisions = [];
  const visibleBoxes = guardBoxes.filter(box => isBoxVisible(box) && !box.allowOverlap);
  const seenPairs = new Set();

  for (let i = 0; i < visibleBoxes.length; i++) {
    for (let j = i + 1; j < visibleBoxes.length; j++) {
      const a = visibleBoxes[i];
      const b = visibleBoxes[j];
      // Ignore ancestor-descendant relationships (e.g., text slot nested inside a card box).
      if (a.ancestors?.includes(b.id) || b.ancestors?.includes(a.id)) continue;
      if (!opts.checkSlotCollisions && (!a.isGuardBox || !b.isGuardBox)) continue;
      const pairKey = a.selector < b.selector ? `${a.selector}::${b.selector}` : `${b.selector}::${a.selector}`;
      if (seenPairs.has(pairKey)) continue;

      const inter = rectIntersection(normalizeRect(a.rect || a), normalizeRect(b.rect || b));
      if (inter.area > opts.minCollisionAreaPx2) {
        seenPairs.add(pairKey);
        collisions.push({
          selectorA: a.selector,
          selectorB: b.selector,
          overlapArea: Number(inter.area.toFixed(2)),
          overlapWidth: Number(inter.width.toFixed(2)),
          overlapHeight: Number(inter.height.toFixed(2)),
          intersection: {
            left: Number(inter.left.toFixed(1)),
            top: Number(inter.top.toFixed(1)),
            right: Number(inter.right.toFixed(1)),
            bottom: Number(inter.bottom.toFixed(1)),
          },
        });
      }
    }
  }

  const safeZoneViolations = [];
  if (safeZone === 'tiktok-9x16') {
    const safeBottom = canvas.top + canvas.height * (1 - opts.tiktokBottomRatio);
    const safeRight = canvas.left + canvas.width * (1 - opts.tiktokRightRatio);
    const candidates = coreElements.length
      ? coreElements
      : [...guardBoxes, ...textElements];
    const seenSelectors = new Set();

    for (const el of candidates) {
      if (!isBoxVisible(el) || el.safeZoneIgnore) continue;
      if (seenSelectors.has(el.selector)) continue;
      seenSelectors.add(el.selector);

      const rect = normalizeRect(el.rect || el);
      const bottomIntrusion = rect.bottom - safeBottom;
      const rightIntrusion = rect.right - safeRight;
      const zones = [];
      if (bottomIntrusion > opts.safeZoneTolerancePx) {
        zones.push({ zone: 'bottom-18%', intrusionPx: Number(bottomIntrusion.toFixed(1)) });
      }
      if (rightIntrusion > opts.safeZoneTolerancePx) {
        zones.push({ zone: 'right-15%', intrusionPx: Number(rightIntrusion.toFixed(1)) });
      }
      if (zones.length) {
        safeZoneViolations.push({
          selector: el.selector,
          safeZone: 'tiktok-9x16',
          zones,
          rect: {
            left: Number(rect.left.toFixed(1)),
            top: Number(rect.top.toFixed(1)),
            right: Number(rect.right.toFixed(1)),
            bottom: Number(rect.bottom.toFixed(1)),
          },
          bounds: {
            safeBottom: Number(safeBottom.toFixed(1)),
            safeRight: Number(safeRight.toFixed(1)),
          },
        });
      }
    }
  }

  const totalIssues = overflows.length + collisions.length + safeZoneViolations.length;
  return {
    ok: totalIssues === 0,
    canvas: {
      width: Number(canvas.width.toFixed(1)),
      height: Number(canvas.height.toFixed(1)),
      safeZone: safeZone || null,
    },
    overflows,
    collisions,
    safeZoneViolations,
    autoFit,
    summary: {
      overflowCount: overflows.length,
      collisionCount: collisions.length,
      safeZoneViolationCount: safeZoneViolations.length,
      totalIssues,
    },
  };
}

// Pure calculation helper for autoFitHeadlines step-down scaling (unit-testable in Node).
export function computeAutoFitScale(measureFn, originalFontSize, { minScale = 0.78, step = 0.02, tolerancePx = 2 } = {}) {
  let scale = 1;
  let metrics = measureFn(originalFontSize);
  const overflows = m => (m.scrollWidth > m.clientWidth + tolerancePx) || (m.scrollHeight > m.clientHeight + tolerancePx);
  if (!overflows(metrics)) {
    return {
      originalFontSize,
      fittedFontSize: originalFontSize,
      scale: 1,
      resolved: true,
    };
  }
  while (scale - step >= minScale - 1e-6) {
    scale = Number(Math.max(minScale, scale - step).toFixed(4));
    const candidateSize = Number((originalFontSize * scale).toFixed(2));
    metrics = measureFn(candidateSize);
    if (!overflows(metrics)) {
      return {
        originalFontSize,
        fittedFontSize: candidateSize,
        scale,
        resolved: true,
      };
    }
    if (scale <= minScale + 1e-6) break;
  }
  return {
    originalFontSize,
    fittedFontSize: Number((originalFontSize * minScale).toFixed(2)),
    scale: minScale,
    resolved: !overflows(metrics),
  };
}

// Self-contained browser script injected into Playwright pages.
// Exposes window.__vskLayoutGuard = { autoFitHeadlines, collectSnapshot, run }.
export const LAYOUT_GUARD_BROWSER_SCRIPT = `
(() => {
  function cssPath(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '#' + el.id;
    const slot = el.getAttribute('data-slot');
    if (slot) return el.tagName.toLowerCase() + '[data-slot="' + slot + '"]';
    const box = el.getAttribute('data-guard-box');
    if (box) return el.tagName.toLowerCase() + '[data-guard-box="' + box + '"]';
    const text = el.getAttribute('data-guard-text');
    if (text) return el.tagName.toLowerCase() + '[data-guard-text="' + text + '"]';
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && cur !== document.body && cur !== document.documentElement) {
      let part = cur.tagName.toLowerCase();
      if (cur.id) {
        parts.unshift('#' + cur.id);
        break;
      }
      const cls = typeof cur.className === 'string'
        ? cur.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2)
        : [];
      if (cls.length) part += '.' + cls.join('.');
      const parent = cur.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter(c => c.tagName === cur.tagName);
        if (siblings.length > 1) {
          part += ':nth-of-type(' + (siblings.indexOf(cur) + 1) + ')';
        }
      }
      parts.unshift(part);
      cur = parent;
    }
    return parts.join(' > ');
  }

  function isVisible(el) {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0.5 && rect.height > 0.5;
  }

  function toPlainRect(rect) {
    return {
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
    };
  }

  function autoFitHeadlines(options = {}) {
    const minScale = typeof options.autoFitMinScale === 'number' ? options.autoFitMinScale : 0.78;
    const step = typeof options.autoFitStep === 'number' ? options.autoFitStep : 0.02;
    const tolerance = typeof options.overflowTolerancePx === 'number' ? options.overflowTolerancePx : 2;
    const selector = options.selector || '[data-auto-fit-text], h1[data-slot], h2[data-slot], [data-guard-text][data-auto-fit="true"], [data-slot="headline"], [data-slot="title"]';
    const elements = Array.from(document.querySelectorAll(selector));
    const adjustments = [];

    for (const el of elements) {
      if (!isVisible(el)) continue;
      const computed = window.getComputedStyle(el);
      const originalFontSize = parseFloat(el.dataset.vskOrigFontSize || computed.fontSize);
      if (!Number.isFinite(originalFontSize) || originalFontSize <= 0) continue;
      el.dataset.vskOrigFontSize = String(originalFontSize);

      const hasOverflow = () => (el.scrollWidth > el.clientWidth + tolerance) || (el.scrollHeight > el.clientHeight + tolerance);
      if (!hasOverflow()) continue;

      let scale = 1;
      let fitted = originalFontSize;
      while (scale - step >= minScale - 1e-6) {
        scale = Number(Math.max(minScale, scale - step).toFixed(4));
        fitted = Number((originalFontSize * scale).toFixed(2));
        el.style.fontSize = fitted + 'px';
        if (!hasOverflow()) break;
        if (scale <= minScale + 1e-6) break;
      }
      adjustments.push({
        selector: cssPath(el),
        originalFontSize,
        fittedFontSize: fitted,
        scale,
        resolved: !hasOverflow(),
      });
    }
    return adjustments;
  }

  function collectSnapshot(options = {}) {
    const rootEl = document.querySelector('[data-canvas], .vsk-canvas, main[data-ratio]') || document.documentElement;
    const rootRect = rootEl === document.documentElement
      ? { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight, width: window.innerWidth, height: window.innerHeight }
      : toPlainRect(rootEl.getBoundingClientRect());
    const safeZoneEl = document.querySelector('[data-safe-zone]');
    const safeZone = options.safeZone
      || (safeZoneEl ? safeZoneEl.getAttribute('data-safe-zone') : '')
      || document.documentElement.getAttribute('data-safe-zone')
      || (document.body ? document.body.getAttribute('data-safe-zone') : '')
      || '';

    const textNodes = Array.from(document.querySelectorAll('[data-slot], [data-guard-text]'));
    const textElements = textNodes.map(el => ({
      selector: cssPath(el),
      text: (el.innerText || el.textContent || '').trim().slice(0, 100),
      visible: isVisible(el),
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      rect: toPlainRect(el.getBoundingClientRect()),
      safeZoneIgnore: el.getAttribute('data-safe-zone-ignore') === 'true',
    }));

    const boxNodeSet = new Set([
      ...Array.from(document.querySelectorAll('[data-guard-box]')),
      ...Array.from(document.querySelectorAll('[data-slot]')),
    ]);
    const boxNodes = Array.from(boxNodeSet);
    const idMap = new WeakMap();
    boxNodes.forEach((el, idx) => idMap.set(el, 'box-' + idx));

    const guardBoxes = boxNodes.map(el => {
      const ancestors = [];
      let cur = el.parentElement;
      while (cur) {
        if (idMap.has(cur)) ancestors.push(idMap.get(cur));
        cur = cur.parentElement;
      }
      return {
        id: idMap.get(el),
        selector: cssPath(el),
        isGuardBox: el.hasAttribute('data-guard-box'),
        visible: isVisible(el),
        allowOverlap: el.getAttribute('data-guard-allow-overlap') === 'true',
        safeZoneIgnore: el.getAttribute('data-safe-zone-ignore') === 'true',
        ancestors,
        rect: toPlainRect(el.getBoundingClientRect()),
      };
    });

    const coreNodes = Array.from(document.querySelectorAll('[data-guard-core], [data-guard-box], [data-slot], [data-guard-text]'));
    const coreElements = coreNodes.map(el => ({
      selector: cssPath(el),
      visible: isVisible(el),
      safeZoneIgnore: el.getAttribute('data-safe-zone-ignore') === 'true',
      rect: toPlainRect(el.getBoundingClientRect()),
    }));

    return {
      canvas: rootRect,
      safeZone,
      textElements,
      guardBoxes,
      coreElements,
    };
  }

  window.__vskLayoutGuard = { autoFitHeadlines, collectSnapshot };
})();
`;

export function formatGuardReport(report) {
  if (report.ok) {
    return `Layout Guard PASS (${report.canvas.width}x${report.canvas.height}${report.canvas.safeZone ? ' · ' + report.canvas.safeZone : ''})`;
  }
  const lines = [`Layout Guard FAIL (${report.summary.totalIssues} issue${report.summary.totalIssues === 1 ? '' : 's'})`];
  for (const item of report.overflows) {
    lines.push(`  [overflow] ${item.selector}: dx=${item.overflowX}px dy=${item.overflowY}px out=${item.outOfCanvas}px ("${item.text}")`);
  }
  for (const item of report.collisions) {
    lines.push(`  [collision] ${item.selectorA} <-> ${item.selectorB}: overlap=${item.overlapArea}px^2 (${item.overlapWidth}x${item.overlapHeight})`);
  }
  for (const item of report.safeZoneViolations) {
    const desc = item.zones.map(z => `${z.zone} (+${z.intrusionPx}px)`).join(', ');
    lines.push(`  [safe-zone:${item.safeZone}] ${item.selector}: intrudes ${desc}`);
  }
  return lines.join('\n');
}

export async function runLayoutGuardInPage(page, options = {}) {
  await page.evaluate(LAYOUT_GUARD_BROWSER_SCRIPT);
  let autoFit = [];
  if (options.autoFit) {
    autoFit = await page.evaluate((opts) => window.__vskLayoutGuard.autoFitHeadlines(opts), options);
  }
  const snapshot = await page.evaluate((opts) => window.__vskLayoutGuard.collectSnapshot(opts), options);
  snapshot.autoFit = autoFit;
  return evaluateLayoutSnapshot(snapshot, options);
}
