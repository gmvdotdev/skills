import { list, text, typed } from './input.mjs';

const currencies = new Set(Intl.supportedValuesOf('currency'));
export const currency = (value) => currencies.has(value);
export const https = (value) => text(value) && /^https:\/\/[^\s]+$/i.test(value) && URL.canParse(value);
export const images = (value) => Array.isArray(value) && value.length > 0 && value.every(https);
export const isoDate = (value) =>
  text(value) &&
  /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value);
export const schemaEnum = (names) => (value) =>
  text(value) && names.some((name) => value === 'https://schema.org/' + name);
export const availability = schemaEnum([
  'InStock',
  'OutOfStock',
  'PreOrder',
  'PreSale',
  'BackOrder',
  'Discontinued',
  'InStoreOnly',
  'LimitedAvailability',
  'OnlineOnly',
  'SoldOut',
  'Reserved',
]);
export const condition = schemaEnum([
  'NewCondition',
  'UsedCondition',
  'RefurbishedCondition',
  'DamagedCondition',
]);
export const amount = (value) =>
  (typeof value === 'number' || text(value)) &&
  /^\d+(?:\.\d+)?$/.test(String(value)) &&
  Number.isFinite(Number(value));

// Compare base-10 digits without rounding a quoted price through floating point.
export function decimal(value) {
  if (!amount(value)) return null;
  const [whole, fraction = ''] = String(value).split('.');
  return whole.replace(/^0+(?=\d)/, '') + '.' + fraction.replace(/0+$/, '');
}

export const gtinFields = ['gtin', 'gtin8', 'gtin12', 'gtin13', 'gtin14'];
export function validGtin(value, field) {
  if (!text(value) && !Number.isSafeInteger(value)) return false;
  const digits = String(value);
  if (!/^\d+$/.test(digits) || /^0+$/.test(digits)) return false;
  if (
    !(field === 'gtin' ? [8, 12, 13, 14].includes(digits.length) : digits.length === Number(field.slice(4)))
  )
    return false;
  return [...digits].reverse().reduce((sum, d, i) => sum + Number(d) * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

const countries = (value) =>
  list(value).length > 0 && list(value).every((v) => text(v) && /^[A-Z]{2}$/.test(v));
const category = schemaEnum([
  'MerchantReturnFiniteReturnWindow',
  'MerchantReturnNotPermitted',
  'MerchantReturnUnlimitedWindow',
]);
const method = schemaEnum(['ReturnByMail', 'ReturnInStore', 'ReturnAtKiosk']);
const fees = schemaEnum(['FreeReturn', 'ReturnFeesCustomerResponsibility', 'ReturnShippingFees']);
const integer = (value) => amount(value) && Number.isSafeInteger(Number(value));
const days = (value) => integer(value) && Number(value) > 0;
const duration = (value) =>
  typed(value, 'QuantitativeValue') &&
  integer(value.minValue) &&
  integer(value.maxValue) &&
  Number(value.minValue) <= Number(value.maxValue) &&
  ['DAY', 'd'].includes(value.unitCode);

export function validRating(rating) {
  const { ratingValue: value, worstRating: min = 1, bestRating: max = 5 } = rating ?? {};
  return (
    [value, min, max].every(amount) &&
    Number(min) < Number(max) &&
    Number(min) <= Number(value) &&
    Number(value) <= Number(max)
  );
}
export const validCount = (rating) => {
  const counts = [rating?.reviewCount, rating?.ratingCount].filter((v) => v !== undefined);
  return counts.length > 0 && counts.every(days);
};

const choose = (value, fallback, valid, token) =>
  valid(value) ? value : valid(fallback) ? fallback : 'TODO_REPLACE_' + token;

// Validate the captured markup first. Defaults are evidence for drafts only.
export function returns(policy, fallback, check) {
  const p = policy ?? {};
  if (
    (p.applicableCountry &&
      JSON.stringify(p.applicableCountry) !== JSON.stringify(fallback.applicableCountry)) ||
    (p.returnPolicyCategory && p.returnPolicyCategory !== fallback.returnPolicyCategory)
  )
    fallback = {};
  const kind = choose(p.returnPolicyCategory, fallback.returnPolicyCategory, category, 'RETURN_CATEGORY');
  const none = kind.endsWith('/MerchantReturnNotPermitted');
  const finite = kind.endsWith('/MerchantReturnFiniteReturnWindow');
  const methods = (value) => list(value).length && list(value).every(method);
  const hasCategory = category(p.returnPolicyCategory);
  const fields = [
    [4, 'applicableCountry', countries, 'RETURN_COUNTRY'],
    [5, 'returnPolicyCategory', category, 'RETURN_CATEGORY'],
    [3, 'merchantReturnDays', days, 'RETURN_DAYS', !finite],
    [3, 'returnMethod', methods, 'RETURN_METHOD', none],
    [3, 'returnFees', fees, 'RETURN_FEES', none],
  ];
  const patch = { '@type': 'MerchantReturnPolicy' };
  for (const [points, key, valid, code, skip] of fields) {
    const ok =
      key === 'returnPolicyCategory'
        ? hasCategory && typed(p, 'MerchantReturnPolicy')
        : (skip && hasCategory) || valid(p[key]);
    const fix =
      key === 'returnPolicyCategory'
        ? 'Use a typed MerchantReturnPolicy with the verified returnPolicyCategory.'
        : 'Set ' + key + ' from the market’s verified return terms.';
    check('returns', points, ok, code, fix);
    if (!skip || !category(kind)) patch[key] = choose(p[key], fallback[key], valid, code);
  }
  return patch;
}

export function shipping(details, fallback, check, priceCurrency, resolve) {
  const s = details ?? {};
  const rate = resolve(s.shippingRate);
  const destination = resolve(s.shippingDestination);
  const time = resolve(s.deliveryTime);
  // Never carry a default rate across a country or currency boundary.
  const fallbackCurrency = fallback.shippingRate?.currency;
  if (
    (destination?.addressCountry &&
      JSON.stringify(destination.addressCountry) !==
        JSON.stringify(fallback.shippingDestination?.addressCountry)) ||
    (currency(priceCurrency) && priceCurrency !== fallbackCurrency) ||
    (rate?.currency && rate.currency !== fallbackCurrency)
  )
    fallback = {};
  const match = (v) => currency(v) && (!currency(priceCurrency) || priceCurrency === v);
  check(
    'shipping',
    3,
    typed(s, 'OfferShippingDetails'),
    'SHIPPING_TYPE',
    'Add OfferShippingDetails to this offer.',
  );
  check(
    'shipping',
    3,
    typed(rate, 'MonetaryAmount') && amount(rate.value),
    'SHIPPING_RATE',
    'Supply the exact rate as a MonetaryAmount, including zero for verified free shipping.',
  );
  check('shipping', 2, match(rate?.currency), 'SHIPPING_CURRENCY', 'Match shipping currency to the offer.');
  check(
    'shipping',
    4,
    typed(destination, 'DefinedRegion') && countries(destination.addressCountry),
    'SHIPPING_COUNTRY',
    'Set a DefinedRegion with addressCountry.',
  );
  const deliveryTime = { '@type': 'ShippingDeliveryTime' };
  for (const [key, code] of [
    ['handlingTime', 'HANDLING_TIME'],
    ['transitTime', 'TRANSIT_TIME'],
  ]) {
    const value = resolve(time?.[key]);
    check(
      'shipping',
      3,
      typed(time, 'ShippingDeliveryTime') && duration(value),
      code,
      'Set ' + key + ' with minimum and maximum days.',
    );
    const range = choose(value, fallback.deliveryTime?.[key], duration, code);
    deliveryTime[key] = duration(range)
      ? {
          '@type': 'QuantitativeValue',
          minValue: range.minValue,
          maxValue: range.maxValue,
          unitCode: range.unitCode,
        }
      : { '@type': 'QuantitativeValue', minValue: range + '_MIN', maxValue: range + '_MAX', unitCode: 'DAY' };
  }
  return {
    '@type': 'OfferShippingDetails',
    shippingRate: {
      '@type': 'MonetaryAmount',
      value: choose(
        rate?.currency && !match(rate.currency) ? undefined : rate?.value,
        fallback.shippingRate?.value,
        amount,
        'SHIPPING_RATE',
      ),
      currency: choose(rate?.currency, fallback.shippingRate?.currency, match, 'SHIPPING_CURRENCY'),
    },
    shippingDestination: {
      '@type': 'DefinedRegion',
      addressCountry: choose(
        destination?.addressCountry,
        fallback.shippingDestination?.addressCountry,
        countries,
        'SHIPPING_COUNTRY',
      ),
    },
    deliveryTime,
  };
}
