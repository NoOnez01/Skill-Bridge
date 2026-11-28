// SAMPLE DATA (ข้อมูลตัวอย่าง): mock course catalogue from several (fictional) course websites.
// Same shape a future feed from real course sites would use. Providers and courses are invented.

import { FIELDS } from './fields.js';

const PROVIDERS = ['LearnHub (สมมติ)', 'ThaiSkill Online (สมมติ)', 'OpenClass (สมมติ)'];
const ONSITE = ['ห้องเรียน SkillBridge นิมมานฯ เชียงใหม่ (สมมติ)', 'co-working ใกล้ มช. เชียงใหม่ (สมมติ)', 'ศูนย์เรียนรู้ชุมชนสันกำแพง (สมมติ)'];

// Per field: a basics course (first two axes 0→2), a practice course (middle axes 1→3) and an advanced course
// (last two axes 2→4), so every gap from Unaware to Expert has somewhere to go.
const LEVELS_PLAN = [
  { kind: 'พื้นฐาน', from: 0, to: 2, axes: [0, 1], hours: 6, free: true },
  { kind: 'ลงมือทำจริง', from: 1, to: 3, axes: [2, 3], hours: 12, free: true },
  { kind: 'ขั้นสูง', from: 2, to: 4, axes: [4, 5], hours: 20, free: false },
  { kind: 'รวมทักษะ', from: 1, to: 3, axes: [0, 3, 5], hours: 10, free: false },
];

export const COURSES = FIELDS.flatMap((f, fi) => LEVELS_PLAN.map((plan, i) => ({
  id: `c-${f.id}-${i + 1}`,
  fieldId: f.id,
  title: `${plan.kind}: ${plan.axes.map((a) => f.axes[a].name).join(' และ ')}`,
  provider: PROVIDERS[(fi + i) % PROVIDERS.length],
  url: '#',
  axes: plan.axes.map((a) => ({ axisId: f.axes[a].id, from: plan.from, to: plan.to })),
  hours: plan.hours,
  free: plan.free,
  // Practice courses meet in person (Chiang Mai pilot); the others are online.
  mode: i === 1 ? 'onsite' : 'online',
  location: i === 1 ? ONSITE[fi % ONSITE.length] : '',
  schedule: i === 1 ? 'เสาร์–อาทิตย์ 09:00–16:00 (2 สัปดาห์)' : 'เรียนได้ทุกเวลา',
})));
