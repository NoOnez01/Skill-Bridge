// Age tiers from spec §2. Dates are compared as Y/M/D parts so time zones can't shift a birthday.

const parse = (iso) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return { y, m, d };
};

// The pilot runs in Chiang Mai, so "today" is the Bangkok calendar date (UTC+7), not the UTC one.
const bangkokDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' });
export const localDate = (iso) => bangkokDay.format(new Date(iso));

const isLeap =(y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export function ageOn(birthDate, today) {
  const b = parse(birthDate);
  const t = parse(today);
  // A 29 Feb birthday counts as 1 Mar in non-leap years.
  const [bm, bd] = b.m === 2 && b.d === 29 && !isLeap(t.y) ? [3, 1] : [b.m, b.d];
  const hadBirthday = t.m > bm || (t.m === bm && t.d >= bd);
  return t.y - b.y - (hadBirthday ? 0 : 1);
}

const NONE = { canUse: false, canWorkshop: false, canAcceptJobs: false, canChat: false };
const VALID_TIERS = new Set(['blocked', 'minor', 'young', 'adult']);

// Users 20+ have no guardian, so they confirm their age with their 13-digit ID before they can take work or chat
// (needsAgeCheck). Workshops and the portfolio stay open meanwhile.
export function eligibility({ birthDate, ageGroup, guardianVerified, ageVerified }, today) {
  let tier;
  if (birthDate) {
    const age = ageOn(birthDate, today);
    tier = age < 15 ? 'blocked' : age < 18 ? 'minor' : age < 20 ? 'young' : 'adult';
  } else {
    tier = VALID_TIERS.has(ageGroup) ? ageGroup : 'blocked';
  }
  if (tier === 'blocked') return { tier: 'blocked', needsGuardian: false, ...NONE };

  const needsGuardian = tier !== 'adult';
  if (needsGuardian && !guardianVerified) return { tier, needsGuardian, ...NONE };

  const needsAgeCheck = tier === 'adult' && ageVerified !== true;
  const full = tier !== 'minor' && !needsAgeCheck;
  return { tier, needsGuardian, needsAgeCheck, canUse: true, canWorkshop: true, canAcceptJobs: full, canChat: full };
}
