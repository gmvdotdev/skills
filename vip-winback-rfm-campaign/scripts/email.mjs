import { esc, fontCss } from './runtime.mjs';

const skins = {
  editorial: { backdrop: '#F7F4EE', paper: '#FFFFFF', rule: '#EAE5DC', hint: '#F6F4EE', footer: '#746D63' },
  'atelier-dark': { backdrop: '#12231B', paper: '#FCFBF8', rule: '#C8A96A', hint: '#F5F0E4', footer: '#746D63' },
  'atelier-warm': { backdrop: '#F2E7DD', paper: '#FCFAF5', rule: '#DBC2AC', hint: '#F5EAE0', footer: '#746052' },
};

export function emailTemplate(message, brand, platform, { variant = 'editorial', offer } = {}) {
  const preview = platform === 'preview';
  const target = platform === 'klaviyo' && message.recovery ? '{{ event.extra.checkout_url }}'
    : platform === 'shopify' && message.recovery ? '{{ abandoned_checkout.url }}' : message.url;
  const dynamicTarget = !preview && message.recovery;
  const unsubscribe = platform === 'klaviyo' ? '{% unsubscribe %}'
    : platform === 'shopify' ? '{{ unsubscribe_link }} {{ open_tracking }}' : 'Unsubscribe · Preview';
  const stripMarkers = value => value.replace(/[{}]/g, char => char === '{' ? '&#123;' : '&#125;');
  const copy = value => stripMarkers(esc(value));
  const { backdrop, paper, rule, hint, footer } = skins[variant];
  const dark = variant === 'atelier-dark';
  const warm = variant === 'atelier-warm';
  const accent = dark ? '#12231B' : warm ? '#794736' : brand.accent;
  const eyebrow = dark ? rule : accent;
  const title = dark ? '#F6F2E9' : warm ? '#593A2B' : '#1D382B';
  const headline = dark ? '34px' : '32px';
  const serif = "'Iowan Old Style','Palatino Linotype','Book Antiqua',Georgia,'Times New Roman',serif";
  const feature = offer
    ? `<div style="margin:0 0 20px;padding:12px 16px;background:#F2F6F3;border:1px dashed ${accent};text-align:center">
        <strong style="font:600 17px SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:0.1em">${copy(offer.code)}</strong><br>
        <span style="font-size:12px">${copy(offer.terms)}</span>
      </div>`
    : message.feature ? '<p style="margin:0 0 20px;padding:12px 15px;background:' + hint + ';border-left:2px solid '
      + (dark ? rule : accent) + ';font-size:13px;text-align:left">' + copy(message.feature) + '</p>' : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${copy(message.subject)}</title>
<style>${fontCss}
body { font-family:var(--font-sans)!important; -webkit-font-smoothing:antialiased; font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }
.headline { font-family:var(--font-serif)!important; }
@media(max-width:345px){.pad{padding-left:16px!important;padding-right:16px!important}.headline{font-size:28px!important}}
</style></head>
<body style="margin:0;background:${backdrop};color:#3F3D38;font:14px/1.65 -apple-system,BlinkMacSystemFont,Arial,sans-serif">
<span style="display:none;max-height:0;opacity:0;overflow:hidden;mso-hide:all">${copy(message.preheader)}</span>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:${dark ? '0' : '14px'}">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:${paper};border:1px solid ${dark ? '#12231B' : rule};border-top:3px solid ${accent};border-radius:4px;${preview ? (dark ? 'height:596px' : 'height:542px') : ''}">
<tr><td style="padding:${dark ? '12px' : '0'};background:${dark ? '#12231B' : paper}">
<div class="pad" style="padding:${dark ? '43px 24px 41px' : '36px 26px 25px'};text-align:center;${dark ? 'border:1px solid rgba(200,169,106,0.4)' : ''}">
<strong style="font-size:10px;color:${eyebrow};letter-spacing:.24em;text-transform:uppercase">${copy(brand.name)}</strong>
<div style="width:36px;border-top:1px solid ${dark ? rule : accent};margin:16px auto 20px"></div>
<h1 class="headline" style="font:400 ${headline}/1.12 ${serif};letter-spacing:-.02em;color:${title};margin:0">${copy(message.headline)}</h1>
</div></td></tr>
<tr><td class="pad" style="padding:${dark ? '29px 32px 32px' : '4px 30px 26px'};text-align:center">
<p style="margin:0 0 18px;text-align:left">${copy(message.copy)}</p>
${feature}
${preview ? '' : message.recovery && platform === 'shopify' ? '{% if abandoned_checkout.url %}' : message.recovery && platform === 'klaviyo' ? '{% if event.extra.checkout_url %}' : ''}
<a href="${preview ? '#' : dynamicTarget ? target : copy(target)}" style="display:inline-block;background:${accent};color:${dark ? '#E3CA95' : '#FAF8F4'};border:1px solid ${dark ? rule : accent};text-decoration:none;padding:11px 23px;border-radius:3px;font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase">${copy(message.cta)}</a>
${preview ? '' : message.recovery && platform === 'shopify' ? '{% endif %}' : message.recovery && platform === 'klaviyo' ? '{% endif %}' : ''}
</td></tr>
<tr><td style="height:62px;padding:16px 14px;border-top:1px solid #EFECE6;color:${footer};font-size:10px;text-align:center">${copy(brand.address)}<br>${unsubscribe}</td></tr>
</table></td></tr></table></body></html>
`;
}

export function emailFiles(messages, brand, treatments = {}) {
  const files = {};
  for (const message of messages) {
    for (const platform of ['shopify', 'klaviyo']) {
      files[message.id + '.' + platform + '.html'] = emailTemplate(message, brand, platform, treatments[message.id]);
    }
  }
  return files;
}

export function mailFrame(message, brand, options) {
  return '<iframe class="mail-frame" sandbox title="' + esc(message.subject) + '" srcdoc="'
    + esc(emailTemplate(message, brand, 'preview', options)) + '"></iframe>';
}
