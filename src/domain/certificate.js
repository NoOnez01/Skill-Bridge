// Verifiable e-certificates (pure). The database issues them (issue_certificate RPC) with the same rules and the
// same hash recipe, so the public verify page can recompute the hash in the browser and show that it matches.

import { sha256Hex } from './sha256.js';
import { isComplete, bestGrade } from './workshop.js';

export const PASS_SCORE = 60;
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I so codes read clearly
export const isCode = (c) => typeof c === 'string' && /^[A-HJ-NP-Z2-9]{10}$/.test(c);

// The graded version with the highest score (first one on ties): this is the work the certificate points to.
export function certifiedVersion(sub) {
  if (!sub?.grades?.length) return null;
  const g = [...sub.grades].sort((a, b) => b.total - a.total || a.versionIndex - b.versionIndex)[0];
  const v = sub.versions[g.versionIndex];
  return v ? { versionIndex: g.versionIndex, total: g.total, version: v } : null;
}

export function certEligibility(sub, workshop) {
  if (!sub || !workshop) return { ok: false, error: 'not_found' };
  const cohort = workshop.cohorts.find((c) => c.id === sub.cohortId);
  if (!cohort || !isComplete(sub, cohort)) return { ok: false, error: 'not_completed_ws' };
  if ((bestGrade(sub) ?? 0) < PASS_SCORE) return { ok: false, error: 'below_pass' };
  return { ok: true };
}

export const evidenceHash = (versionText) => sha256Hex(String(versionText ?? ''));

// Canonical text that is hashed. Keep in sync with issue_certificate() in the growth migration.
export const certificatePayload = ({ code, holderName, workshopTitle, score, issuedOn, evidenceHash: ev }) =>
  [code, holderName, workshopTitle, String(score), issuedOn, ev].join('|');

export const certificateHash = (cert) => sha256Hex(certificatePayload(cert));

export const verifyUrl = (base, code) => `${String(base).replace(/#.*$/, '')}#/verify/${code}`;

export const certificateFor = (state, submissionId) =>
  (state.certificates ?? []).find((c) => c.submissionId === submissionId && !c.revoked) ?? null;
