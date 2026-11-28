# SkillBridge: Shared Data on Supabase (Real Accounts Only) — Design

Status: draft for approval · 2026-11-28 · app: `skillbridge-program/`

## 1. Why

Users can't see each other: everything except accounts, profiles and guardian consent lives in each browser's
localStorage. The pilot needs real users (students, employers, the team) to see the same portfolios, skill graphs,
chats, jobs and reviews.

User decision: **real accounts only**. The demo personas (`*@demo.test`), persona picker, demo approval buttons and the
time-skip button are removed from the live site.

## 2. Goals / non-goals / anti-goals

Goals
- Every real user sees the same shared data, according to clear visibility rules.
- Every business rule that protects people is enforced **in the database**: the hire state machine, the 14-day auto-close, age
  and guardian gates, employer verification, blocks, review once per completed job, admin-only edits. Nobody can skip a
  rule by editing JavaScript in their browser.
- New chat messages and notifications appear without reloading (Supabase Realtime).
- Views stay as they are: the client builds the same state shape from Supabase, so the existing pure views and their
  tests keep working.

Non-goals (this project)
- The accounts and roles redesign (single "ผู้ใช้" role, ID check before job search, an employer menu for 20+), which is the next project.
- Real AI grading/assessment (the mock stays; see the integrity note in §6).
- LINE Messaging API notifications (they come after this, on top of the notifications table).
- File uploads (attachments stay links).

Anti-goals
- Birth dates, emails or guardian ID data visible to other users.
- Business rules that only exist in the browser.
- A broken landing page for signed-out visitors (it must still show workshops and the journey).

## 3. Visibility rules (Row Level Security)

| Data | Who can read | Who can write |
|---|---|---|
| Public profile: name, kind, verification badge, age group (15–17 / 18–19 / 20+), guardian OK, bio | every signed-in user | owner (bio, preferences), admin (verification) |
| Birth date, email, is_admin | owner, admin | — (set at onboarding / by the team) |
| Workshops, cohorts, courses | everyone, including signed-out visitors | admin |
| Submissions (portfolio: versions + grades) | every signed-in user | owner via RPC (deadline, 3-grade limit) |
| Skill assessments | every signed-in user unless the owner hides the graph (owner and admin always) | owner (insert) |
| Chats and messages | the two participants (+ admin through reports) | participants via RPC/insert while not blocked |
| Jobs | the two parties, admin | RPC only (`hire`, `job_action`) |
| Reviews | every signed-in user (credit is public) | party of a completed job, once (RPC); status changes by admin |
| Notifications | recipient | created by database functions only |
| Reports | reporter, admin | reporter (insert) |
| Blocks | blocker | blocker |
| Profile views (KPI), audits, problem reviews | admin | employer (views, via RPC), admin |

## 4. Architecture

- **Database:** migrations in `skillbridge-program/supabase/migrations/`. Writes that carry rules go through SECURITY DEFINER
  RPCs that re-check everything server-side. Examples: `hire`, `job_action`, `start_chat`, `send_message`, `submit_version`,
  `record_grade`, `save_assessment`, `add_review`, `dispute_review`, `report`, `block`, plus the admin RPCs.
  Auto-close runs lazily: every RPC and the `my_snapshot` read first move `submitted` jobs older than 14 days to `auto_closed`.
- **Client:**
  - A `remote` layer loads a **snapshot** for the signed-in user: public profiles, workshops, submissions, assessments, my jobs, my chats and messages, reviews, my notifications, courses, plus admin extras. It converts the snapshot into the existing state shape and calls the store's `hydrate(snapshot)`.
  - Each user action for a real session calls its RPC, then reloads the snapshot.
  - Realtime subscriptions (messages, notifications, my jobs) trigger a debounced reload.
- **Signed out:** the landing page reads workshops and courses anonymously. The hero shows sample artwork that doesn't depend on any particular person.
- **Content seeding:** the current workshops (3) and mock courses are inserted by migration, so the site isn't empty. Assessment content (fields, problems) stays in code.

## 5. Delivery order (each step ships and is usable)

1. Foundations: remote snapshot + hydrate, remove the demo personas, public profiles visible to everyone (profiles and the search page show real users).
2. Workshops, submissions and grades, skill assessments, so portfolios and skill graphs are shared.
3. Chats and messages with Realtime, plus blocks and reports.
4. Jobs (hire flow + auto-close), reviews, notifications.
5. Admin pages reading and writing the shared data (KPIs, courses, workshops, problem review, disputes, audits, views).

## 6. Integrity note (pilot)

Workshop grades and skill assessments are still computed by the mock in the browser and then written through RPCs that
check shape, limits and deadlines. A determined user could submit fake scores. That's acceptable for the pilot because
scores are labelled "ประเมินโดย AI (จำลอง)". Moving grading into an Edge Function (with the real AI) closes this later.

## 7. Calls I made (check these)

- Lazy auto-close instead of a scheduled job (no pg_cron dependency).
- Snapshot reload after each action (simple, fine at pilot scale) instead of fine-grained cache updates.
- Grades and assessments computed client-side (mock) and validated server-side; noted in §6.
- Guardian "notified on accept" stays a stored notification copy until the LINE Messaging API work.
- Tests keep using the in-code seed as a fixture; only the live site stops showing demo accounts.
