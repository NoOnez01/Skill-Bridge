// Password rules for adding/changing a password on an existing account (e.g. a LINE account that wants email sign-in).
// Returns an error code (shown via ERROR_TEXT) or '' when the password is acceptable.

export const MIN_PASSWORD = 8;

export function passwordProblem(password, confirm) {
  const pw = String(password ?? '');
  if (pw.length < MIN_PASSWORD) return 'password_short';
  if (pw.length > 72) return 'password_long'; // bcrypt limit used by Supabase Auth
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'password_weak';
  if (pw !== String(confirm ?? '')) return 'password_mismatch';
  return '';
}
