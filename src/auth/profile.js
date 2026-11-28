// Pure mapping between Supabase Auth users / `profiles` rows and the app's person records. No network, no DOM.

import { eligibility } from '../domain/age.js';

export const displayNameFrom = (user) =>
  String(user?.user_metadata?.name || user?.user_metadata?.full_name || (user?.email ?? '').split('@')[0] || '').trim();

// Validates the first-login form and returns the row to insert into `profiles`.
// Verification fields are omitted on purpose: the database sets them (see the profiles migration).
export function onboardingRow(user, { kind, name, birthDate, employerType }, today) {
  if (kind !== 'user' && kind !== 'employer') return { ok: false, error: 'wrong_role' };
  const n = String(name ?? '').trim();
  if (!n) return { ok: false, error: 'empty' };
  if (kind === 'user') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(birthDate ?? ''))) return { ok: false, error: 'bad_birthdate' };
    if (eligibility({ birthDate, guardianVerified: false }, today).tier === 'blocked') return { ok: false, error: 'too_young' };
    return { ok: true, row: { id: user.id, kind, name: n, birth_date: birthDate, employer_type: null } };
  }
  return { ok: true, row: { id: user.id, kind, name: n, birth_date: null, employer_type: employerType === 'juristic' ? 'juristic' : 'individual' } };
}

export function personFromProfile(user, profile) {
  const base = { id: `sb:${user.id}`, kind: profile.kind, name: profile.name, email: user.email ?? '', real: true, verified: false, admin: profile.is_admin === true };
  if (profile.kind === 'user') {
    return { ...base, birthDate: profile.birth_date, guardianVerified: Boolean(profile.guardian_verified), bio: 'บัญชีจริง' };
  }
  return { ...base, verification: profile.verification, requestedType: profile.employer_type, about: 'บัญชีจริง' };
}
