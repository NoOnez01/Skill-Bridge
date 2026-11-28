// Credit from spec §4: unique reviewers (not jobs), verified reviewers weigh more, method shown to all.

const VERIFIED_WEIGHT = 1;
const UNVERIFIED_WEIGHT = 0.5;
const AUTO_CLOSED = new Set(['auto_closed', 'disputed']);

const yesFraction = ({ rehire, onTime, asAgreed }) => [rehire, onTime, asAgreed].filter(Boolean).length / 3;

const pct = (list, key) => Math.round((100 * list.filter((r) => r.answers[key]).length) / list.length);

export function computeCredit(subjectId, { reviews, jobs, people }) {
  const active = reviews.filter((r) => r.toId === subjectId && r.status !== 'removed');
  const entries = active.map((r) => ({ fromId: r.fromId, value: yesFraction(r.answers) }));

  const autoClosed = jobs.filter((j) => j.employerId === subjectId && AUTO_CLOSED.has(j.status));
  for (const j of autoClosed) entries.push({ fromId: j.userId, value: 0 });

  const byReviewer = new Map();
  for (const { fromId, value } of entries) {
    byReviewer.set(fromId, [...(byReviewer.get(fromId) ?? []), value]);
  }

  let weighted = 0;
  let totalWeight = 0;
  let verifiedReviewers = 0;
  for (const [fromId, values] of byReviewer) {
    const verified = Boolean(people[fromId]?.verified);
    const weight = verified ? VERIFIED_WEIGHT : UNVERIFIED_WEIGHT;
    if (verified) verifiedReviewers += 1;
    weighted += weight * (values.reduce((a, b) => a + b, 0) / values.length);
    totalWeight += weight;
  }

  const uniqueReviewers = byReviewer.size;
  const explanation = [
    `คิดจากผู้รีวิว ${uniqueReviewers} รายที่ไม่ซ้ำกัน (ยืนยันตัวตนแล้ว ${verifiedReviewers} ราย)`,
    'รีวิวจากผู้ที่ยืนยันตัวตนแล้วมีน้ำหนัก 1 เท่า ยังไม่ยืนยันมีน้ำหนัก 0.5 เท่า',
    'หลายงานจากผู้รีวิวคนเดียวกันนับเป็น 1 ราย',
  ];
  if (autoClosed.length > 0) {
    explanation.push(`งานที่ปิดอัตโนมัติเพราะนายจ้างไม่ยืนยัน ${autoClosed.length} งาน นับเป็น 0 คะแนน`);
  }

  return {
    isNew: uniqueReviewers === 0,
    score: uniqueReviewers === 0 ? null : Math.round((100 * weighted) / totalWeight),
    uniqueReviewers,
    verifiedReviewers,
    autoClosedCount: autoClosed.length,
    breakdown: active.length === 0 ? null
      : { rehire: pct(active, 'rehire'), onTime: pct(active, 'onTime'), asAgreed: pct(active, 'asAgreed') },
    explanation,
  };
}
