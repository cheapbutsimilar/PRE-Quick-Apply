/**
 * Procedural SVG "footage" for the mock Program Monitor. Plate and comp share
 * byte-identical markup for unchanged regions, so Difference blending turns
 * them pure black and only the VFX edits light up.
 */

const W = 320;
const H = 180;

const wrap = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" shape-rendering="geometricPrecision">${body}</svg>`;

const duskBase = `
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#1d2b53"/><stop offset="0.55" stop-color="#7a4b7e"/><stop offset="1" stop-color="#f2925b"/>
  </linearGradient>
  <linearGradient id="road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2530"/><stop offset="1" stop-color="#0f0d12"/></linearGradient>
</defs>
<rect width="320" height="180" fill="url(#sky)"/>
<circle cx="214" cy="104" r="22" fill="#ffd48a" opacity="0.95"/>
<polygon points="0,118 46,86 92,112 140,78 196,116 244,90 320,120 320,180 0,180" fill="#3b2f4a"/>
<polygon points="0,132 70,108 130,128 200,104 260,126 320,112 320,180 0,180" fill="#251d30"/>
<polygon points="120,180 154,124 166,124 200,180" fill="url(#road)"/>
<rect x="158" y="130" width="3" height="10" fill="#f8e3a3"/><rect x="157" y="148" width="5" height="14" fill="#f8e3a3"/>
<rect x="62" y="58" width="3" height="74" fill="#16121c"/>
<rect x="44" y="56" width="40" height="16" rx="2" fill="#16121c"/>
<text x="64" y="68" font-family="Arial, sans-serif" font-size="9" font-weight="700" fill="#ff6f91" text-anchor="middle">MOTEL</text>
<rect x="176" y="140" width="34" height="13" rx="3" fill="#c23b3b"/><rect x="181" y="134" width="22" height="8" rx="3" fill="#a12f2f"/>
<circle cx="183" cy="153" r="3.4" fill="#111"/><circle cx="203" cy="153" r="3.4" fill="#111"/>`;

const nightBase = `
<defs>
  <linearGradient id="nsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070b1d"/><stop offset="1" stop-color="#1e2a4d"/></linearGradient>
</defs>
<rect width="320" height="180" fill="url(#nsky)"/>
<circle cx="262" cy="34" r="12" fill="#e6ecff"/>
<rect x="20" y="70" width="60" height="110" fill="#141a2e"/><rect x="88" y="46" width="70" height="134" fill="#19203a"/>
<rect x="166" y="84" width="54" height="96" fill="#121829"/><rect x="228" y="60" width="74" height="120" fill="#171e35"/>
${Array.from({ length: 6 }, (_, r) =>
  Array.from({ length: 4 }, (_, c) => `<rect x="${96 + c * 15}" y="${56 + r * 18}" width="8" height="9" fill="${(r + c) % 3 === 0 ? '#ffd36b' : '#2a3352'}"/>`).join(''),
).join('')}
${Array.from({ length: 5 }, (_, r) =>
  Array.from({ length: 4 }, (_, c) => `<rect x="${236 + c * 16}" y="${70 + r * 19}" width="8" height="10" fill="${(r * c) % 4 === 1 ? '#8fd3ff' : '#262f4c'}"/>`).join(''),
).join('')}
<rect x="0" y="168" width="320" height="12" fill="#0b0f1c"/>`;

/** Tracking markers + boom mic: things VFX paints out. */
const plateOnlyA = `
<g stroke="#0d0b10" stroke-width="2"><line x1="252" y1="0" x2="290" y2="38"/></g>
<rect x="282" y="34" width="26" height="10" rx="5" fill="#2c2c2c" transform="rotate(42 295 39)"/>
<line x1="30" y1="40" x2="140" y2="52" stroke="#111" stroke-width="0.8"/>`;

const compOnlyA = `
<circle cx="214" cy="104" r="40" fill="#fff4d6" opacity="0.06"/>
<rect x="44" y="56" width="40" height="16" rx="2" fill="#16121c"/>
<text x="64" y="68" font-family="Arial, sans-serif" font-size="9" font-weight="700" fill="#7ee0ff" text-anchor="middle">HOTEL</text>`;

const plateOnlyB = `
<g fill="none" stroke="#2df07a" stroke-width="1.4">
  <path d="M120 104h8M124 100v8"/><path d="M190 120h8M194 116v8"/><path d="M260 140h8M264 136v8"/>
</g>`;

const compOnlyB = `
<rect x="180" y="96" width="30" height="10" rx="2" fill="#ff3d9a" opacity="0.9"/>
<rect x="176" y="92" width="38" height="18" rx="4" fill="#ff3d9a" opacity="0.12"/>`;

const SVG: Record<string, string> = {
  'plate-a': wrap(duskBase + plateOnlyA),
  'vfx-a': wrap(duskBase + compOnlyA),
  'plate-b': wrap(nightBase + plateOnlyB),
  'vfx-b': wrap(nightBase + compOnlyB),
};

const cache = new Map<string, string>();

export function sceneUrl(key: string): string | null {
  const svg = SVG[key];
  if (!svg) return null;
  let url = cache.get(key);
  if (!url) {
    url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    cache.set(key, url);
  }
  return url;
}
