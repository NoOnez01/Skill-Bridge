// Profile cover (banner on top of the profile) and back cover (background behind the profile page). Pure rules:
// sizes, crop maths and URL checks. The browser resizes to JPEG before upload, which also drops EXIF/GPS data.

export const BUCKET = 'profile-images';
export const MAX_SOURCE_BYTES = 15 * 1024 * 1024; // before resizing
export const ACCEPT = 'image/jpeg,image/png,image/webp';

export const IMAGE_KINDS = {
  cover: { label: 'รูปหน้าปก', hint: 'แบนเนอร์ด้านบนโปรไฟล์ แนะนำแนวนอน 3:1', w: 1500, h: 500, crop: true },
  background: { label: 'รูปปกหลัง', hint: 'ภาพพื้นหลังของหน้าโปรไฟล์', max: 1920, crop: false },
};

export const isImageKind = (k) => Object.hasOwn(IMAGE_KINDS, k);
export const allowedSource = (file) => ACCEPT.split(',').includes(file?.type) && file.size > 0 && file.size <= MAX_SOURCE_BYTES;

// Where to read from the source and how big to draw. Cover: centre-crop to exactly w×h. Background: scale down so the
// long side is at most `max` (never up).
export function fitBox(srcW, srcH, kind) {
  const spec = IMAGE_KINDS[kind];
  if (spec.crop) {
    const scale = Math.max(spec.w / srcW, spec.h / srcH);
    const sw = Math.round(spec.w / scale);
    const sh = Math.round(spec.h / scale);
    return { sx: Math.round((srcW - sw) / 2), sy: Math.round((srcH - sh) / 2), sw, sh, dw: spec.w, dh: spec.h };
  }
  const scale = Math.min(1, spec.max / Math.max(srcW, srcH));
  return { sx: 0, sy: 0, sw: srcW, sh: srcH, dw: Math.round(srcW * scale), dh: Math.round(srcH * scale) };
}

// Only plain https URLs (our Storage) or inline JPEG/PNG/WebP data are rendered — nothing that can break out of src="".
export const isImageUrl = (u) => /^https:\/\/[^\s"'<>()\\]+$/.test(String(u ?? '')) || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(u ?? ''));

export const imagePath = (uid, kind, stamp) => `${uid}/${kind}-${stamp}.jpg`;
export const ownsPath = (uid, path) => typeof path === 'string' && new RegExp(`^${uid}/(cover|background)-[a-z0-9]+\\.jpg$`).test(path);
export const publicImageUrl = (supabaseUrl, path) => `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${path}`;
