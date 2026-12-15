const BASIS_POINTS = 10_000n;
export const MDE_BPS = 2000;
const MAX_TEST_DAYS = 42n;

export function hundredths(value, label) {
  if (value == null) return null;
  const match = ['number', 'string'].includes(typeof value) && /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) throw new Error(`${label} must be a nonnegative decimal with up to two decimal places.`);
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
}

export function jsonInteger(value) {
  return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value.toString();
}

export function dollars(cents) {
  if (cents == null) return '';
  const amount = BigInt(cents);
  return `${amount / 100n}.${String(amount % 100n).padStart(2, '0')}`;
}

function ceilDivide(numerator, denominator) {
  return (numerator + denominator - 1n) / denominator;
}

function ceilSquareRoot(value) {
  if (value < 2n) return value;
  let root = 1n << BigInt(Math.ceil(value.toString(2).length / 2));
  while (true) {
    const next = (root + value / root) / 2n;
    if (next >= root) return root * root === value ? root : root + 1n;
    root = next;
  }
}

export function experimentCapacity(sessions, baselineBps) {
  const scale = BASIS_POINTS ** 2n;
  const p0 = (baselineBps ?? 0n) * BASIS_POINTS;
  const p1 = (baselineBps ?? 0n) * (BASIS_POINTS + BigInt(MDE_BPS));
  const canSize = p0 > 0n && p1 < scale;
  let perVariant = null;
  let days = null;
  if (canSize) {
    const pooled = p0 + p1;
    // Equal arms, two-sided 5% significance, 80% power. The variances share denominator 2 × scale².
    const a = 196n ** 2n * pooled * (2n * scale - pooled);
    const b = 84n ** 2n * 2n * (p0 * (scale - p0) + p1 * (scale - p1));
    // The final divisor is an integer, so ceiling the radical first preserves the exact final ceiling.
    perVariant = ceilDivide(a + b + ceilSquareRoot(4n * a * b), 20_000n * (p1 - p0) ** 2n);
    if (sessions > 0) days = ceilDivide(perVariant * 2n * 30n, BigInt(sessions));
  }
  const supportsSplit = days !== null && days <= MAX_TEST_DAYS;
  const reason = baselineBps == null || sessions == null ? 'Add monthly sessions and the baseline purchase rate to estimate runtime.'
    : sessions === 0 ? 'No eligible sessions were reported.'
      : !canSize ? 'The baseline and target rates must both be between 0% and 100%.'
        : supportsSplit ? 'The projected sample fits within six weeks. Run across at least two full weekly cycles and allow purchases to mature.'
          : 'The projected sample takes over six weeks. Ship one change at a time and compare comparable periods. That comparison cannot establish causality.';
  return {
    relativeMdePct: MDE_BPS / 100,
    targetConversionRatePct: canSize ? Number(p1) / 1e6 : null,
    confidenceLevelPct: 95,
    powerPct: 80,
    trafficSplit: '50/50',
    sessionsPerVariant: perVariant === null ? null : jsonInteger(perVariant),
    totalSessionsRequired: perVariant === null ? null : jsonInteger(perVariant * 2n),
    estimatedRuntimeDays: days === null ? null : jsonInteger(days),
    maxSplitRuntimeDays: Number(MAX_TEST_DAYS),
    recommendedMethod: supportsSplit ? 'ab-test' : days === null ? 'measure-baseline' : 'sequential-ship-and-measure',
    reason,
  };
}

export function modeledGmv(sessions, baselineBps, averageOrderCents, liftBps = null) {
  if ([sessions, baselineBps, averageOrderCents].some(value => value === null)) return null;
  const effectiveLift = BigInt(liftBps ?? 10_000);
  const modeledRate = baselineBps * effectiveLift;
  const remainingRate = (BASIS_POINTS - baselineBps) * BASIS_POINTS;
  const delta = liftBps === null || modeledRate <= remainingRate ? modeledRate : remainingRate;
  const denominator = BASIS_POINTS ** 2n;
  const numerator = BigInt(sessions) * delta * averageOrderCents;
  return jsonInteger((numerator + denominator / 2n) / denominator);
}
