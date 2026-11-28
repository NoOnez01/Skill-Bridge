# SkillBridge: Skill Assessment, Skill Graph and Course Recommendations — Design

Status: draft for approval · 2026-11-28 · app: `skillbridge-program/` (read its `CLAUDE.md` first)

## 1. Intent

A new user often doesn't know (a) how good they really are, (b) what the job they want actually requires, or
(c) what to learn next. This feature answers all three in about five minutes, then keeps getting more accurate as
the user builds a portfolio.

The user's words: answers should be analysed by AI into skill levels shown as a radar chart of **Current** vs
**Aim** (like the reference image: axes such as Programming, Statistics, Databases, Projects, Web, Versioning;
levels Unaware → Aware → Working → Practitioner → Expert). It must be **as accurate as possible** and every
assessment must show **its references** (why this level, judged against which standard).

## 2. The user journey

1. **Start** (`#/assessment`). The user either picks a target career field (they already know what they want) or
   chooses "ยังไม่แน่ใจ" (let AI suggest).
2. **Part 1 – psychological questions** (~1.5 min): 8 tap-to-choose items measuring interests / work style
   (Holland RIASEC model). Used to suggest career fields. Always shown.
3. **Part 2 – problem questions** (~3 min): 3 adaptive work-scenario problems for the chosen (or top-suggested)
   field. Each problem = pick an approach from options + type a one-line reason. Each problem evidences 2–3 axes.
   The next problem is harder if the previous answer showed a higher level, easier otherwise.
4. **Results** (`#/skills`, ~30 s to read):
   - Radar chart: Current (from Part 2) vs Aim (what the field requires in today's market).
   - Each axis: level, **confidence** (ต่ำ / กลาง / สูง), the quoted answer used as **evidence**, and the
     **level descriptor + reference** it was judged against.
   - Labelled **"ประเมินเบื้องต้น"** until confidence rises.
   - If no target: top 2–3 suggested fields with reasons; the user chooses (AI never decides for them).
   - Gaps (Aim − Current) → recommended courses and existing workshops per gap axis.
5. **Getting more accurate over time**:
   - Workshop results become portfolio evidence for the axes the workshop covers and raise that axis's confidence.
   - "วัดเพิ่มเฉพาะแกนนี้": ~2 min, 1–2 extra problems for one axis.
   - The user can retake the whole assessment; history is kept so progress is visible.
6. **Employers** see the user's Current graph (with confidence and preliminary label) **and** the portfolio on the
   user's profile, and can open the evidence behind each level.

Total time budget: **5 minutes**. Anything that pushes the first assessment past 5 minutes is out.

## 3. Goals, non-goals, anti-goals

Goals
- First graph in ≤ 5 minutes, with few but informative questions.
- Every level is explainable: evidence quote + descriptor + reference.
- Aim reflects what the field requires now, with its source shown.
- Mock AI today, real AI later **without rewriting the feature** (same contract).
- Course recommendations from several course websites — mock catalog today, same shape as a future feed.

Non-goals (this project)
- Real AI calls, real course-site integration, real market-data collection.
- Account / role / ID-card changes (single "ผู้ใช้" role, ID approval before job search, employer side for verified
  20+) — that is a separate project, done after this one.
- Psychometric validation of the Part 1 items (needs a study; noted as a risk).

Anti-goals (would make it a failure even if it works)
- Presenting mock references, descriptors or market numbers as if they were real published data.
- AI (mock or real) assigning a level without quoting evidence from the user's own answer.
- A first assessment longer than 5 minutes.
- Showing a preliminary result to employers as if it were final.
- Collecting personal data beyond answers and results.

## 4. Content model

**Career fields (12 main fields)** — list referenced to the Thai occupational classification (TSCO, based on ILO
ISCO-08):
software & web · data & analytics · design & creative · digital marketing & communication ·
content, language & translation · business, accounting & finance · sales & customer service ·
tourism & hospitality · education & tutoring · health & care · engineering & technical trades · agriculture & food.

**Per field**: ~6 skill axes; for each axis an **Aim level** (0–4 = Unaware…Expert) with a source note, and **5 level
descriptors** ("can do …") each with a reference (framework name + section/URL).
- Reference frameworks to cite: UK Government DDaT Capability Framework (levels Awareness/Working/Practitioner/
  Expert), TPQI occupational standards (Thailand), O*NET skill levels by occupation (US DOL).
- **In this mock phase all descriptors, aims and market notes are sample data written by us**, clearly labelled
  "ข้อมูลตัวอย่าง อ้างอิงโครงสร้างจาก …". Links point only to the framework's public home page, never to a
  specific page/figure we haven't verified.

**Part 1 items**: 8 forced-choice items, each mapping options to RIASEC codes; each field has a RIASEC profile.

**Part 2 problem bank**: per field, 3 problems × 2 difficulty variants (base / harder) = 6 problems per field,
72 total. Each problem: scenario text, 3–4 options (each option tagged with the level it indicates per axis),
reason prompt, axes covered, and reason keywords/concepts per level (used by the mock assessor and as rubric hints
for the real one). Every problem is marked `reviewed: false` ("ร่าง ยังไม่ผ่านผู้เชี่ยวชาญ") until an expert
checks it; the UI does not hide this.

**Course catalog (mock)**: ~3–5 courses per field: title, provider (site name, e.g. a MOOC-style site), placeholder
URL, axes taught with the level range they move a learner through, duration, free/paid. Labelled mock.

## 5. The assessor contract (mock now, real later)

One interface, two implementations, chosen by a config flag:

```
assess(input) → result
input  = { fieldId, part1: [{itemId, choice}], part2: [{problemId, variant, choice, reason}], rubric }
result = {
  axes: [{ axisId, level: 0..4, confidence: 'low'|'mid'|'high',
           evidence: [{ problemId, quote }], descriptorRef }],
  riasec: { R,I,A,S,E,C },          // 0..1
  fieldFit: [{ fieldId, score, reason }],   // top 3
  nextProblem?: { problemId, variant }       // adaptive step during the session
}
```

- **MockAssessor** (pure, deterministic, unit-tested): level from the chosen option; reason keywords can move a
  level by at most one step; confidence from how many problems touched the axis and whether option and reason
  agree; evidence = the user's reason text; fieldFit from RIASEC distance (+ Part 2 closeness when available).
- **RealAssessor** (later): a Supabase Edge Function calling the Claude API with the same input and a JSON-schema
  output equal to `result`. The prompt contains the rubric (descriptors per level); the user's reason text is
  treated strictly as data (prompt-injection guard); must quote evidence or return low confidence; key stored as a
  Supabase secret only. Switching = change the flag; the UI and storage don't change.
- Accuracy safeguards for real use: fixed rubric, evidence required, follow-up when confidence is low, team
  spot-checks a random sample (spec §8), calibration study with people of known level before relying on results.

## 6. Recommendations

- Gap per axis = Aim − Current. Recommend for the 3 largest gaps: up to 2 catalog courses whose level range starts
  at or below Current and reaches toward Aim, plus any existing workshop covering that axis.
- Each recommendation says why ("ปิดช่องว่าง Web: Aware → Working").

## 7. Accuracy over time

Axis confidence rises with evidence: an assessment problem (low→mid), a focused re-check, a completed workshop on
that axis graded ≥ 60 (mid→high). Workshop evidence can confirm or adjust the level by one step. The "ประเมินเบื้องต้น"
label disappears when most axes reach mid confidence.

## 8. Constraints

- Lives in `skillbridge-program/`; follow its `CLAUDE.md` (pure domain modules + tests, views as pure renderers,
  Thai copy, escaping, design system 60-30-10 sky/royal blue/lime, no black/yellow, hero on every page, 360 px,
  no npm dependencies — the radar chart is inline SVG).
- Data stays in the app's local state for now (like workshops/jobs), shaped so it can move to a Supabase
  `assessments` table in phase 2. Employers can only see graphs stored in the same browser until then (same
  limitation as portfolios today).
- Available to every user aged 15+ without guardian approval (learning, not job-seeking).
- Free assessments: a limit per month (mirrors the free-grading limit) because real AI costs money per run.

## 9. Decided by the user

Quiz project first; radar chart Current vs Aim with 5 levels; accuracy + references matter most; Aim = what the
field needs in today's market; user picks a target if they have one, otherwise AI suggests; Part 1 psychological +
Part 2 problem-based; workshop scores become the portfolio after the assessment; employers see graph + portfolio;
all main career fields; few questions, problem-style, AI-analysed; 5 minutes max; preliminary first graph that
improves over time is fine; courses from many sites, mock for now; mock AI built to swap to real AI.

## 9a. Details settled after review (my calls)

1. **Order when there is no target:** Part 1 → show the top 3 fields with reasons → the user picks one → Part 2
   runs on the picked field. The 5-minute budget covers this whole path. Other fields can be measured later from
   the results page ("ลองวัดสายนี้", counts as a new assessment).
2. **Every axis gets measured in the first assessment:** the problem bank is built so that **every adaptive path of
   3 problems touches all of the field's axes at least once** (problems cover 2–3 axes each; a unit test enforces
   this per field). If an axis still lacks evidence (e.g. future content), it shows **"ยังไม่ได้วัด"** — drawn as a
   dashed point at the centre, excluded from gaps and recommendations, never given a level. A first assessment
   caps confidence at **mid**; only workshop evidence (or 2+ agreeing problems from re-checks) reaches **high**.
3. **Axes are per field** (no shared axes across fields; the same name in two fields is two axes). Each workshop
   is tagged in seed data with `fieldId` and the axes it covers plus a `targetLevel`. Rule, using the workshop's
   best grade: ≥ 60 → that axis's confidence becomes high; ≥ 80 and Current < targetLevel → Current +1 step.
   Workshops never lower a level.
4. **Storage:** each assessment is a snapshot (answers, result, field, time). Per field the app keeps a running
   per-axis record = latest assessment result + workshop/re-check evidence applied on top. A retake replaces the
   assessment part but keeps workshop evidence. History of snapshots is kept for the progress view.
   **Profile graph:** the user's target field (or most recent field if none), with a switcher for other assessed
   fields.
5. **Who sees the graph:** exactly where the portfolio is visible today (same gates, including 15–17 profiles,
   which already show portfolios). The user can switch "ซ่อนกราฟจากนายจ้าง" (default: shown). Preliminary label and
   confidence are always shown with it.
6. **Free limit:** 3 full assessments per calendar month (Bangkok time); axis re-checks 5 per month; adaptive steps
   inside an assessment don't count. The mock enforces it so the demo shows the real behaviour; the counter is
   shown on the start page.

## 10. Calls I made (check these)

- 12-field list, ~6 axes per field, the three reference frameworks.
- 8 Part 1 items; 3 adaptive Part 2 problems; option + one-line reason format.
- Mock content volume: 72 problems, 3–5 courses per field, all marked unreviewed / sample.
- Confidence rules and the workshop-evidence rule (§7); "largest 3 gaps, 2 courses each" (§6).
- Monthly free-assessment limit (number left to the builder, default 3).
- Results stored locally now, Supabase later; quiz open to 15+ without guardian approval.
