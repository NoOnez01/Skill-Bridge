// Phone sign-in helpers (pure). Supabase sends a one-time SMS code; numbers must be E.164 (+66…).

// "081-234-5678", "0812345678", "+66 81 234 5678", "66812345678" → "+66812345678"; anything else → null.
export function normalizeThaiPhone(value) {
  const digits = String(value ?? '').replace(/[^\d+]/g, '');
  let local;
  if (/^\+66\d{9}$/.test(digits)) local = digits.slice(3);
  else if (/^66\d{9}$/.test(digits)) local = digits.slice(2);
  else if (/^0\d{9}$/.test(digits)) local = digits.slice(1);
  else return null;
  return /^[689]\d{8}$/.test(local) ? `+66${local}` : null; // Thai mobile numbers start with 06, 08 or 09
}

export const isOtp = (code) => /^\d{6}$/.test(String(code ?? '').trim());

// Shown back to the user while they wait for the SMS: +66812345678 → 081-xxx-5678
export const maskPhone = (e164) => (e164 ? `0${e164.slice(3, 5)}-xxx-${e164.slice(-4)}` : '');
