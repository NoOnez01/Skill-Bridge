// Portfolio showcase (pure): work the owner chooses to show on their portfolio, beyond workshop results —
// a title, a short description, an optional link and an optional picture.

export const MAX_ITEMS = 12;
export const MAX_TITLE = 120;
export const MAX_DESC = 1000;
export const IMAGE_SPEC = { w: 1200, h: 750, crop: true }; // 16:10 card picture

const httpUrl = (u) => /^https?:\/\/[^\s"'<>]+$/i.test(u) && u.length <= 300;

// → { ok, item } with cleaned fields, or { ok: false, error }.
export function checkShowcase({ title, description = '', url = '' } = {}, count = 0) {
  const t = String(title ?? '').replace(/\s+/g, ' ').trim();
  const d = String(description ?? '').trim();
  const u = String(url ?? '').trim();
  if (!t) return { ok: false, error: 'empty' };
  if (t.length > MAX_TITLE || d.length > MAX_DESC) return { ok: false, error: 'too_long' };
  if (u && !httpUrl(u)) return { ok: false, error: 'bad_url' };
  if (count >= MAX_ITEMS) return { ok: false, error: 'showcase_full' };
  return { ok: true, item: { title: t, description: d, url: u } };
}

export const showcaseOf = (state, userId) =>
  (state.showcase ?? []).filter((x) => x.userId === userId).sort((a, b) => String(b.at).localeCompare(String(a.at)));
