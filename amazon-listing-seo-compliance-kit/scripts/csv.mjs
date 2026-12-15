const forbiddenHeaders = new Set(['__proto__', 'constructor', 'prototype']);

export const listingHeaders = [
  'asin', 'sku', 'title', 'bullet_1', 'bullet_2', 'bullet_3', 'bullet_4', 'bullet_5',
  'backend_keywords', 'main_image_px', 'aplus_enabled',
];

export function parseListings(text) {
  const records = [];
  let headers;
  let cells = [];
  let field = '';
  let state = 'start';
  let recordNumber = 1;

  function finishField() {
    cells.push(field);
    field = '';
    state = 'start';
  }

  function finishRecord() {
    const blankLine = state === 'start' && cells.length === 0;
    finishField();
    if (!blankLine) {
      if (!headers) {
        headers = cells.map(value => value.trim().toLowerCase());
        if (headers.some(value => !value || forbiddenHeaders.has(value))) {
          throw new Error('CSV contains an empty or unsafe header.');
        }
        if (new Set(headers).size !== headers.length) throw new Error('CSV contains duplicate headers.');
        const missing = listingHeaders.filter(header => !headers.includes(header));
        if (missing.length) throw new Error('Missing CSV headers: ' + missing.join(', '));
      } else {
        if (cells.length !== headers.length) {
          throw new Error(`CSV record ${recordNumber}: expected ${headers.length} fields, got ${cells.length}.`);
        }
        const row = Object.create(null);
        headers.forEach((header, index) => { row[header] = cells[index]; });
        row.asin = row.asin.trim().toUpperCase();
        if (!/^[A-Z0-9]{10}$/.test(row.asin)) {
          throw new Error(`CSV record ${recordNumber}: ASIN must have 10 letters or digits.`);
        }
        records.push(row);
      }
    }
    cells = [];
    recordNumber++;
  }

  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (state === 'quoted') {
      if (character !== '"') field += character;
      else if (text[index + 1] === '"') {
        field += '"';
        index++;
      } else state = 'closed';
    } else if (character === ',') {
      finishField();
    } else if (character === '\r' || character === '\n') {
      finishRecord();
      if (character === '\r' && text[index + 1] === '\n') index++;
    } else if (character === '"' && state === 'start') {
      state = 'quoted';
    } else if (character === '"' || state === 'closed') {
      throw new Error(`CSV record ${recordNumber}: unexpected character in a quoted field.`);
    } else {
      field += character;
      state = 'bare';
    }
  }

  if (state === 'quoted') throw new Error(`CSV record ${recordNumber}: unclosed quoted field.`);
  if (state !== 'start' || cells.length) finishRecord();
  if (!records.length) throw new Error('CSV must contain at least one listing.');
  return records;
}

function csvCell(value) {
  let text = String(value);
  if (/^[\s\uFEFF]*[=+\-@\t\r]/u.test(text)) text = "'" + text;
  return /[",\t\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function rewriteCsv(asins) {
  const header = [
    'asin', 'sku', 'current_bytes', 'optimized_bytes', 'suppression_risk',
    'optimized_backend_keywords', 'removed_terms', 'top_compliance_fix',
  ];
  const rows = asins.map(listing => [
    listing.asin, listing.sku, listing.originalBackendBytes, listing.optimizedBackendBytes,
    listing.suppressionRisk, listing.optimizedBackendKeywords,
    listing.removedTerms.map(({ term }) => term).join(' | '), listing.topComplianceFix,
  ]);
  return [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
