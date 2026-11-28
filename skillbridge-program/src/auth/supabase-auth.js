// Thin browser wrapper around supabase-js (loaded from the CDN on first use). All network calls live here.

import { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_JS_URL, LINE_PROVIDER } from '../config.js';

export const isConfigured = () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

let clientPromise = null;
export function client() {
  clientPromise ??= import(SUPABASE_JS_URL).then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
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

export async function currentUser() {
  const sb = await client();
  const { data } = await sb.auth.getSession();
  return data.session?.user ?? null;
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
