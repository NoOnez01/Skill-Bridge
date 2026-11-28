// Accessible radar chart (inline SVG, no library): Current vs Aim on five level rings, like the reference image.
// Level k sits on ring k+1 of 5 (Unaware is the innermost ring); an unmeasured axis is a dashed marker at the centre.

import { html, raw } from './html.js';
import { LEVELS, LEVEL_TH } from '../data/skills/fields.js';

const fmt = (n) => Math.round(n * 10) / 10;

export function radarSvg({ axes, size = 320, title = 'กราฟทักษะ' }) {
  const n = axes.length;
  const c = size / 2;
  const r = c - 56;
  const angle = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const at = (i, radius) => [fmt(c + radius * Math.cos(angle(i))), fmt(c + radius * Math.sin(angle(i)))];
  const ringR = (level) => ((level + 1) / 5) * r;
  const poly = (radii) => radii.map((rad, i) => at(i, rad).join(',')).join(' ');

  const rings = [0, 1, 2, 3, 4].map((lv) => `<polygon class="radar-ring" points="${poly(axes.map(() => ringR(lv)))}"/>`).join('');
  const ringLabels = [0, 1, 2, 3, 4].map((lv) => `<text class="radar-level" x="${c + 4}" y="${fmt(c - ringR(lv) + 12)}">${LEVELS[lv]}</text>`).join('');
  const spokes = axes.map((_, i) => { const [x, y] = at(i, r); return `<line class="radar-spoke" x1="${c}" y1="${c}" x2="${x}" y2="${y}"/>`; }).join('');
  const aim = `<polygon class="radar-aim" points="${poly(axes.map((a) => (a.aim === null ? 0 : ringR(a.aim))))}"/>`;
  const current = `<polygon class="radar-current" points="${poly(axes.map((a) => (a.current === null ? 0 : ringR(a.current))))}"/>`;
  const unmeasured = axes.map((a, i) => (a.current === null
    ? `<circle class="radar-unmeasured" cx="${at(i, r * 0.12)[0]}" cy="${at(i, r * 0.12)[1]}" r="5"/>` : '')).join('');

  return html`<figure class="radar">
    <svg viewBox="0 0 ${size} ${size}" role="img" aria-label="${title}">
      ${raw(rings + spokes + ringLabels + aim + current + unmeasured)}
      ${axes.map((a, i) => {
        const [x, y] = at(i, r + 22);
        const anchor = Math.abs(x - c) < 4 ? 'middle' : x > c ? 'start' : 'end';
        return html`<text class="radar-axis" x="${x}" y="${y}" text-anchor="${anchor}" dominant-baseline="middle">${a.label}</text>`;
      })}
    </svg>
    <figcaption class="radar-legend"><span class="key current">ตอนนี้ (Current)</span><span class="key aim">เป้าหมาย (Aim)</span></figcaption>
    <table class="sr"><tr><th>ทักษะ</th><th>ตอนนี้</th><th>เป้าหมาย</th></tr>
      ${axes.map((a) => html`<tr><td>${a.label}</td><td>${a.current === null ? 'ยังไม่ได้วัด' : `${LEVELS[a.current]} (${LEVEL_TH[a.current]})`}</td><td>${a.aim === null ? '-' : LEVELS[a.aim]}</td></tr>`)}
    </table>
  </figure>`;
}
