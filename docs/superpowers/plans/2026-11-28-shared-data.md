# SkillBridge: Shared Data on Supabase (Real Accounts Only) — Implementation Plan

> **For agentic workers:** Implement task-by-task in the 5 delivery parts below. Each part ships usable shared behavior and keeps `npm test` green.

**Goal:** Replace per-browser localStorage state and demo personas (`*@demo.test`) with shared Supabase tables, SECURITY DEFINER RPCs, Realtime updates, and a snapshot+hydrate client layer so real users see each other's profiles, portfolios, skill graphs, chats, jobs, reviews, and admin actions.

**Architecture:**
- **Database (`skillbridge-program/supabase/migrations/`):** Tables with strict Row Level Security (`profiles` never exposed with `birth_date` or `is_admin` to other users; private/gated writes go through `SECURITY DEFINER` RPCs with `set search_path = ''`). Lazy 14-day job auto-close runs inside a private helper called by `my_snapshot()` and job/chat RPCs.
- **Client (`skillbridge-program/src/`):**
  - `src/remote.js`: Loads `my_snapshot()` (and `public_landing()` when signed out), translates DB rows (`uuid` ↔ `sb:<uuid>`) into the existing store state shape, dispatches RPCs, and manages debounced Supabase Realtime subscriptions.
  - `src/store.js`: Adds `hydrate(snapshot)` (preserving local in-progress `drafts` so Realtime reloads never interrupt an ongoing skill assessment) and supports a clean non-demo initial state (`emptyState`) for the live site while keeping `seed` for tests.
  - `src/domain/age.js`: Supports `eligibility({ birthDate, ageGroup, guardianVerified }, today)` so public `age_group` works without leaking `birth_date`.
  - `src/ui/views/*` & `src/app.js`: Remove demo personas, persona picker, `#switch`, demo approval buttons, 14-day time skip, and `@demo.test` bypass from the live site. Views remain pure renderers.

**Tech Stack:** Vanilla ES modules (`skillbridge-program/`), `node --test`, Supabase Postgres + Auth + Realtime (`@supabase/supabase-js@2.49.4` via CDN).

**Spec:** `docs/superpowers/specs/2026-11-28-shared-data-design.md`

All relative paths below are inside `skillbridge-program/`. Test command: `npm test` (run from `skillbridge-program/`).

---

## Part 1: Foundations (Remote Snapshot + Hydrate, Real Accounts Only, Shared Public Profiles & Search)

**Outcome:** Real users sign in via LINE or email/password, see real users and employers in profiles and talent search, edit their own bio/about, and no longer see demo personas, persona pickers, demo approval buttons, or time-skip controls.

### Task 1.1: Database migration for shared public profiles
- Create `supabase/migrations/20261128150000_shared_profiles.sql`:
  - Add `bio text not null default '' check (char_length(bio) <= 300)` to `public.profiles`.
  - Add `private.age_tier(p_birth_date date)` using `private.bangkok_today()` and exact Y/M/D rules (`<15` `'blocked'`, `15..17` `'minor'`, `18..19` `'young'`, `20+` `'adult'`).
  - Keep `public.profiles` RLS strictly `own row` (so `birth_date` and `is_admin` are never readable by other authenticated users via PostgREST).
  - Add `public.update_bio(p_bio text)` RPC (`SECURITY DEFINER`) allowing an authenticated user to update their own `bio`.
  - Add `public.my_snapshot()` RPC (`SECURITY DEFINER`, `authenticated` only) returning JSON with `now`, `me` (with `birth_date`, `email`, `is_admin`, `age_group`), and `people` (public fields only: `id`, `kind`, `name`, `age_group`, `guardian_verified`, `employer_type`, `verification`, `bio`; `birth_date` and `is_admin` included only for `id = auth.uid()`).

### Task 1.2: Age tier support without `birthDate` & profile mapping
- Update `src/domain/age.js`: allow `eligibility` to accept `ageGroup` (`'blocked'|'minor'|'young'|'adult'`) when `birthDate` is omitted (so other users' profiles work without `birthDate`).
- Update `src/auth/profile.js`:
  - Map `bio` / `about` from `profile.bio` (fallback `'บัญชีจริง'` when empty).
  - Add `publicPersonFromRow(row)` for mapping public profile rows (`sb:<uuid>`, `ageGroup`, no `birthDate`).
- Update `src/domain/admin.js` `kpis`: use `ageGroup` fallback if `birthDate` is absent.

### Task 1.3: Remote snapshot layer & store `hydrate`
- Create `src/remote.js`:
  - `emptyState(now)` (no demo personas, keeps `COURSES` fallback until Part 5).
  - `snapshotToState(snapshot)` mapping DB JSON into the exact `store` state shape (`people` keyed by `sb:<uuid>`, `session: 'sb:' + snapshot.me.id`, preserving compatibility with all existing selectors/views).
  - `loadSnapshot()`, `updateBio(bio)` wrappers calling `supabase-auth.js` `rpc`.
- Update `src/store.js`:
  - Add `hydrate(nextState)` on the store instance: updates state while preserving `state.drafts` and running `settle` cleanly without writing demo seed to localStorage when in remote mode.
  - Add `persist` option (default `true` for tests/local, `false` in remote mode so shared data never relies on localStorage).

### Task 1.4: Remove demo UI from live site & fix signed-out landing page
- Update `src/ui/views/home.js`:
  - Make `heroVisual(state)` standalone sample artwork that does not depend on `state.people.u1` or `state.submissions.s1`.
  - Remove `(สมมติ)` demo employer list assumption when `people` is empty.
- Update `src/ui/views/auth.js`:
  - Remove `personaPicks` ("หรือเลือกบัญชีตัวอย่าง") and `@demo.test` hints/placeholders.
  - Add `name="password"`? Keep password inputs unnamed (`autocomplete`) so passwords still never touch store/form serialization; `app.js` reads `input[type=password]` directly for Supabase Auth.
  - Use `data-real="login"` and `data-real="signup"` (or route `loginEmail` / `signup` directly to Supabase Auth in `app.js`).
- Update `src/ui/views/sidebar.js`:
  - Remove `#switch` ("สลับบัญชีตัวอย่าง") dropdown; logout uses `data-real="signout"` / `data-action="logout"`.
- Update `src/ui/views/dashboard.js` and `src/ui/views/profile.js`:
  - Remove `approveEmployer` and `approveGuardian` demo buttons (real users use `guardianInviteButton()`; pending employers see the pending verification notice).
  - On `profile.js` when viewing own profile (`state.session === p.id`), add a form (`data-real="update-bio"`) to edit `bio`/`about`.
- Update `src/ui/views/chat.js` and `index.html`:
  - Remove `.demo-box` ("โหมดสาธิต: สลับเป็นอีกฝ่าย / ข้ามเวลา 14 วัน") from `chat.js`.
  - Update `index.html` footer to remove "ข้อมูลทั้งหมดเป็นข้อมูลจำลอง" and the "รีเซ็ตข้อมูลตัวอย่าง" button.
- Update `src/app.js`:
  - Remove `@demo.test` local fallback, `switch` handler, `reset` handler, and demo clock banner.
  - Initialize store with `emptyState` + `persist: false` when Supabase is configured; load `remote.loadSnapshot()` on sign-in and call `store.hydrate(...)`.
  - Keep `seed.js` and `store.js` pure handlers intact so unit/domain/store tests continue passing.

### Task 1.5: Update and add tests for Part 1
- Add `test/remote.test.js` testing `snapshotToState`, `emptyState`, `store.hydrate` (including preserving in-progress `drafts`), and `eligibility` with `ageGroup` (no `birthDate`).
- Update `test/views.test.js`, `test/sidebar.test.js`, `test/age.test.js` for the removed demo UI and bio form.
- Run `npm test` and confirm all tests pass.

---

## Part 2: Shared Workshops, Submissions, Grades & Skill Assessments

- **Migration (`20261128160000_workshops_skills.sql`):**
  - Tables: `workshops`, `workshop_cohorts`, `submissions` (with `versions jsonb`, `grades jsonb`), `skill_assessments`, `skill_prefs` (`target_field_id`, `hide_graph`).
  - Seed the 3 initial workshops + cohorts from `seed.js`.
  - RLS: `workshops` & `cohorts` readable by `anon, authenticated`; `submissions` readable by `authenticated`, writable via `submit_version` & `record_grade` RPCs (enforcing age eligibility, cohort deadline, append-only versions, max 3 grades, no re-grade of same version); `skill_assessments` readable by owner/admin or any `authenticated` user when `hide_graph = false`; `skill_prefs` readable by `authenticated`, writable by owner via `set_target_field` / `set_hide_graph`.
  - RPCs: `submit_version`, `record_grade`, `save_assessment` (validating monthly quota in Bangkok time, result shape, and evidence quotes), `set_target_field`, `set_hide_graph`.
  - Extend `my_snapshot()` and add `public_landing()` for signed-out workshops/stats.
- **Client:** Wire `submitVersion`, `requestGrade`, `saveAssessment`, `setTargetField`, `setHideGraph` in `app.js` + `remote.js` → call RPC then reload snapshot.

---

## Part 3: Shared Chats, Messages (Realtime), Blocks & Reports

- **Migration (`20261128170000_chats_safety.sql`):**
  - Tables: `chats` (unique `(employer_id, user_id)`), `messages`, `blocks` (unique `(blocker_id, blocked_id)`), `reports`.
  - RLS: `chats` & `messages` readable only by the two participants; `blocks` readable/writable by blocker; `reports` readable by reporter + admin.
  - RPCs: `start_chat` (checks employer verified, user 18+ & guardian OK, not blocked), `send_message` (checks participant, not blocked, non-empty), `block_user`, `report_user` (snapshots selected message IDs into `reports.messages` so admins only see reported messages).
  - Enable Supabase Realtime on `messages` (publication `supabase_realtime`).
  - Extend `my_snapshot()` to return caller's chats, messages, blocks, and reports (admin gets all reports, never full chat threads).
- **Client:** Wire `startChat`, `sendMessage`, `block`, `report` to RPCs; subscribe to Realtime `messages` in `remote.js` with debounced snapshot reload.

---

## Part 4: Shared Jobs (Hire State Machine + Lazy Auto-Close), Reviews & Notifications

- **Migration (`20261128180000_jobs_reviews_notifications.sql`):**
  - Tables: `jobs`, `reviews` (unique `(job_id, from_id)`), `notifications`.
  - Private helper `private.auto_close_stale_jobs()` called at the start of `my_snapshot()` and job/chat RPCs: transitions `submitted` jobs with `submitted_at <= now() - interval '14 days'` to `auto_closed`, appends history, and inserts notifications for both parties.
  - RPCs: `hire` (verified employer, 18+ eligible user, not blocked), `job_action` (enforces `from` stale check, role check, transition table, creates notifications + guardian copy when under-20 user accepts), `add_review` (completed job only, party only, once per job/party), `dispute_review` (party only), `read_notifications`.
  - Enable Supabase Realtime on `jobs` and `notifications`.
  - Extend `my_snapshot()` for jobs, reviews, and notifications (including `guardian:<uid>` copies for the user).
- **Client:** Wire `hire`, `jobAction`, `review`, `disputeReview`, `readNotifications` to RPCs; subscribe to Realtime `jobs` & `notifications`.

---

## Part 5: Admin Shared Data (KPIs, Courses, Workshops, Problem Review, Disputes, Audits, Views)

- **Migration (`20261128190000_admin_shared.sql`):**
  - Tables: `courses`, `problem_reviews`, `audits`, `profile_views`. Seed initial mock courses from `src/data/skills/courses.js`.
  - RPCs: `track_view` (employer viewing user profile), `admin_course_save`, `admin_course_delete`, `admin_workshop_save`, `admin_workshop_close`, `admin_problem_review`, `admin_resolve_job`, `admin_resolve_review`, `admin_audit` (all gated by `private.is_admin()`).
  - Extend `my_snapshot()` to return `courses`, `problemReviews`, and (when `is_admin`) `audits`, `views`, and all `jobs` needed for KPIs + safety tab.
- **Client:** Wire all admin actions and `trackView` in `app.js` + `remote.js`, and unify `admin.js` `"ผู้ใช้"` / `"บัญชีจริง"` tabs on shared data.
