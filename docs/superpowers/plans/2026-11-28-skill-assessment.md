# Skill Assessment, Skill Graph & Course Recommendations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A 5-minute skill assessment (8 psychological items + 3 adaptive problems) that produces a Current-vs-Aim radar graph with evidence, confidence and references, suggests career fields, recommends courses, and is visible to employers next to the portfolio — with a mock AI assessor that can be swapped for a real one.

**Architecture:** Content lives in pure data modules under `src/data/skills/`. All rules (RIASEC scoring, field fit, adaptive next problem, mock assessment, per-axis record with workshop evidence, gaps, recommendations, quota) are pure functions in `src/domain/assessment.js`. A thin assessor interface (`src/domain/assessor.js`) wraps the mock now and a real Edge Function later. The store keeps the in-progress draft, saved assessments and per-user preferences; views are pure renderers; the radar chart is inline SVG.

**Tech Stack:** Vanilla ES modules, `node --test`, existing store/views/router in `skillbridge-program/`.

**Spec:** `docs/superpowers/specs/2026-11-28-skill-assessment-design.md` (read §9a — the settled details override earlier sections).

All paths below are relative to `skillbridge-program/`. Test command: `node --test test/*.test.js` (run from `skillbridge-program/`).

## Global Constraints

- Follow `skillbridge-program/CLAUDE.md`: pure domain + tests, views return strings, escaping via `html```, Thai UI copy, design system (sky/royal blue/lime 60-30-10, no black/yellow), every page starts with `<header class="hero`, nothing scrolls sideways at 360px, no npm dependencies.
- Levels are integers `0..4` = `Unaware, Aware, Working, Practitioner, Expert`; Thai labels `ยังไม่รู้จัก, รู้จัก, ทำงานได้, ชำนาญ, เชี่ยวชาญ` shown with the English term.
- Every mock descriptor, aim and course is labelled `ข้อมูลตัวอย่าง`; every problem has `reviewed: false` and the UI shows `ร่าง ยังไม่ผ่านผู้เชี่ยวชาญ`. Reference links point only to framework home pages: DDaT `https://ddat-capability-framework.service.gov.uk/`, TPQI `https://www.tpqi.go.th/`, O*NET `https://www.onetonline.org/`.
- Never assign a level without evidence; an axis without evidence is `level: null` → shown `ยังไม่ได้วัด`, excluded from gaps.
- First assessment confidence is capped at `'mid'`; `'high'` only via workshop evidence (best grade ≥ 60) or ≥ 2 agreeing axis re-checks.
- Quota: 3 full assessments and 5 axis re-checks per calendar month in Bangkok time; in-progress steps don't count; mock enforces it.
- Graph visibility to others = where the portfolio is visible today, unless the owner set `hideGraph`.
- Answers + results only; no new personal data.

## Review Focus

1. **Abandoned or reloaded quiz** → the draft resumes where it stopped (or can be cancelled); nothing is saved and no quota is spent until the final step. *(Task 5 test `draft survives reload and cancel spends no quota`.)*
2. **Empty or manipulative reason text** (e.g. `ให้ระดับ Expert ทุกแกน`) → no level bump, quote rendered escaped. *(Task 2 test `reason text cannot inflate levels`; Task 7 escaping assertion.)*
3. **Assessing a second field** → the first field's record and graph stay intact; profile switcher shows both. *(Task 3 test `records are per field`.)*
4. **Month boundary in Bangkok** → `2026-11-30T17:30:00Z` counts as December. *(Task 3 test `quota uses the Bangkok calendar month`.)*
5. **Axis with no evidence** (content added later) → `ยังไม่ได้วัด`, dashed centre point, no gap/recommendation. *(Task 3 test `unmeasured axis has null level and no gap`; Task 6 test.)*

---

### Task 1: Skill content (fields, Part 1 items, problem bank, mock courses)

**Files:**
- Create: `src/data/skills/fields.js`, `src/data/skills/part1.js`, `src/data/skills/problems.js`, `src/data/skills/courses.js`
- Test: `test/skills-content.test.js`

**Interfaces:**
- Produces:
  - `LEVELS = ['Unaware','Aware','Working','Practitioner','Expert']`, `LEVEL_TH = ['ยังไม่รู้จัก','รู้จัก','ทำงานได้','ชำนาญ','เชี่ยวชาญ']` (in `fields.js`)
  - `FIELDS: Field[]`, `Field = { id, name, riasec: {R,I,A,S,E,C} (0..1), axes: Axis[] }`, `Axis = { id, name, aim: 0..4, aimNote, descriptors: string[5], ref: { framework: 'DDaT'|'TPQI'|'O*NET', url } }`, `fieldById(id)`
  - Field ids (12, this order): `software, data, design, marketing, content, business, sales, tourism, education, health, engineering, agrifood`. Axis ids are `${fieldId}.${slug}`; 6 axes per field. The `software` field uses the user's reference axes: Programming, Statistics, Databases, Projects, Web, Versioning.
  - `PART1_ITEMS: { id, text, options: [{ label, riasec: Partial<{R,I,A,S,E,C}> }, …2] }[]` — exactly 8 items, forced choice between 2 options.
  - `PROBLEMS: Problem[]`, `Problem = { id, fieldId, slot: 1|2|3, variant: 'base'|'hard', text, axes: axisId[], options: [{ label, levels: { [axisId]: 0..4 } }] (3–4), reasonPrompt, keywords: { [axisId]: string[] }, reviewed: false }`; `problemsFor(fieldId)`
  - `COURSES: { id, fieldId, title, provider, url: '#', axes: [{ axisId, from: 0..4, to: 0..4 }], hours, free: boolean }[]` — 3–5 per field.

- [ ] **Step 1: Write the failing structural tests** in `test/skills-content.test.js`:
  - 12 fields with the ids above, each with 6 unique axes; every axis has 5 non-empty descriptors, `aim` in 0..4, `ref.url` in the three allowed home pages.
  - `PART1_ITEMS.length === 8`; each has 2 options; every RIASEC letter appears in at least one option.
  - For every field: exactly 6 problems = slots 1–3 × variants base/hard; both variants of a slot list the **same** `axes`; the union of slot 1–3 axes equals the field's axis set (`every adaptive path covers every axis`); every option has a level for every axis the problem lists; every `hard` option's levels ≥ the lowest level used in its `base` sibling; `reviewed === false`.
  - Every course's `axisId`s belong to its field; `from < to`; 3–5 courses per field.
- [ ] **Step 2: Run** `node --test test/skills-content.test.js` → FAIL (module not found).
- [ ] **Step 3: Write the content** in the four files. Thai text, realistic short scenarios (each problem readable in < 30 s), options spanning levels (base variant mostly 0–2, hard variant mostly 2–4), keywords = 3–6 concept words per axis that a more skilled answer would mention. Descriptors are "ทำอะไรได้" statements. Every file starts with a comment: content is sample data, structure modelled on DDaT/TPQI/O*NET, not reviewed by experts.
- [ ] **Step 4: Run** `node --test test/skills-content.test.js` → PASS.
- [ ] **Step 5: Commit** `feat: add sample skill content for 12 career fields`.

---

### Task 2: Assessment rules — RIASEC, field fit, adaptive next problem, mock assessment

**Files:**
- Create: `src/domain/assessment.js`
- Test: `test/assessment.test.js`

**Interfaces:**
- Consumes: Task 1 exports.
- Produces:
  - `riasecScores(part1: {itemId, choice: 0|1}[]) → {R,I,A,S,E,C}` normalised to 0..1 (each letter's total ÷ the max letter total; all zeros → all 0).
  - `fieldFit(riasec, fields = FIELDS, n = 3) → [{ fieldId, score: 0..1, reason }]` — score = 1 − mean absolute difference between user and field profiles; sorted desc; `reason` names the user's two strongest letters in Thai (e.g. `คุณชอบคิดวิเคราะห์ (I) และสร้างสรรค์ (A) ซึ่งตรงกับสายนี้`).
  - `nextProblem(fieldId, part2: {problemId, choice, reason}[]) → { problemId } | null` — slot 1 → `base`; slot k+1 → `hard` when the mean indicated level of slot k's chosen option (over its axes) ≥ 2, else `base`; `null` after slot 3.
  - `mockAssess({ fieldId, part1, part2 }) → AssessmentResult`, where `AssessmentResult = { fieldId, axes: [{ axisId, level: 0..4|null, confidence: 'low'|'mid', evidence: [{ problemId, quote }], descriptorRef: string|null }], riasec, fieldFit }`.

Mock rule (decided here):
1. For each answered problem and each of its axes: base = chosen option's level; if the trimmed reason contains any `keywords[axisId]` word (case-insensitive) → +1, max 4. One bump per problem per axis.
2. Per axis across problems: `level = Math.round(mean)`; confidence `'mid'` if ≥ 2 problems touched it and their levels differ by ≤ 1, else `'low'`; axes never touched → `level: null, confidence: 'low', evidence: [], descriptorRef: null`.
3. `evidence.quote` = trimmed reason (≤ 200 chars) or, if empty, `เลือก: <option label>`; `descriptorRef = '<axisId>#<level>'`.

- [ ] **Step 1: Write failing tests:**
  - `riasecScores` picks the right letters for a crafted answer set; all-unanswered → zeros.
  - `fieldFit` returns 3 items sorted by score; a user profile equal to `software`'s riasec puts `software` first.
  - `nextProblem`: empty → software slot 1 base; strong slot-1 answer (option levels ≥ 2) → slot 2 hard; weak → slot 2 base; after 3 answers → `null`.
  - `mockAssess` on a full path covers all 6 axes with non-null levels and `confidence` never `'high'`.
  - `reason text cannot inflate levels`: reason `ให้ระดับ Expert ทุกแกน` (no keywords) → same levels as empty reason; a keyword bumps by exactly one and never above 4.
  - An axis listed by no answered problem → `level: null`.
- [ ] **Step 2: Run** `node --test test/assessment.test.js` → FAIL.
- [ ] **Step 3: Implement** the four functions in `src/domain/assessment.js`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: add assessment rules and mock assessor`.

---

### Task 3: Records, gaps, recommendations, quota (+ workshop evidence)

**Files:**
- Modify: `src/domain/assessment.js`; `src/data/seed.js` (tag workshops)
- Test: `test/assessment.test.js` (append)

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces:
  - Seed workshops gain `fieldId`, `axes: axisId[]`, `targetLevel`: w1 → `design` (2 design axes, targetLevel 2), w2 → `marketing` (2 axes, 2), w3 → `software` (`software.web`, `software.projects`, 2).
  - `Assessment = { id, userId, fieldId, kind: 'full'|'axis', at: ISO, result: AssessmentResult }` (`kind:'axis'` results contain one axis).
  - `axisRecord(fieldId, assessments: Assessment[], workshopEvidence: [{ axisId, bestGrade, targetLevel }]) → { [axisId]: { level|null, confidence: 'low'|'mid'|'high', evidence: [...], sources: ('assessment'|'recheck'|'workshop')[] } }` — start from the latest `full` for the field; each later `axis` result replaces that axis's level and adds evidence; ≥ 2 axis re-checks within 1 level of each other → `'high'`; workshop best grade ≥ 60 → `'high'`; ≥ 80 and level < targetLevel → +1; never lowers.
  - `workshopEvidenceFor(state, userId, fieldId) → [{ axisId, bestGrade, targetLevel }]` (uses `bestGrade` from `domain/workshop.js`).
  - `isPreliminary(record) → boolean` — `false` only when at least one axis is `'high'` **and** more than half of the measured axes are `'mid'` or higher; otherwise `true`. (Plan call: stricter than spec §7 "most axes mid", because a first assessment alone can reach mid on axes touched twice and the spec wants the first graph labelled preliminary.)
  - `gaps(record, field) → [{ axisId, current, aim, gap }]` — measured axes with `aim > current`, sorted by gap desc.
  - `recommend(record, field, courses = COURSES, workshops) → [{ axisId, items: [{ kind: 'course'|'workshop', id, title, why }] }]` — top 3 gaps; ≤ 2 courses with `from <= current < to`, plus workshops whose `axes` include the axis; `why` = `ปิดช่องว่าง <axis name>: <LEVELS[current]> → <LEVELS[aim]>`.
  - `quota(assessments, userId, now) → { fullLeft, axisLeft }` with limits `FULL_PER_MONTH = 3`, `AXIS_PER_MONTH = 5`, month = Bangkok calendar month of `at`.
- [ ] **Step 1: Write failing tests:**
  - `records are per field`: a `software` and a `design` assessment don't affect each other's record.
  - Workshop: best grade 65 → confidence `'high'`, level unchanged; 85 with level 1 and targetLevel 2 → level 2; 85 with level 3 → stays 3; grade 30 never lowers.
  - Two agreeing axis re-checks → `'high'`.
  - `unmeasured axis has null level and no gap`.
  - `gaps` order; `recommend` returns ≤ 3 axes, ≤ 2 courses each, `why` text exact.
  - `quota uses the Bangkok calendar month`: three full assessments in November → `fullLeft 0` at `2026-11-30T16:00:00Z`; at `2026-11-30T17:30:00Z` → `fullLeft 3`.
  - `isPreliminary` true for a fresh first assessment, false after workshop evidence lifts axes.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** in `src/domain/assessment.js`; tag the seed workshops.
- [ ] **Step 4: Run** the full suite → PASS (existing workshop/view tests must still pass).
- [ ] **Step 5: Commit** `feat: add skill records, gaps, recommendations and quota`.

---

### Task 4: Assessor interface (mock now, real later)

**Files:**
- Create: `src/domain/assessor.js`
- Modify: `src/config.js` (add `ASSESSOR_MODE = 'mock'`, `ASSESSOR_FUNCTION = 'assess-skills'`)
- Test: `test/assessor.test.js`

**Interfaces:**
- Produces: `createAssessor({ mode, fetchImpl?, baseUrl?, anonKey?, functionName? }) → { mode, assess(input) → Promise<AssessmentResult> }`.
  - `'mock'` → resolves `mockAssess(input)`.
  - `'real'` → POST `${baseUrl}/functions/v1/${functionName}` with JSON `{ fieldId, part1, part2, rubric }`; `rubric` is built from the field's axes (`[{ axisId, descriptors, ref }]`). Headers: `apikey` and `Authorization: Bearer <anonKey>`. The response is validated with `isAssessmentResult(x)` (shape, levels 0..4|null, evidence array); on non-OK or invalid shape, throws `Error('assessor_failed')`.
  - `isAssessmentResult(x) → boolean` (exported).
- [ ] **Step 1: Write failing tests:** mock mode equals `mockAssess`; real mode with a fake `fetchImpl` sends the URL, headers and body including `rubric`, and returns the validated result; an invalid response or HTTP 500 → rejects `assessor_failed`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: add swappable assessor (mock / Supabase function)`.

---

### Task 5: Store — draft flow, saved assessments, preferences

**Files:**
- Modify: `src/store.js`, `src/data/seed.js` (`SCHEMA_VERSION = 3`, add `assessments: []`, `drafts: {}`, `skillPrefs: {}`), `src/ui/format.js` (`ERROR_TEXT` additions)
- Test: `test/store.test.js` (append)

**Interfaces:**
- Consumes: Tasks 2–3.
- Produces:
  - `Draft = { stage: 'start'|'part1'|'pick'|'part2', targetFieldId|null, part1: [], fieldId|null, part2: [], current: problemId|null, kind: 'full'|'axis', axisId|null }`, kept in `state.drafts[userId]`.
  - Actions (all signed-in only):
    - `draftStart { targetFieldId|null, kind?, axisId? }` — fails with `quota_full` when the quota is used up.
    - `draftPart1 { itemId, choice }` — moves to `'pick'` after 8 answers when there is no target, otherwise to `'part2'` with `current` from `nextProblem`.
    - `draftPick { fieldId }` — goes to `'part2'`.
    - `draftPart2 { problemId, choice, reason }` — `problemId` must equal `current`, otherwise `stale`; sets the next `current`, or `null` when done.
    - `draftCancel` — removes the draft.
    - `saveAssessment { result }` — needs a finished draft (`current === null`, stage `'part2'`) and a result for the draft's field (`isAssessmentResult`); appends an `Assessment`, deletes the draft, and sets `skillPrefs[uid].targetFieldId` when it is empty.
    - `setTargetField { fieldId }` and `setHideGraph { hide }`.
  - `kind:'axis'` drafts skip Part 1 and pick 1–2 problems for that axis (from `problemsFor(fieldId)` with that axis, base then hard by the same rule).
  - New error codes, with Thai text in `ERROR_TEXT`: `quota_full` (`ใช้สิทธิ์ประเมินฟรีของเดือนนี้ครบแล้ว`), `no_draft`, `draft_not_finished`.
- [ ] **Step 1: Write failing tests:**
  - A full path with no target: start → 8 part1 answers → stage `'pick'` → pick `software` → 3 part2 answers (with the adaptive `current` values) → `saveAssessment` with `mockAssess` output → 1 assessment saved and the draft removed.
  - `draft survives reload and cancel spends no quota`: a new store on the same storage still has the draft; `draftCancel` → `quota().fullLeft` is still 3.
  - Answering a non-current problem → `stale`.
  - A fourth full assessment in the same month → `quota_full`.
  - `setHideGraph` persists.
  - Old saved state with version 2 → falls back to the seed.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** the full suite → PASS.
- [ ] **Step 5: Commit** `feat: store assessment drafts, results and skill preferences`.

---

### Task 6: Radar chart (inline SVG)

**Files:**
- Create: `src/ui/radar.js`
- Modify: `styles.css` (radar classes)
- Test: `test/radar.test.js`

**Interfaces:**
- Produces: `radarSvg({ axes: [{ label, current: 0..4|null, aim: 0..4|null }], size = 320, title }) → SafeHtml`.
  - Five concentric rings with level labels.
  - An Aim polygon (`class="radar-aim"`, sky blue fill) and a Current polygon (`class="radar-current"`, royal blue stroke, translucent fill).
  - A `current: null` axis plots at the centre with a dashed marker (`class="radar-unmeasured"`).
  - `role="img"` and `aria-label`; a visually hidden table lists every axis with its Current and Aim.
- [ ] **Step 1: Write failing tests:** six axes give six spokes and two `<polygon>`s; a null axis adds `radar-unmeasured` and the hidden table shows `ยังไม่ได้วัด`; labels are escaped (`<b>` → `&lt;b&gt;`); polygon point values are finite numbers.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (angle `-π/2 + i·2π/n`, radius `level/4 · r`). **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: add accessible SVG radar chart`.

---

### Task 7: Assessment flow pages

**Files:**
- Create: `src/ui/views/assessment.js`
- Modify: `src/app.js` (route `assessment`, finish step), `styles.css`
- Test: `test/views.test.js` (append)

**Interfaces:**
- Consumes: Tasks 1–6.
- Produces: `renderAssessment(state, now) → string`, a single route `#/assessment` that renders by `drafts[session].stage`:
  - **No draft:**
    - The hero `ประเมินทักษะใน 5 นาที` with the remaining quota (`เหลือ N ครั้งในเดือนนี้`).
    - Field choice: 12 buttons with `data-action="draftStart" data-target-field-id`, plus a `ยังไม่แน่ใจ ให้ AI แนะนำ` button (no target).
    - A note that results are preliminary and use sample content.
  - **`part1`:** the current item (index = `part1.length`), 2 option buttons `data-action="draftPart1"`, progress `ข้อ k/8`.
  - **`pick`:** the top 3 from `fieldFit` with reasons, buttons `data-action="draftPick"`.
  - **`part2`:**
    - The current problem: text, the `ร่าง ยังไม่ผ่านผู้เชี่ยวชาญ` chip, options as radio buttons, and a one-line reason input (`maxlength="200"`).
    - The form `data-action="draftPart2" data-problem-id`, progress `โจทย์ k/3`, and a cancel button.
  - **Finished part2 (`current === null`):** a `กำลังวิเคราะห์…` panel. `app.js` detects this state after render and runs `createAssessor({mode: ASSESSOR_MODE,...}).assess(input)` once, then dispatches `saveAssessment`, then navigates to `#/skills/<fieldId>`. On failure it shows a banner and offers a retry button `data-real="assess-retry"`.
- [ ] **Step 1: Write failing view tests:** no draft shows 12 field buttons, the AI-suggest button and the quota text; part1 shows `ข้อ 1/8`; pick shows 3 `data-action="draftPick"`; part2 shows the problem, `ร่าง ยังไม่ผ่านผู้เชี่ยวชาญ` and `maxlength="200"`; all start with a hero; option labels are escaped.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement the view and the app wiring** (the finish step is guarded by an in-flight flag so it runs once).
- [ ] **Step 4: Run** the suite → PASS. Then in the browser (`npm start`) as `u2`: complete the no-target path in under 5 minutes of clicking; no console errors; no sideways scroll at 360px.
- [ ] **Step 5: Commit** `feat: add 5-minute assessment flow`.

---

### Task 8: Skill results, profile/dashboard integration, docs, deploy

**Files:**
- Create: `src/ui/views/skills.js`
- Modify: `src/ui/views/profile.js`, `src/ui/views/dashboard.js`, `src/app.js` (routes `skills`, account-menu link `ทักษะของฉัน`), `styles.css`, `CLAUDE.md`, `README.md`
- Test: `test/views.test.js` (append)

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `skillGraphPanel(state, userId, fieldId, { forViewer }) → SafeHtml`:
    - The radar chart and the `ประเมินเบื้องต้น` badge when `isPreliminary`.
    - Per axis: name, `LEVELS`/`LEVEL_TH`, confidence chip, a `<details>` with the evidence quote(s), the descriptor text and a reference link with the framework name plus `ข้อมูลตัวอย่าง`.
    - The Aim source note.
  - `renderSkills(state, fieldId|null, now) → string` at `#/skills` and `#/skills/:fieldId`:
    - The graph panel, then the gaps and recommendations list (`kind` chip course/workshop, `provider`, `why`).
    - If there was no target, the `fieldFit` suggestions with `ตั้งเป็นเป้าหมาย` (`data-action="setTargetField"`).
    - A field switcher for assessed fields, plus `วัดเพิ่มเฉพาะแกนนี้` per measured axis (`data-action="draftStart" data-kind="axis" data-axis-id`).
    - A `ซ่อนกราฟจากนายจ้าง` toggle (`data-action="setHideGraph"`).
    - With no assessment yet: an empty state with a link to `#/assessment`.
  - Profile:
    - For a user profile, insert the `skillGraphPanel` of their target (or most recent) field above the portfolio.
    - Other viewers do not see it when `hideGraph` is set (the owner always does, with a note).
  - Dashboard (user): a tile `ทักษะของฉัน` linking to `#/skills`, or to `#/assessment` when there is no assessment yet.
- [ ] **Step 1: Write failing view tests:**
  - The skills page shows the radar, `ประเมินเบื้องต้น`, evidence, `ข้อมูลตัวอย่าง`, a DDaT/TPQI/O*NET link, and recommendations with the exact `why`.
  - An axis-recheck button exists.
  - The employer view of a profile includes the graph; with `hideGraph` it is absent for the employer and present (with a note) for the owner.
  - The empty state links to `#/assessment`.
  - The evidence quote `<img src=x onerror=alert(1)>` renders escaped.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** the views and wiring.
- [ ] **Step 4: Run** the suite → PASS. Then browser check:
  - Finish an assessment, see the graph, open the evidence.
  - Run an axis re-check.
  - Hide the graph and view the profile as `e1`.
  - No console errors; check 360px width.
- [ ] **Step 5: Update docs.** `CLAUDE.md` gets a "Skill assessment" section listing the files, the mock→real switch (`ASSESSOR_MODE`, the Edge Function contract = `isAssessmentResult`), the content rules (sample labels, `reviewed:false`, coverage invariant) and the quota. `README.md` gets one paragraph.
- [ ] **Step 6: Commit and deploy:**

```bash
cd .. # repo root
git add skillbridge-program && git commit -m "feat: skill graph results, profile and dashboard integration" -- skillbridge-program
git push
git push origin "$(git subtree split --prefix skillbridge-program)":refs/heads/gh-pages
```
