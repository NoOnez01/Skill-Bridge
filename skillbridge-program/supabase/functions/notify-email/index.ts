// Sends one in-app notification as an email through Gmail SMTP.
// Called by the database trigger private.email_notification() (pg_net) with { id } and the shared secret header.
// Secrets (set with `supabase secrets set`, never in the repo):
//   GMAIL_USER, GMAIL_APP_PASSWORD (a Google "App password", needs 2-step verification), NOTIFY_EMAIL_SECRET
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';
import { buildEmail, emailTarget, recipientUserId } from '../_shared/email.js';

const env = (k: string) => Deno.env.get(k) ?? '';
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  const secret = env('NOTIFY_EMAIL_SECRET');
  if (!secret || req.headers.get('x-notify-secret') !== secret) return reply(401, { error: 'unauthorized' });

  let id = '';
  try { id = String((await req.json())?.id ?? ''); } catch { /* bad body */ }
  if (!id) return reply(400, { error: 'id' });

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data: n } = await db.from('notifications').select('id, recipient, body, href').eq('id', id).maybeSingle();
  if (!n) return reply(404, { error: 'not_found' });

  const uid = recipientUserId(n.recipient);
  if (!uid) return reply(200, { skipped: 'not_an_account' });
  const { data: p } = await db.from('profiles').select('name, email_notify, notify_email').eq('id', uid).maybeSingle();
  const { data: u } = await db.auth.admin.getUserById(uid);
  const linkedEmail = (u?.user?.identities ?? []).map((i) => String(i.identity_data?.email ?? '')).find(Boolean) ?? '';
  const to = emailTarget({ emailNotify: p?.email_notify ?? true, notifyEmail: p?.notify_email ?? '', loginEmail: u?.user?.email || linkedEmail });
  if (!p || !to) return reply(200, { skipped: 'no_address_or_off' });

  const user = env('GMAIL_USER');
  const pass = env('GMAIL_APP_PASSWORD');
  if (!user || !pass) return reply(500, { error: 'gmail_not_configured' });

  const mail = buildEmail(n, { name: p.name, site: env('SITE_URL') || undefined });
  // Port 465 (implicit TLS): Supabase Edge Functions block outbound 25 and 587.
  const smtp = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: user, password: pass } } });
  try {
    await smtp.send({ from: `SkillBridge <${user}>`, to, subject: mail.subject, content: mail.text, html: mail.html });
  } catch (e) {
    console.error('gmail send failed', (e as Error).message);
    return reply(502, { error: 'send_failed' });
  } finally {
    try { await smtp.close(); } catch { /* already closed */ }
  }
  return reply(200, { sent: true });
});
