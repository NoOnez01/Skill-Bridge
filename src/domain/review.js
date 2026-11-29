// Two review forms (pure): the employer reviews the worker, the worker reviews the employer. Each has its own yes/no
// questions plus an optional comment written by the reviewer. Stored on review.answers as
// { role: 'worker' | 'employer' (who is being reviewed), <question keys>: boolean, comment?: string }.
// Reviews from before the split (no role) keep the original three questions from spec §4.

export const MAX_COMMENT = 500;

export const REVIEW_FORMS = {
  worker: {
    title: 'รีวิวผู้รับงาน',
    as: 'ในฐานะผู้รับงาน',
    questions: [
      ['quality', 'งานมีคุณภาพตามที่ตกลงไหม'],
      ['onTime', 'ส่งงานตรงเวลาไหม'],
      ['communication', 'สื่อสารชัดเจน ตอบไวไหม'],
      ['rehire', 'อยากจ้างคนนี้อีกไหม'],
    ],
    placeholder: 'เล่าเพิ่มเติม เช่น จุดเด่นของงาน หรือสิ่งที่อยากให้ปรับ',
  },
  employer: {
    title: 'รีวิวผู้จ้าง',
    as: 'ในฐานะผู้จ้าง',
    questions: [
      ['clearBrief', 'อธิบายงานชัดเจนไหม'],
      ['paidOnTime', 'จ่ายเงินตามที่ตกลงไหม'],
      ['respectful', 'สุภาพ ให้เกียรติไหม'],
      ['workAgain', 'อยากทำงานกับผู้จ้างนี้อีกไหม'],
    ],
    placeholder: 'เล่าเพิ่มเติม เช่น บรีฟงานเป็นอย่างไร ตอบไวไหม',
  },
};

export const LEGACY_QUESTIONS = [
  ['rehire', 'จะจ้างหรือทำงานกับคนนี้อีกไหม'],
  ['onTime', 'ส่งงาน (หรือจ่ายงาน) ตรงเวลาไหม'],
  ['asAgreed', 'งานตรงตามที่ตกลงไหม'],
];

export const ALL_KEYS = [...new Set(Object.values(REVIEW_FORMS).flatMap((f) => f.questions.map(([k]) => k)))];

// The reviewer fills the form for the other side: the employer gets the "worker" form and vice versa.
export const formRoleFor = (job, reviewerId) => (reviewerId === job.employerId ? 'worker' : 'employer');

export const questionsOf = (answers) => REVIEW_FORMS[answers?.role]?.questions ?? LEGACY_QUESTIONS;

const yes = (v) => v === true || v === 'yes' || v === 'true';

export function cleanAnswers(role, raw = {}) {
  const out = { role };
  for (const [k] of REVIEW_FORMS[role].questions) out[k] = yes(raw[k]);
  const comment = String(raw.comment ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_COMMENT);
  if (comment) out.comment = comment;
  return out;
}

export const yesFraction = (answers) => {
  const qs = questionsOf(answers);
  return qs.filter(([k]) => answers?.[k] === true).length / qs.length;
};

// Yes-rate per question, grouped by form (one account can be reviewed both as a worker and as an employer).
export function breakdownOf(reviews) {
  const groups = [];
  for (const role of ['worker', 'employer', null]) {
    const list = reviews.filter((r) => (REVIEW_FORMS[r.answers?.role] ? r.answers.role : null) === role);
    if (!list.length) continue;
    const qs = role ? REVIEW_FORMS[role].questions : LEGACY_QUESTIONS;
    groups.push({
      role,
      label: role ? REVIEW_FORMS[role].as : 'รีวิวแบบเดิม',
      count: list.length,
      rows: qs.map(([k, q]) => ({ key: k, question: q, pct: Math.round((100 * list.filter((r) => r.answers[k] === true).length) / list.length) })),
    });
  }
  return groups;
}
