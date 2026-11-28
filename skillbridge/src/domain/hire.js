// Two-sided hire confirmation from spec §5. Pure: every function returns a new job.

export const AUTO_CLOSE_DAYS = 14;
const DAY_MS = 86_400_000;

// action → who may do it, which statuses it applies to, and the resulting status.
const TRANSITIONS = {
  accept: { actor: 'user', from: ['offered'], to: 'accepted' },
  decline: { actor: 'user', from: ['offered'], to: 'declined' },
  submit: { actor: 'user', from: ['accepted'], to: 'submitted' },
  close: { actor: 'employer', from: ['submitted'], to: 'closed' },
  confirmClose: { actor: 'user', from: ['closed'], to: 'completed' },
  dispute: { actor: 'either', from: ['auto_closed'], to: 'disputed' },
};

export const STATUS_LABEL = {
  offered: 'นายจ้างยืนยันจ้างแล้ว รอผู้ใช้รับงาน',
  accepted: 'รับงานแล้ว',
  declined: 'ผู้ใช้ปฏิเสธงาน',
  submitted: 'ส่งงานแล้ว รอนายจ้างปิดงาน',
  closed: 'นายจ้างปิดงานแล้ว รอผู้ใช้ยืนยัน',
  completed: 'ปิดงานเรียบร้อย',
  auto_closed: 'ส่งงานแล้ว นายจ้างไม่ยืนยัน',
  disputed: 'อยู่ระหว่างโต้แย้ง ทีมงานกำลังตรวจสอบ',
};

export const ACTION_LABEL = {
  accept: 'รับงาน',
  decline: 'ปฏิเสธ',
  submit: 'ส่งงานแล้ว',
  close: 'ปิดงาน',
  confirmClose: 'ยืนยันปิดงาน',
  dispute: 'โต้แย้ง',
};

const roleOf = (job, actorId) =>
  actorId === job.employerId ? 'employer' : actorId === job.userId ? 'user' : null;

const roleAllowed = (rule, role) => rule.actor === 'either' || rule.actor === role;

export function createJob({ id, employerId, userId, title }, now) {
  return {
    id, employerId, userId, title,
    status: 'offered',
    submittedAt: null,
    history: [{ action: 'create', actorId: employerId, at: now }],
  };
}

export function applyAction(job, action, actorId, now) {
  const rule = TRANSITIONS[action];
  const role = roleOf(job, actorId);
  if (!role) return { ok: false, error: 'wrong_role' };
  if (!rule) return { ok: false, error: 'invalid_transition' };
  if (!roleAllowed(rule, role)) return { ok: false, error: 'wrong_role' };
  if (!rule.from.includes(job.status)) return { ok: false, error: 'invalid_transition' };
  return {
    ok: true,
    job: {
      ...job,
      status: rule.to,
      submittedAt: action === 'submit' ? now : job.submittedAt,
      history: [...job.history, { action, actorId, at: now }],
    },
  };
}

export function nextActions(job, actorId) {
  const role = roleOf(job, actorId);
  if (!role) return [];
  return Object.entries(TRANSITIONS)
    .filter(([, rule]) => roleAllowed(rule, role) && rule.from.includes(job.status))
    .map(([action]) => action);
}

export function daysLeft(job, now) {
  if (job.status !== 'submitted') return null;
  const remaining = AUTO_CLOSE_DAYS * DAY_MS - (Date.parse(now) - Date.parse(job.submittedAt));
  return Math.max(0, Math.ceil(remaining / DAY_MS));
}

export function tick(job, now) {
  if (job.status !== 'submitted') return job;
  if (Date.parse(now) - Date.parse(job.submittedAt) < AUTO_CLOSE_DAYS * DAY_MS) return job;
  return {
    ...job,
    status: 'auto_closed',
    history: [...job.history, { action: 'autoClose', actorId: 'system', at: now }],
  };
}
