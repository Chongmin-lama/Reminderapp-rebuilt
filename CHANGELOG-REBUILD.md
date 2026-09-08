# Rebuild log

Tracks the transformation of the initial AI prototype into a system that
satisfies the Investigation Report. Phases follow the agreed plan.

## Phase 1 — Audit (complete)

Findings are summarised in the conversation and expanded in
`docs/REQUIREMENT_TRACEABILITY.md` (pending). Headline results:

- 67 of 70 frontend screens were static; 3 called the API.
- 13 of 15 required API groups did not exist.
- All 15 collection schemas were trapped inside the migration script and could
  not be imported by the running application.
- JWTs were signed at login and never verified anywhere.
- The admin login screen navigated to the admin stack with no server call.

## Phase 2 — Database model layer (complete)

- Extracted all 15 schemas from `database/migrations/001-initial-schema.js`
  into `src/models/*.model.js`; added `src/models/index.js` as the single
  import point. All 16 models verified loading against the correct collections.
- Added `ActivityAlert` for Investigation Report objective 3, with a mandatory
  `disclaimer` field so a rule-based alert can never be presented as medical
  advice.
- Added `one_owner_per_secondary` unique partial index, and
  `(assignedToUserId, localDate)` for day queries.
- Rewrote the migration as a thin provisioning runner over `src/models`, so the
  migration and the runtime can no longer drift apart.

## Phase 3 — Authentication and authorization (complete)

- `src/middleware/auth.middleware.js`: `requireAuth` verifies signature,
  expiry, issuer, audience, account status, `credentialVersion` and the role
  claim; `requireRole`; `requirePasswordChanged`.
- `src/services/access-control.service.js`: relationship-scoped resource
  authorization with per-permission flags. Refuses non-participants with 404
  rather than 403 so probing cannot confirm another care network exists.
  `canReadReflection` returns false for admin unconditionally.
- `src/services/audit.service.js`: replaces the raw-collection audit write.
  HMACs the IP and scrubs sensitive keys from metadata.
- Added `POST /auth/admin/login`, `POST /auth/logout`, `GET /auth/me`,
  `POST /auth/change-password`. A password change bumps `credentialVersion`,
  which genuinely ends other sessions.
- `/api/v1/users` now requires a verified token and the admin role. The
  `ENABLE_LOCAL_USER_CRUD` escape hatch no longer grants access.
- Added CORS allow-listing and `trust proxy` for correct client IPs behind a
  load balancer.

### Frontend

- `services/auth/auth-context.tsx`: single source of truth for the session.
  Role comes from `GET /auth/me`, not from a client assumption.
- `components/role-guard.tsx`: blocks each role stack and redirects a
  mismatched role to its own home.
- **Removed the admin authentication bypass.** The screen now calls the API and
  the "Demo login: 1 / 1" hint is gone.
- API client attaches the bearer token automatically, so a new screen cannot
  forget to authenticate.
- Added the forced password-change screen for Secondary users holding a
  temporary password.

## Phase 4 — Care connections (backend complete)

- `POST /care-connections/secondary-users` creates the Secondary account, the
  relationship, the check-in schedule and accessibility defaults as one unit,
  transactionally where the deployment supports it.
- Permissions are owner-controlled: only the supported person can change what a
  caregiver sees. A caregiver calling that endpoint is refused.
- Credential reset requires the `manageCredentials` permission, which is off by
  default, and retires the Secondary user's existing tokens.

## Phase 5 — Tasks and occurrences (backend complete)

- `src/services/recurrence.service.js`: timezone-correct expansion with no
  third-party date library. Handles non-hour offsets (Asia/Kathmandu +05:45),
  daylight-saving transitions, leap years, month-overflow policy, and has a
  hard expansion cap so an unbounded rule cannot generate unbounded writes.
- `src/services/task.service.js`: occurrence materialisation via idempotent
  bulk upsert; completion is a conditional update that cannot double-write;
  `timing` (on_time / late) is derived server-side, never from the client clock;
  snoozing moves the reminder but not the deadline, so a snoozed task can still
  be missed.
- Completion is restricted to the assigned Secondary user. A caregiver cannot
  mark someone else's task done — this is what makes the record evidence.

## Phase 6 — Daily check-in (complete)

- `POST /check-ins` submits or edits today's check-in. All five answers are
  required: a partial check-in cannot be compared across days, which would make
  the mood/sleep/stress trends in the weekly report meaningless.
- One row per person per local date, enforced by a unique index. A second
  submission edits rather than duplicating.
- Reflection visibility is chosen by the author and is shared with the specific
  relationships active at the time of writing, not with anyone who connects
  later. Private text is stripped on every caregiver and admin read path and is
  never written to the audit log.
- `GET /check-ins/status/:secondaryUserId` returns today's state, last check-in,
  current streak and misses in the last 30 days for the caregiver dashboard.
- Frontend check-in screen now loads and submits real data, with loading, error
  and retry states, and pre-fills for editing.

## Phase 7 — Monitoring and notifications (complete)

- `services/monitoring.service.js` materialises due check-in rows, marks overdue
  check-ins and tasks missed, and raises rule-based activity alerts. Every write
  is conditional, so a job running every five minutes cannot double-process.
- Missed thresholds are per-person and caregiver-configurable, which is the
  report's alert-fatigue requirement.
- `services/notification.service.js`: persists before delivering, deduplicates
  by EVENT via a unique (recipient, dedupeKey) index, honours per-kind
  preference switches, defers outbound channels during quiet hours while always
  recording in-app, and retries up to three attempts before recording an honest
  failure.
- `services/notification-content.service.js`: reminders name the caregiver
  (survey: 60.6%), but medication and personal-care titles are generalised even
  in non-private mode because a lock-screen preview is readable by anyone
  holding the phone. A runtime guard throws if reflection or note text would
  ever reach a preview.
- Transports are pluggable (`services/transports/`), so Expo can be swapped or
  stubbed without touching the engine.
- `jobs/scheduler.js` runs the passes in-process with overlap protection;
  `npm run jobs:run-once` triggers a single pass for demonstrations.

## Phase 8 — File uploads and voice reminders (complete)

- `services/storage/` provides a driver interface (put/get/remove/exists/
  getReadUrl) with a local filesystem implementation. Switching to S3 is a
  configuration change and a second driver file; no caller changes.
- `services/storage/file-type.js` identifies files by MAGIC BYTES. The declared
  Content-Type is only believed when the bytes agree, so a script or HTML
  payload renamed to .jpg is rejected. Unrecognised files are always refused:
  an allowlist, never a blocklist.
- Client filenames are discarded entirely. Storage keys are server-generated
  (`purpose/YYYY/MM/<uuid>.<ext>`), pattern-validated, and re-checked to confirm
  they resolve inside the upload root. Files are written with an exclusive flag
  so a key collision fails loudly rather than overwriting.
- `services/media.service.js` enforces a per-purpose type allowlist and size
  limit, removes orphaned bytes if the database write fails, and serves files
  only to the owner or to a caregiver holding the matching permission
  (completion photos require viewCompletionImages).
- `services/voice-reminder.service.js` attaches a recording to a task; replacing
  one deletes the previous recording rather than orphaning it.
- Frontend: the fake recorder is gone. `expo-audio` records real audio, uploads
  it and attaches it to the task, with playback, replacement and removal. The
  client enforces the same 30-second cap as the server so a recording is never
  made and then rejected.
- `PrimaryButton` gained proper `disabled` and `busy` states, which every async
  action in the app needs.

## Phase 10 — Caregiver dashboard (backend complete)

- `services/dashboard.service.js` computes every figure from stored records.
  The screen it replaces rendered a hardcoded `stats` array, which meant the
  caregiver's main decision surface was fiction.
- Completion rate is measured over RESOLVED occurrences only. A naive rate would
  report 20% at 9am purely because the day has not happened yet.
- Cancelled occurrences are excluded: a task the caregiver withdrew is not a
  failure by the person being supported.
- A day with nothing resolved reports `null`, not `0` -- "no data yet" rather
  than "total failure".
- Permission-withheld sections are marked `withheld` and skipped in the roll-up,
  so a caregiver without viewTaskStatus does not drag the group rate down.
- `GET /dashboard/home` is a deliberately minimal Secondary-user view: what to
  do next, not how you are performing.

## Phase 15a — Seed data and documentation (complete)

- `database/seeds/seed-data.js` + `002-demo-dataset.js` build a full dataset:
  3 caregivers, 3 care receivers, 10 tasks, 30 days of occurrence history,
  30 days of check-ins, the notifications those events produced, and one open
  activity alert. Idempotent by identity, and refuses to run against
  NODE_ENV=production.
- The dataset is shaped to evidence each research gap rather than to look full:
  Thomas has two caregivers with DIFFERENT permissions (gap 2), Grace's recent
  week declines so the baseline rule fires (objective 3), Olivia is an unrelated
  caregiver so cross-network isolation can be demonstrated (acceptance test 21),
  and reflections exist in both private and shared states (tests 19-20).
- A deterministic PRNG makes the demo identical on every machine.
- All people are fictional. A test asserts no real participant email domains
  appear anywhere in the seed, because the Investigation Report's Appendix
  Table 3 publishes real respondent addresses which must never reach the code.
- `docs/REQUIREMENT_TRACEABILITY.md` maps every report requirement to its
  implementation, API, model, test and status, including all 24 acceptance
  tests and the excluded-scope verification.
- `README.md` rewritten with prerequisites, setup, demo logins, API structure,
  security notes and the AWS deployment path.

## Phase 11 — Reports and exports (backend complete)

- `services/report-math.js` holds every calculation as a pure function, so the
  figures that appear in a PDF are directly testable. Ordinal check-in answers
  are scored numerically for trends; `stressLevel` is named explicitly because
  higher means WORSE there while higher means better everywhere else.
- Averages are computed over SUBMITTED check-ins only. Scoring a missed day as
  zero would imply a wellbeing collapse when the only fact available is that no
  check-in was recorded.
- Trend direction uses a deliberately wide dead band (0.4 on a 1-5 self-report):
  day-to-day variation is normal, and calling every wobble a decline would be
  alarming and clinically meaningless.
- `services/report.service.js` builds one report object that all three formats
  render, so JSON, PDF and CSV can never disagree about the numbers. Private
  reflections are excluded from reports in every format regardless of requester.
- PDF via pdfkit (no browser engine needed on the server). The medical
  disclaimer is a panel on page ONE, not a footer, so a forwarded page cannot
  detach that context; every page also carries a footer note.
- CSV emits row-level records for analysis, and neutralises spreadsheet formula
  injection: a task titled "=1+1" would otherwise execute on open in Excel.
  A UTF-8 BOM is prepended so accented names do not become mojibake.
- Custom ranges are capped at one year to prevent an unbounded history scan.

## Phase 15b — Screen wiring (core loop complete)

Shared infrastructure first, so the remaining screens do not each reinvent it:

- `hooks/use-api-resource.ts` handles the load / error / retry / refresh cycle
  once. A failed REFRESH keeps the data already on screen: losing a populated
  dashboard to one dropped request is worse than slightly stale figures.
- `components/data-states.tsx` provides loading, error and empty states with a
  `size` prop, because the Secondary interface needs noticeably larger text and
  targets than the caregiver's.
- API clients for tasks, care connections, dashboard and reports.

Screens converted from mock data to the real API:

- **Caregiver dashboard** — replaced a hardcoded stats array and a fixed
  "Thomas - Checked in - Doing well" banner. Per-person cards, overdue warnings,
  and activity alerts that always render their disclaimer alongside the signal.
  Permission-withheld sections say so rather than showing a misleading zero.
- **Secondary task list** — replaced the `secondaryTasks` array. Groups by what
  needs doing NOW rather than by clock time, so the person is not asked to work
  out urgency from timestamps.
- **Task detail and completion** — the screen where research gap 1 is actually
  closed. Writes a real completion record; "could not do it" is a first-class
  option rather than a failure path; a client mutation id makes a retry after a
  dropped connection idempotent. Snooze moves the reminder, not the deadline.
- **Task creation** — posts to the API and the server materialises the dated
  occurrences. Preselects the assignee when there is only one care receiver.

## Phase 15c — Alerts, check-in status and reports screens

- **Caregiver notification inbox** — replaced a fixed four-item array. Rows
  render the server's `safePreview`, the same privacy-checked string a push
  notification carries, so a lock screen and the in-app list can never diverge.
  Failed push deliveries are shown rather than hidden: a caregiver who believes
  an alert went out when it did not is worse off than one who can see it failed.
  Marking read is optimistic so the list does not flicker.
- **Check-in status** — replaced hardcoded answers. Shows today's shared
  answers, the streak, misses in 30 days, and a two-week history strip. A
  reflection the person kept private is acknowledged as existing but withheld,
  so the caregiver knows a note was written without seeing it.
- **Secondary message list** — deliberately plainer than the caregiver inbox:
  no filters, no delivery detail, no bulk actions. One action per row.
- **Reports screen** — real figures for daily, weekly and monthly periods, with
  wellbeing trends that colour by whether the direction is an improvement
  (stress inverts). PDF and CSV export download the server-rendered file with
  the bearer token attached and hand it to the system share sheet; a plain
  openURL would arrive unauthenticated and get a 401. The disclaimer travels
  with the figures on screen, not only in the file.

Fifteen of seventy-one screens now call the API. The full loop works end to
end: assign a task, see it, complete it, see the completion, get alerted on a
miss, and export the record.

## Phase 13 — Accessibility (complete)

Acceptance test 24 asked whether accessibility settings actually affect the UI.
They did not: the screen held four switches in local state that changed nothing.

- **Backend**: `/api/v1/devices` registers an installation and stores its
  accessibility settings. Settings live on the DEVICE rather than the user
  because the setting describes the screen being read — the same person may use
  a large tablet at home and a small phone outdoors. Storing them server-side
  means they survive a reinstall and a caregiver can see what is configured when
  helping over the phone.
- **Only the person using the device may change its settings.** A caregiver can
  see them but cannot silently reconfigure someone else's screen: that would be
  a change the person did not make and cannot explain.
- **Frontend**: `AccessibilityProvider` derives a real theme — type scale,
  minimum touch target, and a colour palette. Settings are cached locally and
  applied immediately, then synced, so large text never flickers to small while
  a request completes, and still applies offline. A rejected change rolls back
  rather than leaving a switch showing a state the server does not have.
- The shared Secondary components (`SecondaryPageHeader`, `LargeActionButton`,
  `ChoiceChip`) and the loading/error/empty states now consume the theme, so a
  single toggle visibly changes every Secondary screen.
- Type scale is capped at 1.35: beyond that, long labels wrap so badly on a
  small phone that the screen becomes harder to read, not easier.
- High contrast drops the muted grey entirely. Low-contrast "secondary" text is
  exactly what a user with reduced vision cannot read, so in that mode there is
  no secondary text colour.
- The settings screen renders with the settings it is editing, so turning on
  large text visibly enlarges the screen you are looking at. A setting whose
  effect is invisible cannot be understood by the person choosing it.
- Device registration uses a locally generated installation id rather than a
  hardware identifier, consistent with the report's data-minimisation stance.

## Phase 12 — Admin module (complete)

The governing constraint: an Admin manages the SYSTEM, not the care. Concretely,
an Admin can see that a check-in happened but never what it said; that a task
exists but not its completion note; that a notification was sent but not its
body. Every admin query returns counts and account metadata only.

- `/api/v1/admin` provides a live dashboard, a searchable user directory,
  account detail, status changes, the audit trail, notification delivery health
  and denied-authentication activity.
- Two safety interlocks: an admin cannot change their own account status, and
  the last active admin cannot be suspended — that would lock everyone out of
  the module with no way back in.
- Suspension bumps `credentialVersion`, so it takes effect immediately rather
  than at token expiry (acceptance test 22).
- "deleted" is not a settable status: deletion runs through the retention-aware
  flow rather than a status flip that would orphan the person's data.
- Search input is regex-escaped and anchored, so a crafted search cannot become
  a catastrophic pattern.
- Frontend: dashboard, user directory with server-side search and filtering
  (replacing a 285-line fixture), and account detail with suspend, disable and
  restore. The privacy note rendered on the detail screen comes FROM THE SERVER,
  so the UI cannot claim broader access than the API grants.

A test reads `admin.service.js` and fails if any care-content field
(`answers`, `reflection`, `completion.note`, `safePreview`) is ever added to an
admin query. The privacy boundary is enforced by a test, not by memory.

### Bug found and fixed

The admin tests caught a real defect in earlier work: five calls to
`parsePositiveInteger` omitted the `field` option, so an out-of-range `limit` or
`offset` produced a validation error keyed `undefined` — unmappable to any input
by the client. Fixed across notifications, check-ins, tasks and admin, and the
helper now throws if a future caller forgets.

## Phase 15d — Care network screens

- **Add a care receiver** — creates the account, relationship and check-in
  schedule in one action. The temporary password is generated readably
  (pronounceable words plus digits) because the caregiver has to relay it by
  voice; it is temporary and must be replaced at first sign-in, so readability
  is the right trade-off.
- **Handover screen** — the temporary password is returned by the API exactly
  once and stored only as a bcrypt hash, so this screen says plainly that it
  cannot be shown again rather than letting the caregiver assume otherwise.
- **Care network list** — real connections, including ones where this caregiver
  is a SUPPORTER rather than owner. Each row shows what the caregiver can
  actually see, so "connected" is never mistaken for "sees everything".
- **Sharing controls (Secondary)** — the screen that makes acceptance test 18
  real. Individual switches per caregiver, because the survey found 42.4% would
  share only SELECTED information with a specific family member. Written in
  plain first-person language, and states that privately marked reflections are
  never shared whatever these settings say.
- **Sign-in details** — previously let a caregiver type and "save" a password,
  which was misleading twice over: nothing was saved, and it implied the
  caregiver holds the credential. It now shows the username, explains that the
  password is a hash and cannot be displayed, and offers a reset — gated on the
  `manageCredentials` permission, with the reason shown when it is absent.

Twenty-two of seventy-one screens now call the API. Lint is clean: zero errors
and zero warnings.

### Bug found and fixed

Wiring the Secondary sharing screen exposed a defect in `listConnections`: it
resolved the counterpart by `secondaryUserId` regardless of who was asking, so
a care receiver listing their connections received `undefined` where their
caregiver's name should be. The view now returns an explicit `counterpart`
field resolved from the caller's perspective, with `secondaryUser` retained as
a caregiver-only alias.

## Phase 16 — Completion pass

Swept the whole frontend for anything still faking a real operation.

**Functional bugs found and fixed:**

- **Three "Log out" buttons did nothing.** They navigated to the login screen
  while leaving the session token stored, so the route guard would see a valid
  session and send the user straight back in. All three now clear the session.
- **`app/primary/change-password.tsx` checked `currentPassword !== "1"`** — a
  hardcoded credential that validated nothing and changed nothing. Now calls
  the real endpoint, and saves the returned token so the current session
  survives while other sessions genuinely end.
- **Admin change-password faked success.** Now wired to the same endpoint.

**Screens wired to the API:** secondary home, caregiver task list, person
detail, task detail, secondary history, admin audit log, admin notification
delivery status, admin system health.

**Duplicates removed rather than duplicated:** the admin primary-users,
secondary-users and suspended-accounts fixtures now redirect to the real user
directory with a filter; `secondary/complete-task` forwards to the task detail
screen that holds the real completion form; `primary/care-connections`
forwards to the People tab.

**Admin care reports removed on privacy grounds.** They showed a specific
person's mood, sleep and stress trends from a fixture. Those belong to that
person's caregivers, not to an administrator, so the screen is now a
system-health view and the per-report route redirects there.

**Remaining placeholders now say what they are.** Editing system settings and
notification templates is not implemented; those screens say so instead of
showing a success message.

All mock fixtures are deleted: `admin-data.ts` is gone, and the `careTasks` and
`secondaryTasks` arrays have been removed from the shared UI modules. No screen
imports demo data.

## Testing

170 unit and security tests pass (up from 12), covering:

- the recurrence engine's DST, leap-year, month-overflow and unbounded-expansion
  edge cases
- the privacy rules behind acceptance tests 19-21
- JWT forgery including the `alg:none` downgrade, expiry, issuer and audience
- notification privacy: medication titles, first-name-only, private mode, and
  the reflection-leak guard
- quiet hours including windows that wrap past midnight
- check-in validation including all-five-answers and unknown-field rejection
- upload security: disguised scripts, HTML payloads, ambiguous RIFF containers,
  four path-traversal attacks, and overwrite protection
- dashboard arithmetic: completion-rate denominators, cancelled exclusion,
  null-vs-zero, and permission-withheld roll-up
- seed configuration consistency: dangling caregiver references, duplicate
  logins, invalid categories or accessibility values, coherent mood generation,
  and absence of real participant contact details
- report arithmetic: cancelled exclusion, in-progress periods, punctuality,
  streaks broken correctly, trend dead band, and range limits
- accessibility: every switch settable, unknown settings rejected rather than
  silently dropped, and conservative defaults (nothing switched on unasked,
  but vibration on so an unheard reminder is still felt)
- export safety: CSV formula injection, quote/comma/newline escaping, withheld
  notes marked rather than blanked, and a valid PDF produced even from an
  entirely empty report

Integration tests require a running MongoDB: `npm run test:integration`.

## Phase 17 — Cleanup and brand consistency (complete)

The local MVP is feature-complete. This pass finished the loose ends reported by
the full test suite and typecheck:

- The app was renamed to **Careminder** in `app.json` and the notification
  content service, but the private-preview test still asserted the old
  "CareCheck" title, so it failed after the rename. The test now expects
  "Careminder", and the remaining user-facing "CareCheck" strings in the
  notification footer and the primary help screen were aligned to Careminder.
  Internal identifiers such as the MongoDB docker volume names, the JWT
  issuer/audience and the local storage keys remain unchanged because they are
  technical tokens rather than brand text.
- The email-transport test ("an honest failure rather than a false success")
  assumed SMTP was unconfigured, but with SMTP configured in `.env` it was
  attempting a real network send. The test is now environment-independent: it
  runs the transport in a child process with the SMTP variables cleared so it
  always verifies the `transport_not_configured` failure path.
- Fixed every frontend typecheck error: a missing `SafeUser` import in the auth
  client, undefined `updateError`/`ApiClientError` references in the
  accessibility context, a `theme.minTouchSize` → `theme.minTouchTarget`
  mismatch on the Secondary notifications screen, a missing `onRetry` on the
  edit-task error state, and an un-narrowed empty-string mood on the Secondary
  check-in screen.

## Phase 18 — Demo data refresh (complete)

Replaced the whole demonstration dataset so it matches the Careminder brand and
a cleaner, more relatable set of characters for presenting the project:

- **New characters**: caregivers Sarah, Michael and Olivia; care receivers
  Thomas, Emily and Grace. Email/login identifiers moved to the
  `@careminder.local` domain (`admin@careminder.local`, `thomas.carter`,
  `emily.carter`, `grace.reyes`) and fictional `+1555010000X` phone numbers.
- **Relationships preserved for the research gaps**: Sarah owns Thomas and
  Emily; Michael is a *supporter* on Thomas (per-flag sharing, gap 2); Olivia is
  an unrelated caregiver (isolation, test 21); Grace's recent week declines so
  the activity-alert rule fires (objective 3); Thomas carries the accessibility
  settings.
- **Tasks and wording refreshed** to fit the new family while keeping the full
  category coverage (medication, exercise, meal, appointment, household,
  personal care) and the medication-tracking demonstration.
- The supporter relationship label is now data-driven
  (`SUPPORTER_LABEL` in `seed-data.js`) instead of hardcoded `"Son"`, and the
  minimal seed (`001-connected-demo-users.js`, `npm run db:seed-minimal`) uses
  the same Sarah / Thomas accounts.
- Updated every reference in the docs (`README.md`, `VERIFICATION_CHECKLIST.md`,
  `REQUIREMENT_TRACEABILITY.md`, this file) so the demo login table and
  acceptance-test walkthrough match the new characters. The `@careminder.local`
  email-domain assertion in `seed-data.test.js` was updated, and all 170 backend
  tests still pass.
- The live seed needs a running MongoDB (`npm run db:seed`); the seed's
  definitions are validated by the unit tests that run without a database.

## Current state

- **Backend**: 170 unit and security tests pass, 0 fail. All 12 API groups under
  `/api/v1` are wired (`auth`, `users`, `care-connections`, `tasks`, `check-ins`,
  `notifications`, `files`, `dashboard`, `reports`, `devices`, `admin`,
  `support`).
- **Frontend**: 76 screens across admin, primary and secondary. The framework,
  all tab flows and every acceptance-test-critical screen are wired to the real
  API; no mock fixtures remain. `npx tsc --noEmit` exits 0 and `expo lint`
  reports no errors.
- **End-to-end loop works**: assign a task, the care receiver sees it and
  completes it with evidence, the caregiver sees the completion, a missed task
  or check-in raises an alert, results export to PDF and CSV, and the admin can
  audit the system.

## Known limitations

These are deliberate and tracked; none block an acceptance test.

- Real-time sync is polling/pull-to-refresh, not WebSockets.
- Push notifications need an Expo project ID and a physical device; in-app
  notifications work regardless.
- Email notifications require an SMTP provider to be configured in `.env`;
  failures are recorded honestly.
- Offline completions and check-ins are replay-safe via `clientMutationId`, but
  there is no offline write queue.
- The storage driver interface is in place, but only the local filesystem driver
  is implemented; S3 is configured via `STORAGE_DRIVER=s3`.
- Editing system settings and notification templates from the admin app is
  read-only; the screens say so.
- A number of help, profile and settings detail screens remain presentational.

The frontend requires a running MongoDB for the API, so the live flows in
`docs/VERIFICATION_CHECKLIST.md` need a local database; the unit/security test
suite and typecheck run without one.
