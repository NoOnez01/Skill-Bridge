# SkillBridge prototype — guide for Claude Code

A clickable prototype for user interviews: workshops with mock AI grading, portfolios, a transparent
credit score, verified-only talent search, and a mock chat with a two-sided hire confirmation flow.
Everything is mocked (no real ID checks, e-KYC, AI, encryption, payments or passwords) and the UI says so.
UI copy is Thai.

## Commands

- `npm test` — all unit/view tests (`node --test`, Node 18+; developed on Node 22). Must stay green.
- `npm start` — static dev server at http://localhost:5173 (`scripts/serve.js`, no dependencies).
- Optional browser check: `python test/e2e/e2e.py` with the dev server running (needs Playwright; see the file header).
- Deploy (GitHub Pages, branch `gh-pages`): from the repo root,
  `git push origin "$(git subtree split --prefix skillbridge-program)":refs/heads/gh-pages`. **Bump the `?v=` tag on
  `styles.css` and `src/app.js` in `index.html` first** — Pages caches files for 10 minutes, and without a new tag
  browsers mix the new page with the old stylesheet.
- There is **no build step and no npm dependency**. Don't add frameworks, bundlers or packages. The one runtime
  exception is supabase-js, imported from the jsDelivr CDN at a pinned version (`src/config.js`) only when real
  sign-in is used.

## Real accounts (Supabase Auth)

- Project ref `xcxvcuqhwmqbhpmpjqku` (folder is linked: `supabase/`). Schema lives in `supabase/migrations/`;
  apply with `supabase db push`. `profiles` has RLS (own row only) and a trigger that stops owners from setting
  `verification` / `guardian_verified` / `kind` — the team sets those in the dashboard.
- Sign-in: LINE via custom provider `custom:line` (manual OAuth2 config, LINE Login channel, email optional,
  `bot_prompt=aggressive` to offer the linked Official Account), or email + password. Emails ending in
  `@demo.test` and the persona buttons stay on the mock accounts.
- `src/auth/profile.js` is pure and tested (profile row ↔ app person, onboarding validation);
  `src/auth/supabase-auth.js` holds every network call; `app.js` runs the flows. A real account becomes a person
  with id `sb:<uuid>` through the `externalLogin` store action. Passwords go straight from the field to Supabase.
- `src/config.js` holds only the public URL and anon key. Never put the service_role key or LINE secrets in the repo.
- Web security: index.html has a CSP meta (`script-src 'self'`, connect only to the Supabase project). The Supabase SDK is vendored in `src/vendor/` (npm package dist/umd), not loaded from a CDN. A new external host (script, font, API) must be added to the CSP or it is blocked; `test/web-security.test.js` checks this. app.js refuses to run inside a frame (Pages cannot send frame-ancestors).
- Workshops, jobs, chats and reviews are still stored per browser (localStorage); moving them to Supabase is phase 2.

## Guardian consent (real accounts aged 15–19)

- Child: first login → profile → `#/guardian-invite` calls `create_guardian_invite()` (single-use token, 7 days)
  and shows the link + "ส่งทาง LINE" share. Guardian: opens `#/guardian?t=…` on a phone, no account; the form calls
  `accept_guardian_invite(...)`, which sets `profiles.guardian_verified = true` immediately (team can revoke).
- Check level "basic": Thai ID checksum + guardian 20+. It does not prove the card belongs to the signer — a real
  e-KYC provider is phase 2. Stored: name, relationship, birth date, consent version, signed name, a peppered
  SHA-256 of the ID number (pepper in `private.settings`, not exposed) and its last 4 digits. Never the full number or a card image.
- The verification trigger trusts `current_user` (anon/authenticated are blocked); SECURITY DEFINER functions may set the fields.
- Consent text/version: `src/auth/guardian.js` (`CONSENT_VERSION`). Change the version whenever the text changes.
  Spec §8 flags that this consent may not be legally sufficient — have a lawyer review the text before real use.

## Architecture

```
index.html, styles.css          shell + all styles (single stylesheet, design tokens at the top)
src/domain/*.js                 pure business rules, no DOM: age, hire, credit, workshop, search
src/data/seed.js                demo personas, workshops, jobs, reviews, chats (fictional names only)
src/selectors.js                read-only helpers shared by store and views (actorId, eligibilityOf, isBlocked…)
src/store.js                    state + gated actions + auto-close tick + localStorage persistence
src/ui/html.js                  escapeHtml, html`` (returns SafeHtml; nested html`` is not re-escaped), raw()
src/ui/router.js                parseRoute('#/a/b?x=1') → { path, query }
src/ui/click-guard.js           ignores action clicks for 500ms after a successful action (double-click guard)
src/ui/format.js                Thai date formatting, badges, avatar, Thai error messages (ERROR_TEXT)
src/ui/views/*.js               pure renderers: (state, …) → HTML string. Testable in Node.
src/app.js                      hash router, auth gating, account menu, one delegated event listener → store.dispatch
test/*.test.js                  node:test suites (domain, store, views)
docs/plan.md                    the original implementation plan (the code has moved on — see "Changes since the plan")
```

Data flow: a click/submit on an element with `data-action` → `CLICK[...]` / `SUBMIT[...]` in `app.js` →
`run({type, ...})` → `store.dispatch` → handler mutates a cloned draft → `tick` auto-close → persist → subscribers re-render.
A **failed** action only updates the banner (the page is not re-rendered, so typed form input survives).

## Rules that must not break (each has tests)

- **Escaping:** every interpolation in `html``` is escaped unless it is itself `html``` output. Helpers inside a view
  return `html``` (SafeHtml) so they nest; only the exported `renderX` functions return `String(...)`. If you ever nest
  a `renderX` string, wrap it with `raw()`. Never use `raw()` on user text.
- **Double-click / stale clicks:** hire buttons carry `data-from` (the status they were rendered for) and the time skip
  carries `data-from-offset`; the store answers `stale` if the state moved on. `app.js` also ignores action clicks for
  500ms after a success, because the synchronous re-render puts the next step's button under the second click.
- **Dates:** "today" for age tiers is the Asia/Bangkok calendar date (`localDate` in `domain/age.js`). Seed dates,
  ages and cohort deadlines are all counted from the clock, so the demo stays valid whenever it runs; late
  submissions get `deadline_passed`.
- **Age tiers** (`domain/age.js`, compare Y/M/D parts, not milliseconds): <15 blocked · 15–17 workshops + portfolio
  only, guardian required, no jobs/chat · 18–19 everything, guardian required · 20+ everything. Guardian pending → all `can*` false.
  Birthdays and 29 Feb are edge-tested.
- **Hire state machine** (`domain/hire.js`, table-driven; `nextActions` filters the same table):
  offered → accepted|declined → submitted → closed → completed; submitted auto-closes after 14 days → `auto_closed`
  (label `ส่งงานแล้ว นายจ้างไม่ยืนยัน`) → either party can dispute. Role check before transition check.
- **Credit** (`domain/credit.js`): unique reviewers, not jobs; verified reviewer weight 1, unverified 0.5;
  auto-closed jobs count 0 against the employer; explanation lines are shown to everyone; no reviews → `ผู้ใช้ใหม่`, never a 0.
- **Privacy:** store only birth date + verification result. No card image, no ID number, no password — ever (a test scans the seed).
- **Gating:** employers can't chat/hire until verified; guardian notified when an under-20 user accepts a job;
  signed-out users can only run `login`, `loginEmail`, `logout`, `signup`, `setRole`, `advanceDays`.
- **Talent search** is shown only to verified accounts (users with identity + age/guardian OK; employers whose
  documents passed). Others see a locked panel with the reason.
- **Storage:** key `skillbridge-proto-v1`; corrupt/blocked/missing storage falls back to seed without crashing.

## Routes

`#/home` landing (signed out) · `#/login` · `#/signup` · `#/dashboard` main page after sign-in
(shortcuts → talent search → workshops) · `#/search` (alias of dashboard, scrolls to search) · `#/workshops`,
`#/workshops/:id` · `#/profile/:id` · `#/chats`, `#/chat/:id` · `#/notifications`.
Signed out, protected routes redirect to `#/login` and return afterwards.

## Demo accounts (any password)

Users: `mintra@demo.test` (22) · `phum@demo.test` (18, guardian OK) · `namfon@demo.test` (16) · `tonkla@demo.test`
(17, guardian pending) · `thana@demo.test` (25). Employers: `fahsai@demo.test` (juristic, sponsors a cohort) ·
`wipa@demo.test` (individual; has an auto-closed job) · `chaodee@demo.test` (pending documents).
The account menu can switch accounts; chat has a "switch to the other party (demo)" button; profiles and the
locked search panel have demo buttons to approve a guardian / employer documents. Footer link resets the sample data.

## Design system (keep it consistent)

- **Colour 60-30-10:** white/light slate surfaces 60% · sky and royal blue 30% · lime `--accent: #d4f85b` 10%
  (CTA buttons, icons, the "current step" marker, standout numbers on royal-blue boxes only).
- **No black and no yellow anywhere.** Strong boxes use `--navy: #1e40af` (royal blue); body text `--ink: #13294b`.
  Text on lime uses `--accent-ink` (dark blue). Lime text on light backgrounds is unreadable — use `--blue` there.
- **Hero:** framed sky gradient with soft, low clouds; the floating header (logo left, account right, no nav bar)
  sits on it. Every page must start with a `<header class="hero">` or the header has nothing behind it.
- **Type:** Kanit (headings, labels, buttons) + Noto Sans Thai (body) — both loopless Thai. No letter-spacing on Thai.
- **Hover:** only inside `@media (hover: hover) and (pointer: fine)`; lift 2–4px + soft blue shadow; arrows nudge;
  keyboard focus gets the same lift; `prefers-reduced-motion` removes movement.
- Mobile-first; nothing may scroll sideways at 360px.

## Changes since docs/plan.md

The user asked for these after the plan was written; don't revert them:
- The `ผู้ใช้ / นายจ้าง` role toggle was **removed**; the signed-in account decides the role.
- Mock sign-in / sign-up pages, a landing page and a signed-in dashboard were added; the header nav bar was removed.
- Talent search lives on the dashboard and is verified-only.
- A notifications page, reset link, profile report button and demo-only approval buttons were added.

## Working conventions

- Add or update a test for every rule or view change; run `npm test` before finishing.
- Keep views pure (no DOM access, no `Date.now()` — views receive `now` from `store.now()`, which includes the demo
  time skip). Put new business rules in `src/domain/`.
- New store actions: add the handler in `HANDLERS`, return `fail('code')` for gate failures, add the Thai message to
  `ERROR_TEXT`, and decide whether it belongs in `PUBLIC` (allowed while signed out).
- Saved state carries `version: SCHEMA_VERSION` (seed.js). Bump it when the state shape changes; older saves fall back to seed.
- Keep user-facing copy in Thai and mark anything mocked as mocked.

## Skill assessment (quiz → skill graph → courses)

Design: `../docs/superpowers/specs/2026-11-28-skill-assessment-design.md` · plan: `../docs/superpowers/plans/2026-11-28-skill-assessment.md`.

- Content (`src/data/skills/`): 12 career fields × 6 axes (`fields.js`, levels 0–4 Unaware→Expert with descriptors,
  aims and framework refs), 8 RIASEC items (`part1.js`), 72 problems = 3 slots × base/hard per field (`problems.js`),
  mock courses from fictional sites (`courses.js`). **All of it is sample data**: problems are `reviewed: false`, the UI
  says `ข้อมูลตัวอย่าง` / `ร่าง ยังไม่ผ่านผู้เชี่ยวชาญ`, links go to framework home pages only. Invariant (tested): both
  variants of a slot cover the same axes and the 3 slots cover all 6 axes, so every adaptive path measures every axis.
- Rules (`src/domain/assessment.js`, pure): `riasecScores`, `fieldFit`, `nextProblem` (hard variant after a Working+
  answer), `mockAssess`, `axisRecord` (latest full → later axis re-checks → workshop evidence; never lowers),
  `isPreliminary`, `gaps`, `recommend`, `quota` (3 full + 5 axis re-checks per Bangkok calendar month).
- Assessor (`src/domain/assessor.js`): `createAssessor({ mode })`. `ASSESSOR_MODE = 'mock'` in `config.js`; `'real'`
  POSTs `{ fieldId, part1, part2, rubric }` to the Supabase Edge Function `assess-skills` and requires a response that
  passes `isAssessmentResult` (same shape as `mockAssess`). A real function must quote evidence or return low confidence,
  treat the reason text as data (prompt injection), and keep its AI key as a Supabase secret.
- State: `drafts[userId]` (in-progress quiz, survives reload), `assessments[]` (snapshots), `skillPrefs[userId]`
  (`targetFieldId`, `hideGraph`).
- Views: `#/assessment` (`views/assessment.js`), `#/skills[/fieldId]` (`views/skills.js`), radar `ui/radar.js` (inline SVG).
  The profile shows the graph wherever the portfolio is visible unless the owner hid it; viewers switch fields with
  `#/profile/:id?field=…`.

## Sidebar, attached work, admin

- After sign-in the left sidebar (`views/sidebar.js`) replaces the account menu: docked at 1024 px and up, a drawer with
  a menu button below. `syncLayoutVars` subtracts the sidebar from `--vw` so full-bleed heroes still fit.
- Assessment stages: part1 → (pick) → part2 → `attach` (optional past-work links, max 3, http(s) only, skills tagged) →
  `draftFinish` → `ready` → analysis. Attached work is evidence (confidence low to mid), never a level change. Axis
  re-checks skip `attach`.
- Admin (`#/admin`, `views/admin.js`, `domain/admin.js`): overview (spec §7 KPIs; employer profile views counted by
  `trackView`), users, courses (`state.courses`, used by recommendations), workshops (rubric lines `label|weight|kw,kw`,
  total 100), problem review (`state.problemReviews`, shown on the quiz), safety (reports, disputes), AI spot checks
  (`state.audits`). Store actions whose type starts with `admin` are refused unless `isAdmin(person)`.
- Demo admin `admin@demo.test` (kind `admin`) manages local data only. Real admins: set `profiles.is_admin = true` in the
  Supabase dashboard; the "บัญชีจริง" tab lists real profiles (`admin_list_profiles`) and approves employers and
  guardians (`admin_set_profile`). The trigger stops anyone setting `is_admin` through the API.
- Schema version 4.

## Growth features (Feature.md: discovery, talent matching, nudges, certificates)

Design: `../docs/superpowers/specs/2026-11-29-growth-features-design.md` · migration `supabase/migrations/20261129120000_growth_features.sql`.

- **Career discovery quiz was removed** (29 Nov 2569, user request: "only skill"). No `#/discover`, no quiz files,
  no "รู้จักตัวเอง" badge. Skill assessment (`#/assessment`) is the only quiz.
- **Avatar**: the user picks one of 6 characters (`AVATAR_PRESETS` in `domain/avatar.js`) or uploads a photo in
  `#/settings` (panel "รูปโปรไฟล์", action `chooseAvatar`). Picking a character drops the uploaded photo. Stored as a
  `state.discoveries` row `{ userId, avatar }` — DB table `discovery_profiles`, written only by RPC `set_avatar`
  (null removes). `ui/avatar-svg.js` `avatarOf(state, person, size)`: photo → character → initial circle. Use it
  instead of `avatar()` wherever a person is shown.
- **Search by meaning** (`domain/semantic.js`): TF-IDF over Thai char n-grams + English words + concept tags
  (`CONCEPTS` synonym groups), cosine. Mock for embeddings/pgvector; same in/out. Dashboard search `?need=…`.
- **Work-based skill profile** (`domain/competency.js`): best rubric score of finished workshops → level per axis.
- **Personal clock** (`domain/timer.js`): `starts[]`; limit `workshop.timeLimitDays` (default 7) capped by the cohort
  deadline; `time_up` refuses new versions (store + `submit_version` RPC). The first version starts the clock.
- **Gamification** (`domain/gamify.js`): XP/level/streak/badges derived from activity — nothing extra stored.
  Mascot ปุยฟ้า (`views/growth.js`) mood: worried (<2 days left) › cheer (active today) › miss (3+ idle days) › calm.
  `atRiskUsers` feeds the admin tab "ผู้เรียนเสี่ยงหลุด". Browser notifications once a day if allowed; LINE push later.
- **Certificates** (`domain/certificate.js`): finished workshop + best score ≥ 60. Hash =
  `sha256(code|holder|workshop|score|issuedOn|sha256(certified version text))`, computed by `issue_certificate()` in
  SQL and re-checked in the browser with `domain/sha256.js`. Public page `#/verify/:code` (signed out OK, printable,
  QR from `ui/qr.js` — own encoder, byte mode, level M, v1–10, verified with OpenCV). Revoked → `cert_revoked`.
- **Media**: Storage bucket `portfolio` (public read, insert only into `<auth uid>/…`, no update/delete, no HTML/SVG),
  ≤5 files × 50MB per version, metadata on `version.files` (`domain/media.js`). Upload happens in `app.js`
  (`uploadPicked`) before `submit_version`.
- Snapshot: `growth_snapshot()` is loaded next to `my_snapshot()`; if it fails (migration not pushed) the lists are empty.
- Schema version 5 (`discoveries`, `starts`, `certificates`).

## Courses, submission rules, one account type, theme v2 (29 Nov 2569 — user requests, don't revert)

Migration `supabase/migrations/20261129130000_courses_rules_roles.sql`.

- **One account type.** Sign-up and first-login onboarding create `kind: 'user'` only (`onboardingRow`, store `signup`,
  DB trigger `profiles_zz_protect_identity`). Users aged 20+ (`canEmploy` in `selectors.js`, `private.can_employ` in SQL)
  get the sidebar group **นายจ้าง**: `#/search` (talent search + search by meaning) and `#/chats?as=employer`. They can
  chat, hire and are counted in profile-view KPIs. Legacy `employer` rows still work. The trigger also freezes
  `birth_date` after sign-up — otherwise an owner could edit it and unlock hiring. Error `not_adult` for under-20s.
- **Courses host workshops.** `course.mode` is `online` or `onsite` (+ `location`, `schedule`); every workshop has a
  `courseId`. `#/courses` (only courses with workshops; `?all=1` full catalogue; `?mode=`), `#/courses/:id`;
  `#/workshops` (no id) shows the course list. Admin: course form has mode/location/schedule; the workshop form must
  pick a course (`need_course`).
- **Submission rules** (`domain/course.js`): `workshop.submitRules = { text, link, files: required|optional|off,
  fileKinds: image|video|pdf|code|zip, prompt }`. `checkSubmission` runs in the store, in `app.js` before upload, and in
  `submit_version` (SQL twin `private.normalize_rules` / `private.file_kind`). Versions may carry `link`; the mock grader
  reads text + link + file names (`gradableText`).
- **Theme v2** (bottom of `styles.css`, "THEME v2"): follows `../skillbridgedemo.html` — sky-gradient page, frosted white
  panels, blue→indigo gradient buttons and headings, IBM Plex Sans Thai, logo `logo.jpg` (+ `favicon.jpg`). This
  replaces the older "Design system" rules above (lime accent, Kanit, sky hero band). Heroes are white panels now.
- Removed as not useful: employer sign-up path, "ฉันเป็นนายจ้าง" CTA, home track tiles (duplicated the workshop tabs),
  sidebar "ประเมินทักษะ" (the skills page starts assessments), dashboard notification tiles, talent search on the
  user dashboard (moved to the employer menu).

## Sign-in options and the 20+ age check (29 Nov 2569)

Migration `supabase/migrations/20261129140000_age_check.sql`.

- Login/sign-up pages offer LINE, **Google** (`signInWithGoogle`, provider `google`) and email. Phone/SMS sign-in was
  **removed** at the user's request (29 Nov) — don't add it back. Every new sign-in without a profile goes to
  onboarding (name + birth date). Google must be enabled in Supabase Auth.
- **Guardian (15–19):** unchanged — 13-digit Thai ID checksum + the guardian's birth date must be 20+ (an ID number
  doesn't encode age, so the birth date is still needed). Stored as peppered hash + last 4.
- **20+ age check:** `eligibility()` returns `needsAgeCheck` for adults without `ageVerified`; they keep workshops and
  the portfolio but can't take work, chat or hire until `#/verify-age` (`verifyAge` / `verify_my_age(p_id_number)`).
  The DB keeps a unique peppered hash in `private.identity_checks` (one ID → one account, `id_used`) and sets
  `profiles.age_verified` (owners can't set it; trigger uses `current_user`). `growth_snapshot().ageVerified` lists
  verified users. Errors: `age_unverified`, `not_needed_age`, `id_used`. Basic check only — e-KYC is phase 2.

## Chat, PDPA, mock payment (29 Nov 2569)

Migration `supabase/migrations/20261129150000_chat_pdpa_payment.sql`.

- **Chat**: anyone allowed to chat can open a chat with someone who can hire; the hiring side is stored as
  `employerId` (store `startChat`, SQL `start_chat`). `app.js` keeps typed text/focus across realtime re-renders
  (`keepFields`/`restoreFields`) and scrolls to the newest message. Messages live in the DB (notice text updated).
- **PDPA** (`domain/pdpa.js`, `views/privacy.js`): public notice `#/privacy` (footer link); consent checkbox at sign-up
  and onboarding (`onboardingRow` requires `pdpa`, row carries `pdpa_version`); signed-in people without the current
  `PDPA_VERSION` are sent to `#/consent` (`accept_pdpa`). Profile "ข้อมูลของฉัน" sends rights requests
  (`request_data`: export/correct/delete/withdraw); admin tab "คำขอข้อมูล (PDPA)". Text is a sample — lawyer review.
- **Mock payment** (`domain/payment.js`): `hire` takes `amount` (THB); only **after the worker submits the work**
  (`PAYABLE`: submitted/closed/completed/auto_closed — user request, migration `20261129170000_pay_after_submit.sql`)
  the employer pays into escrow with a mock QR (`pay_job`, payment `{status:'held', ref}`); released when the job completes or auto-closes,
  frozen while disputed. No real money and the QR isn't a real PromptPay payload.
- **Rollout safety**: if `growth_snapshot()` is missing (migrations not pushed), `remote.js` turns the new gates off
  (age check, PDPA) instead of locking people out, `linkCourses` attaches course-less workshops to a course, and RPC
  calls send new arguments only when used.
- Schema version 6 (`dataRequests`; people `pdpaVersion`, `ageVerified`; jobs `amount`, `payment`).

## Gmail notifications (29 Nov 2569)

- Every insert into `notifications` for an account (not `guardian:` copies) fires `private.email_notification()` →
  pg_net POST `{id}` to the `notify-email` Edge Function with header `x-notify-secret`. URL and secret come from
  Vault (`notify_email_url`, `notify_email_secret`); missing → no-op. Errors never block the original action.
- The function sends through Gmail SMTP port 465 (Edge blocks 25/587) with secrets `GMAIL_USER`, `GMAIL_APP_PASSWORD`,
  `NOTIFY_EMAIL_SECRET`. `verify_jwt = false` in config.toml because the shared secret is the auth.
- Pure helpers (`isEmail`, `emailTarget`, `buildEmail`, `linkFor`) live in `supabase/functions/_shared/email.js` and are
  imported by the app too. Links in emails are restricted to `#/` routes; body is HTML-escaped; subject has no newlines.
- People opt out / set another address with `set_email_notify` (settings panel "การแจ้งเตือนทาง Gmail"); the
  `profiles_zz_protect_notify` trigger blocks direct updates. Default: on, sign-in email.

## Account settings page (29 Nov 2569)

- `#/settings` (`views/settings.js`, sidebar link "ตั้งค่าบัญชี" above sign-out): display name (`updateName` — store
  handler; real accounts update `profiles.name` directly under the own-row RLS policy), sign-in email, frozen birth
  date, identity status (20+ → `#/verify-age`, 15–19 → `#/guardian-invite`), browser notifications, Gmail panel,
  PDPA "ข้อมูลของฉัน" and sign-out. The own profile shows a link here instead of those panels.

## Review forms (29 Nov 2569 — user request)

- `domain/review.js`: the employer reviews the worker with the **worker** form (quality, onTime, communication, rehire);
  the worker reviews the employer with the **employer** form (clearBrief, paidOnTime, respectful, workAgain). Both may
  write a comment (≤500 chars, whitespace collapsed, escaped on display). Stored as `answers = { role, …, comment? }`;
  reviews without `role` use the original three spec §4 questions (`LEGACY_QUESTIONS`).
- Credit uses `yesFraction(answers)` over that review's own questions; `breakdown` is a list of groups per form
  (`breakdownOf`) shown separately on the profile. SQL `add_review(uuid, jsonb)` (migration
  `20261129180000_review_forms.sql`) builds the same shape; the client falls back to the old 3-boolean RPC if missing.
- Schema version 7.

## Link Google from settings, profile cover + back cover (29 Nov 2569 — user request)

- Settings "วิธีเข้าสู่ระบบ" lists identities (`myIdentities` → `auth.getUserIdentities`); accounts without Google get
  "เชื่อมบัญชี Google" (`linkGoogle` → `auth.linkIdentity`). Needs **Allow manual linking** in Supabase Auth. The Gmail
  function falls back to a linked identity's email when `auth.users.email` is empty (LINE accounts).
- User's meaning (don't swap back): **รูปหน้าปก = profile picture** (`avatar`, 400×400, shown by `avatarOf` everywhere,
  before the discovery character) and **ปกหลัง = portfolio cover banner** (`cover`, 1500×500, top of `#/profile/:id`).
  The page-background image from the first version was removed (`background_path` left unused in the DB).
  `domain/profile-images.js`: the browser centre-crops to JPEG (drops EXIF/GPS), uploads to public bucket
  `profile-images` under `<uid>/`, then `set_profile_image(kind, path)` checks it is the caller's own uploaded object.
  `growth_snapshot().images` → `person.avatarUrl/coverUrl`. Views render only `isImageUrl` URLs. Migrations
  `20261129190000_profile_images.sql`, `20261129200000_profile_avatar.sql`.

## Assessment skip + CSS readability pass (29 Nov 2569)

- `draftSkip` (store): skip the current interest item or problem → answer with `choice: null, skipped: true`; it adds
  nothing to RIASEC or any axis (unmeasured axes stay `level: null`). At least one problem must be answered
  (`need_answer`), so the last problem can't be skipped if all others were.
- Bottom of `styles.css` ("Readability + motion fixes"): the old hover block (above THEME v2) has higher specificity and
  leaked old colours — hero ghost hover turned white-on-white, primary hover went flat with a lime shadow. Overrides
  there use the same selectors. White text must reach 4.5:1 on every stop of a gradient (warn/AI buttons, counts).
  Thai text: no letter-spacing/uppercase, min 13px (12px only for counters). Don't add entrance animations to panels —
  realtime refreshes re-render the page and they'd flicker. Visual check page: `test/e2e/out/preview.html?page=…`
  (git-ignored; renders views with seed data at `npm start`).

## Skill analysis, showcase, discover fix (29 Nov 2569 — user requests)

- Under the radar: `domain/skill-analysis.js` `analyzeSkills(rec, field)` → summary (overall level, reached/total,
  strengths, focus) and per skill: level, meaning (descriptor), gap to aim (`STATUS_TH`), next-level descriptor, 5-step
  meter; evidence lives in a `<details>`. The "ใครเห็นกราฟนี้" panel was removed and the graph is always shown
  (`hideGraph` is ignored; `setHideGraph` remains only for old data).
- Portfolio "ผลงานที่อยากโชว์" (`domain/showcase.js`, profile `showcasePanel`): owner adds title/description/link/picture
  (≤12, picture resized to 1200×750 JPEG into bucket `portfolio` as `<uid>/showcase-*.jpg`), deletes own items; signed-in
  visitors see them. SQL `add_showcase` / `remove_showcase`, table `showcase_items`, `growth_snapshot().showcase`
  (migration `20261129210000_showcase.sql`). Schema version 8 (`showcase` list).
- `#/discover` quiz: the question legend used to sit on the panel border over the sky; it is floated inside the panel now.

## AI grading (Claude or another model), course pictures, admin form (29 Nov 2569 — user requests)

- `ASSESSOR_MODE = 'auto'` (`src/config.js`): signed-in real accounts are graded by the Edge Function `assess-skills`
  with their own access token; demo accounts, a missing function or any error fall back to the mock. Results carry
  `engine` (shown as "ตรวจโดย Claude (…)" / "AI จำลอง") and an optional Thai `note` per axis.
- `supabase/functions/assess-skills`: signed-in only, ≤10 gradings per user per 30 days (counts `skill_assessments`).
  `AI_PROVIDER=anthropic` (default; `npm:@anthropic-ai/sdk`, `claude-opus-5-5` unless `ANTHROPIC_MODEL`, effort medium,
  structured output via `output_config.format` json_schema, server-side `fallbacks: "default"`) or `openai` (any
  OpenAI-compatible endpoint: `OPENAI_BASE_URL`, `OPENAI_MODEL`, `OPENAI_API_KEY`). Pure prompt/schema/mapping in
  `supabase/functions/_shared/grading.js` (tested). The model grades axes only; RIASEC/field fit stay in the app.
  Candidate text is fenced as data (`<<<…>>>`) and the system prompt says to ignore instructions inside it.
- Courses have `summary` (≤500) and a cover picture (`COURSE_IMAGE` 1200×630, uploaded to `portfolio` as
  `<admin uid>/course-*.jpg`, set with `admin_course_media`; `courses_json` returns `summary`, `image`). Migration
  `20261129220000_course_media.sql`. The admin course form is grouped (`.admin-form`, `.form-group`, `.grid-2`).

## Admin "AI ทำงาน" terminal (29 Nov 2569 — user request)

- `assess-skills` writes one `public.ai_runs` row per request (status running → ok/error/denied, short Thai `steps`,
  levels, tokens, duration; never the answer text). Admin read only (RLS `private.is_admin()`), in the Realtime
  publication. Migration `20261129230000_ai_runs.sql`.
- Admin tab `?tab=ai` (`aiTab` in `views/admin.js`, pure helpers `domain/ai-log.js`): 24-hour numbers + a terminal-style
  log (`.terminal`), loaded with `adminAiRuns` and refreshed live through `subscribeAiRuns` while the tab is open
  (`watchAiRuns` in `app.js` unsubscribes when leaving). Demo admins see an empty terminal with a note.
- Gemini was considered (user asked about the free API) and NOT added: the Gemini API terms bar services likely used by
  under-18s (this app is 15+) and the free tier allows human review/training on inputs. Don't add it without the user
  accepting that. PDPA notice v`2026-11-29-pilot-3` names Anthropic as the AI processor.
- Every course shows a picture: `ui/course-art.js` `courseArt(course)` draws an original SVG cover (colour + line icon per
  field, 1–3 rings by level from the title prefix). An uploaded `course.imageUrl` always replaces it. Used on course
  cards, the course page hero and admin thumbnails.
- Workshops can have an uploaded cover too (`workshop.imageUrl`; DB `workshops.image_path`, set only through
  `admin_workshop_media`, file `<admin uid>/workshop-<stamp>.jpg` in `portfolio`). `ui/workshop-cover.js`:
  `workshopCover(w, open)` for cards (falls back to the `cover-1..3` gradient), `workshopBanner(w)` on the workshop page.
- Admins edit existing courses: "แก้ไข" on each course → `#/admin?tab=courses&edit=<id>` prefills `courseForm` (all
  fields, picture preview, "ลบรูปที่อัปโหลด", up to 3 skill rows parsed by `axesFromForm` in `domain/course.js`).
  `admin_course_save` now takes `p_axes` (migration `20261129240000_course_edit.sql`, replaces the 13-arg version).
- Admins edit existing workshops too: "แก้ไข" → `#/admin?tab=workshops&edit=<id>` prefills `workshopForm` (title, track,
  course, lesson ref, outcomes, field + skills as checkboxes, rubric lines, submission rules, file kinds, time limit,
  current round deadline). SQL `admin_workshop_update` (migration `20261129250000_workshop_edit.sql`); rubric ids stay
  positional so grades still line up. `payloadFrom` now collects every ticked `kinds` (only the last one survived before).
- A course's lesson link is optional (user request): empty → `'#'` (store and SQL, migration
  `20261129260000_course_link_optional.sql`); the course page then says to learn through its workshops. On an older
  database an empty link raises `need_db_update`. Workshop submission links were already optional (`DEFAULT_RULES`).
