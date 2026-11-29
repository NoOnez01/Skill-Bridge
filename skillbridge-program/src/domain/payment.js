// Mock payment / escrow for a hire (pure). No real money moves: the employer "pays" into a held balance only after the
// worker has submitted the work; it is released to the worker when the job completes (or auto-closes after the worker delivered),
// frozen while disputed, and refunded if the job ends without delivery. Same states a real gateway would report.

export const MAX_AMOUNT = 1_000_000;
export const FEE_RATE = 0; // pilot: no platform fee

export const PAY_LABEL = {
  none: 'ไม่ได้ระบุค่าจ้าง',
  unpaid: 'รอผู้จ้างชำระ (จำลอง)',
  held: 'ชำระแล้ว ระบบถือเงินไว้ (จำลอง)',
  frozen: 'พักเงินไว้ระหว่างโต้แย้ง (จำลอง)',
  released: 'โอนให้ผู้รับงานแล้ว (จำลอง)',
  refunded: 'คืนเงินผู้จ้างแล้ว (จำลอง)',
};

export function parseAmount(value) {
  const n = Number(String(value ?? '').replace(/[,\s]/g, '') || 0);
  return Number.isInteger(n) && n >= 0 && n <= MAX_AMOUNT ? n : null;
}

// Derived from the stored payment ({ status: 'unpaid' | 'held', paidAt, ref }) and the job status.
export function paymentState(job) {
  const amount = Number(job?.amount) || 0;
  if (!amount) return 'none';
  const paid = job.payment?.status === 'held';
  if (!paid) return job.status === 'declined' ? 'none' : 'unpaid';
  if (job.status === 'completed' || job.status === 'auto_closed') return 'released';
  if (job.status === 'disputed') return 'frozen';
  if (job.status === 'declined') return 'refunded';
  return 'held';
}

// Pay only once the work is delivered (submitted or later). Before that the employer sees "waiting for the work".
export const PAYABLE = ['submitted', 'closed', 'completed', 'auto_closed'];
export const canPay = (job, uid) => uid === job?.employerId && paymentState(job) === 'unpaid' && PAYABLE.includes(job.status);
export const waitingForWork = (job) => paymentState(job) === 'unpaid' && ['offered', 'accepted'].includes(job?.status);

export const breakdown = (amount) => {
  const fee = Math.round(amount * FEE_RATE);
  return { amount, fee, toWorker: amount - fee };
};

export const fmtBaht = (n) => `${Number(n || 0).toLocaleString('th-TH')} บาท`;

// Text encoded in the mock QR (not a real PromptPay payload, so nothing can be paid by scanning it).
export const mockPayPayload = (job) => `SKILLBRIDGE-MOCK-PAY|${job.id}|${Number(job.amount) || 0}THB`;
