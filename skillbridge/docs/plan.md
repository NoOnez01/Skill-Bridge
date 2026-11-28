# SkillBridge Workshop / Portfolio / Hiring Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a clickable prototype of spec §10.3: workshop pages, user and employer profiles, company talent search, and a mock chat that includes the two-sided hire confirmation flow, reviews, disputes, report/block, and a "ผู้ใช้ / นายจ้าง" role toggle. The prototype is for the user interviews in §10.1.

**Architecture:** A static web app with no build step and no runtime dependencies. All business rules live in pure ES modules under `src/domain/` (age policy, hire state machine, credit, workshop grading, search), which `node --test` unit-tests. A small store keeps the app state in `localStorage`. Views are pure functions `(state, …) → HTML string`, so they can be tested in Node. `app.js` wires them to the DOM with a hash router and event delegation (`data-action` attributes).

**Tech Stack:** HTML, CSS, vanilla JavaScript ES modules, Node 24 (`node --test`, `node:assert/strict`, and `node:http` for the dev server), git.

**Spec:** `workshop-portfolio-spec.md`. Read it with this plan. Sections 6–9 and 10.1–10.2 are business and research work, not code, so this plan doesn't cover them.

**Assumption to confirm:** The spec says to add these screens to an existing prototype website. That site isn't in this workspace. This plan builds the screens as a standalone app in `d:\Skill Bridge`. If the existing prototype turns up, keep the `src/domain/` modules and their tests as they are, and port only Tasks 6–10 into its stack.

## Global Constraints

- No real ID checks, e-KYC, AI, encryption or payments. Everything is mocked, and the UI must say so where it matters.
- Zero npm dependencies. `package.json` has `"type": "module"` and `"scripts": { "test": "node --test", "start": "node scripts/serve.js" }`.
- UI copy is Thai. These strings must appear verbatim:
  - Score label: `ประเมินโดย AI`
  - New-user badge: `ผู้ใช้ใหม่`
  - Dispute button: `โต้แย้ง`
  - Role toggle: `ผู้ใช้ / นายจ้าง`
  - Hire buttons: `ยืนยันจ้าง`, `รับงาน`, `ส่งงานแล้ว`, `ปิดงาน`, `ยืนยันปิดงาน`
  - Auto-closed status: `ส่งงานแล้ว นายจ้างไม่ยืนยัน`
  - Employer verification badges: `นิติบุคคล`, `บุคคลธรรมดา`
  - Review questions (yes/no): `จะจ้างหรือทำงานกับคนนี้อีกไหม`, `ส่งงาน (หรือจ่ายงาน) ตรงเวลาไหม`, `งานตรงตามที่ตกลงไหม`
- Age tiers, using the age on the current date:
  - Under 15: blocked.
  - 15–17: workshops and portfolio only. Needs a guardian. Can't accept jobs or chat.
  - 18–19: all features. Needs a guardian.
  - 20 and over: all features. No guardian needed.
- Store only the birth date and the verification result. Never a card image or a full ID number. The seed data and state contain neither.
- Auto-close happens 14 days after `ส่งงานแล้ว` if the employer doesn't respond.
- Credit counts unique reviewers, not jobs. Reviews from verified reviewers carry more weight. The calculation is shown to everyone.
- Employers can't chat or hire until verified. A pending employer sees why.
- Each user's guardian is notified when a user under 20 accepts a job.
- All user-entered text is HTML-escaped before rendering.

## Review Focus

1. **Birthday and leap-day edges.** A user who turns 15, 18 or 20 today moves to the new tier today. Someone born on 29 Feb counts as a year older on 1 Mar in non-leap years. The test is in Task 1.
2. **Hire actions out of order or by the wrong party.** Examples are a double-clicked `รับงาน`, or an employer firing a user-only action. These are rejected with an error code and the job stays unchanged. The test is in Task 2.
3. **Repeat or invalid reviews.** One reviewer across many jobs counts once. Each party reviews a job at most once, and only after the job is `completed`. The tests are in Tasks 3 and 5.
4. **User text containing HTML.** For example, `<img src=x onerror=alert(1)>` in a submission, chat message or search box shows as literal text. The tests are in Tasks 6, 7 and 9.
5. **Corrupt, missing or blocked `localStorage`.** The app falls back to seed data and doesn't crash. The test is in Task 5.

---

## File Map

```
package.json, .gitignore, scripts/serve.js
index.html, styles.css
src/domain/age.js        age tiers + guardian requirement
src/domain/hire.js       hire state machine + auto-close
src/domain/credit.js     credit score + explanation
src/domain/workshop.js   versions, mock AI grading, completion, sponsor priority
src/domain/search.js     talent search
src/data/seed.js         demo personas, workshops, jobs
src/store.js             state, actions, persistence, gating
src/ui/html.js           escapeHtml + tagged template helper
src/ui/views/*.js        workshops, profile, search, chat (pure renderers)
src/app.js               router, role toggle, event delegation
test/*.test.js
```

---

### Task 1: Scaffold + age policy

**Files:**
- Create: `package.json`, `.gitignore` (`node_modules/`), `scripts/serve.js`, `src/domain/age.js`
- Test: `test/age.test.js`

**Interfaces:**
- Produces:
  - `ageOn(birthDate: 'YYYY-MM-DD', today: 'YYYY-MM-DD') → number`
  - `eligibility({ birthDate, guardianVerified: boolean }, today) → { tier: 'blocked'|'minor'|'young'|'adult', needsGuardian: boolean, canUse: boolean, canWorkshop: boolean, canAcceptJobs: boolean, canChat: boolean }`

- [ ] **Step 1:** Run `git init` in `d:\Skill Bridge`. Create `package.json` as described in Global Constraints. Write `scripts/serve.js`: a `node:http` static server on port 5173 that serves the repo root. It maps `.js` to `text/javascript`, `.css`, `.html`, and returns 404 for anything else. It rejects paths containing `..`.
- [ ] **Step 2: Write failing tests** in `test/age.test.js`:

```js
assert.equal(ageOn('2011-11-28', '2026-11-28'), 15);       // birthday today
assert.equal(ageOn('2011-11-29', '2026-11-28'), 14);
assert.equal(ageOn('2008-02-29', '2026-02-28'), 17);       // leap day
assert.equal(ageOn('2008-02-29', '2026-03-01'), 18);
const e = (b, g) => eligibility({ birthDate: b, guardianVerified: g }, '2026-11-28');
assert.deepEqual(e('2012-01-01', true), { tier: 'blocked', needsGuardian: false, canUse: false, canWorkshop: false, canAcceptJobs: false, canChat: false });
assert.deepEqual(e('2010-01-01', true), { tier: 'minor', needsGuardian: true, canUse: true, canWorkshop: true, canAcceptJobs: false, canChat: false });
assert.deepEqual(e('2010-01-01', false).canUse, false);    // guardian pending → nothing
assert.deepEqual(e('2008-01-01', true), { tier: 'young', needsGuardian: true, canUse: true, canWorkshop: true, canAcceptJobs: true, canChat: true });
assert.deepEqual(e('2006-11-28', false), { tier: 'adult', needsGuardian: false, canUse: true, canWorkshop: true, canAcceptJobs: true, canChat: true });
```

- [ ] **Step 3:** Run `node --test test/age.test.js`. Expected: FAIL (module not found).
- [ ] **Step 4:** Implement `src/domain/age.js`. Compare the year/month/day parts, not milliseconds, so time zones can't shift the result. When `needsGuardian && !guardianVerified`, every `can*` flag is `false`.
- [ ] **Step 5:** Run `node --test`. Expected: PASS.
- [ ] **Step 6:** Commit: `git add -A && git commit -m "feat: scaffold prototype and age eligibility policy"`

---

### Task 2: Hire state machine

**Files:**
- Create: `src/domain/hire.js`
- Test: `test/hire.test.js`

**Interfaces:**
- Produces:
  - `AUTO_CLOSE_DAYS = 14`
  - `Job = { id, employerId, userId, title, status, submittedAt: string|null, history: [{ action, actorId, at }] }`
  - `status ∈ 'offered'|'accepted'|'declined'|'submitted'|'closed'|'completed'|'auto_closed'|'disputed'`
  - `createJob({ id, employerId, userId, title }, now) → Job`. This is the `ยืนยันจ้าง` action. The status is `'offered'`.
  - `applyAction(job, action, actorId, now) → { ok: true, job } | { ok: false, error: 'wrong_role'|'invalid_transition' }`. It's pure and never mutates `job`.
  - `nextActions(job, actorId) → string[]`
  - `tick(job, now) → Job`
  - `STATUS_LABEL`: Thai label per status. `auto_closed` maps to `'ส่งงานแล้ว นายจ้างไม่ยืนยัน'`.
  - `ACTION_LABEL`: `{ accept: 'รับงาน', decline: 'ปฏิเสธ', submit: 'ส่งงานแล้ว', close: 'ปิดงาน', confirmClose: 'ยืนยันปิดงาน', dispute: 'โต้แย้ง' }`

Transition table. This is the decision the implementer can't make alone:

| action | actor | from | to |
|---|---|---|---|
| accept | user | offered | accepted |
| decline | user | offered | declined |
| submit | user | accepted | submitted (sets `submittedAt = now`) |
| close | employer | submitted | closed |
| confirmClose | user | closed | completed |
| dispute | either | auto_closed | disputed |
| *(tick)* | system | submitted, `now − submittedAt ≥ 14 days` | auto_closed |

The role check runs before the transition check. An actor who is neither `job.employerId` nor `job.userId` gets `wrong_role`.

- [ ] **Step 1: Write failing tests:**
  - A happy path runs `offered → accepted → submitted → closed → completed` and records 5 `history` entries, including the create.
  - Employer `accept` gives `{ ok:false, error:'wrong_role' }`.
  - Calling `accept` twice: the second call gives `invalid_transition`, and the first result's job is still `accepted`.
  - Run `tick` with `submittedAt '2026-11-01T00:00:00Z'`:
    - At `'2026-11-14T23:59:59Z'` it stays `submitted`.
    - At `'2026-11-15T00:00:00Z'` it becomes `auto_closed`.
    - A second `tick` returns an identical job.
  - Employer `close` on an `auto_closed` job gives `invalid_transition`.
  - Both `dispute` from user and `dispute` from employer on `auto_closed` give `disputed`.
  - `nextActions(offeredJob, userId)` deep-equals `['accept','decline']`. `nextActions(offeredJob, employerId)` deep-equals `[]`.
- [ ] **Step 2:** Run `node --test test/hire.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `src/domain/hire.js` as a table-driven module. `nextActions` filters the same table, so the UI and the rules can't drift apart.
- [ ] **Step 4:** Run `node --test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add two-sided hire state machine with 14-day auto-close`

---

### Task 3: Credit score

**Files:**
- Create: `src/domain/credit.js`
- Test: `test/credit.test.js`

**Interfaces:**
- Consumes: `Job` from Task 2.
- Produces:
  - `Review = { id, jobId, fromId, toId, answers: { rehire: boolean, onTime: boolean, asAgreed: boolean }, status: 'active'|'disputed'|'removed', at }`
  - `computeCredit(subjectId, { reviews, jobs, people }) → { isNew: boolean, score: number|null, uniqueReviewers: number, verifiedReviewers: number, autoClosedCount: number, explanation: string[] }`
  - `people` is a map `id → { verified: boolean, … }`.

The algorithm, decided here because the spec only sets the principles:
1. Each review to the subject whose status isn't `removed` adds an entry: `{ fromId, value: (#true answers)/3 }`.
2. If the subject is the job's employer, each job with status `auto_closed` or `disputed` adds (a job can only become `disputed` from `auto_closed`, so both mean an auto-close) an entry `{ fromId: job.userId, value: 0 }`. Count these in `autoClosedCount`.
3. Group the entries by `fromId`. Each reviewer's value is the mean of their entries. Their weight is `1` if `people[fromId].verified`, otherwise `0.5`.
4. `score = Math.round(100 × Σ(weight·value) / Σweight)`. If there are no reviewers, `isNew: true` and `score: null`.
5. `explanation` contains these lines, in this order, with the numbers filled in:
   - `คิดจากผู้รีวิว ${n} รายที่ไม่ซ้ำกัน (ยืนยันตัวตนแล้ว ${v} ราย)`
   - `รีวิวจากผู้ที่ยืนยันตัวตนแล้วมีน้ำหนัก 1 เท่า ยังไม่ยืนยันมีน้ำหนัก 0.5 เท่า`
   - `หลายงานจากผู้รีวิวคนเดียวกันนับเป็น 1 ราย`
   - Only when `autoClosedCount > 0`: `งานที่ปิดอัตโนมัติเพราะนายจ้างไม่ยืนยัน ${k} งาน นับเป็น 0 คะแนน`

- [ ] **Step 1: Write failing tests:**
  - User `u1` has 2 all-true reviews from `e1` (verified) and 1 review from `e2` (unverified) with only `rehire` true. Expected: `score 78`, `uniqueReviewers 2`, `verifiedReviewers 1`.
  - Employer `e1` has an all-true review from `u1` (verified) and one `auto_closed` job with `u2`. Expected: `score 50`, `autoClosedCount 1`, and the explanation contains `'งานที่ปิดอัตโนมัติเพราะนายจ้างไม่ยืนยัน 1 งาน นับเป็น 0 คะแนน'`.
  - A `removed` review is ignored. A `disputed` review still counts.
  - With no reviews: `{ isNew: true, score: null, uniqueReviewers: 0 }`.
- [ ] **Step 2:** Run `node --test test/credit.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `src/domain/credit.js`.
- [ ] **Step 4:** Run `node --test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add transparent unique-reviewer credit score`

---

### Task 4: Workshops, mock AI grading, sponsor priority

**Files:**
- Create: `src/domain/workshop.js`
- Test: `test/workshop.test.js`

**Interfaces:**
- Produces:
  - `FREE_GRADES = 3`
  - `Workshop = { id, title, track, courseRef, learningOutcomes: string[], rubric: [{ id, label, weight, keywords: string[] }], cohorts: [{ id, startsAt, deadline, sponsorEmployerId: string|null }] }`. Rubric weights sum to 100.
  - `Submission = { id, workshopId, cohortId, userId, versions: [{ text, at }], grades: [{ versionIndex, total, criteria: [{ id, score, reason }], at }] }`
  - `addVersion(sub, text, now) → Submission`. It's append-only. `versions[0]` is the first draft and is never replaced.
  - `gradeText(workshop, text) → { total, criteria }`. This is the deterministic mock AI. Each criterion scores `round(weight × hits / keywords.length)`, where `hits` is the number of distinct keywords found in the text by case-insensitive substring match. Substring matching is needed because Thai doesn't put spaces between words. The reason reads `พบประเด็น ${hits} จาก ${keywords.length} ข้อ: ${found.join(', ') || '-'}`. `total` is the sum.
  - `gradeLatest(sub, workshop, now) → { ok: true, sub } | { ok: false, error: 'no_version'|'limit_reached' }`
  - `gradesRemaining(sub) → number`
  - `isComplete(sub, cohort) → boolean`. True when there's at least one grade and the graded version's `at ≤ cohort.deadline`.
  - `bestGrade(sub) → number|null`
  - `sponsorPriority(employerId, { workshops, submissions }) → userId[]`. Completers of cohorts this employer sponsored, ordered by best grade, highest first.

- [ ] **Step 1: Write failing tests:**
  - `addVersion` twice keeps both texts, in order. The original object is unchanged.
  - Use rubric `[{id:'a',weight:60,keywords:['สี','ฟอนต์','กริด']},{id:'b',weight:40,keywords:['ผู้ใช้','ปัญหา']}]` with text `'ใช้สีและกริด แก้ปัญหา'`. Expected: criterion a is 40, criterion b is 20, `total` is 60.
  - The 4th `gradeLatest` call gives `limit_reached`, and `gradesRemaining` is 0.
  - A version submitted after the deadline isn't complete.
  - `sponsorPriority('e1', …)` returns only completers of `e1`-sponsored cohorts, highest grade first.
- [ ] **Step 2:** Run `node --test test/workshop.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `src/domain/workshop.js`.
- [ ] **Step 4:** Run `node --test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add workshop versions, mock AI grading and sponsor priority`

---

### Task 5: Seed data + store

**Files:**
- Create: `src/data/seed.js`, `src/store.js`
- Test: `test/store.test.js`

**Interfaces:**
- Consumes: everything from Tasks 1–4.
- Produces:
  - `seed()` returns a fresh deep-cloned state: `{ role: 'user'|'employer', actingAs: { user: id, employer: id }, people, workshops, submissions, jobs, reviews, chats, notifications, blocks, reports }`
  - `createStore({ storage, now = () => new Date().toISOString(), initial = seed })` returns `{ getState, dispatch(action) → { ok, error? }, subscribe(fn) → unsubscribe }`.
  - The storage key is `'skillbridge-proto-v1'`.

The seed must contain these personas. Names are fictional, and no real organizations may be used. Birth dates assume a demo date of 2026-11-28.

| id | kind | birthDate / verification | notes |
|---|---|---|---|
| `u1` | user | 2004-05-10, guardian n/a | adult, has 2 graded workshops and 1 completed job with reviews |
| `u2` | user | 2008-03-15, guardianVerified true | 18, has a portfolio and no reviews, so shows `ผู้ใช้ใหม่` |
| `u3` | user | 2010-07-01, guardianVerified true | 16, workshop only |
| `e1` | employer | `verification: 'juristic'` | sponsors one cohort |
| `e2` | employer | `verification: 'individual'` | has one job already `submitted` 15 days before demo date, so it auto-closes on load |
| `e3` | employer | `verification: 'pending'` | demonstrates blocked chat/hire |

`people[id].verified` is `true` for users with `eligibility().canUse` and for employers whose verification isn't `'pending'`. The seed also has 3 workshops on different tracks (`กราฟิก`, `การตลาดดิจิทัล`, `พัฒนาเว็บ`), each with one open cohort. No person record has a card image or an ID number field.

These are the `dispatch` actions. Every action is gated, and a gate failure returns `{ ok:false, error }` without changing state.

| action | gate → error | effect |
|---|---|---|
| `{type:'setRole', role}` | — | switch role |
| `{type:'setActingAs', role, id}` | — | persona picker |
| `{type:'submitVersion', workshopId, cohortId, text}` | `canWorkshop` → `'not_eligible'` | `addVersion` (creates the submission if needed) |
| `{type:'requestGrade', submissionId}` | owner only | `gradeLatest` |
| `{type:'hire', userId, title}` | employer not pending → `'employer_unverified'`; user `canAcceptJobs` → `'not_eligible'` | `createJob` |
| `{type:'jobAction', jobId, action}` | — | `applyAction` with the acting persona. On a successful `accept` by a user whose `needsGuardian` is true, push `{ to: 'guardian:'+userId, text: 'ผู้ใช้ตกลงรับงาน: '+title, at }` to `notifications` |
| `{type:'startChat', userId}` | employer verified → `'employer_unverified'`; user `canChat` → `'not_eligible'`; neither party blocked → `'blocked'` | create or reuse a chat `{ id, employerId, userId, messages: [] }` |
| `{type:'sendMessage', chatId, text}` | participant, not blocked | append `{ fromId, text, at }` |
| `{type:'review', jobId, answers}` | job `completed`; actor is a party; no existing review from this actor for this job → `'already_reviewed'` | add a `Review` to the other party |
| `{type:'disputeReview', reviewId}` | actor is `fromId` or `toId` | status → `'disputed'` |
| `{type:'report', chatId, messageIndexes}` | participant | push `{ chatId, byId, messages: selected copies, at }`. The user picks which messages to attach |
| `{type:'block', otherId}` | — | add the pair to `blocks` |

On creation and on every `dispatch`, the store runs `tick` on all jobs, then persists the state with `JSON.stringify`. Every `storage` read and write is wrapped in try/catch. If the stored data is unparseable or the storage throws, the store uses `initial()`.

- [ ] **Step 1: Write failing tests**, using a fake `storage` object and a fixed `now: () => '2026-11-28T09:00:00Z'`:
  - On load, the `e2` job is `auto_closed`.
  - `hire` by `e3` gives `employer_unverified`. `hire` of `u3` by `e1` gives `not_eligible`.
  - `startChat` with `u3` gives `not_eligible`.
  - `u2` accepting a job pushes one notification to `'guardian:u2'`. `u1` accepting pushes none.
  - Reviewing the same job twice gives `already_reviewed`.
  - Reviewing a non-completed job fails.
  - After `block`, `sendMessage` fails.
  - `report` with `[0]` stores a copy of only the first message.
  - A storage holding `'{not json'` falls back to seed. A storage whose `getItem` throws also falls back to seed.
  - The state survives a reload: create a new store on the same fake storage and get the same `jobs`.
- [ ] **Step 2:** Run `node --test test/store.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `src/data/seed.js` and `src/store.js`.
- [ ] **Step 4:** Run `node --test`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add seed personas and gated persistent store`

---

### Task 6: App shell, escaping, role toggle

**Files:**
- Create: `index.html`, `styles.css`, `src/ui/html.js`, `src/app.js`
- Test: `test/html.test.js`

**Interfaces:**
- Consumes: `createStore`, `seed`.
- Produces:
  - `escapeHtml(s) → string`. Escapes `& < > " '`.
  - `` html`…` `` is a tagged template that escapes every interpolation, except values wrapped with `raw(s)`.
  - `raw(s) → { __raw: s }`
  - Routes: `#/workshops`, `#/workshops/:id`, `#/profile/:id`, `#/search`, `#/chat/:id`, `#/chats`. The default route is `#/workshops` for users and `#/search` for employers.

- [ ] **Step 1: Write failing tests:**
  - `` html`<p>${'<img src=x onerror=alert(1)>'}</p>` `` returns `'<p>&lt;img src=x onerror=alert(1)&gt;</p>'`.
  - `` html`${raw('<b>')}` `` returns `'<b>'`.
  - Arrays are joined without commas.
- [ ] **Step 2:** Run `node --test test/html.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `src/ui/html.js`. Then build the shell:
  - `index.html` has `<html lang="th">`, a header with the toggle button labelled `ผู้ใช้ / นายจ้าง` (the active side highlighted), a persona `<select>` for the current role, nav links, and `<main id="app">`.
  - `styles.css` is mobile-first, with no horizontal scroll at 360px.
  - `app.js` creates the store with `window.localStorage` and renders the current route's view into `#app` on `hashchange` and on store change. It handles every `[data-action]` click and form submit through one delegated listener that maps to `dispatch`. A `{ok:false}` result shows a Thai error message in a dismissible banner.
  - A footer line reads `ต้นแบบสำหรับสัมภาษณ์ผู้ใช้ ข้อมูลทั้งหมดเป็นข้อมูลจำลอง`.
- [ ] **Step 4:** Run `node --test`. Expected: PASS. Then run `npm start`, open `http://localhost:5173`, and confirm that the toggle switches the nav and the default route with no console errors.
- [ ] **Step 5:** Commit: `feat: add app shell, router, escaping and role toggle`

---

### Task 7: Workshop pages

**Files:**
- Create: `src/ui/views/workshops.js`
- Test: `test/views-workshops.test.js`

**Interfaces:**
- Consumes: Task 4 functions, `html`.
- Produces:
  - `renderWorkshopList(state) → string`. Groups workshops by track ("choose by track").
  - `renderWorkshopDetail(state, workshopId) → string`

The detail page shows:
- The learning outcomes.
- The rubric, with weights visible under the heading `เกณฑ์การให้คะแนน`.
- The cohort deadline, and the number of peers in the cohort as `ทำพร้อมเพื่อนในรุ่น ${n} คน`.
- The sponsor note when the cohort has one: `รุ่นนี้สนับสนุนโดย ${employerName} ผู้ทำจบจะได้รับการพิจารณาจ้างก่อน`.
- A textarea (`data-action="submitVersion"`), and the version history with timestamps (`ฉบับที่ 1 (ร่างแรก)`, `ฉบับที่ 2`, …).
- A `ตรวจด้วย AI` button showing `เหลือ ${n} ครั้ง`.
- Each grade with its per-criterion reasons and the label `ประเมินโดย AI` next to the score.

An ineligible persona (guardian pending) sees `รอผู้ปกครองยืนยัน` instead of the form.

- [ ] **Step 1: Write failing tests**, rendering from `seed()`:
  - The detail page for a graded `u1` submission contains `ประเมินโดย AI`, `เกณฑ์การให้คะแนน` and `ฉบับที่ 1 (ร่างแรก)`.
  - The sponsored cohort shows the sponsor line.
  - A submission whose text is `<script>x</script>` renders as `&lt;script&gt;`.
- [ ] **Step 2:** Run `node --test test/views-workshops.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement the views and register their routes in `app.js`.
- [ ] **Step 4:** Run `node --test`. Expected: PASS. Then in the browser as `u2`: submit a draft, submit a revision, grade it, and confirm that the version history and the counter update.
- [ ] **Step 5:** Commit: `feat: add workshop list and detail pages`

---

### Task 8: Profiles

**Files:**
- Create: `src/ui/views/profile.js`
- Test: `test/views-profile.test.js`

**Interfaces:**
- Consumes: `computeCredit`, `bestGrade`, `isComplete`, `STATUS_LABEL`, `html`.
- Produces: `renderProfile(state, personId) → string`. It dispatches to the user or employer layout based on `people[id].kind`.

**User layout:**
- Portfolio: completed workshops, with the best grade and `ประเมินโดย AI`.
- Hire history, with the Thai status of each job.
- Credit, with the score, a 3-question breakdown, and the `explanation` lines under `วิธีคิดเครดิต`. If `isNew`, the `ผู้ใช้ใหม่` badge and the workshop scores replace the credit number. A credit of 0 is never displayed.

**Employer layout:**
- The verification badge (`นิติบุคคล`, `บุคคลธรรมดา` or `รอตรวจเอกสาร`).
- Hire history, including `ส่งงานแล้ว นายจ้างไม่ยืนยัน` jobs.
- Credit with its explanation.

**Controls when viewed by the other role:**
- An employer viewing a user gets a `ทักแชท` button (`data-action="startChat"`) and a `ยืนยันจ้าง` form. Both are hidden for users who can't chat or accept jobs, and replaced by `ผู้ใช้อายุต่ำกว่า 18 ปี ดูผลงานได้อย่างเดียว`.
- Both roles get `รายงาน` and `บล็อก` buttons.

- [ ] **Step 1: Write failing tests:**
  - `u2`'s profile contains `ผู้ใช้ใหม่`, doesn't contain `>0<` near the credit, and shows the workshop score.
  - `u1`'s profile contains `วิธีคิดเครดิต` and `คิดจากผู้รีวิว`.
  - `e2`'s profile contains `บุคคลธรรมดา` and `ส่งงานแล้ว นายจ้างไม่ยืนยัน`.
  - `u3` viewed as `e1` contains no `ทักแชท`.
- [ ] **Step 2:** Run `node --test test/views-profile.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement the view and its route.
- [ ] **Step 4:** Run `node --test`. Expected: PASS. Then check `u1`, `u2`, `u3`, `e2` and `e3` in the browser.
- [ ] **Step 5:** Commit: `feat: add user and employer profiles with transparent credit`

---

### Task 9: Company talent search

**Files:**
- Create: `src/domain/search.js`, `src/ui/views/search.js`
- Test: `test/search.test.js`

**Interfaces:**
- Consumes: `bestGrade`, `isComplete`, `computeCredit`, `sponsorPriority`.
- Produces:
  - `searchTalent(state, { query = '', track = '', minScore = 0 }) → [{ userId, name, tracks, bestScore, isNew, credit, sponsorPriority: boolean }]`.
    - It returns only users with `canUse`.
    - `query` matches the name or the workshop titles, case-insensitively, after trimming.
    - Sort order: `sponsorPriority` for the acting employer first, then `bestScore` descending.
  - `renderSearch(state, params) → string`. It has a form with query, track and min score fields, and result cards that link to `#/profile/:id`. Cards show `ผู้ใช้ใหม่` or the credit, the best score with `ประเมินโดย AI`, and a badge `ทำจบรุ่นที่บริษัทคุณสนับสนุน` for priority users.

- [ ] **Step 1: Write failing tests:**
  - Searching as `e1` returns `e1`'s sponsored-cohort completer first.
  - `track: 'กราฟิก'` returns only users with that track.
  - `minScore: 101` returns `[]`.
  - `query: '   '` behaves like `''`.
  - A query of `<b>` renders escaped in the "no results" text.
- [ ] **Step 2:** Run `node --test test/search.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement both modules and the route. Keep the query parameters in the hash (`#/search?q=&track=&min=`).
- [ ] **Step 4:** Run `node --test`. Expected: PASS. Then search in the browser as `e1` and `e3`.
- [ ] **Step 5:** Commit: `feat: add company talent search`

---

### Task 10: Mock chat with hire flow, reviews, disputes, report/block

**Files:**
- Create: `src/ui/views/chat.js`
- Test: `test/views-chat.test.js`

**Interfaces:**
- Consumes: `nextActions`, `ACTION_LABEL`, `STATUS_LABEL`, store actions from Task 5, `html`.
- Produces:
  - `renderChatList(state) → string`
  - `renderChat(state, chatId) → string`

The chat page shows:
- A fixed notice at the top: `ข้อความเข้ารหัส ระบบอ่านไม่ได้ (จำลอง) หากเปลี่ยนเครื่อง ประวัติแชทจะหายไป การคุยหรือจ้างนอกแพลตฟอร์มไม่อยู่ในความรับผิดชอบของระบบ`.
- The message list and a send form.
- A hire panel for jobs between the two parties:
  - A stepper with the 5 steps from spec §5, in order: `ยืนยันจ้าง → รับงาน → ส่งงานแล้ว → ปิดงาน → ยืนยันปิดงาน`. The current status is highlighted using `STATUS_LABEL`.
  - Buttons from `nextActions` for the acting persona only.
  - After `submitted`, the countdown `นายจ้างมีเวลายืนยันอีก ${d} วัน`.
- On `completed`, a review form with the 3 yes/no questions, if the acting persona hasn't reviewed yet. Existing reviews each get a `โต้แย้ง` button. `auto_closed` jobs get a `โต้แย้ง` button.
- `รายงาน` opens checkboxes next to each message, so the user picks what to attach, then submits. `บล็อก` blocks the other party. A blocked chat shows `คุณบล็อกผู้ใช้นี้แล้ว` and hides the send form.
- For demos only, a `ข้ามเวลา 14 วัน` button that advances the store clock. To support this, add a `{type:'advanceDays', days}` action to the store, with a test in `test/store.test.js`.

- [ ] **Step 1: Write failing tests:**
  - For an `offered` job, the chat as `u1` contains the `รับงาน` button. The same chat as `e1` doesn't.
  - A `completed` job, as a party that hasn't reviewed yet, contains all 3 review questions verbatim.
  - The chat contains the encryption notice.
  - A blocked chat contains no `<form` for sending.
  - Store test: `advanceDays(14)` after `submit` makes the job `auto_closed`.
- [ ] **Step 2:** Run `node --test`. Expected: FAIL on the new tests.
- [ ] **Step 3:** Implement the chat views, the `advanceDays` action, and the routes. The store's `now` becomes `realNow + offsetDays`.
- [ ] **Step 4:** Run `node --test`. Expected: all PASS.
- [ ] **Step 5:** End-to-end check in the browser with `npm start`:
  1. As `e1`: search, open `u2`, `ทักแชท`, then `ยืนยันจ้าง`.
  2. Toggle to `ผู้ใช้`, `u2`: `รับงาน` (the guardian notification appears in the notifications list), then `ส่งงานแล้ว`.
  3. Toggle back: `ปิดงาน`. Toggle again: `ยืนยันปิดงาน`.
  4. Both parties review. The profiles update their credit and history.
  5. Repeat with a new job and use `ข้ามเวลา 14 วัน`. It shows `ส่งงานแล้ว นายจ้างไม่ยืนยัน`, and `e1`'s credit drops.
  6. Report one message and block. Check that there are no console errors and no horizontal scroll at 360px.
- [ ] **Step 6:** Commit: `feat: add mock chat with hire confirmation, reviews, disputes and report/block`
