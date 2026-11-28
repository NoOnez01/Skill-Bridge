// Pure mapping between Supabase Auth users / `profiles` rows and the app's person records. No network, no DOM.

import { eligibility } from '../domain/age.js';
import { PDPA_VERSION } from '../domain/pdpa.js';

export const displayNameFrom = (user) =>
  String(user?.user_metadata?.name || user?.user_metadata?.full_name || (user?.email ?? '').split('@')[0] || '').trim();

// Validates the first-login form and returns the row to insert into `profiles`.
// Verification fields are omitted on purpose: the database sets them (see the profiles migration).
export function onboardingRow(user, { kind, name, birthDate, employerType, pdpa }, today) {
  if (kind !== 'user') return { ok: false, error: 'wrong_role' }; // sign-up is user-only; 20+ users can also hire
  const n = String(name ?? '').trim();
  if (!n) return { ok: false, error: 'empty' };
  if (kind === 'user') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(birthDate ?? ''))) return { ok: false, error: 'bad_birthdate' };
    if (eligibility({ birthDate, guardianVerified: false }, today).tier === 'blocked') return { ok: false, error: 'too_young' };
    if (!(pdpa === 'on' || pdpa === true)) return { ok: false, error: 'consent_required' };
    return { ok: true, row: { id: user.id, kind, name: n, birth_date: birthDate, employer_type: null, pdpa_version: PDPA_VERSION } };
  }
  return { ok: true, row: { id: user.id, kind, name: n, birth_date: null, employer_type: employerType === 'juristic' ? 'juristic' : 'individual' } };
}

export function personFromProfile(user, profile) {
  const bioText = String(profile.bio ?? '').trim() || 'บัญชีจริง';
  const base = {
    id: `sb:${user.id}`,
    kind: profile.kind,
    name: profile.name,
    email: user.email ?? '',
    real: true,
    verified: false,
    admin: profile.is_admin === true,
  };
  if (profile.kind === 'user') {
    return {
      ...base,
      birthDate: profile.birth_date,
      ...(profile.age_group ? { ageGroup: profile.age_group } : {}),
      guardianVerified: Boolean(profile.guardian_verified),
      bio: bioText,
    };
  }
  return { ...base, verification: profile.verification, requestedType: profile.employer_type, about: bioText };
}

// Maps a row from `my_snapshot().people` (birth_date/email/is_admin omitted for other users) into an app person.
export function publicPersonFromRow(row) {
  const bioText = String(row.bio ?? '').trim() || 'บัญชีจริง';
  const base = {
    id: `sb:${row.id}`,
    kind: row.kind,
    name: row.name,
    email: row.email ?? '',
    real: true,
    verified: false,
    admin: row.is_admin === true,
  };
  if (row.kind === 'user') {
    return {
      ...base,
      birthDate: row.birth_date ?? null,
      ageGroup: row.age_group ?? null,
      guardianVerified: Boolean(row.guardian_verified),
      ageVerified: row.age_verified === true,
      pdpaVersion: row.pdpa_version ?? null,
      pdpaAt: row.pdpa_at ?? null,
      bio: bioText,
    };
  }
  return { ...base, verification: row.verification, requestedType: row.employer_type, about: bioText };
}
