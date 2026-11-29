// Generated course covers (inline SVG): every course gets a picture even before an admin uploads one.
// Colour + line icon per career field, and the decoration changes with the course level (พื้นฐาน → ขั้นสูง).
// Original artwork drawn here — no external images. An uploaded picture (course.imageUrl) always wins.

import { html, raw } from './html.js';

const FIELD_ART = {
  software: ['#2563eb', '#4f46e5', '<polyline points="34,30 14,50 34,70"/><polyline points="66,30 86,50 66,70"/><line x1="56" y1="24" x2="44" y2="76"/>'],
  data: ['#0891b2', '#2563eb', '<rect x="16" y="52" width="14" height="28" rx="3"/><rect x="43" y="36" width="14" height="44" rx="3"/><rect x="70" y="20" width="14" height="60" rx="3"/><line x1="10" y1="86" x2="90" y2="86"/>'],
  design: ['#db2777', '#7c3aed', '<path d="M50 16a34 34 0 1 0 0 68c6 0 8-5 5-10s0-10 6-10h9a14 14 0 0 0 14-14c0-19-15-34-34-34z"/><circle cx="34" cy="40" r="4"/><circle cx="50" cy="30" r="4"/><circle cx="66" cy="40" r="4"/>'],
  marketing: ['#ea580c', '#db2777', '<path d="M18 42h12l30-16v48L30 58H18z"/><path d="M30 58l6 18"/><path d="M70 38a14 14 0 0 1 0 24"/><path d="M78 30a26 26 0 0 1 0 40"/>'],
  content: ['#7c3aed', '#2563eb', '<path d="M14 22h44v30H32l-12 10V52h-6z"/><path d="M48 46h38v28h-6v10l-12-10H48z"/><line x1="24" y1="34" x2="48" y2="34"/><line x1="58" y1="58" x2="76" y2="58"/>'],
  business: ['#047857', '#0891b2', '<ellipse cx="38" cy="70" rx="20" ry="7"/><path d="M18 70v-10c0 4 9 7 20 7s20-3 20-7v10"/><path d="M18 60v-10c0 4 9 7 20 7s20-3 20-7v10"/><polyline points="60,40 72,28 84,36"/><polyline points="74,26 84,26 84,36"/>'],
  sales: ['#d97706', '#ea580c', '<path d="M22 36h56l-5 46H27z"/><path d="M36 36v-6a14 14 0 0 1 28 0v6"/><path d="M40 56l7 7 14-14"/>'],
  tourism: ['#0284c7', '#0d9488', '<path d="M16 58l68-22-10 14 10 4-12 6-6 12-8-10-26 6z"/><line x1="12" y1="82" x2="88" y2="82"/>'],
  education: ['#4f46e5', '#7c3aed', '<polygon points="50,22 90,40 50,58 10,40"/><path d="M26 48v16c0 6 11 12 24 12s24-6 24-12V48"/><line x1="86" y1="42" x2="86" y2="64"/>'],
  health: ['#e11d48', '#db2777', '<path d="M50 80S16 60 16 38a17 17 0 0 1 34-4 17 17 0 0 1 34 4c0 22-34 42-34 42z"/><polyline points="28,48 40,48 46,38 54,58 60,48 72,48"/>'],
  engineering: ['#475569', '#2563eb', '<circle cx="50" cy="50" r="14"/><path d="M50 18v10M50 72v10M18 50h10M72 50h10M27 27l7 7M66 66l7 7M73 27l-7 7M34 66l-7 7"/><circle cx="50" cy="50" r="26"/>'],
  agrifood: ['#16a34a', '#0d9488', '<path d="M22 78c0-34 22-56 58-56 0 36-22 58-56 58"/><path d="M24 76l34-34"/><path d="M40 60h-10M48 52v-10"/>'],
};
const FALLBACK = ['#2563eb', '#7c3aed', '<circle cx="50" cy="50" r="26"/><line x1="50" y1="36" x2="50" y2="64"/><line x1="36" y1="50" x2="64" y2="50"/>'];

// Level from the title prefix used by the course catalogue.
export function levelOf(title = '') {
  if (/^ขั้นสูง/.test(title)) return 3;
  if (/^รวมทักษะ/.test(title)) return 2;
  if (/^ลงมือทำจริง/.test(title)) return 2;
  return 1;
}

// Small deterministic hash so each course in a field looks a little different.
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function courseArt(course = {}, { label = '' } = {}) {
  const [c1, c2, glyph] = FIELD_ART[course.fieldId] ?? FALLBACK;
  const h = hash(course.id ?? course.title);
  const level = levelOf(course.title);
  const gid = `g${h.toString(36)}`;
  const bx = 120 + (h % 260);
  const by = 90 + ((h >> 4) % 200);
  // Level decoration: 1–3 rings on the left.
  const rings = Array.from({ length: level }, (_, i) => `<circle cx="${bx}" cy="${by}" r="${70 + i * 46}" fill="none" stroke="#fff" stroke-opacity="${0.22 - i * 0.05}" stroke-width="10"/>`).join('');
  return html`<svg class="course-art" viewBox="0 0 1200 630" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${label || 'ภาพหน้าปกคอร์ส'}" xmlns="http://www.w3.org/2000/svg">
    ${raw(`<defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
    <rect width="1200" height="630" fill="url(#${gid})"/>
    <circle cx="${1050 - (h % 120)}" cy="${80 + (h % 60)}" r="190" fill="#fff" fill-opacity=".08"/>
    <circle cx="${200 + (h % 300)}" cy="${600}" r="240" fill="#000" fill-opacity=".07"/>
    ${rings}
    <g transform="translate(700 115) scale(4)"><rect x="0" y="0" width="100" height="100" rx="24" fill="#fff" fill-opacity=".16"/>
      <g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${glyph}</g></g>`)}
  </svg>`;
}
