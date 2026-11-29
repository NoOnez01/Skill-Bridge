// Avatar spec from a RIASEC personality profile (pure). The same profile always gives the same character.
// Parts: body colour from the strongest interest, accessory from the second, eyes/mouth/background from the mix.
// Palette follows the design rules: blues, greens, coral, lilac — no black, no yellow.

const LETTERS = ['R', 'I', 'A', 'S', 'E', 'C'];

export const AVATAR_PARTS = {
  // Each type: a body colour, a Thai nickname for the character and what it says about the person.
  body: {
    R: { color: '#3fa36b', name: 'ปุยใบไม้', trait: 'ชอบลงมือทำ' },
    I: { color: '#2a6fdb', name: 'ปุยดาว', trait: 'ช่างสงสัย' },
    A: { color: '#b46be0', name: 'ปุยรุ้ง', trait: 'ช่างสร้างสรรค์' },
    S: { color: '#f07c74', name: 'ปุยชมพู', trait: 'ใจดี ชอบช่วย' },
    E: { color: '#ef8a3c', name: 'ปุยส้ม', trait: 'กล้านำ' },
    C: { color: '#2aa7b8', name: 'ปุยฟ้าใส', trait: 'ละเอียด เป็นระบบ' },
  },
  accessory: { R: 'wrench', I: 'glasses', A: 'beret', S: 'heart', E: 'crown', C: 'clipboard' },
  eyes: ['round', 'happy', 'sparkle'],
  mouth: ['smile', 'grin', 'open'],
  bg: ['#dbeafe', '#e0f2fe', '#dcfce7', '#ede9fe', '#ffe4e6', '#cffafe'],
};

export const topLetters = (riasec, n = 2) => [...LETTERS].sort((a, b) => (riasec?.[b] ?? 0) - (riasec?.[a] ?? 0) || LETTERS.indexOf(a) - LETTERS.indexOf(b)).slice(0, n);

export function avatarSpec(riasec) {
  const [first, second] = topLetters(riasec, 2);
  const values = LETTERS.map((k) => Math.round((riasec?.[k] ?? 0) * 10));
  const mix = values.reduce((a, v, i) => a + v * (i + 1), 0);
  return {
    body: first,
    accessory: AVATAR_PARTS.accessory[second],
    eyes: AVATAR_PARTS.eyes[mix % 3],
    mouth: AVATAR_PARTS.mouth[(mix >> 1) % 3],
    bg: AVATAR_PARTS.bg[(mix + LETTERS.indexOf(second)) % AVATAR_PARTS.bg.length],
  };
}

export const isAvatarSpec = (s) => Boolean(s) && typeof s === 'object'
  && Object.hasOwn(AVATAR_PARTS.body, s.body) && Object.values(AVATAR_PARTS.accessory).includes(s.accessory)
  && AVATAR_PARTS.eyes.includes(s.eyes) && AVATAR_PARTS.mouth.includes(s.mouth) && AVATAR_PARTS.bg.includes(s.bg);

// Ready-made characters the user picks in Settings (one per body colour). Ids are the body letters.
export const AVATAR_PRESETS = [
  { id: 'R', spec: { body: 'R', accessory: 'wrench', eyes: 'happy', mouth: 'smile', bg: '#dcfce7' } },
  { id: 'I', spec: { body: 'I', accessory: 'glasses', eyes: 'round', mouth: 'smile', bg: '#dbeafe' } },
  { id: 'A', spec: { body: 'A', accessory: 'beret', eyes: 'sparkle', mouth: 'grin', bg: '#ede9fe' } },
  { id: 'S', spec: { body: 'S', accessory: 'heart', eyes: 'happy', mouth: 'grin', bg: '#ffe4e6' } },
  { id: 'E', spec: { body: 'E', accessory: 'crown', eyes: 'sparkle', mouth: 'open', bg: '#e0f2fe' } },
  { id: 'C', spec: { body: 'C', accessory: 'clipboard', eyes: 'round', mouth: 'smile', bg: '#cffafe' } },
];
export const presetSpec = (id) => AVATAR_PRESETS.find((p) => p.id === id)?.spec ?? null;
export const presetIdOf = (spec) => AVATAR_PRESETS.find((p) => p.spec.body === spec?.body && p.spec.accessory === spec?.accessory)?.id ?? null;
