#!/usr/bin/env node
// Meta, Google & TikTok Ads ROAS & Creative Fatigue Audit — 100% offline, zero dependencies.
// Exact BigInt integer-cent monetary accounting, prototype-safe RFC-4180 CSV parser,
// formula-injection-safe CSV export, and editorial executive HTML dashboard.

import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';

const MAX_INPUT_BYTES = 5 * 1024 * 1024;
const MAX_DATA_ROWS = 10_000;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const USAGE = `Usage: node scripts/run.mjs --input <path> --out <dir> [options]

Options:
  --input <path>               Path to campaign/ad-set CSV export (required)
  --out <dir>                  Fresh output directory (required)
  --gross-margin <pct>         Product gross margin % for contribution profit (default: 65)
  --target-roas <num>          Target ROAS multiplier for scaling winners (default: 2.5)
  --wasted-threshold <amount>  Min spend with 0 conversions for Kill List (default: 150)
  --fatigue-frequency <num>    Frequency threshold for creative fatigue alerts (default: 3.2)
  --min-ctr <pct>              Min CTR % benchmark for creative fatigue alerts (default: 1.1)
  --store-revenue <amount>     Optional total store net sales for blended Store MER
  --currency <ISO-4217>        3-letter currency code (default: USD)
  --help                       Show this help message
`;

const HEADER_ALIASES = Object.freeze({
  date: ['date', 'day', 'reporting_starts', 'reporting starts', 'reporting_ends', 'reporting ends', 'stat_time_day'],
  channel: ['channel', 'platform', 'ad_platform', 'source', 'network', 'media_channel'],
  campaign_id: ['campaign_id', 'campaign id', 'campaignid', 'campaign_code'],
  campaign_name: ['campaign_name', 'campaign name', 'campaign'],
  ad_set_name: ['ad_set_name', 'ad set name', 'ad_group_name', 'ad group name', 'ad group', 'adgroup_name', 'asset group', 'asset_group'],
  creative_name: ['creative_name', 'ad_name', 'ad name', 'creative', 'ad', 'product_group', 'product group', 'headline'],
  funnel_stage: ['funnel_stage', 'funnel', 'stage', 'objective', 'campaign_type'],
  impressions: ['impressions', 'impr', 'impr.', 'views'],
  reach: ['reach', 'unique_reach', 'people_reached'],
  clicks: ['clicks', 'link_clicks', 'link clicks', 'clicks (all)', 'clicks (destination)', 'outbound_clicks'],
  spend: ['spend', 'amount_spent', 'amount spent', 'amount spent (usd)', 'cost', 'total_cost', 'total cost', 'ad_spend'],
  conversions: ['conversions', 'purchases', 'results', 'website_purchases', 'website purchases', 'conv', 'conv.', 'complete_payment', 'orders'],
  revenue: ['revenue', 'purchase_conversion_value', 'purchase conversion value', 'purchases conversion value', 'conversion_value', 'conversion value', 'conv. value', 'conv_value', 'complete_payment_value', 'value'],
  frequency: ['frequency', 'freq', 'avg. impr. freq. per user', 'avg_frequency'],
});

const CHANNEL_META = Object.freeze({
  'Meta Ads': { short: 'Meta', color: '#818CF8', soft: 'rgba(129, 140, 248, 0.14)' },
  'Google Ads': { short: 'Google', color: '#38BDF8', soft: 'rgba(56, 189, 248, 0.14)' },
  'TikTok Ads': { short: 'TikTok', color: '#FB7185', soft: 'rgba(251, 113, 133, 0.14)' },
  'Other Paid': { short: 'Other', color: '#A78BFA', soft: 'rgba(167, 139, 250, 0.14)' },
});

function parsePositiveNumber(raw, flagName, { min = 0, max = 1e9, allowZero = false } = {}) {
  const num = Number(raw);
  if (typeof raw !== 'string' || !raw.trim() || !Number.isFinite(num) || num > max || (allowZero ? num < min : num <= min)) {
    throw new Error(`Invalid value for ${flagName}: ${raw}`);
  }
  return num;
}

function parseArgs(argv) {
  const opts = {
    input: '',
    out: '',
    grossMarginPct: 65,
    targetRoas: 2.5,
    wastedThresholdUsd: 150,
    fatigueFrequency: 3.2,
    minCtrPct: 1.1,
    storeRevenueRaw: '',
    currency: 'USD',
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
      if (val === undefined || val.startsWith('--')) throw new Error(`Missing value for ${flag}`);
      return val;
    };

    switch (flag) {
      case '--input': opts.input = next(); break;
      case '--out': opts.out = next(); break;
      case '--gross-margin': opts.grossMarginPct = parsePositiveNumber(next(), '--gross-margin', { min: 1, max: 99 }); break;
      case '--target-roas': opts.targetRoas = parsePositiveNumber(next(), '--target-roas', { min: 0.1, max: 100 }); break;
      case '--wasted-threshold': opts.wastedThresholdUsd = parsePositiveNumber(next(), '--wasted-threshold', { min: 0, max: 1e7, allowZero: true }); break;
      case '--fatigue-frequency': opts.fatigueFrequency = parsePositiveNumber(next(), '--fatigue-frequency', { min: 1, max: 100 }); break;
      case '--min-ctr': opts.minCtrPct = parsePositiveNumber(next(), '--min-ctr', { min: 0.05, max: 50 }); break;
      case '--store-revenue': opts.storeRevenueRaw = next(); break;
      case '--currency': {
        const code = next().trim().toUpperCase();
        if (!/^[A-Z]{3}$/.test(code) || !Intl.supportedValuesOf('currency').includes(code)) {
          throw new Error(`Invalid ISO-4217 currency code: ${code}`);
        }
        opts.currency = code;
        break;
      }
      default:
        throw new Error(`Unknown argument: ${token}\n${USAGE}`);
    }
  }

  if (!opts.help && (!opts.input || !opts.out)) {
    throw new Error(USAGE.trim());
  }
  return opts;
}

// ============================================================================
// Exact BigInt Integer-Cent Monetary Math
// ============================================================================

function parseMoneyToCents(raw, fieldName) {
  const cleaned = String(raw ?? '').trim().replace(/^[$€£¥]\s*/, '').replace(/\s*(?:USD|EUR|GBP|CAD|AUD)$/i, '').replace(/,/g, '');
  if (!cleaned) return 0n;
  const match = cleaned.match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) {
    throw new Error(`Invalid monetary value for ${fieldName}: "${raw}"`);
  }
  const whole = BigInt(match[1]);
  const fracRaw = match[2] ?? '';
  if (fracRaw.length <= 2) {
    const centsPart = BigInt(fracRaw.padEnd(2, '0'));
    return whole * 100n + centsPart;
  }
  // Exact half-up rounding for sub-cent precision (e.g. Google Ads micro-currency exports)
  const firstTwo = BigInt(fracRaw.slice(0, 2));
  const roundUp = Number(fracRaw[2]) >= 5 ? 1n : 0n;
  return whole * 100n + firstTwo + roundUp;
}

function parseNonNegBigInt(raw, fieldName) {
  const cleaned = String(raw ?? '').trim().replace(/,/g, '');
  if (!cleaned || cleaned === '--' || cleaned === '-') return 0n;
  // Allow decimal integers like "12.00" from Google Ads fractional conversions rounded to nearest whole or keep clean integer
  if (/^\d+$/.test(cleaned)) return BigInt(cleaned);
  const dec = cleaned.match(/^(\d+)\.(\d+)$/);
  if (dec) {
    const whole = BigInt(dec[1]);
    return Number(dec[2][0]) >= 5 ? whole + 1n : whole;
  }
  throw new Error(`Invalid integer value for ${fieldName}: "${raw}"`);
}

function parseDecimalHundredths(raw, fieldName) {
  const cleaned = String(raw ?? '').trim().replace(/,/g, '').replace(/%$/, '');
  if (!cleaned || cleaned === '--' || cleaned === '-') return 0n;
  const match = cleaned.match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) throw new Error(`Invalid decimal value for ${fieldName}: "${raw}"`);
  const whole = BigInt(match[1]);
  const frac = match[2] ?? '';
  if (frac.length <= 2) return whole * 100n + BigInt(frac.padEnd(2, '0'));
  const roundUp = Number(frac[2]) >= 5 ? 1n : 0n;
  return whole * 100n + BigInt(frac.slice(0, 2)) + roundUp;
}

function divRoundHalfUp(numerator, denominator) {
  if (denominator === 0n) return 0n;
  const negative = (numerator < 0n) !== (denominator < 0n);
  const a = numerator < 0n ? -numerator : numerator;
  const b = denominator < 0n ? -denominator : denominator;
  const q = (a + b / 2n) / b;
  return negative ? -q : q;
}

function centsToNumber(centsBig) {
  const num = Number(centsBig);
  if (!Number.isSafeInteger(num)) {
    throw new Error('Monetary total exceeded safe integer range');
  }
  return num;
}

function centsToDollars(centsBig) {
  return Number((Number(centsBig) / 100).toFixed(2));
}

function hundredthsToNumber(hBig) {
  return Number((Number(hBig) / 100).toFixed(2));
}

function formatMoney(centsBig, currency = 'USD', { signed = false } = {}) {
  const isNeg = centsBig < 0n;
  const abs = isNeg ? -centsBig : centsBig;
  const formatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(abs) / 100);
  if (isNeg) return '-' + formatted;
  if (signed && centsBig > 0n) return '+' + formatted;
  return formatted;
}

function formatCompactMoney(centsBig, currency = 'USD') {
  const isNeg = centsBig < 0n;
  const absDollars = Number(isNeg ? -centsBig : centsBig) / 100;
  if (absDollars >= 1000) {
    const formatted = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 1,
    }).format(absDollars / 1000) + 'k';
    return isNeg ? '-' + formatted : formatted;
  }
  return formatMoney(centsBig, currency);
}

function formatInt(bigVal) {
  return new Intl.NumberFormat('en-US').format(Number(bigVal));
}

// ============================================================================
// Prototype-Safe RFC-4180 CSV Parser & Platform Alias Mapper
// ============================================================================

function parseRfc4180Rows(text) {
  const input = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let value = '';
  let state = 'field';

  const pushField = () => {
    row.push(value);
    value = '';
    state = 'field';
  };

  const endRow = () => {
    pushField();
    if (row.length > 1 || row[0] !== '') rows.push(row);
    row = [];
  };

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (state === 'quoted') {
      if (ch !== '"') value += ch;
      else if (input[i + 1] === '"') { value += '"'; i++; }
      else state = 'closed';
    } else if (ch === ',') {
      pushField();
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++;
      endRow();
    } else if (ch === '"' && state === 'field' && value === '') {
      state = 'quoted';
    } else if (state === 'closed' || ch === '"') {
      throw new Error(`Malformed CSV field near row ${rows.length + 1}`);
    } else {
      value += ch;
    }
  }
  if (state === 'quoted') throw new Error('Unclosed quoted CSV field');
  endRow();
  return rows;
}

function normalizeHeaderKey(raw) {
  return String(raw ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function resolveCanonicalField(rawHeader) {
  const key = normalizeHeaderKey(rawHeader);
  if (!key || FORBIDDEN_KEYS.has(key)) return null;
  for (const [canonical, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.includes(key)) return canonical;
  }
  return null;
}

function normalizeChannel(rawChannel, headerText) {
  const val = String(rawChannel ?? '').trim().toLowerCase();
  if (val.includes('meta') || val.includes('facebook') || val.includes('instagram') || val === 'fb' || val === 'ig') {
    return 'Meta Ads';
  }
  if (val.includes('google') || val.includes('youtube') || val.includes('pmax') || val.includes('adwords') || val === 'gads') {
    return 'Google Ads';
  }
  if (val.includes('tiktok') || val === 'tt') {
    return 'TikTok Ads';
  }
  if (!val) {
    const h = headerText.toLowerCase();
    if (h.includes('amount spent') || h.includes('ad set name')) return 'Meta Ads';
    if (h.includes('complete_payment') || h.includes('complete payment')) return 'TikTok Ads';
    if (h.includes('impr.') || h.includes('conv. value')) return 'Google Ads';
    return 'Other Paid';
  }
  return String(rawChannel).trim();
}

function normalizeFunnelStage(rawStage, campaignName) {
  const val = String(rawStage ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (['prospecting', 'retargeting', 'brand_search', 'shopping', 'retention'].includes(val)) return val;
  const name = String(campaignName ?? '').toLowerCase();
  if (name.includes('brand') && name.includes('search')) return 'brand_search';
  if (name.includes('retarget') || name.includes('remarket') || name.includes('abandon')) return 'retargeting';
  if (name.includes('shopping') || name.includes('pmax') || name.includes('gmv max') || name.includes('dpa')) return 'shopping';
  if (name.includes('retention') || name.includes('vip') || name.includes('restock') || name.includes('loyalty')) return 'retention';
  return 'prospecting';
}

function parseIsoDate(raw, rowNum) {
  const val = String(raw ?? '').trim();
  if (!val) throw new Error(`Missing date on row ${rowNum}`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    const ts = Date.parse(val);
    if (!Number.isFinite(ts) || new Date(ts).toISOString().slice(0, 10) !== val) {
      throw new Error(`Invalid calendar date on row ${rowNum}: "${val}"`);
    }
    return val;
  }
  // Support YYYY/MM/DD or MM/DD/YYYY in native platform exports
  const slash = val.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  if (slash) return `${slash[1]}-${slash[2]}-${slash[3]}`;
  throw new Error(`Invalid ISO date (expected YYYY-MM-DD) on row ${rowNum}: "${val}"`);
}

function parseCampaignCsv(text) {
  const rawRows = parseRfc4180Rows(text);
  if (!rawRows.length) throw new Error('CSV input is empty');

  // Skip optional Google Ads 1-2 line report title preamble before actual header row
  let headerRowIdx = 0;
  while (headerRowIdx < Math.min(rawRows.length, 4) && rawRows[headerRowIdx].length <= 2) {
    headerRowIdx++;
  }
  const headers = rawRows[headerRowIdx];
  if (!headers || headers.length < 4) {
    throw new Error('CSV must include a valid header row with campaign performance columns');
  }

  const headerText = headers.join(' | ');
  const columnMap = Object.create(null);
  const seenRaw = new Set();
  for (let i = 0; i < headers.length; i++) {
    const rawHeader = headers[i].trim();
    if (!rawHeader) throw new Error(`Blank header column at position ${i + 1}`);
    if (FORBIDDEN_KEYS.has(rawHeader)) throw new Error(`Disallowed header name: ${rawHeader}`);
    if (seenRaw.has(rawHeader)) throw new Error(`Duplicate header column: ${rawHeader}`);
    seenRaw.add(rawHeader);
    const canonical = resolveCanonicalField(rawHeader);
    if (canonical && columnMap[canonical] === undefined) {
      columnMap[canonical] = i;
    }
  }

  const requiredCols = ['campaign_name', 'impressions', 'clicks', 'spend', 'conversions', 'revenue'];
  const missing = requiredCols.filter(col => columnMap[col] === undefined);
  if (missing.length) {
    throw new Error(`Missing required column(s): ${missing.join(', ')}`);
  }

  const dataRows = rawRows.slice(headerRowIdx + 1);
  if (!dataRows.length) throw new Error('At least one campaign data record is required');
  if (dataRows.length > MAX_DATA_ROWS) {
    throw new Error(`CSV exceeds maximum row limit (${MAX_DATA_ROWS} rows)`);
  }

  const records = [];
  for (let idx = 0; idx < dataRows.length; idx++) {
    const cells = dataRows[idx];
    const lineNum = headerRowIdx + idx + 2;
    if (cells.length !== headers.length) {
      throw new Error(`Wrong column count on row ${lineNum}: expected ${headers.length}, got ${cells.length}`);
    }
    const get = (field) => (columnMap[field] !== undefined ? String(cells[columnMap[field]] ?? '').trim() : '');
    const campaignName = get('campaign_name');
    if (!campaignName || /^total\b/i.test(campaignName)) continue;

    const channel = normalizeChannel(get('channel'), headerText);
    const date = columnMap.date !== undefined ? parseIsoDate(get('date'), lineNum) : '2026-11-29';
    const campaignId = get('campaign_id') || `${channel.slice(0, 4).toUpperCase()}-${idx + 1}`;
    const adSetName = get('ad_set_name') || campaignName;
    const creativeName = get('creative_name') || adSetName;
    const funnelStage = normalizeFunnelStage(get('funnel_stage'), campaignName);

    const impressions = parseNonNegBigInt(get('impressions'), 'impressions');
    const reach = columnMap.reach !== undefined ? parseNonNegBigInt(get('reach'), 'reach') : 0n;
    const clicks = parseNonNegBigInt(get('clicks'), 'clicks');
    const spendCents = parseMoneyToCents(get('spend'), 'spend');
    const conversions = parseNonNegBigInt(get('conversions'), 'conversions');
    const revenueCents = parseMoneyToCents(get('revenue'), 'revenue');
    let freqHundredths = columnMap.frequency !== undefined ? parseDecimalHundredths(get('frequency'), 'frequency') : 0n;
    if (freqHundredths === 0n && reach > 0n && impressions > 0n) {
      freqHundredths = divRoundHalfUp(impressions * 100n, reach);
    }

    const record = Object.create(null);
    record.date = date;
    record.channel = channel;
    record.campaignId = campaignId;
    record.campaignName = campaignName;
    record.adSetName = adSetName;
    record.creativeName = creativeName;
    record.funnelStage = funnelStage;
    record.impressions = impressions;
    record.reach = reach;
    record.clicks = clicks;
    record.spendCents = spendCents;
    record.conversions = conversions;
    record.revenueCents = revenueCents;
    record.freqHundredths = freqHundredths;
    records.push(record);
  }

  if (!records.length) throw new Error('No valid campaign rows found after filtering summary rows');
  return records;
}

// ============================================================================
// Deterministic Paid Media Analytics Engine (Exact BigInt Accounting)
// ============================================================================

function computeMetrics(agg, grossMarginBps) {
  const roasHundredths = agg.spendCents > 0n ? divRoundHalfUp(agg.revenueCents * 100n, agg.spendCents) : null;
  const grossProfitCents = divRoundHalfUp(agg.revenueCents * grossMarginBps, 10000n);
  const contributionProfitCents = grossProfitCents - agg.spendCents;
  const cpaCents = agg.conversions > 0n ? divRoundHalfUp(agg.spendCents, agg.conversions) : null;
  const cpcCents = agg.clicks > 0n ? divRoundHalfUp(agg.spendCents, agg.clicks) : null;
  const cpmCents = agg.impressions > 0n ? divRoundHalfUp(agg.spendCents * 1000n, agg.impressions) : null;
  const ctrHundredths = agg.impressions > 0n ? divRoundHalfUp(agg.clicks * 10000n, agg.impressions) : null;
  const cvrHundredths = agg.clicks > 0n ? divRoundHalfUp(agg.conversions * 10000n, agg.clicks) : null;
  const avgFreqHundredths = agg.freqWeightImpr > 0n
    ? divRoundHalfUp(agg.freqWeightedSum, agg.freqWeightImpr)
    : 0n;

  return {
    impressions: Number(agg.impressions),
    reach: Number(agg.reach),
    clicks: Number(agg.clicks),
    conversions: Number(agg.conversions),
    spendCents: centsToNumber(agg.spendCents),
    spend: centsToDollars(agg.spendCents),
    revenueCents: centsToNumber(agg.revenueCents),
    revenue: centsToDollars(agg.revenueCents),
    grossProfitCents: centsToNumber(grossProfitCents),
    grossProfit: centsToDollars(grossProfitCents),
    contributionProfitCents: centsToNumber(contributionProfitCents),
    contributionProfit: centsToDollars(contributionProfitCents),
    roas: roasHundredths !== null ? hundredthsToNumber(roasHundredths) : null,
    cpaCents: cpaCents !== null ? centsToNumber(cpaCents) : null,
    cpa: cpaCents !== null ? centsToDollars(cpaCents) : null,
    cpcCents: cpcCents !== null ? centsToNumber(cpcCents) : null,
    cpc: cpcCents !== null ? centsToDollars(cpcCents) : null,
    cpmCents: cpmCents !== null ? centsToNumber(cpmCents) : null,
    cpm: cpmCents !== null ? centsToDollars(cpmCents) : null,
    ctrPct: ctrHundredths !== null ? hundredthsToNumber(ctrHundredths) : null,
    cvrPct: cvrHundredths !== null ? hundredthsToNumber(cvrHundredths) : null,
    frequency: avgFreqHundredths > 0n ? hundredthsToNumber(avgFreqHundredths) : 0,
    _big: {
      spendCents: agg.spendCents,
      revenueCents: agg.revenueCents,
      grossProfitCents,
      contributionProfitCents,
      roasHundredths,
      ctrHundredths,
      avgFreqHundredths,
      impressions: agg.impressions,
      clicks: agg.clicks,
      conversions: agg.conversions,
    },
  };
}

function makeAccumulator() {
  return {
    impressions: 0n,
    reach: 0n,
    clicks: 0n,
    spendCents: 0n,
    conversions: 0n,
    revenueCents: 0n,
    freqWeightedSum: 0n,
    freqWeightImpr: 0n,
  };
}

function addRecordToAccumulator(acc, rec) {
  acc.impressions += rec.impressions;
  acc.reach += rec.reach;
  acc.clicks += rec.clicks;
  acc.spendCents += rec.spendCents;
  acc.conversions += rec.conversions;
  acc.revenueCents += rec.revenueCents;
  if (rec.freqHundredths > 0n && rec.impressions > 0n) {
    acc.freqWeightedSum += rec.freqHundredths * rec.impressions;
    acc.freqWeightImpr += rec.impressions;
  }
}

function analyzeCampaigns(records, opts) {
  const grossMarginBps = BigInt(Math.round(opts.grossMarginPct * 100));
  const breakEvenRoasHundredths = divRoundHalfUp(1000000n, grossMarginBps);
  const breakEvenRoas = hundredthsToNumber(breakEvenRoasHundredths);
  const targetRoasHundredths = BigInt(Math.round(opts.targetRoas * 100));
  const wastedThresholdCents = BigInt(Math.round(opts.wastedThresholdUsd * 100));
  const fatigueFreqHundredths = BigInt(Math.round(opts.fatigueFrequency * 100));
  const minCtrHundredths = BigInt(Math.round(opts.minCtrPct * 100));
  const storeRevenueCents = opts.storeRevenueRaw ? parseMoneyToCents(opts.storeRevenueRaw, '--store-revenue') : null;

  const dates = records.map(r => r.date).sort();
  const period = { start: dates[0], end: dates[dates.length - 1] };

  // 1. Aggregate by unique campaign + ad set + creative unit
  const entityMap = new Map();
  const channelMap = new Map();
  const totalAcc = makeAccumulator();

  for (const rec of records) {
    addRecordToAccumulator(totalAcc, rec);
    const entityKey = `${rec.channel}||${rec.campaignId}||${rec.adSetName}||${rec.creativeName}`;
    if (!entityMap.has(entityKey)) {
      entityMap.set(entityKey, {
        channel: rec.channel,
        campaignId: rec.campaignId,
        campaignName: rec.campaignName,
        adSetName: rec.adSetName,
        creativeName: rec.creativeName,
        funnelStage: rec.funnelStage,
        acc: makeAccumulator(),
      });
    }
    addRecordToAccumulator(entityMap.get(entityKey).acc, rec);

    if (!channelMap.has(rec.channel)) {
      channelMap.set(rec.channel, { channel: rec.channel, acc: makeAccumulator(), entities: [] });
    }
    addRecordToAccumulator(channelMap.get(rec.channel).acc, rec);
  }

  const entities = [];
  for (const item of entityMap.values()) {
    const metrics = computeMetrics(item.acc, grossMarginBps);
    const isKillList = metrics._big.conversions === 0n && metrics._big.spendCents >= wastedThresholdCents;
    const isSevereLoss = !isKillList
      && metrics._big.spendCents >= wastedThresholdCents
      && metrics._big.roasHundredths !== null
      && metrics._big.roasHundredths * 100n < breakEvenRoasHundredths * 70n
      && metrics._big.contributionProfitCents < -10000n;

    const isFatigued = !isKillList
      && metrics._big.impressions > 0n
      && metrics._big.avgFreqHundredths >= fatigueFreqHundredths
      && ((metrics._big.ctrHundredths !== null && metrics._big.ctrHundredths < minCtrHundredths)
        || (metrics._big.roasHundredths !== null && metrics._big.roasHundredths < targetRoasHundredths));

    const fatigueSeverity = !isFatigued
      ? null
      : (metrics._big.avgFreqHundredths >= 420n || metrics._big.contributionProfitCents < 0n ? 'critical' : 'warning');

    const isScaleWinner = !isKillList
      && !isSevereLoss
      && !isFatigued
      && metrics._big.conversions >= 5n
      && metrics._big.contributionProfitCents > 0n
      && metrics._big.roasHundredths !== null
      && metrics._big.roasHundredths >= targetRoasHundredths;

    const isBelowBreakEven = !isKillList
      && !isSevereLoss
      && metrics._big.spendCents > 0n
      && (metrics._big.roasHundredths === null || metrics._big.roasHundredths < breakEvenRoasHundredths);

    let action = 'hold';
    let reason = `Profitable (${metrics.roas !== null ? metrics.roas.toFixed(2) + 'x' : '0.00x'} ROAS) above ${breakEvenRoas.toFixed(2)}x break-even; monitor efficiency.`;

    if (isKillList) {
      action = 'pause';
      reason = `Zero conversions after ${formatMoney(metrics._big.spendCents, opts.currency)} spend (>= ${formatMoney(wastedThresholdCents, opts.currency)} kill threshold).`;
    } else if (isSevereLoss) {
      action = 'pause';
      reason = `Severe loss (${metrics.roas.toFixed(2)}x ROAS vs ${breakEvenRoas.toFixed(2)}x break-even, ${formatMoney(metrics._big.contributionProfitCents, opts.currency)} contribution).`;
    } else if (isFatigued) {
      action = 'refresh';
      reason = `Creative fatigue: ${metrics.frequency.toFixed(2)}x frequency with ${metrics.ctrPct !== null ? metrics.ctrPct.toFixed(2) + '%' : '0%'} CTR and ${metrics.roas !== null ? metrics.roas.toFixed(2) + 'x' : '0x'} ROAS — rotate hook & visual.`;
    } else if (isBelowBreakEven) {
      action = 'refresh';
      reason = `Below break-even ROAS (${metrics.roas !== null ? metrics.roas.toFixed(2) + 'x' : '0.00x'} vs ${breakEvenRoas.toFixed(2)}x) — trim 25% and tighten targeting/offer.`;
    } else if (isScaleWinner) {
      action = 'scale';
      reason = `Top winner (${metrics.roas.toFixed(2)}x ROAS, ${formatMoney(metrics._big.contributionProfitCents, opts.currency, { signed: true })} contribution, healthy frequency) — scale within +30% cap.`;
    }

    const entity = {
      channel: item.channel,
      campaignId: item.campaignId,
      campaignName: item.campaignName,
      adSetName: item.adSetName,
      creativeName: item.creativeName,
      funnelStage: item.funnelStage,
      ...metrics,
      isKillList,
      isFatigued,
      fatigueSeverity,
      action,
      reason,
      budgetDeltaPct: 0,
      budgetDeltaCents: 0,
      budgetDelta: 0,
      proposedSpendCents: metrics.spendCents,
      proposedSpend: metrics.spend,
      _deltaBig: 0n,
      _proposedBig: metrics._big.spendCents,
    };
    entities.push(entity);
    channelMap.get(item.channel).entities.push(entity);
  }

  // 2. Compute exact BigInt budget reallocation plan (reclaimed from pause/refresh -> scaled winners capped at +30%)
  let reclaimedPoolCents = 0n;
  for (const entity of entities) {
    if (entity.action === 'pause') {
      entity.budgetDeltaPct = -100;
      entity._deltaBig = -entity._big.spendCents;
      entity._proposedBig = 0n;
      reclaimedPoolCents += entity._big.spendCents;
    } else if (entity.action === 'refresh') {
      const trim = divRoundHalfUp(entity._big.spendCents * 25n, 100n);
      entity.budgetDeltaPct = -25;
      entity._deltaBig = -trim;
      entity._proposedBig = entity._big.spendCents - trim;
      reclaimedPoolCents += trim;
    }
  }

  const winners = entities
    .filter(e => e.action === 'scale')
    .sort((a, b) => Number(b._big.contributionProfitCents - a._big.contributionProfitCents) || a.campaignId.localeCompare(b.campaignId, 'en'));

  let totalWinnerWeight = 0n;
  const winnerCaps = new Map();
  let totalWinnerCapCents = 0n;
  for (const w of winners) {
    const cap = divRoundHalfUp(w._big.spendCents * 30n, 100n);
    winnerCaps.set(w.campaignId + '||' + w.creativeName, cap);
    totalWinnerCapCents += cap;
    totalWinnerWeight += w._big.contributionProfitCents > 0n ? w._big.contributionProfitCents : 1n;
  }

  let remainingToAllocate = reclaimedPoolCents < totalWinnerCapCents ? reclaimedPoolCents : totalWinnerCapCents;
  let reallocatedToWinnersCents = 0n;
  if (winners.length && remainingToAllocate > 0n) {
    // Proportional allocation weighted by contribution profit, capped at +30% per campaign
    const allocatedMap = new Map(winners.map(w => [w, 0n]));
    let pool = remainingToAllocate;
    for (let pass = 0; pass < 3 && pool > 0n; pass++) {
      const open = winners.filter(w => {
        const cap = winnerCaps.get(w.campaignId + '||' + w.creativeName);
        return allocatedMap.get(w) < cap;
      });
      if (!open.length) break;
      const openWeight = open.reduce((acc, w) => acc + (w._big.contributionProfitCents > 0n ? w._big.contributionProfitCents : 1n), 0n);
      let passUsed = 0n;
      for (const w of open) {
        const cap = winnerCaps.get(w.campaignId + '||' + w.creativeName);
        const room = cap - allocatedMap.get(w);
        const weight = w._big.contributionProfitCents > 0n ? w._big.contributionProfitCents : 1n;
        const share = divRoundHalfUp(pool * weight, openWeight);
        const add = share > room ? room : share;
        if (add > 0n) {
          allocatedMap.set(w, allocatedMap.get(w) + add);
          passUsed += add;
        }
      }
      if (passUsed === 0n) break;
      pool = pool > passUsed ? pool - passUsed : 0n;
    }

    // Apply rounding remainder cent-by-cent to top winner with remaining headroom
    for (const w of winners) {
      if (pool <= 0n) break;
      const cap = winnerCaps.get(w.campaignId + '||' + w.creativeName);
      const room = cap - allocatedMap.get(w);
      if (room > 0n) {
        const extra = pool > room ? room : pool;
        allocatedMap.set(w, allocatedMap.get(w) + extra);
        pool -= extra;
      }
    }

    for (const w of winners) {
      const add = allocatedMap.get(w);
      w._deltaBig = add;
      w._proposedBig = w._big.spendCents + add;
      w.budgetDeltaPct = w._big.spendCents > 0n ? hundredthsToNumber(divRoundHalfUp(add * 10000n, w._big.spendCents)) : 0;
      reallocatedToWinnersCents += add;
    }
  }

  for (const e of entities) {
    e.budgetDeltaCents = centsToNumber(e._deltaBig);
    e.budgetDelta = centsToDollars(e._deltaBig);
    e.proposedSpendCents = centsToNumber(e._proposedBig);
    e.proposedSpend = centsToDollars(e._proposedBig);
  }

  // Conservative projected revenue & contribution lift from shifting reclaimed budget to winning campaigns (85% marginal ROAS retention, zero double-counting)
  const winnerSpendSum = winners.reduce((acc, w) => acc + w._big.spendCents, 0n);
  const winnerRevSum = winners.reduce((acc, w) => acc + w._big.revenueCents, 0n);
  const pausedSpendSum = entities.filter(e => e.action === 'pause').reduce((acc, e) => acc + e._big.spendCents, 0n);
  const oldReclaimedRevSum = entities.reduce((acc, e) => {
    if (e.action === 'pause') return acc + e._big.revenueCents;
    if (e.action === 'refresh') return acc + divRoundHalfUp(e._big.revenueCents * 25n, 100n);
    return acc;
  }, 0n);
  const oldReclaimedGrossProfit = divRoundHalfUp(oldReclaimedRevSum * grossMarginBps, 10000n);
  const oldReclaimedContrib = oldReclaimedGrossProfit - reclaimedPoolCents;

  let projectedIncrementalRevCents = -oldReclaimedRevSum;
  let projectedIncrementalContributionCents = -oldReclaimedContrib;
  if (winnerSpendSum > 0n && reallocatedToWinnersCents > 0n) {
    const marginalRev = divRoundHalfUp(reallocatedToWinnersCents * winnerRevSum * 85n, winnerSpendSum * 100n);
    const marginalGrossProfit = divRoundHalfUp(marginalRev * grossMarginBps, 10000n);
    const newReallocatedContrib = marginalGrossProfit - reallocatedToWinnersCents;
    projectedIncrementalRevCents = marginalRev - oldReclaimedRevSum;
    projectedIncrementalContributionCents = newReallocatedContrib - oldReclaimedContrib;
  }

  // 3. Build Wasted Spend Kill List & Creative Fatigue Watchlist
  const wastedSpendKillList = entities
    .filter(e => e.isKillList)
    .sort((a, b) => b.spendCents - a.spendCents || a.campaignId.localeCompare(b.campaignId, 'en'));

  const wastedSpendCentsBig = wastedSpendKillList.reduce((acc, e) => acc + e._big.spendCents, 0n);

  const creativeFatigueWatchlist = entities
    .filter(e => e.isFatigued)
    .sort((a, b) => b.frequency - a.frequency || b.spendCents - a.spendCents || a.campaignId.localeCompare(b.campaignId, 'en'));

  // 4. Build Channel Efficiency Matrix
  const totalMetrics = computeMetrics(totalAcc, grossMarginBps);
  const channelMatrix = [...channelMap.values()].map(ch => {
    const m = computeMetrics(ch.acc, grossMarginBps);
    const spendSharePct = totalAcc.spendCents > 0n ? hundredthsToNumber(divRoundHalfUp(ch.acc.spendCents * 10000n, totalAcc.spendCents)) : 0;
    const revenueSharePct = totalAcc.revenueCents > 0n ? hundredthsToNumber(divRoundHalfUp(ch.acc.revenueCents * 10000n, totalAcc.revenueCents)) : 0;
    const chWastedBig = ch.entities.filter(e => e.isKillList).reduce((acc, e) => acc + e._big.spendCents, 0n);
    const chWastedPct = ch.acc.spendCents > 0n ? hundredthsToNumber(divRoundHalfUp(chWastedBig * 10000n, ch.acc.spendCents)) : 0;
    const fatiguedCount = ch.entities.filter(e => e.isFatigued).length;
    const scaleCount = ch.entities.filter(e => e.action === 'scale').length;
    const pauseCount = ch.entities.filter(e => e.action === 'pause').length;

    let verdict = 'Efficient';
    if (m._big.roasHundredths !== null && m._big.roasHundredths >= targetRoasHundredths && chWastedPct < 10 && fatiguedCount <= 1) {
      verdict = 'Scale Leader';
    } else if (m._big.roasHundredths !== null && m._big.roasHundredths >= breakEvenRoasHundredths && (chWastedPct >= 8 || fatiguedCount >= 2)) {
      verdict = 'Needs Cleanup';
    } else if (m._big.contributionProfitCents < 0n) {
      verdict = 'Underperforming';
    }

    return {
      channel: ch.channel,
      campaignCount: ch.entities.length,
      spendSharePct,
      revenueSharePct,
      wastedSpendCents: centsToNumber(chWastedBig),
      wastedSpend: centsToDollars(chWastedBig),
      wastedSpendPct: chWastedPct,
      fatiguedCount,
      scaleCount,
      pauseCount,
      verdict,
      ...stripInternal(m),
    };
  }).sort((a, b) => b.spendCents - a.spendCents || a.channel.localeCompare(b.channel, 'en'));

  // 5. Prioritized Budget Reallocation Plan
  const actionRank = { pause: 0, refresh: 1, scale: 2, hold: 3 };
  const reallocationPlan = [...entities]
    .sort((a, b) => {
      const rankDiff = actionRank[a.action] - actionRank[b.action];
      if (rankDiff !== 0) return rankDiff;
      if (a.action === 'scale') return b.contributionProfitCents - a.contributionProfitCents || b.spendCents - a.spendCents;
      if (a.action === 'refresh') return b.frequency - a.frequency || b.spendCents - a.spendCents;
      return b.spendCents - a.spendCents || a.campaignId.localeCompare(b.campaignId, 'en');
    })
    .map((e, idx) => ({
      priority: idx + 1,
      action: e.action,
      channel: e.channel,
      campaignId: e.campaignId,
      campaignName: e.campaignName,
      adSetName: e.adSetName,
      creativeName: e.creativeName,
      funnelStage: e.funnelStage,
      impressions: e.impressions,
      clicks: e.clicks,
      conversions: e.conversions,
      currentSpendCents: e.spendCents,
      currentSpend: e.spend,
      revenueCents: e.revenueCents,
      revenue: e.revenue,
      roas: e.roas,
      cpaCents: e.cpaCents,
      cpa: e.cpa,
      ctrPct: e.ctrPct,
      frequency: e.frequency,
      contributionProfitCents: e.contributionProfitCents,
      contributionProfit: e.contributionProfit,
      budgetDeltaPct: e.budgetDeltaPct,
      budgetDeltaCents: e.budgetDeltaCents,
      budgetDelta: e.budgetDelta,
      proposedSpendCents: e.proposedSpendCents,
      proposedSpend: e.proposedSpend,
      reason: e.reason,
    }));

  const actionCounts = {
    pause: reallocationPlan.filter(r => r.action === 'pause').length,
    refresh: reallocationPlan.filter(r => r.action === 'refresh').length,
    scale: reallocationPlan.filter(r => r.action === 'scale').length,
    hold: reallocationPlan.filter(r => r.action === 'hold').length,
  };

  const blendedMerBasis = storeRevenueCents !== null ? 'store_net_revenue' : 'attributed_ad_revenue';
  const merRevenueBig = storeRevenueCents !== null ? storeRevenueCents : totalAcc.revenueCents;
  const blendedMerHundredths = totalAcc.spendCents > 0n ? divRoundHalfUp(merRevenueBig * 100n, totalAcc.spendCents) : null;
  const wastedSpendPct = totalAcc.spendCents > 0n ? hundredthsToNumber(divRoundHalfUp(wastedSpendCentsBig * 10000n, totalAcc.spendCents)) : 0;
  const unallocatedSavingsCents = reclaimedPoolCents - reallocatedToWinnersCents;

  return {
    currency: opts.currency,
    period,
    inputRows: records.length,
    campaignCount: entities.length,
    assumptions: {
      grossMarginPct: opts.grossMarginPct,
      breakEvenRoas,
      targetRoas: opts.targetRoas,
      wastedThresholdCents: centsToNumber(wastedThresholdCents),
      wastedThreshold: centsToDollars(wastedThresholdCents),
      fatigueFrequency: opts.fatigueFrequency,
      minCtrPct: opts.minCtrPct,
      blendedMerBasis,
    },
    summary: {
      ...stripInternal(totalMetrics),
      blendedRoas: totalMetrics.roas,
      blendedRoasLabel: totalMetrics.roas !== null ? `${totalMetrics.roas.toFixed(2)}x` : '0.00x',
      blendedMer: blendedMerHundredths !== null ? hundredthsToNumber(blendedMerHundredths) : null,
      breakEvenRoas,
      wastedSpendCents: centsToNumber(wastedSpendCentsBig),
      wastedSpend: centsToDollars(wastedSpendCentsBig),
      wastedSpendPct,
      wastedCampaignCount: wastedSpendKillList.length,
      fatiguedCreativeCount: creativeFatigueWatchlist.length,
      reclaimableBudgetCents: centsToNumber(reclaimedPoolCents),
      reclaimableBudget: centsToDollars(reclaimedPoolCents),
      reallocatedToWinnersCents: centsToNumber(reallocatedToWinnersCents),
      reallocatedToWinners: centsToDollars(reallocatedToWinnersCents),
      unallocatedSavingsCents: centsToNumber(unallocatedSavingsCents),
      unallocatedSavings: centsToDollars(unallocatedSavingsCents),
      pausedSpendCents: centsToNumber(pausedSpendSum),
      projectedIncrementalRevenueCents: centsToNumber(projectedIncrementalRevCents),
      projectedIncrementalRevenue: centsToDollars(projectedIncrementalRevCents),
      projectedContributionLiftCents: centsToNumber(projectedIncrementalContributionCents),
      projectedContributionLift: centsToDollars(projectedIncrementalContributionCents),
      actionCounts,
    },
    channelMatrix,
    wastedSpendKillList: wastedSpendKillList.map(stripEntityInternal),
    creativeFatigueWatchlist: creativeFatigueWatchlist.map(stripEntityInternal),
    reallocationPlan,
  };
}

function stripInternal(metricsObj) {
  const out = { ...metricsObj };
  delete out._big;
  return out;
}

function stripEntityInternal(entity) {
  const out = { ...entity };
  delete out._big;
  delete out._deltaBig;
  delete out._proposedBig;
  return out;
}

// ============================================================================
// Formula-Injection-Safe CSV Generator (RFC-4180)
// ============================================================================

function encodeCsvCell(value) {
  let text = String(value ?? '');
  const isPlainDecimal = /^-?\d+(?:\.\d+)?$/.test(text);
  if (typeof value === 'string' && !isPlainDecimal && /^[\s]*[=+\-@\t\r]/.test(text)) {
    text = "'" + text;
  }
  return text.includes(',') || /["\n\r]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

function buildReallocationCsv(report) {
  const headers = [
    'priority',
    'action',
    'channel',
    'campaign_id',
    'campaign_name',
    'ad_set_name',
    'creative_name',
    'funnel_stage',
    'current_spend',
    'attributed_revenue',
    'roas',
    'conversions',
    'cpa',
    'ctr_pct',
    'frequency',
    'contribution_profit',
    'budget_delta_pct',
    'budget_delta',
    'proposed_spend',
    'reason',
  ];

  const rows = report.reallocationPlan.map(item => [
    item.priority,
    item.action.toUpperCase(),
    item.channel,
    item.campaignId,
    item.campaignName,
    item.adSetName,
    item.creativeName,
    item.funnelStage,
    item.currentSpend.toFixed(2),
    item.revenue.toFixed(2),
    item.roas !== null ? item.roas.toFixed(2) : '0.00',
    item.conversions,
    item.cpa !== null ? item.cpa.toFixed(2) : '',
    item.ctrPct !== null ? item.ctrPct.toFixed(2) : '0.00',
    item.frequency.toFixed(2),
    item.contributionProfit.toFixed(2),
    item.budgetDeltaPct,
    item.budgetDelta.toFixed(2),
    item.proposedSpend.toFixed(2),
    item.reason,
  ]);

  return [headers, ...rows].map(row => row.map(encodeCsvCell).join(',')).join('\r\n') + '\r\n';
}

// ============================================================================
// Executive Editorial HTML Dashboard Generator (Desktop, Mobile & Print Ready)
// ============================================================================

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);
}

function pill(text, tone = '') {
  return `<span class="pill ${esc(tone)}">${esc(text)}</span>`;
}

function channelDot(channel) {
  const meta = CHANNEL_META[channel] || CHANNEL_META['Other Paid'];
  return `<span class="ch-tag"><i style="background:${meta.color}"></i>${esc(channel)}</span>`;
}

function buildChannelEfficiencySvg(channels, breakEvenRoas, targetRoas, currency) {
  const maxRoas = Math.max(targetRoas + 1, ...channels.map(c => c.roas || 0), 4);
  const scaleMax = Math.ceil(maxRoas * 2) / 2;
  const chartLeft = 104;
  const chartRight = 616;
  const chartW = chartRight - chartLeft;
  const xFor = val => chartLeft + (Math.min(val, scaleMax) / scaleMax) * chartW;
  const beX = xFor(breakEvenRoas);
  const targetX = xFor(targetRoas);
  const rowH = 44;
  const topPad = 20;
  const height = topPad + channels.length * rowH + 26;

  const gridTicks = [0, 1, 2, 3, 4].filter(v => v <= scaleMax);
  const rowsSvg = channels.map((ch, idx) => {
    const meta = CHANNEL_META[ch.channel] || CHANNEL_META['Other Paid'];
    const y = topPad + idx * rowH;
    const roas = ch.roas || 0;
    const barW = Math.max(4, xFor(roas) - chartLeft);
    return `<g>
      <text class="svg-ch" x="0" y="${y + 15}">${esc(ch.channel)}</text>
      <text class="svg-sub" x="0" y="${y + 30}">${esc(formatCompactMoney(BigInt(ch.spendCents), currency))} · ${ch.spendSharePct}%</text>
      <rect x="${chartLeft}" y="${y + 5}" width="${chartW}" height="15" rx="7.5" fill="#181D27"/>
      <rect x="${chartLeft}" y="${y + 5}" width="${barW.toFixed(1)}" height="15" rx="7.5" fill="${meta.color}"/>
      <text class="svg-val" x="${Math.min(chartRight + 10, chartLeft + barW + 10).toFixed(1)}" y="${y + 16}">${roas.toFixed(2)}x</text>
    </g>`;
  }).join('');

  return `<svg class="channel-svg" viewBox="0 0 676 ${height}" role="img" aria-label="Channel ROAS versus break-even and target benchmarks">
    ${gridTicks.map(v => `<line class="gridline" x1="${xFor(v).toFixed(1)}" y1="${topPad - 4}" x2="${xFor(v).toFixed(1)}" y2="${height - 20}"/><text class="svg-tick" text-anchor="middle" x="${xFor(v).toFixed(1)}" y="${height - 4}">${v}x</text>`).join('')}
    <line class="be-line" x1="${beX.toFixed(1)}" y1="${topPad - 6}" x2="${beX.toFixed(1)}" y2="${height - 19}"/>
    <text class="svg-be" x="${beX.toFixed(1)}" y="10" text-anchor="middle">Break-even ${breakEvenRoas.toFixed(2)}x</text>
    <line class="target-line" x1="${targetX.toFixed(1)}" y1="${topPad - 6}" x2="${targetX.toFixed(1)}" y2="${height - 19}"/>
    <text class="svg-target" x="${targetX.toFixed(1)}" y="10" text-anchor="middle">Scale ${targetRoas.toFixed(1)}x</text>
    ${rowsSvg}
  </svg>`;
}

function buildDashboardHtml(report) {
  const s = report.summary;
  const cur = report.currency;
  const beRoas = report.assumptions.breakEvenRoas;
  const roasHeadroom = s.blendedRoas !== null ? Number((s.blendedRoas - beRoas).toFixed(2)) : 0;

  const channelSvg = buildChannelEfficiencySvg(report.channelMatrix, beRoas, report.assumptions.targetRoas, cur);

  const channelCardsHtml = report.channelMatrix.map(ch => {
    const tone = ch.verdict === 'Scale Leader' ? 'good' : ch.verdict === 'Underperforming' ? 'bad' : ch.verdict === 'Needs Cleanup' ? 'warn' : 'neutral';
    return `<div class="ch-row">
      <div class="ch-row-top">
        ${channelDot(ch.channel)}
        ${pill(ch.verdict, tone)}
      </div>
      <div class="ch-stats mono">
        <div><span>Spend</span><strong>${esc(formatMoney(BigInt(ch.spendCents), cur))}</strong></div>
        <div><span>Revenue</span><strong>${esc(formatMoney(BigInt(ch.revenueCents), cur))}</strong></div>
        <div><span>ROAS</span><strong class="${(ch.roas || 0) >= report.assumptions.targetRoas ? 'pos' : ''}">${ch.roas !== null ? ch.roas.toFixed(2) + 'x' : '0.00x'}</strong></div>
        <div><span>CPA</span><strong>${ch.cpaCents !== null ? esc(formatMoney(BigInt(ch.cpaCents), cur)) : '—'}</strong></div>
        <div><span>Contrib.</span><strong class="${ch.contributionProfitCents >= 0 ? 'pos' : 'neg'}">${esc(formatMoney(BigInt(ch.contributionProfitCents), cur, { signed: true }))}</strong></div>
      </div>
    </div>`;
  }).join('');

  const topBleeders = report.wastedSpendKillList.slice(0, 3).map(item => `
    <div class="alert-row">
      <div class="alert-main">
        <strong>${esc(item.campaignName)}</strong>
        <small>${esc(item.channel)} · ${esc(item.creativeName)} · ${formatInt(BigInt(item.clicks))} clicks · 0 orders</small>
      </div>
      <div class="alert-right mono">
        <strong class="neg">${esc(formatMoney(BigInt(item.spendCents), cur))}</strong>
        ${pill('PAUSE', 'bad')}
      </div>
    </div>`).join('') || '<p class="empty">No zero-conversion campaigns above threshold.</p>';

  const topFatigue = report.creativeFatigueWatchlist.slice(0, 3).map(item => `
    <div class="alert-row">
      <div class="alert-main">
        <strong>${esc(item.creativeName)}</strong>
        <small>${esc(item.channel)} · CTR ${item.ctrPct !== null ? item.ctrPct.toFixed(2) + '%' : '0%'} · ROAS ${item.roas !== null ? item.roas.toFixed(2) + 'x' : '0x'}</small>
      </div>
      <div class="alert-right mono">
        <strong class="warn-txt">${item.frequency.toFixed(1)}x freq</strong>
        ${pill(item.fatigueSeverity === 'critical' ? 'CRITICAL' : 'REFRESH', 'warn')}
      </div>
    </div>`).join('') || '<p class="empty">No creatives above the fatigue frequency threshold.</p>';

  const fatigueTableRows = report.creativeFatigueWatchlist.map(item => `<tr>
    <td><strong>${esc(item.creativeName)}</strong><div class="sub">${esc(item.campaignName)}</div></td>
    <td>${channelDot(item.channel)}</td>
    <td class="mono warn-txt"><strong>${item.frequency.toFixed(2)}x</strong></td>
    <td class="mono">${item.ctrPct !== null ? item.ctrPct.toFixed(2) + '%' : '—'}</td>
    <td class="mono">${item.roas !== null ? item.roas.toFixed(2) + 'x' : '0.00x'}</td>
    <td class="mono">${esc(formatMoney(BigInt(item.spendCents), cur))}</td>
    <td class="mono ${item.contributionProfitCents >= 0 ? 'pos' : 'neg'}">${esc(formatMoney(BigInt(item.contributionProfitCents), cur, { signed: true }))}</td>
    <td>${pill(item.fatigueSeverity === 'critical' ? 'Critical' : 'Warning', item.fatigueSeverity === 'critical' ? 'bad' : 'warn')}</td>
  </tr>`).join('');

  const killTableRows = report.wastedSpendKillList.map(item => `<tr>
    <td><strong>${esc(item.campaignName)}</strong><div class="sub">${esc(item.adSetName)} · ${esc(item.creativeName)}</div></td>
    <td>${channelDot(item.channel)}</td>
    <td class="mono neg"><strong>${esc(formatMoney(BigInt(item.spendCents), cur))}</strong></td>
    <td class="mono">${formatInt(BigInt(item.impressions))}</td>
    <td class="mono">${formatInt(BigInt(item.clicks))}</td>
    <td class="mono">${item.ctrPct !== null ? item.ctrPct.toFixed(2) + '%' : '—'}</td>
    <td class="mono neg">0</td>
    <td>${pill('Pause immediately', 'bad')}</td>
  </tr>`).join('');

  const reallocationRows = report.reallocationPlan.map(item => {
    const tone = item.action === 'pause' ? 'bad' : item.action === 'refresh' ? 'warn' : item.action === 'scale' ? 'good' : 'neutral';
    const deltaText = item.budgetDeltaCents === 0
      ? '—'
      : `${formatMoney(BigInt(item.budgetDeltaCents), cur, { signed: true })} (${item.budgetDeltaPct > 0 ? '+' : ''}${item.budgetDeltaPct}%)`;
    return `<tr>
      <td class="mono muted">#${item.priority}</td>
      <td>${pill(item.action.toUpperCase(), tone)}</td>
      <td>${channelDot(item.channel)}</td>
      <td><strong>${esc(item.campaignName)}</strong><div class="sub">${esc(item.creativeName)}</div></td>
      <td class="mono">${esc(formatMoney(BigInt(item.currentSpendCents), cur))}</td>
      <td class="mono">${item.roas !== null ? item.roas.toFixed(2) + 'x' : '0.00x'}</td>
      <td class="mono ${item.contributionProfitCents >= 0 ? 'pos' : 'neg'}">${esc(formatMoney(BigInt(item.contributionProfitCents), cur, { signed: true }))}</td>
      <td class="mono ${item.budgetDeltaCents > 0 ? 'pos' : item.budgetDeltaCents < 0 ? 'neg' : 'muted'}">${esc(deltaText)}</td>
      <td class="mono"><strong>${esc(formatMoney(BigInt(item.proposedSpendCents), cur))}</strong></td>
    </tr>`;
  }).join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Paid Media ROAS &amp; Creative Fatigue Audit</title>
  <style>
    :root {
      --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", "Helvetica Neue", system-ui, sans-serif;
      --font-mono: "SF Mono", ui-monospace, "JetBrains Mono", Menlo, Monaco, Consolas, monospace;
      --bg: #0B0D11;
      --surface: #11141B;
      --surface-alt: #161A23;
      --line: rgba(255, 255, 255, 0.085);
      --line-soft: rgba(255, 255, 255, 0.05);
      --ink: #F5F7FA;
      --muted: #98A0AE;
      --good: #34D399;
      --warn: #FBBF24;
      --bad: #F87171;
      --accent: #818CF8;
    }
    *, *::before, *::after { box-sizing: border-box; }
    html { -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font: 14px/1.45 var(--font-sans);
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    .canvas { max-width: 1280px; margin: 0 auto; padding: 0 34px 40px; }
    .mono { font-family: var(--font-mono); }
    .muted { color: var(--muted); }
    .pos { color: var(--good); }
    .neg { color: var(--bad); }
    .warn-txt { color: var(--warn); }
    .eyebrow {
      display: inline-block;
      font: 600 11px/1.3 var(--font-mono);
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--muted);
    }
    .lineup { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .terminal {
      min-height: 50px;
      border-bottom: 1px solid var(--line);
      font-size: 11.5px;
      color: var(--muted);
      flex-wrap: wrap;
      padding: 8px 0;
    }
    .status::before {
      content: "";
      display: inline-block;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--good);
      margin-right: 9px;
      vertical-align: middle;
    }
    h1 {
      margin: 0;
      font-size: 15px;
      font-weight: 600;
      color: var(--ink);
      letter-spacing: -0.01em;
    }
    h2 { margin: 0; font-size: 15px; font-weight: 600; color: var(--ink); letter-spacing: -0.01em; }
    h3 { margin: 0; font-size: 11px; }
    p { margin: 0; }
    .pill {
      display: inline-flex;
      align-items: center;
      border-radius: 999px;
      padding: 3px 9px;
      font: 600 11px/1.2 var(--font-mono);
      letter-spacing: 0.03em;
      white-space: nowrap;
      border: 1px solid transparent;
    }
    .pill.good { color: var(--good); background: rgba(52, 211, 153, 0.12); border-color: rgba(52, 211, 153, 0.25); }
    .pill.warn { color: var(--warn); background: rgba(251, 191, 36, 0.12); border-color: rgba(251, 191, 36, 0.25); }
    .pill.bad { color: var(--bad); background: rgba(248, 113, 113, 0.13); border-color: rgba(248, 113, 113, 0.26); }
    .pill.neutral { color: #CBD5E1; background: rgba(148, 163, 184, 0.12); border-color: rgba(148, 163, 184, 0.22); }

    /* First-screen executive KPI strip */
    .first-screen { padding-bottom: 18px; }
    @media screen and (min-width: 901px) {
      .first-screen { min-height: 816px; display: flex; flex-direction: column; }
      .main-grid { flex: 1; }
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: minmax(0, 0.46fr) minmax(0, 1fr);
      gap: 12px;
      margin: 12px 0 14px;
    }
    .kpi-hero, .kpi-band {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 10px;
    }
    .kpi-band {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .metric {
      padding: 13px 15px;
      min-height: 112px;
      min-width: 0;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 5px;
    }
    .kpi-band .metric + .metric { border-left: 1px solid var(--line-soft); }
    .metric > span { font-size: 11.5px; color: var(--muted); }
    .metric > strong { font-size: 24px; font-weight: 600; line-height: 1.12; letter-spacing: -0.03em; white-space: nowrap; }
    .metric > small { font-size: 11px; color: var(--muted); line-height: 1.3; }
    .hero-val { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .hero-val strong { font-size: 44px; line-height: 1; font-weight: 600; letter-spacing: -0.04em; color: #FFFFFF; }

    /* Main 2-column executive visual grid */
    .main-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.32fr) minmax(0, 1fr);
      gap: 14px;
      align-items: stretch;
    }
    .panel {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 16px 18px;
      margin-bottom: 16px;
      min-width: 0;
    }
    .main-grid .panel { margin-bottom: 0; display: flex; flex-direction: column; justify-content: space-between; gap: 11px; }
    .panel-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .panel-head p { font-size: 12px; color: var(--muted); margin-top: 3px; }

    /* Channel Efficiency SVG & Cards */
    .channel-svg { width: 100%; height: auto; display: block; overflow: visible; }
    .gridline { stroke: rgba(255, 255, 255, 0.07); stroke-dasharray: 3 4; }
    .be-line { stroke: var(--warn); stroke-width: 1.5; stroke-dasharray: 4 3; }
    .target-line { stroke: var(--good); stroke-width: 1.5; stroke-dasharray: 4 3; }
    .svg-ch { fill: #F5F7FA; font: 600 12.5px var(--font-sans); }
    .svg-sub { fill: var(--muted); font: 10.5px var(--font-mono); }
    .svg-val { fill: #FFFFFF; font: 700 12px var(--font-mono); }
    .svg-tick { fill: var(--muted); font: 10.5px var(--font-mono); }
    .svg-be { fill: var(--warn); font: 600 10px var(--font-mono); }
    .svg-target { fill: var(--good); font: 600 10px var(--font-mono); }

    .ch-list { display: grid; gap: 8px; border-top: 1px solid var(--line); padding-top: 10px; }
    .ch-row {
      background: var(--surface-alt);
      border: 1px solid var(--line-soft);
      border-radius: 8px;
      padding: 8px 12px;
      display: grid;
      gap: 5px;
    }
    .ch-row-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .ch-tag { display: inline-flex; align-items: center; gap: 7px; font-weight: 600; font-size: 12.5px; white-space: nowrap; }
    .ch-tag i { width: 7px; height: 7px; border-radius: 50%; display: inline-block; flex-shrink: 0; }
    .ch-stats { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; font-size: 11.5px; }
    .ch-stats span { display: block; font-size: 9.5px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; }
    .ch-stats strong { font-weight: 600; }

    /* Right Panel: Kill List & Fatigue Snapshot */
    .split-stack { display: flex; flex-direction: column; gap: 12px; flex: 1; }
    .sub-block { display: flex; flex-direction: column; gap: 6px; }
    .sub-block-head { display: flex; align-items: center; justify-content: space-between; }
    .alert-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 7px 10px;
      background: var(--surface-alt);
      border: 1px solid var(--line-soft);
      border-radius: 8px;
    }
    .alert-main { min-width: 0; }
    .alert-main strong { display: block; font-size: 12px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .alert-main small { display: block; font-size: 10.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .alert-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; font-size: 12px; }
    .reclaim-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 13px;
      border-radius: 8px;
      background: rgba(52, 211, 153, 0.09);
      border: 1px solid rgba(52, 211, 153, 0.24);
    }
    .reclaim-banner span { display: block; font-size: 10.5px; color: #A7F3D0; }
    .reclaim-banner strong { font-size: 16px; color: var(--good); }
    .reclaim-right { text-align: right; }

    /* Below-the-fold Action Tables */
    .section-gap { margin-top: 22px; }
    .table-wrap { overflow-x: auto; margin-top: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; text-align: left; }
    th, td { padding: 9px 10px; border-bottom: 1px solid var(--line); vertical-align: middle; }
    th { font: 600 11px/1.2 var(--font-mono); text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); white-space: nowrap; }
    tr:last-child td { border-bottom: 0; }
    .sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
    .empty { font-size: 12px; color: var(--muted); padding: 8px 0; }

    @media (max-width: 960px) {
      .canvas { padding: 0 18px 28px; }
      .kpi-grid, .main-grid { grid-template-columns: 1fr; }
      .kpi-band { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .kpi-band .metric { border-left: 0; border-top: 1px solid var(--line-soft); min-height: 108px; }
      .kpi-band .metric:nth-child(-n+2) { border-top: 0; }
      .kpi-band .metric:nth-child(even) { border-left: 1px solid var(--line-soft); }
    }
    @media (max-width: 550px) {
      .canvas { padding: 0 14px 24px; }
      .hero-val strong { font-size: 38px; }
      .metric > strong { font-size: 22px; }
      .ch-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .reclaim-banner { flex-direction: column; align-items: flex-start; }
      .reclaim-right { text-align: left; }
      .alert-row { flex-direction: column; align-items: flex-start; }
      .alert-main { width: 100%; }
      .alert-main strong, .alert-main small { white-space: normal; }
    }
    @media print {
      body { background: #FFFFFF; color: #0F172A; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      .canvas { max-width: none; padding: 0; }
      .panel, .kpi-hero, .kpi-band, .ch-row, .alert-row { background: #FFFFFF; border-color: #CBD5E1; color: #0F172A; }
      h1, h2, .hero-val strong, .svg-ch, .svg-val { color: #0F172A; fill: #0F172A; }
      tr { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <main class="canvas">
    <div class="first-screen">
      <header class="terminal lineup">
        <div class="lineup">
          <span class="eyebrow status">Paid Media Audit</span>
          <span class="muted">/</span>
          <h1>Meta, Google &amp; TikTok ROAS &amp; Creative Fatigue</h1>
        </div>
        <div class="lineup mono">
          <span>${esc(cur)} · ${esc(report.period.end)} · ${report.campaignCount} ad sets · ${report.assumptions.grossMarginPct}% GM</span>
          ${pill(`${s.actionCounts.pause} pause · ${s.actionCounts.refresh} refresh · ${s.actionCounts.scale} scale`, 'warn')}
        </div>
      </header>

      <section class="kpi-grid" aria-label="Executive paid media metrics">
        <div class="kpi-hero metric">
          <span class="eyebrow">Blended Paid ROAS</span>
          <div class="hero-val">
            <strong>${esc(s.blendedRoasLabel)}</strong>
            ${pill(`${roasHeadroom >= 0 ? '+' : ''}${roasHeadroom.toFixed(2)}x vs ${beRoas.toFixed(2)}x BE`, roasHeadroom >= 0 ? 'good' : 'bad')}
          </div>
          <small>${esc(formatMoney(BigInt(s.revenueCents), cur))} attributed rev · ${formatInt(BigInt(s.conversions))} orders · ${esc(formatMoney(BigInt(s.cpaCents || 0), cur))} CPA</small>
        </div>

        <div class="kpi-band">
          <section class="metric">
            <span>Total Ad Spend</span>
            <strong>${esc(formatMoney(BigInt(s.spendCents), cur))}</strong>
            <small>${formatInt(BigInt(s.clicks))} clicks · ${s.ctrPct !== null ? s.ctrPct.toFixed(2) + '%' : '—'} CTR</small>
          </section>
          <section class="metric">
            <span>Contribution Profit</span>
            <strong class="${s.contributionProfitCents >= 0 ? 'pos' : 'neg'}">${esc(formatMoney(BigInt(s.contributionProfitCents), cur, { signed: true }))}</strong>
            <small>After ${report.assumptions.grossMarginPct}% gross margin &amp; ads</small>
          </section>
          <section class="metric">
            <span>Wasted Spend (0 Conv)</span>
            <strong class="neg">${esc(formatMoney(BigInt(s.wastedSpendCents), cur))}</strong>
            <small>${s.wastedSpendPct}% of spend across ${s.wastedCampaignCount} ad sets</small>
          </section>
          <section class="metric">
            <span>Creative Fatigue</span>
            <strong class="warn-txt">${s.fatiguedCreativeCount} ads</strong>
            <small>Freq ≥ ${report.assumptions.fatigueFrequency}x · ${esc(formatMoney(BigInt(s.reclaimableBudgetCents), cur))} reclaimable</small>
          </section>
        </div>
      </section>

      <div class="main-grid">
        <section class="panel channel-panel">
          <div>
            <div class="panel-head">
              <h2>Channel Efficiency Matrix</h2>
              <span class="eyebrow">ROAS vs ${beRoas.toFixed(2)}x Break-Even &amp; ${report.assumptions.targetRoas.toFixed(1)}x Scale Target</span>
            </div>
            <div style="margin-top: 10px;">${channelSvg}</div>
          </div>
          <div class="ch-list">${channelCardsHtml}</div>
        </section>

        <section class="panel action-panel">
          <div class="split-stack">
            <div class="sub-block">
              <div class="sub-block-head">
                <h2>Wasted Spend Kill List</h2>
                ${pill(`${s.wastedCampaignCount} campaigns · ${formatMoney(BigInt(s.wastedSpendCents), cur)}`, 'bad')}
              </div>
              ${topBleeders}
            </div>

            <div class="sub-block">
              <div class="sub-block-head">
                <h2>Creative Fatigue Watchlist</h2>
                ${pill(`${s.fatiguedCreativeCount} creatives ≥ ${report.assumptions.fatigueFrequency}x freq`, 'warn')}
              </div>
              ${topFatigue}
            </div>
          </div>

          <div class="reclaim-banner">
            <div>
              <span>Reclaimable Budget → Reallocate to ${s.actionCounts.scale} Winners</span>
              <strong class="mono">${esc(formatMoney(BigInt(s.reclaimableBudgetCents), cur))}</strong>
            </div>
            <div class="reclaim-right">
              <span>Est. Contribution Lift (85% marginal)</span>
              <strong class="mono">${esc(formatMoney(BigInt(s.projectedContributionLiftCents), cur, { signed: true }))}</strong>
            </div>
          </div>
        </section>
      </div>
    </div>

    <section class="panel section-gap" id="fatigue-watchlist">
      <div class="panel-head">
        <div>
          <h2>Creative Fatigue Watchlist (Full Breakdown)</h2>
          <p>Converting creatives exceeding ${report.assumptions.fatigueFrequency}x frequency with CTR &lt; ${report.assumptions.minCtrPct}% or ROAS below ${report.assumptions.targetRoas}x target.</p>
        </div>
        ${pill(`${report.creativeFatigueWatchlist.length} creatives to refresh`, 'warn')}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Creative / Campaign</th>
              <th>Channel</th>
              <th>Frequency</th>
              <th>CTR</th>
              <th>ROAS</th>
              <th>Spend</th>
              <th>Contribution</th>
              <th>Severity</th>
            </tr>
          </thead>
          <tbody>${fatigueTableRows || '<tr><td colspan="8" class="muted">No fatigued creatives detected.</td></tr>'}</tbody>
        </table>
      </div>
    </section>

    <section class="panel" id="wasted-spend-kill-list">
      <div class="panel-head">
        <div>
          <h2>Wasted Spend Kill List (${esc(formatMoney(BigInt(report.assumptions.wastedThresholdCents), cur))}+ Spend, Zero Conversions)</h2>
          <p>Immediate pause candidates leaking ${s.wastedSpendPct}% of total ad spend with zero attributed purchases.</p>
        </div>
        ${pill(`${esc(formatMoney(BigInt(s.wastedSpendCents), cur))} recoverable`, 'bad')}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Campaign &amp; Creative</th>
              <th>Channel</th>
              <th>Wasted Spend</th>
              <th>Impressions</th>
              <th>Clicks</th>
              <th>CTR</th>
              <th>Orders</th>
              <th>Recommendation</th>
            </tr>
          </thead>
          <tbody>${killTableRows || '<tr><td colspan="8" class="muted">No wasted spend campaigns detected.</td></tr>'}</tbody>
        </table>
      </div>
    </section>

    <section class="panel" id="budget-reallocation-plan">
      <div class="panel-head">
        <div>
          <h2>Prioritized Budget Reallocation Plan</h2>
          <p>Matches <code>budget-reallocation.csv</code> 1:1. Winners are capped at +30% to protect platform learning phases.</p>
        </div>
        ${pill(`${report.reallocationPlan.length} ad sets ranked`, 'good')}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Action</th>
              <th>Channel</th>
              <th>Campaign &amp; Creative</th>
              <th>Current Spend</th>
              <th>ROAS</th>
              <th>Contribution</th>
              <th>Budget Delta</th>
              <th>Proposed Spend</th>
            </tr>
          </thead>
          <tbody>${reallocationRows}</tbody>
        </table>
      </div>
    </section>
  </main>
</body>
</html>
`;
}

// ============================================================================
// Main CLI Entrypoint (Read-Only Input, Atomic Fresh-Dir Output)
// ============================================================================

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(USAGE);
    return;
  }

  const inputPath = resolve(opts.input);
  const outDir = resolve(opts.out);

  const inputStat = await lstat(inputPath);
  if (!inputStat.isFile() || inputStat.size === 0) {
    throw new Error(`Input must be a nonempty regular CSV file: ${opts.input}`);
  }
  if (inputStat.size > MAX_INPUT_BYTES) {
    throw new Error(`Input file exceeds 5 MB safety limit (${inputStat.size} bytes)`);
  }

  const rawCsv = await readFile(inputPath, 'utf8');
  const records = parseCampaignCsv(rawCsv);
  const report = analyzeCampaigns(records, opts);

  const outputs = {
    'report.json': JSON.stringify(report, null, 2) + '\n',
    'budget-reallocation.csv': buildReallocationCsv(report),
    'dashboard.html': buildDashboardHtml(report),
  };

  for (const name of Object.keys(outputs)) {
    if (name !== basename(name) || resolve(outDir, name) === inputPath) {
      throw new Error('Output files must stay inside --out and never overwrite the input file.');
    }
  }

  await mkdir(outDir, { recursive: true, mode: 0o700 });
  for (const name of Object.keys(outputs)) {
    const existing = await lstat(resolve(outDir, name)).catch(err => {
      if (err.code !== 'ENOENT') throw err;
      return null;
    });
    if (existing) {
      throw new Error(`Output already exists: ${name}. Choose a fresh output directory.`);
    }
  }

  await Promise.all(
    Object.entries(outputs).map(([name, content]) =>
      writeFile(resolve(outDir, name), content, { flag: 'wx', mode: 0o600 }),
    ),
  );
}

main().catch(error => {
  console.error('FAIL meta-google-ads-roas-audit:', error.message);
  process.exitCode = 1;
});
