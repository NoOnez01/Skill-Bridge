// Workshop card cover: the admin's uploaded picture when there is one, otherwise the coloured gradient (cover-1..3).
// The track label and the open/closed badge sit on top either way.

import { html } from './html.js';
import { isImageUrl } from '../domain/profile-images.js';

export function workshopCover(w, open) {
  const pic = isImageUrl(w.imageUrl) ? w.imageUrl : '';
  return html`<div class="course-cover cover-${w.cover ?? 1} ${pic ? 'has-img' : ''}">
    ${pic ? html`<img src="${pic}" alt="" loading="lazy">` : ''}
    <span class="ws-track">${w.track}</span><span class="live ${open ? '' : 'closed'}">${open ? 'เปิดรับ' : 'ปิดแล้ว'}</span></div>`;
}

// Wide picture at the top of the workshop page (nothing when no picture was uploaded).
export function workshopBanner(w) {
  return isImageUrl(w.imageUrl) ? html`<img class="ws-banner course-cover-img" src="${w.imageUrl}" alt="ภาพหน้าปกเวิร์กช็อป ${w.title}">` : '';
}
