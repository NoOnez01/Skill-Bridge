// What came back in the address bar after LINE/Google/email sign-in or linking. Pure, no DOM.

// { code, description } when the auth server reported a failure, otherwise null.
export function authReturnError(search, hash) {
  const h = String(hash ?? '').replace(/^#/, '');
  for (const params of [new URLSearchParams(search ?? ''), new URLSearchParams(h.startsWith('/') ? '' : h)]) {
    if (params.get('error') || params.get('error_code')) {
      return { code: params.get('error_code') || params.get('error'), description: params.get('error_description') ?? '' };
    }
  }
  return null;
}

// Thai explanation. Text from the URL is only matched, never shown: anyone can write a link with any text in it.
export function authErrorText({ code = '', description = '' } = {}) {
  if (code === 'identity_already_exists') return 'บัญชี LINE หรือ Google นี้ผูกกับอีกบัญชีหนึ่งใน SkillBridge แล้ว ใช้บัญชีอื่น หรือติดต่อทีมงานให้ช่วยรวมบัญชี';
  if (code === 'manual_linking_disabled') return 'ยังเชื่อมบัญชีไม่ได้ ทีมงานต้องเปิด "Allow manual linking" ใน Supabase ก่อน';
  if (code === 'otp_expired') return 'ลิงก์ยืนยันหมดอายุหรือถูกใช้ไปแล้ว ขอลิงก์ใหม่อีกครั้ง';
  if (code === 'access_denied') return 'ยกเลิกการเข้าสู่ระบบแล้ว ลองใหม่ได้ทุกเมื่อ';
  if (/exchange external code/i.test(description)) return 'เข้าสู่ระบบไม่สำเร็จ: ทีมงานต้องตรวจ Client ID และ secret ของ LINE/Google ใน Supabase';
  if (/email.*external provider|external provider.*email/i.test(description)) return 'เข้าสู่ระบบไม่สำเร็จ: ผู้ให้บริการไม่ได้ส่งอีเมลมา ทีมงานต้องเปิด "Allow users without email" ใน Supabase';
  const safe = /^[a-z_]{1,40}$/.test(code) ? ` (รหัส ${code})` : '';
  return `เข้าสู่ระบบหรือเชื่อมบัญชีไม่สำเร็จ ลองใหม่อีกครั้ง${safe}`;
}
