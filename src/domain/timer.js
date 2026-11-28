// Personal time limit per workshop (pure). The clock starts when the user presses "เริ่มทำ" (or sends a first
// version); it ends after the workshop's time limit or at the cohort deadline, whichever comes first.

export const DEFAULT_TIME_LIMIT_DAYS = 7;
const DAY = 86_400_000;

export const startOf = (state, userId, workshopId, cohortId) =>
  (state.starts ?? []).find((x) => x.userId === userId && x.workshopId === workshopId && x.cohortId === cohortId) ?? null;

export function personalDeadline(startAt, workshop, cohort) {
  const days = Number(workshop?.timeLimitDays) > 0 ? Number(workshop.timeLimitDays) : DEFAULT_TIME_LIMIT_DAYS;
  const own = Date.parse(startAt) + days * DAY;
  return new Date(Math.min(own, Date.parse(cohort.deadline))).toISOString();
}

export function timerState(state, userId, workshop, cohort, now) {
  const start = startOf(state, userId, workshop.id, cohort.id);
  if (!start) return { started: false, deadline: cohort.deadline, msLeft: Date.parse(cohort.deadline) - Date.parse(now), timeUp: Date.parse(now) > Date.parse(cohort.deadline) };
  const deadline = personalDeadline(start.at, workshop, cohort);
  const msLeft = Date.parse(deadline) - Date.parse(now);
  return { started: true, startAt: start.at, deadline, msLeft, timeUp: msLeft < 0 };
}

// "2 วัน 5 ชม." / "3 ชม. 10 นาที" / "หมดเวลาแล้ว"
export function fmtLeft(ms) {
  if (ms <= 0) return 'หมดเวลาแล้ว';
  const mins = Math.floor(ms / 60_000);
  const d = Math.floor(mins / 1440); const h = Math.floor((mins % 1440) / 60); const m = mins % 60;
  if (d) return `${d} วัน ${h} ชม.`;
  if (h) return `${h} ชม. ${m} นาที`;
  return `${Math.max(1, m)} นาที`;
}
