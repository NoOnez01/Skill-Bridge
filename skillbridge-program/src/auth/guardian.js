// Guardian consent helpers (pure). The database re-checks everything in accept_guardian_invite.

import { eligibility } from '../domain/age.js';

export const CONSENT_VERSION = '2026-11-28-pilot';
export const CONSENT_TEXT = [
  'ข้าพเจ้าเป็นบิดา มารดา หรือผู้ปกครองตามกฎหมายของผู้ใช้รายนี้',
  'ข้าพเจ้ายินยอมให้ผู้ใช้ทำเวิร์กช็อปและเก็บพอร์ตบน SkillBridge และหากอายุ 18–19 ปี ให้รับงานผ่านแพลตฟอร์มได้',
  'ข้าพเจ้าเข้าใจว่าจะได้รับแจ้งทุกครั้งที่ผู้ใช้ตกลงรับงาน และถอนความยินยอมได้โดยแจ้งทีมงาน',
  'ระบบเก็บเฉพาะชื่อ ความสัมพันธ์ วันเกิด และผลการตรวจเลขบัตร (ค่าแฮชและเลข 4 ตัวท้าย) ไม่เก็บเลขบัตรเต็มหรือรูปบัตร',
];
export const RELATIONSHIPS = [['mother', 'มารดา'], ['father', 'บิดา'], ['legal_guardian', 'ผู้ปกครองตามกฎหมาย']];

export function isValidThaiId(value) {
  const d = String(value ?? '').replace(/\D/g, '');
  if (!/^\d{13}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(d[i]) * (13 - i);
  return (11 - (sum % 11)) % 10 === Number(d[12]);
}

export function guardianFormCheck({ guardianName, relationship, idNumber, birthDate, signedName, agree }, today) {
  if (String(guardianName ?? '').trim().length < 2 || String(signedName ?? '').trim().length < 2) return { ok: false, error: 'empty' };
  if (!RELATIONSHIPS.some(([k]) => k === relationship)) return { ok: false, error: 'bad_relationship' };
  if (!isValidThaiId(idNumber)) return { ok: false, error: 'bad_id_number' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(birthDate ?? '')) || eligibility({ birthDate, guardianVerified: true }, today).tier !== 'adult') {
    return { ok: false, error: 'guardian_too_young' };
  }
  if (!agree) return { ok: false, error: 'consent_required' };
  return { ok: true };
}

export const inviteUrl = (base, token) => `${base}#/guardian?t=${encodeURIComponent(token)}`;
export const lineShareUrl = (text) => `https://line.me/R/share?text=${encodeURIComponent(text)}`;
