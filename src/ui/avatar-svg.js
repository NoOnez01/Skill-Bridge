// Modular SVG character from an avatar spec (domain/avatar.js), plus avatarOf(): the person's
// uploaded photo first, then the character picked in Settings, otherwise the initial-letter circle. Returns html`` so it nests.

import { html } from './html.js';
import { avatar } from './format.js';
import { AVATAR_PARTS, isAvatarSpec } from '../domain/avatar.js';
import { isImageUrl } from '../domain/profile-images.js';

const EYES = {
  round: html`<circle cx="40" cy="52" r="5" fill="#13294b"/><circle cx="60" cy="52" r="5" fill="#13294b"/><circle cx="42" cy="50" r="1.6" fill="#fff"/><circle cx="62" cy="50" r="1.6" fill="#fff"/>`,
  happy: html`<path d="M34 53q6-7 12 0M54 53q6-7 12 0" stroke="#13294b" stroke-width="3.2" fill="none" stroke-linecap="round"/>`,
  sparkle: html`<circle cx="40" cy="52" r="6" fill="#13294b"/><circle cx="60" cy="52" r="6" fill="#13294b"/><circle cx="42.5" cy="49.5" r="2.2" fill="#fff"/><circle cx="62.5" cy="49.5" r="2.2" fill="#fff"/><circle cx="38" cy="55" r="1" fill="#fff"/><circle cx="58" cy="55" r="1" fill="#fff"/>`,
};
const MOUTH = {
  smile: html`<path d="M43 64q7 6 14 0" stroke="#13294b" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  grin: html`<path d="M41 62q9 10 18 0z" fill="#13294b"/><path d="M45 66q5 3 10 0" stroke="#f07c74" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
  open: html`<ellipse cx="50" cy="65" rx="5" ry="4" fill="#13294b"/>`,
};
const ACCESSORY = {
  wrench: html`<g transform="rotate(35 80 74)"><rect x="77" y="62" width="6" height="22" rx="2" fill="#64748b"/><circle cx="80" cy="60" r="7" fill="#64748b"/><circle cx="80" cy="58" r="3" fill="#e2e8f0"/></g>`,
  glasses: html`<g fill="none" stroke="#1e40af" stroke-width="2.6"><circle cx="40" cy="52" r="9"/><circle cx="60" cy="52" r="9"/><path d="M49 52h2"/></g>`,
  beret: html`<path d="M26 34q24-22 50-4q-2 6-10 6h-34q-8 0-6-2z" fill="#1e40af"/><circle cx="52" cy="22" r="3.4" fill="#1e40af"/>`,
  heart: html`<path d="M78 70c-4-5-11-1-8 5l8 8 8-8c3-6-4-10-8-5z" fill="#f43f5e"/>`,
  crown: html`<path d="M32 30l6-12 7 9 5-12 5 12 7-9 6 12z" fill="#86c3f5" stroke="#1e40af" stroke-width="2" stroke-linejoin="round"/>`,
  clipboard: html`<g transform="rotate(-10 80 76)"><rect x="70" y="64" width="18" height="22" rx="3" fill="#e2e8f0" stroke="#1e40af" stroke-width="2"/><rect x="75" y="61" width="8" height="5" rx="1.5" fill="#1e40af"/><path d="M74 72h10M74 77h10M74 82h6" stroke="#1e40af" stroke-width="1.8"/></g>`,
};

export function avatarSvg(spec, { size = 96, label = 'อวตาร' } = {}) {
  if (!isAvatarSpec(spec)) return '';
  const body = AVATAR_PARTS.body[spec.body];
  return html`<svg class="avatar-svg" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${label}: ${body.name}">
    <rect width="100" height="100" rx="26" fill="${spec.bg}"/>
    <ellipse cx="50" cy="92" rx="26" ry="5" fill="#13294b" opacity=".08"/>
    <path d="M22 60c0-20 12-34 28-34s28 14 28 34c0 18-12 28-28 28S22 78 22 60z" fill="${body.color}"/>
    <ellipse cx="50" cy="66" rx="17" ry="14" fill="#fff" opacity=".28"/>
    <circle cx="31" cy="62" r="4" fill="#fff" opacity=".35"/><circle cx="69" cy="62" r="4" fill="#fff" opacity=".35"/>
    ${EYES[spec.eyes]}${MOUTH[spec.mouth]}${ACCESSORY[spec.accessory]}
  </svg>`;
}

// state.discoveries holds the character each person picked in Settings: { userId, avatar } rows; the latest wins.
export const discoveryOf = (state, userId) => (state.discoveries ?? []).filter((d) => d.userId === userId).at(-1) ?? null;

const PX = { '': 40, md: 48, lg: 96, xl: 160 };
export function avatarOf(state, person, size = '') {
  if (isImageUrl(person?.avatarUrl)) {
    return html`<span class="avatar photo ${size}" aria-hidden="true"><img src="${person.avatarUrl}" alt="" width="${PX[size] ?? 40}" height="${PX[size] ?? 40}" loading="lazy"></span>`;
  }
  const d = person ? discoveryOf(state, person.id) : null;
  if (!d || !isAvatarSpec(d.avatar)) return avatar(person, size);
  return html`<span class="avatar art ${size}" aria-hidden="true">${avatarSvg(d.avatar, { size: PX[size] ?? 40 })}</span>`;
}
