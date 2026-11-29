// Pure helpers for the Gmail notification email. Shared by the notify-email Edge Function (Deno) and the app
// (opt-in form validation), and covered by node tests. No I/O here.

export const SITE_URL = 'https://noonez01.github.io/Skill-Bridge/';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isEmail = (v) => /^[^\s@<>"']{1,64}@[^\s@<>"']+\.[a-z]{2,}$/i.test(String(v ?? '').trim()) && String(v).trim().length <= 254;

// Only notifications addressed to an account get an email. Guardian copies ("guardian:<uid>") are shown in the
// app to the user; guardians have no account or address here, so they are skipped.
export const recipientUserId = (recipient) => (UUID.test(String(recipient ?? '')) ? String(recipient).toLowerCase() : null);

// The address to send to: the person's chosen notify address, else their sign-in email. Null when they turned
// email off or have no address (phone / LINE sign-in without one).
export function emailTarget({ emailNotify = true, notifyEmail = '', loginEmail = '' } = {}) {
  if (!emailNotify) return null;
  for (const v of [notifyEmail, loginEmail]) if (isEmail(v)) return String(v).trim();
  return null;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Links stay inside the app: only "#/..." routes are accepted, anything else falls back to the notifications page.
export function linkFor(href, site = SITE_URL) {
  const route = /^#\/[\w\-/?=&%.]*$/.test(String(href ?? '')) ? href : '#/notifications';
  return site.replace(/#.*$/, '') + route;
}

export function buildEmail({ body, href } = {}, { name = '', site = SITE_URL } = {}) {
  const text0 = String(body ?? '').replace(/\s+/g, ' ').trim().slice(0, 500);
  const subject = `SkillBridge: ${text0.length > 60 ? text0.slice(0, 57) + '...' : text0}`.replace(/[\r\n]/g, ' ');
  const url = linkFor(href, site);
  const hello = name ? `สวัสดีคุณ${name}` : 'สวัสดี';
  const settings = linkFor('#/profile', site);
  const text = `${hello}\n\n${text0}\n\nเปิดดู: ${url}\n\nปิดการแจ้งเตือนทางอีเมลได้ที่โปรไฟล์ > การแจ้งเตือน: ${settings}`;
  const html = `<div style="font-family:'IBM Plex Sans Thai',Tahoma,sans-serif;max-width:520px;margin:auto;color:#1e293b">
<h2 style="color:#4f46e5;margin:0 0 12px">SkillBridge</h2>
<p>${esc(hello)}</p><p style="font-size:16px">${esc(text0)}</p>
<p><a href="${esc(url)}" style="display:inline-block;background:linear-gradient(90deg,#3b82f6,#6366f1);color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none">เปิดดูในแอป</a></p>
<p style="color:#64748b;font-size:12px">ปิดการแจ้งเตือนทางอีเมลได้ที่ <a href="${esc(settings)}">โปรไฟล์ &gt; การแจ้งเตือน</a></p></div>`;
  return { subject, text, html };
}
