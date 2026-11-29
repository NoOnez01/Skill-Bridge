// Demo data for user interviews. Every person and organisation is fictional.
// All dates are counted from `now`, so ages, deadlines and "15 days ago" stay true whenever the demo runs.
// Privacy (spec §2): only birth date + verification result are stored. No card image, ID number or password.

import { gradeText } from '../domain/workshop.js';
import { localDate } from '../domain/age.js';
import { COURSES } from './skills/courses.js';
import { discoveryProfile } from '../domain/discovery.js';
import { certifiedVersion, evidenceHash, certificateHash } from '../domain/certificate.js';
import { PDPA_VERSION } from '../domain/pdpa.js';

export const SCHEMA_VERSION = 8;
export const DEMO_NOW = '2026-11-28T09:00:00Z';

const DAY = 86_400_000;

const WORKSHOPS = [
  {
    id: 'w1', courseId: 'c-design-1', track: 'กราฟิก', cover: 1, deadlineInDays: 22, sponsor: 'e1', timeLimitDays: 7,
    submitRules: { text: 'required', link: 'off', files: 'optional', fileKinds: ['image', 'pdf'], prompt: 'แนบไฟล์โปสเตอร์ (รูปหรือ PDF) และอธิบายแนวคิด' },
    fieldId: 'design', axes: ['design.principles', 'design.type-colour'], targetLevel: 2,
    title: 'ออกแบบโปสเตอร์ประชาสัมพันธ์ร้านชุมชน',
    courseRef: 'คอร์สพื้นฐานการออกแบบกราฟิก บทที่ 3–5',
    learningOutcomes: ['เลือกชุดสีและฟอนต์ให้เข้ากับแบรนด์', 'จัดวางองค์ประกอบด้วยกริด', 'อธิบายแนวคิดให้ลูกค้าเข้าใจ'],
    rubric: [
      { id: 'w1a', label: 'องค์ประกอบภาพ (สี ฟอนต์ กริด)', weight: 50, keywords: ['สี', 'ฟอนต์', 'กริด'] },
      { id: 'w1b', label: 'ตอบโจทย์กลุ่มลูกค้า', weight: 30, keywords: ['ลูกค้า', 'กลุ่มเป้าหมาย'] },
      { id: 'w1c', label: 'อธิบายแนวคิด', weight: 20, keywords: ['แนวคิด', 'เหตุผล'] },
    ],
  },
  {
    id: 'w2', courseId: 'c-marketing-1', track: 'การตลาดดิจิทัล', cover: 2, deadlineInDays: 17, sponsor: null, timeLimitDays: 7,
    submitRules: { text: 'required', link: 'optional', files: 'off', fileKinds: [], prompt: 'เขียนแผนโพสต์ และแนบลิงก์ตัวอย่างโพสต์ถ้ามี' },
    fieldId: 'marketing', axes: ['marketing.social', 'marketing.analytics'], targetLevel: 2,
    title: 'วางแผนโพสต์โซเชียลมีเดีย 2 สัปดาห์',
    courseRef: 'คอร์สการตลาดออนไลน์สำหรับธุรกิจเล็ก บทที่ 2',
    learningOutcomes: ['กำหนดกลุ่มเป้าหมาย', 'วางปฏิทินคอนเทนต์', 'ตั้งตัวชี้วัดที่วัดได้'],
    rubric: [
      { id: 'w2a', label: 'กลุ่มเป้าหมายชัดเจน', weight: 40, keywords: ['กลุ่มเป้าหมาย', 'อายุ', 'พฤติกรรม'] },
      { id: 'w2b', label: 'ปฏิทินคอนเทนต์', weight: 30, keywords: ['ปฏิทิน', 'สัปดาห์'] },
      { id: 'w2c', label: 'ตัวชี้วัด', weight: 30, keywords: ['ยอดเข้าถึง', 'ยอดขาย', 'kpi'] },
    ],
  },
  {
    id: 'w3', courseId: 'c-software-3', track: 'พัฒนาเว็บ', cover: 3, deadlineInDays: 33, sponsor: null, timeLimitDays: 10,
    submitRules: { text: 'required', link: 'optional', files: 'optional', fileKinds: ['code', 'zip', 'image'], prompt: 'แนบลิงก์หน้าเว็บที่ออนไลน์แล้ว หรือไฟล์โค้ด' },
    fieldId: 'software', axes: ['software.web', 'software.projects'], targetLevel: 2,
    title: 'ทำหน้าเว็บแนะนำร้านแบบรองรับมือถือ',
    courseRef: 'คอร์ส HTML/CSS เบื้องต้น บทที่ 4–6',
    learningOutcomes: ['เขียน HTML ที่มีโครงสร้างชัด', 'ใช้ CSS ให้แสดงผลดีบนมือถือ', 'ทดสอบบนหลายขนาดจอ'],
    rubric: [
      { id: 'w3a', label: 'โครงสร้าง HTML', weight: 40, keywords: ['header', 'section', 'footer'] },
      { id: 'w3b', label: 'รองรับมือถือ', weight: 40, keywords: ['responsive', 'มือถือ', 'media'] },
      { id: 'w3c', label: 'การทดสอบ', weight: 20, keywords: ['ทดสอบ'] },
    ],
  },
];

const USERS = [
  ['u1', 'มินตรา ใจดี', 'mintra@demo.test', 22, 40, true, 'นักศึกษาปี 4 ออกแบบนิเทศศิลป์'],
  ['u2', 'ภูมิ รักเรียน', 'phum@demo.test', 18, 120, true, 'นักศึกษาปี 1 วิทยาการคอมพิวเตอร์'],
  ['u3', 'น้ำฝน สายรุ้ง', 'namfon@demo.test', 16, 200, true, 'นักเรียน ม.5 สนใจงานกราฟิก'],
  ['u4', 'ต้นกล้า มั่นคง', 'tonkla@demo.test', 17, 60, false, 'นักเรียน ม.6 อยากเริ่มทำพอร์ต'],
  ['u5', 'ธนา ทำดี', 'thana@demo.test', 25, 10, true, 'ฟรีแลนซ์การตลาดออนไลน์'],
];

const EMPLOYERS = [
  ['e1', 'บริษัท ฟ้าใส สตูดิโอ จำกัด (สมมติ)', 'fahsai@demo.test', 'juristic', 'สตูดิโอออกแบบขนาดเล็กในเชียงใหม่'],
  ['e2', 'คุณวิภา ร้านผ้าทอบ้านสวน (สมมติ)', 'wipa@demo.test', 'individual', 'ร้านผ้าทอขายออนไลน์'],
  ['e3', 'ร้านกาแฟเช้าดี (สมมติ)', 'chaodee@demo.test', 'pending', 'ส่งเอกสารแล้ว รอทีมงานตรวจ'],
];

const SUBMISSIONS = [
  ['s1', 'w1', 'u1', 12, 'ใช้สีน้ำตาลอุ่นกับฟอนต์ลายมือ จัดวางบนกริด 12 คอลัมน์ กลุ่มเป้าหมายคือนักศึกษาและลูกค้าวัยทำงาน แนวคิดคือความอบอุ่นแบบล้านนา เหตุผลคือร้านอยู่ใกล้มหาวิทยาลัย'],
  ['s2', 'w2', 'u1', 9, 'กลุ่มเป้าหมายอายุ 20–35 ปี วางปฏิทินโพสต์สัปดาห์ละ 3 ครั้ง วัดผลด้วยยอดเข้าถึง'],
  ['s3', 'w3', 'u2', 6, 'แบ่ง header section footer ชัดเจน ใช้ media query ให้ responsive บนมือถือ'],
  ['s4', 'w1', 'u3', 4, 'เลือกสีเขียวอ่อนกับฟอนต์กลม ๆ ให้ลูกค้าวัยรุ่นรู้สึกเป็นกันเอง'],
  ['s5', 'w2', 'u5', 8, 'กลุ่มเป้าหมายแม่บ้านอายุ 30–45 พฤติกรรมดูไลฟ์ตอนเย็น ปฏิทินโพสต์ทุกสัปดาห์ วัดยอดขายและยอดเข้าถึง'],
];


export function seed(now = DEMO_NOW) {
  const t = Date.parse(now);
  const ago = (days, hours = 0) => new Date(t - days * DAY - hours * 3_600_000).toISOString();
  const bornYearsAgo = (years, extraDays) => {
    const d = new Date(t);
    d.setUTCFullYear(d.getUTCFullYear() - years);
    return localDate(new Date(d.getTime() - extraDays * DAY).toISOString());
  };

  const people = {};
  for (const [id, name, email, age, extra, guardianVerified, bio] of USERS) {
    people[id] = { id, kind: 'user', name, email, birthDate: bornYearsAgo(age, extra), guardianVerified, bio, verified: false, ageVerified: age >= 20 };
  }
  for (const [id, name, email, verification, about] of EMPLOYERS) {
    people[id] = { id, kind: 'employer', name, email, verification, requestedType: verification === 'pending' ? 'individual' : verification, about, verified: verification !== 'pending' };
  }
  // Demo team account for the admin page.
  people.admin = { id: 'admin', kind: 'admin', name: 'ทีมงาน SkillBridge (สมมติ)', email: 'admin@demo.test', about: 'ผู้ดูแลระบบ', verified: true };

  const workshops = WORKSHOPS.map(({ deadlineInDays, sponsor, ...w }) => ({
    ...w,
    cohorts: [{
      id: `c${w.id.slice(1)}`, startsAt: ago(20),
      deadline: `${localDate(new Date(t + deadlineInDays * DAY).toISOString())}T16:59:59Z`,
      sponsorEmployerId: sponsor,
    }],
  }));

  const submissions = SUBMISSIONS.map(([id, workshopId, userId, daysAgo, text]) => {
    const w = workshops.find((x) => x.id === workshopId);
    const at = ago(daysAgo);
    return {
      id, workshopId, cohortId: w.cohorts[0].id, userId,
      versions: [{ text: 'ร่างแรก: ' + text.slice(0, 36), at: ago(daysAgo + 2) }, { text, at }],
      grades: [{ versionIndex: 1, ...gradeText(w, text), at }],
    };
  });

  const job = (id, employerId, userId, title, status, startDays, steps) => {
    const history = [{ action: 'create', actorId: employerId, at: ago(startDays) }];
    let submittedAt = null;
    steps.forEach(([action, d]) => {
      history.push({ action, actorId: ['close'].includes(action) ? employerId : userId, at: ago(d) });
      if (action === 'submit') submittedAt = ago(d);
    });
    return { id, employerId, userId, title, status, submittedAt, history };
  };

  const jobs = [
    job('j1', 'e1', 'u1', 'ออกแบบเมนูร้านกาแฟสาขาใหม่', 'completed', 25, [['accept', 25], ['submit', 18], ['close', 17], ['confirmClose', 17]]),
    job('j2', 'e2', 'u1', 'ถ่ายภาพสินค้าลงร้านออนไลน์', 'completed', 40, [['accept', 40], ['submit', 35], ['close', 34], ['confirmClose', 34]]),
    job('j3', 'e2', 'u5', 'ทำโพสต์โปรโมตผ้าทอ 5 ชิ้น', 'submitted', 22, [['accept', 22], ['submit', 15]]),
  ];

  const reviews = [
    { id: 'r1', jobId: 'j1', fromId: 'e1', toId: 'u1', answers: { role: 'worker', quality: true, onTime: true, communication: true, rehire: true, comment: 'งานเรียบร้อย ส่งก่อนกำหนด แก้ตามคอมเมนต์ไวมาก' }, status: 'active', at: ago(17) },
    { id: 'r2', jobId: 'j1', fromId: 'u1', toId: 'e1', answers: { role: 'employer', clearBrief: true, paidOnTime: true, respectful: true, workAgain: true, comment: 'บรีฟชัด มีตัวอย่างให้ดู จ่ายตรงเวลา' }, status: 'active', at: ago(17) },
    { id: 'r3', jobId: 'j2', fromId: 'e2', toId: 'u1', answers: { role: 'worker', quality: false, onTime: true, communication: true, rehire: true, comment: 'ตรงเวลา แต่โทนสียังไม่ตรงบรีฟ ต้องแก้หนึ่งรอบ' }, status: 'active', at: ago(34) },
    { id: 'r4', jobId: 'j2', fromId: 'u1', toId: 'e2', answers: { role: 'employer', clearBrief: true, paidOnTime: false, respectful: true, workAgain: true }, status: 'active', at: ago(34) },
  ];

  const chats = [
    { id: 'ch1', employerId: 'e1', userId: 'u1', messages: [
      { fromId: 'e1', text: 'สวัสดีครับ เห็นโปสเตอร์ในพอร์ตแล้วชอบมาก สนใจรับงานเมนูร้านไหมครับ', at: ago(26) },
      { fromId: 'u1', text: 'สนใจค่ะ ขอรายละเอียดขนาดและจำนวนหน้าได้ไหมคะ', at: ago(26, -1) },
    ] },
    { id: 'ch2', employerId: 'e2', userId: 'u5', messages: [
      { fromId: 'u5', text: 'ส่งไฟล์โพสต์ครบ 5 ชิ้นแล้วนะครับ รบกวนตรวจและปิดงานด้วยครับ', at: ago(15) },
    ] },
    { id: 'ch3', employerId: 'e2', userId: 'u1', messages: [
      { fromId: 'e2', text: 'ภาพสวยมากค่ะ ขอบคุณนะคะ', at: ago(34) },
    ] },
  ];

  // Career discovery for two personas (story answers only), so avatars and "similar people" show in the demo.
  const discovery = (userId, choices, daysAgo) => {
    const prof = discoveryProfile({ answers: choices.map((choice, i) => ({ itemId: `d${i + 1}`, choice })) });
    return { userId, at: ago(daysAgo), riasec: prof.riasec, fit: prof.fit, keywords: prof.keywords, avatar: prof.avatar };
  };
  const discoveries = [discovery('u1', [2, 2, 1, 1, 2, 2, 1, 1], 30), discovery('u5', [3, 0, 2, 3, 3, 0, 1, 3], 12)];

  // Personal clocks: finished work started before its first version; น้ำฝน (u3) started w2 two days ago, nothing sent yet.
  const starts = submissions.map((s) => ({ userId: s.userId, workshopId: s.workshopId, cohortId: s.cohortId, at: s.versions[0].at }));
  starts.push({ userId: 'u3', workshopId: 'w2', cohortId: 'c2', at: ago(6) });

  // One issued certificate (มินตรา, poster workshop) with the same hash recipe as the database.
  const s1 = submissions.find((s) => s.id === 's1');
  const best = certifiedVersion(s1);
  const cert = {
    code: 'SB7KQ2M9XA', userId: 'u1', submissionId: 's1', workshopId: 'w1', holderName: people.u1.name,
    workshopTitle: workshops[0].title, track: workshops[0].track, score: best.total, issuedOn: localDate(ago(11)), issuedAt: ago(11),
    evidenceHash: evidenceHash(best.version.text), revoked: false,
  };
  cert.hash = certificateHash(cert);

  // Demo personas have accepted the current privacy notice; demo jobs carry an agreed amount and mock payment.
  for (const p of Object.values(people)) if (p.kind !== 'admin') Object.assign(p, { pdpaVersion: PDPA_VERSION, pdpaAt: ago(60) });
  const PAY = { j1: [1500, true], j2: [800, true], j3: [2000, true] };
  for (const j of jobs) {
    const [amount, paid] = PAY[j.id] ?? [0, false];
    Object.assign(j, { amount, payment: paid ? { status: 'held', paidAt: (j.history.find((h) => h.action === 'submit') ?? j.history.at(-1)).at, ref: `MOCK-${j.id.toUpperCase()}` } : { status: 'unpaid' } });
  }

  const showcase = [
    { id: 'sc1', userId: 'u1', title: 'ชุดโปสเตอร์งานวัฒนธรรมคณะ', description: 'ออกแบบโปสเตอร์ 3 ชิ้นสำหรับงานประจำปี ทำทั้งไอเดีย ตัวอักษร และไฟล์พิมพ์', url: 'https://example.com/poster-set', imageUrl: '', at: ago(40) },
  ];

  return structuredClone({
    showcase,
    version: SCHEMA_VERSION,
    session: null,
    clockOffsetDays: 0,
    nextId: 1,
    people, workshops, submissions, jobs, reviews, chats,
    notifications: [], blocks: [], reports: [],
    assessments: [], drafts: {}, skillPrefs: {},
    courses: COURSES, problemReviews: {}, audits: [], views: [],
    discoveries, starts, certificates: [cert], dataRequests: [],
  });
}
