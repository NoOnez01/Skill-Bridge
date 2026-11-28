// Demo data for user interviews. All people and organisations are fictional.
// Birth dates assume the demo date 2026-11-28. No ID numbers or card images are stored (spec §2).

import { eligibility, localDate } from '../domain/age.js';
import { gradeText } from '../domain/workshop.js';

export const DEMO_DATE = '2026-11-28';
export const DEMO_NOW = '2026-11-28T09:00:00Z';
export const SCHEMA_VERSION = 1;

const yes = { rehire: true, onTime: true, asAgreed: true };

const workshops = [
  {
    id: 'w1',
    title: 'ออกแบบอัตลักษณ์ร้านกาแฟท้องถิ่น',
    track: 'กราฟิก',
    courseRef: 'คอร์สพื้นฐานการออกแบบกราฟิก บทที่ 3–5',
    learningOutcomes: ['เลือกชุดสีและฟอนต์ให้เข้ากับแบรนด์', 'จัดวางองค์ประกอบด้วยกริด', 'อธิบายแนวคิดให้ลูกค้าเข้าใจ'],
    rubric: [
      { id: 'w1a', label: 'องค์ประกอบภาพ (สี ฟอนต์ กริด)', weight: 50, keywords: ['สี', 'ฟอนต์', 'กริด'] },
      { id: 'w1b', label: 'ตอบโจทย์กลุ่มลูกค้า', weight: 30, keywords: ['ลูกค้า', 'กลุ่มเป้าหมาย'] },
      { id: 'w1c', label: 'อธิบายแนวคิด', weight: 20, keywords: ['แนวคิด', 'เหตุผล'] },
    ],
    cohorts: [{ id: 'c1', startsAt: '2026-11-01T00:00:00Z', deadlineInDays: 22, sponsorEmployerId: 'e1' }],
  },
  {
    id: 'w2',
    title: 'วางแผนคอนเทนต์โซเชียลให้ร้านค้าชุมชน',
    track: 'การตลาดดิจิทัล',
    courseRef: 'คอร์สการตลาดออนไลน์สำหรับธุรกิจเล็ก บทที่ 2',
    learningOutcomes: ['กำหนดกลุ่มเป้าหมาย', 'วางปฏิทินคอนเทนต์ 1 เดือน', 'ตั้งตัวชี้วัดที่วัดได้'],
    rubric: [
      { id: 'w2a', label: 'กลุ่มเป้าหมายชัดเจน', weight: 40, keywords: ['กลุ่มเป้าหมาย', 'อายุ', 'พฤติกรรม'] },
      { id: 'w2b', label: 'ปฏิทินคอนเทนต์', weight: 30, keywords: ['ปฏิทิน', 'สัปดาห์'] },
      { id: 'w2c', label: 'ตัวชี้วัด', weight: 30, keywords: ['ยอดเข้าถึง', 'ยอดขาย', 'kpi'] },
    ],
    cohorts: [{ id: 'c2', startsAt: '2026-11-05T00:00:00Z', deadlineInDays: 17, sponsorEmployerId: null }],
  },
  {
    id: 'w3',
    title: 'ทำหน้าเว็บแนะนำร้านแบบ responsive',
    track: 'พัฒนาเว็บ',
    courseRef: 'คอร์ส HTML/CSS เบื้องต้น บทที่ 4–6',
    learningOutcomes: ['เขียน HTML ที่มีโครงสร้างชัด', 'ใช้ CSS ให้แสดงผลดีบนมือถือ', 'ทดสอบบนหลายขนาดจอ'],
    rubric: [
      { id: 'w3a', label: 'โครงสร้าง HTML', weight: 40, keywords: ['header', 'section', 'footer'] },
      { id: 'w3b', label: 'รองรับมือถือ', weight: 40, keywords: ['responsive', 'มือถือ', 'media'] },
      { id: 'w3c', label: 'การทดสอบ', weight: 20, keywords: ['ทดสอบ'] },
    ],
    cohorts: [{ id: 'c3', startsAt: '2026-11-10T00:00:00Z', deadlineInDays: 33, sponsorEmployerId: null }],
  },
];

// Seed grades come from the same mock grader the app uses, so they can't drift from the rubric.
const graded = (id, userId, workshopId, cohortId, text, at) => ({
  id, workshopId, cohortId, userId,
  versions: [{ text: 'ร่างแรก: ' + text.slice(0, 40), at }, { text, at }],
  grades: [{ versionIndex: 1, ...gradeText(workshops.find((w) => w.id === workshopId), text), at }],
});

const submissions = [
  graded('s1', 'u1', 'w1', 'c1',
    'ใช้สีน้ำตาลอุ่นกับฟอนต์ลายมือ จัดวางบนกริด 12 คอลัมน์ กลุ่มเป้าหมายคือนักศึกษาและลูกค้าวัยทำงาน แนวคิดคือความอบอุ่นแบบล้านนา',
    '2026-11-20T10:00:00Z'),
  graded('s2', 'u1', 'w2', 'c2',
    'กลุ่มเป้าหมายอายุ 20–35 ปี วางปฏิทินโพสต์สัปดาห์ละ 3 ครั้ง วัดผลด้วยยอดเข้าถึง',
    '2026-11-22T10:00:00Z'),
  graded('s3', 'u2', 'w3', 'c3',
    'แบ่ง header section footer ชัดเจน ใช้ media query ให้ responsive บนมือถือ',
    '2026-11-24T10:00:00Z'),
  graded('s4', 'u3', 'w1', 'c1',
    'เลือกสีเขียวอ่อนกับฟอนต์กลม ๆ ให้ลูกค้าวัยรุ่นรู้สึกเป็นกันเอง',
    '2026-11-25T10:00:00Z'),
];

const hist = (employerId, userId, steps) => steps.map(([action, at]) => ({
  action, at, actorId: ['create', 'close'].includes(action) ? employerId : userId,
}));

const jobs = [
  {
    id: 'j1', employerId: 'e1', userId: 'u1', title: 'ออกแบบเมนูร้านกาแฟสาขาใหม่',
    status: 'completed', submittedAt: '2026-11-10T09:00:00Z',
    history: hist('e1', 'u1', [['create', '2026-11-03T09:00:00Z'], ['accept', '2026-11-03T12:00:00Z'],
      ['submit', '2026-11-10T09:00:00Z'], ['close', '2026-11-11T09:00:00Z'], ['confirmClose', '2026-11-11T10:00:00Z']]),
  },
  {
    id: 'j2', employerId: 'e2', userId: 'u1', title: 'ทำโพสต์โปรโมตผ้าทอ 5 ชิ้น',
    status: 'submitted', submittedAt: '2026-11-13T09:00:00Z',
    history: hist('e2', 'u1', [['create', '2026-11-06T09:00:00Z'], ['accept', '2026-11-06T11:00:00Z'],
      ['submit', '2026-11-13T09:00:00Z']]),
  },
  {
    id: 'j3', employerId: 'e2', userId: 'u1', title: 'ถ่ายภาพสินค้าลงร้านออนไลน์',
    status: 'completed', submittedAt: '2026-10-20T09:00:00Z',
    history: hist('e2', 'u1', [['create', '2026-10-15T09:00:00Z'], ['accept', '2026-10-15T10:00:00Z'],
      ['submit', '2026-10-20T09:00:00Z'], ['close', '2026-10-21T09:00:00Z'], ['confirmClose', '2026-10-21T12:00:00Z']]),
  },
];

const reviews = [
  { id: 'r1', jobId: 'j1', fromId: 'e1', toId: 'u1', answers: yes, status: 'active', at: '2026-11-11T11:00:00Z' },
  { id: 'r2', jobId: 'j1', fromId: 'u1', toId: 'e1', answers: yes, status: 'active', at: '2026-11-11T11:30:00Z' },
  { id: 'r3', jobId: 'j3', fromId: 'e2', toId: 'u1', answers: { rehire: true, onTime: true, asAgreed: false }, status: 'active', at: '2026-10-21T13:00:00Z' },
  { id: 'r4', jobId: 'j3', fromId: 'u1', toId: 'e2', answers: { rehire: true, onTime: false, asAgreed: true }, status: 'active', at: '2026-10-21T14:00:00Z' },
];

const chats = [
  {
    id: 'ch1', employerId: 'e1', userId: 'u1',
    messages: [
      { fromId: 'e1', text: 'สวัสดีครับ เห็นผลงานโลโก้ร้านกาแฟแล้วชอบมาก', at: '2026-11-02T09:00:00Z' },
      { fromId: 'u1', text: 'ขอบคุณค่ะ ยินดีรับงานค่ะ', at: '2026-11-02T09:10:00Z' },
    ],
  },
  {
    id: 'ch2', employerId: 'e2', userId: 'u1',
    messages: [{ fromId: 'u1', text: 'ส่งไฟล์โพสต์ครบ 5 ชิ้นแล้วนะคะ', at: '2026-11-13T09:00:00Z' }],
  },
];

const users = {
  u1: { name: 'ปวีณา ใจดี', birthDate: '2004-05-10', guardianVerified: false, bio: 'นักศึกษาปี 4 ออกแบบนิเทศศิลป์' },
  u2: { name: 'ธนกร มีสุข', birthDate: '2008-03-15', guardianVerified: true, bio: 'นักศึกษาปี 1 วิทยาการคอมพิวเตอร์' },
  u3: { name: 'ภูมิ รักเรียน', birthDate: '2010-07-01', guardianVerified: true, bio: 'นักเรียน ม.5 สนใจงานกราฟิก' },
};

const employers = {
  e1: { name: 'บริษัท ตัวอย่างครีเอทีฟ จำกัด', verification: 'juristic', about: 'เอเจนซีออกแบบขนาดเล็กในเชียงใหม่' },
  e2: { name: 'คุณวิภา (ร้านผ้าทอตัวอย่าง)', verification: 'individual', about: 'ร้านผ้าทอขายออนไลน์' },
  e3: { name: 'ร้านทดลองรอตรวจเอกสาร', verification: 'pending', about: 'ยังไม่ผ่านการยืนยันตัวตน' },
};

// Cohort deadlines are counted from the moment the demo starts (23:59 Bangkok time), so workshops
// stay open whenever the interviews happen.
const withDeadlines = (now) => workshops.map((w) => ({
  ...w,
  cohorts: w.cohorts.map(({ deadlineInDays, ...c }) => ({
    ...c, deadline: `${localDate(new Date(Date.parse(now) + deadlineInDays * 86_400_000).toISOString())}T16:59:59Z`,
  })),
}));

export function seed(now = DEMO_NOW) {
  const people = {};
  for (const [id, u] of Object.entries(users)) {
    people[id] = { id, kind: 'user', ...u, verified: eligibility(u, DEMO_DATE).canUse };
  }
  for (const [id, e] of Object.entries(employers)) {
    people[id] = { id, kind: 'employer', ...e, verified: e.verification !== 'pending' };
  }
  return structuredClone({
    version: SCHEMA_VERSION,
    role: 'user',
    actingAs: { user: 'u1', employer: 'e1' },
    nextId: 1,
    people, workshops: withDeadlines(now), submissions, jobs, reviews, chats,
    notifications: [], blocks: [], reports: [],
  });
}
