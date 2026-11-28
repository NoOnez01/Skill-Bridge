// "Search by meaning" over finished work (pure). Stand-in for embeddings + vector search: TF-IDF over Thai
// character n-grams, English words and concept tags (synonym groups), compared with cosine similarity.
// Same input/output as a future pgvector search: (state, need text) → ranked people with a match % and evidence.

import { eligibility, localDate } from './age.js';
import { isComplete } from './workshop.js';

// Synonym groups: any member in the text adds the concept tag, so "โลโก้" finds work that says "กราฟิก".
export const CONCEPTS = {
  'กราฟิก': ['กราฟิก', 'ออกแบบ', 'โปสเตอร์', 'โลโก้', 'ป้าย', 'ฟอนต์', 'แบนเนอร์', 'อาร์ตเวิร์ก', 'เมนู', 'กริด', 'poster', 'logo', 'graphic', 'canva', 'figma', 'illustrator'],
  'โซเชียลมีเดีย': ['โซเชียล', 'โพสต์', 'เฟซบุ๊ก', 'เพจ', 'แคปชั่น', 'คอนเทนต์', 'ปฏิทินโพสต์', 'facebook', 'instagram', 'tiktok', 'content', 'social'],
  'การตลาด': ['การตลาด', 'โปรโมต', 'โฆษณา', 'ยอดขาย', 'ยอดเข้าถึง', 'กลุ่มเป้าหมาย', 'ลูกค้า', 'แคมเปญ', 'marketing', 'ads', 'kpi', 'campaign'],
  'เว็บไซต์': ['เว็บ', 'เว็บไซต์', 'หน้าเว็บ', 'html', 'css', 'javascript', 'responsive', 'media query', 'header', 'footer', 'website', 'frontend'],
  'ถ่ายภาพ': ['ถ่ายภาพ', 'ถ่ายรูป', 'ภาพสินค้า', 'กล้อง', 'แต่งภาพ', 'photo', 'lightroom'],
  'วิดีโอ': ['วิดีโอ', 'ตัดต่อ', 'คลิป', 'ไลฟ์', 'video', 'reels', 'capcut', 'premiere'],
  'ข้อมูล': ['ข้อมูล', 'ตาราง', 'วิเคราะห์', 'สถิติ', 'กราฟ', 'excel', 'sheet', 'dashboard', 'data'],
  'งานเขียน': ['เขียน', 'บทความ', 'แปล', 'เรื่องเล่า', 'สคริปต์', 'copywriting', 'บทพูด', 'writing'],
  'ร้านค้าชุมชน': ['ร้าน', 'ชุมชน', 'ผ้าทอ', 'กาแฟ', 'สินค้า', 'ขายออนไลน์', 'แม่ค้า', 'โอทอป', 'otop', 'shop'],
};

const THAI = /[฀-๿]+/g;
const LATIN = /[a-z0-9]{2,}/g;

export function conceptsIn(text) {
  const t = String(text ?? '').toLowerCase();
  return Object.entries(CONCEPTS).filter(([, words]) => words.some((w) => t.includes(w))).map(([c]) => c);
}

export function tokenize(text) {
  const t = String(text ?? '').toLowerCase();
  const tokens = [];
  for (const run of t.match(THAI) ?? []) {
    for (let i = 0; i + 2 <= run.length; i++) tokens.push(run.slice(i, i + 2));
    for (let i = 0; i + 3 <= run.length; i++) tokens.push(run.slice(i, i + 3));
  }
  tokens.push(...(t.match(LATIN) ?? []));
  for (const c of conceptsIn(t)) tokens.push(`#${c}`, `#${c}`, `#${c}`, `#${c}`); // concepts weigh more than n-grams
  return tokens;
}

const counts = (tokens) => {
  const m = new Map();
  for (const tok of tokens) m.set(tok, (m.get(tok) ?? 0) + 1);
  return m;
};

function vectorize(tf, idf) {
  const v = new Map();
  let norm = 0;
  for (const [tok, n] of tf) {
    const w = (1 + Math.log(n)) * (idf.get(tok) ?? 0);
    if (w) { v.set(tok, w); norm += w * w; }
  }
  return { v, norm: Math.sqrt(norm) };
}

const cos = (a, b) => {
  if (!a.norm || !b.norm) return 0;
  let dot = 0;
  const [small, big] = a.v.size < b.v.size ? [a.v, b.v] : [b.v, a.v];
  for (const [tok, w] of small) dot += w * (big.get(tok) ?? 0);
  return dot / (a.norm * b.norm);
};

// One document per person: their finished work (latest version), the workshop title, track and outcomes.
function documents(state, now) {
  return Object.values(state.people)
    .filter((p) => p.kind === 'user' && eligibility(p, localDate(now)).canUse)
    .map((p) => {
      const pieces = state.submissions
        .filter((s) => s.userId === p.id)
        .map((s) => ({ s, w: state.workshops.find((x) => x.id === s.workshopId) }))
        .filter(({ s, w }) => w && isComplete(s, w.cohorts.find((c) => c.id === s.cohortId) ?? { deadline: '' }))
        .map(({ s, w }) => ({ workshop: w, text: s.versions.at(-1)?.text ?? '', meta: [w.title, w.track, ...(w.learningOutcomes ?? [])].join(' ') }));
      return { person: p, pieces, text: [p.bio ?? '', ...pieces.map((x) => `${x.text} ${x.meta}`)].join(' ') };
    })
    .filter((d) => d.pieces.length);
}

export function semanticSearch(state, need, now, { min = 0.05, limit = 20 } = {}) {
  const q = String(need ?? '').trim().slice(0, 500);
  if (!q) return [];
  const docs = documents(state, now);
  if (!docs.length) return [];
  const tfs = docs.map((d) => counts(tokenize(d.text)));
  const qtf = counts(tokenize(q));
  const df = new Map();
  for (const tf of [...tfs, qtf]) for (const tok of tf.keys()) df.set(tok, (df.get(tok) ?? 0) + 1);
  const n = tfs.length + 1;
  const idf = new Map([...df].map(([tok, d]) => [tok, Math.log((n + 1) / (d + 1)) + 1]));
  const qv = vectorize(qtf, idf);
  const qConcepts = conceptsIn(q);
  return docs
    .map((d, i) => {
      const score = cos(qv, vectorize(tfs[i], idf));
      // Evidence: the piece of work closest to the request.
      const best = d.pieces
        .map((piece) => ({ piece, s: cos(qv, vectorize(counts(tokenize(`${piece.text} ${piece.meta}`)), idf)) }))
        .sort((a, b) => b.s - a.s)[0].piece;
      const shared = conceptsIn(d.text).filter((c) => qConcepts.includes(c));
      return { userId: d.person.id, name: d.person.name, score, match: Math.round(score * 100), workshopTitle: best.workshop.title, snippet: best.text.slice(0, 140), concepts: shared };
    })
    .filter((r) => r.score >= min)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
