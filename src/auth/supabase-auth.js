// Thin browser wrapper around supabase-js (loaded from the CDN on first use). All network calls live here.

import { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_JS_URL, LINE_PROVIDER } from '../config.js';

export const isConfigured = () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

let clientPromise = null;
export function client() {
  // The SDK is a UMD bundle served from this site (src/vendor), so no third-party script runs with the session.
  // Imported as a module it registers itself on globalThis.supabase.
  clientPromise ??= import(SUPABASE_JS_URL).then((m) => (m?.createClient ? m : globalThis.supabase).createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
  }));
  return clientPromise;
}

// Back to the same page; the hash router takes over after the code exchange.
const redirectTo = () => `${location.origin}${location.pathname}`;

export async function signInWithLine() {
  const sb = await client();
  // bot_prompt=aggressive asks the user to add the linked LINE Official Account as a friend during login.
  return sb.auth.signInWithOAuth({ provider: LINE_PROVIDER, options: { redirectTo: redirectTo(), queryParams: { bot_prompt: 'aggressive' } } });
}

export async function signInWithGoogle() {
  const sb = await client();
  return sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectTo() } });
}

// Add Google to the signed-in account (e.g. a LINE account). Needs "Allow manual linking" in Supabase Auth.
export async function linkGoogle() {
  const sb = await client();
  return sb.auth.linkIdentity({ provider: 'google', options: { redirectTo: redirectTo() } });
}

// Add LINE to the signed-in account (e.g. a Google or email account).
export async function linkLine() {
  const sb = await client();
  return sb.auth.linkIdentity({ provider: LINE_PROVIDER, options: { redirectTo: redirectTo(), queryParams: { bot_prompt: 'aggressive' } } });
}

// Fetch all sign-in methods together so the email and LINE status belong to the same account.
export async function signInMethods() {
  const sb = await client();
  const { data, error } = await sb.auth.getUser();
  if (error) throw error;
  const user = data.user;
  if (!Array.isArray(user?.identities)) throw new Error('missing_identities');
  return {
    email: user.email ?? '',
    pendingEmail: user.new_email ?? '',
    identities: user.identities.map(({ provider, identity_data: info }) => ({
      provider, email: info?.email ?? '', name: info?.name || info?.full_name || info?.displayName || '',
    })),
  };
}

// Add or change the password of the signed-in account, so it can also sign in with email + password.
export async function setPassword(password) {
  const sb = await client();
  return sb.auth.updateUser({ password });
}

// Account without an email (e.g. LINE that shared none): add email + password. Supabase emails a confirmation link;
// once it is clicked, email + password sign-in reaches this same account.
export async function addEmailPassword(email, password) {
  const sb = await client();
  return sb.auth.updateUser({ email, password }, { emailRedirectTo: redirectTo() });
}

export async function uploadProfileImage(path, blob) {
  const sb = await client();
  const { error } = await sb.storage.from('profile-images').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}

export async function addShowcase({ title, description, url, imagePath }) {
  return rpc('add_showcase', { p_title: title, p_description: description ?? '', p_url: url ?? '', p_image_path: imagePath || null });
}

export async function removeShowcase(id) {
  return rpc('remove_showcase', { p_id: id });
}

export async function uploadShowcaseImage(path, blob) {
  const sb = await client();
  const { error } = await sb.storage.from('portfolio').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return path;
}

export async function setProfileImage(kind, path) {
  return rpc('set_profile_image', { p_kind: kind, p_path: path || null });
}

export async function verifyWithIapp(form) {
  const sb = await client();
  const { data, error } = await sb.functions.invoke('verify-iapp', { body: form });
  if (error) {
    try { return { error: (await error.context.json()).error }; }
    catch { return { error: 'unavailable' }; }
  }
  return data?.verified === true ? { verified: true } : { error: 'unavailable' };
}

export async function signInWithPassword(email, password) {
  const sb = await client();
  return sb.auth.signInWithPassword({ email, password });
}

export async function signUpWithPassword(email, password, name) {
  const sb = await client();
  return sb.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo(), data: { name } } });
}

export async function signOut() {
  const sb = await client();
  return sb.auth.signOut();
}

// The signed-in user's access token (for Edge Functions that must know who is calling).
export async function accessToken() {
  if (!isConfigured()) return '';
  const sb = await client();
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? '';
}

// True when the server says the saved session's account is gone (deleted user, revoked session, bad token).
// Network failures and 5xx are NOT dead sessions — we keep the user signed in and let the next call retry.
const DEAD_CODES = new Set(['user_not_found', 'session_not_found', 'bad_jwt', 'refresh_token_not_found']);
export function isDeadSession(error) {
  if (!error) return false;
  if (DEAD_CODES.has(error.code)) return true;
  if (error.status === 401 || error.status === 403) return true;
  return /sub claim in JWT does not exist|session.*not found/i.test(error.message ?? '');
}

// getSession() only reads the browser's copy, which survives the account being deleted server-side.
// Ask the server once per account per page load; on a dead session, sign out locally and act signed out.
let verifiedUserId = null;
export async function currentUser() {
  const sb = await client();
  const { data } = await sb.auth.getSession();
  const user = data.session?.user ?? null;
  if (!user || user.id === verifiedUserId) return user;
  const { error } = await sb.auth.getUser();
  if (isDeadSession(error)) {
    verifiedUserId = null;
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    return null;
  }
  if (!error) verifiedUserId = user.id;
  return user;
}

export async function loadProfile(userId) {
  const sb = await client();
  const { data, error } = await sb.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function createProfile(row) {
  const sb = await client();
  const { data, error } = await sb.from('profiles').insert(row).select('*').single();
  if (error) throw error;
  return data;
}

export async function onAuthChange(callback) {
  const sb = await client();
  sb.auth.onAuthStateChange((event, session) => callback(event, session?.user ?? null));
}

// ---------- Guardian consent (RPCs defined in the guardian_consent migration) ----------
const rpc = async (fn, args) => {
  const sb = await client();
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw error;
  return data;
};

export async function createGuardianInvite() {
  const rows = await rpc('create_guardian_invite');
  return rows?.[0] ?? null; // { token, expires_at }
}

export async function guardianInviteInfo(token) {
  const rows = await rpc('guardian_invite_info', { p_token: token });
  return rows?.[0] ?? null; // { child_name, expires_at } or null when invalid
}

// The ID number travels over HTTPS to the database function, which stores only a peppered hash and the last 4 digits.
export async function acceptGuardianInvite(token, f, consentVersion) {
  return rpc('accept_guardian_invite', {
    p_token: token, p_guardian_name: f.guardianName, p_relationship: f.relationship, p_id_number: f.idNumber,
    p_birth_date: f.birthDate, p_signed_name: f.signedName, p_consent_version: consentVersion,
  });
}

// ---------- Team (admin) RPCs; the database refuses them unless profiles.is_admin is true ----------
export async function adminListProfiles() {
  return (await rpc('admin_list_profiles')) ?? [];
}

export async function adminSetProfile(id, field, value) {
  return rpc('admin_set_profile', { p_id: id, p_field: field, p_value: String(value) });
}

// ---------- Shared data RPCs ----------
export async function publicLanding() {
  return rpc('public_landing');
}

export async function mySnapshot() {
  return rpc('my_snapshot');
}

// Display name: the "update own profile" RLS policy allows it; triggers keep birth date and checks frozen.
export async function updateName(name) {
  const sb = await client();
  const user = await currentUser();
  if (!user) throw new Error('signed_out');
  const { error } = await sb.from('profiles').update({ name: String(name).trim().slice(0, 120) }).eq('id', user.id);
  if (error) throw error;
  return true;
}

export async function updateBio(bio) {
  return rpc('update_bio', { p_bio: String(bio ?? '') });
}

export async function submitVersion(workshopId, cohortId, text, files = [], link = '') {
  // Extra arguments only when used, so the call still matches an older database during rollout.
  const args = { p_workshop_id: workshopId, p_cohort_id: cohortId, p_text: String(text ?? '') };
  if (files?.length) args.p_files = files;
  if (String(link ?? '').trim()) args.p_link = String(link).trim();
  return rpc('submit_version', args);
}

// ---------- Growth features (growth migration) ----------
export async function growthSnapshot() {
  return rpc('growth_snapshot');
}

export async function setAvatar(spec) {
  return rpc('set_avatar', { p_avatar: spec ?? null });
}

export async function startWorkshop(workshopId, cohortId) {
  return rpc('start_workshop', { p_workshop_id: workshopId, p_cohort_id: cohortId });
}

export async function issueCertificate(submissionId) {
  return rpc('issue_certificate', { p_submission_id: submissionId });
}

export async function verifyCertificate(code) {
  return rpc('verify_certificate', { p_code: String(code ?? '') });
}

export async function adminRevokeCertificate(code) {
  return rpc('admin_revoke_certificate', { p_code: code });
}

// Uploads into the public `portfolio` bucket under the signed-in user's folder. Returns version file metadata.
export async function uploadPortfolioFile(userId, file, path, contentType) {
  const sb = await client();
  const { error } = await sb.storage.from('portfolio').upload(path, file, { contentType, upsert: false });
  if (error) throw error;
  return { path, name: file.name, type: contentType, size: file.size };
}

export async function recordGrade(submissionId, total, criteria) {
  return rpc('record_grade', { p_submission_id: submissionId, p_total: total, p_criteria: criteria });
}

export async function saveAssessment({ fieldId, kind, axisId = null, result, attachments = [] }) {
  return rpc('save_assessment', {
    p_field_id: fieldId, p_kind: kind, p_axis_id: axisId, p_result: result, p_attachments: attachments,
  });
}

export async function setTargetField(fieldId) {
  return rpc('set_target_field', { p_field_id: fieldId });
}

export async function setHideGraph(hide) {
  return rpc('set_hide_graph', { p_hide: Boolean(hide) });
}

export async function startChat(userId) {
  return rpc('start_chat', { p_user_id: userId });
}

export async function sendMessage(chatId, text) {
  return rpc('send_message', { p_chat_id: chatId, p_text: String(text ?? '') });
}

export async function blockUser(otherId) {
  return rpc('block_user', { p_other_id: otherId });
}

export async function reportUser({ targetId, chatId = null, messageIds = [] }) {
  return rpc('report_user', { p_target_id: targetId, p_chat_id: chatId, p_message_ids: messageIds });
}

export async function hire(userId, title, amount = 0) {
  const args = { p_user_id: userId, p_title: String(title ?? '') };
  if (Number(amount) > 0) args.p_amount = Number(amount);
  return rpc('hire', args);
}

// Mock escrow payment (no money moves) and PDPA consent / rights requests.
export async function payJob(jobId) {
  return rpc('pay_job', { p_job_id: jobId });
}

export async function acceptPdpa(version) {
  return rpc('accept_pdpa', { p_version: version });
}

export async function setEmailNotify(on, email) {
  return rpc('set_email_notify', { p_on: Boolean(on), p_email: String(email ?? '').trim() });
}

export async function requestData(kind, note) {
  return rpc('request_data', { p_kind: kind, p_note: String(note ?? '') });
}

export async function adminCloseDataRequest(id) {
  return rpc('admin_close_data_request', { p_id: id });
}

export async function jobAction(jobId, action, from = null) {
  return rpc('job_action', { p_job_id: jobId, p_action: action, p_from: from });
}

// Two review forms + comment (add_review(uuid, jsonb)).
export async function addReview(jobId, answers = {}) {
  return rpc('add_review', { p_job_id: jobId, p_answers: answers });
}

export async function disputeReview(reviewId) {
  return rpc('dispute_review', { p_review_id: reviewId });
}

export async function readNotifications() {
  return rpc('read_notifications');
}

export async function trackView(userId) {
  return rpc('track_view', { p_user_id: userId });
}

export async function adminCourseSave({ id = null, fieldId, title, provider, url, hours, free, axisId, from, to, mode = 'online', location = '', schedule = '', axes = null }) {
  // One skill → the original call shape (works before and after migration 20261129240000). Several skills need the
  // new p_axes argument; on an older database that fails with a clear message instead of silently dropping skills.
  if (axes && axes.length > 1) {
    try {
      return await rpc('admin_course_save', {
        p_axes: axes, p_mode: mode, p_location: String(location ?? ''), p_schedule: String(schedule ?? ''),
        p_id: id ?? null, p_field_id: fieldId, p_title: String(title ?? ''), p_provider: String(provider ?? ''),
        p_url: String(url ?? ''), p_hours: Number(hours), p_free: Boolean(free), p_axis_id: axisId,
        p_from: Number(from), p_to: Number(to),
      });
    } catch (e) {
      if (e?.code === 'PGRST202' || /schema cache|Could not find the function/i.test(e?.message ?? '')) throw new Error('need_db_update');
      throw e;
    }
  }
  // Empty link → '#'. A database older than migration 20261129260000 still demands a link: say so clearly.
  if (!String(url ?? '').trim()) {
    try {
      return await rpc('admin_course_save', {
        p_mode: mode, p_location: String(location ?? ''), p_schedule: String(schedule ?? ''),
        p_id: id ?? null, p_field_id: fieldId, p_title: String(title ?? ''), p_provider: String(provider ?? ''),
        p_url: '#', p_hours: Number(hours), p_free: Boolean(free), p_axis_id: axisId, p_from: Number(from), p_to: Number(to),
        ...(axes && axes.length > 1 ? { p_axes: axes } : {}),
      });
    } catch (e) {
      if (/bad_url/.test(e?.message ?? '') || e?.code === 'PGRST202') throw new Error('need_db_update');
      throw e;
    }
  }
  return rpc('admin_course_save', {
    p_mode: mode, p_location: String(location ?? ''), p_schedule: String(schedule ?? ''),
    p_id: id ?? null, p_field_id: fieldId, p_title: String(title ?? ''), p_provider: String(provider ?? ''),
    p_url: String(url ?? ''), p_hours: Number(hours), p_free: Boolean(free), p_axis_id: axisId,
    p_from: Number(from), p_to: Number(to),
  });
}

export async function adminWorkshopMedia(id, imagePath) {
  return rpc('admin_workshop_media', { p_id: id, p_image_path: imagePath ?? null });
}

export async function adminCourseMedia(id, summary, imagePath) {
  return rpc('admin_course_media', { p_id: id, p_summary: String(summary ?? ''), p_image_path: imagePath ?? null });
}

export async function adminCourseDelete(id) {
  return rpc('admin_course_delete', { p_id: id });
}

export async function adminWorkshopSave({ title, track, fieldId, axes, courseRef, outcomes, rubric, deadline, courseId, timeLimitDays = 7, submitRules }) {
  return rpc('admin_workshop_save', {
    p_course_id: courseId, p_time_limit_days: timeLimitDays, p_submit_rules: submitRules,
    p_title: String(title ?? ''), p_track: String(track ?? ''), p_field_id: fieldId,
    p_axes: axes, p_course_ref: String(courseRef ?? ''), p_outcomes: outcomes, p_rubric: rubric, p_deadline: deadline,
  });
}

export async function adminWorkshopUpdate({ id, title, track, fieldId, axes, courseRef, outcomes, rubric, deadline, courseId, timeLimitDays = 7, submitRules }) {
  return rpc('admin_workshop_update', {
    p_id: id, p_course_id: courseId, p_time_limit_days: timeLimitDays, p_submit_rules: submitRules,
    p_title: String(title ?? ''), p_track: String(track ?? ''), p_field_id: fieldId,
    p_axes: axes, p_course_ref: String(courseRef ?? ''), p_outcomes: outcomes, p_rubric: rubric, p_deadline: deadline,
  });
}

export async function adminWorkshopClose(id) {
  return rpc('admin_workshop_close', { p_id: id });
}

export async function adminProblemReview(problemId, reviewed) {
  return rpc('admin_problem_review', { p_problem_id: problemId, p_reviewed: Boolean(reviewed) });
}

export async function adminResolveJob(jobId, outcome) {
  return rpc('admin_resolve_job', { p_job_id: jobId, p_outcome: outcome });
}

export async function adminResolveReview(reviewId, outcome) {
  return rpc('admin_resolve_review', { p_review_id: reviewId, p_outcome: outcome });
}

export async function adminAudit({ kind, refId, verdict, note = '' }) {
  return rpc('admin_audit', { p_kind: kind, p_ref_id: refId, p_verdict: verdict, p_note: String(note ?? '') });
}

// AI activity log for the admin tab (RLS: team only). Newest 150 runs.
export async function adminAiRuns() {
  const sb = await client();
  const { data, error } = await sb.from('ai_runs').select('*').order('started_at', { ascending: false }).limit(150);
  if (error) throw error;
  return data ?? [];
}

// Live updates while the admin watches the AI tab.
export async function subscribeAiRuns(onChange) {
  const sb = await client();
  const channel = sb.channel('ai-runs').on('postgres_changes', { event: '*', schema: 'public', table: 'ai_runs' }, onChange).subscribe();
  return () => sb.removeChannel(channel);
}

export async function subscribeRealtime(onChange) {
  const sb = await client();
  const channel = sb
    .channel('shared-data')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, onChange)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, onChange)
    .subscribe();
  return () => sb.removeChannel(channel);
}
