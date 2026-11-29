// Courses host workshops (pure). A course is online or onsite; every workshop belongs to one course.
// The workshop owner decides what a submission must contain (text, a link, files and which file kinds).

import { fileKind } from './media.js';

export const MODES = { online: 'ออนไลน์', onsite: 'ออนไซต์' };
export const FILE_KINDS = { image: 'รูปภาพ', video: 'วิดีโอ', pdf: 'PDF', code: 'ไฟล์โค้ด', zip: 'ไฟล์ zip' };
export const RULE_LEVELS = { required: 'ต้องมี', optional: 'ไม่บังคับ', off: 'ไม่ใช้' };
export const DEFAULT_RULES = { text: 'required', link: 'optional', files: 'optional', fileKinds: Object.keys(FILE_KINDS), prompt: '' };

const level = (v, fallback) => (Object.hasOwn(RULE_LEVELS, v) ? v : fallback);

export function normalizeRules(r) {
  const kinds = (Array.isArray(r?.fileKinds) ? r.fileKinds : DEFAULT_RULES.fileKinds).filter((k) => Object.hasOwn(FILE_KINDS, k));
  const rules = {
    text: level(r?.text, DEFAULT_RULES.text),
    link: level(r?.link, DEFAULT_RULES.link),
    files: level(r?.files, DEFAULT_RULES.files),
    fileKinds: kinds.length ? kinds : DEFAULT_RULES.fileKinds,
    prompt: String(r?.prompt ?? '').trim().slice(0, 200),
  };
  // A submission must be able to contain something.
  if (rules.text === 'off' && rules.link === 'off' && rules.files === 'off') rules.text = 'required';
  return rules;
}

export const rulesOf = (workshop) => normalizeRules(workshop?.submitRules);

// Checks one version against the workshop's rules. `files` is uploaded metadata ({ name, type }).
export function checkSubmission(rules, { text = '', link = '', files = [] }) {
  const t = String(text ?? '').trim();
  const l = String(link ?? '').trim();
  const f = Array.isArray(files) ? files : [];
  if (rules.text === 'off' && t) return { ok: false, error: 'text_off' };
  if (rules.link === 'off' && l) return { ok: false, error: 'link_off' };
  if (rules.files === 'off' && f.length) return { ok: false, error: 'files_off' };
  if (rules.text === 'required' && !t) return { ok: false, error: 'need_text' };
  if (rules.link === 'required' && !l) return { ok: false, error: 'need_link' };
  if (rules.files === 'required' && !f.length) return { ok: false, error: 'need_files' };
  if (l && (!/^https?:\/\/\S+$/i.test(l) || l.length > 300)) return { ok: false, error: 'bad_url' };
  if (f.some((x) => !rules.fileKinds.includes(fileKind(x)))) return { ok: false, error: 'file_kind' };
  if (!t && !l && !f.length) return { ok: false, error: 'empty' };
  return { ok: true };
}

// Workshops of a course, and the course of a workshop.
export const workshopsOf = (state, courseId) => state.workshops.filter((w) => w.courseId === courseId);
export const courseOf = (state, workshop) => (state.courses ?? []).find((c) => c.id === workshop?.courseId) ?? null;
export const coursesWithWorkshops = (state) => (state.courses ?? []).filter((c) => state.workshops.some((w) => w.courseId === c.id));

// Text the mock grader reads: the written part plus the link and file names (so link/file-only work still scores).
export const gradableText = (version) =>
  [version?.text ?? '', version?.link ?? '', ...(version?.files ?? []).map((f) => f.name)].filter(Boolean).join(' ');

// Admin form fields (ruleText, ruleLink, ruleFiles, kinds[], prompt) → submission rules.
export function rulesFromForm({ ruleText, ruleLink, ruleFiles, kinds, prompt } = {}) {
  return normalizeRules({ text: ruleText, link: ruleLink, files: ruleFiles, fileKinds: [].concat(kinds ?? []).flatMap((k) => String(k).split(',')).filter(Boolean), prompt });
}

// Rollout fallback: workshops from an older database have no courseId; attach each to the first course of its field.
export function linkCourses(workshops, courses) {
  return workshops.map((w) => (w.courseId ? w : { ...w, courseId: courses.find((c) => c.fieldId === w.fieldId)?.id ?? null }));
}

// Course cover picture (resized in the browser) and the short description shown on the card and the course page.
export const COURSE_IMAGE = { w: 1200, h: 630, crop: true };
export const MAX_SUMMARY = 500;

// Up to 3 skill rows from the course form (axisId/from/to, axisId2/from2/to2, axisId3/from3/to3). Row 1 is required;
// empty extra rows are skipped. → { ok, axes } or { ok: false, error }.
export const MAX_COURSE_AXES = 3;
export function axesFromForm(payload = {}, field) {
  const rows = [];
  for (const sfx of ['', '2', '3']) {
    const axisId = String(payload[`axisId${sfx}`] ?? '').trim();
    if (!axisId) { if (!sfx) return { ok: false, error: 'not_found' }; continue; }
    if (!field?.axes.some((a) => a.id === axisId)) return { ok: false, error: 'not_found' };
    const from = Number(payload[`from${sfx}`]); const to = Number(payload[`to${sfx}`]);
    if (![from, to].every((n) => Number.isInteger(n) && n >= 0 && n <= 4) || from >= to) return { ok: false, error: 'bad_range' };
    if (!rows.some((r) => r.axisId === axisId)) rows.push({ axisId, from, to });
  }
  return { ok: true, axes: rows.slice(0, MAX_COURSE_AXES) };
}
