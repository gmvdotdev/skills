const backendLimit = 249;
const bulletFields = ['bullet_1', 'bullet_2', 'bullet_3', 'bullet_4', 'bullet_5'];
const stopWords = new Set('a an and are as at be by for from has in is it of on or that the this to was were with you your'.split(' '));
const acronyms = new Set('AC ABS AI BPA CPU DC DIY DNA EPA EU FAQ FDA GPU GPS HD HDMI HEPA HIIT IP LCD LED LP MRI NFC OLED PC PD PET PH PM PP PVC RGB RPM SPF TPU TV UL USB USA UV UVA UVB VOC VR'.split(' '));
const promotion = /(?:#\s*1|number[\s\p{P}]+one|no\.?\s*1)\s*[\p{P}\s]*best[\s\p{P}]+sellers?\b|\bbest[\s\p{P}]*sellers?\b|\bfree[\s\p{P}]+shipping\b|\b100\s*[%％]\s*[\p{P}\s]*(?:satisfaction\s+)?guarantee(?:d|s)?\b/iu;
const medical = /\b(?:cures?|curing|treats?|treatments?|treating|heals?|healing|anti[\s\p{P}]*inflammator(?:y|ies)|prevents?[\s\p{P}]+(?:heart[\s\p{P}]+)?diseases?)\b/iu;
const pesticide = /\b(?:anti[\s\p{P}]*(?:bacterial|microbial)|(?:mold|mould|mildew)[\s\p{P}]*resistant|kills?[\s\p{P}]+(?:\d{1,3}(?:[.,]\d+)?\s*[%％][\s\p{P}]*(?:of[\s\p{P}]+)?(?:all[\s\p{P}]+)?)?(?:germs?|bacteria|viruses|mold|mould|mildew))\b/iu;

const charCount = value => [...value].length;
const bytes = value => Buffer.byteLength(value, 'utf8');
const words = value => value.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) ?? [];
const grade = score => score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F';
const riskRank = { low: 0, medium: 1, high: 2 };

function uppercaseWords(value) {
  return (value.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) ?? [])
    .filter(word => !acronyms.has(word) && !/\p{N}/u.test(word));
}

function isUppercase(word) {
  return word === word.toUpperCase() && word !== word.toLowerCase();
}

function titleChecks(row, issue) {
  const characters = [...row.title];
  const length = characters.length;
  const hook = characters.slice(0, 80).join('');
  const titleWords = words(row.title);
  const hookWords = words(hook);
  const primary = words(row.primary_keyword ?? '');
  // A term ending at the cutoff only counts when that term is complete.
  if (characters[80] && /[\p{L}\p{M}\p{N}]$/u.test(hook) && /^[\p{L}\p{M}\p{N}]/u.test(characters[80])) {
    hookWords.pop();
  }
  if (!row.title.trim()) {
    issue(25, 'TITLE_MISSING', 'title', 'medium', 'Title is missing.', 'Add a title that starts with the product type.');
    return { length, hook };
  }
  if (length > 200) issue(10, 'TITLE_TOO_LONG', 'title', 'medium', 'Title exceeds 200 characters.', 'Shorten the title to 200 characters or fewer.');
  else if (length < 80 || length > 150) issue(3, 'TITLE_LENGTH_ADVISORY', 'title', 'low', 'Title is outside the suggested 80–150 character range.', 'Aim for 80–150 characters while keeping the title easy to scan.');

  const frontLoaded = primary.length
    ? (' ' + hookWords.join(' ') + ' ').includes(' ' + primary.join(' ') + ' ')
    : new Set(hookWords.filter(word => charCount(word) >= 2 && !stopWords.has(word))).size >= 3;
  if (!frontLoaded) issue(4, 'MOBILE_HOOK', 'title', 'low', 'The first 80 characters could make the product clearer.', 'Move the main product phrase into the first 80 characters.');

  const capitals = uppercaseWords(row.title).filter(isUppercase);
  if (capitals.some(word => charCount(word) >= 4) || capitals.filter(word => charCount(word) >= 2).length >= 3) {
    issue(5, 'TITLE_ALL_CAPS', 'title', 'medium', 'Title contains all-caps wording.', 'Write the title in normal case, preserving standard acronyms.');
  }
  if (promotion.test(row.title)) issue(8, 'TITLE_PROMOTION', 'title', 'medium', 'Title contains promotional wording.', 'Remove sales ranks, shipping offers, and guarantees from the title.');
  if (/[!$?_{}^¬¦]/u.test(row.title)) issue(5, 'TITLE_BANNED_SYMBOL', 'title', 'medium', 'Title contains a flagged symbol.', 'Remove the flagged symbols from the title.');

  const occurrences = Object.create(null);
  for (const word of titleWords) occurrences[word] = (occurrences[word] ?? 0) + 1;
  const repeated = Object.keys(occurrences).filter(word => occurrences[word] > 2);
  if (repeated.length) issue(5, 'TITLE_REPEATED_WORD', 'title', 'medium', 'Words used more than twice: ' + repeated.join(', ') + '.', 'Use each title word at most twice.');
  return { length, hook };
}

function bulletChecks(row, issue) {
  const previousPhrases = new Map();
  const lengths = [];
  for (const field of bulletFields) {
    const text = row[field];
    const length = charCount(text);
    lengths.push(length);
    let penalty = 0;
    // Each of the five bullets is worth five points.
    const flag = (points, code, severity, message, fix) => {
      const deduction = Math.min(points, 5 - penalty);
      penalty += deduction;
      issue(deduction, code, field, severity, message, fix);
    };

    if (!text.trim()) {
      flag(5, 'BULLET_MISSING', 'medium', 'Bullet is missing.', 'Fill all five bullets with distinct product details.');
      continue;
    }
    if (length > 500) flag(4, 'BULLET_TOO_LONG', 'medium', 'Bullet exceeds 500 characters.', 'Shorten each bullet to 500 characters or fewer.');
    else if (length > 250) flag(2, 'BULLET_LENGTH_ADVISORY', 'low', 'Bullet exceeds the suggested 250 characters.', 'Aim for at most 250 characters per bullet.');

    if (text.split(/\r\n|\r|\n/).some(line => {
      const cased = uppercaseWords(line).filter(word => word !== word.toLowerCase() || word !== word.toUpperCase());
      return charCount(cased.join('')) >= 8 && cased.every(isUppercase);
    })) flag(3, 'BULLET_ALL_CAPS', 'medium', 'Bullet has an all-caps paragraph.', 'Write bullets in sentence case.');

    const tokens = words(text);
    if (!tokens.length) continue;
    const phrases = [tokens.join(' ')];
    if (tokens.length >= 5) phrases.push(tokens.slice(0, 5).join(' '));
    for (let index = 0; index <= tokens.length - 8; index++) phrases.push(tokens.slice(index, index + 8).join(' '));
    const duplicateField = phrases.map(phrase => previousPhrases.get(phrase)).find(Boolean);
    if (duplicateField) flag(3, 'BULLET_DUPLICATE', 'medium', 'Bullet repeats wording from ' + duplicateField + '.', 'Give each bullet a different product detail.');
    for (const phrase of phrases) {
      if (!previousPhrases.has(phrase)) previousPhrases.set(phrase, field);
    }
  }
  return lengths;
}

function optimizeBackend(row) {
  const removed = new Map();
  function recordRemoval(term, reason) {
    const key = reason + ':' + term;
    if (!removed.has(key)) removed.set(key, { term, reason });
  }

  function removeRestrictedClaims(value, wholeTerms = false) {
    for (const rule of [promotion, medical, pesticide]) {
      const pattern = wholeTerms ? `\\S*(?:${rule.source})\\S*` : rule.source;
      value = value.replace(new RegExp(pattern, rule.flags + 'g'), match => {
        recordRemoval(match, 'restricted_claim');
        return ' ';
      });
    }
    return value;
  }

  const candidates = removeRestrictedClaims(row.backend_keywords.normalize('NFC').toLowerCase());
  const indexed = new Set([row.title, ...bulletFields.map(field => row[field])].flatMap(words));
  const brands = new Map();
  for (const brand of (row.competitor_brands ?? '').split('|').map(words)) {
    if (!brand.length) continue;
    const matches = brands.get(brand[0]) ?? [];
    matches.push(brand);
    brands.set(brand[0], matches);
  }
  for (const matches of brands.values()) matches.sort((a, b) => b.length - a.length);

  const terms = words(candidates);
  const kept = [];
  const seen = new Set();
  let usedBytes = 0;
  for (let index = 0; index < terms.length; index++) {
    const term = terms[index];
    const brand = brands.get(term)?.find(phrase => phrase.every((part, offset) => terms[index + offset] === part));
    if (brand) {
      recordRemoval(brand.join(' '), 'competitor_brand');
      index += brand.length - 1;
      continue;
    }
    const cost = bytes(term) + Number(kept.length > 0);
    let reason;
    if (/^b0[a-z0-9]{8}$/.test(term) || term === row.asin.toLowerCase()) reason = 'asin';
    else if (stopWords.has(term)) reason = 'stop_word';
    else if (indexed.has(term)) reason = 'already_in_listing';
    else if (seen.has(term)) reason = 'repeated_term';
    else if (usedBytes + cost > backendLimit) reason = 'byte_budget';
    if (reason) recordRemoval(term, reason);
    else {
      kept.push(term);
      seen.add(term);
      usedBytes += cost;
    }
  }
  let keywords = kept.join(' ');
  // Removing a term or claim can bring the remaining terms together into another claim.
  while (true) {
    const screened = removeRestrictedClaims(keywords, true).trim().replace(/ +/g, ' ');
    if (screened === keywords) break;
    keywords = screened;
  }
  return { keywords, removedTerms: [...removed.values()] };
}

function backendChecks(row, issue) {
  const originalBytes = bytes(row.backend_keywords);
  if (originalBytes > backendLimit) {
    issue(12, 'BACKEND_OVERFLOW', 'backend_keywords', 'medium', 'Search terms exceed 249 UTF-8 bytes. Amazon may ignore the entire field.', 'Replace the search terms with the reviewed rewrite, within 249 bytes.');
  }
  const { keywords, removedTerms } = optimizeBackend(row);
  const optimizedBytes = bytes(keywords);
  if (!optimizedBytes) issue(8, 'BACKEND_EMPTY', 'backend_keywords', 'low', 'There are no usable search terms.', 'Add relevant shopper terms that are absent from the title and bullets.');
  const irregularSpacingOrPunctuation = /[^\p{L}\p{M}\p{N} ]|^ | {2}| $/u.test(row.backend_keywords);
  if (irregularSpacingOrPunctuation || removedTerms.some(({ reason }) => reason !== 'byte_budget')) {
    issue(5, 'BACKEND_CLEANUP', 'backend_keywords', 'low', 'The search terms include redundant or unsuitable wording.', 'Review the rewrite and the removed terms before updating this listing.');
  }
  return { originalBytes, optimizedBytes, keywords, removedTerms };
}

function readinessChecks(row, issue) {
  const claimFields = ['title', ...bulletFields, 'backend_keywords'];
  const medicalFields = claimFields.filter(field => medical.test(row[field]));
  if (medicalFields.length) {
    issue(15, 'FDA_MEDICAL_CLAIM', medicalFields.join(', '), 'high', 'Listing contains a medical or disease claim.', 'Review the claim and remove it unless the product is authorized to make it.');
  }

  const pesticideFields = claimFields.filter(field => pesticide.test(row[field]));
  if (pesticideFields.length) {
    const registrationProvided = /^\d+-\d+(?:-\d+)?$/.test(row.epa_registration?.trim() ?? '');
    if (registrationProvided) {
      issue(3, 'EPA_REGISTRATION_REVIEW', pesticideFields.join(', '), 'low', 'A pesticide claim has a registration number on file.', 'Verify the registration and check that the wording matches the authorized label.');
    } else {
      issue(15, 'EPA_PESTICIDE_CLAIM', pesticideFields.join(', '), 'high', 'Listing contains a pesticide claim without a usable EPA registration number.', 'Verify EPA registration and label wording, or remove the pesticide claim.');
    }
  }

  const pixels = /^\d+$/.test(row.main_image_px.trim()) ? Number(row.main_image_px) : NaN;
  const imagePx = Number.isSafeInteger(pixels) && pixels > 0 ? pixels : null;
  if (imagePx === null || imagePx < 1000) {
    issue(8, 'IMAGE_TOO_SMALL_OR_UNKNOWN', 'main_image_px', 'medium', 'Main image size is below 1,000 px or unknown.', 'Check the main image and provide a version at least 1,600 px on the longest side.');
  } else if (imagePx < 1600) {
    issue(4, 'IMAGE_BELOW_TARGET', 'main_image_px', 'low', 'Main image falls below the 1,600 px target.', 'Provide a main image at least 1,600 px on the longest side.');
  }

  const aplus = row.aplus_enabled.trim().toLowerCase();
  const aplusEnabled = ['true', 'yes', '1', 'enabled'].includes(aplus) ? true
    : ['false', 'no', '0', 'disabled'].includes(aplus) ? false : null;
  if (aplusEnabled !== true) issue(2, 'APLUS_NOT_READY', 'aplus_enabled', 'low', 'A+ Content is inactive or unconfirmed.', 'Confirm A+ Content is live if the listing is eligible.');
  return { imagePx, aplusEnabled };
}

function auditListing(row) {
  const issues = [];
  const scores = { title: 25, bullets: 25, backend: 25, compliance: 25 };
  function deduct(dimension) {
    return (points, code, field, severity, message, fix) => {
      scores[dimension] = Math.max(0, scores[dimension] - points);
      issues.push({ code, field, severity, message, fix });
    };
  }

  const { length, hook } = titleChecks(row, deduct('title'));
  const bulletLengths = bulletChecks(row, deduct('bullets'));
  const backend = backendChecks(row, deduct('backend'));
  const { imagePx, aplusEnabled } = readinessChecks(row, deduct('compliance'));
  issues.sort((a, b) => riskRank[b.severity] - riskRank[a.severity]);
  const score = Object.values(scores).reduce((sum, value) => sum + value, 0);
  return {
    asin: row.asin, sku: row.sku, title: row.title, category: row.category?.trim() ?? '',
    titleCharacters: length, mobileTitleHook: hook, bulletCharacters: bulletLengths,
    mainImagePx: imagePx, aplusEnabled, scores, score, grade: grade(score),
    suppressionRisk: issues[0]?.severity ?? 'low',
    originalBackendBytes: backend.originalBytes, optimizedBackendKeywords: backend.keywords,
    optimizedBackendBytes: backend.optimizedBytes, bytesSaved: backend.originalBytes - backend.optimizedBytes,
    removedTerms: backend.removedTerms, issues,
    topComplianceFix: issues[0]?.fix ?? 'No changes flagged.',
  };
}

export function auditCatalog(rows) {
  const asins = rows.map(auditListing);
  const suppressionRiskCounts = { high: 0, medium: 0, low: 0 };
  const issueCounts = Object.create(null);
  const summary = {
    listingCount: asins.length, averageScore: 0, backendOverflowCount: 0,
    originalBackendBytes: 0, optimizedBackendBytes: 0, bytesSaved: 0,
    peakOptimizedBackendBytes: 0, cleanListingCount: 0, issueCounts,
  };
  let scoreSum = 0;
  for (const item of asins) {
    scoreSum += item.score;
    suppressionRiskCounts[item.suppressionRisk]++;
    if (item.originalBackendBytes > backendLimit) summary.backendOverflowCount++;
    if (!item.issues.length) summary.cleanListingCount++;
    summary.originalBackendBytes += item.originalBackendBytes;
    summary.optimizedBackendBytes += item.optimizedBackendBytes;
    summary.bytesSaved += item.bytesSaved;
    summary.peakOptimizedBackendBytes = Math.max(summary.peakOptimizedBackendBytes, item.optimizedBackendBytes);
    for (const { code } of item.issues) issueCounts[code] = (issueCounts[code] ?? 0) + 1;
  }
  summary.averageScore = Math.round(10 * scoreSum / asins.length) / 10;
  return { backendByteLimit: backendLimit, summary, suppressionRiskCounts, asins };
}
