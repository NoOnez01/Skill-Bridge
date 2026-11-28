// Portfolio media attached to a workshop version (pure checks). Files live in the public Supabase Storage bucket
// `portfolio` under `<owner uuid>/…`; the database stores only this metadata on the version.

export const MAX_FILES = 5;
export const MAX_BYTES = 50 * 1024 * 1024;
export const BUCKET = 'portfolio';
// Same list as the bucket's allowed_mime_types (growth migration). No HTML or SVG: they could run script.
export const ACCEPT = 'image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,video/quicktime,application/pdf,application/zip,.zip,.txt,.md,.css,.js,.py,.json';
const ALLOWED = [/^image\/(png|jpeg|gif|webp)$/, /^video\/(mp4|webm|quicktime)$/, /^application\/(pdf|zip|x-zip-compressed|json)$/, /^text\/(plain|markdown|css|javascript|x-python)$/];
const CODE_EXT = /\.(txt|md|css|js|py|json)$/i;

export const allowedType = (type) => ALLOWED.some((r) => r.test(String(type)));

// Browsers often give code files an empty or generic type; fall back to the extension.
const BY_EXT = { txt: 'text/plain', md: 'text/markdown', css: 'text/css', js: 'text/javascript', py: 'text/x-python', json: 'application/json', zip: 'application/zip' };
export const contentTypeFor = ({ type = '', name = '' }) =>
  (type && type !== 'application/octet-stream' ? type : BY_EXT[String(name).split('.').pop().toLowerCase()] ?? type);

export function fileKind({ type = '', name = '' }) {
  if (type.startsWith('image/')) return 'image';
  if (type.startsWith('video/')) return 'video';
  if (type === 'application/pdf') return 'pdf';
  if (/zip/.test(type) || /\.zip$/i.test(name)) return 'zip';
  if (CODE_EXT.test(name) || type.startsWith('text/') || type === 'application/json') return 'code';
  return 'file';
}

// Picked files before upload (from <input type=file>): count, size, type.
export function checkPicked(files) {
  const list = [...(files ?? [])];
  if (list.length > MAX_FILES) return { ok: false, error: 'too_many_files' };
  for (const f of list) {
    if (f.size > MAX_BYTES) return { ok: false, error: 'file_too_big' };
    if (!allowedType(contentTypeFor(f))) return { ok: false, error: 'file_type' };
  }
  return { ok: true };
}

// Metadata after upload. `folder` is the owner's storage folder (their auth uuid; the user id in demo mode).
export function checkAttached(files, folder) {
  if (files === undefined || files === null) return { ok: true, files: [] };
  if (!Array.isArray(files) || files.length > MAX_FILES) return { ok: false, error: 'too_many_files' };
  const clean = [];
  for (const f of files) {
    const path = String(f?.path ?? '');
    const name = String(f?.name ?? '').slice(0, 120);
    const size = Number(f?.size);
    if (!path.startsWith(`${folder}/`) || path.includes('..') || path.length > 300 || !name) return { ok: false, error: 'file_type' };
    if (!(size >= 0 && size <= MAX_BYTES)) return { ok: false, error: 'file_too_big' };
    if (!allowedType(String(f?.type ?? ''))) return { ok: false, error: 'file_type' };
    clean.push({ path, name, type: String(f?.type ?? ''), size });
  }
  return { ok: true, files: clean };
}

export const safeFileName = (name) => String(name ?? 'file').normalize('NFC').replace(/[^\w.\-฀-๿]+/g, '_').slice(-80) || 'file';

export const publicFileUrl = (supabaseUrl, path) =>
  `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${String(path).split('/').map(encodeURIComponent).join('/')}`;
